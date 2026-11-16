"""Who may use the server's own keys (the ones in .env).

Rule (owner's decision): keys in the server's .env belong to the platform owner ONLY. Everyone else brings their own
keys (My AI keys: NVIDIA, OpenRouter, Groq, Tavily...). So AI chat, FLUX images, voice and web search fall back to the
server's keys only for the owner's account(s); any other user without their own key gets a clear "add your own key"
message and a step-by-step guide.

Setting: STEER_SHARED_KEYS = "owner" (default: only STEER_ADMIN_USER_IDS may use .env keys)
                             "everyone" (old behaviour; only for a private single-family server)
Background work (night shift, briefings, a business's customer-care AI) runs as that user, so it uses their keys too.
"""

from __future__ import annotations

_allowed: set[str] | None = None  # None = everyone may use shared keys (library default, tests)


def configure(mode: str, owner_ids: set[str]) -> None:
    global _allowed
    _allowed = None if (mode or "owner").strip().lower() == "everyone" else set(owner_ids)


def reset() -> None:
    global _allowed
    _allowed = None


def may_use_shared(user_id: str | None) -> bool:
    if _allowed is None:
        return True
    return bool(user_id) and user_id in _allowed


NO_OWN_KEY = "uses only your own keys: add your own API key in Me › My AI keys"
