"""Deterministic finance math, CSV statement import, budgets, subscriptions, and AI categorization."""

from __future__ import annotations

import calendar
import csv
import hashlib
import io
import json
import logging
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.finance.models import BILL_CADENCES, DEFAULT_EXPENSE_CATEGORIES, Budget, Expense, RecurringBill
from steer.llm.types import Priority

logger = logging.getLogger(__name__)

_KEYWORD_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("groceries", ("grocery", "supermarket", "whole foods", "trader joe", "aldi", "kroger", "safeway", "lidl", "tesco")),
    ("dining", ("coffee", "starbucks", "cafe", "restaurant", "pizza", "burger", "sushi", "uber eats", "doordash")),
    ("transport", ("uber", "lyft", "transit", "metro", "subway", "fuel", "shell", "chevron", "parking", "train")),
    ("utilities", ("electric", "water", "gas bill", "internet", "comcast", "verizon", "at&t", "utility", "power")),
    ("housing", ("rent", "mortgage", "hoa", "landlord")),
    ("subscriptions", ("netflix", "spotify", "icloud", "apple one", "github", "notion", "openai", "subscription")),
    ("health", ("pharmacy", "cvs", "walgreens", "clinic", "hospital", "dental", "gym")),
    ("travel", ("airline", "delta", "united", "hotel", "airbnb", "booking.com")),
)

_CADENCE_MONTHLY_NUM_DEN = {
    "weekly": (52, 12),
    "biweekly": (26, 12),
    "monthly": (1, 1),
    "quarterly": (1, 3),
    "yearly": (1, 12),
}


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _normalize_category(category: str | None) -> str:
    clean = (category or "uncategorized").strip().lower().replace(" ", "_")
    return clean or "uncategorized"


