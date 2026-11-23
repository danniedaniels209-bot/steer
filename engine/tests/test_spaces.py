import pytest

from tests.test_people_identity import actor, auth_env, people


async def space(client, name="Family"):
    response = await client.post("/v1/spaces", json={"name": name, "include_steer": True})
    assert response.status_code == 201, response.text
    return response.json()


async def join(client, space_id, number=2, role="member"):
    response = await client.post(f"/v1/spaces/{space_id}/invites", json={"role": role})
    assert response.status_code == 201, response.text
    response = await client.post("/v1/spaces/invites/accept", headers=actor(number), json={"token": response.json()["token"]})
    assert response.status_code == 200, response.text
    return response.json()


async def test_space_roles_are_canonical_chat_memberships_and_revoke_together(people):
    _, client = people
    home = await space(client)
    key, room = home["id"], home["conversation_id"]
    await join(client, key, role="viewer")
    assert (await client.get(f"/v1/spaces/{key}", headers=actor(2))).status_code == 200
    assert (await client.get(f"/v1/people/conversations/{room}", headers=actor(2))).json()["role"] == "viewer"
    assert (await client.post(f"/v1/spaces/{key}/items", headers=actor(2), json={"kind": "task", "title": "No"})).status_code == 403
    assert (await client.post(f"/v1/people/conversations/{room}/messages", headers=actor(2), json={"text": "No"})).status_code == 403
    assert (await client.post(f"/v1/people/conversations/{room}/invites", json={})).status_code == 409
    assert (await client.patch(f"/v1/people/conversations/{room}/members/u2", json={"role": "admin"})).status_code == 409
    assert (await client.post(f"/v1/people/conversations/{room}/leave", headers=actor(2))).status_code == 409
    assert (await client.get(f"/v1/spaces/{key}", headers=actor(3))).status_code == 404
    assert (await client.delete(f"/v1/spaces/{key}/members/u2")).status_code == 204
    assert (await client.get(f"/v1/spaces/{key}/items", headers=actor(2))).status_code == 404
    assert (await client.get(f"/v1/people/conversations/{room}", headers=actor(2))).status_code == 404


async def test_shared_item_kinds_exact_decimal_versions_scoping_and_tombstones(people):
    _, client = people
    home = await space(client)
    key = home["id"]
    await join(client, key)
    other = await space(client, "Other team")
    payloads = [
        {"kind": "task", "title": "Homework", "assignee_id": "u2"},
        {"kind": "chore", "title": "Bins", "recurrence": "weekly"},
        {"kind": "grocery", "title": "Rice", "quantity": "1.2500", "unit": "kg"},
        {"kind": "bill", "title": "Internet", "amount": "30000.10", "currency": "NGN"},
    ]
    rows = []
    for payload in payloads:
        response = await client.post(f"/v1/spaces/{key}/items", json=payload)
        assert response.status_code == 201, response.text
        rows.append(response.json())
    assert rows[3]["details"]["amount"] == "30000.10"
    assert len(rows[0]["content_hash"]) == 64
    path = f"/v1/spaces/{key}/items/{rows[0]['id']}"
    changed = await client.put(path, headers=actor(2), json={**payloads[0], "status": "done", "expected_version": 1})
    assert changed.status_code == 200 and changed.json()["version"] == 2
    assert changed.json()["content_hash"] != rows[0]["content_hash"]
    assert (await client.put(path, json={**payloads[0], "expected_version": 1})).status_code == 409
    assert (await client.put(f"/v1/spaces/{other['id']}/items/{rows[0]['id']}", json={**payloads[0], "expected_version": 2})).status_code == 404
    assert (await client.delete(path, headers=actor(2), params={"expected_version": 2})).status_code == 403
    deleted = await client.delete(path, params={"expected_version": 2})
    assert deleted.status_code == 200 and deleted.json()["deleted_at"] and deleted.json()["version"] == 3
    listing = (await client.get(f"/v1/spaces/{key}/items")).json()
    assert len(listing["items"]) == 3
    assert len((await client.get(f"/v1/spaces/{key}/items?include_deleted=true")).json()["items"]) == 4


@pytest.mark.parametrize("payload", [
    {"kind": "bill", "title": "Missing amount"},
    {"kind": "bill", "title": "Too precise", "amount": "1.001", "currency": "NGN"},
    {"kind": "grocery", "title": "Rice", "quantity": "0"},
    {"kind": "task", "title": " ", "status": "done"},
    {"kind": "task", "title": "Task", "amount": "2.00"},
])
async def test_item_validation(people, payload):
    _, client = people
    key = (await space(client))["id"]
    assert (await client.post(f"/v1/spaces/{key}/items", json=payload)).status_code == 422


