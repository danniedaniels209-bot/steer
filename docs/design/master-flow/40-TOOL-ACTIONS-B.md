# Tools inside tools, Part B (Antigravity)

Plan only, no code (user decision, 17 Nov 2026). Images are excluded from this round.
Format and standard actions: [40-TOOL-ACTIONS-STANDARD.md](40-TOOL-ACTIONS-STANDARD.md).
Route = exists in backend today; **GAP** = needs building; *phone* = phone-side execution only.
Screen IDs cite `docs/design/SCREEN-MAP.md` (S01–S99, N01–N35).
Every tool below also inherits **Ask STEER about this** (`POST /v1/agent/run` with the tool entity/ID passed in context).

---

## 1. Shop Operations (POS, Inventory, Commercial Controls)

### 1.1 POS Sale & Checkout Cart
- **Parent summary (where it appears):** "Sale #1042 · 3 items · $42.50 · Paid (Cash)" on Shop root (S23), Today recent sales, or Chat receipt cards.
- **Opens:** S24 (Sale / POS Counter) → N31 (Sale history / detail and receipt).
- **The thing:** Counter register screen with live line items, barcode scanner, variant/pack selector, customer attribution, discount coupons, and multi-tender checkout.
- **Edit in place:** Add/remove items, adjust quantities, toggle retail/wholesale pack tiers, attach customer, apply promo coupon. Completed sales are immutable; adjustments happen via Refund (`POST /v1/shop/sales/{sale_id}/refund`) or Void (`POST /v1/shop/sales/{sale_id}/void`).
- **Standard actions:**
  - Save draft: Park/Hold cart via `POST /v1/shop/carts/hold` (held carts act as draft sales).
  - Share: Share receipt via message attachment or native share sheet (*phone*).
  - Send nearby: Send receipt or cart payload to paired phone via `mobile/src/nearby` (*phone*).
  - Export / Print: Formatted thermal plain-text and Markdown receipt `GET /v1/shop/sales/{sale_id}/receipt` (`shop/api.py:637`); CSV sales ledger export `GET /v1/shop/sales/export-csv` (`shop/api.py:615`).
  - Remind me: Reminder for customer credit balance repayment via `POST /v1/watchers`.
  - Pin to Today: **GAP** (phone preference to pin active register).
  - Duplicate: **GAP** (re-populate cart from a past sale receipt).
  - Delete / Void: `POST /v1/shop/sales/{sale_id}/void` (`shop/api.py:681`) restores inventory, batches, and shift totals (requires user approval).
  - Undo: Handled via Void before register shift close (`POST /v1/shop/sales/{sale_id}/void`).
- **Own extra elements:**
  - Quick barcode scanner input (`GET /v1/shop/products/lookup?barcode=` `shop/api.py:427`).
  - Customer credit check & balance limit indicator (`GET /v1/shop/customers/{customer_id}/history`).
  - Multi-tender payment modal: Cash with change calculator, Debtor Credit, Bank Transfer, Split Tender.
  - Thermal receipt preview with business logo, tax breakdown (BPS), and return policy.
- **Sub-tools (children):** Line items (quantity, unit price, line discount), Customer selector, Coupon/Promo code applier, Tender payment processor.
- **Settings that belong to it:** Shop profile tax rate (`tax_rate_bps`), default currency, receipt header/footer (`GET/PUT /v1/shop/profile` `shop/api.py:310, 316`).
- **Links to other tools:** Products (S25), Held carts (S88), Debtors (S26), Register shift (N32), Finance expenses (S32).
- **Agent use:** `shop_sale_record` (`shop/tools.py:102`), `shop_sale_get`, `shop_sale_receipt_get`, `shop_sales_list`, `shop_sale_refund`, `shop_sale_void`.
- **GAPs:** Direct POS hardware driver for ESC/POS USB printers; native cash drawer kick trigger.

---

### 1.2 Held Carts & Layaway Deposits
- **Parent summary (where it appears):** "Held cart #C03 · 4 items · $65.00 · Deposit $20.00" on Shop counter banner (S24) or Held Carts list (S88).
- **Opens:** S88 (Held carts).
- **The thing:** Suspended shopping carts and layaway orders with optional customer deposits, keeping counter traffic moving.
- **Edit in place:** Resume into counter cart (`POST /v1/shop/carts/{cart_id}/resume` `shop/api.py:1176`), adjust deposit, or discard (`POST /v1/shop/carts/{cart_id}/cancel` `shop/api.py:1199`).
- **Standard actions:**
  - Save draft: Cart hold is inherently a draft state (`POST /v1/shop/carts/hold` `shop/api.py:1160`).
  - Share: Send quote/cart summary to customer via message draft `POST /v1/shop/messages/draft`.
  - Send nearby: Send cart contents to customer phone over local Wi-Fi (*phone*).
  - Export / Print: Print quotation ticket via `calc_quotation` / templates.
  - Remind me: Layaway pickup or payment reminder watcher `POST /v1/watchers`.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP**.
  - Delete: Cancel held cart via `POST /v1/shop/carts/{cart_id}/cancel` (releases reserved items).
  - Undo: **GAP** (cancelled cart is deleted).
- **Own extra elements:**
  - Deposit payment logger (cash/transfer recorded toward final checkout).
  - Expiry timer / auto-release date for held inventory.
  - Customer name, phone, and optional counter reference note.
- **Sub-tools (children):** Reserved line items, deposit ledger, customer attribution.
- **Settings:** Cart reservation hold duration (default hours before release).
- **Links to other tools:** Sale counter (S24), Customer accounts (S26), Stock inventory (S25).
- **Agent use:** `shop_cart_hold`, `shop_cart_resume`, `shop_cart_cancel`, `shop_carts_list` (`shop/tools.py`).
- **GAPs:** Automated SMS/WhatsApp alert when a held cart deposit reaches its layaway deadline.

---

### 1.3 Products & Catalog
- **Parent summary (where it appears):** "Organic Milk 1L · SKU: MILK-01 · 24 in stock · $3.50" on Stock list (S25), Product editor (N30), or Chat lookup.
- **Opens:** S25 (Stock) → N30 (Product detail and editor).
- **The thing:** Master catalog record containing SKU, barcode, category, unit, cost price, retail price, wholesale pack tiers, and low-stock threshold.
- **Edit in place:** Update product details (`POST /v1/shop/products` `shop/api.py:411`), adjust price with audit reason (`POST /v1/shop/products/{product_id}/price` `shop/api.py:504`), bulk import/export CSV (`POST /v1/shop/products/import-csv`, `GET /v1/shop/products/export-csv`).
- **Standard actions:**
  - Save draft: **GAP** (products save immediately; no draft product state).
  - Share: Share product details or promotional card to customer chat/social.
  - Send nearby: Send product specifications or price sheet to nearby device.
  - Export / Print: Printable shelf price & barcode labels (`GET /v1/shop/labels` `shop/api.py:474`); Catalog CSV export (`GET /v1/shop/products/export-csv`).
  - Remind me: Low stock reorder reminder watcher (`POST /v1/shop/watchers/check`).
  - Pin to Today: **GAP**.
  - Duplicate: Duplicate product as new variant/flavour (**GAP**).
  - Delete: Soft-delete/deactivate product via `DELETE /v1/shop/entities/{entity_type}/{entity_id} (entity_type='product')` (`shop/api.py:1280`, requires approval).
  - Undo: **GAP** (re-activate deactivated product.; no dedicated undo route).
- **Own extra elements:**
  - Margin & markup calculator (Retail vs Cost: calculates gross profit margin % live).
  - Draft social media promotional post (`POST /v1/shop/products/{product_id}/post` `shop/api.py:521`).
  - Barcode camera scanner lookup (`GET /v1/shop/products/lookup`).
  - Stock movement audit history link.
- **Sub-tools (children):** Price tiers (retail, wholesale, VIP), Packaging units (single, pack, carton), Barcode generator/printer, Supplier link.
- **Settings:** Default low stock threshold (`low_stock_default`), default tax rate (`tax_rate_bps`).
- **Links to other tools:** Stock movements (S25), Batches & expiry (S85), Purchase orders (N33), Price labels (N32).
- **Agent use:** `shop_product_upsert`, `shop_product_lookup`, `shop_products_list`, `shop_price_change` (approval), `shop_csv_import`, `shop_item_delete` (approval), `shop_product_post_draft`.
- **GAPs:** Multi-image product gallery (images currently excluded/single photo URL only).

---

### 1.4 Stock & Movements
- **Parent summary (where it appears):** "Stock Movement: +50 units (Stock In) · Paracetamol 500mg" on Stock movements log (S25) or Activity feed.
- **Opens:** S25 (Stock) / S84 (Shop tools).
- **The thing:** Immutable ledger of all inventory increments and decrements: stock_in, sale, adjustment, return, and waste.
- **Edit in place:** Adjust stock with exact Decimal delta and required reason note (`POST /v1/shop/products/stock` `shop/api.py:449`). Audit rows are append-only.
- **Standard actions:**
  - Save draft: **GAP** (movements execute immediately).
  - Share: Share movement ledger report with manager.
  - Send nearby: Send inventory status sheet to warehouse picker.
  - Export / Print: Stock movement audit log export (`GET /v1/shop/stock-movements` `shop/api.py:488`).
  - Remind me: Scheduled stock check watcher.
  - Pin to Today: **GAP**.
  - Duplicate: Repeat movement batch (**GAP**).
  - Delete: **GAP** (no delete route for stock movements; inventory audit log is immutable).
  - Undo: **GAP** (requires inverse adjustment).
- **Own extra elements:**
  - Waste / shrinkage logger with loss reason (damage, expired, lost).
  - Live stock level indicator with low-stock badge (`stock_status: in_stock | low_stock | out_of_stock`).
  - Reorder suggestion button linking to Purchase Order draft.
- **Sub-tools (children):** Movement entry form, Filter by type (stock_in, sale, adjustment, return, waste), Date range selector.
- **Settings:** Critical low-stock alert threshold.
- **Links to other tools:** Product detail (N30), Batches (S85), Stocktake (S86), Purchase Orders (N33).
- **Agent use:** `shop_stock_move`, `shop_stock_movements_list`, `shop_watchers_check`.
- **GAPs:** Multi-warehouse / multi-location inventory bins (single store location assumed today).

---

### 1.5 Batches & Expiry (FEFO)
- **Parent summary (where it appears):** "Batch #B-2026-04 · Exp: 12 Dec 2026 · 40 units remaining" on Batches screen (S85) or Product detail (N30).
- **Opens:** S85 (Batches) / N30 (Product detail).
- **The thing:** First-Expired-First-Out (FEFO) batch tracking module recording manufacturer lot number, expiry date, quantity, and cost price.
- **Edit in place:** Stock in new lot batch (`POST /v1/shop/batches` `shop/api.py:1135`), adjust batch quantities.
- **Standard actions:**
  - Save draft: **GAP**.
  - Share: Export expiring batches notice to staff.
  - Send nearby: Send batch verification list to receiving dock.
  - Export / Print: Expiring batches report (`GET /v1/shop/batches` `shop/api.py:1115`).
  - Remind me: Expiry watcher alert 30/60/90 days before expiration (`POST /v1/watchers`).
  - Pin to Today: **GAP**.
  - Duplicate: **GAP**.
  - Delete: **GAP** (no delete route for inventory batches).
  - Undo: **GAP**.
- **Own extra elements:**
  - Days-to-expiry countdown chips (Green: >90d, Amber: <30d, Red: Expired).
  - Automated clearance markdown suggestion for near-expiry batches.
  - FEFO order dispatch enforcement warning when selling newer batch.
- **Sub-tools (children):** Lot number recorder, Expiry date calendar picker, Supplier invoice reference.
- **Settings:** Early expiry alert warning horizon (default 30 days).
- **Links to other tools:** Stock movements (S25), Purchase Order receiving (N33), Promotions/Discounts (N32).
- **Agent use:** `shop_batch_stock_in`, `shop_batches_expiring_list`.
- **GAPs:** Automated price decay algorithm for products approaching expiry date.

---

### 1.6 Physical Stocktake & Cycle Count
- **Parent summary (where it appears):** "Stocktake #ST-01 · 120 items counted · Variance -$14.20" on Stocktake screen (S86).
- **Opens:** S86 (Stocktake).
- **The thing:** Physical inventory audit interface comparing expected system stock against physically counted stock, computing count variances and valuation impacts.
- **Edit in place:** Enter counted quantities per product/batch, calculate variance, and post official adjustments (`POST /v1/shop/stocktakes` `shop/api.py:1101`).
- **Standard actions:**
  - Save draft: **GAP** (save in-progress count sheet before final posting.; saves directly).
  - Share: Share stocktake variance summary with business owner.
  - Send nearby: Distribute count sheets to multiple counting phones (*phone*).
  - Export / Print: Stocktake variance sheet and valuation report (`GET /v1/shop/stocktakes` `shop/api.py:1091`).
  - Remind me: Monthly cycle count reminder watcher (`POST /v1/scheduler/schedules`).
  - Pin to Today: **GAP**.
  - Duplicate: Start new count based on same category list (**GAP**).
  - Delete: **GAP** (no delete route for stocktakes).
  - Undo: **GAP** (posted adjustments become permanent stock movements).
- **Own extra elements:**
  - Barcode scan-to-count increment mode.
  - Shrinkage cost variance summary ($ loss vs gain).
  - One-tap "Post stock adjustments" to update live inventory levels immediately.
