"""Tests for Engine 4: steer.briefing."""

from __future__ import annotations

from datetime import timedelta

import pytest

from steer.agent.models import ActivityEntry, ApprovalRequest
from steer.briefing.service import gather_briefing_context, generate_briefing
from steer.db import utcnow
from steer.llm.types import Priority
from steer.memory.service import remember_memory
from steer.notifications.models import Notification
from steer.notifications.service import update_prefs
from steer.scheduler.models import QueuedJob
from steer.scheduler.service import enqueue_job
from steer.tools.tasks import Task
from steer.watchers.service import create_watch
from tests.conftest import USER, reply


class _FailingChatGateway:
    async def chat(self, *args, **kwargs):
        raise RuntimeError("AI upstream unavailable")


@pytest.mark.asyncio
async def test_briefing_gathers_core_and_engine_state_and_uses_background_fast_model(app, fake_gateway):
    sched_engine = app.engines["scheduler"]
    await sched_engine.stop()

    now = utcnow()
    fake_gateway.script = [reply("- Approve invoice\n- Finish tax packet\n- Passport watch in 24h")]

    async with app.db.session_factory() as session:
        await update_prefs(session, USER, quiet_enabled=False)
        session.add(
            Task(
                user_id=USER,
                title="Submit tax packet",
                priority="high",
                due_at=now + timedelta(hours=6),
                status="open",
            )
        )
        session.add(
            Task(
                user_id=USER,
                title="Far future chore",
                priority="low",
                due_at=now + timedelta(days=20),
                status="open",
            )
        )
        session.add(
            ApprovalRequest(
                user_id=USER,
                run_id="run-1",
                tool_name="message_send",
                arguments={"to": "Alice"},
                summary="Send rent receipt email to Alice",
                reason="External email",
                status="pending",
            )
        )
        session.add(
            ActivityEntry(
                user_id=USER,
                run_id="run-1",
                kind="tool_executed",
                summary="Drafted landlord email",
                data={},
                created_at=now - timedelta(hours=2),
            )
        )
        session.add(
            QueuedJob(
                user_id=USER,
                kind="finance.import",
                lane="background",
                status="succeeded",
                finished_at=now - timedelta(hours=1),
                created_at=now - timedelta(hours=1),
                updated_at=now - timedelta(hours=1),
            )
        )
        await create_watch(
            session,
            USER,
            "Passport renewal",
            now + timedelta(hours=24),
            kind="document_expiry",
        )
        await remember_memory(session, USER, "Prefers concise bullet briefings", category="preference")
        await session.commit()

    async with app.db.session_factory() as session:
        snapshot = await gather_briefing_context(session, USER, kind="morning", now=now)
        assert [t["title"] for t in snapshot["tasks_due"]] == ["Submit tax packet"]
        assert len(snapshot["pending_approvals"]) == 1
        assert "Alice" in snapshot["pending_approvals"][0]["summary"]
        assert len(snapshot["overnight_activity"]) == 2
        assert [w["title"] for w in snapshot["watcher_alerts"]] == ["Passport renewal"]
        assert any("concise bullet" in m["content"] for m in snapshot["memories"])

        briefing = await generate_briefing(
            session,
            USER,
            kind="morning",
            gateway=fake_gateway,
            adapter=app.engines["notifications"].adapter,
            notify=True,
            now=now,
        )
        assert briefing.title == "Morning Briefing"
        assert "Approve invoice" in briefing.summary
        assert briefing.snapshot["ai_used"] is True
        assert briefing.notification_id is not None

        notif = await session.get(Notification, briefing.notification_id)
        assert notif is not None and notif.category == "briefing"

    assert len(fake_gateway.calls) >= 1
    call = fake_gateway.calls[-1]
    assert call["model"] == "fast"
    assert call["priority"] == Priority.BACKGROUND


@pytest.mark.asyncio
async def test_briefing_deterministic_fallback_and_scheduler_job(app):
    sched_engine = app.engines["scheduler"]
    await sched_engine.stop()

    async with app.db.session_factory() as session:
        await update_prefs(session, USER, quiet_enabled=False)
        session.add(
            ApprovalRequest(
                user_id=USER,
                run_id="r2",
                tool_name="finance_delete_expense",
                arguments={"expense_id": "e1"},
                summary="Delete duplicate charge",
                reason="Cleanup",
                status="pending",
            )
        )
        await session.commit()

        fallback = await generate_briefing(
            session,
            USER,
            kind="evening",
            gateway=_FailingChatGateway(),
            notify=False,
        )
        assert fallback.title == "Evening Wrap-Up"
        assert fallback.snapshot["ai_used"] is False
        assert "1 approval(s) waiting" in fallback.summary

        job = await enqueue_job(
            session,
            USER,
            "briefing.generate",
            lane="background",
            payload={"kind": "evening", "notify": True},
        )
        job_id = job.id

    await sched_engine.tick()
    async with app.db.session_factory() as session:
        done = await session.get(QueuedJob, job_id)
        assert done is not None and done.status == "succeeded"
        assert done.result is not None and done.result["kind"] == "evening"


@pytest.mark.asyncio
async def test_briefing_api_endpoints(client):
    assert (await client.get("/v1/briefing/latest")).status_code == 404

    gen1 = await client.post("/v1/briefing/generate", json={"kind": "morning", "notify": False})
    assert gen1.status_code == 201
    assert gen1.json()["kind"] == "morning"

    gen2 = await client.post("/v1/briefing/generate", json={"kind": "evening", "notify": False})
    assert gen2.status_code == 201

    latest_morning = await client.get("/v1/briefing/latest", params={"kind": "morning"})
    assert latest_morning.status_code == 200
    assert latest_morning.json()["id"] == gen1.json()["id"]

    history = await client.get("/v1/briefing/history")
    assert history.status_code == 200
    assert len(history.json()) == 2
