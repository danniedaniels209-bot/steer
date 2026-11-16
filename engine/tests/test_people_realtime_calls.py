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
    app, client = people
    room = await group(client)
    await join(client, room)
    path = f"/v1/people/conversations/{room}/calls"
    call = (await client.post(path, json={})).json()["id"]
    assert (await client.post(f"/v1/people/calls/{call}/decline", headers=actor(2))).json()["status"] == "ended"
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
    monkeypatch.setenv("STEER_TURN_URLS", "")
    assert (await client.get("/v1/people/calls/ice")).json()["turn_configured"] is False
    monkeypatch.setenv("STEER_TURN_URLS", "turns:relay.example:5349")
    monkeypatch.setenv("STEER_TURN_USERNAME", "user")
    monkeypatch.setenv("STEER_TURN_CREDENTIAL", "private-turn-credential")
    response = await client.get("/v1/people/calls/ice")
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["iceServers"][1]["credential"] == "private-turn-credential"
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
