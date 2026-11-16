"""STEER knows when to stop (done, needs input, looping, cancelled) and shows clear AI error messages."""

import asyncio

import pytest

from steer.llm.types import ERROR_MESSAGES, AllProvidersFailed, Attempt, NoKeyAvailable, classify_failure

from .conftest import USER, reply, tool_call


def test_prompt_has_stop_rules():
    from steer.agent.runtime import BACKGROUND_PROMPT, BASE_PROMPT

    assert "Keep working until the task is fully complete" in BASE_PROMPT
    assert "Stop as soon as the task is complete" in BASE_PROMPT
    assert "ask a short, specific clarifying question and then stop" in BASE_PROMPT
    assert "put your question in your final report" in BACKGROUND_PROMPT


@pytest.mark.asyncio
async def test_stops_when_looping(app, fake_gateway):
    fake_gateway.script = [reply(tool_calls=[tool_call("tasks_list", {})])]  # same call forever
    r = await app.runtime.run(USER, "check my tasks")
    assert r.status == "stopped_loop" and r.steps == 3 and "repeating" in r.output


@pytest.mark.asyncio
async def test_question_marks_needs_input(app, fake_gateway):
    fake_gateway.script = [reply("Which client should the quote be for: Amara or Bayo?")]
    r = await app.runtime.run(USER, "make a quote")
    assert r.status == "completed" and r.needs_input is True
    fake_gateway.script = [reply("Done. The quote total is 45,000.")]
    r2 = await app.runtime.run(USER, "make a quote for Amara")
    assert r2.needs_input is False


@pytest.mark.parametrize(
    "attempts,code",
    [
        ([Attempt("nim", "m", "k1", "network error"), Attempt("openrouter", "m", "k2", "network error")], "no_internet"),
        ([Attempt("nim", "m", "k1", "rate limited", 429, "slow down")], "rate_limited"),
        ([Attempt("openrouter", "m", "k1", "key out of credits", 402, "insufficient credits")], "usage_limit"),
        ([Attempt("nim", "m", "k1", "rate limited", 429, "You exceeded your current quota")], "usage_limit"),
        ([Attempt("nim", "m", "k1", "key rejected", 401, "bad key")], "keys_rejected"),
        ([Attempt("nim", "m", "k1", "request rejected", 404, "model not found")], "model_unavailable"),
        ([Attempt("nim", "m", "k1", "server error", 503, "down")], "provider_down"),
        ([Attempt("nim", "m", None, "provider not configured")], "no_keys"),
        ([], "no_keys"),
        ([Attempt("nim", "m", "k1", "network error"), Attempt("openrouter", "m", "k2", "rate limited", 429)], "rate_limited"),
    ],
)
def test_error_classification(attempts, code):
    got, message = classify_failure(attempts)
    assert got == code and message == ERROR_MESSAGES[code]


@pytest.mark.asyncio
async def test_run_shows_clear_error_message(app, client, fake_gateway, monkeypatch):
    async def offline(*a, **k):
        raise AllProvidersFailed([Attempt("nim", "m", "k1", "network error"), Attempt("openrouter", "m", "k2", "network error")])

    monkeypatch.setattr(fake_gateway, "chat", offline)
    r = await client.post("/v1/agent/run", json={"goal": "hi"})
    body = r.json()
    assert r.status_code == 200 and body["status"] == "failed" and body["error_code"] == "no_internet"
    assert body["output"].startswith("No internet connection")

    async def busy(*a, **k):
        raise NoKeyAvailable("nim: all keys busy")

    monkeypatch.setattr(fake_gateway, "chat", busy)
    body = (await client.post("/v1/agent/run", json={"goal": "hi"})).json()
    assert body["error_code"] == "rate_limited" and body["output"].startswith("Rate limit reached")


@pytest.mark.asyncio
async def test_stop_button_cancels_a_run(app, client, fake_gateway, monkeypatch):
    gate = asyncio.Event()
    calls = {"n": 0}

    async def slow(*a, **k):
        calls["n"] += 1
        if calls["n"] == 1:
            await gate.wait()
        return reply(tool_calls=[tool_call("tasks_list", {"due_within_hours": calls["n"]})])

    monkeypatch.setattr(fake_gateway, "chat", slow)
    task = asyncio.create_task(app.runtime.run(USER, "long job"))
    await asyncio.sleep(0.2)
    runs = (await client.get("/v1/agent/runs")).json()
    run_id = runs[0]["id"]
    assert (await client.post(f"/v1/agent/runs/{run_id}/cancel")).json()["status"] == "cancelling"
    gate.set()
    r = await asyncio.wait_for(task, 10)
    assert r.status == "cancelled" and r.error_code == "cancelled" and calls["n"] == 1
    assert (await client.post("/v1/agent/runs/nope/cancel")).status_code == 404
