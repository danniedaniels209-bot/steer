"""Agent tools for personal finance tracking, budgets, recurring bills, and monthly reports."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.finance.models import BILL_CADENCES, DEFAULT_EXPENSE_CATEGORIES
from steer.finance.service import (
    add_expense,
    add_recurring_bill,
    delete_expense,
    generate_monthly_report,
    list_expenses,
    parse_money_to_cents,
    set_budget,
)

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _resolve_cents(args: dict[str, Any]) -> int:
    if args.get("amount_cents") is not None:
        return int(args["amount_cents"])
    if args.get("amount") is not None:
        return parse_money_to_cents(str(args["amount"]))
    raise ToolInputError("Provide either 'amount' (e.g. '14.50') or 'amount_cents' (e.g. 1450).")


def _serialize_expense(e) -> dict[str, Any]:
    return {
        "id": e.id,
        "merchant": e.merchant,
        "description": e.description,
        "entry_type": e.entry_type,
        "amount_cents": e.amount_cents,
        "currency": e.currency,
        "category": e.category,
        "spent_at": e.spent_at.isoformat() if e.spent_at else None,
        "source": e.source,
    }


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register finance expense, budget, recurring bill, and report tools."""

    @registry.tool(
        name="finance_add_expense",
        description=(
            "Record an expense or income transaction in exact integer cents. "
            "Automatically categorizes unknown merchants when category is omitted."
        ),
        parameters={
            "type": "object",
            "properties": {
                "merchant": {"type": "string"},
                "amount": {"type": "string", "description": "Major currency amount like '18.75'."},
                "amount_cents": {"type": "integer", "minimum": 0},
                "category": {"type": "string", "description": f"Known categories: {', '.join(DEFAULT_EXPENSE_CATEGORIES)}"},
                "description": {"type": "string"},
                "entry_type": {"type": "string", "enum": ["expense", "income"]},
                "currency": {"type": "string"},
                "spent_at": {"type": "string", "description": "Optional ISO-8601 date/time."},
            },
            "required": ["merchant"],
        },
        permission=Permission.AUTO,
        engine="finance",
    )
    async def finance_add_expense(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        gateway = ctx.app.gateway if ctx.app else app.gateway
        spent_at = None
        if args.get("spent_at"):
            try:
                spent_at = datetime.fromisoformat(str(args["spent_at"]).replace("Z", "+00:00"))
            except ValueError as exc:
                raise ToolInputError(f"Invalid spent_at timestamp: {exc}") from exc
        try:
            cents = _resolve_cents(args)
            exp = await add_expense(
                ctx.session,
                ctx.user_id,
                str(args["merchant"]),
                cents,
                category=args.get("category"),
                description=args.get("description"),
                entry_type=str(args.get("entry_type") or "expense"),
                currency=str(args.get("currency") or "USD"),
                spent_at=spent_at,
                source="agent",
                gateway=gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"recorded": True, "expense": _serialize_expense(exp)}

    @registry.tool(
        name="finance_list_expenses",
        description="List recorded expenses and income transactions.",
        parameters={
            "type": "object",
            "properties": {
                "category": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 200},
            },
        },
        permission=Permission.AUTO,
        engine="finance",
    )
    async def finance_list_expenses(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        items = await list_expenses(
            ctx.session,
            ctx.user_id,
            category=args.get("category"),
            limit=int(args.get("limit", 50)),
        )
        return {"count": len(items), "expenses": [_serialize_expense(e) for e in items]}

    @registry.tool(
        name="finance_set_budget",
        description="Set or update a monthly spending budget for a category (or '__total__' for overall spending).",
        parameters={
            "type": "object",
            "properties": {
                "category": {"type": "string"},
                "amount": {"type": "string", "description": "Monthly limit in dollars, e.g. '400.00'."},
                "amount_cents": {"type": "integer", "minimum": 1},
                "currency": {"type": "string"},
                "alert_threshold_pct": {"type": "integer", "minimum": 1, "maximum": 100},
            },
            "required": ["category"],
        },
        permission=Permission.AUTO,
        engine="finance",
    )
    async def finance_set_budget(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            cents = _resolve_cents(args)
            budget = await set_budget(
                ctx.session,
                ctx.user_id,
                str(args["category"]),
                cents,
                currency=str(args.get("currency") or "USD"),
                alert_threshold_pct=int(args.get("alert_threshold_pct", 80)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "saved": True,
            "budget": {
                "id": budget.id,
                "category": budget.category,
                "monthly_limit_cents": budget.monthly_limit_cents,
                "currency": budget.currency,
                "alert_threshold_pct": budget.alert_threshold_pct,
            },
        }

    @registry.tool(
        name="finance_add_recurring_bill",
        description="Track a recurring subscription or bill with its cadence and next due date.",
        parameters={
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "amount": {"type": "string"},
                "amount_cents": {"type": "integer", "minimum": 0},
                "next_due_at": {"type": "string", "description": "ISO-8601 due date/time."},
                "kind": {"type": "string", "enum": ["subscription", "bill"]},
                "category": {"type": "string"},
                "cadence": {"type": "string", "enum": list(BILL_CADENCES)},
                "currency": {"type": "string"},
                "notes": {"type": "string"},
            },
            "required": ["name", "next_due_at"],
        },
        permission=Permission.AUTO,
        engine="finance",
    )
    async def finance_add_recurring_bill(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            due_dt = datetime.fromisoformat(str(args["next_due_at"]).replace("Z", "+00:00"))
        except ValueError as exc:
            raise ToolInputError(f"Invalid next_due_at timestamp: {exc}") from exc
        try:
            cents = _resolve_cents(args)
            bill = await add_recurring_bill(
                ctx.session,
                ctx.user_id,
                str(args["name"]),
                cents,
                due_dt,
                kind=str(args.get("kind") or "subscription"),
                category=str(args.get("category") or "subscriptions"),
                cadence=str(args.get("cadence") or "monthly"),
                currency=str(args.get("currency") or "USD"),
                notes=args.get("notes"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {
            "created": True,
            "bill": {
                "id": bill.id,
                "name": bill.name,
                "kind": bill.kind,
                "amount_cents": bill.amount_cents,
                "cadence": bill.cadence,
                "next_due_at": bill.next_due_at.isoformat() if bill.next_due_at else None,
            },
        }

    @registry.tool(
        name="finance_monthly_report",
        description="Compute exact deterministic monthly totals, category breakdown, budget utilization, and recurring cost estimate.",
        parameters={
            "type": "object",
            "properties": {
                "year": {"type": "integer", "minimum": 2000, "maximum": 2100},
                "month": {"type": "integer", "minimum": 1, "maximum": 12},
                "currency": {"type": "string", "description": "Optional 3-letter currency filter."},
            },
            "required": ["year", "month"],
        },
        permission=Permission.AUTO,
        engine="finance",
    )
    async def finance_monthly_report(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await generate_monthly_report(
                ctx.session,
                ctx.user_id,
                int(args["year"]),
                int(args["month"]),
                currency=args.get("currency"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        name="finance_delete_expense",
        description="Delete a recorded expense or income entry by ID.",
        parameters={
            "type": "object",
            "properties": {
                "expense_id": {"type": "string"},
            },
            "required": ["expense_id"],
        },
        permission=Permission.APPROVAL,
        engine="finance",
        summarize=lambda a: f"Delete finance entry {a.get('expense_id', '')}",
    )
    async def finance_delete_expense(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        exp_id = str(args.get("expense_id") or "").strip()
        if not exp_id:
            raise ToolInputError("expense_id is required.")
        deleted = await delete_expense(ctx.session, ctx.user_id, exp_id)
        return {"deleted": deleted, "expense_id": exp_id}
