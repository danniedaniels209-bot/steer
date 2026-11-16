"""Agent tools for unified calendar viewing, local creation, free/busy, conflicts, and approved external writes."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.calendar.service import (
    create_event,
    detect_conflicts,
    find_free_slots,
    list_occurrences,
    push_external_calendar_event,
)
from steer.db import utcnow

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _parse_dt(value: Any, field: str) -> datetime:
    if not value:
        raise ToolInputError(f"'{field}' is required.")
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as exc:
        raise ToolInputError(f"Invalid ISO datetime for '{field}': {exc}") from exc


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register calendar_list, calendar_add, calendar_find_free, calendar_detect_conflicts, calendar_external_add."""

    @registry.tool(
        name="calendar_list",
        description="List unified calendar events (local and synced external events, including recurring occurrences) in a time range.",
        parameters={
            "type": "object",
            "properties": {
                "start_at": {"type": "string", "description": "ISO-8601 range start (defaults to now)."},
                "end_at": {"type": "string", "description": "ISO-8601 range end (defaults to +7 days)."},
                "provider": {"type": "string", "enum": ["local", "google", "microsoft"]},
            },
        },
        permission=Permission.AUTO,
        engine="calendar",
    )
    async def calendar_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        start_dt = _parse_dt(args["start_at"], "start_at") if args.get("start_at") else utcnow()
        end_dt = _parse_dt(args["end_at"], "end_at") if args.get("end_at") else (start_dt + timedelta(days=7))
        try:
            occs = await list_occurrences(
                ctx.session,
                ctx.user_id,
                start_dt,
                end_dt,
                provider=args.get("provider"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "count": len(occs),
            "events": [
                {
                    "id": o.event.id,
                    "provider": o.event.provider,
                    "title": o.event.title,
                    "location": o.event.location,
                    "starts_at": o.starts_at.isoformat(),
                    "ends_at": o.ends_at.isoformat(),
                    "recurrence_rule": o.event.recurrence_rule,
                    "leave_now_minutes": o.event.leave_now_minutes,
                }
                for o in occs
            ],
        }

    @registry.tool(
        name="calendar_add",
        description="Add an event to the user's own local calendar (supports cron or RRULE recurrence and leave-now lead time).",
        parameters={
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "starts_at": {"type": "string", "description": "ISO-8601 start timestamp."},
                "ends_at": {"type": "string", "description": "ISO-8601 end timestamp."},
                "description": {"type": "string"},
                "location": {"type": "string"},
                "timezone": {"type": "string"},
                "recurrence_rule": {"type": "string", "description": "Optional RRULE or 5-field cron expression."},
                "leave_now_minutes": {"type": "integer", "minimum": 0, "maximum": 240},
                "busy": {"type": "boolean"},
            },
            "required": ["title", "starts_at", "ends_at"],
        },
        permission=Permission.AUTO,
        engine="calendar",
    )
    async def calendar_add(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        s_dt = _parse_dt(args.get("starts_at"), "starts_at")
        e_dt = _parse_dt(args.get("ends_at"), "ends_at")
        try:
            ev = await create_event(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                s_dt,
                e_dt,
                description=args.get("description"),
                location=args.get("location"),
                timezone_name=str(args.get("timezone") or "UTC"),
                recurrence_rule=args.get("recurrence_rule"),
                leave_now_minutes=int(args.get("leave_now_minutes", 15)),
                busy=bool(args.get("busy", True)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "created": True,
            "event": {
                "id": ev.id,
                "title": ev.title,
                "starts_at": ev.starts_at.isoformat(),
                "ends_at": ev.ends_at.isoformat(),
                "recurrence_rule": ev.recurrence_rule,
            },
        }

    @registry.tool(
        name="calendar_find_free",
        description="Find free time windows of at least min_duration_minutes inside a date/time range.",
        parameters={
            "type": "object",
            "properties": {
                "start_at": {"type": "string"},
                "end_at": {"type": "string"},
                "min_duration_minutes": {"type": "integer", "minimum": 5, "maximum": 1440},
            },
            "required": ["start_at", "end_at"],
        },
        permission=Permission.AUTO,
        engine="calendar",
    )
    async def calendar_find_free(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        s_dt = _parse_dt(args.get("start_at"), "start_at")
        e_dt = _parse_dt(args.get("end_at"), "end_at")
        try:
            slots = await find_free_slots(
                ctx.session,
                ctx.user_id,
                s_dt,
                e_dt,
                min_duration_minutes=int(args.get("min_duration_minutes", 30)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"count": len(slots), "free_slots": slots}

    @registry.tool(
        name="calendar_detect_conflicts",
        description="Check whether a proposed [start_at, end_at) slot conflicts with existing busy events.",
        parameters={
            "type": "object",
            "properties": {
                "start_at": {"type": "string"},
                "end_at": {"type": "string"},
                "exclude_event_id": {"type": "string"},
            },
            "required": ["start_at", "end_at"],
        },
        permission=Permission.AUTO,
        engine="calendar",
    )
    async def calendar_detect_conflicts(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        s_dt = _parse_dt(args.get("start_at"), "start_at")
        e_dt = _parse_dt(args.get("end_at"), "end_at")
        conflicts = await detect_conflicts(
            ctx.session,
            ctx.user_id,
            s_dt,
            e_dt,
            exclude_event_id=args.get("exclude_event_id"),
        )
        return {
            "has_conflicts": len(conflicts) > 0,
            "conflicts": [
                {
                    "id": c.event.id,
                    "title": c.event.title,
                    "starts_at": c.starts_at.isoformat(),
                    "ends_at": c.ends_at.isoformat(),
                    "provider": c.event.provider,
                }
                for c in conflicts
            ],
        }

    @registry.tool(
        name="calendar_external_add",
        description="Create an event on a connected external calendar (Google Calendar / Microsoft Graph). Requires user approval.",
        parameters={
            "type": "object",
            "properties": {
                "account_id": {"type": "string"},
                "title": {"type": "string"},
                "starts_at": {"type": "string"},
                "ends_at": {"type": "string"},
                "description": {"type": "string"},
                "location": {"type": "string"},
                "timezone": {"type": "string"},
            },
            "required": ["account_id", "title", "starts_at", "ends_at"],
        },
        permission=Permission.APPROVAL,
        engine="calendar",
        summarize=lambda a: f"Create external calendar event '{a.get('title', '')}' on account {a.get('account_id', '')}",
    )
    async def calendar_external_add(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        target_app = ctx.app or app
        cal_engine = target_app.engines.get("calendar") if target_app else None
        if cal_engine is None:
            raise ToolInputError("Calendar engine unavailable.")
        s_dt = _parse_dt(args.get("starts_at"), "starts_at")
        e_dt = _parse_dt(args.get("ends_at"), "ends_at")
        try:
            from steer.calendar.credentials import CalendarCredentialError
            from steer.calendar.service import get_calendar_account

            secret_key = (None if getattr(target_app, "settings", None) is None else (getattr(target_app.settings, "secret_key", "") or ""))
            acct = await get_calendar_account(
                ctx.session,
                ctx.user_id,
                str(args["account_id"]),
                secret_key=secret_key,
            )
            if acct is None:
                raise ToolInputError(f"External calendar account '{args['account_id']}' not found.")
            adapter = cal_engine.get_adapter(acct.provider)
            ev = await push_external_calendar_event(
                ctx.session,
                ctx.user_id,
                acct.id,
                str(args["title"]),
                s_dt,
                e_dt,
                adapter=adapter,
                description=args.get("description"),
                location=args.get("location"),
                timezone_name=str(args.get("timezone") or "UTC"),
                secret_key=secret_key,
            )
        except (ValueError, CalendarCredentialError) as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "created": True,
            "event": {
                "id": ev.id,
                "provider": ev.provider,
                "external_event_id": ev.external_event_id,
                "title": ev.title,
                "starts_at": ev.starts_at.isoformat(),
                "ends_at": ev.ends_at.isoformat(),
            },
        }
