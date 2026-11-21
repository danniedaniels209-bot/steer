"""Tests for steer.telegram: idle when unconfigured, polling, interactive chat, voice/file ingest, notifications, and inline approvals."""

from __future__ import annotations

import json

import httpx
import pytest
import respx
from sqlalchemy import select

from steer.admin.models import AccountStatus
from steer.notifications.service import send_notification
from steer.telegram.client import TelegramClient
from steer.telegram.models import TelegramLink
from steer.telegram.service import issue_link_challenge, process_update, resolve_chat_user
from steer.tools import messaging
from tests.conftest import USER, reply, tool_call


async def _link_private_chat(
    app,
    client,
    chat_id: int,
    *,
    username: str | None = None,
    first_name: str | None = None,
) -> dict:
    resp = await client.post("/v1/telegram/link", json={})
    assert resp.status_code == 200, resp.text
    code = resp.json()["code"]
    with respx.mock(assert_all_called=False) as mock_link:
        mock_link.post("https://api.telegram.org/bottest-tok/sendMessage").mock(
            return_value=httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})
        )
        async with httpx.AsyncClient() as http_client:
            tg_client = TelegramClient("test-tok", http_client=http_client)
            return await process_update(
                app,
                tg_client,
                {
                    "update_id": 1,
                    "message": {
                        "message_id": 1,
                        "chat": {"id": chat_id, "type": "private"},
                        "from": {"id": chat_id, "username": username, "first_name": first_name},
                        "text": f"/link {code}",
                    },
                },
            )


@pytest.mark.asyncio
async def test_telegram_idles_when_unconfigured(app, client) -> None:
    await app.engines["scheduler"].stop()
    tg = app.engines["telegram"]
    assert tg.client is None
    assert tg._poll_task is None

    status_resp = await client.get("/v1/telegram/status")
    assert status_resp.status_code == 200
    data = status_resp.json()
    assert data["configured"] is False
    assert data["polling_active"] is False

    # Poll iteration without token returns immediately with zero HTTP calls
    assert await tg.poll_once() == []


