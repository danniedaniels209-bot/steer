"""Agent tools for creating, listing, snoozing, and resolving proactive watch rules."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.notifications.models import NOTIFICATION_PRIORITIES
from steer.watchers.models import WATCH_KINDS, WATCH_STATUSES
from steer.watchers.service import (
    create_watch,
    list_upcoming_watches,
    list_watches,
    resolve_watch,
    snooze_watch,
)

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _parse_dt(value: Any, field_name: str) -> datetime:
    if not value:
        raise ToolInputError(f"'{field_name}' is required.")
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as exc:
        raise ToolInputError(f"Invalid ISO datetime for '{field_name}': {exc}") from exc


def _serialize_watch(w) -> dict[str, Any]:
    return {
        "id": w.id,
        "kind": w.kind,
        "title": w.title,
        "description": w.description,
        "due_at": w.due_at.isoformat() if w.due_at else None,
        "lead_times_minutes": w.lead_times_minutes or [],
        "priority": w.priority,
        "repeat_interval_days": w.repeat_interval_days,
        "status": w.status,
        "snoozed_until": w.snoozed_until.isoformat() if w.snoozed_until else None,
    }


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register watchers_create, watchers_list, watchers_snooze, and watchers_resolve."""

    @registry.tool(
        name="watchers_create",
        description=(
            "Create a proactive watch rule for deadlines, bills, subscription renewals, "
            "document/warranty expirations, or follow-ups."
        ),
        parameters={
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "due_at": {"type": "string", "description": "ISO-8601 due date/time, e.g. '2026-12-01T09:00:00Z'."},
                "kind": {"type": "string", "enum": list(WATCH_KINDS)},
                "description": {"type": "string"},
                "lead_times_minutes": {
                    "type": "array",
                    "items": {"type": "integer", "minimum": 1},
                    "description": "Minutes before due_at to send warnings (defaults to [1440, 180]).",
                },
                "priority": {"type": "string", "enum": list(NOTIFICATION_PRIORITIES)},
                "repeat_interval_days": {"type": "integer", "minimum": 1},
            },
            "required": ["title", "due_at"],
        },
        permission=Permission.AUTO,
        engine="watchers",
    )
    async def watchers_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        due_at = _parse_dt(args.get("due_at"), "due_at")
        try:
            rule = await create_watch(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                due_at,
                kind=str(args.get("kind") or "deadline"),
                description=args.get("description"),
                lead_times_minutes=args.get("lead_times_minutes"),
                priority=str(args.get("priority") or "high"),
                repeat_interval_days=args.get("repeat_interval_days"),
                source_ref="agent",
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"created": True, "watch": _serialize_watch(rule)}

    @registry.tool(
        name="watchers_list",
        description="List proactive watch rules or upcoming watches within N hours.",
        parameters={
            "type": "object",
            "properties": {
                "status": {"type": "string", "enum": list(WATCH_STATUSES)},
                "kind": {"type": "string", "enum": list(WATCH_KINDS)},
                "upcoming_hours": {"type": "number", "minimum": 1},
            },
        },
        permission=Permission.AUTO,
        engine="watchers",
    )
    async def watchers_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        upcoming = args.get("upcoming_hours")
        try:
            if upcoming is not None:
                items = await list_upcoming_watches(
                    ctx.session,
                    ctx.user_id,
                    within_hours=float(upcoming),
                )
            else:
                items = await list_watches(
                    ctx.session,
                    ctx.user_id,
                    status=args.get("status"),
                    kind=args.get("kind"),
                )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"count": len(items), "watches": [_serialize_watch(w) for w in items]}

    @registry.tool(
        name="watchers_snooze",
        description="Snooze a watch rule until a specified ISO-8601 timestamp.",
        parameters={
            "type": "object",
            "properties": {
                "watch_id": {"type": "string"},
                "until": {"type": "string", "description": "ISO-8601 UTC timestamp."},
            },
            "required": ["watch_id", "until"],
        },
        permission=Permission.AUTO,
        engine="watchers",
    )
    async def watchers_snooze(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        watch_id = str(args.get("watch_id") or "").strip()
        if not watch_id:
            raise ToolInputError("watch_id is required.")
        until = _parse_dt(args.get("until"), "until")
        rule = await snooze_watch(ctx.session, ctx.user_id, watch_id, until)
        if rule is None:
            raise ToolInputError(f"Watch rule '{watch_id}' not found.")
        return {"snoozed": True, "watch": _serialize_watch(rule)}

    @registry.tool(
        name="watchers_resolve",
        description="Resolve a watch rule (or roll a recurring watch forward to its next cycle).",
        parameters={
            "type": "object",
            "properties": {
                "watch_id": {"type": "string"},
                "advance_recurring": {"type": "boolean"},
            },
            "required": ["watch_id"],
        },
        permission=Permission.AUTO,
        engine="watchers",
    )
    async def watchers_resolve(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        watch_id = str(args.get("watch_id") or "").strip()
        if not watch_id:
            raise ToolInputError("watch_id is required.")
        rule = await resolve_watch(
            ctx.session,
            ctx.user_id,
            watch_id,
            advance_recurring=bool(args.get("advance_recurring", True)),
        )
        if rule is None:
            raise ToolInputError(f"Watch rule '{watch_id}' not found.")
        return {"resolved": True, "watch": _serialize_watch(rule)}
