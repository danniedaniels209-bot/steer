"""Agent tools for the email engine (drafting is AUTO; sending remains APPROVAL via message_send)."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import service


def register_tools(registry: ToolRegistry, app: Any) -> None:
    @registry.tool(
        "email_fetch_recent",
        "Fetch/list recent synced emails (metadata and AI summaries only by default; optionally triggers inbox sync).",
        {
            "type": "object",
            "properties": {
                "sync": {"type": "boolean", "description": "If true, sync from configured inbox adapter first"},
                "account_id": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 50},
                "needs_reply_only": {"type": "boolean"},
            },
        },
        permission=Permission.AUTO,
        engine="email",
    )
    async def email_fetch_recent(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        limit = int(args.get("limit") or 20)
        if args.get("sync"):
            eng = ctx.app.engines["email"]
            try:
                sync_res = await eng.sync_user(
                    ctx.session,
                    ctx.user_id,
                    account_id=args.get("account_id"),
                    limit=limit,
                )
            except Exception as exc:
                raise ToolInputError(str(exc)) from exc
            return sync_res
        rows = await service.list_messages(
            ctx.session,
            ctx.user_id,
            limit=limit,
            needs_reply_only=bool(args.get("needs_reply_only", False)),
        )
        return {"messages": [m.to_dict() for m in rows], "count": len(rows)}

    @registry.tool(
        "email_summarize_thread",
        "Summarize an email thread via the background LLM route and extract any deadlines or commitments.",
        {
            "type": "object",
            "properties": {
                "thread_id": {"type": "string"},
                "extra_text": {"type": "string"},
            },
            "required": ["thread_id"],
        },
        permission=Permission.AUTO,
        engine="email",
    )
    async def email_summarize_thread(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.summarize_thread(
                ctx.session,
                ctx.user_id,
                args["thread_id"],
                gateway=ctx.app.gateway,
                extra_text=args.get("extra_text"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "email_extract_commitments",
        "Extract deadlines and commitments from an email message or thread into user tasks and watchers.",
        {
            "type": "object",
            "properties": {
                "message_id": {"type": "string"},
                "thread_id": {"type": "string"},
                "content_override": {"type": "string"},
            },
        },
        permission=Permission.AUTO,
        engine="email",
    )
    async def email_extract_commitments(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.extract_commitments_and_tasks(
                ctx.session,
                ctx.user_id,
                message_id=args.get("message_id"),
                thread_id=args.get("thread_id"),
                gateway=ctx.app.gateway,
                content_override=args.get("content_override"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "email_find_followups",
        "Detect email threads with no reply after N days and create follow-up watchers.",
        {
            "type": "object",
            "properties": {
                "days": {"type": "integer", "minimum": 1, "maximum": 90},
                "create_watchers": {"type": "boolean"},
            },
        },
        permission=Permission.AUTO,
        engine="email",
    )
    async def email_find_followups(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        items = await service.detect_unanswered_followups(
            ctx.session,
            ctx.user_id,
            days=int(args.get("days") or 3),
            create_watchers=bool(args.get("create_watchers", True)),
        )
        return {"followups": items, "count": len(items)}

    @registry.tool(
        "email_draft_reply",
        "Draft an email reply and save it to message_drafts (never sends automatically; use message_send for approval-gated sending).",
        {
            "type": "object",
            "properties": {
                "message_id": {"type": "string"},
                "thread_id": {"type": "string"},
                "recipient": {"type": "string"},
                "subject": {"type": "string"},
                "instructions": {"type": "string"},
                "body": {"type": "string"},
            },
        },
        permission=Permission.AUTO,
        engine="email",
    )
    async def email_draft_reply(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.draft_reply(
                ctx.session,
                ctx.user_id,
                message_id=args.get("message_id"),
                thread_id=args.get("thread_id"),
                recipient=args.get("recipient"),
                subject=args.get("subject"),
                instructions=args.get("instructions"),
                body=args.get("body"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
