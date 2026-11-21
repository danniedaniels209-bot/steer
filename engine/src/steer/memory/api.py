"""HTTP API router for full user control over memories."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.memory.models import MemoryItem
from steer.memory.service import (
    delete_all_memories,
    delete_memory,
    get_memory,
    list_memories,
    recall_memories,
    remember_memory,
    update_memory,
)

router = APIRouter(prefix="/v1/memory", tags=["memory"])


class MemoryCreateIn(BaseModel):
    content: str = Field(..., max_length=2000)
    category: str = Field(default="fact", max_length=32)
    summary: str | None = Field(default=None, max_length=200)
    tags: list[str] = Field(default_factory=list, max_length=25)
    pinned: bool = False
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class MemoryUpdateIn(BaseModel):
    content: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=32)
    summary: str | None = Field(default=None, max_length=200)
    tags: list[str] | None = Field(default=None, max_length=25)
    pinned: bool | None = None
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class MemoryOut(BaseModel):
    id: str
    category: str
    content: str
    summary: str | None
    tags: list[str]
    source: str
    confidence: float
    pinned: bool
    has_embedding: bool
    last_accessed_at: datetime | None
    created_at: datetime
    updated_at: datetime


def _to_out(item: MemoryItem) -> dict[str, Any]:
    return {
        "id": item.id,
        "category": item.category,
        "content": item.content,
        "summary": item.summary,
        "tags": item.tags or [],
        "source": item.source,
        "confidence": item.confidence,
        "pinned": item.pinned,
        "has_embedding": bool(item.embedding),
        "last_accessed_at": item.last_accessed_at,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


@router.get("")
async def memory_list(
    category: str | None = None,
    tag: str | None = None,
    pinned: bool | None = None,
    q: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        items = await list_memories(
            s, user, category=category, tag=tag, pinned=pinned, query=q, limit=limit, offset=offset
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return [_to_out(i) for i in items]


@router.post("", status_code=201)
async def memory_create(
    body: MemoryCreateIn,
    app: AppContext = Depends(get_app),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await remember_memory(
            s,
            user,
            body.content,
            category=body.category,
            summary=body.summary,
            tags=body.tags,
            source="user",
            confidence=body.confidence,
            pinned=body.pinned,
            gateway=app.gateway,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _to_out(item)


@router.get("/export")
async def memory_export(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_memories(s, user, limit=1000, offset=0)
    tool_usage: dict[str, Any] = {"adaptive_enabled": True, "manual_pins": [], "tools": []}
    try:
        from steer.usage.service import export_user_usage

        tool_usage = await export_user_usage(s, user)
    except Exception:  # noqa: BLE001
        pass
    return {
        "memories": [_to_out(i) for i in items],
        "tool_usage": tool_usage,
    }


@router.get("/recall")
async def memory_recall(
    query: str,
    category: str | None = None,
    limit: int = Query(default=8, ge=1, le=50),
    app: AppContext = Depends(get_app),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        matches = await recall_memories(
            s, user, query, category=category, limit=limit, gateway=app.gateway
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return [
        {**_to_out(m.item), "score": m.score, "match_type": m.match_type}
        for m in matches
    ]


@router.get("/{memory_id}")
async def memory_get(
    memory_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    item = await get_memory(s, user, memory_id)
    if item is None:
        raise HTTPException(404, "memory not found")
    return _to_out(item)


@router.patch("/{memory_id}")
async def memory_patch(
    memory_id: str,
    body: MemoryUpdateIn,
    app: AppContext = Depends(get_app),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await update_memory(
            s,
            user,
            memory_id,
            content=body.content,
            category=body.category,
            summary=body.summary,
            tags=body.tags,
            confidence=body.confidence,
            pinned=body.pinned,
            gateway=app.gateway,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if item is None:
        raise HTTPException(404, "memory not found")
    return _to_out(item)


@router.delete("/{memory_id}")
async def memory_delete(
    memory_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    if not await delete_memory(s, user, memory_id):
        raise HTTPException(404, "memory not found")
    return {"deleted": True, "id": memory_id}


@router.delete("")
async def memory_clear(
    category: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        count = await delete_all_memories(s, user, category=category)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"deleted_count": count}
