"""Shop service: Decimal POS maths, inventory/barcode/fuzzy lookup, OCR stock-in, credit, POs, CSV, EOD & support lookups."""

from __future__ import annotations

import csv
import difflib
import hashlib
import io
import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from steer.contacts.service import add_or_update_contact
from steer.db import new_id, utcnow
from steer.finance.service import add_expense
from steer.notifications.service import NotificationDeliveryAdapter, send_notification
from steer.ocr.models import OcrScan
from steer.tools import messaging
from steer.tools.messaging import Draft
from steer.watchers.models import WatchRule
from steer.watchers.service import create_watch, resolve_watch

from .helpers import (
    ShopConflictError,
    VALID_CUSTOMER_TIERS,
    VALID_MOVEMENT_TYPES,
    VALID_PAYMENT_METHODS,
    VALID_PROMO_KINDS,
    _new_code,
    _norm_contact,
    _ref_now,
    adjust_variant_stock,
    amount_to_cents,
    match_product_variant,
    mul_cents_decimal,
    normalize_price_tiers,
    normalize_variants,
    parse_dt,
    pct_of_cents,
    resolve_line_pricing,
    to_decimal,
    to_signed_decimal,
)
from .models import (
    ShopCreditPayment,
    ShopCustomer,
    ShopExpense,
    ShopInventoryBatch,
    ShopPriceHistory,
    ShopProduct,
    ShopProfile,
    ShopPromotion,
    ShopPurchaseOrder,
    ShopSale,
    ShopSaleLine,
    ShopSaleReturn,
    ShopShift,
    ShopStockMovement,
    ShopSupplier,
    _dec_str,
)
from .operations import (
    consume_batches_fefo,
    record_batch_stock_in,
    sync_expiry_watches,
)
from .promos import (
    compute_product_promo_preview,
    evaluate_checkout_promotions,
    list_promotions,
)


# ---------------------------------------------------------------------------
# Profile & Opening Hours
# ---------------------------------------------------------------------------


async def get_or_create_profile(session: AsyncSession, user_id: str) -> ShopProfile:
    prof = await session.scalar(select(ShopProfile).where(ShopProfile.user_id == user_id))
    if prof is None:
        prof = ShopProfile(
            user_id=user_id,
            shop_name="My Shop",
            currency="USD",
            tax_rate_bps=0,
            low_stock_default=Decimal("5"),
            overdue_credit_days=14,
            opening_hours={"mon_sat": "08:00-18:00", "sun": "closed"},
        )
        session.add(prof)
        await session.flush()
    return prof


async def update_profile(
    session: AsyncSession,
    user_id: str,
    *,
    shop_name: str | None = None,
    currency: str | None = None,
    tax_rate_bps: int | None = None,
    low_stock_default: Any = None,
    overdue_credit_days: int | None = None,
    opening_hours: dict[str, str] | None = None,
    address: str | None = None,
    support_phone: str | None = None,
    support_email: str | None = None,
) -> ShopProfile:
    prof = await get_or_create_profile(session, user_id)
    if shop_name is not None:
        clean = shop_name.strip()
        if not clean:
            raise ValueError("shop_name cannot be empty.")
        prof.shop_name = clean
    if currency is not None:
        cur = currency.strip().upper()
        if not re.fullmatch(r"[A-Z]{3}", cur):
            raise ValueError("currency must be a 3-letter ISO code.")
        prof.currency = cur
    if tax_rate_bps is not None:
        if tax_rate_bps < 0 or tax_rate_bps > 5000:
            raise ValueError("tax_rate_bps must be between 0 and 5000.")
        prof.tax_rate_bps = int(tax_rate_bps)
    if low_stock_default is not None:
        prof.low_stock_default = to_decimal(low_stock_default, allow_zero=True, field_name="low_stock_default")
    if overdue_credit_days is not None:
        if overdue_credit_days < 1 or overdue_credit_days > 365:
            raise ValueError("overdue_credit_days must be between 1 and 365.")
        prof.overdue_credit_days = int(overdue_credit_days)
    if opening_hours is not None:
        prof.opening_hours = {str(k).strip(): str(v).strip() for k, v in opening_hours.items() if str(k).strip()}
    if address is not None:
        prof.address = address.strip() or None
    if support_phone is not None:
        prof.support_phone = support_phone.strip() or None
    if support_email is not None:
        prof.support_email = support_email.strip() or None
    prof.updated_at = utcnow()
    await session.flush()
    return prof


# ---------------------------------------------------------------------------
# Products, Fuzzy Search, Barcode & Low-Stock Watchers
# ---------------------------------------------------------------------------


async def _sync_low_stock_watch(
    session: AsyncSession,
    user_id: str,
    product: ShopProduct,
    *,
    now: datetime | None = None,
) -> str | None:
    """Ensure low-stock active products have an active WatchRule, and resolve it when restocked."""
    ref_now = _ref_now(now)
    stock = to_decimal(product.stock_qty)
    threshold = to_decimal(product.reorder_level)
    source_ref = f"shop:low_stock:{product.id}"

    if not product.active or stock > threshold:
        if product.low_stock_watch_id:
            await resolve_watch(session, user_id, product.low_stock_watch_id, advance_recurring=False)
            product.low_stock_watch_id = None
        return None

    existing = (
        await session.get(WatchRule, product.low_stock_watch_id)
        if product.low_stock_watch_id
        else await session.scalar(
            select(WatchRule).where(
                WatchRule.user_id == user_id,
                WatchRule.source_ref == source_ref,
                WatchRule.status == "active",
            )
        )
    )
    if existing is not None and existing.status == "active":
        existing.title = f"Low stock: {product.name} ({_dec_str(stock)} {product.unit} left)"
        existing.description = f"Reorder level: {_dec_str(threshold)} {product.unit}. Suggested reorder qty: {_dec_str(product.reorder_qty)}."
        existing.updated_at = ref_now
        product.low_stock_watch_id = existing.id
        return existing.id

    watch = await create_watch(
        session,
        user_id,
        f"Low stock: {product.name} ({_dec_str(stock)} {product.unit} left)",
        ref_now + timedelta(hours=12),
        kind="follow_up",
        description=f"Reorder level: {_dec_str(threshold)}. Suggested reorder qty: {_dec_str(product.reorder_qty)}.",
        lead_times_minutes=[240],
        priority="high",
        source_ref=source_ref,
    )
    product.low_stock_watch_id = watch.id
    return watch.id


async def _validate_image_doc(session: AsyncSession, user_id: str, doc_id: str | None) -> str | None:
    if not doc_id or not doc_id.strip():
        return None
    clean = doc_id.strip()
    try:
        from steer.documents.models import DocumentRecord

        doc = await session.get(DocumentRecord, clean)
        if doc is None or doc.user_id != user_id:
            raise ValueError(f"Document '{clean}' not found for product image.")
    except ImportError:
        pass
    return clean


async def create_or_update_product(
    session: AsyncSession,
    user_id: str,
    name: str,
    *,
    product_id: str | None = None,
    sku: str | None = None,
    barcode: str | None = None,
    category: str = "general",
    unit: str = "unit",
    cost: Any = None,
    cost_cents: int | None = None,
    unit_price: Any = None,
    unit_price_cents: int | None = None,
    initial_stock: Any = None,
    reorder_level: Any = None,
    reorder_qty: Any = None,
    preferred_supplier_id: str | None = None,
    aliases: list[str] | None = None,
    description: str | None = None,
    image_document_id: str | None = None,
    image_url: str | None = None,
    pack_unit: str | None = None,
    pack_size: Any = None,
    pack_price: Any = None,
    pack_price_cents: int | None = None,
    variants: list[dict[str, Any]] | None = None,
    price_tiers: list[dict[str, Any]] | None = None,
) -> ShopProduct:
    """Create a new product or update non-price fields (agent price updates go via apply_price_change)."""
    clean_name = name.strip()
    if not clean_name:
        raise ValueError("Product name cannot be empty.")

    prof = await get_or_create_profile(session, user_id)
    cost_c = amount_to_cents(cost, amount_cents=cost_cents, field_name="cost") if (cost is not None or cost_cents is not None) else None
    price_c = amount_to_cents(unit_price, amount_cents=unit_price_cents, field_name="unit_price") if (unit_price is not None or unit_price_cents is not None) else None
    pack_price_c = (
        amount_to_cents(pack_price, amount_cents=pack_price_cents, field_name="pack_price")
        if (pack_price is not None or pack_price_cents is not None)
        else None
    )
    pack_sz = to_decimal(pack_size, allow_zero=False, field_name="pack_size") if pack_size is not None else None
    img_doc = await _validate_image_doc(session, user_id, image_document_id) if image_document_id is not None else None
    norm_vars = normalize_variants(variants) if variants is not None else None
    norm_tiers = normalize_price_tiers(price_tiers) if price_tiers is not None else None

    prod: ShopProduct | None = None
    if product_id:
        prod = await session.get(ShopProduct, product_id)
        if prod is None or prod.user_id != user_id:
            raise ValueError(f"Product '{product_id}' not found.")

    if prod is None:
        qty = to_decimal(initial_stock, allow_zero=True, field_name="initial_stock") if initial_stock is not None else Decimal("0")
        r_lvl = to_decimal(reorder_level, field_name="reorder_level") if reorder_level is not None else to_decimal(prof.low_stock_default)
        r_qty = to_decimal(reorder_qty, allow_zero=False, field_name="reorder_qty") if reorder_qty is not None else Decimal("20")
        prod = ShopProduct(
            user_id=user_id,
            name=clean_name,
            sku=sku.strip() if sku else None,
            barcode=barcode.strip() if barcode else None,
            category=(category or "general").strip().lower(),
            unit=(unit or "unit").strip().lower(),
            cost_cents=cost_c or 0,
            unit_price_cents=price_c or 0,
            stock_qty=qty,
            reorder_level=r_lvl,
            reorder_qty=r_qty,
            preferred_supplier_id=preferred_supplier_id,
            aliases=[a.strip() for a in (aliases or []) if a and a.strip()],
            description=description.strip() if description else None,
            image_document_id=img_doc,
            image_url=image_url.strip() if image_url else None,
            pack_unit=pack_unit.strip().lower() if pack_unit else None,
            pack_size=pack_sz if pack_sz is not None else Decimal("1"),
            pack_price_cents=pack_price_c,
            variants=norm_vars if norm_vars is not None else [],
            price_tiers=norm_tiers if norm_tiers is not None else [],
            active=True,
        )
        session.add(prod)
        await session.flush()
        if qty > Decimal("0"):
            session.add(
                ShopStockMovement(
                    user_id=user_id,
                    product_id=prod.id,
                    movement_type="stock_in",
                    qty_delta=qty,
                    qty_after=qty,
                    unit_cost_cents=prod.cost_cents,
                    reference_type="initial_stock",
                    notes="Opening inventory",
                )
            )
    else:
        prod.name = clean_name
        if sku is not None:
            prod.sku = sku.strip() or None
        if barcode is not None:
            prod.barcode = barcode.strip() or None
        if category:
            prod.category = category.strip().lower()
        if unit:
            prod.unit = unit.strip().lower()
        if cost_c is not None:
            prod.cost_cents = cost_c
        if reorder_level is not None:
            prod.reorder_level = to_decimal(reorder_level, field_name="reorder_level")
        if reorder_qty is not None:
            prod.reorder_qty = to_decimal(reorder_qty, allow_zero=False, field_name="reorder_qty")
        if preferred_supplier_id is not None:
            prod.preferred_supplier_id = preferred_supplier_id or None
        if aliases is not None:
            prod.aliases = [a.strip() for a in aliases if a and a.strip()]
        if description is not None:
            prod.description = description.strip() or None
        if image_document_id is not None:
            prod.image_document_id = img_doc
        if image_url is not None:
            prod.image_url = image_url.strip() or None
        if pack_unit is not None:
            prod.pack_unit = pack_unit.strip().lower() or None
        if pack_sz is not None:
            prod.pack_size = pack_sz
        if pack_price_c is not None:
            prod.pack_price_cents = pack_price_c
        if norm_vars is not None:
            prod.variants = norm_vars
        if norm_tiers is not None:
            prod.price_tiers = norm_tiers
        prod.updated_at = utcnow()

    await _sync_low_stock_watch(session, user_id, prod)
    await session.flush()
    return prod


