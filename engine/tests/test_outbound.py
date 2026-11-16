import smtplib
import ssl
from types import SimpleNamespace

import pytest
import pytest_asyncio
from cryptography.fernet import Fernet
from sqlalchemy import select

from steer.outbound import transports
from steer.outbound.credentials import Cipher, account_scope
from steer.outbound.engine import OutboundEngine
from steer.outbound.models import Delivery, SMTPAccount
from steer.tools.messaging import Draft, create_draft
from tests.conftest import reply, tool_call

SMTP = {"host": "smtp.gmail.com", "port": 465, "tls_mode": "ssl", "from_email": "owner@example.com",
        "username": "owner@example.com", "password": "private-app-password"}


@pytest.fixture(autouse=True)
def env(monkeypatch):
    monkeypatch.setenv("STEER_SECRET_KEY", Fernet.generate_key().decode())


@pytest_asyncio.fixture
async def outbound(app, monkeypatch):
    current = app.engines.get("outbound")
    if hasattr(current, "stop"):
        await current.stop()
    engine = current if isinstance(current, OutboundEngine) else OutboundEngine(app)
    monkeypatch.setitem(app.engines, "outbound", engine)
    engine.sent = []
    async def smtp(settings, credentials, recipient, subject, body, message_id):
        engine.sent.append({"settings": settings, "credentials": credentials, "recipient": recipient, "body": body, "message_id": message_id})
        return message_id or "authenticated"
    monkeypatch.setattr(engine.transport, "smtp", smtp)
    return engine


async def configure(client):
    response = await client.put("/v1/outbound/smtp", json=SMTP)
    assert response.status_code == 200, response.text
    return response


async def draft(app, channel="email", recipient="reader@example.com", body="A reviewed message", user="u1"):
    async with app.db.session_factory() as s:
        row = await create_draft(s, user, body, channel, recipient, "Review")
        await s.commit()
        return row.id


async def send(client, draft_id, confirm=True):
    return await client.post("/v1/tools/message_send/run", json={"arguments": {"draft_id": draft_id}, "confirm": confirm})


async def test_credentials_are_scoped_private_and_tls_host_validation(outbound, app, client):
    response = await configure(client)
    assert "password" not in response.text and response.headers["cache-control"] == "no-store"
    async with app.db.session_factory() as s:
        account = await s.scalar(select(SMTPAccount))
        assert SMTP["password"] not in account.credential_ciphertext
        assert outbound.cipher.open(account_scope(account), account.credential_ciphertext) == {"password": SMTP["password"]}
        with pytest.raises(Exception):
            outbound.cipher.open(account_scope(account).replace("u1", "u2"), account.credential_ciphertext)
    assert (await client.get("/v1/outbound/smtp", headers={"X-User-Id": "u2"})).json()["configured"] is False
    for patch in ({"host": "127.0.0.1"}, {"host": "attacker.example.com"}, {"port": 25}, {"port": 587, "tls_mode": "ssl"}):
        assert (await client.put("/v1/outbound/smtp", json={**SMTP, **patch})).status_code == 422
    secret = "x" * 4100
    invalid = await client.put("/v1/outbound/smtp", json={**SMTP, "password": secret})
    assert invalid.status_code == 422 and secret not in invalid.text and "private-app-password" not in invalid.text
    probe = await client.post("/v1/outbound/smtp/test")
    assert probe.json() == {"ok": True} and outbound.sent[0]["recipient"] is None


async def test_confirm_queue_commit_dedupe_and_provider_acceptance(outbound, app, client):
    await configure(client)
    draft_id = await draft(app)
    assert (await send(client, draft_id, False)).status_code == 428
    async with app.db.session_factory() as s:
        assert not (await s.scalars(select(Delivery))).all()
    response = await send(client, draft_id)
    assert response.status_code == 200 and response.json()["ok"], response.text
    queued = response.json()["result"]
    assert queued["status"] == "queued" and "sent" not in queued
    delivery_id = queued["delivery"]["id"]
    assert queued["draft"]["status"] == "queued" and not outbound.sent
    duplicate = (await send(client, draft_id)).json()["result"]
    assert duplicate["delivery"]["id"] == delivery_id
    assert (await client.get("/v1/outbound/deliveries/" + delivery_id, headers={"X-User-Id": "u2"})).status_code == 404
    await outbound.run_once()
    result = (await client.get("/v1/outbound/deliveries/" + delivery_id)).json()
    assert result["status"] == "accepted" and len(outbound.sent) == 1
    assert (await send(client, draft_id)).json()["result"]["status"] == "accepted"
    await outbound.run_once()
    assert len(outbound.sent) == 1
    async with app.db.session_factory() as s:
        row = await s.get(Delivery, delivery_id)
        assert row.payload_ciphertext == ""
        assert (await s.get(Draft, draft_id)).status == "sent"