- **Sub-tools (children):** Category/shelf count filter, Variance review table, Blind count mode toggle.
- **Settings:** Cycle count frequency schedule.
- **Links to other tools:** Products (S25), Batches (S85), Reports (S90).
- **Agent use:** `shop_stocktake_record`, `shop_stocktakes_list`.
- **GAPs:** Collaborative multi-user live count reconciliation over local Wi-Fi.

---

### 1.7 Returns, Refunds & Voids
- **Parent summary (where it appears):** "Refund #RF-44 · Sale #1042 · -$15.00 · Restocked" on Returns screen (S87) or Sale history (N31).
- **Opens:** S87 (Return / refund) / N31 (Sale history and receipt).
- **The thing:** Return and refund manager handling item returns, damaged goods write-offs, customer exchanges, store credit, and full transaction voids.
- **Edit in place:** Select returned items, choose restock vs waste, issue cash refund or credit note (`POST /v1/shop/sales/{sale_id}/refund` `shop/api.py:656`). Void un-refunded sale completely (`POST /v1/shop/sales/{sale_id}/void` `shop/api.py:681`).
- **Standard actions:**
  - Save draft: **GAP**.
  - Share: Send refund note or credit receipt to customer via message draft.
  - Send nearby: Send credit voucher payload to customer phone.
  - Export / Print: Credit note / refund voucher printout.
  - Remind me: Store credit expiration reminder.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP**.
  - Delete: **GAP** (no delete route for sale returns; audit records are immutable).
  - Undo: **GAP** (refund transactions are permanent financial events).
- **Own extra elements:**
  - Reason code selector (defective, wrong size, expired, customer change of mind).
  - Restock toggle (Return to shelf vs write off as waste).
  - Customer credit balance update option.
  - Consequential action review gate (requires user approval).
- **Sub-tools (children):** Returned items picker, Restock/Waste decision, Refund method (cash/credit/exchange).
- **Settings:** Store return policy window (e.g. 14 days, receipt required).
- **Links to other tools:** Sale history (N31), Debtors (S26), Stock movements (S25), Cash shift (N32).
- **Agent use:** `shop_sale_refund` (approval), `shop_sale_void` (approval), `shop_returns_list`.
- **GAPs:** Partial refund of multi-tender split payments (currently refunds to primary tender).

---

### 1.8 Debtors, Customer Accounts & Credit
- **Parent summary (where it appears):** "John Doe · Owed $120.00 · 14 days overdue · Limit $200" on Debtors screen (S26).
- **Opens:** S26 (Debtors / customers) → S71 (Message composer for reminder).
- **The thing:** Customer credit management tracking store accounts, total purchases, credit limits, outstanding balances, payment terms, and repayment history.
- **Edit in place:** Upsert customer details and credit limit (`POST /v1/shop/customers` `shop/api.py:737`), record debt repayment (`POST /v1/shop/customers/{customer_id}/pay` `shop/api.py:763`), draft payment reminder message (`POST /v1/shop/messages/draft` `shop/api.py:786`).
- **Standard actions:**
  - Save draft: Draft payment reminder saved to `GET /v1/drafts`.
  - Share: Share customer account statement via WhatsApp / SMS / Email.
  - Send nearby: Transmit statement over local Wi-Fi (*phone*).
  - Export / Print: Customer statement PDF / CSV export (`GET /v1/shop/debtors` `shop/api.py:753`).
  - Remind me: Overdue debt collection watcher (`POST /v1/shop/watchers/check`).
  - Pin to Today: **GAP**
  - Duplicate: **GAP**.
  - Delete: Deactivate customer account (`DELETE /v1/shop/entities/{entity_type}/{entity_id} (entity_type='customer')`, approval).
  - Undo: **GAP** (re-activate deactivated customer.; no dedicated undo route).
- **Own extra elements:**
  - Overdue aging buckets (Current, 1-30 days, 31-60 days, 60+ days).
  - One-tap "Draft payment reminder" generating polite WhatsApp message.
  - Repayment logger with method (Cash, Bank transfer, Mobile money).
  - Customer lifetime purchase history (`GET /v1/shop/customers/{customer_id}/history` `shop/api.py:724`).
- **Sub-tools (children):** Customer profile, Credit ledger, Repayment dialog, Reminder message generator.
- **Settings:** Default credit limit, overdue days threshold (`overdue_credit_days`).
- **Links to other tools:** POS Sale (S24), Contacts (S46), Messages (S50), Finance income (S32).
- **Agent use:** `shop_customer_upsert`, `shop_customers_list`, `shop_debtors_list`, `shop_customer_history_get`, `shop_credit_payment`, `shop_message_draft`, `shop_message_send` (approval).
- **GAPs:** Automated scheduled sending of debtor reminders without manual draft approval.

---

### 1.9 Suppliers & Purchase Orders (Reorder Plan)
- **Parent summary (where it appears):** "PO #PO-102 · Metro Wholesalers · 5 items · $450.00 · Draft" on Suppliers & POs screen (N33).
- **Opens:** N33 (Suppliers and purchase orders).
- **The thing:** Procurement engine managing supplier contact details, lead times, draft PO creation, reorder calculations, supplier order dispatch, and goods receipt with batch ingestion.
- **Edit in place:** Create/update supplier (`POST /v1/shop/suppliers` `shop/api.py:813`), draft PO (`POST /v1/shop/purchase-orders` `shop/api.py:860`), edit line items (`PATCH /v1/shop/purchase-orders/{po_id}` `shop/api.py:887`), submit to supplier (`POST /v1/shares/{code}/submit` `shop/api.py:902`), receive stock (`POST /v1/shop/purchase-orders/{po_id}/receive` `shop/api.py:919`).
- **Standard actions:**
  - Save draft: POs start as editable drafts (`status: draft`).
  - Share: Share PO as PDF/text to supplier via email or WhatsApp.
  - Send nearby: Send PO document to supplier device.
  - Export / Print: Printable PO order sheet export (`GET /v1/shop/purchase-orders/{po_id}`).
  - Remind me: Expected delivery date reminder watcher (`POST /v1/watchers`).
  - Pin to Today: **GAP**.
  - Duplicate: Repeat PO order for same supplier (**GAP**).
  - Delete: **GAP** (no delete route for purchase orders; status updated to cancelled via `PATCH /v1/shop/purchase-orders/{po_id}`).
  - Undo: **GAP** (received orders update stock permanently).
- **Own extra elements:**
  - Auto-reorder suggestion generator (`POST /v1/shop/purchase-orders/suggest-reorder` `shop/api.py:841`) calculating low/out-of-stock items grouped by supplier.
  - OCR Supplier receipt ingest (`POST /v1/shop/receipts/stock-in` `shop/api.py:947`) converting scanned invoice image into inventory stock-in.
  - Partial receiving workflow with batch number and expiry date entry.
- **Sub-tools (children):** Supplier catalog, PO item editor, Delivery receiver, Invoice OCR scanner.
- **Settings:** Default supplier lead time (days), reorder buffer quantity.
- **Links to other tools:** Products (S25), Batches (S85), OCR Scanner (S18), Expenses (S32).
- **Agent use:** `shop_supplier_upsert`, `shop_suppliers_list`, `shop_po_draft`, `shop_po_update`, `shop_po_list`, `shop_po_submit` (approval), `shop_po_receive`, `shop_receipt_stock_in`, `shop_reorder_plan_preview`, `shop_reorder_drafts_create`.
- **GAPs:** Multi-currency supplier purchase orders (currently assumes store base currency).

---

### 1.10 Promotions, Discounts & Catalog Listings
- **Parent summary (where it appears):** "Weekend Sale: 15% OFF Groceries · Active · Code: WKND15" on Shop configuration (N32) or Shop tools (S84).
- **Opens:** N32 (Shop configuration and commercial controls).
- **The thing:** Discount rule builder and omnichannel public catalog publisher supporting percentage off, fixed amount off, bundle pricing, and BOGO deals.
- **Edit in place:** Create promotion (`POST /v1/shop/promotions` `shop/api.py:1009`), toggle active status (`POST /v1/shop/promotions/{id}/active` `shop/api.py:1025`), publish promotional listing (`POST /v1/shop/promotions/{id}/publish` `shop/api.py:1040`), publish shoppable catalog share card (`POST /v1/shop/listings/publish` `shop/api.py:1067`).
- **Standard actions:**
  - Save draft: **GAP** (promotions save directly; no draft promotion state).
  - Share: Share promotional flyer or product listing link to WhatsApp/social.
  - Send nearby: Broadcast promotional listing over local Wi-Fi (*phone*).
  - Export / Print: Shelf promo talker cards and flyers.
  - Remind me: Promotion end date reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: Duplicate campaign with new dates (**GAP**).
  - Delete: **GAP** (no delete route for promotions; deactivated via `POST /v1/shop/promotions/{promotion_id}/active`).
  - Undo: **GAP** (reactivate promotion.; no dedicated undo route).
- **Own extra elements:**
  - Discount rule engine: Percentage discount (`pct_off`), Fixed amount discount (`amount_off`), Bundle deals, Buy-One-Get-One (`bogo`).
  - Auto-apply vs Coupon promo code requirement.
  - Start and end date schedule with automated expiration.
  - Public web listing generator creating shareable shopping card.
- **Sub-tools (children):** Target products/category selector, Discount terms form, Schedule dates, Share card preview.
- **Settings:** Maximum promotional discount cap.
- **Links to other tools:** POS Sale (S24), Content Studio (S41), Inbound Catalog Orders (S89).
- **Agent use:** `shop_promotion_create`, `shop_promotions_list`, `shop_promotion_toggle`, `shop_listing_publish` (approval).
- **GAPs:** Customer tier-specific promotional coupons (e.g. VIP only).

---

### 1.11 Cash Register Shifts & Float
- **Parent summary (where it appears):** "Shift #14 · Opened 08:30 · Cash in drawer: $245.00 · Open" on Shop counter banner (S24) or Shop config (N32).
- **Opens:** N32 (Shop configuration) / S24 (Sale register).
- **The thing:** Cash drawer reconciliation tracker recording opening cash float, expected cash from daily sales/refunds/expenses, closing cash count, and over/short variance.
- **Edit in place:** Open shift with float (`POST /v1/shop/shifts/open` `shop/api.py:1295`), close shift with counted cash (`POST /v1/shop/shifts/close` `shop/api.py:1309`).
- **Standard actions:**
  - Save draft: **GAP** (shift state is live in database).
  - Share: Share Z-report shift summary with owner.
  - Send nearby: Send end-of-day report to back-office device.
  - Export / Print: Printable End-of-Day (EOD) Z-report summary.
  - Remind me: EOD register closing reminder watcher (`POST /v1/watchers`).
  - Pin to Today: **GAP**
  - Duplicate: **GAP**.
  - Delete: **GAP** (shifts are financial audit records).
  - Undo: **GAP**.
- **Own extra elements:**
  - Opening cash float input.
  - Live expected cash calculation: `Opening Float + Cash Sales - Cash Refunds - Cash Shop Expenses`.
  - Closing cash denomination counter (bills & coins breakdown).
  - Cash over/short variance calculation with explanation note.
- **Sub-tools (children):** Denomination calculator, Cash drop recorder, Shift summary report.
- **Settings:** Required shift reconciliation policy before logout.
- **Links to other tools:** POS Sale (S24), Shop expenses (S84), Finance report (S32).
- **Agent use:** `shop_shift_open`, `shop_shift_close`.
- **GAPs:** Mid-day cash drop / cash skimming recording endpoint.

---

### 1.12 Shelf & Price Labels
- **Parent summary (where it appears):** "Labels: 24 items · Standard Shelf 40x30mm · Ready to print" on Shop tools (S84).
- **Opens:** N32 (Shop configuration) / S84 (Shop tools).
- **The thing:** Label printing utility generating shelf price tags, barcode stickers, and promotional talkers formatted for label sheets or thermal printers.
- **Edit in place:** Select products, choose label template format, filter by category or recent price changes (`GET /v1/shop/labels` `shop/api.py:474`).
- **Standard actions:**
  - Save draft: **GAP**.
  - Share: Send PDF labels sheet to print shop or manager.
  - Send nearby: Send print job to network printer / nearby laptop (*phone*).
  - Export / Print: Download formatted PDF / printable HTML label sheets.
  - Remind me: Print labels reminder after price updates.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP**.
  - Delete: **GAP** (no label queue delete route).
  - Undo: **GAP**.
- **Own extra elements:**
  - Barcode symbology renderer (EAN-13, Code 128, UPC).
  - Large price display with currency symbol and pack size.
  - Batch number and expiry date printing on label.
- **Sub-tools (children):** Label queue manager, Label template size selector (shelf edge, product tag, barcode sticker).
- **Settings:** Default label size format and currency symbol.
- **Links to other tools:** Products (S25), Price changes (N30), Batches (S85).
- **Agent use:** `shop_labels_get`.
- **GAPs:** Direct Bluetooth/Wi-Fi mobile label printer SDK integration (e.g. Zebra/Brother).

---

