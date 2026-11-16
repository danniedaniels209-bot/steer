import hashlib
import hmac
import json
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import select

from steer.api.deps import current_user, get_app, get_session
from steer.auth.provider_api import PrivateValidationRoute
from steer.support.models import SupportWorkspace

from . import service, webhooks
from .credentials import connection_scope
from .models import ChannelConnection, ChannelInbox, ChannelOutbox
from .transports import ChannelFailure, verify_meta_signature

router = APIRouter(tags=["support channels"], route_class=PrivateValidationRoute)


class WhatsAppIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    phone_number_id: str = Field(pattern=r"^[0-9]{5,30}$")
    access_token: SecretStr = Field(min_length=8, max_length=4096)
    app_secret: SecretStr = Field(min_length=16, max_length=128)
    verify_token: SecretStr = Field(min_length=20, max_length=256)
    api_version: str = Field(pattern=r"^v[0-9]{1,3}\.0$")
    owner_template: str | None = Field(default=None, pattern=r"^[a-z0-9_]{1,512}$")
    template_language: str = Field(default="en_US", pattern=r"^[a-z]{2,3}(?:_[A-Z]{2})?$")


class TelegramIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bot_token: SecretStr = Field(min_length=25, max_length=130)
    webhook_secret: SecretStr = Field(min_length=20, max_length=256)


def engine(app):
    result = app.engines.get("support_channels")
    if result is None:
        raise HTTPException(503, "support channel processing unavailable")
    return result


@router.put("/v1/support/workspaces/{workspace_id}/channels/whatsapp")
async def whatsapp(workspace_id: str, body: WhatsAppIn, response: Response, app=Depends(get_app),
                    actor=Depends(current_user), session=Depends(get_session)):
    response.headers["Cache-Control"] = "no-store"
    ws = await service.manage(session, workspace_id, actor)
    channels = engine(app)
    channels.cipher.cipher()
    channels.limiter.check(actor, "channel-config", 10)
    try:
        await channels.transport.verify_whatsapp(body.phone_number_id, body.access_token.get_secret_value(), body.api_version)
    except ChannelFailure:
        raise HTTPException(502, "could not verify the WhatsApp business number and credentials") from None
    row = await service.configure(session, channels, ws, "whatsapp", body.phone_number_id,
        {"access_token": body.access_token.get_secret_value(), "app_secret": body.app_secret.get_secret_value(),
         "verify_token": body.verify_token.get_secret_value()},
        {"api_version": body.api_version, "owner_template": body.owner_template, "template_language": body.template_language})
    await session.commit()
    return service.metadata(row, app.settings.public_base_url)


@router.put("/v1/support/workspaces/{workspace_id}/channels/telegram")
async def telegram(workspace_id: str, body: TelegramIn, response: Response, app=Depends(get_app),
                    actor=Depends(current_user), session=Depends(get_session)):
    response.headers["Cache-Control"] = "no-store"
    ws = await service.manage(session, workspace_id, actor)
    channels = engine(app)
    channels.cipher.cipher()
    channels.limiter.check(actor, "channel-config", 10)
    try:
        bot_id = await channels.transport.verify_telegram(body.bot_token.get_secret_value())
    except ChannelFailure:
        raise HTTPException(502, "could not verify the Telegram business bot") from None
    secret = body.webhook_secret.get_secret_value()
    import re
    if not re.fullmatch(r"[A-Za-z0-9_-]{20,256}", secret):
        raise HTTPException(422, "webhook secret must use letters, numbers, underscores or hyphens")
    row = await service.configure(session, channels, ws, "telegram", bot_id,
        {"bot_token": body.bot_token.get_secret_value(), "webhook_secret": secret}, {})
    await session.commit()
    return service.metadata(row, app.settings.public_base_url)


@router.get("/v1/support/workspaces/{workspace_id}/channels")
async def listing(workspace_id: str, response: Response, app=Depends(get_app), actor=Depends(current_user), session=Depends(get_session)):
    response.headers["Cache-Control"] = "no-store"
    await service.manage(session, workspace_id, actor)
    rows = (await session.scalars(select(ChannelConnection).where(ChannelConnection.workspace_id == workspace_id))).all()
    return [service.metadata(row, app.settings.public_base_url) for row in rows]


