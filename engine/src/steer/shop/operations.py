"""Operations for steer.shop: batches/FEFO, reorder suggestions, PO updates, stocktakes, held carts & catalog orders."""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.watchers.models import WatchRule
from steer.watchers.service import create_watch, resolve_watch

from .helpers import (
    ShopConflictError,
    _new_code,
    _ref_now,
    amount_to_cents,
    mul_cents_decimal,
    parse_dt,
    resolve_line_pricing,
    to_decimal,
)
from .models import (
    ShopCatalogOrder,
    ShopCreditPayment,
    ShopCustomer,
    ShopHeldCart,
    ShopInventoryBatch,
    ShopProduct,
    ShopPurchaseOrder,
    ShopSale,
    ShopStocktake,
    ShopSupplier,
    _dec_str,
)


# ---------------------------------------------------------------------------
# Batch / Lot & Expiry FEFO Management
# ---------------------------------------------------------------------------


async def _sync_batch_expiry_watch(
    session: AsyncSession,
    user_id: str,
    batch: ShopInventoryBatch,
    product_name: str,
    *,
    warn_days: int = 7,
    now: datetime | None = None,
) -> str | None:
    ref_now = _ref_now(now)
    source_ref = f"shop:expiry:{batch.id}"
    rem = to_decimal(batch.qty_remaining, allow_zero=True)
    horizon = ref_now + timedelta(days=max(1, warn_days))

    if rem <= Decimal("0") or batch.expires_at is None or _ref_now(batch.expires_at) > horizon:
        if batch.expiry_watch_id:
            await resolve_watch(session, user_id, batch.expiry_watch_id, advance_recurring=False)
            batch.expiry_watch_id = None
        return None

    exp_dt = _ref_now(batch.expires_at)
    expired = exp_dt <= ref_now
    status_lbl = "EXPIRED" if expired else "Expiring soon"
    title = f"{status_lbl}: {product_name} batch {batch.batch_code} ({_dec_str(rem)} left)"
    desc = f"Batch {batch.batch_code} expires {exp_dt.date().isoformat()}. Qty remaining: {_dec_str(rem)}."

    existing = (
        await session.get(WatchRule, batch.expiry_watch_id)
        if batch.expiry_watch_id
        else await session.scalar(
            select(WatchRule).where(
                WatchRule.user_id == user_id,
                WatchRule.source_ref == source_ref,
                WatchRule.status == "active",
            )
        )
    )
    if existing is not None and existing.status == "active":
        existing.title = title
        existing.description = desc
        existing.updated_at = ref_now
        batch.expiry_watch_id = existing.id
        return existing.id

    watch = await create_watch(
        session,
        user_id,
        title,
        max(ref_now, exp_dt - timedelta(days=2)),
        kind="follow_up",
        description=desc,
        lead_times_minutes=[1440],
        priority="high",
        source_ref=source_ref,
    )
    batch.expiry_watch_id = watch.id
    return watch.id


