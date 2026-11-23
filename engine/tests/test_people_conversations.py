import asyncio
from datetime import timedelta

import pytest
from sqlalchemy import select

from steer.db import utcnow
from steer.people.models import Conversation, GroupInvite, Member, Message, SteerMention
from tests.test_people_identity import actor, auth_env, people


async def connect(client, left=1, right=2, handle="bobby"):
    response = await client.post("/v1/people/connections", headers=actor(left), json={"handle": handle})
    assert response.status_code == 201, response.text
    response = await client.post(f"/v1/people/connections/{response.json()['id']}/accept", headers=actor(right))
    assert response.status_code == 200, response.text


async def group(client, include_steer=False):
    response = await client.post("/v1/people/conversations", json={"kind": "group", "title": "Team", "include_steer": include_steer})
    assert response.status_code == 201, response.text
    return response.json()["id"]


async def join(client, room, number=2):
    response = await client.post(f"/v1/people/conversations/{room}/invites", json={"max_uses": 1})
    assert response.status_code == 201, response.text
    token = response.json()["token"]
    response = await client.post("/v1/people/invites/accept", headers=actor(number), json={"token": token})
    assert response.status_code == 200, response.text
    return token


async def send(client, room, text="Hello", number=1, **extra):
    return await client.post(f"/v1/people/conversations/{room}/messages", headers=actor(number), json={"text": text, **extra})


async def test_direct_default_connection_gate_and_pending_one_message(people):
    _, client = people
    body = {"kind": "direct", "handle": "bobby"}
    assert (await client.post("/v1/people/conversations", json=body)).status_code == 403
    await client.put("/v1/people/me", headers=actor(2), json={"allow_message_requests": True})
    response = await client.post("/v1/people/conversations", json=body)
    assert response.status_code == 201, response.text
    room = response.json()["id"]
    assert (await send(client, room)).status_code == 201
    assert (await send(client, room)).status_code == 409
    assert (await send(client, room, number=2)).status_code == 404
    pending = (await client.get("/v1/people/conversations?requested=true", headers=actor(2))).json()
    assert pending[0]["id"] == room
    assert (await client.get(f"/v1/people/conversations/{room}/messages", headers=actor(3))).status_code == 404
    assert (await client.post(f"/v1/people/conversations/{room}/request/accept", headers=actor(3))).status_code == 404
    assert (await client.post(f"/v1/people/conversations/{room}/request/accept", headers=actor(2))).status_code == 200
    # The sender also opts in before receiving a non-connection's replies.
    await client.put("/v1/people/me", json={"allow_message_requests": True})
    assert (await send(client, room, number=2)).status_code == 201
    assert (await send(client, room)).status_code == 201
    await client.post(f"/v1/people/conversations/{room}/leave", headers=actor(2))
    assert (await client.post("/v1/people/conversations", json=body)).status_code == 403


async def test_group_invite_hash_roles_capacity_and_leave(people):
    app, client = people
    room = await group(client)
    token = await join(client, room)
    async with app.db.session_factory() as session:
        invite = await session.scalar(select(GroupInvite))
        assert invite.token_hash != token and token not in invite.token_hash
    assert (await client.post("/v1/people/invites/accept", headers=actor(3), json={"token": token})).status_code == 409
    assert (await client.post(f"/v1/people/conversations/{room}/invites", headers=actor(2), json={})).status_code == 403
    role = await client.patch(f"/v1/people/conversations/{room}/members/u2", json={"role": "admin"})
    assert role.status_code == 200
    assert (await client.delete(f"/v1/people/conversations/{room}/members/u1", headers=actor(2))).status_code == 409
    assert (await client.post(f"/v1/people/conversations/{room}/leave")).status_code == 409
    assert (await client.post(f"/v1/people/conversations/{room}/transfer-owner", json={"user_id": "u2"})).status_code == 200
    assert (await client.post(f"/v1/people/conversations/{room}/leave")).status_code == 204
    assert (await client.get(f"/v1/people/conversations/{room}")).status_code == 404
    invite = (await client.post(f"/v1/people/conversations/{room}/invites", headers=actor(2), json={})).json()
    async with app.db.session_factory() as session:
        row = await session.get(Conversation, room)
        row.member_count = 256
        await session.commit()
    assert (await client.post("/v1/people/invites/accept", headers=actor(3), json={"token": invite["token"]})).status_code == 409


