"""Business logic for SM-2 spaced repetition, decks, AI quiz generation, and exam revision plans."""

from __future__ import annotations

import json
import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.llm.types import Priority
from steer.study.models import Flashcard, RevisionPlan, StudyDeck, StudyQuiz

logger = logging.getLogger(__name__)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_sm2(
    *,
    quality: int,
    repetitions: int,
    interval_days: int,
    ease_factor: float,
    now: datetime | None = None,
) -> tuple[int, int, float, datetime]:
    """Pure SM-2 calculation returning (repetitions, interval_days, ease_factor, next_due_utc)."""
    if not 0 <= quality <= 5:
        raise ValueError("SM-2 review quality must be an integer between 0 and 5.")

    ref_now = _as_utc(now) or utcnow()
    if quality < 3:
        new_reps = 0
        new_interval = 1
    else:
        if repetitions == 0:
            new_interval = 1
        elif repetitions == 1:
            new_interval = 6
        else:
            new_interval = max(1, int(round(interval_days * ease_factor)))
        new_reps = repetitions + 1

    new_ef = ease_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    new_ef = max(1.3, round(new_ef, 4))
    next_due = ref_now + timedelta(days=new_interval)
    return new_reps, new_interval, new_ef, next_due


async def create_deck(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    subject: str | None = None,
    description: str | None = None,
    exam_date: datetime | None = None,
) -> StudyDeck:
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Deck title cannot be empty.")
    now = utcnow()
    deck = StudyDeck(
        user_id=user_id,
        title=clean_title,
        subject=subject.strip() if subject else None,
        description=description.strip() if description else None,
        exam_date=_as_utc(exam_date),
        created_at=now,
        updated_at=now,
    )
    session.add(deck)
    await session.commit()
    await session.refresh(deck)
    return deck


async def get_deck(session: AsyncSession, user_id: str, deck_id: str) -> StudyDeck | None:
    stmt = select(StudyDeck).where(StudyDeck.user_id == user_id, StudyDeck.id == deck_id)
    return (await session.execute(stmt)).scalars().first()


async def list_decks(session: AsyncSession, user_id: str) -> list[StudyDeck]:
    stmt = select(StudyDeck).where(StudyDeck.user_id == user_id).order_by(StudyDeck.updated_at.desc())
    return list((await session.execute(stmt)).scalars().all())


async def delete_deck(session: AsyncSession, user_id: str, deck_id: str) -> bool:
    await session.execute(
        delete(Flashcard).where(Flashcard.user_id == user_id, Flashcard.deck_id == deck_id)
    )
    res = await session.execute(delete(StudyDeck).where(StudyDeck.user_id == user_id, StudyDeck.id == deck_id))
    await session.commit()
    return (res.rowcount or 0) > 0


async def add_card(
    session: AsyncSession,
    user_id: str,
    deck_id: str,
    front: str,
    back: str,
    *,
    tags: list[str] | None = None,
    due_at: datetime | None = None,
) -> Flashcard:
    deck = await get_deck(session, user_id, deck_id)
    if deck is None:
        raise ValueError(f"Deck '{deck_id}' not found for user.")
    clean_front = front.strip()
    clean_back = back.strip()
    if not clean_front or not clean_back:
        raise ValueError("Flashcard front and back cannot be empty.")

    now = utcnow()
    card = Flashcard(
        user_id=user_id,
        deck_id=deck_id,
        front=clean_front,
        back=clean_back,
        tags=[str(t).strip().lower() for t in (tags or []) if str(t).strip()],
        repetitions=0,
        interval_days=0,
        ease_factor=2.5,
        due_at=_as_utc(due_at) or now,
        created_at=now,
        updated_at=now,
    )
    session.add(card)
    await session.commit()
    await session.refresh(card)
    return card


async def list_cards(
    session: AsyncSession,
    user_id: str,
    *,
    deck_id: str | None = None,
    due_only: bool = False,
    now: datetime | None = None,
    limit: int = 100,
) -> list[Flashcard]:
    stmt = select(Flashcard).where(Flashcard.user_id == user_id)
    if deck_id is not None:
        stmt = stmt.where(Flashcard.deck_id == deck_id)
    if due_only:
        ref_now = _as_utc(now) or utcnow()
        stmt = stmt.where(Flashcard.due_at <= ref_now)
    stmt = stmt.order_by(Flashcard.due_at.asc()).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())


