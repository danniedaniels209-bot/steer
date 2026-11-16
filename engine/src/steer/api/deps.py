"""FastAPI dependencies shared by every engine's router."""

from __future__ import annotations

from collections.abc import AsyncIterator

from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from steer.app_context import AppContext


def get_app(request: Request) -> AppContext:
    return request.app.state.ctx


async def get_session(app: AppContext = Depends(get_app)) -> AsyncIterator[AsyncSession]:
    async with app.db.session_factory() as s:
        yield s


async def current_user(
    app: AppContext = Depends(get_app),
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
) -> str:
    """JWT/device authentication, with explicit development-only legacy access."""
    import hmac

    from steer.auth.config import AuthSettings
    from steer.auth.service import authenticate, get_engine, unauthorized
    from steer.llm.context import set_current_user

    # Clear inherited identity before validation; only authenticated callers may select personal AI keys.
    set_current_user(None)

    scheme, _, token = (authorization or "").partition(" ")
    token = token.strip()
    if scheme.casefold() != "bearer" or not token:
        raise unauthorized()
    engine = app.engines.get("auth")
    settings = engine.settings if engine else AuthSettings()
    if settings.auth_mode == "dev" and hmac.compare_digest(token.encode(), app.settings.api_token.encode()):
        if not x_user_id:
            raise HTTPException(status_code=400, detail="X-User-Id header required")
        from steer.auth.service import ensure_not_suspended

        async with app.db.session_factory() as session:
            await ensure_not_suspended(session, x_user_id)  # [admin hook]
        set_current_user(x_user_id)
        return x_user_id
    engine = get_engine(app)
    async with app.db.session_factory() as session:
        user_id = await authenticate(session, engine, token)
    set_current_user(user_id)
    return user_id
