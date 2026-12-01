"""Core API: health, agent runs, approvals, activity, tasks, drafts, gateway status."""

from __future__ import annotations

import asyncio
import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer import __version__
from steer.agent.approvals import ApprovalError, ApprovalInvalid
from steer.agent.models import ActivityEntry, AgentRun
from steer.agent.trail import clean_text, public_result
from steer.app_context import AppContext
from steer.tools import messaging, tasks

from .deps import current_user, get_app, get_session

router = APIRouter(prefix="/v1", tags=["core"])


def health_config(app: AppContext) -> dict[str, Any]:
    import os
    from pathlib import Path

    from steer import storage
    from steer.admin.service import admin_ids
    from steer.config import clean_env_value

    db_url = (getattr(app.settings, "database_url", "") or "").lower()
    db_kind = "postgres" if "postgres" in db_url else "sqlite"

    tg_engine = app.engines.get("telegram")
    if tg_engine is not None:
        has_tg = bool(tg_engine.resolve_token() or getattr(tg_engine, "client", None) is not None)
        tg_ok = has_tg and not getattr(tg_engine, "_auth_failed", False)
    else:
        raw_tok = getattr(app.settings, "telegram_bot_token", "") or os.environ.get("TELEGRAM_BOT_TOKEN", "")
        tg_ok = bool(clean_env_value("TELEGRAM_BOT_TOKEN", raw_tok, warn=False))

    pem = (getattr(app.settings, "updates_public_key", "") or "").strip()
    pem_file = (getattr(app.settings, "updates_public_key_file", "") or "").strip()
    has_updates_key = bool(pem or (pem_file and Path(pem_file).is_file()))
    st_status = storage.health_status()

    return {
        "database": db_kind,
        "storage": storage.backend_name(),
        "storage_status": st_status,
        "storage_ok": st_status == "ok",
        "telegram": "on" if tg_ok else "off",
        "updates_signing_key": "set" if has_updates_key else "missing",
        "admins_configured": bool(admin_ids(app.settings)),
    }


@router.get("/health")
async def health(app: AppContext = Depends(get_app)):
    return {
        "ok": True,
        "name": "STEER",
        "version": __version__,
        "engines": sorted(app.engines),
        "engine_errors": app.engine_errors,
        "tools": app.registry.names(),
        "config": health_config(app),
    }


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


_RUNNING: set[asyncio.Task] = set()


class StreamListener:
    """Bounded event buffer for one streaming run. Live progress is dropped once the app disconnects or falls far
    behind, so a long run can't fill memory; the final result and end marker always fit."""

    MAX = 256

    def __init__(self) -> None:
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=self.MAX)
        self.open = True

    def push(self, event: Any, final: bool = False) -> None:
        if not self.open:
            return
        if self.queue.full():
            if not final:
                return  # the full trail is saved on the run anyway
            try:
                self.queue.get_nowait()  # make room for the result / end marker
            except asyncio.QueueEmpty:
                pass
        self.queue.put_nowait(event)

    def close(self) -> None:
        self.open = False
        while not self.queue.empty():
            self.queue.get_nowait()


