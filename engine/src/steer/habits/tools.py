"""Agent tools for the habits engine."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import service


def register_tools(registry: ToolRegistry, app: Any) -> None:
    @registry.tool(
        "habits_add",
        "Create a new daily or weekly habit with target completions per period and optional reminder hour.",
        {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "cadence": {"type": "string", "enum": ["daily", "weekly"]},
                "target_per_period": {"type": "integer", "minimum": 1, "maximum": 100},
                "reminder_hour": {"type": "integer", "minimum": 0, "maximum": 23},
                "description": {"type": "string"},
            },
            "required": ["title"],
        },
        permission=Permission.AUTO,
        engine="habits",
    )
    async def habits_add(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            habit = await service.create_habit(
                ctx.session,
                ctx.user_id,
                str(args.get("title") or ""),
                cadence=str(args.get("cadence") or "daily"),
                target_per_period=int(args.get("target_per_period") or 1),
                reminder_hour=args.get("reminder_hour", 9),
                description=args.get("description"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"habit": habit.to_dict()}

    @registry.tool(
        "habits_log",
        "Log a completion for a habit (by habit ID or exact title) and recalculate current/longest streaks.",
        {
            "type": "object",
            "properties": {
                "habit": {"type": "string", "description": "Habit ID or exact habit title"},
                "notes": {"type": "string"},
                "completed_at": {"type": "string", "description": "Optional ISO timestamp"},
            },
            "required": ["habit"],
        },
        permission=Permission.AUTO,
        engine="habits",
    )
    async def habits_log(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        target = str(args.get("habit") or args.get("habit_id") or args.get("title") or "").strip()
        if not target:
            raise ToolInputError("habit (ID or title) is required")
        try:
            return await service.log_completion(
                ctx.session,
                ctx.user_id,
                target,
                notes=args.get("notes"),
                completed_at=args.get("completed_at"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "habits_list",
        "List the user's tracked habits and their current/longest streaks.",
        {
            "type": "object",
            "properties": {
                "active_only": {"type": "boolean"},
            },
        },
        permission=Permission.AUTO,
        engine="habits",
    )
    async def habits_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        active_only = True if args.get("active_only") is None else bool(args.get("active_only"))
        rows = await service.list_habits(ctx.session, ctx.user_id, active_only=active_only)
        return {"habits": [r.to_dict() for r in rows], "count": len(rows)}

    @registry.tool(
        "habits_stats",
        "Get completion progress for the current day/week and overall habit streak statistics.",
        {
            "type": "object",
            "properties": {},
        },
        permission=Permission.AUTO,
        engine="habits",
    )
    async def habits_stats(_args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.get_habit_stats(ctx.session, ctx.user_id)

    @registry.tool(
        "habits_checkin",
        "Send check-in notification reminders for active habits still remaining in the current period.",
        {
            "type": "object",
            "properties": {
                "respect_hour": {"type": "boolean"},
            },
        },
        permission=Permission.AUTO,
        engine="habits",
    )
    async def habits_checkin(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        notif_engine = ctx.app.engines.get("notifications")
        adapter = getattr(notif_engine, "adapter", None)
        sent = await service.send_habit_checkins(
            ctx.session,
            ctx.user_id,
            adapter=adapter,
            respect_hour=bool(args.get("respect_hour", False)),
        )
        return {"sent": sent, "count": len(sent)}
