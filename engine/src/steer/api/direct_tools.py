"""Direct tools: every agent tool can also be used by the user directly, without the AI agent deciding.

GET  /v1/tools                 catalogue: name, engine, description, inputs (JSON schema), needs_confirmation
GET  /v1/tools/{name}          one tool
POST /v1/tools/{name}/run      {"arguments": {...}, "confirm": bool}

Rules
- The user is acting themselves, so there is no AI and no approval queue. For tools that normally wait for approval
  (send, pay, publish, delete, order...), the user's own tap is the approval, but the request must carry
  "confirm": true (the app shows "Are you sure?" first). Without it: 428 with a confirmation prompt.
- Arguments are validated against the tool's schema: unknown keys and missing required keys are rejected (422).
- Every run is written to the activity log as a direct action.
- Agent-only tools (that exist only to orchestrate the AI) are not offered here.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from steer.agent.runtime import execute_tool
from steer.agent.tools import Permission, Tool, ToolInputError
from steer.app_context import AppContext

from .deps import current_user, get_app

router = APIRouter(prefix="/v1/tools", tags=["tools"])

AGENT_ONLY = {"agent_delegate", "ask_user", "plan_update", "skill_use"}


class RunIn(BaseModel):
    arguments: dict[str, Any] = Field(default_factory=dict)
    confirm: bool = False


def _available(app: AppContext, name: str) -> Tool:
    tool = app.registry.get(name)
    if tool is None or name in AGENT_ONLY:
        raise HTTPException(404, f"tool '{name}' not found")
    return tool


def describe(tool: Tool) -> dict[str, Any]:
    return {
        "name": tool.name,
        "engine": tool.engine,
        "description": tool.description,
        "inputs": tool.parameters,
        "needs_confirmation": tool.permission == Permission.APPROVAL,
    }


def validate_arguments(tool: Tool, args: dict[str, Any]) -> None:
    schema = tool.parameters or {}
    props = schema.get("properties") or {}
    if props and not schema.get("additionalProperties", False):
        unknown = sorted(k for k in args if k not in props)
        if unknown:
            raise ToolInputError(f"unknown input(s) for {tool.name}: {', '.join(unknown)}")
    tool.validate(args)
    try:
        json.dumps(args)
    except (TypeError, ValueError) as exc:
        raise ToolInputError("inputs must be plain JSON values") from exc


@router.get("")
async def catalogue(engine: str | None = None, q: str | None = None, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    out = []
    for name in app.registry.names():
        if name in AGENT_ONLY:
            continue
        t = app.registry.get(name)
        if engine and t.engine != engine:
            continue
        if q and q.lower() not in (t.name + " " + t.description).lower():
            continue
        out.append(describe(t))
    engines = sorted({d["engine"] for d in out})
    return {"count": len(out), "engines": engines, "tools": out}


@router.get("/{name}")
async def one(name: str, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    return describe(_available(app, name))


async def run_direct(app: AppContext, user: str, tool: Tool, args: dict[str, Any], confirm: bool) -> dict[str, Any]:
    """Shared by this catalogue and by the per-feature button endpoints (feature_routes)."""
    try:
        validate_arguments(tool, args)
    except ToolInputError as exc:
        raise HTTPException(422, str(exc)) from exc
    if tool.permission == Permission.APPROVAL and not confirm:
        raise HTTPException(428, {"needs_confirmation": True, "message": f"Please confirm: {tool.describe_call(args)}",
                                  "hint": 'send again with "confirm": true'})
    result = await execute_tool(app.runtime, tool, dict(args), user, None, "direct")
    return {"tool": tool.name, "ok": "error" not in result, "result": result}


@router.post("/{name}/run")
async def run(name: str, body: RunIn, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    return await run_direct(app, user, _available(app, name), body.arguments, body.confirm)
