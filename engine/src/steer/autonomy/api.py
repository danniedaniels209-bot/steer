from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_session

from . import service as s

router = APIRouter(prefix="/v1/autonomy", tags=["autonomy"])

LEVEL_HELP = {
    "off": "STEER stays out of this area completely.",
    "suggest": "On its own, STEER only looks and suggests.",
    "draft": "On its own, STEER prepares changes and asks you first.",
    "approve": "On its own, STEER does routine work; anything consequential still asks you.",
    "act": "Most freedom. Sending, paying, publishing and deleting still always ask you.",
}


@router.get("")
async def get_autonomy(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    levels = await s.get_levels(db, user)
    return {"areas": [lv.to_dict() for lv in levels.values()], "levels": [{"level": k, "help": v} for k, v in LEVEL_HELP.items()]}


@router.put("")
async def put_autonomy(levels: dict[str, str], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        out = await s.set_levels(db, user, levels)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await db.commit()
    return {"areas": [lv.to_dict() for lv in out.values()]}


@router.post("/reset")
async def reset_autonomy(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    out = await s.reset(db, user)
    await db.commit()
    return {"areas": [lv.to_dict() for lv in out.values()]}