@pytest.mark.asyncio
async def test_telegram_polling_reply_inline_approval_and_briefing_delivery(
    app, client, fake_gateway, fake_outbound
) -> None:
    await app.engines["scheduler"].stop()
    linked = await _link_private_chat(app, client, 998877, username="alice", first_name="Alice")
    assert linked["status"] == "linked"

    async with app.db.session_factory() as s:
        draft = await messaging.create_draft(s, USER, "Checking in", "email", "bob@example.com", "Hello")
        await s.commit()
        draft_id = draft.id

    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "message_send",
                    {"draft_id": draft_id, "reason": "User asked via Telegram to send email"},
                )
            ]
        ),
        reply("Draft queued for your approval."),
    ]

    sent_payloads: list[dict] = []
    answered_callbacks: list[dict] = []

    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.post("https://api.telegram.org/bottest-tok/getUpdates").mock(
            return_value=httpx.Response(
                200,
                json={
                    "ok": True,
                    "result": [
                        {
                            "update_id": 101,
                            "message": {
                                "message_id": 1,
                                "chat": {"id": 998877, "type": "private"},
                                "from": {"id": 998877, "username": "alice"},
                                "text": "Send a hello email to bob@example.com",
                            },
                        }
                    ],
                },
            )
        )

        def _capture_send(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            sent_payloads.append(body)
            return httpx.Response(200, json={"ok": True, "result": {"message_id": len(sent_payloads)}})

        def _capture_cb(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            answered_callbacks.append(body)
            return httpx.Response(200, json={"ok": True, "result": True})

        mock_router.post("https://api.telegram.org/bottest-tok/sendMessage").mock(side_effect=_capture_send)
        mock_router.post("https://api.telegram.org/bottest-tok/answerCallbackQuery").mock(side_effect=_capture_cb)
        mock_router.post("https://api.telegram.org/bottest-tok/editMessageReplyMarkup").mock(
            return_value=httpx.Response(200, json={"ok": True, "result": True})
        )

        async with httpx.AsyncClient() as http_client:
            tg = app.engines["telegram"]
            tg.client = TelegramClient("test-tok", http_client=http_client)

            results = await tg.poll_once()
            assert len(results) == 1
            assert results[0]["status"] == "completed"
            assert len(results[0]["approvals"]) == 1
            approval_id = results[0]["approvals"][0]

            # Should have sent both interactive text reply and inline Approve/Reject keyboard
            assert len(sent_payloads) == 2
            assert "Draft queued" in sent_payloads[0]["text"]
            kb = sent_payloads[1]["reply_markup"]["inline_keyboard"][0]
            assert kb[0]["callback_data"] == f"approve:{approval_id}"
            assert kb[1]["callback_data"] == f"reject:{approval_id}"

            # Send notification directly through NotificationDeliveryAdapter -> arrives in Telegram
            async with app.db.session_factory() as s:
                notif = await send_notification(
                    s,
                    USER,
                    title="Morning Briefing",
                    body="1 approval waiting.",
                    category="briefing",
                    priority="urgent",
                    source_engine="briefing",
                    adapter=app.engines["notifications"].adapter,
                )
                assert notif.status == "delivered"

            assert any("Morning Briefing" in p["text"] for p in sent_payloads)

            # Now simulate clicking the 'Approve' inline button
            mock_router.post("https://api.telegram.org/bottest-tok/getUpdates").mock(
                return_value=httpx.Response(
                    200,
                    json={
                        "ok": True,
                        "result": [
                            {
                                "update_id": 102,
                                "callback_query": {
                                    "id": "cq-1",
                                    "from": {"id": 998877, "username": "alice"},
                                    "message": {"message_id": 2, "chat": {"id": 998877, "type": "private"}},
                                    "data": f"approve:{approval_id}",
                                },
                            }
                        ],
                    },
                )
            )
            cb_results = await tg.poll_once()
            assert len(cb_results) == 1
            assert cb_results[0]["status"] == "executed"
            assert len(answered_callbacks) == 1
            assert "Approved:" in answered_callbacks[0]["text"]

            tg.client = None


@pytest.mark.asyncio
async def test_telegram_inbound_voice_and_document_ingestion(app, client, fake_gateway, monkeypatch) -> None:
    await app.engines["scheduler"].stop()
    linked = await _link_private_chat(app, client, 554433)
    assert linked["status"] == "linked"

    # Stub STT backend cleanly so zero local whisper/network binaries are required
    from steer.voice.backends import FasterWhisperSTTBackend, TranscriptionResult

    async def _fake_stt(self, audio_bytes: bytes, *, filename: str = "audio.wav", language=None, prompt=None):
        return TranscriptionResult(
            text="Buy milk after work",
            language="en",
            duration_seconds=2.5,
            backend="fake-whisper",
        )

    monkeypatch.setattr(FasterWhisperSTTBackend, "transcribe", _fake_stt)

    captured_goals: list[str] = []
    orig_run = app.runtime.run

    async def _spy_run(user_id: str, goal: str, **kwargs):
        captured_goals.append(goal)
        return await orig_run(user_id, goal, **kwargs)

    monkeypatch.setattr(app.runtime, "run", _spy_run)
    fake_gateway.script = [
        reply("Saved your voice note reminder."),
        reply("Saved your uploaded study notes."),
    ]

    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.post("https://api.telegram.org/bottest-tok/getUpdates").mock(
            return_value=httpx.Response(
                200,
                json={
                    "ok": True,
                    "result": [
                        {
                            "update_id": 201,
                            "message": {
                                "message_id": 10,
                                "chat": {"id": 554433, "type": "private"},
                                "from": {"id": 554433, "username": "alice"},
                                "voice": {"file_id": "v-file-1", "mime_type": "audio/ogg"},
                            },
                        },
                        {
                            "update_id": 202,
                            "message": {
                                "message_id": 11,
                                "chat": {"id": 554433, "type": "private"},
                                "from": {"id": 554433, "username": "alice"},
                                "caption": "Index this handout",
                                "document": {
                                    "file_id": "d-file-1",
                                    "file_name": "syllabus.txt",
                                    "mime_type": "text/plain",
                                },
                            },
                        },
                    ],
                },
            )
        )
        mock_router.post("https://api.telegram.org/bottest-tok/getFile").mock(
            side_effect=lambda req: httpx.Response(
                200,
                json={
                    "ok": True,
                    "result": {
                        "file_path": (
                            "voice/v1.ogg"
                            if "v-file-1" in req.content.decode("utf-8")
                            else "docs/syllabus.txt"
                        )
                    },
                },
            )
        )
        mock_router.get("https://api.telegram.org/file/bottest-tok/voice/v1.ogg").mock(
            return_value=httpx.Response(200, content=b"OggS-fake-audio")
        )
        mock_router.get("https://api.telegram.org/file/bottest-tok/docs/syllabus.txt").mock(
            return_value=httpx.Response(200, content=b"Week 1: Thermodynamics and Entropy")
        )
        mock_router.post("https://api.telegram.org/bottest-tok/sendMessage").mock(
            return_value=httpx.Response(200, json={"ok": True, "result": {"message_id": 99}})
        )

        async with httpx.AsyncClient() as http_client:
            tg = app.engines["telegram"]
            tg.client = TelegramClient("test-tok", http_client=http_client)
            results = await tg.poll_once()
            tg.client = None

    assert len(results) == 2
    assert len(captured_goals) == 2
    assert "Buy milk after work" in captured_goals[0]
    assert "Index this handout" in captured_goals[1]
    assert "syllabus.txt" in captured_goals[1]


@pytest.mark.asyncio
async def test_telegram_support_owner_channel_and_escalation_intercept(app, client, monkeypatch) -> None:
    await app.engines["scheduler"].stop()
    tg = app.engines["telegram"]
    support = app.engines.get("support")
    assert support is not None
    assert "telegram" in support.owner_channels

    linked = await _link_private_chat(app, client, 777001)
    assert linked["status"] == "linked"

    # Verify registered owner channel send callback returns string message_id
    sent_texts: list[dict] = []
    with respx.mock(assert_all_called=False) as mock_router:
        def _capture_send(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            sent_texts.append(body)
            return httpx.Response(200, json={"ok": True, "result": {"message_id": 4321}})

        mock_router.post("https://api.telegram.org/bottest-tok/sendMessage").mock(side_effect=_capture_send)
        async with httpx.AsyncClient() as http_client:
            tg.client = TelegramClient("test-tok", http_client=http_client)
            mid = await support.owner_channels["telegram"]("777001", "Customer needs help [#K7M4]")
            assert mid == "4321"
            assert sent_texts[0]["chat_id"] == "777001"

            # Verify inbound owner escalation reply intercepts BEFORE running personal agent
            seen_calls: list[tuple] = []
            runtime_calls: list[str] = []

            async def _fake_on_owner_message(channel: str, sender: str, text: str, reply_to: str | None = None):
                seen_calls.append((channel, sender, text, reply_to))
                if reply_to == "4321":
                    return {"action": "relayed", "code": "K7M4"}
                return None

            async def _fake_run(user_id: str, goal: str, **kwargs):
                runtime_calls.append(goal)
                return type("Res", (), {"status": "completed", "output": "Agent ran.", "error": None,
                                        "run_id": "r1", "approvals": [], "images": []})()

            monkeypatch.setattr(support, "on_owner_message", _fake_on_owner_message)
            monkeypatch.setattr(app.runtime, "run", _fake_run)

            # 1) Escalation quote-reply -> handled by support, agent NOT called
            from steer.telegram.service import process_update

            r1 = await process_update(
                app,
                tg.client,
                {
                    "update_id": 500,
                    "message": {
                        "message_id": 88,
                        "chat": {"id": 777001, "type": "private"},
                        "from": {"id": 777001, "username": "owner"},
                        "reply_to_message": {"message_id": 4321},
                        "text": "Refund approved today",
                    },
                },
            )
            assert r1["kind"] == "support_escalation"
            assert r1["status"] == "relayed"
            assert seen_calls[0] == ("telegram", "777001", "Refund approved today", "4321")
            assert runtime_calls == []

            # 2) Regular message -> on_owner_message returns None -> proceeds to agent runtime
            r2 = await process_update(
                app,
                tg.client,
                {
                    "update_id": 501,
                    "message": {
                        "message_id": 89,
                        "chat": {"id": 777001, "type": "private"},
                        "from": {"id": 777001, "username": "owner"},
                        "text": "What is on my calendar?",
                    },
                },
            )
            assert r2["kind"] == "message"
            assert seen_calls[1] == ("telegram", "777001", "What is on my calendar?", None)
            assert runtime_calls == ["What is on my calendar?"]
            tg.client = None


@pytest.mark.asyncio
async def test_telegram_security_challenge_linking_private_chat_suspension_and_media_bounds(
    app, client, monkeypatch
) -> None:
    from datetime import datetime, timedelta, timezone

    await app.engines["scheduler"].stop()
    tg = app.engines["telegram"]
    support = app.engines.get("support")

    # 1. Raw chat_id binding must fail with 400
    bad_raw = await client.post("/v1/telegram/link", json={"chat_id": "12345"})
    assert bad_raw.status_code == 400

    # 2. Issue one-time verification code
    chal_resp = await client.post("/v1/telegram/link", json={})
    assert chal_resp.status_code == 200
    code = chal_resp.json()["code"]
    assert code

    # 3. Outside dev mode, default_user_id must NOT resolve or auto-enroll unlinked chats
    monkeypatch.setenv("STEER_TELEGRAM_DEFAULT_USER_ID", USER)
    async with app.db.session_factory() as s:
        assert await resolve_chat_user(s, "445566", auth_mode="prod", from_user={"id": 445566}) is None
        assert await s.scalar(select(TelegramLink).where(TelegramLink.chat_id == "445566")) is None

    # 3b. Pre-upgrade legacy unverified link (telegram_user_id=None) must fail closed across
    # resolve_chat_user (including missing sender), /status, /send, inbound agent & notifications
    # until explicitly reverified via private /link challenge (and is deactivated by startup cleanup).
    legacy_chat_id = "667788"
    async with app.db.session_factory() as s:
        s.add(TelegramLink(user_id=USER, chat_id=legacy_chat_id, telegram_user_id=None, active=True))
        await s.commit()

    async with app.db.session_factory() as s:
        assert await resolve_chat_user(s, legacy_chat_id, auth_mode="prod", from_user={"id": 667788}) is None
        assert await resolve_chat_user(s, legacy_chat_id, auth_mode="prod", from_user=None) is None
    status_legacy = await client.get("/v1/telegram/status")
    assert status_legacy.status_code == 200
    assert all(lk["chat_id"] != legacy_chat_id for lk in status_legacy.json()["links"])

    runtime_calls: list[str] = []
    support_calls: list[str] = []

    async def _spy_run(user_id: str, goal: str, **kwargs):
        runtime_calls.append(goal)
        return type("Res", (), {"status": "completed", "output": "ok", "error": None, "run_id": "r1", "approvals": []})()

    async def _spy_support(channel: str, sender: str, text: str, reply_to: str | None = None):
        support_calls.append(text)
        return {"action": "relayed"}

    monkeypatch.setattr(app.runtime, "run", _spy_run)
    if support is not None:
        monkeypatch.setattr(support, "on_owner_message", _spy_support)

    with respx.mock(assert_all_called=False) as mock_router:
        send_route = mock_router.post("https://api.telegram.org/bottest-tok/sendMessage").mock(
            return_value=httpx.Response(200, json={"ok": True, "result": {"message_id": 10}})
        )
        mock_router.post("https://api.telegram.org/bottest-tok/answerCallbackQuery").mock(
            return_value=httpx.Response(200, json={"ok": True, "result": True})
        )
        async with httpx.AsyncClient() as http_client:
            tg.client = TelegramClient("test-tok", http_client=http_client)

            # With live tg.client in dev mode, /send still rejects unverified legacy chat_id (404),
            # then flip auth_mode to prod for webhook / inbound security checks.
            send_legacy = await client.post("/v1/telegram/send", json={"chat_id": legacy_chat_id, "text": "Blocked"})
            assert send_legacy.status_code == 404
            monkeypatch.setattr(app.engines["auth"].settings, "auth_mode", "prod", raising=False)

            # Group chat cannot redeem challenge or execute commands/support
            grp_link = await process_update(
                app,
                tg.client,
                {
                    "update_id": 700,
                    "message": {
                        "message_id": 1,
                        "chat": {"id": -1001, "type": "group"},
                        "from": {"id": 31337},
                        "text": f"/link {code}",
                    },
                },
            )
            assert grp_link["status"] == "ignored"
            assert grp_link["reason"] == "non_private_chat"

            # Legacy unverified chat cannot invoke inbound runtime or receive outbound Telegram notifications
            legacy_in = await process_update(
                app,
                tg.client,
                {
                    "update_id": 699,
                    "message": {
                        "message_id": 0,
                        "chat": {"id": 667788, "type": "private"},
                        "from": {"id": 667788},
                        "text": "Run legacy bypass",
                    },
                },
            )
            assert legacy_in["status"] == "unlinked"
            assert runtime_calls == []
            calls_before_legacy = send_route.call_count
            async with app.db.session_factory() as s:
                notif_leg = await send_notification(
                    s,
                    USER,
                    title="Legacy Check",
                    body="Must not reach unverified chat",
                    category="alert",
                    priority="urgent",
                    adapter=app.engines["notifications"].adapter,
                )
            leg_deliv = await app.engines["notifications"].adapter.deliver(notif_leg)
            assert leg_deliv.get("telegram_sent", 0) == 0
            assert send_route.call_count == calls_before_legacy
            # Startup cleanup deactivates pre-upgrade unverified rows; re-linking verifies them again
            from steer.telegram.service import deactivate_unverified_links, issue_link_challenge

            async with app.db.session_factory() as s:
                assert await deactivate_unverified_links(s) >= 1
                await s.commit()
            async with app.db.session_factory() as s:
                row_leg = await s.scalar(select(TelegramLink).where(TelegramLink.chat_id == legacy_chat_id))
                assert row_leg is not None and row_leg.active is False
                relink_chal = (await issue_link_challenge(s, USER))["code"]
                await s.commit()
            relinked = await process_update(
                app,
                tg.client,
                {
                    "update_id": 6990,
                    "message": {
                        "message_id": 99,
                        "chat": {"id": 667788, "type": "private"},
                        "from": {"id": 667788, "username": "legowner"},
                        "text": f"/link {relink_chal}",
                    },
                },
            )
            assert relinked["status"] == "linked"
            async with app.db.session_factory() as s:
                row_leg2 = await s.scalar(select(TelegramLink).where(TelegramLink.chat_id == legacy_chat_id))
                assert row_leg2 is not None and row_leg2.active is True and row_leg2.telegram_user_id == "667788"
                await s.delete(row_leg2)
                await s.commit()

            # Unlinked private chat must fail closed in prod even with default user env set
            unlinked = await process_update(
                app,
                tg.client,
                {
                    "update_id": 701,
                    "message": {
                        "message_id": 2,
                        "chat": {"id": 31337, "type": "private"},
                        "from": {"id": 31337},
                        "text": "Hello support",
                    },
                },
            )
            assert unlinked["status"] == "unlinked"
            assert runtime_calls == [] and support_calls == []

            # Redeem once in private chat -> linked
            ok_link = await process_update(
                app,
                tg.client,
                {
                    "update_id": 702,
                    "message": {
                        "message_id": 3,
                        "chat": {"id": 31337, "type": "private"},
                        "from": {"id": 31337, "username": "bob"},
                        "text": f"/link {code}",
                    },
                },
            )
            assert ok_link["status"] == "linked" and ok_link["user_id"] == USER

            # Replay same one-time code -> fails
            replay = await process_update(
                app,
                tg.client,
                {
                    "update_id": 703,
                    "message": {
                        "message_id": 4,
                        "chat": {"id": 99999, "type": "private"},
                        "from": {"id": 99999},
                        "text": f"/link {code}",
                    },
                },
            )
            assert replay["status"] == "link_failed"

            # Attacker user cannot reassign already-linked chat_id to their account
            async with app.db.session_factory() as s:
                other_chal = await issue_link_challenge(s, "attacker-user", now=datetime.now(timezone.utc))
                await s.commit()
            hijack = await process_update(
                app,
                tg.client,
                {
                    "update_id": 704,
                    "message": {
                        "message_id": 5,
                        "chat": {"id": 31337, "type": "private"},
                        "from": {"id": 31337},
                        "text": f"/link {other_chal['code']}",
                    },
                },
            )
            assert hijack["status"] == "link_failed"

            # Mismatched sender (from.id != linked telegram_user_id) is rejected even in private chat
            spoof_sender = await process_update(
                app,
                tg.client,
                {
                    "update_id": 705,
                    "message": {
                        "message_id": 6,
                        "chat": {"id": 31337, "type": "private"},
                        "from": {"id": 88888},
                        "text": "Run dangerous tool",
                    },
                },
            )
            assert spoof_sender["status"] == "unlinked"
            assert runtime_calls == [] and support_calls == []

            # Non-private approval callback rejected
            grp_cb = await process_update(
                app,
                tg.client,
                {
                    "update_id": 706,
                    "callback_query": {
                        "id": "cb-grp",
                        "from": {"id": 31337},
                        "message": {"message_id": 7, "chat": {"id": 31337, "type": "group"}},
                        "data": "approve:fake-appr",
                    },
                },
            )
            assert grp_cb["status"] == "ignored" and grp_cb["reason"] == "non_private_chat"

            # Suspended user blocked across inbound messages, callbacks, and outbound deliveries
            async with app.db.session_factory() as s:
                s.add(AccountStatus(user_id=USER, suspended_at=datetime.now(timezone.utc), reason="security hold"))
                await s.commit()

            susp_msg = await process_update(
                app,
                tg.client,
                {
                    "update_id": 707,
                    "message": {
                        "message_id": 8,
                        "chat": {"id": 31337, "type": "private"},
                        "from": {"id": 31337},
                        "text": "Should not run",
                    },
                },
            )
            assert susp_msg["status"] == "suspended"
            assert runtime_calls == [] and support_calls == []

            susp_cb = await process_update(
                app,
                tg.client,
                {
                    "update_id": 708,
                    "callback_query": {
                        "id": "cb-susp",
                        "from": {"id": 31337},
                        "message": {"message_id": 9, "chat": {"id": 31337, "type": "private"}},
                        "data": "approve:fake-appr",
                    },
                },
            )
            assert susp_cb["status"] == "suspended"

            calls_before_notif = send_route.call_count
            async with app.db.session_factory() as s:
                notif = await send_notification(
                    s,
                    USER,
                    title="Blocked Alert",
                    body="Should not reach Telegram",
                    category="alert",
                    priority="urgent",
                    adapter=app.engines["notifications"].adapter,
                )
            assert send_route.call_count == calls_before_notif
            delivery_res = await app.engines["notifications"].adapter.deliver(notif)
            assert delivery_res.get("telegram_sent", 0) == 0
            assert delivery_res.get("reason") == "account_suspended"
            assert send_route.call_count == calls_before_notif

            # Bounded Telegram media download fails fast on oversized stream
            mock_router.get("https://api.telegram.org/file/bottest-tok/docs/huge.bin").mock(
                return_value=httpx.Response(200, content=b"x" * 2048)
            )
            try:
                await tg.client.download_file("docs/huge.bin", max_bytes=1024)
                raise AssertionError("Expected download_file to reject payload exceeding max_bytes")
            except ValueError as exc:
                assert "limit" in str(exc)

            tg.client = None


@pytest.mark.asyncio
async def test_telegram_stops_polling_on_401_or_404_and_logs_once(app, client, monkeypatch, caplog) -> None:
    import asyncio
    import logging

    await app.engines["scheduler"].stop()
    tg = app.engines["telegram"]
    await tg.stop()

    # Empty or comment-placeholder token must not start the poller
    monkeypatch.setattr(app.settings, "telegram_bot_token", "")
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "# placeholder comment")
    tg.client = None
    await tg.start()
    assert tg._poll_task is None

    # On 404 or 401 from Telegram getUpdates, stop polling immediately and log once (never the token)
    for code in (404, 401):
        caplog.clear()
        calls = 0

        def _handler(request: httpx.Request) -> httpx.Response:
            nonlocal calls
            calls += 1
            return httpx.Response(code, json={"ok": False, "error_code": code, "description": "Unauthorized/Not Found"})

        async with httpx.AsyncClient(transport=httpx.MockTransport(_handler)) as http_client:
            tg.client = TelegramClient("bad-secret-tok-123", http_client=http_client)
            tg._stop_event = asyncio.Event()
            tg._auth_failed = False
            with caplog.at_level(logging.WARNING):
                await tg._poll_loop()

            assert calls == 1
            assert tg._stop_event.is_set() is True
            assert tg._auth_failed is True
            warnings = [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING]
            assert len(warnings) == 1
            assert str(code) in warnings[0]
            assert "bad-secret-tok-123" not in warnings[0]

            health = await client.get("/v1/health")
            assert health.status_code == 200
            assert health.json()["config"]["telegram"] == "off"

    tg.client = None
    tg._auth_failed = False


@pytest.mark.asyncio
async def test_telegram_poll_loop_exponential_backoff_capped_at_5_minutes(app, monkeypatch) -> None:
    import asyncio

    await app.engines["scheduler"].stop()
    tg = app.engines["telegram"]
    await tg.stop()

    tg._stop_event = asyncio.Event()
    recorded_delays: list[float] = []
    attempts = 0

    async def _fake_poll_once(*, timeout: int = 20, limit: int = 50):
        nonlocal attempts
        attempts += 1
        if attempts <= 10:
            raise httpx.ConnectError("transient network failure")
        # 11th attempt succeeds -> resets backoff
        if attempts == 11:
            return []
        # 12th attempt fails again -> backoff starts back at 2.0s and then we stop
        raise httpx.ConnectError("transient network failure after recovery")

    async def _fake_wait_backoff(delay: float) -> None:
        recorded_delays.append(delay)
        if len(recorded_delays) >= 11:
            tg._stop_event.set()

    monkeypatch.setattr(tg, "poll_once", _fake_poll_once)
    monkeypatch.setattr(tg, "_wait_backoff", _fake_wait_backoff)

    await tg._poll_loop()
    assert recorded_delays == [2.0, 4.0, 8.0, 16.0, 32.0, 64.0, 128.0, 256.0, 300.0, 300.0, 2.0]