async def review_card(
    session: AsyncSession,
    user_id: str,
    card_id: str,
    quality: int,
    *,
    now: datetime | None = None,
) -> Flashcard | None:
    """Apply SM-2 spaced repetition review to a flashcard and persist next due date."""
    stmt = select(Flashcard).where(Flashcard.user_id == user_id, Flashcard.id == card_id)
    card = (await session.execute(stmt)).scalars().first()
    if card is None:
        return None

    ref_now = _as_utc(now) or utcnow()
    reps, interval, ef, next_due = compute_sm2(
        quality=int(quality),
        repetitions=card.repetitions,
        interval_days=card.interval_days,
        ease_factor=card.ease_factor,
        now=ref_now,
    )
    card.repetitions = reps
    card.interval_days = interval
    card.ease_factor = ef
    card.due_at = next_due
    card.last_reviewed_at = ref_now
    card.last_quality = int(quality)
    card.updated_at = ref_now

    await session.commit()
    await session.refresh(card)
    return card


def _fallback_quiz_from_notes(notes: str, num_questions: int) -> list[dict[str, Any]]:
    lines = [ln.strip(" -*#\t") for ln in notes.splitlines() if ln.strip()]
    questions: list[dict[str, Any]] = []
    for line in lines[:num_questions]:
        if ":" in line:
            term, rest = line.split(":", 1)
            questions.append(
                {
                    "question": f"Explain or define '{term.strip()}'.",
                    "options": [],
                    "answer": rest.strip(),
                    "explanation": line,
                }
            )
        else:
            questions.append(
                {
                    "question": f"What key fact is stated here: '{line[:80]}...'?",
                    "options": [],
                    "answer": line,
                    "explanation": line,
                }
            )
    if not questions:
        questions.append(
            {
                "question": "Summarize the main point of your notes.",
                "options": [],
                "answer": notes.strip()[:300],
                "explanation": "Derived from study notes.",
            }
        )
    return questions[:num_questions]


async def generate_quiz_from_notes(
    session: AsyncSession,
    user_id: str,
    title: str,
    notes: str,
    *,
    deck_id: str | None = None,
    num_questions: int = 5,
    gateway: Any | None = None,
    priority: Priority = Priority.INTERACTIVE,
) -> StudyQuiz:
    """Generate quiz questions from study notes via AI gateway, falling back to deterministic extraction."""
    clean_title = title.strip()
    clean_notes = notes.strip()
    if not clean_title or not clean_notes:
        raise ValueError("Quiz title and notes cannot be empty.")
    count = max(1, min(20, int(num_questions)))

    questions: list[dict[str, Any]] | None = None
    if gateway is not None:
        prompt = (
            f"Create {count} study quiz questions from the notes below. "
            "Respond ONLY with a JSON array of objects, each having keys: "
            "'question' (str), 'options' (list of 4 strings or empty list), 'answer' (str), 'explanation' (str).\n\n"
            f"Notes:\n{clean_notes[:6000]}"
        )
        try:
            res = await gateway.chat(
                [
                    {"role": "system", "content": "You write accurate study quizzes strictly from user notes."},
                    {"role": "user", "content": prompt},
                ],
                model="fast",
                priority=priority,
            )
            raw = (getattr(res, "content", None) or "").strip()
            if raw.startswith("```"):
                raw = raw.strip("`").removeprefix("json").strip()
            parsed = json.loads(raw)
            if isinstance(parsed, list) and parsed:
                cleaned_q: list[dict[str, Any]] = []
                for item in parsed[:count]:
                    if isinstance(item, dict) and item.get("question") and item.get("answer"):
                        cleaned_q.append(
                            {
                                "question": str(item["question"]),
                                "options": list(item.get("options") or []),
                                "answer": str(item["answer"]),
                                "explanation": str(item.get("explanation") or ""),
                            }
                        )
                if cleaned_q:
                    questions = cleaned_q
        except Exception as exc:
            logger.warning("AI quiz generation failed; falling back to deterministic questions: %s", exc)

    if not questions:
        questions = _fallback_quiz_from_notes(clean_notes, count)

    quiz = StudyQuiz(
        user_id=user_id,
        deck_id=deck_id,
        title=clean_title,
        source_notes=clean_notes,
        questions=questions,
        created_at=utcnow(),
    )
    session.add(quiz)
    await session.commit()
    await session.refresh(quiz)
    return quiz


