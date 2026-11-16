"""Business logic for proactive watchers and scheduled threshold notifications."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.notifications.models import Notification
from steer.notifications.service import NotificationDeliveryAdapter, send_notification
from steer.watchers.models import WATCH_KINDS, WATCH_STATUSES, WatchRule


@dataclass(frozen=True)
class WatchTriggerResult:
    """Represents a watcher alert emitted during evaluation."""

    watch: WatchRule
    trigger_type: str  # "lead" or "overdue"
    lead_minutes: int | None
    notification: Notification


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _normalize_kind(kind: str | None) -> str:
    value = (kind or "deadline").strip().lower()
    if value not in WATCH_KINDS:
        allowed = ", ".join(WATCH_KINDS)
        raise ValueError(f"Unsupported watch kind '{kind}'. Expected: {allowed}")
    return value


def _normalize_status(status: str | None) -> str:
    value = (status or "active").strip().lower()
    if value not in WATCH_STATUSES:
        allowed = ", ".join(WATCH_STATUSES)
        raise ValueError(f"Unsupported watch status '{status}'. Expected: {allowed}")
    return value


def _normalize_lead_times(lead_times_minutes: list[int] | None) -> list[int]:
    if lead_times_minutes is None:
        return [1440, 180]
    cleaned = sorted({int(m) for m in lead_times_minutes if int(m) > 0}, reverse=True)
    return cleaned


def _format_lead_label(minutes: int) -> str:
    if minutes % 1440 == 0:
        days = minutes // 1440
        return f"{days} day{'s' if days != 1 else ''}"
    if minutes % 60 == 0:
        hours = minutes // 60
        return f"{hours} hour{'s' if hours != 1 else ''}"
    return f"{minutes} minute{'s' if minutes != 1 else ''}"


async def create_watch(
    session: AsyncSession,
    user_id: str,
    title: str,
    due_at: datetime,
    *,
    kind: str = "deadline",
    description: str | None = None,
    lead_times_minutes: list[int] | None = None,
    priority: str = "high",
    repeat_interval_days: int | None = None,
    source_ref: str | None = None,
    payload: dict[str, Any] | None = None,
) -> WatchRule:
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Watch title cannot be empty.")
    due_utc = _as_utc(due_at)
    assert due_utc is not None
    now = utcnow()
    rule = WatchRule(
        user_id=user_id,
        kind=_normalize_kind(kind),
        title=clean_title,
        description=description.strip() if description else None,
        due_at=due_utc,
        lead_times_minutes=_normalize_lead_times(lead_times_minutes),
        fired_lead_times=[],
        overdue_notified=False,
        priority=priority.strip().lower() or "high",
        repeat_interval_days=repeat_interval_days,
        status="active",
        source_ref=source_ref,
        payload=dict(payload or {}),
        created_at=now,
        updated_at=now,
    )
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return rule


async def get_watch(session: AsyncSession, user_id: str, watch_id: str) -> WatchRule | None:
    stmt = select(WatchRule).where(WatchRule.user_id == user_id, WatchRule.id == watch_id)
    return (await session.execute(stmt)).scalars().first()


async def list_watches(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = None,
    kind: str | None = None,
    limit: int = 100,
) -> list[WatchRule]:
    stmt = select(WatchRule).where(WatchRule.user_id == user_id)
    if status is not None:
        stmt = stmt.where(WatchRule.status == _normalize_status(status))
    if kind is not None:
        stmt = stmt.where(WatchRule.kind == _normalize_kind(kind))
    stmt = stmt.order_by(WatchRule.due_at.asc()).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())


async def update_watch(
    session: AsyncSession,
    user_id: str,
    watch_id: str,
    *,
    title: str | None = None,
    description: str | None = None,
    due_at: datetime | None = None,
    lead_times_minutes: list[int] | None = None,
    priority: str | None = None,
    status: str | None = None,
    payload: dict[str, Any] | None = None,
) -> WatchRule | None:
    rule = await get_watch(session, user_id, watch_id)
    if rule is None:
        return None
    if title is not None:
        clean = title.strip()
        if not clean:
            raise ValueError("Watch title cannot be empty.")
        rule.title = clean
    if description is not None:
        rule.description = description.strip() or None
    if due_at is not None:
        due_utc = _as_utc(due_at)
        assert due_utc is not None
        rule.due_at = due_utc
        rule.fired_lead_times = []
        rule.overdue_notified = False
    if lead_times_minutes is not None:
        rule.lead_times_minutes = _normalize_lead_times(lead_times_minutes)
    if priority is not None:
        rule.priority = priority.strip().lower() or "high"
    if status is not None:
        rule.status = _normalize_status(status)
    if payload is not None:
        rule.payload = dict(payload)
    rule.updated_at = utcnow()
    await session.commit()
    await session.refresh(rule)
    return rule


async def snooze_watch(
    session: AsyncSession,
    user_id: str,
    watch_id: str,
    until: datetime,
) -> WatchRule | None:
    rule = await get_watch(session, user_id, watch_id)
    if rule is None:
        return None
    rule.status = "snoozed"
    rule.snoozed_until = _as_utc(until)
    rule.updated_at = utcnow()
    await session.commit()
    await session.refresh(rule)
    return rule


async def resolve_watch(
    session: AsyncSession,
    user_id: str,
    watch_id: str,
    *,
    advance_recurring: bool = True,
) -> WatchRule | None:
    """Mark a watch resolved, optionally rolling recurring bills/subscriptions forward."""
    rule = await get_watch(session, user_id, watch_id)
    if rule is None:
        return None
    now = utcnow()
    if advance_recurring and rule.repeat_interval_days and rule.repeat_interval_days > 0:
        due_utc = _as_utc(rule.due_at) or now
        rule.due_at = due_utc + timedelta(days=rule.repeat_interval_days)
        rule.fired_lead_times = []
        rule.overdue_notified = False
        rule.status = "active"
        rule.snoozed_until = None
    else:
        rule.status = "resolved"
    rule.updated_at = now
    await session.commit()
    await session.refresh(rule)
    return rule


async def delete_watch(session: AsyncSession, user_id: str, watch_id: str) -> bool:
    stmt = delete(WatchRule).where(WatchRule.user_id == user_id, WatchRule.id == watch_id)
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def list_upcoming_watches(
    session: AsyncSession,
    user_id: str,
    *,
    within_hours: float = 48.0,
    now: datetime | None = None,
) -> list[WatchRule]:
    """Return active watches that are overdue or due within the next within_hours."""
    ref_now = _as_utc(now) or utcnow()
    horizon = ref_now + timedelta(hours=within_hours)
    stmt = (
        select(WatchRule)
        .where(WatchRule.user_id == user_id, WatchRule.status == "active", WatchRule.due_at <= horizon)
        .order_by(WatchRule.due_at.asc())
    )
    return list((await session.execute(stmt)).scalars().all())


async def check_due_watches(
    session: AsyncSession,
    *,
    user_id: str | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    now: datetime | None = None,
) -> list[WatchTriggerResult]:
    """Evaluate active and expired-snooze watches and emit notifications for crossed thresholds."""
    ref_now = _as_utc(now) or utcnow()
    stmt = select(WatchRule).where(WatchRule.status.in_(("active", "snoozed")))
    if user_id is not None:
        stmt = stmt.where(WatchRule.user_id == user_id)
    stmt = stmt.order_by(WatchRule.due_at.asc())
    rules = list((await session.execute(stmt)).scalars().all())

    triggered: list[WatchTriggerResult] = []
    for rule in rules:
        if rule.status == "snoozed":
            snooze_until = _as_utc(rule.snoozed_until)
            if snooze_until is None or snooze_until > ref_now:
                continue
            rule.status = "active"
            rule.snoozed_until = None

        due_utc = _as_utc(rule.due_at)
        assert due_utc is not None

        if ref_now >= due_utc:
            if rule.overdue_notified:
                continue
            rule.overdue_notified = True
            rule.updated_at = ref_now
            await session.commit()
            notif = await send_notification(
                session,
                rule.user_id,
                f"Overdue ({rule.kind.replace('_', ' ')}): {rule.title}",
                rule.description or f"{rule.title} was due at {due_utc.isoformat()}.",
                category="watcher",
                priority="urgent" if rule.priority == "urgent" else "high",
                source_engine="watchers",
                payload={"watch_id": rule.id, "kind": rule.kind, "trigger": "overdue"},
                adapter=adapter,
                now=ref_now,
            )
            triggered.append(WatchTriggerResult(rule, "overdue", None, notif))
            continue

        lead_list = sorted({int(m) for m in (rule.lead_times_minutes or []) if int(m) > 0}, reverse=True)
        already_fired = set(int(m) for m in (rule.fired_lead_times or []))
        crossed = [
            m for m in lead_list if m not in already_fired and ref_now >= (due_utc - timedelta(minutes=m))
        ]
        if not crossed:
            continue

        tightest_lead = min(crossed)
        rule.fired_lead_times = sorted(already_fired | set(crossed), reverse=True)
        rule.updated_at = ref_now
        await session.commit()

        lead_label = _format_lead_label(tightest_lead)
        notif = await send_notification(
            session,
            rule.user_id,
            f"Upcoming ({lead_label}): {rule.title}",
            rule.description or f"{rule.title} ({rule.kind.replace('_', ' ')}) is due in <= {lead_label}.",
            category="watcher",
            priority=rule.priority,
            source_engine="watchers",
            payload={
                "watch_id": rule.id,
                "kind": rule.kind,
                "trigger": "lead",
                "lead_minutes": tightest_lead,
            },
            adapter=adapter,
            now=ref_now,
        )
        triggered.append(WatchTriggerResult(rule, "lead", tightest_lead, notif))

    return triggered
