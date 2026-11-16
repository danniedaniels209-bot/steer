"""Tests for Engine 10: steer.email."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

import httpx
import respx
from cryptography.fernet import Fernet
from sqlalchemy import select

from steer.db import new_id
from steer.email import service as email_service
from steer.email.credentials import EmailCredentialError
from steer.email.models import EmailAccount
from steer.email.adapters import (
    IMAPAdapter,
    MicrosoftGraphMailAdapter,
    RawEmailMessage,
)
from steer.llm.types import Priority
from steer.tools import messaging, tasks as core_tasks
from steer.watchers.models import WatchRule
from tests.conftest import FakeOutbound, USER, reply, tool_call


class _FakeIMAPClient:
    def __init__(self, raw_by_uid: dict[bytes, bytes]) -> None:
        self.raw_by_uid = raw_by_uid
        self.logged_out = False

    def login(self, username: str, password: str):
        return ("OK", [b"Logged in"])

    def select(self, folder: str = "INBOX", readonly: bool = True):
        return ("OK", [b"1"])

    def uid(self, command: str, arg1, arg2):
        if command == "search":
            return ("OK", [b" ".join(self.raw_by_uid.keys())])
        if command == "fetch":
            raw = self.raw_by_uid[arg1]
            return ("OK", [(b"1 (RFC822 {123})", raw)])
        raise AssertionError(f"unexpected IMAP uid command: {command}")

    def logout(self):
        self.logged_out = True
        return ("BYE", [b"bye"])


async def test_imap_and_graph_adapters_and_privacy_defaults(app, fake_gateway):
    await app.engines["scheduler"].stop()
    fake_rfc = (
        b"From: Alice <alice@example.com>\r\n"
        b"To: Bob <bob@example.com>\r\n"
        b"Subject: Q4 Budget Review\r\n"
        b"Date: Thu, 12 Nov 2026 10:00:00 +0000\r\n"
        b"Message-ID: <msg-1@example.com>\r\n"
        b"Content-Type: text/plain; charset=utf-8\r\n\r\n"
        b"Please submit the final Q4 spreadsheet by 2026-11-20.\r\n"
    )
    fake_imap = _FakeIMAPClient({b"101": fake_rfc})
    imap = IMAPAdapter(
        host="imap.example.com",
        username="bob@example.com",
        password="secret",
        client_factory=lambda h, p: fake_imap,
    )
    fetched_imap = await imap.fetch_recent(limit=5)
    assert len(fetched_imap) == 1
    assert fetched_imap[0].external_id == "101"
    assert fetched_imap[0].subject == "Q4 Budget Review"
    assert "alice@example.com" in fetched_imap[0].sender
    assert "2026-11-20" in (fetched_imap[0].body_text or "")
    assert fake_imap.logged_out is True

    # Microsoft Graph adapter mocked via respx (zero real network)
    with respx.mock(assert_all_called=True) as mock:
        mock.get("https://graph.microsoft.com/v1.0/me/mailFolders/INBOX/messages").mock(
            return_value=httpx.Response(
                200,
                json={
                    "value": [
                        {
                            "id": "graph-1",
                            "conversationId": "conv-1",
                            "internetMessageId": "<g1@example.com>",
                            "subject": "Project Kickoff",
                            "from": {"emailAddress": {"name": "Carol", "address": "carol@example.com"}},
                            "toRecipients": [{"emailAddress": {"name": "Bob", "address": "bob@example.com"}}],
                            "receivedDateTime": "2026-11-12T08:30:00Z",
                            "body": {"contentType": "html", "content": "<p>Action item: send contract by 2026-11-18</p>"},
                        }
                    ]
                },
            )
        )
        graph = MicrosoftGraphMailAdapter(access_token="tok-123", owner_email="bob@example.com")
        fetched_graph = await graph.fetch_recent(limit=5)
    assert len(fetched_graph) == 1
    assert fetched_graph[0].thread_id == "conv-1"
    assert fetched_graph[0].body_text == "Action item: send contract by 2026-11-18"

    # Default privacy: metadata + summary stored, raw body omitted unless store_body=True
    fake_gateway.script = [
        reply(
            json.dumps(
                {
                    "summary": "Alice requested the final Q4 spreadsheet by Nov 20.",
                    "needs_reply": True,
                    "commitments": ["Submit final Q4 spreadsheet"],
                    "deadlines": [{"title": "Submit Q4 spreadsheet", "due_at": "2026-11-20T17:00:00+00:00", "priority": 1}],
                }
            )
        ),
        reply("Summary when opted in."),
    ]

    async with app.db.session_factory() as s:
        res_priv = await email_service.sync_inbox(
            s, USER, adapter=imap, store_body=False, gateway=app.gateway
        )
        assert res_priv["stored_body"] is False
        assert res_priv["messages"][0]["body_text"] is None
        assert res_priv["messages"][0]["body_stored"] is False
        assert "Q4 spreadsheet" in (res_priv["messages"][0]["summary"] or "")

        acc = await email_service.create_or_update_account(
            s, USER, provider="custom", label="OptIn", store_body=True
        )
        app.engines["email"].register_adapter(acc.id, imap)
        res_optin = await app.engines["email"].sync_user(s, USER, account_id=acc.id)
        assert res_optin["stored_body"] is True
        assert "2026-11-20" in (res_optin["messages"][0]["body_text"] or "")
        await s.commit()


async def test_background_summary_commitments_and_followups(app, fake_gateway):
    await app.engines["scheduler"].stop()
    seen_priorities: list[Priority] = []
    orig_chat = app.gateway.chat

    async def spy_chat(messages, model="smart", tools=None, priority=Priority.INTERACTIVE, **kw):
        seen_priorities.append(priority)
        return await orig_chat(messages, model=model, tools=tools, priority=priority, **kw)

    app.gateway.chat = spy_chat
    now = datetime.now(timezone.utc)

    class _MemAdapter:
        provider = "custom"

        def __init__(self, msgs):
            self.msgs = msgs

        async def fetch_recent(self, *, limit=20, folder="INBOX", since=None):
            return self.msgs[:limit]

    adapter = _MemAdapter(
        [
            RawEmailMessage(
                external_id="m1",
                thread_id="thr-contract",
                subject="Signed NDA Deadline",
                sender="legal@partner.org",
                recipients=["bob@example.com"],
                direction="inbound",
                received_at=now - timedelta(days=5),
                body_text="Please return the signed NDA by 2026-11-25T17:00:00+00:00.",
            ),
            RawEmailMessage(
                external_id="m2",
                thread_id="thr-proposal",
                subject="Partnership Proposal",
                sender="bob@example.com",
                recipients=["alex@client.io"],
                direction="outbound",
                received_at=now - timedelta(days=4),
                body_text="Sent the proposal, waiting on your thoughts.",
            ),
            RawEmailMessage(
                external_id="m3a",
                thread_id="thr-closed",
                subject="Quick Question",
                sender="dan@vendor.com",
                recipients=["bob@example.com"],
                direction="inbound",
                received_at=now - timedelta(days=6),
                body_text="Can we meet Thursday?",
            ),
            RawEmailMessage(
                external_id="m3b",
                thread_id="thr-closed",
                subject="Re: Quick Question",
                sender="bob@example.com",
                recipients=["dan@vendor.com"],
                direction="outbound",
                received_at=now - timedelta(days=5),
                body_text="Yes, Thursday works.",
            ),
        ]
    )

    payload_json = json.dumps(
        {
            "summary": "Legal awaits signed NDA by 2026-11-25.",
            "needs_reply": True,
            "commitments": ["Return signed NDA"],
            "deadlines": [{"title": "Return signed NDA", "due_at": "2026-11-25T17:00:00+00:00", "priority": 1}],
        }
    )
    fake_gateway.script = [reply(payload_json) for _ in range(5)]

    app.engines["email"].register_adapter(USER, adapter)
    async with app.db.session_factory() as s:
        sync_out = await app.engines["email"].sync_user(s, USER)
        assert sync_out["fetched"] == 4
        assert seen_priorities and all(p == Priority.BACKGROUND for p in seen_priorities)

        ext_out = await email_service.extract_commitments_and_tasks(
            s,
            USER,
            thread_id="thr-contract",
            gateway=app.gateway,
            content_override="Please return the signed NDA by 2026-11-25T17:00:00+00:00.",
        )
        assert len(ext_out["created_tasks"]) == 1
        assert len(ext_out["created_watches"]) == 1

        all_tasks = await core_tasks.list_tasks(s, USER, status="open")
        assert any(t.title == "Return signed NDA" and t.source == "email" for t in all_tasks)

        watches = list((await s.scalars(select(WatchRule).where(WatchRule.user_id == USER))).all())
        assert any(w.kind == "deadline" and w.title == "Return signed NDA" for w in watches)

        followups = await email_service.detect_unanswered_followups(s, USER, days=3, now=now)
        thread_types = {f["thread_id"]: f["followup_type"] for f in followups}
        assert thread_types == {
            "thr-contract": "needs_your_reply",
            "thr-proposal": "awaiting_their_reply",
        }
        assert "thr-closed" not in thread_types
        await s.commit()


async def test_email_agent_tools_draft_approval_and_api(app, client, fake_gateway, monkeypatch):
    await app.engines["scheduler"].stop()
    if (outbound := app.engines.get("outbound")) is not None and hasattr(outbound, "stop"):
        await outbound.stop()
    monkeypatch.setitem(app.engines, "outbound", FakeOutbound())
    now = datetime.now(timezone.utc)
    async with app.db.session_factory() as s:
        await email_service.ingest_raw_messages(
            s,
            USER,
            [
                RawEmailMessage(
                    external_id="ext-10",
                    thread_id="thr-api",
                    subject="Invoice #42",
                    sender="billing@acme.com",
                    recipients=["bob@example.com"],
                    direction="inbound",
                    received_at=now - timedelta(days=4),
                    body_text="Please pay Invoice #42 by 2026-11-30.",
                )
            ],
            store_body=False,
            gateway=None,
            summarize=True,
        )
        await s.commit()

    # Agent tool calls: fetch + draft reply into message_drafts
    fake_gateway.script = [
        reply(tool_calls=[tool_call("email_fetch_recent", {"limit": 5}, "e1")]),
        reply(
            tool_calls=[
                tool_call(
                    "email_draft_reply",
                    {
                        "thread_id": "thr-api",
                        "body": "Hi Billing team, we have scheduled payment for Invoice #42.",
                    },
                    "e2",
                )
            ]
        ),
        reply("Fetched email and saved reply draft."),
    ]

    res = await app.runtime.run(USER, "Check email and draft a reply about Invoice #42", mode="interactive")
    assert res.status == "completed"
    assert "draft" in res.output.lower()

    async with app.db.session_factory() as s:
        drafts = await messaging.list_drafts(s, USER, status="draft")
        assert len(drafts) == 1
        draft = drafts[0]
        assert draft.channel == "email"
        assert draft.recipient == "billing@acme.com"
        assert draft.subject == "Re: Invoice #42"

    # Sending must go through APPROVAL via message_send
    fake_gateway.script = [
        reply(tool_calls=[tool_call("message_send", {"draft_id": draft.id, "reason": "User asked to send reply"}, "ms1")]),
        reply("Queued email send for your approval."),
    ]

    paused = await app.runtime.run(USER, "Send that email reply draft", mode="interactive")
    assert paused.status == "completed"
    assert len(paused.approvals) == 1

    async with app.db.session_factory() as s:
        still_draft = await s.get(messaging.Draft, draft.id)
        assert still_draft is not None and still_draft.status == "draft"

    approved = await app.approvals.approve(USER, paused.approvals[0])
    assert approved.status == "executed"
    async with app.db.session_factory() as s:
        sent_draft = await s.get(messaging.Draft, draft.id)
        assert sent_draft is not None and sent_draft.status == "sent"

    # REST API endpoints
    r_list = await client.get("/v1/email/messages")
    assert r_list.status_code == 200
    assert r_list.json()["count"] == 1
    assert r_list.json()["messages"][0]["body_text"] is None

    fake_gateway.script = [
        reply('{"summary":"Invoice #42 waiting payment.","needs_reply":true,"commitments":["Pay Invoice #42"],"deadlines":[]}')
    ]
    r_sum = await client.post("/v1/email/threads/thr-api/summarize", json={"extra_text": "Reminder"})
    assert r_sum.status_code == 200
    assert "Invoice #42" in r_sum.json()["summary"]

    r_fup = await client.get("/v1/email/followups?days=3")
    assert r_fup.status_code == 200
    assert r_fup.json()["count"] == 1

    r_draft = await client.post(
        "/v1/email/draft-reply",
        json={"thread_id": "thr-api", "body": "Second draft via REST."},
    )
    assert r_draft.status_code == 200
    assert r_draft.json()["draft"]["channel"] == "email"


async def test_email_account_fernet_encryption_binding_redaction_and_legacy_migration(
    app, client, monkeypatch
) -> None:
    await app.engines["scheduler"].stop()
    monkeypatch.delenv("STEER_SECRET_KEY", raising=False)
    app.settings.secret_key = ""

    # 1. Fail closed when storing credentials without a valid STEER_SECRET_KEY
    r_no_key = await client.post(
        "/v1/email/accounts",
        json={
            "provider": "imap",
            "label": "NoKey",
            "host": "imap.example.com",
            "username": "bob@example.com",
            "password": "imap-super-secret-password",
        },
    )
    assert r_no_key.status_code == 503
    assert r_no_key.headers.get("cache-control") == "no-store"
    assert "STEER_SECRET_KEY" in r_no_key.json()["detail"]
    async with app.db.session_factory() as s:
        assert (await email_service.list_accounts(s, USER)) == []

    # 1b. Sanitized 422 validation responses: never echo raw input/ctx/body or secret values, and always set no-store
    leaked_candidate = "super-sensitive-password-value"
    r_bad_type = await client.post(
        "/v1/email/accounts",
        json={"provider": "imap", "port": "not-an-int", "password": leaked_candidate},
    )
    assert r_bad_type.status_code == 422
    assert r_bad_type.headers.get("cache-control") == "no-store"
    assert leaked_candidate not in r_bad_type.text
    for err in r_bad_type.json()["detail"]:
        assert "input" not in err and "ctx" not in err

    r_bad_json = await client.post(
        "/v1/email/accounts",
        content=f'{{"password": "{leaked_candidate}", malformed',
        headers={"Content-Type": "application/json"},
    )
    assert r_bad_json.status_code == 422
    assert r_bad_json.headers.get("cache-control") == "no-store"
    assert leaked_candidate not in r_bad_json.text
    for err in r_bad_json.json()["detail"]:
        assert "input" not in err and "ctx" not in err

    # 2. Store IMAP password via REST API with STEER_SECRET_KEY set: ciphertext bound, zero secret leakage
    fernet_key = Fernet.generate_key().decode()
    monkeypatch.setenv("STEER_SECRET_KEY", fernet_key)
    app.settings.secret_key = fernet_key

    secret_pw = "imap-super-secret-pw-123"
    r_create = await client.post(
        "/v1/email/accounts",
        json={
            "provider": "imap",
            "label": "Work IMAP",
            "email_address": "bob@example.com",
            "host": "imap.example.com",
            "username": "bob@example.com",
            "password": secret_pw,
        },
    )
    assert r_create.status_code == 200
    assert r_create.headers.get("cache-control") == "no-store"
    body_create = r_create.json()
    acc_id = body_create["account"]["id"]
    assert body_create["account"]["has_credentials"] is True
    for forbidden in ("password", "access_token", "config_json", "secrets_enc", secret_pw):
        assert forbidden not in r_create.text

    r_get = await client.get("/v1/email/accounts")
    assert r_get.status_code == 200
    assert r_get.headers.get("cache-control") == "no-store"
    for forbidden in ("password", "access_token", "config_json", "secrets_enc", secret_pw):
        assert forbidden not in r_get.text

    async with app.db.session_factory() as s:
        db_acc = await s.get(EmailAccount, acc_id)
        assert db_acc is not None and db_acc.config_json is not None
        assert secret_pw not in db_acc.config_json
        assert '"password"' not in db_acc.config_json
        raw_cfg = json.loads(db_acc.config_json)
        assert isinstance(raw_cfg.get("secrets_enc"), str) and raw_cfg["secrets_enc"]

        # Updating non-secret fields keeps encrypted secrets intact
        updated = await email_service.create_or_update_account(
            s, USER, account_id=acc_id, provider="imap", label="Renamed IMAP", host="imap.example.com", username="bob@example.com", store_body=True
        )
        assert updated.store_body is True
        adapter = email_service.build_adapter_for_account(updated)
        assert isinstance(adapter, IMAPAdapter)
        assert adapter.password == secret_pw
        await s.commit()

    # 3. Binding check: transplanting ciphertext to another user or another account MUST fail closed
    async with app.db.session_factory() as s:
        src = await s.get(EmailAccount, acc_id)
        assert src is not None
        foreign_user_acc = EmailAccount(
            id=acc_id + "_x",
            user_id="other-user",
            provider="imap",
            host="imap.example.com",
            username="eve@example.com",
            config_json=src.config_json,
        )
        other_acc_same_user = EmailAccount(
            id=new_id(),
            user_id=USER,
            provider="imap",
            host="imap.example.com",
            username="bob@example.com",
            config_json=src.config_json,
        )
        for bad_acc in (foreign_user_acc, other_acc_same_user):
            try:
                email_service.build_adapter_for_account(bad_acc)
                raise AssertionError("Expected EmailCredentialError on tampered binding")
            except EmailCredentialError as exc:
                assert exc.status_code == 503

        # Wrong key also fails closed
        try:
            email_service.build_adapter_for_account(src, secret_key=Fernet.generate_key().decode())
            raise AssertionError("Expected EmailCredentialError on wrong key")
        except EmailCredentialError:
            pass

    # 4. Encrypted Microsoft Graph token works via sync_inbox
    graph_tok = "graph-secret-oauth-token-999"
    async with app.db.session_factory() as s:
        g_acc = await email_service.create_or_update_account(
            s,
            USER,
            provider="microsoft_graph",
            label="Work 365",
            email_address="bob@example.com",
            access_token=graph_tok,
        )
        assert g_acc.config_json and graph_tok not in g_acc.config_json
        g_id = g_acc.id
        await s.commit()

    with respx.mock(assert_all_called=True) as mock:
        route = mock.get("https://graph.microsoft.com/v1.0/me/mailFolders/INBOX/messages").mock(
            return_value=httpx.Response(200, json={"value": []})
        )
        r_sync = await client.post("/v1/email/sync", json={"account_id": g_id, "limit": 5})
        assert r_sync.status_code == 200
        assert route.called
        assert route.calls[0].request.headers["authorization"] == f"Bearer {graph_tok}"

    # 5. Legacy plaintext row is migrated in place on read (GET /v1/email/accounts) without leaking secrets
    legacy_pw = "legacy-plaintext-password-000"
    async with app.db.session_factory() as s:
        legacy_acc = EmailAccount(
            user_id=USER,
            provider="imap",
            label="Legacy Account",
            email_address="legacy@example.com",
            host="imap.legacy.test",
            username="legacy@example.com",
            config_json=json.dumps({"password": legacy_pw, "custom_tag": "keep-me"}),
        )
        s.add(legacy_acc)
        await s.commit()
        legacy_id = legacy_acc.id

    r_migrated = await client.get("/v1/email/accounts")
    assert r_migrated.status_code == 200
    assert legacy_pw not in r_migrated.text
    assert "secrets_enc" not in r_migrated.text
    assert "config_json" not in r_migrated.text

    async with app.db.session_factory() as s:
        migrated = await s.get(EmailAccount, legacy_id)
        assert migrated is not None and migrated.config_json is not None
        assert legacy_pw not in migrated.config_json
        assert '"password"' not in migrated.config_json
        parsed = json.loads(migrated.config_json)
        assert parsed.get("custom_tag") == "keep-me"
        assert isinstance(parsed.get("secrets_enc"), str) and parsed["secrets_enc"]
        adapter_leg = email_service.build_adapter_for_account(migrated)
        assert isinstance(adapter_leg, IMAPAdapter)
        assert adapter_leg.password == legacy_pw

        # Clearing secret removes secrets_enc cleanly
        cleared = await email_service.create_or_update_account(
            s, USER, account_id=legacy_id, provider="imap", label="Cleared", host="imap.legacy.test", username="legacy@example.com", password=""
        )
        assert cleared.to_dict()["has_credentials"] is False
        assert "secrets_enc" not in (cleared.config_json or "")


async def test_email_g3_ssrf_starttls_and_fetch_limits(client, monkeypatch):
    """Verify G3 IMAP SSRF blocking, mandatory STARTTLS when use_ssl=False, and fetch/size caps."""
    import imaplib
    import socket
    from email.message import EmailMessage as PyEmailMessage
    import pytest

    from steer.email.adapters import (
        MAX_IMAP_FETCH_LIMIT,
        MailAdapterError,
        resolve_public_host,
        validate_imap_host_literal,
    )

    # 1. Local/private IMAP hosts rejected statically and at DNS resolution time
    for bad_host in ("127.0.0.1", "localhost", "169.254.169.254", "10.0.0.5", "0.0.0.0"):
        with pytest.raises(MailAdapterError):
            validate_imap_host_literal(bad_host)

    def _private_getaddrinfo(host, port, *args, **kwargs):
        return [(socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("127.0.0.1", int(port or 993)))]

    monkeypatch.setattr(socket, "getaddrinfo", _private_getaddrinfo)
    with pytest.raises(MailAdapterError):
        resolve_public_host("rebound.example.com", 993)

    bad_acc = await client.post(
        "/v1/email/accounts",
        json={
            "provider": "imap",
            "label": "SSRF Test",
            "email_address": "me@example.com",
            "host": "127.0.0.1",
            "port": 993,
            "username": "me@example.com",
            "password": "secret",
        },
    )
    assert bad_acc.status_code == 400

    # 2. Refuses plaintext when use_ssl=False and STARTTLS fails (both factory & pinned socket paths)
    from steer.email import adapters as email_adapters

    class _NoStartTLSClient:
        def starttls(self, ssl_context=None):
            raise imaplib.IMAP4.error("STARTTLS not supported")

        def logout(self):
            return ("BYE", [])

    imap_plain = IMAPAdapter(
        host="imap.example.com",
        port=143,
        use_ssl=False,
        username="bob@example.com",
        password="secret",
        client_factory=lambda h, p: _NoStartTLSClient(),
    )
    with pytest.raises(MailAdapterError, match="STARTTLS"):
        await imap_plain.fetch_recent(limit=5)

    recorded_pinned: list[tuple[str, int, str, float]] = []

    class _FakePinnedIMAP4:
        def __init__(self, host: str, port: int, *, pinned_ip: str, timeout: float) -> None:
            recorded_pinned.append((host, port, pinned_ip, timeout))

        def starttls(self, ssl_context=None):
            raise imaplib.IMAP4.error("STARTTLS rejected")

        def logout(self):
            return ("BYE", [])

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, *a, **k: [(socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("93.184.216.34", int(port or 143)))],
    )
    monkeypatch.setattr(email_adapters, "_PinnedIMAP4", _FakePinnedIMAP4)
    imap_pinned_plain = IMAPAdapter(
        host="imap.example.com",
        port=143,
        use_ssl=False,
        username="bob@example.com",
        password="secret",
    )
    with pytest.raises(MailAdapterError, match="STARTTLS"):
        await imap_pinned_plain.fetch_recent(limit=5)
    assert recorded_pinned and recorded_pinned[0][:3] == ("imap.example.com", 143, "93.184.216.34")

    # 3. Caps fetch_recent limit <= MAX_IMAP_FETCH_LIMIT and skips oversized messages
    msg_small = PyEmailMessage()
    msg_small["Subject"] = "Small OK"
    msg_small["From"] = "alice@example.com"
    msg_small["To"] = "bob@example.com"
    msg_small["Message-ID"] = "<small@example.com>"
    msg_small.set_content("Short message.")
    small_bytes = msg_small.as_bytes()

    class _SizedImapClient:
        def __init__(self):
            self.fetched_uids: list[bytes] = []

        def login(self, u, p):
            return ("OK", [b"logged in"])

        def select(self, mailbox, readonly=True):
            return ("OK", [b"120"])

        def uid(self, cmd, *args):
            up = str(cmd).upper()
            if up == "SEARCH":
                all_uids = b" ".join(str(i).encode() for i in range(1, 121))
                return ("OK", [all_uids])
            if up == "FETCH":
                uid_arg = args[0]
                if "RFC822.SIZE" in str(args[1]):
                    # Make highest UID (120) huge so it gets skipped by max_message_bytes
                    size = 10_000 if uid_arg == b"120" else len(small_bytes)
                    return ("OK", [b"%s (RFC822.SIZE %d)" % (uid_arg, size)])
                self.fetched_uids.append(uid_arg)
                return ("OK", [(b"1 (RFC822 {100})", small_bytes), b")"])
            return ("NO", [])

        def logout(self):
            return ("BYE", [])

    sized_client = _SizedImapClient()
    imap_capped = IMAPAdapter(
        host="imap.example.com",
        port=993,
        use_ssl=True,
        username="bob@example.com",
        password="secret",
        max_message_bytes=2048,
        client_factory=lambda h, p: sized_client,
    )
    msgs = await imap_capped.fetch_recent(limit=500)
    # 100 UIDs considered (21..120), UID 120 skipped due to RFC822.SIZE -> 99 fetched
    assert len(sized_client.fetched_uids) <= MAX_IMAP_FETCH_LIMIT
    assert len(sized_client.fetched_uids) == MAX_IMAP_FETCH_LIMIT - 1
    assert len(msgs) == MAX_IMAP_FETCH_LIMIT - 1



async def test_email_g4_delete_account_endpoint_and_isolation(app, client, monkeypatch):
    from cryptography.fernet import Fernet
    from steer.email.models import EmailAccount

    fernet_key = Fernet.generate_key().decode()
    monkeypatch.setenv("STEER_SECRET_KEY", fernet_key)
    app.settings.secret_key = fernet_key

    create_resp = await client.post(
        "/v1/email/accounts",
        json={
            "provider": "imap",
            "label": "Temp Account",
            "email_address": "temp@example.com",
            "host": "imap.example.com",
            "port": 993,
            "username": "temp@example.com",
            "password": "pw",
        },
    )
    assert create_resp.status_code == 200
    acct_id = create_resp.json()["account"]["id"]

    # Another user's email account cannot be deleted by current user
    async with app.db.session_factory() as s:
        other = EmailAccount(user_id="other-user", provider="imap", label="Other")
        s.add(other)
        await s.commit()
        other_id = other.id

    assert (await client.delete(f"/v1/email/accounts/{other_id}")).status_code == 404

    del_resp = await client.delete(f"/v1/email/accounts/{acct_id}")
    assert del_resp.status_code == 200
    assert del_resp.json() == {"deleted": True, "id": acct_id}
    assert (await client.delete(f"/v1/email/accounts/{acct_id}")).status_code == 404

    listed = (await client.get("/v1/email/accounts")).json()["accounts"]
    assert all(a["id"] != acct_id for a in listed)
