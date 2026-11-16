"""Find and score opportunities. Deterministic scoring; the AI is not needed to rank.

Sources per watch: RSS/Atom feeds the user adds (job boards, grant portals, government tender feeds) and, optionally,
a web search through the search engine. Every fetched URL goes through the scraper's SSRF checks.
Scholarships and admissions are deliberately excluded (user decision).
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.tools import ToolInputError
from steer.db import utcnow
from steer.search.scraper import USER_AGENT, ScrapeError, validate_url

from .models import Opportunity, OpportunityWatch

KINDS = {"job": "job vacancy", "gig": "freelance gig contract", "grant": "grant funding call", "tender": "tender procurement bid"}
BLOCKED_WORDS = ("scholarship", "admission", "admissions", "bursary for students")
MAX_FEEDS = 10
MAX_ITEMS_PER_FEED = 60
WORD = re.compile(r"[a-z0-9][a-z0-9+#.\-]*", re.I)
DEADLINE = re.compile(r"(?:deadline|closing date|closes|apply by)[:\s]+([^.;\n]{4,40})", re.I)


def _tokens(text: str) -> set[str]:
    return {w.lower().strip(".-") for w in WORD.findall(text or "") if len(w) > 2}


def _check_not_blocked(*texts: str) -> None:
    joined = " ".join(t or "" for t in texts).lower()
    if any(b in joined for b in BLOCKED_WORDS):
        raise ToolInputError("scholarship and admissions searches are not part of STEER")


def score(item: dict[str, Any], watch: OpportunityWatch, now: datetime | None = None) -> tuple[float, list[str]]:
    """0..1 score with human-readable reasons."""
    text = f"{item.get('title', '')} {item.get('summary', '')}"
    toks = _tokens(text)
    title_toks = _tokens(item.get("title", ""))
    reasons: list[str] = []
    for ex in watch.exclude or []:
        if ex.lower() in text.lower():
            return 0.0, [f"excluded: {ex}"]
    q = _tokens(watch.query)
    s = 0.0
    if q:
        hit = q & toks
        frac = len(hit) / len(q)
        s += 0.5 * frac
        if q & title_toks:
            s += 0.1
        if hit:
            reasons.append("matches: " + ", ".join(sorted(hit)[:5]))
    kws = [k.lower() for k in (watch.keywords or [])]
    if kws:
        kh = [k for k in kws if k in text.lower()]
        s += 0.25 * (len(kh) / len(kws))
        if kh:
            reasons.append("keywords: " + ", ".join(kh[:5]))
    else:
        s += 0.1
    if watch.location:
        if watch.location.lower() in text.lower() or "remote" in text.lower():
            s += 0.1
            reasons.append("location fits")
    else:
        s += 0.05
    pub = item.get("published_at")
    now = now or datetime.now(timezone.utc)
    if pub:
        age = (now - pub).days
        if age <= 7:
            s += 0.05
            reasons.append("posted this week")
        elif age > 60:
            s -= 0.15
            reasons.append("older than 60 days")
    return max(0.0, min(1.0, s)), reasons


def _parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        try:
            dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError:
            return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def parse_feed(xml: str, base_url: str) -> list[dict[str, Any]]:
    soup = BeautifulSoup(xml, "xml")
    items = []
    for it in soup.find_all(["item", "entry"])[:MAX_ITEMS_PER_FEED]:
        title = (it.find("title").get_text(" ", strip=True) if it.find("title") else "").strip()
        link_el = it.find("link")
        link = ""
        if link_el is not None:
            link = (link_el.get("href") or link_el.get_text(strip=True) or "").strip()
        desc_el = it.find("description") or it.find("summary") or it.find("content")
        desc = BeautifulSoup(desc_el.get_text(" ", strip=True), "lxml").get_text(" ", strip=True) if desc_el else ""
        date_el = it.find("pubDate") or it.find("published") or it.find("updated")
        if not title or not link:
            continue
        link = urljoin(base_url, link)
        if not link.startswith("http"):
            continue
        dl = DEADLINE.search(desc)
        items.append({"title": title[:300], "url": link[:1000], "summary": desc[:1200], "published_at": _parse_date(date_el.get_text(strip=True) if date_el else None),
                      "source": urlparse(base_url).hostname or "feed", "deadline_text": dl.group(1).strip() if dl else None})
    return items


async def fetch_feed(url: str, client: httpx.AsyncClient) -> str:
    url = validate_url(url)
    for _ in range(4):
        r = await client.get(url, timeout=20, follow_redirects=False, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"})
        if r.status_code in (301, 302, 303, 307, 308) and r.headers.get("location"):
            url = validate_url(urljoin(url, r.headers["location"]))
            continue
        if r.status_code >= 400:
            raise ScrapeError(f"HTTP {r.status_code} from feed")
        if len(r.content) > 3_000_000:
            raise ScrapeError("feed too large")
        return r.text
    raise ScrapeError("too many redirects")


async def add_watch(s: AsyncSession, user_id: str, data: dict[str, Any]) -> OpportunityWatch:
    kind = str(data.get("kind", "job")).lower()
    if kind not in KINDS:
        raise ToolInputError(f"kind must be one of: {', '.join(KINDS)} (scholarships and admissions are not supported)")
    query = str(data.get("query") or "").strip()
    if len(query) < 2:
        raise ToolInputError("give a search query, for example 'graphic designer' or 'agriculture grant'")
    _check_not_blocked(query, " ".join(data.get("keywords") or []))
    feeds = [str(f).strip() for f in (data.get("feeds") or []) if str(f).strip()][:MAX_FEEDS]
    for f in feeds:
        try:
            validate_url(f)
        except ScrapeError as exc:
            raise ToolInputError(f"feed {f}: {exc}") from exc
    w = OpportunityWatch(
        user_id=user_id, kind=kind, query=query[:300], location=(str(data["location"]).strip()[:200] if data.get("location") else None),
        keywords=[str(k).strip()[:60] for k in (data.get("keywords") or [])][:20], exclude=[str(k).strip()[:60] for k in (data.get("exclude") or [])][:20],
        feeds=feeds, use_web_search=bool(data.get("use_web_search", True)), min_score=float(data.get("min_score", 0.35)),
    )
    s.add(w)
    await s.flush()
    return w


async def list_watches(s: AsyncSession, user_id: str) -> list[OpportunityWatch]:
    return list((await s.scalars(select(OpportunityWatch).where(OpportunityWatch.user_id == user_id).order_by(OpportunityWatch.created_at))).all())


async def update_watch(s: AsyncSession, user_id: str, watch_id: str, data: dict[str, Any]) -> OpportunityWatch:
    w = await s.get(OpportunityWatch, watch_id)
    if w is None or w.user_id != user_id:
        raise ToolInputError("watch not found")
    if "active" in data:
        w.active = bool(data["active"])
    if "min_score" in data:
        w.min_score = max(0.0, min(1.0, float(data["min_score"])))
    if "keywords" in data:
        _check_not_blocked(" ".join(data["keywords"] or []))
        w.keywords = [str(k)[:60] for k in data["keywords"] or []][:20]
    if "exclude" in data:
        w.exclude = [str(k)[:60] for k in data["exclude"] or []][:20]
    await s.flush()
    return w


async def check_watch(app, s: AsyncSession, w: OpportunityWatch, client: httpx.AsyncClient | None = None) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    errors: list[str] = []
    own = client is None
    if client is None:
        from steer.search.safe_net import safe_transport

        client = httpx.AsyncClient(transport=safe_transport(), timeout=20)  # connects only to checked public addresses
    try:
        for f in w.feeds or []:
            try:
                items += parse_feed(await fetch_feed(f, client), f)
            except (ScrapeError, httpx.HTTPError) as exc:
                errors.append(f"{f}: {exc}")
    finally:
        if own:
            await client.aclose()
    search = app.engines.get("search") if app else None
    if w.use_web_search and search is not None:
        q = f"{w.query} {KINDS[w.kind]}" + (f" {w.location}" if w.location else "")
        try:
            results, errs = await search.search(q, 10)
            errors += errs
            items += [{"title": r.title, "url": r.url, "summary": r.snippet, "published_at": None, "source": urlparse(r.url).hostname or r.source, "deadline_text": None} for r in results]
        except Exception as exc:  # noqa: BLE001
            errors.append(f"web search: {exc}")

    existing = set((await s.scalars(select(Opportunity.url).where(Opportunity.user_id == w.user_id))).all())
    new_rows = []
    for it in items:
        if it["url"] in existing:
            continue
        joined = f"{it['title']} {it.get('summary', '')}".lower()
        if any(b in joined for b in BLOCKED_WORDS):
            continue
        sc, reasons = score(it, w)
        if sc < w.min_score:
            continue
        existing.add(it["url"])
        row = Opportunity(user_id=w.user_id, watch_id=w.id, kind=w.kind, title=it["title"], url=it["url"], source=it["source"][:200],
                          summary=it.get("summary"), published_at=it.get("published_at"), deadline_text=it.get("deadline_text"), score=sc, reasons=reasons)
        s.add(row)
        new_rows.append(row)
    w.last_checked_at = utcnow()
    await s.flush()
    return {"watch_id": w.id, "checked": len(items), "new": [r.to_dict() for r in sorted(new_rows, key=lambda r: -r.score)], "errors": errors}


async def check_user(app, s: AsyncSession, user_id: str, notify: bool = True) -> dict[str, Any]:
    out = {"watches": 0, "new": [], "errors": []}
    for w in await list_watches(s, user_id):
        if not w.active:
            continue
        res = await check_watch(app, s, w)
        out["watches"] += 1
        out["new"] += res["new"]
        out["errors"] += res["errors"]
    await s.commit()
    if notify and out["new"]:
        try:
            from steer.notifications.service import send_notification

            top = sorted(out["new"], key=lambda r: -r["score"])[:3]
            body = "\n".join(f"• {r['title']} ({r['source']})" for r in top)
            await send_notification(s, user_id, f"{len(out['new'])} new opportunities", body, category="opportunities", priority="normal", source_engine="opportunities", payload={"ids": [r["id"] for r in out["new"]]})
        except Exception as exc:  # noqa: BLE001
            out["errors"].append(f"notify: {exc}")
    return out


async def list_opportunities(s: AsyncSession, user_id: str, status: str | None = "new", kind: str | None = None, limit: int = 50) -> list[Opportunity]:
    q = select(Opportunity).where(Opportunity.user_id == user_id)
    if status and status != "all":
        q = q.where(Opportunity.status == status)
    if kind:
        q = q.where(Opportunity.kind == kind)
    q = q.order_by(Opportunity.score.desc(), Opportunity.found_at.desc()).limit(min(max(limit, 1), 200))
    return list((await s.scalars(q)).all())


async def set_status(s: AsyncSession, user_id: str, opp_id: str, status: str) -> Opportunity:
    if status not in ("new", "saved", "applied", "dismissed"):
        raise ToolInputError("status must be new, saved, applied or dismissed")
    o = await s.get(Opportunity, opp_id)
    if o is None or o.user_id != user_id:
        raise ToolInputError("opportunity not found")
    o.status = status
    await s.flush()
    return o
