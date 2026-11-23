"""Regressions for the independent review of conversation and space boundaries."""
from sqlalchemy import event, select

from steer.people import conversations
from steer.people.models import Conversation, Member
from tests.test_people_identity import actor, auth_env, people
from tests.test_people_conversations import connect, group, join, send
from tests.test_spaces import space


async def test_left_participant_cannot_restore_own_membership(people):
    _, client = people
    await connect(client)
    body = {"kind": "direct", "handle": "bobby"}
    room = (await client.post("/v1/people/conversations", json=body)).json()["id"]
    assert (await client.post(f"/v1/people/conversations/{room}/leave")).status_code == 204
    assert (await client.post("/v1/people/conversations", json=body)).status_code == 403
    reopened = await client.post("/v1/people/conversations", headers=actor(2), json={"kind": "direct", "handle": "alice"})
    assert reopened.status_code == 201, reopened.text
    # the person who left is not pulled back in silently: it comes to them as a message request
    assert (await send(client, room)).status_code == 404  # a pending request cannot be written to yet
    assert (await client.post(f"/v1/people/conversations/{room}/request/accept")).status_code == 200
    assert (await send(client, room)).status_code == 201


async def test_requested_member_cannot_read_history_or_old_attachment(people, tmp_path):
    app, client = people
    from steer.documents.models import DocumentRecord
    await connect(client)
    room = (await client.post("/v1/people/conversations", json={"kind": "direct", "handle": "bobby"})).json()["id"]
    path = tmp_path / "private.txt"
    path.write_text("earlier private attachment")
    async with app.db.session_factory() as s:
        doc = DocumentRecord(user_id="u1", filename="private.txt", mime_type="text/plain", extension=".txt",
            storage_path=str(path), size_bytes=26, sha256="0" * 64, status="ready")
        s.add(doc)
        await s.commit()
        doc_id = doc.id
    old = (await send(client, room, "old", attachments=[doc_id])).json()
    current = (await send(client, room, "new request")).json()
    # Recreate a persisted request boundary: old messages must stay inaccessible
    # through every reader, even if a client already knows their IDs.
    async with app.db.session_factory() as s:
        row = await s.get(Conversation, room)
        row.request_start_seq = old["seq"]
        member = await s.scalar(select(Member).where(Member.conversation_id == room, Member.user_id == "u2"))
        member.state = "requested"
        await s.commit()
    listing = (await client.get(f"/v1/people/conversations/{room}/messages", headers=actor(2))).json()
    assert [m["id"] for m in listing["messages"]] == [current["id"]]
    assert (await client.get(f"/v1/people/conversations/{room}/messages?before=2", headers=actor(2))).json()["messages"] == []
    meta = (await client.get(f"/v1/people/conversations/{room}", headers=actor(2))).json()
    assert meta["history_start_seq"] == 2 and meta["read_seq"] >= 1
    assert (await client.get(f"/v1/people/messages/{old['id']}/attachments/{doc_id}", headers=actor(2))).status_code == 404
    assert (await client.put(f"/v1/people/messages/{old['id']}/reactions/like", headers=actor(2))).status_code == 404


async def test_total_attachment_bytes_rejected_before_message_is_created(people):
    app, client = people
    from steer.documents.models import DocumentRecord
    room = await group(client)
    async with app.db.session_factory() as s:
        docs = [DocumentRecord(user_id="u1", filename=f"{i}.bin", mime_type="application/octet-stream", extension=".bin",
            storage_path="missing", size_bytes=17 * 1024 * 1024, sha256=str(i) * 64, status="ready") for i in range(2)]
        s.add_all(docs)
        await s.commit()
        ids = [d.id for d in docs]
    assert (await send(client, room, attachments=ids)).status_code == 422
    assert (await client.get(f"/v1/people/conversations/{room}/messages")).json()["messages"] == []


async def test_message_page_batches_queries_and_hides_blocked_reactions(people):
    app, client = people
    room = await group(client)
    await join(client, room)
    await join(client, room, number=3)
    for _ in range(12):
        msg = (await send(client, room)).json()
        assert (await client.put(f"/v1/people/messages/{msg['id']}/reactions/like", headers=actor(2))).status_code == 200
    await client.post("/v1/people/blocks", json={"user_id": "u2"})
    async with app.db.session_factory() as s:
        sql = []
        def record(conn, cursor, statement, parameters, context, many):
            if statement.lstrip().upper().startswith("SELECT"):
                sql.append(statement)
        bind = s.bind.sync_engine
        event.listen(bind, "before_cursor_execute", record)
        try:
            result = await conversations.list_messages(s, "u1", room)
        finally:
            event.remove(bind, "before_cursor_execute", record)
    assert len(result["messages"]) == 12 and len(sql) <= 10, len(sql)
    assert all(m["reactions"] == [] and "u2" not in m["read_by"] for m in result["messages"])


async def test_space_partial_edits_preserve_flat_details_and_exact_page_end(people):
    _, client = people
    key = (await space(client))["id"]
    base = f"/v1/spaces/{key}/items"
    created = (await client.post(base, json={"kind": "grocery", "title": "Rice", "quantity": "1.25", "notes": "Brown rice", "unit": "kg"})).json()
    assert created["notes"] == created["details"]["notes"] == "Brown rice"
    path = f"{base}/{created['id']}"
    changed = await client.put(path, json={"status": "done", "expected_version": 1})
    assert changed.status_code == 200, changed.text
    assert changed.json()["notes"] == "Brown rice" and changed.json()["quantity"] == "1.25"
    assert (await client.put(path, json={"quantity": "-1", "expected_version": 2})).status_code == 422
    assert (await client.put(path, json={"notes": None, "expected_version": 2})).status_code == 422
    assert (await client.put(path, json={"title": "Changed", "expected_version": 1})).status_code == 409
    page = (await client.get(base, params={"limit": 1})).json()
    assert page["has_more"] is False and page["next_after"] is None
