"""Agent tools for steer.questions (ask/list/answer/dismiss clarifying questions)."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.llm.context import user_scope

from . import service


def _notif_adapter(ctx: ToolContext):
    notif = ctx.app.engines.get("notifications")
    return getattr(notif, "adapter", None)


def register_tools(registry: ToolRegistry, app: Any) -> None:
    def tool(name: str, desc: str, schema: dict[str, Any], *, permission: Permission = Permission.AUTO):
        return registry.tool(name, desc, {"type": "object", **schema}, permission=permission, engine="questions")

    @tool(
        "questions_pending_list",
        "List questions waiting for the user's answer (or answered/dismissed/all).",
        {
            "properties": {
                "status": {"type": "string", "enum": ["pending", "answered", "dismissed", "all"]},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
            }
        },
    )
    async def questions_pending_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            rows = await service.list_questions(
                ctx.session,
                ctx.user_id,
                status=str(args.get("status") or "pending"),
                limit=int(args.get("limit") or 50),
            )
            return {"count": len(rows), "questions": [q.to_dict() for q in rows]}
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "questions_ask",
        "Queue an ambiguous decision or missing preference as a morning question instead of guessing overnight.",
        {
            "properties": {
                "question": {"type": "string"},
                "context": {"type": "string"},
                "options": {"type": "array", "items": {"type": "string"}},
                "category": {"type": "string"},
                "priority": {"type": "string", "enum": ["urgent", "high", "normal", "low"]},
                "resume_goal": {"type": "string"},
                "memory_category": {"type": "string"},
                "memory_tags": {"type": "array", "items": {"type": "string"}},
                "source_ref": {"type": "string"},
            },
            "required": ["question"],
        },
    )
    async def questions_ask(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            row = await service.ask_question(
                ctx.session,
                ctx.user_id,
                str(args["question"]),
                context=args.get("context"),
                options=args.get("options"),
                category=str(args.get("category") or "general"),
                priority=str(args.get("priority") or "normal"),
                source_engine="nightshift" if ctx.mode == "background" else "agent",
                source_run_id=ctx.run_id,
                source_ref=args.get("source_ref"),
                resume_goal=args.get("resume_goal"),
                memory_category=str(args.get("memory_category") or "preference"),
                memory_tags=args.get("memory_tags"),
                notify=False,
                adapter=_notif_adapter(ctx),
            )
            return row.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "questions_answer",
        "Record an answer to a pending question, save it to memory, and unblock paused background work.",
        {
            "properties": {
                "question_id": {"type": "string"},
                "answer": {"type": "string"},
                "save_to_memory": {"type": "boolean"},
                "resume_work": {"type": "boolean"},
            },
            "required": ["question_id", "answer"],
        },
    )
    async def questions_answer(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            with user_scope(ctx.user_id):
                return await service.answer_question(
                    ctx.session,
                    ctx.user_id,
                    str(args["question_id"]),
                    str(args["answer"]),
                    save_to_memory=bool(args.get("save_to_memory", True)),
                    resume_work=bool(args.get("resume_work", True)),
                    runtime=ctx.app.runtime,
                    gateway=ctx.app.gateway,
                )
        except (LookupError, ValueError) as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "questions_dismiss",
        "Dismiss a pending question that no longer needs an answer.",
        {
            "properties": {
                "question_id": {"type": "string"},
                "reason": {"type": "string"},
            },
            "required": ["question_id"],
        },
    )
    async def questions_dismiss(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.dismiss_question(
                ctx.session,
                ctx.user_id,
                str(args["question_id"]),
                reason=args.get("reason"),
            )
        except (LookupError, ValueError) as exc:
            raise ToolInputError(str(exc)) from exc
