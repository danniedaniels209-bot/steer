"""WebRTC signaling state only. SDP, ICE and media are never persisted."""
import base64
import hashlib
import hmac
import os
import time
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from steer.auth.service import aware
from steer.db import utcnow

from . import conversations, profiles
from .models import BOT_ID, Call, CallMember, Member


async def authorized(session, actor, call_id, *, terminal=False):
    call = await session.get(Call, call_id)
    participant = await session.scalar(select(CallMember).where(CallMember.call_id == call_id, CallMember.user_id == actor))
    if call is None or participant is None:
        raise HTTPException(404, "call not found")
    await conversations.membership(session, call.conversation_id, actor, write=not terminal, allow_blocked=terminal)
    if not terminal:
        others = (await session.scalars(select(CallMember.user_id).where(CallMember.call_id == call_id,
            CallMember.state.in_(("accepted", "invited"))))).all()
        for other in others:
            if await profiles.blocked(session, actor, other):
                raise HTTPException(404, "call not found")
    return call, participant


async def as_dict(session, call, viewer):
    participants = (await session.scalars(select(CallMember).where(CallMember.call_id == call.id))).all()
    result = []
    for participant in participants:
        if not await profiles.blocked(session, viewer, participant.user_id):
            result.append({"user_id": participant.user_id, "state": participant.state})
    return {"id": call.id, "conversation_id": call.conversation_id,
        "user_id": None if await profiles.blocked(session, viewer, call.user_id) else call.user_id,
        "media": call.media, "status": call.status, "created_at": call.created_at,
        "expires_at": call.expires_at, "started_at": call.started_at, "ended_at": call.ended_at,
        "end_reason": call.end_reason, "participants": result}


async def prepare(session, actor, conversation_id, media="audio", participant_ids=None):
    """Validate a prospective call without ringing anyone.

    The agent tool uses this before returning a phone ``client_action``.  The
    normal call endpoint calls it again immediately before persisting the call,
    so membership/block changes between approval and execution stay safe.
    """
    room, _ = await conversations.membership(session, conversation_id, actor, write=True)
    active = list((await session.scalars(select(Member.user_id).where(Member.conversation_id == room.id,
        Member.state == "active", Member.role.in_(("owner", "admin", "member"))))).all())
    ids = list(dict.fromkeys([actor, *(participant_ids if participant_ids is not None else active)]))
    if not 2 <= len(ids) <= 8:
        raise HTTPException(422, "calls need 2 to 8 active participants; choose participants for larger groups")
    if media not in ("audio", "video") or any(user not in active for user in ids):
        raise HTTPException(404, "call participants unavailable")
    for index, user in enumerate(ids):
        for other in ids[index + 1:]:
            if await profiles.blocked(session, user, other):
                raise HTTPException(404, "call participants unavailable")
    if room.kind == "direct" and BOT_ID not in ids and not room.request_accepted and not await profiles.connected(session, *ids):
        raise HTTPException(403, "connect or accept the message request before calling")
    return room, ids


CALL_DECLINE_COOLDOWN_SECONDS = 30


async def create(session, actor, conversation_id, media="audio", participant_ids=None, *, enforce_cooldown=True):
    room, ids = await prepare(session, actor, conversation_id, media, participant_ids)
    if enforce_cooldown:
        targets = [uid for uid in ids if uid != actor and uid != BOT_ID]
        if targets:
            cutoff = utcnow() - timedelta(seconds=CALL_DECLINE_COOLDOWN_SECONDS)
            declined = await session.scalar(
                select(CallMember.id)
                .join(Call, Call.id == CallMember.call_id)
                .where(
                    Call.user_id == actor,
                    CallMember.user_id.in_(targets),
                    CallMember.state == "declined",
                    CallMember.updated_at >= cutoff,
                )
                .limit(1)
            )
            if declined is not None:
                raise HTTPException(429, "call was declined recently; wait before calling again")
    call = Call(user_id=actor, conversation_id=room.id, active_key=room.id, media=media,
                expires_at=utcnow() + timedelta(seconds=45))
    session.add(call)
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "a call is already in progress") from None
    session.add_all([CallMember(call_id=call.id, user_id=user,
        state="accepted" if user == actor else "invited") for user in ids])
    await session.flush()
    return call


