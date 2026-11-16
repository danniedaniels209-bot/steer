"""Web tools beyond reading pages: download images and files, list a page's images/files/tables, crawl a small site,
and find openly licensed images.

Rules every function follows
- Every URL and every redirect hop is checked before it is requested: no localhost or private networks (SSRF).
- robots.txt is respected for the STEER user agent; Crawl-delay is honoured (capped).
- Downloads are capped (25 MB), only safe types are kept (images, PDF, Word, Excel, CSV, text), and the real type is
  decided from the file's bytes, not from the URL or the server's claim. SVG and HTML are never saved as files.
- Saved files go into the user's own Documents (so they can be searched, used in quizzes, or placed in PDFs/Word files),
  with the source URL and licence recorded for attribution.
"""

from __future__ import annotations

import asyncio
import io
import re
import time
import zipfile
from datetime import datetime
from typing import Any
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup
from sqlalchemy import DateTime, Integer, String, Text, select
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

from .scraper import USER_AGENT, ScrapeError, Scraper, validate_url

ROBOTS_AGENT = "STEER-agent"
MAX_DOWNLOAD = 25_000_000
MAX_UNZIPPED = 150_000_000
FILE_EXTS = (".pdf", ".docx", ".xlsx", ".csv", ".txt")
IMAGE_EXTS = (".jpg", ".jpeg", ".png", ".gif", ".webp")


class WebError(Exception):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


class WebDownload(Base):
    """Where a downloaded file came from (for credit/attribution and 'where did I get this?')."""

    __tablename__ = "web_downloads"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    document_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    final_url: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)  # image | pdf | docx | xlsx | csv | txt
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    licence: Mapped[str | None] = mapped_column(String(200), nullable=True)
    credit: Mapped[str | None] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def to_dict(self) -> dict:
        return {"id": self.id, "document_id": self.document_id, "url": self.url, "final_url": self.final_url, "kind": self.kind,
                "size_bytes": self.size_bytes, "licence": self.licence, "credit": self.credit,
                "created_at": self.created_at.isoformat() if self.created_at else None}


# ------------------------------------------------------------------------------------------------ type sniffing

