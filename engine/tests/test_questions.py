"""Tests for steer.questions: morning question queue, deduplication, memory write, nightshift unblock, resume & briefing."""

from __future__ import annotations

import pytest
from sqlalchemy import select

from steer.autonomy.service import is_read_only
from steer.briefing.service import gather_briefing_context
from steer.memory.models import MemoryItem
from steer.nightshift.models import NightshiftCycle, NightshiftTask
from steer.questions import service
from steer.questions.models import PendingQuestion
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_questions_queue_dedupe_answer_memory_unblock_resume_and_briefing(app, client) -> None:
    await app.engines["scheduler"].stop()

    assert "questions_pending_list" in app.registry.names()
    assert "questions_ask" in app.registry.names()
    assert is_read_only("questions_pending_list")

    # 1. Create a question with source_ref & resume_goal + duplicate check
    q_resp = await client.post(
        "/v1/questions",
        json={
            "question": "Should we reorder Artisan Coffee from Roastery Co or FreshFarm?",
            "context": "Stock is below reorder level overnight.",
            "options": ["Roastery Co", "FreshFarm"],
            "category": "shop",
            "priority": "high",
            "source_engine": "nightshift",
            "source_ref": "nightshift:shop_restock:coffee",
            "resume_goal": "Draft supplier purchase order for Artisan Coffee.",
            "memory_category": "preference",
            "memory_tags": ["suppliers", "coffee"],
        },
    )
    assert q_resp.status_code == 200, q_resp.text
    qid = q_resp.json()["id"]

    # Same source_ref deduplicates instead of creating duplicate morning items
    dup_resp = await client.post(
        "/v1/questions",
        json={
            "question": "Should we reorder Artisan Coffee from Roastery Co or FreshFarm?",
            "source_ref": "nightshift:shop_restock:coffee",
        },
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["id"] == qid

    list_resp = await client.get("/v1/questions", params={"status": "pending"})
    assert list_resp.status_code == 200
    assert list_resp.json()["count"] == 1

    # Morning briefing surfaces pending_questions section cleanly
    async with app.db.session_factory() as s:
        snap = await gather_briefing_context(s, USER, kind="morning")
        assert "pending_questions" in snap
        assert snap["pending_questions"]["pending_count"] == 1

        # Create a waiting nightshift task blocked on this question
        cyc = NightshiftCycle(user_id=USER, night_key="2026-11-14", status="running")
        s.add(cyc)
        await s.flush()
        ns_task = NightshiftTask(
            user_id=USER,
            cycle_id=cyc.id,
            task_key="2026-11-14:shop_prep",
            kind="shop_restock",
            title="Coffee restock",
            goal="Draft PO for coffee",
            status="waiting_answer",
            blocked_question_id=qid,
        )
        s.add(ns_task)
        await s.commit()
        ns_task_id = ns_task.id

    # 2. User answers question -> saves to memory, unblocks waiting nightshift task, resumes background work
    app.gateway.script = [reply("Drafted follow-up plan using Roastery Co.")]
    ans_resp = await client.post(
        f"/v1/questions/{qid}/answer",
        json={"answer": "Use Roastery Co for all coffee orders.", "save_to_memory": True, "resume_work": True},
    )
    assert ans_resp.status_code == 200, ans_resp.text
    ans_data = ans_resp.json()
    assert ans_data["question"]["status"] == "answered"
    assert ans_data["memory_item_id"] is not None
    assert ans_data["unblocked_nightshift_tasks"] == 1
    assert ans_data["resumed_run"]["status"] == "completed"

    async with app.db.session_factory() as s:
        mem = await s.get(MemoryItem, ans_data["memory_item_id"])
        assert mem is not None
        assert "Roastery Co" in mem.content
        assert mem.category == "preference"

        task_row = await s.get(NightshiftTask, ns_task_id)
        assert task_row is not None
        assert task_row.status == "pending"
        assert task_row.blocked_question_id is None
        assert task_row.context_data["question_answer"] == "Use Roastery Co for all coffee orders."

    # 3. Ask + dismiss flow via tools
    app.gateway.script = [
        reply(tool_calls=[tool_call("questions_ask", {"question": "Prefer morning or evening gym reminders?"})]),
        reply("Queued question."),
    ]
    run_res = await app.runtime.run(USER, "Ask gym preference", mode="background")
    assert run_res.status == "completed"

    async with app.db.session_factory() as s:
        q2 = await s.scalar(
            select(PendingQuestion).where(PendingQuestion.user_id == USER, PendingQuestion.status == "pending")
        )
        assert q2 is not None
        q2_id = q2.id

    dis_resp = await client.post(f"/v1/questions/{q2_id}/dismiss", json={"reason": "Not needed"})
    assert dis_resp.status_code == 200
    assert dis_resp.json()["question"]["status"] == "dismissed"


@pytest.mark.asyncio
async def test_questions_g4_input_bounds(client):
    assert (await client.post("/v1/questions", json={"question": "Q" * 2001})).status_code == 422
    ok = await client.post("/v1/questions", json={"question": "Pick a coffee bean?"})
    assert ok.status_code == 200
    qid = ok.json()["id"]
    assert (
        await client.post(f"/v1/questions/{qid}/answer", json={"answer": "A" * 5001})
    ).status_code == 422
