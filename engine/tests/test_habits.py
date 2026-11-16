"""Tests for steer.habits: streaks (daily & weekly), check-ins, briefing section injection, tools, and HTTP API."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from steer.briefing.service import gather_briefing_context, generate_briefing
from steer.habits import service
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_daily_and_weekly_streaks_and_gap_reset(app) -> None:
    await app.engines["scheduler"].stop()
    base = datetime(2026, 11, 10, 9, 0, tzinfo=timezone.utc)

    async with app.db.session_factory() as s:
        daily = await service.create_habit(s, USER, "Read 20 pages", cadence="daily", target_per_period=1)
        weekly = await service.create_habit(s, USER, "Long run", cadence="weekly", target_per_period=2)

        # 3 consecutive daily logs ending Nov 10 -> streak 3
        for day in (8, 9, 10):
            await service.log_completion(
                s,
                USER,
                daily.id,
                completed_at=datetime(2026, 11, day, 10, 0, tzinfo=timezone.utc),
                now=base,
            )
        assert daily.current_streak == 3
        assert daily.longest_streak == 3

        # Simulate checking on Nov 12 (2 days later, Nov 11 skipped) -> current_streak breaks to 0, longest remains 3
        later = datetime(2026, 11, 12, 10, 0, tzinfo=timezone.utc)
        stats_after_gap = await service.get_habit_stats(s, USER, now=later)
        daily_stat = next(h for h in stats_after_gap["habits"] if h["id"] == daily.id)
        assert daily_stat["current_streak"] == 0
        assert daily_stat["longest_streak"] == 3

        # Weekly target=2 across consecutive ISO weeks (W45 and W46 of 2026)
        # 2026-11-02 (Mon W45), 2026-11-05 (Thu W45), 2026-11-09 (Mon W46), 2026-11-12 (Thu W46)
        for day in (2, 5, 9, 12):
            await service.log_completion(
                s,
                USER,
                weekly.id,
                completed_at=datetime(2026, 11, day, 8, 0, tzinfo=timezone.utc),
                now=later,
            )
        assert weekly.current_streak == 2
        assert weekly.longest_streak == 2
        await s.commit()


@pytest.mark.asyncio
async def test_habit_checkins_briefing_injection_tools_and_api(app, client, fake_gateway) -> None:
    await app.engines["scheduler"].stop()
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call("habits_add", {"title": "Meditate", "cadence": "daily", "reminder_hour": 8}),
            ]
        ),
        reply("Created daily habit Meditate."),
        reply(
            tool_calls=[
                tool_call("habits_log", {"habit": "Meditate", "notes": "10 minutes breathwork"}),
            ]
        ),
        reply("Logged Meditate completion."),
    ]

    r1 = await app.runtime.run(USER, "Add a daily habit Meditate at 8am")
    assert r1.status == "completed"

    async with app.db.session_factory() as s:
        # Uncompleted Meditate triggers check-in at 09:00 UTC
        now_morning = datetime(2026, 11, 14, 9, 0, tzinfo=timezone.utc)
        sent = await service.send_habit_checkins(s, USER, now=now_morning, respect_hour=True)
        assert len(sent) == 1
        assert "Meditate" in sent[0]["title"]

        # Create a second uncompleted habit via HTTP API and test briefing injection
        await s.commit()

    resp = await client.post(
        "/v1/habits",
        json={"title": "Stretch", "cadence": "daily", "target_per_period": 1, "reminder_hour": 20},
    )
    assert resp.status_code == 200, resp.text
    stretch_id = resp.json()["id"]

    # Complete Meditate via agent tool
    r2 = await app.runtime.run(USER, "Log Meditate for today")
    assert r2.status == "completed"

    async with app.db.session_factory() as s:
        snap = await gather_briefing_context(s, USER, kind="evening", now=datetime(2026, 11, 14, 19, 0, tzinfo=timezone.utc))
        assert "habit_stats" in snap
        assert snap["habit_stats"]["total_active"] == 2

        briefing = await generate_briefing(
            s,
            USER,
            kind="evening",
            gateway=None,
            notify=False,
            now=datetime(2026, 11, 14, 19, 0, tzinfo=timezone.utc),
        )
        assert "Habits:" in briefing.summary
        await s.commit()

    # Complete Stretch via HTTP API & check stats + archive
    log_resp = await client.post(f"/v1/habits/{stretch_id}/log", json={"notes": "Evening stretch"})
    assert log_resp.status_code == 200
    assert log_resp.json()["habit"]["current_streak"] >= 1

    stats_resp = await client.get("/v1/habits/stats")
    assert stats_resp.status_code == 200
    assert stats_resp.json()["completed_this_period"] >= 1

    logs_resp = await client.get(f"/v1/habits/{stretch_id}/logs")
    assert logs_resp.status_code == 200
    assert len(logs_resp.json()["logs"]) == 1

    del_resp = await client.delete(f"/v1/habits/{stretch_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["archived"] is True


@pytest.mark.asyncio
async def test_habits_g4_input_bounds(client):
    assert (await client.post("/v1/habits", json={"title": "H" * 201})).status_code == 422
    assert (await client.post("/v1/habits", json={"title": "Read", "description": "d" * 5001})).status_code == 422
    ok = await client.post("/v1/habits", json={"title": "Hydrate"})
    assert ok.status_code == 200
    hid = ok.json()["id"]
    assert (await client.post(f"/v1/habits/{hid}/log", json={"notes": "x" * 5001})).status_code == 422
