"""FastAPI router for /v1/habits."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service
from .models import HabitLog

router = APIRouter(prefix="/v1/habits", tags=["habits"])


class HabitCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    cadence: str = Field(default="daily", max_length=16)
    target_per_period: int = Field(default=1, ge=1, le=100)
    reminder_hour: int | None = Field(default=9, ge=0, le=23)
    description: str | None = Field(default=None, max_length=5000)


class HabitUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    cadence: str | None = Field(default=None, max_length=16)
    target_per_period: int | None = Field(default=None, ge=1, le=100)
    reminder_hour: int | None = Field(default=None, ge=0, le=23)
    active: bool | None = None


class HabitLogIn(BaseModel):
    notes: str | None = Field(default=None, max_length=5000)
    completed_at: str | None = Field(default=None, max_length=64)


class HabitCheckinIn(BaseModel):
    respect_hour: bool = False


@router.get("")
async def list_habits_route(
    active_only: bool = Query(True),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = await service.list_habits(s, user, active_only=active_only)
    stats = await service.get_habit_stats(s, user)
    return {"habits": [r.to_dict() for r in rows], "stats": stats}


@router.post("")
async def create_habit_route(
    body: HabitCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        habit = await service.create_habit(
            s,
            user,
            body.title,
            cadence=body.cadence,
            target_per_period=body.target_per_period,
            reminder_hour=body.reminder_hour,
            description=body.description,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await s.commit()
    return habit.to_dict()


@router.get("/stats")
async def habit_stats_route(
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    return await service.get_habit_stats(s, user)


@router.post("/checkin")
async def habit_checkin_route(
    body: HabitCheckinIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    notif_engine = app.engines.get("notifications")
    adapter = getattr(notif_engine, "adapter", None)
    sent = await service.send_habit_checkins(
        s,
        user,
        adapter=adapter,
        respect_hour=body.respect_hour,
    )
    await s.commit()
    return {"sent": sent, "count": len(sent)}


@router.post("/{habit_id}/log")
async def log_habit_route(
    habit_id: str,
    body: HabitLogIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        res = await service.log_completion(
            s,
            user,
            habit_id,
            notes=body.notes,
            completed_at=body.completed_at,
        )
    except ValueError as exc:
        msg = str(exc)
        status = 404 if "not found" in msg.lower() else 400
        raise HTTPException(status_code=status, detail=msg) from exc
    await s.commit()
    return res


@router.get("/{habit_id}/logs")
async def list_habit_logs_route(
    habit_id: str,
    limit: int = Query(50, ge=1, le=200),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    habit = await service.resolve_habit(s, user, habit_id)
    if habit is None:
        raise HTTPException(status_code=404, detail="Habit not found")
    logs = list(
        (
            await s.scalars(
                select(HabitLog)
                .where(HabitLog.user_id == user, HabitLog.habit_id == habit.id)
                .order_by(HabitLog.completed_at.desc())
                .limit(limit)
            )
        ).all()
    )
    return {"habit": habit.to_dict(), "logs": [lg.to_dict() for lg in logs]}


@router.patch("/{habit_id}")
async def update_habit_route(
    habit_id: str,
    body: HabitUpdateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    habit = await service.resolve_habit(s, user, habit_id)
    if habit is None:
        raise HTTPException(status_code=404, detail="Habit not found")
    if body.title is not None:
        habit.title = body.title.strip()
    if body.description is not None:
        habit.description = body.description.strip() or None
    if body.cadence is not None:
        cad = body.cadence.strip().lower()
        if cad not in ("daily", "weekly"):
            raise HTTPException(status_code=400, detail="cadence must be 'daily' or 'weekly'")
        habit.cadence = cad
    if body.target_per_period is not None:
        habit.target_per_period = body.target_per_period
    if body.reminder_hour is not None:
        habit.reminder_hour = body.reminder_hour
    if body.active is not None:
        habit.active = body.active
    habit.updated_at = datetime.now(timezone.utc)
    await s.commit()
    return habit.to_dict()


@router.delete("/{habit_id}")
async def archive_habit_route(
    habit_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    habit = await service.resolve_habit(s, user, habit_id)
    if habit is None:
        raise HTTPException(status_code=404, detail="Habit not found")
    habit.active = False
    habit.updated_at = datetime.now(timezone.utc)
    await s.commit()
    return {"archived": True, "habit": habit.to_dict()}
