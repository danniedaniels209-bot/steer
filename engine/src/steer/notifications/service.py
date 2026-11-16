"""Business logic for notification inbox, quiet hours, digests, and delivery adapters."""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import datetime, timedelta, timezone, tzinfo
from typing import Any, Protocol
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.notifications.models import (
    NOTIFICATION_PRIORITIES,
    NOTIFICATION_STATUSES,
    Notification,
    NotificationPrefs,
)

logger = logging.getLogger(__name__)


class NotificationDeliveryAdapter(Protocol):
    """Pluggable outbound notification delivery interface (log now, mobile push later)."""

    name: str

    async def deliver(self, notification: Notification) -> dict[str, Any]:
        ...


class LogDeliveryAdapter:
    """Default delivery adapter recording outbound notifications to Python logs (and memory)."""

    name = "log"

    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []

    async def deliver(self, notification: Notification) -> dict[str, Any]:
        record = {
            "id": notification.id,
            "user_id": notification.user_id,
            "title": notification.title,
            "priority": notification.priority,
            "category": notification.category,
        }
        self.sent.append(record)
        logger.info(
            "NOTIFY user=%s priority=%s category=%s title=%r",
            notification.user_id,
            notification.priority,
            notification.category,
            notification.title,
        )
        return {"adapter": self.name, "ok": True}


_DEFAULT_ADAPTER = LogDeliveryAdapter()


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _resolve_tz(tz_name: str | None) -> tzinfo:
    clean = (tz_name or "UTC").strip()
    if clean.upper() in ("UTC", "ETC/UTC", "Z"):
        return timezone.utc
    try:
        return ZoneInfo(clean)
    except ZoneInfoNotFoundError as exc:
        raise ValueError(f"Unknown timezone '{clean}'") from exc


def _normalize_priority(priority: str | None) -> str:
    value = (priority or "normal").strip().lower()
    if value not in NOTIFICATION_PRIORITIES:
        allowed = ", ".join(NOTIFICATION_PRIORITIES)
        raise ValueError(f"Unsupported notification priority '{priority}'. Expected: {allowed}")
    return value


def is_quiet_time(
    now_utc: datetime,
    *,
    quiet_enabled: bool,
    quiet_start_hour: int,
    quiet_end_hour: int,
    tz_name: str = "UTC",
) -> tuple[bool, datetime | None]:
    """Return (in_quiet_hours, quiet_end_utc_if_quiet)."""
    if not quiet_enabled or quiet_start_hour == quiet_end_hour:
        return False, None

    tz = _resolve_tz(tz_name)
    local_now = _as_utc(now_utc).astimezone(tz)
    hour = local_now.hour

    if quiet_start_hour > quiet_end_hour:
        in_quiet = hour >= quiet_start_hour or hour < quiet_end_hour
        if not in_quiet:
            return False, None
        target_date = local_now.date() if hour < quiet_end_hour else (local_now.date() + timedelta(days=1))
    else:
        in_quiet = quiet_start_hour <= hour < quiet_end_hour
        if not in_quiet:
            return False, None
        target_date = local_now.date()

    local_end = datetime(
        target_date.year,
        target_date.month,
        target_date.day,
        quiet_end_hour,
        0,
        0,
        tzinfo=tz,
    )
    return True, local_end.astimezone(timezone.utc)


async def get_or_create_prefs(session: AsyncSession, user_id: str) -> NotificationPrefs:
    stmt = select(NotificationPrefs).where(NotificationPrefs.user_id == user_id)
    prefs = (await session.execute(stmt)).scalars().first()
    if prefs is None:
        now = utcnow()
        prefs = NotificationPrefs(user_id=user_id, created_at=now, updated_at=now)
        session.add(prefs)
        await session.commit()
        await session.refresh(prefs)
    return prefs


async def update_prefs(
    session: AsyncSession,
    user_id: str,
    *,
    quiet_enabled: bool | None = None,
    quiet_start_hour: int | None = None,
    quiet_end_hour: int | None = None,
    timezone_name: str | None = None,
    digest_non_urgent: bool | None = None,
) -> NotificationPrefs:
    prefs = await get_or_create_prefs(session, user_id)
    if quiet_enabled is not None:
        prefs.quiet_enabled = bool(quiet_enabled)
    if quiet_start_hour is not None:
        if not 0 <= quiet_start_hour <= 23:
            raise ValueError("quiet_start_hour must be between 0 and 23")
        prefs.quiet_start_hour = int(quiet_start_hour)
    if quiet_end_hour is not None:
        if not 0 <= quiet_end_hour <= 23:
            raise ValueError("quiet_end_hour must be between 0 and 23")
        prefs.quiet_end_hour = int(quiet_end_hour)
    if timezone_name is not None:
        _resolve_tz(timezone_name)
        prefs.timezone = timezone_name.strip() or "UTC"
    if digest_non_urgent is not None:
        prefs.digest_non_urgent = bool(digest_non_urgent)
    prefs.updated_at = utcnow()
    await session.commit()
    await session.refresh(prefs)
    return prefs


