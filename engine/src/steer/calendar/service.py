"""Unified calendar business logic: local CRUD, cron/RRULE recurrence, free/busy, conflicts, leave-now, external sync."""

from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone, tzinfo
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from croniter import croniter
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.calendar.adapters import ExternalCalendarAdapter
from steer.calendar.credentials import (
    has_plaintext_tokens,
    migrate_and_open_tokens,
    runtime_account_view,
    seal_calendar_token,
)
from steer.calendar.models import (
    CALENDAR_PROVIDERS,
    EVENT_STATUSES,
    CalendarEvent,
    ExternalCalendarAccount,
)
from steer.db import new_id, utcnow
from steer.notifications.service import NotificationDeliveryAdapter, send_notification

_WEEKDAY_MAP = {
    "MO": 0,
    "TU": 1,
    "WE": 2,
    "TH": 3,
    "FR": 4,
    "SA": 5,
    "SU": 6,
}


@dataclass(frozen=True)
class CalendarOccurrence:
    """Single materialized occurrence (one-off or expanded from recurrence_rule)."""

    event: CalendarEvent
    starts_at: datetime
    ends_at: datetime


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def resolve_timezone(tz_name: str | None) -> tzinfo:
    clean = (tz_name or "UTC").strip()
    if clean.upper() in ("UTC", "ETC/UTC", "Z"):
        return timezone.utc
    try:
        return ZoneInfo(clean)
    except ZoneInfoNotFoundError as exc:
        raise ValueError(f"Unknown timezone '{clean}'") from exc


