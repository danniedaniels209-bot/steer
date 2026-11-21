"""Slash commands (/help, /model, /tools, /skill, /skill-creator, /<skill>) and saved skills."""

import pytest

from tests.conftest import reply, tool_call

SKILL = {"name": "weekly-report", "title": "Weekly shop report", "description": "Use when the person wants their weekly shop summary.",
         "instructions": "1. Get this week's sales. 2. List the 3 best sellers. 3. Make a one-page PDF."}


@pytest.mark.asyncio
async def test_non_ai_commands(client, fake_gateway):
    calls = len(fake_gateway.calls)
    h = (await client.post("/v1/agent/command", json={"text": "/help"})).json()
    assert h["kind"] == "help" and {c["name"] for c in h["commands"]} >= {"model", "skill", "skill-creator", "tools"}
    t = (await client.post("/v1/agent/command", json={"text": "/tools calendar"})).json()
    names = {x["name"] for x in t["tools"]}
    assert t["kind"] == "tools" and "calendar_list" in names and "finance_add_expense" not in names
    assert (await client.post("/v1/agent/command", json={"text": "/new"})).json() == {"kind": "new_chat"}
    assert (await client.post("/v1/agent/command", json={"text": "/voice"})).json() == {"kind": "open_voice"}
    assert len(fake_gateway.calls) == calls  # none of these call the AI
    assert (await client.post("/v1/agent/command", json={"text": "hello"})).status_code == 422


@pytest.mark.asyncio
async def test_model_command_lists_and_sets_saved_models(client):
    m = (await client.post("/v1/agent/command", json={"text": "/model"})).json()
    ids = [x["id"] for x in m["saved"]]
    assert m["kind"] == "models" and ids[:2] == ["smart", "fast"]
    ok = (await client.post("/v1/agent/command", json={"text": "/model fast"})).json()
    assert ok == {"kind": "model_set", "model": "fast", "label": "Fast (quicker, cheaper)", "scope": "chat"}
    bad = await client.post("/v1/agent/command", json={"text": "/model gpt-99"})
    assert bad.status_code == 422 and "saved" in bad.json()["detail"]
    d = (await client.post("/v1/agent/command", json={"text": "/model smart --default"})).json()
    assert d["scope"] == "default"


@pytest.mark.asyncio
async def test_skills_crud_and_reserved_names(client):
    r = await client.post("/v1/skills", json=SKILL)
    assert r.status_code == 201 and r.json()["command"] == "/weekly-report"
    sid = r.json()["id"]
    assert (await client.post("/v1/skills", json=SKILL)).status_code == 422  # duplicate name
    assert (await client.post("/v1/skills", json={**SKILL, "name": "model"})).status_code == 422  # built-in
    assert (await client.post("/v1/skills", json={**SKILL, "name": "Bad Name"})).status_code == 422
    assert [x["name"] for x in (await client.get("/v1/skills")).json()] == ["weekly-report"]
    menu = (await client.get("/v1/agent/commands")).json()
    assert menu["skills"][0]["usage"] == "/weekly-report [request]"
    assert (await client.patch(f"/v1/skills/{sid}", json={"enabled": False})).json()["enabled"] is False
    assert (await client.get("/v1/agent/commands")).json()["skills"] == []
    assert (await client.delete(f"/v1/skills/{sid}")).status_code == 204


@pytest.mark.asyncio
async def test_slash_skill_runs_with_its_instructions_and_steer_sees_the_list(client, fake_gateway):
    await client.post("/v1/skills", json=SKILL)
    fake_gateway.script = [reply("Here is your weekly report.")]
    r = (await client.post("/v1/agent/command", json={"text": "/weekly-report for last week"})).json()
    assert r["kind"] == "run" and r["command"] == "/weekly-report" and r["result"]["status"] == "completed"
    system = fake_gateway.calls[-1]["messages"][0]["content"]
    assert "List the 3 best sellers" in system and "/weekly-report command" in system
    assert "- weekly-report: Use when the person wants their weekly shop summary." in system
    assert fake_gateway.calls[-1]["messages"][-1]["content"] == "for last week"
    same = (await client.post("/v1/agent/command", json={"text": "/skill weekly-report"})).json()
    assert same["kind"] == "run"
    assert (await client.post("/v1/agent/command", json={"text": "/nope"})).status_code == 404
    uses = (await client.get("/v1/skills")).json()[0]["uses"]
    assert uses == 2


@pytest.mark.asyncio
async def test_steer_creating_a_skill_needs_approval_and_skill_use_loads_it(client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("skill_create", SKILL)]), reply("Drafted; waiting for your approval.")]
    r = (await client.post("/v1/agent/command", json={"text": "/skill-creator a weekly shop report"})).json()
    run = r["result"]
    assert r["command"] == "/skill-creator" and run["approvals"]  # queued, not saved
    assert "skill creator" in fake_gateway.calls[0]["messages"][0]["content"].lower()
    assert (await client.get("/v1/skills")).json() == []
    ap = await client.post(f"/v1/approvals/{run['approvals'][0]}/approve", json={})
    assert ap.status_code == 200, ap.text
    saved = (await client.get("/v1/skills")).json()
    assert saved[0]["name"] == "weekly-report" and saved[0]["created_by"] == "steer"

    fake_gateway.script = [reply(tool_calls=[tool_call("skill_use", {"name": "weekly-report"})]), reply("Done.")]
    out = (await client.post("/v1/agent/run", json={"goal": "do my weekly report"})).json()
    loaded = out["tool_calls"][0]["result"]
    assert "List the 3 best sellers" in loaded["instructions"]


@pytest.mark.asyncio
async def test_skill_use_is_agent_only(client):
    assert (await client.post("/v1/tools/skill_use/run", json={"arguments": {"name": "x"}})).status_code == 404
