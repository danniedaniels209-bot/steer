"""Sale refunds, exchanges, and voids for steer.shop with exact stock, batch, credit, and shift reconciliation."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from .helpers import (
    ShopConflictError,
    _new_code,
    _ref_now,
    adjust_variant_stock,
    mul_cents_decimal,
    to_decimal,
)
from .models import (
    ShopCustomer,
    ShopProduct,
    ShopSale,
    ShopSaleReturn,
    ShopShift,
    _dec_str,
)
from .operations import restore_batches_consumption


def _round_frac(total_int: int, numerator: Decimal, denominator: Decimal) -> int:
    if total_int == 0 or denominator <= Decimal("0"):
        return 0
    return int(((Decimal(int(total_int)) * numerator) / denominator).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


async def list_returns(
    session: AsyncSession,
    user_id: str,
    *,
    sale_id: str | None = None,
    limit: int = 100,
) -> list[ShopSaleReturn]:
    q = select(ShopSaleReturn).where(ShopSaleReturn.user_id == user_id)
    if sale_id:
        q = q.where(ShopSaleReturn.sale_id == sale_id)
    q = q.order_by(ShopSaleReturn.created_at.desc()).limit(max(1, min(limit, 500)))
    return list((await session.scalars(q)).all())


async def _load_return_slots(
    session: AsyncSession,
    user_id: str,
    sale: ShopSale,
) -> tuple[list[dict[str, Any]], list[ShopSaleReturn]]:
    prior = await list_returns(session, user_id, sale_id=sale.id, limit=500)
    slots: list[dict[str, Any]] = []
    for idx, ln in enumerate(sale.lines or []):
        orig_q = to_decimal(ln.get("qty") or "0", allow_zero=True)
        line_rev = int(ln.get("line_total_cents") or 0)
        pack_sz = Decimal(str(ln.get("pack_size_used") or "1"))
        orig_cogs = int(
            ln.get("line_cogs_cents")
            if ln.get("line_cogs_cents") is not None
            else mul_cents_decimal(int(ln.get("unit_cost_cents") or 0), orig_q * pack_sz)
        )
        slots.append(
            {
                "slot_id": str(ln.get("line_id") or f"idx-{idx}"),
                "line_id": ln.get("line_id"),
                "key": (str(ln.get("product_id") or ""), str(ln.get("variant_id") or "")),
                "ln": ln,
                "orig_q": orig_q,
                "rem_q": orig_q,
                "line_rev": line_rev,
                "rem_rev": line_rev,
                "orig_cogs": orig_cogs,
                "rem_cogs": orig_cogs,
            }
        )

    for r in prior:
        for it in r.items or []:
            it_q = to_decimal(it.get("qty") or "0", allow_zero=True)
            if it_q <= Decimal("0"):
                continue
            it_rev = max(0, int(it.get("line_refund_cents") or 0))
            it_cogs = max(0, int(it.get("cogs_reversed_cents") or 0))
            it_lid = str(it.get("line_id") or "").strip()
            if it_lid:
                exact = [s for s in slots if s.get("line_id") == it_lid]
                if exact:
                    slot = exact[0]
                    take = min(slot["rem_q"], it_q)
                    slot["rem_q"] -= take
                    slot["rem_rev"] = max(0, slot["rem_rev"] - min(slot["rem_rev"], it_rev))
                    slot["rem_cogs"] = max(0, slot["rem_cogs"] - min(slot["rem_cogs"], it_cogs))
                    continue

            key = (str(it.get("product_id") or ""), str(it.get("variant_id") or ""))
            rem_q = it_q
            rem_rev = it_rev
            rem_cogs = it_cogs
            matching = [s for s in slots if s["key"] == key and s["rem_q"] > Decimal("0")]
            for idx_m, slot in enumerate(matching):
                if rem_q <= Decimal("0"):
                    break
                take = min(slot["rem_q"], rem_q)
                is_last_chunk = take == rem_q or idx_m == len(matching) - 1
                part_rev = min(slot["rem_rev"], rem_rev if is_last_chunk else _round_frac(it_rev, take, it_q))
                part_cogs = min(slot["rem_cogs"], rem_cogs if is_last_chunk else _round_frac(it_cogs, take, it_q))
                slot["rem_q"] -= take
                slot["rem_rev"] -= part_rev
                slot["rem_cogs"] -= part_cogs
                rem_q -= take
                rem_rev = max(0, rem_rev - part_rev)
                rem_cogs = max(0, rem_cogs - part_cogs)

    return slots, prior


async def refund_sale(
    session: AsyncSession,
    user_id: str,
    sale_id: str,
    *,
    items: list[dict[str, Any]] | None = None,
    restock: bool = True,
    refund_method: str | None = None,
    reason: str | None = None,
    exchange_items: list[dict[str, Any]] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Process a full/partial refund (or exchange), restocking inventory and updating credit & open shift."""
    sale = await session.scalar(
        select(ShopSale).where(ShopSale.id == sale_id, ShopSale.user_id == user_id).with_for_update()
    )
    if sale is None:
        raise ValueError(f"Sale '{sale_id}' not found.")
    if sale.status == "voided":
        raise ValueError(f"Sale '{sale.sale_number}' is already voided.")
    if sale.status == "refunded":
        raise ValueError(f"Sale '{sale.sale_number}' has already been fully refunded.")

    prev_status = sale.status
    prev_refunded = sale.refunded_cents
    ref_now = _ref_now(now)
    slots, prior_returns = await _load_return_slots(session, user_id, sale)

    orig_lines = list(sale.lines or [])
    if not orig_lines:
        raise ValueError("Sale has no line items to refund.")

    selected: list[tuple[dict[str, Any], Decimal, int, int]] = []
    if items is None:
        for slot in slots:
            rem_q = slot["rem_q"]
            if rem_q > Decimal("0"):
                selected.append((slot["ln"], rem_q, slot["rem_rev"], slot["rem_cogs"]))
                slot["rem_q"] = Decimal("0")
                slot["rem_rev"] = 0
                slot["rem_cogs"] = 0
        if not selected:
            raise ValueError("No returnable quantity remains on this sale.")
    else:
        if not items:
            raise ValueError("Provide at least one item to refund.")
        for raw in items:
            req_line_id = str(raw.get("line_id") or "").strip()
            pid = str(raw.get("product_id") or "")
            vid = str(raw.get("variant_id") or "")
            if req_line_id:
                matching = [s for s in slots if s.get("line_id") == req_line_id]
                if not matching:
                    raise ValueError(f"Line '{req_line_id}' was not part of sale '{sale.sale_number}'.")
            else:
                key = (pid, vid)
                matching = [s for s in slots if s["key"] == key]
                if not matching and not vid:
                    pid_matches = [s for s in slots if s["key"][0] == pid and s["rem_q"] > Decimal("0")]
                    distinct_vids = {s["key"][1] for s in pid_matches}
                    if len(distinct_vids) == 1:
                        key = (pid, next(iter(distinct_vids)))
                        matching = [s for s in slots if s["key"] == key]
                if not matching:
                    raise ValueError(f"Product '{pid}' was not part of sale '{sale.sale_number}'.")

            total_rem = sum((s["rem_q"] for s in matching), Decimal("0"))
            line_label = str(matching[0]["ln"].get("name") or pid or req_line_id)
            if "qty" in raw or "quantity" in raw:
                req_q = to_decimal(raw.get("qty", raw.get("quantity")), allow_zero=False, field_name="refund qty")
            else:
                req_q = total_rem
                if req_q <= Decimal("0"):
                    raise ValueError(f"Cannot return '{line_label}': only 0 returnable.")
            if req_q > total_rem:
                raise ValueError(f"Cannot return {_dec_str(req_q)} of '{line_label}': only {_dec_str(total_rem)} returnable.")

            need = req_q
            for slot in matching:
                if need <= Decimal("0"):
                    break
                rem_q = slot["rem_q"]
                if rem_q <= Decimal("0"):
                    continue
                take = min(rem_q, need)
                if take == rem_q:
                    part_rev = slot["rem_rev"]
                    part_cogs = slot["rem_cogs"]
                else:
                    part_rev = min(slot["rem_rev"], _round_frac(slot["line_rev"], take, slot["orig_q"]))
                    part_cogs = min(slot["rem_cogs"], _round_frac(slot["orig_cogs"], take, slot["orig_q"]))
                slot["rem_q"] -= take
                slot["rem_rev"] -= part_rev
                slot["rem_cogs"] -= part_cogs
                selected.append((slot["ln"], take, part_rev, part_cogs))
                need -= take

    is_full_remainder = all(slot["rem_q"] == Decimal("0") for slot in slots)
    ret_code = _new_code("RET")

    from . import service as shop_service

    ret_items_payload: list[dict[str, Any]] = []
    sum_line_rev = 0
    sum_cogs = 0

    for ln, ret_q, part_rev, part_cogs in selected:
        pack_sz = Decimal(str(ln.get("pack_size_used") or "1"))
        sum_line_rev += part_rev
        sum_cogs += part_cogs

        pid = ln.get("product_id")
        vid = ln.get("variant_id")
        if restock and pid:
            stock_add = ret_q * pack_sz
            prod, _mv = await shop_service.record_stock_movement(
                session,
                user_id,
                pid,
                "return",
                stock_add,
                reference_type="sale_return",
                reference_id=ret_code,
                notes=f"Return {ret_code} ({sale.sale_number})",
            )
            if vid:
                adjust_variant_stock(prod, vid, stock_add)
            if ln.get("batches_consumed"):
                await restore_batches_consumption(session, user_id, list(ln["batches_consumed"]), stock_add, now=ref_now)

        ret_item: dict[str, Any] = {
            "product_id": pid,
            "variant_id": vid,
            "name": ln.get("name"),
            "qty": _dec_str(ret_q),
            "line_refund_cents": part_rev,
            "cogs_reversed_cents": part_cogs,
        }
        if ln.get("line_id"):
            ret_item["line_id"] = ln.get("line_id")
        ret_items_payload.append(ret_item)

    prior_refund_total = sum(r.refund_cents for r in prior_returns)
    prior_tax_refund = sum(r.tax_refund_cents for r in prior_returns)
    prior_cogs_rev = sum(r.cogs_reversed_cents for r in prior_returns)
    prior_profit_rev = sum(r.profit_reversed_cents for r in prior_returns)
    rem_refund_cap = max(0, sale.total_cents - prior_refund_total)
    rem_tax_cap = max(0, sale.tax_cents - prior_tax_refund)
    rem_cogs_cap = max(0, sale.cost_of_goods_cents - prior_cogs_rev)

    if is_full_remainder:
        refund_total = rem_refund_cap
        tax_rev = rem_tax_cap
        cogs_rev = rem_cogs_cap
        profit_rev = sale.profit_cents - prior_profit_rev
    else:
        sub = max(1, sale.subtotal_cents)
        order_disc_rev = _round_frac(sale.discount_cents, Decimal(sum_line_rev), Decimal(sub))
        net_after_disc = max(0, sum_line_rev - order_disc_rev)
        tax_rev = min(
            rem_tax_cap,
            _round_frac(sale.tax_cents, Decimal(net_after_disc), Decimal(max(1, sale.subtotal_cents - sale.discount_cents))),
        )
        refund_total = min(rem_refund_cap, net_after_disc + tax_rev)
        cogs_rev = min(rem_cogs_cap, sum_cogs)
        profit_rev = net_after_disc - cogs_rev

    new_refunded = min(sale.total_cents, prev_refunded + refund_total)
    new_status = "refunded" if is_full_remainder else "partially_refunded"
    sale_upd = await session.execute(
        update(ShopSale)
        .where(
            ShopSale.id == sale.id,
            ShopSale.user_id == user_id,
            ShopSale.status == prev_status,
            ShopSale.refunded_cents == prev_refunded,
        )
        .values(refunded_cents=new_refunded, status=new_status, updated_at=ref_now)
        .execution_options(synchronize_session=False)
    )
    if (sale_upd.rowcount or 0) != 1:
        raise ShopConflictError(f"Concurrent refund/void detected on sale '{sale.sale_number}'; please retry.")
    await session.refresh(sale)

    credit_reduced = 0
    if sale.customer_id and refund_total > 0:
        cust = await session.scalar(
            select(ShopCustomer)
            .where(ShopCustomer.id == sale.customer_id, ShopCustomer.user_id == user_id)
            .with_for_update()
        )
        if cust is not None and cust.credit_balance_cents > 0:
            prior_cred_red = sum(r.credit_reduced_cents for r in prior_returns)
            rem_sale_credit = max(0, sale.credit_added_cents - prior_cred_red)
            prev_bal = cust.credit_balance_cents
            credit_reduced = min(prev_bal, rem_sale_credit, refund_total)
            if credit_reduced > 0:
                cred_upd = await session.execute(
                    update(ShopCustomer)
                    .where(
                        ShopCustomer.id == cust.id,
                        ShopCustomer.user_id == user_id,
                        ShopCustomer.credit_balance_cents == prev_bal,
                    )
                    .values(credit_balance_cents=prev_bal - credit_reduced, updated_at=ref_now)
                    .execution_options(synchronize_session=False)
                )
                if (cred_upd.rowcount or 0) != 1:
                    raise ShopConflictError(f"Concurrent customer credit update on '{cust.name}'; please retry.")
                await session.refresh(cust)
                prof = await shop_service.get_or_create_profile(session, user_id)
                await shop_service._sync_customer_credit_watch(
                    session, user_id, cust, overdue_days=prof.overdue_credit_days, now=ref_now
                )

    cash_refunded = max(0, refund_total - credit_reduced)
    rmethod = (refund_method or sale.payment_method or "cash").strip().lower()

    active_shift = await session.scalar(
        select(ShopShift)
        .where(ShopShift.user_id == user_id, ShopShift.status == "open")
        .order_by(ShopShift.opened_at.desc())
        .with_for_update()
    )
    if active_shift is not None and cash_refunded >= 0:
        cash_delta = cash_refunded if rmethod == "cash" else 0
        sh_upd = await session.execute(
            update(ShopShift)
            .where(ShopShift.id == active_shift.id, ShopShift.user_id == user_id, ShopShift.status == "open")
            .values(
                revenue_cents=ShopShift.revenue_cents - refund_total,
                gross_profit_cents=ShopShift.gross_profit_cents - profit_rev,
                expected_cash_cents=ShopShift.expected_cash_cents - cash_delta,
            )
            .execution_options(synchronize_session=False)
        )
        if (sh_upd.rowcount or 0) != 1:
            raise ShopConflictError("Open shift changed concurrently during refund; please retry.")
        await session.refresh(active_shift)

    ret = ShopSaleReturn(
        user_id=user_id,
        sale_id=sale.id,
        return_number=ret_code,
        kind="exchange" if exchange_items else "refund",
        reason=reason,
        items=ret_items_payload,
        refund_cents=refund_total,
        tax_refund_cents=tax_rev,
        cogs_reversed_cents=cogs_rev,
        profit_reversed_cents=profit_rev,
        credit_reduced_cents=credit_reduced,
        cash_refunded_cents=cash_refunded,
        refund_method=rmethod,
        restocked=bool(restock),
        shift_id=active_shift.id if active_shift else None,
        created_at=ref_now,
    )
    session.add(ret)

    exchange_sale_dict: dict[str, Any] | None = None
    if exchange_items:
        ex_sale = await shop_service.record_sale(
            session,
            user_id,
            list(exchange_items),
            customer_id=sale.customer_id,
            cashier_name=sale.cashier_name,
            payment_method=rmethod if rmethod != "credit" else "cash",
            notes=f"Exchange for {sale.sale_number} ({ret_code})",
            now=ref_now,
        )
        ret.exchange_sale_id = ex_sale.id
        exchange_sale_dict = ex_sale.to_dict()

    await session.flush()
    out: dict[str, Any] = {"return": ret.to_dict(), "sale": sale.to_dict()}
    if exchange_sale_dict is not None:
        out["exchange_sale"] = exchange_sale_dict
        out["net_exchange_difference_cents"] = int(exchange_sale_dict["total_cents"]) - refund_total
    return out


