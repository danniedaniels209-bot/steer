from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.tools import ToolInputError
from steer.api.deps import current_user, get_app, get_session

from . import service as s

router = APIRouter(prefix="/v1/content", tags=["content"])


class DraftIn(BaseModel):
    kind: str
    brief: str
    platform: str | None = None
    variants: int = Field(1, ge=1, le=3)


@router.get("/items")
async def items(status: str | None = None, platform: str | None = None, limit: int = 50, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [i.to_dict() for i in await s.list_items(db, user, status, platform, limit)]


@router.post("/draft", status_code=201)
async def draft(body: DraftIn, app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        out = await s.draft(app, db, user, kind=body.kind, platform=body.platform, brief=body.brief, variants=body.variants)
    except ToolInputError as exc:
        raise HTTPException(400, str(exc)) from exc
    await db.commit()
    return [i.to_dict() for i in out]


def _bounded(data: dict[str, Any], limit: int = 100_000) -> None:
    import json

    if len(json.dumps(data, default=str)) > limit:
        raise HTTPException(413, "That's too much text for one item.")


@router.patch("/items/{item_id}")
async def update(item_id: str, data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    _bounded(data)
    try:
        it = await s.update_item(db, user, item_id, data)
    except ToolInputError as exc:
        raise HTTPException(404 if "not found" in str(exc) else 400, str(exc)) from exc
    await db.commit()
    return it.to_dict()


@router.get("/voice")
async def voice(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    v = await s.get_voice(db, user)
    return v.to_dict() if v else {}


@router.put("/voice")
async def put_voice(data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    _bounded(data)
    v = await s.update_voice(db, user, data)
    await db.commit()
    return v.to_dict()


@router.get("/limits")
async def limits(user: str = Depends(current_user)):
    return {"characters": s.LIMITS, "hashtags": s.HASHTAG_LIMITS}