async def finish(session, call, reason, status="ended"):
    changed = await session.execute(update(Call).where(Call.id == call.id, Call.status.in_(("ringing", "active")))
        .values(status=status, active_key=None, ended_at=utcnow(), end_reason=reason)
        .execution_options(synchronize_session=False))
    if changed.rowcount:
        await session.execute(update(CallMember).where(CallMember.call_id == call.id,
            CallMember.state.in_(("invited", "accepted")))
            .values(state="missed" if status == "missed" else "left", updated_at=utcnow()))
    await session.refresh(call)
    return call


async def action(session, actor, call_id, decision):
    call, member = await authorized(session, actor, call_id, terminal=decision in ("end", "cancel"))
    if call.status not in ("ringing", "active"):
        raise HTTPException(409, "call has ended")
    if call.status == "ringing" and aware(call.expires_at) <= utcnow():
        await finish(session, call, "timeout", "missed")
        await session.commit()
        raise HTTPException(409, "call has expired")
    if decision in ("accept", "decline") and member.state == "invited" and aware(call.expires_at) <= utcnow():
        member.state, member.updated_at = "missed", utcnow()
        await session.commit()
        raise HTTPException(409, "call invitation has expired")
    if decision in ("accept", "decline"):
        changed = await session.execute(update(CallMember).where(CallMember.id == member.id, CallMember.state == "invited")
            .values(state="accepted" if decision == "accept" else "declined", updated_at=utcnow())
            .execution_options(synchronize_session=False))
        if changed.rowcount != 1:
            raise HTTPException(409, "invitation is no longer pending")
        if decision == "accept":
            changed = await session.execute(update(Call).where(Call.id == call.id,
                Call.status.in_(("ringing", "active"))).values(status="active", started_at=call.started_at or utcnow())
                .execution_options(synchronize_session=False))
            if changed.rowcount != 1:
                raise HTTPException(409, "call has ended")
            await session.refresh(call)
        else:
            remaining = list((await session.scalars(select(CallMember.state).where(CallMember.call_id == call.id))).all())
            if "invited" not in remaining and remaining.count("accepted") < 2:
                await finish(session, call, "declined")
    elif decision == "cancel":
        if actor != call.user_id or call.status != "ringing":
            raise HTTPException(403, "only the caller can cancel a ringing call")
        await finish(session, call, "cancelled")
    elif decision == "end":
        if member.state != "accepted":
            raise HTTPException(403, "join the call before ending it")
        member.state, member.updated_at = "left", utcnow()
        await session.flush()
        remaining = list((await session.scalars(select(CallMember.state).where(CallMember.call_id == call.id))).all())
        if remaining.count("accepted") + remaining.count("invited") < 2 or remaining.count("accepted") < 1:
            await finish(session, call, "hangup")
    else:
        raise HTTPException(422, "invalid call action")
    return call


async def signal(session, actor, call_id, target, kind, payload):
    call, sender = await authorized(session, actor, call_id)
    if call.status != "active" or sender.state != "accepted":
        raise HTTPException(409, "join an active call before signaling")
    recipient = await session.scalar(select(CallMember).where(CallMember.call_id == call_id,
        CallMember.user_id == target, CallMember.state == "accepted"))
    if recipient is None or target == actor:
        raise HTTPException(404, "recipient unavailable")
    await conversations.membership(session, call.conversation_id, target, write=True)
    if kind not in ("offer", "answer", "ice") or not isinstance(payload, dict):
        raise HTTPException(422, "invalid signal")
    # Payload is deliberately transient and opaque; peers validate SDP/candidates themselves.
    return {"type": "call.signal", "call_id": call.id, "conversation_id": call.conversation_id,
            "actor_id": actor, "target_id": target, "kind": kind, "payload": payload}


