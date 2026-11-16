from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.tools import ToolInputError
from steer.api.deps import current_user, get_app, get_session

from . import service as s

router = APIRouter(prefix="/v1/opportunities", tags=["opportunities"])


class StatusIn(BaseModel):
    status: str


def _err(exc: ToolInputError) -> HTTPException:
    return HTTPException(404 if "not found" in str(exc) else 422, str(exc))


@router.get("")
async def list_opps(status: str = "new", kind: str | None = None, limit: int = 50, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [o.to_dict() for o in await s.list_opportunities(db, user, status, kind, limit)]


@router.post("/{opp_id}/status")
async def mark(opp_id: str, body: StatusIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        o = await s.set_status(db, user, opp_id, body.status)
    except ToolInputError as exc:
        raise _err(exc) from exc
    await db.commit()
    return o.to_dict()


@router.get("/watches")
async def watches(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [w.to_dict() for w in await s.list_watches(db, user)]


@router.post("/watches", status_code=201)
async def add_watch(data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        w = await s.add_watch(db, user, data)
    except ToolInputError as exc:
        raise _err(exc) from exc
    await db.commit()
    return w.to_dict()


@router.patch("/watches/{watch_id}")
async def update_watch(watch_id: str, data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        w = await s.update_watch(db, user, watch_id, data)
    except ToolInputError as exc:
        raise _err(exc) from exc
    await db.commit()
    return w.to_dict()


@router.post("/check")
async def check_now(app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    res = await app.engines["opportunities"].check(db, user, notify=False)
    return {"watches_checked": res["watches"], "new": res["new"], "errors": res["errors"]}