async def test_agent_approval_serializable_and_no_sends_before_commit(outbound, app, client, fake_gateway):
    await configure(client)
    draft_id = await draft(app)
    fake_gateway.script = [reply(tool_calls=[tool_call("message_send", {"draft_id": draft_id})]), reply("Waiting for approval")]
    result = await app.runtime.run("u1", "Send my reviewed message")
    assert len(result.approvals) == 1 and not outbound.sent
    async with app.db.session_factory() as s:
        assert not (await s.scalars(select(Delivery))).all()
    response = await client.post(f"/v1/approvals/{result.approvals[0]}/approve")
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "executed" and response.json()["result"]["status"] == "queued"
    await outbound.run_once()
    assert len(outbound.sent) == 1


async def test_revocation_cancel_unknown_and_no_replay(outbound, app, client, monkeypatch):
    await configure(client)
    first = (await send(client, await draft(app))).json()["result"]["delivery"]["id"]
    assert (await client.delete("/v1/outbound/smtp")).status_code == 204
    await outbound.run_once()
    assert not outbound.sent
    assert (await client.get("/v1/outbound/deliveries/" + first)).json()["status"] == "cancelled"
    await configure(client)
    second = (await send(client, await draft(app))).json()["result"]["delivery"]["id"]
    async def unknown(*args):
        raise transports.DeliveryFailure("smtp_connection_failed", uncertain=True)
    monkeypatch.setattr(outbound.transport, "smtp", unknown)
    await outbound.run_once()
    assert (await client.get("/v1/outbound/deliveries/" + second)).json()["status"] == "unknown"
    third_draft = await draft(app)
    third = (await send(client, third_draft)).json()["result"]["delivery"]["id"]
    async with app.db.session_factory() as s:
        row = await s.get(Delivery, third)
        row.status = "sending"
        await s.commit()
    await outbound.start()
    await outbound.stop()
    async with app.db.session_factory() as s:
        row = await s.get(Delivery, third)
        assert row.status == "unknown" and row.error_code == "interrupted_send" and row.payload_ciphertext == ""
        assert (await s.get(Draft, third_draft)).status == "unknown"
    await outbound.run_once()
    assert not outbound.sent


async def test_unsupported_missing_configuration_and_other_user_fail_honestly(outbound, app, client):
    missing = (await send(client, await draft(app))).json()
    assert not missing["ok"] and "configure" in missing["result"]["error"]
    await configure(client)
    for channel in ("sms", "note", "whatsapp"):
        response = (await send(client, await draft(app, channel))).json()
        assert not response["ok"] and "not connected" in response["result"]["error"]
    other = await draft(app, user="u2")
    assert not (await send(client, other)).json()["ok"]
    outbound.cipher = Cipher("")
    assert not (await send(client, await draft(app))).json()["ok"]
    assert not outbound.sent


async def test_telegram_only_linked_chats_and_rechecks_revocation(outbound, app, client, monkeypatch):
    from steer.telegram.models import TelegramLink
    telegram = app.engines["telegram"]
    monkeypatch.setattr(telegram, "ensure_client", lambda: SimpleNamespace())
    async with app.db.session_factory() as s:
        s.add(TelegramLink(user_id="u1", chat_id="12345", telegram_user_id="12345"))
        s.add(TelegramLink(user_id="u2", chat_id="67890", telegram_user_id="67890"))
        s.add(TelegramLink(user_id="u1", chat_id="legacy-unverified"))
        await s.commit()
    assert not (await send(client, await draft(app, "telegram", "67890"))).json()["ok"]
    assert not (await send(client, await draft(app, "telegram", "legacy-unverified"))).json()["ok"]
    queued = (await send(client, await draft(app, "telegram", "me"))).json()["result"]
    async with app.db.session_factory() as s:
        link = await s.scalar(select(TelegramLink).where(TelegramLink.user_id == "u1", TelegramLink.chat_id == "12345"))
        link.active = False
        await s.commit()
    await outbound.run_once()
    result = (await client.get("/v1/outbound/deliveries/" + queued["delivery"]["id"])).json()
    assert result["status"] == "failed" and result["error_code"] == "telegram_link_removed"


