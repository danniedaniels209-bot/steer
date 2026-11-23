import asyncio
import json
from contextlib import asynccontextmanager
from datetime import timedelta

import pytest
from fastapi import HTTPException, WebSocket

from steer.auth.models import User
from steer.auth.service import create_api_key, issue_tokens
from steer.db import utcnow
from steer.people.models import Call, PeopleProfile
from steer.people.realtime import handle_frame, resolve_event, websocket
from tests.test_people_identity import actor, auth_env, people
from tests.test_people_conversations import connect, group, join, send


async def tokens(app, user="u1"):
    async with app.db.session_factory() as session:
        account = await session.get(User, user)
        pair = await issue_tokens(session, app.engines["auth"], account)
        _, device = await create_api_key(session, user, "Test", 1)
    return pair["access_token"], device


@asynccontextmanager
async def socket_client(app, token, query=b""):
    incoming, outgoing = asyncio.Queue(), asyncio.Queue()
    web = type("App", (), {"state": type("State", (), {"ctx": app})()})()
    scope = {"type": "websocket", "path": "/v1/ws", "query_string": query,
             "headers": [], "client": ("127.0.0.1", 1234), "server": ("test", 80), "scheme": "ws", "app": web}
    socket = WebSocket(scope, incoming.get, outgoing.put)
    await incoming.put({"type": "websocket.connect"})
    await incoming.put({"type": "websocket.receive", "text": json.dumps({"type": "auth", "token": token})})
    task = asyncio.create_task(websocket(socket))
    assert (await asyncio.wait_for(outgoing.get(), 5))["type"] == "websocket.accept"
    try:
        yield incoming, outgoing, task
    finally:
        if not task.done():
            await incoming.put({"type": "websocket.disconnect", "code": 1000})
        await asyncio.wait_for(task, 5)


async def frame(queue):
    value = await asyncio.wait_for(queue.get(), 5)
    return json.loads(value["text"]) if value["type"] == "websocket.send" else value


async def test_first_frame_jwt_device_and_query_rejection(people):
    app, _ = people
    jwt, device = await tokens(app)
    for token in (jwt, device):
        async with socket_client(app, token) as (incoming, outgoing, _):
            assert (await frame(outgoing))["type"] == "auth.ok"
            await incoming.put({"type": "websocket.receive", "text": '{"type":"ping"}'})
            assert (await frame(outgoing))["type"] == "pong"
    for token, query in (("test-token", b""), (jwt, b"token=private"), ("bad", b"")):
        async with socket_client(app, token, query) as (_, outgoing, _):
            assert (await frame(outgoing))["type"] == "websocket.close"


async def test_socket_delivery_uses_fresh_membership_and_block_checks(people):
    app, client = people
    room = await group(client)
    await join(client, room)
    jwt, _ = await tokens(app, "u2")
    async with socket_client(app, jwt) as (incoming, outgoing, _):
        assert (await frame(outgoing))["type"] == "auth.ok"
        response = await send(client, room, "hello over WS")
        assert response.status_code == 201
        event = await frame(outgoing)
        assert event["type"] == "message.new" and event["message"]["text"] == "hello over WS"
        await incoming.put({"type": "websocket.receive", "text": json.dumps({"type": "typing", "conversation_id": "not-a-room"})})
        assert (await frame(outgoing))["status"] == 404
        reference = {"type": "message.new", "message_id": event["message"]["id"], "conversation_id": room, "actor_id": "u1"}
        await client.delete(f"/v1/people/conversations/{room}/members/u2")
        assert await resolve_event(app.engines["people"], "u2", reference) is None


async def test_presence_opt_in_block_filter_and_monotonic_socket_receipts(people):
    app, client = people
    room = await group(client)
    await join(client, room)
    engine = app.engines["people"]
    request = {"type": "presence.get", "conversation_id": room}
    assert (await handle_frame(engine, "u1", request))["members"] == []
    await client.put("/v1/people/me", headers=actor(2), json={"share_presence": True})
    queue = engine.broker.subscribe("u2")
    # Non-connected group members cannot see online presence even when share_presence=True.
    assert (await handle_frame(engine, "u1", request))["members"] == []
    # Once mutually connected, presence is visible.
    await connect(client)
    assert (await handle_frame(engine, "u1", request))["members"] == [{"user_id": "u2", "online": True}]
    message = (await send(client, room)).json()
    assert (await handle_frame(engine, "u2", {"type": "read", "conversation_id": room, "read_seq": message["seq"]}))["type"] == "ack"
    await client.post("/v1/people/blocks", json={"user_id": "u2"})
    assert (await handle_frame(engine, "u1", request))["members"] == []
    engine.broker.unsubscribe("u2", queue)


