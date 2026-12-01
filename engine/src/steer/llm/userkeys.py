"""Per-user provider keys: a user can plug in their own Gemini, OpenAI, xAI, OpenRouter, NIM, Groq, Mistral,
DeepSeek or any OpenAI-compatible key. Their calls then run on their key first, shared keys second.

Storage is NOT here (the auth package owns the encrypted table and API). The gateway only needs a callback:

    async def key_provider(user_id: str) -> list[UserKey]

Register it with gateway.set_key_provider(callback). Results are cached briefly per user.
Consumer subscriptions (ChatGPT Plus, Claude Pro, Gemini Advanced, SuperGrok) have no API and cannot be used.
"""

from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

# OpenAI-compatible endpoints only. Anthropic's native API differs and needs an adapter (not yet supported).
KNOWN_PROVIDERS: dict[str, dict[str, Any]] = {
    "openai": {"base_url": "https://api.openai.com/v1", "rpm": 60, "models": {"smart": "gpt-4.1", "fast": "gpt-4.1-mini", "embed": "text-embedding-3-small"}, "embed_input_type": False},
    "gemini": {"base_url": "https://generativelanguage.googleapis.com/v1beta/openai", "rpm": 15, "models": {"smart": "gemini-2.5-pro", "fast": "gemini-2.5-flash", "embed": "gemini-embedding-001"}, "embed_input_type": False},
    "xai": {"base_url": "https://api.x.ai/v1", "rpm": 60, "models": {"smart": "grok-4", "fast": "grok-4-fast"}, "embed_input_type": False},
    "openrouter": {"base_url": "https://openrouter.ai/api/v1", "rpm": 20, "models": {"smart": "meta-llama/llama-3.3-70b-instruct:free", "fast": "meta-llama/llama-3.3-70b-instruct:free"}, "embed_input_type": False},
    "nim": {"base_url": "https://integrate.api.nvidia.com/v1", "rpm": 40, "models": {"smart": "meta/llama-3.3-70b-instruct", "fast": "meta/llama-3.1-8b-instruct", "embed": "nvidia/nv-embedqa-e5-v5"}, "embed_input_type": True},
    "groq": {"base_url": "https://api.groq.com/openai/v1", "rpm": 30, "models": {"smart": "llama-3.3-70b-versatile", "fast": "llama-3.1-8b-instant"}, "embed_input_type": False},
    "mistral": {"base_url": "https://api.mistral.ai/v1", "rpm": 60, "models": {"smart": "mistral-large-latest", "fast": "mistral-small-latest", "embed": "mistral-embed"}, "embed_input_type": False},
    "deepseek": {"base_url": "https://api.deepseek.com/v1", "rpm": 60, "models": {"smart": "deepseek-chat", "fast": "deepseek-chat"}, "embed_input_type": False},
    "ollama": {"base_url": "http://localhost:11434/v1", "rpm": 600, "models": {"smart": "llama3.1", "fast": "llama3.2", "embed": "nomic-embed-text"}, "embed_input_type": False},
}
UNSUPPORTED_NOTE = {
    "anthropic": "Anthropic's API is not OpenAI-compatible; use it through OpenRouter for now.",
}


@dataclass
class UserKey:
    provider: str  # a KNOWN_PROVIDERS name, or "custom"
    secret: str = field(repr=False)
    base_url: str | None = None  # required for "custom"
    rpm: float | None = None
    models: dict[str, str] = field(default_factory=dict)  # route alias -> model id, overrides defaults
    label: str = ""
    enabled: bool = True
    priority: int = 100  # lower is tried first; lets the user choose which active key leads
    id: str = ""  # the stored key row, so a chosen key can lead for one kind of work

    def resolved(self) -> "UserKey":
        known = KNOWN_PROVIDERS.get(self.provider, {})
        base_url = self.base_url or known.get("base_url")
        if not base_url:
            raise ValueError(f"user key for '{self.provider}' needs a base_url")
        return UserKey(
            provider=self.provider,
            secret=self.secret,
            base_url=base_url.rstrip("/"),
            rpm=self.rpm or known.get("rpm", 30),
            models={**known.get("models", {}), **self.models},
            label=self.label,
            enabled=self.enabled,
            priority=self.priority,
            id=self.id,
        )

    def fingerprint(self) -> str:
        return hashlib.sha256(f"{self.provider}|{self.base_url}|{self.secret}".encode()).hexdigest()[:16]

    def embed_needs_input_type(self) -> bool:
        return bool(KNOWN_PROVIDERS.get(self.provider, {}).get("embed_input_type", False))


KeyProvider = Callable[[str], Awaitable[list[UserKey]]]


class UserKeyCache:
    """Caches each user's resolved keys for a short time so the DB is not hit on every call."""

    def __init__(self, provider: KeyProvider | None = None, ttl_s: float = 60.0) -> None:
        self.provider = provider
        self.ttl_s = ttl_s
        self._cache: dict[str, tuple[float, list[UserKey]]] = {}

    async def get(self, user_id: str) -> list[UserKey]:
        if self.provider is None or not user_id:
            return []
        hit = self._cache.get(user_id)
        now = time.monotonic()
        if hit and now - hit[0] < self.ttl_s:
            return hit[1]
        try:
            keys = [k.resolved() for k in await self.provider(user_id) if k.enabled]
        except Exception:  # noqa: BLE001 - a broken key store must not break AI calls
            keys = []
        self._cache[user_id] = (now, keys)
        return keys

    def invalidate(self, user_id: str | None = None) -> None:
        if user_id is None:
            self._cache.clear()
        else:
            self._cache.pop(user_id, None)
