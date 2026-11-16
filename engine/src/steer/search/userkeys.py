"""Each user's own web search key (Tavily), stored encrypted, plus the in-app step-by-step guide.

Why per user: Tavily's free plan is 1,000 searches a month per account. If everyone shared one server key it would run
out in a day, so each person who wants better web search makes their own free key and pastes it into the app.
Without a key, search still works through the free fallback (SearXNG if the server has one, then DuckDuckGo), but
that fallback is slower, has no page content, and can be blocked when many people use one server.

Order for a signed-in user:  their own Tavily key  ->  the server chain (SEARCH_PROVIDERS)  ->  DuckDuckGo.
"""

from __future__ import annotations

import time
from datetime import datetime

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import Boolean, DateTime, String, UniqueConstraint, select
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

SEARCH_KEY_PROVIDERS = ("tavily",)
KEY_PREFIX = {"tavily": "tvly-"}

GUIDE = {
    "provider": "tavily",
    "title": "Get your free web search key (Tavily)",
    "why": "STEER searches the web with your own free Tavily key. You get 1,000 searches a month, no card needed. "
           "Your key is stored encrypted and only used for your searches.",
    "free_plan": "1,000 credits a month, resets on the 1st. A normal search uses 1 credit. No credit card.",
    "signup_url": "https://app.tavily.com",
    "steps": [
        {"n": 1, "title": "Open Tavily", "text": "Tap 'Open Tavily' below. It opens app.tavily.com in your browser.", "button": "Open Tavily"},
        {"n": 2, "title": "Create a free account", "text": "Tap Sign up and use your Google or GitHub account, or your email. No card is asked for."},
        {"n": 3, "title": "Find your API key", "text": "After signing in you land on the dashboard. Your key is in the 'API Keys' section. It starts with tvly-."},
        {"n": 4, "title": "Copy it", "text": "Tap the copy icon next to the key. Keep it private: anyone with it can use your searches."},
        {"n": 5, "title": "Paste it into STEER", "text": "Come back to STEER, paste the key into the box and tap 'Save and test'.", "button": "Save and test"},
        {"n": 6, "title": "Done", "text": "You'll see 'Working'. From now on your searches use your key. You can turn it off or remove it here at any time."},
    ],
    "tips": [
        "Optional: in Tavily you can set a monthly limit on the key so it never goes over.",
        "If searches stop working near the end of the month, your 1,000 free credits are used up. They come back on the 1st.",
        "Never share the key in a chat or screenshot.",
    ],
    "troubleshooting": {
        "key_rejected": "The key was wrong or deleted. Copy it again from app.tavily.com and save it.",
        "usage_limit": "This month's free searches are used up. They reset on the 1st, or upgrade in Tavily.",
        "rate_limited": "Too many searches at once. Wait a minute and try again.",
        "no_internet": "Couldn't reach Tavily. Check your connection.",
    },
}


class SearchKey(Base):
    __tablename__ = "search_keys"
    __table_args__ = (UniqueConstraint("user_id", "provider", name="uq_search_key_user_provider"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    provider: Mapped[str] = mapped_column(String(32), default="tavily")
    secret_enc: Mapped[str] = mapped_column(String(2000))
    last4: Mapped[str] = mapped_column(String(8), default="")
    label: Mapped[str] = mapped_column(String(80), default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    last_test_ok: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    last_test_message: Mapped[str] = mapped_column(String(300), default="")
    last_test_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {"provider": self.provider, "key_hint": f"{KEY_PREFIX.get(self.provider, '')}…{self.last4}", "label": self.label,
                "enabled": self.enabled, "last_test_ok": self.last_test_ok, "last_test_message": self.last_test_message,
                "last_test_at": self.last_test_at.isoformat() if self.last_test_at else None,
                "created_at": self.created_at.isoformat() if self.created_at else None}


class SearchKeyError(Exception):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


def validate_secret(provider: str, secret: str) -> str:
    if provider not in SEARCH_KEY_PROVIDERS:
        raise SearchKeyError(f"unknown search provider '{provider}' (supported: {', '.join(SEARCH_KEY_PROVIDERS)})")
    secret = (secret or "").strip()
    if not secret:
        raise SearchKeyError("paste your key first")
    if any(c.isspace() for c in secret) or len(secret) < 12 or len(secret) > 200:
        raise SearchKeyError("that doesn't look like a key; copy it again from app.tavily.com")
    prefix = KEY_PREFIX.get(provider)
    if prefix and not secret.startswith(prefix):
        raise SearchKeyError(f"Tavily keys start with {prefix}; copy the whole key from app.tavily.com")
    return secret


class SearchKeyStore:
    """Encrypted storage + a short per-user cache so every search doesn't hit the database."""

    def __init__(self, session_factory, secret_key: str, ttl_s: float = 60.0):
        self.session_factory = session_factory
        self.ttl_s = ttl_s
        self._cache: dict[str, tuple[float, str | None]] = {}
        self._cipher: Fernet | None = None
        self.set_secret(secret_key)

    def set_secret(self, secret_key: str) -> None:
        try:
            self._cipher = Fernet(secret_key.encode("ascii")) if secret_key else None
        except (ValueError, UnicodeError):
            self._cipher = None

    @property
    def available(self) -> bool:
        return self._cipher is not None

    def _need_cipher(self) -> Fernet:
        if self._cipher is None:
            raise SearchKeyError("this server can't store keys yet (STEER_SECRET_KEY is not set)", 503)
        return self._cipher

    def invalidate(self, user_id: str) -> None:
        self._cache.pop(user_id, None)

    async def get(self, s, user_id: str, provider: str = "tavily") -> SearchKey | None:
        return await s.scalar(select(SearchKey).where(SearchKey.user_id == user_id, SearchKey.provider == provider))

    async def save(self, s, user_id: str, provider: str, secret: str, label: str = "") -> SearchKey:
        secret = validate_secret(provider, secret)
        enc = self._need_cipher().encrypt(f"{user_id}:{provider}:{secret}".encode()).decode()
        row = await self.get(s, user_id, provider)
        if row is None:
            row = SearchKey(user_id=user_id, provider=provider, secret_enc=enc)
            s.add(row)
        row.secret_enc, row.last4, row.label, row.enabled = enc, secret[-4:], (label or "")[:80], True
        row.last_test_ok, row.last_test_message, row.last_test_at = None, "", None
        await s.flush()
        self.invalidate(user_id)
        return row

    def decrypt(self, row: SearchKey) -> str | None:
        if self._cipher is None:
            return None
        try:
            uid, provider, secret = self._cipher.decrypt(row.secret_enc.encode()).decode().split(":", 2)
        except (InvalidToken, ValueError, UnicodeError):
            return None
        return secret if uid == row.user_id and provider == row.provider else None  # bound to its owner

    async def active_secret(self, user_id: str | None, provider: str = "tavily") -> str | None:
        """The user's enabled key, or None. Never raises: search must keep working on the free fallback."""
        if not user_id or self._cipher is None:
            return None
        hit = self._cache.get(user_id)
        if hit and time.monotonic() - hit[0] < self.ttl_s:
            return hit[1]
        try:
            async with self.session_factory() as s:
                row = await self.get(s, user_id, provider)
                secret = self.decrypt(row) if row is not None and row.enabled else None
        except Exception:  # noqa: BLE001
            return None
        self._cache[user_id] = (time.monotonic(), secret)
        return secret
