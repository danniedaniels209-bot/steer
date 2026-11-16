"""Who the current AI call is for, carried implicitly through async code.

The gateway uses this when a caller does not pass user_id, so a user's own provider keys (BYOK) apply to every
AI call made on their behalf, including engine services that call app.gateway directly.

    from steer.llm.context import user_scope
    with user_scope(user_id):
        await app.gateway.chat(...)      # uses this user's keys first

The agent runtime and the approval path set it automatically. Scheduler jobs and API handlers should wrap work in
user_scope(user_id) (or call set_current_user in the auth dependency). An explicit user_id argument always wins.
"""

from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from typing import Iterator

_current_user: ContextVar[str | None] = ContextVar("steer_current_user", default=None)


def current_user_id() -> str | None:
    return _current_user.get()


def set_current_user(user_id: str | None) -> None:
    """Set for the rest of the current task/context (e.g. inside a FastAPI dependency)."""
    _current_user.set(user_id or None)


@contextmanager
def user_scope(user_id: str | None) -> Iterator[None]:
    token = _current_user.set(user_id or None)
    try:
        yield
    finally:
        _current_user.reset(token)
