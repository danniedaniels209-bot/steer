"""Service logic for steer.questions: queue uncertainty overnight, save morning answers to memory & resume work."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.llm.context import user_scope
from steer.memory.service import remember_memory
from steer.notifications.service import NotificationDeliveryAdapter, send_notification

from .models import QUESTION_STATUSES, PendingQuestion

logger = logging.getLogger(__name__)

_PRIORITY_ORDER = {"urgent": 0, "high": 1, "normal": 2, "low": 3}


async def ask_question(
    session: AsyncSession,
    user_id: str,
    question: str,
    *,
    context: str | None = None,
    options: list[str] | None = None,
    category: str = "general",
    priority: str = "normal",
    source_engine: str | None = None,
    source_run_id: str | None = None,
    source_ref: str | None = None,
    resume_goal: str | None = None,
    memory_category: str = "preference",
    memory_tags: list[str] | None = None,
    notify: bool = False,
    adapter: NotificationDeliveryAdapter | None = None,
) -> PendingQuestion:
    """Queue a pending question for the user, deduplicating identical pending entries."""
    clean_q = (question or "").strip()
    if not clean_q:
        raise ValueError("Question text cannot be empty.")

    prio = (priority or "normal").strip().lower()
    if prio not in _PRIORITY_ORDER:
        prio = "normal"

    existing: PendingQuestion | None = None
    if source_ref:
        existing = await session.scalar(
            select(PendingQuestion).where(
                PendingQuestion.user_id == user_id,
                PendingQuestion.status == "pending",
                PendingQuestion.source_ref == source_ref.strip(),
            )
        )
    if existing is None:
        existing = await session.scalar(
            select(PendingQuestion).where(
                PendingQuestion.user_id == user_id,
                PendingQuestion.status == "pending",
                PendingQuestion.question == clean_q,
            )
        )

    if existing is not None:
        if context:
            existing.context = context.strip()
        if resume_goal and not existing.resume_goal:
            existing.resume_goal = resume_goal.strip()
        existing.updated_at = utcnow()
        await session.flush()
        return existing

    clean_opts = [str(o).strip() for o in (options or []) if str(o).strip()]
    clean_tags = [str(t).strip().lower() for t in (memory_tags or []) if str(t).strip()]

    row = PendingQuestion(
        user_id=user_id,
        question=clean_q,
        context=context.strip() if context else None,
        options=clean_opts,
        category=(category or "general").strip().lower(),
        priority=prio,
        source_engine=source_engine,
        source_run_id=source_run_id,
        source_ref=source_ref.strip() if source_ref else None,
        resume_goal=resume_goal.strip() if resume_goal else None,
        memory_category=(memory_category or "preference").strip().lower(),
        memory_tags=clean_tags,
        status="pending",
    )
    session.add(row)
    await session.flush()

    if notify:
        await send_notification(
            session,
            user_id,
            "Question for morning review",
            clean_q[:220],
            category="questions",
            priority="low" if prio == "low" else "normal",
            source_engine=source_engine or "questions",
            adapter=adapter,
        )
    return row


async def list_questions(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = "pending",
    limit: int = 50,
) -> list[PendingQuestion]:
    qy = select(PendingQuestion).where(PendingQuestion.user_id == user_id)
    if status and status.strip().lower() != "all":
        norm_status = status.strip().lower()
        if norm_status not in QUESTION_STATUSES:
            raise ValueError(f"Unsupported question status '{status}'. Expected one of: {QUESTION_STATUSES}")
        qy = qy.where(PendingQuestion.status == norm_status)
    rows = list((await session.execute(qy.order_by(PendingQuestion.created_at.desc()).limit(max(1, limit)))).scalars().all())
    rows.sort(key=lambda r: _PRIORITY_ORDER.get(r.priority, 2))
    return rows


async def get_question(session: AsyncSession, user_id: str, question_id: str) -> PendingQuestion | None:
    row = await session.get(PendingQuestion, question_id)
    if row is None or row.user_id != user_id:
        return None
    return row


async def _unblock_nightshift_tasks(
    session: AsyncSession,
    user_id: str,
    question_id: str,
    *,
    answer: str | None = None,
    dismissed_reason: str | None = None,
) -> int:
    try:
        from steer.nightshift.models import NightshiftTask
    except ImportError:
        return 0

    rows = list(
        (
            await session.scalars(
                select(NightshiftTask).where(
                    NightshiftTask.user_id == user_id,
                    NightshiftTask.blocked_question_id == question_id,
                    NightshiftTask.status == "waiting_answer",
                )
            )
        ).all()
    )
    if not rows:
        return 0

    now = utcnow()
    for task in rows:
        task.blocked_question_id = None
        ctx_data = dict(task.context_data or {})
        if answer is not None:
            ctx_data["question_answer"] = answer
            task.context_data = ctx_data
            task.status = "pending"
            task.last_error = None
        else:
            ctx_data["question_dismissed"] = dismissed_reason or "dismissed"
            task.context_data = ctx_data
            task.status = "skipped"
            task.result_summary = f"Skipped: question dismissed ({dismissed_reason or 'no reason'})"
        task.updated_at = now
    await session.flush()
    return len(rows)


async def answer_question(
    session: AsyncSession,
    user_id: str,
    question_id: str,
    answer: str,
    *,
    save_to_memory: bool = True,
    resume_work: bool = True,
    runtime: Any | None = None,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """Record a user's answer, persist it to memory, unblock waiting nightshift work, and optionally resume."""
    row = await get_question(session, user_id, question_id)
    if row is None:
        raise LookupError(f"Question '{question_id}' not found.")
    if row.status != "pending":
        raise ValueError(f"Question '{question_id}' is already '{row.status}'.")

    clean_ans = (answer or "").strip()
    if not clean_ans:
        raise ValueError("Answer text cannot be empty.")

    now = utcnow()
    row.status = "answered"
    row.answer = clean_ans
    row.answered_at = now
    row.updated_at = now

    mem_id: str | None = None
    if save_to_memory:
        tags = list(dict.fromkeys([*(row.memory_tags or []), row.category, "question_answer"]))
        with user_scope(user_id):
            mem = await remember_memory(
                session,
                user_id,
                f"Question: {row.question}\nUser answer: {clean_ans}",
                category=row.memory_category or "preference",
                summary=f"{row.category}: {clean_ans[:140]}",
                tags=tags,
                source="questions",
                gateway=gateway,
            )
            mem_id = mem.id
            row.memory_item_id = mem_id

    unblocked = await _unblock_nightshift_tasks(session, user_id, row.id, answer=clean_ans)
    await session.flush()

    resumed_run: dict[str, Any] | None = None
    if resume_work and row.resume_goal and runtime is not None:
        resume_prompt = (
            f"Continue the paused background task now that the user answered.\n\n"
            f"Original goal: {row.resume_goal}\n"
            f"Question asked: {row.question}\n"
            f"User answer: {clean_ans}"
        )
        # Commit before runtime.run because AgentRuntime opens independent AsyncSession transactions.
        await session.commit()
        with user_scope(user_id):
            run_res = await runtime.run(
                user_id,
                resume_prompt,
                mode="background",
                max_steps=4,
                trigger=f"question_answered:{row.id}",
            )
        row.resumed_run_id = run_res.run_id
        row.updated_at = utcnow()
        await session.flush()
        resumed_run = {
            "run_id": run_res.run_id,
            "status": run_res.status,
            "output": run_res.output,
            "approvals": list(run_res.approvals),
        }

    return {
        "question": row.to_dict(),
        "memory_item_id": mem_id,
        "unblocked_nightshift_tasks": unblocked,
        "resumed_run": resumed_run,
    }