async def record_batch_stock_in(
    session: AsyncSession,
    user_id: str,
    product_id: str,
    qty: Any,
    *,
    batch_code: str | None = None,
    expires_at: str | datetime | None = None,
    unit_cost: Any = None,
    unit_cost_cents: int | None = None,
    notes: str | None = None,
    move_stock: bool = True,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Create a lot/expiry batch record and optionally post the corresponding stock_in movement."""
    prod = await session.get(ShopProduct, product_id)
    if prod is None or prod.user_id != user_id:
        raise ValueError(f"Product '{product_id}' not found.")

    dec_qty = to_decimal(qty, allow_zero=False, field_name="qty")
    cost_c = (
        amount_to_cents(unit_cost, amount_cents=unit_cost_cents, field_name="unit_cost")
        if (unit_cost is not None or unit_cost_cents is not None)
        else int(prod.cost_cents)
    )
    exp_dt = parse_dt(expires_at, end_of_day=True)
    code = (batch_code or "").strip() or _new_code("LOT")
    ref_now = _ref_now(now)

    movement_dict: dict[str, Any] | None = None
    if move_stock:
        from . import service as shop_service

        prod, mv = await shop_service.record_stock_movement(
            session,
            user_id,
            prod.id,
            "stock_in",
            dec_qty,
            unit_cost_cents=cost_c if cost_c > 0 else None,
            reference_type="batch",
            reference_id=code,
            notes=notes or f"Batch {code}",
        )
        movement_dict = mv.to_dict()

    batch = ShopInventoryBatch(
        user_id=user_id,
        product_id=prod.id,
        batch_code=code,
        qty_received=dec_qty,
        qty_remaining=dec_qty,
        unit_cost_cents=cost_c,
        expires_at=exp_dt,
        received_at=ref_now,
        notes=notes,
    )
    session.add(batch)
    await session.flush()
    await _sync_batch_expiry_watch(session, user_id, batch, prod.name, now=ref_now)
    await session.flush()
    return {
        "batch": batch.to_dict(),
        "product": prod.to_dict(),
        "movement": movement_dict,
    }


async def consume_batches_fefo(
    session: AsyncSession,
    user_id: str,
    product_id: str,
    qty_needed: Decimal,
    *,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    """Consume open inventory batches in FEFO order (earliest unexpired expiry first)."""
    ref_now = _ref_now(now)
    rows = list(
        (
            await session.scalars(
                select(ShopInventoryBatch)
                .where(
                    ShopInventoryBatch.user_id == user_id,
                    ShopInventoryBatch.product_id == product_id,
                    ShopInventoryBatch.qty_remaining > Decimal("0"),
                )
                .order_by(ShopInventoryBatch.id.asc())
                .with_for_update()
            )
        ).all()
    )
    if not rows:
        return []

    unexpired_dated = [b for b in rows if b.expires_at is not None and _ref_now(b.expires_at) >= ref_now]
    undated = [b for b in rows if b.expires_at is None]
    unexpired_dated.sort(key=lambda b: _ref_now(b.expires_at))
    ordered = unexpired_dated + undated

    remaining = qty_needed
    allocations: list[dict[str, Any]] = []
    prod = await session.get(ShopProduct, product_id)
    pname = prod.name if prod else product_id

    for b in ordered:
        if remaining <= Decimal("0"):
            break
        raw_rem = b.qty_remaining
        avail = to_decimal(raw_rem, allow_zero=True)
        take = min(avail, remaining)
        if take <= Decimal("0"):
            continue
        res = await session.execute(
            update(ShopInventoryBatch)
            .where(
                ShopInventoryBatch.id == b.id,
                ShopInventoryBatch.user_id == user_id,
                ShopInventoryBatch.qty_remaining == raw_rem,
            )
            .values(qty_remaining=avail - take)
            .execution_options(synchronize_session=False)
        )
        if (res.rowcount or 0) != 1:
            raise ShopConflictError(f"Concurrent batch stock update for '{pname}'; please retry.")
        await session.refresh(b)
        remaining -= take
        allocations.append({"batch_id": b.id, "batch_code": b.batch_code, "qty": _dec_str(take)})
        await _sync_batch_expiry_watch(session, user_id, b, pname, now=ref_now)

    await session.flush()
    return allocations


async def restore_batches_consumption(
    session: AsyncSession,
    user_id: str,
    allocations: list[dict[str, Any]],
    qty_limit: Decimal,
    *,
    now: datetime | None = None,
) -> None:
    """Restore previously consumed batch quantities on sale return or void."""
    remaining = qty_limit
    for alloc in allocations:
        if remaining <= Decimal("0"):
            break
        bid = alloc.get("batch_id")
        if not bid:
            continue
        b = await session.scalar(
            select(ShopInventoryBatch)
            .where(ShopInventoryBatch.id == bid, ShopInventoryBatch.user_id == user_id)
            .with_for_update()
        )
        if b is None:
            continue
        orig_taken = to_decimal(alloc.get("qty") or "0", allow_zero=True)
        give_back = min(orig_taken, remaining)
        if give_back > Decimal("0"):
            raw_rem = b.qty_remaining
            cur_rem = to_decimal(raw_rem, allow_zero=True)
            res = await session.execute(
                update(ShopInventoryBatch)
                .where(
                    ShopInventoryBatch.id == b.id,
                    ShopInventoryBatch.user_id == user_id,
                    ShopInventoryBatch.qty_remaining == raw_rem,
                )
                .values(qty_remaining=cur_rem + give_back)
                .execution_options(synchronize_session=False)
            )
            if (res.rowcount or 0) != 1:
                raise ShopConflictError(f"Concurrent batch restore conflict on batch '{b.id}'; please retry.")
            await session.refresh(b)
            remaining -= give_back
            prod = await session.get(ShopProduct, b.product_id)
            await _sync_batch_expiry_watch(session, user_id, b, prod.name if prod else b.product_id, now=now)


async def list_batches(
    session: AsyncSession,
    user_id: str,
    *,
    product_id: str | None = None,
    expiring_within_days: int | None = None,
    include_expired: bool = True,
    open_only: bool = True,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    """List inventory batches enriched with product info and expiry status."""
    ref_now = _ref_now(now)
    q = select(ShopInventoryBatch).where(ShopInventoryBatch.user_id == user_id)
    if product_id:
        q = q.where(ShopInventoryBatch.product_id == product_id)
    if open_only:
        q = q.where(ShopInventoryBatch.qty_remaining > Decimal("0"))
    rows = list((await session.scalars(q)).all())

    prods = {
        p.id: p
        for p in (await session.scalars(select(ShopProduct).where(ShopProduct.user_id == user_id))).all()
    }
    cutoff = ref_now + timedelta(days=expiring_within_days) if expiring_within_days is not None else None

    out: list[dict[str, Any]] = []
    for b in rows:
        exp_dt = _ref_now(b.expires_at) if b.expires_at else None
        is_expired = bool(exp_dt and exp_dt < ref_now)
        if not include_expired and is_expired:
            continue
        if cutoff is not None:
            if exp_dt is None or exp_dt > cutoff:
                continue
        days_left = int((exp_dt - ref_now).total_seconds() // 86400) if exp_dt else None
        prod = prods.get(b.product_id)
        out.append(
            {
                **b.to_dict(),
                "product_name": prod.name if prod else None,
                "sku": prod.sku if prod else None,
                "is_expired": is_expired,
                "days_until_expiry": days_left,
            }
        )

    out.sort(key=lambda r: (r["expires_at"] is None, r["expires_at"] or "", r["batch_code"]))
    return out


async def sync_expiry_watches(
    session: AsyncSession,
    user_id: str,
    *,
    warn_days: int = 7,
    now: datetime | None = None,
) -> int:
    """Evaluate all open dated batches and ensure expiring/expired ones have active WatchRules."""
    ref_now = _ref_now(now)
    rows = list(
        (
            await session.scalars(
                select(ShopInventoryBatch).where(
                    ShopInventoryBatch.user_id == user_id,
                    ShopInventoryBatch.qty_remaining > Decimal("0"),
                    ShopInventoryBatch.expires_at.is_not(None),
                )
            )
        ).all()
    )
    prods = {
        p.id: p.name
        for p in (await session.scalars(select(ShopProduct).where(ShopProduct.user_id == user_id))).all()
    }
    watched = 0
    for b in rows:
        wid = await _sync_batch_expiry_watch(session, user_id, b, prods.get(b.product_id, b.product_id), warn_days=warn_days, now=ref_now)
        if wid:
            watched += 1
    return watched


# ---------------------------------------------------------------------------
# Suppliers, Purchase Orders (List / Edit / Auto-Grouped Reorder Plan)
# ---------------------------------------------------------------------------


async def list_suppliers(
    session: AsyncSession,
    user_id: str,
    *,
    q: str | None = None,
) -> list[ShopSupplier]:
    rows = list(
        (
            await session.scalars(
                select(ShopSupplier).where(ShopSupplier.user_id == user_id).order_by(ShopSupplier.name.asc())
            )
        ).all()
    )
    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            s
            for s in rows
            if needle in s.name.lower()
            or needle in (s.contact_name or "").lower()
            or needle in (s.phone or "").lower()
            or needle in (s.email or "").lower()
        ]
    return rows


async def list_purchase_orders(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = None,
    supplier_id: str | None = None,
    limit: int = 100,
) -> list[ShopPurchaseOrder]:
    q = select(ShopPurchaseOrder).where(ShopPurchaseOrder.user_id == user_id)
    if status and status.strip():
        q = q.where(ShopPurchaseOrder.status == status.strip().lower())
    if supplier_id and supplier_id.strip():
        q = q.where(ShopPurchaseOrder.supplier_id == supplier_id.strip())
    q = q.order_by(ShopPurchaseOrder.created_at.desc()).limit(max(1, min(limit, 500)))
    return list((await session.scalars(q)).all())


async def get_purchase_order(session: AsyncSession, user_id: str, po_id: str) -> ShopPurchaseOrder:
    po = await session.get(ShopPurchaseOrder, po_id)
    if po is None or po.user_id != user_id:
        raise ValueError(f"Purchase order '{po_id}' not found.")
    return po


async def update_purchase_order(
    session: AsyncSession,
    user_id: str,
    po_id: str,
    *,
    items: list[dict[str, Any]] | None = None,
    notes: str | None = None,
) -> ShopPurchaseOrder:
    """Update a draft purchase order's line items or notes prior to external submission."""
    po = await get_purchase_order(session, user_id, po_id)
    if po.status != "draft":
        raise ValueError(f"Only draft purchase orders can be edited (current status: '{po.status}').")

    if items is not None:
        if not items:
            raise ValueError("Purchase order requires at least one item.")
        po_items: list[dict[str, Any]] = []
        total_c = 0
        for idx, it in enumerate(items, start=1):
            prod: ShopProduct | None = None
            if it.get("product_id"):
                prod = await session.get(ShopProduct, str(it["product_id"]))
                if prod is not None and prod.user_id != user_id:
                    prod = None
            qty = to_decimal(it.get("qty", it.get("quantity", "1")), allow_zero=False, field_name=f"po line {idx} qty")
            unit_cost_c = (
                amount_to_cents(it.get("unit_cost"), amount_cents=it.get("unit_cost_cents"), field_name="unit_cost")
                if (it.get("unit_cost") is not None or it.get("unit_cost_cents") is not None)
                else (prod.cost_cents if prod else int(it.get("unit_cost_cents") or 0))
            )
            total_c += mul_cents_decimal(unit_cost_c, qty)
            po_items.append(
                {
                    "product_id": prod.id if prod else None,
                    "sku": prod.sku if prod else it.get("sku"),
                    "name": str(it.get("name") or (prod.name if prod else "")).strip() or f"Item {idx}",
                    "qty": _dec_str(qty),
                    "received_qty": "0",
                    "damaged_qty": "0",
                    "unit_cost_cents": unit_cost_c,
                }
            )
        po.items = po_items
        po.total_cents = total_c

    if notes is not None:
        po.notes = notes
    po.updated_at = utcnow()
    await session.flush()
    return po


async def suggest_reorder_purchase_orders(
    session: AsyncSession,
    user_id: str,
    *,
    include_out_of_stock_only: bool = False,
    create_drafts: bool = False,
    supplier_id: str | None = None,
) -> dict[str, Any]:
    """Build (and optionally draft) supplier-grouped reorder POs subtracting open PO quantities."""
    prods = list(
        (
            await session.scalars(
                select(ShopProduct)
                .where(ShopProduct.user_id == user_id, ShopProduct.active.is_(True))
                .order_by(ShopProduct.name.asc())
            )
        ).all()
    )
    open_pos = list(
        (
            await session.scalars(
                select(ShopPurchaseOrder).where(
                    ShopPurchaseOrder.user_id == user_id,
                    ShopPurchaseOrder.status.in_(["draft", "ordered", "partially_received"]),
                )
            )
        ).all()
    )

    on_order_by_pid: dict[str, Decimal] = {}
    for po in open_pos:
        for line in po.items or []:
            pid = line.get("product_id")
            if not pid:
                continue
            ordered = to_decimal(line.get("qty") or "0", allow_zero=True)
            received = to_decimal(line.get("received_qty") or "0", allow_zero=True)
            rem = max(Decimal("0"), ordered - received)
            on_order_by_pid[pid] = on_order_by_pid.get(pid, Decimal("0")) + rem

    suppliers = {
        s.id: s
        for s in (await session.scalars(select(ShopSupplier).where(ShopSupplier.user_id == user_id))).all()
    }

    by_supplier: dict[str, list[dict[str, Any]]] = {}
    unassigned: list[dict[str, Any]] = []

    for p in prods:
        stock = to_decimal(p.stock_qty, allow_zero=True)
        rlvl = to_decimal(p.reorder_level, allow_zero=True)
        if include_out_of_stock_only:
            if stock > Decimal("0"):
                continue
        elif stock > rlvl:
            continue

        if supplier_id and p.preferred_supplier_id != supplier_id:
            continue

        already_on_order = on_order_by_pid.get(p.id, Decimal("0"))
        target_qty = max(to_decimal(p.reorder_qty, allow_zero=True), max(Decimal("1"), rlvl - stock + Decimal("1")))
        needed = target_qty - already_on_order
        if needed <= Decimal("0"):
            continue

        entry = {
            "product_id": p.id,
            "name": p.name,
            "sku": p.sku,
            "unit": p.unit,
            "stock_qty": _dec_str(stock),
            "reorder_level": _dec_str(rlvl),
            "already_on_order_qty": _dec_str(already_on_order),
            "qty": _dec_str(needed),
            "unit_cost_cents": p.cost_cents,
            "line_total_cents": mul_cents_decimal(p.cost_cents, needed),
        }
        if p.preferred_supplier_id and p.preferred_supplier_id in suppliers:
            by_supplier.setdefault(p.preferred_supplier_id, []).append(entry)
        else:
            unassigned.append(entry)

    supplier_groups: list[dict[str, Any]] = []
    created_pos: list[dict[str, Any]] = []
    from . import service as shop_service

    for sid, group_items in by_supplier.items():
        sup = suppliers[sid]
        est_total = sum(int(i["line_total_cents"]) for i in group_items)
        po_dict: dict[str, Any] | None = None
        if create_drafts:
            po = await shop_service.create_purchase_order(
                session,
                user_id,
                sid,
                [
                    {
                        "product_id": it["product_id"],
                        "name": it["name"],
                        "sku": it["sku"],
                        "qty": it["qty"],
                        "unit_cost_cents": it["unit_cost_cents"],
                    }
                    for it in group_items
                ],
                notes="Auto-suggested reorder draft",
            )
            po_dict = po.to_dict()
            created_pos.append(po_dict)
        supplier_groups.append(
            {
                "supplier": sup.to_dict(),
                "item_count": len(group_items),
                "estimated_total_cents": est_total,
                "items": group_items,
                "draft_po": po_dict,
            }
        )

    await session.flush()
    return {
        "supplier_groups_count": len(supplier_groups),
        "supplier_groups": supplier_groups,
        "unassigned_items": unassigned,
        "created_draft_pos": created_pos,
    }


# ---------------------------------------------------------------------------
# Customers & History
# ---------------------------------------------------------------------------


async def list_customers(
    session: AsyncSession,
    user_id: str,
    *,
    q: str | None = None,
    tier: str | None = None,
    has_credit_only: bool = False,
    limit: int = 100,
) -> list[ShopCustomer]:
    stmt = select(ShopCustomer).where(ShopCustomer.user_id == user_id)
    if tier and tier.strip():
        stmt = stmt.where(ShopCustomer.tier == tier.strip().lower())
    if has_credit_only:
        stmt = stmt.where(ShopCustomer.credit_balance_cents > 0)
    rows = list((await session.scalars(stmt.order_by(ShopCustomer.name.asc()))).all())
    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            c
            for c in rows
            if needle in c.name.lower()
            or needle in (c.phone or "").lower()
            or needle in (c.email or "").lower()
        ]
    return rows[: max(1, min(limit, 500))]


