"""Onboarding interview, learning from approvals, and the opportunity finder. No real network."""

from datetime import datetime, timedelta, timezone

import httpx
import pytest
import respx

from steer.agent.tools import ToolInputError
from steer.onboarding import service as ob
from steer.opportunities import service as op
from steer.opportunities.models import OpportunityWatch

from .conftest import USER, reply, tool_call


# ---------- onboarding ----------

def test_validation_rules():
    assert ob.validate(ob.QMAP["timezone"], "Africa/Lagos") == "Africa/Lagos"
    with pytest.raises(ob.AnswerError):
        ob.validate(ob.QMAP["timezone"], "Lagos time")
    assert ob.validate(ob.QMAP["currency"], "ngn") == "NGN"
    assert ob.validate(ob.QMAP["quiet"], {"start": 22, "end": 7}) == {"start": 22, "end": 7}
    with pytest.raises(ob.AnswerError):
        ob.validate(ob.QMAP["quiet"], {"start": 7, "end": 7})
    assert ob.validate(ob.QMAP["briefing"], "6:30") == "06:30"
    assert ob.validate(ob.QMAP["goals"], ["shop", "money", "shop"]) == ["money", "shop"]
    assert ob.validate(ob.QMAP["work"], "") is None  # optional


@pytest.mark.asyncio
async def test_full_interview_writes_everywhere(app, client):
    r = await client.get("/v1/onboarding")
    assert r.json()["next_question"]["id"] == "name" and r.json()["progress"]["total"] == len(ob.QUESTIONS)
    answers = {
        "name": "Dan", "role": "business owner", "work": "I run a print shop", "goals": ["shop", "money"],
        "timezone": "Africa/Lagos", "currency": "NGN", "quiet": {"start": 22, "end": 6}, "briefing": "06:30",
        "autonomy": "careful", "voice": {"tone": "friendly and direct", "sample": "We print fast. No stress."},
    }
    for qid, val in answers.items():
        r = await client.post("/v1/onboarding/answer", json={"question_id": qid, "answer": val})
        assert r.status_code == 200, (qid, r.text)
    assert r.json()["next_question"] is None
    bad = await client.post("/v1/onboarding/answer", json={"question_id": "currency", "answer": "naira"})
    assert bad.status_code == 422

    done = (await client.post("/v1/onboarding/finish")).json()
    assert done["status"] == "completed"
    applied = done["applied"]
    assert applied["memory"] >= 7 and applied["voice"] is True and applied["autonomy"] == "careful"
    assert "errors" not in applied, applied.get("errors")

    mem = (await client.get("/v1/memory")).json()
    texts = " ".join(m.get("content", "") for m in (mem if isinstance(mem, list) else mem.get("items", mem.get("memories", []))))
    assert "Dan" in texts and "print shop" in texts
    prof = (await client.get("/v1/templates/profile")).json()
    assert prof["currency"] == "NGN" and prof["preferred_name"] == "Dan"
    levels = {a["area"]: a["level"] for a in (await client.get("/v1/autonomy")).json()["areas"]}
    assert levels["tasks"] == "draft" and levels["habits"] == "approve"
    voice = (await client.get("/v1/content/voice")).json()
    assert voice["tone"] == "friendly and direct"
    prefs = (await client.get("/v1/notifications/prefs")).json()
    assert prefs.get("quiet_start_hour") == 22 and prefs.get("timezone") == "Africa/Lagos"
    scheds = (await client.get("/v1/scheduler/schedules")).json()
    items = scheds if isinstance(scheds, list) else scheds.get("schedules", scheds.get("items", []))
    assert any(sc.get("name") == "Morning briefing" for sc in items)


@pytest.mark.asyncio
async def test_skip_and_restart(client):
    r = await client.post("/v1/onboarding/skip", json={"question_id": "name"})
    assert "name" in r.json()["skipped"] and r.json()["next_question"]["id"] == "role"
    r = await client.post("/v1/onboarding/restart")
    assert r.json()["skipped"] == [] and r.json()["next_question"]["id"] == "name"


