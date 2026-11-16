"""HTTP API router for notification inbox, quiet hours preferences, and digests."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.notifications.models import Notification, NotificationPrefs
from steer.notifications.service import (
    flush_held_notifications,
    get_or_create_prefs,
    list_notifications,
    mark_all_read,
    mark_read,
    send_notification,
    update_prefs,
)

router = APIRouter(prefix="/v1/notifications", tags=["notifications"])


class PrefsUpdateIn(BaseModel):
    quiet_enabled: bool | None = None
    quiet_start_hour: int | None = Field(default=None, ge=0, le=23)
    quiet_end_hour: int | None = Field(default=None, ge=0, le=23)
    timezone: str | None = None
    digest_non_urgent: bool | None = None


class NotificationSendIn(BaseModel):
    title: str
    body: str
    category: str = "general"
    priority: str = "normal"
    action_url: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class ReadToggleIn(BaseModel):
    is_read: bool = True


def _prefs_out(prefs: NotificationPrefs) -> dict[str, Any]:
    return {
        "user_id": prefs.user_id,
        "quiet_enabled": prefs.quiet_enabled,
        "quiet_start_hour": prefs.quiet_start_hour,
        "quiet_end_hour": prefs.quiet_end_hour,
        "timezone": prefs.timezone,
        "digest_non_urgent": prefs.digest_non_urgent,
        "updated_at": prefs.updated_at,
    }


def _notif_out(item: Notification) -> dict[str, Any]:
    return {
        "id": item.id,
        "title": item.title,
        "body": item.body,
        "category": item.category,
        "priority": item.priority,
        "status": item.status,
        "digest_id": item.digest_id,
        "source_engine": item.source_engine,
        "action_url": item.action_url,
        "payload": item.payload or {},
        "is_read": item.is_read,
        "read_at": item.read_at,
        "deliver_after": item.deliver_after,
        "delivered_at": item.delivered_at,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def _adapter_for(app: AppContext):
    eng = app.engines.get("notifications")
    return getattr(eng, "adapter", None)


@router.get("/prefs")
async def notifications_get_prefs(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    prefs = await get_or_create_prefs(s, user)
    return _prefs_out(prefs)


@router.put("/prefs")
async def notifications_update_prefs(
    body: PrefsUpdateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        prefs = await update_prefs(
            s,
            user,
            quiet_enabled=body.quiet_enabled,
            quiet_start_hour=body.quiet_start_hour,
            quiet_end_hour=body.quiet_end_hour,
            timezone_name=body.timezone,
            digest_non_urgent=body.digest_non_urgent,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _prefs_out(prefs)


@router.post("/read-all")
async def notifications_mark_all_read(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    count = await mark_all_read(s, user)
    return {"marked_read": count}


@router.post("/flush")
async def notifications_flush_held(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    delivered = await flush_held_notifications(
        s,
        user_id=user,
        adapter=_adapter_for(app),
    )
    return {"delivered_count": len(delivered), "notifications": [_notif_out(d) for d in delivered]}


@router.get("")
async def notifications_list(
    unread_only: bool = False,
    status: str | None = None,
    category: str | None = None,
    include_digested: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        items = await list_notifications(
            s,
            user,
            unread_only=unread_only,
            status=status,
            category=category,
            include_digested=include_digested,
            limit=limit,
            offset=offset,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return [_notif_out(i) for i in items]


@router.post("", status_code=201)
async def notifications_create(
    body: NotificationSendIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        item = await send_notification(
            s,
            user,
            body.title,
            body.body,
            category=body.category,
            priority=body.priority,
            source_engine="api",
            action_url=body.action_url,
            payload=body.payload,
            adapter=_adapter_for(app),
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _notif_out(item)


@router.post("/{notification_id}/read")
async def notifications_mark_read(
    notification_id: str,
    body: ReadToggleIn | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    is_read = True if body is None else body.is_read
    item = await mark_read(s, user, notification_id, is_read=is_read)
    if item is None:
        raise HTTPException(404, "Notification not found")
    return _notif_out(item)
