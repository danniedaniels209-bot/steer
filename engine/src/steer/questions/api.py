"""FastAPI routes for steer.questions (/v1/questions)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.llm.context import user_scope

from . import service

router = APIRouter(prefix="/v1/questions", tags=["questions"])


def _http(exc: Exception) -> HTTPException:
    if isinstance(exc, LookupError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, PermissionError):
        return HTTPException(status_code=403, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


class QuestionCreateIn(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    context: str | None = Field(default=None, max_length=5000)
    options: list[str] = Field(default_factory=list, max_length=20)
    category: str = Field(default="general", max_length=64)
    priority: str = Field(default="normal", max_length=32)
    source_engine: str | None = Field(default=None, max_length=64)
    source_run_id: str | None = Field(default=None, max_length=64)
    source_ref: str | None = Field(default=None, max_length=200)
    resume_goal: str | None = Field(default=None, max_length=5000)
    memory_category: str = Field(default="preference", max_length=32)
    memory_tags: list[str] = Field(default_factory=list, max_length=25)


class QuestionAnswerIn(BaseModel):
    answer: str = Field(..., min_length=1, max_length=5000)
    save_to_memory: bool = True
    resume_work: bool = True


class QuestionDismissIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


@router.get("")
async def list_questions(
    status: str = "pending",
    limit: int = Query(50, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        rows = await service.list_questions(s, user_id, status=status, limit=limit)
        return {"count": len(rows), "questions": [q.to_dict() for q in rows]}
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("")
async def create_question(
    body: QuestionCreateIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        row = await service.ask_question(s, user_id, **body.model_dump())
        await s.commit()
        return row.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/{question_id}")
async def get_question(
    question_id: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    row = await service.get_question(s, user_id, question_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"Question '{question_id}' not found.")
    return row.to_dict()


@router.post("/{question_id}/answer")
async def answer_question(
    question_id: str,
    body: QuestionAnswerIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        with user_scope(user_id):
            res = await service.answer_question(
                s,
                user_id,
                question_id,
                body.answer,
                save_to_memory=body.save_to_memory,
                resume_work=body.resume_work,
                runtime=app.runtime,
                gateway=app.gateway,
            )
        await s.commit()
        return res
    except (LookupError, ValueError) as exc:
        raise _http(exc) from exc


@router.post("/{question_id}/dismiss")
async def dismiss_question(
    question_id: str,
    body: QuestionDismissIn | None = None,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.dismiss_question(s, user_id, question_id, reason=body.reason if body else None)
        await s.commit()
        return res
    except (LookupError, ValueError) as exc:
        raise _http(exc) from exc