async def test_messages_pagination_replies_edits_reactions_receipts_and_tombstones(people):
    app, client = people
    await connect(client)
    room = (await client.post("/v1/people/conversations", json={"kind": "direct", "handle": "bobby"})).json()["id"]
    first = await send(client, room, "private test content")
    assert first.status_code == 201, first.text
    key = first.json()["id"]
    for index in range(4):
        assert (await send(client, room, str(index), reply_to_id=key)).status_code == 201
    path = f"/v1/people/conversations/{room}/messages"
    page = (await client.get(path, params={"limit": 2})).json()
    assert [m["seq"] for m in page["messages"]] == [4, 5] and page["has_more"]
    older = (await client.get(path, params={"before": page["next_before"], "limit": 2})).json()
    assert [m["seq"] for m in older["messages"]] == [2, 3]
    newer = (await client.get(path, params={"after": 3, "limit": 2})).json()
    assert [m["seq"] for m in newer["messages"]] == [4, 5] and not newer["has_more"]
    assert (await client.patch(f"/v1/people/messages/{key}", headers=actor(2), json={"text": "edited"})).status_code == 403
    assert (await client.patch(f"/v1/people/messages/{key}", json={"text": "edited"})).json()["text"] == "edited"
    reaction = f"/v1/people/messages/{key}/reactions/like"
    assert (await client.put(reaction, headers=actor(2))).json()["reactions"] == [{"user_id": "u2", "emoji": "like"}]
    assert (await client.put(reaction, headers=actor(2))).status_code == 200
    assert (await client.delete(reaction, headers=actor(2))).json()["reactions"] == []
    receipts = f"/v1/people/conversations/{room}/receipts"
    assert (await client.post(receipts, headers=actor(2), json={"read_seq": 5})).json()["delivered_seq"] == 5
    assert (await client.post(receipts, headers=actor(2), json={"read_seq": 1})).json()["read_seq"] == 5
    assert (await client.post(receipts, headers=actor(2), json={"read_seq": 6})).status_code == 422
    assert (await client.delete(f"/v1/people/messages/{key}", headers=actor(2))).status_code == 403
    deleted = (await client.delete(f"/v1/people/messages/{key}")).json()
    assert deleted["text"] == "" and deleted["deleted_at"] and deleted["attachments"] == []
    async with app.db.session_factory() as session:
        message = await session.scalar(select(Message).where(Message.conversation_id == room, Message.seq == 2))
        message.created_at = utcnow() - timedelta(minutes=16)
        stale = message.id
        await session.commit()
    assert (await client.patch(f"/v1/people/messages/{stale}", json={"text": "late"})).status_code == 409


async def test_block_filters_group_history_and_live_events_and_notification_content(people, caplog):
    app, client = people
    room = await group(client)
    await join(client, room)
    broker = app.engines["people"].broker
    queue = broker.subscribe("u2")
    response = await send(client, room, "sensitive message body")
    assert response.status_code == 201
    assert (await queue.get())["type"] == "message.new"
    await client.post("/v1/people/blocks", headers=actor(2), json={"user_id": "u1"})
    while not queue.empty():
        queue.get_nowait()
    assert (await send(client, room, "another sensitive body")).status_code == 201
    assert queue.empty()
    assert (await client.get(f"/v1/people/conversations/{room}/messages", headers=actor(2))).json()["messages"] == []
    broker.unsubscribe("u2", queue)
    assert "sensitive" not in caplog.text


async def test_steer_explicit_membership_durable_hook_user_context_and_trusted_post(people):
    app, client = people
    from steer.llm.context import current_user_id
    engine = app.engines["people"]
    room = await group(client)
    assert (await send(client, room, "@steer help")).status_code == 201
    async with app.db.session_factory() as session:
        assert await session.scalar(select(SteerMention)) is None
    assert (await client.post(f"/v1/people/conversations/{room}/steer")).status_code == 201
    done = asyncio.Event()
    calls = []

    async def listener(event):
        calls.append((event, current_user_id()))
        history = await engine.recent_messages(event.conversation_id, event.invoker_id)
        assert history[-1]["id"] == event.message_id
        await engine.post_as_steer(event.conversation_id, event.invoker_id, "A helpful reply", event.message_id)
        done.set()

    engine.mention_listeners.clear()  # test the raw hook alone (the real @steer bridge is tested in test_chatbridge)
    engine.add_mention_listener(listener)
    response = await send(client, room, "@steer please help")
    assert response.status_code == 201, response.text
    await asyncio.wait_for(done.wait(), 5)
    assert calls[0][1] == "u1"
    messages = (await client.get(f"/v1/people/conversations/{room}/messages")).json()["messages"]
    assert messages[-1]["user_id"] == "steer"
    assert len(calls) == 1  # Bot replies never enqueue another mention.
    from fastapi import HTTPException
    with pytest.raises(HTTPException):
        await engine.recent_messages(room, "u3")
    await client.post("/v1/people/blocks", json={"user_id": "steer"})
    with pytest.raises(HTTPException):
        await engine.post_as_steer(room, "u1", "must fail")


