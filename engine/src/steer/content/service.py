"""Content service. The AI writes; deterministic code enforces platform limits, hashtags and dates.

Free image sources:
- Openverse (openly licensed images, no key needed for light use) https://api.openverse.org
- Pexels (PEXELS_API_KEY, free) and Unsplash (UNSPLASH_ACCESS_KEY, free) when keys are set.
Publishing to social networks is not connected: content_publish only marks an item as published after approval.
"""

from __future__ import annotations

import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.tools import ToolInputError
from steer.llm.types import Priority

from .models import ContentItem, VoiceProfile

# Character limits per platform and kind (body text). Sources: each platform's help pages; verify before launch.
LIMITS: dict[str, int] = {
    "x": 280,
    "threads": 500,
    "linkedin": 3000,
    "instagram": 2200,
    "tiktok": 2200,
    "facebook": 5000,
    "youtube_title": 100,
    "youtube": 5000,
    "whatsapp_status": 700,
    "sms": 160,
    "email_subject": 78,
}
HASHTAG_LIMITS = {"instagram": 30, "x": 3, "linkedin": 5, "tiktok": 8, "threads": 3, "facebook": 5}
KINDS = {"post", "caption", "script", "blog", "newsletter", "listing", "ad", "thread", "email", "bio"}


def clean_hashtags(tags: list[str] | None, platform: str | None) -> list[str]:
    out, seen = [], set()
    for t in tags or []:
        t = re.sub(r"[^\w]", "", str(t).lstrip("#"), flags=re.UNICODE)
        if t and t.lower() not in seen:
            seen.add(t.lower())
            out.append("#" + t)
    return out[: HASHTAG_LIMITS.get(platform or "", 10)]


def fit_to_limit(text: str, limit: int | None) -> tuple[str, bool]:
    text = text.strip()
    if not limit or len(text) <= limit:
        return text, False
    cut = text[: limit - 1]
    for sep in ("\n\n", ". ", "! ", "? ", "\n", " "):
        i = cut.rfind(sep)
        if i > limit * 0.6:
            cut = cut[: i + (1 if sep.strip() else 0)]
            break
    return cut.rstrip() + "…", True


def split_thread(text: str, per: int = 280) -> list[str]:
    """Split long text into numbered parts that each fit `per` characters (numbering included)."""
    per = max(40, min(int(per or 280), 10000))
    words, parts, cur = text.split(), [], ""
    room = per - 8  # space for " (12/12)"
    for w in words:
        if len(w) > room:
            w = w[: room - 1] + "…"
        if len(cur) + len(w) + (1 if cur else 0) > room:
            parts.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}" if cur else w
    if cur:
        parts.append(cur)
    n = len(parts)
    return [f"{p} ({i}/{n})" if n > 1 else p for i, p in enumerate(parts, 1)]


def voice_block(v: VoiceProfile | None) -> str:
    if v is None:
        return "No saved voice yet: write clearly, warmly and concretely."
    parts = []
    if v.tone:
        parts.append(f"Tone: {v.tone}.")
    if v.audience:
        parts.append(f"Audience: {v.audience}.")
    if v.use_phrases:
        parts.append("Phrases the user likes: " + "; ".join(v.use_phrases) + ".")
    if v.avoid_phrases:
        parts.append("Never use: " + "; ".join(v.avoid_phrases) + ".")
    if v.language and v.language != "en":
        parts.append(f"Write in language: {v.language}.")
    if v.samples:
        parts.append("Examples of how the user writes (match the style, not the content):\n" + "\n---\n".join(v.samples[:5]))
    return "\n".join(parts) or "Write clearly, warmly and concretely."


def parse_json_reply(text: str | None) -> dict[str, Any]:
    if not text:
        raise ToolInputError("the AI returned an empty reply")
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        return {"body": text.strip()}
    try:
        data = json.loads(m.group(0))
    except json.JSONDecodeError:
        return {"body": text.strip()}
    return data if isinstance(data, dict) else {"body": str(data)}


async def get_voice(s: AsyncSession, user_id: str) -> VoiceProfile | None:
    return await s.get(VoiceProfile, user_id)


async def update_voice(s: AsyncSession, user_id: str, data: dict[str, Any]) -> VoiceProfile:
    v = await s.get(VoiceProfile, user_id)
    if v is None:
        v = VoiceProfile(user_id=user_id, use_phrases=[], avoid_phrases=[], samples=[])
        s.add(v)
    for k in ("tone", "audience", "language"):
        if k in data and data[k] is not None:
            setattr(v, k, str(data[k])[:500])
    for k in ("use_phrases", "avoid_phrases"):
        if k in data and isinstance(data[k], list):
            setattr(v, k, [str(x)[:120] for x in data[k]][:30])
    if isinstance(data.get("add_sample"), str) and data["add_sample"].strip():
        v.samples = ([data["add_sample"].strip()[:2000]] + list(v.samples or []))[:10]
    await s.flush()
    return v


