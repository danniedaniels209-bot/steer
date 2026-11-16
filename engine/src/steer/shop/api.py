"""FastAPI routes for steer.shop (/v1/shop)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.llm.context import user_scope

from . import service
from .helpers import ShopConflictError

router = APIRouter(prefix="/v1/shop", tags=["shop"])


def _http(exc: Exception) -> HTTPException:
    if isinstance(exc, LookupError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, PermissionError):
        return HTTPException(status_code=403, detail=str(exc))
    if isinstance(exc, ShopConflictError):
        return HTTPException(status_code=409, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


# ---------- Request Models ----------


class ProfileUpdateIn(BaseModel):
    shop_name: str | None = None
    currency: str | None = None
    tax_rate_bps: int | None = None
    low_stock_default: str | float | None = None
    overdue_credit_days: int | None = None
    opening_hours: dict[str, Any] | None = None
    address: str | None = None
    support_phone: str | None = None
    support_email: str | None = None


class ProductUpsertIn(BaseModel):
    product_id: str | None = None
    name: str = Field(..., min_length=1)
    sku: str | None = None
    barcode: str | None = None
    category: str | None = None
    unit: str | None = None
    cost: str | float | None = None
    cost_cents: int | None = None
    unit_price: str | float | None = None
    unit_price_cents: int | None = None
    initial_stock: str | float | None = None
    reorder_level: str | float | None = None
    reorder_qty: str | float | None = None
    preferred_supplier_id: str | None = None
    aliases: list[str] | None = None
    description: str | None = None
    image_document_id: str | None = None
    image_url: str | None = None
    pack_unit: str | None = None
    pack_size: str | float | None = None
    pack_price: str | float | None = None
    pack_price_cents: int | None = None
    variants: list[dict[str, Any]] | None = None
    price_tiers: list[dict[str, Any]] | None = None


class StockMoveIn(BaseModel):
    product_id: str
    movement_type: str
    quantity_delta: str | float
    unit_cost_cents: int | None = None
    notes: str | None = None
    allow_negative: bool = False
    batch_code: str | None = None
    expires_at: str | None = None


class PriceChangeIn(BaseModel):
    new_price: str | float | None = None
    new_price_cents: int | None = None
    reason: str | None = None


class ProductPostIn(BaseModel):
    platform: str = "whatsapp"
    tone: str = "friendly"
    include_price: bool = True
    save_to_content: bool = False


class CsvImportIn(BaseModel):
    csv_text: str


class SaleIn(BaseModel):
    items: list[dict[str, Any]]
    customer_id: str | None = None
    cashier_name: str | None = None
    payment_method: str = "cash"
    amount_paid: str | float | None = None
    amount_paid_cents: int | None = None
    discount: str | float | None = None
    discount_cents: int | None = None
    discount_pct: str | float | None = None
    promotion_id: str | None = None
    promo_code: str | None = None
    auto_apply_promos: bool = True
    allow_negative: bool = False
    sale_number: str | None = None
    operation_id: str | None = None
    notes: str | None = None


class SaleRefundIn(BaseModel):
    items: list[dict[str, Any]] | None = None
    restock: bool = True
    refund_method: str | None = None
    reason: str | None = None
    exchange_items: list[dict[str, Any]] | None = None


class SaleVoidIn(BaseModel):
    reason: str | None = None
    restock: bool = True


class CustomerUpsertIn(BaseModel):
    customer_id: str | None = None
    name: str = Field(..., min_length=1)
    phone: str | None = None
    email: str | None = None
    credit_limit: str | float | None = None
    credit_limit_cents: int | None = None
    tier: str | None = None
    notes: str | None = None
    link_contact: bool = True


class CreditPaymentIn(BaseModel):
    amount: str | float | None = None
    amount_cents: int | None = None
    payment_method: str = "cash"
    notes: str | None = None


class MessageDraftIn(BaseModel):
    recipient_type: str
    recipient_id: str
    body_text: str | None = None
    channel: str = "email"


class SupplierUpsertIn(BaseModel):
    name: str = Field(..., min_length=1)
    contact_name: str | None = None
    phone: str | None = None
    email: str | None = None
    lead_time_days: int = 3
    notes: str | None = None


class PurchaseOrderIn(BaseModel):
    supplier_id: str
    items: list[dict[str, Any]]
    notes: str | None = None


class ReceiptStockIn(BaseModel):
    ocr_scan_id: str | None = None
    receipt_text: str | None = None
    items: list[dict[str, Any]] | None = None
    supplier_name: str | None = None
    record_finance_expense: bool = True


class ExpenseIn(BaseModel):
    merchant: str = Field(..., min_length=1)
    amount: str | float | None = None
    amount_cents: int | None = None
    category: str = "inventory"
    currency: str | None = None
    description: str | None = None
    supplier_id: str | None = None


class PromotionIn(BaseModel):
    title: str = Field(..., min_length=1)
    kind: str = "pct_off"
    discount_value: str | float = "10"
    promo_code: str | None = None
    min_spend: str | float | None = None
    min_spend_cents: int | None = None
    buy_qty: int | None = None
    get_qty: int | None = None
    auto_apply: bool = False
    product_ids: list[str] | None = None
    category: str | None = None
    starts_at: str | None = None
    ends_at: str | None = None


class PromoActiveIn(BaseModel):
    active: bool


class PublishListingIn(BaseModel):
    title: str | None = None
    product_ids: list[str] | None = None
    category: str | None = None
    in_stock_only: bool = False
    limit: int = 100
    include_order_intake: bool = True


class POUpdateIn(BaseModel):
    items: list[dict[str, Any]] | None = None
    notes: str | None = None


class POReceiveIn(BaseModel):
    received_items: list[dict[str, Any]] | None = None
    close_short: bool = False
    record_finance_expense: bool = True


class ReorderSuggestIn(BaseModel):
    include_out_of_stock_only: bool = False
    create_drafts: bool = False
    supplier_id: str | None = None


class StocktakeIn(BaseModel):
    counts: list[dict[str, Any]]
    notes: str | None = None


class BatchStockIn(BaseModel):
    product_id: str
    qty: str | float
    batch_code: str | None = None
    expires_at: str | None = None
    unit_cost: str | float | None = None
    unit_cost_cents: int | None = None
    notes: str | None = None


class CartHoldIn(BaseModel):
    items: list[dict[str, Any]]
    customer_id: str | None = None
    cashier_name: str | None = None
    discount: str | float | None = None
    discount_cents: int | None = None
    discount_pct: str | float | None = None
    promo_code: str | None = None
    deposit: str | float | None = None
    deposit_cents: int | None = None
    notes: str | None = None


class CartResumeIn(BaseModel):
    payment_method: str = "cash"
    extra_paid: str | float | None = None
    extra_paid_cents: int | None = None


class CatalogOrderIn(BaseModel):
    customer_name: str = Field(..., min_length=1)
    items: list[dict[str, Any]]
    share_code: str | None = None
    customer_phone: str | None = None
    customer_email: str | None = None
    delivery_address: str | None = None
    payment_method: str = "cash"
    notes: str | None = None


class CatalogOrderFulfillIn(BaseModel):
    payment_method: str | None = None
    amount_paid: str | float | None = None
    amount_paid_cents: int | None = None


class CatalogOrderCancelIn(BaseModel):
    notes: str | None = None


class ShiftOpenIn(BaseModel):
    opened_by: str | None = None
    opening_float: str | float | None = None
    opening_float_cents: int | None = None


class ShiftCloseIn(BaseModel):
    shift_id: str | None = None
    closing_cash: str | float | None = None
    closing_cash_cents: int | None = None


# ---------- Profile & Today ----------


@router.get("/profile")
async def get_profile(s: AsyncSession = Depends(get_session), user_id: str = Depends(current_user)) -> dict[str, Any]:
    prof = await service.get_or_create_profile(s, user_id)
    return prof.to_dict()


@router.put("/profile")
async def put_profile(
    body: ProfileUpdateIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        prof = await service.update_profile(s, user_id, **body.model_dump())
        await s.commit()
        return prof.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/today")
async def get_today(s: AsyncSession = Depends(get_session), user_id: str = Depends(current_user)) -> dict[str, Any]:
    return await service.get_today_summary(s, user_id)


# ---------- Sales & Inventory Reports ----------


@router.get("/reports/products")
async def product_inventory_report(
    from_date: str | None = None,
    to_date: str | None = None,
    dead_stock_days: int = Query(30, ge=1, le=365),
    expiry_days: int = Query(14, ge=1, le=365),
    top_limit: int = Query(10, ge=1, le=100),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        return await service.get_inventory_report(
            s,
            user_id,
            from_date=from_date,
            to_date=to_date,
            dead_stock_days=dead_stock_days,
            expiry_days=expiry_days,
            top_limit=top_limit,
        )
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/reports")
async def sales_report(
    period: str = "day",
    from_date: str | None = None,
    to_date: str | None = None,
    compare_previous: bool = True,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        return await service.get_sales_report(
            s, user_id, period=period, from_date=from_date, to_date=to_date, compare_previous=compare_previous
        )
    except ValueError as exc:
        raise _http(exc) from exc


# ---------- Products, Labels, Stock, Price & CSV ----------


@router.get("/products")
async def list_products(
    category: str | None = None,
    low_stock_only: bool = False,
    out_of_stock_only: bool = False,
    stock_status: str | None = None,
    q: str | None = None,
    sort: str | None = None,
    active_only: bool = True,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        rows = await service.list_products(
            s,
            user_id,
            category=category,
            low_stock_only=low_stock_only,
            out_of_stock_only=out_of_stock_only,
            stock_status=stock_status,
            q=q,
            sort=sort,
            active_only=active_only,
        )
        return {"count": len(rows), "products": [p.to_dict() for p in rows]}
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/products")
async def upsert_product(
    body: ProductUpsertIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        name = data.pop("name")
        prod = await service.create_or_update_product(s, user_id, name, **data)
        await s.commit()
        return prod.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/products/lookup")
async def lookup_product(
    query: str | None = None,
    barcode: str | None = None,
    limit: int = Query(5, ge=1, le=25),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    if barcode:
        hit = await service.find_product_and_variant_by_barcode(s, user_id, barcode)
        prod, variant = hit if hit else (None, None)
        return {
            "query": barcode,
            "best_match": prod.to_dict() if prod else None,
            "matched_variant": variant,
            "matches": [prod.to_dict()] if prod else [],
        }
    if not query or not query.strip():
        raise HTTPException(status_code=400, detail="Provide 'query' or 'barcode'.")
    return await service.lookup_product(s, user_id, query, limit=limit)


@router.post("/products/stock")
async def move_stock(
    body: StockMoveIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        prod, mov = await service.record_stock_movement(
            s,
            user_id,
            body.product_id,
            body.movement_type,
            body.quantity_delta,
            unit_cost_cents=body.unit_cost_cents,
            notes=body.notes,
            allow_negative=body.allow_negative,
            batch_code=body.batch_code,
            expires_at=body.expires_at,
        )
        await s.commit()
        return {"product": prod.to_dict(), "movement": mov.to_dict()}
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/labels")
async def get_price_labels(
    category: str | None = None,
    product_ids: str | None = None,
    include_promos: bool = True,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    pids = [p.strip() for p in product_ids.split(",") if p.strip()] if product_ids else None
    return await service.generate_price_labels(
        s, user_id, product_ids=pids, category=category, include_promos=include_promos
    )


@router.get("/stock-movements")
async def list_movements(
    product_id: str | None = None,
    movement_type: str | None = None,
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_stock_movements(
        s, user_id, product_id=product_id, movement_type=movement_type, from_date=from_date, to_date=to_date, limit=limit
    )
    return {"count": len(rows), "movements": rows}


@router.post("/products/{product_id}/price")
async def change_price(
    product_id: str,
    body: PriceChangeIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.apply_price_change(
            s, user_id, product_id, new_price=body.new_price, new_price_cents=body.new_price_cents, reason=body.reason
        )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/products/{product_id}/post")
async def generate_post_for_product(
    product_id: str,
    body: ProductPostIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        opts = body or ProductPostIn()
        with user_scope(user_id):
            res = await service.generate_product_post(
                s,
                user_id,
                product_id,
                platform=opts.platform,
                tone=opts.tone,
                include_price=opts.include_price,
                save_to_content=opts.save_to_content,
                gateway=app.gateway,
            )
        if opts.save_to_content:
            await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/products/import-csv")
async def import_csv(
    body: CsvImportIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.import_products_csv(s, user_id, body.csv_text)
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/products/export-csv")
async def export_products(s: AsyncSession = Depends(get_session), user_id: str = Depends(current_user)) -> PlainTextResponse:
    csv_text = await service.export_products_csv(s, user_id)
    return PlainTextResponse(csv_text, media_type="text/csv")


# ---------- Sales, Receipts, Refunds, Voids & Returns ----------


@router.get("/sales")
async def list_sales(
    from_date: str | None = None,
    to_date: str | None = None,
    customer_id: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    q: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    return await service.list_sales(
        s,
        user_id,
        from_date=from_date,
        to_date=to_date,
        customer_id=customer_id,
        status=status,
        payment_method=payment_method,
        q=q,
        limit=limit,
        offset=offset,
    )


@router.post("/sales")
async def create_sale(
    body: SaleIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        items = data.pop("items")
        sale = await service.record_sale(s, user_id, items, **data)
        await s.commit()
        return sale.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/sales/export-csv")
async def export_sales(
    limit: int = Query(500, ge=1, le=2000),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> PlainTextResponse:
    csv_text = await service.export_sales_csv(s, user_id, limit=limit)
    return PlainTextResponse(csv_text, media_type="text/csv")


@router.get("/sales/{sale_id}")
async def get_sale(
    sale_id: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        return await service.get_sale_detail(s, user_id, sale_id)
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/sales/{sale_id}/receipt")
async def get_sale_receipt(
    sale_id: str,
    width: int = Query(42, ge=28, le=80),
    save_template_doc: bool = False,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.render_sale_receipt(
            s, user_id, sale_id, width=width, save_template_doc=save_template_doc
        )
        if save_template_doc:
            await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/sales/{sale_id}/refund")
async def refund_sale_route(
    sale_id: str,
    body: SaleRefundIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or SaleRefundIn()
        res = await service.refund_sale(
            s,
            user_id,
            sale_id,
            items=opts.items,
            restock=opts.restock,
            refund_method=opts.refund_method,
            reason=opts.reason,
            exchange_items=opts.exchange_items,
        )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/sales/{sale_id}/void")
async def void_sale_route(
    sale_id: str,
    body: SaleVoidIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or SaleVoidIn()
        res = await service.void_sale(s, user_id, sale_id, reason=opts.reason, restock=opts.restock)
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/returns")
async def list_returns_route(
    sale_id: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_returns(s, user_id, sale_id=sale_id, limit=limit)
    return {"count": len(rows), "returns": [r.to_dict() for r in rows]}


# ---------- Customers, Credit & Messages ----------


@router.get("/customers")
async def list_customers_route(
    q: str | None = None,
    tier: str | None = None,
    has_credit_only: bool = False,
    limit: int = Query(100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_customers(s, user_id, q=q, tier=tier, has_credit_only=has_credit_only, limit=limit)
    return {"count": len(rows), "customers": [c.to_dict() for c in rows]}


@router.get("/customers/{customer_id}/history")
async def customer_history_route(
    customer_id: str,
    limit: int = Query(50, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        return await service.get_customer_history(s, user_id, customer_id, limit=limit)
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/customers")
async def upsert_customer(
    body: CustomerUpsertIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        name = data.pop("name")
        cust = await service.upsert_shop_customer(s, user_id, name, **data)
        await s.commit()
        return cust.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/debtors")
async def get_debtors(
    overdue_only: bool = False,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_debtors(s, user_id, overdue_only=overdue_only)
    return {"count": len(rows), "debtors": rows}


@router.post("/customers/{customer_id}/pay")
async def pay_credit(
    customer_id: str,
    body: CreditPaymentIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        cust = await service.record_customer_credit_payment(
            s,
            user_id,
            customer_id,
            amount=body.amount,
            amount_cents=body.amount_cents,
            payment_method=body.payment_method,
            notes=body.notes,
        )
        await s.commit()
        return cust.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/messages/draft")
async def draft_message(
    body: MessageDraftIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.draft_customer_or_supplier_message(s, user_id, **body.model_dump())
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


# ---------- Suppliers, POs, Receipts & Expenses ----------


@router.get("/suppliers")
async def list_suppliers_route(
    q: str | None = None,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_suppliers(s, user_id, q=q)
    return {"count": len(rows), "suppliers": [sup.to_dict() for sup in rows]}


@router.post("/suppliers")
async def upsert_supplier(
    body: SupplierUpsertIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        name = data.pop("name")
        sup = await service.upsert_supplier(s, user_id, name, **data)
        await s.commit()
        return sup.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/purchase-orders")
async def list_pos_route(
    status: str | None = None,
    supplier_id: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_purchase_orders(s, user_id, status=status, supplier_id=supplier_id, limit=limit)
    return {"count": len(rows), "purchase_orders": [p.to_dict() for p in rows]}


@router.post("/purchase-orders/suggest-reorder")
async def suggest_reorder_pos(
    body: ReorderSuggestIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    opts = body or ReorderSuggestIn()
    res = await service.suggest_reorder_purchase_orders(
        s,
        user_id,
        include_out_of_stock_only=opts.include_out_of_stock_only,
        create_drafts=opts.create_drafts,
        supplier_id=opts.supplier_id,
    )
    if opts.create_drafts:
        await s.commit()
    return res


@router.post("/purchase-orders")
async def create_po(
    body: PurchaseOrderIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        po = await service.create_purchase_order(s, user_id, body.supplier_id, body.items, notes=body.notes)
        await s.commit()
        return po.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/purchase-orders/{po_id}")
async def get_po_route(
    po_id: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        po = await service.get_purchase_order(s, user_id, po_id)
        return po.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.patch("/purchase-orders/{po_id}")
async def update_po_route(
    po_id: str,
    body: POUpdateIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        po = await service.update_purchase_order(s, user_id, po_id, items=body.items, notes=body.notes)
        await s.commit()
        return po.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/purchase-orders/{po_id}/submit")
async def submit_po(
    po_id: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        notif = app.engines.get("notifications")
        adapter = getattr(notif, "adapter", None)
        po = await service.submit_purchase_order(s, user_id, po_id, adapter=adapter)
        await s.commit()
        return po.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/purchase-orders/{po_id}/receive")
async def receive_po(
    po_id: str,
    record_finance_expense: bool = True,
    body: POReceiveIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        opts = body
        rec_expense = opts.record_finance_expense if opts is not None else record_finance_expense
        with user_scope(user_id):
            res = await service.receive_purchase_order(
                s,
                user_id,
                po_id,
                received_items=opts.received_items if opts else None,
                close_short=opts.close_short if opts else False,
                record_finance_expense=rec_expense,
                gateway=app.gateway,
            )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/receipts/stock-in")
async def receipt_stock_in(
    body: ReceiptStockIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        with user_scope(user_id):
            res = await service.stock_in_from_supplier_receipt(
                s, user_id, **body.model_dump(), gateway=app.gateway
            )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/expenses")
async def list_expenses_route(
    category: str | None = None,
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    return await service.list_expenses(
        s, user_id, category=category, from_date=from_date, to_date=to_date, limit=limit
    )


@router.post("/expenses")
async def post_expense(
    body: ExpenseIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        with user_scope(user_id):
            exp = await service.record_shop_expense(s, user_id, **body.model_dump(), gateway=app.gateway)
        await s.commit()
        return exp.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


# ---------- Promotions, Listings, Stocktakes, Batches, Carts & Catalog Orders ----------


@router.get("/promotions")
async def list_promos_route(
    active_only: bool = True,
    include_expired: bool = False,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_promotions(s, user_id, active_only=active_only, include_expired=include_expired)
    return {"count": len(rows), "promotions": [p.to_dict() for p in rows]}


@router.post("/promotions")
async def create_promo(
    body: PromotionIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        title = data.pop("title")
        promo = await service.create_promotion(s, user_id, title, **data)
        await s.commit()
        return promo.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/promotions/{promotion_id}/active")
async def toggle_promo_active(
    promotion_id: str,
    body: PromoActiveIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        promo = await service.set_promotion_active(s, user_id, promotion_id, active=body.active)
        await s.commit()
        return promo.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/promotions/{promotion_id}/publish")
async def publish_promo(
    promotion_id: str,
    title: str | None = None,
    body: PublishListingIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or PublishListingIn()
        res = await service.publish_listing(
            s,
            user_id,
            promotion_id=promotion_id,
            title=opts.title or title,
            product_ids=opts.product_ids,
            category=opts.category,
            in_stock_only=opts.in_stock_only,
            limit=opts.limit,
            include_order_intake=opts.include_order_intake,
        )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/listings/publish")
async def publish_catalog_listing(
    body: PublishListingIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or PublishListingIn()
        res = await service.publish_listing(
            s,
            user_id,
            title=opts.title,
            product_ids=opts.product_ids,
            category=opts.category,
            in_stock_only=opts.in_stock_only,
            limit=opts.limit,
            include_order_intake=opts.include_order_intake,
        )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/stocktakes")
async def list_stocktakes_route(
    limit: int = Query(50, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_stocktakes(s, user_id, limit=limit)
    return {"count": len(rows), "stocktakes": [r.to_dict() for r in rows]}


@router.post("/stocktakes")
async def record_stocktake_route(
    body: StocktakeIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        st = await service.record_stocktake(s, user_id, body.counts, notes=body.notes)
        await s.commit()
        return st.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/batches")
async def list_batches_route(
    product_id: str | None = None,
    expiring_within_days: int | None = Query(default=None, ge=0),
    include_expired: bool = True,
    open_only: bool = True,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_batches(
        s,
        user_id,
        product_id=product_id,
        expiring_within_days=expiring_within_days,
        include_expired=include_expired,
        open_only=open_only,
    )
    return {"count": len(rows), "batches": rows}


@router.post("/batches")
async def stock_in_batch_route(
    body: BatchStockIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.record_batch_stock_in(s, user_id, **body.model_dump())
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/carts")
async def list_carts_route(
    status: str | None = "held",
    limit: int = Query(50, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_held_carts(s, user_id, status=status, limit=limit)
    return {"count": len(rows), "carts": [c.to_dict() for c in rows]}


@router.post("/carts/hold")
async def hold_cart_route(
    body: CartHoldIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        items = data.pop("items")
        cart = await service.park_cart(s, user_id, items, **data)
        await s.commit()
        return cart.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/carts/{cart_id}/resume")
async def resume_cart_route(
    cart_id: str,
    body: CartResumeIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or CartResumeIn()
        res = await service.resume_held_cart(
            s,
            user_id,
            cart_id,
            payment_method=opts.payment_method,
            extra_paid=opts.extra_paid,
            extra_paid_cents=opts.extra_paid_cents,
        )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/carts/{cart_id}/cancel")
async def cancel_cart_route(
    cart_id: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        cart = await service.cancel_held_cart(s, user_id, cart_id)
        await s.commit()
        return cart.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/catalog-orders")
async def list_catalog_orders_route(
    status: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    rows = await service.list_catalog_orders(s, user_id, status=status, limit=limit)
    return {"count": len(rows), "catalog_orders": [o.to_dict() for o in rows]}


@router.post("/catalog-orders")
async def create_catalog_order_route(
    body: CatalogOrderIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        data = body.model_dump()
        cname = data.pop("customer_name")
        items = data.pop("items")
        order = await service.create_catalog_order(s, user_id, cname, items, **data)
        await s.commit()
        return order.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/catalog-orders/{order_id}/fulfill")
async def fulfill_catalog_order_route(
    order_id: str,
    body: CatalogOrderFulfillIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or CatalogOrderFulfillIn()
        res = await service.fulfill_catalog_order(
            s,
            user_id,
            order_id,
            payment_method=opts.payment_method,
            amount_paid=opts.amount_paid,
            amount_paid_cents=opts.amount_paid_cents,
        )
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/catalog-orders/{order_id}/cancel")
async def cancel_catalog_order_route(
    order_id: str,
    body: CatalogOrderCancelIn | None = Body(default=None),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        opts = body or CatalogOrderCancelIn()
        order = await service.cancel_catalog_order(s, user_id, order_id, notes=opts.notes)
        await s.commit()
        return order.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.delete("/entities/{entity_type}/{entity_id}")
async def delete_entity(
    entity_type: str,
    entity_id: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        res = await service.delete_shop_entity(s, user_id, entity_type, entity_id)
        await s.commit()
        return res
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/shifts/open")
async def shift_open(
    body: ShiftOpenIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        sh = await service.open_shift(s, user_id, **body.model_dump())
        await s.commit()
        return sh.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/shifts/close")
async def shift_close(
    body: ShiftCloseIn,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    try:
        sh = await service.close_shift(s, user_id, **body.model_dump())
        await s.commit()
        return sh.to_dict()
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/watchers/check")
async def run_watchers(s: AsyncSession = Depends(get_session), user_id: str = Depends(current_user)) -> dict[str, Any]:
    res = await service.check_shop_watchers(s, user_id)
    await s.commit()
    return res


# ---------- Read-Only Support Lookups ----------


@router.get("/support/order-status")
async def support_order_status(
    order_number: str,
    customer_contact: str,
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    order = await service.support_lookup_order_status(
        s, user_id, order_number=order_number, customer_contact=customer_contact
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found or customer verification failed.")
    return order


@router.get("/support/availability")
async def support_availability(
    query: str | None = None,
    barcode: str | None = None,
    limit: int = Query(5, ge=1, le=25),
    s: AsyncSession = Depends(get_session),
    user_id: str = Depends(current_user),
) -> dict[str, Any]:
    return await service.support_lookup_product_availability(s, user_id, query=query, barcode=barcode, limit=limit)


@router.get("/support/hours")
async def support_hours(s: AsyncSession = Depends(get_session), user_id: str = Depends(current_user)) -> dict[str, Any]:
    return await service.support_get_opening_hours(s, user_id)
