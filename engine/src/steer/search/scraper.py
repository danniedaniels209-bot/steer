"""Python web scraper: fetch a page and extract readable text, title, links and metadata.

Pure httpx + BeautifulSoup, no browser. Respects a size cap, strips boilerplate (nav, scripts, ads),
and never follows redirects to private addresses.
"""

from __future__ import annotations

import ipaddress
import re
import socket
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

USER_AGENT = "Mozilla/5.0 (compatible; STEER-agent/0.1; +https://github.com/steer-app)"
MAX_BYTES = 2_000_000
STRIP_TAGS = ["script", "style", "noscript", "svg", "canvas", "iframe", "form", "button", "nav", "footer", "header", "aside"]
STRIP_ROLES = {"navigation", "banner", "contentinfo", "complementary", "advertisement"}
STRIP_CLASS_RE = re.compile(r"(nav|menu|footer|header|sidebar|cookie|banner|advert|promo|share|social|comment|breadcrumb|popup|modal)", re.I)


class ScrapeError(Exception):
    pass


@dataclass
class Page:
    url: str
    final_url: str
    title: str
    text: str
    description: str | None = None
    links: list[dict[str, str]] = field(default_factory=list)
    status: int = 200
    content_type: str = ""
    truncated: bool = False

    def to_dict(self, max_chars: int | None = None) -> dict:
        text = self.text
        truncated = self.truncated
        if max_chars and len(text) > max_chars:
            text, truncated = text[:max_chars].rsplit(" ", 1)[0] + " ...", True
        return {
            "url": self.final_url,
            "title": self.title,
            "description": self.description,
            "text": text,
            "links": self.links[:30],
            "truncated": truncated,
            "chars": len(self.text),
        }


def is_private_host(host: str) -> bool:
    """Block scraping of localhost and private networks (SSRF protection)."""
    if host in ("localhost",) or host.endswith(".local"):
        return True
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return True
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return True
    return False


def validate_url(url: str) -> str:
    url = url.strip()
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    parsed = urlparse(url)
    if not parsed.netloc:
        raise ScrapeError(f"invalid url: {url}")
    if is_private_host(parsed.hostname or ""):
        raise ScrapeError("refusing to fetch a private or local address")
    return url


def clean_text(text: str) -> str:
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text)
    return text.strip()


def extract(html: str, url: str) -> tuple[str, str, str | None, list[dict[str, str]]]:
    soup = BeautifulSoup(html, "lxml")
    title = (soup.title.string if soup.title and soup.title.string else "").strip()
    og = soup.find("meta", property="og:title")
    if not title and og and og.get("content"):
        title = og["content"].strip()
    desc_tag = soup.find("meta", attrs={"name": "description"}) or soup.find("meta", property="og:description")
    description = desc_tag.get("content", "").strip() if desc_tag else None

    for tag in soup(STRIP_TAGS):
        tag.decompose()
    for tag in soup.find_all(attrs={"role": True}):
        if tag.get("role") in STRIP_ROLES:
            tag.decompose()
    for tag in soup.find_all(class_=STRIP_CLASS_RE):
        tag.decompose()
    for tag in soup.find_all(id=STRIP_CLASS_RE):
        tag.decompose()

    root = soup.find("main") or soup.find("article") or soup.body or soup
    links = []
    seen = set()
    for a in root.find_all("a", href=True):
        href = urljoin(url, a["href"])
        label = " ".join(a.get_text(" ", strip=True).split())
        if href.startswith("http") and href not in seen and label:
            seen.add(href)
            links.append({"text": label[:120], "url": href})

    # Keep block structure: one line per block element.
    for br in root.find_all("br"):
        br.replace_with("\n")
    for block in root.find_all(["p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section", "article", "blockquote", "pre"]):
        block.insert_before("\n")
        block.insert_after("\n")
    for h in root.find_all(["h1", "h2", "h3"]):
        h.insert_before("\n## ")
    text = clean_text(root.get_text(" "))
    return title, text, description, links


class Scraper:
    def __init__(self, client: httpx.AsyncClient | None = None, timeout_s: float = 20.0, max_bytes: int = MAX_BYTES) -> None:
        self._client = client
        self.timeout_s = timeout_s
        self.max_bytes = max_bytes

    def _c(self) -> httpx.AsyncClient:
        if self._client is None:
            from .safe_net import safe_transport

            self._client = httpx.AsyncClient(follow_redirects=False, headers={"User-Agent": USER_AGENT, "Accept-Language": "en"},
                                             transport=safe_transport())
        return self._client

    async def fetch_bytes(self, url: str, max_bytes: int | None = None, *, strict_size: bool = False) -> tuple[str, int, str, bytes, bool, str | None]:
        """Raw GET with every redirect hop validated before it is requested, and a size cap.
        Returns (final_url, status, content_type, body, truncated, encoding). strict_size: raise instead of truncating."""
        url = validate_url(url)
        cap = max_bytes or self.max_bytes
        try:
            # Follow redirects by hand so every hop is validated BEFORE a request is sent to it.
            for _ in range(5):
                resp_cm = self._c().stream("GET", url, timeout=self.timeout_s, follow_redirects=False)
                resp = await resp_cm.__aenter__()
                if resp.status_code in (301, 302, 303, 307, 308) and resp.headers.get("location"):
                    await resp_cm.__aexit__(None, None, None)
                    url = validate_url(urljoin(url, resp.headers["location"]))
                    continue
                break
            else:
                raise ScrapeError("too many redirects")
            try:
                final = str(resp.url)
                ctype = resp.headers.get("content-type", "")
                declared = resp.headers.get("content-length")
                if strict_size and declared and declared.isdigit() and int(declared) > cap:
                    raise ScrapeError(f"file is too big ({int(declared) // 1_000_000} MB; limit {cap // 1_000_000} MB)")
                chunks, size, truncated = [], 0, False
                async for chunk in resp.aiter_bytes():
                    chunks.append(chunk)
                    size += len(chunk)
                    if size > cap:
                        truncated = True
                        break
                body = b"".join(chunks)
                status = resp.status_code
                encoding = resp.encoding
            finally:
                await resp_cm.__aexit__(None, None, None)
        except httpx.HTTPError as exc:
            raise ScrapeError(f"fetch failed: {exc}") from exc
        if status >= 400:
            raise ScrapeError(f"HTTP {status} for {url}")
        if truncated and strict_size:
            raise ScrapeError(f"file is too big (limit {cap // 1_000_000} MB)")
        return final, status, ctype, body, truncated, encoding

    async def fetch(self, url: str) -> Page:
        final, status, ctype, body, truncated, encoding = await self.fetch_bytes(url)
        if "html" in ctype or body.lstrip()[:1] == b"<":
            html = body.decode(encoding or "utf-8", errors="replace")
            title, text, desc, links = extract(html, final)
            return Page(url, final, title, text, desc, links, status, ctype, truncated)
        if ctype.startswith("text/") or "json" in ctype or "xml" in ctype:
            text = clean_text(body.decode("utf-8", errors="replace"))
            return Page(url, final, urlparse(final).path.rsplit("/", 1)[-1], text, None, [], status, ctype, truncated)
        raise ScrapeError(f"unsupported content type: {ctype or 'unknown'}")

    async def aclose(self) -> None:
        if self._client:
            await self._client.aclose()
