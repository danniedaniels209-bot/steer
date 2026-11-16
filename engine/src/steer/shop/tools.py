"""Agent tools for steer.shop (POS, inventory, credit, suppliers, briefings, and read-only support lookups)."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.llm.context import user_scope

from . import service


def _notif_adapter(ctx: ToolContext):
    notif = ctx.app.engines.get("notifications")
    return getattr(notif, "adapter", None)


def register_tools(registry: ToolRegistry, app: Any) -> None:
    def tool(
        name: str,
        desc: str,
        schema: dict[str, Any],
        *,
        permission: Permission = Permission.AUTO,
        summarize=None,
    ):
        kwargs: dict[str, Any] = {"permission": permission, "engine": "shop"}
        if summarize is not None:
            kwargs["summarize"] = summarize
        return registry.tool(name, desc, {"type": "object", **schema}, **kwargs)

    # ------------------------------------------------------------------
    # Read-Only Shop & Support Tools (aligned with steer.autonomy READ_VERBS)
    # ------------------------------------------------------------------

    @tool(
        "shop_profile_get",
        "Get shop profile settings: shop name, currency, tax rate (bps), low-stock/credit defaults, opening hours, support contact.",
        {"properties": {}},
    )
    async def shop_profile_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        prof = await service.get_or_create_profile(ctx.session, ctx.user_id)
        return prof.to_dict()

    @tool(
        "shop_products_list",
        "List shop products filtered by category, stock status (in_stock/low_stock/out_of_stock), search query, and sort order.",
        {
            "properties": {
                "category": {"type": "string"},
                "low_stock_only": {"type": "boolean"},
                "out_of_stock_only": {"type": "boolean"},
                "stock_status": {"type": "string", "enum": ["in_stock", "low_stock", "out_of_stock"]},
                "q": {"type": "string"},
                "sort": {"type": "string", "enum": ["name", "stock_asc", "stock_desc", "price_asc", "price_desc", "updated"]},
                "active_only": {"type": "boolean"},
            }
        },
    )
    async def shop_products_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            rows = await service.list_products(
                ctx.session,
                ctx.user_id,
                category=args.get("category"),
                low_stock_only=bool(args.get("low_stock_only", False)),
                out_of_stock_only=bool(args.get("out_of_stock_only", False)),
                stock_status=args.get("stock_status"),
                q=args.get("q"),
                sort=args.get("sort"),
                active_only=bool(args.get("active_only", True)),
            )
            return {"count": len(rows), "products": [p.to_dict() for p in rows]}
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_product_lookup",
        "Look up a shop product by fuzzy name/alias, SKU, or exact barcode.",
        {
            "properties": {
                "query": {"type": "string"},
                "barcode": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 25},
            }
        },
    )
    async def shop_product_lookup(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        barcode = args.get("barcode")
        if barcode:
            hit = await service.find_product_and_variant_by_barcode(ctx.session, ctx.user_id, str(barcode))
            prod, variant = hit if hit else (None, None)
            return {
                "query": barcode,
                "best_match": prod.to_dict() if prod else None,
                "matched_variant": variant,
                "matches": [prod.to_dict()] if prod else [],
            }
        q = str(args.get("query") or "").strip()
        if not q:
            raise ToolInputError("Provide 'query' or 'barcode'.")
        return await service.lookup_product(ctx.session, ctx.user_id, q, limit=int(args.get("limit") or 5))

    @tool(
        "shop_today_summary",
        "Get today's live shop KPIs: revenue, gross profit, margin %, sales count, low-stock count, overdue debtors, and active shift.",
        {"properties": {}},
    )
    async def shop_today_summary(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.get_today_summary(ctx.session, ctx.user_id)

    @tool(
        "shop_debtors_list",
        "List shop customers who owe a credit balance (optionally overdue only).",
        {"properties": {"overdue_only": {"type": "boolean"}}},
    )
    async def shop_debtors_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_debtors(ctx.session, ctx.user_id, overdue_only=bool(args.get("overdue_only", False)))
        return {"count": len(rows), "debtors": rows}

    @tool(
        "shop_export_report",
        "Export shop catalog or sales ledger as CSV text.",
        {
            "properties": {
                "kind": {"type": "string", "enum": ["products", "sales"]},
                "limit": {"type": "integer", "minimum": 1, "maximum": 2000},
            }
        },
    )
    async def shop_export_report(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        kind = str(args.get("kind") or "products").strip().lower()
        if kind == "sales":
            csv_text = await service.export_sales_csv(ctx.session, ctx.user_id, limit=int(args.get("limit") or 500))
        elif kind == "products":
            csv_text = await service.export_products_csv(ctx.session, ctx.user_id)
        else:
            raise ToolInputError("kind must be 'products' or 'sales'.")
        return {"kind": kind, "csv": csv_text}

    @tool(
        "shop_watchers_check",
        "Evaluate low-stock and overdue-credit watchers now and emit alert notifications if needed.",
        {"properties": {}},
    )
    async def shop_watchers_check(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.check_shop_watchers(ctx.session, ctx.user_id)

    @tool(
        "shop_support_order_status",
        "Verified read-only lookup of a customer order status using exact order_number + matching customer_contact (phone or email). Never exposes other customers or cost data.",
        {
            "properties": {
                "order_number": {"type": "string"},
                "customer_contact": {"type": "string"},
            },
            "required": ["order_number", "customer_contact"],
        },
    )
    async def shop_support_order_status(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        res = await service.support_lookup_order_status(
            ctx.session,
            ctx.user_id,
            order_number=str(args["order_number"]),
            customer_contact=str(args["customer_contact"]),
        )
        return {"found": res is not None, "order": res}

    @tool(
        "shop_support_availability_lookup",
        "Read-only customer-support lookup of product availability and public retail price (no wholesale cost or supplier data).",
        {
            "properties": {
                "query": {"type": "string"},
                "barcode": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 25},
            }
        },
    )
    async def shop_support_availability_lookup(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.support_lookup_product_availability(
            ctx.session,
            ctx.user_id,
            query=args.get("query"),
            barcode=args.get("barcode"),
            limit=int(args.get("limit") or 5),
        )

    @tool(
        "shop_support_hours_get",
        "Read-only shop opening hours and support contact details.",
        {"properties": {}},
    )
    async def shop_support_hours_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.support_get_opening_hours(ctx.session, ctx.user_id)

    # ------------------------------------------------------------------
    # Routine Shop Operations (Permission.AUTO) & Draft Tools ("draft" in name)
    # ------------------------------------------------------------------

    @tool(
        "shop_profile_update",
        "Update shop profile (shop_name, currency, tax_rate_bps, low_stock_default, overdue_credit_days, opening_hours, address, support_phone, support_email).",
        {
            "properties": {
                "shop_name": {"type": "string"},
                "currency": {"type": "string"},
                "tax_rate_bps": {"type": "integer", "minimum": 0},
                "low_stock_default": {"type": ["string", "number"]},
                "overdue_credit_days": {"type": "integer", "minimum": 1},
                "opening_hours": {"type": "object"},
                "address": {"type": "string"},
                "support_phone": {"type": "string"},
                "support_email": {"type": "string"},
            }
        },
    )
    async def shop_profile_update(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            prof = await service.update_profile(
                ctx.session,
                ctx.user_id,
                shop_name=args.get("shop_name"),
                currency=args.get("currency"),
                tax_rate_bps=args.get("tax_rate_bps"),
                low_stock_default=args.get("low_stock_default"),
                overdue_credit_days=args.get("overdue_credit_days"),
                opening_hours=args.get("opening_hours"),
                address=args.get("address"),
                support_phone=args.get("support_phone"),
                support_email=args.get("support_email"),
            )
            return prof.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_product_upsert",
        "Add a new product or update catalog metadata (SKU, barcode, category, unit, description, image, packs, variants, wholesale tiers, reorder_level). For retail price changes on existing products, use shop_price_change.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "name": {"type": "string"},
                "sku": {"type": "string"},
                "barcode": {"type": "string"},
                "category": {"type": "string"},
                "unit": {"type": "string"},
                "cost": {"type": ["string", "number"]},
                "cost_cents": {"type": "integer"},
                "unit_price": {"type": ["string", "number"]},
                "unit_price_cents": {"type": "integer"},
                "initial_stock": {"type": ["string", "number"]},
                "reorder_level": {"type": ["string", "number"]},
                "reorder_qty": {"type": ["string", "number"]},
                "preferred_supplier_id": {"type": "string"},
                "aliases": {"type": "array", "items": {"type": "string"}},
                "description": {"type": "string"},
                "image_document_id": {"type": "string"},
                "image_url": {"type": "string"},
                "pack_unit": {"type": "string"},
                "pack_size": {"type": ["string", "number"]},
                "pack_price": {"type": ["string", "number"]},
                "pack_price_cents": {"type": "integer"},
                "variants": {"type": "array", "items": {"type": "object"}},
                "price_tiers": {"type": "array", "items": {"type": "object"}},
            },
            "required": ["name"],
        },
    )
    async def shop_product_upsert(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            prod = await service.create_or_update_product(
                ctx.session,
                ctx.user_id,
                str(args["name"]),
                product_id=args.get("product_id"),
                sku=args.get("sku"),
                barcode=args.get("barcode"),
                category=args.get("category"),
                unit=args.get("unit"),
                cost=args.get("cost"),
                cost_cents=args.get("cost_cents"),
                unit_price=args.get("unit_price"),
                unit_price_cents=args.get("unit_price_cents"),
                initial_stock=args.get("initial_stock"),
                reorder_level=args.get("reorder_level"),
                reorder_qty=args.get("reorder_qty"),
                preferred_supplier_id=args.get("preferred_supplier_id"),
                aliases=args.get("aliases"),
                description=args.get("description"),
                image_document_id=args.get("image_document_id"),
                image_url=args.get("image_url"),
                pack_unit=args.get("pack_unit"),
                pack_size=args.get("pack_size"),
                pack_price=args.get("pack_price"),
                pack_price_cents=args.get("pack_price_cents"),
                variants=args.get("variants"),
                price_tiers=args.get("price_tiers"),
            )
            return prod.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_stock_move",
        "Record a stock movement (stock_in, sale, adjustment, return, waste) with exact Decimal quantity delta and optional batch/expiry.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "movement_type": {"type": "string", "enum": ["stock_in", "sale", "adjustment", "return", "waste"]},
                "quantity_delta": {"type": ["string", "number"]},
                "unit_cost_cents": {"type": "integer"},
                "notes": {"type": "string"},
                "allow_negative": {"type": "boolean"},
                "batch_code": {"type": "string"},
                "expires_at": {"type": "string"},
            },
            "required": ["product_id", "movement_type", "quantity_delta"],
        },
    )
    async def shop_stock_move(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            prod, mov = await service.record_stock_movement(
                ctx.session,
                ctx.user_id,
                str(args["product_id"]),
                str(args["movement_type"]),
                args["quantity_delta"],
                unit_cost_cents=args.get("unit_cost_cents"),
                notes=args.get("notes"),
                allow_negative=bool(args.get("allow_negative", False)),
                batch_code=args.get("batch_code"),
                expires_at=args.get("expires_at"),
            )
            return {"product": prod.to_dict(), "movement": mov.to_dict()}
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_sale_record",
        "Record a POS sale (supports variants, packs, wholesale tiers, coupon promo_code, auto-apply promos, tax, split/credit payment, and FEFO batches).",
        {
            "properties": {
                "items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "product_id": {"type": "string"},
                            "barcode": {"type": "string"},
                            "sku": {"type": "string"},
                            "query": {"type": "string"},
                            "name": {"type": "string"},
                            "variant_id": {"type": "string"},
                            "variant": {"type": "string"},
                            "unit_mode": {"type": "string"},
                            "qty": {"type": ["string", "number"]},
                            "unit_price": {"type": ["string", "number"]},
                            "unit_price_cents": {"type": "integer"},
                            "line_discount": {"type": ["string", "number"]},
                            "line_discount_cents": {"type": "integer"},
                        },
                    },
                },
                "customer_id": {"type": "string"},
                "cashier_name": {"type": "string"},
                "payment_method": {"type": "string", "enum": ["cash", "card", "transfer", "credit", "split"]},
                "amount_paid": {"type": ["string", "number"]},
                "amount_paid_cents": {"type": "integer"},
                "discount": {"type": ["string", "number"]},
                "discount_cents": {"type": "integer"},
                "discount_pct": {"type": ["string", "number"]},
                "promotion_id": {"type": "string"},
                "promo_code": {"type": "string"},
                "auto_apply_promos": {"type": "boolean"},
                "allow_negative": {"type": "boolean"},
                "sale_number": {"type": "string"},
                "operation_id": {"type": "string"},
                "notes": {"type": "string"},
            },
            "required": ["items"],
        },
    )
    async def shop_sale_record(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            sale = await service.record_sale(
                ctx.session,
                ctx.user_id,
                list(args["items"]),
                customer_id=args.get("customer_id"),
                cashier_name=args.get("cashier_name"),
                payment_method=str(args.get("payment_method") or "cash"),
                amount_paid=args.get("amount_paid"),
                amount_paid_cents=args.get("amount_paid_cents"),
                discount=args.get("discount"),
                discount_cents=args.get("discount_cents"),
                discount_pct=args.get("discount_pct"),
                promotion_id=args.get("promotion_id"),
                promo_code=args.get("promo_code"),
                auto_apply_promos=bool(args.get("auto_apply_promos", True)),
                allow_negative=bool(args.get("allow_negative", False)),
                sale_number=args.get("sale_number"),
                operation_id=args.get("operation_id"),
                notes=args.get("notes"),
            )
            return sale.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_customer_upsert",
        "Add or update a shop customer (credit limit, pricing tier, contact link, phone/email).",
        {
            "properties": {
                "customer_id": {"type": "string"},
                "name": {"type": "string"},
                "phone": {"type": "string"},
                "email": {"type": "string"},
                "credit_limit": {"type": ["string", "number"]},
                "credit_limit_cents": {"type": "integer"},
                "tier": {"type": "string", "enum": ["retail", "wholesale", "vip"]},
                "notes": {"type": "string"},
                "link_contact": {"type": "boolean"},
            },
            "required": ["name"],
        },
    )
    async def shop_customer_upsert(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            cust = await service.upsert_shop_customer(
                ctx.session,
                ctx.user_id,
                str(args["name"]),
                customer_id=args.get("customer_id"),
                phone=args.get("phone"),
                email=args.get("email"),
                credit_limit=args.get("credit_limit"),
                credit_limit_cents=args.get("credit_limit_cents"),
                tier=args.get("tier"),
                notes=args.get("notes"),
                link_contact=bool(args.get("link_contact", True)),
            )
            return cust.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_credit_payment",
        "Record a customer's repayment toward their credit balance and log payment method.",
        {
            "properties": {
                "customer_id": {"type": "string"},
                "amount": {"type": ["string", "number"]},
                "amount_cents": {"type": "integer"},
                "payment_method": {"type": "string", "enum": ["cash", "card", "transfer", "credit", "split"]},
                "notes": {"type": "string"},
            },
            "required": ["customer_id"],
        },
    )
    async def shop_credit_payment(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            cust = await service.record_customer_credit_payment(
                ctx.session,
                ctx.user_id,
                str(args["customer_id"]),
                amount=args.get("amount"),
                amount_cents=args.get("amount_cents"),
                payment_method=str(args.get("payment_method") or "cash"),
                notes=args.get("notes"),
            )
            return cust.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_message_draft",
        "Draft a customer payment reminder or supplier restock inquiry without sending it (sending requires approval).",
        {
            "properties": {
                "recipient_type": {"type": "string", "enum": ["customer", "supplier"]},
                "recipient_id": {"type": "string"},
                "body_text": {"type": "string"},
                "channel": {"type": "string"},
            },
            "required": ["recipient_type", "recipient_id"],
        },
    )
    async def shop_message_draft(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.draft_customer_or_supplier_message(
                ctx.session,
                ctx.user_id,
                recipient_type=str(args["recipient_type"]),
                recipient_id=str(args["recipient_id"]),
                body_text=args.get("body_text"),
                channel=str(args.get("channel") or "email"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_supplier_upsert",
        "Add or update a supplier with contact details and lead time.",
        {
            "properties": {
                "name": {"type": "string"},
                "contact_name": {"type": "string"},
                "phone": {"type": "string"},
                "email": {"type": "string"},
                "lead_time_days": {"type": "integer", "minimum": 0},
                "notes": {"type": "string"},
            },
            "required": ["name"],
        },
    )
    async def shop_supplier_upsert(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            sup = await service.upsert_supplier(
                ctx.session,
                ctx.user_id,
                str(args["name"]),
                contact_name=args.get("contact_name"),
                phone=args.get("phone"),
                email=args.get("email"),
                lead_time_days=int(args.get("lead_time_days") or 3),
                notes=args.get("notes"),
            )
            return sup.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_po_draft",
        "Create a draft purchase order for a supplier (submitting to supplier requires approval).",
        {
            "properties": {
                "supplier_id": {"type": "string"},
                "items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "product_id": {"type": "string"},
                            "sku": {"type": "string"},
                            "name": {"type": "string"},
                            "qty": {"type": ["string", "number"]},
                            "unit_cost": {"type": ["string", "number"]},
                            "unit_cost_cents": {"type": "integer"},
                        },
                    },
                },
                "notes": {"type": "string"},
            },
            "required": ["supplier_id", "items"],
        },
    )
    async def shop_po_draft(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            po = await service.create_purchase_order(
                ctx.session,
                ctx.user_id,
                str(args["supplier_id"]),
                list(args["items"]),
                notes=args.get("notes"),
            )
            return po.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_po_receive",
        "Mark a purchase order as received (or partially received with batch/expiry and damaged qty), restock products, and optionally record finance expense.",
        {
            "properties": {
                "po_id": {"type": "string"},
                "received_items": {"type": "array", "items": {"type": "object"}},
                "close_short": {"type": "boolean"},
                "record_finance_expense": {"type": "boolean"},
            },
            "required": ["po_id"],
        },
    )
    async def shop_po_receive(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            with user_scope(ctx.user_id):
                return await service.receive_purchase_order(
                    ctx.session,
                    ctx.user_id,
                    str(args["po_id"]),
                    received_items=args.get("received_items"),
                    close_short=bool(args.get("close_short", False)),
                    record_finance_expense=bool(args.get("record_finance_expense", True)),
                    gateway=ctx.app.gateway,
                )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_receipt_stock_in",
        "Ingest a supplier receipt (via OCR scan ID, receipt_text, or line items) into inventory stock and link a shop/finance expense.",
        {
            "properties": {
                "ocr_scan_id": {"type": "string"},
                "receipt_text": {"type": "string"},
                "items": {"type": "array", "items": {"type": "object"}},
                "supplier_name": {"type": "string"},
                "record_finance_expense": {"type": "boolean"},
            }
        },
    )
    async def shop_receipt_stock_in(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            with user_scope(ctx.user_id):
                return await service.stock_in_from_supplier_receipt(
                    ctx.session,
                    ctx.user_id,
                    ocr_scan_id=args.get("ocr_scan_id"),
                    receipt_text=args.get("receipt_text"),
                    items=args.get("items"),
                    supplier_name=args.get("supplier_name"),
                    record_finance_expense=bool(args.get("record_finance_expense", True)),
                    gateway=ctx.app.gateway,
                )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_expense_record",
        "Record a shop expense and log it in steer.finance.",
        {
            "properties": {
                "merchant": {"type": "string"},
                "amount": {"type": ["string", "number"]},
                "amount_cents": {"type": "integer"},
                "category": {"type": "string"},
                "currency": {"type": "string"},
                "description": {"type": "string"},
                "supplier_id": {"type": "string"},
            },
            "required": ["merchant"],
        },
    )
    async def shop_expense_record(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            with user_scope(ctx.user_id):
                exp = await service.record_shop_expense(
                    ctx.session,
                    ctx.user_id,
                    merchant=str(args["merchant"]),
                    amount=args.get("amount"),
                    amount_cents=args.get("amount_cents"),
                    category=str(args.get("category") or "inventory"),
                    currency=args.get("currency"),
                    description=args.get("description"),
                    supplier_id=args.get("supplier_id"),
                    gateway=ctx.app.gateway,
                )
            return exp.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_csv_import",
        "Bulk import/upsert products from CSV text (columns: name, sku, barcode, category, unit, cost/cost_cents, price/unit_price_cents, stock_qty, reorder_level).",
        {"properties": {"csv_text": {"type": "string"}}, "required": ["csv_text"]},
    )
    async def shop_csv_import(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.import_products_csv(ctx.session, ctx.user_id, str(args["csv_text"]))
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_promotion_create",
        "Create a promotional discount (pct_off, amount_off, bundle, bogo) with optional coupon code, min_spend, auto_apply, and date window.",
        {
            "properties": {
                "title": {"type": "string"},
                "kind": {"type": "string", "enum": ["pct_off", "amount_off", "bundle", "bogo"]},
                "discount_value": {"type": ["string", "number"]},
                "promo_code": {"type": "string"},
                "min_spend": {"type": ["string", "number"]},
                "min_spend_cents": {"type": "integer"},
                "buy_qty": {"type": "integer"},
                "get_qty": {"type": "integer"},
                "auto_apply": {"type": "boolean"},
                "product_ids": {"type": "array", "items": {"type": "string"}},
                "category": {"type": "string"},
                "starts_at": {"type": "string"},
                "ends_at": {"type": "string"},
            },
            "required": ["title"],
        },
    )
    async def shop_promotion_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            promo = await service.create_promotion(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                kind=str(args.get("kind") or "pct_off"),
                discount_value=args.get("discount_value", "10"),
                promo_code=args.get("promo_code"),
                min_spend=args.get("min_spend"),
                min_spend_cents=args.get("min_spend_cents"),
                buy_qty=args.get("buy_qty"),
                get_qty=args.get("get_qty"),
                auto_apply=bool(args.get("auto_apply", False)),
                product_ids=args.get("product_ids"),
                category=args.get("category"),
                starts_at=args.get("starts_at"),
                ends_at=args.get("ends_at"),
            )
            return promo.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_shift_open",
        "Open a register shift with an opening cash float.",
        {
            "properties": {
                "opened_by": {"type": "string"},
                "opening_float": {"type": ["string", "number"]},
                "opening_float_cents": {"type": "integer"},
            }
        },
    )
    async def shop_shift_open(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            sh = await service.open_shift(
                ctx.session,
                ctx.user_id,
                opened_by=args.get("opened_by"),
                opening_float=args.get("opening_float"),
                opening_float_cents=args.get("opening_float_cents"),
            )
            return sh.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_shift_close",
        "Close the active register shift, compare counted closing cash vs expected cash, and compute EOD variance.",
        {
            "properties": {
                "shift_id": {"type": "string"},
                "closing_cash": {"type": ["string", "number"]},
                "closing_cash_cents": {"type": "integer"},
            }
        },
    )
    async def shop_shift_close(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            sh = await service.close_shift(
                ctx.session,
                ctx.user_id,
                shift_id=args.get("shift_id"),
                closing_cash=args.get("closing_cash"),
                closing_cash_cents=args.get("closing_cash_cents"),
            )
            return sh.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    # ------------------------------------------------------------------
    # High-Impact Actions Gated Behind Permission.APPROVAL
    # ------------------------------------------------------------------

    @tool(
        "shop_price_change",
        "Change a product's retail price and record audit history. Requires user approval.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "new_price": {"type": ["string", "number"]},
                "new_price_cents": {"type": "integer"},
                "reason": {"type": "string"},
            },
            "required": ["product_id"],
        },
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Change price of product {args.get('product_id')} -> {args.get('new_price') or args.get('new_price_cents')}",
    )
    async def shop_price_change(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.apply_price_change(
                ctx.session,
                ctx.user_id,
                str(args["product_id"]),
                new_price=args.get("new_price"),
                new_price_cents=args.get("new_price_cents"),
                reason=args.get("reason"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_message_send",
        "Send a drafted or new reminder/inquiry message to a customer or supplier. Requires user approval.",
        {
            "properties": {
                "draft_id": {"type": "string"},
                "recipient_type": {"type": "string", "enum": ["customer", "supplier"]},
                "recipient_id": {"type": "string"},
                "body_text": {"type": "string"},
                "channel": {"type": "string"},
            }
        },
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Send shop message ({args.get('channel') or 'email'}) to {args.get('recipient_type') or 'draft'}:{args.get('recipient_id') or args.get('draft_id')}",
    )
    async def shop_message_send(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            outbound = ctx.app.engines.get("outbound") if ctx.app else app.engines.get("outbound")
            return await service.send_customer_or_supplier_message(
                ctx.session,
                ctx.user_id,
                draft_id=args.get("draft_id"),
                recipient_type=args.get("recipient_type"),
                recipient_id=args.get("recipient_id"),
                body_text=args.get("body_text"),
                channel=str(args.get("channel") or "email"),
                adapter=_notif_adapter(ctx),
                outbound=outbound,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_po_submit",
        "Submit a draft purchase order externally to a supplier. Requires user approval.",
        {"properties": {"po_id": {"type": "string"}}, "required": ["po_id"]},
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Submit supplier PO {args.get('po_id')}",
    )
    async def shop_po_submit(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            po = await service.submit_purchase_order(
                ctx.session, ctx.user_id, str(args["po_id"]), adapter=_notif_adapter(ctx)
            )
            return po.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_item_delete",
        "Delete/deactivate a shop product, customer, or supplier. Requires user approval.",
        {
            "properties": {
                "entity_type": {"type": "string", "enum": ["product", "customer", "supplier"]},
                "entity_id": {"type": "string"},
            },
            "required": ["entity_type", "entity_id"],
        },
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Delete {args.get('entity_type')} {args.get('entity_id')}",
    )
    async def shop_item_delete(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.delete_shop_entity(
                ctx.session, ctx.user_id, str(args["entity_type"]), str(args["entity_id"])
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_listing_publish",
        "Publish a public promotional listing / shoppable catalog share card. Requires user approval.",
        {
            "properties": {
                "promotion_id": {"type": "string"},
                "title": {"type": "string"},
                "product_ids": {"type": "array", "items": {"type": "string"}},
                "category": {"type": "string"},
                "in_stock_only": {"type": "boolean"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
                "include_order_intake": {"type": "boolean"},
            }
        },
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Publish shop listing '{args.get('title') or args.get('promotion_id') or 'Catalog'}'",
    )
    async def shop_listing_publish(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.publish_listing(
                ctx.session,
                ctx.user_id,
                promotion_id=args.get("promotion_id"),
                title=args.get("title"),
                product_ids=args.get("product_ids"),
                category=args.get("category"),
                in_stock_only=bool(args.get("in_stock_only", False)),
                limit=int(args.get("limit") or 100),
                include_order_intake=bool(args.get("include_order_intake", True)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    # ------------------------------------------------------------------
    # Extended Read-Only Reporting, History, Labels & Operations Tools
    # ------------------------------------------------------------------

    @tool(
        "shop_sales_report",
        "Get daily, weekly, monthly, yearly, or custom date-range sales, refunds, COGS, expenses, net profit, payment breakdown, and time series.",
        {
            "properties": {
                "period": {"type": "string", "enum": ["day", "week", "month", "year", "custom"]},
                "from_date": {"type": "string"},
                "to_date": {"type": "string"},
                "compare_previous": {"type": "boolean"},
            }
        },
    )
    async def shop_sales_report(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.get_sales_report(
                ctx.session,
                ctx.user_id,
                period=str(args.get("period") or "day"),
                from_date=args.get("from_date"),
                to_date=args.get("to_date"),
                compare_previous=bool(args.get("compare_previous", True)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_inventory_report",
        "Get stock valuation, retail value, top sellers, dead stock, category margin summary, and expiring/expired batches.",
        {
            "properties": {
                "from_date": {"type": "string"},
                "to_date": {"type": "string"},
                "dead_stock_days": {"type": "integer", "minimum": 1, "maximum": 365},
                "expiry_days": {"type": "integer", "minimum": 1, "maximum": 365},
                "top_limit": {"type": "integer", "minimum": 1, "maximum": 100},
            }
        },
    )
    async def shop_inventory_report(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.get_inventory_report(
                ctx.session,
                ctx.user_id,
                from_date=args.get("from_date"),
                to_date=args.get("to_date"),
                dead_stock_days=int(args.get("dead_stock_days") or 30),
                expiry_days=int(args.get("expiry_days") or 14),
                top_limit=int(args.get("top_limit") or 10),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_sales_list",
        "List and search historical POS sales by date range, status, customer, payment method, or query.",
        {
            "properties": {
                "from_date": {"type": "string"},
                "to_date": {"type": "string"},
                "customer_id": {"type": "string"},
                "status": {"type": "string"},
                "payment_method": {"type": "string"},
                "q": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
                "offset": {"type": "integer", "minimum": 0},
            }
        },
    )
    async def shop_sales_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.list_sales(
            ctx.session,
            ctx.user_id,
            from_date=args.get("from_date"),
            to_date=args.get("to_date"),
            customer_id=args.get("customer_id"),
            status=args.get("status"),
            payment_method=args.get("payment_method"),
            q=args.get("q"),
            limit=int(args.get("limit") or 100),
            offset=int(args.get("offset") or 0),
        )

    @tool(
        "shop_sale_get",
        "Get complete detail for one sale (by ID or sale_number) including customer, returns, and balance due.",
        {"properties": {"sale_id": {"type": "string"}}, "required": ["sale_id"]},
    )
    async def shop_sale_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.get_sale_detail(ctx.session, ctx.user_id, str(args["sale_id"]))
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_sale_receipt_get",
        "Render formatted thermal plain-text and Markdown receipt for a sale.",
        {
            "properties": {
                "sale_id": {"type": "string"},
                "width": {"type": "integer", "minimum": 28, "maximum": 80},
            },
            "required": ["sale_id"],
        },
    )
    async def shop_sale_receipt_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.render_sale_receipt(
                ctx.session, ctx.user_id, str(args["sale_id"]), width=int(args.get("width") or 42)
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_labels_get",
        "Generate printable shelf price & barcode labels for selected products or a category.",
        {
            "properties": {
                "product_ids": {"type": "array", "items": {"type": "string"}},
                "category": {"type": "string"},
                "include_promos": {"type": "boolean"},
            }
        },
    )
    async def shop_labels_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.generate_price_labels(
            ctx.session,
            ctx.user_id,
            product_ids=args.get("product_ids"),
            category=args.get("category"),
            include_promos=bool(args.get("include_promos", True)),
        )

    @tool(
        "shop_promotions_list",
        "List shop promotions filtered by active status and expiration.",
        {
            "properties": {
                "active_only": {"type": "boolean"},
                "include_expired": {"type": "boolean"},
            }
        },
    )
    async def shop_promotions_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_promotions(
            ctx.session,
            ctx.user_id,
            active_only=bool(args.get("active_only", True)),
            include_expired=bool(args.get("include_expired", False)),
        )
        return {"count": len(rows), "promotions": [p.to_dict() for p in rows]}

    @tool(
        "shop_suppliers_list",
        "List shop suppliers, optionally filtered by query.",
        {"properties": {"q": {"type": "string"}}},
    )
    async def shop_suppliers_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_suppliers(ctx.session, ctx.user_id, q=args.get("q"))
        return {"count": len(rows), "suppliers": [s.to_dict() for s in rows]}

    @tool(
        "shop_po_list",
        "List purchase orders filtered by status or supplier.",
        {
            "properties": {
                "status": {"type": "string"},
                "supplier_id": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
            }
        },
    )
    async def shop_po_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_purchase_orders(
            ctx.session,
            ctx.user_id,
            status=args.get("status"),
            supplier_id=args.get("supplier_id"),
            limit=int(args.get("limit") or 100),
        )
        return {"count": len(rows), "purchase_orders": [p.to_dict() for p in rows]}

    @tool(
        "shop_stock_movements_list",
        "Inspect stock movement audit log filtered by product, movement_type, or date range.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "movement_type": {"type": "string"},
                "from_date": {"type": "string"},
                "to_date": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
            }
        },
    )
    async def shop_stock_movements_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_stock_movements(
            ctx.session,
            ctx.user_id,
            product_id=args.get("product_id"),
            movement_type=args.get("movement_type"),
            from_date=args.get("from_date"),
            to_date=args.get("to_date"),
            limit=int(args.get("limit") or 100),
        )
        return {"count": len(rows), "movements": rows}

    @tool(
        "shop_customers_list",
        "List shop customers filtered by query, tier (retail/wholesale/vip), or credit balance.",
        {
            "properties": {
                "q": {"type": "string"},
                "tier": {"type": "string"},
                "has_credit_only": {"type": "boolean"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
            }
        },
    )
    async def shop_customers_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_customers(
            ctx.session,
            ctx.user_id,
            q=args.get("q"),
            tier=args.get("tier"),
            has_credit_only=bool(args.get("has_credit_only", False)),
            limit=int(args.get("limit") or 100),
        )
        return {"count": len(rows), "customers": [c.to_dict() for c in rows]}

    @tool(
        "shop_customer_history_get",
        "Get a customer's purchases, total spent, and credit payment history.",
        {
            "properties": {
                "customer_id": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 200},
            },
            "required": ["customer_id"],
        },
    )
    async def shop_customer_history_get(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.get_customer_history(
                ctx.session, ctx.user_id, str(args["customer_id"]), limit=int(args.get("limit") or 50)
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_expenses_list",
        "List recorded shop operating/inventory expenses with total amount.",
        {
            "properties": {
                "category": {"type": "string"},
                "from_date": {"type": "string"},
                "to_date": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
            }
        },
    )
    async def shop_expenses_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.list_expenses(
            ctx.session,
            ctx.user_id,
            category=args.get("category"),
            from_date=args.get("from_date"),
            to_date=args.get("to_date"),
            limit=int(args.get("limit") or 100),
        )

    @tool(
        "shop_reorder_plan_preview",
        "Preview supplier-grouped reorder plan for low/out-of-stock products, subtracting open PO quantities.",
        {
            "properties": {
                "include_out_of_stock_only": {"type": "boolean"},
                "supplier_id": {"type": "string"},
            }
        },
    )
    async def shop_reorder_plan_preview(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.suggest_reorder_purchase_orders(
            ctx.session,
            ctx.user_id,
            include_out_of_stock_only=bool(args.get("include_out_of_stock_only", False)),
            create_drafts=False,
            supplier_id=args.get("supplier_id"),
        )

    @tool(
        "shop_stocktakes_list",
        "List past physical stocktake/cycle count records and variances.",
        {"properties": {"limit": {"type": "integer", "minimum": 1, "maximum": 200}}},
    )
    async def shop_stocktakes_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_stocktakes(ctx.session, ctx.user_id, limit=int(args.get("limit") or 50))
        return {"count": len(rows), "stocktakes": [r.to_dict() for r in rows]}

    @tool(
        "shop_batches_expiring_list",
        "List open inventory lot batches sorted by earliest expiry date.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "expiring_within_days": {"type": "integer", "minimum": 0},
                "include_expired": {"type": "boolean"},
                "open_only": {"type": "boolean"},
            }
        },
    )
    async def shop_batches_expiring_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_batches(
            ctx.session,
            ctx.user_id,
            product_id=args.get("product_id"),
            expiring_within_days=args.get("expiring_within_days"),
            include_expired=bool(args.get("include_expired", True)),
            open_only=bool(args.get("open_only", True)),
        )
        return {"count": len(rows), "batches": rows}

    @tool(
        "shop_carts_list",
        "List held/parked carts and layaway deposits.",
        {
            "properties": {
                "status": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 200},
            }
        },
    )
    async def shop_carts_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_held_carts(
            ctx.session,
            ctx.user_id,
            status=args.get("status", "held"),
            limit=int(args.get("limit") or 50),
        )
        return {"count": len(rows), "carts": [c.to_dict() for c in rows]}

    @tool(
        "shop_catalog_orders_list",
        "List incoming customer catalog order requests (pending, fulfilled, cancelled).",
        {
            "properties": {
                "status": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 200},
            }
        },
    )
    async def shop_catalog_orders_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_catalog_orders(
            ctx.session,
            ctx.user_id,
            status=args.get("status"),
            limit=int(args.get("limit") or 50),
        )
        return {"count": len(rows), "catalog_orders": [o.to_dict() for o in rows]}

    @tool(
        "shop_returns_list",
        "List sale refunds, exchanges, and void records.",
        {
            "properties": {
                "sale_id": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
            }
        },
    )
    async def shop_returns_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        rows = await service.list_returns(
            ctx.session,
            ctx.user_id,
            sale_id=args.get("sale_id"),
            limit=int(args.get("limit") or 100),
        )
        return {"count": len(rows), "returns": [r.to_dict() for r in rows]}

    # ------------------------------------------------------------------
    # Extended Routine Operations & Drafts (Permission.AUTO)
    # ------------------------------------------------------------------

    @tool(
        "shop_po_update",
        "Edit items or notes on an existing draft purchase order.",
        {
            "properties": {
                "po_id": {"type": "string"},
                "items": {"type": "array", "items": {"type": "object"}},
                "notes": {"type": "string"},
            },
            "required": ["po_id"],
        },
    )
    async def shop_po_update(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            po = await service.update_purchase_order(
                ctx.session,
                ctx.user_id,
                str(args["po_id"]),
                items=args.get("items"),
                notes=args.get("notes"),
            )
            return po.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_reorder_drafts_create",
        "Create supplier-grouped draft purchase orders for low/out-of-stock items (subtracts open POs; does not send).",
        {
            "properties": {
                "include_out_of_stock_only": {"type": "boolean"},
                "supplier_id": {"type": "string"},
            }
        },
    )
    async def shop_reorder_drafts_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.suggest_reorder_purchase_orders(
            ctx.session,
            ctx.user_id,
            include_out_of_stock_only=bool(args.get("include_out_of_stock_only", False)),
            create_drafts=True,
            supplier_id=args.get("supplier_id"),
        )

    @tool(
        "shop_stocktake_record",
        "Record a physical stocktake / cycle count, compute variance, and post inventory adjustments.",
        {
            "properties": {
                "counts": {"type": "array", "items": {"type": "object"}},
                "notes": {"type": "string"},
            },
            "required": ["counts"],
        },
    )
    async def shop_stocktake_record(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            st = await service.record_stocktake(
                ctx.session, ctx.user_id, list(args["counts"]), notes=args.get("notes")
            )
            return st.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_batch_stock_in",
        "Record an inventory lot/batch with optional expiry date (FEFO) and stock_in movement.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "qty": {"type": ["string", "number"]},
                "batch_code": {"type": "string"},
                "expires_at": {"type": "string"},
                "unit_cost": {"type": ["string", "number"]},
                "unit_cost_cents": {"type": "integer"},
                "notes": {"type": "string"},
            },
            "required": ["product_id", "qty"],
        },
    )
    async def shop_batch_stock_in(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.record_batch_stock_in(
                ctx.session,
                ctx.user_id,
                str(args["product_id"]),
                args["qty"],
                batch_code=args.get("batch_code"),
                expires_at=args.get("expires_at"),
                unit_cost=args.get("unit_cost"),
                unit_cost_cents=args.get("unit_cost_cents"),
                notes=args.get("notes"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_promotion_toggle",
        "Activate or deactivate an existing promotion.",
        {
            "properties": {
                "promotion_id": {"type": "string"},
                "active": {"type": "boolean"},
            },
            "required": ["promotion_id", "active"],
        },
    )
    async def shop_promotion_toggle(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            promo = await service.set_promotion_active(
                ctx.session, ctx.user_id, str(args["promotion_id"]), active=bool(args["active"])
            )
            return promo.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_cart_hold",
        "Park/hold a counter cart or layaway deposit to resume later.",
        {
            "properties": {
                "items": {"type": "array", "items": {"type": "object"}},
                "customer_id": {"type": "string"},
                "cashier_name": {"type": "string"},
                "discount": {"type": ["string", "number"]},
                "discount_cents": {"type": "integer"},
                "discount_pct": {"type": ["string", "number"]},
                "promo_code": {"type": "string"},
                "deposit": {"type": ["string", "number"]},
                "deposit_cents": {"type": "integer"},
                "notes": {"type": "string"},
            },
            "required": ["items"],
        },
    )
    async def shop_cart_hold(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            cart = await service.park_cart(
                ctx.session,
                ctx.user_id,
                list(args["items"]),
                customer_id=args.get("customer_id"),
                cashier_name=args.get("cashier_name"),
                discount=args.get("discount"),
                discount_cents=args.get("discount_cents"),
                discount_pct=args.get("discount_pct"),
                promo_code=args.get("promo_code"),
                deposit=args.get("deposit"),
                deposit_cents=args.get("deposit_cents"),
                notes=args.get("notes"),
            )
            return cart.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_cart_resume",
        "Convert a held/parked cart (applying any deposit) into a completed POS sale.",
        {
            "properties": {
                "cart_id": {"type": "string"},
                "payment_method": {"type": "string", "enum": ["cash", "card", "transfer", "credit", "split"]},
                "extra_paid": {"type": ["string", "number"]},
                "extra_paid_cents": {"type": "integer"},
            },
            "required": ["cart_id"],
        },
    )
    async def shop_cart_resume(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.resume_held_cart(
                ctx.session,
                ctx.user_id,
                str(args["cart_id"]),
                payment_method=str(args.get("payment_method") or "cash"),
                extra_paid=args.get("extra_paid"),
                extra_paid_cents=args.get("extra_paid_cents"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_cart_cancel",
        "Cancel an open held cart without recording a sale.",
        {"properties": {"cart_id": {"type": "string"}}, "required": ["cart_id"]},
    )
    async def shop_cart_cancel(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            cart = await service.cancel_held_cart(ctx.session, ctx.user_id, str(args["cart_id"]))
            return cart.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_catalog_order_create",
        "Log an incoming customer order request from a published catalog/listing.",
        {
            "properties": {
                "customer_name": {"type": "string"},
                "items": {"type": "array", "items": {"type": "object"}},
                "share_code": {"type": "string"},
                "customer_phone": {"type": "string"},
                "customer_email": {"type": "string"},
                "delivery_address": {"type": "string"},
                "payment_method": {"type": "string"},
                "notes": {"type": "string"},
            },
            "required": ["customer_name", "items"],
        },
    )
    async def shop_catalog_order_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            order = await service.create_catalog_order(
                ctx.session,
                ctx.user_id,
                str(args["customer_name"]),
                list(args["items"]),
                share_code=args.get("share_code"),
                customer_phone=args.get("customer_phone"),
                customer_email=args.get("customer_email"),
                delivery_address=args.get("delivery_address"),
                payment_method=str(args.get("payment_method") or "cash"),
                notes=args.get("notes"),
            )
            return order.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_catalog_order_fulfill",
        "Fulfill a pending catalog order request into a ShopCustomer + completed ShopSale.",
        {
            "properties": {
                "order_id": {"type": "string"},
                "payment_method": {"type": "string"},
                "amount_paid": {"type": ["string", "number"]},
                "amount_paid_cents": {"type": "integer"},
            },
            "required": ["order_id"],
        },
    )
    async def shop_catalog_order_fulfill(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.fulfill_catalog_order(
                ctx.session,
                ctx.user_id,
                str(args["order_id"]),
                payment_method=args.get("payment_method"),
                amount_paid=args.get("amount_paid"),
                amount_paid_cents=args.get("amount_paid_cents"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_catalog_order_cancel",
        "Cancel a pending customer catalog order request.",
        {
            "properties": {
                "order_id": {"type": "string"},
                "notes": {"type": "string"},
            },
            "required": ["order_id"],
        },
    )
    async def shop_catalog_order_cancel(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            order = await service.cancel_catalog_order(
                ctx.session, ctx.user_id, str(args["order_id"]), notes=args.get("notes")
            )
            return order.to_dict()
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_product_post_draft",
        "Draft a promotional post caption and poster card for one product without publishing.",
        {
            "properties": {
                "product_id": {"type": "string"},
                "platform": {"type": "string"},
                "tone": {"type": "string"},
                "include_price": {"type": "boolean"},
                "save_to_content": {"type": "boolean"},
            },
            "required": ["product_id"],
        },
    )
    async def shop_product_post_draft(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            with user_scope(ctx.user_id):
                return await service.generate_product_post(
                    ctx.session,
                    ctx.user_id,
                    str(args["product_id"]),
                    platform=str(args.get("platform") or "whatsapp"),
                    tone=str(args.get("tone") or "friendly"),
                    include_price=bool(args.get("include_price", True)),
                    save_to_content=bool(args.get("save_to_content", False)),
                    gateway=ctx.app.gateway,
                )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    # ------------------------------------------------------------------
    # Extended Approval-Gated Tools (Refunds / Exchanging / Voiding)
    # ------------------------------------------------------------------

    @tool(
        "shop_sale_refund",
        "Process a partial or full refund (or exchange) for a sale, restocking items and updating credit/shift. Requires user approval.",
        {
            "properties": {
                "sale_id": {"type": "string"},
                "items": {"type": "array", "items": {"type": "object"}},
                "restock": {"type": "boolean"},
                "refund_method": {"type": "string", "enum": ["cash", "card", "transfer", "credit", "split"]},
                "reason": {"type": "string"},
                "exchange_items": {"type": "array", "items": {"type": "object"}},
            },
            "required": ["sale_id"],
        },
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Refund sale {args.get('sale_id')}" + (f" ({args.get('reason')})" if args.get("reason") else ""),
    )
    async def shop_sale_refund(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.refund_sale(
                ctx.session,
                ctx.user_id,
                str(args["sale_id"]),
                items=args.get("items"),
                restock=bool(args.get("restock", True)),
                refund_method=args.get("refund_method"),
                reason=args.get("reason"),
                exchange_items=args.get("exchange_items"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "shop_sale_void",
        "Void an un-refunded sale completely, restoring stock, batches, credit, and open shift. Requires user approval.",
        {
            "properties": {
                "sale_id": {"type": "string"},
                "reason": {"type": "string"},
                "restock": {"type": "boolean"},
            },
            "required": ["sale_id"],
        },
        permission=Permission.APPROVAL,
        summarize=lambda args: f"Void sale {args.get('sale_id')}" + (f" ({args.get('reason')})" if args.get("reason") else ""),
    )
    async def shop_sale_void(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.void_sale(
                ctx.session,
                ctx.user_id,
                str(args["sale_id"]),
                reason=args.get("reason"),
                restock=bool(args.get("restock", True)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
