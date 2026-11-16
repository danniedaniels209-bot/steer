"""Tests for steer.nightshift: quiet-hours/tz, gather->decide->act, autonomy & user_scope, budgets, RPM, round-robin, recovery & briefing."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from steer.autonomy.service import is_read_only
from steer.briefing.service import gather_briefing_context
from steer.email.models import EmailMessage
from steer.llm.context import current_user_id
from steer.llm.types import Priority
from steer.nightshift import service
from steer.nightshift.models import NightshiftCycle, NightshiftTask
from steer.onboarding.models import OnboardingState
from steer.questions.models import PendingQuestion
from steer.tools.tasks import create_task
from steer.watchers.service import create_watch
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_nightshift_timezone_quiet_window_budget_autonomy_recovery_and_report(app, client) -> None:
    await app.engines["scheduler"].stop()

    assert is_read_only("nightshift_status_get")
    assert is_read_only("nightshift_report_get")

    # Configure America/New_York (UTC-5 in winter), quiet window 22:00-07:00
    cfg_resp = await client.put(
        "/v1/nightshift/config",
        json={
            "enabled": True,
            "timezone": "America/New_York",
            "window_start_hour": 22,
            "window_end_hour": 7,
            "max_tasks_per_night": 5,
            "max_steps_per_task": 3,
            "max_ai_calls_per_night": 2,
            "max_rpm": 30,
        },
    )
    assert cfg_resp.status_code == 200, cfg_resp.text

    # Seed signals + onboarding state across engines
    async with app.db.session_factory() as s:
        s.add(
            OnboardingState(
                user_id=USER,
                status="completed",
                answers={"timezone": "America/New_York", "goals": "Ship v1 release cleanly"},
            )
        )
        await create_watch(
            s,
            USER,
            "Renew business domain",
            datetime(2026, 11, 15, 6, 0, tzinfo=timezone.utc),
            kind="bill_renewal",
        )
        await create_task(
            s,
            USER,
            "Finalize launch checklist",
            due_at="2026-11-15T12:00:00+00:00",
            priority=1,
        )
        s.add(
            EmailMessage(
                user_id=USER,
                external_id="ext-ns-1",
                thread_id="thr-ns-1",
                subject="Urgent client invoice",
                sender="client@example.com",
                direction="inbound",
                needs_reply=True,
            )
        )
        await s.commit()

    # 1. Daytime in New York (18:00 UTC = 13:00 EST) -> skipped outside quiet window
    day_res = await service.run_round_robin_tick(
        app.db.session_factory,
        app.runtime,
        force=False,
        user_ids=[USER],
        now=datetime(2026, 11, 15, 18, 0, tzinfo=timezone.utc),
    )
    assert day_res["slices_executed"] == 0

    # 2. Nighttime in New York (04:00 UTC Nov 15 = 23:00 EST Nov 14 -> night_key = '2026-11-14')
    night_now = datetime(2026, 11, 15, 4, 0, tzinfo=timezone.utc)

    # Track user_scope propagation + Priority.BACKGROUND in gateway calls
    observed_scopes: list[tuple[str | None, Priority]] = []
    orig_chat = app.gateway.chat

    async def _spying_chat(messages, **kwargs):
        observed_scopes.append((current_user_id(), kwargs.get("priority", Priority.INTERACTIVE)))
        return await orig_chat(messages, **kwargs)

    app.gateway.chat = _spying_chat

    # Task 1 asks a morning question overnight -> transitions to waiting_answer (consumes 2 LLM calls = budget limit!)
    app.gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "questions_ask",
                    {
                        "question": "Should I renew the domain for 1 year or 2 years?",
                        "category": "finance",
                        "source_ref": "nightshift:domain_renew",
                    },
                )
            ]
        ),
        reply("Asked morning question about domain renewal."),
        reply("Prepared follow-up notes."),
    ]
    res1 = await service.run_round_robin_tick(
        app.db.session_factory,
        app.runtime,
        force=False,
        user_ids=[USER],
        max_slices=5,
        now=night_now,
    )
    assert res1["slices_executed"] >= 1
    assert all(uid == USER and prio == Priority.BACKGROUND for uid, prio in observed_scopes)

    # Budget (max_ai_calls_per_night=2) exhausted cleanly -> remaining pending tasks marked budget_deferred
    async with app.db.session_factory() as s:
        cyc = await s.scalar(
            select(NightshiftCycle).where(NightshiftCycle.user_id == USER, NightshiftCycle.night_key == "2026-11-14")
        )
        assert cyc is not None
        assert cyc.status == "budget_exhausted"
        assert cyc.ai_calls_used >= 2
        tasks = list((await s.scalars(select(NightshiftTask).where(NightshiftTask.cycle_id == cyc.id))).all())
        statuses = {t.status for t in tasks}
        assert "waiting_answer" in statuses
        assert "budget_deferred" in statuses

        # Simulate crash recovery: insert an interrupted 'running' task and call engine.start()
        interrupted = NightshiftTask(
            user_id=USER,
            cycle_id=cyc.id,
            task_key="2026-11-14:interrupted",
            kind="custom",
            title="Interrupted prep",
            goal="Summarize pending notes",
            status="running",
            attempts=1,
            max_attempts=2,
        )
        s.add(interrupted)
        await s.commit()
        interrupted_id = interrupted.id

    await app.engines["nightshift"].start()
    async with app.db.session_factory() as s:
        rec_row = await s.get(NightshiftTask, interrupted_id)
        assert rec_row is not None
        assert rec_row.status == "pending"

        # Autonomy test in background mode: conservative default on email='draft' blocks direct email_send!
        # Give extra budget and verify report + briefing hooks cleanly
        await service.update_config(s, USER, max_ai_calls_per_night=8)
        rec_row.goal = "Send email directly to client@example.com right now."
        await s.commit()

    app.gateway.script = [
        reply(
            tool_calls=[
                tool_call("email_send", {"to": "client@example.com", "subject": "Hi", "body": "Checking in"})
            ]
        ),
        reply("Blocked sending directly due to autonomy; suggested draft instead."),
    ]
    res_auto = await service.run_round_robin_tick(
        app.db.session_factory,
        app.runtime,
        force=True,
        user_ids=[USER],
        max_slices=1,
        now=night_now,
    )
    assert res_auto["slices_executed"] == 1
    assert any(
        any(m.get("role") == "tool" and "autonomy" in m.get("content", "").lower() for m in c["messages"])
        for c in app.gateway.calls
    )

    rep_resp = await client.get("/v1/nightshift/report")
    assert rep_resp.status_code == 200
    assert rep_resp.json()["cycle"]["night_key"] == "2026-11-14"
    assert len(rep_resp.json()["pending_questions"]) == 1

    async with app.db.session_factory() as s:
        snap = await gather_briefing_context(s, USER, kind="morning", now=night_now)
        assert "nightshift" in snap
        assert snap["nightshift"]["night_key"] == "2026-11-14"


@pytest.mark.asyncio
async def test_nightshift_fair_round_robin_and_rpm_pacing(app) -> None:
    await app.engines["scheduler"].stop()

    users = ["rr_u1", "rr_u2", "rr_u3"]
    async with app.db.session_factory() as s:
        for uid in users:
            await service.update_config(s, uid, max_tasks_per_night=2, max_ai_calls_per_night=6, max_rpm=2)
            await service.queue_custom_task(s, uid, f"Task A for {uid}", f"Prep A for {uid}", priority=1)
            await service.queue_custom_task(s, uid, f"Task B for {uid}", f"Prep B for {uid}", priority=2)
        await s.commit()

    # Fake injectable clock/sleep for deterministic RPM pacing check (max_rpm=2 -> pauses on 3rd call)
    now_clock = [100.0]

    def _clock() -> float:
        return now_clock[0]

    async def _sleep(dt: float) -> None:
        now_clock[0] += dt

    pacer = service.RpmPacer(max_rpm=2, clock=_clock, sleep=_sleep)
    app.gateway.script = [reply("Task unit done.")]

    rr_res = await service.run_round_robin_tick(
        app.db.session_factory,
        app.runtime,
        force=True,
        user_ids=users,
        max_slices=6,
        max_rpm=2,
        pacer=pacer,
    )
    assert rr_res["slices_executed"] == 6
    order = [r["user_id"] for r in rr_res["results"]]
    # Round-robin alternates cleanly across users rather than exhausting all of rr_u1 first
    assert order[:3] == ["rr_u1", "rr_u2", "rr_u3"]
    assert order[3:6] == ["rr_u1", "rr_u2", "rr_u3"]
    assert len(pacer.wait_events) >= 2
