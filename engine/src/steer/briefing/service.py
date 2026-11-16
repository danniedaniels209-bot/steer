"""Business logic for generating, storing, notifying, and querying user briefings."""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.briefing.models import BRIEFING_KINDS, Briefing
from steer.llm.types import Priority
from steer.memory.service import list_memories
from steer.notifications.service import NotificationDeliveryAdapter, send_notification
from steer.scheduler.models import QueuedJob
from steer.watchers.service import list_upcoming_watches

logger = logging.getLogger(__name__)

CoreListFetcher = Callable[[AsyncSession, str, datetime], Awaitable[list[dict[str, Any]]]]
BriefingSectionProvider = Callable[[AsyncSession, str, datetime], Awaitable[dict[str, Any]]]
BRIEFING_SECTION_PROVIDERS: dict[str, BriefingSectionProvider] = {}


def register_section_provider(name: str, provider: BriefingSectionProvider) -> None:
    """Register an optional section provider injected into briefing context snapshots."""
    BRIEFING_SECTION_PROVIDERS[name] = provider


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _normalize_kind(kind: str | None) -> str:
    value = (kind or "morning").strip().lower()
    if value not in BRIEFING_KINDS:
        allowed = ", ".join(BRIEFING_KINDS)
        raise ValueError(f"Unsupported briefing kind '{kind}'. Expected: {allowed}")
    return value


async def _default_tasks_fetcher(
    session: AsyncSession, user_id: str, ref_now: datetime
) -> list[dict[str, Any]]:
    from steer.tools.tasks import Task

    horizon = ref_now + timedelta(hours=48)
    stmt = (
        select(Task)
        .where(Task.user_id == user_id, Task.status == "open")
        .order_by(Task.created_at.desc())
        .limit(50)
    )
    tasks = list((await session.execute(stmt)).scalars().all())
    due_items: list[tuple[datetime, dict[str, Any]]] = []
    for task in tasks:
        due_utc = _as_utc(task.due_at)
        if due_utc is None or due_utc > horizon:
            continue
        due_items.append(
            (
                due_utc,
                {
                    "id": task.id,
                    "title": task.title,
                    "notes": task.notes,
                    "priority": task.priority,
                    "due_at": due_utc.isoformat(),
                    "overdue": due_utc <= ref_now,
                    "status": task.status,
                },
            )
        )
    due_items.sort(key=lambda pair: pair[0])
    return [item for _, item in due_items]


async def _default_approvals_fetcher(
    session: AsyncSession, user_id: str, _ref_now: datetime
) -> list[dict[str, Any]]:
    from steer.agent.models import ApprovalRequest

    stmt = (
        select(ApprovalRequest)
        .where(ApprovalRequest.user_id == user_id, ApprovalRequest.status == "pending")
        .limit(25)
    )
    approvals = list((await session.execute(stmt)).scalars().all())
    return [
        {
            "id": req.id,
            "run_id": req.run_id,
            "tool_name": req.tool_name,
            "action": req.tool_name,
            "title": req.summary or req.tool_name,
            "summary": req.summary,
            "reason": req.reason,
            "status": req.status,
        }
        for req in approvals
    ]


async def _default_activity_fetcher(
    session: AsyncSession, user_id: str, window_start: datetime
) -> list[dict[str, Any]]:
    from steer.agent.models import ActivityEntry

    stmt = (
        select(ActivityEntry)
        .where(ActivityEntry.user_id == user_id, ActivityEntry.created_at >= window_start)
        .order_by(ActivityEntry.created_at.desc())
        .limit(20)
    )
    entries = list((await session.execute(stmt)).scalars().all())
    return [
        {
            "source": "agent",
            "id": entry.id,
            "run_id": entry.run_id,
            "kind": entry.kind,
            "summary": entry.summary,
            "at": (_as_utc(entry.created_at) or window_start).isoformat(),
        }
        for entry in entries
    ]


