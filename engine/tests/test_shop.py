"""Tests for steer.shop: Decimal POS math, fuzzy/barcode lookup, OCR stock-in, watchers, credit, briefings, approvals & support."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from steer.autonomy.service import is_read_only
from steer.briefing.service import gather_briefing_context
from steer.content.models import ContentItem
from steer.contacts.models import Contact
from steer.finance.models import Expense
from steer.ocr.models import OcrScan
from steer.shop import service
from steer.shop.models import (
    ShopCatalogOrder,
    ShopCustomer,
    ShopExpense,
    ShopHeldCart,
    ShopInventoryBatch,
    ShopPriceHistory,
    ShopProduct,
    ShopPromotion,
    ShopPurchaseOrder,
    ShopSale,
    ShopSaleReturn,
    ShopStocktake,
)
from steer.templates.models import GeneratedDocument
from steer.tools.messaging import Draft
from steer.watchers.models import WatchRule
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_shop_decimal_math_fuzzy_barcode_csv_and_support_lookups(app, client) -> None:
    await app.engines["scheduler"].stop()

    # 1. Configure shop profile with 7.5% tax (750 bps) and opening hours
    prof_resp = await client.put(
        "/v1/shop/profile",
        json={
            "shop_name": "Sunrise Provisions",
            "currency": "USD",
            "tax_rate_bps": 750,
            "low_stock_default": "5",
            "overdue_credit_days": 14,
            "opening_hours": {"mon_fri": "08:00-20:00", "sat": "09:00-18:00"},
            "support_phone": "+1-555-0199",
            "support_email": "help@sunrise.shop",
        },
    )
    assert prof_resp.status_code == 200, prof_resp.text
    assert prof_resp.json()["tax_rate_bps"] == 750

    # 2. Products with classic float-trap decimals (0.10, 0.30) & fractional weights (kg)
    p1_resp = await client.post(
        "/v1/shop/products",
        json={
            "name": "Fresh Milk 1L",
            "sku": "MILK-1L",
            "barcode": "8901234567890",
            "category": "dairy",
            "unit": "bottle",
            "cost": "0.10",
            "unit_price": "0.30",
            "initial_stock": "10",
            "reorder_level": "4",
            "aliases": ["whole milk", "morning dairy"],
        },
    )
    assert p1_resp.status_code == 200, p1_resp.text
    p1 = p1_resp.json()
    assert p1["cost_cents"] == 10
    assert p1["unit_price_cents"] == 30

    p2_resp = await client.post(
        "/v1/shop/products",
        json={
            "name": "Jasmine Rice",
            "sku": "RICE-KG",
            "category": "grains",
            "unit": "kg",
            "cost": "1.20",
            "unit_price": "3.33",
            "initial_stock": "5.50",
            "reorder_level": "2",
        },
    )
    assert p2_resp.status_code == 200, p2_resp.text
    p2 = p2_resp.json()

    # Barcode + fuzzy lookup
    by_barcode = await client.get("/v1/shop/products/lookup", params={"barcode": "8901234567890"})
    assert by_barcode.status_code == 200
    assert by_barcode.json()["best_match"]["id"] == p1["id"]

    by_fuzzy = await client.get("/v1/shop/products/lookup", params={"query": "whol mlk"})
    assert by_fuzzy.status_code == 200
    assert by_fuzzy.json()["best_match"]["id"] == p1["id"]

    # 3. Customer linked automatically into steer.contacts
    cust_resp = await client.post(
        "/v1/shop/customers",
        json={
            "name": "Ada Obi",
            "phone": "+234-800-111",
            "email": "ada@example.com",
            "credit_limit": "50.00",
        },
    )
    assert cust_resp.status_code == 200, cust_resp.text
    cust = cust_resp.json()
    assert cust["contact_id"] is not None

    async with app.db.session_factory() as s:
        contact_row = await s.get(Contact, cust["contact_id"])
        assert contact_row is not None
        assert contact_row.primary_email == "ada@example.com"

    # 4. Open register shift and record fractional multi-line credit/split sale
    shift_resp = await client.post("/v1/shop/shifts/open", json={"opened_by": "Ada Cashier", "opening_float": "50.00"})
    assert shift_resp.status_code == 200, shift_resp.text

    sale_resp = await client.post(
        "/v1/shop/sales",
        json={
            "customer_id": cust["id"],
            "sale_number": "ORD-1001",
            "payment_method": "cash",
            "amount_paid": "2.00",
            "discount": "0.10",
            "items": [
                {"product_id": p1["id"], "qty": "3"},
                {"product_id": p2["id"], "qty": "1.25"},
            ],
        },
    )
    assert sale_resp.status_code == 200, sale_resp.text
    sale = sale_resp.json()
    # Exact Decimal checks:
    # Line 1: 3 * 30c = 90c (cost 30c); Line 2: 1.25 * 333c = 416c (cost 150c)
    # Subtotal = 506c, discount = 10c -> net = 496c; tax 7.5% of 496c = 37c -> total = 533c
    # Paid = 200c -> credit added = 333c; COGS = 180c; profit = 496 - 180 = 316c
    assert sale["subtotal_cents"] == 506
    assert sale["discount_cents"] == 10
    assert sale["tax_cents"] == 37
    assert sale["total_cents"] == 533
    assert sale["amount_paid_cents"] == 200
    assert sale["credit_added_cents"] == 333
    assert sale["cost_of_goods_cents"] == 180
    assert sale["profit_cents"] == 316

    # Stock decreased cleanly in Decimal
    list_after = await client.get("/v1/shop/products")
    by_id = {x["id"]: x for x in list_after.json()["products"]}
    assert by_id[p1["id"]]["stock_qty"] == "7"
    assert by_id[p2["id"]]["stock_qty"] == "4.25"

    # Debtors list + partial credit repayment + close shift
    debtors_resp = await client.get("/v1/shop/debtors")
    assert debtors_resp.status_code == 200
    assert len(debtors_resp.json()["debtors"]) == 1
    assert debtors_resp.json()["debtors"][0]["credit_balance_cents"] == 333

    pay_resp = await client.post(f"/v1/shop/customers/{cust['id']}/pay", json={"amount": "1.33"})
    assert pay_resp.status_code == 200
    assert pay_resp.json()["credit_balance_cents"] == 200

    close_resp = await client.post("/v1/shop/shifts/close", json={"closing_cash": "52.00"})
    assert close_resp.status_code == 200
    closed = close_resp.json()
    assert closed["expected_cash_cents"] == 5200
    assert closed["cash_variance_cents"] == 0

    # 5. CSV import & products/sales CSV export
    csv_imp = await client.post(
        "/v1/shop/products/import-csv",
        json={
            "csv_text": "name,sku,barcode,category,unit,cost,price,stock_qty,reorder_level\nGreen Tea,TEA-GRN,11122233,beverages,box,1.50,4.00,12,3\n"
        },
    )
    assert csv_imp.status_code == 200
    assert csv_imp.json()["imported_count"] == 1

    exp_prod = await client.get("/v1/shop/products/export-csv")
    assert exp_prod.status_code == 200
    assert "TEA-GRN" in exp_prod.text and "MILK-1L" in exp_prod.text

    exp_sales = await client.get("/v1/shop/sales/export-csv")
    assert exp_sales.status_code == 200
    assert "ORD-1001" in exp_sales.text

    # 6. Verified read-only customer-support lookups (strict isolation, no cost/profit/other-customer leakage)
    ok_order = await client.get(
        "/v1/shop/support/order-status",
        params={"order_number": "ORD-1001", "customer_contact": "ada@example.com"},
    )
    assert ok_order.status_code == 200, ok_order.text
    order_view = ok_order.json()
    assert order_view["order_number"] == "ORD-1001"
    assert order_view["balance_due_cents"] == 333
    assert "cost_of_goods_cents" not in order_view
    assert "profit_cents" not in order_view

    # Phone format normalization still verifies cleanly
    ok_phone = await client.get(
        "/v1/shop/support/order-status",
        params={"order_number": "ord-1001", "customer_contact": "234 800 111"},
    )
    assert ok_phone.status_code == 200

    # Wrong contact MUST fail verification and never expose order details
    bad_contact = await client.get(
        "/v1/shop/support/order-status",
        params={"order_number": "ORD-1001", "customer_contact": "stranger@example.com"},
    )
    assert bad_contact.status_code == 404

    avail = await client.get("/v1/shop/support/availability", params={"query": "tea"})
    assert avail.status_code == 200
    tea_pub = avail.json()["products"][0]
    assert tea_pub["in_stock"] is True
    assert tea_pub["unit_price_cents"] == 400
    assert "cost_cents" not in tea_pub

    hrs = await client.get("/v1/shop/support/hours")
    assert hrs.status_code == 200
    assert hrs.json()["opening_hours"]["mon_fri"] == "08:00-20:00"
    assert hrs.json()["support_email"] == "help@sunrise.shop"


@pytest.mark.asyncio
async def test_shop_ocr_stock_in_po_watchers_briefing_and_finance_link(app, client) -> None:
    await app.engines["scheduler"].stop()

    sup_resp = await client.post(
        "/v1/shop/suppliers",
        json={"name": "FreshFarm Wholesale", "contact_name": "Kola", "email": "orders@freshfarm.example"},
    )
    assert sup_resp.status_code == 200
    sup_id = sup_resp.json()["id"]

    prod_resp = await client.post(
        "/v1/shop/products",
        json={
            "name": "Bottled Water",
            "sku": "H2O-500",
            "cost": "0.50",
            "unit_price": "1.20",
            "initial_stock": "4",
            "reorder_level": "3",
            "reorder_qty": "10",
            "preferred_supplier_id": sup_id,
        },
    )
    assert prod_resp.status_code == 200
    prod_id = prod_resp.json()["id"]

    cust_resp = await client.post(
        "/v1/shop/customers",
        json={"name": "Late Payer", "email": "late@example.com", "credit_limit": "100.00"},
    )
    cust_id = cust_resp.json()["id"]

    # Sale drops Bottled Water to 2 <= reorder_level (3) and puts Late Payer on credit 25 days ago
    past_due = datetime.now(timezone.utc) - timedelta(days=25)
    async with app.db.session_factory() as s:
        await service.record_sale(
            s,
            USER,
            [{"product_id": prod_id, "qty": "2"}],
            customer_id=cust_id,
            payment_method="credit",
            now=past_due,
        )
        cust_row = await s.get(ShopCustomer, cust_id)
        assert cust_row is not None
        cust_row.last_credit_at = past_due
        await s.commit()

    # Check watchers fires both low-stock & overdue-credit watches
    w_resp = await client.post("/v1/shop/watchers/check")
    assert w_resp.status_code == 200
    assert w_resp.json()["low_stock_count"] >= 1
    assert w_resp.json()["debtors_watched"] >= 1

    debtors_overdue = await client.get("/v1/shop/debtors", params={"overdue_only": True})
    assert debtors_overdue.status_code == 200
    assert len(debtors_overdue.json()["debtors"]) == 1

    # Draft reminder (does not send)
    draft_resp = await client.post(
        "/v1/shop/messages/draft",
        json={"recipient_type": "customer", "recipient_id": cust_id, "channel": "email"},
    )
    assert draft_resp.status_code == 200
    assert draft_resp.json()["draft"]["status"] == "draft"

    # Insert OCR supplier receipt scan and stock-in + link finance.Expense
    async with app.db.session_factory() as s:
        scan = OcrScan(
            user_id=USER,
            merchant="FreshFarm Wholesale",
            total_cents=500,
            currency="USD",
            raw_text="Bottled Water x 10 @ 0.50 = 5.00",
            structured_json=json.dumps(
                {
                    "merchant": "FreshFarm Wholesale",
                    "total_cents": 500,
                    "line_items": [{"description": "Bottled Water", "quantity": "10", "unit_price_cents": 50, "sku": "H2O-500"}],
                }
            ),
        )
        s.add(scan)
        await s.commit()
        scan_id = scan.id

    rec_resp = await client.post(
        "/v1/shop/receipts/stock-in",
        json={"ocr_scan_id": scan_id, "record_finance_expense": True},
    )
    assert rec_resp.status_code == 200, rec_resp.text
    rec_data = rec_resp.json()
    assert len(rec_data["items_stocked"]) == 1
    assert rec_data["expense"] is not None
    fin_expense_id = rec_data["expense"]["finance_expense_id"]
    assert fin_expense_id is not None

    async with app.db.session_factory() as s:
        p_row = await s.get(ShopProduct, prod_id)
        assert p_row is not None
        assert str(p_row.stock_qty).rstrip("0").rstrip(".") == "12"
        # Low stock watch rule automatically resolved when stock climbed above reorder_level!
        assert p_row.low_stock_watch_id is None
        watch = await s.scalar(
            select(WatchRule).where(
                WatchRule.user_id == USER,
                WatchRule.source_ref == f"shop:low_stock:{prod_id}",
            )
        )
        assert watch is not None
        assert watch.status == "resolved"

        fin_exp = await s.get(Expense, fin_expense_id)
        assert fin_exp is not None
        assert fin_exp.amount_cents == 500

        shop_exp = await s.get(ShopExpense, rec_data["expense"]["id"])
        assert shop_exp is not None
        assert shop_exp.finance_expense_id == fin_exp.id

    # EOD briefing section provider & /v1/shop/today
    today_resp = await client.get("/v1/shop/today")
    assert today_resp.status_code == 200
    assert today_resp.json()["low_stock_count"] == 0

    async with app.db.session_factory() as s:
        snap = await gather_briefing_context(s, USER, kind="evening")
        assert "shop_eod" in snap
        assert "low_stock_items" in snap["shop_eod"]


@pytest.mark.asyncio
async def test_shop_agent_autonomy_and_all_five_approval_gates(app, client, fake_outbound) -> None:
    await app.engines["scheduler"].stop()

    reg_names = set(app.registry.names())
    for expected in (
        "shop_profile_get",
        "shop_products_list",
        "shop_product_lookup",
        "shop_today_summary",
        "shop_debtors_list",
        "shop_export_report",
        "shop_watchers_check",
        "shop_support_order_status",
        "shop_support_availability_lookup",
        "shop_support_hours_get",
        "shop_product_upsert",
        "shop_sale_record",
        "shop_po_draft",
        "shop_message_draft",
        "shop_price_change",
        "shop_message_send",
        "shop_po_submit",
        "shop_item_delete",
        "shop_listing_publish",
    ):
        assert expected in reg_names, f"Missing tool {expected}"

    # Verify read-only classification aligns with steer.autonomy.service
    for ro in (
        "shop_profile_get",
        "shop_products_list",
        "shop_product_lookup",
        "shop_today_summary",
        "shop_debtors_list",
        "shop_export_report",
        "shop_watchers_check",
        "shop_support_order_status",
        "shop_support_availability_lookup",
        "shop_support_hours_get",
    ):
        assert is_read_only(ro), f"{ro} should classify as read-only for autonomy!"

    # Setup seed entities for approval tests
    async with app.db.session_factory() as s:
        prod = await service.create_or_update_product(
            s, USER, "Artisan Coffee", sku="COF-1", cost="2.00", unit_price="5.00", initial_stock="20"
        )
        promo = await service.create_promotion(
            s, USER, "Weekend Roast Deal", kind="pct_off", discount_value="15", product_ids=[prod.id]
        )
        cust = await service.upsert_shop_customer(s, USER, "Bola", email="bola@example.com")
        sup = await service.upsert_supplier(s, USER, "Roastery Co", email="supply@roastery.example")
        po = await service.create_purchase_order(s, USER, sup.id, [{"product_id": prod.id, "qty": "5"}])
        draft_res = await service.draft_customer_or_supplier_message(
            s, USER, recipient_type="customer", recipient_id=cust.id, body_text="Hello Bola, invoice ready."
        )
        await s.commit()
        prod_id = prod.id
        promo_id = promo.id
        po_id = po.id
        draft_id = draft_res["draft"]["id"]

    # Script agent calls for all 5 Permission.APPROVAL tools; verify every one halts before mutating state
    approval_cases = [
        (
            "shop_price_change",
            {"product_id": prod_id, "new_price": "5.75", "reason": "Bean cost increase"},
            "Price changed.",
        ),
        (
            "shop_message_send",
            {"draft_id": draft_id, "channel": "email"},
            "Sent reminder.",
        ),
        (
            "shop_po_submit",
            {"po_id": po_id},
            "Submitted PO.",
        ),
        (
            "shop_listing_publish",
            {"promotion_id": promo_id, "title": "Coffee Flash Promo"},
            "Published promo.",
        ),
        (
            "shop_item_delete",
            {"entity_type": "product", "entity_id": prod_id},
            "Deleted product.",
        ),
    ]

    for tname, targs, done_text in approval_cases:
        app.gateway.script = [
            reply(tool_calls=[tool_call(tname, targs)]),
            reply(done_text),
        ]
        res = await app.runtime.run(USER, f"Execute {tname}")
        assert res.approvals, f"{tname} must gate behind Permission.APPROVAL"
        aid = res.approvals[0]

        pending_resp = await client.get("/v1/approvals")
        assert pending_resp.status_code == 200
        pending_map = {a["id"]: a for a in pending_resp.json()}
        assert pending_map[aid]["status"] == "pending"
        assert pending_map[aid]["tool_name"] == tname

        # Before approval: DB state untouched
        async with app.db.session_factory() as s:
            if tname == "shop_price_change":
                assert (await s.get(ShopProduct, prod_id)).unit_price_cents == 500
            elif tname == "shop_message_send":
                assert (await s.get(Draft, draft_id)).status == "draft"
            elif tname == "shop_po_submit":
                assert (await s.get(ShopPurchaseOrder, po_id)).status == "draft"
            elif tname == "shop_listing_publish":
                assert (await s.get(ShopPromotion, promo_id)).published is False
            elif tname == "shop_item_delete":
                assert (await s.get(ShopProduct, prod_id)).active is True

        # Approve and verify mutation took effect
        dec = await client.post(f"/v1/approvals/{aid}/approve", json={})
        assert dec.status_code == 200, dec.text
        assert dec.json()["status"] == "executed", dec.json()

        async with app.db.session_factory() as s:
            if tname == "shop_price_change":
                assert (await s.get(ShopProduct, prod_id)).unit_price_cents == 575
                hist = (await s.execute(select(ShopPriceHistory).where(ShopPriceHistory.product_id == prod_id))).scalars().all()
                assert len(hist) == 1
            elif tname == "shop_message_send":
                assert (await s.get(Draft, draft_id)).status == "sent"
            elif tname == "shop_po_submit":
                assert (await s.get(ShopPurchaseOrder, po_id)).status == "ordered"
            elif tname == "shop_listing_publish":
                p = await s.get(ShopPromotion, promo_id)
                assert p is not None and p.published is True
            elif tname == "shop_item_delete":
                assert (await s.get(ShopProduct, prod_id)).active is False


@pytest.mark.asyncio
async def test_shop_variants_packs_tiers_product_posts_labels_and_catalog_orders(app, client, fake_gateway) -> None:
    await app.engines["scheduler"].stop()
    fake_gateway.calls.clear()

    # 1. Product with pack pricing, variants + variant barcode, and wholesale/bulk tiers
    p_resp = await client.post(
        "/v1/shop/products",
        json={
            "name": "Artisan Soda",
            "sku": "SODA-BASE",
            "barcode": "7700001",
            "category": "beverages",
            "unit": "bottle",
            "cost": "0.50",
            "unit_price": "1.20",
            "initial_stock": "30",
            "reorder_level": "6",
            "description": "Chilled ginger hibiscus fizz",
            "image_url": "https://cdn.example.shop/soda.jpg",
            "pack_unit": "carton",
            "pack_size": "12",
            "pack_price": "10.00",
            "variants": [
                {
                    "id": "v_ginger",
                    "name": "Ginger 330ml",
                    "sku": "SODA-GNG",
                    "barcode": "7700001-G",
                    "stock_qty": "20",
                },
                {
                    "id": "v_lime",
                    "name": "Lime 330ml",
                    "sku": "SODA-LIM",
                    "barcode": "7700001-L",
                    "unit_price": "1.30",
                    "stock_qty": "10",
                },
            ],
            "price_tiers": [
                {"tier": "bulk", "min_qty": "5", "unit_price": "0.95"},
                {"tier": "wholesale", "min_qty": "3", "unit_price": "0.80"},
            ],
        },
    )
    assert p_resp.status_code == 200, p_resp.text
    prod = p_resp.json()
    assert prod["pack_unit"] == "carton"
    assert prod["pack_price_cents"] == 1000
    assert prod["in_stock"] is True

    # Variant barcode lookup (REST + direct no-agent tool)
    v_look = await client.get("/v1/shop/products/lookup", params={"barcode": "7700001-L"})
    assert v_look.status_code == 200
    assert v_look.json()["best_match"]["id"] == prod["id"]
    assert v_look.json()["matched_variant"]["id"] == "v_lime"

    t_look = await client.post("/v1/tools/shop_product_lookup/run", json={"arguments": {"barcode": "7700001-G"}})
    assert t_look.status_code == 200 and t_look.json()["ok"] is True
    assert t_look.json()["result"]["matched_variant"]["id"] == "v_ginger"
    assert fake_gateway.calls == []

    # 2. Wholesale customer + sale using 1 carton (12 bottles COGS!) + 4 Ginger variants (wholesale tier 0.80!)
    cust = (
        await client.post(
            "/v1/shop/customers",
            json={"name": "Metro Cafe", "phone": "+1555000222", "tier": "wholesale"},
        )
    ).json()
    assert cust["tier"] == "wholesale"

    sale_resp = await client.post(
        "/v1/shop/sales",
        json={
            "customer_id": cust["id"],
            "cashier_name": "Nadia",
            "payment_method": "card",
            "items": [
                {"product_id": prod["id"], "qty": "1", "unit_mode": "pack"},
                {"barcode": "7700001-G", "qty": "4"},
            ],
        },
    )
    assert sale_resp.status_code == 200, sale_resp.text
    sale = sale_resp.json()
    assert sale["subtotal_cents"] == 1000 + (4 * 80)
    # 1 carton = 12 * 50 cents + 4 variants = 4 * 50 cents -> 800 cents COGS
    assert sale["cost_of_goods_cents"] == 800
    assert sale["cashier_name"] == "Nadia"
    assert sale["lines"][0]["pack_size_used"] == "12"
    assert sale["lines"][1]["tier_applied"] == "wholesale"

    # Stock deducted by 12 + 4 = 16 -> 14 left; Ginger variant 20 - 4 = 16
    after_list = (await client.get("/v1/shop/products", params={"q": "Artisan"})).json()["products"]
    assert after_list[0]["stock_qty"] == "14"
    v_ginger = next(v for v in after_list[0]["variants"] if v["id"] == "v_ginger")
    assert v_ginger["stock_qty"] == "16"

    # 3. Product post draft + shelf labels + publish listing + catalog order intake -> fulfill
    post_resp = await client.post(
        f"/v1/shop/products/{prod['id']}/post",
        json={"platform": "instagram", "include_price": True, "save_to_content": True},
    )
    assert post_resp.status_code == 200, post_resp.text
    post_data = post_resp.json()
    assert "Artisan Soda" in post_data["caption"]
    assert post_data["content_item_id"] is not None

    async with app.db.session_factory() as s:
        ci = await s.get(ContentItem, post_data["content_item_id"])
        assert ci is not None and ci.status == "draft"

    labels_resp = await client.get("/v1/shop/labels", params={"product_ids": prod["id"]})
    assert labels_resp.status_code == 200
    assert labels_resp.json()["count"] == 1
    assert "carton" in labels_resp.json()["labels"][0]["pack_label"]

    pub_resp = await client.post("/v1/shop/listings/publish", json={"title": "Weekend Drinks", "in_stock_only": True})
    assert pub_resp.status_code == 200, pub_resp.text
    assert pub_resp.json()["published"] is True
    assert pub_resp.json()["share_code"] is not None and pub_resp.json()["share"]["code"] == pub_resp.json()["share_code"]

    ord_resp = await client.post(
        "/v1/shop/catalog-orders",
        json={
            "customer_name": "walkin buyer",
            "customer_phone": "+1555888999",
            "share_code": pub_resp.json()["share_code"],
            "items": [{"product_id": prod["id"], "qty": "2"}],
        },
    )
    assert ord_resp.status_code == 200, ord_resp.text
    ord_id = ord_resp.json()["id"]
    assert ord_resp.json()["status"] == "pending"
    assert ord_resp.json()["estimated_total_cents"] == 240

    ful_resp = await client.post(f"/v1/shop/catalog-orders/{ord_id}/fulfill", json={"payment_method": "transfer"})
    assert ful_resp.status_code == 200, ful_resp.text
    assert ful_resp.json()["catalog_order"]["status"] == "fulfilled"
    assert ful_resp.json()["sale"]["total_cents"] == 240

    # Cancel a second catalog order cleanly
    ord2 = (
        await client.post(
            "/v1/shop/catalog-orders",
            json={"customer_name": "Cancel Buyer", "items": [{"product_id": prod["id"], "qty": "1"}]},
        )
    ).json()
    can_resp = await client.post(f"/v1/shop/catalog-orders/{ord2['id']}/cancel", json={"notes": "Changed mind"})
    assert can_resp.status_code == 200 and can_resp.json()["status"] == "cancelled"


@pytest.mark.asyncio
async def test_shop_reports_promos_refunds_exchanges_voids_and_approval_gates(app, client) -> None:
    await app.engines["scheduler"].stop()
    await client.post("/v1/shop/shifts/open", json={"opened_by": "Sam", "opening_float": "50.00"})

    p1 = (
        await client.post(
            "/v1/shop/products",
            json={"name": "Espresso Beans", "sku": "ESP-1", "category": "coffee", "cost": "2.00", "unit_price": "5.00", "initial_stock": "20"},
        )
    ).json()
    p2 = (
        await client.post(
            "/v1/shop/products",
            json={"name": "Filter Paper", "sku": "FIL-1", "category": "accessories", "cost": "0.50", "unit_price": "2.00", "initial_stock": "30"},
        )
    ).json()

    now = datetime.now(timezone.utc)
    yesterday = (now - timedelta(days=1)).date().isoformat()
    tomorrow = (now + timedelta(days=1)).date().isoformat()

    expired_pr = (
        await client.post(
            "/v1/shop/promotions",
            json={"title": "Expired Sale", "kind": "pct_off", "discount_value": "50", "ends_at": yesterday},
        )
    ).json()
    future_pr = (
        await client.post(
            "/v1/shop/promotions",
            json={"title": "Tomorrow Promo", "kind": "pct_off", "discount_value": "15", "starts_at": tomorrow},
        )
    ).json()
    bogo_pr = (
        await client.post(
            "/v1/shop/promotions",
            json={
                "title": "BOGO Coffee",
                "kind": "bogo",
                "discount_value": "100",
                "buy_qty": 2,
                "get_qty": 1,
                "category": "coffee",
                "auto_apply": True,
            },
        )
    ).json()
    code_pr = (
        await client.post(
            "/v1/shop/promotions",
            json={
                "title": "Save 20%",
                "kind": "pct_off",
                "discount_value": "20",
                "promo_code": "SAVE20",
                "min_spend": "5.00",
            },
        )
    ).json()

    # Window & min-spend enforcement
    bad_exp = await client.post("/v1/shop/sales", json={"items": [{"product_id": p1["id"], "qty": "1"}], "promotion_id": expired_pr["id"]})
    assert bad_exp.status_code == 400
    bad_fut = await client.post("/v1/shop/sales", json={"items": [{"product_id": p1["id"], "qty": "1"}], "promotion_id": future_pr["id"]})
    assert bad_fut.status_code == 400
    bad_min = await client.post("/v1/shop/sales", json={"items": [{"product_id": p2["id"], "qty": "1"}], "promo_code": "SAVE20"})
    assert bad_min.status_code == 400

    # Auto-apply BOGO: buy 3 coffee beans -> 1 unit free (-500 cents)
    bogo_sale = (
        await client.post(
            "/v1/shop/sales",
            json={"items": [{"product_id": p1["id"], "qty": "3"}], "payment_method": "cash"},
        )
    ).json()
    assert bogo_sale["subtotal_cents"] == 1500
    assert bogo_sale["discount_cents"] == 500
    assert bogo_sale["total_cents"] == 1000
    assert bogo_sale["applied_promotions"][0]["id"] == bogo_pr["id"]

    # Toggle BOGO inactive, verify explicit SAVE20 coupon works on 2x p1 ($10 - 20% = $8) + credit payment logging
    await client.post(f"/v1/shop/promotions/{bogo_pr['id']}/active", json={"active": False})
    promos_active = (await client.get("/v1/shop/promotions")).json()["promotions"]
    assert all(pr["id"] != bogo_pr["id"] for pr in promos_active)
    assert any(pr["id"] == code_pr["id"] for pr in promos_active)

    cust = (await client.post("/v1/shop/customers", json={"name": "Kofi", "credit_limit": "50.00"})).json()
    coupon_sale = (
        await client.post(
            "/v1/shop/sales",
            json={
                "customer_id": cust["id"],
                "payment_method": "credit",
                "amount_paid": "2.00",
                "promo_code": "save20",
                "items": [{"product_id": p1["id"], "qty": "2"}],
            },
        )
    ).json()
    assert coupon_sale["discount_cents"] == 200
    assert coupon_sale["total_cents"] == 800
    assert coupon_sale["credit_added_cents"] == 600

    await client.post(
        f"/v1/shop/customers/{cust['id']}/pay",
        json={"amount": "2.00", "payment_method": "transfer", "notes": "Partial repayment"},
    )
    hist = (await client.get(f"/v1/shop/customers/{cust['id']}/history")).json()
    assert len(hist["credit_payments"]) == 1
    assert hist["credit_payments"][0]["payment_method"] == "transfer"
    assert hist["customer"]["credit_balance_cents"] == 400

    # Expense deducted in net profit report + sales listing + digital receipt saved
    await client.post("/v1/shop/expenses", json={"merchant": "Power Co", "amount": "3.00", "category": "utilities"})
    receipt = (await client.get(f"/v1/shop/sales/{coupon_sale['id']}/receipt", params={"save_template_doc": True})).json()
    assert "Receipt" in receipt["text_receipt"] and "SAVE20" in receipt["text_receipt"]
    assert receipt["document_id"] is not None
    async with app.db.session_factory() as s:
        assert await s.get(GeneratedDocument, receipt["document_id"]) is not None

    for period in ("day", "week", "month", "year"):
        rep = (await client.get("/v1/shop/reports", params={"period": period})).json()
        assert rep["sales_count"] == 2
        assert rep["revenue_cents"] == 1800
        assert rep["cost_of_goods_cents"] == 1000
        assert rep["gross_profit_cents"] == 800
        assert rep["expenses_cents"] == 300
        assert rep["net_profit_cents"] == 500
        assert rep["credit_collected_cents"] == 200

    inv_rep = (await client.get("/v1/shop/reports/products")).json()
    assert inv_rep["top_sellers"][0]["product_id"] == p1["id"]
    assert any(sm["product_id"] == p2["id"] for sm in inv_rep["dead_stock"])

    # Partial refund (1 of 2 beans, restocked) -> customer credit balance reduced -> then refund remaining 1 + exchange p2
    r1 = (
        await client.post(
            f"/v1/shop/sales/{coupon_sale['id']}/refund",
            json={"items": [{"product_id": p1["id"], "qty": "1"}], "restock": True, "reason": "Torn bag"},
        )
    ).json()
    assert r1["sale"]["status"] == "partially_refunded"
    assert r1["return"]["refund_cents"] == 400
    assert r1["return"]["credit_reduced_cents"] == 400

    r2 = (
        await client.post(
            f"/v1/shop/sales/{coupon_sale['id']}/refund",
            json={
                "items": [{"product_id": p1["id"], "qty": "1"}],
                "restock": True,
                "exchange_items": [{"product_id": p2["id"], "qty": "2"}],
            },
        )
    ).json()
    assert r2["sale"]["status"] == "refunded"
    assert r2["sale"]["refunded_cents"] == coupon_sale["total_cents"]
    assert r2["exchange_sale"]["total_cents"] == 400

    # Void a fresh sale and confirm excluded from revenue
    v_sale = (await client.post("/v1/shop/sales", json={"items": [{"product_id": p2["id"], "qty": "1"}]})).json()
    v_res = (await client.post(f"/v1/shop/sales/{v_sale['id']}/void", json={"reason": "Cashier typo"})).json()
    assert v_res["voided"] is True and v_res["sale"]["status"] == "voided"
    day_after = (await client.get("/v1/shop/reports", params={"period": "day"})).json()
    assert day_after["voided_count"] == 1

    # Verify new Permission.APPROVAL agent tools (shop_sale_refund, shop_sale_void) gate properly
    s_agent1 = (await client.post("/v1/shop/sales", json={"items": [{"product_id": p2["id"], "qty": "1"}]})).json()
    s_agent2 = (await client.post("/v1/shop/sales", json={"items": [{"product_id": p2["id"], "qty": "1"}]})).json()
    for tname, targs in (
        ("shop_sale_refund", {"sale_id": s_agent1["id"], "reason": "Customer return"}),
        ("shop_sale_void", {"sale_id": s_agent2["id"], "reason": "Duplicate entry"}),
    ):
        app.gateway.script = [reply(tool_calls=[tool_call(tname, targs)]), reply("Done.")]
        run_res = await app.runtime.run(USER, f"Run {tname}")
        assert run_res.approvals
        aid = run_res.approvals[0]
        async with app.db.session_factory() as s:
            assert (await s.get(ShopSale, targs["sale_id"])).status == "completed"
        dec = await client.post(f"/v1/approvals/{aid}/approve", json={})
        assert dec.status_code == 200 and dec.json()["status"] == "executed"
        async with app.db.session_factory() as s:
            expected_st = "refunded" if tname == "shop_sale_refund" else "voided"
            assert (await s.get(ShopSale, targs["sale_id"])).status == expected_st


@pytest.mark.asyncio
async def test_shop_oos_reorder_po_partial_receive_stocktake_fefo_carts_and_direct_tools(app, client, fake_gateway) -> None:
    await app.engines["scheduler"].stop()
    fake_gateway.calls.clear()

    # Check is_read_only for every new read-only tool
    for ro_tool in (
        "shop_sales_report",
        "shop_inventory_report",
        "shop_sales_list",
        "shop_sale_get",
        "shop_sale_receipt_get",
        "shop_labels_get",
        "shop_promotions_list",
        "shop_suppliers_list",
        "shop_po_list",
        "shop_stock_movements_list",
        "shop_customers_list",
        "shop_customer_history_get",
        "shop_expenses_list",
        "shop_reorder_plan_preview",
        "shop_stocktakes_list",
        "shop_batches_expiring_list",
        "shop_carts_list",
        "shop_catalog_orders_list",
        "shop_returns_list",
    ):
        assert is_read_only(ro_tool) is True, f"{ro_tool} must satisfy is_read_only"
    for mut_tool in ("shop_stocktake_record", "shop_cart_hold", "shop_sale_refund", "shop_sale_void"):
        assert is_read_only(mut_tool) is False

    sup = (await client.post("/v1/shop/suppliers", json={"name": "FreshDepot", "email": "orders@fresh.test"})).json()
    p_oos = (
        await client.post(
            "/v1/shop/products",
            json={
                "name": "Olive Oil 1L",
                "category": "pantry",
                "cost": "4.00",
                "unit_price": "7.50",
                "initial_stock": "0",
                "reorder_level": "5",
                "reorder_qty": "15",
                "preferred_supplier_id": sup["id"],
            },
        )
    ).json()
    assert p_oos["out_of_stock"] is True

    p_yogurt = (
        await client.post(
            "/v1/shop/products",
            json={
                "name": "Greek Yogurt",
                "category": "dairy",
                "cost": "1.00",
                "unit_price": "2.50",
                "initial_stock": "0",
                "reorder_level": "3",
                "reorder_qty": "10",
                "preferred_supplier_id": sup["id"],
            },
        )
    ).json()

    oos_list = (await client.get("/v1/shop/products", params={"out_of_stock_only": True})).json()["products"]
    assert {p["id"] for p in oos_list} == {p_oos["id"], p_yogurt["id"]}

    # Existing open draft PO for 5 Olive Oils reduces suggested reorder from 15 to 10; PATCH PO updates qty to 6 -> needed 9
    po1 = (
        await client.post(
            "/v1/shop/purchase-orders",
            json={"supplier_id": sup["id"], "items": [{"product_id": p_oos["id"], "qty": "5"}]},
        )
    ).json()
    po1_patched = (
        await client.patch(
            f"/v1/shop/purchase-orders/{po1['id']}",
            json={"items": [{"product_id": p_oos["id"], "qty": "6"}], "notes": "Updated to 6"},
        )
    ).json()
    assert po1_patched["items"][0]["qty"] == "6"

    preview = (await client.post("/v1/shop/purchase-orders/suggest-reorder", json={"create_drafts": False})).json()
    grp = preview["supplier_groups"][0]
    oil_sug = next(it for it in grp["items"] if it["product_id"] == p_oos["id"])
    assert oil_sug["already_on_order_qty"] == "6" and oil_sug["qty"] == "9"

    # Draft reorder POs automatically & receive partially with damaged qty and batch expiry
    drafted = (await client.post("/v1/shop/purchase-orders/suggest-reorder", json={"create_drafts": True})).json()
    assert len(drafted["created_draft_pos"]) == 1
    po2_id = drafted["created_draft_pos"][0]["id"]

    exp_soon = (datetime.now(timezone.utc) + timedelta(days=3)).date().isoformat()
    exp_later = (datetime.now(timezone.utc) + timedelta(days=30)).date().isoformat()

    part1 = (
        await client.post(
            f"/v1/shop/purchase-orders/{po2_id}/receive",
            json={
                "received_items": [
                    {
                        "product_id": p_oos["id"],
                        "received_qty": "4",
                        "damaged_qty": "1",
                        "batch_code": "OIL-LOT-1",
                        "expires_at": exp_later,
                    }
                ],
                "record_finance_expense": True,
            },
        )
    ).json()
    assert part1["purchase_order"]["status"] == "partially_received"
    assert any(b["product_id"] == p_oos["id"] and b["remaining_qty"] == "4" for b in part1["backorders"])

    # Stock in 2 dated batches for Yogurt via /batches (earlier + later), verify FEFO + expiry watcher
    await client.post(
        "/v1/shop/batches",
        json={"product_id": p_yogurt["id"], "qty": "5", "batch_code": "YOG-LATE", "expires_at": exp_later},
    )
    await client.post(
        "/v1/shop/batches",
        json={"product_id": p_yogurt["id"], "qty": "4", "batch_code": "YOG-EARLY", "expires_at": exp_soon},
    )
    # Sell 3 -> FEFO must consume YOG-EARLY first (4 -> 1 remaining, YOG-LATE stays 5)
    await client.post("/v1/shop/sales", json={"items": [{"product_id": p_yogurt["id"], "qty": "3"}]})
    batches = (await client.get("/v1/shop/batches", params={"product_id": p_yogurt["id"]})).json()["batches"]
    by_code = {b["batch_code"]: b for b in batches}
    assert by_code["YOG-EARLY"]["qty_remaining"] == "1"
    assert by_code["YOG-LATE"]["qty_remaining"] == "5"

    w_res = (await client.post("/v1/shop/watchers/check")).json()
    assert w_res["expiry_batches_watched"] >= 1

    # Physical stocktake adjusts discrepancy and records audit movement
    st_res = (
        await client.post(
            "/v1/shop/stocktakes",
            json={"counts": [{"product_id": p_yogurt["id"], "counted_qty": "5"}], "notes": "Broken cup"},
        )
    ).json()
    assert st_res["variance_items_count"] == 1
    mvs = (await client.get("/v1/shop/stock-movements", params={"product_id": p_yogurt["id"], "movement_type": "adjustment"})).json()["movements"]
    assert len(mvs) == 1 and mvs[0]["qty_delta"] == "-1"

    # Parked cart / layaway deposit -> resume via direct /v1/tools/{name}/run without AI!
    hold_res = await client.post(
        "/v1/tools/shop_cart_hold/run",
        json={
            "arguments": {
                "items": [{"product_id": p_oos["id"], "qty": "2"}],
                "deposit": "5.00",
                "notes": "Customer stepped out for cash",
            }
        },
    )
    assert hold_res.status_code == 200 and hold_res.json()["ok"] is True
    cart_id = hold_res.json()["result"]["id"]

    resumed = await client.post(
        "/v1/tools/shop_cart_resume/run",
        json={"arguments": {"cart_id": cart_id, "payment_method": "cash", "extra_paid": "10.00"}},
    )
    assert resumed.status_code == 200 and resumed.json()["ok"] is True
    assert resumed.json()["result"]["cart"]["status"] == "completed"
    assert resumed.json()["result"]["sale"]["total_cents"] == 1500
    assert resumed.json()["result"]["sale"]["amount_paid_cents"] == 1500

    # Consequential direct tool requires confirm=true (428 without, 200 with confirm)
    s_direct = (await client.post("/v1/shop/sales", json={"items": [{"product_id": p_oos["id"], "qty": "1"}]})).json()
    no_conf = await client.post("/v1/tools/shop_sale_void/run", json={"arguments": {"sale_id": s_direct["id"], "reason": "Direct button"}})
    assert no_conf.status_code == 428
    with_conf = await client.post(
        "/v1/tools/shop_sale_void/run",
        json={"arguments": {"sale_id": s_direct["id"], "reason": "Direct button"}, "confirm": True},
    )
    assert with_conf.status_code == 200 and with_conf.json()["ok"] is True
    assert with_conf.json()["result"]["voided"] is True

    # Direct read-only report tool runs without AI
    rep_direct = await client.post("/v1/tools/shop_sales_report/run", json={"arguments": {"period": "month"}})
    assert rep_direct.status_code == 200 and rep_direct.json()["ok"] is True
    assert fake_gateway.calls == []


@pytest.mark.asyncio
async def test_shop_g2_money_integrity_returns_outbound_and_concurrency(app, client, monkeypatch) -> None:
    """Verify G2 fixes: duplicate sale-line returns, honest outbound queue/fail-closed messaging, and CAS concurrency checks."""
    from steer.shop import operations, returns, service
    from steer.shop.helpers import ShopConflictError
    from steer.shop.models import ShopProduct
    from steer.telegram.models import TelegramLink
    from steer.tools.messaging import Draft
    from tests.conftest import USER

    await app.engines["scheduler"].stop()
    user = USER

    # 1. Duplicate (product_id, variant_id) lines in a single sale + partial/exhausted refund & exact restock
    async with app.db.session_factory() as s:
        prof = await service.get_or_create_profile(s, user)
        prof.tax_rate_bps = 1000
        prod = await service.create_or_update_product(
            s,
            user,
            "Coffee Bag",
            unit_price_cents=1000,
            cost_cents=400,
            initial_stock="20",
        )
        sale = await service.record_sale(
            s,
            user,
            items=[
                {"product_id": prod.id, "qty": "2", "line_discount_cents": 200},
                {"product_id": prod.id, "qty": "3"},
            ],
            amount_paid_cents=5280,
        )
        await s.commit()

        prod_id = prod.id
        sale_id = sale.id
        assert len(sale.lines) == 2
        line1_id = sale.lines[0]["line_id"]
        line2_id = sale.lines[1]["line_id"]
        assert line1_id != line2_id
        assert (await s.get(ShopProduct, prod_id)).stock_qty == 15

        # Refund only line 1 explicitly -> net 1800c + 180c proportional tax = 1980c
        r1 = await returns.refund_sale(
            s,
            user,
            sale_id,
            items=[{"line_id": line1_id, "qty": "2"}],
            restock=True,
            reason="Line 1 damaged",
        )
        await s.commit()
        assert r1["return"]["refund_cents"] == 1980
        assert (await s.get(ShopProduct, prod_id)).stock_qty == 17

        # Re-refunding line 1 must fail cleanly (not steal capacity from line 2)
        with pytest.raises(ValueError):
            await returns.refund_sale(
                s,
                user,
                sale_id,
                items=[{"line_id": line1_id, "qty": "1"}],
                restock=True,
            )
        await s.rollback()

        # Partial + final refund on line 2
        r2 = await returns.refund_sale(
            s,
            user,
            sale_id,
            items=[{"line_id": line2_id, "qty": "2"}],
            restock=True,
        )
        await s.commit()
        assert r2["return"]["refund_cents"] == 2200
        assert (await s.get(ShopProduct, prod_id)).stock_qty == 19

        r3 = await returns.refund_sale(
            s,
            user,
            sale_id,
            items=[{"line_id": line2_id, "qty": "1"}],
            restock=True,
        )
        await s.commit()
        assert r3["return"]["refund_cents"] == 1100
        assert (await s.get(ShopProduct, prod_id)).stock_qty == 20
        assert r3["sale"]["status"] == "refunded"

    # 2. shop_message_send fail-closed without outbound engine & real OutboundEngine -> status="queued"
    async with app.db.session_factory() as s:
        cust = await service.upsert_shop_customer(s, user, "Alice", phone="998877", email=None)
        prep = await service.draft_customer_or_supplier_message(
            s, user, recipient_type="customer", recipient_id=cust.id, body_text="Order ready!", channel="telegram"
        )
        draft_id = prep["draft"]["id"]
        s.add(TelegramLink(user_id=user, chat_id="998877", telegram_user_id="998877", active=True))
        await s.commit()

        # Without outbound engine, must fail closed and leave Draft untouched in "draft"
        with pytest.raises(ValueError, match="isn't available"):
            await service.send_customer_or_supplier_message(s, user, draft_id=draft_id, outbound=None)
        d_row = await s.get(Draft, draft_id)
        assert d_row is not None and d_row.status == "draft"

        # With real OutboundEngine via /v1/tools/shop_message_send/run, queues honestly instead of faking "sent"
        from cryptography.fernet import Fernet
        from steer.outbound.credentials import Cipher

        await app.engines["outbound"].stop()
        monkeypatch.setattr(app.engines["outbound"], "cipher", Cipher(Fernet.generate_key().decode()))
        monkeypatch.setattr(app.engines["telegram"], "ensure_client", lambda: object())
        out_resp = await client.post(
            "/v1/tools/shop_message_send/run",
            json={"arguments": {"draft_id": draft_id, "channel": "telegram"}, "confirm": True},
        )
        assert out_resp.status_code == 200 and out_resp.json()["ok"] is True, out_resp.json()
        out_res = out_resp.json()["result"]
        assert out_res["queued"] is True
        assert out_res["status"] == "queued"
    async with app.db.session_factory() as s:
        d_after = await s.get(Draft, draft_id)
        assert d_after is not None and d_after.status == "queued"

    # 3. Real concurrent stock CAS guard inside record_stock_movement raises ShopConflictError cleanly & maps to HTTP 409
    async with app.db.session_factory() as s:
        race_prod = await service.create_or_update_product(
            s, user, "Limited Widget", unit_price_cents=500, cost_cents=200, initial_stock="1"
        )
        await s.commit()
        r_pid = race_prod.id

    async with app.db.session_factory() as s1:
        orig_scalar = s1.scalar

        async def _racing_scalar(*args, **kwargs):
            res_obj = await orig_scalar(*args, **kwargs)
            if isinstance(res_obj, ShopProduct) and res_obj.id == r_pid:
                async with app.db.session_factory() as s2:
                    await service.record_stock_movement(s2, user, r_pid, "sale", "-1")
                    await s2.commit()
            return res_obj

        s1.scalar = _racing_scalar  # type: ignore[method-assign]
        with pytest.raises(ShopConflictError):
            await service.record_stock_movement(s1, user, r_pid, "sale", "-1")
        await s1.rollback()

    # Also verify HTTP layer maps ShopConflictError -> 409 Conflict
    async def _raise_conflict(*args, **kwargs):
        raise ShopConflictError("Concurrent stock update detected")

    monkeypatch.setattr(service, "record_sale", _raise_conflict)
    conflict_resp = await client.post("/v1/shop/sales", json={"items": [{"product_id": r_pid, "qty": "1"}]})
    assert conflict_resp.status_code == 409


def test_shop_bogo_promo_handles_huge_qty_without_oom() -> None:
    """Verify G3 BOGO promo evaluation uses O(lines) arithmetic rather than expanding unit_prices * qty."""
    from decimal import Decimal
    import time

    from steer.shop import promos
    from steer.shop.models import ShopPromotion
    from tests.conftest import USER

    promo = ShopPromotion(
        user_id=USER,
        title="BOGO Mega",
        kind="bogo",
        discount_value=Decimal("100"),
        buy_qty=1,
        get_qty=1,
        product_ids=[],
        active=True,
    )
    t0 = time.perf_counter()
    disc = promos.compute_promotion_discount(
        promo,
        [{"product_id": "p1", "qty": "1000000", "unit_price_cents": 1000, "net_line_cents": 1_000_000_000}],
        1_000_000_000,
        strict=True,
    )
    assert disc == 500_000_000

    mixed_disc = promos.compute_promotion_discount(
        promo,
        [
            {"product_id": "p1", "qty": "500000", "unit_price_cents": 1500, "net_line_cents": 750_000_000},
            {"product_id": "p2", "qty": "500000", "unit_price_cents": 500, "net_line_cents": 250_000_000},
        ],
        1_000_000_000,
        strict=True,
    )
    assert mixed_disc == 250_000_000
    assert (time.perf_counter() - t0) < 0.5




@pytest.mark.asyncio
async def test_shop_g4_publish_error_propagation_and_csv_formula_sanitization(app, client, monkeypatch):
    import csv
    import io
    from steer.education import sharing
    from steer.shop import service as shop_service
    from steer.shop.models import ShopPromotion

    p_resp = await client.post(
        "/v1/shop/products",
        json={
            "name": "=cmd|'/C calc'!A0",
            "sku": "+1+2",
            "barcode": "-@SUM(A1)",
            "category": "@cat",
            "unit": "\tunit",
            "cost": "1.00",
            "price": "5.00",
            "stock_qty": "10",
        },
    )
    assert p_resp.status_code in (200, 201)
    prod_id = p_resp.json()["id"]

    promo_resp = await client.post(
        "/v1/shop/promotions",
        json={"title": "Broken Share Promo", "kind": "pct_off", "discount_value": "10", "product_ids": [prod_id]},
    )
    assert promo_resp.status_code in (200, 201)
    promo_id = promo_resp.json()["id"]

    # publish_listing must propagate share creation errors and keep promo.published = False
    async def _boom(*args, **kwargs):
        raise RuntimeError("share backend failed")

    monkeypatch.setattr(sharing, "create_share", _boom)
    async with app.db.session_factory() as s:
        with pytest.raises(RuntimeError, match="share backend failed"):
            await shop_service.publish_listing(s, USER, promotion_id=promo_id)
        await s.rollback()
        promo_row = await s.get(ShopPromotion, promo_id)
        assert promo_row is not None
        assert promo_row.published is False

    # CSV exports neutralize formula-injection prefixes
    async with app.db.session_factory() as s:
        prod_csv = await shop_service.export_products_csv(s, USER)
    rows = list(csv.reader(io.StringIO(prod_csv)))
    evil_row = next(r for r in rows[1:] if "calc" in r[1])
    assert evil_row[1].startswith("'=")
    assert evil_row[2].startswith("'+")
    assert evil_row[3].startswith("'-")
    assert evil_row[4].startswith("'@")


@pytest.mark.asyncio
async def test_shop_sale_idempotency_operation_id_and_sale_number(app, client):
    from steer.shop import service as shop_service
    from steer.shop.models import ShopProduct

    async with app.db.session_factory() as s:
        prod = await shop_service.create_or_update_product(
            s,
            USER,
            "Idempotent Product",
            unit_price_cents=1000,
            cost_cents=400,
            initial_stock="10",
            reorder_level="0",
        )
        prod_id = prod.id
        await s.commit()

    # 1. Retrying record_sale with same sale_number returns existing sale and deducts stock once
    sale_ids = []
    for _ in range(2):
        async with app.db.session_factory() as s:
            sale = await shop_service.record_sale(
                s,
                USER,
                [{"product_id": prod_id, "qty": "1"}],
                amount_paid_cents=1000,
                sale_number="SAME-DUMMY-RECEIPT",
            )
            sale_ids.append(sale.id)
            await s.commit()
    assert sale_ids[0] == sale_ids[1]
    async with app.db.session_factory() as s:
        p_row = await s.get(ShopProduct, prod_id)
        assert float(p_row.stock_qty) == 9.0

    # 2. HTTP /v1/shop/sales with explicit operation_id is idempotent on retry and rejects mismatched payload
    r1 = await client.post(
        "/v1/shop/sales",
        json={
            "operation_id": "op-checkout-1",
            "items": [{"product_id": prod_id, "qty": "1"}],
            "amount_paid_cents": 1000,
        },
    )
    r2 = await client.post(
        "/v1/shop/sales",
        json={
            "operation_id": "op-checkout-1",
            "items": [{"product_id": prod_id, "qty": 1}],
            "amount_paid_cents": 1000,
        },
    )
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]
    async with app.db.session_factory() as s:
        p_row = await s.get(ShopProduct, prod_id)
        assert float(p_row.stock_qty) == 8.0

    # Mismatched payload on same operation_id fails with 400 and does not change stock
    r_conflict = await client.post(
        "/v1/shop/sales",
        json={
            "operation_id": "op-checkout-1",
            "items": [{"product_id": prod_id, "qty": "2"}],
            "amount_paid_cents": 2000,
        },
    )
    assert r_conflict.status_code == 400
    async with app.db.session_factory() as s:
        p_row = await s.get(ShopProduct, prod_id)
        assert float(p_row.stock_qty) == 8.0
