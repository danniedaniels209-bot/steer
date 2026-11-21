"""Registers the built-in tools with the agent."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.db import utcnow

from . import calculators, messaging, tasks


def register_tools(registry: ToolRegistry, app: Any) -> None:
    from steer.agent.subagents import register as register_subagents

    register_subagents(registry)
    from steer.agent.interaction import register as register_interaction

    register_interaction(registry)

    # ----- calculators (AUTO) -----
    @registry.tool(
        "calc_quotation",
        "Calculate a quotation or invoice total from line items, with optional discount and tax percentages. Use for any quote, estimate or invoice maths.",
        {
            "type": "object",
            "properties": {
                "items": {"type": "array", "items": {"type": "object", "properties": {"description": {"type": "string"}, "quantity": {"type": "number"}, "unit_price": {"type": "number"}}, "required": ["description", "unit_price"]}},
                "discount_percent": {"type": "number"},
                "tax_percent": {"type": "number"},
                "currency": {"type": "string"},
            },
            "required": ["items"],
        },
        engine="tools",
    )
    async def calc_quotation(args, ctx):
        return calculators.quotation(args["items"], args.get("discount_percent", 0), args.get("tax_percent", 0), args.get("currency", ""))

    @registry.tool(
        "calc_shift_pay",
        "Calculate gross and net pay from worked shifts, an hourly rate, optional overtime rules and deductions.",
        {
            "type": "object",
            "properties": {
                "shifts": {"type": "array", "items": {"type": "object", "properties": {"date": {"type": "string"}, "hours": {"type": "number"}}, "required": ["hours"]}},
                "hourly_rate": {"type": "number"},
                "overtime_after_hours": {"type": "number", "description": "Total hours after which overtime applies. 0 means no overtime."},
                "overtime_multiplier": {"type": "number"},
                "deductions": {"type": "array", "items": {"type": "object", "properties": {"name": {"type": "string"}, "amount": {"type": "number"}, "percent": {"type": "number"}}}},
            },
            "required": ["shifts", "hourly_rate"],
        },
        engine="tools",
    )
    async def calc_shift_pay(args, ctx):
        return calculators.shift_pay(args["shifts"], args["hourly_rate"], args.get("overtime_after_hours", 0), args.get("overtime_multiplier", 1.5), args.get("deductions"))

    @registry.tool(
        "calc_split_expense",
        "Split a shared expense between people, with optional unequal shares and amounts already paid. Returns who owes whom.",
        {
            "type": "object",
            "properties": {
                "total": {"type": "number"},
                "people": {"type": "array", "items": {"type": "string"}},
                "paid_by": {"type": "object", "description": "name -> amount already paid"},
                "shares": {"type": "object", "description": "name -> share weight (default 1 each)"},
            },
            "required": ["total", "people"],
        },
        engine="tools",
    )
    async def calc_split_expense(args, ctx):
        return calculators.split_expense(args["total"], args["people"], args.get("paid_by"), args.get("shares"))

    # ----- tasks (AUTO) -----
    @registry.tool(
        "tasks_add",
        "Add a task or reminder for the user. due_at is ISO 8601, for example 2026-11-14T09:00:00+00:00.",
        {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "notes": {"type": "string"},
                "priority": {"type": "integer", "description": "1 high, 2 normal, 3 low"},
                "due_at": {"type": "string"},
            },
            "required": ["title"],
        },
        engine="tools",
    )
    async def tasks_add(args, ctx: ToolContext):
        try:
            t = await tasks.create_task(ctx.session, ctx.user_id, args["title"], args.get("notes"), args.get("priority", 2), args.get("due_at"), source="agent")
        except ValueError as exc:
            raise ToolInputError(f"invalid due_at: {exc}") from exc
        return {"task": t.to_dict()}

    @registry.tool(
        "tasks_list",
        "List the user's tasks. status: open (default), done or all. due_within_hours limits to tasks due soon.",
        {"type": "object", "properties": {"status": {"type": "string"}, "due_within_hours": {"type": "number"}}},
        engine="tools",
    )
    async def tasks_list(args, ctx: ToolContext):
        status = args.get("status", "open")
        due_before = utcnow() + timedelta(hours=float(args["due_within_hours"])) if args.get("due_within_hours") else None
        rows = await tasks.list_tasks(ctx.session, ctx.user_id, None if status == "all" else status, due_before)
        return {"tasks": [t.to_dict() for t in rows], "count": len(rows)}

    @registry.tool(
        "tasks_complete",
        "Mark a task as done.",
        {"type": "object", "properties": {"task_id": {"type": "string"}}, "required": ["task_id"]},
        engine="tools",
    )
    async def tasks_complete(args, ctx: ToolContext):
        t = await tasks.complete_task(ctx.session, ctx.user_id, args["task_id"])
        if t is None:
            raise ToolInputError("task not found")
        return {"task": t.to_dict()}

    # ----- messages: draft is AUTO, send needs APPROVAL -----
    @registry.tool(
        "message_draft",
        "Save a draft message (email, sms, telegram or note) for the user to review. Drafting never sends anything.",
        {
            "type": "object",
            "properties": {
                "channel": {"type": "string", "enum": ["email", "sms", "telegram", "note"]},
                "recipient": {"type": "string"},
                "subject": {"type": "string"},
                "body": {"type": "string"},
            },
            "required": ["body"],
        },
        engine="tools",
    )
    async def message_draft(args, ctx: ToolContext):
        d = await messaging.create_draft(ctx.session, ctx.user_id, args["body"], args.get("channel", "email"), args.get("recipient"), args.get("subject"))
        return {"draft": d.to_dict()}

    @registry.tool(
        "message_send",
        "Send a saved draft. This is consequential and always waits for the user's approval. Give a short reason.",
        {"type": "object", "properties": {"draft_id": {"type": "string"}, "reason": {"type": "string"},
                                          "subject": {"type": "string", "maxLength": 300, "description": "edit the subject before sending"},
                                          "body": {"type": "string", "maxLength": 20000, "description": "edit the text before sending"}},
         "required": ["draft_id"]},
        permission=Permission.APPROVAL,
        engine="tools",
        summarize=lambda a: f"Send draft {a.get('draft_id')}",
    )
    async def message_send(args, ctx: ToolContext):
        # Real delivery (Codex's steer.outbound engine): queue it and report the honest status ("queued", not "sent").
        if args.get("body") is not None or args.get("subject") is not None:  # the user edited the text on the approval card
            d = await ctx.session.get(messaging.Draft, args["draft_id"])
            if d is None or d.user_id != ctx.user_id:
                raise ToolInputError("draft not found")
            if args.get("body") is not None:
                if not str(args["body"]).strip():
                    raise ToolInputError("the message can't be empty")
                d.body = str(args["body"])
            if args.get("subject") is not None:
                d.subject = str(args["subject"])
            await ctx.session.flush()
        outbound = (ctx.app.engines.get("outbound") if ctx.app else None)
        if outbound is not None and hasattr(outbound, "enqueue"):
            return await outbound.enqueue(ctx.session, ctx.user_id, args["draft_id"])
        # Fail closed: never mark a message as sent when nothing can deliver it.
        raise ToolInputError("Message delivery isn't available yet, so nothing was sent. The draft is kept.")
