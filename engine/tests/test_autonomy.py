"""Autonomy dial: levels per area, enforced through the runtime policy hook."""

import pytest

from steer.agent.policy import PolicyRequest, Verdict
from steer.autonomy import service as au

from .conftest import USER, reply, tool_call


def req(tool, engine, mode="background"):
    return PolicyRequest(user_id=USER, tool_name=tool, engine=engine, permission="auto", arguments={}, mode=mode, run_id=None)


def test_classification():
    assert au.area_for("tools", "message_draft") == "messages"
    assert au.area_for("tools", "tasks_add") == "tasks"
    assert au.area_for("tools", "calc_quotation") is None
    assert au.area_for("finance", "finance_add_expense") == "money"
    assert au.area_for("search", "web_search") is None
    assert au.is_read_only("tasks_list") and au.is_read_only("finance_monthly_report") and au.is_read_only("calendar_find_free")
    assert not au.is_read_only("tasks_add") and not au.is_read_only("finance_add_expense")


def test_decision_matrix():
    assert au.decide("off", req("tasks_list", "tools", "interactive"), "tasks").verdict == Verdict.DENY
    assert au.decide("suggest", req("tasks_add", "tools", "interactive"), "tasks").verdict == Verdict.ALLOW  # user asked
    assert au.decide("suggest", req("tasks_add", "tools"), "tasks").verdict == Verdict.DENY
    assert au.decide("suggest", req("tasks_list", "tools"), "tasks").verdict == Verdict.ALLOW
    assert au.decide("draft", req("tasks_add", "tools"), "tasks").verdict == Verdict.REQUIRE_APPROVAL
    assert au.decide("draft", req("message_draft", "tools"), "messages").verdict == Verdict.ALLOW
    assert au.decide("approve", req("tasks_add", "tools"), "tasks").verdict == Verdict.ALLOW
    assert au.decide("act", req("tasks_add", "tools"), "tasks").verdict == Verdict.ALLOW


@pytest.mark.asyncio
async def test_defaults_and_set(app):
    async with app.db.session_factory() as s:
        lv = await au.get_levels(s, USER)
        assert lv["money"].level == "draft" and lv["money"].is_default and lv["tasks"].level == "approve"
        out = await au.set_levels(s, USER, {"tasks": "suggest"})
        assert out["tasks"].level == "suggest" and not out["tasks"].is_default
        with pytest.raises(ValueError):
            await au.set_levels(s, USER, {"tasks": "yolo"})
        with pytest.raises(ValueError):
            await au.set_levels(s, USER, {"moon": "off"})
        await s.commit()


@pytest.mark.asyncio
async def test_policy_enforced_in_background_runs(app, fake_gateway):
    assert "autonomy" in app.engines
    async with app.db.session_factory() as s:
        await au.set_levels(s, USER, {"tasks": "draft"})
        await s.commit()
    fake_gateway.script = [reply(tool_calls=[tool_call("tasks_add", {"title": "Call Kola"})]), reply("queued")]
    r = await app.runtime.run(USER, "plan tomorrow", mode="background")
    assert len(r.approvals) == 1  # tasks_add is normally AUTO; "draft" level makes it wait

    # the same request made directly by the user in chat runs immediately
    fake_gateway.script = [reply(tool_calls=[tool_call("tasks_add", {"title": "Call Kola"})]), reply("done")]
    r2 = await app.runtime.run(USER, "add a task to call Kola", mode="interactive")
    assert not r2.approvals and r2.tool_calls[0]["result"]["task"]["title"] == "Call Kola"

    # off blocks even direct requests
    async with app.db.session_factory() as s:
        await au.set_levels(s, USER, {"tasks": "off"})
        await s.commit()
    fake_gateway.script = [reply(tool_calls=[tool_call("tasks_list", {})]), reply("ok")]
    r3 = await app.runtime.run(USER, "list tasks", mode="interactive")
    assert "switched off" in r3.tool_calls[0]["result"]["error"]


@pytest.mark.asyncio
async def test_autonomy_api(client):
    r = await client.get("/v1/autonomy")
    assert r.status_code == 200 and {a["area"] for a in r.json()["areas"]} >= {"email", "money", "shop"}
    r = await client.put("/v1/autonomy", json={"money": "off", "shop": "act"})
    levels = {a["area"]: a["level"] for a in r.json()["areas"]}
    assert levels["money"] == "off" and levels["shop"] == "act"
    assert (await client.put("/v1/autonomy", json={"money": "max"})).status_code == 422
    r = await client.post("/v1/autonomy/reset")
    assert {a["area"]: a["level"] for a in r.json()["areas"]}["money"] == "draft"
