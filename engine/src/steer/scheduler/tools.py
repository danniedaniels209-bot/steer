"""Agent tools for managing recurring cron schedules and background jobs."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.scheduler.models import LANES
from steer.scheduler.service import (
    create_schedule,
    delete_schedule,
    enqueue_job,
    list_schedules,
)

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _serialize_schedule(sched) -> dict[str, Any]:
    return {
        "id": sched.id,
        "name": sched.name,
        "kind": sched.kind,
        "cron_expr": sched.cron_expr,
        "timezone": sched.timezone,
        "lane": sched.lane,
        "payload": sched.payload or {},
        "enabled": sched.enabled,
        "next_run_at": sched.next_run_at.isoformat() if sched.next_run_at else None,
        "last_run_at": sched.last_run_at.isoformat() if sched.last_run_at else None,
    }


def _serialize_job(job) -> dict[str, Any]:
    return {
        "id": job.id,
        "schedule_id": job.schedule_id,
        "kind": job.kind,
        "lane": job.lane,
        "status": job.status,
        "run_at": job.run_at.isoformat() if job.run_at else None,
        "attempts": job.attempts,
        "max_attempts": job.max_attempts,
    }


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register scheduler cron and job queue tools."""

    @registry.tool(
        name="scheduler_create_cron",
        description=(
            "Create a recurring cron schedule in the user's time zone. "
            "Use kind='agent.run' with a goal for autonomous agent tasks, or a built-in engine job kind."
        ),
        parameters={
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "Short human-readable schedule name."},
                "cron_expr": {"type": "string", "description": "5-field cron expression, e.g. '0 8 * * *'."},
                "kind": {
                    "type": "string",
                    "description": "Job kind to trigger (defaults to 'agent.run').",
                },
                "goal": {
                    "type": "string",
                    "description": "Goal text passed in payload for 'agent.run' schedules.",
                },
                "timezone": {"type": "string", "description": "IANA timezone name, e.g. 'America/New_York' or 'UTC'."},
                "lane": {"type": "string", "enum": list(LANES)},
                "payload": {"type": "object", "description": "Additional JSON payload for the job."},
            },
            "required": ["name", "cron_expr"],
        },
        permission=Permission.AUTO,
        engine="scheduler",
    )
    async def scheduler_create_cron(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        payload = dict(args.get("payload") or {})
        if args.get("goal"):
            payload["goal"] = str(args["goal"])
        kind = str(args.get("kind") or "agent.run")
        target_app = ctx.app or app
        eng = target_app.engines.get("scheduler") if hasattr(target_app, "engines") else None
        allowed_kinds = eng.list_job_kinds() if eng is not None else ("agent.run",)
        try:
            sched = await create_schedule(
                ctx.session,
                ctx.user_id,
                str(args["name"]),
                kind,
                str(args["cron_expr"]),
                timezone_name=str(args.get("timezone") or "UTC"),
                lane=str(args.get("lane") or "background"),
                payload=payload,
                registered_kinds=allowed_kinds,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"created": True, "schedule": _serialize_schedule(sched)}

    @registry.tool(
        name="scheduler_list_schedules",
        description="List the user's recurring cron schedules.",
        parameters={
            "type": "object",
            "properties": {
                "enabled": {"type": "boolean"},
                "kind": {"type": "string"},
            },
        },
        permission=Permission.AUTO,
        engine="scheduler",
    )
    async def scheduler_list_schedules(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        items = await list_schedules(
            ctx.session,
            ctx.user_id,
            enabled=args.get("enabled"),
            kind=args.get("kind"),
        )
        return {"count": len(items), "schedules": [_serialize_schedule(s) for s in items]}

    @registry.tool(
        name="scheduler_delete_schedule",
        description="Delete a recurring cron schedule by ID.",
        parameters={
            "type": "object",
            "properties": {
                "schedule_id": {"type": "string", "description": "ID of the schedule to delete."},
            },
            "required": ["schedule_id"],
        },
        permission=Permission.AUTO,
        engine="scheduler",
    )
    async def scheduler_delete_schedule(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        sched_id = str(args.get("schedule_id") or "").strip()
        if not sched_id:
            raise ToolInputError("schedule_id is required.")
        deleted = await delete_schedule(ctx.session, ctx.user_id, sched_id)
        return {"deleted": deleted, "schedule_id": sched_id}

    @registry.tool(
        name="scheduler_enqueue_job",
        description="Enqueue a one-off background or interactive job on the persistent queue.",
        parameters={
            "type": "object",
            "properties": {
                "kind": {"type": "string", "description": "Registered job kind (defaults to 'agent.run')."},
                "goal": {"type": "string", "description": "Goal text for 'agent.run' jobs."},
                "lane": {"type": "string", "enum": list(LANES)},
                "run_at": {"type": "string", "description": "Optional ISO-8601 UTC timestamp for delayed execution."},
                "payload": {"type": "object"},
            },
        },
        permission=Permission.AUTO,
        engine="scheduler",
    )
    async def scheduler_enqueue_job(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        payload = dict(args.get("payload") or {})
        if args.get("goal"):
            payload["goal"] = str(args["goal"])
        run_at: datetime | None = None
        if args.get("run_at"):
            try:
                run_at = datetime.fromisoformat(str(args["run_at"]).replace("Z", "+00:00"))
            except ValueError as exc:
                raise ToolInputError(f"Invalid run_at ISO timestamp: {exc}") from exc
        try:
            job = await enqueue_job(
                ctx.session,
                ctx.user_id,
                str(args.get("kind") or "agent.run"),
                lane=str(args.get("lane") or "background"),
                payload=payload,
                run_at=run_at,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"enqueued": True, "job": _serialize_job(job)}
