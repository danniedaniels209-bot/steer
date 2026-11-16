"""Scheduler engine wiring for AppContext lifecycle and built-in job handlers."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession

from steer.scheduler.models import QueuedJob
from steer.scheduler.service import SchedulerEngine

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _serialize_run_result(res: Any) -> dict[str, Any]:
    if isinstance(res, dict):
        return dict(res)
    to_dict = getattr(res, "to_dict", None)
    if callable(to_dict):
        data = to_dict()
        if isinstance(data, dict):
            return data
    extracted: dict[str, Any] = {}
    for attr in ("run_id", "id", "status", "output", "steps", "approvals", "answer", "final_answer", "summary", "error"):
        val = getattr(res, attr, None)
        if val is not None:
            extracted[attr] = val
    return extracted or {"output": str(res)}


async def _handle_agent_run(session: AsyncSession, job: QueuedJob, app: Any) -> dict[str, Any]:
    """Execute a scheduled autonomous agent run in background mode."""
    payload = job.payload or {}
    goal = str(payload.get("goal") or payload.get("prompt") or payload.get("message") or "").strip()
    if not goal:
        raise ValueError("Scheduled 'agent.run' job payload requires a non-empty 'goal'.")
    if app is None or getattr(app, "runtime", None) is None:
        raise RuntimeError("AppContext runtime is unavailable for 'agent.run' job.")
    res = await app.runtime.run(
        job.user_id,
        goal,
        mode="background",
        trigger=f"schedule:{job.schedule_id or job.id}",
    )
    return _serialize_run_result(res)


def build(app: "AppContext") -> SchedulerEngine:
    """Instantiate SchedulerEngine, register built-in handlers, and attach to app.engines."""
    engine = SchedulerEngine(app.db.session_factory, app=app)
    engine.register_job_kind("agent.run", _handle_agent_run)
    app.engines["scheduler"] = engine
    return engine
