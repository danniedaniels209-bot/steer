"""HTTP API router for personal finance expenses, budgets, subscriptions, CSV import, and reports."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.finance.models import Budget, Expense, RecurringBill
from steer.finance.service import (
    add_expense,
    add_recurring_bill,
    delete_expense,
    generate_monthly_report,
    import_csv_statement,
    list_budgets,
    list_expenses,
    list_recurring_bills,
    parse_money_to_cents,
    set_budget,
    update_expense_category,
)

router = APIRouter(prefix="/v1/finance", tags=["finance"])


def _cents_from_body(amount_cents: int | None, amount: str | float | int | None) -> int:
    if amount_cents is not None:
        return int(amount_cents)
    if amount is not None:
        return parse_money_to_cents(str(amount))
    raise ValueError("Provide either 'amount_cents' or 'amount'.")


class ExpenseCreateIn(BaseModel):
    merchant: str
    amount_cents: int | None = Field(default=None, ge=0)
    amount: str | float | int | None = None
    category: str | None = None
    description: str | None = None
    entry_type: str = "expense"
    currency: str = "USD"
    spent_at: datetime | None = None


class ExpenseCategoryUpdateIn(BaseModel):
    category: str


class BudgetUpsertIn(BaseModel):
    category: str
    monthly_limit_cents: int | None = Field(default=None, ge=1)
    amount: str | float | int | None = None
    currency: str = "USD"
    alert_threshold_pct: int = Field(default=80, ge=1, le=100)


class RecurringBillCreateIn(BaseModel):
    name: str
    amount_cents: int | None = Field(default=None, ge=0)
    amount: str | float | int | None = None
    next_due_at: datetime
    kind: str = "subscription"
    category: str = "subscriptions"
    cadence: str = "monthly"
    currency: str = "USD"
    notes: str | None = None


class CsvImportIn(BaseModel):
    csv_text: str
    currency: str = "USD"
    negative_is_expense: bool = True


def _expense_out(e: Expense) -> dict[str, Any]:
    return {
        "id": e.id,
        "merchant": e.merchant,
        "description": e.description,
        "entry_type": e.entry_type,
        "amount_cents": e.amount_cents,
        "currency": e.currency,
        "category": e.category,
        "spent_at": e.spent_at,
        "source": e.source,
        "created_at": e.created_at,
        "updated_at": e.updated_at,
    }


def _budget_out(b: Budget) -> dict[str, Any]:
    return {
        "id": b.id,
        "category": b.category,
        "monthly_limit_cents": b.monthly_limit_cents,
        "currency": b.currency,
        "alert_threshold_pct": b.alert_threshold_pct,
        "created_at": b.created_at,
        "updated_at": b.updated_at,
    }


def _bill_out(b: RecurringBill) -> dict[str, Any]:
    return {
        "id": b.id,
        "name": b.name,
        "kind": b.kind,
        "category": b.category,
        "amount_cents": b.amount_cents,
        "currency": b.currency,
        "cadence": b.cadence,
        "next_due_at": b.next_due_at,
        "active": b.active,
        "notes": b.notes,
        "created_at": b.created_at,
        "updated_at": b.updated_at,
    }


@router.get("/report")
async def finance_monthly_report(
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    currency: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        return await generate_monthly_report(s, user, year, month, currency=currency)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/import-csv")
async def finance_import_csv(
    body: CsvImportIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        return await import_csv_statement(
            s,
            user,
            body.csv_text,
            currency=body.currency,
            negative_is_expense=body.negative_is_expense,
            gateway=app.gateway,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/budgets")
async def finance_list_budgets(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_budgets(s, user)
    return [_budget_out(b) for b in items]


@router.put("/budgets")
async def finance_upsert_budget(
    body: BudgetUpsertIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        limit_cents = _cents_from_body(body.monthly_limit_cents, body.amount)
        item = await set_budget(
            s,
            user,
            body.category,
            limit_cents,
            currency=body.currency,
            alert_threshold_pct=body.alert_threshold_pct,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _budget_out(item)


@router.get("/bills")
async def finance_list_bills(
    active_only: bool = True,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_recurring_bills(s, user, active_only=active_only)
    return [_bill_out(b) for b in items]


@router.post("/bills", status_code=201)
async def finance_create_bill(
    body: RecurringBillCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        cents = _cents_from_body(body.amount_cents, body.amount)
        item = await add_recurring_bill(
            s,
            user,
            body.name,
            cents,
            body.next_due_at,
            kind=body.kind,
            category=body.category,
            cadence=body.cadence,
            currency=body.currency,
            notes=body.notes,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _bill_out(item)


@router.get("/expenses")
async def finance_list_expenses(
    category: str | None = None,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    items = await list_expenses(
        s,
        user,
        category=category,
        start_at=start_at,
        end_at=end_at,
        limit=limit,
    )
    return [_expense_out(e) for e in items]


@router.post("/expenses", status_code=201)
async def finance_create_expense(
    body: ExpenseCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        cents = _cents_from_body(body.amount_cents, body.amount)
        item = await add_expense(
            s,
            user,
            body.merchant,
            cents,
            category=body.category,
            description=body.description,
            entry_type=body.entry_type,
            currency=body.currency,
            spent_at=body.spent_at,
            source="api",
            gateway=app.gateway,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _expense_out(item)


@router.patch("/expenses/{expense_id}")
async def finance_update_expense_category(
    expense_id: str,
    body: ExpenseCategoryUpdateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    item = await update_expense_category(s, user, expense_id, body.category)
    if item is None:
        raise HTTPException(404, "Expense not found")
    return _expense_out(item)


@router.delete("/expenses/{expense_id}")
async def finance_delete_expense(
    expense_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_expense(s, user, expense_id)
    if not deleted:
        raise HTTPException(404, "Expense not found")
    return {"deleted": True, "id": expense_id}