async def test_call_state_signal_acl_block_ends_and_history(people, caplog):
    app, client = people
    await connect(client)
    room = (await client.post("/v1/people/conversations", json={"kind": "direct", "handle": "bobby"})).json()["id"]
    response = await client.post(f"/v1/people/conversations/{room}/calls", json={})
    assert response.status_code == 201, response.text
    call = response.json()["id"]
    assert (await client.post(f"/v1/people/conversations/{room}/calls", json={})).status_code == 409
    assert (await client.post(f"/v1/people/calls/{call}/accept", headers=actor(3))).status_code == 404
    engine = app.engines["people"]
    data = {"type": "call.signal", "call_id": call, "target_id": "u2", "kind": "offer", "payload": {"sdp": "PRIVATE-SDP"}}
    with pytest.raises(HTTPException):
        await handle_frame(engine, "u1", data)
    assert (await client.post(f"/v1/people/calls/{call}/accept", headers=actor(2))).json()["status"] == "active"
    queue = engine.broker.subscribe("u2")
    assert (await handle_frame(engine, "u1", data))["type"] == "ack"
    signal = await queue.get()
    assert (await resolve_event(engine, "u2", signal))["payload"] == {"sdp": "PRIVATE-SDP"}
    assert (await client.post("/v1/people/blocks", json={"user_id": "u2"})).status_code == 204
    assert await resolve_event(engine, "u2", signal) is None
    async with app.db.session_factory() as session:
        row = await session.get(Call, call)
        assert row.status == "ended" and row.end_reason == "blocked" and row.active_key is None
        assert not hasattr(row, "sdp")
    engine.broker.unsubscribe("u2", queue)
    assert "PRIVATE-SDP" not in caplog.text


async def test_calls_decline_cancel_expiry_and_ice_configuration(people, monkeypatch):
    from sqlalchemy import update as sql_update
    from steer.people.models import CallMember

    app, client = people
    room = await group(client)
    await join(client, room)
    path = f"/v1/people/conversations/{room}/calls"
    call = (await client.post(path, json={})).json()["id"]
    assert (await client.post(f"/v1/people/calls/{call}/decline", headers=actor(2))).json()["status"] == "ended"
    # Immediate re-ring after decline is blocked by 30-second cooldown.
    assert (await client.post(path, json={})).status_code == 429
    async with app.db.session_factory() as session:
        await session.execute(
            sql_update(CallMember).where(CallMember.call_id == call).values(updated_at=utcnow() - timedelta(seconds=60))
        )
        await session.commit()
    from steer.people.engine import RateLimiter
    app.engines["people"].limiter = RateLimiter()
    call = (await client.post(path, json={})).json()["id"]
    assert (await client.post(f"/v1/people/calls/{call}/cancel")).json()["end_reason"] == "cancelled"
    call = (await client.post(path, json={})).json()["id"]
    async with app.db.session_factory() as session:
        row = await session.get(Call, call)
        row.expires_at = utcnow() - timedelta(seconds=1)
        await session.commit()
    await app.engines["people"].expire_calls()
    assert (await client.get(f"/v1/people/calls/{call}")).json()["status"] == "missed"
    assert len((await client.get(path)).json()["calls"]) == 3
    # Reset limiter window for the ICE config portion of this test.
    app.engines["people"].limiter = RateLimiter()
    # Without any active or ringing call, /calls/ice is refused (403).
    assert (await client.get("/v1/people/calls/ice")).status_code == 403
    # Start a call with a non-connection (u1 and u2 are in a group, not connected).
    live_call = (await client.post(path, json={})).json()["id"]
    # Without TURN configured, NEVER force relay-only (would break calls on servers without TURN).
    monkeypatch.setenv("STEER_TURN_URLS", "")
    for who in (actor(1), actor(2)):
        resp_no_turn = await client.get(f"/v1/people/calls/ice?call_id={live_call}", headers=who)
        assert resp_no_turn.status_code == 200
        no_turn = resp_no_turn.json()
        assert no_turn["turn_configured"] is False and no_turn["privacy_relay_available"] is False
        assert no_turn["relay_only"] is False and no_turn["iceTransportPolicy"] == "all"
    # Even explicit relay_only=true falls back to "all" when no TURN server is configured.
    no_turn_explicit = (await client.get(f"/v1/people/calls/ice?call_id={live_call}&relay_only=true")).json()
    assert no_turn_explicit["relay_only"] is False and no_turn_explicit["iceTransportPolicy"] == "all"
    # With TURN configured, non-connection calls default to relay-only with short-lived HMAC creds.
    monkeypatch.setenv("STEER_TURN_URLS", "turns:relay.example:5349")
    monkeypatch.setenv("STEER_TURN_USERNAME", "user")
    monkeypatch.setenv("STEER_TURN_CREDENTIAL", "private-turn-credential")
    response = await client.get(f"/v1/people/calls/ice?call_id={live_call}")
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    body = response.json()
    assert body["privacy_relay_available"] is True and body["relay_only"] is True and body["iceTransportPolicy"] == "relay"
    assert body["credential_ttl_seconds"] == 600
    assert len(body["iceServers"]) == 1  # STUN omitted when relay_only + TURN configured
    turn = body["iceServers"][0]
    assert turn["credential"] != "private-turn-credential"  # HMAC derived, never raw secret
    assert turn["username"].endswith(":u1")
    # Connected caller gets relay_only=False by default, but can opt in via relay_only=true.
    await connect(client)
    conn_resp = (await client.get(f"/v1/people/calls/ice?call_id={live_call}")).json()
    assert conn_resp["relay_only"] is False and conn_resp["iceTransportPolicy"] == "all" and len(conn_resp["iceServers"]) == 2
    opt_in = (await client.get(f"/v1/people/calls/ice?call_id={live_call}&relay_only=true")).json()
    assert opt_in["relay_only"] is True and opt_in["iceTransportPolicy"] == "relay" and len(opt_in["iceServers"]) == 1
    assert (await client.get("/v1/people/calls/ice", headers=actor(3))).status_code == 403
    assert (await client.get("/v1/people/calls/ice", headers={"Authorization": "Bearer invalid"})).status_code == 401