async def test_assignee_requires_active_writer_and_space_ownership_transfer(people):
    _, client = people
    key = (await space(client))["id"]
    await join(client, key, role="viewer")
    response = await client.post(f"/v1/spaces/{key}/items", json={"kind": "task", "title": "Work", "assignee_id": "u2"})
    assert response.status_code == 403
    assert (await client.post(f"/v1/spaces/{key}/leave")).status_code == 409
    assert (await client.patch(f"/v1/spaces/{key}/members/u2", json={"role": "member"})).status_code == 200
    assert (await client.post(f"/v1/spaces/{key}/transfer-owner", json={"user_id": "u2"})).status_code == 200
    assert (await client.post(f"/v1/spaces/{key}/leave")).status_code == 204
    assert (await client.get(f"/v1/spaces/{key}")).status_code == 404
    assert (await client.get(f"/v1/spaces/{key}", headers=actor(2))).json()["conversation"]["role"] == "owner"


async def test_shared_ai_mutations_wait_for_approval_and_recheck_membership(people, fake_gateway):
    app, client = people
    from tests.conftest import reply, tool_call
    from steer.agent.tools import Permission
    key = (await space(client))["id"]
    await join(client, key)
    args = {"space_id": key, "item": {"kind": "task", "title": "Approved shared work"}}
    for name in ("spaces_item_create", "spaces_item_update", "spaces_item_delete"):
        assert app.registry.get(name).permission == Permission.APPROVAL
    fake_gateway.script = [reply(tool_calls=[tool_call("spaces_item_create", args)]), reply("Waiting")]
    run = await app.runtime.run("u1", "Add a shared task", mode="interactive")
    assert len(run.approvals) == 1
    assert (await client.get(f"/v1/spaces/{key}/items")).json()["items"] == []
    decision = await client.post(f"/v1/approvals/{run.approvals[0]}/approve")
    assert decision.status_code == 200 and decision.json()["status"] == "executed", decision.text
    assert len((await client.get(f"/v1/spaces/{key}/items")).json()["items"]) == 1
    fake_gateway.script = [reply(tool_calls=[tool_call("spaces_item_create", args)]), reply("Waiting")]
    run = await app.runtime.run("u2", "Add a shared task", mode="interactive")
    assert run.approvals
    await client.delete(f"/v1/spaces/{key}/members/u2")
    decision = await client.post(f"/v1/approvals/{run.approvals[0]}/approve", headers=actor(2))
    assert decision.status_code == 200 and decision.json()["status"] == "failed"
    assert len((await client.get(f"/v1/spaces/{key}/items")).json()["items"]) == 1


async def test_viewer_demotion_ends_call_and_disallows_signaling(people):
    app, client = people
    from fastapi import HTTPException
    from steer.people.realtime import handle_frame
    home = await space(client)
    key, room = home["id"], home["conversation_id"]
    await join(client, key)
    response = await client.post(f"/v1/people/conversations/{room}/calls", json={"participant_ids": ["u2"]})
    assert response.status_code == 201, response.text
    call = response.json()["id"]
    assert (await client.post(f"/v1/people/calls/{call}/accept", headers=actor(2))).status_code == 200
    assert (await client.patch(f"/v1/spaces/{key}/members/u2", json={"role": "viewer"})).status_code == 200
    state = (await client.get(f"/v1/people/calls/{call}")).json()
    assert state["status"] == "ended" and state["end_reason"] == "member_left"
    with pytest.raises(HTTPException):
        await handle_frame(app.engines["people"], "u2", {"type": "call.signal", "call_id": call,
            "target_id": "u1", "kind": "offer", "payload": {}})


async def test_blocked_member_space_items_are_redacted(people):
    _, client = people
    home = await space(client)
    key = home["id"]
    await join(client, key)
    created = await client.post(
        f"/v1/spaces/{key}/items",
        headers=actor(2),
        json={"kind": "task", "title": "Harassing title", "notes": "Private abusive notes"},
    )
    assert created.status_code == 201
    assert (await client.post("/v1/people/blocks", headers=actor(1), json={"user_id": "u2"})).status_code == 204
    u1_items = (await client.get(f"/v1/spaces/{key}/items", headers=actor(1))).json()["items"]
    assert len(u1_items) == 1
    assert u1_items[0]["title"] == "[Hidden item]"
    assert u1_items[0]["notes"] == ""
    assert u1_items[0]["redacted"] is True
    # Author still sees their own item unredacted.
    u2_items = (await client.get(f"/v1/spaces/{key}/items", headers=actor(2))).json()["items"]
    assert u2_items[0]["title"] == "Harassing title"
