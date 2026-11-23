"""Real adapters, registry, tenant checks and approval execution. No provider sends."""
from importlib import import_module
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.auth.models import User
from steer.inbound.models import InboundMessage
from steer.outbound.models import Delivery
from steer.people.models import NearbyDevice, NearbyShareCopy
from steer.tools.messaging import Draft
from tests.conftest import tool_call

PACKAGES = ("people", "inbound", "outbound", "support_channels", "telegram")


@pytest.fixture
def new_registry():
    registry = ToolRegistry()
    for package in PACKAGES:
        import_module(f"steer.{package}.tools").register_tools(registry, None)
    return registry


@pytest.fixture(autouse=True)
def dev_auth(monkeypatch):
    monkeypatch.setenv("STEER_AUTH_MODE", "dev")
    monkeypatch.setenv("STEER_JWT_SECRET", "agent-tool-test-key-at-least-32-bytes")


async def quiet(app):
    # Drive feature calls explicitly; background workers must not claim seeded jobs.
    for engine in reversed(list(app.engines.values())):
        if stop := getattr(engine, "stop", None):
            await stop()


def test_every_adapter_validates_types_and_rejects_unknown_identity_inputs(new_registry):
    for name in new_registry.names():
        model = new_registry.get(name).handler.input_model
        with pytest.raises(ValidationError):
            model.model_validate({"user": "other-account"})
        if "limit" in model.model_fields:
            with pytest.raises(ValidationError):
                model.model_validate({"limit": 10000})
        if "action" in model.model_fields:
            with pytest.raises(ValidationError):
                model.model_validate({"action": "accept-media-without-consent"})


def test_consequential_tools_cannot_silently_become_automatic(new_registry):
    required = {
        "people_connection_request", "people_connection_decide", "people_block", "people_unblock", "people_report",
        "people_conversation_create", "people_message_request_decide", "people_message_send", "people_message_edit",
        "people_message_delete", "people_message_react", "people_receipt", "people_leave", "people_invite",
        "people_invite_accept", "people_invite_decline", "people_invite_revoke", "people_member_role", "people_member_remove",
        "people_owner_transfer", "people_add_steer", "people_call_start", "people_call_end", "inbound_delete", "outbound_cancel",
    }
    assert {name for name in new_registry.names() if new_registry.get(name).permission == Permission.APPROVAL} == required
    with pytest.raises(ValidationError):
        new_registry.get("people_call_end").handler.input_model.model_validate({"call_id": "call", "action": "accept"})


async def test_every_adapter_rechecks_suspension_and_approval_before_dispatch(new_registry, monkeypatch):
    from steer.agent import route_tools
    deny = AsyncMock(side_effect=HTTPException(403, "this account is suspended"))
    monkeypatch.setattr(route_tools, "ensure_not_suspended", deny)
    ctx = ToolContext(user_id="u1", session=object(), run_id=None, mode="approval", app=None)
    for name in new_registry.names():
        with pytest.raises(HTTPException, match="suspended"):
            await new_registry.get(name).handler({}, ctx)
    assert deny.await_count == len(new_registry.names())
    monkeypatch.setattr(route_tools, "ensure_not_suspended", AsyncMock())
    ctx.mode = "background"
    for name in new_registry.names():
        if new_registry.get(name).permission == Permission.APPROVAL:
            with pytest.raises(ToolInputError, match="approval"):
                await new_registry.get(name).handler({}, ctx)


