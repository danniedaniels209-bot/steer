"""Habits service: daily/weekly routines, deterministic streaks, notification check-ins, and briefing stats."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.notifications.service import NotificationDeliveryAdapter, send_notification

from .models import Habit, HabitLog


def _as_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _period_key(cadence: str, dt: datetime) -> str:
    d = _as_utc(dt).date()
    if cadence == "weekly":
        iso_year, iso_week, _ = d.isocalendar()
        return f"{iso_year}-W{iso_week:02d}"
    return d.isoformat()


def _step_period_start(cadence: str, d: date, delta_periods: int) -> date:
    if cadence == "weekly":
        return d + timedelta(weeks=delta_periods)
    return d + timedelta(days=delta_periods)


def _compute_streaks(
    cadence: str,
    target_per_period: int,
    period_counts: dict[str, int],
    *,
    now: datetime,
) -> tuple[int, int]:
    """Compute (current_streak, longest_streak) deterministically from period counts."""
    qualified = {k for k, cnt in period_counts.items() if cnt >= target_per_period}
    if not qualified:
        return 0, 0

    now_utc = _as_utc(now)
    today = now_utc.date()
    curr_key = _period_key(cadence, now_utc)
    prev_dt = _as_utc(datetime.combine(_step_period_start(cadence, today, -1), datetime.min.time(), tzinfo=timezone.utc))
    prev_key = _period_key(cadence, prev_dt)

    # Active streak continues if current period OR immediately preceding period meets target
    anchor_date: date | None = None
    if curr_key in qualified:
        anchor_date = today
    elif prev_key in qualified:
        anchor_date = _step_period_start(cadence, today, -1)

    current_streak = 0
    if anchor_date is not None:
        probe = anchor_date
        seen_keys: set[str] = set()
        while True:
            key = _period_key(cadence, datetime.combine(probe, datetime.min.time(), tzinfo=timezone.utc))
            if key in seen_keys:
                break
            seen_keys.add(key)
            if key not in qualified:
                break
            current_streak += 1
            probe = _step_period_start(cadence, probe, -1)

    # Longest streak across entire qualified history
    def _period_ordinal(pk: str) -> int:
        if cadence == "weekly":
            yr_s, wk_s = pk.split("-W", 1)
            # Monday of that ISO week -> continuous day ordinal // 7
            monday = date.fromisocalendar(int(yr_s), int(wk_s), 1)
            return monday.toordinal() // 7
        return date.fromisoformat(pk).toordinal()

    ordinals = sorted({_period_ordinal(pk) for pk in qualified})
    longest = 0
    run = 0
    prev_ord: int | None = None
    for ord_val in ordinals:
        if prev_ord is not None and ord_val == prev_ord + 1:
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        prev_ord = ord_val

    return current_streak, max(longest, current_streak)


async def _refresh_habit_streaks(
    session: AsyncSession,
    habit: Habit,
    *,
    now: datetime | None = None,
) -> dict[str, int]:
    logs = list(
        (
            await session.scalars(
                select(HabitLog)
                .where(HabitLog.user_id == habit.user_id, HabitLog.habit_id == habit.id)
                .order_by(HabitLog.completed_at.asc())
            )
        ).all()
    )
    counts: dict[str, int] = {}
    latest_dt: datetime | None = None
    for lg in logs:
        counts[lg.period_key] = counts.get(lg.period_key, 0) + 1
        dt = _as_utc(lg.completed_at)
        if latest_dt is None or dt > latest_dt:
            latest_dt = dt

    ref_now = _as_utc(now)
    curr_streak, longest_streak = _compute_streaks(
        habit.cadence,
        max(1, int(habit.target_per_period)),
        counts,
        now=ref_now,
    )
    habit.current_streak = curr_streak
    habit.longest_streak = max(habit.longest_streak or 0, longest_streak)
    habit.total_completions = len(logs)
    habit.last_completed_at = latest_dt
    habit.updated_at = datetime.now(timezone.utc)
    await session.flush()
    return counts


async def create_habit(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    cadence: str = "daily",
    target_per_period: int = 1,
    reminder_hour: int | None = 9,
    description: str | None = None,
) -> Habit:
    clean = title.strip()
    if not clean:
        raise ValueError("Habit title cannot be empty")
    cad = cadence.strip().lower()
    if cad not in ("daily", "weekly"):
        raise ValueError("cadence must be 'daily' or 'weekly'")
    if target_per_period < 1:
        raise ValueError("target_per_period must be >= 1")
    h = Habit(
        user_id=user_id,
        title=clean,
        description=description.strip() if description else None,
        cadence=cad,
        target_per_period=int(target_per_period),
        reminder_hour=reminder_hour,
    )
    session.add(h)
    await session.flush()
    return h


async def list_habits(
    session: AsyncSession,
    user_id: str,
    *,
    active_only: bool = True,
) -> list[Habit]:
    qy = select(Habit).where(Habit.user_id == user_id)
    if active_only:
        qy = qy.where(Habit.active.is_(True))
    return list((await session.scalars(qy.order_by(Habit.created_at.asc()))).all())


async def resolve_habit(
    session: AsyncSession,
    user_id: str,
    habit_id_or_title: str,
) -> Habit | None:
    h = await session.get(Habit, habit_id_or_title)
    if h is not None and h.user_id == user_id:
        return h
    rows = await list_habits(session, user_id, active_only=False)
    key = habit_id_or_title.strip().lower()
    return next((r for r in rows if r.title.lower() == key), None)


async def log_completion(
    session: AsyncSession,
    user_id: str,
    habit_id_or_title: str,
    *,
    notes: str | None = None,
    completed_at: datetime | str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    habit = await resolve_habit(session, user_id, habit_id_or_title)
    if habit is None:
        raise ValueError(f"Habit '{habit_id_or_title}' not found")

    if isinstance(completed_at, str):
        dt = datetime.fromisoformat(completed_at.strip().replace("Z", "+00:00"))
        dt = _as_utc(dt)
    else:
        dt = _as_utc(completed_at)

    pk = _period_key(habit.cadence, dt)
    lg = HabitLog(
        user_id=user_id,
        habit_id=habit.id,
        period_key=pk,
        completed_at=dt,
        notes=notes.strip() if notes else None,
    )
    session.add(lg)
    await session.flush()

    ref_now = _as_utc(now) if now is not None else max(_as_utc(None), dt)
    counts = await _refresh_habit_streaks(session, habit, now=ref_now)
    curr_key = _period_key(habit.cadence, ref_now)
    return {
        "habit": habit.to_dict(),
        "log": lg.to_dict(),
        "completed_in_current_period": counts.get(curr_key, 0),
    }


async def get_habit_stats(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    ref_now = _as_utc(now)
    habits = await list_habits(session, user_id, active_only=True)
    items: list[dict[str, Any]] = []
    completed_this_period = 0
    pending_this_period = 0
    best_current = 0
    best_longest = 0

    for h in habits:
        counts = await _refresh_habit_streaks(session, h, now=ref_now)
        curr_pk = _period_key(h.cadence, ref_now)
        done_cnt = counts.get(curr_pk, 0)
        is_done = done_cnt >= h.target_per_period
        if is_done:
            completed_this_period += 1
        else:
            pending_this_period += 1
        best_current = max(best_current, h.current_streak or 0)
        best_longest = max(best_longest, h.longest_streak or 0)
        items.append(
            {
                **h.to_dict(),
                "period_key": curr_pk,
                "period_progress": done_cnt,
                "completed_for_period": is_done,
            }
        )

    return {
        "total_active": len(habits),
        "completed_this_period": completed_this_period,
        "pending_this_period": pending_this_period,
        "best_current_streak": best_current,
        "best_longest_streak": best_longest,
        "habits": items,
    }


async def send_habit_checkins(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    respect_hour: bool = False,
) -> list[dict[str, Any]]:
    ref_now = _as_utc(now)
    stats = await get_habit_stats(session, user_id, now=ref_now)
    sent: list[dict[str, Any]] = []
    for h_info in stats["habits"]:
        if h_info["completed_for_period"]:
            continue
        rem_hr = h_info.get("reminder_hour")
        if respect_hour and rem_hr is not None and ref_now.hour < int(rem_hr):
            continue
        remaining = max(1, int(h_info["target_per_period"]) - int(h_info["period_progress"]))
        notif = await send_notification(
            session,
            user_id,
            title=f"Habit check-in: {h_info['title']}",
            body=(
                f"{remaining} {h_info['cadence']} completion(s) remaining "
                f"(current streak: {h_info['current_streak']})."
            ),
            category="habit",
            priority="normal",
            source_engine="habits",
            payload={
                "habit_id": h_info["id"],
                "period_key": h_info["period_key"],
                "current_streak": h_info["current_streak"],
            },
            adapter=adapter,
            now=ref_now,
        )
        sent.append({"id": notif.id, "title": notif.title, "body": notif.body, "habit_id": h_info["id"]})
    await session.flush()
    return sent
