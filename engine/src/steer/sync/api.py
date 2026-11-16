"""FastAPI router for /v1/sync."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_session

from . import service

router = APIRouter(prefix="/v1/sync", tags=["sync"])


class SyncPushItemIn(BaseModel):
    table: str = Field(..., min_length=1)
    row_id: str | None = None
    op: str = "upsert"  # upsert | delete
    base_version: int | None = None
    version: int | None = None
    updated_at: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class SyncPushIn(BaseModel):
    client_id: str | None = None
    changes: list[SyncPushItemIn] = Field(default_factory=list)


@router.get("/tables")
async def sync_tables_route(_user: str = Depends(current_user)) -> dict[str, Any]:
    return {"tables": list(service.SYNC_TABLES.keys())}


@router.get("/pull")
async def sync_pull_route(
    since: int = Query(0, ge=0),
    tables: str | None = Query(None, description="Comma-separated sync table names"),
    limit: int = Query(500, ge=1, le=2000),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        res = await service.pull_changes(s, user, since=since, tables=tables, limit=limit)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await s.commit()
    return res


@router.post("/push")
async def sync_push_route(
    body: SyncPushIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    payload_items = [item.model_dump() for item in body.changes]
    try:
        res = await service.push_changes(s, user, payload_items, client_id=body.client_id)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await s.commit()
    return res
