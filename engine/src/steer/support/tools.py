"""Tools for the business OWNER's own STEER (never available to customers)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import service as s


async def _ws(ctx: ToolContext, ws_id: str | None, allowed: set[str]):
    if ws_id:
        try:
            return await s.require_role(ctx.session, ws_id, ctx.user_id, allowed)
        except s.SupportError as exc:
            raise ToolInputError(str(exc)) from exc
    mine = [w for w, r in await s.my_workspaces(ctx.session, ctx.user_id) if r in allowed]
    if not mine:
        raise ToolInputError("you have no support workspace (create one in Settings › Customer care)")
    if len(mine) > 1:
        raise ToolInputError("you have several support workspaces; pass workspace_id: " + ", ".join(f"{w.id} ({w.name})" for w in mine))
    return mine[0]


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=(), **kw):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="support", **kw)

    @tool("support_overview", "How the user's customer support is doing: conversations waiting for a person, AI resolution rate, ratings and top questions (last N days).", {"workspace_id": {"type": "string"}, "days": {"type": "integer"}})
    async def support_overview(a, ctx: ToolContext):
        ws = await _ws(ctx, a.get("workspace_id"), set(s.ROLES))
        since = datetime.now(timezone.utc) - timedelta(days=int(a.get("days", 7)))
        return {"workspace": ws.name, "waiting_for_a_person": await s.count_waiting(ctx.session, ws), **await s.analytics(ctx.session, ws, since)}

    @tool("support_waiting_list", "Customer conversations waiting for a person, newest first, with the reason the AI handed over.", {"workspace_id": {"type": "string"}})
    async def support_waiting_list(a, ctx: ToolContext):
        ws = await _ws(ctx, a.get("workspace_id"), set(s.ROLES))
        rows = await s.list_tickets(ctx.session, ws, "waiting_staff", limit=20)
        return {"tickets": [t.to_dict() for t in rows]}

    @tool("support_knowledge_add", "Teach the customer-care AI a fact, FAQ answer, policy or product detail the user gave you. Only add what the user stated.", {"workspace_id": {"type": "string"}, "title": {"type": "string"}, "content": {"type": "string"}, "kind": {"type": "string", "enum": ["faq", "policy", "product", "doc"]}}, ["title", "content"])
    async def support_knowledge_add(a, ctx: ToolContext):
        ws = await _ws(ctx, a.get("workspace_id"), s.CAN_MANAGE)
        try:
            item = await s.add_knowledge(ctx.app, ctx.session, ws, a)
        except s.SupportError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"knowledge": item.to_dict()}

    @tool(
        "support_reply_customer",
        "Send a reply to a customer in a support conversation. Always waits for the user's approval.",
        {"workspace_id": {"type": "string"}, "ticket_id": {"type": "string"}, "body": {"type": "string"}, "reason": {"type": "string"}},
        ["ticket_id", "body"],
        permission=Permission.APPROVAL,
        summarize=lambda a: f"Reply to customer on ticket {a.get('ticket_id')}: {str(a.get('body', ''))[:80]}",
    )
    async def support_reply_customer(a, ctx: ToolContext):
        ws = await _ws(ctx, a.get("workspace_id"), s.CAN_REPLY)
        try:
            t = await s.get_ticket(ctx.session, ws, a["ticket_id"])
            msg = await s.staff_reply(ctx.session, ws, t, ctx.user_id, a["body"])
        except s.SupportError as exc:
            raise ToolInputError(str(exc)) from exc
        delivered = await ctx.app.engines["support"].deliver(ws, t, msg)
        return {"sent": True, "delivered": delivered, "ticket": t.to_dict()}
