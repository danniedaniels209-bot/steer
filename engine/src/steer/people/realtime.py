"""First-frame authenticated, process-local realtime transport."""
import asyncio
import json
from contextlib import suppress

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select

from steer.auth.service import authenticate
from steer.llm.context import user_scope

from . import calls, conversations, profiles
from .models import BOT_ID, Member, PeopleProfile

router = APIRouter()
MAX_FRAME = 65536


class Frame(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: str = Field(max_length=40)
    conversation_id: str | None = Field(default=None, max_length=32)
    active: bool = True
    delivered_seq: int | None = Field(default=None, ge=0)
    read_seq: int | None = Field(default=None, ge=0)
    call_id: str | None = Field(default=None, max_length=32)
    target_id: str | None = Field(default=None, max_length=64)
    kind: str | None = Field(default=None, max_length=16)
    payload: dict | None = None


async def receive_json(socket):
    raw = await socket.receive_text()
    if len(raw.encode("utf-8")) > MAX_FRAME:
        await socket.close(code=1009)
        raise WebSocketDisconnect(1009)
    try:
        value = json.loads(raw)
    except (ValueError, RecursionError):
        raise HTTPException(422, "invalid JSON frame") from None
    if not isinstance(value, dict):
        raise HTTPException(422, "frame must be an object")
    return value


async def authenticated(app, token):
    async with app.db.session_factory() as session:
        return await authenticate(session, app.engines["auth"], token)


async def handle_frame(engine, user, data, *, _prevalidated=None):
    if _prevalidated is None:
        engine.limiter.check(user, "ws-event", 180)
        frame = Frame.model_validate(data)
    else:
        frame = _prevalidated
    if frame.type == "ping":
        return {"type": "pong"}
    async with engine.app.db.session_factory() as session:
        if frame.type == "call.signal":
            if not all((frame.call_id, frame.target_id, frame.kind)) or frame.payload is None:
                raise HTTPException(422, "signal fields missing")
            engine.limiter.check(user, "signal", 180)
            event = await calls.signal(session, user, frame.call_id, frame.target_id, frame.kind, frame.payload)
            if frame.target_id == BOT_ID:
                await engine.dispatch_steer_signal(event)
            else:
                engine.broker.publish(frame.target_id, event)
            return {"type": "ack", "event": frame.type}
        if not frame.conversation_id:
            raise HTTPException(422, "conversation_id required")
        await conversations.membership(session, frame.conversation_id, user, write=frame.type == "typing")
        if frame.type == "typing":
            engine.limiter.check(user, "typing", 30)
            await engine.conversation_event(frame.conversation_id, user,
                {"type": "typing", "user_id": user, "active": frame.active})
        elif frame.type == "read":
            result = await conversations.receipt(session, user, frame.conversation_id, frame.delivered_seq, frame.read_seq)
            await session.commit()
            await engine.conversation_event(frame.conversation_id, user, {"type": "read", **result})
        elif frame.type == "presence":
            person = await profiles.require_profile(session, user)
            if person.share_presence:
                await engine.conversation_event(frame.conversation_id, user,
                    {"type": "presence", "user_id": user, "online": True})
        elif frame.type == "presence.get":
            peers = (await session.scalars(select(PeopleProfile).join(Member, Member.user_id == PeopleProfile.user_id)
                .where(Member.conversation_id == frame.conversation_id, Member.state == "active",
                       PeopleProfile.share_presence.is_(True)))).all()
            result = []
            for peer in peers:
                if peer.user_id == BOT_ID or await profiles.blocked(session, user, peer.user_id):
                    continue
                if peer.user_id != user and not await profiles.connected(session, user, peer.user_id):
                    continue
                result.append({"user_id": peer.user_id, "online": bool(engine.broker.subscribers.get(peer.user_id))})
            return {"type": "presence", "conversation_id": frame.conversation_id, "members": result}
        else:
            raise HTTPException(422, "unsupported event")
    return {"type": "ack", "event": frame.type}


async def resolve_event(engine, user, event):
    if event["type"] == "resync.required":
        return event
    if event["type"] == "presence.snapshot":
        try:
            return await handle_frame(engine, user, {"type": "presence.get", "conversation_id": event["conversation_id"]})
        except HTTPException:
            return None
    async with engine.app.db.session_factory() as session:
        try:
            if event["type"].startswith("message."):
                message = await conversations.get_message(session, user, event["message_id"])
                return {"type": event["type"], "conversation_id": message.conversation_id,
                        "message": await conversations.message_dict(session, message, user)}
            if event["type"].startswith("call."):
                terminal = event["type"] in ("call.ended", "call.missed")
                call, _ = await calls.authorized(session, user, event["call_id"], terminal=terminal)
                if event["type"] == "call.signal":
                    await calls.signal(session, event["actor_id"], call.id, user, event["kind"], event["payload"])
                    return event
                return {"type": event["type"], "call": await calls.as_dict(session, call, user)}
            await conversations.membership(session, event["conversation_id"], user)
            if await profiles.blocked(session, user, event["actor_id"]):
                return None
            await conversations.membership(session, event["conversation_id"], event["actor_id"])
            if event["type"] == "presence":
                person = await session.get(PeopleProfile, event["actor_id"])
                if person is None or not person.share_presence:
                    return None
                if event["actor_id"] != user and not await profiles.connected(session, user, event["actor_id"]):
                    return None
            return event
        except HTTPException:
            return None


async def presence_changed(engine, user, online):
    async with engine.app.db.session_factory() as session:
        person = await session.get(PeopleProfile, user)
        if person is None or not person.share_presence:
            return
        ids = list((await session.scalars(select(Member.conversation_id).where(Member.user_id == user,
            Member.state == "active").limit(100))).all())
    for room_id in ids:
        await engine.conversation_event(room_id, user, {"type": "presence", "user_id": user, "online": online})


@router.websocket("/v1/ws")
async def websocket(socket: WebSocket):
    app = socket.app.state.ctx
    engine = app.engines["people"]
    await socket.accept()
    queue, user, tasks = None, None, []
    try:
        if socket.query_params:
            await socket.close(code=4400)
            return
        ip = socket.client.host if socket.client else "unknown"
        engine.limiter.check(ip, "ws-auth", 30)
        auth = await asyncio.wait_for(receive_json(socket), 10)
        if set(auth) != {"type", "token"} or auth["type"] != "auth" or not isinstance(auth["token"], str) or len(auth["token"]) > 8192:
            await socket.close(code=4401)
            return
        token = auth["token"]
        user = await authenticated(app, token)  # Deliberately excludes legacy dev identity.
        queue = engine.broker.subscribe(user)
        await socket.send_json({"type": "auth.ok", "user_id": user})
        await presence_changed(engine, user, True)

        async def receive():
            bad_frames = 0
            while True:
                try:
                    raw = await socket.receive_text()
                    # Rate-limit and parse/validate cheaply BEFORE hitting the database.
                    engine.limiter.check(user, "ws-event", 180)
                    if len(raw.encode("utf-8")) > MAX_FRAME:
                        await socket.close(code=1009)
                        raise WebSocketDisconnect(1009)
                    try:
                        data = json.loads(raw)
                    except (ValueError, RecursionError):
                        raise HTTPException(422, "invalid JSON frame") from None
                    if not isinstance(data, dict):
                        raise HTTPException(422, "frame must be an object")
                    frame = Frame.model_validate(data)
                    bad_frames = 0
                    await authenticated(app, token)  # Revocation/account deletion/expiration apply immediately.
                    with user_scope(user):
                        result = await handle_frame(engine, user, data, _prevalidated=frame)
                    if result.get("type") == "presence" and "members" in result:
                        result = {"type": "presence.snapshot", "conversation_id": result["conversation_id"]}
                    engine.broker.publish(user, result)
                except ValidationError:
                    bad_frames += 1
                    await socket.send_json({"type": "error", "status": 422, "detail": "invalid event fields"})
                    if bad_frames >= 5:
                        await socket.close(code=1008)
                        return
                except HTTPException as exc:
                    if exc.status_code in (401, 403):
                        await socket.close(code=4401)
                        return
                    if exc.status_code == 422:
                        bad_frames += 1
                    await socket.send_json({"type": "error", "status": exc.status_code, "detail": exc.detail})
                    if bad_frames >= 5:
                        await socket.close(code=1008)
                        return

        async def send():
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), 30)
                except asyncio.TimeoutError:
                    event = None
                try:
                    await authenticated(app, token)
                except HTTPException:
                    await socket.close(code=4401)
                    return
                if event is None:
                    continue
                if event["type"] in ("ack", "pong", "error"):
                    payload = event
                else:
                    payload = await resolve_event(engine, user, event)
                if payload is not None:
                    await socket.send_json(jsonable_encoder(payload))
                if event["type"] == "resync.required":
                    await socket.close(code=4410)
                    return

        tasks = [asyncio.create_task(receive()), asyncio.create_task(send())]
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    except (HTTPException, asyncio.TimeoutError, ValueError):
        with suppress(RuntimeError):
            await socket.close(code=4401)
    except (WebSocketDisconnect, RuntimeError, KeyError):
        pass
    finally:
        for task in tasks:
            task.cancel()
        for task in tasks:
            with suppress(asyncio.CancelledError, WebSocketDisconnect, RuntimeError):
                await task
        if queue is not None:
            engine.broker.unsubscribe(user, queue)
            if not engine.broker.subscribers.get(user):
                await presence_changed(engine, user, False)