async def get_customer_history(
    session: AsyncSession,
    user_id: str,
    customer_id: str,
    *,
    limit: int = 50,
) -> dict[str, Any]:
    cust = await session.get(ShopCustomer, customer_id)
    if cust is None or cust.user_id != user_id:
        raise ValueError(f"Customer '{customer_id}' not found.")

    sales = list(
        (
            await session.scalars(
                select(ShopSale)
                .where(ShopSale.user_id == user_id, ShopSale.customer_id == customer_id)
                .order_by(ShopSale.sold_at.desc())
                .limit(max(1, min(limit, 200)))
            )
        ).all()
    )
    payments = list(
        (
            await session.scalars(
                select(ShopCreditPayment)
                .where(ShopCreditPayment.user_id == user_id, ShopCreditPayment.customer_id == customer_id)
                .order_by(ShopCreditPayment.paid_at.desc())
                .limit(max(1, min(limit, 200)))
            )
        ).all()
    )
    return {
        "customer": cust.to_dict(),
        "total_spent_cents": sum(s.total_cents for s in sales if s.status != "voided"),
        "sales_count": len([s for s in sales if s.status != "voided"]),
        "sales": [s.to_dict() for s in sales],
        "credit_payments": [p.to_dict() for p in payments],
    }


# ---------------------------------------------------------------------------
# Physical Stocktake / Cycle Count
# ---------------------------------------------------------------------------