async def test_people_tools_end_to_end_with_approvals_acls_and_events(app, client, monkeypatch, new_registry):
    await quiet(app)
    assert not app.engine_errors
    async with app.db.session_factory() as session:
        session.add_all([User(id=f"u{i}", email=f"p{i}@example.com") for i in range(1, 5)])
        await session.commit()
    for i, handle in enumerate(("alice", "bobby", "carol", "danny"), 1):
        response = await client.put("/v1/people/me", json={"handle": handle}, headers={"X-User-Id": f"u{i}"})
        assert response.status_code == 200, response.text
    events = AsyncMock()
    monkeypatch.setattr(app.engines["people"], "message_event", events)
    monkeypatch.setattr(app.engines["people"], "wake_mentions", lambda: None)
    call_events = AsyncMock()
    monkeypatch.setattr(app.engines["people"], "call_event", call_events)
    exercised = set()

    async def run(name, args=None, user="u1", ok=True):
        exercised.add(name)
        tool = app.registry.get(name)
        assert tool is not None
        payload = {"arguments": args or {}}
        if tool.permission == Permission.APPROVAL:
            blocked = await client.post(f"/v1/tools/{name}/run", json=payload, headers={"X-User-Id": user})
            assert blocked.status_code == 428, blocked.text
        response = await client.post(f"/v1/tools/{name}/run", json={**payload, "confirm": True}, headers={"X-User-Id": user})
        assert response.status_code == 200, response.text
        assert response.json()["ok"] == ok, (name, response.text)
        return response.json()["result"]

    assert (await run("people_search", {"q": "bob"}))["items"][0]["handle"] == "bobby"
    edge = await run("people_connection_request", {"handle": "bobby"})
    assert (await run("people_connections", {"status": "pending"}, "u2"))["items"][0]["direction"] == "incoming"
    await run("people_connection_decide", {"connection_id": edge["id"], "action": "accept"}, "u3", False)
    await run("people_connection_decide", {"connection_id": edge["id"], "action": "accept"}, "u2")
    # The approved tool prepares a phone action; it never rings by itself.
    initial_action = (await run("people_call_start", {"steer_ids": ["u2"]}))["client_action"]
    assert initial_action["type"] == "people.call.start" and initial_action["route"] == "auto"
    assert initial_action["participant_ids"] == ["u2"] and call_events.await_count == 0
    initial_ring = (await client.post(
        f"/v1/people/conversations/{initial_action['conversation_id']}/calls",
        json={"media": initial_action["media"], "participant_ids": initial_action["participant_ids"]},
    )).json()
    assert initial_ring["status"] == "ringing" and call_events.await_count == 1
    await run("people_call_end", {"call_id": initial_ring["id"]})
    edge4 = await run("people_connection_request", {"handle": "danny"})
    await run("people_connection_decide", {"connection_id": edge4["id"], "action": "accept"}, "u4")
    group_action = (await run("people_call_start", {"steer_ids": ["u2", "u4"], "route": "auto"}))["client_action"]
    assert group_action["participant_ids"] == ["u2", "u4"] and group_action["route"] == "auto"
    await run("people_call_start", {"steer_ids": ["u2", "u4"], "route": "nearby"}, ok=False)
    call_events.reset_mock()
    direct = await run("people_conversation_create", {"kind": "direct", "handle": "bobby"})
    room = direct["id"]
    await run("people_conversations")
    await run("people_conversation", {"conversation_id": room})
    await run("people_conversation", {"conversation_id": room}, "u3", False)

    # The agent path must queue without sending; approval executes exactly once.
    pending = await app.runtime._handle_call("u1", None, "interactive", tool_call("people_message_send", {"conversation_id": room, "text": "Reviewed hello"}))
    assert pending["status"] == "pending_approval"
    assert events.await_count == 0
    approval = await app.approvals.approve("u1", pending["approval_id"])
    assert approval.status == "executed", approval.result
    assert events.await_count == 1
    exercised.add("people_message_send")
    message = approval.result
    mid = message["id"]
    await run("people_messages", {"conversation_id": room})
    await run("people_messages", {"conversation_id": room}, "u3", False)
    await run("people_message_edit", {"message_id": mid, "text": "Edited"}, "u2", False)
    await run("people_message_edit", {"message_id": mid, "text": "Edited"})
    await run("people_message_react", {"message_id": mid, "emoji": "👍"}, "u2")
    await run("people_message_react", {"message_id": mid, "emoji": "👍", "remove": True}, "u2")
    await run("people_receipt", {"conversation_id": room, "read_seq": message["seq"]}, "u2")
    await run("people_mute", {"conversation_id": room, "muted": True})
    await run("people_message_delete", {"message_id": mid})

    # Approval is still required before the phone receives the action. Ringing
    # begins only after the phone executes the returned internet request.
    pending_call = await app.runtime._handle_call("u1", None, "interactive",
        tool_call("people_call_start", {"conversation_id": room, "route": "internet"}))
    assert pending_call["status"] == "pending_approval" and call_events.await_count == 0
    approved_call = await app.approvals.approve("u1", pending_call["approval_id"])
    action = approved_call.result["client_action"]
    assert approved_call.status == "executed" and action["participant_ids"] == ["u2"]
    assert call_events.await_count == 0
    response = await client.post(f"/v1/people/conversations/{room}/calls",
        json={"media": action["media"], "participant_ids": action["participant_ids"]})
    assert response.status_code == 201, response.text
    ringing = response.json()
    call_id = ringing["id"]
    assert ringing["status"] == "ringing" and call_events.await_count == 1
    exercised.add("people_call_start")
    await run("people_calls", {"conversation_id": room})
    await run("people_call_status", {"call_id": call_id})
    await run("people_call_status", {"call_id": call_id}, "u3", False)
    await run("people_call_end", {"call_id": call_id})
    await run("people_call_start", {"handle": "carol"}, ok=False)
    await run("people_call_start", {"handle": "bobby", "conversation_id": room}, ok=False)
    second_action = (await run("people_call_start", {"conversation_id": room, "media": "video"}))["client_action"]
    second = (await client.post(f"/v1/people/conversations/{room}/calls",
        json={"media": second_action["media"], "participant_ids": second_action["participant_ids"]})).json()
    await run("people_call_end", {"call_id": second["id"], "action": "cancel"})

    group = await run("people_conversation_create", {"kind": "group", "title": "Work"})
    gid = group["id"]
    invite = await run("people_invite", {"conversation_id": gid, "handle": "bobby", "max_uses": 1})
    assert (await run("people_invites", user="u2"))["items"]
    await run("people_invite_accept", {"invitation_id": invite["id"]}, "u2")
    # an unwanted targeted invitation can be declined (it no longer sits there for 30 days)
    spare = await run("people_conversation_create", {"kind": "group", "title": "Spare"})
    unwanted = await run("people_invite", {"conversation_id": spare["id"], "handle": "bobby"})
    await run("people_invite_decline", {"invitation_id": unwanted["id"]}, "u2")
    await run("people_add_steer", {"conversation_id": gid})
    await run("people_member_role", {"conversation_id": gid, "target_id": "u2", "role": "admin"})
    revoke = await run("people_invite", {"conversation_id": gid})
    await run("people_invite_revoke", {"conversation_id": gid, "invitation_id": revoke["id"]})
    await run("people_owner_transfer", {"conversation_id": gid, "user_id": "u2"})
    await run("people_leave", {"conversation_id": gid})
    await run("people_member_remove", {"conversation_id": gid, "target_id": "steer"}, "u2")
    # Remove a real active member; actor u1 re-enters via a fresh targeted invite.
    rejoin = await run("people_invite", {"conversation_id": gid, "handle": "alice"}, "u2")
    await run("people_invite_accept", {"invitation_id": rejoin["id"]})
    await run("people_member_remove", {"conversation_id": gid, "target_id": "u1"}, "u2")
    await run("people_report", {"user_id": "u2", "category": "spam", "reason": "Unwanted messages"})
    await run("people_block", {"user_id": "u2"})
    assert (await run("people_blocks"))["items"][0]["user_id"] == "u2"
    assert not (await run("people_search", {"q": "bob"}))["items"]
    await run("people_unblock", {"target_id": "u2"})

    # Pending message-request decisions reuse the same recipient-only policy.
    await client.put("/v1/people/me", json={"allow_message_requests": True}, headers={"X-User-Id": "u3"})
    requested = await run("people_conversation_create", {"kind": "direct", "handle": "carol"})
    await run("people_message_request_decide", {"conversation_id": requested["id"], "action": "accept"}, "u3")
    async with app.db.session_factory() as session:
        session.add(NearbyDevice(id="a" * 32, user_id="u1", sign_key="s" * 44, box_key="b" * 44))
        session.add(NearbyDevice(id="b" * 32, user_id="u2", sign_key="s" * 44, box_key="b" * 44))
        for owner, copy_id in (("u1", "copy-one"), ("u2", "copy-other")):
            session.add(NearbyShareCopy(id=copy_id, user_id=owner, source_user="source", body_hash="c" * 64,
                manifest={"v": 1, "title": "Received notes", "items": [], "files": []}, status="ready"))
        await session.commit()
    assert len((await run("nearby_status"))["registered_devices"]) == 1
    assert len((await run("nearby_copies"))["items"]) == 1
    assert (await run("nearby_copy_status", {"copy_id": "copy-one"}))["owner_id"] == "u1"
    await run("nearby_copy_status", {"copy_id": "copy-other"}, ok=False)
    expected = {n for n in new_registry.names() if new_registry.get(n).engine == "people"}
    assert exercised == expected, expected - exercised


