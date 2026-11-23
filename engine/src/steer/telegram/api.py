"""FastAPI router for /v1/telegram."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service

router = APIRouter(prefix="/v1/telegram", tags=["telegram"])


class TelegramLinkIn(BaseModel):
    chat_id: str | None = None
    username: str | None = None
    first_name: str | None = None


class TelegramSendIn(BaseModel):
    text: str = Field(..., min_length=1)
    chat_id: str | None = None


@router.get("/status")
async def telegram_status_route(
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    tg_engine = app.engines.get("telegram")
    configured = bool(tg_engine.resolve_token()) if tg_engine is not None else False
    polling_active = bool(
        tg_engine is not None and tg_engine._poll_task is not None and not tg_engine._poll_task.done()
    )
    links = await service.list_links(s, user, active_only=True)
    return {
        "configured": configured,
        "polling_active": polling_active,
        "links": [lk.to_dict() for lk in links],
    }


from steer.people.engine import RateLimiter

# the Telegram bot is shared by everyone on this server: one account must not be able to use up its sending limit
_LIMITS = RateLimiter()


@router.post("/link")
async def link_telegram_chat_route(
    body: TelegramLinkIn | None = None,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    if body is not None and body.chat_id is not None and str(body.chat_id).strip():
        raise HTTPException(
            status_code=400,
            detail=(
                "Raw chat_id linking is disabled; request a verification code with an empty body "
                "and redeem it via /link <code> in private Telegram chat."
            ),
        )
    _LIMITS.check(user, "telegram.link", limit=5, window=600)
    challenge = await service.issue_link_challenge(s, user)
    await s.commit()
    return challenge


@router.delete("/link/{chat_id}")
async def unlink_telegram_chat_route(
    chat_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    removed = await service.unlink_chat(s, user, chat_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Telegram link not found")
    await s.commit()
    return {"unlinked": True, "chat_id": chat_id}


@router.post("/send")
async def send_telegram_test_route(
    body: TelegramSendIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    _LIMITS.check(user, "telegram.send", limit=10, window=60)
    tg_engine = app.engines.get("telegram")
    client = tg_engine.ensure_client() if tg_engine is not None else None
    if client is None:
        raise HTTPException(status_code=503, detail="Telegram bot token is not configured.")
    links = await service.list_links(s, user, active_only=True)
    if body.chat_id:
        targets = [lk for lk in links if lk.chat_id == body.chat_id]
        if not targets:
            raise HTTPException(status_code=404, detail="Specified chat_id is not linked to current user.")
    else:
        targets = links
    if not targets:
        raise HTTPException(status_code=400, detail="No active Telegram chats linked to current user.")

    sent = []
    for lk in targets:
        await client.send_message(lk.chat_id, body.text)
        sent.append(lk.chat_id)
    return {"sent_to": sent}