async def record_stocktake(
    session: AsyncSession,
    user_id: str,
    counts: list[dict[str, Any]],
    *,
    notes: str | None = None,
) -> ShopStocktake:
    """Compare counted physical quantities against system stock, record variance, and post adjustments."""
    if not counts:
        raise ValueError("Stocktake requires at least one product count.")

    from . import service as shop_service

    code = _new_code("CNT")
    line_results: list[dict[str, Any]] = []
    variance_count = 0
    net_val_cents = 0

    for idx, raw in enumerate(counts, start=1):
        prod: ShopProduct | None = None
        if raw.get("product_id"):
            prod = await session.get(ShopProduct, str(raw["product_id"]))
            if prod is not None and prod.user_id != user_id:
                prod = None
        elif raw.get("barcode"):
            prod = await shop_service.get_product_by_barcode(session, user_id, str(raw["barcode"]))
        elif raw.get("sku") or raw.get("name"):
            res = await shop_service.lookup_product(session, user_id, str(raw.get("sku") or raw.get("name")), limit=1)
            if res["best_match"]:
                prod = await session.get(ShopProduct, res["best_match"]["id"])
        if prod is None:
            raise ValueError(f"Stocktake item {idx}: product not found.")

        counted = to_decimal(raw.get("counted_qty"), allow_zero=True, field_name=f"line {idx} counted_qty")
        expected = to_decimal(prod.stock_qty, allow_zero=True)
        delta = counted - expected
        val_cents = mul_cents_decimal(int(prod.cost_cents), abs(delta))
        if delta < Decimal("0"):
            val_cents = -val_cents

        movement_id: str | None = None
        if delta != Decimal("0"):
            variance_count += 1
            net_val_cents += val_cents
            _, mv = await shop_service.record_stock_movement(
                session,
                user_id,
                prod.id,
                "adjustment",
                delta,
                reference_type="stocktake",
                reference_id=code,
                notes=raw.get("notes") or notes or f"Stocktake {code}",
            )
            movement_id = mv.id

        line_results.append(
            {
                "product_id": prod.id,
                "name": prod.name,
                "sku": prod.sku,
                "expected_qty": _dec_str(expected),
                "counted_qty": _dec_str(counted),
                "variance_qty": ("+" if delta > 0 else "") + _dec_str(delta),
                "variance_value_cents": val_cents,
                "movement_id": movement_id,
            }
        )

    st = ShopStocktake(
        user_id=user_id,
        stocktake_number=code,
        items=line_results,
        items_counted=len(line_results),
        variance_items_count=variance_count,
        net_variance_value_cents=net_val_cents,
        notes=notes,
    )
    session.add(st)
    await session.flush()
    return st


