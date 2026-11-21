"""HTTP API for per-account tool usage, adaptive Today shortcuts, preferences, reset, export, and aggregated admin stats."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.admin.api import require_admin
from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service

router = APIRouter(tags=["usage"])


class ToolUseEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str = Field(min_length=1, max_length=120)
    count: int = Field(default=1, ge=1, le=1000)
    used_at: datetime | None = None


class ToolUseIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str | None = Field(default=None, min_length=1, max_length=120)
    count: int = Field(default=1, ge=1, le=1000)
    used_at: datetime | None = None
    keys: list[str] | None = Field(default=None, max_length=100)
    items: list[ToolUseEvent] | None = Field(default=None, max_length=100)


class UsagePreferencesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    adaptive_enabled: bool | None = None
    manual_pins: list[str] | None = Field(default=None, max_length=10)


class UsageResetIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clear_pins: bool = False


@router.post("/v1/usage/tools")
async def record_tool_usage(
    body: ToolUseIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    events: list[tuple[str, int, datetime | None]] = []
    if body.key is not None:
        events.append((body.key, body.count, body.used_at))
    for k in body.keys or []:
        events.append((k, 1, body.used_at))
    for item in body.items or []:
        events.append((item.key, item.count, item.used_at))

    if not events:
        raise HTTPException(422, "provide key, keys, or items")

    recorded: list[dict[str, Any]] = []
    ignored = 0
    for raw_key, count, used_at in events:
        row = await service.record_tool_use(s, user, raw_key, count=count, used_at=used_at)
        if row is None:
            ignored += 1
        else:
            recorded.append(row.to_dict(effective_score=service.effective_score(row)))
    await s.commit()
    return {
        "ok": True,
        "recorded_count": len(recorded),
        "ignored_count": ignored,
        "recorded": recorded,
    }


@router.get("/v1/usage/tools/top")
async def get_top_tools(
    response: Response,
    limit: int = Query(default=4, ge=1, le=12),
    app: AppContext = Depends(get_app),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    return await service.top_tools_for_user(s, user, limit=limit, app=app)


@router.get("/v1/usage/tools")
async def get_my_tool_usage(
    response: Response,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    return await service.export_user_usage(s, user)


@router.get("/v1/usage/export")
async def export_my_tool_usage(
    response: Response,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    return await service.export_user_usage(s, user)


@router.put("/v1/usage/tools/preferences")
@router.patch("/v1/usage/tools/preferences")
async def put_tool_usage_preferences(
    body: UsagePreferencesIn,
    app: AppContext = Depends(get_app),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    await service.update_preferences(
        s,
        user,
        adaptive_enabled=body.adaptive_enabled,
        manual_pins=body.manual_pins,
    )
    await s.commit()
    return await service.top_tools_for_user(s, user, limit=4, app=app)


@router.post("/v1/usage/tools/reset")
async def reset_my_tool_usage(
    body: UsageResetIn | None = None,
    app: AppContext = Depends(get_app),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    deleted = await service.reset_user_usage(s, user, clear_pins=bool(body and body.clear_pins))
    await s.commit()
    top = await service.top_tools_for_user(s, user, limit=4, app=app)
    return {"reset": True, "deleted_count": deleted, **top}


@router.delete("/v1/usage/tools")
async def delete_my_tool_usage(
    clear_pins: bool = False,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
) -> dict[str, Any]:
    deleted = await service.reset_user_usage(s, user, clear_pins=clear_pins)
    await s.commit()
    return {"deleted": True, "deleted_count": deleted}


@router.get("/v1/admin/usage/tools")
async def admin_aggregated_tool_usage(
    response: Response,
    limit: int = Query(default=20, ge=1, le=100),
    user_id: str | None = Query(default=None),
    s: AsyncSession = Depends(get_session),
    _who: str = Depends(require_admin),
) -> dict[str, Any]:
    """Admins may see only aggregated top tools across all users, never per-user usage or user IDs."""
    if user_id is not None:
        raise HTTPException(403, "per-user tool usage is private")
    response.headers["Cache-Control"] = "no-store"
    return {"tools": await service.aggregated_top_tools(s, limit=limit)}
