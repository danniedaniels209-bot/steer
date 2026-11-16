"""HTTP API router for proactive watch rules."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.watchers.models import WatchRule
from steer.watchers.service import (
    check_due_watches,
    create_watch,
    delete_watch,
    get_watch,
    list_upcoming_watches,
    list_watches,
    resolve_watch,
    snooze_watch,
    update_watch,
)

router = APIRouter(prefix="/v1/watchers", tags=["watchers"])


class WatchCreateIn(BaseModel):
    title: str
    due_at: datetime
    kind: str = "deadline"
    description: str | None = None
    lead_times_minutes: list[int] | None = None
    priority: str = "high"
    repeat_interval_days: int | None = Field(default=None, ge=1)
    source_ref: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class WatchUpdateIn(BaseModel):
    title: str | None = None
    description: str | None = None
    due_at: datetime | None = None
    lead_times_minutes: list[int] | None = None
    priority: str | None = None
    status: str | None = None
    payload: dict[str, Any] | None = None


class WatchSnoozeIn(BaseModel):
    until: datetime


class WatchResolveIn(BaseModel):
    advance_recurring: bool = True


def _watch_out(w: WatchRule) -> dict[str, Any]:
    return {
        "id": w.id,
        "kind": w.kind,
        "title": w.title,
        "description": w.description,
        "due_at": w.due_at,
        "lead_times_minutes": w.lead_times_minutes or [],
        "fired_lead_times": w.fired_lead_times or [],
        "overdue_notified": w.overdue_notified,
        "priority": w.priority,
        "repeat_interval_days": w.repeat_interval_days,
        "status": w.status,
        "snoozed_until": w.snoozed_until,
        "source_ref": w.source_ref,
        "payload": w.payload or {},
        "created_at": w.created_at,
        "updated_at": w.updated_at,
    }


def _adapter_for(app: AppContext):
    eng = app.engines.get("notifications")
    return getattr(eng, "adapter", None)


@router.get("/upcoming")
async def watchers_upcoming(
    within_hours: float = Query(default=48.0, ge=1.0, le=8760.0),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_upcoming_watches(s, user, within_hours=within_hours)
    return [_watch_out(w) for w in items]


@router.post("/check")
async def watchers_check_due(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    triggered = await check_due_watches(s, user_id=user, adapter=_adapter_for(app))
    return {
        "triggered_count": len(triggered),
        "alerts": [
            {
                "watch_id": t.watch.id,
                "trigger_type": t.trigger_type,
                "lead_minutes": t.lead_minutes,
                "notification_id": t.notification.id,
            }
            for t in triggered
        ],
    }


@router.get("")
async def watchers_list(
    status: str | None = None,
    kind: str | None = None,
    limit: int = Query(default=100, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        items = await list_watches(s, user, status=status, kind=kind, limit=limit)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return [_watch_out(w) for w in items]


@router.post("", status_code=201)
async def watchers_create(
    body: WatchCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await create_watch(
            s,
            user,
            body.title,
            body.due_at,
            kind=body.kind,
            description=body.description,
            lead_times_minutes=body.lead_times_minutes,
            priority=body.priority,
            repeat_interval_days=body.repeat_interval_days,
            source_ref=body.source_ref,
            payload=body.payload,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _watch_out(item)


@router.get("/{watch_id}")
async def watchers_get(
    watch_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    item = await get_watch(s, user, watch_id)
    if item is None:
        raise HTTPException(404, "Watch rule not found")
    return _watch_out(item)


@router.patch("/{watch_id}")
async def watchers_update(
    watch_id: str,
    body: WatchUpdateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await update_watch(
            s,
            user,
            watch_id,
            title=body.title,
            description=body.description,
            due_at=body.due_at,
            lead_times_minutes=body.lead_times_minutes,
            priority=body.priority,
            status=body.status,
            payload=body.payload,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if item is None:
        raise HTTPException(404, "Watch rule not found")
    return _watch_out(item)


@router.post("/{watch_id}/snooze")
async def watchers_snooze(
    watch_id: str,
    body: WatchSnoozeIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    item = await snooze_watch(s, user, watch_id, body.until)
    if item is None:
        raise HTTPException(404, "Watch rule not found")
    return _watch_out(item)


@router.post("/{watch_id}/resolve")
async def watchers_resolve(
    watch_id: str,
    body: WatchResolveIn | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    advance = True if body is None else body.advance_recurring
    item = await resolve_watch(s, user, watch_id, advance_recurring=advance)
    if item is None:
        raise HTTPException(404, "Watch rule not found")
    return _watch_out(item)


@router.delete("/{watch_id}")
async def watchers_delete(
    watch_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_watch(s, user, watch_id)
    if not deleted:
        raise HTTPException(404, "Watch rule not found")
    return {"deleted": True, "id": watch_id}
