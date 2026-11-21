"""The tool-call trail: every tool STEER calls is printed by the system ("Called <tool>"), live and afterwards."""

import json

import pytest

from steer.agent.trail import summarise
from tests.conftest import reply, tool_call


def test_summaries_are_short_and_honest():
    assert summarise({"items": [1, 2, 3]}) == ("done", "3 items")
    assert summarise({"count": 12}) == ("done", "12 found")
    assert summarise({"status": "pending_approval", "approval_id": "a1"}) == ("needs_approval", "Waiting for your approval")
    assert summarise({"error": "skipped: waiting for the user's answer first"})[0] == "skipped"
    status, text = summarise({"error": "x" * 500})
    assert status == "failed" and len(text) <= 160


@pytest.mark.asyncio
async def test_run_records_every_tool_call_in_order(client, fake_gateway):
    fake_gateway.script = [
        reply(tool_calls=[tool_call("time_now", {"timezone": "Africa/Lagos"}), tool_call("no_such_tool", {}, "call_2")]),
        reply("It is morning in Lagos."),
    ]
    r = (await client.post("/v1/agent/run", json={"goal": "What time is it?"})).json()
    trail = r["activity"]
    assert [e["tool"] for e in trail] == ["time_now", "no_such_tool"]
    assert trail[0]["label"] == "Called time_now" and trail[0]["status"] == "done" and trail[0]["i"] == 1
    assert trail[0]["arguments"] == {"timezone": "Africa/Lagos"} and trail[0]["duration_ms"] is not None
    assert trail[1]["status"] == "failed" and "Unknown tool" in trail[1]["summary"]

    saved = await client.get(f"/v1/agent/runs/{r['run_id']}")
    assert saved.status_code == 200
    assert [e["label"] for e in saved.json()["activity"]] == ["Called time_now", "Called no_such_tool"]

    other = await client.get(f"/v1/agent/runs/{r['run_id']}", headers={"X-User-Id": "someone-else"})
    assert other.status_code == 404  # a run's trail is private to its owner


@pytest.mark.asyncio
async def test_stream_prints_each_call_live(client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("time_now", {})]), reply("Done.")]
    events = []
    async with client.stream("POST", "/v1/agent/run/stream", json={"goal": "Time please"}) as resp:
        assert resp.status_code == 200 and resp.headers["content-type"].startswith("text/event-stream")
        async for line in resp.aiter_lines():
            if line.startswith("data: "):
                events.append(json.loads(line[6:]))
    kinds = [e["type"] for e in events]
    assert kinds == ["run.started", "tool_call.started", "tool_call.finished", "run.finished", "result"]
    assert events[1]["call"]["status"] == "running" and events[1]["call"]["label"] == "Called time_now"
    assert events[2]["call"]["status"] == "done"
    assert events[-1]["result"]["status"] == "completed" and events[-1]["result"]["activity"][0]["tool"] == "time_now"


@pytest.mark.asyncio
async def test_question_and_plan_tools_are_in_the_trail_with_friendly_words(client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[
        tool_call("plan_update", {"steps": [{"step": "Check stock", "status": "in_progress"}]}),
        tool_call("ask_user", {"question": "Which supplier?", "options": ["A", "B"]}, "call_2"),
        tool_call("time_now", {}, "call_3"),
    ])]
    r = (await client.post("/v1/agent/run", json={"goal": "Restock"})).json()
    by_tool = {e["tool"]: e for e in r["activity"]}
    assert by_tool["plan_update"]["friendly"] == "Updated its to-do list"
    assert by_tool["ask_user"]["friendly"] == "Asked you a question"
    assert by_tool["time_now"]["status"] == "skipped"  # nothing runs after a question, and the trail says so


def test_secrets_never_reach_the_trail():
    from steer.agent.trail import redact

    args = {"to": "kemi@x.ng", "password": "hunter2", "config": {"api_key": "abc", "nested": {"Authorization": "Bearer xyz"}},
            "note": "use key sk-ABCDEFGHIJKLMNOPQRST please", "items": [{"token": "t1"}, "ok"], "body": "x" * 1000}
    out = redact(args)
    assert out["password"] == "[hidden]" and out["config"]["api_key"] == "[hidden]"
    assert out["config"]["nested"]["Authorization"] == "[hidden]" and out["items"][0]["token"] == "[hidden]"
    assert "sk-ABC" not in out["note"] and "[hidden]" in out["note"]
    assert len(out["body"]) <= 160 and out["to"] == "kemi@x.ng"
    status, text = summarise({"error": "upstream said Bearer abcdefghijklmnopqrstuvwxyz"})
    assert status == "failed" and "abcdefghijklmnop" not in text
    assert "s3cret" not in summarise({"api_key": "s3cret", "user": "tola"})[1]


