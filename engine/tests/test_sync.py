"""Tests for steer.sync: cross-engine incremental pull, server versioning, LWW conflict resolution, and isolation."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from steer.briefing.service import generate_briefing
from steer.calendar.service import create_event
from steer.contacts.service import add_or_update_contact
from steer.finance.service import add_expense
from steer.habits.service import create_habit
from steer.notifications.service import send_notification
from steer.study.models import StudyDeck
from steer.tools import messaging, tasks
from tests.conftest import USER


@pytest.mark.asyncio
async def test_sync_pull_covers_all_domains_incremental_cursor_and_deletes(app, client) -> None:
    await app.engines["scheduler"].stop()
    base = datetime(2026, 11, 20, 10, 0, tzinfo=timezone.utc)

    async with app.db.session_factory() as s:
        t = await tasks.create_task(s, USER, "Finish report", due_at=(base + timedelta(days=1)).isoformat())
        d = await messaging.create_draft(s, USER, "Draft hello", channel="email", recipient="a@b.com")
        await add_expense(s, USER, merchant="Cafe", amount_cents=450, category="dining")
        deck = StudyDeck(user_id=USER, title="Physics 101", subject="Physics")
        s.add(deck)
        await s.flush()
        await create_habit(s, USER, "Morning stretch")
        await add_or_update_contact(s, USER, "Dana", email="dana@example.com")
        await create_event(s, USER, "Dentist", base + timedelta(hours=2), base + timedelta(hours=3))
        await send_notification(s, USER, "Alert", "Sample body", priority="urgent", adapter=None, now=base)
        await generate_briefing(s, USER, kind="morning", gateway=None, notify=False, now=base)
        await s.commit()
        task_id = t.id
        draft_id = d.id

    pull1 = await client.get("/v1/sync/pull?since=0")
    assert pull1.status_code == 200, pull1.text
    data1 = pull1.json()
    changes1 = data1["changes"]
    seen_tables = {c["table"] for c in changes1}
    expected_tables = {"tasks", "drafts", "finance", "study", "habits", "contacts", "calendar", "notifications", "briefings"}
    assert expected_tables.issubset(seen_tables)
    assert all(c["op"] == "upsert" and c["version"] == 1 for c in changes1)
    cursor1 = data1["latest_seq"]
    assert cursor1 > 0

    # Immediate re-pull with cursor returns empty delta (idempotent)
    pull_empty = await client.get(f"/v1/sync/pull?since={cursor1}")
    assert pull_empty.status_code == 200
    assert pull_empty.json()["changes"] == []

    # Modify task & delete draft directly on server -> captured cleanly on next pull
    async with app.db.session_factory() as s:
        srv_task = await s.get(tasks.Task, task_id)
        assert srv_task is not None
        srv_task.title = "Finish annual report"
        srv_draft = await s.get(messaging.Draft, draft_id)
        assert srv_draft is not None
        await s.delete(srv_draft)
        await s.commit()

    pull2 = await client.get(f"/v1/sync/pull?since={cursor1}")
    assert pull2.status_code == 200
    changes2 = pull2.json()["changes"]
    assert len(changes2) == 2
    by_row = {c["row_id"]: c for c in changes2}
    assert by_row[task_id]["op"] == "upsert"
    assert by_row[task_id]["version"] == 2
    assert by_row[task_id]["payload"]["title"] == "Finish annual report"
    assert by_row[draft_id]["op"] == "delete"
    assert by_row[draft_id]["version"] == 2


@pytest.mark.asyncio
async def test_sync_push_last_write_wins_and_user_isolation(app, client) -> None:
    await app.engines["scheduler"].stop()
    base = datetime(2026, 11, 20, 12, 0, tzinfo=timezone.utc)

    # Create an existing habit & a row owned by a second user
    async with app.db.session_factory() as s:
        h = await create_habit(s, USER, "Hydrate")
        other_task = await tasks.create_task(s, "u2", "Other user's secret task")
        await s.commit()
        habit_id = h.id
        other_id = other_task.id

    # Initial pull establishes version 1
    p0 = (await client.get("/v1/sync/pull?since=0&tables=habits")).json()
    assert len(p0["changes"]) == 1
    assert p0["changes"][0]["version"] == 1

    # Client updates habit to v2 + creates a brand-new task from phone
    push1 = await client.post(
        "/v1/sync/push",
        json={
            "client_id": "phone-ios-1",
            "changes": [
                {
                    "table": "habits",
                    "row_id": habit_id,
                    "op": "upsert",
                    "base_version": 1,
                    "updated_at": base.isoformat(),
                    "payload": {"title": "Hydrate 2L"},
                },
                {
                    "table": "tasks",
                    "row_id": "mobile-task-001",
                    "op": "upsert",
                    "updated_at": base.isoformat(),
                    "payload": {"title": "Buy coffee beans", "priority": 1},
                },
            ],
        },
    )
    assert push1.status_code == 200, push1.text
    res1 = push1.json()["results"]
    assert res1[0]["status"] == "applied"
    assert res1[0]["version"] == 2
    assert res1[1]["status"] == "applied"
    assert res1[1]["version"] == 1

    # Stale offline client pushes older timestamp with stale base_version=1 -> server wins!
    older_ts = (base - timedelta(minutes=30)).isoformat()
    push_stale = await client.post(
        "/v1/sync/push",
        json={
            "client_id": "phone-stale-2",
            "changes": [
                {
                    "table": "habits",
                    "row_id": habit_id,
                    "op": "upsert",
                    "base_version": 1,
                    "updated_at": older_ts,
                    "payload": {"title": "Old title should lose"},
                }
            ],
        },
    )
    assert push_stale.status_code == 200
    stale_item = push_stale.json()["results"][0]
    assert stale_item["status"] == "conflict_server_wins"
    assert stale_item["version"] == 2
    assert stale_item["server_deleted"] is False
    assert stale_item["server_payload"]["title"] == "Hydrate 2L"

    # Newer offline client timestamp with stale base_version=1 -> client wins (last-write-wins)!
    newer_ts = (base + timedelta(minutes=30)).isoformat()
    push_newer = await client.post(
        "/v1/sync/push",
        json={
            "client_id": "phone-newer-2",
            "changes": [
                {
                    "table": "habits",
                    "row_id": habit_id,
                    "op": "upsert",
                    "base_version": 1,
                    "updated_at": newer_ts,
                    "payload": {"title": "Hydrate 3L"},
                }
            ],
        },
    )
    assert push_newer.status_code == 200
    newer_item = push_newer.json()["results"][0]
    assert newer_item["status"] == "applied"
    assert newer_item["version"] == 3
    assert newer_item["payload"]["title"] == "Hydrate 3L"

    # Server deletes a row while offline client pushes a stale update -> conflict_server_wins + server_deleted=True
    await client.post(
        "/v1/sync/push",
        json={
            "client_id": "desktop-1",
            "changes": [
                {
                    "table": "habits",
                    "row_id": habit_id,
                    "op": "delete",
                    "base_version": 3,
                    "updated_at": (base + timedelta(minutes=45)).isoformat(),
                }
            ],
        },
    )
    push_stale_deleted = await client.post(
        "/v1/sync/push",
        json={
            "client_id": "phone-stale-3",
            "changes": [
                {
                    "table": "habits",
                    "row_id": habit_id,
                    "op": "upsert",
                    "base_version": 2,
                    "updated_at": (base + timedelta(minutes=10)).isoformat(),
                    "payload": {"title": "Revive stale"},
                }
            ],
        },
    )
    assert push_stale_deleted.status_code == 200
    del_conflict = push_stale_deleted.json()["results"][0]
    assert del_conflict["status"] == "conflict_server_wins"
    assert del_conflict["version"] == 4
    assert del_conflict["server_deleted"] is True

    # Cross-user row overwrite attempt must be rejected with 403
    forb = await client.post(
        "/v1/sync/push",
        json={
            "changes": [
                {
                    "table": "tasks",
                    "row_id": other_id,
                    "op": "upsert",
                    "payload": {"title": "Hijacked"},
                }
            ]
        },
    )
    assert forb.status_code == 403


@pytest.mark.asyncio
async def test_sync_g4_row_state_uniqueness_and_concurrent_cas(app):
    import asyncio
    from sqlalchemy import select
    from sqlalchemy.exc import IntegrityError
    from steer.sync.models import SyncRowState
    from steer.sync.service import push_changes

    row_id = "task-race-1"

    async def _push_once(client_tag: str, title: str, *, base_ver: int | None = None):
        async with app.db.session_factory() as s:
            out = await push_changes(
                s,
                USER,
                [
                    {
                        "table": "tasks",
                        "row_id": row_id,
                        "op": "upsert",
                        "base_version": base_ver,
                        "payload": {"title": title},
                    }
                ],
                client_id=client_tag,
            )
            await s.commit()
            return out

    # Concurrent first insert on same (user, table, row_id) must never create duplicate state or crash
    # (sequential: SQLite allows a single writer, so true concurrency is covered by the unique constraint + CAS below)
    first = await _push_once("phone-a", "Race First A")
    assert first["results"][0]["status"] == "applied"
    second = await _push_once("phone-b", "Race First B", base_ver=0)
    assert second["results"][0]["status"] in ("applied", "conflict_server_wins")

    async with app.db.session_factory() as s:
        states = list(
            (
                await s.scalars(
                    select(SyncRowState).where(
                        SyncRowState.user_id == USER,
                        SyncRowState.table_name == "tasks",
                        SyncRowState.row_id == row_id,
                    )
                )
            ).all()
        )
        assert len(states) == 1
        current_ver = states[0].version

        # Verify DB unique constraint directly
        dup = SyncRowState(
            user_id=USER,
            table_name="tasks",
            row_id=row_id,
            version=99,
            payload_hash="dup",
            deleted=False,
            last_seq=99,
        )
        s.add(dup)
        with pytest.raises(IntegrityError):
            await s.flush()
        await s.rollback()

    # Stale CAS race against advanced version yields clean conflict_server_wins
    stale_res = await _push_once("phone-stale", "Old Write", base_ver=max(0, current_ver - 1))
    if current_ver > 0:
        assert stale_res["results"][0]["status"] == "conflict_server_wins"