async def find_product_and_variant_by_barcode(
    session: AsyncSession, user_id: str, barcode: str
) -> tuple[ShopProduct, dict[str, Any] | None] | None:
    """Resolve an exact product or variant barcode."""
    code = barcode.strip()
    if not code:
        return None
    direct = await session.scalar(
        select(ShopProduct).where(
            ShopProduct.user_id == user_id,
            ShopProduct.barcode == code,
            ShopProduct.active.is_(True),
        )
    )
    if direct is not None:
        return direct, None
    active_prods = list(
        (await session.scalars(select(ShopProduct).where(ShopProduct.user_id == user_id, ShopProduct.active.is_(True)))).all()
    )
    for p in active_prods:
        for v in p.variants or []:
            if str(v.get("barcode") or "").strip() == code:
                return p, v
    return None


async def get_product_by_barcode(session: AsyncSession, user_id: str, barcode: str) -> ShopProduct | None:
    hit = await find_product_and_variant_by_barcode(session, user_id, barcode)
    return hit[0] if hit else None


async def list_products(
    session: AsyncSession,
    user_id: str,
    *,
    category: str | None = None,
    low_stock_only: bool = False,
    out_of_stock_only: bool = False,
    stock_status: str | None = None,
    q: str | None = None,
    sort: str | None = None,
    active_only: bool = True,
) -> list[ShopProduct]:
    stmt = select(ShopProduct).where(ShopProduct.user_id == user_id)
    if active_only:
        stmt = stmt.where(ShopProduct.active.is_(True))
    if category:
        stmt = stmt.where(ShopProduct.category == category.strip().lower())
    rows = list((await session.scalars(stmt.order_by(ShopProduct.name.asc()))).all())
    if low_stock_only:
        rows = [r for r in rows if to_decimal(r.stock_qty) <= to_decimal(r.reorder_level)]
    if out_of_stock_only:
        rows = [r for r in rows if to_decimal(r.stock_qty) <= Decimal("0")]
    if stock_status:
        st = stock_status.strip().lower()
        if st == "out_of_stock":
            rows = [r for r in rows if to_decimal(r.stock_qty) <= Decimal("0")]
        elif st == "low_stock":
            rows = [r for r in rows if Decimal("0") < to_decimal(r.stock_qty) <= to_decimal(r.reorder_level)]
        elif st == "in_stock":
            rows = [r for r in rows if to_decimal(r.stock_qty) > Decimal("0")]
        else:
            raise ValueError("stock_status must be 'in_stock', 'low_stock', or 'out_of_stock'.")
    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            r
            for r in rows
            if needle in r.name.lower()
            or needle in (r.sku or "").lower()
            or needle in (r.barcode or "").lower()
            or needle in (r.category or "").lower()
            or any(needle in a.lower() for a in (r.aliases or []))
            or any(
                needle in str(v.get("name") or "").lower()
                or needle in str(v.get("sku") or "").lower()
                or needle in str(v.get("barcode") or "").lower()
                for v in (r.variants or [])
            )
        ]
    if sort:
        skey = sort.strip().lower()
        if skey == "stock_asc":
            rows.sort(key=lambda r: (to_decimal(r.stock_qty), r.name.lower()))
        elif skey == "stock_desc":
            rows.sort(key=lambda r: (-to_decimal(r.stock_qty), r.name.lower()))
        elif skey == "price_asc":
            rows.sort(key=lambda r: (r.unit_price_cents, r.name.lower()))
        elif skey == "price_desc":
            rows.sort(key=lambda r: (-r.unit_price_cents, r.name.lower()))
    return rows


async def lookup_product(
    session: AsyncSession,
    user_id: str,
    query: str,
    *,
    limit: int = 5,
    min_score: float = 0.35,
) -> dict[str, Any]:
    """Exact (id/barcode/sku) or fuzzy product lookup across name, SKU, barcode, variants, and aliases."""
    q_raw = query.strip()
    if not q_raw:
        raise ValueError("Search query cannot be empty.")
    ql = q_raw.lower()
    products = await list_products(session, user_id, active_only=True)

    exact: ShopProduct | None = None
    scored: list[tuple[float, ShopProduct]] = []

    for p in products:
        v_barcodes = [str(v.get("barcode") or "").lower() for v in (p.variants or []) if v.get("barcode")]
        v_skus = [str(v.get("sku") or "").lower() for v in (p.variants or []) if v.get("sku")]
        v_names = [str(v.get("name") or "").lower() for v in (p.variants or []) if v.get("name")]
        if (
            p.id == q_raw
            or (p.barcode and p.barcode.lower() == ql)
            or (p.sku and p.sku.lower() == ql)
            or ql in v_barcodes
            or ql in v_skus
        ):
            exact = p
            scored.append((1.0, p))
            continue

        candidates = [p.name.lower()] + [a.lower() for a in (p.aliases or [])] + v_names + v_skus
        if p.sku:
            candidates.append(p.sku.lower())
        best = 0.0
        for cand in candidates:
            if cand == ql:
                best = max(best, 0.99)
                exact = exact or p
            elif ql in cand:
                best = max(best, 0.85)
            else:
                q_tokens = set(re.findall(r"[a-z0-9]+", ql))
                c_tokens = set(re.findall(r"[a-z0-9]+", cand))
                overlap = (len(q_tokens & c_tokens) / max(1, len(q_tokens))) * 0.8 if q_tokens else 0.0
                seq = difflib.SequenceMatcher(None, ql, cand).ratio()
                best = max(best, overlap, seq)
        if best >= min_score:
            scored.append((round(best, 3), p))

    scored.sort(key=lambda pair: (-pair[0], pair[1].name))
    top = scored[: max(1, limit)]
    best_match = exact or (top[0][1] if top and top[0][0] >= 0.55 else None)
    return {
        "query": q_raw,
        "best_match": best_match.to_dict() if best_match else None,
        "matches": [{"score": sc, **p.to_dict()} for sc, p in top],
    }


async def record_stock_movement(
    session: AsyncSession,
    user_id: str,
    product_id: str,
    movement_type: str,
    quantity_delta: Any,
    *,
    unit_cost_cents: int | None = None,
    reference_type: str | None = None,
    reference_id: str | None = None,
    notes: str | None = None,
    allow_negative: bool = False,
    batch_code: str | None = None,
    expires_at: str | datetime | None = None,
) -> tuple[ShopProduct, ShopStockMovement]:
    mtype = movement_type.strip().lower()
    if mtype not in VALID_MOVEMENT_TYPES:
        raise ValueError(f"movement_type must be one of {VALID_MOVEMENT_TYPES}.")

    prod = await session.scalar(
        select(ShopProduct).where(ShopProduct.id == product_id).with_for_update()
    )
    if prod is None or prod.user_id != user_id:
        raise ValueError(f"Product '{product_id}' not found.")

    delta = to_signed_decimal(quantity_delta, field_name="quantity_delta")
    if mtype in ("stock_in", "return") and delta < Decimal("0"):
        delta = abs(delta)
    elif mtype in ("sale", "waste") and delta > Decimal("0"):
        delta = -delta

    raw_qty = prod.stock_qty
    new_qty = to_decimal(raw_qty) + delta
    if new_qty < Decimal("0") and not allow_negative:
        raise ValueError(
            f"Insufficient stock for '{prod.name}': available {_dec_str(raw_qty)}, requested {_dec_str(abs(delta))}."
        )

    now_ts = utcnow()
    upd_vals: dict[str, Any] = {"stock_qty": new_qty, "updated_at": now_ts}
    if mtype == "stock_in" and unit_cost_cents is not None and unit_cost_cents >= 0:
        upd_vals["cost_cents"] = int(unit_cost_cents)
    res = await session.execute(
        update(ShopProduct)
        .where(
            ShopProduct.id == prod.id,
            ShopProduct.user_id == user_id,
            ShopProduct.stock_qty == raw_qty,
        )
        .values(**upd_vals)
    )
    if (res.rowcount or 0) != 1:
        raise ShopConflictError(f"Concurrent stock update detected for '{prod.name}'; please retry.")
    await session.refresh(prod, attribute_names=["stock_qty", "cost_cents", "updated_at"])

    mv = ShopStockMovement(
        user_id=user_id,
        product_id=prod.id,
        movement_type=mtype,
        qty_delta=delta,
        qty_after=new_qty,
        unit_cost_cents=unit_cost_cents,
        reference_type=reference_type,
        reference_id=reference_id,
        notes=notes,
    )
    session.add(mv)
    await _sync_low_stock_watch(session, user_id, prod)
    await session.flush()

    if mtype == "stock_in" and (batch_code or expires_at):
        await record_batch_stock_in(
            session,
            user_id,
            prod.id,
            delta,
            batch_code=batch_code,
            expires_at=expires_at,
            unit_cost_cents=unit_cost_cents if unit_cost_cents is not None else prod.cost_cents,
            notes=notes,
            move_stock=False,
        )

    return prod, mv


# ---------------------------------------------------------------------------
# Price History & Promotions (APPROVAL gated for changes/publishing in tools)
# ---------------------------------------------------------------------------


async def apply_price_change(
    session: AsyncSession,
    user_id: str,
    product_id: str,
    *,
    new_price: Any = None,
    new_price_cents: int | None = None,
    reason: str | None = None,
) -> dict[str, Any]:
    prod = await session.get(ShopProduct, product_id)
    if prod is None or prod.user_id != user_id:
        raise ValueError(f"Product '{product_id}' not found.")

    next_cents = amount_to_cents(new_price, amount_cents=new_price_cents, field_name="new_price")
    hist = ShopPriceHistory(
        user_id=user_id,
        product_id=prod.id,
        old_price_cents=prod.unit_price_cents,
        new_price_cents=next_cents,
        reason=reason,
    )
    session.add(hist)
    prod.unit_price_cents = next_cents
    prod.updated_at = utcnow()
    await session.flush()
    return {"product": prod.to_dict(), "price_history": hist.to_dict()}


async def create_promotion(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    kind: str = "pct_off",
    discount_value: Any = "10",
    promo_code: str | None = None,
    min_spend: Any = None,
    min_spend_cents: int | None = None,
    buy_qty: int | None = None,
    get_qty: int | None = None,
    auto_apply: bool = False,
    product_ids: list[str] | None = None,
    category: str | None = None,
    starts_at: str | datetime | None = None,
    ends_at: str | datetime | None = None,
) -> ShopPromotion:
    clean = title.strip()
    if not clean:
        raise ValueError("Promotion title cannot be empty.")
    k = kind.strip().lower()
    if k not in VALID_PROMO_KINDS:
        raise ValueError(f"Promotion kind must be one of {VALID_PROMO_KINDS}.")
    allow_zero_val = k == "bogo"
    val = to_decimal(discount_value, allow_zero=allow_zero_val, field_name="discount_value")
    if k == "bogo" and val == Decimal("0"):
        val = Decimal("100")
    if k in ("pct_off", "bogo") and val > Decimal("100"):
        raise ValueError("Percentage promotion cannot exceed 100.")

    code_norm = promo_code.strip().upper() if promo_code and promo_code.strip() else None
    if code_norm:
        dup = await session.scalar(
            select(ShopPromotion).where(
                ShopPromotion.user_id == user_id,
                ShopPromotion.promo_code == code_norm,
                ShopPromotion.active.is_(True),
            )
        )
        if dup is not None:
            raise ValueError(f"Active promo code '{code_norm}' already exists.")

    min_c = (
        amount_to_cents(min_spend, amount_cents=min_spend_cents, field_name="min_spend")
        if (min_spend is not None or min_spend_cents is not None)
        else 0
    )

    promo = ShopPromotion(
        user_id=user_id,
        title=clean,
        kind=k,
        discount_value=val,
        promo_code=code_norm,
        min_spend_cents=min_c,
        buy_qty=int(buy_qty) if buy_qty is not None else None,
        get_qty=int(get_qty) if get_qty is not None else None,
        auto_apply=bool(auto_apply),
        product_ids=list(product_ids or []),
        category=category.strip().lower() if category else None,
        starts_at=parse_dt(starts_at, end_of_day=False),
        ends_at=parse_dt(ends_at, end_of_day=True),
        published=False,
        active=True,
    )
    session.add(promo)
    await session.flush()
    return promo


async def publish_listing(
    session: AsyncSession,
    user_id: str,
    *,
    promotion_id: str | None = None,
    title: str | None = None,
    product_ids: list[str] | None = None,
    category: str | None = None,
    in_stock_only: bool = False,
    limit: int = 100,
    include_order_intake: bool = True,
) -> dict[str, Any]:
    """Publish a promotional listing / public shoppable catalog share card (APPROVAL tool)."""
    promo: ShopPromotion | None = None
    if promotion_id:
        promo = await session.get(ShopPromotion, promotion_id)
        if promo is None or promo.user_id != user_id:
            raise ValueError(f"Promotion '{promotion_id}' not found.")

    items: list[ShopProduct] = []
    pids = list(product_ids or (promo.product_ids if promo else []) or [])
    if pids:
        items = [p for pid in pids if (p := await session.get(ShopProduct, pid)) and p.user_id == user_id and p.active]
    else:
        cat_filter = category or (promo.category if promo else None)
        items = (await list_products(session, user_id, category=cat_filter, active_only=True))[: max(1, min(limit, 500))]
    if in_stock_only:
        items = [p for p in items if to_decimal(p.stock_qty) > Decimal("0")]

    active_promos = await list_promotions(session, user_id, active_only=True, include_expired=False)
    share_title = (title or (promo.title if promo else "Store Catalog Listing")).strip()
    share_code: str | None = None
    share_info: dict[str, Any] | None = None
    from steer.education.sharing import create_share

    prof = await get_or_create_profile(session, user_id)
    item_cards: list[dict[str, Any]] = []
    for p in items:
        p_prev = compute_product_promo_preview(p, active_promos)
        item_cards.append(
            {
                "product_id": p.id,
                "name": p.name,
                "description": p.description,
                "category": p.category,
                "unit": p.unit,
                "unit_price_cents": p.unit_price_cents,
                "promo_price_cents": p_prev["promo_price_cents"] if p_prev else None,
                "promo_badge": (p_prev.get("badge") or p_prev.get("title")) if p_prev else None,
                "in_stock": to_decimal(p.stock_qty) > 0,
                "stock_qty": _dec_str(p.stock_qty),
                "image_document_id": p.image_document_id,
                "image_url": p.image_url,
                "pack_unit": p.pack_unit,
                "pack_size": _dec_str(p.pack_size or Decimal("1")),
                "pack_price_cents": p.pack_price_cents,
                "variants": p.variants or [],
                "price_tiers": p.price_tiers or [],
            }
        )
    payload: dict[str, Any] = {
        "shop_name": prof.shop_name,
        "currency": prof.currency,
        "opening_hours": prof.opening_hours,
        "address": prof.address,
        "support_phone": prof.support_phone,
        "support_email": prof.support_email,
        "items": item_cards,
    }
    if include_order_intake:
        payload["order_intake_endpoint"] = "/v1/shop/catalog-orders"
    share_info = await create_share(
        session,
        user_id,
        "classroom_broadcast",
        f"{prof.shop_name}: {share_title}",
        payload=payload,
    )
    share_code = share_info.get("code")
    if not share_code:
        raise RuntimeError("Failed to create catalog share code.")

    if promo is not None:
        promo.published = True
        promo.share_code = share_code
        await session.flush()

    return {
        "published": True,
        "title": share_title,
        "item_count": len(items),
        "promotion": promo.to_dict() if promo else None,
        "share_code": share_code,
        "share": share_info,
    }


# ---------------------------------------------------------------------------
# Customers, Credit Ledger & Contacts Link
# ---------------------------------------------------------------------------


async def upsert_shop_customer(
    session: AsyncSession,
    user_id: str,
    name: str,
    *,
    customer_id: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    credit_limit: Any = None,
    credit_limit_cents: int | None = None,
    tier: str | None = None,
    notes: str | None = None,
    link_contact: bool = True,
) -> ShopCustomer:
    clean = name.strip()
    if not clean:
        raise ValueError("Customer name cannot be empty.")

    norm_tier: str | None = None
    if tier is not None and tier.strip():
        norm_tier = tier.strip().lower()
        if norm_tier not in VALID_CUSTOMER_TIERS:
            raise ValueError(f"Customer tier must be one of {VALID_CUSTOMER_TIERS}.")

    limit_c = (
        amount_to_cents(credit_limit, amount_cents=credit_limit_cents, field_name="credit_limit")
        if (credit_limit is not None or credit_limit_cents is not None)
        else None
    )

    cust: ShopCustomer | None = None
    if customer_id:
        cust = await session.get(ShopCustomer, customer_id)
        if cust is None or cust.user_id != user_id:
            raise ValueError(f"Customer '{customer_id}' not found.")
    elif phone or email:
        all_custs = list((await session.scalars(select(ShopCustomer).where(ShopCustomer.user_id == user_id))).all())
        n_phone = _norm_contact(phone) if phone else ""
        n_email = (email or "").strip().lower()
        for existing in all_custs:
            if (n_email and (existing.email or "").lower() == n_email) or (n_phone and _norm_contact(existing.phone) == n_phone):
                cust = existing
                break

    if cust is None:
        cust = ShopCustomer(
            user_id=user_id,
            name=clean,
            phone=phone.strip() if phone else None,
            email=email.strip().lower() if email else None,
            credit_limit_cents=limit_c or 0,
            credit_balance_cents=0,
            tier=norm_tier or "retail",
            notes=notes,
        )
        session.add(cust)
        await session.flush()
    else:
        cust.name = clean
        if phone is not None:
            cust.phone = phone.strip() or None
        if email is not None:
            cust.email = email.strip().lower() or None
        if limit_c is not None:
            cust.credit_limit_cents = limit_c
        if norm_tier is not None:
            cust.tier = norm_tier
        if notes is not None:
            cust.notes = notes
        cust.updated_at = utcnow()

    if link_contact:
        contact = await add_or_update_contact(
            session,
            user_id,
            cust.name,
            roles=["customer"],
            email=cust.email,
            phone=cust.phone,
            notes=cust.notes,
        )
        cust.contact_id = contact.id

    await session.flush()
    return cust


async def _sync_customer_credit_watch(
    session: AsyncSession,
    user_id: str,
    customer: ShopCustomer,
    *,
    overdue_days: int,
    now: datetime | None = None,
) -> str | None:
    ref_now = _ref_now(now)
    if customer.credit_balance_cents <= 0:
        if customer.credit_watch_id:
            await resolve_watch(session, user_id, customer.credit_watch_id, advance_recurring=False)
            customer.credit_watch_id = None
        return None

    due_at = (customer.last_credit_at or ref_now) + timedelta(days=max(1, overdue_days))
    source_ref = f"shop:credit:{customer.id}"
    amt_str = f"{Decimal(customer.credit_balance_cents) / Decimal('100'):.2f}"
    existing = (
        await session.get(WatchRule, customer.credit_watch_id)
        if customer.credit_watch_id
        else await session.scalar(
            select(WatchRule).where(
                WatchRule.user_id == user_id,
                WatchRule.source_ref == source_ref,
                WatchRule.status == "active",
            )
        )
    )
    if existing is not None and existing.status == "active":
        existing.title = f"Customer credit due: {customer.name} ({amt_str})"
        existing.updated_at = ref_now
        customer.credit_watch_id = existing.id
        return existing.id

    watch = await create_watch(
        session,
        user_id,
        f"Customer credit due: {customer.name} ({amt_str})",
        due_at,
        kind="follow_up",
        description=f"Outstanding customer credit balance: {amt_str}.",
        lead_times_minutes=[1440],
        priority="high",
        source_ref=source_ref,
    )
    customer.credit_watch_id = watch.id
    return watch.id


async def record_customer_credit_payment(
    session: AsyncSession,
    user_id: str,
    customer_id: str,
    *,
    amount: Any = None,
    amount_cents: int | None = None,
    payment_method: str = "cash",
    notes: str | None = None,
    now: datetime | None = None,
) -> ShopCustomer:
    cust = await session.scalar(
        select(ShopCustomer).where(ShopCustomer.id == customer_id).with_for_update()
    )
    if cust is None or cust.user_id != user_id:
        raise ValueError(f"Customer '{customer_id}' not found.")
    paid = amount_to_cents(amount, amount_cents=amount_cents, field_name="amount")
    if paid <= 0:
        raise ValueError("Payment amount must be positive.")
    pm = (payment_method or "cash").strip().lower()
    if pm not in VALID_PAYMENT_METHODS:
        raise ValueError(f"payment_method must be one of {VALID_PAYMENT_METHODS}.")
    ref_now = _ref_now(now)
    prev_bal = int(cust.credit_balance_cents or 0)
    next_bal = max(0, prev_bal - paid)
    res = await session.execute(
        update(ShopCustomer)
        .where(
            ShopCustomer.id == cust.id,
            ShopCustomer.user_id == user_id,
            ShopCustomer.credit_balance_cents == prev_bal,
        )
        .values(credit_balance_cents=next_bal, updated_at=ref_now)
    )
    if (res.rowcount or 0) != 1:
        raise ShopConflictError(f"Concurrent credit update detected for customer '{cust.name}'; please retry.")
    await session.refresh(cust, attribute_names=["credit_balance_cents", "updated_at"])
    pay_rec = ShopCreditPayment(
        user_id=user_id,
        customer_id=cust.id,
        amount_cents=paid,
        payment_method=pm,
        notes=notes,
        paid_at=ref_now,
    )
    session.add(pay_rec)
    prof = await get_or_create_profile(session, user_id)
    await _sync_customer_credit_watch(session, user_id, cust, overdue_days=prof.overdue_credit_days, now=ref_now)
    await session.flush()
    return cust


