import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, update

from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow

from . import service
from .config import MAX_RAW_BYTES
from .crypto import digest, verify
from .models import InboundMessage

router = APIRouter(tags=["inbound email"])


def engine_for(app):
    return app.engines["inbound"]


class AddressPatch(BaseModel):
    enabled: bool | None = None
    instruction: str | None = Field(default=None, min_length=1, max_length=1500)


@router.get("/v1/inbound/address")
async def get_address(response: Response, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    return service.address_dict(engine_for(app), await service.address_for(s, user))


@router.post("/v1/inbound/address", status_code=201)
async def create_address(response: Response, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    engine = engine_for(app)
    return service.address_dict(engine, await service.rotate_address(engine, s, user))


@router.post("/v1/inbound/address/rotate", status_code=201)
async def rotate_address(response: Response, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    engine = engine_for(app)
    engine.limiter.check(user, "rotate-inbound-address", 5, 3600)
    return service.address_dict(engine, await service.rotate_address(engine, s, user, rotate=True))


@router.patch("/v1/inbound/address")
async def patch_address(body: AddressPatch, response: Response, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    row = await service.address_for(s, user)
    if row is None:
        raise HTTPException(404, "forwarding address not configured")
    if body.enabled is not None:
        row.enabled = body.enabled
        if not row.enabled:
            await service.cancel_queued(s, row)
    if body.instruction is not None:
        if not body.instruction.strip():
            raise HTTPException(422, "instruction cannot be blank")
        row.instruction = body.instruction.strip()
    await s.commit()
    return service.address_dict(engine_for(app), row)


@router.get("/v1/inbound/messages")
async def list_messages(response: Response, limit: int = 50, before: str | None = None, s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    q = select(InboundMessage).where(InboundMessage.user_id == user)
    if before:
        cursor = await s.get(InboundMessage, before)
        if cursor is None or cursor.user_id != user:
            raise HTTPException(422, "invalid cursor")
        from sqlalchemy import or_, and_
        q = q.where(or_(InboundMessage.created_at < cursor.created_at,
                        and_(InboundMessage.created_at == cursor.created_at, InboundMessage.id < cursor.id)))
    return [row.to_dict() for row in (await s.scalars(q.order_by(InboundMessage.created_at.desc(), InboundMessage.id.desc())
        .limit(min(max(limit, 1), 100)))).all()]


@router.get("/v1/inbound/messages/{message_id}")
async def get_message(message_id: str, response: Response, s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    row = await s.get(InboundMessage, message_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "message not found")
    return row.to_dict()


@router.delete("/v1/inbound/messages/{message_id}", status_code=204)
async def delete_message(message_id: str, s=Depends(get_session), user=Depends(current_user)):
    row = await s.get(InboundMessage, message_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "message not found")
    if row.status in ("running", "ingesting"):
        raise HTTPException(409, "message is processing; check its agent run before deleting")
    # Keep the delivery tombstone for replay protection; Documents and AgentRun have independent lifetimes.
    changed = await s.execute(update(InboundMessage).where(InboundMessage.id == message_id,
        InboundMessage.user_id == user, InboundMessage.status.not_in(("running", "ingesting")))
        .values(status="deleted", payload_ciphertext="", subject="", sender="", attachments=[], warnings=[],
                run_id=None, error_code=None, finished_at=utcnow()).execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise HTTPException(409, "message is processing; check its agent run before deleting")
    await s.commit()
    return Response(status_code=204)


@router.post("/hooks/inbound/email", status_code=202)
async def inbound_hook(request: Request, app=Depends(get_app), s=Depends(get_session)):
    engine = engine_for(app)
    domain = service.ready(engine)
    headers = request.headers
    timestamp, event, signed = (headers.get(name, "") for name in ("X-Steer-Timestamp", "X-Steer-Event-Id", "X-Steer-Signature"))
    recipient, sender = headers.get("X-Steer-To", ""), headers.get("X-Steer-From", "")
    if len(recipient) > 320 or len(sender) > 320 or re.search(r"[\x00-\x20\x7f]", recipient + sender):
        raise HTTPException(401, "invalid relay authentication")
    if recipient != recipient.lower() or not recipient.endswith("@" + domain) or recipient.count("@") != 1:
        raise HTTPException(401, "invalid relay authentication")
    caller = request.client.host if request.client else "unknown"
    engine.limiter.check(caller + ":" + digest(recipient.encode()), "relay-http", 60)
    try:
        length = int(headers.get("Content-Length", "0"))
    except ValueError:
        raise HTTPException(400, "invalid content length") from None
    if length < 0 or length > MAX_RAW_BYTES:
        raise HTTPException(413, "email exceeds 8 MiB")
    if headers.get("Content-Encoding", "identity").lower() != "identity":
        raise HTTPException(415, "compressed relay requests are not supported")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > MAX_RAW_BYTES:
            raise HTTPException(413, "email exceeds 8 MiB")
        raw.extend(chunk)
    if not raw:
        raise HTTPException(422, "empty email")
    raw = bytes(raw)
    verify(engine.settings.inbound_relay_secret.get_secret_value(), timestamp, event, recipient, sender, raw, signed)
    job, duplicate = await service.accept(engine, s, recipient, sender, raw, event)
    engine.wake()
    return {"id": job.id, "status": job.status, "duplicate": duplicate}