async def test_rollback_never_dispatches_and_unexpected_transport_error_is_unknown(outbound, app, client, monkeypatch):
    await configure(client)
    draft_id = await draft(app)
    async with app.db.session_factory() as s:
        await outbound.enqueue(s, "u1", draft_id)
        await s.rollback()
    await outbound.run_once()
    assert not outbound.sent
    queued = (await send(client, draft_id)).json()["result"]["delivery"]["id"]
    async def unexpected(*args):
        raise OSError("upstream detail with secret")
    monkeypatch.setattr(outbound.transport, "smtp", unexpected)
    await outbound.run_once()
    result = (await client.get("/v1/outbound/deliveries/" + queued)).json()
    assert result["status"] == "unknown" and result["error_code"] == "delivery_unavailable"
    assert "secret" not in str(result)


def test_smtp_tls_auth_acceptance_quit_failure_and_ambiguity(monkeypatch):
    events = []
    class FakeSMTP:
        def __init__(self, host, port, **kwargs):
            events.append((host, port, kwargs))
        def ehlo(self): events.append("ehlo")
        def starttls(self, context):
            assert context.check_hostname and context.verify_mode == ssl.CERT_REQUIRED
            events.append("tls")
        def login(self, user, password): events.append("auth")
        def send_message(self, message, **kwargs):
            events.append((message, kwargs))
            return {}
        def quit(self): raise OSError("quit failed after accepted")
        def close(self): pass
    monkeypatch.setattr(transports, "PinnedSMTP", FakeSMTP)
    monkeypatch.setattr(transports, "resolve_public", lambda *args: "93.184.216.34")
    settings = {**SMTP, "port": 587, "tls_mode": "starttls"}
    assert transports.send_smtp_sync(settings, {"password": "secret"}, "reader@example.com", "Hello", "body", "<id@example.com>") == "<id@example.com>"
    assert events[1:5] == ["ehlo", "tls", "ehlo", "auth"]
    assert events[0][2]["ip"] == "93.184.216.34"
    events.clear()
    assert transports.send_smtp_sync(settings, {"password": "secret"}, None, "", "", "") == "authenticated"
    assert not any(isinstance(e, tuple) and len(e) == 2 for e in events)
    def disconnect(*args, **kwargs): raise smtplib.SMTPServerDisconnected("secret")
    monkeypatch.setattr(FakeSMTP, "send_message", disconnect)
    with pytest.raises(transports.DeliveryFailure) as caught:
        transports.send_smtp_sync(settings, {"password": "secret"}, "reader@example.com", "Hello", "body", "<id@example.com>")
    assert caught.value.uncertain and "secret" not in str(caught.value)


def test_dns_private_addresses_and_pinned_socket(monkeypatch):
    monkeypatch.setattr(transports.socket, "getaddrinfo", lambda *args, **kwargs: [(2, 1, 6, "", ("127.0.0.1", 465))])
    with pytest.raises(transports.DeliveryFailure, match="smtp_host_not_public"):
        transports.resolve_public("smtp.gmail.com", 465)
    connection = []
    raw = SimpleNamespace(close=lambda: None)
    monkeypatch.setattr(transports.socket, "create_connection", lambda target, *args: connection.append(target) or raw)
    smtp = object.__new__(transports.PinnedSMTP)
    smtp.pinned_ip, smtp.source_address, smtp.implicit_tls = "93.184.216.34", None, True
    smtp.tls_context = SimpleNamespace(wrap_socket=lambda sock, server_hostname: (sock, server_hostname))
    assert smtp._get_socket("smtp.gmail.com", 465, 15) == (raw, "smtp.gmail.com")
    assert connection == [("93.184.216.34", 465)]
