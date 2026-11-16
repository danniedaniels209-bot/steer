"""Core API: health, agent runs, approvals, activity, tasks, drafts, gateway status."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer import __version__
from steer.agent.approvals import ApprovalError, ApprovalInvalid
from steer.agent.models import ActivityEntry, AgentRun
from steer.app_context import AppContext
from steer.tools import messaging, tasks

from .deps import current_user, get_app, get_session

router = APIRouter(prefix="/v1", tags=["core"])


@router.get("/health")
async def health(app: AppContext = Depends(get_app)):
    return {"ok": True, "name": "STEER", "version": __version__, "engines": sorted(app.engines), "engine_errors": app.engine_errors, "tools": app.registry.names()}


@router.get("/gateway/status")
async def gateway_status(app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    status = getattr(app.gateway, "status", None)
    return status() if status else {"providers": {}}


class RunIn(BaseModel):
    goal: str = Field(min_length=1, max_length=20000)
    mode: str = "interactive"
    model: str | None = Field(default=None, max_length=240)
    history: list[dict[str, Any]] | None = Field(default=None, max_length=50)


@router.post("/agent/run")
async def agent_run(body: RunIn, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    try:
        result = await app.runtime.run(user, body.goal, mode=body.mode, model=body.model, history=body.history, trigger="api")
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return result.__dict__


@router.post("/agent/runs/{run_id}/cancel")
async def agent_cancel(run_id: str, app: AppContext = Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """The Stop button: the run stops before its next step."""
    run = await s.get(AgentRun, run_id)
    if run is None or run.user_id != user:
        raise HTTPException(404, "run not found")
    if run.status != "running":
        return {"id": run_id, "status": run.status, "note": "run already finished"}
    app.runtime.cancel(run_id)
    return {"id": run_id, "status": "cancelling"}


@router.get("/agent/runs")
async def agent_runs(limit: int = 20, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    rows = await s.scalars(select(AgentRun).where(AgentRun.user_id == user).order_by(AgentRun.created_at.desc()).limit(max(1, min(limit, 200))))
    return [{c.name: getattr(r, c.name) for c in AgentRun.__table__.columns} for r in rows]


@router.get("/approvals")
async def approvals_list(status: str | None = "pending", app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    rows = await app.approvals.list(user, status)
    return [{c.name: getattr(r, c.name) for c in r.__table__.columns} for r in rows]


class DecisionIn(BaseModel):
    note: str | None = None


class ApproveIn(BaseModel):
    note: str | None = None
    # The user's edits, merged over the agent's proposed arguments and validated against the tool before running.
    arguments: dict[str, Any] | None = None


@router.post("/approvals/{approval_id}/approve")
async def approve(approval_id: str, body: ApproveIn | None = None, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    try:
        req = await app.approvals.approve(user, approval_id, body.note if body else None, body.arguments if body else None)
    except ApprovalInvalid as exc:
        raise HTTPException(422, str(exc)) from exc
    except ApprovalError as exc:
        raise HTTPException(404 if "not found" in str(exc) else 409, str(exc)) from exc
    return {"id": req.id, "status": req.status, "result": req.result}


@router.post("/approvals/{approval_id}/reject")
async def reject(approval_id: str, body: DecisionIn | None = None, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    try:
        req = await app.approvals.reject(user, approval_id, body.note if body else None)
    except ApprovalError as exc:
        raise HTTPException(404 if "not found" in str(exc) else 409, str(exc)) from exc
    return {"id": req.id, "status": req.status}


@router.get("/activity")
async def activity(limit: int = 50, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    rows = await s.scalars(select(ActivityEntry).where(ActivityEntry.user_id == user).order_by(ActivityEntry.created_at.desc()).limit(max(1, min(limit, 200))))
    return [{"id": r.id, "run_id": r.run_id, "kind": r.kind, "summary": r.summary, "data": r.data, "created_at": r.created_at} for r in rows]


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    notes: str | None = Field(default=None, max_length=5000)
    priority: int = Field(2, ge=1, le=3)
    due_at: str | None = None


@router.get("/tasks")
async def tasks_list(status: str | None = "open", s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [t.to_dict() for t in await tasks.list_tasks(s, user, None if status == "all" else status)]


@router.post("/tasks", status_code=201)
async def tasks_create(body: TaskIn, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        t = await tasks.create_task(s, user, body.title, body.notes, body.priority, body.due_at)
    except ValueError as exc:
        raise HTTPException(400, f"invalid due_at: {exc}") from exc
    await s.commit()
    return t.to_dict()


@router.post("/tasks/{task_id}/complete")
async def tasks_complete(task_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    t = await tasks.complete_task(s, user, task_id)
    if t is None:
        raise HTTPException(404, "task not found")
    await s.commit()
    return t.to_dict()


@router.get("/drafts")
async def drafts_list(status: str | None = "draft", s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [d.to_dict() for d in await messaging.list_drafts(s, user, None if status == "all" else status)]


# ---------------- AI preferences: choose any model by ID ----------------

@router.get("/ai/preferences")
async def ai_prefs(s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    from steer.llm.prefs import get_prefs

    p = await get_prefs(s, user)
    return p.to_dict() if p else {"smart": None, "fast": None, "embed": None, "own_keys_only": False, "natural_voice": False}


@router.put("/ai/preferences")
async def ai_prefs_put(data: dict[str, Any], app: AppContext = Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Body: {"smart": "provider:model-id"|null, "fast": ..., "embed": ..., "own_keys_only": bool, "natural_voice": bool}.
    natural_voice: read replies aloud with Fish Audio (OpenRouter) instead of the phone's own voice."""
    from steer.llm.prefs import set_prefs

    try:
        p = await set_prefs(s, user, data)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await s.commit()
    prefs_cache = getattr(app.gateway, "prefs", None)
    if prefs_cache is not None:
        prefs_cache.invalidate(user)
    return p.to_dict()


@router.get("/ai/key-guides")
async def key_guides(user: str = Depends(current_user)):
    """Where and how to get each key (NVIDIA, OpenRouter, Groq, Tavily), plus whether this user may use the server's keys."""
    from steer.llm.guides import guides
    from steer.llm.keys_policy import may_use_shared

    return {**guides(), "uses_owner_keys": may_use_shared(user)}


@router.get("/ai/models")
async def ai_models(provider: str, q: str | None = None, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    """List model IDs a provider offers, so the user can pick or type one. Optional q filters by text."""
    lister = getattr(app.gateway, "list_models", None)
    if lister is None:
        raise HTTPException(501, "model listing is not available")
    try:
        ids = await lister(provider, user)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"could not reach {provider}") from exc
    if q:
        ids = [i for i in ids if q.lower() in i.lower()]
    return {"provider": provider, "models": ids[:500], "use_as": f"{provider}:<model-id>"}
