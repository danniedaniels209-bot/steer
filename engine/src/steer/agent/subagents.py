"""Sub-agents: the agent can split a job into focused sub-tasks that run as separate agent runs, in parallel.

Safety and cost rules
- Each sub-agent is a normal AgentRuntime.run for the SAME user: the autonomy policy, approvals and activity log apply
  to every tool call it makes. Consequential actions still wait in Approvals.
- Depth 1 only: a sub-agent cannot start sub-agents (enforced with a context variable, and the delegate tool is
  removed from its tool list).
- At most MAX_TASKS sub-tasks per call, MAX_PARALLEL running at once (provider rate limits), and a lower step cap.
- A sub-agent may be limited to a subset of tools; it can never gain tools the parent does not have.
"""

from __future__ import annotations

import asyncio
from contextvars import ContextVar
from typing import Any

from .tools import ToolContext, ToolInputError, ToolRegistry

DELEGATE_TOOL = "agent_delegate"
MAX_TASKS = 4
MAX_PARALLEL = 3
SUB_MAX_STEPS = 15

_depth: ContextVar[int] = ContextVar("steer_subagent_depth", default=0)


async def run_subtasks(runtime, user_id: str, parent_run_id: str | None, mode: str, tasks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if _depth.get() >= 1:
        raise ToolInputError("sub-agents cannot start more sub-agents; do this work directly")
    if not tasks:
        raise ToolInputError("give at least one task")
    if len(tasks) > MAX_TASKS:
        raise ToolInputError(f"at most {MAX_TASKS} sub-tasks at a time")
    all_tools = [n for n in runtime.registry.names() if n != DELEGATE_TOOL]
    sem = asyncio.Semaphore(MAX_PARALLEL)
    run_mode = mode if mode in ("interactive", "background") else "background"

    async def one(i: int, task: dict[str, Any]) -> dict[str, Any]:
        goal = str(task.get("goal") or "").strip()
        if not goal:
            return {"task": i + 1, "status": "skipped", "error": "empty goal"}
        wanted = task.get("tools")
        if wanted:
            unknown = [t for t in wanted if t not in all_tools]
            if unknown:
                return {"task": i + 1, "goal": goal, "status": "skipped", "error": f"unknown or forbidden tools: {', '.join(unknown)}"}
            tool_names = list(wanted)
        else:
            tool_names = all_tools
        steps = min(int(task.get("max_steps") or SUB_MAX_STEPS), SUB_MAX_STEPS)
        async with sem:
            token = _depth.set(_depth.get() + 1)
            try:
                res = await runtime.run(
                    user_id,
                    goal + "\n\n(You are a sub-agent working on one part of a bigger job. Do only this part, then report "
                           "your findings concisely. Do not ask the user questions.)",
                    mode=run_mode,
                    model=task.get("model") or None,
                    tool_names=tool_names,
                    max_steps=steps,
                    trigger=f"subagent:{parent_run_id or 'none'}",
                )
            finally:
                _depth.reset(token)
        return {
            "task": i + 1,
            "goal": goal,
            "status": res.status,
            "output": (res.output or "")[:3000],
            "error": res.error,
            "approvals": res.approvals,
            "tools_used": sorted({c["tool"] for c in res.tool_calls}),
            "run_id": res.run_id,
        }

    return list(await asyncio.gather(*(one(i, t) for i, t in enumerate(tasks))))


def register(registry: ToolRegistry) -> None:
    @registry.tool(
        DELEGATE_TOOL,
        "Split a bigger job into up to 4 independent sub-tasks handled by sub-agents in parallel, then combine their "
        "reports. Use for research across several topics, preparing several drafts, or checking several areas at once. "
        "Each sub-task needs a clear, self-contained goal. Optionally limit its tools (names) or pick a model route "
        "(smart/fast or provider:model-id). Sub-agents cannot start sub-agents. Their consequential actions still wait "
        "for approval.",
        {
            "type": "object",
            "properties": {
                "tasks": {
                    "type": "array",
                    "maxItems": MAX_TASKS,
                    "items": {
                        "type": "object",
                        "properties": {
                            "goal": {"type": "string"},
                            "tools": {"type": "array", "items": {"type": "string"}},
                            "model": {"type": "string"},
                            "max_steps": {"type": "integer", "minimum": 1, "maximum": SUB_MAX_STEPS},
                        },
                        "required": ["goal"],
                    },
                }
            },
            "required": ["tasks"],
        },
        engine="agent",
    )
    async def agent_delegate(args, ctx: ToolContext):
        runtime = ctx.app.runtime if ctx.app is not None else None
        if runtime is None:
            raise ToolInputError("sub-agents are not available here")
        results = await run_subtasks(runtime, ctx.user_id, ctx.run_id, ctx.mode, list(args.get("tasks") or []))
        return {"results": results, "count": len(results), "approvals_waiting": sum(len(r.get("approvals") or []) for r in results)}
