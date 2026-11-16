"""Agent tools for sending and reading inbox notifications."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.notifications.models import NOTIFICATION_PRIORITIES, NOTIFICATION_STATUSES
from steer.notifications.service import list_notifications, mark_read, send_notification

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _serialize_notification(n) -> dict[str, Any]:
    return {
        "id": n.id,
        "title": n.title,
        "body": n.body,
        "category": n.category,
        "priority": n.priority,
        "status": n.status,
        "is_read": n.is_read,
        "source_engine": n.source_engine,
        "deliver_after": n.deliver_after.isoformat() if n.deliver_after else None,
        "delivered_at": n.delivered_at.isoformat() if n.delivered_at else None,
        "created_at": n.created_at.isoformat() if n.created_at else None,
    }


def _active_adapter(ctx: ToolContext, app: "AppContext"):
    target_app = ctx.app or app
    eng = target_app.engines.get("notifications") if target_app else None
    return getattr(eng, "adapter", None)


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register notifications_send, notifications_list, and notifications_mark_read."""

    @registry.tool(
        name="notifications_send",
        description=(
            "Send a notification to the user's inbox. Non-urgent notifications respect quiet hours "
            "and are held for morning digest delivery."
        ),
        parameters={
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "body": {"type": "string"},
                "category": {"type": "string"},
                "priority": {"type": "string", "enum": list(NOTIFICATION_PRIORITIES)},
                "action_url": {"type": "string"},
            },
            "required": ["title", "body"],
        },
        permission=Permission.AUTO,
        engine="notifications",
    )
    async def notifications_send(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            notif = await send_notification(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                str(args["body"]),
                category=str(args.get("category") or "general"),
                priority=str(args.get("priority") or "normal"),
                source_engine="agent",
                action_url=args.get("action_url"),
                adapter=_active_adapter(ctx, app),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"sent": True, "notification": _serialize_notification(notif)}

    @registry.tool(
        name="notifications_list",
        description="List notifications in the user's inbox.",
        parameters={
            "type": "object",
            "properties": {
                "unread_only": {"type": "boolean"},
                "status": {"type": "string", "enum": list(NOTIFICATION_STATUSES)},
                "category": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
            },
        },
        permission=Permission.AUTO,
        engine="notifications",
    )
    async def notifications_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            items = await list_notifications(
                ctx.session,
                ctx.user_id,
                unread_only=bool(args.get("unread_only", False)),
                status=args.get("status"),
                category=args.get("category"),
                limit=int(args.get("limit", 25)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"count": len(items), "notifications": [_serialize_notification(n) for n in items]}

    @registry.tool(
        name="notifications_mark_read",
        description="Mark a specific notification as read or unread.",
        parameters={
            "type": "object",
            "properties": {
                "notification_id": {"type": "string"},
                "is_read": {"type": "boolean"},
            },
            "required": ["notification_id"],
        },
        permission=Permission.AUTO,
        engine="notifications",
    )
    async def notifications_mark_read(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        notif_id = str(args.get("notification_id") or "").strip()
        if not notif_id:
            raise ToolInputError("notification_id is required.")
        notif = await mark_read(
            ctx.session,
            ctx.user_id,
            notif_id,
            is_read=bool(args.get("is_read", True)),
        )
        if notif is None:
            raise ToolInputError(f"Notification '{notif_id}' not found.")
        return {"updated": True, "notification": _serialize_notification(notif)}
