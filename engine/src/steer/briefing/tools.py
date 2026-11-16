"""Agent tools for generating and reading daily briefings."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.briefing.models import BRIEFING_KINDS
from steer.briefing.service import generate_briefing, get_latest_briefing

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _serialize_briefing(b) -> dict[str, Any]:
    return {
        "id": b.id,
        "kind": b.kind,
        "title": b.title,
        "summary": b.summary,
        "snapshot": b.snapshot or {},
        "notification_id": b.notification_id,
        "created_at": b.created_at.isoformat() if b.created_at else None,
    }


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register briefing_latest and briefing_generate."""

    @registry.tool(
        name="briefing_latest",
        description="Fetch the user's most recent morning briefing or evening wrap-up.",
        parameters={
            "type": "object",
            "properties": {
                "kind": {"type": "string", "enum": list(BRIEFING_KINDS)},
            },
        },
        permission=Permission.AUTO,
        engine="briefing",
    )
    async def briefing_latest(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            briefing = await get_latest_briefing(ctx.session, ctx.user_id, kind=args.get("kind"))
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        if briefing is None:
            return {"found": False, "briefing": None}
        return {"found": True, "briefing": _serialize_briefing(briefing)}

    @registry.tool(
        name="briefing_generate",
        description="Generate a fresh morning briefing or evening wrap-up from current tasks, approvals, alerts, and memories.",
        parameters={
            "type": "object",
            "properties": {
                "kind": {"type": "string", "enum": list(BRIEFING_KINDS)},
                "notify": {"type": "boolean", "description": "Also send the briefing to the notifications inbox."},
            },
        },
        permission=Permission.AUTO,
        engine="briefing",
    )
    async def briefing_generate(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        target_app = ctx.app or app
        notif_engine = target_app.engines.get("notifications") if target_app else None
        adapter = getattr(notif_engine, "adapter", None)
        gateway = target_app.gateway if target_app else None
        try:
            briefing = await generate_briefing(
                ctx.session,
                ctx.user_id,
                kind=str(args.get("kind") or "morning"),
                gateway=gateway,
                adapter=adapter,
                notify=bool(args.get("notify", False)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"generated": True, "briefing": _serialize_briefing(briefing)}