@router.delete("/v1/support/workspaces/{workspace_id}/channels/{channel}", status_code=204)
async def revoke(workspace_id: str, channel: Literal["whatsapp", "telegram"], actor=Depends(current_user), session=Depends(get_session)):
    await service.manage(session, workspace_id, actor)
    row = await session.scalar(select(ChannelConnection).where(ChannelConnection.workspace_id == workspace_id,
        ChannelConnection.channel == channel))
    if row is None:
        raise HTTPException(404, "channel not found")
    await service.revoke(session, row)
    await session.commit()
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@router.get("/v1/support/workspaces/{workspace_id}/channels/delivery/status")
async def delivery_status(workspace_id: str, limit: int = Query(default=50, ge=1, le=100),
                           actor=Depends(current_user), session=Depends(get_session)):
    await service.manage(session, workspace_id, actor)
    rows = (await session.scalars(select(ChannelOutbox).where(ChannelOutbox.workspace_id == workspace_id)
        .order_by(ChannelOutbox.created_at.desc()).limit(limit))).all()
    return [{"id": row.id, "message_id": row.message_id, "status": row.status, "error_code": row.error_code,
             "attempts": row.attempts, "updated_at": row.updated_at} for row in rows]


async def hook_connection(session, connection_id):
    row = await session.get(ChannelConnection, connection_id)
    if row is None or not row.enabled:
        raise HTTPException(404, "channel not found")
    return row


@router.get("/hooks/support/{connection_id}")
async def verify_hook(connection_id: str, request: Request, app=Depends(get_app), session=Depends(get_session)):
    row = await hook_connection(session, connection_id)
    if row.channel != "whatsapp":
        raise HTTPException(404, "not found")
    caller = request.client.host if request.client else "unknown"
    engine(app).limiter.check(row.id + ":" + caller, "channel-verify", 30)
    credentials = engine(app).cipher.open(connection_scope(row), row.credential_ciphertext)
    params = request.query_params
    provided = params.get("hub.verify_token", "")
    if params.get("hub.mode") != "subscribe" or not hmac.compare_digest(provided.encode(), credentials["verify_token"].encode()):
        raise HTTPException(403, "verification failed")
    challenge = params.get("hub.challenge", "")
    if not challenge.isdigit() or len(challenge) > 100:
        raise HTTPException(422, "invalid challenge")
    return Response(challenge, media_type="text/plain", headers={"Cache-Control": "no-store"})


@router.post("/hooks/support/{connection_id}")
async def webhook(connection_id: str, request: Request, app=Depends(get_app), session=Depends(get_session)):
    row = await hook_connection(session, connection_id)
    channels = engine(app)
    channels.limiter.check(row.id, "webhook", 300)
    credentials = channels.cipher.open(connection_scope(row), row.credential_ciphertext)
    raw = await webhooks.body_bytes(request)
    if row.channel == "whatsapp":
        valid = verify_meta_signature(credentials["app_secret"], raw, request.headers.get("x-hub-signature-256"))
    else:
        provided = request.headers.get("x-telegram-bot-api-secret-token", "")
        valid = hmac.compare_digest(provided.encode(), credentials["webhook_secret"].encode())
    if not valid:
        raise HTTPException(403, "invalid webhook signature")
    try:
        data = json.loads(raw)
    except (ValueError, RecursionError):
        raise HTTPException(422, "invalid webhook JSON") from None
    try:
        events = webhooks.whatsapp_events(row, data) if row.channel == "whatsapp" else webhooks.telegram_events(data)
    except ChannelFailure:
        raise HTTPException(422, "invalid sender") from None
    accepted = 0
    for event_id, payload in events:
        accepted += await service.persist_event(session, channels, row, event_id, payload)
    await session.commit()
    channels.wake()
    return {"ok": True, "accepted": accepted}


from .realtime import router as realtime_router

router.include_router(realtime_router)
