"""Tests for Engine 9: steer.calendar."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest
import respx
from cryptography.fernet import Fernet
from sqlalchemy import select

from steer.calendar.adapters import GoogleCalendarAdapter, MicrosoftGraphCalendarAdapter
from steer.calendar.credentials import CalendarCredentialError, open_calendar_token
from steer.calendar.models import ExternalCalendarAccount
from steer.calendar.service import (
    check_leave_now_alerts,
    create_event,
    detect_conflicts,
    find_free_slots,
    list_occurrences,
    sync_external_calendar,
    upsert_calendar_account,
    watch_external_calendar,
)
from steer.notifications.service import update_prefs
from steer.scheduler.models import QueuedJob
from steer.scheduler.service import enqueue_job
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_calendar_recurrence_free_busy_and_conflicts(app):
    await app.engines["scheduler"].stop()
    base = datetime(2026, 10, 5, 9, 0, tzinfo=timezone.utc)  # Monday

    async with app.db.session_factory() as session:
        # Recurring standup: MO, WE via RRULE for 2 weeks
        standup = await create_event(
            session,
            USER,
            "Team Standup",
            base,
            base + timedelta(minutes=30),
            recurrence_rule="RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4",
        )
        # Recurring cron lunch break Mon-Fri 12:00-13:00
        await create_event(
            session,
            USER,
            "Lunch",
            datetime(2026, 10, 5, 12, 0, tzinfo=timezone.utc),
            datetime(2026, 10, 5, 13, 0, tzinfo=timezone.utc),
            recurrence_rule="0 12 * * 1-5",
        )
        # Wednesday morning block 09:15-10:30 (overlaps Wednesday 09:00-09:30 standup)
        wed_block = await create_event(
            session,
            USER,
            "Client Call",
            datetime(2026, 10, 7, 9, 15, tzinfo=timezone.utc),
            datetime(2026, 10, 7, 10, 30, tzinfo=timezone.utc),
        )

        # List Monday + Wednesday morning occurrences
        occs = await list_occurrences(
            session,
            USER,
            datetime(2026, 10, 5, 8, 0, tzinfo=timezone.utc),
            datetime(2026, 10, 7, 15, 0, tzinfo=timezone.utc),
        )
        titles = [o.event.title for o in occs]
        assert titles.count("Team Standup") == 2
        assert titles.count("Lunch") == 3
        assert "Client Call" in titles

        # Conflicts on Wednesday 09:00-10:00 -> hits Standup + Client Call
        conflicts = await detect_conflicts(
            session,
            USER,
            datetime(2026, 10, 7, 9, 0, tzinfo=timezone.utc),
            datetime(2026, 10, 7, 10, 0, tzinfo=timezone.utc),
        )
        assert {c.event.id for c in conflicts} == {standup.id, wed_block.id}

        # Free slots on Wednesday 08:00-14:00: 08:00-09:00 (60m), 10:30-12:00 (90m), 13:00-14:00 (60m)
        free = await find_free_slots(
            session,
            USER,
            datetime(2026, 10, 7, 8, 0, tzinfo=timezone.utc),
            datetime(2026, 10, 7, 14, 0, tzinfo=timezone.utc),
            min_duration_minutes=45,
        )
        assert [(f["starts_at"], f["ends_at"], f["duration_minutes"]) for f in free] == [
            ("2026-10-07T08:00:00+00:00", "2026-10-07T09:00:00+00:00", 60),
            ("2026-10-07T10:30:00+00:00", "2026-10-07T12:00:00+00:00", 90),
            ("2026-10-07T13:00:00+00:00", "2026-10-07T14:00:00+00:00", 60),
        ]


@pytest.mark.asyncio
async def test_calendar_leave_now_alerts_and_scheduler(app):
    sched = app.engines["scheduler"]
    await sched.stop()
    now = datetime(2026, 10, 10, 8, 45, tzinfo=timezone.utc)

    async with app.db.session_factory() as session:
        await update_prefs(session, USER, quiet_enabled=False)
        await create_event(
            session,
            USER,
            "Dentist Appointment",
            now + timedelta(minutes=15),
            now + timedelta(minutes=75),
            location="Main St Clinic",
            leave_now_minutes=20,
        )
        alerts = await check_leave_now_alerts(session, user_id=USER, now=now)
        assert len(alerts) == 1
        # Repeat check must not send duplicate leave-now notification
        assert await check_leave_now_alerts(session, user_id=USER, now=now + timedelta(minutes=5)) == []

    # Also test scheduler job kind runs cleanly
    async with app.db.session_factory() as session:
        job = await enqueue_job(session, USER, "calendar.leave_now", payload={"user_only": True})
        job_id = job.id
    await sched.tick()
    async with app.db.session_factory() as session:
        done = await session.get(QueuedJob, job_id)
        assert done is not None and done.status == "succeeded"


@pytest.mark.asyncio
async def test_google_and_microsoft_adapters_and_external_approval(app, fake_gateway, monkeypatch):
    await app.engines["scheduler"].stop()
    fernet_key = Fernet.generate_key().decode()
    monkeypatch.setenv("STEER_SECRET_KEY", fernet_key)
    app.settings.secret_key = fernet_key

    async with app.db.session_factory() as session:
        g_acct = await upsert_calendar_account(
            session,
            USER,
            "google",
            "goog-token-123",
            account_email="alice@gmail.com",
            calendar_id="primary",
        )
        m_acct = await upsert_calendar_account(
            session,
            USER,
            "microsoft",
            "ms-token-456",
            account_email="alice@outlook.com",
        )
        g_id = g_acct.id
        m_id = m_acct.id

    with respx.mock(assert_all_called=True) as mock_http:
        mock_http.get("https://www.googleapis.com/calendar/v3/calendars/primary/events").respond(
            200,
            json={
                "items": [
                    {
                        "id": "g-ev-1",
                        "summary": "Board Review",
                        "location": "Room 4B",
                        "start": {"dateTime": "2026-10-12T14:00:00Z", "timeZone": "UTC"},
                        "end": {"dateTime": "2026-10-12T15:00:00Z", "timeZone": "UTC"},
                        "status": "confirmed",
                    }
                ]
            },
        )
        mock_http.post("https://www.googleapis.com/calendar/v3/calendars/primary/events/watch").respond(
            200,
            json={"id": "chan-1", "resourceId": "res-99", "expiration": "1799999999000"},
        )
        create_route = mock_http.post("https://www.googleapis.com/calendar/v3/calendars/primary/events").respond(
            200,
            json={"id": "g-created-2", "status": "confirmed"},
        )
        mock_http.get("https://graph.microsoft.com/v1.0/me/calendarView").respond(
            200,
            json={
                "value": [
                    {
                        "id": "ms-ev-1",
                        "subject": "Design Sync",
                        "start": {"dateTime": "2026-10-12T16:00:00Z", "timeZone": "UTC"},
                        "end": {"dateTime": "2026-10-12T17:00:00Z", "timeZone": "UTC"},
                        "showAs": "busy",
                    }
                ]
            },
        )
        ms_watch_route = mock_http.post("https://graph.microsoft.com/v1.0/subscriptions").respond(
            201,
            json={
                "id": "ms-sub-1",
                "clientState": "steer-ms-chan",
                "resource": "/me/events",
                "notificationUrl": "https://steer.example/webhooks/ms",
                "expirationDateTime": "2026-10-14T12:00:00Z",
            },
        )

        async with httpx.AsyncClient() as http_client:
            g_adapter = GoogleCalendarAdapter(client=http_client)
            m_adapter = MicrosoftGraphCalendarAdapter(client=http_client)
            app.engines["calendar"].set_adapter("google", g_adapter)
            app.engines["calendar"].set_adapter("microsoft", m_adapter)

            async with app.db.session_factory() as session:
                g_synced = await sync_external_calendar(
                    session,
                    USER,
                    g_id,
                    adapter=g_adapter,
                    time_min=datetime(2026, 10, 12, 0, 0, tzinfo=timezone.utc),
                    time_max=datetime(2026, 10, 13, 0, 0, tzinfo=timezone.utc),
                )
                assert len(g_synced) == 1 and g_synced[0].title == "Board Review"

                watch_info = await watch_external_calendar(
                    session, USER, g_id, "https://steer.example/webhooks/gcal", adapter=g_adapter
                )
                assert watch_info["resource_id"] == "res-99"

                m_synced = await sync_external_calendar(
                    session,
                    USER,
                    m_id,
                    adapter=m_adapter,
                    time_min=datetime(2026, 10, 12, 0, 0, tzinfo=timezone.utc),
                    time_max=datetime(2026, 10, 13, 0, 0, tzinfo=timezone.utc),
                )
                assert len(m_synced) == 1 and m_synced[0].title == "Design Sync"

                ms_sub = await m_adapter.watch_calendar(m_acct, webhook_url="https://steer.example/webhooks/ms")
                assert ms_watch_route.called
                assert ms_sub["subscription_id"] == "ms-sub-1"
                assert ms_sub["channel_id"] == "steer-ms-chan"
                assert ms_sub["resource"] == "/me/events"

            # External write via agent tool MUST require approval before POST happens
            fake_gateway.script = [
                reply(
                    tool_calls=[
                        tool_call(
                            "calendar_external_add",
                            {
                                "account_id": g_id,
                                "title": "Investor Lunch",
                                "starts_at": "2026-10-13T12:00:00Z",
                                "ends_at": "2026-10-13T13:00:00Z",
                            },
                            "ce1",
                        )
                    ]
                ),
                reply("Queued external calendar write for approval."),
            ]
            run_res = await app.runtime.run(USER, "Add Investor Lunch to my Google Calendar")
            assert len(run_res.approvals) == 1
            assert create_route.called is False

            approved = await app.approvals.approve(USER, run_res.approvals[0])
            assert approved.status == "executed"
            assert create_route.called is True


@pytest.mark.asyncio
async def test_calendar_agent_auto_tools_and_api(client, app, fake_gateway):
    # Agent AUTO tool adds local event
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "calendar_add",
                    {
                        "title": "Deep Work",
                        "starts_at": "2026-10-20T09:00:00Z",
                        "ends_at": "2026-10-20T11:00:00Z",
                    },
                    "ca1",
                )
            ]
        ),
        reply("Added Deep Work to your local calendar."),
    ]
    res = await app.runtime.run(USER, "Block 9 to 11am on Oct 20 for Deep Work")
    assert res.status == "completed"
    assert res.approvals == []

    # HTTP CRUD, conflicts & free/busy
    listed = await client.get(
        "/v1/calendar/events",
        params={"start_at": "2026-10-20T00:00:00Z", "end_at": "2026-10-21T00:00:00Z"},
    )
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    ev_id = listed.json()[0]["id"]

    conflicts = await client.get(
        "/v1/calendar/conflicts",
        params={"start_at": "2026-10-20T10:00:00Z", "end_at": "2026-10-20T10:30:00Z"},
    )
    assert conflicts.status_code == 200 and conflicts.json()["has_conflicts"] is True

    free = await client.get(
        "/v1/calendar/free",
        params={"start_at": "2026-10-20T08:00:00Z", "end_at": "2026-10-20T12:00:00Z", "min_minutes": 45},
    )
    assert free.status_code == 200
    assert len(free.json()["free_slots"]) == 2

    patched = await client.patch(f"/v1/calendar/events/{ev_id}", json={"title": "Focused Coding"})
    assert patched.status_code == 200 and patched.json()["title"] == "Focused Coding"

    deleted = await client.delete(f"/v1/calendar/events/{ev_id}")
    assert deleted.status_code == 200


@pytest.mark.asyncio
async def test_calendar_token_encryption_binding_422_redaction_and_legacy_migration(app, client, monkeypatch):
    await app.engines["scheduler"].stop()
    monkeypatch.delenv("STEER_SECRET_KEY", raising=False)
    app.settings.secret_key = ""

    # 1. Fail closed when connecting external calendar without STEER_SECRET_KEY
    secret_acc = "google-access-secret-111"
    secret_ref = "google-refresh-secret-222"
    r_no_key = await client.post(
        "/v1/calendar/accounts",
        json={
            "provider": "google",
            "access_token": secret_acc,
            "refresh_token": secret_ref,
            "account_email": "alice@gmail.com",
        },
    )
    assert r_no_key.status_code == 503
    assert r_no_key.headers.get("cache-control") == "no-store"
    assert secret_acc not in r_no_key.text
    assert secret_ref not in r_no_key.text
    async with app.db.session_factory() as s:
        assert (await s.get(ExternalCalendarAccount, "missing")) is None
        assert list((await s.execute(select(ExternalCalendarAccount))).scalars().all()) == []

    # 2. Sanitized 422 validation errors: never echo tokens or input/ctx, always no-store
    r_bad_field = await client.post(
        "/v1/calendar/accounts",
        json={"provider": "google", "access_token": secret_acc, "unexpected_secret": secret_ref},
    )
    assert r_bad_field.status_code == 422
    assert r_bad_field.headers.get("cache-control") == "no-store"
    assert secret_acc not in r_bad_field.text
    assert secret_ref not in r_bad_field.text
    for err in r_bad_field.json()["detail"]:
        assert "input" not in err and "ctx" not in err

    r_bad_json = await client.post(
        "/v1/calendar/accounts",
        content=f'{{"access_token": "{secret_acc}", malformed',
        headers={"Content-Type": "application/json"},
    )
    assert r_bad_json.status_code == 422
    assert r_bad_json.headers.get("cache-control") == "no-store"
    assert secret_acc not in r_bad_json.text

    # 3. Encrypted storage at rest + no-store + API redaction + cross-user/account binding enforcement
    fernet_key = Fernet.generate_key().decode()
    monkeypatch.setenv("STEER_SECRET_KEY", fernet_key)
    app.settings.secret_key = fernet_key

    r_ok = await client.post(
        "/v1/calendar/accounts",
        json={
            "provider": "google",
            "access_token": secret_acc,
            "refresh_token": secret_ref,
            "account_email": "alice@gmail.com",
            "calendar_id": "primary",
        },
    )
    assert r_ok.status_code == 201
    assert r_ok.headers.get("cache-control") == "no-store"
    assert secret_acc not in r_ok.text
    assert secret_ref not in r_ok.text
    acct_id = r_ok.json()["id"]

    async with app.db.session_factory() as s:
        db_acct = await s.get(ExternalCalendarAccount, acct_id)
        assert db_acct is not None
        assert db_acct.access_token.startswith("enc:v1:")
        assert db_acct.refresh_token is not None and db_acct.refresh_token.startswith("enc:v1:")
        assert secret_acc not in db_acct.access_token
        assert secret_ref not in db_acct.refresh_token
        assert (
            open_calendar_token(
                db_acct.access_token, user_id=USER, account_id=acct_id, field="access_token"
            )
            == secret_acc
        )
        # Transplant to wrong user / wrong account / wrong field must fail closed
        for bad_uid, bad_aid, bad_field in (
            ("other-user", acct_id, "access_token"),
            (USER, "other-acct", "access_token"),
            (USER, acct_id, "refresh_token"),
        ):
            try:
                open_calendar_token(
                    db_acct.access_token, user_id=bad_uid, account_id=bad_aid, field=bad_field
                )
                raise AssertionError("Tampered calendar binding must fail closed")
            except CalendarCredentialError as exc:
                assert exc.status_code == 503

        # Legacy plaintext row migrates in place on GET /v1/calendar/accounts
        legacy = ExternalCalendarAccount(
            user_id=USER,
            provider="microsoft",
            account_email="legacy@outlook.com",
            access_token="legacy-plain-ms-access",
            refresh_token="legacy-plain-ms-refresh",
            calendar_id="work",
        )
        s.add(legacy)
        await s.commit()
        legacy_id = legacy.id

    r_list = await client.get("/v1/calendar/accounts")
    assert r_list.status_code == 200
    assert r_list.headers.get("cache-control") == "no-store"
    assert "legacy-plain-ms-access" not in r_list.text
    async with app.db.session_factory() as s:
        migrated = await s.get(ExternalCalendarAccount, legacy_id)
        assert migrated is not None
        assert migrated.access_token.startswith("enc:v1:")
        assert migrated.refresh_token is not None and migrated.refresh_token.startswith("enc:v1:")
        assert (
            open_calendar_token(
                migrated.access_token, user_id=USER, account_id=legacy_id, field="access_token"
            )
            == "legacy-plain-ms-access"
        )


@pytest.mark.asyncio
async def test_calendar_g4_long_range_recurrence_count_until_and_dst(app):
    from datetime import datetime, timedelta, timezone
    from steer.calendar.models import CalendarEvent
    from steer.calendar.service import expand_event_occurrences

    # 1. Daily event 3+ years before query window (well beyond old 732-step cap) respects COUNT
    ev_daily = CalendarEvent(
        user_id=USER,
        title="Long Daily Standup",
        starts_at=datetime(2020, 1, 1, 9, 0, tzinfo=timezone.utc),
        ends_at=datetime(2020, 1, 1, 9, 30, tzinfo=timezone.utc),
        timezone="UTC",
        recurrence_rule="RRULE:FREQ=DAILY;COUNT=1200",
    )
    occ_in = expand_event_occurrences(
        ev_daily,
        datetime(2023, 3, 1, 0, 0, tzinfo=timezone.utc),
        datetime(2023, 3, 5, 0, 0, tzinfo=timezone.utc),
    )
    assert len(occ_in) == 4
    assert occ_in[0].starts_at == datetime(2023, 3, 1, 9, 0, tzinfo=timezone.utc)

    # Query after COUNT=1200 exhausted returns empty (2020-01-01 + 1200 days ~ 2023-04-15)
    occ_after = expand_event_occurrences(
        ev_daily,
        datetime(2024, 1, 1, 0, 0, tzinfo=timezone.utc),
        datetime(2024, 1, 5, 0, 0, tzinfo=timezone.utc),
    )
    assert occ_after == []

    # 2. Multi-year WEEKLY BYDAY expansion works 6 years after e_start
    ev_weekly = CalendarEvent(
        user_id=USER,
        title="Biweekly Lab",
        starts_at=datetime(2020, 1, 6, 10, 0, tzinfo=timezone.utc),
        ends_at=datetime(2020, 1, 6, 11, 0, tzinfo=timezone.utc),
        timezone="UTC",
        recurrence_rule="RRULE:FREQ=WEEKLY;BYDAY=MO,WE",
    )
    occ_w = expand_event_occurrences(
        ev_weekly,
        datetime(2026, 10, 4, 0, 0, tzinfo=timezone.utc),
        datetime(2026, 10, 11, 0, 0, tzinfo=timezone.utc),
    )
    assert len(occ_w) == 2
    assert [o.starts_at.weekday() for o in occ_w] == [0, 2]

    # 3. Wall-clock preservation across America/New_York spring-forward (2026-03-08 02:00)
    ev_dst = CalendarEvent(
        user_id=USER,
        title="NYC Morning Brief",
        starts_at=datetime(2026, 3, 7, 14, 0, tzinfo=timezone.utc),  # 09:00 EST (-05:00)
        ends_at=datetime(2026, 3, 7, 14, 30, tzinfo=timezone.utc),
        timezone="America/New_York",
        recurrence_rule="RRULE:FREQ=DAILY",
    )
    occ_dst = expand_event_occurrences(
        ev_dst,
        datetime(2026, 3, 7, 0, 0, tzinfo=timezone.utc),
        datetime(2026, 3, 10, 0, 0, tzinfo=timezone.utc),
    )
    assert [o.starts_at.hour for o in occ_dst] == [14, 13, 13]
