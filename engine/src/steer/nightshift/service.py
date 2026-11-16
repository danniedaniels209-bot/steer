"""Nightshift service: timezone/quiet-hours windows, signal gathering, planning, fair round-robin execution, budgets & reports."""

from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Callable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from steer.agent.models import ActivityEntry, AgentRun, ApprovalRequest
from steer.db import utcnow
from steer.llm.context import user_scope
from steer.memory.models import MemoryItem
from steer.notifications.models import NotificationPrefs
from steer.notifications.service import _resolve_tz, get_or_create_prefs, is_quiet_time

from .models import (
    NightshiftConfig,
    NightshiftCycle,
    NightshiftSchedulerState,
    NightshiftTask,
)

logger = logging.getLogger(__name__)

_RR_STATE_KEY = "round_robin"


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _ref_now(now: datetime | None = None) -> datetime:
    return _as_utc(now) or utcnow()


class RpmPacer:
    """Sliding-window rate pacer keeping background AI bursts comfortably below provider RPM caps (~40 RPM NIM)."""

    def __init__(
        self,
        max_rpm: int = 30,
        *,
        clock: Callable[[], float] | None = None,
        sleep: Callable[[float], Any] | None = None,
    ) -> None:
        self.max_rpm = max(1, min(int(max_rpm), 38))
        self._clock = clock or time.monotonic
        self._sleep = sleep or asyncio.sleep
        self._stamps: deque[float] = deque()
        self.wait_events: list[float] = []

    async def wait_turn(self, *, max_rpm: int | None = None) -> float:
        limit = max(1, min(int(max_rpm or self.max_rpm), 38))
        now = self._clock()
        cutoff = now - 60.0
        while self._stamps and self._stamps[0] <= cutoff:
            self._stamps.popleft()
        waited = 0.0
        if len(self._stamps) >= limit:
            delay = max(0.01, (self._stamps[0] + 60.0) - now)
            self.wait_events.append(delay)
            await self._sleep(delay)
            waited = delay
            now = self._clock()
            cutoff = now - 60.0
            while self._stamps and self._stamps[0] <= cutoff:
                self._stamps.popleft()
        self._stamps.append(now)
        return waited


async def get_or_create_config(session: AsyncSession, user_id: str) -> NightshiftConfig:
    cfg = await session.scalar(select(NightshiftConfig).where(NightshiftConfig.user_id == user_id))
    if cfg is not None:
        return cfg

    # Pull initial timezone/goals context from NotificationPrefs & OnboardingState if available.
    prefs = await get_or_create_prefs(session, user_id)
    tz_val = prefs.timezone or None
    focus: list[str] = []
    try:
        from steer.onboarding.models import OnboardingState

        ob = await session.get(OnboardingState, user_id)
        if ob is not None and isinstance(ob.answers, dict):
            if ob.answers.get("timezone"):
                tz_val = str(ob.answers["timezone"]).strip()
            if ob.answers.get("goals"):
                focus.append(str(ob.answers["goals"])[:120])
    except ImportError:
        pass

    cfg = NightshiftConfig(
        user_id=user_id,
        enabled=True,
        timezone=tz_val,
        focus_areas=focus,
    )
    session.add(cfg)
    await session.flush()
    return cfg


async def update_config(
    session: AsyncSession,
    user_id: str,
    *,
    enabled: bool | None = None,
    timezone_name: str | None = None,
    window_start_hour: int | None = None,
    window_end_hour: int | None = None,
    max_tasks_per_night: int | None = None,
    max_steps_per_task: int | None = None,
    max_ai_calls_per_night: int | None = None,
    max_rpm: int | None = None,
    focus_areas: list[str] | None = None,
) -> NightshiftConfig:
    cfg = await get_or_create_config(session, user_id)
    if enabled is not None:
        cfg.enabled = bool(enabled)
    if timezone_name is not None:
        clean_tz = timezone_name.strip()
        if clean_tz:
            _resolve_tz(clean_tz)
            cfg.timezone = clean_tz
        else:
            cfg.timezone = None
    if window_start_hour is not None:
        if not 0 <= int(window_start_hour) <= 23:
            raise ValueError("window_start_hour must be between 0 and 23.")
        cfg.window_start_hour = int(window_start_hour)
    if window_end_hour is not None:
        if not 0 <= int(window_end_hour) <= 23:
            raise ValueError("window_end_hour must be between 0 and 23.")
        cfg.window_end_hour = int(window_end_hour)
    if max_tasks_per_night is not None:
        if int(max_tasks_per_night) < 1:
            raise ValueError("max_tasks_per_night must be >= 1.")
        cfg.max_tasks_per_night = int(max_tasks_per_night)
    if max_steps_per_task is not None:
        if not 1 <= int(max_steps_per_task) <= 12:
            raise ValueError("max_steps_per_task must be between 1 and 12.")
        cfg.max_steps_per_task = int(max_steps_per_task)
    if max_ai_calls_per_night is not None:
        if int(max_ai_calls_per_night) < 1:
            raise ValueError("max_ai_calls_per_night must be >= 1.")
        cfg.max_ai_calls_per_night = int(max_ai_calls_per_night)
    if max_rpm is not None:
        if not 1 <= int(max_rpm) <= 40:
            raise ValueError("max_rpm must be between 1 and 40.")
        cfg.max_rpm = int(max_rpm)
    if focus_areas is not None:
        cfg.focus_areas = [str(x).strip() for x in focus_areas if str(x).strip()]
    cfg.updated_at = utcnow()
    await session.flush()
    return cfg


