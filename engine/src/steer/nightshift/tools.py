"""Agent tools for steer.nightshift (status, overnight report, custom queueing, manual trigger)."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import service


def register_tools(registry: ToolRegistry, app: Any) -> None:
    def tool(name: str, desc: str, schema: dict[str, Any], *, permission: Permission = Permission.AUTO):
        return registry.tool(name, desc, {"type": "object", **schema}, permission=permission, engine="nightshift")

    @tool(
        "nightshift_status_get",
        "Get the user's nightshift settings, timezone window status, and whether overnight quiet hours are currently active.",
        {"properties": {}},
    )
    async def nightshift_status_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        cfg = await service.get_or_create_config(ctx.session, ctx.user_id)
        win = await service.resolve_user_window(ctx.session, ctx.user_id)
        return {"config": cfg.to_dict(), "window": win}

    @tool(
        "nightshift_report_get",
        "Get the morning nightshift activity report (tasks completed, AI calls vs budget, approvals queued, morning questions).",
        {"properties": {"night_key": {"type": "string"}}},
    )
    async def nightshift_report_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.get_night_report(ctx.session, ctx.user_id, night_key=args.get("night_key"))

    @tool(
        "nightshift_config_update",
        "Update overnight orchestrator config (enabled, timezone, quiet window hours, budgets, RPM cap, focus areas).",
        {
            "properties": {
                "enabled": {"type": "boolean"},
                "timezone": {"type": "string"},
                "window_start_hour": {"type": "integer", "minimum": 0, "maximum": 23},
                "window_end_hour": {"type": "integer", "minimum": 0, "maximum": 23},
                "max_tasks_per_night": {"type": "integer", "minimum": 1},
                "max_steps_per_task": {"type": "integer", "minimum": 1, "maximum": 12},
                "max_ai_calls_per_night": {"type": "integer", "minimum": 1},
                "max_rpm": {"type": "integer", "minimum": 1, "maximum": 40},
                "focus_areas": {"type": "array", "items": {"type": "string"}},
            }
        },
    )
    async def nightshift_config_update(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            cfg = await service.update_config(
                ctx.session,
                ctx.user_id,
                enabled=args.get("enabled"),
                timezone_name=args.get("timezone"),
                window_start_hour=args.get("window_start_hour"),
                window_end_hour=args.get("window_end_hour"),
                max_tasks_per_night=args.get("max_tasks_per_night"),
                max_steps_per_task=args.get("max_steps_per_task"),
                max_ai_calls_per_night=args.get("max_ai_calls_per_night"),
                max_rpm=args.get("max_rpm"),
                focus_areas=args.get("focus_areas"),
            )
            return cfg.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "nightshift_task_queue",
        "Queue a safe preparation task to run overnight inside tonight's resumable nightshift cycle.",
        {
            "properties": {
                "title": {"type": "string"},
                "goal": {"type": "string"},
                "kind": {"type": "string"},
                "priority": {"type": "integer", "minimum": 1, "maximum": 3},
            },
            "required": ["title", "goal"],
        },
    )
    async def nightshift_task_queue(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            task = await service.queue_custom_task(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                str(args["goal"]),
                kind=str(args.get("kind") or "custom"),
                priority=int(args.get("priority") or 2),
            )
            return task.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
