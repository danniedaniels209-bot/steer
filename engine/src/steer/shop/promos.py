"""Promotion rules, coupon codes, date-window enforcement, bundles, and BOGO evaluation for steer.shop."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .helpers import _ref_now, pct_of_cents, to_decimal
from .models import ShopProduct, ShopPromotion


def _is_within_window(promo: ShopPromotion, now: datetime) -> bool:
    if promo.starts_at is not None and now < _ref_now(promo.starts_at):
        return False
    if promo.ends_at is not None and now > _ref_now(promo.ends_at):
        return False
    return True


def _eligible_lines(promo: ShopPromotion, cart_lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
    pids = set(promo.product_ids or [])
    pcat = (promo.category or "").strip().lower() or None
    if not pids and not pcat:
        return list(cart_lines)
    matched: list[dict[str, Any]] = []
    for ln in cart_lines:
        pid_hit = pids and ln.get("product_id") in pids
        cat_hit = pcat and (ln.get("category") or "").strip().lower() == pcat
        if pid_hit or cat_hit:
            matched.append(ln)
    return matched


def compute_promotion_discount(
    promo: ShopPromotion,
    cart_lines: list[dict[str, Any]],
    total_subtotal_cents: int,
    *,
    now: datetime | None = None,
    strict: bool = False,
) -> int:
    """Compute exact integer cent discount for one promotion against checkout lines."""
    ref_now = _ref_now(now)
    if not promo.active:
        if strict:
            raise ValueError(f"Promotion '{promo.title}' is inactive.")
        return 0
    if not _is_within_window(promo, ref_now):
        if strict:
            raise ValueError(f"Promotion '{promo.title}' is outside its active date window.")
        return 0

    lines = _eligible_lines(promo, cart_lines)
    if not lines:
        if strict:
            raise ValueError(f"Promotion '{promo.title}' does not apply to any items in this cart.")
        return 0

    eligible_subtotal = sum(int(ln["net_line_cents"]) for ln in lines)
    scoped = bool(promo.product_ids or promo.category)
    spend_basis = eligible_subtotal if scoped else total_subtotal_cents
    if promo.min_spend_cents and spend_basis < promo.min_spend_cents:
        if strict:
            raise ValueError(
                f"Promotion '{promo.title}' requires minimum spend of {promo.min_spend_cents} cents."
            )
        return 0

    val = to_decimal(promo.discount_value, allow_zero=True)
    amount_c = int((val * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    kind = (promo.kind or "pct_off").strip().lower()

    if kind == "pct_off":
        return min(eligible_subtotal, pct_of_cents(eligible_subtotal, val))

    if kind == "amount_off":
        return min(eligible_subtotal, amount_c)

    if kind == "bundle":
        if promo.buy_qty and int(promo.buy_qty) >= 2:
            total_units = sum(int(Decimal(str(ln["qty"]))) for ln in lines)
            bundles = total_units // int(promo.buy_qty)
            if bundles <= 0:
                if strict:
                    raise ValueError(f"Bundle '{promo.title}' requires at least {promo.buy_qty} eligible unit(s).")
                return 0
            return min(eligible_subtotal, bundles * amount_c)
        required_ids = set(promo.product_ids or [])
        if len(required_ids) >= 2:
            qty_by_pid: dict[str, int] = {}
            for ln in lines:
                pid = ln.get("product_id")
                if pid:
                    qty_by_pid[pid] = qty_by_pid.get(pid, 0) + int(Decimal(str(ln["qty"])))
            bundles = min((qty_by_pid.get(pid, 0) for pid in required_ids), default=0)
            if bundles <= 0:
                if strict:
                    raise ValueError(f"Bundle '{promo.title}' requires all bundle items in the cart.")
                return 0
            return min(eligible_subtotal, bundles * amount_c)
        return min(eligible_subtotal, amount_c)

    if kind == "bogo":
        buy_n = max(1, int(promo.buy_qty or 1))
        get_n = max(1, int(promo.get_qty or 1))
        price_counts: dict[int, int] = {}
        total_units = 0
        for ln in lines:
            whole = int(Decimal(str(ln["qty"])))
            if whole > 0:
                price_cents = int(ln["unit_price_cents"])
                price_counts[price_cents] = price_counts.get(price_cents, 0) + whole
                total_units += whole
        group = buy_n + get_n
        free_slots = (total_units // group) * get_n
        if free_slots <= 0:
            if strict:
                raise ValueError(f"Promotion '{promo.title}' requires at least {group} eligible unit(s).")
            return 0
        discount_pct = min(Decimal("100"), val if val > Decimal("0") else Decimal("100"))
        raw_disc = 0
        remaining_free = free_slots
        for price_cents in sorted(price_counts):
            if remaining_free <= 0:
                break
            take = min(remaining_free, price_counts[price_cents])
            raw_disc += take * pct_of_cents(price_cents, discount_pct)
            remaining_free -= take
        return min(eligible_subtotal, raw_disc)

    return 0


async def evaluate_checkout_promotions(
    session: AsyncSession,
    user_id: str,
    cart_lines: list[dict[str, Any]],
    total_subtotal_cents: int,
    *,
    promotion_id: str | None = None,
    promo_code: str | None = None,
    auto_apply_promos: bool = True,
    now: datetime | None = None,
) -> tuple[int, list[dict[str, Any]]]:
    """Evaluate explicit promotion/coupon code or select the best eligible auto-apply promo."""
    ref_now = _ref_now(now)
    explicit: ShopPromotion | None = None

    if promotion_id:
        explicit = await session.get(ShopPromotion, promotion_id)
        if explicit is None or explicit.user_id != user_id:
            raise ValueError(f"Promotion '{promotion_id}' not found.")
    elif promo_code and promo_code.strip():
        code_norm = promo_code.strip().upper()
        explicit = await session.scalar(
            select(ShopPromotion).where(
                ShopPromotion.user_id == user_id,
                ShopPromotion.promo_code == code_norm,
            )
        )
        if explicit is None:
            raise ValueError(f"Promo code '{code_norm}' not found.")

    if explicit is not None:
        disc = compute_promotion_discount(
            explicit, cart_lines, total_subtotal_cents, now=ref_now, strict=True
        )
        return disc, [
            {
                "id": explicit.id,
                "title": explicit.title,
                "kind": explicit.kind,
                "promo_code": explicit.promo_code,
                "discount_cents": disc,
            }
        ]

    if not auto_apply_promos:
        return 0, []

    candidates = list(
        (
            await session.scalars(
                select(ShopPromotion).where(
                    ShopPromotion.user_id == user_id,
                    ShopPromotion.active.is_(True),
                    ShopPromotion.auto_apply.is_(True),
                )
            )
        ).all()
    )
    best_promo: ShopPromotion | None = None
    best_disc = 0
    for cand in candidates:
        disc = compute_promotion_discount(cand, cart_lines, total_subtotal_cents, now=ref_now, strict=False)
        if disc > best_disc:
            best_disc = disc
            best_promo = cand

    if best_promo is None or best_disc <= 0:
        return 0, []
    return best_disc, [
        {
            "id": best_promo.id,
            "title": best_promo.title,
            "kind": best_promo.kind,
            "promo_code": best_promo.promo_code,
            "discount_cents": best_disc,
        }
    ]


async def list_promotions(
    session: AsyncSession,
    user_id: str,
    *,
    active_only: bool = True,
    include_expired: bool = False,
    now: datetime | None = None,
) -> list[ShopPromotion]:
    """List shop promotions filtered cleanly by active flag and schedule window."""
    q = select(ShopPromotion).where(ShopPromotion.user_id == user_id)
    if active_only:
        q = q.where(ShopPromotion.active.is_(True))
    rows = list((await session.scalars(q.order_by(ShopPromotion.created_at.desc()))).all())
    if include_expired:
        return rows
    ref_now = _ref_now(now)
    return [r for r in rows if r.ends_at is None or _ref_now(r.ends_at) >= ref_now]


async def set_promotion_active(
    session: AsyncSession,
    user_id: str,
    promotion_id: str,
    *,
    active: bool,
) -> ShopPromotion:
    """Activate or deactivate an existing promotion."""
    promo = await session.get(ShopPromotion, promotion_id)
    if promo is None or promo.user_id != user_id:
        raise ValueError(f"Promotion '{promotion_id}' not found.")
    promo.active = bool(active)
    await session.flush()
    return promo


def compute_product_promo_preview(
    prod: ShopProduct,
    active_promos: list[ShopPromotion],
    *,
    now: datetime | None = None,
) -> dict[str, Any] | None:
    """Preview the best single-unit active promotion applicable to a product for labels and listings."""
    ref_now = _ref_now(now)
    line = [
        {
            "product_id": prod.id,
            "category": prod.category,
            "qty": Decimal("1"),
            "unit_price_cents": prod.unit_price_cents,
            "net_line_cents": prod.unit_price_cents,
        }
    ]
    best: dict[str, Any] | None = None
    for pr in active_promos:
        if not pr.active or not _is_within_window(pr, ref_now):
            continue
        if pr.kind in ("pct_off", "amount_off") and pr.min_spend_cents == 0:
            disc = compute_promotion_discount(pr, line, prod.unit_price_cents, now=ref_now, strict=False)
            if disc > 0 and (best is None or disc > best["discount_cents"]):
                best = {
                    "promotion_id": pr.id,
                    "title": pr.title,
                    "promo_code": pr.promo_code,
                    "discount_cents": disc,
                    "promo_price_cents": max(0, prod.unit_price_cents - disc),
                }
        elif pr.kind == "bogo" and _eligible_lines(pr, line):
            best = best or {
                "promotion_id": pr.id,
                "title": pr.title,
                "promo_code": pr.promo_code,
                "discount_cents": 0,
                "promo_price_cents": prod.unit_price_cents,
                "badge": f"Buy {pr.buy_qty or 1} Get {pr.get_qty or 1}",
            }
    return best
