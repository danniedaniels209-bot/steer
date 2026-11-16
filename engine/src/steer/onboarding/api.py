from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session

from . import service as s

router = APIRouter(prefix="/v1/onboarding", tags=["onboarding"])


class AnswerIn(BaseModel):
    question_id: str
    answer: Any = None


class SkipIn(BaseModel):
    question_id: str


@router.get("")
async def state(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    st = await s.get_state(db, user)
    await db.commit()
    return s.view(st)


@router.get("/questions")
async def questions(user: str = Depends(current_user)):
    return [q.to_dict() for q in s.QUESTIONS]


@router.post("/answer")
async def answer(body: AnswerIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        out = await s.answer(db, user, body.question_id, body.answer)
    except s.AnswerError as exc:
        raise HTTPException(422, str(exc)) from exc
    await db.commit()
    return out


@router.post("/skip")
async def skip(body: SkipIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        out = await s.skip(db, user, body.question_id)
    except s.AnswerError as exc:
        raise HTTPException(422, str(exc)) from exc
    await db.commit()
    return out


@router.post("/finish")
async def finish(app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return await s.finish(app, db, user)


@router.post("/restart")
async def restart(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    out = await s.restart(db, user)
    await db.commit()
    return out