async def resolve_user_window(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Resolve effective timezone, quiet/nightshift window hours, and whether now is inside the active window."""
    ref = _ref_now(now)
    cfg = await get_or_create_config(session, user_id)
    prefs = await session.scalar(select(NotificationPrefs).where(NotificationPrefs.user_id == user_id))

    tz_name = cfg.timezone or (prefs.timezone if prefs and prefs.timezone else None) or "UTC"
    start_h = cfg.window_start_hour if cfg.window_start_hour is not None else (prefs.quiet_start_hour if prefs else 22)
    end_h = cfg.window_end_hour if cfg.window_end_hour is not None else (prefs.quiet_end_hour if prefs else 7)

    try:
        tz_obj = _resolve_tz(tz_name)
    except ValueError:
        tz_name = "UTC"
        tz_obj = timezone.utc

    in_window, window_end = is_quiet_time(
        ref,
        quiet_enabled=True,
        quiet_start_hour=start_h,
        quiet_end_hour=end_h,
        tz_name=tz_name,
    )
    local_now = ref.astimezone(tz_obj)
    shift_date = (local_now.date() - timedelta(days=1)) if (start_h > end_h and local_now.hour < end_h) else local_now.date()

    return {
        "enabled": bool(cfg.enabled),
        "timezone": tz_name,
        "window_start_hour": start_h,
        "window_end_hour": end_h,
        "in_window": in_window,
        "window_end_utc": window_end.isoformat() if window_end else None,
        "night_key": shift_date.isoformat(),
        "local_hour": local_now.hour,
    }


async def gather_overnight_signals(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Deterministically gather actionable signals across STEER engines without spending LLM budget."""
    ref = _ref_now(now)
    horizon = ref + timedelta(hours=36)
    signals: dict[str, Any] = {
        "tasks": [],
        "watchers": [],
        "emails": [],
        "opportunities": [],
        "shop_low_stock": [],
        "shop_debtors": [],
        "calendar_events": [],
        "onboarding": {},
        "goals": [],
    }

    # 1. Open tasks due within 36h or overdue
    try:
        from steer.tools.tasks import Task

        t_rows = list(
            (
                await session.scalars(
                    select(Task)
                    .where(Task.user_id == user_id, Task.status == "open")
                    .order_by(Task.priority.asc(), Task.created_at.desc())
                    .limit(15)
                )
            ).all()
        )
        for t in t_rows:
            due_u = _as_utc(t.due_at)
            if due_u is None or due_u <= horizon:
                signals["tasks"].append(
                    {
                        "id": t.id,
                        "title": t.title,
                        "priority": t.priority,
                        "due_at": due_u.isoformat() if due_u else None,
                        "overdue": bool(due_u and due_u <= ref),
                    }
                )
    except ImportError:
        pass

    # 2. Due / upcoming WatchRules
    try:
        from steer.watchers.models import WatchRule

        w_rows = list(
            (
                await session.scalars(
                    select(WatchRule)
                    .where(
                        WatchRule.user_id == user_id,
                        WatchRule.status == "active",
                        WatchRule.due_at <= horizon,
                    )
                    .order_by(WatchRule.due_at.asc())
                    .limit(10)
                )
            ).all()
        )
        for w in w_rows:
            signals["watchers"].append(
                {
                    "id": w.id,
                    "kind": w.kind,
                    "title": w.title,
                    "due_at": (_as_utc(w.due_at) or ref).isoformat(),
                    "priority": w.priority,
                }
            )
    except ImportError:
        pass

    # 3. Unreplied inbound emails
    try:
        from steer.email.models import EmailMessage

        e_rows = list(
            (
                await session.scalars(
                    select(EmailMessage)
                    .where(
                        EmailMessage.user_id == user_id,
                        EmailMessage.direction == "inbound",
                        EmailMessage.needs_reply.is_(True),
                        EmailMessage.replied_at.is_(None),
                    )
                    .order_by(EmailMessage.received_at.desc())
                    .limit(8)
                )
            ).all()
        )
        for em in e_rows:
            signals["emails"].append(
                {
                    "id": em.id,
                    "thread_id": em.thread_id,
                    "subject": em.subject,
                    "sender": em.sender,
                }
            )
    except ImportError:
        pass

    # 4. High-score new opportunities
    try:
        from steer.opportunities.models import Opportunity

        o_rows = list(
            (
                await session.scalars(
                    select(Opportunity)
                    .where(Opportunity.user_id == user_id, Opportunity.status == "new", Opportunity.score >= 0.45)
                    .order_by(Opportunity.score.desc())
                    .limit(5)
                )
            ).all()
        )
        for opp in o_rows:
            signals["opportunities"].append(
                {"id": opp.id, "kind": opp.kind, "title": opp.title, "score": opp.score}
            )
    except ImportError:
        pass

    # 5. Shop low-stock & overdue credit debtors
    try:
        from steer.shop.models import ShopCustomer, ShopProduct

        prods = list(
            (
                await session.scalars(
                    select(ShopProduct).where(ShopProduct.user_id == user_id, ShopProduct.active.is_(True)).limit(40)
                )
            ).all()
        )
        for p in prods:
            if Decimal(str(p.stock_qty)) <= Decimal(str(p.reorder_level)):
                signals["shop_low_stock"].append(
                    {"id": p.id, "name": p.name, "stock_qty": str(p.stock_qty), "reorder_qty": str(p.reorder_qty)}
                )

        debtors = list(
            (
                await session.scalars(
                    select(ShopCustomer)
                    .where(ShopCustomer.user_id == user_id, ShopCustomer.credit_balance_cents > 0)
                    .limit(10)
                )
            ).all()
        )
        for c in debtors:
            signals["shop_debtors"].append(
                {"id": c.id, "name": c.name, "credit_balance_cents": c.credit_balance_cents}
            )
    except ImportError:
        pass

    # 6. Upcoming calendar events in next 36h
    try:
        from steer.calendar.models import CalendarEvent

        c_rows = list(
            (
                await session.scalars(
                    select(CalendarEvent)
                    .where(
                        CalendarEvent.user_id == user_id,
                        CalendarEvent.status != "cancelled",
                        CalendarEvent.starts_at >= ref,
                        CalendarEvent.starts_at <= horizon,
                    )
                    .order_by(CalendarEvent.starts_at.asc())
                    .limit(10)
                )
            ).all()
        )
        for ev in c_rows:
            signals["calendar_events"].append(
                {
                    "id": ev.id,
                    "title": ev.title,
                    "starts_at": (_as_utc(ev.starts_at) or ref).isoformat(),
                    "location": ev.location,
                }
            )
    except ImportError:
        pass

    # 7. Onboarding answers & goal memories
    try:
        from steer.onboarding.models import OnboardingState

        ob = await session.get(OnboardingState, user_id)
        if ob is not None and isinstance(ob.answers, dict):
            signals["onboarding"] = {
                k: v for k, v in ob.answers.items() if k in ("name", "role", "work", "goals", "timezone")
            }
    except ImportError:
        pass

    m_rows = list(
        (
            await session.scalars(
                select(MemoryItem)
                .where(MemoryItem.user_id == user_id, MemoryItem.category.in_(("goal", "routine")))
                .order_by(MemoryItem.pinned.desc(), MemoryItem.updated_at.desc())
                .limit(6)
            )
        ).all()
    )
    signals["goals"] = [m.content[:180] for m in m_rows]

    return signals


def build_candidate_tasks(
    night_key: str,
    signals: dict[str, Any],
    *,
    focus_areas: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Convert gathered signals into deterministic, deduplicated overnight preparation tasks."""
    candidates: list[dict[str, Any]] = []

    low_stock = signals.get("shop_low_stock") or []
    debtors = signals.get("shop_debtors") or []
    if low_stock or debtors:
        parts = []
        if low_stock:
            names = ", ".join(p["name"] for p in low_stock[:5])
            parts.append(f"Low stock items: {names}")
        if debtors:
            dnames = ", ".join(d["name"] for d in debtors[:5])
            parts.append(f"Open credit accounts: {dnames}")
        candidates.append(
            {
                "task_key": f"{night_key}:shop_prep",
                "kind": "shop_restock",
                "title": "Prepare shop restock POs & debtor reminder drafts",
                "goal": (
                    "Review overnight shop inventory and credit balances. "
                    + "; ".join(parts)
                    + ". Prepare draft purchase orders (shop_po_draft) or draft payment reminders (shop_message_draft) "
                    "for morning approval; if preferred supplier choices are unclear, ask via questions_ask."
                ),
                "priority": 1,
            }
        )

    watchers = signals.get("watchers") or []
    if watchers:
        wt = "; ".join(f"{w['title']} ({w['kind']})" for w in watchers[:5])
        candidates.append(
            {
                "task_key": f"{night_key}:watchers",
                "kind": "watcher_followup",
                "title": f"Prepare follow-ups for {len(watchers)} due watcher(s)",
                "goal": f"Review active due watchers and prepare next steps/reminders without sending externally: {wt}.",
                "priority": 1,
            }
        )

    emails = signals.get("emails") or []
    if emails:
        subj = "; ".join(f"'{e['subject']}' from {e['sender']}" for e in emails[:4])
        candidates.append(
            {
                "task_key": f"{night_key}:email_triage",
                "kind": "email_triage",
                "title": f"Triage & draft replies for {len(emails)} unread email(s)",
                "goal": (
                    f"Inspect unread emails ({subj}) and prepare concise draft replies only (never send automatically). "
                    "If a reply decision needs the user's input, queue a morning question with questions_ask."
                ),
                "priority": 2,
            }
        )

    events = signals.get("calendar_events") or []
    tasks = signals.get("tasks") or []
    if events or tasks:
        ev_txt = ", ".join(e["title"] for e in events[:4]) or "none"
        t_txt = ", ".join(t["title"] for t in tasks[:5]) or "none"
        candidates.append(
            {
                "task_key": f"{night_key}:day_prep",
                "kind": "calendar_prep",
                "title": "Organize tomorrow's schedule, travel checks & task priorities",
                "goal": (
                    f"Check tomorrow's events ({ev_txt}) for clashes/leave-now timing and prioritize open due tasks ({t_txt}). "
                    "Summarize a clean morning action plan."
                ),
                "priority": 2,
            }
        )

    opps = signals.get("opportunities") or []
    if opps:
        op_txt = "; ".join(f"{o['title']} ({o['kind']}, score {o['score']:.2f})" for o in opps[:4])
        candidates.append(
            {
                "task_key": f"{night_key}:opportunities",
                "kind": "opportunity_prep",
                "title": f"Prepare shortlist for {len(opps)} matching opportunity lead(s)",
                "goal": f"Review high-scoring opportunities ({op_txt}) and draft application notes or summary for morning review.",
                "priority": 2,
            }
        )

    goal_hints = list(focus_areas or []) + list(signals.get("goals") or [])
    if not candidates and goal_hints:
        g_txt = "; ".join(goal_hints[:3])
        candidates.append(
            {
                "task_key": f"{night_key}:goals_review",
                "kind": "goal_review",
                "title": "Overnight progress check on user goals & routines",
                "goal": f"Review ongoing user goals and routines ({g_txt}) and prepare 1-3 concrete next steps for the morning.",
                "priority": 3,
            }
        )

    candidates.sort(key=lambda c: c["priority"])
    return candidates


async def _sync_cycle_counters(session: AsyncSession, cycle: NightshiftCycle) -> None:
    tasks = list((await session.scalars(select(NightshiftTask).where(NightshiftTask.cycle_id == cycle.id))).all())
    if cycle.ai_calls_used >= cycle.ai_calls_budget:
        for t in tasks:
            if t.status == "pending":
                t.status = "budget_deferred"
                t.checkpoint_note = "Deferred: nightly AI call budget reached."
                t.updated_at = utcnow()
    cycle.tasks_planned = len(tasks)
    cycle.tasks_completed = sum(1 for t in tasks if t.status == "completed")
    cycle.tasks_failed = sum(1 for t in tasks if t.status == "failed")
    cycle.tasks_waiting = sum(1 for t in tasks if t.status == "waiting_answer")
    pending = sum(1 for t in tasks if t.status in ("pending", "running"))
    deferred = sum(1 for t in tasks if t.status == "budget_deferred")
    if pending > 0:
        cycle.status = (
            "budget_exhausted"
            if cycle.ai_calls_used >= cycle.ai_calls_budget
            else ("running" if cycle.tasks_completed or cycle.tasks_failed or cycle.tasks_waiting else "planning")
        )
    elif deferred > 0:
        cycle.status = "budget_exhausted"
    else:
        cycle.status = "completed"
        if cycle.finished_at is None:
            cycle.finished_at = utcnow()
    cycle.summary_text = (
        f"Cycle {cycle.night_key}: {cycle.tasks_completed}/{cycle.tasks_planned} completed, "
        f"{cycle.tasks_waiting} waiting answer, {cycle.tasks_failed} failed "
        f"({cycle.ai_calls_used}/{cycle.ai_calls_budget} AI calls)."
    )
    cycle.updated_at = utcnow()
    await session.flush()


async def plan_night_cycle(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
    force: bool = False,
) -> dict[str, Any]:
    """Gather signals, resume interrupted checkpoints, and plan any new tasks for tonight's cycle."""
    ref = _ref_now(now)
    cfg = await get_or_create_config(session, user_id)
    win = await resolve_user_window(session, user_id, now=ref)
    if not cfg.enabled and not force:
        return {"skipped": True, "reason": "disabled", "window": win, "cycle": None}
    if not win["in_window"] and not force:
        return {"skipped": True, "reason": "outside_quiet_window", "window": win, "cycle": None}

    night_key = win["night_key"]
    cycle = await session.scalar(
        select(NightshiftCycle).where(NightshiftCycle.user_id == user_id, NightshiftCycle.night_key == night_key)
    )
    if cycle is None:
        cycle = NightshiftCycle(
            user_id=user_id,
            night_key=night_key,
            timezone=win["timezone"],
            status="planning",
            ai_calls_budget=cfg.max_ai_calls_per_night,
            step_budget_per_task=cfg.max_steps_per_task,
            started_at=ref,
        )
        session.add(cycle)
        await session.flush()
    else:
        # Keep budgets synced if user updated config
        cycle.ai_calls_budget = cfg.max_ai_calls_per_night
        cycle.step_budget_per_task = cfg.max_steps_per_task

    existing_tasks = list(
        (await session.scalars(select(NightshiftTask).where(NightshiftTask.cycle_id == cycle.id))).all()
    )

    # Crash/restart recovery: return interrupted 'running' tasks cleanly to 'pending' (or fail if exhausted attempts)
    recovered = 0
    for t in existing_tasks:
        if t.status == "running":
            if t.attempts < t.max_attempts:
                t.status = "pending"
                t.checkpoint_note = "Recovered interrupted running task after restart."
                recovered += 1
            else:
                t.status = "failed"
                t.last_error = "Interrupted after reaching max retry attempts."
                t.finished_at = ref
            t.updated_at = ref

    signals = await gather_overnight_signals(session, user_id, now=ref)
    cycle.signals_snapshot = {
        "counts": {k: len(v) if isinstance(v, list) else bool(v) for k, v in signals.items()},
    }

    seen_keys = {t.task_key for t in existing_tasks}
    remaining_slots = max(0, cfg.max_tasks_per_night - len(existing_tasks))
    added = 0
    for cand in build_candidate_tasks(night_key, signals, focus_areas=cfg.focus_areas):
        if remaining_slots <= 0:
            break
        if cand["task_key"] in seen_keys:
            continue
        t = NightshiftTask(
            user_id=user_id,
            cycle_id=cycle.id,
            task_key=cand["task_key"],
            kind=cand["kind"],
            title=cand["title"],
            goal=cand["goal"],
            priority=cand["priority"],
            status="pending",
            context_data={"night_key": night_key},
        )
        session.add(t)
        seen_keys.add(cand["task_key"])
        added += 1
        remaining_slots -= 1

    await _sync_cycle_counters(session, cycle)
    return {
        "skipped": False,
        "window": win,
        "cycle": cycle.to_dict(),
        "added_tasks": added,
        "recovered_tasks": recovered,
    }


async def queue_custom_task(
    session: AsyncSession,
    user_id: str,
    title: str,
    goal: str,
    *,
    kind: str = "custom",
    priority: int = 2,
    task_key: str | None = None,
    now: datetime | None = None,
) -> NightshiftTask:
    """Queue an explicit task into tonight's cycle (creates cycle if needed)."""
    clean_title = (title or "").strip()
    clean_goal = (goal or "").strip()
    if not clean_title or not clean_goal:
        raise ValueError("Task title and goal cannot be empty.")

    ref = _ref_now(now)
    win = await resolve_user_window(session, user_id, now=ref)
    cfg = await get_or_create_config(session, user_id)
    night_key = win["night_key"]

    cycle = await session.scalar(
        select(NightshiftCycle).where(NightshiftCycle.user_id == user_id, NightshiftCycle.night_key == night_key)
    )
    if cycle is None:
        cycle = NightshiftCycle(
            user_id=user_id,
            night_key=night_key,
            timezone=win["timezone"],
            status="planning",
            ai_calls_budget=cfg.max_ai_calls_per_night,
            step_budget_per_task=cfg.max_steps_per_task,
            started_at=ref,
        )
        session.add(cycle)
        await session.flush()

    key = (task_key or "").strip() or f"{night_key}:custom:{clean_title.lower()[:40]}:{utcnow().timestamp():.3f}"
    t = NightshiftTask(
        user_id=user_id,
        cycle_id=cycle.id,
        task_key=key,
        kind=(kind or "custom").strip().lower(),
        title=clean_title[:240],
        goal=clean_goal,
        priority=max(1, min(3, int(priority))),
        status="pending",
        context_data={"night_key": night_key, "custom": True},
    )
    session.add(t)
    cycle.finished_at = None
    await _sync_cycle_counters(session, cycle)
    return t


async def _find_blocking_question_for_run(session: AsyncSession, user_id: str, run_id: str) -> str | None:
    try:
        from steer.questions.models import PendingQuestion

        q = await session.scalar(
            select(PendingQuestion).where(
                PendingQuestion.user_id == user_id,
                PendingQuestion.source_run_id == run_id,
                PendingQuestion.status == "pending",
            )
        )
        return q.id if q is not None else None
    except ImportError:
        return None


async def execute_next_user_task(
    session_factory: async_sessionmaker[AsyncSession],
    runtime: Any,
    user_id: str,
    *,
    pacer: RpmPacer | None = None,
    force: bool = False,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Execute at most ONE pending task for user_id, enforcing budgets, RPM pacing, checkpoints & autonomy."""
    ref = _ref_now(now)
    task_id: str | None = None
    cycle_id: str | None = None
    goal_to_run: str = ""
    task_kind: str = "custom"
    step_limit: int = 4
    max_rpm: int = 30

    async with session_factory() as s:
        plan = await plan_night_cycle(s, user_id, now=ref, force=force)
        if plan["skipped"]:
            await s.commit()
            return {"user_id": user_id, "did_work": False, "reason": plan["reason"]}

        cfg = await get_or_create_config(s, user_id)
        max_rpm = cfg.max_rpm
        cycle_id = plan["cycle"]["id"]
        cycle = await s.get(NightshiftCycle, cycle_id)
        if cycle is None:
            await s.commit()
            return {"user_id": user_id, "did_work": False, "reason": "no_cycle"}

        pending = list(
            (
                await s.scalars(
                    select(NightshiftTask)
                    .where(NightshiftTask.cycle_id == cycle.id, NightshiftTask.status == "pending")
                    .order_by(NightshiftTask.priority.asc(), NightshiftTask.created_at.asc())
                )
            ).all()
        )
        if not pending:
            await _sync_cycle_counters(s, cycle)
            await s.commit()
            return {"user_id": user_id, "did_work": False, "reason": "no_pending_tasks", "cycle": cycle.to_dict()}

        remaining_calls = cycle.ai_calls_budget - cycle.ai_calls_used
        if remaining_calls <= 0:
            for pt in pending:
                pt.status = "budget_deferred"
                pt.checkpoint_note = "Deferred: nightly AI call budget reached."
                pt.updated_at = ref
            await _sync_cycle_counters(s, cycle)
            await s.commit()
            return {
                "user_id": user_id,
                "did_work": False,
                "reason": "budget_exhausted",
                "cycle": cycle.to_dict(),
            }

        task = pending[0]
        task.status = "running"
        task.attempts += 1
        task.started_at = task.started_at or ref
        task.checkpoint_note = f"Running attempt {task.attempts}/{task.max_attempts}"
        task.updated_at = ref
        cycle.status = "running"
        cycle.updated_at = ref

        # Cap steps dynamically so remaining AI budget isn't wildly exceeded by one multi-step run.
        step_limit = max(1, min(cfg.max_steps_per_task, remaining_calls))
        goal_to_run = task.goal
        ans_hint = (task.context_data or {}).get("question_answer")
        if ans_hint:
            goal_to_run = f"{goal_to_run}\n\nPrevious user answer to apply: {ans_hint}"
        task_kind = task.kind
        task_id = task.id
        cfg.last_run_at = ref
        await s.commit()

    if pacer is not None:
        await pacer.wait_turn(max_rpm=max_rpm)

    # Execute inside user_scope(user_id) in background mode (honors BYOK + AutonomyPolicy automatically).
    with user_scope(user_id):
        run_res = await runtime.run(
            user_id,
            goal_to_run,
            mode="background",
            max_steps=step_limit,
            trigger=f"nightshift:{task_kind}",
        )

    async with session_factory() as s:
        task = await s.get(NightshiftTask, task_id)
        cycle = await s.get(NightshiftCycle, cycle_id)
        run_row = await s.get(AgentRun, run_res.run_id)
        calls_consumed = int(getattr(run_row, "llm_calls", 0) or max(1, run_res.steps))
        if cycle is not None:
            cycle.ai_calls_used += calls_consumed

        if task is not None:
            task.agent_run_id = run_res.run_id
            task.approvals_created = list(run_res.approvals or [])
            blocking_qid = await _find_blocking_question_for_run(s, user_id, run_res.run_id)

            if blocking_qid is not None:
                task.blocked_question_id = blocking_qid
                task.status = "waiting_answer"
                task.checkpoint_note = f"Waiting for user answer to question {blocking_qid}"
                task.result_summary = (run_res.output or "Paused pending user answer.")[:1000]
            elif run_res.status == "failed":
                task.last_error = run_res.error or "Background run failed"
                if task.attempts < task.max_attempts:
                    task.status = "pending"
                    task.checkpoint_note = f"Retrying after failure: {task.last_error[:160]}"
                else:
                    task.status = "failed"
                    task.finished_at = utcnow()
            else:
                task.status = "completed"
                task.checkpoint_note = "Completed"
                task.finished_at = utcnow()
                task.result_summary = (run_res.output or f"Completed ({run_res.status})")[:1000]
            task.updated_at = utcnow()

        if cycle is not None:
            await _sync_cycle_counters(s, cycle)
        await s.commit()
        return {
            "user_id": user_id,
            "did_work": True,
            "task": task.to_dict() if task else None,
            "cycle": cycle.to_dict() if cycle else None,
            "calls_consumed": calls_consumed,
        }


async def run_round_robin_tick(
    session_factory: async_sessionmaker[AsyncSession],
    runtime: Any,
    *,
    force: bool = False,
    user_ids: list[str] | None = None,
    max_slices: int = 24,
    max_rpm: int = 30,
    pacer: RpmPacer | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Run one fair round-robin nightshift pass across eligible users (1 task slice per user per turn)."""
    ref = _ref_now(now)
    active_pacer = pacer or RpmPacer(max_rpm=max_rpm)

    async with session_factory() as s:
        if user_ids is not None:
            target_users = sorted({u for u in user_ids if u})
            for uid in target_users:
                await get_or_create_config(s, uid)
            await s.commit()
        else:
            target_users = sorted(
                set((await s.scalars(select(NightshiftConfig.user_id).where(NightshiftConfig.enabled.is_(True)))).all())
            )

        rr_state = await s.get(NightshiftSchedulerState, _RR_STATE_KEY)
        last_uid = rr_state.last_user_id if rr_state else None

    if not target_users:
        return {"slices_executed": 0, "users_checked": 0, "order": [], "results": []}

    # Rotate so the user strictly after last_uid gets first turn cleanly.
    if last_uid in target_users:
        idx = target_users.index(last_uid)
        rotated = target_users[idx + 1 :] + target_users[: idx + 1]
    else:
        rotated = list(target_users)

    active_queue = deque(rotated)
    slices_executed = 0
    results: list[dict[str, Any]] = []
    last_served: str | None = last_uid

    while active_queue and slices_executed < max(1, int(max_slices)):
        uid = active_queue.popleft()
        res = await execute_next_user_task(
            session_factory,
            runtime,
            uid,
            pacer=active_pacer,
            force=force,
            now=ref,
        )
        if res["did_work"]:
            slices_executed += 1
            last_served = uid
            results.append(
                {
                    "user_id": uid,
                    "task_id": (res.get("task") or {}).get("id"),
                    "task_status": (res.get("task") or {}).get("status"),
                    "calls_consumed": res.get("calls_consumed", 0),
                }
            )
            cyc = res.get("cycle") or {}
            # Re-enqueue only if user still has budget & remaining work (after yielding to all other users).
            if cyc.get("status") not in ("completed", "budget_exhausted") and (
                int(cyc.get("ai_calls_used", 0)) < int(cyc.get("ai_calls_budget", 0))
            ):
                active_queue.append(uid)

    if last_served is not None:
        async with session_factory() as s:
            rr = await s.get(NightshiftSchedulerState, _RR_STATE_KEY)
            if rr is None:
                rr = NightshiftSchedulerState(key=_RR_STATE_KEY, last_user_id=last_served)
                s.add(rr)
            else:
                rr.last_user_id = last_served
                rr.updated_at = utcnow()
            await s.commit()

    return {
        "slices_executed": slices_executed,
        "users_checked": len(rotated),
        "initial_order": rotated,
        "last_served_user_id": last_served,
        "results": results,
    }


async def get_night_report(
    session: AsyncSession,
    user_id: str,
    *,
    night_key: str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Return structured overnight activity report for the latest (or specified) cycle."""
    if night_key:
        cycle = await session.scalar(
            select(NightshiftCycle).where(NightshiftCycle.user_id == user_id, NightshiftCycle.night_key == night_key)
        )
    else:
        cycle = await session.scalar(
            select(NightshiftCycle)
            .where(NightshiftCycle.user_id == user_id)
            .order_by(NightshiftCycle.night_key.desc(), NightshiftCycle.started_at.desc())
        )

    tasks: list[NightshiftTask] = []
    approvals_pending: list[dict[str, Any]] = []
    if cycle is not None:
        tasks = list(
            (
                await session.scalars(
                    select(NightshiftTask)
                    .where(NightshiftTask.cycle_id == cycle.id)
                    .order_by(NightshiftTask.priority.asc(), NightshiftTask.created_at.asc())
                )
            ).all()
        )
        appr_ids = [aid for t in tasks for aid in (t.approvals_created or [])]
        if appr_ids:
            appr_rows = list(
                (
                    await session.scalars(
                        select(ApprovalRequest).where(ApprovalRequest.user_id == user_id, ApprovalRequest.id.in_(appr_ids))
                    )
                ).all()
            )
            approvals_pending = [
                {"id": a.id, "tool_name": a.tool_name, "summary": a.summary, "status": a.status} for a in appr_rows
            ]

    ref = _ref_now(now)
    since = cycle.started_at if cycle is not None else (ref - timedelta(hours=12))
    activity_rows = list(
        (
            await session.scalars(
                select(ActivityEntry)
                .where(ActivityEntry.user_id == user_id, ActivityEntry.created_at >= since)
                .order_by(ActivityEntry.created_at.desc())
                .limit(25)
            )
        ).all()
    )

    pending_questions: list[dict[str, Any]] = []
    try:
        from steer.questions.service import list_questions

        qs = await list_questions(session, user_id, status="pending", limit=10)
        pending_questions = [{"id": q.id, "question": q.question, "priority": q.priority} for q in qs]
    except ImportError:
        pass

    return {
        "cycle": cycle.to_dict() if cycle else None,
        "tasks": [t.to_dict() for t in tasks],
        "approvals": approvals_pending,
        "pending_questions": pending_questions,
        "activity_log": [
            {
                "id": a.id,
                "run_id": a.run_id,
                "kind": a.kind,
                "summary": a.summary,
                "at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in activity_rows
        ],
    }


async def nightshift_briefing_section_provider(
    session: AsyncSession,
    user_id: str,
    now: datetime,
) -> dict[str, Any]:
    """Provide overnight work summary to steer.briefing when a nightshift cycle exists."""
    report = await get_night_report(session, user_id, now=now)
    cyc = report.get("cycle")
    if not cyc:
        return {}
    return {
        "cycle_id": cyc["id"],
        "night_key": cyc["night_key"],
        "status": cyc["status"],
        "tasks_completed": cyc["tasks_completed"],
        "tasks_planned": cyc["tasks_planned"],
        "tasks_waiting": cyc["tasks_waiting"],
        "tasks_failed": cyc["tasks_failed"],
        "ai_calls_used": cyc["ai_calls_used"],
        "ai_calls_budget": cyc["ai_calls_budget"],
        "approvals_count": len(report["approvals"]),
        "pending_questions_count": len(report["pending_questions"]),
        "summary_text": cyc.get("summary_text") or "",
    }