@pytest.mark.asyncio
async def test_learns_from_rejection_and_edit(app, client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("message_send", {"draft_id": "x"})]), reply("queued")]
    run = await app.runtime.run(USER, "send", mode="interactive")
    await app.approvals.reject(USER, run.approvals[0], note="too pushy, wait a week")
    from steer.memory.service import list_memories

    async with app.db.session_factory() as s:
        mems = await list_memories(s, USER)
    assert any("declined" in m.content and "too pushy" in m.content for m in mems)


# ---------- opportunities ----------

FEED = """<?xml version="1.0"?><rss version="2.0"><channel><title>Jobs</title>
<item><title>Senior Graphic Designer (Remote)</title><link>https://jobs.example.com/1</link>
<description>Brand design, Figma, print. Deadline: 30 November 2026.</description><pubDate>Fri, 13 Nov 2026 09:00:00 GMT</pubDate></item>
<item><title>Accountant</title><link>https://jobs.example.com/2</link><description>IFRS audit</description></item>
<item><title>Design scholarship for students</title><link>https://jobs.example.com/3</link><description>apply now</description></item>
<item><title>Junior graphic designer, Lagos, unpaid internship</title><link>https://jobs.example.com/4</link><description>graphic design</description></item>
</channel></rss>"""


def test_parse_feed_and_score():
    items = op.parse_feed(FEED, "https://jobs.example.com/feed")
    assert len(items) == 4 and items[0]["deadline_text"].startswith("30 November")
    w = OpportunityWatch(user_id=USER, kind="job", query="graphic designer", keywords=["figma"], exclude=["unpaid"], location="Lagos", min_score=0.35)
    now = datetime(2026, 11, 14, tzinfo=timezone.utc)
    s1, r1 = op.score(items[0], w, now)
    s2, _ = op.score(items[1], w, now)
    s4, r4 = op.score(items[3], w, now)
    assert s1 > 0.7 and "posted this week" in r1 and s2 < 0.35 and s4 == 0.0 and r4[0].startswith("excluded")


@pytest.mark.asyncio
async def test_blocked_kinds_and_queries(app):
    async with app.db.session_factory() as s:
        with pytest.raises(ToolInputError):
            await op.add_watch(s, USER, {"kind": "scholarship", "query": "masters"})
        with pytest.raises(ToolInputError):
            await op.add_watch(s, USER, {"kind": "grant", "query": "scholarship for nursing"})
        with pytest.raises(ToolInputError):
            await op.add_watch(s, USER, {"kind": "job", "query": "designer", "feeds": ["http://127.0.0.1/feed"]})


@pytest.mark.asyncio
@respx.mock
async def test_check_watch_end_to_end(app, client, monkeypatch):
    import steer.opportunities.service as svc

    monkeypatch.setattr(svc, "validate_url", lambda u: u)  # no real DNS in tests
    respx.get("https://jobs.example.com/feed").mock(return_value=httpx.Response(200, text=FEED, headers={"content-type": "application/rss+xml"}))
    r = await client.post("/v1/opportunities/watches", json={"kind": "job", "query": "graphic designer", "keywords": ["figma"], "exclude": ["unpaid"], "feeds": ["https://jobs.example.com/feed"], "use_web_search": False})
    assert r.status_code == 201
    res = (await client.post("/v1/opportunities/check")).json()
    titles = [o["title"] for o in res["new"]]
    assert titles == ["Senior Graphic Designer (Remote)"]  # accountant too weak, scholarship blocked, unpaid excluded
    again = (await client.post("/v1/opportunities/check")).json()
    assert again["new"] == []  # deduplicated
    opp_id = (await client.get("/v1/opportunities")).json()[0]["id"]
    r = await client.post(f"/v1/opportunities/{opp_id}/status", json={"status": "saved"})
    assert r.json()["status"] == "saved"


@pytest.mark.asyncio
async def test_engines_loaded(app):
    assert {"autonomy", "onboarding", "opportunities"} <= set(app.engines)
    assert not {k: v for k, v in app.engine_errors.items() if k in ("autonomy", "onboarding", "opportunities")}
