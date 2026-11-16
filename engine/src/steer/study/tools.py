"""Agent tools for SM-2 flashcards, decks, quizzes, and exam revision plans."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.study.service import (
    add_card,
    create_deck,
    create_revision_plan,
    generate_quiz_from_notes,
    list_cards,
    review_card,
)

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _parse_optional_dt(value: Any, field: str) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as exc:
        raise ToolInputError(f"Invalid ISO datetime for '{field}': {exc}") from exc


def _serialize_card(c) -> dict[str, Any]:
    return {
        "id": c.id,
        "deck_id": c.deck_id,
        "front": c.front,
        "back": c.back,
        "tags": c.tags or [],
        "repetitions": c.repetitions,
        "interval_days": c.interval_days,
        "ease_factor": c.ease_factor,
        "due_at": c.due_at.isoformat() if c.due_at else None,
        "last_quality": c.last_quality,
    }


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register SM-2 study tools."""

    @registry.tool(
        name="study_create_deck",
        description="Create a study flashcard deck, optionally linked to a subject and target exam date.",
        parameters={
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "subject": {"type": "string"},
                "description": {"type": "string"},
                "exam_date": {"type": "string", "description": "Optional ISO-8601 exam date/time."},
            },
            "required": ["title"],
        },
        permission=Permission.AUTO,
        engine="study",
    )
    async def study_create_deck(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        exam_date = _parse_optional_dt(args.get("exam_date"), "exam_date")
        try:
            deck = await create_deck(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                subject=args.get("subject"),
                description=args.get("description"),
                exam_date=exam_date,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "created": True,
            "deck": {
                "id": deck.id,
                "title": deck.title,
                "subject": deck.subject,
                "exam_date": deck.exam_date.isoformat() if deck.exam_date else None,
            },
        }

    @registry.tool(
        name="study_add_card",
        description="Add a new flashcard to a study deck.",
        parameters={
            "type": "object",
            "properties": {
                "deck_id": {"type": "string"},
                "front": {"type": "string"},
                "back": {"type": "string"},
                "tags": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["deck_id", "front", "back"],
        },
        permission=Permission.AUTO,
        engine="study",
    )
    async def study_add_card(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            card = await add_card(
                ctx.session,
                ctx.user_id,
                str(args["deck_id"]),
                str(args["front"]),
                str(args["back"]),
                tags=args.get("tags"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"added": True, "card": _serialize_card(card)}

    @registry.tool(
        name="study_due_cards",
        description="List flashcards that are due for spaced-repetition review.",
        parameters={
            "type": "object",
            "properties": {
                "deck_id": {"type": "string"},
                "due_only": {"type": "boolean"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
            },
        },
        permission=Permission.AUTO,
        engine="study",
    )
    async def study_due_cards(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        cards = await list_cards(
            ctx.session,
            ctx.user_id,
            deck_id=args.get("deck_id"),
            due_only=bool(args.get("due_only", True)),
            limit=int(args.get("limit", 25)),
        )
        return {"count": len(cards), "cards": [_serialize_card(c) for c in cards]}

    @registry.tool(
        name="study_review_card",
        description="Record an SM-2 flashcard review grade (0=blackout .. 5=perfect recall) and schedule next due date.",
        parameters={
            "type": "object",
            "properties": {
                "card_id": {"type": "string"},
                "quality": {"type": "integer", "minimum": 0, "maximum": 5},
            },
            "required": ["card_id", "quality"],
        },
        permission=Permission.AUTO,
        engine="study",
    )
    async def study_review_card(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            card = await review_card(
                ctx.session,
                ctx.user_id,
                str(args["card_id"]),
                int(args["quality"]),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        if card is None:
            raise ToolInputError(f"Flashcard '{args.get('card_id')}' not found.")
        return {"reviewed": True, "card": _serialize_card(card)}

    @registry.tool(
        name="study_generate_quiz",
        description="Generate and save practice quiz questions from raw study notes.",
        parameters={
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "notes": {"type": "string"},
                "deck_id": {"type": "string"},
                "num_questions": {"type": "integer", "minimum": 1, "maximum": 20},
            },
            "required": ["title", "notes"],
        },
        permission=Permission.AUTO,
        engine="study",
    )
    async def study_generate_quiz(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        gateway = ctx.app.gateway if ctx.app else app.gateway
        try:
            quiz = await generate_quiz_from_notes(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                str(args["notes"]),
                deck_id=args.get("deck_id"),
                num_questions=int(args.get("num_questions", 5)),
                gateway=gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "generated": True,
            "quiz": {
                "id": quiz.id,
                "title": quiz.title,
                "deck_id": quiz.deck_id,
                "questions": quiz.questions or [],
            },
        }

    @registry.tool(
        name="study_create_revision_plan",
        description="Build a day-by-day spaced exam revision schedule leading up to an exam date.",
        parameters={
            "type": "object",
            "properties": {
                "exam_name": {"type": "string"},
                "exam_date": {"type": "string", "description": "ISO-8601 exam date/time."},
                "deck_id": {"type": "string"},
                "daily_minutes": {"type": "integer", "minimum": 15, "maximum": 480},
            },
            "required": ["exam_name", "exam_date"],
        },
        permission=Permission.AUTO,
        engine="study",
    )
    async def study_create_revision_plan(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        exam_dt = _parse_optional_dt(args.get("exam_date"), "exam_date")
        if exam_dt is None:
            raise ToolInputError("exam_date is required.")
        try:
            plan = await create_revision_plan(
                ctx.session,
                ctx.user_id,
                str(args["exam_name"]),
                exam_dt,
                deck_id=args.get("deck_id"),
                daily_minutes=int(args.get("daily_minutes", 45)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "created": True,
            "plan": {
                "id": plan.id,
                "exam_name": plan.exam_name,
                "exam_date": plan.exam_date.isoformat(),
                "sessions": plan.sessions or [],
            },
        }
