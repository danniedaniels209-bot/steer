"""Approve with user-edited arguments (the Edit button in the app)."""

import pytest

from steer.tools.messaging import Draft

from .conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_approve_with_edited_arguments(app, client, fake_gateway, fake_outbound):
    async with app.db.session_factory() as s:
        d1, d2 = Draft(user_id=USER, body="old"), Draft(user_id=USER, body="better")
        s.add_all([d1, d2])
        await s.commit()
        d1_id, d2_id = d1.id, d2.id
    fake_gateway.script = [reply(tool_calls=[tool_call("message_send", {"draft_id": d1_id, "reason": "follow up"})]), reply("waiting")]
    run = await app.runtime.run(USER, "send it")
    aid = run.approvals[0]

    bad = await client.post(f"/v1/approvals/{aid}/approve", json={"arguments": {"nope": 1}})
    assert bad.status_code == 422 and "unknown argument" in bad.json()["detail"]
    pending = await client.get("/v1/approvals")
    assert any(a["id"] == aid and a["status"] == "pending" for a in pending.json())  # invalid edit claimed nothing

    ok = await client.post(f"/v1/approvals/{aid}/approve", json={"arguments": {"draft_id": d2_id}, "note": "send the better one"})
    assert ok.status_code == 200 and ok.json()["status"] == "executed"
    res = ok.json()["result"]
    assert res["edited_by_user"] is True and res["original_arguments"]["draft_id"] == d1_id and res["draft"]["id"] == d2_id
    async with app.db.session_factory() as s:
        assert (await s.get(Draft, d1_id)).status == "draft"
        assert (await s.get(Draft, d2_id)).status == "sent"


@pytest.mark.asyncio
async def test_edit_cannot_remove_required_argument(app, client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("message_send", {"draft_id": "x"})]), reply("waiting")]
    run = await app.runtime.run(USER, "send")
    r = await client.post(f"/v1/approvals/{run.approvals[0]}/approve", json={"arguments": {"draft_id": None}})
    # None keeps the key present; the tool itself then reports the draft is missing -> failed, not crashed
    assert r.status_code in (200, 422)


@pytest.mark.asyncio
async def test_plain_approve_still_works_without_body(app, client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("message_send", {"draft_id": "missing"})]), reply("waiting")]
    run = await app.runtime.run(USER, "send")
    r = await client.post(f"/v1/approvals/{run.approvals[0]}/approve")
    assert r.status_code == 200 and r.json()["status"] == "failed"  # draft not found, reported as a failed action
