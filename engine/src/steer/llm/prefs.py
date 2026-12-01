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
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, String
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, utcnow

ROUTES = ("smart", "fast", "embed")
MODEL_RE = re.compile(r"^[a-z][a-z0-9_-]{1,30}:[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,199}$")

# Image work has its own explicit choice: which service, which model ID on that service, and which of the
# person's own keys leads. "nim" is NVIDIA on build.nvidia.com; "openrouter" is openrouter.ai.
IMAGE_PROVIDERS = ("nim", "openrouter")
IMAGE_MODEL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/@+~-]{0,127}$")
KEY_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class AIPreferences(Base):
    __tablename__ = "ai_preferences"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    smart: Mapped[str | None] = mapped_column(String(240), nullable=True)
    fast: Mapped[str | None] = mapped_column(String(240), nullable=True)
    embed: Mapped[str | None] = mapped_column(String(240), nullable=True)
    own_keys_only: Mapped[bool] = mapped_column(Boolean, default=False)
    natural_voice: Mapped[bool] = mapped_column(Boolean, default=False)  # Fish Audio voice on/off
    # Image work: the service the person chose, the model ID they typed or picked on each service, and the
    # key each service should lead with (see llm/prefs.py IMAGE_PROVIDERS).
    image_provider: Mapped[str | None] = mapped_column(String(24), nullable=True)
    image_models: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=dict)
    image_keys: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=dict)
    image_fallback: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {"smart": self.smart, "fast": self.fast, "embed": self.embed, "own_keys_only": self.own_keys_only,
                "natural_voice": bool(self.natural_voice),
                "image": {"provider": self.image_provider, "models": dict(self.image_models or {}),
                          "keys": dict(self.image_keys or {}),
                          "fallback": True if self.image_fallback is None else bool(self.image_fallback)}}


class PrefsUnavailable(Exception):
    """Preferences could not be read. The gateway fails closed (own keys only) instead of spending shared keys."""


@dataclass
class Prefs:
    models: dict[str, str]
    own_keys_only: bool = False
    image_provider: str | None = None
    image_models: dict[str, str] = field(default_factory=dict)
    image_keys: dict[str, str] = field(default_factory=dict)
    image_fallback: bool = True


def validate_model(value: str | None) -> str | None:
    if value is None or str(value).strip() == "":
        return None
    v = str(value).strip()
    if not MODEL_RE.match(v):
        raise ValueError("model must look like provider:model-id, for example openrouter:anthropic/claude-sonnet-4")
    return v


def validate_image_provider(value: str | None) -> str | None:
    if value is None or str(value).strip() == "":
        return None
    v = str(value).strip().lower()
    if v not in IMAGE_PROVIDERS:
        raise ValueError("image provider must be nim (NVIDIA) or openrouter")
    return v


def validate_image_model(value: str | None) -> str | None:
    """A model ID exactly as the service writes it, e.g. flux.1-dev or google/gemini-2.5-flash-image."""
    if value is None or str(value).strip() == "":
        return None
    v = str(value).strip()
    if not IMAGE_MODEL_RE.match(v):
        raise ValueError("model ID must be 1-128 letters, numbers, dots, dashes, slashes, colons or underscores")
    return v


def validate_key_id(value: str | None) -> str | None:
    if value is None or str(value).strip() == "":
        return None
    v = str(value).strip()
    if not KEY_ID_RE.match(v):
        raise ValueError("key id is not valid")
    return v


def _flatten_image(data: dict) -> dict:
    """Accept both {"image": {"provider": ..., "models": {...}, "keys": {...}, "fallback": ...}} and the flat fields."""
    img = data.get("image")
    if not isinstance(img, dict):
        return data
    out = dict(data)
    if "provider" in img and "image_provider" not in out:
        out["image_provider"] = img["provider"]
    for provider in IMAGE_PROVIDERS:
        models = img.get("models")
        if isinstance(models, dict) and provider in models and f"image_model_{provider}" not in out:
            out[f"image_model_{provider}"] = models[provider]
        keys = img.get("keys")
        if isinstance(keys, dict) and provider in keys and f"image_key_{provider}" not in out:
            out[f"image_key_{provider}"] = keys[provider]
    if "fallback" in img and "image_fallback" not in out:
        out["image_fallback"] = img["fallback"]
    return out


async def get_prefs(s: AsyncSession, user_id: str) -> AIPreferences | None:
    return await s.get(AIPreferences, user_id)


async def set_prefs(s: AsyncSession, user_id: str, data: dict) -> AIPreferences:
    p = await s.get(AIPreferences, user_id)
    if p is None:
        p = AIPreferences(user_id=user_id)
        s.add(p)
    data = _flatten_image(data)
    for r in ROUTES:
        if r in data:
            setattr(p, r, validate_model(data[r]))
    if "own_keys_only" in data:
        p.own_keys_only = bool(data["own_keys_only"])
    if "natural_voice" in data:
        p.natural_voice = bool(data["natural_voice"])
    if "image_provider" in data:
        p.image_provider = validate_image_provider(data["image_provider"])
    if any(f"image_model_{provider}" in data for provider in IMAGE_PROVIDERS):
        models = dict(p.image_models or {})
        for provider in IMAGE_PROVIDERS:
            name = f"image_model_{provider}"
            if name in data:
                value = validate_image_model(data[name])
                if value:
                    models[provider] = value
                else:
                    models.pop(provider, None)
        p.image_models = models
    if any(f"image_key_{provider}" in data for provider in IMAGE_PROVIDERS):
        keys = dict(p.image_keys or {})
        for provider in IMAGE_PROVIDERS:
            name = f"image_key_{provider}"
            if name in data:
                value = validate_key_id(data[name])
                if value:
                    keys[provider] = value
                else:
                    keys.pop(provider, None)
        p.image_keys = keys
    if "image_fallback" in data:
        p.image_fallback = bool(data["image_fallback"])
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
        prefs = Prefs({r: getattr(row, r) for r in ROUTES if getattr(row, r)}, bool(row.own_keys_only),
                      row.image_provider, dict(row.image_models or {}), dict(row.image_keys or {}),
                      True if row.image_fallback is None else bool(row.image_fallback)) if row else None
        self._cache[user_id] = (now, prefs)
        return prefs

    def invalidate(self, user_id: str | None = None) -> None:
        if user_id is None:
            self._cache.clear()
        else:
            self._cache.pop(user_id, None)
