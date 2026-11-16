import asyncio
import hashlib
import hmac
import json
from contextlib import suppress

import httpx
import pytest
from cryptography.fernet import Fernet
from sqlalchemy import select

from steer.db import utcnow
from steer.support.models import SupportCustomer, SupportEscalation, SupportMessage, SupportTicket
from steer.support_channels.models import ChannelConnection, ChannelInbox, ChannelOutbox
from steer.support_channels.transports import Transports

SECRET = "business-meta-secret-for-tests"
ACCESS = "private-business-access-token"
VERIFY = "private-business-verification-token"
PHONE = "123456789012345"
CUSTOMER = "2348012345678"
ADMIN = "2348098765432"


@pytest.fixture(autouse=True)
def channel_env(monkeypatch):
    monkeypatch.setenv("STEER_SECRET_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("STEER_AUTH_MODE", "dev")


@pytest.fixture
async def channels(app, client):
    engine = app.engines["support_channels"]
    engine._worker.cancel()
    with suppress(asyncio.CancelledError):
        await engine._worker
    engine._worker = None
    sent = []

    def handle(request):
        if request.method == "GET":
            if request.url.host == "api.telegram.org":
                return httpx.Response(200, json={"ok": True, "result": {"id": 123456789, "is_bot": True}})
            return httpx.Response(200, json={"id": PHONE})
        sent.append((str(request.url), json.loads(request.content)))
        if request.url.host == "api.telegram.org":
            return httpx.Response(200, json={"ok": True, "result": {"message_id": len(sent)}})
        return httpx.Response(200, json={"messages": [{"id": "wamid.sent." + str(len(sent))}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as http:
        engine.transport = Transports(http)
        workspace = (await client.post("/v1/support/workspaces", json={"name": "Test business"})).json()
        path = f"/v1/support/workspaces/{workspace['id']}/channels/whatsapp"
        response = await client.put(path, json={"phone_number_id": PHONE, "access_token": ACCESS,
            "app_secret": SECRET, "verify_token": VERIFY, "api_version": "v27.0", "owner_template": "customer_escalation"})
        assert response.status_code == 200, response.text
        yield app, client, engine, workspace, response.json(), sent


def event(text="Human please", sender=CUSTOMER, mid="wamid.in.1", reply_to=None, phone=PHONE):
    message = {"id": mid, "from": sender, "timestamp": str(int(utcnow().timestamp())), "type": "text", "text": {"body": text}}
    if reply_to:
        message["context"] = {"id": reply_to}
    return {"object": "whatsapp_business_account", "entry": [{"changes": [{"value": {
        "metadata": {"phone_number_id": phone}, "messages": [message]}}]}]}


async def hook(client, connection, data, secret=SECRET):
    raw = json.dumps(data, separators=(",", ":")).encode()
    signature = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return await client.post("/hooks/support/" + connection["id"], content=raw,
        headers={"X-Hub-Signature-256": signature, "Content-Type": "application/json"})


async def test_configuration_is_encrypted_scoped_and_secret_validation_private(channels):
    app, client, _, ws, connection, _ = channels
    path = f"/v1/support/workspaces/{ws['id']}/channels"
    response = await client.get(path)
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    assert all(secret not in response.text for secret in (SECRET, ACCESS, VERIFY))
    assert (await client.get(path, headers={"X-User-Id": "other"})).status_code in (403, 404)
    invalid = await client.put(path + "/whatsapp", json={"access_token": ACCESS, "extra": SECRET})
    assert invalid.status_code == 422 and ACCESS not in invalid.text and SECRET not in invalid.text
    async with app.db.session_factory() as session:
        stored = await session.get(ChannelConnection, connection["id"])
        assert all(secret not in stored.credential_ciphertext for secret in (SECRET, ACCESS, VERIFY))
    check = await client.get("/hooks/support/" + connection["id"], params={
        "hub.mode": "subscribe", "hub.verify_token": VERIFY, "hub.challenge": "1234"})
    assert check.status_code == 200 and check.text == "1234"


async def test_webhook_signatures_dedupe_number_scope_and_bounded_body(channels):
    app, client, _, _, connection, _ = channels
    assert (await hook(client, connection, event(), secret="wrong")).status_code == 403
    assert (await hook(client, connection, event(phone="999999999"))).json()["accepted"] == 0
    assert (await hook(client, connection, event("PRIVATE_CUSTOMER_TEXT"))).json()["accepted"] == 1
    assert (await hook(client, connection, event("PRIVATE_CUSTOMER_TEXT"))).json()["accepted"] == 0
    async with app.db.session_factory() as session:
        row = await session.scalar(select(ChannelInbox))
        assert row.status == "pending" and "PRIVATE_CUSTOMER_TEXT" not in row.payload_ciphertext
    response = await client.post("/hooks/support/" + connection["id"], content=b"x" * 256001,
        headers={"X-Hub-Signature-256": "invalid"})
    assert response.status_code == 413


async def test_whatsapp_business_customer_handoff_owner_reply_and_real_delivery_status(channels, monkeypatch):
    app, client, engine, ws, connection, sent = channels

    async def personal_agent_must_never_run(*args, **kwargs):
        raise AssertionError("support channel invoked personal agent")

    monkeypatch.setattr(app.runtime, "run", personal_agent_must_never_run)
    response = await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {
        "channel": "whatsapp", "target": ADMIN, "relay_mode": "exact", "learn_answers": False}})
    assert response.status_code == 200, response.text
    assert (await hook(client, connection, event())).status_code == 200
    await engine.run_once()
    assert len(sent) == 2, sent
    assert any(body["type"] == "template" and body["to"] == ADMIN for _, body in sent)
    assert any(body["type"] == "text" and body["to"] == CUSTOMER for _, body in sent)
    async with app.db.session_factory() as session:
        escalation = await session.scalar(select(SupportEscalation))
        owner = await session.scalar(select(ChannelOutbox).where(ChannelOutbox.purpose == "owner"))
        owner_mid = owner.provider_message_id
        assert escalation.sent_message_ids == ["queued:" + owner.id]
        assert (await session.scalar(select(ChannelInbox))).status == "done"
    assert (await hook(client, connection, event("We reopen at 10:00", ADMIN, "wamid.owner.1", owner_mid))).status_code == 200
    await engine.run_once()
    assert any(body.get("text", {}).get("body") == "We reopen at 10:00" and body["to"] == CUSTOMER for _, body in sent)
    async with app.db.session_factory() as session:
        staff = await session.scalar(select(SupportMessage).where(SupportMessage.sender == "staff"))
        outbox = await session.scalar(select(ChannelOutbox).where(ChannelOutbox.message_id == staff.id))
        assert outbox.status == "accepted" and staff.meta["delivery_status"] == "accepted"
        mid = outbox.provider_message_id
    status = {"object": "whatsapp_business_account", "entry": [{"changes": [{"value": {
        "metadata": {"phone_number_id": PHONE}, "statuses": [{"id": mid, "status": "read", "recipient_id": CUSTOMER,
            "timestamp": str(int(utcnow().timestamp()))}]}}]}]}
    await hook(client, connection, status)
    await engine.run_once()
    async with app.db.session_factory() as session:
        staff = await session.get(SupportMessage, staff.id)
        assert staff.meta["delivery_status"] == "read" and staff.meta["delivered"] is True
    count = len(sent)
    await hook(client, connection, event("We reopen at 10:00", ADMIN, "wamid.owner.1", owner_mid))
    await engine.run_once()
    assert len(sent) == count


async def test_revoking_connection_cancels_pending_jobs_and_erases_credentials(channels):
    app, client, engine, ws, connection, sent = channels
    await hook(client, connection, event())
    result = await client.delete(f"/v1/support/workspaces/{ws['id']}/channels/whatsapp")
    assert result.status_code == 204
    await engine.run_once()
    assert sent == []
    assert (await hook(client, connection, event(mid="new"))).status_code == 404
    async with app.db.session_factory() as session:
        row = await session.get(ChannelConnection, connection["id"])
        assert row.credential_ciphertext == "" and row.enabled is False
        assert (await session.scalar(select(ChannelInbox))).status == "failed"


async def test_business_telegram_private_webhook_uses_its_own_bot(channels):
    app, client, engine, ws, _, sent = channels
    token = "123456789:" + "A" * 32
    response = await client.put(f"/v1/support/workspaces/{ws['id']}/channels/telegram", json={
        "bot_token": token, "webhook_secret": "private_telegram_webhook_secret"})
    assert response.status_code == 200, response.text
    connection = response.json()
    payload = {"update_id": 1, "message": {"message_id": 4, "from": {"id": 123456, "is_bot": False},
        "chat": {"id": 123456, "type": "private"}, "date": int(utcnow().timestamp()), "text": "Human please"}}
    headers = {"X-Telegram-Bot-Api-Secret-Token": "private_telegram_webhook_secret"}
    path = "/hooks/support/" + connection["id"]
    assert (await client.post(path, json=payload)).status_code == 403
    assert (await client.post(path, json=payload, headers=headers)).json()["accepted"] == 1
    await engine.run_once()
    assert len(sent) == 1 and sent[0][0].startswith("https://api.telegram.org/bot" + token)
    assert sent[0][1]["chat_id"] == "123456"
    assert (await client.post(path, json=payload, headers=headers)).json()["accepted"] == 0
    payload["update_id"] = 2
    payload["message"]["chat"]["type"] = "group"
    assert (await client.post(path, json=payload, headers=headers)).json()["accepted"] == 0


async def test_unknown_outbound_result_is_not_automatically_retried(channels):
    app, client, engine, ws, connection, sent = channels
    await hook(client, connection, event())
    # Process the input alone to leave a durable outbound reply pending.
    async with app.db.session_factory() as session:
        job = await session.scalar(select(ChannelInbox))
        job_id = job.id
    await engine.process_inbox(job_id)
    attempts = []

    def timeout(request):
        attempts.append(request)
        raise httpx.ReadTimeout("private provider information", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(timeout)) as http:
        engine.transport = Transports(http)
        await engine.run_once()
        await engine.run_once()
    assert len(attempts) == 1
    async with app.db.session_factory() as session:
        row = await session.scalar(select(ChannelOutbox))
        assert row.status == "unknown" and row.error_code == "transport_uncertain"
