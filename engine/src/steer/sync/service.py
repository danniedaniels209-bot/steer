"""Sync service: change reconciliation, incremental pull, and last-write-wins push with server versions."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any

import sqlalchemy as sa
from sqlalchemy import Boolean, DateTime, Float, Integer, JSON, func, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from steer.briefing.models import Briefing
from steer.calendar.models import CalendarEvent
from steer.contacts.models import Contact
from steer.db import utcnow
from steer.finance.models import Budget, Expense, RecurringBill
from steer.habits.models import Habit, HabitLog
from steer.notifications.models import Notification
from steer.study.models import Flashcard, StudyDeck
from steer.tools.messaging import Draft
from steer.tools.tasks import Task

from .models import SyncChange, SyncRowState

SYNC_TABLES: dict[str, type] = {
    "tasks": Task,
    "drafts": Draft,
    "finance": Expense,
    "finance_budgets": Budget,
    "finance_bills": RecurringBill,
    "study": StudyDeck,
    "study_cards": Flashcard,
    "habits": Habit,
    "habit_logs": HabitLog,
    "contacts": Contact,
    "calendar": CalendarEvent,
    "notifications": Notification,
    "briefings": Briefing,
}

_TABLE_ALIASES: dict[str, str] = {
    "expenses": "finance",
    "finance_expenses": "finance",
    "study_decks": "study",
    "study_flashcards": "study_cards",
    "flashcards": "study_cards",
    "calendar_events": "calendar",
    "message_drafts": "drafts",
}


def resolve_table_name(raw_name: str) -> str:
    clean = raw_name.strip().lower()
    canonical = _TABLE_ALIASES.get(clean, clean)
    if canonical not in SYNC_TABLES:
        raise ValueError(f"Unsupported sync table '{raw_name}'. Allowed: {', '.join(sorted(SYNC_TABLES))}")
    return canonical


def resolve_table_filter(tables: list[str] | str | None) -> list[str]:
    if tables is None:
        return list(SYNC_TABLES.keys())
    if isinstance(tables, str):
        raw_list = [t.strip() for t in tables.split(",") if t.strip()]
    else:
        raw_list = [str(t).strip() for t in tables if str(t).strip()]
    if not raw_list:
        return list(SYNC_TABLES.keys())
    seen: list[str] = []
    for item in raw_list:
        norm = resolve_table_name(item)
        if norm not in seen:
            seen.append(norm)
    return seen


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _parse_iso_dt(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return _as_utc(value)
    if isinstance(value, str):
        dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        return _as_utc(dt)
    raise ValueError(f"Invalid timestamp value: {value!r}")


def serialize_row(model_cls: type, row: Any) -> dict[str, Any]:
    mapper = inspect(model_cls).mapper
    out: dict[str, Any] = {}
    for prop in mapper.column_attrs:
        key = prop.key
        if key == "user_id":
            continue
        val = getattr(row, key)
        if isinstance(val, datetime):
            out[key] = _as_utc(val).isoformat()
        else:
            out[key] = val
    return out


def _hash_payload(payload: dict[str, Any]) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _coerce_column_value(col: sa.Column, value: Any) -> Any:
    if value is None:
        return None
    col_type = col.type
    if isinstance(col_type, DateTime):
        return _parse_iso_dt(value)
    if isinstance(col_type, Boolean):
        if isinstance(value, str):
            return value.strip().lower() in ("1", "true", "yes", "on")
        return bool(value)
    if isinstance(col_type, Integer):
        return int(value)
    if isinstance(col_type, Float):
        return float(value)
    if isinstance(col_type, JSON):
        if isinstance(value, str):
            return json.loads(value)
        return value
    return str(value)


def _extract_row_updated_at(row: Any, fallback: datetime) -> datetime:
    for attr in ("updated_at", "created_at"):
        val = getattr(row, attr, None)
        if isinstance(val, datetime):
            return _as_utc(val) or fallback
    return fallback


class SyncConflictError(RuntimeError):
    """Raised when a concurrent writer updates or inserts a sync row state first."""


async def _append_change(
    session: AsyncSession,
    *,
    user_id: str,
    table_name: str,
    row_id: str,
    op: str,
    version: int,
    payload: dict[str, Any],
    payload_hash: str,
    deleted: bool,
    updated_at: datetime,
    client_id: str | None = None,
    state: SyncRowState | None = None,
) -> tuple[SyncChange, SyncRowState]:
    chg = SyncChange(
        user_id=user_id,
        table_name=table_name,
        row_id=row_id,
        op=op,
        version=version,
        payload=payload,
        client_id=client_id,
        client_updated_at=updated_at,
    )
    session.add(chg)
    await session.flush()

    if state is None:
        state = SyncRowState(
            user_id=user_id,
            table_name=table_name,
            row_id=row_id,
            version=version,
            payload_hash=payload_hash,
            deleted=deleted,
            last_seq=chg.seq,
            updated_at=updated_at,
        )
        session.add(state)
        await session.flush()
    else:
        expected_version = state.version
        res = await session.execute(
            sa.update(SyncRowState)
            .where(
                SyncRowState.id == state.id,
                SyncRowState.version == expected_version,
            )
            .values(
                version=version,
                payload_hash=payload_hash,
                deleted=deleted,
                last_seq=chg.seq,
                updated_at=updated_at,
            )
            .execution_options(synchronize_session=False)
        )
        if res.rowcount != 1:
            raise SyncConflictError(
                f"Concurrent update conflict for {table_name}:{row_id} (expected v{expected_version})."
            )
        state.version = version
        state.payload_hash = payload_hash
        state.deleted = deleted
        state.last_seq = chg.seq
        state.updated_at = updated_at
    return chg, state


async def reconcile_user_tables(
    session: AsyncSession,
    user_id: str,
    *,
    tables: list[str] | None = None,
    now: datetime | None = None,
) -> int:
    """Scan mapped user tables and emit SyncChange entries for any out-of-band creates/edits/deletes."""
    target_tables = tables if tables is not None else list(SYNC_TABLES.keys())
    ref_now = _as_utc(now) or utcnow()
    emitted = 0

    for tbl in target_tables:
        model_cls = SYNC_TABLES[tbl]
        rows = list(
            (await session.scalars(select(model_cls).where(model_cls.user_id == user_id))).all()
        )
        states_list = list(
            (
                await session.scalars(
                    select(SyncRowState).where(
                        SyncRowState.user_id == user_id,
                        SyncRowState.table_name == tbl,
                    )
                )
            ).all()
        )
        states_by_id = {st.row_id: st for st in states_list}
        live_ids: set[str] = set()

        for row in rows:
            rid = str(row.id)
            live_ids.add(rid)
            payload = serialize_row(model_cls, row)
            h = _hash_payload(payload)
            st = states_by_id.get(rid)
            row_ts = _extract_row_updated_at(row, ref_now)
            if st is None:
                await _append_change(
                    session,
                    user_id=user_id,
                    table_name=tbl,
                    row_id=rid,
                    op="upsert",
                    version=1,
                    payload=payload,
                    payload_hash=h,
                    deleted=False,
                    updated_at=row_ts,
                )
                emitted += 1
            elif st.deleted or st.payload_hash != h:
                await _append_change(
                    session,
                    user_id=user_id,
                    table_name=tbl,
                    row_id=rid,
                    op="upsert",
                    version=st.version + 1,
                    payload=payload,
                    payload_hash=h,
                    deleted=False,
                    updated_at=row_ts,
                    state=st,
                )
                emitted += 1

        for rid, st in states_by_id.items():
            if not st.deleted and rid not in live_ids:
                await _append_change(
                    session,
                    user_id=user_id,
                    table_name=tbl,
                    row_id=rid,
                    op="delete",
                    version=st.version + 1,
                    payload={"id": rid},
                    payload_hash="",
                    deleted=True,
                    updated_at=ref_now,
                    state=st,
                )
                emitted += 1

    return emitted


async def pull_changes(
    session: AsyncSession,
    user_id: str,
    *,
    since: int = 0,
    tables: list[str] | str | None = None,
    limit: int = 500,
) -> dict[str, Any]:
    """Reconcile recent changes and return incremental delta entries with seq > since."""
    target_tables = resolve_table_filter(tables)
    await reconcile_user_tables(session, user_id, tables=target_tables)

    qy = (
        select(SyncChange)
        .where(
            SyncChange.user_id == user_id,
            SyncChange.seq > max(0, int(since)),
            SyncChange.table_name.in_(target_tables),
        )
        .order_by(SyncChange.seq.asc())
        .limit(limit + 1)
    )
    rows = list((await session.scalars(qy)).all())
    has_more = len(rows) > limit
    page = rows[:limit]

    latest_seq = await session.scalar(
        select(func.max(SyncChange.seq)).where(SyncChange.user_id == user_id)
    )
    cursor = page[-1].seq if has_more and page else (latest_seq or 0)
    return {
        "since": since,
        "latest_seq": int(latest_seq or 0),
        "next_since": int(cursor),
        "has_more": has_more,
        "tables": target_tables,
        "changes": [c.to_dict() for c in page],
    }


async def _apply_row_upsert(
    session: AsyncSession,
    model_cls: type,
    user_id: str,
    row_id: str,
    payload: dict[str, Any],
) -> tuple[Any, dict[str, Any]]:
    existing = await session.get(model_cls, row_id)
    if existing is not None and existing.user_id != user_id:
        raise PermissionError(f"Row '{row_id}' belongs to a different user.")

    mapper = inspect(model_cls).mapper
    col_map = {prop.key: prop.columns[0] for prop in mapper.column_attrs}

    if existing is None:
        init_kwargs: dict[str, Any] = {"id": row_id, "user_id": user_id}
        for key, val in payload.items():
            if key in ("id", "user_id") or key not in col_map:
                continue
            init_kwargs[key] = _coerce_column_value(col_map[key], val)
        row = model_cls(**init_kwargs)
        session.add(row)
    else:
        row = existing
        for key, val in payload.items():
            if key in ("id", "user_id") or key not in col_map:
                continue
            setattr(row, key, _coerce_column_value(col_map[key], val))
        if hasattr(row, "updated_at") and "updated_at" not in payload:
            row.updated_at = utcnow()

    await session.flush()
    await session.refresh(row)
    return row, serialize_row(model_cls, row)


async def push_changes(
    session: AsyncSession,
    user_id: str,
    changes: list[dict[str, Any]],
    *,
    client_id: str | None = None,
) -> dict[str, Any]:
    """Apply client push changes using last-write-wins conflict resolution and server version bumps."""
    touched_tables: list[str] = []
    for item in changes:
        raw_tbl = str(item.get("table") or item.get("table_name") or "").strip()
        if raw_tbl:
            canon = resolve_table_name(raw_tbl)
            if canon not in touched_tables:
                touched_tables.append(canon)
    if touched_tables:
        await reconcile_user_tables(session, user_id, tables=touched_tables)

    results: list[dict[str, Any]] = []
    applied_count = 0

    for item in changes:
        tbl = resolve_table_name(str(item.get("table") or item.get("table_name") or ""))
        row_id = str(item.get("row_id") or (item.get("payload") or {}).get("id") or "").strip()
        if not row_id:
            raise ValueError(f"row_id is required for change on table '{tbl}'.")
        op = str(item.get("op") or "upsert").strip().lower()
        if op not in ("upsert", "delete"):
            raise ValueError(f"Unsupported op '{op}' for row '{row_id}'.")

        base_version = item.get("base_version")
        if base_version is None and item.get("version") is not None:
            base_version = item.get("version")
        client_dt = _parse_iso_dt(item.get("updated_at"))
        effective_dt = client_dt or utcnow()
        payload = dict(item.get("payload") or {})

        model_cls = SYNC_TABLES[tbl]
        state = await session.scalar(
            select(SyncRowState).where(
                SyncRowState.user_id == user_id,
                SyncRowState.table_name == tbl,
                SyncRowState.row_id == row_id,
            )
        )

        # Last-write-wins check when client base_version is behind current server version
        if state is not None and base_version is not None and int(base_version) < state.version:
            server_dt = _as_utc(state.updated_at)
            client_wins = client_dt is not None and (server_dt is None or client_dt >= server_dt)
            if not client_wins:
                live = await session.get(model_cls, row_id)
                server_payload = (
                    serialize_row(model_cls, live)
                    if (live is not None and live.user_id == user_id)
                    else {"id": row_id}
                )
                results.append(
                    {
                        "table": tbl,
                        "row_id": row_id,
                        "op": op,
                        "status": "conflict_server_wins",
                        "version": state.version,
                        "seq": state.last_seq,
                        "server_deleted": bool(state.deleted or live is None or live.user_id != user_id),
                        "server_payload": server_payload,
                    }
                )
                continue

        try:
            async with session.begin_nested():
                if op == "delete":
                    existing = await session.get(model_cls, row_id)
                    if existing is not None:
                        if existing.user_id != user_id:
                            raise PermissionError(f"Row '{row_id}' belongs to a different user.")
                        await session.delete(existing)
                        await session.flush()
                    new_ver = (state.version + 1) if state is not None else 1
                    chg, state = await _append_change(
                        session,
                        user_id=user_id,
                        table_name=tbl,
                        row_id=row_id,
                        op="delete",
                        version=new_ver,
                        payload={"id": row_id},
                        payload_hash="",
                        deleted=True,
                        updated_at=effective_dt,
                        client_id=client_id,
                        state=state,
                    )
                    applied_count += 1
                    results.append(
                        {
                            "table": tbl,
                            "row_id": row_id,
                            "op": "delete",
                            "status": "applied",
                            "version": new_ver,
                            "seq": chg.seq,
                        }
                    )
                else:
                    row, saved_payload = await _apply_row_upsert(session, model_cls, user_id, row_id, payload)
                    new_ver = (state.version + 1) if state is not None else 1
                    saved_hash = _hash_payload(saved_payload)
                    row_ts = _extract_row_updated_at(row, effective_dt)
                    chg, state = await _append_change(
                        session,
                        user_id=user_id,
                        table_name=tbl,
                        row_id=row_id,
                        op="upsert",
                        version=new_ver,
                        payload=saved_payload,
                        payload_hash=saved_hash,
                        deleted=False,
                        updated_at=effective_dt if client_dt is not None else row_ts,
                        client_id=client_id,
                        state=state,
                    )
                    applied_count += 1
                    results.append(
                        {
                            "table": tbl,
                            "row_id": row_id,
                            "op": "upsert",
                            "status": "applied",
                            "version": new_ver,
                            "seq": chg.seq,
                            "payload": saved_payload,
                        }
                    )
        except (IntegrityError, SyncConflictError):
            winning = await session.scalar(
                select(SyncRowState).where(
                    SyncRowState.user_id == user_id,
                    SyncRowState.table_name == tbl,
                    SyncRowState.row_id == row_id,
                )
            )
            live = await session.get(model_cls, row_id)
            server_payload = (
                serialize_row(model_cls, live)
                if (live is not None and live.user_id == user_id)
                else {"id": row_id}
            )
            results.append(
                {
                    "table": tbl,
                    "row_id": row_id,
                    "op": op,
                    "status": "conflict_server_wins",
                    "version": winning.version if winning is not None else 0,
                    "seq": winning.last_seq if winning is not None else 0,
                    "server_deleted": bool(
                        (winning.deleted if winning is not None else False)
                        or live is None
                        or live.user_id != user_id
                    ),
                    "server_payload": server_payload,
                }
            )

    latest_seq = await session.scalar(
        select(func.max(SyncChange.seq)).where(SyncChange.user_id == user_id)
    )
    return {
        "applied": applied_count,
        "latest_seq": int(latest_seq or 0),
        "results": results,
    }