async def gather_briefing_context(
    session: AsyncSession,
    user_id: str,
    *,
    kind: str = "morning",
    now: datetime | None = None,
    tasks_fetcher: CoreListFetcher | None = None,
    approvals_fetcher: CoreListFetcher | None = None,
    activity_fetcher: CoreListFetcher | None = None,
) -> dict[str, Any]:
    """Collect tasks due, pending approvals, overnight activity, watcher alerts, and memories."""
    ref_now = _as_utc(now) or utcnow()
    window_start = ref_now - timedelta(hours=12)

    tasks_due = await (tasks_fetcher or _default_tasks_fetcher)(session, user_id, ref_now)
    pending_approvals = await (approvals_fetcher or _default_approvals_fetcher)(session, user_id, ref_now)
    core_activity = await (activity_fetcher or _default_activity_fetcher)(session, user_id, window_start)

    job_stmt = (
        select(QueuedJob)
        .where(
            QueuedJob.user_id == user_id,
            QueuedJob.updated_at >= window_start,
            QueuedJob.status.in_(("succeeded", "failed")),
        )
        .order_by(QueuedJob.updated_at.desc())
        .limit(15)
    )
    recent_jobs = list((await session.execute(job_stmt)).scalars().all())
    overnight_activity = list(core_activity)
    for job in recent_jobs:
        overnight_activity.append(
            {
                "source": "scheduler",
                "kind": job.kind,
                "status": job.status,
                "error": job.last_error,
                "at": (_as_utc(job.finished_at) or _as_utc(job.updated_at) or ref_now).isoformat(),
            }
        )

    watches = await list_upcoming_watches(session, user_id, within_hours=48.0, now=ref_now)
    watcher_alerts = [
        {
            "id": w.id,
            "kind": w.kind,
            "title": w.title,
            "due_at": (_as_utc(w.due_at) or ref_now).isoformat(),
            "priority": w.priority,
        }
        for w in watches
    ]

    mem_rows = await list_memories(session, user_id, limit=10)
    memories = [
        {
            "id": m.id,
            "category": m.category,
            "content": m.content,
            "pinned": m.pinned,
        }
        for m in mem_rows
    ]

    snapshot: dict[str, Any] = {
        "kind": _normalize_kind(kind),
        "generated_at": ref_now.isoformat(),
        "window_start": window_start.isoformat(),
        "tasks_due": tasks_due,
        "pending_approvals": pending_approvals,
        "overnight_activity": overnight_activity,
        "watcher_alerts": watcher_alerts,
        "memories": memories,
    }
    if BRIEFING_SECTION_PROVIDERS:
        extra_sections: dict[str, Any] = {}
        for sec_name, provider in BRIEFING_SECTION_PROVIDERS.items():
            try:
                sec_data = await provider(session, user_id, ref_now)
                if sec_data:
                    extra_sections[sec_name] = sec_data
                    snapshot[sec_name] = sec_data
            except Exception as exc:
                logger.warning("Briefing section provider '%s' failed: %s", sec_name, exc)
        if extra_sections:
            snapshot["extra_sections"] = extra_sections
    return snapshot


def build_deterministic_summary(kind: str, snapshot: dict[str, Any]) -> str:
    """Fallback concise briefing text when AI gateway is unavailable or fails."""
    label = "Morning Briefing" if kind == "morning" else "Evening Wrap-Up"
    tasks = snapshot.get("tasks_due") or []
    approvals = snapshot.get("pending_approvals") or []
    alerts = snapshot.get("watcher_alerts") or []
    activity = snapshot.get("overnight_activity") or []

    parts = [
        f"{label}: {len(tasks)} task(s) due, {len(approvals)} approval(s) waiting, "
        f"{len(alerts)} upcoming alert(s), {len(activity)} background run(s)."
    ]
    if approvals:
        titles = ", ".join(str(a.get("title") or a.get("action") or a.get("id")) for a in approvals[:3])
        parts.append(f"Needs approval: {titles}.")
    if alerts:
        watch_titles = ", ".join(str(w.get("title")) for w in alerts[:3])
        parts.append(f"Upcoming watchers: {watch_titles}.")
    if tasks:
        task_titles = ", ".join(str(t.get("title") or t.get("id")) for t in tasks[:3])
        parts.append(f"Tasks due: {task_titles}.")
    habit_stats = snapshot.get("habit_stats")
    if isinstance(habit_stats, dict) and habit_stats.get("total_active"):
        parts.append(
            f"Habits: {habit_stats.get('completed_this_period', 0)}/{habit_stats['total_active']} done this period "
            f"(best streak {habit_stats.get('best_current_streak', 0)})."
        )
    for sec_name, sec_data in (snapshot.get("extra_sections") or {}).items():
        if sec_name == "habit_stats":
            continue
        if isinstance(sec_data, dict) and sec_data.get("summary_text"):
            parts.append(str(sec_data["summary_text"]))
    return " ".join(parts)