def parse_money_to_cents(raw: str | int | float | Decimal) -> int:
    """Parse dollar/decimal values cleanly into signed integer cents without float drift."""
    if isinstance(raw, int):
        return raw
    text = str(raw).strip()
    if not text:
        raise ValueError("Empty monetary amount")
    negative = False
    if text.startswith("(") and text.endswith(")"):
        negative = True
        text = text[1:-1].strip()
    for sym in ("$", "€", "£", ","):
        text = text.replace(sym, "")
    text = text.strip()
    try:
        dec = Decimal(text)
    except InvalidOperation as exc:
        raise ValueError(f"Invalid monetary amount: {raw!r}") from exc
    if negative:
        dec = -abs(dec)
    return int((dec * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _parse_date(raw: str) -> datetime:
    text = raw.strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(text, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    try:
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        return _as_utc(dt) or utcnow()
    except ValueError as exc:
        raise ValueError(f"Unrecognized date format: {raw!r}") from exc


def categorize_by_rules(merchant: str, description: str | None = None) -> str | None:
    """Fast deterministic keyword categorizer before considering AI."""
    haystack = f"{merchant} {description or ''}".lower()
    for cat, needles in _KEYWORD_RULES:
        if any(n in haystack for n in needles):
            return cat
    return None


async def categorize_merchants_batch(
    items: list[tuple[str, str | None]],
    *,
    gateway: Any | None = None,
    allowed_categories: tuple[str, ...] = DEFAULT_EXPENSE_CATEGORIES,
) -> list[str]:
    """Categorize a batch of (merchant, description) pairs using rules first, then one AI call."""
    results: list[str | None] = [categorize_by_rules(m, d) for m, d in items]
    unknown_indices = [i for i, c in enumerate(results) if c is None]

    if unknown_indices and gateway is not None:
        batch_input = [{"index": i, "merchant": items[i][0], "description": items[i][1] or ""} for i in unknown_indices]
        prompt = (
            "Assign each transaction one category from this exact list: "
            f"{list(allowed_categories)}.\n"
            "Respond ONLY with a JSON object mapping string index to category.\n"
            f"Transactions: {json.dumps(batch_input)}"
        )
        try:
            res = await gateway.chat(
                [
                    {"role": "system", "content": "You classify bank statement items into exact JSON categories."},
                    {"role": "user", "content": prompt},
                ],
                model="fast",
                priority=Priority.BACKGROUND,
            )
            text = (getattr(res, "content", None) or "").strip()
            if text.startswith("```"):
                text = text.strip("`").removeprefix("json").strip()
            parsed = json.loads(text)
            if isinstance(parsed, dict):
                valid_set = set(allowed_categories)
                for idx in unknown_indices:
                    cand = _normalize_category(str(parsed.get(str(idx), "")))
                    if cand in valid_set:
                        results[idx] = cand
        except Exception as exc:
            logger.warning("AI expense categorization failed; defaulting to 'uncategorized': %s", exc)

    return [r or "uncategorized" for r in results]


async def add_expense(
    session: AsyncSession,
    user_id: str,
    merchant: str,
    amount_cents: int,
    *,
    category: str | None = None,
    description: str | None = None,
    entry_type: str = "expense",
    currency: str = "USD",
    spent_at: datetime | None = None,
    source: str = "manual",
    gateway: Any | None = None,
) -> Expense:
    clean_merchant = merchant.strip()
    if not clean_merchant:
        raise ValueError("Merchant name cannot be empty.")
    if amount_cents < 0:
        raise ValueError("amount_cents must be non-negative; use entry_type='income' for inflows.")
    norm_type = entry_type.strip().lower()
    if norm_type not in ("expense", "income"):
        raise ValueError("entry_type must be 'expense' or 'income'.")

    resolved_cat = _normalize_category(category) if category else None
    if not resolved_cat or resolved_cat == "uncategorized":
        if norm_type == "income":
            resolved_cat = "income"
        else:
            resolved_cat = (await categorize_merchants_batch([(clean_merchant, description)], gateway=gateway))[0]

    now = utcnow()
    tx_at = _as_utc(spent_at) or now
    exp = Expense(
        user_id=user_id,
        merchant=clean_merchant,
        description=description.strip() if description else None,
        entry_type=norm_type,
        amount_cents=int(amount_cents),
        currency=currency.strip().upper() or "USD",
        category=resolved_cat,
        spent_at=tx_at,
        source=source.strip() or "manual",
        created_at=now,
        updated_at=now,
    )
    session.add(exp)
    await session.commit()
    await session.refresh(exp)
    return exp


async def list_expenses(
    session: AsyncSession,
    user_id: str,
    *,
    category: str | None = None,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    limit: int = 100,
) -> list[Expense]:
    stmt = select(Expense).where(Expense.user_id == user_id)
    if category is not None:
        stmt = stmt.where(Expense.category == _normalize_category(category))
    if start_at is not None:
        stmt = stmt.where(Expense.spent_at >= _as_utc(start_at))
    if end_at is not None:
        stmt = stmt.where(Expense.spent_at < _as_utc(end_at))
    stmt = stmt.order_by(Expense.spent_at.desc()).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())


async def update_expense_category(
    session: AsyncSession,
    user_id: str,
    expense_id: str,
    category: str,
) -> Expense | None:
    stmt = select(Expense).where(Expense.user_id == user_id, Expense.id == expense_id)
    exp = (await session.execute(stmt)).scalars().first()
    if exp is None:
        return None
    exp.category = _normalize_category(category)
    exp.updated_at = utcnow()
    await session.commit()
    await session.refresh(exp)
    return exp


async def delete_expense(session: AsyncSession, user_id: str, expense_id: str) -> bool:
    stmt = delete(Expense).where(Expense.user_id == user_id, Expense.id == expense_id)
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def set_budget(
    session: AsyncSession,
    user_id: str,
    category: str,
    monthly_limit_cents: int,
    *,
    currency: str = "USD",
    alert_threshold_pct: int = 80,
) -> Budget:
    if monthly_limit_cents <= 0:
        raise ValueError("monthly_limit_cents must be positive.")
    norm_cat = "__total__" if category.strip() == "__total__" else _normalize_category(category)
    norm_cur = currency.strip().upper() or "USD"
    stmt = select(Budget).where(
        Budget.user_id == user_id,
        Budget.category == norm_cat,
        func.upper(Budget.currency) == norm_cur,
    )
    existing = (await session.execute(stmt)).scalars().first()
    now = utcnow()
    if existing is not None:
        existing.monthly_limit_cents = int(monthly_limit_cents)
        existing.currency = norm_cur
        existing.alert_threshold_pct = max(1, min(100, int(alert_threshold_pct)))
        existing.updated_at = now
        await session.commit()
        await session.refresh(existing)
        return existing

    budget = Budget(
        user_id=user_id,
        category=norm_cat,
        monthly_limit_cents=int(monthly_limit_cents),
        currency=norm_cur,
        alert_threshold_pct=max(1, min(100, int(alert_threshold_pct))),
        created_at=now,
        updated_at=now,
    )
    session.add(budget)
    await session.commit()
    await session.refresh(budget)
    return budget


async def list_budgets(session: AsyncSession, user_id: str) -> list[Budget]:
    stmt = select(Budget).where(Budget.user_id == user_id).order_by(Budget.category.asc())
    return list((await session.execute(stmt)).scalars().all())


async def add_recurring_bill(
    session: AsyncSession,
    user_id: str,
    name: str,
    amount_cents: int,
    next_due_at: datetime,
    *,
    kind: str = "subscription",
    category: str = "subscriptions",
    cadence: str = "monthly",
    currency: str = "USD",
    notes: str | None = None,
) -> RecurringBill:
    clean_name = name.strip()
    if not clean_name:
        raise ValueError("Bill/subscription name cannot be empty.")
    if amount_cents < 0:
        raise ValueError("amount_cents must be non-negative.")
    clean_cadence = cadence.strip().lower()
    if clean_cadence not in BILL_CADENCES:
        raise ValueError(f"Unsupported cadence '{cadence}'. Expected: {', '.join(BILL_CADENCES)}")
    clean_kind = kind.strip().lower()
    if clean_kind not in ("subscription", "bill"):
        raise ValueError("kind must be 'subscription' or 'bill'.")

    now = utcnow()
    bill = RecurringBill(
        user_id=user_id,
        name=clean_name,
        kind=clean_kind,
        category=_normalize_category(category),
        amount_cents=int(amount_cents),
        currency=currency.strip().upper() or "USD",
        cadence=clean_cadence,
        next_due_at=_as_utc(next_due_at) or now,
        active=True,
        notes=notes.strip() if notes else None,
        created_at=now,
        updated_at=now,
    )
    session.add(bill)
    await session.commit()
    await session.refresh(bill)
    return bill


async def list_recurring_bills(
    session: AsyncSession,
    user_id: str,
    *,
    active_only: bool = True,
) -> list[RecurringBill]:
    stmt = select(RecurringBill).where(RecurringBill.user_id == user_id)
    if active_only:
        stmt = stmt.where(RecurringBill.active.is_(True))
    stmt = stmt.order_by(RecurringBill.next_due_at.asc())
    return list((await session.execute(stmt)).scalars().all())


def _monthly_equivalent_cents(amount_cents: int, cadence: str) -> int:
    num, den = _CADENCE_MONTHLY_NUM_DEN.get(cadence, (1, 1))
    return int(round((amount_cents * num) / den))


async def import_csv_statement(
    session: AsyncSession,
    user_id: str,
    csv_text: str,
    *,
    currency: str = "USD",
    negative_is_expense: bool = True,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """Parse a CSV bank statement deterministically, deduplicate rows, and AI-categorize unknowns in one batch."""
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        raise ValueError("CSV statement has no header row.")

    pending_rows: list[dict[str, Any]] = []
    skipped_duplicates = 0
    default_currency = currency.strip().upper() or "USD"

    existing_hashes = set(
        (
            await session.execute(
                select(Expense.external_hash).where(Expense.user_id == user_id, Expense.external_hash.is_not(None))
            )
        )
        .scalars()
        .all()
    )

    for raw_row in reader:
        lower_map = {str(k).strip().lower(): (v or "").strip() for k, v in raw_row.items() if k is not None}
        date_val = (
            lower_map.get("date")
            or lower_map.get("posted_at")
            or lower_map.get("transaction date")
            or lower_map.get("spent_at")
        )
        merchant_val = (
            lower_map.get("merchant")
            or lower_map.get("description")
            or lower_map.get("payee")
            or lower_map.get("name")
        )
        if not date_val or not merchant_val:
            continue

        spent_dt = _parse_date(date_val)
        row_currency = (lower_map.get("currency") or default_currency).strip().upper() or default_currency

        debit_raw = lower_map.get("debit") or ""
        credit_raw = lower_map.get("credit") or ""
        single_raw = lower_map.get("amount") or lower_map.get("value") or ""

        parsed_entries: list[tuple[str, int]] = []
        if "debit" in lower_map or "credit" in lower_map:
            debit_cents = abs(parse_money_to_cents(debit_raw)) if debit_raw else 0
            credit_cents = abs(parse_money_to_cents(credit_raw)) if credit_raw else 0
            if debit_cents > 0:
                parsed_entries.append(("expense", debit_cents))
            if credit_cents > 0:
                parsed_entries.append(("income", credit_cents))

        if not parsed_entries and single_raw:
            signed_cents = parse_money_to_cents(single_raw)
            if signed_cents != 0:
                type_hint = (lower_map.get("type") or lower_map.get("entry_type") or "").strip().lower()
                if type_hint in ("debit", "expense", "withdrawal", "outflow"):
                    entry_type = "expense"
                elif type_hint in ("credit", "income", "deposit", "inflow"):
                    entry_type = "income"
                elif negative_is_expense:
                    entry_type = "expense" if signed_cents < 0 else "income"
                else:
                    entry_type = "income" if signed_cents < 0 else "expense"
                parsed_entries.append((entry_type, abs(signed_cents)))

        if not parsed_entries:
            continue

        explicit_cat = lower_map.get("category")
        desc_val = lower_map.get("memo") or lower_map.get("notes") or lower_map.get("description")
        for entry_type, abs_cents in parsed_entries:
            hash_parts = f"{user_id}|{spent_dt.date().isoformat()}|{merchant_val.lower()}|{entry_type}|{abs_cents}"
            if row_currency != default_currency:
                hash_parts = f"{hash_parts}|{row_currency}"
            ext_hash = hashlib.sha256(hash_parts.encode("utf-8")).hexdigest()[:32]
            if ext_hash in existing_hashes:
                skipped_duplicates += 1
                continue
            existing_hashes.add(ext_hash)

            pending_rows.append(
                {
                    "merchant": merchant_val,
                    "description": desc_val if desc_val != merchant_val else None,
                    "entry_type": entry_type,
                    "amount_cents": abs_cents,
                    "currency": row_currency,
                    "spent_at": spent_dt,
                    "explicit_cat": _normalize_category(explicit_cat) if explicit_cat else None,
                    "external_hash": ext_hash,
                }
            )

    uncat_indices = [
        idx
        for idx, row in enumerate(pending_rows)
        if row["entry_type"] == "expense" and not row["explicit_cat"]
    ]
    if uncat_indices:
        cats = await categorize_merchants_batch(
            [(pending_rows[idx]["merchant"], pending_rows[idx]["description"]) for idx in uncat_indices],
            gateway=gateway,
        )
        for idx, cat in zip(uncat_indices, cats):
            pending_rows[idx]["explicit_cat"] = cat

    now = utcnow()
    imported = 0
    for row in pending_rows:
        cat = row["explicit_cat"] or ("income" if row["entry_type"] == "income" else "uncategorized")
        session.add(
            Expense(
                user_id=user_id,
                merchant=row["merchant"],
                description=row["description"],
                entry_type=row["entry_type"],
                amount_cents=row["amount_cents"],
                currency=row["currency"],
                category=cat,
                spent_at=row["spent_at"],
                source="csv_import",
                external_hash=row["external_hash"],
                created_at=now,
                updated_at=now,
            )
        )
        imported += 1

    await session.commit()
    return {
        "imported": imported,
        "skipped_duplicates": skipped_duplicates,
    }


async def generate_monthly_report(
    session: AsyncSession,
    user_id: str,
    year: int,
    month: int,
    *,
    currency: str | None = None,
) -> dict[str, Any]:
    """Build an exact deterministic monthly spending, income, budget, and subscription report."""
    if not 1 <= month <= 12:
        raise ValueError("month must be between 1 and 12")
    start_at = datetime(year, month, 1, 0, 0, 0, tzinfo=timezone.utc)
    last_day = calendar.monthrange(year, month)[1]
    end_at = start_at + timedelta(days=last_day)
    filter_cur = currency.strip().upper() if currency and currency.strip() else None

    agg_stmt = (
        select(
            func.upper(Expense.currency),
            Expense.entry_type,
            Expense.category,
            func.count(Expense.id),
            func.coalesce(func.sum(Expense.amount_cents), 0),
        )
        .where(
            Expense.user_id == user_id,
            Expense.spent_at >= start_at,
            Expense.spent_at < end_at,
        )
        .group_by(func.upper(Expense.currency), Expense.entry_type, Expense.category)
    )
    if filter_cur is not None:
        agg_stmt = agg_stmt.where(func.upper(Expense.currency) == filter_cur)
    agg_rows = (await session.execute(agg_stmt)).all()

    tx_count_by_cur: dict[str, int] = {}
    spent_by_cur: dict[str, int] = {}
    income_by_cur: dict[str, int] = {}
    cat_by_cur: dict[str, dict[str, int]] = {}

    for raw_cur, entry_type, cat, row_cnt, total_c in agg_rows:
        cur = (str(raw_cur or "USD")).strip().upper() or "USD"
        cnt = int(row_cnt or 0)
        amt = int(total_c or 0)
        tx_count_by_cur[cur] = tx_count_by_cur.get(cur, 0) + cnt
        if entry_type == "income":
            income_by_cur[cur] = income_by_cur.get(cur, 0) + amt
        else:
            spent_by_cur[cur] = spent_by_cur.get(cur, 0) + amt
            cur_cats = cat_by_cur.setdefault(cur, {})
            cur_cats[cat] = cur_cats.get(cat, 0) + amt

    budgets = await list_budgets(session, user_id)
    budget_status: list[dict[str, Any]] = []
    budgets_by_cur: dict[str, list[dict[str, Any]]] = {}
    for b in budgets:
        b_cur = (b.currency or "USD").strip().upper() or "USD"
        if filter_cur is not None and b_cur != filter_cur:
            continue
        cur_spent = spent_by_cur.get(b_cur, 0)
        cur_cats = cat_by_cur.get(b_cur, {})
        used = cur_spent if b.category == "__total__" else cur_cats.get(b.category, 0)
        limit_c = b.monthly_limit_cents
        pct = round((used / limit_c) * 100.0, 1) if limit_c > 0 else 0.0
        entry = {
            "category": b.category,
            "currency": b_cur,
            "limit_cents": limit_c,
            "spent_cents": used,
            "remaining_cents": limit_c - used,
            "utilization_pct": pct,
            "status": "over" if used > limit_c else ("warning" if pct >= b.alert_threshold_pct else "ok"),
        }
        budget_status.append(entry)
        budgets_by_cur.setdefault(b_cur, []).append(entry)

    bills = await list_recurring_bills(session, user_id, active_only=True)
    bill_count_by_cur: dict[str, int] = {}
    recurring_by_cur: dict[str, int] = {}
    for bill in bills:
        bill_cur = (bill.currency or "USD").strip().upper() or "USD"
        if filter_cur is not None and bill_cur != filter_cur:
            continue
        bill_count_by_cur[bill_cur] = bill_count_by_cur.get(bill_cur, 0) + 1
        recurring_by_cur[bill_cur] = recurring_by_cur.get(bill_cur, 0) + _monthly_equivalent_cents(
            bill.amount_cents, bill.cadence
        )

    currencies = sorted(set(tx_count_by_cur) | set(budgets_by_cur) | set(bill_count_by_cur))
    if not currencies and filter_cur:
        currencies = [filter_cur]

    by_currency: dict[str, dict[str, Any]] = {}
    for cur in currencies:
        c_spent = spent_by_cur.get(cur, 0)
        c_income = income_by_cur.get(cur, 0)
        by_currency[cur] = {
            "currency": cur,
            "transaction_count": tx_count_by_cur.get(cur, 0),
            "total_spent_cents": c_spent,
            "total_income_cents": c_income,
            "net_cents": c_income - c_spent,
            "by_category_cents": dict(sorted(cat_by_cur.get(cur, {}).items(), key=lambda kv: kv[1], reverse=True)),
            "budgets": budgets_by_cur.get(cur, []),
            "active_recurring_count": bill_count_by_cur.get(cur, 0),
            "recurring_monthly_estimate_cents": recurring_by_cur.get(cur, 0),
        }

    total_tx_count = sum(tx_count_by_cur.values())
    total_bill_count = sum(bill_count_by_cur.values())
    multi_currency = len(currencies) > 1

    if not multi_currency:
        only_cur = currencies[0] if currencies else (filter_cur or "USD")
        only_bucket = by_currency.get(only_cur, {})
        top_spent: int | None = only_bucket.get("total_spent_cents", 0)
        top_income: int | None = only_bucket.get("total_income_cents", 0)
        top_net: int | None = only_bucket.get("net_cents", 0)
        top_cats: dict[str, int] = only_bucket.get("by_category_cents", {})
        top_recurring: int | None = only_bucket.get("recurring_monthly_estimate_cents", 0)
        top_currency: str | None = only_cur
    else:
        top_spent = None
        top_income = None
        top_net = None
        top_cats = {}
        top_recurring = None
        top_currency = None

    return {
        "year": year,
        "month": month,
        "currency": top_currency,
        "multi_currency": multi_currency,
        "currencies": currencies,
        "transaction_count": total_tx_count,
        "total_spent_cents": top_spent,
        "total_income_cents": top_income,
        "net_cents": top_net,
        "by_category_cents": top_cats,
        "budgets": budget_status,
        "active_recurring_count": total_bill_count,
        "recurring_monthly_estimate_cents": top_recurring,
        "recurring_monthly_by_currency": recurring_by_cur,
        "by_currency": by_currency,
    }