def sniff(data: bytes, url: str, ctype: str) -> tuple[str, str, str] | None:
    """(kind, extension, mime) from the bytes. None = not a type we keep."""
    head = data[:16]
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image", ".png", "image/png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image", ".jpg", "image/jpeg"
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return "image", ".gif", "image/gif"
    if head[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image", ".webp", "image/webp"
    if head.startswith(b"%PDF-"):
        return "pdf", ".pdf", "application/pdf"
    if head.startswith(b"PK\x03\x04"):
        try:
            names = set(zipfile.ZipFile(io.BytesIO(data)).namelist())
        except zipfile.BadZipFile:
            return None
        if "word/document.xml" in names:
            return "docx", ".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        if "xl/workbook.xml" in names:
            return "xlsx", ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        return None
    low = data[:2048].lstrip().lower()
    if low.startswith((b"<!doctype", b"<html", b"<svg", b"<?xml", b"<script")):
        return None  # HTML/SVG/XML can carry scripts: never stored as a file
    path = urlparse(url).path.lower()
    if "csv" in ctype or path.endswith(".csv"):
        return "csv", ".csv", "text/csv"
    if ctype.startswith("text/plain") or path.endswith(".txt"):
        return "txt", ".txt", "text/plain"
    return None


def _zip_ok(data: bytes) -> bool:
    try:
        return sum(i.file_size for i in zipfile.ZipFile(io.BytesIO(data)).infolist()) <= MAX_UNZIPPED
    except zipfile.BadZipFile:
        return False


def _filename(url: str, ext: str, wanted: str | None) -> str:
    base = wanted or urlparse(url).path.rsplit("/", 1)[-1] or "download"
    base = re.sub(r"\.[A-Za-z0-9]{1,5}$", "", base)
    base = re.sub(r"[^A-Za-z0-9._ -]+", "_", base).strip("._ ")[:90] or "download"
    return base + ext


# ------------------------------------------------------------------------------------------------ the service

class WebTools:
    def __init__(self, scraper: Scraper, client: httpx.AsyncClient) -> None:
        self.scraper = scraper
        self.client = client
        self._robots: dict[str, tuple[float, RobotFileParser | None, float]] = {}
        self._recent: dict[str, list[float]] = {}

    # robots.txt -------------------------------------------------------------
    async def allowed(self, url: str) -> tuple[bool, float]:
        p = urlparse(url)
        origin = f"{p.scheme}://{p.netloc}"
        hit = self._robots.get(origin)
        if hit is None or time.monotonic() - hit[0] > 3600:
            parser: RobotFileParser | None = RobotFileParser()
            delay = 0.0
            try:
                _, status, _, body, _, enc = await self.scraper.fetch_bytes(origin + "/robots.txt", 500_000)
                parser.parse(body.decode(enc or "utf-8", errors="replace").splitlines())
                delay = float(parser.crawl_delay(ROBOTS_AGENT) or 0)
            except ScrapeError as exc:
                # No robots.txt (4xx) means everything is allowed; a server error means stay away for now.
                parser = None if re.search(r"HTTP 5\d\d", str(exc)) is None else RobotFileParser()
                if parser is not None:
                    parser.disallow_all = True
            hit = (time.monotonic(), parser, min(delay, 5.0))
            self._robots[origin] = hit
        _, parser, delay = hit
        return (True if parser is None else parser.can_fetch(ROBOTS_AGENT, url)), delay

    async def _guard(self, url: str) -> str:
        try:
            url = validate_url(url)
        except ScrapeError as exc:
            raise WebError(str(exc)) from exc
        ok, _ = await self.allowed(url)
        if not ok:
            raise WebError("this website asks automated tools not to fetch that page (robots.txt)", 403)
        return url

    def _rate(self, user_id: str, limit: int = 120, window: float = 3600) -> None:
        now = time.monotonic()
        if len(self._recent) > 10000:  # drop idle users so the map can't grow forever
            self._recent = {k: v for k, v in self._recent.items() if v and now - v[-1] < window}
        hits = [t for t in self._recent.get(user_id, []) if now - t < window]
        if len(hits) >= limit:
            raise WebError("download limit reached for this hour; try again later", 429)
        hits.append(now)
        self._recent[user_id] = hits

    async def _html(self, url: str, user_id: str | None = None) -> tuple[str, BeautifulSoup]:
        url = await self._guard(url)
        if user_id:
            self._rate(f"pages:{user_id}", limit=300)
        try:
            final, _, ctype, body, _, enc = await self.scraper.fetch_bytes(url, 3_000_000)
        except ScrapeError as exc:
            raise WebError(str(exc), 502) from exc
        if "html" not in ctype and not body.lstrip()[:1] == b"<":
            raise WebError("that link is not a web page")
        return final, BeautifulSoup(body.decode(enc or "utf-8", errors="replace"), "lxml")

    # download ---------------------------------------------------------------
    async def download(self, s, user_id: str, url: str, *, filename: str | None = None, licence: str | None = None,
                       credit: str | None = None, gateway: Any = None) -> dict[str, Any]:
        url = await self._guard(url)
        self._rate(user_id)
        try:
            final, _, ctype, data, _, _ = await self.scraper.fetch_bytes(url, MAX_DOWNLOAD, strict_size=True)
        except ScrapeError as exc:
            raise WebError(str(exc), 413 if "too big" in str(exc) else 502) from exc
        if not data:
            raise WebError("the link returned an empty file", 502)
        found = sniff(data, final, ctype.lower())
        if found is None:
            raise WebError("only images (JPG, PNG, GIF, WebP), PDF, Word, Excel, CSV and text files can be downloaded")
        kind, ext, mime = found
        if ext in (".docx", ".xlsx") and not _zip_ok(data):
            raise WebError("that file is not a valid or safe Office file")
        if kind == "image":
            from PIL import Image

            try:
                with Image.open(io.BytesIO(data)) as im:
                    im.verify()
            except Exception as exc:  # noqa: BLE001
                raise WebError("that image is damaged or not a real image") from exc
        from steer.documents.service import ingest_document

        try:
            doc = await ingest_document(s, user_id, _filename(final, ext, filename), data, mime_type=mime, gateway=gateway)
        except (ValueError, RuntimeError) as exc:
            raise WebError(f"couldn't save the file: {exc}") from exc
        rec = WebDownload(user_id=user_id, document_id=doc.id, url=url, final_url=final, kind=kind, size_bytes=len(data),
                          licence=(licence or "")[:200] or None, credit=(credit or "")[:300] or None)
        s.add(rec)
        await s.flush()
        return {"document_id": doc.id, "filename": doc.filename, "kind": kind, "size_bytes": len(data), "source": rec.to_dict(),
                "note": "Saved to the user's Documents. Use ![caption](document:" + doc.id + ") to put an image in a PDF/Word file."
                        + ("" if licence else " Check the source page for the licence before reusing it publicly.")}

    # page contents ---------------------------------------------------------
    async def page_images(self, url: str, limit: int = 60, user_id: str | None = None) -> dict[str, Any]:
        final, soup = await self._html(url, user_id)
        out, seen = [], set()

        def add(src: str | None, alt: str = "", w: Any = None, h: Any = None) -> None:
            if not src or src.startswith("data:"):
                return
            full = urljoin(final, src.strip())
            if not full.startswith("http") or full in seen:
                return
            try:
                if (w and int(str(w).rstrip("px")) <= 2) or (h and int(str(h).rstrip("px")) <= 2):
                    return  # tracking pixels
            except ValueError:
                pass
            seen.add(full)
            out.append({"url": full, "alt": (alt or "").strip()[:200]})

        og = soup.find("meta", property="og:image")
        if og and og.get("content"):
            add(og["content"], "page preview image")
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src") or img.get("data-original")
            srcset = img.get("srcset") or img.get("data-srcset")
            if srcset:
                best = max((c.strip().split(" ") for c in srcset.split(",") if c.strip()),
                           key=lambda c: float(re.sub(r"[^\d.]", "", c[1]) or 0) if len(c) > 1 else 0, default=None)
                if best:
                    src = best[0]
            add(src, img.get("alt", ""), img.get("width"), img.get("height"))
            if len(out) >= limit:
                break
        return {"page": final, "images": out, "count": len(out)}

    async def page_files(self, url: str, limit: int = 100, user_id: str | None = None) -> dict[str, Any]:
        final, soup = await self._html(url, user_id)
        out, seen = [], set()
        for a in soup.find_all("a", href=True):
            full = urljoin(final, a["href"].strip())
            path = urlparse(full).path.lower()
            if full.startswith("http") and path.endswith(FILE_EXTS + IMAGE_EXTS) and full not in seen:
                seen.add(full)
                out.append({"url": full, "text": " ".join(a.get_text(" ", strip=True).split())[:160], "type": path.rsplit(".", 1)[-1]})
                if len(out) >= limit:
                    break
        return {"page": final, "files": out, "count": len(out)}

    async def page_tables(self, url: str, max_tables: int = 20, max_rows: int = 500, user_id: str | None = None) -> dict[str, Any]:
        final, soup = await self._html(url, user_id)
        tables = []
        for t in soup.find_all("table")[:max_tables]:
            rows = []
            for tr in t.find_all("tr"):
                cells = []
                for c in tr.find_all(["th", "td"]):
                    text = " ".join(c.get_text(" ", strip=True).split())[:500]
                    try:
                        span = min(int(c.get("colspan", 1)), 20)
                    except ValueError:
                        span = 1
                    cells += [text] * span
                if any(cells):
                    rows.append(cells)
                if len(rows) > max_rows:
                    break
            if not rows:
                continue
            first = t.find("tr")
            has_header = bool(t.find("thead")) or (first is not None and first.find("th") is not None and first.find("td") is None)
            headers, body = (rows[0], rows[1:]) if has_header else ([f"Column {i + 1}" for i in range(max(len(r) for r in rows))], rows)
            cap = t.find("caption")
            tables.append({"index": len(tables), "caption": cap.get_text(" ", strip=True)[:200] if cap else "",
                           "headers": headers, "rows": body[:max_rows], "row_count": len(body)})
        return {"page": final, "tables": tables, "count": len(tables)}

    async def crawl(self, url: str, max_pages: int = 10, path_prefix: str | None = None, max_chars: int = 4000,
                    user_id: str | None = None) -> dict[str, Any]:
        """Read up to max_pages pages of ONE website (same host), breadth first, politely."""
        start = await self._guard(url)
        host = urlparse(start).netloc
        prefix = path_prefix or ""
        queue, seen, pages, skipped = [start], {start}, [], []
        max_pages = max(1, min(int(max_pages), 25))
        while queue and len(pages) < max_pages:
            u = queue.pop(0)
            ok, delay = await self.allowed(u)
            if not ok:
                skipped.append({"url": u, "reason": "robots.txt"})
                continue
            if user_id:
                self._rate(f"pages:{user_id}", limit=300)
            if pages:
                await asyncio.sleep(max(delay, 0.5))
            try:
                page = await self.scraper.fetch(u)
            except ScrapeError as exc:
                skipped.append({"url": u, "reason": str(exc)[:120]})
                continue
            pages.append({"url": page.final_url, "title": page.title, "text": page.text[:max_chars]})
            for link in page.links:
                v = link["url"].split("#", 1)[0]
                pu = urlparse(v)
                if pu.netloc == host and pu.path.startswith(prefix) and v not in seen and not pu.path.lower().endswith(FILE_EXTS + IMAGE_EXTS):
                    seen.add(v)
                    queue.append(v)
        return {"start": start, "pages": pages, "skipped": skipped[:20], "pages_read": len(pages)}

    # openly licensed images -------------------------------------------------
    async def image_search(self, query: str, limit: int = 8, source: str = "any") -> dict[str, Any]:
        from steer.content.service import find_images

        limit = max(1, min(int(limit), 20))
        results, errors = [], []
        if source in ("any", "openverse"):
            got = await find_images(query, limit, client=self.client)
            results += got.get("images", [])
            errors += got.get("errors", [])
        if source in ("any", "commons") and len(results) < limit:
            try:
                r = await self.client.get("https://commons.wikimedia.org/w/api.php", timeout=20, params={
                    "action": "query", "format": "json", "generator": "search", "gsrsearch": f"filetype:bitmap {query}",
                    "gsrnamespace": 6, "gsrlimit": limit, "prop": "imageinfo", "iiprop": "url|extmetadata|mime", "iiurlwidth": 1024})
                if r.status_code == 200:
                    for page in (r.json().get("query", {}).get("pages", {}) or {}).values():
                        info = (page.get("imageinfo") or [{}])[0]
                        meta = info.get("extmetadata") or {}
                        artist = BeautifulSoup((meta.get("Artist") or {}).get("value", ""), "lxml").get_text(" ", strip=True)
                        results.append({"source": "wikimedia_commons", "url": info.get("thumburl") or info.get("url"), "original": info.get("url"),
                                        "page": info.get("descriptionurl"), "credit": artist[:200],
                                        "licence": (meta.get("LicenseShortName") or {}).get("value", ""), "alt": page.get("title", "").removeprefix("File:")})
                else:
                    errors.append(f"commons: HTTP {r.status_code}")
            except (httpx.HTTPError, ValueError) as exc:
                errors.append(f"commons: {exc}")
        return {"query": query, "images": results[:limit], "errors": errors,
                "note": "Openly licensed images. Credit the creator and licence when you use them; download with web_download."}


async def list_downloads(s, user_id: str, limit: int = 50) -> list[WebDownload]:
    q = select(WebDownload).where(WebDownload.user_id == user_id).order_by(WebDownload.created_at.desc()).limit(max(1, min(limit, 200)))
    return list((await s.scalars(q)).all())


def build_web(scraper: Scraper, client: httpx.AsyncClient) -> WebTools:
    return WebTools(scraper, client)


__all__ = ["WebTools", "WebError", "WebDownload", "sniff", "list_downloads", "USER_AGENT"]