async def list_stocktakes(session: AsyncSession, user_id: str, *, limit: int = 50) -> list[ShopStocktake]:
    q = (
        select(ShopStocktake)
        .where(ShopStocktake.user_id == user_id)
        .order_by(ShopStocktake.created_at.desc())
        .limit(max(1, min(limit, 200)))
    )
    return list((await session.scalars(q)).all())


# ---------------------------------------------------------------------------
# Held / Parked Carts & Layaway Deposits
# ---------------------------------------------------------------------------


async def park_cart(
    session: AsyncSession,
    user_id: str,
    items: list[dict[str, Any]],
    *,
    customer_id: str | None = None,
    cashier_name: str | None = None,
    discount: Any = None,
    discount_cents: int | None = None,
    discount_pct: Any = None,
    promo_code: str | None = None,
    deposit: Any = None,
    deposit_cents: int | None = None,
    notes: str | None = None,
) -> ShopHeldCart:
    if not items:
        raise ValueError("Cannot hold an empty cart.")
    if customer_id:
        cust = await session.get(ShopCustomer, customer_id)
        if cust is None or cust.user_id != user_id:
            raise ValueError(f"Customer '{customer_id}' not found.")

    disc_c = (
        amount_to_cents(discount, amount_cents=discount_cents, field_name="discount")
        if (discount is not None or discount_cents is not None)
        else 0
    )
    dep_c = (
        amount_to_cents(deposit, amount_cents=deposit_cents, field_name="deposit")
        if (deposit is not None or deposit_cents is not None)
        else 0
    )
    disc_pct_str = _dec_str(to_decimal(discount_pct, allow_zero=True, field_name="discount_pct")) if discount_pct is not None else None

    cart = ShopHeldCart(
        user_id=user_id,
        hold_code=_new_code("HOLD"),
        customer_id=customer_id,
        cashier_name=cashier_name.strip() if cashier_name else None,
        items=list(items),
        discount_cents=disc_c,
        discount_pct=disc_pct_str,
        promo_code=promo_code.strip().upper() if promo_code else None,
        deposit_cents=dep_c,
        status="held",
        notes=notes,
    )
    session.add(cart)
    await session.flush()
    return cart


