"""Search service: search + scrape, with a small cache so the agent does not refetch the same page."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field

import httpx

from steer.llm.context import current_user_id

from .providers import Provider, Result, SearchError, TavilyProvider, default_providers
from .scraper import USER_AGENT, Page, ScrapeError, Scraper


OWN_KEY_NOTICES = {
    "key_rejected": "Your Tavily key was rejected, so the free search was used. Check the key in Me › Web search.",
    "usage_limit": "Your free Tavily searches for this month are used up (they reset on the 1st). Using the free search for now.",
    "rate_limited": "Tavily is busy for your key. Used the free search this time.",
    "no_internet": "Couldn't reach Tavily. Used the free search this time.",
}


def _notice(has_key: bool, own_error: str | None) -> str | None:
    if own_error:
        return OWN_KEY_NOTICES.get(own_error, "Your Tavily key didn't work this time, so the free search was used.")
    if not has_key:
        return "Tip: add your own free Tavily key in Me › Web search for better, faster results."
    return None


@dataclass
class _Cached:
    value: object
    at: float


@dataclass
class SearchService:
    providers: list[Provider] = field(default_factory=default_providers)
    client: httpx.AsyncClient | None = None
    cache_ttl_s: float = 600.0
    _cache: dict[str, _Cached] = field(default_factory=dict)
    keys: object | None = None  # SearchKeyStore: each user's own Tavily key (search/userkeys.py)

    def __post_init__(self) -> None:
        if self.client is None:
            from .safe_net import safe_transport

            self.client = httpx.AsyncClient(follow_redirects=False, headers={"User-Agent": USER_AGENT}, transport=safe_transport())
        self.scraper = Scraper(client=self.client)

    def _get(self, key: str):
        c = self._cache.get(key)
        if c and time.monotonic() - c.at < self.cache_ttl_s:
            return c.value
        return None

    def _put(self, key: str, value) -> None:
        if len(self._cache) > 500:
            self._cache.clear()
        self._cache[key] = _Cached(value, time.monotonic())

    def _owner_tavily_keys(self, user_id: str | None) -> list[str]:
        """The owner's own Tavily keys from .env (TAVILY_API_KEYS, comma-separated), rotated so usage spreads across them.
        Nobody else can use them: other users add their own key in Me › Web search."""
        import os

        from steer.llm.keys_policy import may_use_shared

        if not may_use_shared(user_id):
            return []
        keys = [k.strip() for k in os.environ.get("TAVILY_API_KEYS", "").split(",") if k.strip()]
        if not keys:
            return []
        self._tavily_turn = (getattr(self, "_tavily_turn", -1) + 1) % len(keys)
        return keys[self._tavily_turn:] + keys[:self._tavily_turn]

    async def search(self, query: str, max_results: int = 5, user_id: str | None = None) -> tuple[list[Result], list[str]]:
        out = await self.search_detailed(query, max_results, user_id)
        return out["results"], out["provider_errors"]

    async def search_detailed(self, query: str, max_results: int = 5, user_id: str | None = None) -> dict:
        """results, provider_errors, used ("your_key" | "free"), notice (plain message for the app, or None),
        own_key_error (code when the user's key failed: key_rejected, usage_limit, rate_limited, no_internet)."""
        user_id = user_id or current_user_id()
        secret = await self.keys.active_secret(user_id) if self.keys is not None else None
        chain: list[tuple[Provider, bool]] = [(TavilyProvider(api_key=secret), True)] if secret else []
        chain += [(TavilyProvider(api_key=k), False) for k in self._owner_tavily_keys(user_id)]
        chain += [(p, False) for p in self.providers]
        key = f"s:{'own' if secret else 'free'}:{query}:{max_results}"
        if (hit := self._get(key)) is not None:
            return {"results": hit, "provider_errors": [], "used": "your_key" if secret else "free", "notice": None, "own_key_error": None}
        errors: list[str] = []
        own_error: str | None = None
        for p, own in chain:
            try:
                results = await p.search(query, max_results, self.client)
            except SearchError as exc:
                errors.append(("your key: " if own else "") + str(exc))
                if own:
                    own_error = exc.code
                continue
            if results:
                self._put(key, results)
                return {"results": results, "provider_errors": errors, "used": "your_key" if own else "free",
                        "notice": _notice(secret is not None, own_error), "own_key_error": own_error}
            errors.append(f"{p.name}: no results")
        return {"results": [], "provider_errors": errors, "used": None, "notice": _notice(secret is not None, own_error), "own_key_error": own_error}

    async def fetch(self, url: str) -> Page:
        key = f"p:{url}"
        if (hit := self._get(key)) is not None:
            return hit
        page = await self.scraper.fetch(url)
        self._put(key, page)
        return page

    async def search_and_read(self, query: str, max_results: int = 3, max_chars: int = 3000) -> dict:
        """Search, then scrape the top results in parallel. The agent's one-call research tool."""
        results, errors = await self.search(query, max_results)
        pages = await asyncio.gather(*(self.fetch(r.url) for r in results), return_exceptions=True)
        out = []
        for r, p in zip(results, pages):
            item = r.to_dict()
            if isinstance(p, Page):
                item["content"] = p.to_dict(max_chars)["text"]
            elif isinstance(p, ScrapeError):
                item["content_error"] = str(p)
            elif isinstance(p, Exception):
                item["content_error"] = f"{type(p).__name__}: {p}"
            out.append(item)
        return {"query": query, "results": out, "provider_errors": errors}

    async def aclose(self) -> None:
        if self.client:
            await self.client.aclose()