### 1.13 Inbound Catalogue Orders
- **Parent summary (where it appears):** "Order #ORD-88 · Alice Smith · 2 items · $34.00 · Pending" on Catalogue orders screen (S89).
- **Opens:** S89 (Catalogue / orders).
- **The thing:** Inbound order receiver managing orders submitted by customers via published web catalogs or social listings.
- **Edit in place:** View incoming orders (`GET /v1/shop/catalog-orders` `shop/api.py:1213`), fulfill order into completed sale (`POST /v1/shop/catalog-orders/{order_id}/fulfill` `shop/api.py:1241`), or cancel order (`POST /v1/shop/catalog-orders/{order_id}/cancel` `shop/api.py:1264`).
- **Standard actions:**
  - Save draft: **GAP** (manually log incoming telephone order (`post /v1/shop/catalog-orders` `shop/api.py:1224`).; saves directly).
  - Share: Send order confirmation message to customer via WhatsApp.
  - Send nearby: Send order packing slip to stockroom device.
  - Export / Print: Packing slip and delivery note export.
  - Remind me: Order fulfillment deadline watcher.
  - Pin to Today: **GAP** (pin pending orders counter to Today.)
  - Duplicate: **GAP**.
  - Delete: Cancel order (`POST /v1/shop/catalog-orders/{order_id}/cancel`).
  - Undo: **GAP**.
- **Own extra elements:**
  - Auto-customer matching by phone/email.
  - One-tap "Fulfill to Sale" which creates POS sale record, deducts stock, and records payment.
  - Delivery address and fulfillment note tracker.
- **Sub-tools (children):** Order line review, Customer contact panel, Fulfillment processor.
- **Settings:** Auto-accept catalog orders toggle.
- **Links to other tools:** POS Sale (S24), Customer accounts (S26), Stock inventory (S25).
- **Agent use:** `shop_catalog_orders_list`, `shop_catalog_order_create`, `shop_catalog_order_fulfill`, `shop_catalog_order_cancel`.
- **GAPs:** Real-time push notification on incoming web order arrival.

---

### 1.14 Shop Operating Expenses
- **Parent summary (where it appears):** "Shop Expense: Store Electricity · $85.00 · Utilities" on Shop tools (S84) or Finance (S32).
- **Opens:** S84 (Shop tools) / S32 (Money).
- **The thing:** Shop-specific operational expense tracker (rent, packaging, utilities, cleaner, transport) deducting directly from store net profit calculations and syncing to general finance.
- **Edit in place:** Record shop expense (`POST /v1/shop/expenses` `shop/api.py:979`), view expense history (`GET /v1/shop/expenses` `shop/api.py:965`).
- **Standard actions:**
  - Save draft: **GAP** (logged immediately).
  - Share: Share expense receipt with business accountant.
  - Send nearby: Transmit expense voucher over local Wi-Fi.
  - Export / Print: Shop expense ledger CSV export.
  - Remind me: Recurring shop utility payment reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: Repeat recurring monthly expense (**GAP**).
  - Delete: `DELETE /v1/finance/expenses/{expense_id}` (via linked finance expense, requires approval).
  - Undo: **GAP**.
- **Own extra elements:**
  - Shop expense category picker (Packaging, Utilities, Rent, Staff wages, Repairs, Transport).
  - Shift cash drawer integration (option to pay expense from register cash float).
  - Cross-posting into `steer.finance` general ledger automatically.
- **Sub-tools (children):** Expense form, Receipt scan attachment (OCR), Register cash deduction toggle.
- **Settings:** Expense approval limit.
- **Links to other tools:** Register shifts (N32), Finance expenses (S32), Shop reports (S90).
- **Agent use:** `shop_expense_record`, `shop_expenses_list`.
- **GAPs:** Automated split between business operating expenses and personal expenses.

---