def test_stream_listener_is_bounded_and_stops_after_disconnect():
    from steer.api.core import StreamListener

    lst = StreamListener()
    for i in range(1000):
        lst.push({"type": "tool_call.started", "i": i})
    assert lst.queue.qsize() == StreamListener.MAX  # progress beyond the bound is dropped
    lst.push({"type": "result"}, final=True)
    lst.push(None, final=True)
    assert lst.queue.qsize() == StreamListener.MAX  # final markers still fit
    lst.close()
    lst.push({"type": "tool_call.started"})
    assert lst.queue.qsize() == 0  # nothing buffers after the app went away


@pytest.mark.asyncio
async def test_slow_tool_is_visible_as_running_while_it_works(app, client, fake_gateway, monkeypatch):
    from steer.agent.models import AgentRun

    seen = {}

    async def slow_call(user_id, run_id, mode, call):
        async with app.runtime.session_factory() as s:
            seen["activity"] = (await s.get(AgentRun, run_id)).activity
        return {"ok": True}

    monkeypatch.setattr(app.runtime, "_handle_call", slow_call)
    fake_gateway.script = [reply(tool_calls=[tool_call("time_now", {"secret": "x"})]), reply("Done.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Time"})).json()
    assert seen["activity"][0]["status"] == "running" and seen["activity"][0]["arguments"]["secret"] == "[hidden]"
    assert r["activity"][0]["status"] == "done"


@pytest.mark.asyncio
async def test_a_failed_trail_write_never_fails_the_run(app, client, fake_gateway, monkeypatch):
    from steer.agent import trail as trail_mod

    real, calls = trail_mod.Trail.stored, {"n": 0}

    def flaky(self):
        calls["n"] += 1
        if calls["n"] <= 2:  # the live saves before and after the call fail
            raise RuntimeError("database busy")
        return real(self)

    monkeypatch.setattr(trail_mod.Trail, "stored", flaky)
    fake_gateway.script = [reply(tool_calls=[tool_call("time_now", {})]), reply("Done.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Time"})).json()
    assert r["status"] == "completed"
    saved = (await client.get(f"/v1/agent/runs/{r['run_id']}")).json()
    assert saved["activity"][0]["tool"] == "time_now"  # the final durable write still landed


def test_streamed_result_is_display_safe_but_keeps_phone_actions():
    from steer.agent.trail import public_result

    raw = {"status": "completed", "error": "failed with key sk-ABCDEFGHIJKLMNOPQRSTUV",
           "tool_calls": [{"tool": "email_send", "arguments": {"password": "hunter2", "to": "a@b.ng"},
                           "result": {"token": "t", "note": "ok"}},
                          {"tool": "people_call_start", "arguments": {"steer_ids": ["amaka.k"]},
                           "result": {"client_action": {"type": "people.call.start", "route": "nearby", "session_id": "s1"}}}]}
    out = public_result(raw)
    assert out["tool_calls"][0]["arguments"]["password"] == "[hidden]" and out["tool_calls"][0]["result"]["token"] == "[hidden]"
    assert out["tool_calls"][1]["result"]["client_action"]["session_id"] == "s1"  # the phone still gets its action
    assert "sk-ABC" not in out["error"]
    assert raw["tool_calls"][0]["arguments"]["password"] == "hunter2"  # the engine's own copy is untouched


@pytest.mark.asyncio
async def test_stream_final_result_has_no_secrets(client, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("time_now", {"api_key": "sk-ABCDEFGHIJKLMNOPQRSTUV"})]), reply("Done.")]
    body = ""
    async with client.stream("POST", "/v1/agent/run/stream", json={"goal": "Time"}) as resp:
        async for line in resp.aiter_lines():
            body += line + "\n"
    assert "sk-ABCDEFGHIJKLMNOPQRSTUV" not in body and "event: result" in body
