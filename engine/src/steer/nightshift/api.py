"""FastAPI routes for steer.nightshift (/v1/nightshift)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service
from .models import NightshiftCycle

router = APIRouter(prefix="/v1/nightshift", tags=["nightshift"])


class NightshiftConfigIn(BaseModel):
    enabled: bool | None = None
    timezone: str | None = None
    window_start_hour: int | None = None
    window_end_hour: int | None = None
    max_tasks_per_night: int | None = None
    max_steps_per_task: int | None = None
    max_ai_calls_per_night: int | None = None
    max_rpm: int | None = None
    focus_areas: list[str] | None = None


class NightshiftTaskIn(BaseModel):
    title: str = Field(..., min_length=1)
    goal: str = Field(..., min_length=1)
    kind: str = "custom"
    priority: int = Field(2, ge=1, le=3)
    task_key: str | None = None


class NightshiftRunIn(BaseModel):
    force: bool = False
    max_slices: int = Field(8, ge=1, le=50)


@router.get("/config")
async def get_config(s: AsyncSession = Depends(get_session), user_id: str = Depends(current_user)) -> dict[str, Any]:
    cfg = await service.get_or_create_config(s, user_id)
    win = await service.resolve_user_window(s, user_id)
    await s.commit()
    return {"config": cfg.to_dict(), "window": win}


@router.put("/config")
async def put_config(
    body: NightshiftConfigIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        cfg = await service.update_config(
            s,
            user_id,
            enabled=body.enabled,
            timezone_name=body.timezone,
            window_start_hour=body.window_start_hour,
            window_end_hour=body.window_end_hour,
            max_tasks_per_night=body.max_tasks_per_night,
            max_steps_per_task=body.max_steps_per_task,
            max_ai_calls_per_night=body.max_ai_calls_per_night,
            max_rpm=body.max_rpm,
            focus_areas=body.focus_areas,
        )
        win = await service.resolve_user_window(s, user_id)
        await s.commit()
        return {"config": cfg.to_dict(), "window": win}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/tasks")
async def add_task(
    body: NightshiftTaskIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        t = await service.queue_custom_task(
            s, user_id, body.title, body.goal, kind=body.kind, priority=body.priority, task_key=body.task_key
        )
        await s.commit()
        return t.to_dict()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/run")
async def run_now(
    body: NightshiftRunIn | None = None,
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    req = body or NightshiftRunIn()
    engine = app.engines.get("nightshift")
    pacer = getattr(engine, "pacer", None)
    return await service.run_round_robin_tick(
        app.db.session_factory,
        app.runtime,
        force=req.force,
        user_ids=[user_id],
        max_slices=req.max_slices,
        pacer=pacer,
    )


@router.get("/cycles")
async def list_cycles(
    limit: int = Query(14, ge=1, le=90),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = list(
        (
            await s.scalars(
                select(NightshiftCycle)
                .where(NightshiftCycle.user_id == user_id)
                .order_by(NightshiftCycle.night_key.desc(), NightshiftCycle.started_at.desc())
                .limit(limit)
            )
        ).all()
    )
    return {"count": len(rows), "cycles": [c.to_dict() for c in rows]}


@router.get("/report")
async def get_report(
    night_key: str | None = None,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    return await service.get_night_report(s, user_id, night_key=night_key)