async def test_attachment_ownership_and_download_scope(people, tmp_path):
    app, client = people
    from steer.documents.models import DocumentRecord
    path = tmp_path / "attachment.txt"
    path.write_text("private attachment")
    async with app.db.session_factory() as session:
        doc = DocumentRecord(user_id="u1", filename="attachment.txt", mime_type="text/plain", extension=".txt",
            storage_path=str(path), size_bytes=18, sha256="0" * 64, status="ready")
        session.add(doc)
        await session.commit()
        doc_id = doc.id
    room = await group(client)
    await join(client, room)
    assert (await send(client, room, number=2, attachments=[doc_id])).status_code == 404
    message = (await send(client, room, "", attachments=[doc_id])).json()
    download = f"/v1/people/messages/{message['id']}/attachments/{doc_id}"
    assert (await client.get(download, headers=actor(2))).text == "private attachment"
    assert (await client.get(download, headers=actor(3))).status_code == 404
    await client.delete(f"/v1/people/messages/{message['id']}")
    assert (await client.get(download, headers=actor(2))).status_code == 404


async def test_concurrent_pending_request_cannot_send_two_initial_messages(people):
    _, client = people
    await client.put("/v1/people/me", headers=actor(2), json={"allow_message_requests": True})
    room = (await client.post("/v1/people/conversations", json={"kind": "direct", "handle": "bobby"})).json()["id"]
    replies = await asyncio.gather(send(client, room, "first"), send(client, room, "second"))
    assert sorted(response.status_code for response in replies) == [201, 409]
    assert len((await client.get(f"/v1/people/conversations/{room}/messages")).json()["messages"]) == 1


async def test_left_dm_cannot_reopen_invite_decline_blocked_steer_and_left_receipts(people):
    app, client = people
    # 1. Connected user leaving a direct chat cannot be silently pulled back in.
    await connect(client, 1, 2, "bobby")
    dm = (await client.post("/v1/people/conversations", json={"kind": "direct", "handle": "bobby"})).json()["id"]
    assert (await client.post(f"/v1/people/conversations/{dm}/leave", headers=actor(2))).status_code == 204
    # reopening between connections becomes a message request for the person who left, never a silent re-join
    assert (await client.post("/v1/people/conversations", json={"kind": "direct", "handle": "bobby"})).status_code == 201
    assert (await client.get(f"/v1/people/conversations/{dm}/messages", headers=actor(2))).status_code in (200, 404)
    pending = (await client.get("/v1/people/conversations?requested=true", headers=actor(2))).json()
    assert [r["id"] for r in pending] == [dm]

    # 2. Targeted group invite can be explicitly declined and disappears from inbox.
    room = await group(client, include_steer=True)
    await connect(client, 1, 3, "carol")
    inv = await client.post(f"/v1/people/conversations/{room}/invites", json={"handle": "carol"})
    assert inv.status_code == 201
    inv_id = inv.json()["id"]
    assert any(i["id"] == inv_id for i in (await client.get("/v1/people/invites", headers=actor(3))).json())
    declined = await client.post(f"/v1/people/invites/{inv_id}/decline", headers=actor(3))
    assert declined.status_code == 200 and declined.json()["status"] == "declined"
    assert not any(i["id"] == inv_id for i in (await client.get("/v1/people/invites", headers=actor(3))).json())
    assert (await client.post(f"/v1/people/invites/{inv_id}/accept", headers=actor(3))).status_code in (404, 409, 410)

    # 3. @steer reply triggered by a blocked user is hidden in history & suppressed live for the blocker;
    #    receipts omit members who have left.
    await join(client, room, number=2)
    await join(client, room, number=3)
    msg_u1 = (await send(client, room, "@steer summarize")).json()
    assert (await client.post(f"/v1/people/conversations/{room}/receipts", headers=actor(3), json={"read_seq": msg_u1["seq"]})).status_code == 200
    assert "u3" in (await client.get(f"/v1/people/conversations/{room}/messages")).json()["messages"][-1]["read_by"]
    assert (await client.post(f"/v1/people/conversations/{room}/leave", headers=actor(3))).status_code == 204
    assert "u3" not in (await client.get(f"/v1/people/conversations/{room}/messages")).json()["messages"][-1]["read_by"]
    await join(client, room, number=4)
    await client.post("/v1/people/blocks", headers=actor(2), json={"user_id": "u1"})
    engine = app.engines["people"]
    q2 = engine.broker.subscribe("u2")
    q4 = engine.broker.subscribe("u4")
    await engine.post_as_steer(room, "u1", "Summary for u1", reply_to_id=msg_u1["id"])
    assert (await q4.get())["type"] == "message.new"
    assert q2.empty()
    u2_texts = [m["text"] for m in (await client.get(f"/v1/people/conversations/{room}/messages", headers=actor(2))).json()["messages"]]
    u4_texts = [m["text"] for m in (await client.get(f"/v1/people/conversations/{room}/messages", headers=actor(4))).json()["messages"]]
    assert "Summary for u1" in u4_texts
    assert "Summary for u1" not in u2_texts
    engine.broker.unsubscribe("u2", q2)
    engine.broker.unsubscribe("u4", q4)
