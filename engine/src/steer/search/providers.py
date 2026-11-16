"""Search providers. All free.

- duckduckgo: scrapes the DuckDuckGo HTML results page. No key, works out of the box. Default.
- searxng:    a self-hosted SearXNG instance (SEARXNG_URL). No key, no limits.
- tavily:     Tavily API, 1,000 free searches a month per account, returns page content too. Each user adds their
              own key in the app (Me › Web search); a shared server key (TAVILY_API_KEY) is only used if listed in SEARCH_PROVIDERS.

The engine tries providers in order and falls back to the next on failure.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from urllib.parse import parse_qs, unquote, urlparse

import httpx
from bs4 import BeautifulSoup

from .scraper import USER_AGENT


class SearchError(Exception):
    def __init__(self, message: str, code: str = "provider_down"):
        super().__init__(message)
        self.code = code  # key_rejected | usage_limit | rate_limited | no_internet | no_key | provider_down


@dataclass
class Result:
    title: str
    url: str
    snippet: str
    source: str
    content: str | None = None

    def to_dict(self) -> dict:
        d = {"title": self.title, "url": self.url, "snippet": self.snippet, "source": self.source}
        if self.content:
            d["content"] = self.content
        return d


class Provider:
    name = "base"

    async def search(self, query: str, max_results: int, client: httpx.AsyncClient) -> list[Result]:
        raise NotImplementedError


def _ddg_target(href: str) -> str:
    """DuckDuckGo wraps result links as /l/?uddg=<encoded url>."""
    if href.startswith("//"):
        href = "https:" + href
    parsed = urlparse(href)
    if "duckduckgo.com" in parsed.netloc and parsed.path.startswith("/l/"):
        target = parse_qs(parsed.query).get("uddg", [""])[0]
        return unquote(target)
    return href


class DuckDuckGoProvider(Provider):
    name = "duckduckgo"
    url = "https://html.duckduckgo.com/html/"

    async def search(self, query, max_results, client):
        try:
            resp = await client.post(self.url, data={"q": query, "kl": "wt-wt"}, headers={"User-Agent": USER_AGENT}, timeout=20)
        except httpx.HTTPError as exc:
            raise SearchError(f"duckduckgo: {exc}") from exc
        if resp.status_code != 200:
            raise SearchError(f"duckduckgo: HTTP {resp.status_code}")
        return parse_ddg_html(resp.text, max_results)


def parse_ddg_html(html: str, max_results: int) -> list[Result]:
    soup = BeautifulSoup(html, "lxml")
    out = []
    for r in soup.select(".result"):
        a = r.select_one("a.result__a")
        if not a or not a.get("href"):
            continue
        url = _ddg_target(a["href"])
        if not url.startswith("http") or "duckduckgo.com" in urlparse(url).netloc:
            continue
        snippet_el = r.select_one(".result__snippet")
        snippet = " ".join(snippet_el.get_text(" ", strip=True).split()) if snippet_el else ""
        out.append(Result(title=a.get_text(" ", strip=True), url=url, snippet=snippet, source="duckduckgo"))
        if len(out) >= max_results:
            break
    return out


@dataclass
class SearxngProvider(Provider):
    name = "searxng"
    base_url: str = field(default_factory=lambda: os.environ.get("SEARXNG_URL", ""))

    async def search(self, query, max_results, client):
        if not self.base_url:
            raise SearchError("searxng: SEARXNG_URL not set")
        try:
            resp = await client.get(self.base_url.rstrip("/") + "/search", params={"q": query, "format": "json"}, timeout=20)
        except httpx.HTTPError as exc:
            raise SearchError(f"searxng: {exc}") from exc
        if resp.status_code != 200:
            raise SearchError(f"searxng: HTTP {resp.status_code}")
        data = resp.json()
        return [
            Result(title=r.get("title", ""), url=r["url"], snippet=r.get("content", ""), source="searxng")
            for r in data.get("results", [])[:max_results]
            if r.get("url")
        ]


@dataclass
class TavilyProvider(Provider):
    name = "tavily"
    api_key: str = field(default_factory=lambda: os.environ.get("TAVILY_API_KEY", ""))

    async def search(self, query, max_results, client):
        if not self.api_key:
            raise SearchError("tavily: TAVILY_API_KEY not set", "no_key")
        try:
            resp = await client.post(
                "https://api.tavily.com/search",
                json={"api_key": self.api_key, "query": query, "max_results": max_results, "include_answer": False},
                timeout=30,
            )
        except httpx.HTTPError as exc:
            raise SearchError(f"tavily: {exc}", "no_internet") from exc
        if resp.status_code != 200:
            code = {401: "key_rejected", 403: "key_rejected", 429: "rate_limited", 432: "usage_limit", 433: "usage_limit"}.get(resp.status_code, "provider_down")
            raise SearchError(f"tavily: HTTP {resp.status_code}", code)
        return [
            Result(title=r.get("title", ""), url=r["url"], snippet=r.get("content", "")[:300], source="tavily", content=r.get("content"))
            for r in resp.json().get("results", [])
            if r.get("url")
        ]


def default_providers() -> list[Provider]:
    """The server's shared chain, used after the signed-in user's own Tavily key (search/userkeys.py).
    Order from SEARCH_PROVIDERS env (comma-separated), default: searxng,duckduckgo. Tavily is NOT shared by default:
    each user brings their own free key, and the owner's TAVILY_API_KEYS are used only for the owner (search/service.py).
    "tavily" in SEARCH_PROVIDERS is ignored so a server key can never be shared with everyone.
    Providers without credentials fail fast and the next one is tried, so duckduckgo always works."""
    names = [n.strip() for n in os.environ.get("SEARCH_PROVIDERS", "searxng,duckduckgo").split(",") if n.strip()]
    table = {"duckduckgo": DuckDuckGoProvider, "searxng": SearxngProvider}  # no shared tavily: owner-only rule
    providers = [table[n]() for n in names if n in table]
    if not any(p.name == "duckduckgo" for p in providers):
        providers.append(DuckDuckGoProvider())
    return providers


_WS = re.compile(r"\s+")
