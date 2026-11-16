"""Deterministic decision maths. The model supplies criteria and scores; this ranks them honestly."""

from __future__ import annotations

import math
from typing import Any

from steer.agent.tools import ToolInputError


def _num(x: Any, what: str) -> float:
    try:
        v = float(x)
    except (TypeError, ValueError) as exc:
        raise ToolInputError(f"{what} must be a number, got {x!r}") from exc
    if not math.isfinite(v):
        raise ToolInputError(f"{what} must be a finite number")
    return v


def weighted_compare(options: list[dict[str, Any]], criteria: list[dict[str, Any]]) -> dict[str, Any]:
    """options: [{name, scores: {criterion: 0-10}}]; criteria: [{name, weight, higher_is_better?}]."""
    if len(options) < 2:
        raise ToolInputError("give at least two options")
    if not criteria:
        raise ToolInputError("give at least one criterion")
    weights: dict[str, tuple[float, bool]] = {}
    for c in criteria:
        if "name" not in c:
            raise ToolInputError("each criterion needs a name")
        w = _num(c.get("weight", 1), f"weight of {c['name']}")
        if w < 0:
            raise ToolInputError("weights must not be negative")
        weights[c["name"]] = (w, bool(c.get("higher_is_better", True)))
    wsum = sum(w for w, _ in weights.values())
    if wsum <= 0:
        raise ToolInputError("at least one weight must be positive")

    ranked = []
    for o in options:
        if "name" not in o:
            raise ToolInputError("each option needs a name")
        scores = o.get("scores") or {}
        total, breakdown, missing = 0.0, {}, []
        for cname, (w, hib) in weights.items():
            if cname not in scores:
                missing.append(cname)
                continue
            sc = max(0.0, min(10.0, _num(scores[cname], f"score {cname} for {o['name']}")))
            contrib = (sc if hib else 10.0 - sc) * w / wsum
            total += contrib
            breakdown[cname] = round(contrib, 3)
        ranked.append({"name": o["name"], "score": round(total, 3), "out_of": 10.0, "breakdown": breakdown, "missing_criteria": missing})
    ranked.sort(key=lambda r: -r["score"])
    gap = round(ranked[0]["score"] - ranked[1]["score"], 3)
    verdict = "clear winner" if gap >= 1.0 else "close call" if gap >= 0.3 else "essentially tied"
    note = "Some options are missing scores; they count as 0 for those criteria." if any(r["missing_criteria"] for r in ranked) else None
    return {"ranking": ranked, "winner": ranked[0]["name"], "margin": gap, "verdict": verdict, "weights_normalised": {k: round(w / wsum, 3) for k, (w, _) in weights.items()}, "note": note}


def pros_cons(items: list[dict[str, Any]]) -> dict[str, Any]:
    """items: [{text, side: pro|con, weight 1-5}]"""
    if not items:
        raise ToolInputError("give at least one pro or con")
    pros = cons = 0.0
    out: dict[str, list] = {"pro": [], "con": []}
    for it in items:
        side = str(it.get("side", "")).lower()
        if side not in out:
            raise ToolInputError("side must be 'pro' or 'con'")
        w = max(1.0, min(5.0, _num(it.get("weight", 3), "weight")))
        out[side].append({"text": it.get("text", ""), "weight": w})
        if side == "pro":
            pros += w
        else:
            cons += w
    total = pros + cons
    return {"pros": out["pro"], "cons": out["con"], "pro_weight": pros, "con_weight": cons, "lean": "for" if pros > cons else "against" if cons > pros else "neutral", "confidence_pct": round(abs(pros - cons) / total * 100, 1)}


