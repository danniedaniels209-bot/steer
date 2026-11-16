"""Deterministic money maths. The AI must call these instead of calculating in its head."""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from steer.agent.tools import ToolInputError

TWO = Decimal("0.01")


MAX_MONEY = Decimal("1e15")


def money(x: Any) -> Decimal:
    try:
        d = Decimal(str(x))
    except Exception as exc:  # noqa: BLE001
        raise ToolInputError(f"not a number: {x!r}") from exc
    if not d.is_finite() or abs(d) > MAX_MONEY:
        raise ToolInputError(f"not a usable amount: {x!r}")
    return d


def q(x: Decimal) -> float:
    return float(x.quantize(TWO, rounding=ROUND_HALF_UP))


def quotation(items: list[dict[str, Any]], discount_percent: Any = 0, tax_percent: Any = 0, currency: str = "") -> dict[str, Any]:
    if not items:
        raise ToolInputError("items must not be empty")
    lines = []
    subtotal = Decimal(0)
    for it in items:
        if "description" not in it:
            raise ToolInputError("each item needs a description")
        qty = money(it.get("quantity", 1))
        unit = money(it.get("unit_price", 0))
        total = qty * unit
        subtotal += total
        lines.append({"description": it["description"], "quantity": float(qty), "unit_price": q(unit), "total": q(total)})
    discount = subtotal * money(discount_percent) / 100
    taxable = subtotal - discount
    tax = taxable * money(tax_percent) / 100
    return {
        "currency": currency,
        "lines": lines,
        "subtotal": q(subtotal),
        "discount": q(discount),
        "tax": q(tax),
        "total": q(taxable + tax),
    }


def shift_pay(
    shifts: list[dict[str, Any]],
    hourly_rate: Any,
    overtime_after_hours: Any = 0,
    overtime_multiplier: Any = 1.5,
    deductions: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    if not shifts:
        raise ToolInputError("shifts must not be empty")
    rate = money(hourly_rate)
    threshold = money(overtime_after_hours)
    mult = money(overtime_multiplier)
    total_hours = sum((money(s.get("hours", 0)) for s in shifts), Decimal(0))
    if threshold > 0 and total_hours > threshold:
        regular, overtime = threshold, total_hours - threshold
    else:
        regular, overtime = total_hours, Decimal(0)
    gross = regular * rate + overtime * rate * mult
    ded_total = Decimal(0)
    ded_lines = []
    for d in deductions or []:
        if "percent" in d:
            amt = gross * money(d["percent"]) / 100
        else:
            amt = money(d.get("amount", 0))
        ded_total += amt
        ded_lines.append({"name": d.get("name", "deduction"), "amount": q(amt)})
    return {
        "total_hours": float(total_hours),
        "regular_hours": float(regular),
        "overtime_hours": float(overtime),
        "gross": q(gross),
        "deductions": ded_lines,
        "net": q(gross - ded_total),
    }


def split_expense(total: Any, people: list[str], paid_by: dict[str, Any] | None = None, shares: dict[str, Any] | None = None) -> dict[str, Any]:
    if not people:
        raise ToolInputError("people must not be empty")
    amount = money(total)
    weights = {p: money((shares or {}).get(p, 1)) for p in people}
    if any(w < 0 for w in weights.values()):
        raise ToolInputError("shares can't be negative")
    unknown = sorted(set(paid_by or {}) - set(people)) + sorted(set(shares or {}) - set(people))
    if unknown:
        raise ToolInputError(f"not in the list of people: {', '.join(unknown)}")
    wsum = sum(weights.values(), Decimal(0))
    if wsum <= 0:
        raise ToolInputError("shares must be positive")
    owed = {p: amount * w / wsum for p, w in weights.items()}
    paid = {p: money((paid_by or {}).get(p, 0)) for p in people}
    balance = {p: paid[p] - owed[p] for p in people}  # positive = is owed money
    creditors = sorted(((p, b) for p, b in balance.items() if b > 0), key=lambda x: -x[1])
    debtors = sorted(((p, -b) for p, b in balance.items() if b < 0), key=lambda x: -x[1])
    transfers = []
    i = j = 0
    while i < len(debtors) and j < len(creditors):
        d, dv = debtors[i]
        c, cv = creditors[j]
        t = min(dv, cv)
        if t > Decimal("0.005"):
            transfers.append({"from": d, "to": c, "amount": q(t)})
        debtors[i] = (d, dv - t)
        creditors[j] = (c, cv - t)
        if debtors[i][1] <= Decimal("0.005"):
            i += 1
        if creditors[j][1] <= Decimal("0.005"):
            j += 1
    return {
        "total": q(amount),
        "owed": {p: q(v) for p, v in owed.items()},
        "paid": {p: q(v) for p, v in paid.items()},
        "balance": {p: q(v) for p, v in balance.items()},
        "transfers": transfers,
    }
