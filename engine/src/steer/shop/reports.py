"""Sales reporting (day/week/month/year), product intelligence, receipts, labels & product posts for steer.shop."""

from __future__ import annotations

import calendar
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .helpers import _ref_now, fmt_cents, mul_cents_decimal, parse_dt, to_decimal
from .models import (
    ShopCreditPayment,
    ShopCustomer,
    ShopExpense,
    ShopInventoryBatch,
    ShopProduct,
    ShopSale,
    ShopSaleLine,
    ShopSaleReturn,
    ShopStockMovement,
    _dec_str,
)
from .operations import list_batches
from .promos import compute_product_promo_preview, list_promotions


def _margin_bps(profit_cents: int, revenue_cents: int) -> int:
    if revenue_cents <= 0:
        return 0
    return int(((Decimal(profit_cents) * Decimal("10000")) / Decimal(revenue_cents)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _period_bounds(
    period: str,
    *,
    from_date: str | datetime | None = None,
    to_date: str | datetime | None = None,
    now: datetime | None = None,
) -> tuple[datetime, datetime, datetime, datetime, str]:
    ref_now = _ref_now(now)
    p = (period or "day").strip().lower()
    f_dt = parse_dt(from_date, end_of_day=False) if from_date else None
    t_dt = parse_dt(to_date, end_of_day=True) if to_date else None

    if f_dt is not None or t_dt is not None:
        start = f_dt or ref_now.replace(hour=0, minute=0, second=0, microsecond=0)
        end = t_dt or ref_now.replace(hour=23, minute=59, second=59, microsecond=999999)
        if end < start:
            raise ValueError("to_date cannot be earlier than from_date.")
        span = end - start + timedelta(microseconds=1)
        prev_end = start - timedelta(microseconds=1)
        prev_start = prev_end - span + timedelta(microseconds=1)
        return start, end, prev_start, prev_end, "custom"

    if p == "day":
        start = ref_now.replace(hour=0, minute=0, second=0, microsecond=0)
        end = start.replace(hour=23, minute=59, second=59, microsecond=999999)
        prev_start = start - timedelta(days=1)
        prev_end = end - timedelta(days=1)
        return start, end, prev_start, prev_end, "day"

    if p == "week":
        day_start = ref_now.replace(hour=0, minute=0, second=0, microsecond=0)
        start = day_start - timedelta(days=day_start.weekday())
        end = (start + timedelta(days=6)).replace(hour=23, minute=59, second=59, microsecond=999999)
        prev_start = start - timedelta(days=7)
        prev_end = end - timedelta(days=7)
        return start, end, prev_start, prev_end, "week"

    if p == "month":
        start = ref_now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        last_dom = calendar.monthrange(start.year, start.month)[1]
        end = start.replace(day=last_dom, hour=23, minute=59, second=59, microsecond=999999)
        prev_end = start - timedelta(microseconds=1)
        prev_start = prev_end.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return start, end, prev_start, prev_end, "month"

    if p == "year":
        start = ref_now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        end = ref_now.replace(month=12, day=31, hour=23, minute=59, second=59, microsecond=999999)
        prev_start = start.replace(year=start.year - 1)
        prev_end = end.replace(year=end.year - 1)
        return start, end, prev_start, prev_end, "year"

    raise ValueError("period must be one of 'day', 'week', 'month', 'year', or 'custom'.")


def _bucket_key(dt: datetime, mode: str) -> str:
    d = _ref_now(dt)
    if mode == "hour":
        return d.strftime("%Y-%m-%d %H:00")
    if mode == "month":
        return d.strftime("%Y-%m")
    return d.strftime("%Y-%m-%d")


async def _aggregate_period(
    session: AsyncSession,
    user_id: str,
    start: datetime,
    end: datetime,
    *,
    include_series: bool = True,
) -> dict[str, Any]:
    all_sales = list(
        (
            await session.scalars(
                select(ShopSale)
                .where(ShopSale.user_id == user_id, ShopSale.sold_at >= start, ShopSale.sold_at <= end)
                .order_by(ShopSale.sold_at.asc())
            )
        ).all()
    )
    all_returns = list(
        (
            await session.scalars(
                select(ShopSaleReturn).where(
                    ShopSaleReturn.user_id == user_id,
                    ShopSaleReturn.created_at >= start,
                    ShopSaleReturn.created_at <= end,
                )
            )
        ).all()
    )
    all_expenses = list(
        (
            await session.scalars(
                select(ShopExpense).where(
                    ShopExpense.user_id == user_id,
                    ShopExpense.incurred_at >= start,
                    ShopExpense.incurred_at <= end,
                )
            )
        ).all()
    )
    all_payments = list(
        (
            await session.scalars(
                select(ShopCreditPayment).where(
                    ShopCreditPayment.user_id == user_id,
                    ShopCreditPayment.paid_at >= start,
                    ShopCreditPayment.paid_at <= end,
                )
            )
        ).all()
    )

    voided_sales = [s for s in all_sales if s.status == "voided"]
    active_sales = [s for s in all_sales if s.status != "voided"]
    non_void_returns = [r for r in all_returns if r.kind != "void"]

    subtotal_c = sum(s.subtotal_cents for s in active_sales)
    discount_c = sum(s.discount_cents for s in active_sales)
    tax_c = sum(s.tax_cents for s in active_sales)
    gross_sales_c = sum(s.total_cents for s in active_sales)
    refunds_c = sum(r.refund_cents for r in non_void_returns)
    tax_refund_c = sum(r.tax_refund_cents for r in non_void_returns)
    net_revenue_c = gross_sales_c - refunds_c
    net_tax_c = tax_c - tax_refund_c

    cogs_c = sum(s.cost_of_goods_cents for s in active_sales) - sum(r.cogs_reversed_cents for r in non_void_returns)
    gross_profit_c = sum(s.profit_cents for s in active_sales) - sum(r.profit_reversed_cents for r in non_void_returns)

    expenses_c = sum(e.amount_cents for e in all_expenses)
    exp_by_cat: dict[str, int] = {}
    for e in all_expenses:
        cat = (e.category or "other").strip().lower()
        exp_by_cat[cat] = exp_by_cat.get(cat, 0) + e.amount_cents

    net_profit_c = gross_profit_c - expenses_c

    pay_breakdown: dict[str, dict[str, int]] = {}
    for s in active_sales:
        pm = (s.payment_method or "cash").strip().lower()
        bucket = pay_breakdown.setdefault(pm, {"count": 0, "total_cents": 0, "paid_cents": 0, "credit_added_cents": 0})
        bucket["count"] += 1
        bucket["total_cents"] += s.total_cents
        bucket["paid_cents"] += s.amount_paid_cents
        bucket["credit_added_cents"] += s.credit_added_cents

    credit_issued_c = sum(s.credit_added_cents for s in active_sales)
    credit_collected_c = sum(p.amount_cents for p in all_payments)

    series: list[dict[str, Any]] = []
    if include_series:
        span_days = (end - start).total_seconds() / 86400
        mode = "hour" if span_days <= 2.1 else ("month" if span_days > 65 else "day")
        buckets: dict[str, dict[str, Any]] = {}

        def _ensure(key: str) -> dict[str, Any]:
            if key not in buckets:
                buckets[key] = {
                    "bucket": key,
                    "sales_count": 0,
                    "revenue_cents": 0,
                    "refunds_cents": 0,
                    "gross_profit_cents": 0,
                    "expenses_cents": 0,
                    "net_profit_cents": 0,
                }
            return buckets[key]

        for s in active_sales:
            b = _ensure(_bucket_key(s.sold_at, mode))
            b["sales_count"] += 1
            b["revenue_cents"] += s.total_cents
            b["gross_profit_cents"] += s.profit_cents
        for r in non_void_returns:
            b = _ensure(_bucket_key(r.created_at, mode))
            b["refunds_cents"] += r.refund_cents
            b["revenue_cents"] -= r.refund_cents
            b["gross_profit_cents"] -= r.profit_reversed_cents
        for e in all_expenses:
            b = _ensure(_bucket_key(e.incurred_at, mode))
            b["expenses_cents"] += e.amount_cents
        for b in buckets.values():
            b["net_profit_cents"] = b["gross_profit_cents"] - b["expenses_cents"]
        series = [buckets[k] for k in sorted(buckets)]

    return {
        "sales_count": len(active_sales),
        "refunded_count": len(non_void_returns),
        "voided_count": len(voided_sales),
        "subtotal_cents": subtotal_c,
        "discount_cents": discount_c,
        "tax_cents": net_tax_c,
        "gross_sales_cents": gross_sales_c,
        "refunds_cents": refunds_c,
        "revenue_cents": net_revenue_c,
        "cost_of_goods_cents": cogs_c,
        "gross_profit_cents": gross_profit_c,
        "gross_margin_bps": _margin_bps(gross_profit_c, max(0, net_revenue_c - net_tax_c)),
        "expenses_cents": expenses_c,
        "expenses_by_category": exp_by_cat,
        "net_profit_cents": net_profit_c,
        "net_margin_bps": _margin_bps(net_profit_c, max(0, net_revenue_c - net_tax_c)),
        "credit_issued_cents": credit_issued_c,
        "credit_collected_cents": credit_collected_c,
        "payment_breakdown": pay_breakdown,
        "series": series,
    }


async def get_sales_report(
    session: AsyncSession,
    user_id: str,
    *,
    period: str = "day",
    from_date: str | datetime | None = None,
    to_date: str | datetime | None = None,
    compare_previous: bool = True,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Generate daily/weekly/monthly/yearly or custom date-range sales, profit, expense & series report."""
    from . import service as shop_service

    prof = await shop_service.get_or_create_profile(session, user_id)
    start, end, prev_start, prev_end, norm_period = _period_bounds(
        period, from_date=from_date, to_date=to_date, now=now
    )
    current = await _aggregate_period(session, user_id, start, end, include_series=True)

    comparison: dict[str, Any] | None = None
    if compare_previous:
        prev = await _aggregate_period(session, user_id, prev_start, prev_end, include_series=False)
        rev_delta = current["revenue_cents"] - prev["revenue_cents"]
        rev_pct = (
            float(((Decimal(rev_delta) * Decimal("100")) / Decimal(prev["revenue_cents"])).quantize(Decimal("0.01")))
            if prev["revenue_cents"] > 0
            else None
        )
        comparison = {
            "range_start": prev_start.isoformat(),
            "range_end": prev_end.isoformat(),
            "sales_count": prev["sales_count"],
            "revenue_cents": prev["revenue_cents"],
            "gross_profit_cents": prev["gross_profit_cents"],
            "expenses_cents": prev["expenses_cents"],
            "net_profit_cents": prev["net_profit_cents"],
            "revenue_delta_cents": rev_delta,
            "revenue_delta_pct": rev_pct,
            "net_profit_delta_cents": current["net_profit_cents"] - prev["net_profit_cents"],
            "sales_count_delta": current["sales_count"] - prev["sales_count"],
        }

    return {
        "period": norm_period,
        "currency": prof.currency,
        "shop_name": prof.shop_name,
        "range_start": start.isoformat(),
        "range_end": end.isoformat(),
        **current,
        "previous_period": comparison,
    }


async def list_sales(
    session: AsyncSession,
    user_id: str,
    *,
    from_date: str | datetime | None = None,
    to_date: str | datetime | None = None,
    customer_id: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    q: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    stmt = select(ShopSale).where(ShopSale.user_id == user_id)
    if from_date:
        stmt = stmt.where(ShopSale.sold_at >= parse_dt(from_date, end_of_day=False))
    if to_date:
        stmt = stmt.where(ShopSale.sold_at <= parse_dt(to_date, end_of_day=True))
    if customer_id:
        stmt = stmt.where(ShopSale.customer_id == customer_id.strip())
    if status:
        stmt = stmt.where(ShopSale.status == status.strip().lower())
    if payment_method:
        stmt = stmt.where(ShopSale.payment_method == payment_method.strip().lower())
    rows = list((await session.scalars(stmt.order_by(ShopSale.sold_at.desc()))).all())
    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            s
            for s in rows
            if needle in s.sale_number.lower()
            or needle in (s.notes or "").lower()
            or needle in (s.cashier_name or "").lower()
        ]
    total_count = len(rows)
    sliced = rows[max(0, offset) : max(0, offset) + max(1, min(limit, 500))]
    return {
        "total_count": total_count,
        "count": len(sliced),
        "offset": max(0, offset),
        "sales": [s.to_dict() for s in sliced],
    }


async def get_sale_detail(session: AsyncSession, user_id: str, sale_id: str) -> dict[str, Any]:
    sale = await session.get(ShopSale, sale_id)
    if sale is None or sale.user_id != user_id:
        sale = await session.scalar(
            select(ShopSale).where(ShopSale.user_id == user_id, ShopSale.sale_number == sale_id.strip().upper())
        )
    if sale is None or sale.user_id != user_id:
        raise ValueError(f"Sale '{sale_id}' not found.")

    cust = await session.get(ShopCustomer, sale.customer_id) if sale.customer_id else None
    returns = list(
        (
            await session.scalars(
                select(ShopSaleReturn)
                .where(ShopSaleReturn.user_id == user_id, ShopSaleReturn.sale_id == sale.id)
                .order_by(ShopSaleReturn.created_at.asc())
            )
        ).all()
    )
    return {
        "sale": sale.to_dict(),
        "customer": cust.to_dict() if cust and cust.user_id == user_id else None,
        "returns": [r.to_dict() for r in returns],
        "balance_due_cents": max(0, sale.total_cents - sale.amount_paid_cents - sale.refunded_cents),
    }


async def list_stock_movements(
    session: AsyncSession,
    user_id: str,
    *,
    product_id: str | None = None,
    movement_type: str | None = None,
    from_date: str | datetime | None = None,
    to_date: str | datetime | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    q = select(ShopStockMovement).where(ShopStockMovement.user_id == user_id)
    if product_id:
        q = q.where(ShopStockMovement.product_id == product_id.strip())
    if movement_type:
        q = q.where(ShopStockMovement.movement_type == movement_type.strip().lower())
    if from_date:
        q = q.where(ShopStockMovement.created_at >= parse_dt(from_date, end_of_day=False))
    if to_date:
        q = q.where(ShopStockMovement.created_at <= parse_dt(to_date, end_of_day=True))
    rows = list((await session.scalars(q.order_by(ShopStockMovement.created_at.desc()).limit(max(1, min(limit, 500))))).all())
    prods = {p.id: p for p in (await session.scalars(select(ShopProduct).where(ShopProduct.user_id == user_id))).all()}
    return [
        {
            **m.to_dict(),
            "product_name": prods[m.product_id].name if m.product_id in prods else None,
            "sku": prods[m.product_id].sku if m.product_id in prods else None,
        }
        for m in rows
    ]


async def list_expenses(
    session: AsyncSession,
    user_id: str,
    *,
    category: str | None = None,
    from_date: str | datetime | None = None,
    to_date: str | datetime | None = None,
    limit: int = 100,
) -> dict[str, Any]:
    q = select(ShopExpense).where(ShopExpense.user_id == user_id)
    if category:
        q = q.where(ShopExpense.category == category.strip().lower())
    if from_date:
        q = q.where(ShopExpense.incurred_at >= parse_dt(from_date, end_of_day=False))
    if to_date:
        q = q.where(ShopExpense.incurred_at <= parse_dt(to_date, end_of_day=True))
    rows = list((await session.scalars(q.order_by(ShopExpense.incurred_at.desc()).limit(max(1, min(limit, 500))))).all())
    return {
        "count": len(rows),
        "total_cents": sum(r.amount_cents for r in rows),
        "expenses": [r.to_dict() for r in rows],
    }


async def get_inventory_report(
    session: AsyncSession,
    user_id: str,
    *,
    from_date: str | datetime | None = None,
    to_date: str | datetime | None = None,
    dead_stock_days: int = 30,
    expiry_days: int = 30,
    top_limit: int = 10,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Top sellers, slow/dead stock, category margins, inventory valuation & batch expiry summary."""
    from . import service as shop_service

    ref_now = _ref_now(now)
    prof = await shop_service.get_or_create_profile(session, user_id)
    start = parse_dt(from_date, end_of_day=False) if from_date else (ref_now - timedelta(days=30))
    end = parse_dt(to_date, end_of_day=True) if to_date else ref_now

    products = await shop_service.list_products(session, user_id, active_only=True)
    prod_map = {p.id: p for p in products}

    total_cost_val = 0
    total_retail_val = 0
    in_stock_cnt = 0
    low_stock_cnt = 0
    out_of_stock_cnt = 0
    for p in products:
        qty = to_decimal(p.stock_qty, allow_zero=True)
        rlvl = to_decimal(p.reorder_level, allow_zero=True)
        if qty > Decimal("0"):
            in_stock_cnt += 1
            total_cost_val += mul_cents_decimal(p.cost_cents, qty)
            total_retail_val += mul_cents_decimal(p.unit_price_cents, qty)
        else:
            out_of_stock_cnt += 1
        if qty <= rlvl:
            low_stock_cnt += 1

    active_sales = {
        s.id: s
        for s in (
            await session.scalars(
                select(ShopSale).where(
                    ShopSale.user_id == user_id,
                    ShopSale.status != "voided",
                    ShopSale.sold_at >= start,
                    ShopSale.sold_at <= end,
                )
            )
        ).all()
    }
    sold_by_pid: dict[str, dict[str, Any]] = {}
    sold_by_cat: dict[str, dict[str, Any]] = {}

    if active_sales:
        lines = list(
            (
                await session.scalars(
                    select(ShopSaleLine).where(
                        ShopSaleLine.user_id == user_id,
                        ShopSaleLine.sale_id.in_(list(active_sales.keys())),
                    )
                )
            ).all()
        )
        for ln in lines:
            pid = ln.product_id or ln.name
            prod = prod_map.get(ln.product_id) if ln.product_id else None
            cat = prod.category if prod else "general"
            item = sold_by_pid.setdefault(
                pid,
                {
                    "product_id": ln.product_id,
                    "name": ln.name,
                    "sku": ln.sku,
                    "category": cat,
                    "qty_sold": Decimal("0"),
                    "revenue_cents": 0,
                    "cogs_cents": 0,
                    "profit_cents": 0,
                },
            )
            qty_units = to_decimal(ln.quantity, allow_zero=True) * Decimal(str(ln.pack_size_used or 1))
            cogs = mul_cents_decimal(ln.unit_cost_cents, qty_units)
            item["qty_sold"] += qty_units
            item["revenue_cents"] += ln.line_total_cents
            item["cogs_cents"] += cogs
            item["profit_cents"] += ln.profit_cents

            cb = sold_by_cat.setdefault(cat, {"category": cat, "revenue_cents": 0, "cogs_cents": 0, "profit_cents": 0, "units_sold": Decimal("0")})
            cb["revenue_cents"] += ln.line_total_cents
            cb["cogs_cents"] += cogs
            cb["profit_cents"] += ln.profit_cents
            cb["units_sold"] += qty_units

    top_sellers = sorted(sold_by_pid.values(), key=lambda x: (-x["revenue_cents"], -x["qty_sold"]))[: max(1, top_limit)]
    top_sellers_out = [
        {
            **t,
            "qty_sold": _dec_str(t["qty_sold"]),
            "margin_bps": _margin_bps(t["profit_cents"], t["revenue_cents"]),
        }
        for t in top_sellers
    ]

    dead_cutoff = ref_now - timedelta(days=max(1, dead_stock_days))
    recent_sales_ids = {
        s.id
        for s in (
            await session.scalars(
                select(ShopSale).where(
                    ShopSale.user_id == user_id,
                    ShopSale.status != "voided",
                    ShopSale.sold_at >= dead_cutoff,
                )
            )
        ).all()
    }
    recently_sold_pids: set[str] = set()
    if recent_sales_ids:
        recent_lines = list(
            (
                await session.scalars(
                    select(ShopSaleLine.product_id).where(
                        ShopSaleLine.user_id == user_id,
                        ShopSaleLine.sale_id.in_(list(recent_sales_ids)),
                        ShopSaleLine.product_id.is_not(None),
                    )
                )
            ).all()
        )
        recently_sold_pids = {pid for pid in recent_lines if pid}

    dead_stock: list[dict[str, Any]] = []
    for p in products:
        qty = to_decimal(p.stock_qty, allow_zero=True)
        if qty > Decimal("0") and p.id not in recently_sold_pids:
            dead_stock.append(
                {
                    "product_id": p.id,
                    "name": p.name,
                    "sku": p.sku,
                    "category": p.category,
                    "stock_qty": _dec_str(qty),
                    "stock_value_cost_cents": mul_cents_decimal(p.cost_cents, qty),
                    "stock_value_retail_cents": mul_cents_decimal(p.unit_price_cents, qty),
                }
            )
    dead_stock.sort(key=lambda x: -x["stock_value_cost_cents"])

    cat_margins = [
        {
            "category": c["category"],
            "units_sold": _dec_str(c["units_sold"]),
            "revenue_cents": c["revenue_cents"],
            "cogs_cents": c["cogs_cents"],
            "profit_cents": c["profit_cents"],
            "margin_bps": _margin_bps(c["profit_cents"], c["revenue_cents"]),
        }
        for c in sorted(sold_by_cat.values(), key=lambda x: -x["revenue_cents"])
    ]

    batches_soon = await list_batches(
        session, user_id, expiring_within_days=max(1, expiry_days), include_expired=True, open_only=True, now=ref_now
    )
    expired_batches = [b for b in batches_soon if b["is_expired"]]
    expiring_soon = [b for b in batches_soon if not b["is_expired"]]

    return {
        "currency": prof.currency,
        "window_start": start.isoformat(),
        "window_end": end.isoformat(),
        "dead_stock_days": dead_stock_days,
        "inventory_valuation": {
            "product_count": len(products),
            "in_stock_count": in_stock_cnt,
            "low_stock_count": low_stock_cnt,
            "out_of_stock_count": out_of_stock_cnt,
            "total_cost_value_cents": total_cost_val,
            "total_retail_value_cents": total_retail_val,
            "potential_gross_profit_cents": total_retail_val - total_cost_val,
        },
        "top_sellers": top_sellers_out,
        "dead_stock_count": len(dead_stock),
        "dead_stock": dead_stock[:25],
        "margin_by_category": cat_margins,
        "batch_summary": {
            "expiring_soon_count": len(expiring_soon),
            "expired_count": len(expired_batches),
            "expiring_soon": expiring_soon[:20],
            "expired": expired_batches[:20],
        },
    }


async def render_sale_receipt(
    session: AsyncSession,
    user_id: str,
    sale_id: str,
    *,
    width: int = 42,
    save_template_doc: bool = False,
) -> dict[str, Any]:
    """Build thermal-formatted plain text & Markdown digital receipt for a sale."""
    from . import service as shop_service

    prof = await shop_service.get_or_create_profile(session, user_id)
    detail = await get_sale_detail(session, user_id, sale_id)
    s = detail["sale"]
    cur = prof.currency
    w = max(28, min(int(width), 80))

    lines_txt: list[str] = [
        prof.shop_name.center(w),
    ]
    if prof.address:
        lines_txt.append(prof.address.center(w))
    if prof.support_phone:
        lines_txt.append(f"Tel: {prof.support_phone}".center(w))
    lines_txt.append("=" * w)
    lines_txt.append(f"Receipt: {s['sale_number']}")
    lines_txt.append(f"Date:    {(s['sold_at'] or '')[:19].replace('T', ' ')}")
    if s.get("cashier_name"):
        lines_txt.append(f"Cashier: {s['cashier_name']}")
    if detail["customer"]:
        lines_txt.append(f"Customer:{detail['customer']['name']}")
    lines_txt.append("-" * w)

    md_rows: list[str] = [
        f"# Receipt {s['sale_number']}",
        f"**Shop:** {prof.shop_name}" + (f" · {prof.address}" if prof.address else ""),
        f"**Date:** {(s['sold_at'] or '')[:19].replace('T', ' ')} · **Status:** {s['status']}",
        "",
        "| Item | Qty | Price | Total |",
        "|---|---:|---:|---:|",
    ]
    for ln in s["lines"]:
        label = ln["name"] + (f" ({ln['variant_name']})" if ln.get("variant_name") else "")
        qty_u = f"{ln['qty']} {ln.get('unit') or ''}".strip()
        p_str = fmt_cents(ln["unit_price_cents"], cur)
        t_str = fmt_cents(ln["line_total_cents"], cur)
        lines_txt.append(label[:w])
        lines_txt.append(f"  {qty_u} x {p_str}".ljust(w - len(t_str) - 1) + " " + t_str)
        if ln.get("line_discount_cents"):
            lines_txt.append(f"  Line disc: -{fmt_cents(ln['line_discount_cents'], cur)}")
        md_rows.append(f"| {label} | {qty_u} | {p_str} | {t_str} |")

    lines_txt.append("-" * w)
    for lbl, val in (
        ("Subtotal", fmt_cents(s["subtotal_cents"], cur)),
        ("Discount", f"-{fmt_cents(s['discount_cents'], cur)}" if s["discount_cents"] else None),
        ("Tax", fmt_cents(s["tax_cents"], cur) if s["tax_cents"] else None),
        ("TOTAL", fmt_cents(s["total_cents"], cur)),
        (f"Paid ({s['payment_method']})", fmt_cents(s["amount_paid_cents"], cur)),
        ("Balance Due", fmt_cents(detail["balance_due_cents"], cur) if detail["balance_due_cents"] else None),
        ("Refunded", fmt_cents(s["refunded_cents"], cur) if s["refunded_cents"] else None),
    ):
        if val is None:
            continue
        pad = max(1, w - len(lbl) - len(val))
        lines_txt.append(f"{lbl}{' ' * pad}{val}")
    for ap in s.get("applied_promotions") or []:
        code_tag = f" [{ap['promo_code']}]" if ap.get("promo_code") else ""
        lines_txt.append(f"Promo: {ap.get('title')}{code_tag} (-{fmt_cents(int(ap.get('discount_cents') or 0), cur)})")
    lines_txt.append("=" * w)
    lines_txt.append("Thank you for shopping with us!".center(w))

    md_rows.extend(
        [
            "",
            f"**Subtotal:** {fmt_cents(s['subtotal_cents'], cur)}",
            f"**Discount:** -{fmt_cents(s['discount_cents'], cur)}" if s["discount_cents"] else "",
            f"**Tax:** {fmt_cents(s['tax_cents'], cur)}" if s["tax_cents"] else "",
            f"**Total:** {fmt_cents(s['total_cents'], cur)}",
            f"**Paid ({s['payment_method']}):** {fmt_cents(s['amount_paid_cents'], cur)}",
            f"**Balance due:** {fmt_cents(detail['balance_due_cents'], cur)}" if detail["balance_due_cents"] else "",
        ]
    )
    text_receipt = "\n".join(lines_txt)
    markdown_receipt = "\n".join(row for row in md_rows if row is not None).strip()

    document_id: str | None = None
    if save_template_doc:
        try:
            from steer.templates.models import GeneratedDocument

            doc = GeneratedDocument(
                user_id=user_id,
                template_id="shop_receipt",
                title=f"Receipt {s['sale_number']}",
                body=markdown_receipt,
                values={"sale_id": s["id"], "sale_number": s["sale_number"], "total_cents": s["total_cents"]},
            )
            session.add(doc)
            await session.flush()
            document_id = doc.id
        except Exception:  # noqa: BLE001 - optional template storage
            pass

    return {
        **detail,
        "currency": cur,
        "text_receipt": text_receipt,
        "markdown_receipt": markdown_receipt,
        "document_id": document_id,
    }


async def generate_price_labels(
    session: AsyncSession,
    user_id: str,
    *,
    product_ids: list[str] | None = None,
    category: str | None = None,
    include_promos: bool = True,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Generate printable shelf barcode/price tag data + plain text & Markdown sheets."""
    from . import service as shop_service

    ref_now = _ref_now(now)
    prof = await shop_service.get_or_create_profile(session, user_id)
    if product_ids:
        products = [p for pid in product_ids if (p := await session.get(ShopProduct, pid)) and p.user_id == user_id and p.active]
    else:
        products = await shop_service.list_products(session, user_id, category=category, active_only=True)

    promos = await list_promotions(session, user_id, active_only=True, include_expired=False, now=ref_now) if include_promos else []
    labels: list[dict[str, Any]] = []
    txt_blocks: list[str] = []
    md_rows = [f"# {prof.shop_name} — Shelf Price Labels", ""]

    for p in products:
        promo_info = compute_product_promo_preview(p, promos, now=ref_now) if promos else None
        effective_c = promo_info["promo_price_cents"] if promo_info else p.unit_price_cents
        price_str = fmt_cents(effective_c, prof.currency)
        was_str = fmt_cents(p.unit_price_cents, prof.currency) if (promo_info and effective_c < p.unit_price_cents) else None
        pack_label = f"1 {p.pack_unit} = {_dec_str(p.pack_size)} {p.unit} ({fmt_cents(p.pack_price_cents or mul_cents_decimal(p.unit_price_cents, p.pack_size), prof.currency)})" if p.pack_unit else None
        code_line = " · ".join(x for x in (f"SKU:{p.sku}" if p.sku else None, f"BAR:{p.barcode}" if p.barcode else None) if x)
        badge = promo_info.get("badge") or promo_info.get("title") if promo_info else None

        labels.append(
            {
                "product_id": p.id,
                "name": p.name,
                "sku": p.sku,
                "barcode": p.barcode,
                "unit": p.unit,
                "unit_price_cents": p.unit_price_cents,
                "effective_price_cents": effective_c,
                "formatted_price": f"{price_str}/{p.unit}",
                "was_price": was_str,
                "promo_badge": badge,
                "pack_label": pack_label,
            }
        )
        block = [
            f"[ {p.name} ]",
            f"  {price_str} / {p.unit}" + (f"  (WAS {was_str} · {badge})" if was_str else (f"  ({badge})" if badge else "")),
        ]
        if pack_label:
            block.append(f"  {pack_label}")
        if code_line:
            block.append(f"  {code_line}")
        txt_blocks.append("\n".join(block))
        md_rows.append(f"- **{p.name}** — **{price_str}** / {p.unit}" + (f" ~~{was_str}~~ _{badge}_" if was_str else "") + (f" (`{code_line}`)" if code_line else ""))

    return {
        "shop_name": prof.shop_name,
        "currency": prof.currency,
        "count": len(labels),
        "labels": labels,
        "text_labels": "\n\n".join(txt_blocks),
        "markdown_sheet": "\n".join(md_rows),
    }


async def generate_product_post(
    session: AsyncSession,
    user_id: str,
    product_id: str,
    *,
    platform: str = "whatsapp",
    tone: str = "friendly",
    include_price: bool = True,
    save_to_content: bool = False,
    gateway: Any = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Build ready-to-share promotional post caption and structured poster card for a product."""
    from . import service as shop_service

    ref_now = _ref_now(now)
    prof = await shop_service.get_or_create_profile(session, user_id)
    prod = await session.get(ShopProduct, product_id)
    if prod is None or prod.user_id != user_id or not prod.active:
        raise ValueError(f"Product '{product_id}' not found.")

    promos = await list_promotions(session, user_id, active_only=True, include_expired=False, now=ref_now)
    promo_info = compute_product_promo_preview(prod, promos, now=ref_now)
    eff_c = promo_info["promo_price_cents"] if promo_info else prod.unit_price_cents
    price_str = fmt_cents(eff_c, prof.currency)
    was_str = fmt_cents(prod.unit_price_cents, prof.currency) if (promo_info and eff_c < prod.unit_price_cents) else None
    in_stock = to_decimal(prod.stock_qty, allow_zero=True) > Decimal("0")
    stock_badge = "In Stock — Ready Now" if in_stock else "Backorder / Pre-order"

    plat = (platform or "whatsapp").strip().lower()
    cta_contact = prof.support_phone or prof.support_email or prof.shop_name
    bullets: list[str] = []
    if prod.description:
        bullets.append(prod.description.strip())
    if prod.pack_unit:
        pack_p = prod.pack_price_cents or mul_cents_decimal(prod.unit_price_cents, prod.pack_size)
        bullets.append(f"Bulk {prod.pack_unit} ({_dec_str(prod.pack_size)} {prod.unit}): {fmt_cents(pack_p, prof.currency)}")
    if prod.variants:
        v_names = ", ".join(str(v.get("name")) for v in prod.variants[:5] if v.get("name"))
        if v_names:
            bullets.append(f"Options: {v_names}")

    hashtags = [f"#{prod.category.replace(' ', '')}", f"#{prof.shop_name.replace(' ', '')}", "#ShopLocal"]
    headline = f"{promo_info['title']}: {prod.name}" if promo_info else f"{prod.name} at {prof.shop_name}"

    lines: list[str] = [headline]
    if include_price:
        price_line = f"Price: {price_str} / {prod.unit}" + (f" (Was {was_str})" if was_str else "")
        lines.append(price_line)
    lines.append(f"Status: {stock_badge}")
    for b in bullets:
        lines.append(f"• {b}")
    lines.append(f"Order or inquire via {cta_contact}.")
    if plat in ("instagram", "facebook", "x"):
        lines.append(" ".join(hashtags))
    caption = "\n".join(lines)

    if gateway is not None:
        try:
            res = await gateway.complete(
                [
                    {"role": "system", "content": f"Write a concise {tone} {plat} product post using ONLY facts supplied. Do not invent prices or features."},
                    {"role": "user", "content": caption},
                ],
                user_id=user_id,
            )
            txt = (getattr(res, "content", None) or "").strip()
            if txt:
                caption = txt
        except Exception:  # noqa: BLE001
            pass

    content_item_id: str | None = None
    if save_to_content:
        try:
            from steer.content.models import ContentItem

            ci = ContentItem(
                user_id=user_id,
                kind="product",
                platform=plat,
                title=headline[:160],
                body=caption,
                hashtags=hashtags,
                status="draft",
            )
            session.add(ci)
            await session.flush()
            content_item_id = ci.id
        except Exception:  # noqa: BLE001
            pass

    return {
        "product_id": prod.id,
        "platform": plat,
        "headline": headline,
        "caption": caption,
        "hashtags": hashtags,
        "poster_card": {
            "shop_name": prof.shop_name,
            "product_name": prod.name,
            "category": prod.category,
            "price_cents": eff_c if include_price else None,
            "original_price_cents": prod.unit_price_cents if include_price else None,
            "formatted_price": price_str if include_price else None,
            "promo_badge": promo_info.get("badge") or promo_info.get("title") if promo_info else None,
            "stock_badge": stock_badge,
            "image_document_id": prod.image_document_id,
            "image_url": prod.image_url,
            "bullets": bullets,
            "cta": f"Order via {cta_contact}",
        },
        "content_item_id": content_item_id,
    }