async def test_mail_channel_and_telegram_tools_tenant_scope(app, client, new_registry):
    await quiet(app)
    async with app.db.session_factory() as session:
        session.add_all([
            InboundMessage(id="mail-one", user_id="u1", address_id="a", generation=1, event_id="a", payload_ciphertext="private", status="done", subject="100% budget", sender="sender@example.com"),
            InboundMessage(id="mail-other", user_id="u2", address_id="b", generation=1, event_id="b", payload_ciphertext="other", status="done", subject="100% budget"),
            InboundMessage(id="mail-running", user_id="u1", address_id="a", generation=1, event_id="c", payload_ciphertext="private", status="running"),
            Draft(id="draft-one", user_id="u1", body="Private", status="queued"),
            Delivery(id="delivery-one", user_id="u1", draft_id="draft-one", channel="email", recipient="reader@example.com", payload_ciphertext="private", status="pending"),
            Delivery(id="delivery-other", user_id="u2", draft_id="draft-other", channel="email", recipient="other@example.com", payload_ciphertext="private", status="sent"),
        ])
        await session.commit()
    exercised = set()

    async def run(name, args=None, ok=True, confirm=True):
        exercised.add(name)
        response = await client.post(f"/v1/tools/{name}/run", json={"arguments": args or {}, "confirm": confirm})
        assert response.status_code == 200, response.text
        assert response.json()["ok"] == ok, (name, response.text)
        return response.json()["result"]

    assert (await run("inbound_address")) == {"configured": False}
    assert len((await run("inbound_messages"))["items"]) == 2
    assert len((await run("inbound_search", {"q": "%"}))["messages"]) == 1
    assert "payload_ciphertext" not in str(await run("inbound_message", {"message_id": "mail-one"}))
    await run("inbound_message", {"message_id": "mail-other"}, False)
    await run("inbound_messages", {"before": "mail-other"}, False)
    await run("inbound_delete", {"message_id": "mail-running"}, False)
    await run("inbound_delete", {"message_id": "mail-other"}, False)
    await run("inbound_delete", {"message_id": "mail-one"})
    assert not (await run("inbound_search", {"q": "%"}))["messages"]
    assert len((await run("outbound_deliveries"))["items"]) == 1
    await run("outbound_delivery", {"delivery_id": "delivery-one"})
    await run("outbound_delivery", {"delivery_id": "delivery-other"}, False)
    await run("outbound_cancel", {"delivery_id": "delivery-other"}, False)
    assert (await run("outbound_cancel", {"delivery_id": "delivery-one"}))["status"] == "cancelled"
    await run("outbound_cancel", {"delivery_id": "delivery-one"}, False)
    ws = (await client.post("/v1/support/workspaces", json={"name": "Owner workspace"})).json()
    assert (await run("support_channel_status", {"workspace_id": ws["id"]}))["items"] == []
    await run("support_channel_deliveries", {"workspace_id": ws["id"]})
    for name in ("support_channel_status", "support_channel_deliveries"):
        denied = await client.post(f"/v1/tools/{name}/run", headers={"X-User-Id": "u2"}, json={"arguments": {"workspace_id": ws["id"]}})
        assert denied.status_code == 200 and not denied.json()["ok"]
    assert (await run("telegram_link_status"))["links"] == []
    expected = {n for n in new_registry.names() if new_registry.get(n).engine != "people"}
    assert exercised == expected, expected - exercised
    assert app.gateway.calls == []  # No AI/provider keys needed for any of these operations.
