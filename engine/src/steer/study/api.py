"""HTTP API router for study decks, SM-2 flashcards, quizzes, and exam revision plans."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.study.models import Flashcard, RevisionPlan, StudyDeck, StudyQuiz
from steer.study.service import (
    add_card,
    create_deck,
    create_revision_plan,
    delete_deck,
    generate_quiz_from_notes,
    get_deck,
    list_cards,
    list_decks,
    list_quizzes,
    list_revision_plans,
    review_card,
)

router = APIRouter(prefix="/v1/study", tags=["study"])


class DeckCreateIn(BaseModel):
    title: str
    subject: str | None = None
    description: str | None = None
    exam_date: datetime | None = None


class CardCreateIn(BaseModel):
    deck_id: str
    front: str
    back: str
    tags: list[str] = Field(default_factory=list)
    due_at: datetime | None = None


class CardReviewIn(BaseModel):
    quality: int = Field(..., ge=0, le=5)


class QuizGenerateIn(BaseModel):
    title: str
    notes: str
    deck_id: str | None = None
    num_questions: int = Field(default=5, ge=1, le=20)


class RevisionPlanCreateIn(BaseModel):
    exam_name: str
    exam_date: datetime
    deck_id: str | None = None
    daily_minutes: int = Field(default=45, ge=15, le=480)


def _deck_out(d: StudyDeck) -> dict[str, Any]:
    return {
        "id": d.id,
        "title": d.title,
        "subject": d.subject,
        "description": d.description,
        "exam_date": d.exam_date,
        "created_at": d.created_at,
        "updated_at": d.updated_at,
    }


def _card_out(c: Flashcard) -> dict[str, Any]:
    return {
        "id": c.id,
        "deck_id": c.deck_id,
        "front": c.front,
        "back": c.back,
        "tags": c.tags or [],
        "repetitions": c.repetitions,
        "interval_days": c.interval_days,
        "ease_factor": c.ease_factor,
        "due_at": c.due_at,
        "last_reviewed_at": c.last_reviewed_at,
        "last_quality": c.last_quality,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }


def _quiz_out(q: StudyQuiz) -> dict[str, Any]:
    return {
        "id": q.id,
        "deck_id": q.deck_id,
        "title": q.title,
        "questions": q.questions or [],
        "created_at": q.created_at,
    }


def _plan_out(p: RevisionPlan) -> dict[str, Any]:
    return {
        "id": p.id,
        "deck_id": p.deck_id,
        "exam_name": p.exam_name,
        "exam_date": p.exam_date,
        "sessions": p.sessions or [],
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }


@router.get("/decks")
async def study_list_decks(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_decks(s, user)
    return [_deck_out(d) for d in items]


@router.post("/decks", status_code=201)
async def study_create_deck(
    body: DeckCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await create_deck(
            s,
            user,
            body.title,
            subject=body.subject,
            description=body.description,
            exam_date=body.exam_date,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _deck_out(item)


@router.get("/decks/{deck_id}")
async def study_get_deck(
    deck_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    item = await get_deck(s, user, deck_id)
    if item is None:
        raise HTTPException(404, "Study deck not found")
    return _deck_out(item)


@router.delete("/decks/{deck_id}")
async def study_delete_deck(
    deck_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_deck(s, user, deck_id)
    if not deleted:
        raise HTTPException(404, "Study deck not found")
    return {"deleted": True, "id": deck_id}


@router.get("/cards")
async def study_list_cards(
    deck_id: str | None = None,
    due_only: bool = False,
    limit: int = Query(default=100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_cards(s, user, deck_id=deck_id, due_only=due_only, limit=limit)
    return [_card_out(c) for c in items]


@router.post("/cards", status_code=201)
async def study_add_card(
    body: CardCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await add_card(
            s,
            user,
            body.deck_id,
            body.front,
            body.back,
            tags=body.tags,
            due_at=body.due_at,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _card_out(item)


@router.post("/cards/{card_id}/review")
async def study_review_card(
    card_id: str,
    body: CardReviewIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await review_card(s, user, card_id, body.quality)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if item is None:
        raise HTTPException(404, "Flashcard not found")
    return _card_out(item)


@router.get("/quizzes")
async def study_list_quizzes(
    deck_id: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_quizzes(s, user, deck_id=deck_id)
    return [_quiz_out(q) for q in items]


@router.post("/quizzes", status_code=201)
async def study_generate_quiz(
    body: QuizGenerateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        item = await generate_quiz_from_notes(
            s,
            user,
            body.title,
            body.notes,
            deck_id=body.deck_id,
            num_questions=body.num_questions,
            gateway=app.gateway,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _quiz_out(item)


@router.get("/plans")
async def study_list_plans(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_revision_plans(s, user)
    return [_plan_out(p) for p in items]


@router.post("/plans", status_code=201)
async def study_create_plan(
    body: RevisionPlanCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        item = await create_revision_plan(
            s,
            user,
            body.exam_name,
            body.exam_date,
            deck_id=body.deck_id,
            daily_minutes=body.daily_minutes,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _plan_out(item)