async def dismiss_question(
    session: AsyncSession,
    user_id: str,
    question_id: str,
    *,
    reason: str | None = None,
) -> dict[str, Any]:
    row = await get_question(session, user_id, question_id)
    if row is None:
        raise LookupError(f"Question '{question_id}' not found.")
    if row.status != "pending":
        raise ValueError(f"Question '{question_id}' is already '{row.status}'.")

    row.status = "dismissed"
    row.answer = reason.strip() if reason else None
    row.answered_at = utcnow()
    row.updated_at = utcnow()
    unblocked = await _unblock_nightshift_tasks(session, user_id, row.id, dismissed_reason=reason)
    await session.flush()
    return {"question": row.to_dict(), "updated_nightshift_tasks": unblocked}


async def questions_briefing_section_provider(
    session: AsyncSession,
    user_id: str,
    _now: datetime,
) -> dict[str, Any]:
    """Provide open morning questions to steer.briefing when any are pending."""
    pending = await list_questions(session, user_id, status="pending", limit=10)
    if not pending:
        return {}
    return {
        "pending_count": len(pending),
        "questions": [
            {
                "id": q.id,
                "question": q.question,
                "category": q.category,
                "priority": q.priority,
                "options": list(q.options or []),
            }
            for q in pending[:5]
        ],
        "summary_text": f"Questions waiting for your answer: {len(pending)} ({pending[0].question[:80]}).",
    }