@router.post("/agent/run/stream")
async def agent_run_stream(body: RunIn, app: AppContext = Depends(get_app), user: str = Depends(current_user)):
    """Same as /agent/run, but streams Server-Sent Events while STEER works, so the app can print each tool call
    live ("Called shop_inventory_report", running -> done). Events: run.started, tool_call.started,
    tool_call.finished, run.finished, then a final `result` event with the full run result. The run keeps going if
    the app disconnects; its trail is saved on the run (GET /agent/runs/{id})."""
    if body.mode not in ("interactive", "background"):
        raise HTTPException(400, "mode must be 'interactive' or 'background'")
    listener = StreamListener()

    async def worker():
        try:
            result = await app.runtime.run(user, body.goal, mode=body.mode, model=body.model, history=body.history,
                                           trigger="api", on_event=listener.push)
            listener.push({"type": "result", "result": public_result(result.__dict__)}, final=True)
        except Exception as exc:  # noqa: BLE001 - always end the stream with a clear event
            listener.push({"type": "error", "error": clean_text(exc, 300)}, final=True)
        finally:
            listener.push(None, final=True)

    task = asyncio.create_task(worker())
    _RUNNING.add(task)  # keep a reference: the run continues even if the app disconnects
    task.add_done_callback(_RUNNING.discard)

    async def events():
        try:
            while True:
                try:
                    ev = await asyncio.wait_for(listener.queue.get(), timeout=15)
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
                    continue
                if ev is None:
                    break
                yield f"event: {ev['type']}\ndata: {json.dumps(ev, default=str)}\n\n"
        finally:
            listener.close()  # app gone or run ended: stop buffering; the trail is still saved on the run

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("/agent/runs/{run_id}")
async def agent_run_get(run_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """One run with its tool-call trail (`activity`), to-do list and question. Poll this while a run works if the
    app can't use the stream."""
    run = await s.get(AgentRun, run_id)
    if run is None or run.user_id != user:
        raise HTTPException(404, "run not found")
    return {c.name: getattr(run, c.name) for c in AgentRun.__table__.columns}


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


class AnswerIn(BaseModel):
    answer: str | list[str]


@router.post("/agent/runs/{run_id}/answer")
async def agent_answer(run_id: str, body: AnswerIn, app: AppContext = Depends(get_app),
                       s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Answer STEER's question (a run with status needs_input). The work continues in a new run linked by
    parent_run_id; the asking run becomes 'answered' so it can't be answered twice."""
    from steer.agent.interaction import validate_answer

    run = await s.get(AgentRun, run_id)
    if run is None or run.user_id != user:
        raise HTTPException(404, "run not found")
    if run.status != "needs_input" or not run.question:
        raise HTTPException(409, "this question was already answered or is no longer waiting")
    try:
        answer = validate_answer(run.question, body.answer)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    question = run.question["question"]
    goal, mode = run.goal, run.mode
    run.status = "answered"
    await s.commit()
    said = ", ".join(answer) if isinstance(answer, list) else answer
    history = [{"role": "user", "content": goal}, {"role": "assistant", "content": question}]
    result = await app.runtime.run(user, f"My answer: {said}", mode="interactive", history=history,
                                   trigger="answer", parent_run_id=run_id)
    return result.__dict__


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


class TaskPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    notes: str | None = Field(default=None, max_length=5000)
    priority: int | None = Field(default=None, ge=1, le=3)
    due_at: str | None = None


@router.patch("/tasks/{task_id}")
async def tasks_update(task_id: str, body: TaskPatch, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Rename, reschedule (snooze) or re-prioritise a task. Only fields sent are changed; "due_at": null clears it."""
    sent = body.model_fields_set
    try:
        t = await tasks.update_task(s, user, task_id, title=body.title, priority=body.priority,
                                    **({"notes": body.notes} if "notes" in sent else {}),
                                    **({"due_at": body.due_at} if "due_at" in sent else {}))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if t is None:
        raise HTTPException(404, "task not found")
    await s.commit()
    return t.to_dict()


@router.delete("/tasks/{task_id}")
async def tasks_delete(task_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Remove a task from the user's lists (kept as cancelled, so the AI's history still makes sense)."""
    t = await tasks.cancel_task(s, user, task_id)
    if t is None:
        raise HTTPException(404, "task not found")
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
    return p.to_dict() if p else {"smart": None, "fast": None, "embed": None, "own_keys_only": False, "natural_voice": False,
                                  "image": {"provider": None, "models": {}, "keys": {}, "fallback": True}}


@router.put("/ai/preferences")
async def ai_prefs_put(data: dict[str, Any], app: AppContext = Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Body: {"smart": "provider:model-id"|null, "fast": ..., "embed": ..., "own_keys_only": bool, "natural_voice": bool,
    "image": {"provider": "nim"|"openrouter"|null, "models": {"nim": id, "openrouter": id}, "keys": {"nim": key_id}, "fallback": bool}}
    natural_voice: read replies aloud with Fish Audio (OpenRouter) instead of the phone's own voice.
    image: which service makes images, the model ID on each service, and which of the person's keys leads."""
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
async def key_guides(provider: str | None = None, user: str = Depends(current_user)):
    """Where and how to get every key or password a user can add (AI keys, Tavily, email app passwords), plus whether
    this user may use the server's keys. ?provider=nim returns just that guide (for "add your own key" links)."""
    from steer.llm.guides import guide_for, guides
    from steer.llm.keys_policy import may_use_shared

    if provider:
        g = guide_for(provider.strip().lower())
        if g is None:
            raise HTTPException(404, "no guide for that provider")
        return {"guide": g, "uses_owner_keys": may_use_shared(user)}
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
