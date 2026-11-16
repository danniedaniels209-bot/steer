"""Shared Decimal, money, date, variant, and tiered-pricing helpers for steer.shop."""

from __future__ import annotations

import re
import secrets
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from steer.db import new_id, utcnow

from .models import ShopProduct, _dec_str

VALID_MOVEMENT_TYPES = ("stock_in", "sale", "adjustment", "return", "waste")
VALID_PAYMENT_METHODS = ("cash", "card", "transfer", "credit", "split")
VALID_PROMO_KINDS = ("pct_off", "amount_off", "bundle", "bogo")
VALID_CUSTOMER_TIERS = ("retail", "wholesale", "vip")


class ShopConflictError(ValueError):
    """Raised when a concurrent shop inventory, sale, shift, credit, or PO update conflicts."""


def to_decimal(val: Any, *, allow_zero: bool = True, field_name: str = "value") -> Decimal:
    """Convert int/str/Decimal into a validated non-negative Decimal (never binary float math)."""
    if val is None or val == "":
        raise ValueError(f"{field_name} is required.")
    try:
        d = val if isinstance(val, Decimal) else Decimal(str(val).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid numeric {field_name}: '{val}'.") from exc
    if not allow_zero and d <= Decimal("0"):
        raise ValueError(f"{field_name} must be positive.")
    if d < Decimal("0"):
        raise ValueError(f"{field_name} cannot be negative.")
    return d


def to_signed_decimal(val: Any, *, field_name: str = "delta") -> Decimal:
    """Parse a non-zero signed Decimal quantity (e.g., for stock adjustments)."""
    try:
        d = val if isinstance(val, Decimal) else Decimal(str(val).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid numeric {field_name}: '{val}'.") from exc
    if d == Decimal("0"):
        raise ValueError(f"{field_name} cannot be zero.")
    return d


def amount_to_cents(amount: Any = None, *, amount_cents: int | None = None, field_name: str = "amount") -> int:
    """Convert minor integer cents or major decimal currency string/Decimal to exact integer cents."""
    if amount_cents is not None:
        c = int(amount_cents)
        if c < 0:
            raise ValueError(f"{field_name}_cents cannot be negative.")
        return c
    if amount is not None:
        d = to_decimal(amount, allow_zero=True, field_name=field_name)
        return int((d * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    raise ValueError(f"Provide either '{field_name}_cents' or '{field_name}'.")


def mul_cents_decimal(cents: int, qty: Decimal) -> int:
    """Multiply integer minor units by Decimal quantity/rate with HALF_UP rounding."""
    return int((Decimal(int(cents)) * qty).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def pct_of_cents(cents: int, pct: Decimal) -> int:
    """Compute percentage of integer minor units using exact Decimal HALF_UP rounding."""
    return int(((Decimal(int(cents)) * pct) / Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def fmt_cents(cents: int, currency: str = "") -> str:
    """Format integer cents into major currency units string."""
    val = f"{Decimal(int(cents)) / Decimal('100'):.2f}"
    return f"{currency} {val}".strip() if currency else val


def _norm_contact(value: str | None) -> str:
    raw = (value or "").strip().lower()
    if "@" in raw:
        return raw
    digits = re.sub(r"\D+", "", raw)
    return digits or raw


def _ref_now(now: datetime | None) -> datetime:
    if now is None:
        return utcnow()
    return now.replace(tzinfo=timezone.utc) if now.tzinfo is None else now.astimezone(timezone.utc)


def parse_dt(value: str | datetime | None, *, end_of_day: bool = False) -> datetime | None:
    """Parse ISO date or datetime strings cleanly into UTC datetimes."""
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return _ref_now(value)
    raw = str(value).strip()
    is_date_only = bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw))
    dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    dt_utc = _ref_now(dt)
    if is_date_only and end_of_day:
        dt_utc = dt_utc.replace(hour=23, minute=59, second=59, microsecond=999999)
    elif is_date_only:
        dt_utc = dt_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    return dt_utc


def _new_code(prefix: str) -> str:
    return f"{prefix}-{utcnow().strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"


def normalize_variants(variants: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    """Validate and normalize product variant objects."""
    if not variants:
        return []
    out: list[dict[str, Any]] = []
    for idx, raw in enumerate(variants, start=1):
        if not isinstance(raw, dict):
            raise ValueError(f"Variant {idx} must be an object.")
        name = str(raw.get("name") or "").strip()
        if not name:
            raise ValueError(f"Variant {idx} name cannot be empty.")
        vid = str(raw.get("id") or new_id()[:12]).strip()
        price_c = (
            amount_to_cents(raw.get("unit_price"), amount_cents=raw.get("unit_price_cents"), field_name="variant unit_price")
            if (raw.get("unit_price") is not None or raw.get("unit_price_cents") is not None)
            else None
        )
        cost_c = (
            amount_to_cents(raw.get("cost"), amount_cents=raw.get("cost_cents"), field_name="variant cost")
            if (raw.get("cost") is not None or raw.get("cost_cents") is not None)
            else None
        )
        v_stock = (
            _dec_str(to_decimal(raw["stock_qty"], allow_zero=True, field_name="variant stock_qty"))
            if raw.get("stock_qty") is not None and raw.get("stock_qty") != ""
            else None
        )
        out.append(
            {
                "id": vid,
                "name": name,
                "sku": str(raw["sku"]).strip() if raw.get("sku") else None,
                "barcode": str(raw["barcode"]).strip() if raw.get("barcode") else None,
                "unit_price_cents": price_c,
                "cost_cents": cost_c,
                "stock_qty": v_stock,
                "attributes": dict(raw.get("attributes") or {}),
            }
        )
    return out


def normalize_price_tiers(tiers: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    """Validate and normalize wholesale / VIP / bulk pricing tiers."""
    if not tiers:
        return []
    out: list[dict[str, Any]] = []
    for idx, raw in enumerate(tiers, start=1):
        if not isinstance(raw, dict):
            raise ValueError(f"Price tier {idx} must be an object.")
        min_qty = to_decimal(raw.get("min_qty", "1"), allow_zero=False, field_name=f"tier {idx} min_qty")
        price_c = amount_to_cents(
            raw.get("unit_price", raw.get("price")),
            amount_cents=raw.get("unit_price_cents", raw.get("price_cents")),
            field_name=f"tier {idx} unit_price",
        )
        tier_name = str(raw.get("tier") or raw.get("name") or "bulk").strip().lower()
        out.append(
            {
                "tier": tier_name,
                "min_qty": _dec_str(min_qty),
                "unit_price_cents": price_c,
            }
        )
    out.sort(key=lambda t: Decimal(str(t["min_qty"])))
    return out


def match_product_variant(prod: ShopProduct, variant_ref: str | None) -> dict[str, Any] | None:
    """Find a matching variant dict on a product by id, barcode, sku, or name."""
    if not variant_ref or not (prod.variants or []):
        return None
    ref = variant_ref.strip().lower()
    if not ref:
        return None
    for v in prod.variants or []:
        if (
            str(v.get("id") or "").lower() == ref
            or str(v.get("barcode") or "").lower() == ref
            or str(v.get("sku") or "").lower() == ref
            or str(v.get("name") or "").lower() == ref
        ):
            return v
    return None


def adjust_variant_stock(prod: ShopProduct, variant_id: str, delta: Decimal) -> None:
    """Update tracked variant stock quantity when variant-level stock is configured."""
    updated: list[dict[str, Any]] = []
    changed = False
    for raw in prod.variants or []:
        v = dict(raw)
        if v.get("id") == variant_id and v.get("stock_qty") is not None:
            next_v = to_decimal(v["stock_qty"], allow_zero=True, field_name="variant stock") + delta
            if next_v < Decimal("0"):
                next_v = Decimal("0")
            v["stock_qty"] = _dec_str(next_v)
            changed = True
        updated.append(v)
    if changed:
        prod.variants = updated


def resolve_line_pricing(
    prod: ShopProduct,
    *,
    qty: Decimal,
    customer_tier: str = "retail",
    variant: dict[str, Any] | None = None,
    unit_mode: str | None = None,
    explicit_unit_price: Any = None,
    explicit_unit_price_cents: int | None = None,
) -> dict[str, Any]:
    """Compute effective unit price, tier label, base unit cost, and stock deduction for a sale line."""
    mode = (unit_mode or "unit").strip().lower()
    pack_sz = Decimal(str(prod.pack_size or 1))
    is_pack = bool(prod.pack_unit) and mode in ("pack", "carton", "case", prod.pack_unit.strip().lower())
    pack_used = pack_sz if is_pack and pack_sz > Decimal("0") else Decimal("1")
    stock_deduct = qty * pack_used
    sold_unit = prod.pack_unit if is_pack and prod.pack_unit else prod.unit

    tier_applied: str | None = None
    if explicit_unit_price is not None or explicit_unit_price_cents is not None:
        unit_price_c = amount_to_cents(explicit_unit_price, amount_cents=explicit_unit_price_cents, field_name="unit_price")
    elif is_pack:
        if prod.pack_price_cents is not None:
            unit_price_c = int(prod.pack_price_cents)
            tier_applied = "pack"
        else:
            base_price = int(variant["unit_price_cents"]) if (variant and variant.get("unit_price_cents") is not None) else int(prod.unit_price_cents)
            unit_price_c = mul_cents_decimal(base_price, pack_used)
            tier_applied = "pack"
    else:
        base_price = int(variant["unit_price_cents"]) if (variant and variant.get("unit_price_cents") is not None) else int(prod.unit_price_cents)
        best_price = base_price
        cust_tier_norm = (customer_tier or "retail").strip().lower()
        for t in prod.price_tiers or []:
            t_min = to_decimal(t.get("min_qty", "1"), allow_zero=False)
            t_name = str(t.get("tier") or "bulk").strip().lower()
            tier_matches = t_name in ("bulk", "all", "", "tier") or t_name == cust_tier_norm
            if tier_matches and qty >= t_min and int(t["unit_price_cents"]) < best_price:
                best_price = int(t["unit_price_cents"])
                tier_applied = t_name
        unit_price_c = best_price

    base_cost_c = int(variant["cost_cents"]) if (variant and variant.get("cost_cents") is not None) else int(prod.cost_cents)
    return {
        "unit_price_cents": unit_price_c,
        "base_unit_cost_cents": base_cost_c,
        "pack_size_used": pack_used,
        "stock_deduct": stock_deduct,
        "sold_unit": sold_unit,
        "tier_applied": tier_applied,
    }