async def test_steer_call_bridge_acl_context_and_transient_signals(people):
    app, client = people
    from steer.llm.context import current_user_id
    room = await group(client, include_steer=True)
    call = (await client.post(f"/v1/people/conversations/{room}/calls", json={})).json()["id"]
    engine = app.engines["people"]
    await engine.accept_as_steer(call, "u1")
    data = {"type": "call.signal", "call_id": call, "target_id": "steer", "kind": "offer", "payload": {"sdp": "private"}}
    with pytest.raises(HTTPException) as error:
        await handle_frame(engine, "u1", data)
    assert error.value.status_code == 503
    received = []

    async def listener(event):
        received.append((event, current_user_id()))
        assert "private" not in repr(event)
        await engine.signal_as_steer(call, event.invoker_id, "u1", "answer", {"sdp": "answer"})

    engine.add_call_signal_listener(listener)
    queue = engine.broker.subscribe("u1")
    assert (await handle_frame(engine, "u1", data))["type"] == "ack"
    event = await queue.get()
    assert event["kind"] == "answer" and event["actor_id"] == "steer"
    assert received[0][1] == "u1"
    with pytest.raises(HTTPException):
        await engine.signal_as_steer(call, "u3", "u1", "answer", {})
    engine.broker.unsubscribe("u1", queue)


async def test_ws_invalid_frames_rejected_before_db_and_broker_coalesces_ephemeral(people, monkeypatch):
    app, client = people
    engine = app.engines["people"]
    # 1. Broker coalesces typing/presence/read and sheds ephemeral instead of forcing 4410 resync.
    queue = engine.broker.subscribe("u2")
    for seq in range(200):
        engine.broker.publish("u2", {"type": "typing", "conversation_id": "r1", "actor_id": "u1", "active": seq % 2 == 0})
    assert queue.qsize() == 1
    assert (await queue.get())["type"] == "typing"
    # Fill 127 durable slots + 1 ephemeral, then push durable -> evicts ephemeral, no resync.required.
    for idx in range(127):
        engine.broker.publish("u2", {"type": "message.new", "message_id": f"m{idx}"})
    engine.broker.publish("u2", {"type": "pong"})
    assert queue.full()
    # Incoming ephemeral when full is shed without closing socket.
    engine.broker.publish("u2", {"type": "typing", "conversation_id": "r2", "actor_id": "u1", "active": True})
    assert queue.qsize() == 128
    # Incoming durable evicts the ephemeral pong instead of resetting with resync.required.
    engine.broker.publish("u2", {"type": "message.new", "message_id": "m127"})
    drained = [queue.get_nowait() for _ in range(queue.qsize())]
    assert all(e["type"] == "message.new" for e in drained) and len(drained) == 128
    engine.broker.unsubscribe("u2", queue)

    # 2. Invalid WS frames consume rate limit before calling authenticate() and close after 5 bad frames.
    jwt, _ = await tokens(app, "u1")
    auth_calls = 0
    import steer.people.realtime as rt
    real_auth = rt.authenticated

    async def counting_auth(a, t):
        nonlocal auth_calls
        auth_calls += 1
        return await real_auth(a, t)

    monkeypatch.setattr(rt, "authenticated", counting_auth)
    async with socket_client(app, jwt) as (incoming, outgoing, _):
        assert (await frame(outgoing))["type"] == "auth.ok"
        calls_after_auth = auth_calls
        for _ in range(5):
            await incoming.put({"type": "websocket.receive", "text": "not-json{"})
        # Socket should close with 1008 without calling authenticate() for any invalid frame.
        closed = False
        for _ in range(10):
            ev = await frame(outgoing)
            if ev.get("type") == "websocket.close":
                closed = ev.get("code") == 1008
                break
        assert closed
        assert auth_calls == calls_after_auth

    # 3. Authenticated /p/{handle} rate limit is keyed per user (u1 exhausting quota does not block u2).
    for _ in range(60):
        assert (await client.get("/p/bobby", headers=actor(1))).status_code == 200
    assert (await client.get("/p/bobby", headers=actor(1))).status_code == 429
    assert (await client.get("/p/bobby", headers=actor(2))).status_code == 200


async def test_muted_group_call_suppresses_push_group_hangup_keeps_call_alive_and_tool_checks_blocks(people, monkeypatch):
    from sqlalchemy import select
    import steer.notifications.service as notif_service
    from steer.people.models import Conversation
    from steer.people.tools import ring

    app, client = people
    # 1. Muted group member receives no incoming-call notification; 3-person hangup keeps call active for remaining 2.
    room = await group(client)
    await join(client, room, number=2)
    await join(client, room, number=3)
    assert (await client.put(f"/v1/people/conversations/{room}/mute", headers=actor(2), json={"muted": True})).status_code == 200
    notified: list[str] = []
    orig_send = notif_service.send_notification

    async def capture_send(session, user_id, *args, **kwargs):
        notified.append(user_id)
        return await orig_send(session, user_id, *args, **kwargs)

    monkeypatch.setattr(notif_service, "send_notification", capture_send)
    created = await client.post(f"/v1/people/conversations/{room}/calls", json={})
    assert created.status_code == 201, created.text
    call_id = created.json()["id"]
    assert "u2" not in notified and "u3" in notified
    assert (await client.post(f"/v1/people/calls/{call_id}/accept", headers=actor(2))).json()["status"] == "active"
    assert (await client.post(f"/v1/people/calls/{call_id}/accept", headers=actor(3))).json()["status"] == "active"
    # u3 leaves the 3-person call -> u1 & u2 remain active (call NOT ended).
    after_u3_left = await client.post(f"/v1/people/calls/{call_id}/end", headers=actor(3))
    assert after_u3_left.status_code == 200 and after_u3_left.json()["status"] == "active"
    # u2 leaves -> only u1 left (< 2) -> call now ends with hangup.
    after_u2_left = await client.post(f"/v1/people/calls/{call_id}/end", headers=actor(2))
    assert after_u2_left.status_code == 200 and after_u2_left.json()["status"] == "ended"

    # 2. people_call_start (ring) checks pairwise blocks BEFORE creating or committing any group room.
    await connect(client, 1, 2, "bobby")
    await connect(client, 1, 3, "carol")
    assert (await client.post("/v1/people/blocks", headers=actor(2), json={"user_id": "u3"})).status_code == 204
    async with app.db.session_factory() as session:
        before_rooms = len((await session.scalars(select(Conversation))).all())
        with pytest.raises(HTTPException) as exc:
            await ring(None, None, ["u2", "u3"], "internet", "audio", None, app, "u1", session)
        assert exc.value.status_code == 404
    async with app.db.session_factory() as session:
        after_rooms = len((await session.scalars(select(Conversation))).all())
    assert after_rooms == before_rooms