async def history(session, actor, conversation_id, before=None, limit=30):
    await conversations.membership(session, conversation_id, actor)
    query = select(Call).join(CallMember, CallMember.call_id == Call.id).where(
        Call.conversation_id == conversation_id, CallMember.user_id == actor)
    if before:
        anchor = await session.get(Call, before)
        if anchor is None or anchor.conversation_id != conversation_id:
            raise HTTPException(404, "history cursor not found")
        from sqlalchemy import and_, or_
        query = query.where(or_(Call.created_at < anchor.created_at,
            and_(Call.created_at == anchor.created_at, Call.id < anchor.id)))
    rows = list((await session.scalars(query.order_by(Call.created_at.desc(), Call.id.desc()).limit(limit + 1))).all())
    return {"calls": [await as_dict(session, row, actor) for row in rows[:limit]],
            "has_more": len(rows) > limit, "next_before": rows[limit - 1].id if len(rows) >= limit else None}


TURN_CREDENTIAL_TTL_SECONDS = 600


async def active_call_for_ice(session, actor, call_id=None):
    query = select(Call).join(CallMember, CallMember.call_id == Call.id).where(
        CallMember.user_id == actor,
        CallMember.state.in_(("invited", "accepted")),
        Call.status.in_(("ringing", "active")),
    )
    if call_id:
        query = query.where(Call.id == call_id)
    call = await session.scalar(query.order_by(Call.created_at.desc()).limit(1))
    if call is None:
        raise HTTPException(403, "active or ringing call required for ICE configuration")
    await authorized(session, actor, call.id)
    others = (await session.scalars(select(CallMember.user_id).where(
        CallMember.call_id == call.id, CallMember.user_id != actor, CallMember.user_id != BOT_ID,
        CallMember.state.in_(("invited", "accepted"))))).all()
    has_non_connection = False
    for other in others:
        if not await profiles.connected(session, actor, other):
            has_non_connection = True
            break
    return call, has_non_connection


def ice_config(*, user_id: str, relay_only: bool = False):
    urls = [value.strip() for value in os.getenv("STEER_TURN_URLS", "").split(",") if value.strip()]
    secret = os.getenv("STEER_TURN_SECRET", "") or os.getenv("STEER_TURN_CREDENTIAL", "")
    base_user = os.getenv("STEER_TURN_USERNAME", "").strip()
    turn_available = False
    turn_server = None
    ttl = None
    if urls:
        if not secret or any(not url.startswith(("turn:", "turns:")) for url in urls):
            raise HTTPException(503, "TURN configuration incomplete")
        expiry = int(time.time()) + TURN_CREDENTIAL_TTL_SECONDS
        turn_username = f"{expiry}:{base_user}:{user_id}" if base_user else f"{expiry}:{user_id}"
        turn_credential = base64.b64encode(
            hmac.new(secret.encode("utf-8"), turn_username.encode("utf-8"), hashlib.sha1).digest()
        ).decode("ascii")
        turn_server = {"urls": urls, "username": turn_username, "credential": turn_credential}
        turn_available = True
        ttl = TURN_CREDENTIAL_TTL_SECONDS
    effective_relay = bool(relay_only and turn_available)
    servers = [] if effective_relay else [{"urls": ["stun:stun.l.google.com:19302"]}]
    if turn_server is not None:
        servers.append(turn_server)
    return {
        "iceServers": servers,
        "turn_configured": turn_available,
        "privacy_relay_available": turn_available,
        "relay_only": effective_relay,
        "iceTransportPolicy": "relay" if effective_relay else "all",
        "credential_ttl_seconds": ttl,
    }
