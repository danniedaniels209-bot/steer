"""Sub-agents: parallel delegated sub-tasks, depth limit, tool limits, approvals still apply."""

import asyncio

import pytest

from steer.agent.subagents import DELEGATE_TOOL, MAX_TASKS
from steer.agent.models import AgentRun

from .conftest import USER, reply, tool_call


def router(fake_gateway, handler):
    """Replace the fake gateway's chat with a content-based responder (parallel calls arrive in any order)."""
    async def chat(messages, model="smart", tools=None, priority=None, max_wait_s=None, user_id=None, **params):
        fake_gateway.calls.append({"messages": [dict(m) for m in messages], "tools": tools, "model": model})
        await asyncio.sleep(0)
        return handler(messages, tools)

    fake_gateway.chat = chat


def first_user(messages):
    return next(m["content"] for m in messages if m["role"] == "user")


def has_tool_result(messages):
    return any(m["role"] == "tool" for m in messages)


@pytest.mark.asyncio
async def test_delegate_runs_subtasks_in_parallel_and_combines(app, fake_gateway):
    def handler(messages, tools):
        goal = first_user(messages)
        if goal.startswith("Plan my week"):
            if not has_tool_result(messages):
                return reply(tool_calls=[tool_call(DELEGATE_TOOL, {"tasks": [
                    {"goal": "Check bills due this week", "tools": ["tasks_list"]},
                    {"goal": "Summarise study deadlines"},
                ]})])
            return reply("Combined plan: pay electricity Monday; revise Chapter 4.")
        if "Check bills" in goal:
            names = {t["function"]["name"] for t in tools}
            assert names == {"tasks_list"}  # restricted tool set
            return reply("Electricity 14,500 due Monday.")
        if "study deadlines" in goal:
            assert DELEGATE_TOOL not in {t["function"]["name"] for t in tools}  # cannot nest
            return reply("Biology exam Friday; Chapter 4 weakest.")
        return reply("?")

    router(fake_gateway, handler)
    r = await app.runtime.run(USER, "Plan my week")
    assert r.status == "completed" and r.output.startswith("Combined plan")
    sub = r.tool_calls[0]["result"]["results"]
    assert [x["status"] for x in sub] == ["completed", "completed"]
    assert "Electricity" in sub[0]["output"] and "Biology" in sub[1]["output"]
    async with app.db.session_factory() as s:
        from sqlalchemy import select

        triggers = [t for (t,) in (await s.execute(select(AgentRun.trigger))).all()]
    assert sum(1 for t in triggers if t and t.startswith("subagent:")) == 2


@pytest.mark.asyncio
async def test_subagent_cannot_spawn_and_limits(app, fake_gateway):
    def handler(messages, tools):
        goal = first_user(messages)
        if goal.startswith("Outer"):
            if not has_tool_result(messages):
                return reply(tool_calls=[tool_call(DELEGATE_TOOL, {"tasks": [{"goal": "Inner job", "tools": [DELEGATE_TOOL]}]})])
            return reply("done")
        return reply("inner")

    router(fake_gateway, handler)
    r = await app.runtime.run(USER, "Outer")
    res = r.tool_calls[0]["result"]["results"][0]
    assert res["status"] == "skipped" and "forbidden" in res["error"]

    from steer.agent.subagents import run_subtasks
    from steer.agent.tools import ToolInputError

    with pytest.raises(ToolInputError):
        await run_subtasks(app.runtime, USER, None, "interactive", [{"goal": f"g{i}"} for i in range(MAX_TASKS + 1)])
    # depth guard: calling from inside a sub-agent context is refused
    from steer.agent import subagents as sa

    token = sa._depth.set(1)
    try:
        with pytest.raises(ToolInputError):
            await run_subtasks(app.runtime, USER, None, "interactive", [{"goal": "x"}])
    finally:
        sa._depth.reset(token)


@pytest.mark.asyncio
async def test_subagent_consequential_actions_still_need_approval(app, fake_gateway):
    def handler(messages, tools):
        goal = first_user(messages)
        if goal.startswith("Handle follow-ups"):
            if not has_tool_result(messages):
                return reply(tool_calls=[tool_call(DELEGATE_TOOL, {"tasks": [{"goal": "Send the follow-up to Bayo"}]})])
            return reply("One message is waiting for your approval.")
        if not has_tool_result(messages):
            return reply(tool_calls=[tool_call("message_send", {"draft_id": "d1", "reason": "follow up"})])
        return reply("queued for approval")

    router(fake_gateway, handler)
    r = await app.runtime.run(USER, "Handle follow-ups")
    sub = r.tool_calls[0]["result"]
    assert sub["approvals_waiting"] == 1 and len(sub["results"][0]["approvals"]) == 1
    pending = await app.approvals.list(USER, "pending")
    assert len(pending) == 1 and pending[0].tool_name == "message_send"


@pytest.mark.asyncio
async def test_parallelism_is_capped(app, fake_gateway):
    running = {"now": 0, "max": 0}

    async def chat(messages, model="smart", tools=None, priority=None, max_wait_s=None, user_id=None, **params):
        goal = first_user(messages)
        if goal.startswith("Fan out"):
            if not has_tool_result(messages):
                return reply(tool_calls=[tool_call(DELEGATE_TOOL, {"tasks": [{"goal": f"part {i}"} for i in range(4)]})])
            return reply("all done")
        running["now"] += 1
        running["max"] = max(running["max"], running["now"])
        await asyncio.sleep(0.05)
        running["now"] -= 1
        return reply("ok")

    fake_gateway.chat = chat
    r = await app.runtime.run(USER, "Fan out")
    assert r.status == "completed" and running["max"] <= 3