async def list_quizzes(session: AsyncSession, user_id: str, *, deck_id: str | None = None) -> list[StudyQuiz]:
    stmt = select(StudyQuiz).where(StudyQuiz.user_id == user_id)
    if deck_id is not None:
        stmt = stmt.where(StudyQuiz.deck_id == deck_id)
    stmt = stmt.order_by(StudyQuiz.created_at.desc())
    return list((await session.execute(stmt)).scalars().all())


async def create_revision_plan(
    session: AsyncSession,
    user_id: str,
    exam_name: str,
    exam_date: datetime,
    *,
    deck_id: str | None = None,
    daily_minutes: int = 45,
    now: datetime | None = None,
) -> RevisionPlan:
    """Build a deterministic day-by-day spaced exam revision schedule leading up to exam_date."""
    clean_exam = exam_name.strip()
    if not clean_exam:
        raise ValueError("Exam name cannot be empty.")
    ref_now = _as_utc(now) or utcnow()
    target = _as_utc(exam_date)
    assert target is not None

    delta_days = (target.date() - ref_now.date()).days
    if delta_days < 0:
        raise ValueError("exam_date cannot be in the past.")
    if delta_days > 365:
        raise ValueError("exam_date cannot be more than 365 days in the future.")
    if int(daily_minutes) < 1 or int(daily_minutes) > 720:
        raise ValueError("daily_minutes must be between 1 and 720.")
    days_available = max(1, delta_days)
    cards = await list_cards(session, user_id, deck_id=deck_id, limit=500)
    total_cards = len(cards)
    due_cards = [c for c in cards if (_as_utc(c.due_at) or ref_now) <= target]

    sessions: list[dict[str, Any]] = []
    if days_available == 1:
        sessions.append(
            {
                "day": 1,
                "date": ref_now.date().isoformat(),
                "focus": "Full rapid review & practice quiz",
                "target_cards": total_cards,
                "minutes": max(15, int(daily_minutes)),
            }
        )
    else:
        study_days = days_available - 1
        batch_size = max(1, math.ceil(max(total_cards, 1) / study_days)) if total_cards else 0
        for idx in range(study_days):
            day_date = (ref_now + timedelta(days=idx)).date()
            focus = (
                "Mock practice test + weak-card drill"
                if (idx + 1) % 4 == 0
                else ("Clear overdue flashcards & summarize notes" if idx == 0 else "Spaced review batch + recall")
            )
            sessions.append(
                {
                    "day": idx + 1,
                    "date": day_date.isoformat(),
                    "focus": focus,
                    "target_cards": min(total_cards, batch_size) if idx < study_days else len(due_cards),
                    "minutes": max(15, int(daily_minutes)),
                }
            )
        final_date = (ref_now + timedelta(days=days_available - 1)).date()
        sessions.append(
            {
                "day": days_available,
                "date": final_date.isoformat(),
                "focus": "Light final taper review (weakest cards only + rest)",
                "target_cards": min(total_cards, max(5, len(due_cards) // 2)) if total_cards else 0,
                "minutes": max(15, int(daily_minutes) // 2),
            }
        )

    plan = RevisionPlan(
        user_id=user_id,
        deck_id=deck_id,
        exam_name=clean_exam,
        exam_date=target,
        sessions=sessions,
        created_at=ref_now,
        updated_at=ref_now,
    )
    session.add(plan)
    await session.commit()
    await session.refresh(plan)
    return plan


async def list_revision_plans(session: AsyncSession, user_id: str) -> list[RevisionPlan]:
    stmt = select(RevisionPlan).where(RevisionPlan.user_id == user_id).order_by(RevisionPlan.exam_date.asc())
    return list((await session.execute(stmt)).scalars().all())