async def list_held_carts(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = "held",
    limit: int = 50,
) -> list[ShopHeldCart]:
    q = select(ShopHeldCart).where(ShopHeldCart.user_id == user_id)
    if status and status.strip():
        q = q.where(ShopHeldCart.status == status.strip().lower())
    q = q.order_by(ShopHeldCart.created_at.desc()).limit(max(1, min(limit, 200)))
    return list((await session.scalars(q)).all())


async def resume_held_cart(
    session: AsyncSession,
    user_id: str,
    cart_id: str,
    *,
    payment_method: str = "cash",
    extra_paid: Any = None,
    extra_paid_cents: int | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Convert a parked cart / layaway deposit into a completed ShopSale."""
    cart = await session.get(ShopHeldCart, cart_id)
    if cart is None or cart.user_id != user_id:
        raise ValueError(f"Held cart '{cart_id}' not found.")
    if cart.status != "held":
        raise ValueError(f"Held cart '{cart.hold_code}' is '{cart.status}', expected 'held'.")

    from . import service as shop_service

    extra_c = (
        amount_to_cents(extra_paid, amount_cents=extra_paid_cents, field_name="extra_paid")
        if (extra_paid is not None or extra_paid_cents is not None)
        else None
    )
    paid_arg_c: int | None = None
    if extra_c is not None:
        paid_arg_c = cart.deposit_cents + extra_c
    elif cart.deposit_cents > 0 and payment_method == "credit":
        paid_arg_c = cart.deposit_cents

    sale = await shop_service.record_sale(
        session,
        user_id,
        list(cart.items or []),
        customer_id=cart.customer_id,
        cashier_name=cart.cashier_name,
        payment_method=payment_method,
        amount_paid_cents=paid_arg_c,
        discount_cents=cart.discount_cents or None,
        discount_pct=cart.discount_pct,
        promo_code=cart.promo_code,
        notes=f"Resumed {cart.hold_code}" + (f" ({cart.notes})" if cart.notes else ""),
        now=now,
    )
    cart.status = "completed"
    cart.sale_id = sale.id
    cart.updated_at = utcnow()
    await session.flush()
    return {"cart": cart.to_dict(), "sale": sale.to_dict()}


async def cancel_held_cart(session: AsyncSession, user_id: str, cart_id: str) -> ShopHeldCart:
    cart = await session.get(ShopHeldCart, cart_id)
    if cart is None or cart.user_id != user_id:
        raise ValueError(f"Held cart '{cart_id}' not found.")
    if cart.status != "held":
        raise ValueError(f"Held cart '{cart.hold_code}' is '{cart.status}', expected 'held'.")
    cart.status = "cancelled"
    cart.updated_at = utcnow()
    await session.flush()
    return cart


# ---------------------------------------------------------------------------
# Shoppable Catalog Order Intake
# ---------------------------------------------------------------------------


async def create_catalog_order(
    session: AsyncSession,
    user_id: str,
    customer_name: str,
    items: list[dict[str, Any]],
    *,
    share_code: str | None = None,
    customer_phone: str | None = None,
    customer_email: str | None = None,
    delivery_address: str | None = None,
    payment_method: str = "cash",
    notes: str | None = None,
) -> ShopCatalogOrder:
    clean_cust = customer_name.strip()
    if not clean_cust:
        raise ValueError("customer_name is required.")
    if not items:
        raise ValueError("Catalog order requires at least one item.")

    from . import service as shop_service

    est_total = 0
    resolved_items: list[dict[str, Any]] = []
    for idx, raw in enumerate(items, start=1):
        prod: ShopProduct | None = None
        if raw.get("product_id"):
            prod = await session.get(ShopProduct, str(raw["product_id"]))
            if prod is not None and prod.user_id != user_id:
                prod = None
        elif raw.get("barcode"):
            prod = await shop_service.get_product_by_barcode(session, user_id, str(raw["barcode"]))
        elif raw.get("query") or raw.get("name"):
            res = await shop_service.lookup_product(session, user_id, str(raw.get("query") or raw.get("name")), limit=1)
            if res["best_match"]:
                prod = await session.get(ShopProduct, res["best_match"]["id"])
        if prod is None or not prod.active:
            raise ValueError(f"Catalog order line {idx}: matching active product not found.")

        qty = to_decimal(raw.get("qty", raw.get("quantity", "1")), allow_zero=False, field_name=f"line {idx} qty")
        pricing = resolve_line_pricing(prod, qty=qty, unit_mode=raw.get("unit_mode") or raw.get("unit"))
        if to_decimal(prod.stock_qty, allow_zero=True) < pricing["stock_deduct"]:
            raise ValueError(f"Insufficient stock for '{prod.name}': requested {_dec_str(pricing['stock_deduct'])}, available {_dec_str(prod.stock_qty)}.")
        line_total = mul_cents_decimal(pricing["unit_price_cents"], qty)
        est_total += line_total
        resolved_items.append(
            {
                "product_id": prod.id,
                "name": prod.name,
                "qty": _dec_str(qty),
                "unit_mode": raw.get("unit_mode") or raw.get("unit"),
                "unit_price_cents": pricing["unit_price_cents"],
                "line_total_cents": line_total,
            }
        )

    order = ShopCatalogOrder(
        user_id=user_id,
        order_code=_new_code("ORD"),
        share_code=share_code.strip().upper() if share_code else None,
        customer_name=clean_cust,
        customer_phone=customer_phone.strip() if customer_phone else None,
        customer_email=customer_email.strip().lower() if customer_email else None,
        delivery_address=delivery_address.strip() if delivery_address else None,
        items=resolved_items,
        estimated_total_cents=est_total,
        payment_method=payment_method.strip().lower() or "cash",
        status="pending",
        notes=notes,
    )
    session.add(order)
    await session.flush()
    return order


async def list_catalog_orders(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = None,
    limit: int = 50,
) -> list[ShopCatalogOrder]:
    q = select(ShopCatalogOrder).where(ShopCatalogOrder.user_id == user_id)
    if status and status.strip():
        q = q.where(ShopCatalogOrder.status == status.strip().lower())
    q = q.order_by(ShopCatalogOrder.created_at.desc()).limit(max(1, min(limit, 200)))
    return list((await session.scalars(q)).all())


async def fulfill_catalog_order(
    session: AsyncSession,
    user_id: str,
    order_id: str,
    *,
    payment_method: str | None = None,
    amount_paid: Any = None,
    amount_paid_cents: int | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Convert a pending catalog order request into a ShopCustomer + ShopSale."""
    order = await session.get(ShopCatalogOrder, order_id)
    if order is None or order.user_id != user_id:
        raise ValueError(f"Catalog order '{order_id}' not found.")
    if order.status != "pending":
        raise ValueError(f"Catalog order '{order.order_code}' is '{order.status}', expected 'pending'.")

    from . import service as shop_service

    cust = await shop_service.upsert_shop_customer(
        session,
        user_id,
        order.customer_name,
        phone=order.customer_phone,
        email=order.customer_email,
        link_contact=True,
    )
    sale = await shop_service.record_sale(
        session,
        user_id,
        [
            {"product_id": it["product_id"], "qty": it["qty"], **({"unit_mode": it["unit_mode"]} if it.get("unit_mode") else {})}
            for it in (order.items or [])
        ],
        customer_id=cust.id,
        payment_method=payment_method or order.payment_method,
        amount_paid=amount_paid,
        amount_paid_cents=amount_paid_cents,
        sale_number=order.order_code,
        notes=order.notes,
        now=now,
    )
    order.status = "fulfilled"
    order.sale_id = sale.id
    order.updated_at = utcnow()
    await session.flush()
    return {"catalog_order": order.to_dict(), "sale": sale.to_dict(), "customer": cust.to_dict()}


async def cancel_catalog_order(session: AsyncSession, user_id: str, order_id: str, *, notes: str | None = None) -> ShopCatalogOrder:
    order = await session.get(ShopCatalogOrder, order_id)
    if order is None or order.user_id != user_id:
        raise ValueError(f"Catalog order '{order_id}' not found.")
    if order.status != "pending":
        raise ValueError(f"Catalog order '{order.order_code}' is '{order.status}', expected 'pending'.")
    order.status = "cancelled"
    if notes:
        order.notes = (f"{order.notes}\n{notes}" if order.notes else notes)
    order.updated_at = utcnow()
    await session.flush()
    return order
