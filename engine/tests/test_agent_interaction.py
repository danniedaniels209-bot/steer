"""STEER asks the user (ask_user) and keeps its own to-do list (plan_update)."""

import pytest

from tests.conftest import reply, tool_call


@pytest.mark.asyncio
async def test_ask_user_pauses_the_run_and_the_answer_continues_it(app, client, fake_gateway):
    fake_gateway.script = [
        reply(tool_calls=[tool_call("ask_user", {"question": "Which class is the quiz for?",
                                                 "options": ["SS1 Biology", "SS2 Biology"], "allow_other": False,
                                                 "why": "The questions depend on the syllabus"}),
                          tool_call("tasks_add", {"title": "should not run"}, "call_2")]),
        reply("Made the SS2 Biology quiz."),
    ]
    r = (await client.post("/v1/agent/run", json={"goal": "Make a quiz"})).json()
    assert r["status"] == "needs_input" and r["needs_input"] is True
    assert r["question"] == {"question": "Which class is the quiz for?", "options": ["SS1 Biology", "SS2 Biology"],
                             "multi": False, "allow_other": False, "why": "The questions depend on the syllabus"}
    assert r["tool_calls"][1]["result"]["error"].startswith("skipped")  # nothing runs after a question
    assert (await client.get("/v1/tasks")).json() in ([], {"tasks": []}) or all(
        t.get("title") != "should not run" for t in (await client.get("/v1/tasks")).json())

    runs = (await client.get("/v1/agent/runs")).json()
    asked = next(x for x in runs if x["id"] == r["run_id"])
    assert asked["status"] == "needs_input" and asked["question"]["options"][1] == "SS2 Biology"

    bad = await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": "JSS3"})
    assert bad.status_code == 422  # allow_other is false

    ok = await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": "SS2 Biology"})
    assert ok.status_code == 200, ok.text
    cont = ok.json()
    assert cont["status"] == "completed" and cont["parent_run_id"] == r["run_id"]
    sent = fake_gateway.calls[-1]["messages"]
    assert sent[-1]["content"] == "My answer: SS2 Biology"
    assert sent[-2]["content"] == "Which class is the quiz for?" and sent[-3]["content"] == "Make a quiz"

    again = await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": "SS2 Biology"})
    assert again.status_code == 409  # can't be answered twice


@pytest.mark.asyncio
async def test_multi_choice_and_free_text_answers(app, client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("ask_user", {"question": "Which days?", "options": ["Mon", "Wed", "Fri"], "multi": True})]),
                           reply("Booked.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Plan study days"})).json()
    assert r["question"]["multi"] is True and r["question"]["allow_other"] is True
    ok = await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": ["Mon", "Fri"]})
    assert ok.status_code == 200
    assert fake_gateway.calls[-1]["messages"][-1]["content"] == "My answer: Mon, Fri"

    fake_gateway.script = [reply(tool_calls=[tool_call("ask_user", {"question": "What should I call the file?"})]), reply("Done.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Make notes"})).json()
    assert r["question"]["options"] == [] and r["question"]["allow_other"] is True
    assert (await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": ""})).status_code == 422
    assert (await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": ["a"]})).status_code == 422  # not multi
    assert (await client.post(f"/v1/agent/runs/{r['run_id']}/answer", json={"answer": "Biology week 3"})).status_code == 200


@pytest.mark.asyncio
async def test_background_runs_cannot_ask_live(app, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("ask_user", {"question": "Which supplier?"})]), reply("Report: question left for the morning.")]
    from tests.conftest import USER

    res = await app.runtime.run(USER, "Prepare reorders", mode="background")
    assert res.status == "completed" and res.question is None
    assert "questions_ask" in res.tool_calls[0]["result"]["error"]


@pytest.mark.asyncio
async def test_plan_update_is_saved_live_and_validated(app, client, fake_gateway):
    plan1 = [{"text": "Read the notes", "status": "in_progress"}, {"text": "Write 10 questions", "status": "pending"},
             {"text": "Make the PDF", "status": "pending"}]
    plan2 = [{"text": "Read the notes", "status": "done"}, {"text": "Write 10 questions", "status": "done"},
             {"text": "Make the PDF", "status": "done"}]
    fake_gateway.script = [reply(tool_calls=[tool_call("plan_update", {"items": plan1})]),
                           reply(tool_calls=[tool_call("plan_update", {"items": [{"text": "x", "status": "in_progress"},
                                                                                 {"text": "y", "status": "in_progress"}]}, "c2")]),
                           reply(tool_calls=[tool_call("plan_update", {"items": plan2}, "c3")]),
                           reply("Your quiz PDF is ready.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Quiz from my notes"})).json()
    assert r["status"] == "completed" and r["plan"] == plan2
    assert "only one plan step" in r["tool_calls"][1]["result"]["error"]
    saved = next(x for x in (await client.get("/v1/agent/runs")).json() if x["id"] == r["run_id"])
    assert saved["plan"] == plan2


@pytest.mark.asyncio
async def test_interaction_tools_are_agent_only(client):
    names = {t["name"] for t in (await client.get("/v1/tools")).json()["tools"]} if isinstance((await client.get("/v1/tools")).json(), dict) \
        else {t["name"] for t in (await client.get("/v1/tools")).json()}
    assert "ask_user" not in names and "plan_update" not in names
    assert (await client.post("/v1/tools/ask_user/run", json={"arguments": {"question": "x"}})).status_code == 404
