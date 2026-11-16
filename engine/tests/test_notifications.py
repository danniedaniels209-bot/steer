"""Tests for Engine 3: steer.notifications."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from steer.db import utcnow
from steer.notifications.service import (
    LogDeliveryAdapter,
    flush_held_notifications,
    is_quiet_time,
    list_notifications,
    send_notification,
    update_prefs,
)
from steer.scheduler.service import enqueue_job
from tests.conftest import USER, reply, tool_call


class _RecordingPushAdapter:
    name = "push_spy"

    def __init__(self) -> None:
        self.delivered_titles: list[str] = []

    async def deliver(self, notif):
        self.delivered_titles.append(notif.title)
        return {"adapter": self.name, "ok": True}


@pytest.mark.asyncio
async def test_quiet_hours_hold_and_urgent_bypass(app):
    # Overnight window 22:00..07:00 UTC
    late = datetime(2026, 6, 10, 23, 15, tzinfo=timezone.utc)
    quiet, wake_at = is_quiet_time(
        late, quiet_enabled=True, quiet_start_hour=22, quiet_end_hour=7, tz_name="UTC"
    )
    assert quiet is True
    assert wake_at == datetime(2026, 6, 11, 7, 0, tzinfo=timezone.utc)

    midday = datetime(2026, 6, 10, 14, 0, tzinfo=timezone.utc)
    quiet_day, _ = is_quiet_time(
        midday, quiet_enabled=True, quiet_start_hour=22, quiet_end_hour=7, tz_name="UTC"
    )
    assert quiet_day is False

    adapter = _RecordingPushAdapter()
    async with app.db.session_factory() as session:
        await update_prefs(
            session,
            USER,
            quiet_enabled=True,
            quiet_start_hour=22,
            quiet_end_hour=7,
            timezone_name="UTC",
            digest_non_urgent=True,
        )

        # Normal/high held during quiet hours
        n1 = await send_notification(
            session, USER, "Task summary", "Processed 3 items", priority="normal", adapter=adapter, now=late
        )
        n2 = await send_notification(
            session, USER, "Bill reminder", "Internet due soon", priority="high", adapter=adapter, now=late
        )
        assert n1.status == "held"
        assert n2.status == "held"
        assert adapter.delivered_titles == []

        # Urgent bypasses quiet hours immediately
        urgent = await send_notification(
            session, USER, "Server outage", "Action required now", priority="urgent", adapter=adapter, now=late
        )
        assert urgent.status == "delivered"
        assert adapter.delivered_titles == ["Server outage"]

        # Flush before morning -> nothing flushes
        assert await flush_held_notifications(session, user_id=USER, adapter=adapter, now=late) == []

        # Flush after 07:00 -> grouped into one digest
        morning = datetime(2026, 6, 11, 7, 1, tzinfo=timezone.utc)
        flushed = await flush_held_notifications(session, user_id=USER, adapter=adapter, now=morning)
        assert len(flushed) == 1
        digest = flushed[0]
        assert digest.category == "digest"
        assert "2 updates" in digest.title
        assert digest.payload["count"] == 2
        assert adapter.delivered_titles[-1] == digest.title

        # Default inbox view hides digested child records
        inbox = await list_notifications(session, USER)
        assert all(n.status != "digested" for n in inbox)
        assert any(n.id == digest.id for n in inbox)


@pytest.mark.asyncio
async def test_pluggable_adapter_and_scheduler_flush_job(app, fake_gateway):
    spy = _RecordingPushAdapter()
    notif_engine = app.engines["notifications"]
    notif_engine.set_adapter(spy)
    sched_engine = app.engines["scheduler"]
    await sched_engine.stop()

    past_quiet = datetime(2026, 6, 10, 23, 0, tzinfo=timezone.utc)
    async with app.db.session_factory() as session:
        await update_prefs(session, USER, quiet_enabled=True, quiet_start_hour=22, quiet_end_hour=7)
        await send_notification(
            session, USER, "Held note", "Check morning notes", priority="normal", adapter=spy, now=past_quiet
        )
        # Due immediately at utcnow() because 2026-06-11 07:00 is in the past
        await enqueue_job(session, USER, "notifications.flush", payload={"user_only": True})

    await sched_engine.tick()
    assert "Held note" in spy.delivered_titles

    # Test agent tools work too
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "notifications_send",
                    {"title": "Agent Ping", "body": "Reminder sent", "priority": "urgent"},
                    "c1",
                )
            ]
        ),
        reply("Notification delivered."),
    ]
    res = await app.runtime.run(USER, "Notify me urgently that my call starts")
    assert res.status == "completed"
    assert "Agent Ping" in spy.delivered_titles


@pytest.mark.asyncio
async def test_notifications_api_inbox_prefs_and_read_state(client, app):
    spy = LogDeliveryAdapter()
    app.engines["notifications"].set_adapter(spy)

    put_prefs = await client.put(
        "/v1/notifications/prefs",
        json={"quiet_enabled": False, "digest_non_urgent": False, "timezone": "UTC"},
    )
    assert put_prefs.status_code == 200
    assert put_prefs.json()["quiet_enabled"] is False

    got_prefs = await client.get("/v1/notifications/prefs")
    assert got_prefs.status_code == 200
    assert got_prefs.json()["quiet_enabled"] is False

    n1 = await client.post("/v1/notifications", json={"title": "First", "body": "Body one", "priority": "normal"})
    n2 = await client.post("/v1/notifications", json={"title": "Second", "body": "Body two", "priority": "high"})
    assert n1.status_code == 201 and n2.status_code == 201
    n1_id = n1.json()["id"]
    assert len(spy.sent) == 2

    unread = (await client.get("/v1/notifications", params={"unread_only": True})).json()
    assert len(unread) == 2

    marked = await client.post(f"/v1/notifications/{n1_id}/read", json={"is_read": True})
    assert marked.status_code == 200
    assert marked.json()["is_read"] is True

    unread_after = (await client.get("/v1/notifications", params={"unread_only": True})).json()
    assert len(unread_after) == 1

    all_read = await client.post("/v1/notifications/read-all")
    assert all_read.status_code == 200
    assert all_read.json()["marked_read"] == 1