async def send_notification(
    session: AsyncSession,
    user_id: str,
    title: str,
    body: str,
    *,
    category: str = "general",
    priority: str = "normal",
    source_engine: str | None = None,
    action_url: str | None = None,
    payload: dict[str, Any] | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    now: datetime | None = None,
) -> Notification:
    """Create a notification, holding non-urgent alerts during quiet hours or delivering immediately."""
    clean_title = title.strip()
    clean_body = body.strip()
    if not clean_title or not clean_body:
        raise ValueError("Notification title and body cannot be empty.")
    norm_priority = _normalize_priority(priority)
    ref_now = _as_utc(now) or utcnow()

    prefs = await get_or_create_prefs(session, user_id)
    quiet, quiet_end_utc = is_quiet_time(
        ref_now,
        quiet_enabled=prefs.quiet_enabled,
        quiet_start_hour=prefs.quiet_start_hour,
        quiet_end_hour=prefs.quiet_end_hour,
        tz_name=prefs.timezone,
    )

    should_hold = quiet and norm_priority != "urgent"
    notif = Notification(
        user_id=user_id,
        title=clean_title,
        body=clean_body,
        category=category.strip().lower() or "general",
        priority=norm_priority,
        status="held" if should_hold else "delivered",
        source_engine=source_engine,
        action_url=action_url,
        payload=dict(payload or {}),
        is_read=False,
        deliver_after=quiet_end_utc if should_hold else None,
        delivered_at=None if should_hold else ref_now,
        created_at=ref_now,
        updated_at=ref_now,
    )
    session.add(notif)
    await session.commit()
    await session.refresh(notif)

    if not should_hold:
        active_adapter = adapter or _DEFAULT_ADAPTER
        await active_adapter.deliver(notif)

    return notif


async def list_notifications(
    session: AsyncSession,
    user_id: str,
    *,
    unread_only: bool = False,
    status: str | None = None,
    category: str | None = None,
    include_digested: bool = False,
    limit: int = 50,
    offset: int = 0,
) -> list[Notification]:
    stmt = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    if status is not None:
        clean_status = status.strip().lower()
        if clean_status not in NOTIFICATION_STATUSES:
            raise ValueError(f"Unsupported notification status '{status}'")
        stmt = stmt.where(Notification.status == clean_status)
    elif not include_digested:
        stmt = stmt.where(Notification.status != "digested")
    if category is not None:
        stmt = stmt.where(Notification.category == category.strip().lower())

    stmt = stmt.order_by(Notification.created_at.desc()).offset(max(0, offset)).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())


async def mark_read(
    session: AsyncSession,
    user_id: str,
    notification_id: str,
    *,
    is_read: bool = True,
) -> Notification | None:
    stmt = select(Notification).where(Notification.user_id == user_id, Notification.id == notification_id)
    notif = (await session.execute(stmt)).scalars().first()
    if notif is None:
        return None
    now = utcnow()
    notif.is_read = bool(is_read)
    notif.read_at = now if is_read else None
    notif.updated_at = now
    await session.commit()
    await session.refresh(notif)
    return notif


async def mark_all_read(session: AsyncSession, user_id: str) -> int:
    now = utcnow()
    stmt = (
        update(Notification)
        .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        .values(is_read=True, read_at=now, updated_at=now)
    )
    res = await session.execute(stmt)
    await session.commit()
    return int(res.rowcount or 0)


async def flush_held_notifications(
    session: AsyncSession,
    *,
    user_id: str | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    now: datetime | None = None,
) -> list[Notification]:
    """Deliver held quiet-hour notifications that have passed deliver_after, grouping into digests when enabled."""
    ref_now = _as_utc(now) or utcnow()
    stmt = select(Notification).where(Notification.status == "held")
    if user_id is not None:
        stmt = stmt.where(Notification.user_id == user_id)
    stmt = stmt.order_by(Notification.created_at.asc())
    held_all = list((await session.execute(stmt)).scalars().all())

    due_by_user: dict[str, list[Notification]] = defaultdict(list)
    for item in held_all:
        deliver_after = _as_utc(item.deliver_after)
        if deliver_after is None or deliver_after <= ref_now:
            due_by_user[item.user_id].append(item)

    if not due_by_user:
        return []

    active_adapter = adapter or _DEFAULT_ADAPTER
    delivered: list[Notification] = []

    for uid, items in due_by_user.items():
        prefs = await get_or_create_prefs(session, uid)
        if prefs.digest_non_urgent and len(items) > 1:
            lines = [f"- [{it.priority.upper()}] {it.title}: {it.body}" for it in items]
            digest = Notification(
                user_id=uid,
                title=f"Overnight Digest ({len(items)} updates)",
                body="\n".join(lines),
                category="digest",
                priority="high" if any(it.priority == "high" for it in items) else "normal",
                status="delivered",
                source_engine="notifications",
                payload={"item_ids": [it.id for it in items], "count": len(items)},
                is_read=False,
                delivered_at=ref_now,
                created_at=ref_now,
                updated_at=ref_now,
            )
            session.add(digest)
            await session.flush()
            for it in items:
                it.status = "digested"
                it.digest_id = digest.id
                it.delivered_at = ref_now
                it.updated_at = ref_now
            delivered.append(digest)
        else:
            for it in items:
                it.status = "delivered"
                it.delivered_at = ref_now
                it.updated_at = ref_now
                delivered.append(it)

    await session.commit()
    for d in delivered:
        await session.refresh(d)
        await active_adapter.deliver(d)

    return delivered
