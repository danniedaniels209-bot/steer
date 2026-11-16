"""Tests for Engine 5: steer.watchers."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from steer.notifications.service import update_prefs
from steer.scheduler.models import QueuedJob
from steer.scheduler.service import enqueue_job
from steer.watchers.service import (
    check_due_watches,
    create_watch,
    resolve_watch,
    snooze_watch,
)
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_watcher_lead_times_dedupe_snooze_and_recurrence(app):
    await app.engines["scheduler"].stop()
    base = datetime(2026, 7, 1, 10, 0, tzinfo=timezone.utc)
    due = base + timedelta(hours=24)  # 1440 min ahead

    async with app.db.session_factory() as session:
        await update_prefs(session, USER, quiet_enabled=False)
        rule = await create_watch(
            session,
            USER,
            "Electricity bill due",
            due,
            kind="bill_renewal",
            lead_times_minutes=[1440, 180],
            repeat_interval_days=30,
        )

        # At 10:00 (24h = 1440m out): triggers 1440m lead alert once
        hits1 = await check_due_watches(session, user_id=USER, now=base)
        assert len(hits1) == 1
        assert hits1[0].trigger_type == "lead"
        assert hits1[0].lead_minutes == 1440

        # Checking again 30m later must NOT duplicate 1440m alert
        hits_dup = await check_due_watches(session, user_id=USER, now=base + timedelta(minutes=30))
        assert hits_dup == []

        # Snooze until 1h before due -> checking at 2h before (120m <= 180m) must wait while snoozed
        await snooze_watch(session, USER, rule.id, due - timedelta(hours=1))
        assert await check_due_watches(session, user_id=USER, now=due - timedelta(hours=2)) == []

        # After snooze expires at due - 30m: reactivates and fires overdue at due + 5m
        hits_unsnooze = await check_due_watches(session, user_id=USER, now=due - timedelta(minutes=30))
        assert len(hits_unsnooze) == 1
        assert hits_unsnooze[0].lead_minutes == 180

        # Resolve recurring bill -> rolls forward +30 days, remains active with reset thresholds
        rolled = await resolve_watch(session, USER, rule.id, advance_recurring=True)
        assert rolled is not None
        assert rolled.status == "active"
        assert rolled.fired_lead_times == []
        assert rolled.due_at.replace(tzinfo=timezone.utc) == due + timedelta(days=30)

        # Non-recurring watch resolves cleanly
        oneoff = await create_watch(session, USER, "Warranty expires", due, kind="warranty_expiry")
        done = await resolve_watch(session, USER, oneoff.id)
        assert done is not None and done.status == "resolved"


@pytest.mark.asyncio
async def test_watchers_scheduler_job_and_agent_tools(app, fake_gateway):
    sched_engine = app.engines["scheduler"]
    await sched_engine.stop()

    async with app.db.session_factory() as session:
        await update_prefs(session, USER, quiet_enabled=False)

    # Agent creates watch via tool
    due_iso = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "watchers_create",
                    {
                        "title": "Follow up with clinic",
                        "due_at": due_iso,
                        "kind": "follow_up",
                        "lead_times_minutes": [60],
                    },
                    "w1",
                )
            ]
        ),
        reply("Watch created."),
    ]
    res = await app.runtime.run(USER, "Remind me in 30 minutes to follow up with clinic")
    assert res.status == "completed"

    # Trigger via scheduled watchers.check job
    async with app.db.session_factory() as session:
        job = await enqueue_job(session, USER, "watchers.check", payload={"user_only": True})
        job_id = job.id

    await sched_engine.tick()
    async with app.db.session_factory() as session:
        done = await session.get(QueuedJob, job_id)
        assert done is not None and done.status == "succeeded"
        assert done.result is not None and done.result["triggered_count"] == 1


@pytest.mark.asyncio
async def test_watchers_api_routes(client):
    due_soon = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
    res = await client.post(
        "/v1/watchers",
        json={
            "title": "Netflix renewal",
            "due_at": due_soon,
            "kind": "subscription_renewal",
            "lead_times_minutes": [1440, 60],
        },
    )
    assert res.status_code == 201
    wid = res.json()["id"]

    upcoming = (await client.get("/v1/watchers/upcoming", params={"within_hours": 24})).json()
    assert any(w["id"] == wid for w in upcoming)

    chk = (await client.post("/v1/watchers/check")).json()
    assert chk["triggered_count"] >= 1

    patched = await client.patch(f"/v1/watchers/{wid}", json={"title": "Netflix Pro renewal"})
    assert patched.status_code == 200 and patched.json()["title"] == "Netflix Pro renewal"

    resolved = await client.post(f"/v1/watchers/{wid}/resolve")
    assert resolved.status_code == 200 and resolved.json()["status"] == "resolved"

    deleted = await client.delete(f"/v1/watchers/{wid}")
    assert deleted.status_code == 200