def _parse_rrule(rule_text: str) -> dict[str, Any]:
    raw = rule_text.strip()
    if raw.upper().startswith("RRULE:"):
        raw = raw[6:]
    parts: dict[str, str] = {}
    for chunk in raw.split(";"):
        chunk = chunk.strip()
        if not chunk:
            continue
        if "=" not in chunk:
            raise ValueError(f"Invalid RRULE segment: '{chunk}'")
        k, v = chunk.split("=", 1)
        parts[k.strip().upper()] = v.strip().upper()

    freq = parts.get("FREQ")
    if freq not in ("DAILY", "WEEKLY", "MONTHLY", "YEARLY"):
        raise ValueError(f"Unsupported RRULE FREQ '{freq}'. Expected DAILY, WEEKLY, MONTHLY, or YEARLY.")

    interval = int(parts["INTERVAL"]) if "INTERVAL" in parts else 1
    if interval < 1:
        raise ValueError("RRULE INTERVAL must be >= 1.")

    count = int(parts["COUNT"]) if "COUNT" in parts else None
    if count is not None and count < 1:
        raise ValueError("RRULE COUNT must be >= 1.")

    until: datetime | None = None
    if "UNTIL" in parts:
        u_raw = parts["UNTIL"]
        if len(u_raw) == 8 and u_raw.isdigit():
            until = datetime.strptime(u_raw, "%Y%m%d").replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
        elif u_raw.endswith("Z") and len(u_raw) == 16 and "T" in u_raw:
            until = datetime.strptime(u_raw, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
        else:
            until = _as_utc(datetime.fromisoformat(u_raw.replace("Z", "+00:00")))

    byday: list[int] | None = None
    if "BYDAY" in parts:
        byday = []
        for token in parts["BYDAY"].split(","):
            code = token.strip()[-2:]
            if code not in _WEEKDAY_MAP:
                raise ValueError(f"Unsupported RRULE BYDAY code '{token}'")
            if _WEEKDAY_MAP[code] not in byday:
                byday.append(_WEEKDAY_MAP[code])
        byday.sort()

    return {"freq": freq, "interval": interval, "count": count, "until": until, "byday": byday}


def validate_recurrence_rule(recurrence_rule: str | None) -> str | None:
    if recurrence_rule is None:
        return None
    clean = recurrence_rule.strip()
    if not clean:
        return None
    upper = clean.upper()
    if upper.startswith("RRULE:") or "FREQ=" in upper:
        _parse_rrule(clean)
        return clean
    cron_body = clean[5:].strip() if clean.lower().startswith("cron:") else clean
    if not croniter.is_valid(cron_body):
        raise ValueError(f"Invalid recurrence rule '{recurrence_rule}'. Provide valid RRULE or 5-field cron.")
    return clean


def _add_months_local(dt: datetime, months: int) -> datetime:
    total_months = (dt.year * 12 + (dt.month - 1)) + months
    year, month0 = divmod(total_months, 12)
    month = month0 + 1
    day = min(dt.day, calendar.monthrange(year, month)[1])
    return dt.replace(year=year, month=month, day=day)


def expand_event_occurrences(
    event: CalendarEvent,
    window_start: datetime,
    window_end: datetime,
    *,
    max_occurrences: int = 366,
) -> list[CalendarOccurrence]:
    """Expand a CalendarEvent into concrete UTC occurrences intersecting [window_start, window_end)."""
    w_start = _as_utc(window_start)
    w_end = _as_utc(window_end)
    e_start = _as_utc(event.starts_at)
    e_end = _as_utc(event.ends_at)
    assert w_start and w_end and e_start and e_end

    duration = max(timedelta(minutes=1), e_end - e_start)
    rule = (event.recurrence_rule or "").strip()

    if not rule:
        if e_start < w_end and e_end > w_start:
            return [CalendarOccurrence(event=event, starts_at=e_start, ends_at=e_end)]
        return []

    tz = resolve_timezone(event.timezone)
    results: list[CalendarOccurrence] = []

    if rule.upper().startswith("RRULE:") or "FREQ=" in rule.upper():
        spec = _parse_rrule(rule)
        freq: str = spec["freq"]
        interval: int = spec["interval"]
        count: int | None = spec["count"]
        until: datetime | None = spec["until"]
        byday: list[int] | None = spec["byday"]

        start_local = e_start.astimezone(tz)
        emitted = 0
        target_start_utc = w_start - duration

        if freq == "WEEKLY" and byday:
            # Step week by week from the week containing start_local
            week_anchor = (start_local - timedelta(days=start_local.weekday())).replace(tzinfo=tz)
            steps = 0
            if target_start_utc > e_start:
                week0_emitted = 0
                for wd in byday:
                    c_date = (week_anchor + timedelta(days=wd)).date()
                    c_local = datetime(
                        c_date.year,
                        c_date.month,
                        c_date.day,
                        start_local.hour,
                        start_local.minute,
                        start_local.second,
                        tzinfo=tz,
                    )
                    if c_local.astimezone(timezone.utc) >= e_start:
                        week0_emitted += 1
                approx_weeks = int((target_start_utc - week_anchor.astimezone(timezone.utc)).total_seconds() // (7 * 86400))
                skip_steps = max(0, (approx_weeks - 1) // interval)
                if skip_steps > 0:
                    steps = skip_steps
                    emitted = week0_emitted + (skip_steps - 1) * len(byday)
                    if count is not None and emitted >= count:
                        return results
            max_window_steps = max(max_occurrences * 8, 2000)
            for _ in range(max_window_steps):
                cur_week_start = week_anchor + timedelta(weeks=steps * interval)
                for wd in byday:
                    cand_date = (cur_week_start + timedelta(days=wd)).date()
                    cand_local = datetime(
                        cand_date.year,
                        cand_date.month,
                        cand_date.day,
                        start_local.hour,
                        start_local.minute,
                        start_local.second,
                        tzinfo=tz,
                    )
                    cand_utc = cand_local.astimezone(timezone.utc)
                    if cand_utc < e_start:
                        continue
                    if until is not None and cand_utc > until:
                        return results
                    if cand_utc >= w_end:
                        return results
                    occ_end = cand_utc + duration
                    if occ_end > w_start:
                        results.append(CalendarOccurrence(event=event, starts_at=cand_utc, ends_at=occ_end))
                    emitted += 1
                    if (count is not None and emitted >= count) or len(results) >= max_occurrences:
                        return results
                steps += 1
            return results

        step = 0
        if target_start_utc > e_start:
            if freq == "DAILY":
                approx_days = int((target_start_utc - e_start).total_seconds() // 86400)
                step = max(0, (approx_days - 2) // interval)
            elif freq == "WEEKLY":
                approx_weeks = int((target_start_utc - e_start).total_seconds() // (7 * 86400))
                step = max(0, (approx_weeks - 2) // interval)
            else:
                target_local = target_start_utc.astimezone(tz)
                months_diff = (target_local.year - start_local.year) * 12 + (target_local.month - start_local.month)
                stride = interval if freq == "MONTHLY" else 12 * interval
                step = max(0, (months_diff - 2) // stride)
            emitted = step
            if count is not None and emitted >= count:
                return results

        max_window_steps = max(max_occurrences * 4, 2000)
        for _ in range(max_window_steps):
            if freq == "DAILY":
                cand_date = start_local.date() + timedelta(days=step * interval)
                cand_local = datetime(
                    cand_date.year,
                    cand_date.month,
                    cand_date.day,
                    start_local.hour,
                    start_local.minute,
                    start_local.second,
                    tzinfo=tz,
                )
            elif freq == "WEEKLY":
                cand_date = start_local.date() + timedelta(weeks=step * interval)
                cand_local = datetime(
                    cand_date.year,
                    cand_date.month,
                    cand_date.day,
                    start_local.hour,
                    start_local.minute,
                    start_local.second,
                    tzinfo=tz,
                )
            elif freq == "MONTHLY":
                cand_local = _add_months_local(start_local, step * interval)
            else:  # YEARLY
                cand_local = _add_months_local(start_local, step * 12 * interval)

            cand_utc = cand_local.astimezone(timezone.utc)
            if until is not None and cand_utc > until:
                break
            if cand_utc >= w_end:
                break
            occ_end = cand_utc + duration
            if occ_end > w_start:
                results.append(CalendarOccurrence(event=event, starts_at=cand_utc, ends_at=occ_end))
            emitted += 1
            if (count is not None and emitted >= count) or len(results) >= max_occurrences:
                break
            step += 1
        return results

    # Cron recurrence expression evaluated in event timezone
    cron_body = rule[5:].strip() if rule.lower().startswith("cron:") else rule
    anchor_utc = max(e_start, w_start - duration) - timedelta(seconds=1)
    anchor_local = anchor_utc.astimezone(tz)
    it = croniter(cron_body, anchor_local)

    for _ in range(max_occurrences):
        nxt_local = it.get_next(datetime)
        if nxt_local.tzinfo is None:
            nxt_local = nxt_local.replace(tzinfo=tz)
        nxt_utc = nxt_local.astimezone(timezone.utc)
        if nxt_utc < e_start:
            continue
        if nxt_utc >= w_end:
            break
        occ_end = nxt_utc + duration
        if occ_end > w_start:
            results.append(CalendarOccurrence(event=event, starts_at=nxt_utc, ends_at=occ_end))
    return results


async def create_event(
    session: AsyncSession,
    user_id: str,
    title: str,
    starts_at: datetime,
    ends_at: datetime,
    *,
    calendar_id: str = "local",
    provider: str = "local",
    external_event_id: str | None = None,
    description: str | None = None,
    location: str | None = None,
    all_day: bool = False,
    timezone_name: str = "UTC",
    recurrence_rule: str | None = None,
    leave_now_minutes: int = 15,
    status: str = "confirmed",
    busy: bool = True,
    extra: dict[str, Any] | None = None,
) -> CalendarEvent:
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Event title cannot be empty.")
    norm_prov = provider.strip().lower()
    if norm_prov not in CALENDAR_PROVIDERS:
        raise ValueError(f"Unsupported provider '{provider}'.")
    norm_status = status.strip().lower()
    if norm_status not in EVENT_STATUSES:
        raise ValueError(f"Unsupported status '{status}'.")
    resolve_timezone(timezone_name)
    valid_rule = validate_recurrence_rule(recurrence_rule)

    start_utc = _as_utc(starts_at)
    end_utc = _as_utc(ends_at)
    assert start_utc and end_utc
    if end_utc <= start_utc:
        raise ValueError("ends_at must be strictly after starts_at.")

    now = utcnow()
    event = CalendarEvent(
        user_id=user_id,
        calendar_id=calendar_id.strip() or "local",
        provider=norm_prov,
        external_event_id=external_event_id,
        title=clean_title,
        description=description.strip() if description else None,
        location=location.strip() if location else None,
        starts_at=start_utc,
        ends_at=end_utc,
        all_day=bool(all_day),
        timezone=timezone_name.strip() or "UTC",
        recurrence_rule=valid_rule,
        leave_now_minutes=max(0, int(leave_now_minutes)),
        status=norm_status,
        busy=bool(busy),
        extra=dict(extra or {}),
        created_at=now,
        updated_at=now,
    )
    session.add(event)
    await session.commit()
    await session.refresh(event)
    return event


async def get_event(session: AsyncSession, user_id: str, event_id: str) -> CalendarEvent | None:
    stmt = select(CalendarEvent).where(CalendarEvent.user_id == user_id, CalendarEvent.id == event_id)
    return (await session.execute(stmt)).scalars().first()


async def list_events(
    session: AsyncSession,
    user_id: str,
    *,
    provider: str | None = None,
    include_cancelled: bool = False,
    limit: int = 200,
) -> list[CalendarEvent]:
    stmt = select(CalendarEvent).where(CalendarEvent.user_id == user_id)
    if provider is not None:
        stmt = stmt.where(CalendarEvent.provider == provider.strip().lower())
    if not include_cancelled:
        stmt = stmt.where(CalendarEvent.status != "cancelled")
    stmt = stmt.order_by(CalendarEvent.starts_at.asc()).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())


async def list_occurrences(
    session: AsyncSession,
    user_id: str,
    window_start: datetime,
    window_end: datetime,
    *,
    provider: str | None = None,
    include_cancelled: bool = False,
) -> list[CalendarOccurrence]:
    w_start = _as_utc(window_start)
    w_end = _as_utc(window_end)
    assert w_start and w_end
    if w_end <= w_start:
        raise ValueError("window_end must be after window_start.")

    events = await list_events(
        session, user_id, provider=provider, include_cancelled=include_cancelled, limit=500
    )
    occs: list[CalendarOccurrence] = []
    for ev in events:
        occs.extend(expand_event_occurrences(ev, w_start, w_end))
    occs.sort(key=lambda o: (o.starts_at, o.ends_at))
    return occs


async def update_event(
    session: AsyncSession,
    user_id: str,
    event_id: str,
    *,
    title: str | None = None,
    description: str | None = None,
    location: str | None = None,
    starts_at: datetime | None = None,
    ends_at: datetime | None = None,
    timezone_name: str | None = None,
    recurrence_rule: str | None = None,
    leave_now_minutes: int | None = None,
    status: str | None = None,
    busy: bool | None = None,
) -> CalendarEvent | None:
    event = await get_event(session, user_id, event_id)
    if event is None:
        return None

    if title is not None:
        clean = title.strip()
        if not clean:
            raise ValueError("Event title cannot be empty.")
        event.title = clean
    if description is not None:
        event.description = description.strip() or None
    if location is not None:
        event.location = location.strip() or None
    if timezone_name is not None:
        resolve_timezone(timezone_name)
        event.timezone = timezone_name.strip() or "UTC"
    if recurrence_rule is not None:
        event.recurrence_rule = validate_recurrence_rule(recurrence_rule)
    if starts_at is not None:
        event.starts_at = _as_utc(starts_at) or event.starts_at
    if ends_at is not None:
        event.ends_at = _as_utc(ends_at) or event.ends_at
    if _as_utc(event.ends_at) <= _as_utc(event.starts_at):
        raise ValueError("ends_at must be strictly after starts_at.")
    if leave_now_minutes is not None:
        event.leave_now_minutes = max(0, int(leave_now_minutes))
    if status is not None:
        norm_status = status.strip().lower()
        if norm_status not in EVENT_STATUSES:
            raise ValueError(f"Unsupported status '{status}'.")
        event.status = norm_status
    if busy is not None:
        event.busy = bool(busy)

    event.updated_at = utcnow()
    await session.commit()
    await session.refresh(event)
    return event


async def delete_event(session: AsyncSession, user_id: str, event_id: str) -> bool:
    stmt = delete(CalendarEvent).where(CalendarEvent.user_id == user_id, CalendarEvent.id == event_id)
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def detect_conflicts(
    session: AsyncSession,
    user_id: str,
    starts_at: datetime,
    ends_at: datetime,
    *,
    exclude_event_id: str | None = None,
) -> list[CalendarOccurrence]:
    """Return busy occurrences overlapping [starts_at, ends_at)."""
    w_start = _as_utc(starts_at)
    w_end = _as_utc(ends_at)
    assert w_start and w_end
    occs = await list_occurrences(session, user_id, w_start, w_end, include_cancelled=False)
    return [
        o
        for o in occs
        if o.event.busy and (exclude_event_id is None or o.event.id != exclude_event_id)
    ]


async def find_free_slots(
    session: AsyncSession,
    user_id: str,
    window_start: datetime,
    window_end: datetime,
    *,
    min_duration_minutes: int = 30,
) -> list[dict[str, Any]]:
    """Return merged open time slots within [window_start, window_end) of at least min_duration_minutes."""
    w_start = _as_utc(window_start)
    w_end = _as_utc(window_end)
    assert w_start and w_end
    if w_end <= w_start:
        raise ValueError("window_end must be after window_start.")
    min_delta = timedelta(minutes=max(1, int(min_duration_minutes)))

    occs = await list_occurrences(session, user_id, w_start, w_end, include_cancelled=False)
    busy_intervals = sorted(
        [(max(w_start, o.starts_at), min(w_end, o.ends_at)) for o in occs if o.event.busy and o.ends_at > o.starts_at],
        key=lambda pair: pair[0],
    )

    merged: list[list[datetime]] = []
    for s_dt, e_dt in busy_intervals:
        if s_dt >= e_dt:
            continue
        if not merged or s_dt > merged[-1][1]:
            merged.append([s_dt, e_dt])
        else:
            merged[-1][1] = max(merged[-1][1], e_dt)

    free_slots: list[dict[str, Any]] = []
    cursor = w_start
    for b_start, b_end in merged:
        if b_start - cursor >= min_delta:
            free_slots.append(
                {
                    "starts_at": cursor.isoformat(),
                    "ends_at": b_start.isoformat(),
                    "duration_minutes": int((b_start - cursor).total_seconds() // 60),
                }
            )
        cursor = max(cursor, b_end)

    if w_end - cursor >= min_delta:
        free_slots.append(
            {
                "starts_at": cursor.isoformat(),
                "ends_at": w_end.isoformat(),
                "duration_minutes": int((w_end - cursor).total_seconds() // 60),
            }
        )
    return free_slots


async def upsert_calendar_account(
    session: AsyncSession,
    user_id: str,
    provider: str,
    access_token: str,
    *,
    refresh_token: str | None = None,
    account_email: str | None = None,
    calendar_id: str = "primary",
    token_expires_at: datetime | None = None,
    secret_key: str | None = None,
) -> ExternalCalendarAccount:
    clean_prov = provider.strip().lower()
    if clean_prov not in ("google", "microsoft"):
        raise ValueError("External calendar provider must be 'google' or 'microsoft'.")
    clean_access = access_token.strip()
    if not clean_access:
        raise ValueError("access_token cannot be empty.")

    clean_cal = calendar_id.strip() or "primary"
    stmt = select(ExternalCalendarAccount).where(
        ExternalCalendarAccount.user_id == user_id,
        ExternalCalendarAccount.provider == clean_prov,
        ExternalCalendarAccount.calendar_id == clean_cal,
    )
    existing = (await session.execute(stmt)).scalars().first()
    now = utcnow()
    if existing is not None:
        enc_access = seal_calendar_token(
            clean_access,
            user_id=user_id,
            account_id=existing.id,
            field="access_token",
            secret_key=secret_key,
        )
        enc_refresh = existing.refresh_token
        if refresh_token is not None:
            clean_refresh = refresh_token.strip()
            enc_refresh = (
                seal_calendar_token(
                    clean_refresh,
                    user_id=user_id,
                    account_id=existing.id,
                    field="refresh_token",
                    secret_key=secret_key,
                )
                if clean_refresh
                else None
            )
        elif existing.refresh_token and has_plaintext_tokens(existing):
            enc_refresh = seal_calendar_token(
                existing.refresh_token,
                user_id=user_id,
                account_id=existing.id,
                field="refresh_token",
                secret_key=secret_key,
            )

        existing.access_token = enc_access
        existing.refresh_token = enc_refresh
        if account_email is not None:
            existing.account_email = account_email.strip() or None
        existing.token_expires_at = _as_utc(token_expires_at)
        existing.updated_at = now
        await session.commit()
        await session.refresh(existing)
        return existing

    account_id = new_id()
    enc_access = seal_calendar_token(
        clean_access,
        user_id=user_id,
        account_id=account_id,
        field="access_token",
        secret_key=secret_key,
    )
    enc_refresh: str | None = None
    if refresh_token is not None and refresh_token.strip():
        enc_refresh = seal_calendar_token(
            refresh_token.strip(),
            user_id=user_id,
            account_id=account_id,
            field="refresh_token",
            secret_key=secret_key,
        )

    acct = ExternalCalendarAccount(
        id=account_id,
        user_id=user_id,
        provider=clean_prov,
        account_email=account_email.strip() if account_email else None,
        access_token=enc_access,
        refresh_token=enc_refresh,
        token_expires_at=_as_utc(token_expires_at),
        calendar_id=clean_cal,
        created_at=now,
        updated_at=now,
    )
    session.add(acct)
    await session.commit()
    await session.refresh(acct)
    return acct


async def _migrate_if_plaintext(
    session: AsyncSession,
    accounts: list[ExternalCalendarAccount],
    *,
    secret_key: str | None = None,
) -> None:
    changed = False
    for acct in accounts:
        if has_plaintext_tokens(acct):
            _, _, mutated = migrate_and_open_tokens(acct, secret_key=secret_key)
            if mutated:
                changed = True
    if changed:
        await session.commit()
        for acct in accounts:
            await session.refresh(acct)


async def get_calendar_account(
    session: AsyncSession,
    user_id: str,
    account_id: str,
    *,
    secret_key: str | None = None,
) -> ExternalCalendarAccount | None:
    stmt = select(ExternalCalendarAccount).where(
        ExternalCalendarAccount.user_id == user_id,
        ExternalCalendarAccount.id == account_id,
    )
    acct = (await session.execute(stmt)).scalars().first()
    if acct is not None:
        await _migrate_if_plaintext(session, [acct], secret_key=secret_key)
    return acct


async def list_calendar_accounts(
    session: AsyncSession,
    user_id: str,
    *,
    secret_key: str | None = None,
) -> list[ExternalCalendarAccount]:
    stmt = select(ExternalCalendarAccount).where(ExternalCalendarAccount.user_id == user_id)
    accts = list((await session.execute(stmt)).scalars().all())
    await _migrate_if_plaintext(session, accts, secret_key=secret_key)
    return accts


async def delete_calendar_account(session: AsyncSession, user_id: str, account_id: str) -> bool:
    stmt = delete(ExternalCalendarAccount).where(
        ExternalCalendarAccount.user_id == user_id,
        ExternalCalendarAccount.id == account_id,
    )
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def sync_external_calendar(
    session: AsyncSession,
    user_id: str,
    account_id: str,
    *,
    adapter: ExternalCalendarAdapter,
    time_min: datetime | None = None,
    time_max: datetime | None = None,
    secret_key: str | None = None,
) -> list[CalendarEvent]:
    """Pull events from an external adapter and upsert them into the unified calendar_events table."""
    acct = await get_calendar_account(session, user_id, account_id, secret_key=secret_key)
    if acct is None:
        raise ValueError(f"Calendar account '{account_id}' not found.")

    plain_acc, plain_ref, mutated = migrate_and_open_tokens(acct, secret_key=secret_key)
    if mutated:
        await session.flush()
    adapter_acct = runtime_account_view(acct, plain_acc, plain_ref)

    ref_now = utcnow()
    t_min = _as_utc(time_min) or (ref_now - timedelta(days=7))
    t_max = _as_utc(time_max) or (ref_now + timedelta(days=30))
    items = await adapter.list_events(adapter_acct, time_min=t_min, time_max=t_max)

    synced: list[CalendarEvent] = []
    for raw in items:
        ext_id = raw.get("external_event_id")
        existing: CalendarEvent | None = None
        if ext_id:
            stmt = select(CalendarEvent).where(
                CalendarEvent.user_id == user_id,
                CalendarEvent.provider == acct.provider,
                CalendarEvent.external_event_id == str(ext_id),
            )
            existing = (await session.execute(stmt)).scalars().first()

        if existing is not None:
            existing.title = str(raw["title"])
            existing.description = raw.get("description")
            existing.location = raw.get("location")
            existing.starts_at = raw["starts_at"]
            existing.ends_at = raw["ends_at"]
            existing.all_day = bool(raw.get("all_day", False))
            existing.timezone = str(raw.get("timezone") or "UTC")
            existing.status = str(raw.get("status") or "confirmed")
            existing.busy = bool(raw.get("busy", True))
            existing.updated_at = ref_now
            synced.append(existing)
        else:
            ev = CalendarEvent(
                user_id=user_id,
                calendar_id=str(raw.get("calendar_id") or acct.calendar_id),
                provider=acct.provider,
                external_event_id=str(ext_id) if ext_id else None,
                title=str(raw["title"]),
                description=raw.get("description"),
                location=raw.get("location"),
                starts_at=raw["starts_at"],
                ends_at=raw["ends_at"],
                all_day=bool(raw.get("all_day", False)),
                timezone=str(raw.get("timezone") or "UTC"),
                status=str(raw.get("status") or "confirmed"),
                busy=bool(raw.get("busy", True)),
                created_at=ref_now,
                updated_at=ref_now,
            )
            session.add(ev)
            synced.append(ev)

    await session.commit()
    for ev in synced:
        await session.refresh(ev)
    return synced


async def push_external_calendar_event(
    session: AsyncSession,
    user_id: str,
    account_id: str,
    title: str,
    starts_at: datetime,
    ends_at: datetime,
    *,
    adapter: ExternalCalendarAdapter,
    description: str | None = None,
    location: str | None = None,
    all_day: bool = False,
    timezone_name: str = "UTC",
    secret_key: str | None = None,
) -> CalendarEvent:
    """Write a new event to the external provider and mirror it into unified calendar_events."""
    acct = await get_calendar_account(session, user_id, account_id, secret_key=secret_key)
    if acct is None:
        raise ValueError(f"Calendar account '{account_id}' not found.")

    plain_acc, plain_ref, mutated = migrate_and_open_tokens(acct, secret_key=secret_key)
    if mutated:
        await session.flush()
    adapter_acct = runtime_account_view(acct, plain_acc, plain_ref)

    start_utc = _as_utc(starts_at)
    end_utc = _as_utc(ends_at)
    assert start_utc and end_utc
    if end_utc <= start_utc:
        raise ValueError("ends_at must be strictly after starts_at.")

    remote = await adapter.create_event(
        adapter_acct,
        {
            "title": title.strip(),
            "description": description,
            "location": location,
            "starts_at": start_utc,
            "ends_at": end_utc,
            "all_day": all_day,
            "timezone": timezone_name,
        },
    )
    return await create_event(
        session,
        user_id,
        title,
        start_utc,
        end_utc,
        calendar_id=acct.calendar_id,
        provider=acct.provider,
        external_event_id=str(remote.get("id")) if remote.get("id") else None,
        description=description,
        location=location,
        all_day=all_day,
        timezone_name=timezone_name,
    )


async def watch_external_calendar(
    session: AsyncSession,
    user_id: str,
    account_id: str,
    webhook_url: str,
    *,
    adapter: ExternalCalendarAdapter,
    secret_key: str | None = None,
) -> dict[str, Any]:
    acct = await get_calendar_account(session, user_id, account_id, secret_key=secret_key)
    if acct is None:
        raise ValueError(f"Calendar account '{account_id}' not found.")
    plain_acc, plain_ref, mutated = migrate_and_open_tokens(acct, secret_key=secret_key)
    if mutated:
        await session.flush()
    adapter_acct = runtime_account_view(acct, plain_acc, plain_ref)
    res = await adapter.watch_calendar(adapter_acct, webhook_url=webhook_url)
    acct.watch_channel_id = str(res.get("channel_id") or "") or acct.watch_channel_id
    acct.updated_at = utcnow()
    await session.commit()
    return res


async def check_leave_now_alerts(
    session: AsyncSession,
    *,
    user_id: str | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    """Send 'leave now' alerts for events entering their lead-time window."""
    ref_now = _as_utc(now) or utcnow()
    stmt = select(CalendarEvent).where(
        CalendarEvent.status == "confirmed",
        CalendarEvent.leave_now_minutes > 0,
    )
    if user_id is not None:
        stmt = stmt.where(CalendarEvent.user_id == user_id)
    events = list((await session.execute(stmt)).scalars().all())

    alerts: list[dict[str, Any]] = []
    window_end = ref_now + timedelta(hours=24)

    for ev in events:
        if ev.starts_at is None:
            continue
        occs = expand_event_occurrences(ev, ref_now, window_end)
        notified_keys = list((ev.extra or {}).get("leave_now_notified", []))
        changed = False
        for occ in occs:
            leave_at = occ.starts_at - timedelta(minutes=ev.leave_now_minutes)
            occ_key = occ.starts_at.isoformat()
            if occ_key in notified_keys:
                continue
            if leave_at <= ref_now < occ.starts_at:
                where = f" at {ev.location}" if ev.location else ""
                notif = await send_notification(
                    session,
                    ev.user_id,
                    f"Leave now: {ev.title}",
                    f"{ev.title}{where} starts in {max(1, int((occ.starts_at - ref_now).total_seconds() // 60))} min.",
                    category="calendar",
                    priority="high",
                    source_engine="calendar",
                    payload={"event_id": ev.id, "starts_at": occ_key},
                    adapter=adapter,
                    now=ref_now,
                )
                notified_keys.append(occ_key)
                changed = True
                alerts.append({"event_id": ev.id, "starts_at": occ_key, "notification_id": notif.id})

        if changed:
            merged_extra = dict(ev.extra or {})
            merged_extra["leave_now_notified"] = notified_keys[-20:]
            ev.extra = merged_extra
            ev.updated_at = ref_now
            await session.commit()

    return alerts
