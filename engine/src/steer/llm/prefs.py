"""Per-user AI preferences: which model ID to use for each route, and whether to use only the user's own keys.

A model is written "provider:model-id", for example:
  openrouter:anthropic/claude-sonnet-4     gemini:gemini-2.5-pro     nim:meta/llama-3.3-70b-instruct
  groq:llama-3.3-70b-versatile             openai:gpt-4.1-mini        custom:my-model (a custom endpoint key)
The gateway tries the preferred model first (on the user's own key for that provider, or a shared key if STEER has one),
then the normal fallbacks, unless own_keys_only is on.
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import Boolean, DateTime, String
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, utcnow

ROUTES = ("smart", "fast", "embed")
MODEL_RE = re.compile(r"^[a-z][a-z0-9_-]{1,30}:[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,199}$")


class AIPreferences(Base):
    __tablename__ = "ai_preferences"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    smart: Mapped[str | None] = mapped_column(String(240), nullable=True)
    fast: Mapped[str | None] = mapped_column(String(240), nullable=True)
    embed: Mapped[str | None] = mapped_column(String(240), nullable=True)
    own_keys_only: Mapped[bool] = mapped_column(Boolean, default=False)
    natural_voice: Mapped[bool] = mapped_column(Boolean, default=False)  # Fish Audio voice on/off
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {"smart": self.smart, "fast": self.fast, "embed": self.embed, "own_keys_only": self.own_keys_only,
                "natural_voice": bool(self.natural_voice)}


class PrefsUnavailable(Exception):
    """Preferences could not be read. The gateway fails closed (own keys only) instead of spending shared keys."""


@dataclass
class Prefs:
    models: dict[str, str]
    own_keys_only: bool = False


def validate_model(value: str | None) -> str | None:
    if value is None or str(value).strip() == "":
        return None
    v = str(value).strip()
    if not MODEL_RE.match(v):
        raise ValueError("model must look like provider:model-id, for example openrouter:anthropic/claude-sonnet-4")
    return v


async def get_prefs(s: AsyncSession, user_id: str) -> AIPreferences | None:
    return await s.get(AIPreferences, user_id)


async def set_prefs(s: AsyncSession, user_id: str, data: dict) -> AIPreferences:
    p = await s.get(AIPreferences, user_id)
    if p is None:
        p = AIPreferences(user_id=user_id)
        s.add(p)
    for r in ROUTES:
        if r in data:
            setattr(p, r, validate_model(data[r]))
    if "own_keys_only" in data:
        p.own_keys_only = bool(data["own_keys_only"])
    if "natural_voice" in data:
        p.natural_voice = bool(data["natural_voice"])
    await s.flush()
    return p


class PrefsCache:
    def __init__(self, session_factory: async_sessionmaker | None = None, ttl_s: float = 30.0) -> None:
        self.session_factory = session_factory
        self.ttl_s = ttl_s
        self._cache: dict[str, tuple[float, Prefs | None]] = {}

    async def get(self, user_id: str | None) -> Prefs | None:
        if not user_id or self.session_factory is None:
            return None
        hit = self._cache.get(user_id)
        now = time.monotonic()
        if hit and now - hit[0] < self.ttl_s:
            return hit[1]
        try:
            async with self.session_factory() as s:
                row = await s.get(AIPreferences, user_id)
        except Exception as exc:  # noqa: BLE001 - do not cache failures; the caller fails closed
            raise PrefsUnavailable(str(exc)) from exc
        prefs = Prefs({r: getattr(row, r) for r in ROUTES if getattr(row, r)}, bool(row.own_keys_only)) if row else None
        self._cache[user_id] = (now, prefs)
        return prefs

    def invalidate(self, user_id: str | None = None) -> None:
        if user_id is None:
            self._cache.clear()
        else:
            self._cache.pop(user_id, None)
