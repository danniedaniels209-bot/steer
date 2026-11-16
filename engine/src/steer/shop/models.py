"""SQLAlchemy models for the steer.shop engine (products, stock, POS sales, credit, suppliers, shifts)."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import Boolean, DateTime, Integer, JSON, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


def _dec_str(val: Decimal | int | float | str | None) -> str:
    if val is None:
        return "0"
    d = val if isinstance(val, Decimal) else Decimal(str(val))
    norm = d.normalize()
    s = format(norm, "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


class ShopProfile(Base):
    """Per-user shop configuration including currency, tax rate, opening hours, and support details."""

    __tablename__ = "shop_profile"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    shop_name: Mapped[str] = mapped_column(String(200), default="My Shop", nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    tax_rate_bps: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    low_stock_default: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal("5"), nullable=False)
    overdue_credit_days: Mapped[int] = mapped_column(Integer, default=14, nullable=False)
    opening_hours: Mapped[dict[str, str]] = mapped_column(JSON, default=dict, nullable=False)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    support_phone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    support_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "shop_name": self.shop_name,
            "currency": self.currency,
            "tax_rate_bps": self.tax_rate_bps,
            "low_stock_default": _dec_str(self.low_stock_default),
            "overdue_credit_days": self.overdue_credit_days,
            "opening_hours": self.opening_hours or {},
            "address": self.address,
            "support_phone": self.support_phone,
            "support_email": self.support_email,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ShopProduct(Base):
    """Inventory catalog item with SKU, barcode, cost/retail price in minor units, and Decimal stock."""

    __tablename__ = "shop_products"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(240), nullable=False)
    sku: Mapped[str | None] = mapped_column(String(80), index=True, nullable=True)
    barcode: Mapped[str | None] = mapped_column(String(80), index=True, nullable=True)
    category: Mapped[str] = mapped_column(String(100), default="general", nullable=False)
    unit: Mapped[str] = mapped_column(String(32), default="unit", nullable=False)
    cost_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unit_price_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    stock_qty: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("0"), nullable=False)
    reorder_level: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("5"), nullable=False)
    reorder_qty: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("20"), nullable=False)
    preferred_supplier_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_document_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    pack_unit: Mapped[str | None] = mapped_column(String(32), nullable=True)
    pack_size: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("1"), nullable=False)
    pack_price_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    variants: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    price_tiers: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    low_stock_watch_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        qty = Decimal(str(self.stock_qty or 0))
        rlvl = Decimal(str(self.reorder_level or 0))
        return {
            "id": self.id,
            "name": self.name,
            "sku": self.sku,
            "barcode": self.barcode,
            "category": self.category,
            "unit": self.unit,
            "cost_cents": self.cost_cents,
            "unit_price_cents": self.unit_price_cents,
            "stock_qty": _dec_str(self.stock_qty),
            "reorder_level": _dec_str(self.reorder_level),
            "reorder_qty": _dec_str(self.reorder_qty),
            "preferred_supplier_id": self.preferred_supplier_id,
            "aliases": self.aliases or [],
            "description": self.description,
            "image_document_id": self.image_document_id,
            "image_url": self.image_url,
            "pack_unit": self.pack_unit,
            "pack_size": _dec_str(self.pack_size if self.pack_size is not None else Decimal("1")),
            "pack_price_cents": self.pack_price_cents,
            "variants": self.variants or [],
            "price_tiers": self.price_tiers or [],
            "in_stock": qty > Decimal("0"),
            "out_of_stock": qty <= Decimal("0"),
            "low_stock": qty <= rlvl,
            "active": self.active,
            "low_stock_watch_id": self.low_stock_watch_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ShopStockMovement(Base):
    """Immutable audit trail for every stock change (stock_in, sale, adjustment, return, waste)."""

    __tablename__ = "shop_stock_movements"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    product_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    movement_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    qty_delta: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    qty_after: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    unit_cost_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reference_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    reference_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "product_id": self.product_id,
            "movement_type": self.movement_type,
            "qty_delta": _dec_str(self.qty_delta),
            "qty_after": _dec_str(self.qty_after),
            "unit_cost_cents": self.unit_cost_cents,
            "reference_type": self.reference_type,
            "reference_id": self.reference_id,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopCustomer(Base):
    """Shop customer linked to contacts with credit limit and credit ledger balance."""

    __tablename__ = "shop_customers"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    email: Mapped[str | None] = mapped_column(String(160), index=True, nullable=True)
    contact_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    credit_limit_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    credit_balance_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_credit_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    credit_watch_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    tier: Mapped[str] = mapped_column(String(32), default="retail", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "contact_id": self.contact_id,
            "credit_limit_cents": self.credit_limit_cents,
            "credit_balance_cents": self.credit_balance_cents,
            "last_credit_at": self.last_credit_at.isoformat() if self.last_credit_at else None,
            "credit_watch_id": self.credit_watch_id,
            "tier": self.tier,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ShopSale(Base):
    """POS / order sale record with line items, discounts, tax, payment breakdown, credit, and COGS profit."""

    __tablename__ = "shop_sales"
    __table_args__ = (
        UniqueConstraint("user_id", "sale_number", name="uq_shop_sales_user_sale_number"),
        UniqueConstraint("user_id", "operation_id", name="uq_shop_sales_user_operation_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    sale_number: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    operation_id: Mapped[str | None] = mapped_column(String(80), index=True, nullable=True)
    request_fingerprint: Mapped[str | None] = mapped_column(String(64), nullable=True)
    customer_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    shift_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    cashier_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="completed", index=True, nullable=False)
    lines: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    subtotal_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    discount_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tax_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(24), default="cash", nullable=False)
    amount_paid_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    credit_added_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    refunded_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cost_of_goods_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    profit_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    applied_promotions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    void_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    sold_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "sale_number": self.sale_number,
            "operation_id": self.operation_id,
            "customer_id": self.customer_id,
            "shift_id": self.shift_id,
            "cashier_name": self.cashier_name,
            "status": self.status,
            "lines": self.lines or [],
            "subtotal_cents": self.subtotal_cents,
            "discount_cents": self.discount_cents,
            "tax_cents": self.tax_cents,
            "total_cents": self.total_cents,
            "payment_method": self.payment_method,
            "amount_paid_cents": self.amount_paid_cents,
            "credit_added_cents": self.credit_added_cents,
            "refunded_cents": self.refunded_cents,
            "cost_of_goods_cents": self.cost_of_goods_cents,
            "profit_cents": self.profit_cents,
            "applied_promotions": self.applied_promotions or [],
            "notes": self.notes,
            "voided_at": self.voided_at.isoformat() if self.voided_at else None,
            "void_reason": self.void_reason,
            "sold_at": self.sold_at.isoformat() if self.sold_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopSaleLine(Base):
    """Normalized line items linked to a sale for reporting and support queries."""

    __tablename__ = "shop_sale_lines"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    sale_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    product_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    variant_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    variant_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    sku: Mapped[str | None] = mapped_column(String(80), nullable=True)
    name: Mapped[str] = mapped_column(String(240), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    pack_size_used: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("1"), nullable=False)
    unit_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    line_discount_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    line_total_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_cost_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    profit_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tier_applied: Mapped[str | None] = mapped_column(String(32), nullable=True)


class ShopSupplier(Base):
    """Vendor / supplier record optionally linked to contacts."""

    __tablename__ = "shop_suppliers"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    contact_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    lead_time_days: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    contact_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "contact_name": self.contact_name,
            "phone": self.phone,
            "email": self.email,
            "lead_time_days": self.lead_time_days,
            "contact_id": self.contact_id,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopPurchaseOrder(Base):
    """Restock order to a supplier; external submission requires APPROVAL."""

    __tablename__ = "shop_purchase_orders"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    po_number: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="draft", index=True, nullable=False)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    total_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "supplier_id": self.supplier_id,
            "po_number": self.po_number,
            "status": self.status,
            "items": self.items or [],
            "total_cents": self.total_cents,
            "expected_at": self.expected_at.isoformat() if self.expected_at else None,
            "received_at": self.received_at.isoformat() if self.received_at else None,
            "approved_at": self.approved_at.isoformat() if self.approved_at else None,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopExpense(Base):
    """Business expense linked cleanly to finance.Expense."""

    __tablename__ = "shop_expenses"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    merchant: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(100), default="inventory", nullable=False)
    amount_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    finance_expense_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    supplier_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ocr_scan_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    incurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "merchant": self.merchant,
            "category": self.category,
            "amount_cents": self.amount_cents,
            "currency": self.currency,
            "description": self.description,
            "finance_expense_id": self.finance_expense_id,
            "supplier_id": self.supplier_id,
            "ocr_scan_id": self.ocr_scan_id,
            "incurred_at": self.incurred_at.isoformat() if self.incurred_at else None,
        }


class ShopPriceHistory(Base):
    """Audit log of price updates (always applied through APPROVAL tool when agent-initiated)."""

    __tablename__ = "shop_price_history"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    product_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    old_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    new_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "product_id": self.product_id,
            "old_price_cents": self.old_price_cents,
            "new_price_cents": self.new_price_cents,
            "reason": self.reason,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopPromotion(Base):
    """Store discount rules, promo codes, bundle/BOGO deals, and publishable promotional listings."""

    __tablename__ = "shop_promotions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), default="pct_off", nullable=False)  # pct_off | amount_off | bundle | bogo
    discount_value: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    promo_code: Mapped[str | None] = mapped_column(String(40), index=True, nullable=True)
    min_spend_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    buy_qty: Mapped[int | None] = mapped_column(Integer, nullable=True)
    get_qty: Mapped[int | None] = mapped_column(Integer, nullable=True)
    auto_apply: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    product_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    share_code: Mapped[str | None] = mapped_column(String(16), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "kind": self.kind,
            "discount_value": _dec_str(self.discount_value),
            "promo_code": self.promo_code,
            "min_spend_cents": self.min_spend_cents,
            "buy_qty": self.buy_qty,
            "get_qty": self.get_qty,
            "auto_apply": self.auto_apply,
            "product_ids": self.product_ids or [],
            "category": self.category,
            "starts_at": self.starts_at.isoformat() if self.starts_at else None,
            "ends_at": self.ends_at.isoformat() if self.ends_at else None,
            "published": self.published,
            "share_code": self.share_code,
            "active": self.active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopShift(Base):
    """Cash drawer / register shift tracking float, cash reconciliation, and daily totals."""

    __tablename__ = "shop_shifts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    opened_by: Mapped[str] = mapped_column(String(120), default="Owner", nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True, nullable=False)
    opening_float_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    closing_cash_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    expected_cash_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cash_variance_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sales_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    revenue_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    gross_profit_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "opened_by": self.opened_by,
            "status": self.status,
            "opening_float_cents": self.opening_float_cents,
            "closing_cash_cents": self.closing_cash_cents,
            "expected_cash_cents": self.expected_cash_cents,
            "cash_variance_cents": self.cash_variance_cents,
            "sales_count": self.sales_count,
            "revenue_cents": self.revenue_cents,
            "gross_profit_cents": self.gross_profit_cents,
            "summary": self.summary,
            "opened_at": self.opened_at.isoformat() if self.opened_at else None,
            "closed_at": self.closed_at.isoformat() if self.closed_at else None,
        }


class ShopInventoryBatch(Base):
    """Perishable or lot-tracked stock batch supporting FEFO consumption and expiry alerts."""

    __tablename__ = "shop_inventory_batches"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    product_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    batch_code: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    qty_received: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    qty_remaining: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    unit_cost_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True, nullable=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    expiry_watch_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "product_id": self.product_id,
            "batch_code": self.batch_code,
            "qty_received": _dec_str(self.qty_received),
            "qty_remaining": _dec_str(self.qty_remaining),
            "unit_cost_cents": self.unit_cost_cents,
            "expires_at": self.expires_at.isoformat() if self.expires_at else None,
            "received_at": self.received_at.isoformat() if self.received_at else None,
            "expiry_watch_id": self.expiry_watch_id,
            "notes": self.notes,
        }


class ShopSaleReturn(Base):
    """Refund, void, or exchange audit record reversing revenue, COGS, stock, and customer credit."""

    __tablename__ = "shop_sale_returns"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    sale_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    return_number: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(24), default="refund", nullable=False)  # refund | void | exchange
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    refund_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tax_refund_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cogs_reversed_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    profit_reversed_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    credit_reduced_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cash_refunded_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    refund_method: Mapped[str] = mapped_column(String(24), default="cash", nullable=False)
    restocked: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    exchange_sale_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    shift_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "sale_id": self.sale_id,
            "return_number": self.return_number,
            "kind": self.kind,
            "reason": self.reason,
            "items": self.items or [],
            "refund_cents": self.refund_cents,
            "tax_refund_cents": self.tax_refund_cents,
            "cogs_reversed_cents": self.cogs_reversed_cents,
            "profit_reversed_cents": self.profit_reversed_cents,
            "credit_reduced_cents": self.credit_reduced_cents,
            "cash_refunded_cents": self.cash_refunded_cents,
            "refund_method": self.refund_method,
            "restocked": self.restocked,
            "exchange_sale_id": self.exchange_sale_id,
            "shift_id": self.shift_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopStocktake(Base):
    """Physical inventory cycle count comparing expected vs counted quantities and shrinkage value."""

    __tablename__ = "shop_stocktakes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    stocktake_number: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    items_counted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    variance_items_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    net_variance_value_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "stocktake_number": self.stocktake_number,
            "items": self.items or [],
            "items_counted": self.items_counted,
            "variance_items_count": self.variance_items_count,
            "net_variance_value_cents": self.net_variance_value_cents,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ShopHeldCart(Base):
    """Parked counter cart or customer layaway/deposit awaiting checkout resume."""

    __tablename__ = "shop_held_carts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    hold_code: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    customer_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    cashier_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    discount_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    discount_pct: Mapped[str | None] = mapped_column(String(16), nullable=True)
    promo_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    deposit_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="held", index=True, nullable=False)
    sale_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "hold_code": self.hold_code,
            "customer_id": self.customer_id,
            "cashier_name": self.cashier_name,
            "items": self.items or [],
            "discount_cents": self.discount_cents,
            "discount_pct": self.discount_pct,
            "promo_code": self.promo_code,
            "deposit_cents": self.deposit_cents,
            "status": self.status,
            "sale_id": self.sale_id,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ShopCreditPayment(Base):
    """Immutable log of customer credit repayments for reporting and account statements."""

    __tablename__ = "shop_credit_payments"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    customer_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    amount_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(24), default="cash", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    paid_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "amount_cents": self.amount_cents,
            "payment_method": self.payment_method,
            "notes": self.notes,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
        }


class ShopCatalogOrder(Base):
    """Incoming customer order request submitted from a shared catalog/listing link before till fulfillment."""

    __tablename__ = "shop_catalog_orders"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    order_code: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    share_code: Mapped[str | None] = mapped_column(String(16), nullable=True)
    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    customer_phone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    customer_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    delivery_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    estimated_total_cents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(24), default="cash", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True, nullable=False)
    sale_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "order_code": self.order_code,
            "share_code": self.share_code,
            "customer_name": self.customer_name,
            "customer_phone": self.customer_phone,
            "customer_email": self.customer_email,
            "delivery_address": self.delivery_address,
            "items": self.items or [],
            "estimated_total_cents": self.estimated_total_cents,
            "payment_method": self.payment_method,
            "status": self.status,
            "sale_id": self.sale_id,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }