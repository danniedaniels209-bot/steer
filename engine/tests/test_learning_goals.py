"""Unit and integration tests for Learning Goals and YouTube Transcripts (education/study)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import select

from steer.education import service
from steer.education.models import EduLearningGoal
from steer.education.youtube import extract_video_id, fetch_youtube_transcript
from steer.tools import tasks
from tests.conftest import USER, reply, tool_call


# ---------------------------------------------------------------------------
# YouTube Transcript Unit & Async Tests (No Network)
# ---------------------------------------------------------------------------


def test_youtube_url_id_extraction_and_host_validation():
    # Valid allowed domains
    assert extract_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share") == "dQw4w9WgXcQ"
    assert extract_video_id("https://music.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://www.youtube.com/shorts/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://www.youtube.com/embed/dQw4w9WgXcQ") == "dQw4w9WgXcQ"

    # Non-YouTube hosts and malicious URLs refused
    with pytest.raises(ValueError, match="not a permitted YouTube domain"):
        extract_video_id("https://vimeo.com/12345678901")

    with pytest.raises(ValueError, match="not a permitted YouTube domain"):
        extract_video_id("https://notyoutube.com/watch?v=dQw4w9WgXcQ")

    with pytest.raises(ValueError, match="not a permitted YouTube domain"):
        extract_video_id("http://127.0.0.1/watch?v=dQw4w9WgXcQ")

    with pytest.raises(ValueError, match="Userinfo"):
        extract_video_id("https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ")

    with pytest.raises(ValueError, match="Invalid URL scheme"):
        extract_video_id("ftp://youtube.com/watch?v=dQw4w9WgXcQ")


@pytest.mark.asyncio
async def test_youtube_transcript_fetch_success():
    fake_snippets = [
        {"text": "Welcome to Python basics.", "start": 0.0, "duration": 3.5},
        {"text": "Variables store information in memory.", "start": 3.5, "duration": 4.0},
        {"text": "Let us write our first function.", "start": 7.5, "duration": 5.0},
    ]
    mock_fetched = MagicMock()
    mock_fetched.to_raw_data.return_value = fake_snippets
    mock_fetched.__iter__.return_value = fake_snippets

    from steer.education.youtube import get_youtube_transcript

    with patch("youtube_transcript_api.YouTubeTranscriptApi.fetch", return_value=mock_fetched, create=True):
        res = await get_youtube_transcript("https://www.youtube.com/watch?v=dQw4w9WgXcQ")

    assert res["video_id"] == "dQw4w9WgXcQ"
    assert res["snippet_count"] == 3
    assert res["duration_seconds"] == 12.5
    assert "Variables store information in memory." in res["text"]
    assert res["source"] == "youtube_captions"


@pytest.mark.asyncio
async def test_youtube_transcript_fetch_disabled_or_blocked():
    from youtube_transcript_api import TranscriptsDisabled
    from steer.education.youtube import get_youtube_transcript

    with patch("youtube_transcript_api.YouTubeTranscriptApi.fetch", side_effect=TranscriptsDisabled("dQw4w9WgXcQ"), create=True):
        with pytest.raises(ValueError) as exc:
            await get_youtube_transcript("https://www.youtube.com/watch?v=dQw4w9WgXcQ")

    assert "Captions are not available" in str(exc.value)
    assert "upload your own recording for Groq transcription" in str(exc.value)


@pytest.mark.asyncio
async def test_youtube_transcript_timeout_non_blocking():
    import time
    from steer.education.youtube import get_youtube_transcript

    def slow_fetch(*args, **kwargs):
        time.sleep(0.5)
        return []

    with patch("youtube_transcript_api.YouTubeTranscriptApi.fetch", side_effect=slow_fetch, create=True):
        with pytest.raises(ValueError, match="Timed out after 0.05s"):
            await get_youtube_transcript("https://www.youtube.com/watch?v=dQw4w9WgXcQ", timeout_seconds=0.05)


# ---------------------------------------------------------------------------
# Learning Goal Service & End-to-End Tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_learning_goal_creation_and_task_planning(app):
    async with app.db.session_factory() as s:
        goal = await service.create_learning_goal(
            s,
            USER,
            goal="Pass ICAN Skills exam",
            deadline="in 10 days",
            course={
                "name": "Financial Reporting & Ethics",
                "institution": "ICAN",
                "level": "Skills Level",
                "syllabus": "1. Conceptual Framework\n2. Tangible Assets\n3. Financial Instruments\n4. Group Accounts",
            },
            resources=[
                {"kind": "book", "title": "ICAN Study Pack 2026", "author": "ICAN"},
                {"kind": "youtube", "title": "IAS 16 Property Plant & Equipment", "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"},
            ],
            target_daily_minutes=60,
            schedule_study_blocks=True,
        )
        await s.commit()

        assert goal.id is not None
        assert goal.goal == "Pass ICAN Skills exam"
        assert len(goal.resources) == 2
        assert goal.resources[0]["id"] == "res_1"

        milestones = goal.plan["milestones"]
        assert len(milestones) == 10  # 10 days planned
        # Verify day 1 task was created in tasks table
        task_id = milestones[0]["task_id"]
        assert task_id is not None

        t_stmt = select(tasks.Task).where(tasks.Task.id == task_id)
        task_rec = (await s.execute(t_stmt)).scalars().first()
        assert task_rec is not None
        assert "Day 1" in task_rec.title
        assert task_rec.source == "agent"

        # Check progress
        progress = await service.get_goal_progress(s, USER, goal.id)
        assert progress["goal_id"] == goal.id
        assert progress["progress"]["total_tasks"] == 10
        assert progress["progress"]["completed_tasks"] == 0
        assert progress["progress"]["on_track"] is True


@pytest.mark.asyncio
async def test_learning_goal_progress_and_replan(app):
    async with app.db.session_factory() as s:
        goal = await service.create_learning_goal(
            s,
            USER,
            goal="Learn Python Basics",
            deadline="in 5 days",
            course={"syllabus": "Variables\nLoops\nFunctions\nClasses"},
            resources=[{"kind": "website", "title": "Python Docs", "url": "https://docs.python.org"}],
        )
        await s.commit()

        milestones = goal.plan["milestones"]
        task1_id = milestones[0]["task_id"]

        # Mark Day 1 task as completed in tasks table
        t_stmt = select(tasks.Task).where(tasks.Task.id == task1_id)
        t1 = (await s.execute(t_stmt)).scalars().first()
        t1.status = "done"
        s.add(t1)
        await s.commit()

        # Re-fetch via get_learning_goal: should sync status
        synced_goal = await service.get_learning_goal(s, USER, goal.id)
        data = synced_goal.to_dict()
        assert data["progress"]["completed_tasks"] == 1
        assert data["progress"]["completion_pct"] == 20.0

        # Simulate Day 2 task missed by backdating its due date
        task2_id = milestones[1]["task_id"]
        t2_stmt = select(tasks.Task).where(tasks.Task.id == task2_id)
        t2 = (await s.execute(t2_stmt)).scalars().first()
        t2.due_at = datetime.now(timezone.utc) - timedelta(days=2)
        s.add(t2)
        milestones[1]["date"] = (datetime.now(timezone.utc) - timedelta(days=2)).date().isoformat()
        synced_goal.plan["milestones"] = milestones
        s.add(synced_goal)
        await s.commit()

        # Progress should now show behind
        prog = await service.get_goal_progress(s, USER, goal.id)
        assert prog["progress"]["overdue_tasks"] >= 1
        assert prog["progress"]["on_track"] is False
        assert prog["progress"]["pace_status"] == "behind"

        # Now trigger replan
        replan_res = await service.replan_learning_goal(s, USER, goal.id)
        await s.commit()

        assert replan_res["goal_id"] == goal.id
        assert len(replan_res["changes"]) > 0
        # Verification: new dates are in the future
        for ch in replan_res["changes"]:
            assert ch["new_date"] >= datetime.now(timezone.utc).date().isoformat()


@pytest.mark.asyncio
async def test_learning_goal_api_routes(client):
    # 1. POST /v1/education/goals
    create_resp = await client.post(
        "/v1/education/goals",
        json={
            "goal": "Pass CFA Level 1",
            "deadline": (datetime.now(timezone.utc) + timedelta(days=20)).date().isoformat(),
            "course": {"name": "CFA Level 1", "level": "Level 1"},
            "resources": [{"kind": "book", "title": "CFA Curriculum 2026"}],
            "target_daily_minutes": 45,
        },
    )
    assert create_resp.status_code == 200, create_resp.text
    goal_data = create_resp.json()
    goal_id = goal_data["id"]
    assert goal_data["goal"] == "Pass CFA Level 1"
    assert goal_data["days_left"] >= 19

    # 2. GET /v1/education/goals
    list_resp = await client.get("/v1/education/goals")
    assert list_resp.status_code == 200
    assert any(g["id"] == goal_id for g in list_resp.json())

    # 3. GET /v1/education/goals/{goal_id}
    get_resp = await client.get(f"/v1/education/goals/{goal_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == goal_id

    # 4. POST /v1/education/goals/{goal_id}/resources
    res_resp = await client.post(
        f"/v1/education/goals/{goal_id}/resources",
        json={"kind": "document", "title": "Formula Sheet", "document_id": "doc_456"},
    )
    assert res_resp.status_code == 200
    assert len(res_resp.json()["resources"]) == 2

    # 5. GET /v1/education/goals/{goal_id}/progress
    prog_resp = await client.get(f"/v1/education/goals/{goal_id}/progress")
    assert prog_resp.status_code == 200
    assert prog_resp.json()["progress"]["total_tasks"] > 0

    # 6. POST /v1/education/goals/{goal_id}/replan
    replan_resp = await client.post(f"/v1/education/goals/{goal_id}/replan", json={})
    assert replan_resp.status_code == 200
    assert replan_resp.json()["goal_id"] == goal_id


@pytest.mark.asyncio
async def test_youtube_transcript_api_route(client):
    fake_snippets = [
        {"text": "Intro to Data Science.", "start": 0.0, "duration": 2.0},
        {"text": "Pandas DataFrames.", "start": 2.0, "duration": 3.0},
    ]
    mock_fetched = MagicMock()
    mock_fetched.to_raw_data.return_value = fake_snippets
    mock_fetched.__iter__.return_value = fake_snippets

    with patch("youtube_transcript_api.YouTubeTranscriptApi.fetch", return_value=mock_fetched, create=True):
        resp = await client.post(
            "/v1/education/youtube/transcript",
            json={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"},
        )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["video_id"] == "dQw4w9WgXcQ"
    assert data["snippet_count"] == 2
    assert "Pandas DataFrames." in data["text"]

    # Refuse non-YouTube domain with 400
    bad_resp = await client.post(
        "/v1/education/youtube/transcript",
        json={"url": "https://vimeo.com/12345678901"},
    )
    assert bad_resp.status_code == 400
    assert "not a permitted YouTube domain" in bad_resp.text


@pytest.mark.asyncio
async def test_direct_tools_execution_for_learning_goals(client):
    # Direct tool execution via /v1/tools/{name}/run
    resp = await client.post(
        "/v1/tools/edu_goal_create/run",
        json={
            "arguments": {
                "goal": "Learn SQL",
                "deadline": "in 7 days",
                "course": {"syllabus": "SELECT\nJOIN\nGROUP BY"},
            },
            "confirm": True,
        },
    )
    assert resp.status_code == 200, resp.text
    res = resp.json()
    assert res["ok"] is True
    goal_id = res["result"]["goal"]["id"]

    # Direct tool execution for progress
    p_resp = await client.post(
        "/v1/tools/edu_goal_progress/run",
        json={"arguments": {"goal_id": goal_id}},
    )
    assert p_resp.status_code == 200
    assert p_resp.json()["result"]["goal_id"] == goal_id

    # Direct tool execution for plan
    plan_resp = await client.post(
        "/v1/tools/edu_goal_plan/run",
        json={"arguments": {"goal_id": goal_id}},
    )
    assert plan_resp.status_code == 200
    assert "milestones" in plan_resp.json()["result"]["goal"]["plan"]

    # Direct tool execution for replan
    replan_resp = await client.post(
        "/v1/tools/edu_goal_replan/run",
        json={"arguments": {"goal_id": goal_id}},
    )
    assert replan_resp.status_code == 200
    assert replan_resp.json()["result"]["goal_id"] == goal_id