async def void_sale(
    session: AsyncSession,
    user_id: str,
    sale_id: str,
    *,
    reason: str | None = None,
    restock: bool = True,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Void an un-refunded sale completely, restoring inventory, credit, and shift totals."""
    sale = await session.scalar(
        select(ShopSale).where(ShopSale.id == sale_id, ShopSale.user_id == user_id).with_for_update()
    )
    if sale is None:
        raise ValueError(f"Sale '{sale_id}' not found.")
    if sale.status == "voided":
        raise ValueError(f"Sale '{sale.sale_number}' is already voided.")
    if sale.refunded_cents > 0 or sale.status in ("refunded", "partially_refunded"):
        raise ValueError(f"Cannot void '{sale.sale_number}' after refunds have already been issued.")

    res = await refund_sale(
        session,
        user_id,
        sale_id,
        items=None,
        restock=restock,
        refund_method=sale.payment_method,
        reason=reason or "Sale voided",
        now=now,
    )
    ref_now = _ref_now(now)
    ret_row = await session.get(ShopSaleReturn, res["return"]["id"])
    if ret_row is not None:
        ret_row.kind = "void"

    void_upd = await session.execute(
        update(ShopSale)
        .where(ShopSale.id == sale.id, ShopSale.user_id == user_id, ShopSale.status == "refunded")
        .values(
            status="voided",
            voided_at=ref_now,
            void_reason=reason or "Sale voided",
            updated_at=ref_now,
        )
        .execution_options(synchronize_session=False)
    )
    if (void_upd.rowcount or 0) != 1:
        raise ShopConflictError(f"Concurrent modification detected while voiding '{sale.sale_number}'.")
    await session.refresh(sale)

    if sale.shift_id:
        sh = await session.scalar(
            select(ShopShift)
            .where(ShopShift.id == sale.shift_id, ShopShift.user_id == user_id, ShopShift.status == "open")
            .with_for_update()
        )
        if sh is not None and sh.sales_count > 0:
            await session.execute(
                update(ShopShift)
                .where(
                    ShopShift.id == sh.id,
                    ShopShift.user_id == user_id,
                    ShopShift.status == "open",
                    ShopShift.sales_count > 0,
                )
                .values(sales_count=ShopShift.sales_count - 1)
                .execution_options(synchronize_session=False)
            )
            await session.refresh(sh)

    await session.flush()
    return {
        "voided": True,
        "sale": sale.to_dict(),
        "return": ret_row.to_dict() if ret_row else res["return"],
    }