async def draft(app, s: AsyncSession, user_id: str, *, kind: str, platform: str | None, brief: str, mode: str = "interactive", variants: int = 1) -> list[ContentItem]:
    kind = kind.lower()
    if kind not in KINDS:
        raise ToolInputError(f"kind must be one of: {', '.join(sorted(KINDS))}")
    platform = platform.lower() if platform else None
    if platform and platform not in LIMITS and platform not in HASHTAG_LIMITS:
        raise ToolInputError(f"unknown platform '{platform}'. Known: {', '.join(sorted(set(LIMITS) | set(HASHTAG_LIMITS)))}")
    variants = min(max(int(variants), 1), 3)
    limit = LIMITS.get(platform or "")
    voice = await get_voice(s, user_id)
    system = (
        "You write content for the user, in the user's own voice. Never invent facts, prices, results, testimonials or "
        "statistics the brief does not contain; use [PLACEHOLDER] for anything missing. "
        'Reply with JSON only: {"title": str|null, "body": str, "hashtags": [str]}.\n' + voice_block(voice)
    )
    user = f"Kind: {kind}\nPlatform: {platform or 'general'}\n" + (f"Hard limit: {limit} characters for body.\n" if limit else "") + f"Brief:\n{brief}"
    items = []
    for i in range(variants):
        reply = await app.gateway.chat(
            [{"role": "system", "content": system}, {"role": "user", "content": user + (f"\n(Variant {i + 1}: take a different angle.)" if variants > 1 else "")}],
            model="fast",
            priority=Priority.BACKGROUND if mode == "background" else Priority.INTERACTIVE,
            user_id=user_id,
        )
        data = parse_json_reply(reply.content)
        body, trimmed = fit_to_limit(str(data.get("body") or ""), limit)
        if not body:
            raise ToolInputError("the AI returned no text")
        item = ContentItem(
            user_id=user_id,
            kind=kind,
            platform=platform,
            title=(str(data["title"])[:300] if data.get("title") else None),
            body=body,
            hashtags=clean_hashtags(data.get("hashtags"), platform),
            meta={"brief": brief[:1000], "trimmed_to_limit": trimmed, "limit": limit, "chars": len(body)},
        )
        s.add(item)
        items.append(item)
    await s.flush()
    return items


async def repurpose(app, s: AsyncSession, user_id: str, item_id: str, platforms: list[str], mode: str = "interactive") -> list[ContentItem]:
    src = await get_item(s, user_id, item_id)
    if src is None:
        raise ToolInputError("content item not found")
    out = []
    for p in platforms[:6]:
        brief = f"Rewrite this for {p}, keeping the message and facts exactly:\n\n{src.title + chr(10) if src.title else ''}{src.body}"
        out += await draft(app, s, user_id, kind="caption" if p in ("instagram", "tiktok") else "post", platform=p, brief=brief, mode=mode)
    return out


async def list_items(s: AsyncSession, user_id: str, status: str | None = None, platform: str | None = None, limit: int = 50) -> list[ContentItem]:
    q = select(ContentItem).where(ContentItem.user_id == user_id)
    if status:
        q = q.where(ContentItem.status == status)
    if platform:
        q = q.where(ContentItem.platform == platform)
    return list((await s.scalars(q.order_by(ContentItem.created_at.desc()).limit(min(max(limit, 1), 200)))).all())


async def get_item(s: AsyncSession, user_id: str, item_id: str) -> ContentItem | None:
    it = await s.get(ContentItem, item_id)
    return it if it and it.user_id == user_id else None


async def update_item(s: AsyncSession, user_id: str, item_id: str, data: dict[str, Any]) -> ContentItem:
    it = await get_item(s, user_id, item_id)
    if it is None:
        raise ToolInputError("content item not found")
    if "body" in data:
        it.body, trimmed = fit_to_limit(str(data["body"]), LIMITS.get(it.platform or ""))
        it.meta = {**(it.meta or {}), "chars": len(it.body), "trimmed_to_limit": trimmed}
    if "title" in data:
        it.title = data["title"]
    if "hashtags" in data:
        it.hashtags = clean_hashtags(data["hashtags"], it.platform)
    if "status" in data:
        if data["status"] not in ("draft", "approved", "discarded"):
            raise ToolInputError("status can be set to draft, approved or discarded (publishing needs content_publish)")
        it.status = data["status"]
    await s.flush()
    return it