def break_even(fixed_cost: Any, unit_price: Any, unit_cost: Any) -> dict[str, Any]:
    f, p, c = _num(fixed_cost, "fixed_cost"), _num(unit_price, "unit_price"), _num(unit_cost, "unit_cost")
    margin = p - c
    if margin <= 0:
        return {"break_even_units": None, "unit_margin": round(margin, 2), "note": "unit price does not cover unit cost, so there is no break-even point"}
    units = f / margin
    return {"break_even_units": round(units, 2), "break_even_units_rounded_up": math.ceil(units), "unit_margin": round(margin, 2), "break_even_revenue": round(math.ceil(units) * p, 2)}


def loan_schedule(principal: Any, annual_rate_pct: Any, months: Any) -> dict[str, Any]:
    pr, rate = _num(principal, "principal"), _num(annual_rate_pct, "annual_rate_pct") / 100
    if not 0 <= rate <= 10:
        raise ToolInputError("interest must be between 0% and 1000% a year")
    n = int(_num(months, "months"))
    if n <= 0 or n > 600:
        raise ToolInputError("months must be between 1 and 600")
    if pr <= 0:
        raise ToolInputError("principal must be positive")
    r = rate / 12
    pay = pr * r / (1 - (1 + r) ** -n) if r > 0 else pr / n
    bal, total_interest, rows = pr, 0.0, []
    for m in range(1, n + 1):
        interest = bal * r
        principal_part = pay - interest
        bal -= principal_part
        total_interest += interest
        if m <= 3 or m == n or m % 12 == 0:
            rows.append({"month": m, "payment": round(pay, 2), "interest": round(interest, 2), "principal": round(principal_part, 2), "balance": round(max(bal, 0.0), 2)})
    return {"monthly_payment": round(pay, 2), "total_paid": round(pay * n, 2), "total_interest": round(total_interest, 2), "sample_rows": rows}


def rent_vs_buy(monthly_rent: Any, price: Any, deposit: Any, annual_rate_pct: Any, years: Any, annual_costs: Any = 0) -> dict[str, Any]:
    """Rough cash comparison over a horizon. Not financial advice."""
    rent, pr, dep, costs = _num(monthly_rent, "monthly_rent"), _num(price, "price"), _num(deposit, "deposit"), _num(annual_costs, "annual_costs")
    yrs = int(_num(years, "years"))
    if dep > pr:
        raise ToolInputError("deposit cannot exceed the price")
    if yrs <= 0 or yrs > 50:
        raise ToolInputError("years must be between 1 and 50")
    loan = pr - dep
    sched = loan_schedule(loan, annual_rate_pct, yrs * 12) if loan > 0 else {"monthly_payment": 0.0, "total_paid": 0.0}
    total_buy = dep + sched["total_paid"] + costs * yrs
    total_rent = rent * 12 * yrs
    return {
        "monthly_mortgage": sched["monthly_payment"],
        "total_buy_cash": round(total_buy, 2),
        "total_rent_cash": round(total_rent, 2),
        "difference": round(total_buy - total_rent, 2),
        "cheaper_in_cash_terms": "rent" if total_rent < total_buy else "buy",
        "note": "Cash only: ignores property value at the end, investment returns, inflation and tax. A rough first look, not financial advice.",
    }


def savings_goal(target: Any, months: Any, current: Any = 0, annual_rate_pct: Any = 0) -> dict[str, Any]:
    t, cur = _num(target, "target"), _num(current, "current")
    n = int(_num(months, "months"))
    if n <= 0 or n > 600:
        raise ToolInputError("months must be between 1 and 600")
    rate = _num(annual_rate_pct, "annual_rate_pct")
    if not 0 <= rate <= 100:
        raise ToolInputError("interest must be between 0% and 100% a year")
    r = rate / 100 / 12
    future_cur = cur * (1 + r) ** n
    remaining = max(0.0, t - future_cur)
    monthly = remaining * r / ((1 + r) ** n - 1) if r > 0 else remaining / n
    return {"monthly_saving_needed": round(monthly, 2), "weekly_saving_needed": round(monthly * 12 / 52, 2), "already_on_track": remaining == 0, "months": n}