### 1.15 Shop Reports & KPI Analytics
- **Parent summary (where it appears):** "Today: $1,420 revenue · 32% margin · 4 low-stock items" on Shop root (S23) or Reports (S90).
- **Opens:** S90 (Shop reports) / S23 (Shop root).
- **The thing:** Real-time business intelligence dashboard delivering revenue, cost of goods sold (COGS), gross margin %, net profit, inventory valuation, and top-selling products.
- **Edit in place:** Filter by date preset (Today, Yesterday, Last 7 Days, Month, Year, Custom range) (`GET /v1/shop/reports` `shop/api.py:362`), inspect product margin breakdown (`GET /v1/shop/reports/products` `shop/api.py:338`), inspect live KPIs (`GET /v1/shop/today` `shop/api.py:330`).
- **Standard actions:**
  - Save draft: **GAP** (n/a (read-only reporting).; saves directly).
  - Share: Share daily/weekly performance summary to owner chat.
  - Send nearby: Send executive report to manager tablet.
  - Export / Print: CSV sales export (`GET /v1/shop/sales/export-csv`), Product catalog export (`GET /v1/shop/products/export-csv`), PDF report (**GAP**).
  - Remind me: Scheduled weekly executive summary watcher.
  - Pin to Today: **GAP** (pin today's revenue tile to Today tab.)
  - Duplicate: **GAP** (n/a.)
  - Delete: N/A.
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Dead stock detector (items with zero sales in 30/60/90 days).
  - Total inventory valuation at cost vs retail price.
  - Overdue debtor exposure total.
  - Net profit calculation: `Gross Revenue - COGS - Shop Expenses`.
- **Sub-tools (children):** Date range picker, Product performance table, Inventory valuation widget, Export manager.
- **Settings:** Reporting financial week start day (Monday vs Sunday).
- **Links to other tools:** POS Sales (S24), Stock (S25), Debtors (S26), Finance (S32).
- **Agent use:** `shop_today_summary`, `shop_sales_report`, `shop_inventory_report`, `shop_export_report`.
- **GAPs:** Visual charting library on mobile (currently tables and numeric metrics).

---

## 2. Money and Financial Planning

### 2.1 Expenses & Income Transactions
- **Parent summary (where it appears):** "Dinner with team · -$45.00 · Food · Card" on Money root (S32) or Chat expense chip.
- **Opens:** S32 (Money) → S33 (Expense sheet).
- **The thing:** Personal and business financial transaction tracker storing date, merchant, exact integer cents amount, category, account, and tax deductible flag.
- **Edit in place:** Add transaction (`POST /v1/finance/expenses` `finance/api.py:246`), edit details (`PATCH /v1/finance/expenses/{expense_id}` `finance/api.py:273`), delete with approval (`DELETE /v1/finance/expenses/{expense_id}` `finance/api.py:286`).
- **Standard actions:**
  - Save draft: **GAP** (expenses save immediately).
  - Share: Share transaction receipt with partner or accountant.
  - Send nearby: Send expense claim to accounting laptop (*phone*).
  - Export / Print: Export expenses to CSV (`POST /v1/files/export` kind=expenses).
  - Remind me: Expense claim submission reminder.
  - Pin to Today: **GAP**.
  - Duplicate: Duplicate recurring expense entry (**GAP**).
  - Delete: Delete transaction entry (`DELETE /v1/finance/expenses/{expense_id}`, requires approval).
  - Undo: **GAP** (re-record deleted expense.; no dedicated undo route).
- **Own extra elements:**
  - Automatic merchant category classifier for unknown merchants.
  - Receipt image scan attachment via OCR scanner (S18).
  - Income vs Expense toggle.
  - Exact integer cents arithmetic (prevents floating-point rounding errors).
- **Sub-tools (children):** Transaction editor sheet (S33), Category picker, Receipt scanner attachment, Account selector.
- **Settings:** Default personal currency, auto-categorization preferences.
- **Links to other tools:** Receipt scanner (S18), Budgets (S32), Monthly report (S32), Shop expenses (S84).
- **Agent use:** `finance_add_expense`, `finance_list_expenses`, `finance_delete_expense` (approval).
- **GAPs:** Split expense across multiple categories in a single transaction.

---

### 2.2 Category Budgets
- **Parent summary (where it appears):** "Groceries: $320 / $400 (80% used) · 8 days left" on Money root (S32).
- **Opens:** S32 (Money).
- **The thing:** Monthly spending targets per expense category or overall total (`__total__`), tracking burn rate and utilization percentages.
- **Edit in place:** Set or update category budget ceiling (`PUT /v1/finance/budgets` `finance/api.py:170`), inspect active utilization (`GET /v1/finance/budgets` `finance/api.py:161`).
- **Standard actions:**
  - Save draft: **GAP**.
  - Share: Share monthly budget plan with family/partner.
  - Send nearby: Send budget targets to family space device.
  - Export / Print: Budget utilization report export (**GAP**).
  - Remind me: Budget threshold alert watcher (triggers at 80% and 100% capacity).
  - Pin to Today: **GAP** (pin critical category budget bar to Today.)
  - Duplicate: Copy last month's budget targets to new month (**GAP**).
  - Delete: **GAP** (no delete route for budgets; reset amount to 0 via `PUT /v1/finance/budgets`).
  - Undo: **GAP** (restore previous budget limit.; no dedicated undo route).
- **Own extra elements:**
  - Progress bar with dynamic colour (Green: <75%, Amber: 75-99%, Red: Over budget).
  - Projected end-of-month spend based on current daily pace.
  - Daily remaining spend allowance calculator: `(Remaining Budget / Days Left in Month)`.
- **Sub-tools (children):** Budget editor dialog, Category list, Spending pace forecaster.
- **Settings:** Alert thresholds (e.g. notify at 80%, 90%, 100%).
- **Links to other tools:** Expenses (S33), Financial reports (S32), Shared Spaces (S54).
- **Agent use:** `finance_set_budget`, `finance_monthly_report`.
- **GAPs:** Rollover budgeting (carrying unspent budget forward into next month).

---

### 2.3 Recurring Bills & Subscriptions
- **Parent summary (where it appears):** "Internet Fiber · $60.00 · Due in 3 days (Monthly)" on Money root (S32) or Today upcoming.
- **Opens:** S32 (Money).
- **The thing:** Recurring subscription and utility bill schedule tracking payment cadence, amount, payment method, and next due date.
- **Edit in place:** Add recurring bill (`POST /v1/finance/bills` `finance/api.py:201`), view all bills (`GET /v1/finance/bills` `finance/api.py:191`).
- **Standard actions:**
  - Save draft: **GAP**.
  - Share: Share bill details with housemate for cost splitting.
  - Send nearby: Transmit bill details to housemate phone.
  - Export / Print: Annual subscription summary export.
  - Remind me: Due date notification watcher (`POST /v1/watchers`).
  - Pin to Today: **GAP** (pin upcoming bills this week to Today.)
  - Duplicate: Duplicate subscription template (**GAP**).
  - Delete: **GAP** (no delete route for recurring bills).
  - Undo: **GAP**.
- **Own extra elements:**
  - Cadence picker: weekly, monthly, quarterly, annual.
  - Total monthly commitment cost sum.
  - Direct "Mark as paid" action creating matching expense in `steer.finance`.
  - Link to `calc_split_expense` to divide shared utility with room-mates.
- **Sub-tools (children):** Bill entry sheet, Cadence selector, Payment recorder, Split calculator link.
- **Settings:** Days in advance to trigger bill reminder.
- **Links to other tools:** Expenses (S33), Expense Splitter (S65), Reminders (N06), Calendar (S42).
- **Agent use:** `finance_add_recurring_bill`, `finance_monthly_report`.
- **GAPs:** Automated bank direct debit payment execution (manual logging only).

---

### 2.4 CSV Bank Import
- **Parent summary (where it appears):** "Bank Import: statement_nov.csv · 42 transactions imported" on Money root (S32).
- **Opens:** S32 (Money).
- **The thing:** Bulk transaction ingestion engine importing bank and credit card CSV exports with duplicate hashing and automatic categorization.
- **Edit in place:** Upload CSV file text (`POST /v1/finance/import-csv` `finance/api.py:141`), review imported rows, adjust categories before final commit.
- **Standard actions:**
  - Save draft: Ingested rows remain previewable before saving.
  - Share: N/A.
  - Send nearby: N/A.
  - Export / Print: Download normalized transaction export.
  - Remind me: Monthly statement reconciliation reminder.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (n/a.)
  - Delete: **GAP** (no delete route for bank import batches).
  - Undo: Roll back imported batch (**GAP**).
- **Own extra elements:**
  - Column mapper (Date, Description / Payee, Amount, Debit/Credit).
  - Content SHA-256 duplicate detection preventing double-counting.
  - Automatic category rule suggestions.
- **Sub-tools (children):** Column mapping wizard, Review table, Duplicate inspector.
- **Settings:** Custom bank column preset templates.
- **Links to other tools:** Expenses (S32), Documents & files (N10).
- **Agent use:** `POST /v1/finance/import-csv` (called via API).
- **GAPs:** Direct Open Banking / Plaid bank feeds (file import only).

---

### 2.5 Financial Reports & Cash Flow
- **Parent summary (where it appears):** "November Finances: $3,200 in · $2,400 out · Net +$800 (25% saved)" on Money root (S32).
- **Opens:** S32 (Money).
- **The thing:** Deterministic monthly financial statement providing net savings, category spending breakdown, budget utilization, and recurring commitment analysis.
- **Edit in place:** Inspect report for selected month/year (`GET /v1/finance/report?month=YYYY-MM` `finance/api.py:127`).
- **Standard actions:**
  - Save draft: **GAP** (n/a (read-only analytical view).; saves directly).
  - Share: Share monthly financial summary report with partner.
  - Send nearby: Send summary report to tablet (*phone*).
  - Export / Print: Export financial report as PDF / Spreadsheet (`POST /v1/files/export` kind=expenses).
  - Remind me: End-of-month financial review reminder watcher.
  - Pin to Today: **GAP** (pin savings rate gauge to Today tab.)
  - Duplicate: **GAP** (n/a.)
  - Delete: N/A.
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Savings rate percentage indicator: `(Income - Expenses) / Income`.
  - Top spending categories breakdown with percentage of total.
  - Recurring vs discretionary spending ratio.
- **Sub-tools (children):** Month selector, Category breakdown table, Savings calculator.
- **Settings:** Personal tax year start month.
- **Links to other tools:** Expenses (S33), Budgets (S32), Money decisions (S65).
- **Agent use:** `finance_monthly_report`.
- **GAPs:** Multi-year trend line comparison charts on mobile.

---

### 2.6 Money Decisions (Break-Even, Loan, Rent vs Buy, Savings Target)
- **Parent summary (where it appears):** "Decision: Car Loan · $350/mo · Total interest $2,100" on Calculators (S65) or Chat result.
- **Opens:** S65 (Calculators).
- **The thing:** Specialized financial decision models running deterministic formulas for business break-even, loan amortization, rent vs buy property comparison, and savings goals.
- **Edit in place:** Adjust parameters (interest rate, down payment, loan term, fixed costs) live to recompute models.
- **Standard actions:**
  - Save draft: **GAP** (save calculation scenario to documents (`post /v1/documents`).; saves directly).
  - Share: Share loan amortization table or break-even model as message/file.
  - Send nearby: Transmit calculation results to client/partner.
  - Export / Print: Export schedule to Excel spreadsheet (`POST /v1/files/spreadsheet`).
  - Remind me: Target savings milestone reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: Duplicate scenario with adjusted interest rate (**GAP**).
  - Delete: Delete saved document via Documents (`DELETE /v1/documents/{document_id}`).
  - Undo: **GAP** (reset inputs to default.; no dedicated undo route).
- **Own extra elements:**
  - Break-Even Analysis (`money_break_even` `decide/tools.py:73`): Calculates unit volume required to cover fixed overhead.
  - Loan Repayment Schedule (`money_loan_schedule` `decide/tools.py:91`): Monthly installment, principal vs interest split, total finance charge.
  - Rent vs Buy Comparison (`money_rent_vs_buy` `decide/tools.py:109`): Net cash comparison over N years including property appreciation, taxes, and rent inflation. Explicit disclaimer: "Not financial advice".
  - Savings Goal Planner (`money_savings_goal` `decide/tools.py:127`): Required weekly and monthly contribution to hit target deadline with compounding interest.
- **Sub-tools (children):** Interactive sliders, Amortization schedule table, Comparison chart, Export dialog.
- **Settings:** Default local currency and standard mortgage/savings interest rates.
- **Links to other tools:** Documents (N10), Budgets (S32), Tasks (N04).
- **Agent use:** `money_break_even`, `money_loan_schedule`, `money_rent_vs_buy`, `money_savings_goal`.
- **GAPs:** Tax deduction offset integration for mortgage interest calculations.

---

### 2.7 General Calculators & Decision Tools (Quotes, Pay, Split, Compare)
- **Parent summary (where it appears):** "Split: Dinner · $120.00 among 4 · Alice owes Bob $15.00" on Calculators (S65) or Chat result.
- **Opens:** S65 (Calculators).
- **The thing:** Core operational calculation engines for everyday commerce: quotation/invoice totals, shift pay calculations, unequal expense splitting, and multi-criteria decision matrices.
- **Edit in place:** Modify line items, tax rates, hourly rates, split ratios, or decision weights live.
- **Standard actions:**
  - Save draft: **GAP** (save quote or settlement agreement to documents.; saves directly).
  - Share: Send split settlement breakdown to group chat / WhatsApp.
  - Send nearby: Send quote payload to customer phone.
  - Export / Print: Export quotation to PDF / Word via templates (`POST /v1/templates/{template}/fill (with template='invoice')`).
  - Remind me: Shift pay review reminder.
  - Pin to Today: **GAP**.
  - Duplicate: Duplicate quotation template (**GAP**).
  - Delete: **GAP** (calculation results are in-memory; no delete route).
  - Undo: **GAP** (reset inputs.; no dedicated undo route).
- **Own extra elements:**
  - Quotation & Tax Calculator (`calc_quotation` `tools/tools.py:20`): Line items, discount percentages, tax percentages (BPS), grand total.
  - Shift Pay Calculator (`calc_shift_pay` `tools/tools.py:38`): Regular hours, overtime hours, hourly rate, tax/deduction rules, net earnings.
  - Split Expense Settlement (`calc_split_expense` `tools/tools.py:57`): Unequal shares, upfront payers, debt minimizer matrix ("who owes whom").
  - Decision Matrix Comparison (`decide_compare` `decide/tools.py:19`): Weighted scoring of options across criteria (jobs, purchases, suppliers).
  - Pros & Cons Evaluator (`decide_pros_cons` `decide/tools.py:55`): Weighted lean and confidence score.
- **Sub-tools (children):** Line item table, Settlement matrix graph, Weighted criteria table.
- **Settings:** Default tax rate and standard working hours per shift.
- **Links to other tools:** Invoices (S40), Shifts (N32), Expenses (S33), Group Chat (S51).
- **Agent use:** `calc_quotation`, `calc_shift_pay`, `calc_split_expense`, `decide_compare`, `decide_pros_cons`.
- **GAPs:** Automated generation of payment links (e.g. UPI / Stripe) from split expense results.

---

## 3. Study and Education

### 3.1 Study Decks & Flashcards
- **Parent summary (where it appears):** "Biology Deck · 45 cards · 8 due today" on Study root (S34) or Learning materials (N25).
- **Opens:** S34 (Decks) → N26 (Learning material editor) → S35 (Review).
- **The thing:** Flashcard knowledge deck organizing learning material into front/back cards with subject tags, target exam dates, and spaced repetition intervals.
- **Edit in place:** Create deck (`POST /v1/study/decks` `study/api.py:127`), add card (`POST /v1/study/cards` `study/api.py:183`), edit/delete card, delete deck (`DELETE /v1/study/decks/{deck_id}` `study/api.py:159`).
- **Standard actions:**
  - Save draft: **GAP** (decks save immediately; cards can be marked active or inactive.; saves directly).
  - Share: Share deck via educational share link (`POST /v1/shares` kind=deck `education/api.py:91`).
  - Send nearby: Transmit full deck to peer's phone over local Wi-Fi (*phone*).
  - Export / Print: Export flashcards as printable flashcard grid or CSV (`POST /v1/files/export` kind=deck).
  - Remind me: Daily spaced review study reminder watcher (`POST /v1/watchers`).
  - Pin to Today: **GAP** (pin active study deck to Today tab.)
  - Duplicate: Clone deck for new semester (**GAP**).
  - Delete: Delete deck and cards (`DELETE /v1/study/decks/{deck_id}`).
  - Undo: Restore deleted card (**GAP**).
- **Own extra elements:**
  - Auto-generate flashcards from raw notes or uploaded document (`edu_lecture_capture`, `edu_language`).
  - Subject tagging and exam countdown link.
  - Mastery progress ring (% of cards graduated to long-term memory).
- **Sub-tools (children):** Card creator (front text, back answer, hint, audio pronunciation), Deck settings, Import from CSV/notes.
- **Settings:** Spaced repetition algorithm parameters (initial interval, ease factor).
- **Links to other tools:** Spaced Review (S35), Exam Plan (S36), Documents (N11), Education Shares (S39).
- **Agent use:** `study_create_deck`, `study_add_card`, `edu_lecture_capture`, `edu_language`.
- **GAPs:** Rich image occlusions on flashcards (images currently excluded).

---

### 3.2 Spaced Repetition Review (SM-2)
- **Parent summary (where it appears):** "Review: 12 cards due · Cell Biology" on Today "Next up" or Study root (S34).
- **Opens:** S35 (Review).
- **The thing:** Distraction-free flashcard study session powered by the SuperMemo SM-2 spaced repetition algorithm, scheduling card intervals based on recall difficulty.
- **Edit in place:** Flip card to reveal answer, submit recall rating 0 to 5 (`POST /v1/study/cards/{card_id}/review` `study/api.py:204`).
- **Standard actions:**
  - Save draft: **GAP** (in-session review progress saves after each card.; saves directly).
  - Share: Share session completion streak with study circle.
  - Send nearby: N/A.
  - Export / Print: N/A.
  - Remind me: Daily review reminder watcher.
  - Pin to Today: **GAP** (pin "due today" review counter to Today.)
  - Duplicate: **GAP** (n/a.)
  - Delete: **GAP** (no card suspend / delete route in study review session).
  - Undo: **GAP** (undo last card rating (re-present card).; no dedicated undo route).
- **Own extra elements:**
  - SM-2 Recall Rating Scale: 0 (Blackout), 1 (Wrong), 2 (Hard), 3 (Good), 4 (Easy), 5 (Perfect).
  - Interval projection badges (shows next review time: e.g. "1d", "3d", "14d", "2m").
  - Card flip gesture animation (*phone*).
  - Keyboard shortcuts for rapid grading (1-5 keys).
- **Sub-tools (children):** Review session runner, Card flip card face, Grading bar, Summary results screen.
- **Settings:** Maximum review cards per day cap.
- **Links to other tools:** Study decks (S34), Exam plan (S36), Today (S11).
- **Agent use:** `study_due_cards`, `study_review_card`.
- **GAPs:** Audio text-to-speech auto-read card back during hands-free study mode.

---

### 3.3 Exam Revision Plans & Timetabling
- **Parent summary (where it appears):** "GCSE Biology Exam · in 18 days · Day 6 of Revision Plan" on Study root (S34) or Today.
- **Opens:** S36 (Exam plan) / S42 (Calendar).
- **The thing:** Backwards-scheduled exam preparation timeline spacing curriculum topics over available study days and generating daily calendar study slots.
- **Edit in place:** Generate revision plan (`POST /v1/study/plans` `study/api.py:261`), view plans (`GET /v1/study/plans` `study/api.py:252`), schedule study slot with conflict check (`edu_timetable_slot`).
- **Standard actions:**
  - Save draft: **GAP** (revision plan saves as editable schedule.; saves directly).
  - Share: Share exam timetable with parents or study group.
  - Send nearby: Send revision timetable to study partner phone.
  - Export / Print: Printable revision calendar PDF export.
  - Remind me: Daily study session start reminders (`POST /v1/watchers`).
  - Pin to Today: **GAP** (pin exam countdown tile to Today.)
  - Duplicate: Reuse revision plan template for next subject (**GAP**).
  - Delete: **GAP** (no delete route for revision plans).
  - Undo: **GAP** (revert adjusted timetable slots.; no dedicated undo route).
- **Own extra elements:**
  - Spaced revision curve: schedules topics with increasing intervals before exam date.
  - Calendar clash detection (refuses clashes unless `allow_conflicts=true`).
  - Weak topic prioritization linking from mock exam test results.
- **Sub-tools (children):** Exam date picker, Subject syllabus topic checklist, Calendar slot scheduler.
- **Settings:** Daily available study hours limit, preferred study time-of-day.
- **Links to other tools:** Calendar (S42), Study decks (S34), Quizzes (N27), Tasks (N04).
- **Agent use:** `study_create_revision_plan`, `edu_timetable_slot`, `edu_skill_roadmap`.
- **GAPs:** Automatic rebalancing of schedule when a student misses a scheduled study day.

---

### 3.4 Quizzes & Question Banks
- **Parent summary (where it appears):** "Physics Quiz: Thermodynamics · 10 questions · Average score 82%" on Learning materials (N25) or Quizzes (N27).
- **Opens:** N26 (Editor) → N27 (Take quiz) → N28 (Quiz results and review).
- **The thing:** Formative and summative assessment engine supporting multiple question formats (MCQ, True/False, Fill-in-the-blank, Matching, Ordering, Short Answer) with automated code-based grading.
- **Edit in place:** Create quiz (`POST /v1/education/quizzes` `education/api.py:205` or `POST /v1/study/quizzes` `study/api.py:230`), inspect quiz (`GET /v1/education/quizzes/{quiz_id}` `education/api.py:215`), submit student answers for marking (`POST /v1/education/quizzes/{quiz_id}/mark` `education/api.py:223`), export as worksheet (`POST /v1/education/quizzes/{quiz_id}/worksheet` `education/api.py:233`).
- **Standard actions:**
  - Save draft: **GAP** (no draft quiz state in database model; quizzes save active).
  - Share: Share quiz via join code / link (`POST /v1/shares` kind=quiz).
  - Send nearby: Broadcast quiz package to classroom tablets over local Wi-Fi (*phone*).
  - Export / Print: Printable PDF/Word student worksheet and teacher answer key (`POST /v1/files/export` kind=quiz).
  - Remind me: Quiz submission deadline reminder watcher.
  - Pin to Today: **GAP** (pin active test to Today.)
  - Duplicate: Clone quiz to create variation / makeup test (**GAP**).
  - Delete: **GAP** (no delete route exists for education quizzes).
  - Undo: **GAP** (retake quiz (if teacher permitted).; no dedicated undo route).
- **Own extra elements:**
  - Question type selector: Multiple choice, True/False, Fill blank, Matching pairs, Sequence ordering, Short answer rubric.
  - Student preview mode toggle.
  - Exam timer & question shuffle toggle.
  - Deterministic automatic marking: objective questions marked by code; subjective marked against rubric.
  - Weak topic identification (tags missed topics for targeted study deck creation).
- **Sub-tools (children):** Question editor, Answer key builder, Timer config, Live marking engine, Results review (N28).
- **Settings:** Time limit per quiz, shuffle questions/options toggle, show answers immediately vs on teacher release.
- **Links to other tools:** Worksheets (N29), Live Class (S37), Study Decks (S34), Gradebook (S83).
- **Agent use:** `study_generate_quiz`, `edu_quiz_create`, `edu_quiz_mark`, `edu_quiz_export_worksheet`, `edu_past_paper`.
- **GAPs:** Rich mathematical formula editor (LaTeX preview) on mobile inputs.

---

### 3.5 Differentiated Worksheets & Printable Exports
- **Parent summary (where it appears):** "Worksheet: Fractions (3 Tiers) · Printable PDF · with Answer Key" on Teacher helpers (S69) or Preview (N29).
- **Opens:** S69 (Teacher helpers) → N29 (Assignment/worksheet preview).
- **The thing:** Curriculum-aligned printable document generator creating differentiated worksheets across three mastery tiers (Foundation, Core, Extension) with detachable teacher answer keys.
- **Edit in place:** Generate worksheet (`edu_worksheet`), preview/edit questions (`N29`), export to formatted PDF / Word (`POST /v1/education/quizzes/{id}/worksheet` `education/api.py:233`).
- **Standard actions:**
  - Save draft: **GAP** (no draft worksheet state; exported worksheets save directly to Documents).
  - Share: Share worksheet PDF with students or parents via email/message.
  - Send nearby: Send printable PDF directly to classroom printer or student device.
  - Export / Print: High-resolution printable PDF / Word document export (`POST /v1/files/export` kind=worksheet).
  - Remind me: Homework collection date reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: Generate parallel version with new numbers for makeup test (**GAP**).
  - Delete: **GAP** (no delete route for worksheets; generated file deleted via `DELETE /v1/documents/{document_id}`).
  - Undo: **GAP**.
- **Own extra elements:**
  - Tiered difficulty split: Foundation (scaffolded), Core (standard), Extension (challenge).
  - Header formatting: Student Name, Date, Class, Score box.
  - Separate detachable teacher solution / answer key sheet.
- **Sub-tools (children):** Differentiation builder, Header formatter, PDF document exporter.
- **Settings:** School / teacher name header branding.
- **Links to other tools:** Quizzes (N27), Documents (N10), Assignments (N29).
- **Agent use:** `edu_worksheet`, `edu_quiz_export_worksheet`.
- **GAPs:** Direct Google Classroom / Microsoft Teams assignment upload integration.

---

### 3.6 Lesson Plans & Rubrics
- **Parent summary (where it appears):** "Lesson Plan: Photosynthesis · 60 mins · Grade 9 Biology" on Teacher helpers (S69) or Learning materials (N25).
- **Opens:** S69 (Teacher helpers) → N26 (Learning material editor).
- **The thing:** Structured pedagogical planner structuring classroom time into timed phases (Hook/Warm-up, Direct Instruction, Guided Practice, Independent Work, Exit Ticket) with rubric matrices.
- **Edit in place:** Generate lesson plan (`edu_lesson_plan`), edit timings and activities, export to Word / PDF (`POST /v1/files/export` kind=lesson_plan).
- **Standard actions:**
  - Save draft: **GAP** (no draft lesson plan state; exported plans save directly to Documents).
  - Share: Share lesson plan with substitute teacher or department head.
  - Send nearby: Send plan to classroom projection tablet.
  - Export / Print: Formatted PDF / Word lesson plan export.
  - Remind me: Lesson execution schedule watcher.
  - Pin to Today: **GAP** (pin today's lesson plan to Today tab.)
  - Duplicate: Clone lesson structure for next module (**GAP**).
  - Delete: **GAP** (no delete route for lesson plans).
  - Undo: **GAP** (revert section edits.; no dedicated undo route).
- **Own extra elements:**
  - Timed activity blocks with remaining time counter during class.
  - Curriculum standards tagging (learning objectives, competencies).
  - Equipment & resource checklist.
  - One-tap "Make quiz from this lesson" / "Make worksheet from this lesson".
- **Sub-tools (children):** Activity timing breakdown, Objectives editor, Resource manager, Rubric matrix builder.
- **Settings:** Standard school period duration (e.g. 45m, 60m, 90m).
- **Links to other tools:** Quizzes (N26), Worksheets (N29), Calendar timetable (S42), Gradebook (S83).
- **Agent use:** `edu_lesson_plan`, `edu_marking_draft`.
- **GAPs:** State/National curriculum standards dropdown selector.

---

### 3.7 Assignments & Backward Planning
- **Parent summary (where it appears):** "History Term Paper · Due Dec 4 · 4 of 6 milestones done" on Student helpers (S68) or Assignments (N29).
- **Opens:** S68 (Student helpers) → N29 (Assignment preview) → N04 (Tasks).
- **The thing:** Project and assignment planner breaking major academic coursework backwards from deadline into manageable step tasks, milestone dates, and deadline watchers.
- **Edit in place:** Plan assignment backwards (`POST /v1/education/assignments` `education/api.py:272` or `edu_assignment_plan`), tick completed milestones, adjust task due dates.
- **Standard actions:**
  - Save draft: **GAP** (in-progress plan saves to tasks (`n04`).; saves directly).
  - Share: Share project milestone plan with study group or teacher.
  - Send nearby: Send milestone checklist to peer device.
  - Export / Print: Assignment brief and timeline PDF export.
  - Remind me: Milestone deadline watchers (`POST /v1/watchers`).
  - Pin to Today: **GAP** (pin current active milestone to Today tab.)
  - Duplicate: **GAP**.
  - Delete: **GAP** (no delete route for assignments; created milestone tasks deleted via sync).
  - Undo: **GAP** (uncheck completed milestone.; no dedicated undo route).
- **Own extra elements:**
  - Working days backwards scheduling (`plan_backwards` `timeutil/tools.py:95`).
  - Academic citation bibliography formatter (`POST /v1/education/citations` `education/api.py:282`).
  - Draft progress tracker with word count monitor.
- **Sub-tools (children):** Milestone task list, Calendar integration, Citation builder, Submission deadline watcher.
- **Settings:** Work pace (conservative vs aggressive buffer before deadline).
- **Links to other tools:** Tasks (N04), Calendar (S42), Essay coach (S68), Citations (S64).
- **Agent use:** `edu_assignment_plan`, `plan_backwards`.
- **GAPs:** Plagiarism similarity checker integration against internet sources.

---

### 3.8 Rubric Marking & Gradebook
- **Parent summary (where it appears):** "Gradebook: Grade 10 Chemistry · 28 students · 3 falling behind" on Gradebook screen (S83) or Teacher helpers (S69).
- **Opens:** S83 (Gradebook) / S69 (Teacher helpers).
- **The thing:** Teacher evaluation ledger recording student attendance, rubric-based assignment scores, weighted term grades, falling-behind watcher alerts, and parent communication drafts.
- **Edit in place:** Draft rubric feedback (`edu_marking_draft`), record grade/attendance (`POST /v1/education/gradebook` `education/api.py:290`), release grades to students with approval (`edu_grade_release`).
- **Standard actions:**
  - Save draft: `edu_marking_draft` (marking draft held private in teacher review queue before approval).
  - Share: Share grade report card with student or parent via drafted message (`edu_parent_message_draft`).
  - Send nearby: Send graded submissions to student devices over local Wi-Fi.
  - Export / Print: Export master gradebook to Excel spreadsheet (`POST /v1/files/export` kind=gradebook).
  - Remind me: Marking completion deadline reminder watcher.
  - Pin to Today: **GAP** (pin marking queue counter to Today.)
  - Duplicate: Copy gradebook structure to new grading period (**GAP**).
  - Delete: **GAP** (no delete route for gradebook assessment records).
  - Undo: **GAP** (modify recorded student grade before release.; no dedicated undo route).
- **Own extra elements:**
  - Rubric criteria scorer (click levels 1-4 per rubric row to compute score).
  - Falling-behind watcher: automatically flags students whose average drops below threshold.
  - Two-step grade release gate: prevents premature grade publication without teacher confirmation.
  - Draft parent message generator creating individualized progress updates.
- **Sub-tools (children):** Roster table, Rubric grading modal, Attendance register, Parent communication draft drawer.
- **Settings:** Grade weighting scheme (e.g. Homework 20%, Tests 50%, Final 30%), failing grade threshold.
- **Links to other tools:** Quizzes (N28), Lesson Plans (S69), Messages (S71), Documents (N10).
- **Agent use:** `edu_marking_draft`, `edu_grade_release` (approval), `edu_gradebook_record`, `edu_parent_message_draft`.
- **GAPs:** Bulk import of school student information system (SIS) roster CSVs.

---

### 3.9 Live Classroom, Join Codes & Educational Shares
- **Parent summary (where it appears):** "Live Quiz #A7X9K2 · 18 students joined · Question 4/10 · Active" on Teacher Live Quiz (S37) or Join sheet (S38).
- **Opens:** S37 (Teacher live quiz) / S38 (Join code) / S39 (Share/QR).
- **The thing:** Real-time classroom engagement hub broadcasting live quizzes, shared study decks, and group project boards via 6-character join codes and QR payloads.
- **Edit in place:** Create share package (`POST /v1/shares` `education/api.py:91`), join class (`POST /v1/shares/{code}/join` `education/api.py:129`), manage members (`POST /v1/shares/{code}/members`), advance question (`PATCH /v1/shares/{code}`), submit answers (`POST /v1/shares/{code}/submit`), inspect real-time class state (`GET /v1/shares/{code}/state`).
- **Standard actions:**
  - Save draft: **GAP** (no draft share bundle state; share bundles are created live).
  - Share: Display 6-character code and QR payload on classroom screen (`/s/{code}`).
  - Send nearby: Broadcast join invitation over local Wi-Fi / nearby pairing (*phone*).
  - Export / Print: Export classroom response analytics to Excel (`POST /v1/files/spreadsheet`).
  - Remind me: Scheduled class session start watcher.
  - Pin to Today: **GAP** (pin active live session banner to Today.)
  - Duplicate: Rerun live session with new code (**GAP**).
  - Delete: **GAP** (no delete route for education shares; room is closed via `PATCH /v1/shares/{code}` status='closed').
  - Undo: **GAP** (re-open closed question for submissions.; no dedicated undo route).
- **Own extra elements:**
  - Real-time leaderboard and score multiplier.
  - Question-by-question class response distribution histogram.
  - Group weak-topic heat map identifying topics misunderstood by >30% of class.
  - Anonymous student participation mode toggle.
- **Sub-tools (children):** Join code projector frame, Participant roster, Question controller, Live results dashboard.
- **Settings:** Allow late joins toggle, student answer reveal timing.
- **Links to other tools:** Quizzes (N27), Gradebook (S83), Decks (S34), Spaces (S54).
- **Agent use:** `edu_share_create`, `edu_share_state`, `edu_group_study`.
- **GAPs:** Real-time WebSocket classroom push (currently poll-based `/v1/shares/{code}/state`).

---

### 3.10 Student Helpers (Homework Coach, Essay Coach, Tutor, STEM Solver, Lecture Capture, Language, Citations)
- **Parent summary (where it appears):** "Homework Coach: Quadratic Equations · Socratic mode · 3 steps completed" on Student helpers (S68) or Chat.
- **Opens:** S68 (Student helpers).
- **The thing:** Specialized AI educational co-pilot suite designed for ethical learning: Socratic homework guidance, essay structure coaching, textbook chapter tutoring, exact STEM problem solving, lecture audio capture, and language vocabulary training.
- **Edit in place:** Ask guidance on problem (`edu_homework_helper`), review essay structure (`edu_essay_coach`), solve STEM equation (`edu_stem_solve`), transcribe lecture notes (`edu_lecture_capture`), practice language (`edu_language`).
- **Standard actions:**
  - Save draft: **GAP** (save study guide or essay outline to documents (`n10`).; saves directly).
  - Share: Share study summary with classmates.
  - Send nearby: Transmit notes to peer device.
  - Export / Print: Export study notes to PDF / Word.
  - Remind me: Homework deadline reminder watcher.
  - Pin to Today: **GAP** (pin active coaching session to Today tab.)
  - Duplicate: **GAP** (n/a.)
  - Delete: **GAP** (no delete route for helper sessions).
  - Undo: **GAP** (reset coaching conversation.; no dedicated undo route).
- **Own extra elements:**
  - Socratic mode enforcement: guides student with leading hints rather than solving homework directly.
  - Parent coaching view (`parent_view=true`): provides explanation notes for parents assisting children.
  - DOI & Citation verification (`edu_research_citations` `education/api.py:282`): formats APA, MLA, Harvard references.
  - Lecture audio capture: converts recorded audio or transcript into structured notes, key terms, and flashcard deck.
  - Exact STEM step-by-step solver: computes exact numerical answers deterministically before generating pedagogical steps.
- **Sub-tools (children):** Socratic dialog box, Equation parser, Citation formatter, Audio note transcriber.
- **Settings:** Academic level selector (Primary, Middle, High School, University).
- **Links to other tools:** Study Decks (S34), Quizzes (N26), Documents (N10), Web Search (S75).
- **Agent use:** `edu_homework_helper`, `edu_essay_coach`, `edu_textbook_tutor`, `edu_stem_solve`, `edu_lecture_capture`, `edu_language`, `edu_course_track`, `edu_research_citations`.
- **GAPs:** Optical recognition of handwritten mathematical equations from camera photos (OCR currently handles standard text).

### 3.11 Learning Goals & Syllabus Roadmap
- **Parent summary (where it appears):** "Goal: Pass ICAN Skills exam · 10 days left · On track (2/10 done)" on All tools ? Study (S34), Today Next up, or Chat.
- **Opens:** S36B (Learning Goal).
- **The thing:** End-to-end learning goal linking course outline, syllabus chapters, study resources (books, notes, PDFs, YouTube captions), and day-by-day milestone tasks with automatic re-planning when sessions are missed.
- **Edit in place:** Create goal (`POST /v1/education/goals`), update goal and syllabus (`PATCH /v1/education/goals/{goal_id}`), add study resource (`POST /v1/education/goals/{goal_id}/resources`), inspect progress (`GET /v1/education/goals/{goal_id}/progress`), re-plan missed milestones (`POST /v1/education/goals/{goal_id}/replan`), fetch YouTube captions (`POST /v1/education/youtube/transcript`).
- **Standard actions:**
  - Save draft: **GAP** (goal records save live upon creation).
  - Share: Share study goal and syllabus with classmates (`POST /v1/shares` `kind="study_circle"`).
  - Send nearby: Broadcast goal pack to nearby student phone over Wi-Fi (`POST /v1/shares/import`).
  - Export / Print: Export structured syllabus and revision schedule to PDF/Word via `POST /v1/files/document` (dedicated `POST /v1/files/export` kind is **GAP**).
  - Ask STEER about this: Contextual agent Q&A, quiz generation from goal resources, topic explanation (`POST /v1/agent/run`).
  - Remind me: Daily study reminder watcher (`POST /v1/watchers`).
  - Pin to Today: **GAP** (pin active goal card to Today).
  - Duplicate: **GAP** (clone goal schedule for a new subject).
  - Delete: Abandon goal (`PATCH /v1/education/goals/{goal_id}` `status="abandoned"`).
  - Undo: **GAP** (re-plan records change log; plan rollback is GAP).
- **Own extra elements:**
  - Days remaining urgency counter and pace status gauge (On track / Behind).
  - Day-by-day milestone task schedule linked to user's Tasks table (`create_task` with due dates).
  - Multi-source resource library: books (author, ISBN), documents (document_id), websites (URLs), and YouTube video URLs.
  - YouTube public caption inspector: fetches timestamped transcript snippets without downloading audio/video, generating summaries, study notes, or flashcards.
  - 1-tap re-plan button: automatically shifts uncompleted tasks across remaining days before deadline without requiring approval.
- **Sub-tools (children):** Daily milestone list, Resource drawer, YouTube transcript viewer, Task completion checkboxes, Re-plan action sheet.
- **Settings:** Daily study time budget (e.g. 45 mins), Calendar study block auto-scheduling toggle.
- **Links to other tools:** Study Decks (S34), Flashcard Review (S35), Tasks (N04), Calendar (S42), Documents (N10).
- **Agent use:** `edu_goal_create`, `edu_goal_plan`, `edu_goal_progress`, `edu_goal_replan`, `edu_youtube_transcript`.
- **GAPs:** Automated optical equation parsing from video frames (captions text parsed today).

---

## 4. Look-ups (S64)

### 4.1 Product Availability & Retail Price Lookup
- **Parent summary (where it appears):** "Lookup: Paracetamol 500mg · In Stock (42 units) · $4.50" on Look-ups (S64) or Chat quick query.
- **Opens:** S64 (Look-ups) / S25 (Stock).
- **The thing:** Fast, customer-safe read-only lookup utility exposing retail availability and public pricing without revealing wholesale costs, supplier margins, or private vendor notes.
- **Edit in place:** Search product by name, alias, SKU, or barcode (`GET /v1/shop/support/availability?q=` `shop/api.py:1348`). Read-only; no data changes.
- **Standard actions:**
  - Save draft: **GAP** (n/a (read-only query).; saves directly).
  - Share: Copy availability text snippet to customer chat / SMS.
  - Send nearby: Send product availability card to customer phone over local Wi-Fi.
  - Export / Print: Print price check slip.
  - Remind me: Alert when item restocks (`POST /v1/watchers`).
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (n/a.)
  - Delete: **GAP** (read-only query; no delete route).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Camera barcode scanner input for instant counter price check.
  - Public retail price display (confidential wholesale purchase cost strictly masked).
  - Stock availability status badge (In Stock, Low Stock, Out of Stock).
- **Sub-tools (children):** Barcode scanner trigger, Search input, Results list card.
- **Settings:** Display tax inclusive vs exclusive retail price.
- **Links to other tools:** Product catalog (N30), POS Sale (S24), Customer Care (S56).
- **Agent use:** `shop_support_availability_lookup`, `shop_product_lookup`.
- **GAPs:** Multi-store branch stock lookup (currently single location).

---

### 4.2 Shop Public Support Hours & Status
- **Parent summary (where it appears):** "Store Hours: Open today 08:00 - 18:00 · Support: +254..." on Look-ups (S64) or Chat info card.
- **Opens:** S64 (Look-ups) / S58 (Business setup).
- **The thing:** Read-only reference tool exposing operating hours, store address, customer service telephone, email, and live open/closed status.
- **Edit in place:** View store hours (`GET /v1/shop/support/hours` `shop/api.py:1359`). Edited in Shop Profile (`PUT /v1/shop/profile`).
- **Standard actions:**
  - Save draft: **GAP** (n/a.; saves directly).
  - Share: Share store hours and Google Maps location to customer chat.
  - Send nearby: Broadcast store vCard over nearby pairing.
  - Export / Print: Print store hours door sign.
  - Remind me: Opening/closing time reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (n/a.)
  - Delete: N/A.
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Live "Open Now" / "Closed" status badge based on current system clock.
  - One-tap "Call Store" or "Message on WhatsApp" action (*phone*).
  - Holiday / exception schedule notice banner.
- **Sub-tools (children):** Daily hours schedule, Contact card, Location map link.
- **Settings:** Opening hours matrix per day of week in Shop Profile.
- **Links to other tools:** Shop profile (N32), Customer Care (S58).
- **Agent use:** `shop_support_hours_get`.
- **GAPs:** Automated seasonal holiday hours calendar integration.

---

### 4.3 Academic Research & Citations Lookup
- **Parent summary (where it appears):** "Citation: Smith (2024) Nature · APA 7th Edition" on Look-ups (S64) or Documents (N11).
- **Opens:** S64 (Look-ups) / S68 (Student helpers).
- **The thing:** Scholarly reference look-up tool querying academic databases and DOI registries to format verified citations in APA, MLA, or Harvard formats.
- **Edit in place:** Query academic literature or input DOI (`POST /v1/education/citations` `education/api.py:282`), copy formatted bibliographic entry.
- **Standard actions:**
  - Save draft: **GAP** (save bibliography list to documents (`n10`).; saves directly).
  - Share: Share citation string or BibTeX snippet.
  - Send nearby: Transmit bibliography file to laptop.
  - Export / Print: Export bibliography to Word / text document.
  - Remind me: **GAP**.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (reformat same source into different citation style.)
  - Delete: **GAP** (in-memory bibliography list; no delete route).
  - Undo: **GAP**.
- **Own extra elements:**
  - Style switcher: APA 7th, MLA 9th, Harvard, Chicago, BibTeX.
  - DOI resolver (fetches author, title, journal, volume, year from DOI string).
  - In-text citation generator (e.g. "(Smith, 2024)") alongside bibliography entry.
- **Sub-tools (children):** DOI input, Style selector, Formatted reference output card.
- **Settings:** Default preferred citation style.
- **Links to other tools:** Assignments (N29), Documents (N10), Web Search (S75).
- **Agent use:** `edu_research_citations`.
- **GAPs:** Direct Zotero / Mendeley library sync.

---

## 5. Time Tools (S67)

### 5.1 World Clock & Timezone Conversion
- **Parent summary (where it appears):** "Nairobi: 18:30 EAT · London: 15:30 GMT (3h behind)" on Time screen (S67) or Calendar (S42).
- **Opens:** S67 (Time).
- **The thing:** Multi-timezone coordination utility showing current local times across international IANA zones and converting meeting times without DST confusion.
- **Edit in place:** View current time (`time_now` `timeutil/tools.py:15`), convert meeting datetime (`time_convert` `timeutil/tools.py:25`), inspect time difference (`time_difference` `timeutil/tools.py:35`).
- **Standard actions:**
  - Save draft: **GAP** (n/a.; saves directly).
  - Share: Share converted meeting time slot across timezones in chat.
  - Send nearby: N/A.
  - Export / Print: N/A.
  - Remind me: Meeting reminder watcher converted to local time.
  - Pin to Today: **GAP** (pin dual timezone clock to Today tab.)
  - Duplicate: **GAP** (add city clock to saved list.)
  - Delete: **GAP** (no world clock delete route).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Interactive 24-hour meeting planner slider (drag hour slider to see simultaneous times across all saved cities).
  - Daylight Saving Time (DST) change warning notice.
  - IANA timezone database accuracy (handles historical and upcoming DST shifts).
- **Sub-tools (children):** City search picker, Dual time slider, Timezone difference matrix.
- **Settings:** Saved home timezone and favorite world cities.
- **Links to other tools:** Calendar (S42), Calls (S53), Reminders (N06).
- **Agent use:** `time_now`, `time_convert`, `time_difference`.
- **GAPs:** Automated calendar invite timezone remapping upon flight arrival.

---

### 5.2 Working Days & Date Math (Calendar Business Math)
- **Parent summary (where it appears):** "14 working days · Target date: Dec 8 · 2 weekends excluded" on Time screen (S67) or Trip planner.
- **Opens:** S67 (Time).
- **The thing:** Business calendar calculator computing working days between dates, adding working days past weekends/public holidays, and determining day-of-year metadata.
- **Edit in place:** Calculate working days (`working_days_between` `timeutil/tools.py:65`), add business days (`add_working_days` `timeutil/tools.py:75`), add/subtract offsets (`time_add` `timeutil/tools.py:45`), inspect weekday (`weekday_of` `timeutil/tools.py:55`).
- **Standard actions:**
  - Save draft: **GAP** (n/a.; saves directly).
  - Share: Share contract delivery date timeline in message.
  - Send nearby: N/A.
  - Export / Print: N/A.
  - Remind me: Target completion date watcher.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (n/a.)
  - Delete: **GAP** (in-memory calculation; no delete route).
  - Undo: **GAP** (reset dates.; no dedicated undo route).
- **Own extra elements:**
  - Custom public holiday exclusion list (input YYYY-MM-DD holiday strings).
  - ISO week number and day-of-year indicator.
  - Weekend exclusion configuration (Saturday/Sunday vs Friday/Saturday).
- **Sub-tools (children):** Start/End date pickers, Holiday override checklist, Result card.
- **Settings:** Standard weekly rest days (e.g. Sat/Sun).
- **Links to other tools:** Purchase orders lead time (N33), Assignments (N29), Tasks (N04).
- **Agent use:** `working_days_between`, `add_working_days`, `time_add`, `weekday_of`.
- **GAPs:** Auto-fetching official national public holidays by country code.

---

### 5.3 Target Countdown & Backward Project Scheduler
- **Parent summary (where it appears):** "Product Launch: 24d 14h 22m remaining" on Time (S67) or Today banner.
- **Opens:** S67 (Time) → N04 (Tasks).
- **The thing:** Milestone tracker displaying high-precision countdown timers to critical deadlines and calculating milestone dates backwards from launch.
- **Edit in place:** Calculate countdown (`countdown_to` `timeutil/tools.py:85`), calculate backward schedule in working days (`plan_backwards` `timeutil/tools.py:95`).
- **Standard actions:**
  - Save draft: **GAP** (save backwards milestone schedule to tasks (`n04`).; saves directly).
  - Share: Share project launch countdown badge in group chat.
  - Send nearby: Transmit schedule to team devices.
  - Export / Print: Milestone schedule timeline export.
  - Remind me: Milestone deadline watchers.
  - Pin to Today: **GAP** (pin countdown widget to Today tab.)
  - Duplicate: Reuse project schedule template (**GAP**).
  - Delete: **GAP** (no countdown delete route).
  - Undo: **GAP**.
- **Own extra elements:**
  - Live ticking countdown timer (Days, Hours, Minutes, Seconds).
  - Backward milestone generator: breaks major goal into phases (testing, review, draft, kickoff) allocated in working days.
  - Deadline urgency badge (Normal, Impending, Overdue).
- **Sub-tools (children):** Target date-time picker, Milestone phase editor, Countdown widget.
- **Settings:** Alert milestones (e.g. 30 days, 7 days, 24 hours before).
- **Links to other tools:** Tasks (N04), Calendar (S42), Exam plan (S36), Trips (S45).
- **Agent use:** `countdown_to`, `plan_backwards`.
- **GAPs:** Visual Gantt chart rendering on mobile view.

---

### 5.4 Timers, Stopwatch & Time Tracking
- **Parent summary (where it appears):** "Pomodoro: 18:45 remaining · Focus Session #3" on Time screen (S67).
- **Opens:** S67 (Time).
- **The thing:** Everyday productivity timer, stopwatch with split laps, and Pomodoro focus session tracker for study and shift work.
- **Edit in place:** Start, pause, resume, reset timer; record split lap times.
- **Standard actions:**
  - Save draft: **GAP** (log completed focus session to habit check-in (`post /v1/habits/checkin`).; saves directly).
  - Share: Share focus study streak in chat.
  - Send nearby: N/A.
  - Export / Print: Export lap split times or study hours to text.
  - Remind me: Timer completion sound and vibration alert (*phone*).
  - Pin to Today: **GAP** (pin running timer to today sticky status bar.)
  - Duplicate: **GAP** (save preset timer (e.g. "tea 3m", "quiz 15m", "focus 25m").)
  - Delete: **GAP** (no timer preset delete route).
  - Undo: **GAP** (reset stopwatch.; no dedicated undo route).
- **Own extra elements:**
  - Focus session presets: Pomodoro (25m / 5m break), Deep Work (50m / 10m break), Classroom Quiz Timer.
  - Split lap recorder with delta times.
  - Sound alert with vibration feedback (*phone*).
- **Sub-tools (children):** Timer runner, Stopwatch runner, Lap history table, Focus preset chooser.
- **Settings:** Alarm tone, auto-start next break toggle.
- **Links to other tools:** Habits (S44), Quizzes (N27), Shifts (N32).
- **Agent use:** `time_now`, `POST /v1/watchers`.
- **GAPs:** Background lock-screen Live Activity / Dynamic Island running timer widget.

---

## 6. Web Search and Saves (S75)

### 6.1 Web Search & Deep Research
- **Parent summary (where it appears):** "Web Search: 'solar panel efficiency 2026' · 5 sources read" on Web saves (S75) or Chat search result.
- **Opens:** S75 (Web saves & search).
- **The thing:** Current web information retrieval system executing live queries, synthesizing top result snippets, or performing multi-page deep research synthesis.
- **Edit in place:** Query web search (`GET /v1/search?q=` `search/api.py:19` or `web_search`), execute deep research reading top pages in one pass (`web_research` `search/tools.py:46`).
- **Standard actions:**
  - Save draft: **GAP** (save search results and citations to documents (`n10`).; saves directly).
  - Share: Share search findings and source URLs to chat conversation.
  - Send nearby: Send researched article links to nearby phone (*phone*).
  - Export / Print: Export research report with citations to PDF / Markdown.
  - Remind me: Scheduled search monitor via Watchers.
  - Pin to Today: **GAP**.
  - Duplicate: Refine query variation (**GAP**).
  - Delete: **GAP** (read-only query; no delete route).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Tavily Search API key management (`GET/PUT/DELETE /v1/search/keys/tavily` `search/api.py:70-100`).
  - Source verification list: returns titles, verified links, and snippet text.
  - One-tap "Read full article" leading to Web Reader.
  - One-tap "Save to Documents".
- **Sub-tools (children):** Search input bar, Tavily API key setup card, Results list, Source inspector.
- **Settings:** SafeSearch filter, search region, Tavily API credential.
- **Links to other tools:** Documents (N10), Web Reader (S75), Citations (S64).
- **Agent use:** `web_search`, `web_research`.
- **GAPs:** Offline cached search result archive.

---

### 6.2 Web Reader & Article Boilerplate Stripper
- **Parent summary (where it appears):** "Article: 'Quantum Computing Update' · 4 min read · nature.com" on Web saves (S75) or Chat reader card.
- **Opens:** S75 (Web saves) → N11 (Document detail).
- **The thing:** Distraction-free article reader fetching web URLs, stripping navigation bars, ads, cookie banners, and footers, returning clean readable markdown text.
- **Edit in place:** Fetch web article text and links (`GET /v1/search/read?url=` `search/api.py:109` or `web_read` `search/tools.py:23`).
- **Standard actions:**
  - Save draft: **GAP** (save cleaned article text to documents (`post /v1/documents`).; saves directly).
  - Share: Share clean article text or original URL to chat.
  - Send nearby: Send clean article text to reading tablet over local Wi-Fi.
  - Export / Print: Printable PDF / Word article export.
  - Remind me: "Read later" reminder watcher (`POST /v1/watchers`).
  - Pin to Today: **GAP** (pin reading item to Today tab.)
  - Duplicate: **GAP** (n/a.)
  - Delete: **GAP** (no saved articles delete route; saved document deleted via `DELETE /v1/documents/{document_id}`).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Reading time estimator (words / 200 wpm).
  - Audio text-to-speech article read-aloud (`POST /v1/voice/speak`).
  - One-tap "Make Flashcards / Quiz from this article" linking to Education engine.
  - Automatic title, publication date, and author metadata extraction.
- **Sub-tools (children):** URL input, Reader view canvas, Typography resizer, Study generator shortcuts.
- **Settings:** Reader font size, theme (Light, Dark, Sepia).
- **Links to other tools:** Documents (N10), Decks (S34), Quizzes (N26), Voice (S99).
- **Agent use:** `web_read`.
- **GAPs:** Bypassing strict JavaScript-rendered paywalls / anti-bot challenges (respects robots.txt and standard HTML).

---

### 6.3 Site Crawler & Documentation Scraper
- **Parent summary (where it appears):** "Crawl: api.docs.dev/v1 · 18 pages indexed · Polite" on Web saves (S75).
- **Opens:** S75 (Web saves & search).
- **The thing:** Scoped web crawler reading up to 25 pages of a single website under a path prefix (e.g. documentation, curriculum notes) respecting `robots.txt` and polite rate limits.
- **Edit in place:** Execute crawl (`POST /v1/search/crawl` `search/api.py:209` or `web_crawl` `search/tools.py:91`).
- **Standard actions:**
  - Save draft: **GAP** (save compiled crawl bundle to documents (`n10`).; saves directly).
  - Share: Share compiled documentation bundle with team space.
  - Send nearby: Transmit indexed documentation to offline device.
  - Export / Print: Export full site crawl as single compiled PDF.
  - Remind me: Scheduled re-crawl reminder.
  - Pin to Today: **GAP**.
  - Duplicate: Re-crawl with different sub-path prefix (**GAP**).
  - Delete: **GAP** (no crawler cache delete route).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - `path_prefix` safety limiter (restricts crawl strictly to `/docs/` or `/curriculum/`).
  - Automatic `robots.txt` compliance verification badge.
  - Max page ceiling (25 pages cap) preventing infinite crawl loops.
  - Page inventory list with individual page text extraction.
- **Sub-tools (children):** Domain/Prefix config, Crawler progress bar, Page inventory table, Bundle generator.
- **Settings:** Max pages limit (1-25), crawl delay seconds.
- **Links to other tools:** Documents (N10), Study decks (S34), Knowledge base (S57).
- **Agent use:** `web_crawl`.
- **GAPs:** Scheduled automated periodic re-crawling of documentation sites.

---

### 6.4 Web Download & Saved Files
- **Parent summary (where it appears):** "Download: biology_paper_2025.pdf · 2.4 MB · Documents" on Web saves (S75) or Documents library (N10).
- **Opens:** S75 (Web saves) → N10 (Document and file library).
- **The thing:** Web asset downloader capturing external PDF, Word, Excel, CSV, text, or image files directly into the user's permanent Document library with licence attribution.
- **Edit in place:** Download file (`POST /v1/search/download` `search/api.py:149`), inspect downloaded files inventory (`GET /v1/search/downloads` `search/api.py:159`), list downloadable files linked on a page (`GET /v1/search/page/files` `search/api.py:172`).
- **Standard actions:**
  - Save draft: **GAP** (files save permanently in documents storage.; saves directly).
  - Share: Share downloaded file via message or native share sheet.
  - Send nearby: Send file to nearby phone over local Wi-Fi (*phone*).
  - Export / Print: Open in native document viewer / print.
  - Remind me: Review downloaded file reminder.
  - Pin to Today: **GAP** (pin key pdf to Today tab.)
  - Duplicate: Create working copy of downloaded file (**GAP**).
  - Delete: Delete downloaded document (`DELETE /v1/documents/{document_id}`).
  - Undo: **GAP**.
- **Own extra elements:**
  - File size safety check (strictly enforces max 25 MB limit).
  - Licence and credit attribution metadata recorder (author, source URL, license type).
  - Page file discovery scanner (`web_page_files` `search/tools.py:76` finds all downloadable past papers, syllabuses, spreadsheets).
- **Sub-tools (children):** Download queue, File previewer, Attribution metadata card.
- **Settings:** Max file download size limit.
- **Links to other tools:** Documents (N10), Quizzes (N26), Spreadsheets (S65).
- **Agent use:** `web_download`, `web_downloads_list`, `web_page_files`.
- **GAPs:** Background resumable downloads on interrupted mobile network connections.

---

### 6.5 Web Tables to Spreadsheet Converter
- **Parent summary (where it appears):** "Table: 'Exchange Rates 2026' · 12 rows, 4 cols · Converted to Excel" on Web saves (S75) or Files (S74).
- **Opens:** S75 (Web saves) → S74 (Files / Documents).
- **The thing:** Structured HTML data scraper extracting tables from web pages (timetables, price lists, census data, sports fixtures) and compiling them into native Excel `.xlsx` spreadsheets.
- **Edit in place:** Extract tables from URL (`GET /v1/search/page/tables?url=` `search/api.py:180` or `web_page_tables`), convert table to Excel spreadsheet (`POST /v1/search/page/tables/spreadsheet` `search/api.py:188`).
- **Standard actions:**
  - Save draft: **GAP** (save generated `.xlsx` spreadsheet directly to documents (`n10`).; saves directly).
  - Share: Share converted Excel file via email or chat attachment.
  - Send nearby: Send spreadsheet to colleague laptop.
  - Export / Print: Download `.xlsx` or export to CSV.
  - Remind me: Weekly data table refresh reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP**.
  - Delete: Delete generated spreadsheet via Documents (`DELETE /v1/documents/{document_id}`).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Multi-table detector on web page (allows selecting Table #1, #2, etc.).
  - Header row auto-detection and data type formatting (numbers, currency, dates).
  - Direct conversion to OpenPyXL native spreadsheet with formatted column widths.
- **Sub-tools (children):** Table preview grid, Column header selector, Spreadsheet exporter.
- **Settings:** Default spreadsheet output format (`.xlsx` vs `.csv`).
- **Links to other tools:** Documents (N10), Shop CSV Import (S25), Finance Import (S32).
- **Agent use:** `web_page_tables`, `POST /v1/search/page/tables/spreadsheet`.
- **GAPs:** Scheduled automated scraping of web tables with delta diff alerting.

---

### 6.6 Creative Commons / Open Media Search
- **Parent summary (where it appears):** "Image Search: 'human heart diagram' · CC-BY 4.0 · Wikimedia" on Web saves (S75) or Chat result.
- **Opens:** S75 (Web saves & search).
- **The thing:** Open educational media search engine querying Openverse and Wikimedia Commons for openly licensed diagrams, historical maps, and scientific illustrations with legal attribution.
- **Edit in place:** Search licensed media (`GET /v1/search/images?q=` `search/api.py:217` or `web_image_search`), inspect images on a page (`GET /v1/search/page/images` `search/api.py:164`).
- **Standard actions:**
  - Save draft: **GAP** (download selected media to documents with licence note (`web_download`).; saves directly).
  - Share: Share image link and attribution credit to chat.
  - Send nearby: Transmit media to classroom tablet over local Wi-Fi.
  - Export / Print: Include diagram in printable PDF worksheet or lesson plan.
  - Remind me: **GAP**.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (n/a.)
  - Delete: Delete downloaded image via Documents (`DELETE /v1/documents/{document_id}`).
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - Legal licence filter: Creative Commons (CC0, CC-BY, CC-BY-SA) and Public Domain.
  - Required attribution string generator (Author, Title, Source, Licence URL).
  - Resolution and dimension badge (width x height, file format).
- **Sub-tools (children):** Media search bar, Licence filter chips, Image preview modal, Download with credit button.
- **Settings:** Preferred media licence filters.
- **Links to other tools:** Worksheets (N29), Lesson plans (S69), Documents (N10).
- **Agent use:** `web_image_search`, `web_page_images`, `web_download`.
- **GAPs:** Automated insertion of diagrams into rich-text document editors via inline image token.

---

## 7. Customer Care (Support)

### 7.1 Customer Support Workspaces & Chooser
- **Parent summary (where it appears):** "Care Workspace: Acme Support · 3 agents · WhatsApp & Web active" in Me (S27), S91 workspace chooser sheet, or Support setup (S58).
- **Opens:** Me (S27) → S91 (workspace chooser sheet) → S58 (Business setup) → N34 (Business staff management).
- **The thing:** Multi-tenant customer support workspace container defining team roles (owner, admin, agent, viewer), operating policies, and communication channels.
- **Edit in place:** Create workspace (`POST /v1/support/workspaces` `support/api.py:105`), update name/settings (`PATCH /v1/support/workspaces/{ws_id}` `support/api.py:132`), manage staff members (`GET/PUT/DELETE .../members` `support/api.py:143-164`).
- **Standard actions:**
  - Save draft: **GAP** (workspace settings save live).
  - Share: Share customer care public web chat URL (`/pub/support/{public_key}`).
  - Send nearby: Broadcast workspace setup to manager phone.
  - Export / Print: Export workspace audit log.
  - Remind me: **GAP**.
  - Pin to Today: **GAP** (pin active workspace ticket badge to Today.)
  - Duplicate: **GAP**.
  - Delete: **GAP** (no workspace delete route; member delete route exists: `DELETE /v1/support/workspaces/{ws_id}/members/{member_id}`).
  - Undo: **GAP**.
- **Own extra elements:**
  - Public web chat key generator and embed code (`/pub/support/{public_key}`).
  - Contextual role enforcement: Owner, Admin, Agent, Viewer.
  - Staff management sheet (`N34`): Add/remove agents and assign role permissions.
- **Sub-tools (children):** Workspace switcher dialog (S91), Staff manager (N34), Channel setup link (N35).
- **Settings:** Business name, timezone, default agent escalation timeout.
- **Links to other tools:** Support tickets (S55), Knowledge base (S57), Support channels (N35).
- **Agent use:** `support_overview`, `GET /v1/support/workspaces`.
- **GAPs:** Custom operating hours schedule per support workspace (currently inherits store hours).

---

### 7.2 Support Ticket Inbox & Detail
- **Parent summary (where it appears):** "Ticket #T-108 · Urgent · 'Order not delivered' · Waiting Human" on Support tickets (S55) or Ticket detail (S56).
- **Opens:** S55 (Ticket inbox) → S56 (Ticket detail).
- **The thing:** Unified customer support ticketing console managing customer conversations across WhatsApp, Telegram, and Web Chat with AI-to-human handover.
- **Edit in place:** View tickets (`GET /v1/support/workspaces/{ws_id}/tickets` `support/api.py:218`), view ticket thread (`GET /v1/support/workspaces/{ws_id}/tickets/{ticket_id}` `support/api.py:231`), send reply (`POST /v1/support/workspaces/{ws_id}/tickets/{ticket_id}/reply` `support/api.py:242`), update ticket status/priority (`PATCH /v1/support/workspaces/{ws_id}/tickets/{ticket_id}` `support/api.py:258`).
- **Standard actions:**
  - Save draft: **GAP** (no server draft reply route; held client-side in composer).
  - Share: Share ticket thread internally with department specialist.
  - Send nearby: N/A.
  - Export / Print: Export ticket transcript and resolution audit history.
  - Remind me: Ticket SLA follow-up watcher reminder.
  - Pin to Today: **GAP** (pin urgent ticket to Today tab.)
  - Duplicate: **GAP**.
  - Delete: **GAP** (no ticket delete route; closed via `PATCH /v1/support/workspaces/{ws_id}/tickets/{ticket_id}` status='closed').
  - Undo: **GAP** (re-open closed ticket (`status: open`).; no dedicated undo route).
- **Own extra elements:**
  - Internal agent private notes (strictly isolated from customer visibility).
  - AI Handover Reason badge (explains why AI escalated to human agent: e.g. "Low confidence", "Angry customer", "Complex refund request").
  - Channel badge indicating customer source: WhatsApp, Telegram, or Web Chat.
  - Consequential send confirmation: agent replies require review before sending (`support_reply_customer`).
- **Sub-tools (children):** Ticket thread viewer, Internal notes drawer, Reply composer, Status & priority updater.
- **Settings:** Ticket priority rules (low, medium, high, urgent), auto-close inactive tickets after N days.
- **Links to other tools:** Shop orders lookup (S89), Customer knowledge (S57), Escalations (S59).
- **Agent use:** `support_waiting_list`, `support_reply_customer` (approval).
- **GAPs:** Canned macro responses library with dynamic template variables.

---

### 7.3 Customer Care Knowledge Base (Facts & FAQs)
- **Parent summary (where it appears):** "Knowledge: 'Return Policy' · 14 days · Used in 42 AI replies" on Knowledge screen (S57).
- **Opens:** S57 (Knowledge base).
- **The thing:** Verified business fact repository teaching the customer-care AI ground truth policies, opening hours, product specifications, and FAQs so it never hallucinates.
- **Edit in place:** Add knowledge item (`POST /v1/support/workspaces/{ws_id}/knowledge` `support/api.py:186` or `support_knowledge_add`), update item (`PATCH /v1/support/workspaces/{ws_id}/knowledge/{item_id}` `support/api.py:197`), search knowledge (`GET /v1/support/workspaces/{ws_id}/knowledge/search` `support/api.py:208`).
- **Standard actions:**
  - Save draft: **GAP** (knowledge items save active; no draft knowledge state).
  - Share: Share policy sheet with team members.
  - Send nearby: Send knowledge package to offline support terminal.
  - Export / Print: Export full FAQ manual to PDF / Word.
  - Remind me: Annual policy review reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: Clone knowledge entry for new product line (**GAP**).
  - Delete: **GAP** (no knowledge delete route; updated via `PATCH /v1/support/workspaces/{ws_id}/knowledge/{item_id}`).
  - Undo: **GAP** (restore deactivated knowledge entry.; no dedicated undo route).
- **Own extra elements:**
  - Semantic fact search (`GET /v1/support/workspaces/{ws_id}/knowledge/search`).
  - Fact category tagging (Returns, Shipping, Pricing, Store Hours, Troubleshooting).
  - AI usage analytics counter (shows how many customer tickets were resolved using this fact).
  - Strict grounding rule: AI is prohibited from citing facts not entered in knowledge base.
- **Sub-tools (children):** Fact editor form, Category manager, Search query simulator.
- **Settings:** Knowledge confidence threshold for automated AI responses.
- **Links to other tools:** Ticket detail (S56), Shop profile (N32), Documents (N10).
- **Agent use:** `support_knowledge_add`, `support_overview`.
- **GAPs:** Bulk import of existing Zendesk / Intercom FAQ knowledge base CSVs.

---

### 7.4 Omnichannel Messaging & Real-Time Hooks (WhatsApp, Telegram, Web Chat)
- **Parent summary (where it appears):** "Channels: WhatsApp (Connected) · Telegram (Connected) · Web Chat (Live)" on Channel setup (N35) or Business setup (S58).
- **Opens:** S58 (Business setup) → N35 (Business channel and escalation setup).
- **The thing:** Channel integration manager connecting customer care workspaces to live external messaging platforms without exposing bot credentials to the agent.
- **Edit in place:** Connect WhatsApp channel (`PUT /v1/support/workspaces/{ws_id}/channels/whatsapp` `support_channels/api.py:47`), connect Telegram bot (`PUT /v1/support/workspaces/{workspace_id}/channels/telegram` `support_channels/api.py:67`), inspect delivery status (`GET /v1/support/workspaces/{workspace_id}/channels/delivery/status` `support_channels/api.py:109`), disconnect channel (`DELETE /v1/support/workspaces/{workspace_id}/channels/{channel}` `support_channels/api.py:97`).
- **Standard actions:**
  - Save draft: **GAP** (n/a.; saves directly).
  - Share: Share public web chat QR code or link (`/pub/support/{public_key}`).
  - Send nearby: N/A.
  - Export / Print: Channel connection diagnostic log export.
  - Remind me: Bot token renewal reminder watcher.
  - Pin to Today: **GAP**.
  - Duplicate: **GAP** (n/a.)
  - Delete: Disconnect integration channel (`DELETE /v1/support/workspaces/{workspace_id}/channels/{channel}`).
  - Undo: **GAP** (reconnect integration channel.; no dedicated undo route).
- **Own extra elements:**
  - Webhook dispatcher for incoming messages (`POST /hooks/support/{connection_id}` `support_channels/api.py:144`).
  - Real-time customer web chat WebSocket gateway (`WEBSOCKET /pub/support/{public_key}/ws` `support_channels/realtime.py:40`).
  - Delivery receipt inspector: tracks sent, delivered, read, and failed delivery outcomes.
  - Owner escalation phone number config (for emergency SMS/call handover).
- **Sub-tools (children):** WhatsApp setup form, Telegram bot token form, Web chat widget customizer, Webhook diagnostics monitor.
- **Settings:** Customer auto-greeting message, offline message reply.
- **Links to other tools:** Support tickets (S55), Me (S27), Outbound deliveries (N21).
- **Agent use:** `support_channel_status`, `support_channel_deliveries`.
- **GAPs:** Facebook Messenger and Instagram Direct customer support channel connectors.

---

### 7.5 Customer Care Analytics & Waiting Escalations
- **Parent summary (where it appears):** "Care Insights: 92% AI resolved · 4.8/5 CSAT · 2 waiting handover" on Insights (S59).
- **Opens:** S59 (Customer care insights / overview).
- **The thing:** Performance analytics dashboard tracking AI resolution rate, customer satisfaction (CSAT) ratings, average response times, and active human escalation queues.
- **Edit in place:** View analytics metrics (`GET /v1/support/workspaces/{ws_id}/analytics` `support/api.py:283`), inspect escalations queue (`GET /v1/support/workspaces/{ws_id}/escalations` `support/api.py:269`). Read-only dashboard.
- **Standard actions:**
  - Save draft: **GAP** (n/a.; saves directly).
  - Share: Share weekly customer care performance summary with management.
  - Send nearby: Send KPI dashboard to manager tablet.
  - Export / Print: Export support analytics and customer ratings to CSV / PDF.
  - Remind me: SLA breach reminder watcher (alerts when ticket waits >15m).
  - Pin to Today: **GAP** (pin csat score gauge to Today tab.)
  - Duplicate: **GAP** (n/a.)
  - Delete: N/A.
  - Undo: **GAP** (n/a.; no dedicated undo route).
- **Own extra elements:**
  - AI Resolution Rate meter (% of conversations resolved without human intervention).
  - Customer Satisfaction (CSAT) rating gauge (1-5 stars submitted via `/pub/support/{public_key}/rating`).
  - Top Customer Questions / Topics cloud (identifies common product confusion or shipping complaints).
  - Escalation Queue inspector (`support_waiting_list` `support/tools.py:36`) sorted by wait duration.
- **Sub-tools (children):** Date range filter, KPI metric cards, Escalations table, CSAT rating breakdown.
- **Settings:** Target SLA response time threshold (e.g. 15 minutes).
- **Links to other tools:** Support tickets (S55), Knowledge base (S57), Today (S11).
- **Agent use:** `support_overview`, `support_waiting_list`.
- **GAPs:** Real-time customer sentiment analysis alert during live chat.

---

## 8. GAP Summary (Part B)

### 8.1 Shop Operations GAPs
1. **Direct POS Hardware Integration:** No local ESC/POS direct USB/Bluetooth thermal printer driver or physical cash drawer kick trigger (relies on plain-text/Markdown formatted receipt strings or native OS share sheet).
2. **Draft Product & Batch State:** Products and inventory batches execute and save immediately upon creation; there is no formal "draft product" or "draft batch" state.
3. **Cart Resumption from Past Sale:** No one-tap "re-populate cart from a past sale receipt" duplicate route.
4. **Mobile Label Printing Protocol:** Shelf labels are generated as HTML/PDF; lacks direct raw ZPL/ESC-POS network socket stream for portable Bluetooth mobile label printers.
5. **Multi-Location Inventory Bins:** The backend shop model operates on a single store location; multi-warehouse stock transfers and bin allocations are not modeled.
6. **Partial Split Tender Refunds:** Sales with split payment methods (e.g. partial cash + partial mobile money) currently refund to primary tender rather than proportionally reversing split tenders.

### 8.2 Money & Calculators GAPs
7. **Split Category Transactions:** An individual expense entry cannot be divided across multiple categories (e.g. splitting a $100 supermarket receipt into $80 Groceries and $20 Household Supplies).
8. **Budget Rollover:** Unspent budget allocations reset at calendar month boundaries rather than rolling over surplus funds into the following month.
9. **Live Open Banking Feed:** Bank CSV import exists via file upload, but direct automated bank account aggregation (Plaid / Open Banking API) is not implemented.
10. **Automated Split Settlement Payment Links:** Split expense calculation computes exact settlement matrix ("who owes whom"), but does not generate external digital payment links (e.g. UPI, Revolut, Stripe).

### 8.3 Study & Education GAPs
11. **Draft State for Educational Assessments:** Quizzes, worksheets, and lesson plans do not have a dedicated generic "draft" database column; unpublished items are distinguished only by absence of released join codes.
12. **Real-time Classroom WebSocket Gateway:** Classroom live sessions (`/v1/shares/{code}`) operate via REST state polling (`/state`) rather than a live bidirectional WebSocket push server.
13. **Handwritten Math OCR:** Optical character recognition supports printed text and documents, but does not parse complex handwritten mathematical notations or chemical structural formulas.
14. **Student Information System (SIS) Ingest:** Roster creation requires manual entry or group join codes; bulk automated sync from Google Classroom, Canvas, or school SIS rosters is a gap.

### 8.4 Time & Web Tools GAPs
15. **National Holiday Auto-Fetch:** Working days calculation supports custom holiday exclusions passed as arguments, but lacks an automated lookup engine to fetch regional public holidays by country code.
16. **Dynamic Island / Live Activity Timer:** Timers and Pomodoro sessions lack OS-level background live activity notification widgets on Android / iOS.
17. **JavaScript-Rendered Paywalls:** Web reader and crawler strictly respect robots.txt and parse standard HTML responses; client-side single-page applications requiring heavy headless Chromium rendering are not handled.
18. **Scheduled Recurring Web Crawls:** Site crawling is on-demand; automated background cron scheduling for periodic site change detection is absent.

### 8.5 Customer Care GAPs
19. **Social Media Messaging Connectors:** Channels support WhatsApp Business, Telegram Bot, and Web Chat; native connectors for Instagram Direct and Facebook Messenger do not exist.
20. **Canned Response Macro Library:** Support ticket replies require custom agent drafting or manual input; reusable saved snippet macros with variable replacement are missing.
21. **Operating Hours Enforcement on AI Replies:** Customer care AI operates 24/7 or hands over immediately; configuring scheduled AI active hours separate from human staff shift hours is not yet supported.
