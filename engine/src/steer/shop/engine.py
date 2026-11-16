"""ShopEngine: registers shop proactive watchers, EOD briefing provider, and support lookup delegates."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from steer.llm.context import user_scope

from . import service
from .models import ShopProfile

if TYPE_CHECKING:
    from steer.app_context import AppContext


_SQLITE_SHOP_COLUMNS: dict[str, list[tuple[str, str]]] = {
    "shop_products": [
        ("description", "TEXT"),
        ("image_document_id", "VARCHAR(64)"),
        ("image_url", "VARCHAR(500)"),
        ("pack_unit", "VARCHAR(32)"),
        ("pack_size", "NUMERIC(14, 3) NOT NULL DEFAULT 1"),
        ("pack_price_cents", "INTEGER"),
        ("variants", "JSON NOT NULL DEFAULT '[]'"),
        ("price_tiers", "JSON NOT NULL DEFAULT '[]'"),
    ],
    "shop_customers": [
        ("tier", "VARCHAR(32) NOT NULL DEFAULT 'retail'"),
    ],
    "shop_sales": [
        ("cashier_name", "VARCHAR(120)"),
        ("refunded_cents", "INTEGER NOT NULL DEFAULT 0"),
        ("applied_promotions", "JSON NOT NULL DEFAULT '[]'"),
        ("voided_at", "DATETIME"),
        ("void_reason", "TEXT"),
    ],
    "shop_sale_lines": [
        ("variant_id", "VARCHAR(64)"),
        ("variant_name", "VARCHAR(160)"),
        ("pack_size_used", "NUMERIC(14, 3) NOT NULL DEFAULT 1"),
        ("tier_applied", "VARCHAR(32)"),
    ],
    "shop_promotions": [
        ("promo_code", "VARCHAR(40)"),
        ("min_spend_cents", "INTEGER NOT NULL DEFAULT 0"),
        ("buy_qty", "INTEGER"),
        ("get_qty", "INTEGER"),
        ("auto_apply", "BOOLEAN NOT NULL DEFAULT 0"),
    ],
}


class ShopEngine:
    """AI-run shop assistant engine (inventory, POS, credit, suppliers, briefings, and read-only support lookups)."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app

    async def start(self) -> None:
        """Ensure additive shop schema columns exist on pre-existing SQLite databases."""
        db = getattr(self.app, "db", None)
        if db is None:
            return
        async with db.session_factory() as session:
            conn = await session.connection()
            if conn.dialect.name != "sqlite":
                return
            changed = False
            for table, cols in _SQLITE_SHOP_COLUMNS.items():
                rows = (await session.execute(text(f"PRAGMA table_info({table})"))).fetchall()
                if not rows:
                    continue
                existing = {str(r[1]) for r in rows}
                for col_name, col_def in cols:
                    if col_name not in existing:
                        await session.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))
                        changed = True
            if changed:
                await session.commit()

    def _adapter(self):
        notif = self.app.engines.get("notifications")
        return getattr(notif, "adapter", None)

    async def check_watchers(
        self,
        session: AsyncSession,
        *,
        user_id: str | None = None,
        now: datetime | None = None,
    ) -> dict[str, Any]:
        """Evaluate low-stock, expiry, and overdue-credit watchers for one user or all configured shop owners."""
        if user_id:
            with user_scope(user_id):
                return await service.check_shop_watchers(session, user_id, now=now)

        owner_ids = list((await session.execute(select(ShopProfile.user_id).distinct())).scalars().all())
        total_low = 0
        total_debtors = 0
        total_expiry = 0
        for uid in owner_ids:
            with user_scope(uid):
                res = await service.check_shop_watchers(session, uid, now=now)
                total_low += res.get("low_stock_count", 0)
                total_debtors += res.get("debtors_watched", 0)
                total_expiry += res.get("expiry_batches_watched", 0)
        return {
            "owners_checked": len(owner_ids),
            "low_stock_count": total_low,
            "debtors_watched": total_debtors,
            "expiry_batches_watched": total_expiry,
        }

    # Convenience delegates for cross-engine read-only support integrations
    async def support_lookup_order_status(
        self, session: AsyncSession, shop_owner_id: str, *, order_number: str, customer_contact: str
    ) -> dict[str, Any] | None:
        return await service.support_lookup_order_status(
            session, shop_owner_id, order_number=order_number, customer_contact=customer_contact
        )

    async def support_lookup_product_availability(
        self,
        session: AsyncSession,
        shop_owner_id: str,
        *,
        query: str | None = None,
        barcode: str | None = None,
        limit: int = 5,
    ) -> dict[str, Any]:
        return await service.support_lookup_product_availability(
            session, shop_owner_id, query=query, barcode=barcode, limit=limit
        )

    async def support_get_opening_hours(self, session: AsyncSession, shop_owner_id: str) -> dict[str, Any]:
        return await service.support_get_opening_hours(session, shop_owner_id)


def build(app: "AppContext") -> ShopEngine:
    engine = ShopEngine(app)
    app.engines["shop"] = engine

    try:
        from steer.briefing import service as briefing_service

        briefing_service.register_section_provider("shop_eod", service.shop_briefing_section_provider)
    except Exception:  # noqa: BLE001 - briefing is optional at startup
        pass

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _handle_shop_watchers(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            uid = getattr(job, "user_id", None)
            if isinstance(getattr(job, "payload", None), dict) and job.payload.get("all_users"):
                uid = None
            return await engine.check_watchers(session, user_id=uid)

        scheduler.register_job_kind("shop.watchers", _handle_shop_watchers)

    return engine
