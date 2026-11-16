"""Agent tools for the contacts engine."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import service


def register_tools(registry: ToolRegistry, app: Any) -> None:
    @registry.tool(
        "contacts_find",
        "Search the user's contacts by name, role, channel, email, or notes, plus related person memories.",
        {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "role": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 50},
            },
        },
        permission=Permission.AUTO,
        engine="contacts",
    )
    async def contacts_find(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.find_contacts(
            ctx.session,
            ctx.user_id,
            query=args.get("query"),
            role=args.get("role"),
            limit=int(args.get("limit") or 25),
            gateway=ctx.app.gateway,
        )

    @registry.tool(
        "contacts_add",
        "Add or update a contact with roles, channels, birthday (YYYY-MM-DD or --MM-DD), cadence_weeks, notes, and memory link.",
        {
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "roles": {"type": "array", "items": {"type": "string"}},
                "channels": {"type": "object", "description": "e.g. {'email': 'a@b.com', 'phone': '+1...'}"},
                "email": {"type": "string"},
                "phone": {"type": "string"},
                "birthday": {"type": "string"},
                "cadence_weeks": {"type": "integer", "minimum": 1, "maximum": 104},
                "notes": {"type": "string"},
            },
            "required": ["name"],
        },
        permission=Permission.AUTO,
        engine="contacts",
    )
    async def contacts_add(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            c = await service.add_or_update_contact(
                ctx.session,
                ctx.user_id,
                args["name"],
                roles=args.get("roles"),
                channels=args.get("channels"),
                email=args.get("email"),
                phone=args.get("phone"),
                birthday=args.get("birthday"),
                cadence_weeks=args.get("cadence_weeks"),
                notes=args.get("notes"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"contact": c.to_dict()}

    @registry.tool(
        "contacts_log_interaction",
        "Log a conversation or meeting with a contact (updates last_contact_at, resets reconnect watcher, links to memory).",
        {
            "type": "object",
            "properties": {
                "contact": {"type": "string", "description": "Contact ID, exact name, or primary email"},
                "summary": {"type": "string"},
                "channel": {"type": "string"},
                "occurred_at": {"type": "string", "description": "Optional ISO-8601 timestamp"},
            },
            "required": ["contact", "summary"],
        },
        permission=Permission.AUTO,
        engine="contacts",
    )
    async def contacts_log_interaction(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.log_interaction(
                ctx.session,
                ctx.user_id,
                args["contact"],
                args["summary"],
                channel=args.get("channel") or "note",
                occurred_at=args.get("occurred_at"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
