"""HTTP API router for user cron schedules and job queue visibility/control."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.scheduler.models import QueuedJob, ScheduledCron
from steer.scheduler.service import (
    cancel_job,
    create_schedule,
    delete_schedule,
    enqueue_job,
    get_schedule,
    list_jobs,
    list_schedules,
    update_schedule,
)

router = APIRouter(prefix="/v1/scheduler", tags=["scheduler"])


class ScheduleCreateIn(BaseModel):
    name: str
    kind: str = "agent.run"
    cron_expr: str
    timezone: str = "UTC"
    lane: str = "background"
    payload: dict[str, Any] = Field(default_factory=dict)
    enabled: bool = True
    max_attempts: int = Field(default=3, ge=1, le=20)


class ScheduleUpdateIn(BaseModel):
    name: str | None = None
    cron_expr: str | None = None
    timezone: str | None = None
    lane: str | None = None
    payload: dict[str, Any] | None = None
    enabled: bool | None = None
    max_attempts: int | None = Field(default=None, ge=1, le=20)


class JobEnqueueIn(BaseModel):
    kind: str = "agent.run"
    lane: str = "background"
    payload: dict[str, Any] = Field(default_factory=dict)
    run_at: datetime | None = None
    max_attempts: int = Field(default=3, ge=1, le=20)
    idempotency_key: str | None = None


def _schedule_out(item: ScheduledCron) -> dict[str, Any]:
    return {
        "id": item.id,
        "name": item.name,
        "kind": item.kind,
        "cron_expr": item.cron_expr,
        "timezone": item.timezone,
        "lane": item.lane,
        "payload": item.payload or {},
        "enabled": item.enabled,
        "next_run_at": item.next_run_at,
        "last_run_at": item.last_run_at,
        "max_attempts": item.max_attempts,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def _job_out(item: QueuedJob) -> dict[str, Any]:
    return {
        "id": item.id,
        "schedule_id": item.schedule_id,
        "kind": item.kind,
        "lane": item.lane,
        "priority_rank": item.priority_rank,
        "status": item.status,
        "payload": item.payload or {},
        "result": item.result,
        "idempotency_key": item.idempotency_key,
        "run_at": item.run_at,
        "attempts": item.attempts,
        "max_attempts": item.max_attempts,
        "last_error": item.last_error,
        "finished_at": item.finished_at,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


@router.get("/kinds")
async def scheduler_list_kinds(
    app: AppContext = Depends(get_app),
    user: str = Depends(current_user),
):
    engine = app.engines.get("scheduler")
    kinds = engine.list_job_kinds() if engine is not None else []
    return {"kinds": kinds}


@router.get("/schedules")
async def scheduler_list_schedules(
    enabled: bool | None = None,
    kind: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_schedules(s, user, enabled=enabled, kind=kind)
    return [_schedule_out(i) for i in items]


@router.post("/schedules", status_code=201)
async def scheduler_create_schedule(
    body: ScheduleCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    eng = app.engines.get("scheduler") if hasattr(app, "engines") else None
    allowed_kinds = eng.list_job_kinds() if eng is not None else ("agent.run",)
    try:
        item = await create_schedule(
            s,
            user,
            body.name,
            body.kind,
            body.cron_expr,
            timezone_name=body.timezone,
            lane=body.lane,
            payload=body.payload,
            enabled=body.enabled,
            max_attempts=body.max_attempts,
            registered_kinds=allowed_kinds,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _schedule_out(item)


@router.get("/schedules/{schedule_id}")
async def scheduler_get_schedule(
    schedule_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    item = await get_schedule(s, user, schedule_id)
    if item is None:
        raise HTTPException(404, "Schedule not found")
    return _schedule_out(item)


@router.patch("/schedules/{schedule_id}")
async def scheduler_update_schedule(
    schedule_id: str,
    body: ScheduleUpdateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await update_schedule(
            s,
            user,
            schedule_id,
            name=body.name,
            cron_expr=body.cron_expr,
            timezone_name=body.timezone,
            lane=body.lane,
            payload=body.payload,
            enabled=body.enabled,
            max_attempts=body.max_attempts,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if item is None:
        raise HTTPException(404, "Schedule not found")
    return _schedule_out(item)


@router.delete("/schedules/{schedule_id}")
async def scheduler_delete_schedule(
    schedule_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_schedule(s, user, schedule_id)
    if not deleted:
        raise HTTPException(404, "Schedule not found")
    return {"deleted": True, "id": schedule_id}


@router.get("/jobs")
async def scheduler_list_jobs(
    status: str | None = None,
    lane: str | None = None,
    kind: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        items = await list_jobs(s, user, status=status, lane=lane, kind=kind, limit=limit)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return [_job_out(i) for i in items]


@router.post("/jobs", status_code=201)
async def scheduler_enqueue_job(
    body: JobEnqueueIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await enqueue_job(
            s,
            user,
            body.kind,
            lane=body.lane,
            payload=body.payload,
            run_at=body.run_at,
            max_attempts=body.max_attempts,
            idempotency_key=body.idempotency_key,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _job_out(item)


@router.delete("/jobs/{job_id}")
async def scheduler_cancel_job(
    job_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    cancelled = await cancel_job(s, user, job_id)
    if not cancelled:
        raise HTTPException(404, "Pending job not found")
    return {"cancelled": True, "id": job_id}
