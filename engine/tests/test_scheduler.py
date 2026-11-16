"""Tests for Engine 2: steer.scheduler."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import pytest

from steer.db import utcnow
from steer.llm.types import Priority
from steer.scheduler.models import QueuedJob
from steer.scheduler.service import (
    SchedulerEngine,
    claim_next_job,
    compute_next_run,
    create_schedule,
    enqueue_due_crons,
    enqueue_job,
    requeue_stale_jobs,
)
from tests.conftest import USER, reply


@pytest.mark.asyncio
async def test_cron_timezone_computation_and_enqueuing(app):
    # 09:00 America/New_York in winter (EST = UTC-5) -> 14:00 UTC
    winter_utc = datetime(2026, 1, 15, 13, 30, tzinfo=timezone.utc)
    next_est = compute_next_run("0 9 * * *", "America/New_York", after_utc=winter_utc)
    assert next_est == datetime(2026, 1, 15, 14, 0, tzinfo=timezone.utc)

    # 09:00 America/New_York in summer (EDT = UTC-4) -> 13:00 UTC
    summer_utc = datetime(2026, 7, 15, 12, 30, tzinfo=timezone.utc)
    next_edt = compute_next_run("0 9 * * *", "America/New_York", after_utc=summer_utc)
    assert next_edt == datetime(2026, 7, 15, 13, 0, tzinfo=timezone.utc)

    with pytest.raises(ValueError):
        compute_next_run("not-a-cron", "UTC")
    with pytest.raises(ValueError):
        compute_next_run("0 9 * * *", "Mars/Olympus_Mons")

    async with app.db.session_factory() as session:
        base = datetime(2026, 3, 1, 8, 59, tzinfo=timezone.utc)
        sched = await create_schedule(
            session,
            USER,
            "Hourly Check",
            "agent.run",
            "0 * * * *",
            timezone_name="UTC",
            lane="background",
            payload={"goal": "Check overdue items"},
            now=base,
        )
        assert sched.next_run_at.replace(tzinfo=timezone.utc) == datetime(2026, 3, 1, 9, 0, tzinfo=timezone.utc)

        # Before 09:00 -> nothing due; at 09:01 -> one job enqueued idempotently
        assert await enqueue_due_crons(session, now=base) == []
        due_jobs = await enqueue_due_crons(session, now=datetime(2026, 3, 1, 9, 1, tzinfo=timezone.utc))
        assert len(due_jobs) == 1
        assert due_jobs[0].kind == "agent.run"
        assert due_jobs[0].payload["goal"] == "Check overdue items"


@pytest.mark.asyncio
async def test_priority_lanes_retries_backoff_and_stale_recovery(app):
    # Pause app's background loop while testing deterministic manual claiming/retries
    await app.engines["scheduler"].stop()
    now = utcnow() + timedelta(days=30)
    async with app.db.session_factory() as session:
        bg_job = await enqueue_job(
            session,
            USER,
            "test.echo",
            lane="background",
            payload={"name": "bg"},
            run_at=now - timedelta(minutes=10),
        )
        fg_job = await enqueue_job(
            session,
            USER,
            "test.echo",
            lane="interactive",
            payload={"name": "fg"},
            run_at=now,
        )
        # Idempotency key deduplicates (also interactive check)
        dup1 = await enqueue_job(
            session,
            USER,
            "test.echo",
            run_at=now + timedelta(minutes=5),
            idempotency_key="same-key",
        )
        dup2 = await enqueue_job(
            session,
            USER,
            "test.echo",
            run_at=now + timedelta(minutes=5),
            idempotency_key="same-key",
        )
        assert dup1.id == dup2.id

        # Interactive lane must be claimed before earlier background job
        first_claim = await claim_next_job(session, now=now)
        assert first_claim is not None
        assert first_claim.id == fg_job.id, (
            first_claim.id,
            first_claim.lane,
            first_claim.priority_rank,
            bg_job.id,
            fg_job.id,
            dup1.id,
        )

        # Stale lock recovery
        first_claim.locked_at = now - timedelta(hours=1)
        await session.commit()
        recovered = await requeue_stale_jobs(session, stale_after_s=300, now=now)
        assert recovered == 1

        # Retry with exponential backoff
        flaky = await enqueue_job(
            session,
            USER,
            "test.flaky",
            lane="interactive",
            max_attempts=3,
            run_at=now - timedelta(seconds=1),
        )
        bg_id = bg_job.id
        flaky_id = flaky.id

    attempts_seen = 0

    async def handle_flaky(_session, job, _app):
        nonlocal attempts_seen
        attempts_seen += 1
        if attempts_seen == 1:
            raise RuntimeError("transient network hiccup")
        return {"ok": True, "attempt": job.attempts}

    eng = SchedulerEngine(app.db.session_factory, app=app, base_backoff_s=30.0)
    eng.register_job_kind("test.flaky", handle_flaky)
    eng.register_job_kind("test.echo", lambda _s, j, _a: asyncio.sleep(0, result=j.payload))

    # Drain until flaky fails once, waiting on backoff while echo jobs run
    for _ in range(5):
        if not await eng.process_one(now=now):
            break

    async with app.db.session_factory() as session:
        flaky_mid = await session.get(QueuedJob, flaky_id)
        bg_done = await session.get(QueuedJob, bg_id)
        assert bg_done is not None and bg_done.status == "succeeded"
        assert flaky_mid is not None and flaky_mid.status == "pending"
        assert flaky_mid.attempts == 1
        assert "transient network hiccup" in (flaky_mid.last_error or "")
        next_try = flaky_mid.run_at.replace(tzinfo=timezone.utc)
        assert next_try >= now + timedelta(seconds=30)

    # Advance clock past backoff -> succeeds
    await eng.process_one(now=now + timedelta(seconds=35))
    async with app.db.session_factory() as session:
        flaky_done = await session.get(QueuedJob, flaky_id)
        assert flaky_done is not None and flaky_done.status == "succeeded"
        assert flaky_done.result == {"ok": True, "attempt": 2}


@pytest.mark.asyncio
async def test_agent_run_handler_uses_background_mode_and_worker_loop(app, fake_gateway):
    fake_gateway.script = [reply("Overnight maintenance finished cleanly.")]
    sched_engine = app.engines["scheduler"]
    await sched_engine.stop()

    async with app.db.session_factory() as session:
        job = await enqueue_job(
            session,
            USER,
            "agent.run",
            lane="background",
            payload={"goal": "Organize open tasks while asleep"},
            run_at=utcnow() - timedelta(seconds=1),
        )
        job_id = job.id

    await sched_engine.tick()

    async with app.db.session_factory() as session:
        done = await session.get(QueuedJob, job_id)
        assert done is not None
        assert done.status == "succeeded"
        assert done.result is not None
        assert done.result.get("status") == "completed"

    assert len(fake_gateway.calls) >= 1
    assert fake_gateway.calls[0]["priority"] == Priority.BACKGROUND

    # Also verify live start()/stop() worker loop processes a job automatically
    loop_engine = SchedulerEngine(app.db.session_factory, app=app, poll_interval_s=0.05)
    ran = asyncio.Event()

    async def _on_ping(_session, _job, _app):
        ran.set()
        return {"pong": True}

    loop_engine.register_job_kind("test.ping", _on_ping)
    await loop_engine.start()
    try:
        async with app.db.session_factory() as session:
            await enqueue_job(session, USER, "test.ping")
        await asyncio.wait_for(ran.wait(), timeout=2.0)
    finally:
        await loop_engine.stop()


@pytest.mark.asyncio
async def test_scheduler_api_routes(client):
    kinds_res = await client.get("/v1/scheduler/kinds")
    assert kinds_res.status_code == 200
    assert "agent.run" in kinds_res.json()["kinds"]

    c_res = await client.post(
        "/v1/scheduler/schedules",
        json={
            "name": "Morning Digest",
            "kind": "agent.run",
            "cron_expr": "0 8 * * *",
            "timezone": "UTC",
            "lane": "background",
            "payload": {"goal": "Prepare morning digest"},
        },
    )
    assert c_res.status_code == 201
    sched_id = c_res.json()["id"]

    listed = (await client.get("/v1/scheduler/schedules")).json()
    assert len(listed) == 1 and listed[0]["id"] == sched_id

    patched = await client.patch(
        f"/v1/scheduler/schedules/{sched_id}",
        json={"enabled": False, "cron_expr": "30 7 * * *"},
    )
    assert patched.status_code == 200
    assert patched.json()["enabled"] is False

    # Bad cron returns 400
    bad = await client.post(
        "/v1/scheduler/schedules",
        json={"name": "Bad", "cron_expr": "invalid"},
    )
    assert bad.status_code == 400

    # Enqueue and cancel a delayed job
    delayed_at = (utcnow() + timedelta(hours=2)).isoformat()
    job_res = await client.post(
        "/v1/scheduler/jobs",
        json={"kind": "agent.run", "lane": "interactive", "payload": {"goal": "Ping"}, "run_at": delayed_at},
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["id"]

    jobs = (await client.get("/v1/scheduler/jobs", params={"status": "pending"})).json()
    assert any(j["id"] == job_id for j in jobs)

    cancel = await client.delete(f"/v1/scheduler/jobs/{job_id}")
    assert cancel.status_code == 200 and cancel.json()["cancelled"] is True

    delete_sched = await client.delete(f"/v1/scheduler/schedules/{sched_id}")
    assert delete_sched.status_code == 200


@pytest.mark.asyncio
async def test_scheduler_g4_cadence_kinds_limits_timeout_and_heartbeat(app, client):
    import asyncio
    from steer.scheduler.models import QueuedJob
    from steer.scheduler.service import SchedulerEngine, create_schedule, enqueue_job

    # Stop the app's background scheduler loop so it doesn't contend on SQLite or claim test jobs.
    await app.engines["scheduler"].stop()

    # 1. Reject 6-field cron, high-frequency crons (<15m agent, <5m non-agent), and unknown kinds
    for bad_payload in (
        {"name": "SixField", "kind": "agent.run", "cron_expr": "* * * * * *"},
        {"name": "EveryMinAgent", "kind": "agent.run", "cron_expr": "* * * * *"},
        {"name": "TenMinAgent", "kind": "agent.run", "cron_expr": "*/10 * * * *"},
        {"name": "UnknownKind", "kind": "evil.unregistered", "cron_expr": "0 * * * *"},
    ):
        resp = await client.post("/v1/scheduler/schedules", json=bad_payload)
        assert resp.status_code == 400, f"Expected 400 for {bad_payload}, got {resp.status_code}"

    # Register non-agent kind and check 5-minute threshold + PATCH validation
    app.engines["scheduler"].register_job_kind("digest.sync", lambda _s, _j, _a: asyncio.sleep(0, result={"ok": True}))
    too_fast_other = await client.post(
        "/v1/scheduler/schedules",
        json={"name": "FastOther", "kind": "digest.sync", "cron_expr": "*/2 * * * *"},
    )
    assert too_fast_other.status_code == 400

    ok_other = await client.post(
        "/v1/scheduler/schedules",
        json={"name": "FiveMinOther", "kind": "digest.sync", "cron_expr": "*/5 * * * *"},
    )
    assert ok_other.status_code == 201
    sched_id = ok_other.json()["id"]
    bad_patch = await client.patch(
        f"/v1/scheduler/schedules/{sched_id}",
        json={"cron_expr": "* * * * *"},
    )
    assert bad_patch.status_code == 400
    await client.delete(f"/v1/scheduler/schedules/{sched_id}")

    # 2. Max 50 schedules per user enforced
    async with app.db.session_factory() as s:
        for idx in range(50):
            await create_schedule(s, "limit-u", f"S-{idx}", "agent.run", "0 * * * *")
        with pytest.raises(ValueError, match="Maximum of 50"):
            await create_schedule(s, "limit-u", "S-50", "agent.run", "0 * * * *")

    # 3. Job timeout + heartbeat lock renewal
    eng = SchedulerEngine(app.db.session_factory, job_timeout_s=0.25, heartbeat_interval_s=0.05)
    lock_times = []

    async def _slow_ok(_s, job, _a):
        await asyncio.sleep(0.06)
        async with app.db.session_factory() as check_s:
            row = await check_s.get(QueuedJob, job.id)
            lock_times.append(row.locked_at)
        await asyncio.sleep(0.05)
        async with app.db.session_factory() as check_s:
            row = await check_s.get(QueuedJob, job.id)
            lock_times.append(row.locked_at)
        return {"done": True}

    async def _hang(_s, _j, _a):
        await asyncio.sleep(1.0)
        return {"never": True}

    eng.register_job_kind("test.hb", _slow_ok)
    eng.register_job_kind("test.hang", _hang)

    async with app.db.session_factory() as s:
        hb_job = await enqueue_job(s, USER, "test.hb")
        hang_job = await enqueue_job(s, USER, "test.hang", max_attempts=1)

    assert await eng.process_one() is True
    assert await eng.process_one() is True
    assert len(lock_times) == 2 and lock_times[1] >= lock_times[0]

    async with app.db.session_factory() as s:
        ok_row = await s.get(QueuedJob, hb_job.id)
        hang_row = await s.get(QueuedJob, hang_job.id)
        assert ok_row is not None and ok_row.status == "succeeded"
        assert hang_row is not None and hang_row.status == "failed"
        assert "timed out" in (hang_row.last_error or "").lower()
