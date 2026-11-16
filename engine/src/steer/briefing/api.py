"""HTTP API router for latest briefing, briefing history, and manual generation."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.briefing.models import Briefing
from steer.briefing.service import generate_briefing, get_latest_briefing, list_briefings

router = APIRouter(prefix="/v1/briefing", tags=["briefing"])


class BriefingGenerateIn(BaseModel):
    kind: str = "morning"
    notify: bool = True


def _briefing_out(item: Briefing) -> dict[str, Any]:
    return {
        "id": item.id,
        "kind": item.kind,
        "title": item.title,
        "summary": item.summary,
        "snapshot": item.snapshot or {},
        "notification_id": item.notification_id,
        "period_start": item.period_start,
        "period_end": item.period_end,
        "created_at": item.created_at,
    }


@router.get("/latest")
async def briefing_latest(
    kind: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await get_latest_briefing(s, user, kind=kind)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if item is None:
        raise HTTPException(404, "No briefing found")
    return _briefing_out(item)


@router.get("/history")
async def briefing_history(
    kind: str | None = None,
    limit: int = Query(default=30, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        items = await list_briefings(s, user, kind=kind, limit=limit, offset=offset)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return [_briefing_out(i) for i in items]


@router.post("/generate", status_code=201)
async def briefing_generate(
    body: BriefingGenerateIn | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    req = body or BriefingGenerateIn()
    notif_engine = app.engines.get("notifications")
    adapter = getattr(notif_engine, "adapter", None)
    try:
        item = await generate_briefing(
            s,
            user,
            kind=req.kind,
            gateway=app.gateway,
            adapter=adapter,
            notify=req.notify,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _briefing_out(item)