def plan_calendar(start: str, weeks: int, posts_per_week: int, weekdays: list[str] | None, topics: list[str], platforms: list[str], post_time: str = "09:00") -> list[dict[str, Any]]:
    """Deterministic slots; topics rotate. The agent can then call content_draft for each slot."""
    names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    if not topics:
        raise ToolInputError("give at least one topic")
    weeks = min(max(int(weeks), 1), 12)
    per = min(max(int(posts_per_week), 1), 7)
    try:
        d0 = date.fromisoformat(start)
        hh, mm = (int(x) for x in post_time.split(":"))
        days = [names.index(w.lower()) for w in (weekdays or ["monday", "wednesday", "friday", "tuesday", "thursday", "saturday", "sunday"])][:per]
    except ValueError as exc:
        raise ToolInputError(f"bad start date, time or weekday: {exc}") from exc
    plats = platforms or ["general"]
    slots, k = [], 0
    for w in range(weeks):
        monday = d0 - timedelta(days=d0.weekday()) + timedelta(weeks=w)
        for wd in sorted(days):
            day = monday + timedelta(days=wd)
            if day < d0:
                continue
            slots.append({"date": day.isoformat(), "time": f"{hh:02d}:{mm:02d}", "weekday": names[wd], "topic": topics[k % len(topics)], "platform": plats[k % len(plats)]})
            k += 1
    return slots


async def schedule_slots(s: AsyncSession, user_id: str, slots: list[dict[str, Any]]) -> list[ContentItem]:
    items = []
    for sl in slots:
        when = datetime.fromisoformat(f"{sl['date']}T{sl['time']}").replace(tzinfo=timezone.utc)
        it = ContentItem(user_id=user_id, kind="post", platform=None if sl["platform"] == "general" else sl["platform"], title=sl["topic"], body=f"[To write] {sl['topic']}", status="draft", scheduled_for=when, meta={"planned": True})
        s.add(it)
        items.append(it)
    await s.flush()
    return items


async def find_images(query: str, limit: int = 6, client: httpx.AsyncClient | None = None) -> dict[str, Any]:
    limit = min(max(int(limit), 1), 20)
    own = client is None
    client = client or httpx.AsyncClient(timeout=20, headers={"User-Agent": "STEER-agent/0.1"})
    errors, images = [], []
    try:
        if key := os.environ.get("PEXELS_API_KEY"):
            try:
                r = await client.get("https://api.pexels.com/v1/search", params={"query": query, "per_page": limit}, headers={"Authorization": key})
                if r.status_code == 200:
                    for p in r.json().get("photos", []):
                        images.append({"source": "pexels", "url": p["src"]["large"], "thumb": p["src"]["medium"], "page": p["url"], "credit": p.get("photographer"), "licence": "Pexels License (free to use; credit appreciated)", "alt": p.get("alt")})
                else:
                    errors.append(f"pexels: HTTP {r.status_code}")
            except httpx.HTTPError as exc:
                errors.append(f"pexels: {exc}")
        if not images and (key := os.environ.get("UNSPLASH_ACCESS_KEY")):
            try:
                r = await client.get("https://api.unsplash.com/search/photos", params={"query": query, "per_page": limit}, headers={"Authorization": f"Client-ID {key}"})
                if r.status_code == 200:
                    for p in r.json().get("results", []):
                        images.append({"source": "unsplash", "url": p["urls"]["regular"], "thumb": p["urls"]["small"], "page": p["links"]["html"], "credit": (p.get("user") or {}).get("name"), "licence": "Unsplash License (credit the photographer)", "alt": p.get("alt_description")})
                else:
                    errors.append(f"unsplash: HTTP {r.status_code}")
            except httpx.HTTPError as exc:
                errors.append(f"unsplash: {exc}")
        if not images:
            try:
                r = await client.get("https://api.openverse.org/v1/images/", params={"q": query, "page_size": limit, "license_type": "commercial"})
                if r.status_code == 200:
                    for p in r.json().get("results", []):
                        images.append({"source": "openverse", "url": p.get("url"), "thumb": p.get("thumbnail"), "page": p.get("foreign_landing_url"), "credit": p.get("creator"), "licence": f"{(p.get('license') or '').upper()} {p.get('license_version') or ''}".strip(), "attribution": p.get("attribution"), "alt": p.get("title")})
                else:
                    errors.append(f"openverse: HTTP {r.status_code}")
            except httpx.HTTPError as exc:
                errors.append(f"openverse: {exc}")
    finally:
        if own:
            await client.aclose()
    return {"query": query, "images": images[:limit], "errors": errors, "note": "Always keep the credit and licence with the image."}