async def list_debtors(
    session: AsyncSession,
    user_id: str,
    *,
    overdue_only: bool = False,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    ref_now = _ref_now(now)
    prof = await get_or_create_profile(session, user_id)
    cutoff = ref_now - timedelta(days=prof.overdue_credit_days)
    custs = list(
        (
            await session.scalars(
                select(ShopCustomer)
                .where(ShopCustomer.user_id == user_id, ShopCustomer.credit_balance_cents > 0)
                .order_by(ShopCustomer.credit_balance_cents.desc())
            )
        ).all()
    )
    out: list[dict[str, Any]] = []
    for c in custs:
        last_cr = _ref_now(c.last_credit_at) if c.last_credit_at else ref_now
        is_overdue = last_cr <= cutoff
        if overdue_only and not is_overdue:
            continue
        out.append({**c.to_dict(), "overdue": is_overdue, "overdue_threshold_days": prof.overdue_credit_days})
    return out


async def draft_customer_or_supplier_message(
    session: AsyncSession,
    user_id: str,
    *,
    recipient_type: str,
    recipient_id: str,
    body_text: str | None = None,
    channel: str = "email",
) -> dict[str, Any]:
    """Prepare a customer payment reminder or supplier message inside message_drafts."""
    rtype = recipient_type.strip().lower()
    if rtype == "customer":
        rec = await session.get(ShopCustomer, recipient_id)
        if rec is None or rec.user_id != user_id:
            raise ValueError(f"Customer '{recipient_id}' not found.")
        dest = rec.email or rec.phone
        prof = await get_or_create_profile(session, user_id)
        bal = f"{Decimal(rec.credit_balance_cents) / Decimal('100'):.2f} {prof.currency}"
        subject = f"{prof.shop_name}: Friendly balance reminder"
        msg_body = body_text or f"Hi {rec.name},\n\nFriendly reminder of your open balance of {bal} at {prof.shop_name}. Please let us know when you plan to settle.\n\nThank you!"
    elif rtype == "supplier":
        rec = await session.get(ShopSupplier, recipient_id)
        if rec is None or rec.user_id != user_id:
            raise ValueError(f"Supplier '{recipient_id}' not found.")
        dest = rec.email or rec.phone
        prof = await get_or_create_profile(session, user_id)
        subject = f"{prof.shop_name}: Stock inquiry"
        msg_body = body_text or f"Hello {rec.contact_name or rec.name},\n\nCould you confirm availability and pricing for our upcoming restock order?\n\nBest regards,\n{prof.shop_name}"
    else:
        raise ValueError("recipient_type must be 'customer' or 'supplier'.")

    draft = await messaging.create_draft(session, user_id, msg_body, channel, dest, subject)
    return {"draft": draft.to_dict(), "recipient_type": rtype, "recipient_id": recipient_id, "send_requires_approval": True}


async def send_customer_or_supplier_message(
    session: AsyncSession,
    user_id: str,
    *,
    draft_id: str | None = None,
    recipient_type: str | None = None,
    recipient_id: str | None = None,
    body_text: str | None = None,
    channel: str = "email",
    adapter: NotificationDeliveryAdapter | None = None,
    outbound: Any = None,
) -> dict[str, Any]:
    """Approved dispatch of a customer/supplier message (called only via Permission.APPROVAL tool)."""
    if outbound is None:
        raise ValueError("Message delivery isn't available yet, so nothing was sent. The draft is kept.")

    if draft_id:
        draft_row = await session.scalar(
            select(Draft).where(Draft.id == draft_id, Draft.user_id == user_id)
        )
        if draft_row is None:
            raise ValueError(f"Draft '{draft_id}' not found.")
        eff_channel = draft_row.channel or channel
        summary_target = draft_row.recipient or draft_row.subject or "recipient"
        sent_text = draft_row.body
    else:
        if not recipient_type or not recipient_id:
            raise ValueError("Provide draft_id OR both recipient_type and recipient_id.")
        prep = await draft_customer_or_supplier_message(
            session, user_id, recipient_type=recipient_type, recipient_id=recipient_id, body_text=body_text, channel=channel
        )
        draft_id = str(prep["draft"]["id"])
        eff_channel = prep["draft"].get("channel") or channel
        summary_target = prep["draft"].get("recipient") or recipient_id
        sent_text = prep["draft"].get("body") or ""

    result = await outbound.enqueue(session, user_id, draft_id)
    status_val = str(result.get("status") or ("queued" if result.get("sent") else "queued"))

    await send_notification(
        session,
        user_id,
        f"Shop message {status_val} ({eff_channel})",
        f"To {summary_target} ({status_val}): {sent_text[:140]}",
        category="shop",
        priority="normal",
        source_engine="shop",
        adapter=adapter,
    )
    await session.flush()
    return {**result, "queued": status_val == "queued"}


# ---------------------------------------------------------------------------
# POS Sales, Discounts, Credit & Profit
# ---------------------------------------------------------------------------


def _compute_sale_fingerprint(
    items: list[dict[str, Any]],
    *,
    customer_id: str | None,
    payment_method: str,
    amount_paid: Any,
    amount_paid_cents: int | None,
    discount: Any,
    discount_cents: int | None,
    discount_pct: Any,
    promotion_id: str | None,
    promo_code: str | None,
    auto_apply_promos: bool,
    allow_negative: bool,
) -> str:
    norm_items: list[dict[str, Any]] = []
    for raw in items:
        qty_val = raw.get("qty", raw.get("quantity", "1"))
        try:
            qty_norm = _dec_str(to_decimal(qty_val, allow_zero=False))
        except Exception:
            qty_norm = str(qty_val)
        up_cents = (
            amount_to_cents(raw.get("unit_price"), amount_cents=raw.get("unit_price_cents"))
            if (raw.get("unit_price") is not None or raw.get("unit_price_cents") is not None)
            else None
        )
        ld_cents = (
            amount_to_cents(raw.get("line_discount"), amount_cents=raw.get("line_discount_cents"))
            if (raw.get("line_discount") is not None or raw.get("line_discount_cents") is not None)
            else 0
        )
        norm_items.append(
            {
                "product_id": str(raw.get("product_id") or ""),
                "barcode": str(raw.get("barcode") or ""),
                "sku": str(raw.get("sku") or ""),
                "query": str(raw.get("query") or raw.get("name") or ""),
                "variant": str(raw.get("variant_id") or raw.get("variant") or ""),
                "unit_mode": str(raw.get("unit_mode") or ""),
                "qty": qty_norm,
                "unit_price_cents": up_cents,
                "line_discount_cents": ld_cents,
            }
        )
    paid_c = (
        amount_to_cents(amount_paid, amount_cents=amount_paid_cents)
        if (amount_paid is not None or amount_paid_cents is not None)
        else None
    )
    disc_c = (
        amount_to_cents(discount, amount_cents=discount_cents)
        if (discount is not None or discount_cents is not None)
        else 0
    )
    disc_pct_s = (
        _dec_str(to_decimal(discount_pct, allow_zero=True))
        if discount_pct is not None
        else None
    )
    canonical = {
        "items": norm_items,
        "customer_id": customer_id or "",
        "payment_method": payment_method,
        "amount_paid_cents": paid_c,
        "discount_cents": disc_c,
        "discount_pct": disc_pct_s,
        "promotion_id": promotion_id or "",
        "promo_code": (promo_code or "").strip().upper(),
        "auto_apply_promos": bool(auto_apply_promos),
        "allow_negative": bool(allow_negative),
    }
    return hashlib.sha256(
        json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()


async def record_sale(
    session: AsyncSession,
    user_id: str,
    items: list[dict[str, Any]],
    *,
    customer_id: str | None = None,
    cashier_name: str | None = None,
    payment_method: str = "cash",
    amount_paid: Any = None,
    amount_paid_cents: int | None = None,
    discount: Any = None,
    discount_cents: int | None = None,
    discount_pct: Any = None,
    promotion_id: str | None = None,
    promo_code: str | None = None,
    auto_apply_promos: bool = True,
    allow_negative: bool = False,
    sale_number: str | None = None,
    operation_id: str | None = None,
    notes: str | None = None,
    now: datetime | None = None,
) -> ShopSale:
    """Record a multi-line POS sale with variants, packs, wholesale tiers, promos, batches, credit & shift update."""
    if not items:
        raise ValueError("Sale requires at least one item.")
    pm = payment_method.strip().lower()
    if pm not in VALID_PAYMENT_METHODS:
        raise ValueError(f"payment_method must be one of {VALID_PAYMENT_METHODS}.")

    clean_sale_num = (sale_number or "").strip() or None
    clean_op_id = (operation_id or "").strip() or (f"sale_num:{clean_sale_num}" if clean_sale_num else None)
    req_fp = _compute_sale_fingerprint(
        items,
        customer_id=customer_id,
        payment_method=pm,
        amount_paid=amount_paid,
        amount_paid_cents=amount_paid_cents,
        discount=discount,
        discount_cents=discount_cents,
        discount_pct=discount_pct,
        promotion_id=promotion_id,
        promo_code=promo_code,
        auto_apply_promos=auto_apply_promos,
        allow_negative=allow_negative,
    )
    if clean_op_id is not None or clean_sale_num is not None:
        conds = []
        if clean_op_id is not None:
            conds.append(ShopSale.operation_id == clean_op_id)
        if clean_sale_num is not None:
            conds.append(ShopSale.sale_number == clean_sale_num)
        existing_sale = await session.scalar(
            select(ShopSale).where(ShopSale.user_id == user_id, or_(*conds))
        )
        if existing_sale is not None:
            if existing_sale.request_fingerprint and existing_sale.request_fingerprint != req_fp:
                raise ValueError(
                    f"Sale operation '{operation_id or clean_sale_num}' was already used with different checkout parameters."
                )
            return existing_sale

    ref_now = _ref_now(now)
    prof = await get_or_create_profile(session, user_id)

    if promotion_id:
        promo_chk = await session.get(ShopPromotion, promotion_id)
        if promo_chk is None or promo_chk.user_id != user_id or not promo_chk.active:
            raise ValueError(f"Promotion '{promotion_id}' not found or inactive.")
    if promo_code and promo_code.strip():
        code_norm = promo_code.strip().upper()
        code_chk = await session.scalar(
            select(ShopPromotion).where(
                ShopPromotion.user_id == user_id,
                ShopPromotion.promo_code == code_norm,
            )
        )
        if code_chk is None or not code_chk.active:
            raise ValueError(f"Promo code '{code_norm}' not found or inactive.")

    customer: ShopCustomer | None = None
    if customer_id:
        customer = await session.scalar(
            select(ShopCustomer).where(ShopCustomer.id == customer_id).with_for_update()
        )
        if customer is None or customer.user_id != user_id:
            raise ValueError(f"Customer '{customer_id}' not found.")
    customer_tier = (customer.tier or "retail") if customer else "retail"

    active_shift = await session.scalar(
        select(ShopShift)
        .where(ShopShift.user_id == user_id, ShopShift.status == "open")
        .order_by(ShopShift.opened_at.desc())
        .with_for_update()
    )

    sale_num = clean_sale_num or _new_code("SALE")
    sale = ShopSale(
        user_id=user_id,
        sale_number=sale_num,
        operation_id=clean_op_id,
        request_fingerprint=req_fp,
        customer_id=customer.id if customer else None,
        shift_id=active_shift.id if active_shift else None,
        cashier_name=cashier_name.strip() if cashier_name and cashier_name.strip() else None,
        status="completed",
        payment_method=pm,
        notes=notes,
        sold_at=ref_now,
    )
    session.add(sale)
    await session.flush()

    subtotal = 0
    total_cogs = 0
    line_dicts: list[dict[str, Any]] = []

    for idx, raw_item in enumerate(items, start=1):
        prod: ShopProduct | None = None
        variant: dict[str, Any] | None = None
        if raw_item.get("product_id"):
            prod = await session.get(ShopProduct, str(raw_item["product_id"]))
            if prod is not None and prod.user_id != user_id:
                prod = None
        elif raw_item.get("barcode"):
            hit = await find_product_and_variant_by_barcode(session, user_id, str(raw_item["barcode"]))
            if hit is not None:
                prod, variant = hit
        elif raw_item.get("query") or raw_item.get("name") or raw_item.get("sku"):
            q_term = str(raw_item.get("query") or raw_item.get("name") or raw_item.get("sku"))
            res = await lookup_product(session, user_id, q_term, limit=1)
            if res["best_match"]:
                prod = await session.get(ShopProduct, res["best_match"]["id"])

        if prod is None:
            raise ValueError(f"Line {idx}: matching product not found.")

        vref = raw_item.get("variant_id") or raw_item.get("variant")
        if variant is None and vref:
            variant = match_product_variant(prod, str(vref))
            if variant is None:
                raise ValueError(f"Line {idx}: variant '{vref}' not found on '{prod.name}'.")

        qty = to_decimal(raw_item.get("qty", raw_item.get("quantity", "1")), allow_zero=False, field_name=f"line {idx} qty")
        pricing = resolve_line_pricing(
            prod,
            qty=qty,
            customer_tier=customer_tier,
            variant=variant,
            unit_mode=raw_item.get("unit_mode"),
            explicit_unit_price=raw_item.get("unit_price"),
            explicit_unit_price_cents=raw_item.get("unit_price_cents"),
        )
        unit_price_c = int(pricing["unit_price_cents"])
        base_cost_c = int(pricing["base_unit_cost_cents"])
        pack_used = pricing["pack_size_used"]
        stock_deduct = pricing["stock_deduct"]
        sold_unit = pricing["sold_unit"]
        tier_applied = pricing["tier_applied"]

        gross_line = mul_cents_decimal(unit_price_c, qty)
        line_disc = (
            amount_to_cents(raw_item.get("line_discount"), amount_cents=raw_item.get("line_discount_cents"), field_name="line_discount")
            if (raw_item.get("line_discount") is not None or raw_item.get("line_discount_cents") is not None)
            else 0
        )
        line_disc = min(gross_line, line_disc)
        net_line = gross_line - line_disc
        cogs = mul_cents_decimal(base_cost_c, stock_deduct)
        line_profit = net_line - cogs

        await record_stock_movement(
            session,
            user_id,
            prod.id,
            "sale",
            -stock_deduct,
            reference_type="sale",
            reference_id=sale.id,
            notes=f"POS {sale_num}",
            allow_negative=allow_negative,
        )
        if variant is not None and variant.get("id"):
            adjust_variant_stock(prod, str(variant["id"]), -stock_deduct)
            await session.flush()
        batches_consumed = await consume_batches_fefo(
            session,
            user_id,
            prod.id,
            stock_deduct,
            now=ref_now,
        )

        line_id = new_id()
        line_name = f"{prod.name} ({variant['name']})" if variant else prod.name
        line_sku = (variant.get("sku") if variant and variant.get("sku") else prod.sku)
        sale_line = ShopSaleLine(
            id=line_id,
            user_id=user_id,
            sale_id=sale.id,
            product_id=prod.id,
            variant_id=variant.get("id") if variant else None,
            variant_name=variant.get("name") if variant else None,
            sku=line_sku,
            name=line_name,
            quantity=qty,
            pack_size_used=pack_used,
            unit_price_cents=unit_price_c,
            line_discount_cents=line_disc,
            line_total_cents=net_line,
            unit_cost_cents=base_cost_c,
            profit_cents=line_profit,
            tier_applied=tier_applied,
        )
        session.add(sale_line)

        subtotal += net_line
        total_cogs += cogs
        line_dicts.append(
            {
                "line_id": line_id,
                "product_id": prod.id,
                "variant_id": variant.get("id") if variant else None,
                "variant_name": variant.get("name") if variant else None,
                "category": prod.category,
                "sku": line_sku,
                "name": line_name,
                "unit": sold_unit,
                "qty": _dec_str(qty),
                "pack_size_used": _dec_str(pack_used),
                "unit_price_cents": unit_price_c,
                "line_discount_cents": line_disc,
                "line_total_cents": net_line,
                "unit_cost_cents": base_cost_c,
                "line_cogs_cents": cogs,
                "tier_applied": tier_applied,
                "batches_consumed": batches_consumed,
            }
        )

    order_disc = 0
    if discount is not None or discount_cents is not None:
        order_disc += amount_to_cents(discount, amount_cents=discount_cents, field_name="discount")
    if discount_pct is not None:
        order_disc += pct_of_cents(subtotal, to_decimal(discount_pct, allow_zero=True, field_name="discount_pct"))

    promo_disc, applied_promos = await evaluate_checkout_promotions(
        session,
        user_id,
        [{**ld, "net_line_cents": ld["line_total_cents"]} for ld in line_dicts],
        subtotal,
        promotion_id=promotion_id,
        promo_code=promo_code,
        auto_apply_promos=auto_apply_promos,
        now=ref_now,
    )
    order_disc = min(subtotal, order_disc + promo_disc)

    taxable = subtotal - order_disc
    tax_c = int(
        ((Decimal(taxable) * Decimal(int(prof.tax_rate_bps))) / Decimal("10000")).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
    )
    total = taxable + tax_c

    if amount_paid is not None or amount_paid_cents is not None:
        paid_c = amount_to_cents(amount_paid, amount_cents=amount_paid_cents, field_name="amount_paid")
    elif pm == "credit":
        paid_c = 0
    else:
        paid_c = total

    paid_c = min(paid_c, total)
    credit_added = total - paid_c

    if credit_added > 0:
        if customer is None:
            raise ValueError("A customer_id is required when any portion of a sale is on credit.")
        prev_bal = int(customer.credit_balance_cents or 0)
        next_bal = prev_bal + credit_added
        if customer.credit_limit_cents > 0 and next_bal > customer.credit_limit_cents:
            raise ValueError(
                f"Credit limit exceeded for '{customer.name}': balance would be {next_bal} cents vs limit {customer.credit_limit_cents} cents."
            )
        cust_res = await session.execute(
            update(ShopCustomer)
            .where(
                ShopCustomer.id == customer.id,
                ShopCustomer.user_id == user_id,
                ShopCustomer.credit_balance_cents == prev_bal,
            )
            .values(credit_balance_cents=next_bal, last_credit_at=ref_now, updated_at=ref_now)
        )
        if (cust_res.rowcount or 0) != 1:
            raise ShopConflictError(f"Concurrent credit update detected for customer '{customer.name}'; please retry.")
        await session.refresh(customer, attribute_names=["credit_balance_cents", "last_credit_at", "updated_at"])
        await _sync_customer_credit_watch(session, user_id, customer, overdue_days=prof.overdue_credit_days, now=ref_now)

    sale.lines = line_dicts
    sale.subtotal_cents = subtotal
    sale.discount_cents = order_disc
    sale.tax_cents = tax_c
    sale.total_cents = total
    sale.amount_paid_cents = paid_c
    sale.credit_added_cents = credit_added
    sale.cost_of_goods_cents = total_cogs
    sale.profit_cents = taxable - total_cogs
    sale.applied_promotions = applied_promos
    sale.status = "credit_open" if credit_added > 0 else "completed"
    sale.updated_at = ref_now

    if active_shift is not None:
        cash_add = paid_c if pm == "cash" else 0
        shift_res = await session.execute(
            update(ShopShift)
            .where(
                ShopShift.id == active_shift.id,
                ShopShift.user_id == user_id,
                ShopShift.status == "open",
            )
            .values(
                sales_count=ShopShift.sales_count + 1,
                revenue_cents=ShopShift.revenue_cents + total,
                gross_profit_cents=ShopShift.gross_profit_cents + sale.profit_cents,
                expected_cash_cents=ShopShift.expected_cash_cents + cash_add,
            )
        )
        if (shift_res.rowcount or 0) != 1:
            raise ShopConflictError("Concurrent shift update detected while recording sale; please retry.")
        await session.refresh(
            active_shift,
            attribute_names=["sales_count", "revenue_cents", "gross_profit_cents", "expected_cash_cents"],
        )

    await session.flush()
    return sale


# ---------------------------------------------------------------------------
# Suppliers, Purchase Orders & OCR Supplier Receipt -> Stock-In
# ---------------------------------------------------------------------------


async def upsert_supplier(
    session: AsyncSession,
    user_id: str,
    name: str,
    *,
    contact_name: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    lead_time_days: int = 3,
    notes: str | None = None,
) -> ShopSupplier:
    clean = name.strip()
    if not clean:
        raise ValueError("Supplier name cannot be empty.")
    sup = await session.scalar(
        select(ShopSupplier).where(ShopSupplier.user_id == user_id, ShopSupplier.name == clean)
    )
    if sup is None:
        sup = ShopSupplier(
            user_id=user_id,
            name=clean,
            contact_name=contact_name,
            phone=phone,
            email=email.strip().lower() if email else None,
            lead_time_days=max(0, int(lead_time_days)),
            notes=notes,
        )
        session.add(sup)
        await session.flush()
    else:
        if contact_name is not None:
            sup.contact_name = contact_name
        if phone is not None:
            sup.phone = phone
        if email is not None:
            sup.email = email.strip().lower() or None
        sup.lead_time_days = max(0, int(lead_time_days))
        if notes is not None:
            sup.notes = notes
        sup.updated_at = utcnow()

    contact = await add_or_update_contact(
        session, user_id, sup.name, roles=["supplier"], email=sup.email, phone=sup.phone, notes=sup.notes
    )
    sup.contact_id = contact.id
    await session.flush()
    return sup


async def create_purchase_order(
    session: AsyncSession,
    user_id: str,
    supplier_id: str,
    items: list[dict[str, Any]],
    *,
    notes: str | None = None,
) -> ShopPurchaseOrder:
    sup = await session.get(ShopSupplier, supplier_id)
    if sup is None or sup.user_id != user_id:
        raise ValueError(f"Supplier '{supplier_id}' not found.")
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
            else (prod.cost_cents if prod else 0)
        )
        total_c += mul_cents_decimal(unit_cost_c, qty)
        po_items.append(
            {
                "product_id": prod.id if prod else None,
                "sku": prod.sku if prod else it.get("sku"),
                "name": str(it.get("name") or (prod.name if prod else "")).strip() or f"Item {idx}",
                "qty": _dec_str(qty),
                "unit_cost_cents": unit_cost_c,
            }
        )

    po = ShopPurchaseOrder(
        user_id=user_id,
        supplier_id=sup.id,
        po_number=_new_code("PO"),
        status="draft",
        items=po_items,
        total_cents=total_c,
        expected_at=utcnow() + timedelta(days=sup.lead_time_days),
        notes=notes,
    )
    session.add(po)
    await session.flush()
    return po


async def submit_purchase_order(
    session: AsyncSession,
    user_id: str,
    po_id: str,
    *,
    adapter: NotificationDeliveryAdapter | None = None,
) -> ShopPurchaseOrder:
    """Place an external supplier purchase order (APPROVAL tool)."""
    po = await session.scalar(
        select(ShopPurchaseOrder).where(ShopPurchaseOrder.id == po_id).with_for_update()
    )
    if po is None or po.user_id != user_id:
        raise ValueError(f"Purchase order '{po_id}' not found.")
    if po.status != "draft":
        raise ValueError(f"Purchase order '{po.po_number}' is '{po.status}', expected 'draft'.")
    now_ts = utcnow()
    po_res = await session.execute(
        update(ShopPurchaseOrder)
        .where(
            ShopPurchaseOrder.id == po.id,
            ShopPurchaseOrder.user_id == user_id,
            ShopPurchaseOrder.status == "draft",
        )
        .values(status="ordered", approved_at=now_ts, updated_at=now_ts)
    )
    if (po_res.rowcount or 0) != 1:
        raise ShopConflictError(f"Concurrent update detected on purchase order '{po.po_number}'; please retry.")
    await session.refresh(po, attribute_names=["status", "approved_at", "updated_at"])
    await send_notification(
        session,
        user_id,
        f"Purchase order sent: {po.po_number}",
        f"{len(po.items)} line(s) submitted to supplier ({po.total_cents} cents).",
        category="shop",
        priority="normal",
        source_engine="shop",
        adapter=adapter,
    )
    await session.flush()
    return po


async def receive_purchase_order(
    session: AsyncSession,
    user_id: str,
    po_id: str,
    *,
    received_items: list[dict[str, Any]] | None = None,
    close_short: bool = False,
    record_finance_expense: bool = True,
    gateway: Any = None,
) -> dict[str, Any]:
    """Receive PO goods (full or partial/backordered with optional batches) + optionally log finance expense."""
    po = await session.scalar(
        select(ShopPurchaseOrder).where(ShopPurchaseOrder.id == po_id).with_for_update()
    )
    if po is None or po.user_id != user_id:
        raise ValueError(f"Purchase order '{po_id}' not found.")
    if po.status in ("received", "cancelled"):
        raise ValueError(f"Purchase order '{po.po_number}' cannot be received (status: '{po.status}').")

    prev_status = po.status
    prev_updated_at = po.updated_at
    updated_lines = [dict(ln) for ln in (po.items or [])]
    movements: list[dict[str, Any]] = []
    expense_value_c = 0

    async def _ensure_line_product(line: dict[str, Any]) -> str:
        pid = line.get("product_id")
        if pid:
            return str(pid)
        prod = await create_or_update_product(
            session,
            user_id,
            str(line.get("name") or "Restocked Item"),
            sku=line.get("sku"),
            cost_cents=int(line.get("unit_cost_cents") or 0),
            unit_price_cents=int((int(line.get("unit_cost_cents") or 0) * 130) // 100),
            initial_stock="0",
        )
        line["product_id"] = prod.id
        return prod.id

    if received_items is None:
        for line in updated_lines:
            ordered_q = to_decimal(line.get("qty") or "1", allow_zero=True)
            prev_rec = to_decimal(line.get("received_qty") or "0", allow_zero=True)
            prev_dmg = to_decimal(line.get("damaged_qty") or "0", allow_zero=True)
            rem_q = max(Decimal("0"), ordered_q - prev_rec - prev_dmg)
            if rem_q <= Decimal("0"):
                continue
            pid = await _ensure_line_product(line)
            unit_cost_c = int(line.get("unit_cost_cents") or 0)
            _, mv = await record_stock_movement(
                session,
                user_id,
                pid,
                "stock_in",
                rem_q,
                unit_cost_cents=unit_cost_c,
                reference_type="purchase_order",
                reference_id=po.id,
                notes=f"Received {po.po_number}",
                batch_code=line.get("batch_code"),
                expires_at=line.get("expires_at"),
            )
            movements.append(mv.to_dict())
            line["received_qty"] = _dec_str(prev_rec + rem_q)
            expense_value_c += mul_cents_decimal(unit_cost_c, rem_q)
        po_next_status = "received"
        po_received_at = utcnow()
    else:
        if not received_items:
            raise ValueError("Provide at least one item in received_items or omit it for full receipt.")
        for idx, raw in enumerate(received_items, start=1):
            r_pid = str(raw.get("product_id") or "").strip()
            r_sku = str(raw.get("sku") or "").strip().lower()
            r_name = str(raw.get("name") or "").strip().lower()
            matched_line: dict[str, Any] | None = None
            for ln in updated_lines:
                if r_pid and str(ln.get("product_id") or "") == r_pid:
                    matched_line = ln
                    break
                if r_sku and str(ln.get("sku") or "").strip().lower() == r_sku:
                    matched_line = ln
                    break
                if r_name and str(ln.get("name") or "").strip().lower() == r_name:
                    matched_line = ln
                    break
            if matched_line is None:
                raise ValueError(f"Received item {idx} does not match any line on PO '{po.po_number}'.")

            rec_q = to_decimal(raw.get("received_qty", raw.get("qty", "0")), allow_zero=True, field_name=f"line {idx} received_qty")
            dmg_q = to_decimal(raw.get("damaged_qty", "0"), allow_zero=True, field_name=f"line {idx} damaged_qty")
            if rec_q == Decimal("0") and dmg_q == Decimal("0"):
                raise ValueError(f"Received item {idx} must have received_qty > 0 or damaged_qty > 0.")

            prev_rec = to_decimal(matched_line.get("received_qty") or "0", allow_zero=True)
            prev_dmg = to_decimal(matched_line.get("damaged_qty") or "0", allow_zero=True)
            unit_cost_c = (
                amount_to_cents(raw.get("unit_cost"), amount_cents=raw.get("unit_cost_cents"), field_name="unit_cost")
                if (raw.get("unit_cost") is not None or raw.get("unit_cost_cents") is not None)
                else int(matched_line.get("unit_cost_cents") or 0)
            )
            if rec_q > Decimal("0"):
                pid = await _ensure_line_product(matched_line)
                _, mv = await record_stock_movement(
                    session,
                    user_id,
                    pid,
                    "stock_in",
                    rec_q,
                    unit_cost_cents=unit_cost_c,
                    reference_type="purchase_order",
                    reference_id=po.id,
                    notes=raw.get("notes") or f"Partial/Batch receipt {po.po_number}",
                    batch_code=raw.get("batch_code"),
                    expires_at=raw.get("expires_at"),
                )
                movements.append(mv.to_dict())
                expense_value_c += mul_cents_decimal(unit_cost_c, rec_q)

            matched_line["received_qty"] = _dec_str(prev_rec + rec_q)
            if dmg_q > Decimal("0") or prev_dmg > Decimal("0"):
                matched_line["damaged_qty"] = _dec_str(prev_dmg + dmg_q)

        all_done = all(
            to_decimal(ln.get("qty") or "0", allow_zero=True)
            <= to_decimal(ln.get("received_qty") or "0", allow_zero=True)
            + to_decimal(ln.get("damaged_qty") or "0", allow_zero=True)
            for ln in updated_lines
        )
        if all_done or close_short:
            po_next_status = "received"
            po_received_at = utcnow()
        else:
            po_next_status = "partially_received"
            po_received_at = po.received_at

    now_ts = utcnow()
    po_res = await session.execute(
        update(ShopPurchaseOrder)
        .where(
            ShopPurchaseOrder.id == po.id,
            ShopPurchaseOrder.user_id == user_id,
            ShopPurchaseOrder.status == prev_status,
            ShopPurchaseOrder.updated_at == prev_updated_at,
        )
        .values(
            status=po_next_status,
            received_at=po_received_at,
            items=updated_lines,
            updated_at=now_ts,
        )
    )
    if (po_res.rowcount or 0) != 1:
        raise ShopConflictError(f"Concurrent receipt detected on purchase order '{po.po_number}'; please retry.")
    await session.refresh(po, attribute_names=["status", "received_at", "items", "updated_at"])

    expense_amt = expense_value_c if expense_value_c > 0 else (po.total_cents if received_items is None else 0)
    expense_out: dict[str, Any] | None = None
    if record_finance_expense and expense_amt > 0:
        sup = await session.get(ShopSupplier, po.supplier_id)
        exp = await record_shop_expense(
            session,
            user_id,
            merchant=sup.name if sup else f"Supplier PO {po.po_number}",
            amount_cents=expense_amt,
            category="inventory",
            description=f"Received PO {po.po_number}",
            supplier_id=po.supplier_id,
            gateway=gateway,
        )
        expense_out = exp.to_dict()

    backorders = [
        {
            "product_id": ln.get("product_id"),
            "name": ln.get("name"),
            "ordered_qty": str(ln.get("qty")),
            "received_qty": str(ln.get("received_qty") or "0"),
            "damaged_qty": str(ln.get("damaged_qty") or "0"),
            "remaining_qty": _dec_str(
                max(
                    Decimal("0"),
                    to_decimal(ln.get("qty") or "0", allow_zero=True)
                    - to_decimal(ln.get("received_qty") or "0", allow_zero=True)
                    - to_decimal(ln.get("damaged_qty") or "0", allow_zero=True),
                )
            ),
        }
        for ln in updated_lines
        if to_decimal(ln.get("qty") or "0", allow_zero=True)
        > to_decimal(ln.get("received_qty") or "0", allow_zero=True)
        + to_decimal(ln.get("damaged_qty") or "0", allow_zero=True)
    ]

    await session.flush()
    return {
        "purchase_order": po.to_dict(),
        "movements": movements,
        "expense": expense_out,
        "backorders": backorders,
    }


def _parse_receipt_lines(raw_text: str) -> list[dict[str, Any]]:
    """Parse supplier receipt lines like '10x Sugar 1kg @ 2.50' or 'Sugar 1kg qty:10 cost:25.00'."""
    parsed: list[dict[str, Any]] = []
    for raw in raw_text.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(
            r"^(?P<qty>\d+(?:\.\d+)?)\s*[xX*]?\s+(?P<name>[A-Za-z0-9 _\-/().]+?)(?:\s*[@:]\s*[$£€₦]?(?P<price>\d+(?:\.\d{1,2})?))?$",
            line,
        )
        if not m:
            continue
        name = m.group("name").strip()
        if name.lower().startswith(("total", "subtotal", "tax", "vat", "receipt", "date", "invoice")):
            continue
        qty = m.group("qty")
        unit_price_val = m.group("price") or "0"
        parsed.append({"name": name, "qty": qty, "unit_cost": unit_price_val})
    return parsed


async def stock_in_from_supplier_receipt(
    session: AsyncSession,
    user_id: str,
    *,
    ocr_scan_id: str | None = None,
    receipt_text: str | None = None,
    items: list[dict[str, Any]] | None = None,
    supplier_name: str | None = None,
    record_finance_expense: bool = True,
    gateway: Any = None,
) -> dict[str, Any]:
    """Ingest a supplier receipt (from OCR scan structured/text or text) -> stock_in + shop/finance expense."""
    scan: OcrScan | None = None
    total_override_cents: int | None = None
    text_blob = (receipt_text or "").strip()

    if ocr_scan_id:
        scan = await session.get(OcrScan, ocr_scan_id)
        if scan is None or scan.user_id != user_id:
            raise ValueError(f"OCR scan '{ocr_scan_id}' not found.")
        supplier_name = supplier_name or scan.merchant
        total_override_cents = scan.total_cents
        text_blob = text_blob or (scan.raw_text or "")
        if not items and scan.structured_json:
            try:
                struct = json.loads(scan.structured_json)
                raw_lines = struct.get("line_items") or []
                if raw_lines:
                    items = [
                        {
                            "name": it.get("description") or it.get("name"),
                            "qty": it.get("quantity") or it.get("qty") or "1",
                            "unit_cost_cents": it.get("unit_price_cents"),
                            "unit_cost": it.get("unit_cost"),
                            "total_cents": it.get("total_cents"),
                            "sku": it.get("sku"),
                            "barcode": it.get("barcode"),
                        }
                        for it in raw_lines
                        if (it.get("description") or it.get("name"))
                    ]
            except json.JSONDecodeError:
                pass

    parsed_items = list(items or []) or _parse_receipt_lines(text_blob)
    if not parsed_items:
        raise ValueError("No stock line items could be extracted from receipt.")

    sup: ShopSupplier | None = None
    if supplier_name and supplier_name.strip():
        sup = await upsert_supplier(session, user_id, supplier_name.strip())

    prof = await get_or_create_profile(session, user_id)
    stocked: list[dict[str, Any]] = []
    computed_total = 0

    for line in parsed_items:
        name = str(line.get("name") or "").strip()
        if not name:
            continue
        qty = to_decimal(line.get("qty", "1"), allow_zero=False, field_name="receipt qty")
        unit_cost_c = 0
        if line.get("unit_cost_cents") is not None:
            unit_cost_c = int(line["unit_cost_cents"])
        elif line.get("unit_cost") is not None:
            unit_cost_c = amount_to_cents(line["unit_cost"], field_name="unit_cost")
        elif line.get("total_cents") is not None:
            unit_cost_c = int((Decimal(int(line["total_cents"])) / qty).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        computed_total += mul_cents_decimal(unit_cost_c, qty)

        prod: ShopProduct | None = None
        if line.get("product_id"):
            prod = await session.get(ShopProduct, str(line["product_id"]))
            if prod is not None and prod.user_id != user_id:
                prod = None
        if prod is None and line.get("barcode"):
            prod = await get_product_by_barcode(session, user_id, str(line["barcode"]))
        if prod is None:
            match = await lookup_product(session, user_id, str(line.get("sku") or name), limit=1, min_score=0.72)
            if match["best_match"]:
                prod = await session.get(ShopProduct, match["best_match"]["id"])

        created = False
        if prod is None:
            default_retail = int((Decimal(unit_cost_c) * Decimal("1.30")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)) if unit_cost_c else 0
            prod = await create_or_update_product(
                session,
                user_id,
                name,
                sku=line.get("sku"),
                barcode=line.get("barcode"),
                cost_cents=unit_cost_c,
                unit_price_cents=default_retail,
                initial_stock="0",
                preferred_supplier_id=sup.id if sup else None,
            )
            created = True

        prod, mv = await record_stock_movement(
            session,
            user_id,
            prod.id,
            "stock_in",
            qty,
            unit_cost_cents=unit_cost_c if unit_cost_c > 0 else None,
            reference_type="supplier_receipt",
            reference_id=scan.id if scan else None,
            notes=f"Supplier receipt ({supplier_name or 'unspecified'})",
        )
        stocked.append({"product_id": prod.id, "name": prod.name, "created": created, "qty_added": _dec_str(qty), "stock_after": _dec_str(prod.stock_qty), "movement_id": mv.id})

    expense_amount = total_override_cents if (total_override_cents and total_override_cents > 0) else computed_total
    expense_row: ShopExpense | None = None
    if record_finance_expense and expense_amount > 0:
        expense_row = await record_shop_expense(
            session,
            user_id,
            merchant=supplier_name or "Supplier Receipt",
            amount_cents=expense_amount,
            currency=scan.currency if scan else prof.currency,
            category="inventory",
            description=f"Supplier stock-in ({len(stocked)} item(s))",
            supplier_id=sup.id if sup else None,
            ocr_scan_id=scan.id if scan else None,
            gateway=gateway,
        )

    await session.flush()
    return {
        "ocr_scan_id": scan.id if scan else None,
        "supplier_id": sup.id if sup else None,
        "items_stocked": stocked,
        "total_cents": expense_amount,
        "expense": expense_row.to_dict() if expense_row else None,
    }


# ---------------------------------------------------------------------------
# Shop Expenses Linked to Finance
# ---------------------------------------------------------------------------


async def record_shop_expense(
    session: AsyncSession,
    user_id: str,
    *,
    merchant: str,
    amount: Any = None,
    amount_cents: int | None = None,
    category: str = "inventory",
    currency: str | None = None,
    description: str | None = None,
    supplier_id: str | None = None,
    ocr_scan_id: str | None = None,
    gateway: Any = None,
) -> ShopExpense:
    prof = await get_or_create_profile(session, user_id)
    cents = amount_to_cents(amount, amount_cents=amount_cents, field_name="amount")
    if cents <= 0:
        raise ValueError("Expense amount must be positive.")
    cur = (currency or prof.currency).strip().upper()
    fin = await add_expense(
        session,
        user_id,
        merchant.strip() or "Shop Supplier",
        cents,
        category=category or "inventory",
        description=description,
        entry_type="expense",
        currency=cur,
        source="shop",
        gateway=gateway,
    )
    row = ShopExpense(
        user_id=user_id,
        merchant=merchant.strip() or "Shop Supplier",
        category=(category or "inventory").strip().lower(),
        amount_cents=cents,
        currency=cur,
        description=description,
        finance_expense_id=fin.id,
        supplier_id=supplier_id,
        ocr_scan_id=ocr_scan_id,
    )
    session.add(row)
    await session.flush()
    return row


# ---------------------------------------------------------------------------
# CSV Import & Export
# ---------------------------------------------------------------------------


async def import_products_csv(session: AsyncSession, user_id: str, csv_text: str) -> dict[str, Any]:
    """Import or update shop products from CSV (name,sku,barcode,category,unit,cost,price,stock,reorder_level)."""
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        raise ValueError("CSV must contain a header row.")

    created_or_updated: list[str] = []
    for raw_row in reader:
        row = {str(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
        name = row.get("name") or row.get("product")
        if not name:
            continue
        existing: ShopProduct | None = None
        if row.get("barcode"):
            existing = await get_product_by_barcode(session, user_id, row["barcode"])
        if existing is None and row.get("sku"):
            existing = await session.scalar(
                select(ShopProduct).where(ShopProduct.user_id == user_id, ShopProduct.sku == row["sku"])
            )
        p = await create_or_update_product(
            session,
            user_id,
            name,
            product_id=existing.id if existing else None,
            sku=row.get("sku") or None,
            barcode=row.get("barcode") or None,
            category=row.get("category") or "general",
            unit=row.get("unit") or "unit",
            cost=row.get("cost") or "0",
            unit_price=row.get("price") or row.get("unit_price") or "0",
            initial_stock=row.get("stock") or row.get("stock_qty") or "0",
            reorder_level=row.get("reorder_level") or None,
        )
        if existing is None:
            p.unit_price_cents = amount_to_cents(row.get("price") or row.get("unit_price") or "0", field_name="price")
        created_or_updated.append(p.id)

    await session.flush()
    return {"imported_count": len(created_or_updated), "product_ids": created_or_updated}


_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _csv_cell(val: Any) -> str:
    """Neutralize spreadsheet formula triggers in text CSV cells."""
    text = "" if val is None else str(val)
    if not text:
        return ""
    if text[0] in _CSV_FORMULA_PREFIXES or text.lstrip()[:1] in _CSV_FORMULA_PREFIXES:
        return "'" + text
    return text


async def export_products_csv(session: AsyncSession, user_id: str) -> str:
    products = await list_products(session, user_id, active_only=True)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "name", "sku", "barcode", "category", "unit", "cost", "price", "stock_qty", "reorder_level"])
    for p in products:
        writer.writerow([
            _csv_cell(p.id),
            _csv_cell(p.name),
            _csv_cell(p.sku or ""),
            _csv_cell(p.barcode or ""),
            _csv_cell(p.category),
            _csv_cell(p.unit),
            f"{Decimal(p.cost_cents) / Decimal('100'):.2f}",
            f"{Decimal(p.unit_price_cents) / Decimal('100'):.2f}",
            _dec_str(p.stock_qty),
            _dec_str(p.reorder_level),
        ])
    return buf.getvalue()


async def export_sales_csv(session: AsyncSession, user_id: str, *, limit: int = 500) -> str:
    sales = list(
        (
            await session.scalars(
                select(ShopSale).where(ShopSale.user_id == user_id).order_by(ShopSale.sold_at.desc()).limit(limit)
            )
        ).all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["sale_number", "sold_at", "status", "payment_method", "subtotal", "discount", "tax", "total", "paid", "credit_added", "profit"])
    for s in sales:
        fmt = lambda c: f"{Decimal(c) / Decimal('100'):.2f}"
        writer.writerow([
            _csv_cell(s.sale_number),
            _csv_cell(s.sold_at.isoformat() if s.sold_at else ""),
            _csv_cell(s.status),
            _csv_cell(s.payment_method),
            fmt(s.subtotal_cents),
            fmt(s.discount_cents),
            fmt(s.tax_cents),
            fmt(s.total_cents),
            fmt(s.amount_paid_cents),
            fmt(s.credit_added_cents),
            fmt(s.profit_cents),
        ])
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Shifts, EOD Report, Watchers & Briefing Provider
# ---------------------------------------------------------------------------


async def open_shift(
    session: AsyncSession,
    user_id: str,
    *,
    opened_by: str = "Owner",
    opening_float: Any = "0",
    opening_float_cents: int | None = None,
) -> ShopShift:
    existing = await session.scalar(
        select(ShopShift).where(ShopShift.user_id == user_id, ShopShift.status == "open").with_for_update()
    )
    if existing is not None:
        raise ValueError("An open shift already exists; close it first.")
    fl_c = amount_to_cents(opening_float, amount_cents=opening_float_cents, field_name="opening_float")
    shift = ShopShift(
        user_id=user_id,
        opened_by=opened_by.strip() or "Owner",
        status="open",
        opening_float_cents=fl_c,
        expected_cash_cents=fl_c,
    )
    session.add(shift)
    await session.flush()
    return shift


async def close_shift(
    session: AsyncSession,
    user_id: str,
    *,
    shift_id: str | None = None,
    closing_cash: Any = None,
    closing_cash_cents: int | None = None,
) -> ShopShift:
    shift = (
        await session.scalar(select(ShopShift).where(ShopShift.id == shift_id).with_for_update())
        if shift_id
        else await session.scalar(
            select(ShopShift)
            .where(ShopShift.user_id == user_id, ShopShift.status == "open")
            .order_by(ShopShift.opened_at.desc())
            .with_for_update()
        )
    )
    if shift is None or shift.user_id != user_id:
        raise ValueError("No open shop shift found.")
    if shift.status == "closed":
        raise ValueError("Shift is already closed.")

    counted_c = (
        amount_to_cents(closing_cash, amount_cents=closing_cash_cents, field_name="closing_cash")
        if (closing_cash is not None or closing_cash_cents is not None)
        else shift.expected_cash_cents
    )
    variance_c = counted_c - shift.expected_cash_cents
    closed_ts = utcnow()
    summary_txt = (
        f"Closed shift ({shift.sales_count} sale(s)): revenue {shift.revenue_cents} cents, "
        f"profit {shift.gross_profit_cents} cents, cash variance {variance_c} cents."
    )
    shift_res = await session.execute(
        update(ShopShift)
        .where(
            ShopShift.id == shift.id,
            ShopShift.user_id == user_id,
            ShopShift.status == "open",
        )
        .values(
            closing_cash_cents=counted_c,
            cash_variance_cents=variance_c,
            status="closed",
            closed_at=closed_ts,
            summary=summary_txt,
        )
    )
    if (shift_res.rowcount or 0) != 1:
        raise ShopConflictError("Shift was concurrently closed; please retry.")
    await session.refresh(
        shift,
        attribute_names=["closing_cash_cents", "cash_variance_cents", "status", "closed_at", "summary"],
    )
    await session.flush()
    return shift


async def get_today_summary(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    ref_now = _ref_now(now)
    day_start = ref_now.replace(hour=0, minute=0, second=0, microsecond=0)
    prof = await get_or_create_profile(session, user_id)

    all_sales = list(
        (
            await session.scalars(
                select(ShopSale)
                .where(ShopSale.user_id == user_id, ShopSale.sold_at >= day_start)
                .order_by(ShopSale.sold_at.desc())
            )
        ).all()
    )
    sales = [s for s in all_sales if s.status != "voided"]
    returns = list(
        (
            await session.scalars(
                select(ShopSaleReturn).where(
                    ShopSaleReturn.user_id == user_id,
                    ShopSaleReturn.created_at >= day_start,
                )
            )
        ).all()
    )
    non_void_returns = [r for r in returns if r.kind != "void"]
    refunds_today = sum(r.refund_cents for r in non_void_returns)
    revenue = sum(s.total_cents for s in sales) - refunds_today
    profit = sum(s.profit_cents for s in sales) - sum(r.profit_reversed_cents for r in non_void_returns)
    credit_added = sum(s.credit_added_cents for s in sales)
    low_stock = await list_products(session, user_id, low_stock_only=True)
    out_of_stock = [p for p in low_stock if to_decimal(p.stock_qty) <= Decimal("0")]
    debtors = await list_debtors(session, user_id, overdue_only=False, now=ref_now)
    overdue = [d for d in debtors if d["overdue"]]

    from .operations import list_batches

    expiring_batches = await list_batches(session, user_id, expiring_within_days=7, include_expired=True, open_only=True, now=ref_now)
    open_shift = await session.scalar(
        select(ShopShift)
        .where(ShopShift.user_id == user_id, ShopShift.status == "open")
        .order_by(ShopShift.opened_at.desc())
    )

    return {
        "date": day_start.date().isoformat(),
        "shop_name": prof.shop_name,
        "currency": prof.currency,
        "active_shift": open_shift.to_dict() if open_shift else None,
        "sales_count": len(sales),
        "voided_count": len(all_sales) - len(sales),
        "refunds_today_cents": refunds_today,
        "revenue_cents": revenue,
        "net_revenue_cents": revenue,
        "gross_profit_cents": profit,
        "credit_added_today_cents": credit_added,
        "total_credit_owed_cents": sum(int(d["credit_balance_cents"]) for d in debtors),
        "low_stock_count": len(low_stock),
        "low_stock_items": [
            {"id": p.id, "name": p.name, "stock_qty": _dec_str(p.stock_qty), "reorder_qty": _dec_str(p.reorder_qty)}
            for p in low_stock[:10]
        ],
        "out_of_stock_count": len(out_of_stock),
        "out_of_stock_items": [
            {"id": p.id, "name": p.name, "stock_qty": _dec_str(p.stock_qty), "reorder_qty": _dec_str(p.reorder_qty)}
            for p in out_of_stock[:10]
        ],
        "expiring_batches_count": len(expiring_batches),
        "overdue_debtors_count": len(overdue),
        "overdue_debtors": overdue[:10],
    }


async def check_shop_watchers(
    session: AsyncSession,
    user_id: str,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    ref_now = _ref_now(now)
    prof = await get_or_create_profile(session, user_id)
    low_stock = await list_products(session, user_id, low_stock_only=True)
    for p in low_stock:
        await _sync_low_stock_watch(session, user_id, p, now=ref_now)

    debtors = list(
        (await session.scalars(select(ShopCustomer).where(ShopCustomer.user_id == user_id, ShopCustomer.credit_balance_cents > 0))).all()
    )
    for c in debtors:
        await _sync_customer_credit_watch(session, user_id, c, overdue_days=prof.overdue_credit_days, now=ref_now)

    expiry_watched = await sync_expiry_watches(session, user_id, warn_days=7, now=ref_now)

    await session.flush()
    return {
        "low_stock_count": len(low_stock),
        "debtors_watched": len(debtors),
        "expiry_batches_watched": expiry_watched,
    }


async def shop_briefing_section_provider(
    session: AsyncSession,
    user_id: str,
    now: datetime,
) -> dict[str, Any]:
    """Provide EOD/today shop KPIs to steer.briefing when shop data exists."""
    has_products = await session.scalar(select(ShopProduct.id).where(ShopProduct.user_id == user_id).limit(1))
    has_sales = await session.scalar(select(ShopSale.id).where(ShopSale.user_id == user_id).limit(1))
    if not has_products and not has_sales:
        return {}
    return await get_today_summary(session, user_id, now=now)


async def delete_shop_entity(session: AsyncSession, user_id: str, entity_type: str, entity_id: str) -> dict[str, Any]:
    """Soft/hard delete a product, customer, or supplier (APPROVAL tool)."""
    et = entity_type.strip().lower()
    if et == "product":
        p = await session.get(ShopProduct, entity_id)
        if p is None or p.user_id != user_id:
            raise ValueError(f"Product '{entity_id}' not found.")
        p.active = False
        await _sync_low_stock_watch(session, user_id, p)
        await session.flush()
        return {"deleted": True, "entity_type": "product", "id": entity_id}
    if et == "customer":
        c = await session.get(ShopCustomer, entity_id)
        if c is None or c.user_id != user_id:
            raise ValueError(f"Customer '{entity_id}' not found.")
        if c.credit_balance_cents > 0:
            raise ValueError("Cannot delete a customer with an open credit balance.")
        await session.delete(c)
        await session.flush()
        return {"deleted": True, "entity_type": "customer", "id": entity_id}
    if et == "supplier":
        s_row = await session.get(ShopSupplier, entity_id)
        if s_row is None or s_row.user_id != user_id:
            raise ValueError(f"Supplier '{entity_id}' not found.")
        await session.delete(s_row)
        await session.flush()
        return {"deleted": True, "entity_type": "supplier", "id": entity_id}
    raise ValueError("entity_type must be 'product', 'customer', or 'supplier'.")


# ---------------------------------------------------------------------------
# READ-ONLY Customer Support Lookups (Strictly Scoped; No Cross-Customer Data)
# ---------------------------------------------------------------------------


async def support_lookup_order_status(
    session: AsyncSession,
    shop_owner_id: str,
    *,
    order_number: str,
    customer_contact: str,
) -> dict[str, Any] | None:
    """Strictly verified read-only lookup of a customer's order status (never leaks cost/profit/other customers)."""
    ord_clean = order_number.strip().upper()
    contact_clean = _norm_contact(customer_contact)
    if not ord_clean or not contact_clean:
        return None

    sale = await session.scalar(
        select(ShopSale).where(
            ShopSale.user_id == shop_owner_id,
            ShopSale.sale_number == ord_clean,
        )
    )
    if sale is None or not sale.customer_id:
        return None

    cust = await session.get(ShopCustomer, sale.customer_id)
    if cust is None or cust.user_id != shop_owner_id:
        return None

    allowed_contacts = {x for x in (_norm_contact(cust.email), _norm_contact(cust.phone)) if x}
    if contact_clean not in allowed_contacts:
        return None

    prof = await get_or_create_profile(session, shop_owner_id)
    return {
        "order_number": sale.sale_number,
        "status": sale.status,
        "currency": prof.currency,
        "sold_at": sale.sold_at.isoformat() if sale.sold_at else None,
        "items": [
            {
                "name": ln.get("name"),
                "qty": ln.get("qty"),
                "unit": ln.get("unit"),
                "unit_price_cents": ln.get("unit_price_cents"),
                "line_total_cents": ln.get("line_total_cents"),
            }
            for ln in (sale.lines or [])
        ],
        "total_cents": sale.total_cents,
        "amount_paid_cents": sale.amount_paid_cents,
        "balance_due_cents": max(0, sale.total_cents - sale.amount_paid_cents),
    }


async def support_lookup_product_availability(
    session: AsyncSession,
    shop_owner_id: str,
    *,
    query: str | None = None,
    barcode: str | None = None,
    limit: int = 5,
) -> dict[str, Any]:
    """Read-only product availability & public retail price (never exposes wholesale cost or supplier data)."""
    prof = await get_or_create_profile(session, shop_owner_id)
    if barcode:
        prod = await get_product_by_barcode(session, shop_owner_id, barcode)
        rows = [prod] if prod else []
    elif query and query.strip():
        res = await lookup_product(session, shop_owner_id, query, limit=limit)
        ids = [m["id"] for m in res["matches"]]
        rows = [p for pid in ids if (p := await session.get(ShopProduct, pid)) and p.user_id == shop_owner_id]
    else:
        rows = (await list_products(session, shop_owner_id, active_only=True))[:limit]

    return {
        "shop_name": prof.shop_name,
        "currency": prof.currency,
        "products": [
            {
                "name": p.name,
                "sku": p.sku,
                "barcode": p.barcode,
                "category": p.category,
                "unit": p.unit,
                "unit_price_cents": p.unit_price_cents,
                "in_stock": to_decimal(p.stock_qty) > Decimal("0"),
                "stock_qty": _dec_str(p.stock_qty),
            }
            for p in rows
        ],
    }


async def support_get_opening_hours(session: AsyncSession, shop_owner_id: str) -> dict[str, Any]:
    """Read-only public shop opening hours & support contact info."""
    prof = await get_or_create_profile(session, shop_owner_id)
    return {
        "shop_name": prof.shop_name,
        "opening_hours": prof.opening_hours or {},
        "address": prof.address,
        "support_phone": prof.support_phone,
        "support_email": prof.support_email,
        "currency": prof.currency,
    }


# ---------------------------------------------------------------------------
# Re-exports from shop submodules so callers using `steer.shop.service` work uniformly
# ---------------------------------------------------------------------------

from .operations import (  # noqa: E402,F401
    cancel_catalog_order,
    cancel_held_cart,
    create_catalog_order,
    fulfill_catalog_order,
    get_customer_history,
    get_purchase_order,
    list_batches,
    list_catalog_orders,
    list_customers,
    list_held_carts,
    list_purchase_orders,
    list_stocktakes,
    list_suppliers,
    park_cart,
    record_stocktake,
    restore_batches_consumption,
    resume_held_cart,
    suggest_reorder_purchase_orders,
    update_purchase_order,
)
from .promos import (  # noqa: E402,F401
    compute_promotion_discount,
    set_promotion_active,
)
from .reports import (  # noqa: E402,F401
    generate_price_labels,
    generate_product_post,
    get_inventory_report,
    get_sale_detail,
    get_sales_report,
    list_expenses,
    list_sales,
    list_stock_movements,
    render_sale_receipt,
)
from .returns import (  # noqa: E402,F401
    list_returns,
    refund_sale,
    void_sale,
)