async def _summarize_with_ai(
    gateway: Any | None,
    kind: str,
    snapshot: dict[str, Any],
) -> tuple[str, bool, str | None]:
    if gateway is None:
        return build_deterministic_summary(kind, snapshot), False, None

    role_label = "morning briefing" if kind == "morning" else "evening wrap-up"
    extra_sections = snapshot.get("extra_sections") or {}
    extra_line = f"\nAdditional sections: {extra_sections}" if extra_sections else ""
    prompt = (
        f"Write a concise, clear, scannable {role_label} for a mobile notification (max 5 short bullets). "
        f"Highlight pending approvals first, then tasks due and watcher alerts, then overnight background work. "
        f"Use only the structured data below and do not invent facts.\n\n"
        f"Tasks due: {snapshot.get('tasks_due', [])}\n"
        f"Pending approvals: {snapshot.get('pending_approvals', [])}\n"
        f"Watcher alerts: {snapshot.get('watcher_alerts', [])}\n"
        f"Overnight activity: {snapshot.get('overnight_activity', [])}\n"
        f"User context memories: {snapshot.get('memories', [])}"
        f"{extra_line}"
    )
    try:
        res = await gateway.chat(
            [
                {"role": "system", "content": "You summarize personal assistant activity crisply for a phone inbox."},
                {"role": "user", "content": prompt},
            ],
            model="fast",
            priority=Priority.BACKGROUND,
        )
        content = (getattr(res, "content", None) or "").strip()
        if content:
            return content, True, getattr(res, "model", None)
    except Exception as exc:
        logger.warning("Briefing AI summary failed; using deterministic summary: %s", exc)
    return build_deterministic_summary(kind, snapshot), False, None


async def generate_briefing(
    session: AsyncSession,
    user_id: str,
    *,
    kind: str = "morning",
    gateway: Any | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    tasks_fetcher: CoreListFetcher | None = None,
    approvals_fetcher: CoreListFetcher | None = None,
    activity_fetcher: CoreListFetcher | None = None,
    notify: bool = True,
    now: datetime | None = None,
) -> Briefing:
    """Gather user state, summarize via fast background route, store Briefing, and notify."""
    norm_kind = _normalize_kind(kind)
    ref_now = _as_utc(now) or utcnow()
    snapshot = await gather_briefing_context(
        session,
        user_id,
        kind=norm_kind,
        now=ref_now,
        tasks_fetcher=tasks_fetcher,
        approvals_fetcher=approvals_fetcher,
        activity_fetcher=activity_fetcher,
    )
    summary_text, ai_used, model_used = await _summarize_with_ai(gateway, norm_kind, snapshot)
    snapshot["ai_used"] = ai_used
    snapshot["model"] = model_used

    title = "Morning Briefing" if norm_kind == "morning" else "Evening Wrap-Up"
    briefing = Briefing(
        user_id=user_id,
        kind=norm_kind,
        title=title,
        summary=summary_text,
        snapshot=snapshot,
        period_start=ref_now - timedelta(hours=12),
        period_end=ref_now,
        created_at=ref_now,
    )
    session.add(briefing)
    await session.commit()
    await session.refresh(briefing)

    if notify:
        notif = await send_notification(
            session,
            user_id,
            title,
            summary_text,
            category="briefing",
            priority="high",
            source_engine="briefing",
            payload={"briefing_id": briefing.id, "kind": norm_kind},
            adapter=adapter,
            now=ref_now,
        )
        briefing.notification_id = notif.id
        await session.commit()
        await session.refresh(briefing)

    return briefing


async def get_latest_briefing(
    session: AsyncSession,
    user_id: str,
    *,
    kind: str | None = None,
) -> Briefing | None:
    stmt = select(Briefing).where(Briefing.user_id == user_id)
    if kind is not None:
        stmt = stmt.where(Briefing.kind == _normalize_kind(kind))
    stmt = stmt.order_by(Briefing.created_at.desc()).limit(1)
    return (await session.execute(stmt)).scalars().first()


async def list_briefings(
    session: AsyncSession,
    user_id: str,
    *,
    kind: str | None = None,
    limit: int = 30,
    offset: int = 0,
) -> list[Briefing]:
    stmt = select(Briefing).where(Briefing.user_id == user_id)
    if kind is not None:
        stmt = stmt.where(Briefing.kind == _normalize_kind(kind))
    stmt = stmt.order_by(Briefing.created_at.desc()).offset(max(0, offset)).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())
