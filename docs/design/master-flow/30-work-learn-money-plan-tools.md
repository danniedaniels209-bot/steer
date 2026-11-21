# 30 · Work, Learn, Money, Planning, and Tools

Owner: Antigravity. Format: [00-CONVENTIONS](00-CONVENTIONS.md). Navigation, shared overlays (O-…) and global states (G…): [01-NAVIGATION](01-NAVIGATION.md). Decision tables: [90-DECISIONS](90-DECISIONS.md) (Antigravity D60–D89). End-to-end flows: [80-FLOWS](80-FLOWS.md) (Antigravity F40–F59). Standard tool actions: [40-TOOL-ACTIONS-B](40-TOOL-ACTIONS-B.md).

Change log:
- Full screen specifications for all 53 screens across Shop (S23–S26, S84–S90, N30–N33), Money (S32, S33, S65, S66), Study & Education (S34–S39, S36B, S83, N25–N29, S68, S69), Planning & Personal Organization (S42, S15, S44, S45, S47, N04–N06), Documents & Creation (N10, N11, S74, S40, S41, S70, S73, S75), and General Tools (S63, S64, S67).
- Local overlays (`O40–O52`, `O54`, `O56`, `O58`, `O59`) defined below; unused IDs (`O53`, `O55`, `O57`) removed. Shared overlays (`O-FIND`, `O-SCAN`, `O-NEXT`, `O-PLAN`, `O-ASK`, `O-KEY`, `O-PERM`, `O-CONFIRM`, `O-SHARE`, `O-TOOLACTIONS`) live in [01-NAVIGATION](01-NAVIGATION.md).
- Every button specifies exact destination screen/overlay or API route. No styling descriptions.

---------------------------------------------------------------------------------------------------------------------
## Local overlays (O40–O52, O54, O56, O58, O59)

| ID | Overlay | Contains | Save / Confirm (route & result) | Cancel returns |
|---|---|---|---|---|
| O40 | CSV product import sheet | CSV paste/file input, column preview (`name`, `sku`, `barcode`, `cost`, `price`, `stock_qty`) | `POST /v1/shop/products/import-csv` -> bulk upserts catalog and refreshes `S25` | `S25` (discards import draft per `D03`) |
| O41 | Shelf price & barcode labels sheet | Product/category filter, label quantity, printable barcode & retail price preview | `GET /v1/shop/labels` -> opens printable labels preview and closes to origin (`S84`, `S85`, or `N30`) | Origin (`S84`, `S85`, or `N30`) |
| O42 | POS tender & payment sheet | Payment method selector (Cash, Card, Debtor Credit, Transfer, Split), coupon input, change due | `POST /v1/shop/sales` -> completes sale and opens `N31`; or `POST /v1/shop/carts/hold` -> saves held cart | `S24` (cart items preserved) |
| O43 | Stock adjust, batch stock-in & PO receive sheet | Quantity delta / received & damaged counts, batch lot #, expiry date, movement reason | `POST /v1/shop/products/stock` (`S25`), `POST /v1/shop/batches` (`S85`), or `POST /v1/shop/purchase-orders/{po_id}/receive` (`N33`) -> refreshes origin | Origin (`S25`, `S85`, or `N33`; `D03` if edited) |
| O44 | Purchase order & supplier editor sheet | Supplier contact/lead-time fields or draft PO lines, quantities, unit costs, delivery notes | `POST /v1/shop/suppliers` (supplier), `POST /v1/shop/purchase-orders` or `PATCH /v1/shop/purchase-orders/{po_id}` (draft PO), or `POST /v1/shop/purchase-orders/{po_id}/submit` (via `O-CONFIRM`) -> refreshes `N33` | `N33` (`D03` if edited) |
| O45 | Customer & debtor repayment drawer | Customer search/fields, credit limit, tier, purchase history (`GET /v1/shop/customers/{customer_id}/history`), repayment amount | `GET /v1/shop/customers` (assigns customer to `S24`), `POST /v1/shop/customers` (saves customer), or `POST /v1/shop/customers/{customer_id}/pay` (logs repayment) -> returns `S24` or refreshes `S26` | `S24` or `S26` (`D03` if edited) |
| O46 | Register shift open/close & Z-report drawer | Opening cash float field (`open`), expected vs counted cash breakdown & Z-report (`close`) | `POST /v1/shop/shifts/open` or `POST /v1/shop/shifts/close` -> refreshes origin (`S23`, `S84`, or `N32`) | Origin (`S23`, `S84`, or `N32`) |
| O47 | Shop expense entry sheet | Amount (cents), category, payee, date, payment method, sync flag to `steer.finance` | `POST /v1/shop/expenses` -> records shop expense and refreshes `S84` / `S23` KPIs | `S84` (`D03` if edited) |
| O48 | Monthly category budget editor | Category selector (or `__total__`), monthly budget cap input, live utilization meter | `PUT /v1/finance/budgets` -> saves cap and refreshes `S32` | `S32` (`D03` if edited) |
| O49 | Recurring bill & subscription editor | Bill title/provider, amount, cadence, next due date, optional mark-paid expense toggle | `POST /v1/finance/bills` -> saves bill watcher and refreshes `S32` | `S32` (`D03` if edited) |
| O50 | Study deck & flashcard builder sheet | Deck title/subject/exam date (`S34`) or flashcard front/back/tags editor (`N26`) | `POST /v1/study/decks` (`S34` -> opens `N26`) or `POST /v1/study/cards` (`N26` -> refreshes deck) | `S34` or `N26` (`D03` if edited) |
| O51 | Quiz & learning material item editor | Quiz question prompt, options/answer key, rubric/points, or reorder/edit item fields (`N26`) | `POST /v1/education/quizzes` or `POST /v1/study/quizzes` (create quiz); single-item `PATCH` edit route is **GAP** -> refreshes `N26` | `N26` (`D03` if edited) |
| O52 | Exam revision plan wizard | Exam name, target exam date, linked deck picker, daily study minutes target | `POST /v1/study/plans` -> builds spaced revision sessions and refreshes `S36` | `S36` |
| O54 | Gradebook cell & rubric matrix editor | Attendance toggle, assignment score, max score (`S83`); or rubric criterion levels (`S69`) | `POST /v1/education/gradebook` (`S83`) or `POST /v1/education/marking-draft` (`S69`, draft only; grade release stays gated by `O-CONFIRM` + `POST /v1/education/release-grades`) -> refreshes origin | `S83` or `S69` (`D03` if edited) |
| O56 | Habit creator & check-in sheet | Habit title, cadence (`daily`/`weekly`), target per period, reminder hour, streak log (`GET /v1/habits/stats`) | `POST /v1/habits` (create) or `POST /v1/habits/{habit_id}/log` (log completion) -> refreshes `S44` | `S44` (`D03` if edited) |
| O58 | Document title & metadata sheet | Read-only size, file type, source/licence (`GET /v1/documents/{document_id}`), proposed title/tag fields | **GAP** (no document metadata `PATCH` route exists today; deleting uses `DELETE /v1/documents/{document_id}` via `O-CONFIRM`) | `N11` |
| O59 | Web table to spreadsheet converter | Extracted HTML table preview (`GET /v1/search/page/tables`), spreadsheet title, selected table/columns | `POST /v1/search/page/tables/spreadsheet` -> generates `.xlsx` spreadsheet and opens/saves in `N10` / `S74` | Origin (`S74` / `S75`) |

---------------------------------------------------------------------------------------------------------------------
## A. Shop Operations (Shop Slot 4 or Tools S63)

### S23 · Shop Root
- Purpose: overview of store performance, quick entry to POS counter, and operational alerts.
- Who: shop owner, manager, cashier.
- Entry: Shop tab (Slot 4), Home shortcut, Tools tab (S63).
- Data: `GET /v1/shop/today`, `GET /v1/shop/profile`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Shop Header | Store name, active shift status | Tap settings | N32 | `GET /v1/shop/profile` | shift closed -> warning badge |
  | Quick Sale Button | Large primary action: "New Sale" | Open counter | S24 | — | opens active counter |
  | Today KPI Cards | Revenue, margin %, sales count, low stock count | Tap card | S90 | `GET /v1/shop/today` | low stock tap -> S25 filtered |
  | Held Carts Alert | "N held carts waiting" (if >0) | Resume cart | S88 | `GET /v1/shop/carts` | hidden if 0 |
  | Operational Row | Stock, Debtors, Catalogue Orders, Tools | Tap item | S25, S26, S89, S84 | — | 4 direct shortcuts |
  | Recent Sales List | Last 5 completed sales (receipt #, total, time) | Tap row | N31 | `GET /v1/shop/sales/{sale_id}` | row -> O-NEXT |
  | Ask Bar | + (O-SCAN), field, mic | Tap / type | O-SCAN / O-FIND / S99 | — | 01 §2 |
- States: loading -> skeleton; shift closed -> prompt to open shift (O46); offline -> G05 banner.
- Back: root tab (returns to Home if opened from Home; stays at root if Shop tab 4).
- Tools covered: `shop_today_summary`, `shop_profile_get`, `shop_sales_list`.

### S24 · Sale (POS Counter)
- Purpose: counter checkout register for ringing up sales, scanning barcodes, applying discounts, and accepting multi-tender payments.
- Who: cashier, shop owner.
- Entry: S23 "New Sale", S88 "Resume Cart", S89 "Fulfill Order".
- Data: `GET /v1/shop/products/lookup`, `POST /v1/shop/sales`, `POST /v1/shop/carts/hold`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Register Header | Register name, shift #, Hold Cart, ⋮ menu | Tap ⋮ | O-TOOLACTIONS | — | Hold Cart -> S88 |
  | Barcode Scanner Bar | Camera icon + manual text/barcode input | Scan or enter | O-SCAN | `GET /v1/shop/products/lookup?barcode=` | auto-adds match to cart |
  | Line Items Table | Item name, variant, qty (+/-), unit price, subtotal | Tap item | O-NEXT | — | swipe left to remove |
  | Customer Chip | "Walk-in Customer" or assigned debtor | Select customer | O45 | `GET /v1/shop/customers` | shows credit balance |
  | Discount / Coupon | Promo code field / Auto-promo chip | Apply coupon | S24 | `POST /v1/shop/promotions` | calculates discount |
  | Order Summary | Subtotal, Tax (bps), Total Due | — | — | — | exact integer arithmetic |
  | Tender Payment Bar | Cash, Card, Debtor Credit, Mobile Transfer, Split | Tap tender | O42 | `POST /v1/shop/sales` | opens payment sheet |
- States: empty cart -> prompt to scan or search; item out of stock -> D60 out of stock warning; offline -> G06 if credit check needed.
- Back: if cart has items -> D03 (Hold cart to S88 or discard); if empty -> S23.
- Tools covered: `shop_sale_record`, `shop_product_lookup`, `shop_cart_hold`, `shop_promotion_create`.

### S25 · Stock (Inventory)
- Purpose: browse and filter product inventory, monitor stock levels, and log physical stock movements.
- Who: shop owner, inventory manager.
- Entry: S23 "Stock", S84, Home low-stock alert.
- Data: `GET /v1/shop/products`, `GET /v1/shop/stock-movements`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Search & Filter | Search input + Category chips + Status (All/Low/Out) | Filter list | S25 | `GET /v1/shop/products` | live filter |
  | Stock Action Bar | "+ Add Product", "Stock In", "Scan Barcode" | Tap action | N30 / O43 / O-SCAN | — | O43 = stock adjust sheet |
  | Inventory Table | Product name, SKU, retail price, stock level, status badge | Tap row | N30 | `GET /v1/shop/products` | low stock = warning badge |
  | Movement Log Tab | Recent stock in, sales, adjustments, waste audit rows | Tap tab | S25 | `GET /v1/shop/stock-movements` | immutable audit trail |
- States: loading -> skeleton; empty -> prompt to add products or import CSV (O40); offline -> cached lease.
- Back: S23.
- Tools covered: `shop_products_list`, `shop_product_lookup`, `shop_stock_move`, `shop_stock_movements_list`.

### S26 · Debtors (Customer Accounts & Credit)
- Purpose: track customer store credit balances, view overdue debts, record repayments, and draft collection reminders.
- Who: shop owner, cashier.
- Entry: S23 "Debtors", S84, Home overdue debtor alert.
- Data: `GET /v1/shop/debtors`, `GET /v1/shop/customers`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Outstanding Header | Total credit owed to store, total overdue count | Tap stats | S90 | `GET /v1/shop/debtors` | aggregated sum |
  | Debtors Filter | All / Overdue (>30d) / Credit Limit Exceeded | Filter list | S26 | `GET /v1/shop/debtors?overdue_only=` | filtered query |
  | Debtor Row | Customer name, phone, balance owed, days overdue | Tap row | O45 | `GET /v1/shop/customers/{customer_id}/history` | opens debtor drawer |
  | Record Payment | "+ Repayment" action on debtor row | Tap pay | O45 | `POST /v1/shop/customers/{customer_id}/pay` | logs cash/transfer repayment |
  | Remind Button | "Draft Reminder" button on overdue row | Draft message | S71 | `POST /v1/shop/messages/draft` | pre-fills polite reminder |
  | Add Customer | "+ Add Customer" | Open sheet | O45 | `POST /v1/shop/customers` | sets credit limit |
- States: empty -> "No outstanding debtor accounts"; credit limit breach -> D61.
- Back: S23.
- Tools covered: `shop_debtors_list`, `shop_customers_list`, `shop_credit_payment`, `shop_message_draft`, `shop_customer_upsert`.

### S84 · Shop Tools Hub
- Purpose: central launcher for specialized shop management utilities: stocktaking, batches, purchase orders, labels, and returns.
- Who: shop owner, manager.
- Entry: S23 "Tools", All tools (S63).
- Data: `GET /v1/shop/today`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Operations Grid | Batches & Expiry (S85), Stocktake (S86), Returns (S87), Held Carts (S88) | Tap card | that screen | — | 4 major utilities |
  | Commercial Grid | Suppliers & POs (N33), Catalogue Orders (S89), Price Labels (O41), Promotions (N32) | Tap card | that screen | — | procurement & sales |
  | Shop Expenses | "Log Shop Expense" (rent, utility, cleaner) | Open expense | O47 | `POST /v1/shop/expenses` | syncs to steer.finance |
  | Register Controls | Open/Close Shift, Count Cash, Z-Report | Open sheet | O46 | `POST /v1/shop/shifts/close` | end-of-day reconciliation |
- States: standard tool hub grid.
- Back: S23.
- Tools covered: `shop_expense_record`, `shop_expenses_list`, `shop_labels_get`, `shop_shift_open`, `shop_shift_close`.

### S85 · Batches (Lot Expiry FEFO)
- Purpose: track inventory production batches, monitor expiration dates, and enforce First-Expired-First-Out sales order.
- Who: inventory manager, pharmacist, grocer.
- Entry: S84 "Batches", N30 "Batches tab".
- Data: `GET /v1/shop/batches`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Expiry Horizon Bar | Expired (critical alert), <30 Days (urgent warning), <90 Days (approaching expiry), Safe | Tap filter | S85 | `GET /v1/shop/batches` | filtered view |
  | Stock-In Batch Action | "+ Stock In Lot/Batch" | Open sheet | O43 | `POST /v1/shop/batches` | records lot # and exp date |
  | Batch Table | Product name, Lot #, Expiry date, Qty remaining, Days left chip | Tap row | N30 | `GET /v1/shop/batches` | row -> O-NEXT |
  | Clearance Action | "Create Markdown Promotion" for near-expiry batch | Create promo | N32 | `POST /v1/shop/promotions` | prefilled discount |
- States: empty -> "No tracked lot batches"; expired batches present -> D62 alert banner.
- Back: S84 or N30.
- Tools covered: `shop_batch_stock_in`, `shop_batches_expiring_list`, `shop_promotion_create`.

### S86 · Stocktake (Cycle Count)
- Purpose: perform physical inventory cycle counts, compare physical counts against system stock, and record audit variances.
- Who: shop owner, inventory auditor.
- Entry: S84 "Stocktake".
- Data: `GET /v1/shop/stocktakes`, `POST /v1/shop/stocktakes`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Active Count Header | Stocktake reference #, Date, Products counted counter | — | — | — | live session |
  | Scan / Count Row | Barcode scanner + Product row with expected qty and counted input | Tap / scan | S86 | — | tap + to increment |
  | Variance Table | Item, System Qty, Counted Qty, Variance (+/-), Value impact | — | — | — | live recalculation |
  | Post Adjustments | Primary action: "Post Stock Adjustments" | Confirm post | O-CONFIRM | `POST /v1/shop/stocktakes` | updates inventory levels |
  | Stocktake History | Past stocktake reports list with net shrinkage loss | Tap past row | S86 | `GET /v1/shop/stocktakes` | audit review |
- States: active counting; unposted changes -> D03; variance confirmed -> O-CONFIRM before posting.
- Back: S84 (if in-progress -> D03 keep draft or discard).
- Tools covered: `shop_stocktake_record`, `shop_stocktakes_list`.

### S87 · Return / Refund (Returns, Exchanges, Voids)
- Purpose: process customer returns, issue cash or credit refunds, log defective waste, or void errant sales transactions.
- Who: cashier, shop owner.
- Entry: S84 "Returns", N31 "Return / Refund button".
- Data: `GET /v1/shop/returns`, `POST /v1/shop/sales/{sale_id}/refund`, `POST /v1/shop/sales/{sale_id}/void`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Receipt Lookup Bar | Scan receipt barcode or enter Sale # | Search sale | S87 | `GET /v1/shop/sales/{sale_id}` | loads original sale |
  | Sale Items Selector | Items from sale with checkboxes and return qty selector | Select items | S87 | — | pick items to return |
  | Restock Decision | Toggle: "Restock to inventory" vs "Mark as damaged/waste" | Toggle | S87 | — | affects inventory move |
  | Refund Method | Cash refund, Store credit note, Item exchange | Select tender | S87 | — | credit updates debtor |
  | Complete Refund | Primary action: "Process Refund" (requires confirmation) | Submit | O-CONFIRM | `POST /v1/shop/sales/{sale_id}/refund` | requires approval |
  | Void Entire Sale | Secondary button: "Void Entire Transaction" | Confirm void | O-CONFIRM | `POST /v1/shop/sales/{sale_id}/void` | restores all stock/shift |
  | Returns Log | List of historical refunds, exchanges, and voids | Tap row | N31 | `GET /v1/shop/returns` | audit inspect |
- States: sale not found -> G08; refund consequential -> D20 / O-CONFIRM; offline -> G06.
- Back: S84 or N31.
- Tools covered: `shop_sale_refund`, `shop_sale_void`, `shop_returns_list`.

### S88 · Held Carts & Layaways
- Purpose: manage suspended customer carts and layaway deposits awaiting final pickup or payment.
- Who: cashier, shop owner.
- Entry: S84 "Held Carts", S23/S24 banner.
- Data: `GET /v1/shop/carts`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Held Carts List | Cart ID, Customer name, Item count, Deposit paid, Total, Held time | Tap row | S88 | — | row expansion |
  | Resume Button | "Resume in POS Counter" | Load into counter | S24 | `POST /v1/shop/carts/{cart_id}/resume` | resumes live cart |
  | Cancel / Discard | "Cancel Held Cart" | Discard cart | O-CONFIRM | `POST /v1/shop/carts/{cart_id}/cancel` | releases reserved items |
  | Send Quote | "Send Cart Quote" | Draft message | S71 | `POST /v1/shop/messages/draft` | shares with customer |
- States: empty -> "No held carts"; resuming expired cart -> D63.
- Back: S23 or S24.
- Tools covered: `shop_carts_list`, `shop_cart_resume`, `shop_cart_cancel`.

### S89 · Catalogue / Orders (Inbound Customer Orders)
- Purpose: receive and fulfill customer orders placed through public web catalogues or social listings.
- Who: shop owner, order fulfillment staff.
- Entry: S84 "Catalogue Orders", Home notification.
- Data: `GET /v1/shop/catalog-orders`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Status Filter | Pending Fulfillment / Fulfilled / Cancelled | Filter orders | S89 | `GET /v1/shop/catalog-orders` | order filter |
  | Order Card | Order #, Customer name & phone, Delivery note, Items summary, Total | Tap card | S89 | — | expand order |
  | Fulfill to Sale | Primary button: "Fulfill to Sale" | Open counter | S24 | `POST /v1/shop/catalog-orders/{order_id}/fulfill` | auto-converts to sale |
  | Cancel Order | Secondary button: "Decline / Cancel Order" | Confirm cancel | O-CONFIRM | `POST /v1/shop/catalog-orders/{order_id}/cancel` | cancels request |
  | Message Customer | WhatsApp / SMS icon | Open composer | S71 | `POST /v1/shop/messages/draft` | order confirmation |
- States: empty -> "No pending customer orders"; stock shortage on fulfillment -> D60.
- Back: S84 or S23.
- Tools covered: `shop_catalog_orders_list`, `shop_catalog_order_fulfill`, `shop_catalog_order_cancel`, `shop_catalog_order_create`.

### S90 · Reports (Shop Performance & Valuation)
- Purpose: financial intelligence dashboard analyzing store sales, profit margins, top products, dead stock, and inventory valuation.
- Who: shop owner.
- Entry: S23 "Reports", S84.
- Data: `GET /v1/shop/reports`, `GET /v1/shop/reports/products`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Date Preset Bar | Today / Yesterday / Last 7 Days / Month / Year / Custom | Select period | S90 | `GET /v1/shop/reports` | live recalculation |
  | Executive Cards | Gross Revenue, COGS, Gross Profit, Margin %, Net Profit | Tap card | S90 | `GET /v1/shop/reports` | summary cards |
  | Inventory Valuation | Total stock valuation at cost vs retail potential | Tap valuation | S25 | `GET /v1/shop/reports` | dead stock link |
  | Top Selling Products | Top 5 products by revenue and units sold | Tap product | N30 | `GET /v1/shop/reports/products` | margin inspect |
  | Export Actions | "Export Sales CSV", "Export Catalog CSV" | Download file | N10 | `GET /v1/shop/sales/export-csv` | saves to Documents |
- States: loading -> skeleton; no sales in period -> empty chart state.
- Back: S23.
- Tools covered: `shop_sales_report`, `shop_inventory_report`, `shop_export_report`.

### N30 · Product Detail and Editor
- Purpose: inspect and edit product catalog metadata, pricing tiers, barcode, supplier links, and promotional drafts.
- Who: shop owner, manager.
- Entry: S25 row, S24 item info, S90 top product.
- Data: `GET /v1/shop/products`, `POST /v1/shop/products`, `POST /v1/shop/products/{product_id}/price`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Header & Actions | Product name, SKU, Status badge, Save, ⋮ menu | Tap Save / ⋮ | S25 / O-TOOLACTIONS | `POST /v1/shop/products` | O-TOOLACTIONS = delete |
  | Barcode & Category | Barcode field (scan button), Category selector, Unit (pcs/kg) | Tap scan / select | O-SCAN | — | camera barcode scan |
  | Pricing Tier Matrix | Cost Price, Retail Price, Margin % calculation, Wholesale Tier | Edit prices | N30 | `POST /v1/shop/products/{product_id}/price` | requires price change reason |
  | Stock & Threshold | Current Stock Level, Low-Stock Alert Threshold | Edit threshold | N30 | `POST /v1/shop/products/stock` | stock adjustment link |
  | Promotional Draft | "Draft Social Media Promo Card" | Generate promo | S41 | `POST /v1/shop/products/{product_id}/post` | links to Content studio |
  | Print Label | "Print Price & Barcode Label" | Open label sheet | O41 | `GET /v1/shop/labels` | printable label |
- States: changes unsaved -> D03; price change requires audit reason -> D64; delete product -> D06 / approval.
- Back: S25 (D03 if edited).
- Tools covered: `shop_product_upsert`, `shop_price_change`, `shop_product_post_draft`, `shop_item_delete`.

### N31 · Sale History / Detail and Receipt
- Purpose: view completed sale line items, payments, customer attribution, thermal receipt preview, and return actions.
- Who: cashier, shop owner.
- Entry: S23 recent sales, S87 return lookup, customer purchase history.
- Data: `GET /v1/shop/sales/{sale_id}`, `GET /v1/shop/sales/{sale_id}/receipt`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Receipt Header | Sale #1042, Date/time, Cashier name, Paid status badge | — | — | — | completed audit row |
  | Items Breakdown | Item name, qty, unit price, discounts, line total | Tap item | N30 | — | inspect product |
  | Payment Summary | Subtotal, Tax (bps), Grand Total, Tender methods used | — | — | — | cash/transfer/credit |
  | Print Receipt | Primary action: "Print Thermal Receipt" | Send to printer | O-TOOLACTIONS | `GET /v1/shop/sales/{sale_id}/receipt` | thermal formatted text |
  | Share Receipt | "Share Receipt via WhatsApp / SMS" | Open composer | S71 | `POST /v1/shop/messages/draft` | customer delivery |
  | Return / Refund | "Return Items / Refund" button | Process return | S87 | — | pre-selects sale |
- States: loading -> skeleton; voided sale -> "VOIDED" watermark banner.
- Back: S23 or S87.
- Tools covered: `shop_sale_get`, `shop_sale_receipt_get`, `shop_sale_refund`.

### N32 · Shop Configuration and Commercial Controls
- Purpose: configure store profile, tax rates, register shifts, price promotions, shelf labels, and bulk catalog CSV import.
- Who: shop owner.
- Entry: S23 settings header, S84.
- Data: `GET/PUT /v1/shop/profile`, `GET/POST /v1/shop/promotions`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Store Profile | Shop Name, Currency code, Tax rate (basis points), Save | Edit & save | N32 | `PUT /v1/shop/profile` | profile updates |
  | Register Shifts Tab | Open/Close active shift, set opening cash float, Z-report | Open shift drawer | O46 | `POST /v1/shop/shifts/open` | cash reconciliation |
  | Promotions Manager | Active promotional discounts (pct_off, amount_off, bogo) | Add/toggle promo | N32 | `POST /v1/shop/promotions` | promotion toggle |
  | Shelf Labels Queue | Select category or price changes -> generate printable labels | Generate labels | O41 | `GET /v1/shop/labels` | printable format |
  | CSV Catalog Import | "Import Products CSV", "Export Catalog CSV" | Select file | N10 | `POST /v1/shop/products/import-csv` | bulk import |
- States: unsaved profile changes -> D03; shift discrepancy -> D65.
- Back: S23.
- Tools covered: `shop_profile_get`, `shop_profile_update`, `shop_shift_open`, `shop_shift_close`, `shop_promotion_create`, `shop_promotion_toggle`, `shop_csv_import`.

### N33 · Suppliers and Purchase Orders
- Purpose: manage wholesale suppliers, track purchase orders, preview auto-reorder plans, and ingest supplier invoices.
- Who: shop owner, purchasing manager.
- Entry: S84 "Suppliers & POs", Home stock alert.
- Data: `GET /v1/shop/suppliers`, `GET /v1/shop/purchase-orders`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Reorder Plan Banner | "Auto-Reorder Plan: N low-stock items across M suppliers" | Preview plan | N33 | `POST /v1/shop/purchase-orders/suggest-reorder` | auto-groups by supplier |
  | Create PO Action | "+ Draft Purchase Order" | Open PO editor | O44 | `POST /v1/shop/purchase-orders` | starts draft PO |
  | Purchase Orders List | PO #, Supplier name, Items count, Total value, Status (Draft/Submitted/Received) | Tap PO row | O44 | `GET /v1/shop/purchase-orders/{po_id}` | opens PO drawer |
  | Receive Goods | "Receive Stock" button on submitted PO | Open receiver | O43 | `POST /v1/shop/purchase-orders/{po_id}/receive` | logs batch/expiry |
  | OCR Invoice Ingest | "Scan Supplier Receipt / Invoice" | Open scanner | O-SCAN | `POST /v1/shop/receipts/stock-in` | OCR invoice parser |
  | Suppliers Directory | Supplier name, contact phone, email, lead time days | Tap supplier | O44 | `GET /v1/shop/suppliers` | manage suppliers |
- States: empty suppliers -> prompt to add first supplier; submit PO -> O-CONFIRM (approval required).
- Back: S84.
- Tools covered: `shop_supplier_upsert`, `shop_suppliers_list`, `shop_po_draft`, `shop_po_update`, `shop_po_list`, `shop_po_submit`, `shop_po_receive`, `shop_receipt_stock_in`, `shop_reorder_plan_preview`, `shop_reorder_drafts_create`.

---------------------------------------------------------------------------------------------------------------------
## B. Money and Financial Planning (Tools Slot 2)

### S32 · Money Root
- Purpose: personal and commercial financial dashboard for tracking expenses, category budgets, recurring subscriptions, and cash flow reports.
- Who: everyone.
- Entry: Tools tab (S63) Money section, Home shortcut.
- Data: `GET /v1/finance/report`, `GET /v1/finance/expenses`, `GET /v1/finance/budgets`, `GET /v1/finance/bills`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Monthly Summary Card | Total Income, Total Expenses, Net Savings, Savings Rate % | Tap card | S32 | `GET /v1/finance/report` | monthly snapshot |
  | Log Expense Button | Large primary button: "+ Log Expense" | Open expense sheet | S33 | — | pre-fills today's date |
  | Category Budgets Row | Category progress bars (Groceries, Rent, Fuel, Total) | Tap budget | O48 | `GET /v1/finance/budgets` | warning at 80%, limit reached at 100% |
  | Upcoming Bills Row | Subscriptions due in next 7 days with due date chips | Tap bill | O49 | `GET /v1/finance/bills` | mark as paid action |
  | Recent Transactions | List of last 10 expenses/income with category icons | Tap transaction | S33 | `GET /v1/finance/expenses` | row -> O-NEXT |
  | CSV Bank Import | "Import Bank Statement CSV" link | Select file | N10 | `POST /v1/finance/import-csv` | bulk statement ingest |
  | Calculators Shortcut | "Financial Calculators & Decisions" | Open calculators | S65 | — | loan, rent vs buy, split |
- States: loading -> skeleton; no expenses -> prompt to log first expense or import CSV; over budget -> D66 alert banner.
- Back: root tab.
- Tools covered: `finance_add_expense`, `finance_list_expenses`, `finance_monthly_report`, `finance_set_budget`, `finance_add_recurring_bill`.

### S33 · Expense Sheet
- Purpose: record or edit an expense or income transaction, attach receipt scans, assign categories, and track tax deductions.
- Who: everyone.
- Entry: S32 "+ Log Expense", S18 scan receipt, Home shortcut.
- Data: `POST /v1/finance/expenses`, `PATCH /v1/finance/expenses/{expense_id}`, `DELETE /v1/finance/expenses/{expense_id}`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Sheet Header | "Log Transaction", Type Toggle (Expense vs Income), Save | Toggle / Save | S32 | `POST /v1/finance/expenses` | integer cents arithmetic |
  | Amount Field | Large currency input (e.g. $45.00) | Type amount | S33 | — | keypad: decimal |
  | Merchant / Payee | Merchant name input with auto-complete suggestions | Type / pick | S33 | — | auto-categorizes merchant |
  | Category Picker | Groceries, Transport, Utilities, Dining, Health, Business | Select category | S33 | — | category grid |
  | Date & Payment | Transaction date picker + Payment method (Card/Cash/Bank) | Edit date/method | S33 | — | defaults to now |
  | Receipt Attachment | Camera icon + Attached receipt image preview | Scan receipt | O-SCAN | — | OCR parses amount/merchant |
  | Split with Others | "Split this bill with friends / roommates" | Open splitter | S65 | — | pre-fills split expense |
  | Delete Transaction | "Delete Transaction" (when editing existing row) | Confirm delete | O-CONFIRM | `DELETE /v1/finance/expenses/{expense_id}` | requires approval |
- States: invalid amount -> inline error; unsaved changes -> D03.
- Back: S32.
- Tools covered: `finance_add_expense`, `finance_delete_expense`, `calc_split_expense`.

### S65 · Calculators (Commercial, Personal, Decision Matrices)
- Purpose: operational calculation utilities for quotations, shift pay, split expenses, loan schedules, break-even, and decision comparisons.
- Who: everyone.
- Entry: S32, S84, All tools (S63).
- Data: local deterministic execution / engine tool routes.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Commercial Calculators | Quotation & Tax (`calc_quotation`), Shift Pay (`calc_shift_pay`) | Select calculator | S65 | — | interactive form |
  | Expense Splitter | Split Shared Bill (`calc_split_expense`) | Select calculator | S65 | — | computes settlement matrix |
  | Decision Models | Break-Even Analysis (`money_break_even`), Loan Repayment (`money_loan_schedule`) | Select calculator | S65 | — | amortization schedule |
  | Investment & Property | Rent vs Buy Property Comparison (`money_rent_vs_buy`), Savings Target (`money_savings_goal`) | Select calculator | S65 | — | multi-year projection |
  | Decision Matrix | Multi-Criteria Comparison (`decide_compare`), Pros & Cons (`decide_pros_cons`) | Select calculator | S65 | — | weighted ranking |
  | Save to Documents | "Save Calculation Scenario to Documents" | Save document | N10 | `POST /v1/documents` | stores report |
- States: interactive parameter sliders and numeric inputs; recalculates live.
- Back: origin (S32 or S84 or S63).
- Tools covered: `calc_quotation`, `calc_shift_pay`, `calc_split_expense`, `money_break_even`, `money_loan_schedule`, `money_rent_vs_buy`, `money_savings_goal`, `decide_compare`, `decide_pros_cons`.

### S66 · Calculator Result (Frame of S65)
- Purpose: inspection view and export canvas for detailed calculation schedules, amortization tables, and settlement matrices generated on S65.
- Who: everyone.
- Entry: S65 "View Full Schedule / Matrix" action.
- Data: local calculation outputs or filled templates (`POST /v1/templates/{template}/fill`).
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Result Header | Calculation title, primary metric (e.g. "Total Interest: $2,100"), Date | — | — | — | calculation summary |
  | Detailed Schedule Table | Multi-row amortization schedule, quotation line items, or debt settlement matrix | Scroll rows | S66 | — | tabular breakdown |
  | Export to Excel | Primary button: "Export to Excel Spreadsheet" | Download file | N10 | `POST /v1/files/spreadsheet` | saves .xlsx to Documents |
  | Save to Documents | "Save Formatted PDF Document" | Export file | N10 | `POST /v1/files/export` | saves to Documents |
  | Share Breakdown | "Share Settlement with Group" | Open composer | S71 | `POST /v1/messages/draft` | shares summary |
  | Re-calculate | "Adjust Parameters" | Return to calculator | S65 | — | preserves inputs |
- States: calculation complete; large table scrollable.
- Back: S65 (inputs preserved).
- Tools covered: `calc_quotation`, `calc_shift_pay`, `calc_split_expense`, `money_break_even`, `money_loan_schedule`, `money_rent_vs_buy`, `money_savings_goal`.

---------------------------------------------------------------------------------------------------------------------
## C. Study and Education (Tools Slot 2)

### S34 · Decks (Study Flashcard Decks)
- Purpose: knowledge flashcard deck organizer tracking cards, review schedules, and subject exam dates.
- Who: student, self-learner.
- Entry: Tools tab (S63) Study section, Home shortcut.
- Data: `GET /v1/study/decks`, `POST /v1/study/decks`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Decks Overview | Total cards, Cards due today, Active study streak | — | — | — | progress stats |
  | Quick Review Button | Primary action: "Review N Cards Due" | Start review session | S35 | `POST /v1/study/cards/{card_id}/review` | opens review runner |
  | Create Deck Action | "+ Create Study Deck" | Open deck modal | O50 | `POST /v1/study/decks` | sets title & subject |
  | Decks Grid | Deck card (Title, Subject, Total cards, Due count, Exam badge) | Tap deck | N26 | `GET /v1/study/decks/{deck_id}` | opens deck editor |
  | Import Notes | "Generate Deck from Notes / Document" | Open file picker | N10 | `edu_lecture_capture` | auto-generates cards |
- States: loading -> skeleton; no decks -> prompt to create first deck or import notes; all caught up -> "Zero cards due today".
- Back: root tab.
- Tools covered: `study_create_deck`, `study_add_card`, `study_due_cards`, `edu_lecture_capture`.

### S35 · Review (SM-2 Spaced Repetition)
- Purpose: distraction-free flashcard review session powered by the SM-2 algorithm, grading recall difficulty and scheduling due intervals.
- Who: student, learner.
- Entry: S34 "Review", Home "Due cards" chip.
- Data: `POST /v1/study/cards/{card_id}/review`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Session Header | Deck title, Card N of M progress bar, Close button | Tap close | S34 | — | progress saved card-by-card |
  | Flashcard Canvas | Front text / prompt (tap card to flip and reveal back answer) | Tap card | S35 | — | flip animation (*phone*) |
  | Audio Pronunciation | Speaker icon (for language vocabulary cards) | Play audio | S35 | `POST /v1/voice/speak` | audio playback |
  | SM-2 Rating Bar | 6 buttons: 0 (Blackout), 1 (Wrong), 2 (Hard), 3 (Good), 4 (Easy), 5 (Perfect) | Select rating | S35 | `POST /v1/study/cards/{card_id}/review` | advances to next card |
  | Projected Interval | Interval badges above buttons (e.g. "1d", "3d", "14d", "2m") | — | — | — | shows SM-2 calculation |
  | Session Summary | Final completion screen with accuracy % and cards mastered | Tap finish | S34 | — | updates mastery stats |
- States: active card front; active card back (ratings visible); session complete -> celebration card.
- Back: S34 (in-progress session progress is preserved; completed cards already posted).
- Tools covered: `study_due_cards`, `study_review_card`.

### S36 · Exam Plan (Revision Timeline)
- Purpose: backward-scheduled exam revision timetable mapping curriculum topics across available calendar days before an exam.
- Who: student, teacher.
- Entry: S34, S42 Calendar, All tools (S63).
- Data: `GET /v1/study/plans`, `POST /v1/study/plans`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Exam Target Header | Exam Subject, Target Date, Days Remaining countdown | Tap edit | S36 | `GET /v1/study/plans` | countdown urgency |
  | Revision Schedule | Daily timetable calendar with planned topics and review slots | Tap day | S42 | `edu_timetable_slot` | checks calendar clash |
  | Weak Topics Priority | Highlighted topics identified as weak from past quizzes | Tap topic | N26 | — | priority study deck link |
  | Create Plan Button | "+ Generate Spaced Revision Plan" | Open wizard | O52 | `POST /v1/study/plans` | auto-spaces topics |
  | Sync to Calendar | "Add Revision Slots to Calendar" | Sync calendar | S42 | `edu_timetable_slot` | schedules study blocks |
- States: loading -> skeleton; no exam set -> prompt to enter exam date; clash detected -> D67 conflict sheet.
- Back: S34 or S42.
- Tools covered: `study_create_revision_plan`, `edu_timetable_slot`, `edu_skill_roadmap`.

### S36B · Learning Goal (Goal, Tasks, Resources & Re-Plan)
- Purpose: comprehensive personal learning goal manager breaking down courses and syllabi into day-by-day task plans, linking learning resources (books, notes, PDFs, YouTube captions), tracking completion pace, and providing 1-tap re-planning when sessions are missed.
- Who: student, self-directed learner, certification candidate.
- Entry: Tools tab (S63) Study section, S34, Home Next up, Chat suggestion.
- Data: `GET /v1/education/goals`, `POST /v1/education/goals`, `GET /v1/education/goals/{goal_id}`, `PATCH /v1/education/goals/{goal_id}`, `POST /v1/education/goals/{goal_id}/resources`, `POST /v1/education/goals/{goal_id}/replan`, `GET /v1/education/goals/{goal_id}/progress`, `POST /v1/education/youtube/transcript`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Goal Hero & Days Left | Goal title ("Pass ICAN Skills exam"), Target deadline, Days remaining pill, Pace badge (On track / Behind) | Tap edit | S36B | `GET /v1/education/goals/{goal_id}` | pace badge indicates overdue count |
  | Progress Bar & Stats | % Complete, Total milestones, Completed count, Overdue count | Tap stats | S36B | `GET /v1/education/goals/{goal_id}/progress` | live progress metrics |
  | Today's Study Tasks | Day N milestone title, Description, Checkbox to complete task | Tap checkbox | N04 | `POST /v1/tasks/{id}/complete` | marks task done, syncs to goal |
  | Study Resources & YouTube Row | Carousel of books, document IDs, websites, YouTube videos with caption badge | Tap resource | N25 | `POST /v1/education/youtube/transcript` | opens transcript or document reader |
  | YouTube Transcript Inspector | Timestamped caption snippets, video duration, "Summarize" chip, "Create Flashcards" chip | Tap chip | S16 | `edu_youtube_transcript` | passes transcript text to STEER chat |
  | Add Resource Button | "+ Add Book, Document, Website or YouTube Link" | Open sheet | O-NEXT | `POST /v1/education/goals/{goal_id}/resources` | binds resource to study milestones |
  | Milestone Timeline | Day-by-day schedule accordion, linked resources, associated task status | Tap milestone | N04 | `GET /v1/education/goals/{goal_id}` | full syllabus breakdown |
  | Re-plan Schedule Button | Primary action: "Re-plan Missed Tasks" (re-spaces unfinished work across remaining days) | Tap replan | S36B | `POST /v1/education/goals/{goal_id}/replan` | auto-rebalances without approval |
  | Ask STEER About Goal | "Ask STEER: Quiz me on today's topic" or "Explain Chapter concepts" | Open chat | S16 | `POST /v1/agent/run` | contextual agent session |
- Standard actions (tools-inside-tools):
  - Save / Save draft: **GAP** (goal saves immediately upon creation).
  - Share: `POST /v1/shares` (`kind="study_circle"`, share syllabus & study pack with classmates).
  - Send nearby: Share goal and syllabus package via local Wi-Fi / Bluetooth (`POST /v1/shares/import`).
  - Export / Print: `POST /v1/files/document` (PDF/Word from syllabus markdown; dedicated `POST /v1/files/export` kind is **GAP**).
  - Ask STEER about this: Open Chat S16 with goal context attached (`edu_goal_plan`, `edu_goal_progress`).
  - Remind me: Schedule daily study reminder watcher (`POST /v1/watchers`).
  - Pin to Home: **GAP** (pin goal progress tile to Home).
  - Duplicate: **GAP** (create new goal from existing syllabus template).
  - Delete: Cancel or abandon goal via `PATCH /v1/education/goals/{goal_id}` (`status="abandoned"`).
  - Undo: **GAP** (re-plan shows change log; previous plan snapshot is GAP).
- States: loading -> skeleton; no goals -> "+ Set your first learning goal"; falling behind -> warning banner with 1-tap "Re-plan now" CTA; completed -> congratulations card.
- Back: S34 or Tools tab (S63).
- Tools covered: `edu_goal_create`, `edu_goal_plan`, `edu_goal_progress`, `edu_goal_replan`, `edu_youtube_transcript`.

### S37 · Teacher Live Quiz (Classroom Host Console)
- Purpose: classroom engagement console broadcasting live interactive quizzes, advancing questions, and displaying real-time leaderboards.
- Who: teacher, workshop host.
- Entry: Tools tab (S63) Teaching section, S84, S69.
- Data: `POST /v1/shares`, `PATCH /v1/shares/{code}`, `GET /v1/shares/{code}/state`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Room Header | 6-Character Join PIN (e.g. #A7X9K2), Joined students count | Tap code | S38 | — | displays large on projector |
  | Active Question Card | Question text, answer options, countdown timer, live response counter | — | — | — | question state |
  | Host Controls | "Reveal Answers", "Next Question", "End Quiz Session" | Tap control | S37 | `PATCH /v1/shares/{code}` | advances class state |
  | Response Histogram | Real-time distribution of student choices across options | — | — | — | live bar chart |
  | Class Heat Map | Weak-topic heat map (% of class missing specific questions) | Tap review | N28 | `GET /v1/shares/{code}/state` | group analytics |
  | Final Leaderboard | Top student scores, average class accuracy %, Export results | Export | S83 | `POST /v1/education/gradebook` | sends to gradebook |
- States: waiting for students to join; question active; answers revealed; session terminated.
- Back: S69 (closing room requires confirmation -> D06).
- Tools covered: `edu_share_create`, `edu_share_state`, `edu_quiz_create`.

### S38 · Join Code (6-Character PIN & QR Entry)
- Purpose: student entry screen to input a 6-character classroom PIN or scan a QR code to join a live quiz or shared study circle.
- Who: student, participant.
- Entry: Home shortcut, S34, S68.
- Data: `POST /v1/shares/{code}/join`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Join PIN Field | 6 large character input boxes (auto-advancing) | Type PIN | N27 | `POST /v1/shares/{code}/join` | auto-submits on 6 chars |
  | QR Camera Scanner | "Scan Teacher's QR Code" | Open camera | O-SCAN | `POST /v1/shares/{code}/join` | instant camera join |
  | Nickname Field | Student display name (defaults to account first name) | Edit name | S38 | — | participant identity |
  | Join Action | Primary button: "Join Classroom" | Submit join | N27 | `POST /v1/shares/{code}/join` | transitions to quiz |
- States: invalid code -> "Classroom code not found" (G08); room closed -> D68; room joined -> N27.
- Back: previous screen.
- Tools covered: `edu_share_create`, `POST /v1/shares/{code}/join`.

### S39 · Share / QR (Educational Package Distribution)
- Purpose: generate and display shareable join codes, web links, and printable QR codes for educational decks, notes, and worksheets.
- Who: teacher, study group organizer.
- Entry: N26 "Share", S34 "Share Deck", S69.
- Data: `POST /v1/shares`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Share Code Display | Large 6-character code (e.g. #B4Y8M1) with Copy button | Tap copy | S39 | — | copies code to clipboard |
  | QR Code Graphic | High-contrast QR payload graphic formatted for projection | Tap expand | S39 | — | full-screen presentation |
  | Direct Web Link | Public web URL (`/s/{code}`) with native Share button | Tap share | O-SHARE | — | sends via chat/social |
  | Send Nearby | "Broadcast to Nearby Phones" (local Wi-Fi) | Broadcast | S39 | `mobile/src/nearby` | offline classroom share |
  | Permissions Rule | Open to all / Code required / Teacher approval required | Edit rule | S39 | `PATCH /v1/shares/{code}` | join access policy |
- States: share active; link copied toast.
- Back: previous editor.
- Tools covered: `edu_share_create`.

### S83 · Gradebook (Teacher Evaluation & Grade Release)
- Purpose: master evaluation register tracking student attendance, assignment scores, rubric feedback, and controlled two-step grade release.
- Who: teacher, educator.
- Entry: Tools tab (S63) Teaching section, S69.
- Data: `POST /v1/education/gradebook`, `POST /v1/files/export` kind=gradebook.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Class Selector | Course / Class dropdown (e.g. "Grade 10 Chemistry") | Switch class | S83 | `POST /v1/education/gradebook` | class roster filter |
  | Roster Table | Student name, Attendance status, Assignment scores, Average grade | Tap cell | O54 | `POST /v1/education/gradebook` | opens grade editor |
  | Falling Behind Alert | "3 students falling behind threshold (<60%)" badge | Filter alert | S83 | — | watcher alert filter |
  | Release Grades | Primary button: "Release Marked Grades to Students" | Confirm release | O-CONFIRM | `edu_grade_release` | requires approval |
  | Draft Parent Message | "Draft Progress Update to Parents" button | Open composer | S71 | `edu_parent_message_draft` | drafts progress update |
  | Export Spreadsheet | "Export Gradebook to Excel" | Export file | N10 | `POST /v1/files/export` | saves .xlsx to Documents |
- States: grades not yet released -> "Draft" label with an outline badge; release requires confirmation -> D20 / O-CONFIRM.
- Back: S69 or root tab.
- Tools covered: `edu_gradebook_record`, `edu_marking_draft`, `edu_grade_release`, `edu_parent_message_draft`.

### N25 · Learning Materials & Shared Resources
- Purpose: curriculum resource library aggregating flashcard decks, quizzes, worksheets, lecture notes, and textbook summaries.
- Who: student, teacher.
- Entry: S34, S68, S69.
- Data: `GET /v1/study/decks`, `GET /v1/study/quizzes`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Resource Filter | All / Decks / Quizzes / Worksheets / Lesson Plans | Filter grid | N25 | — | resource type chips |
  | Resource Card | Title, Subject, Author, Items count, Created date | Tap card | N26 | — | opens resource editor |
  | Quick Actions | Practice, Share, Export PDF, Make Quiz | Tap action | S35 / S39 / N10 | — | direct tool links |
  | Create Resource | "+ Create New Material" (select type) | Open creator | N26 | — | deck, quiz, or worksheet |
- States: empty -> prompt to create or import first learning material.
- Back: S34 or S69.
- Tools covered: `study_create_deck`, `edu_quiz_create`, `edu_worksheet`.

### N26 · Learning Material Detail / Editor
- Purpose: structured editor for modifying flashcard items, quiz questions, lesson plan activities, or worksheet content.
- Who: student, teacher.
- Entry: N25, S34, generated result.
- Data: `GET /v1/study/decks/{deck_id}`, `POST /v1/education/quizzes`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Title & Subject | Material title, Subject tag, Grade level, Save button | Edit & save | N26 | — | header metadata |
  | Items Editor List | Questions / Cards list (reorder handles, edit, delete, add item) | Edit item | O50 / O51 | — | item builder drawer |
  | Preview Mode | Toggle "Preview as Student" | Test preview | N27 | — | student preview |
  | Standard Actions | Save, Share (S39), Send nearby, Export PDF, Ask STEER | Tap action | O-TOOLACTIONS | `POST /v1/files/export` | standard tool set |
  | Related Tools Link | "Make Quiz from this Deck" / "Make Worksheet from this Quiz" | Cross-generate | N26 | `edu_quiz_export_worksheet` | converts format |
- States: unsaved changes -> D03; delete item -> D06.
- Back: N25 or S34.
- Tools covered: `study_add_card`, `edu_quiz_create`, `edu_quiz_export_worksheet`, `edu_share_create`.

### N27 · Take a Quiz / Answer Classroom Question
- Purpose: student assessment interface for completing quizzes with multiple choice, matching, short answer, and timer countdown.
- Who: student.
- Entry: S38 joined class, N26 student preview, Home assignment.
- Data: `GET /v1/education/quizzes/{quiz_id}`, `POST /v1/education/quizzes/{quiz_id}/mark`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Quiz Header | Quiz title, Progress (Question N of M), Remaining timer clock | — | — | — | active exam clock |
  | Question Canvas | Question prompt text, accompanying diagram or passage | — | — | — | prompt view |
  | Answer Options | Radio buttons (MCQ), Matching columns, or Short answer text box | Select answer | N27 | — | selection recorded |
  | Navigation Bar | "Previous", "Flag for Review", "Next Question" | Navigate | N27 | — | question carousel |
  | Submit Assessment | Primary button on final question: "Submit Answers" | Confirm submit | O-CONFIRM | `POST /v1/education/quizzes/{quiz_id}/mark` | auto-marks answers |
- States: time expired -> auto-submits answers (D69); leaving early -> D03 confirm quit.
- Back: quit confirmation dialog (D03).
- Tools covered: `edu_quiz_mark`, `edu_past_paper`.

### N28 · Quiz Results and Review
- Purpose: review scored assessment results, examine correct answers and explanations, and generate targeted revision decks.
- Who: student, teacher.
- Entry: N27 submit, S37 end quiz, S83 gradebook inspection.
- Data: `GET /v1/education/quizzes/{quiz_id}`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Score Card | Overall Score (e.g. 85%), Grade, Mastery level badge | — | — | — | score header |
  | Question Review List | Questions with student answer vs correct answer and explanation | Tap question | N28 | — | correct/incorrect indicators |
  | Weak Topics Detected | List of missed syllabus topics with "Create Study Deck" button | Create deck | S34 | `study_create_deck` | targeted practice |
  | Retake Quiz | "Practice Again" (if permitted by teacher) | Retake test | N27 | — | practice mode |
  | Send to Gradebook | "Record Grade in Gradebook" (teacher view only) | Save grade | S83 | `POST /v1/education/gradebook` | teacher evaluation |
- States: released results only; unreleased results -> "Answers hidden by teacher".
- Back: S34 or S83.
- Tools covered: `edu_quiz_mark`, `study_create_deck`, `edu_gradebook_record`.

### N29 · Assignment / Worksheet Preview & Output
- Purpose: review differentiated worksheets (Foundation, Core, Extension) and structured assignment briefs before printing or sharing.
- Who: teacher, student.
- Entry: S69 "Worksheets", S68 "Assignments".
- Data: `POST /v1/education/quizzes/{quiz_id}/worksheet`, `POST /v1/files/export` kind=worksheet.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Preview Canvas | Formatted printable worksheet document with student header | Scroll preview | N29 | — | printable preview |
  | Differentiation Tabs | Foundation Tier / Core Tier / Extension Tier tabs | Switch tier | N29 | — | switches difficulty |
  | Answer Key Toggle | Toggle "Include Detachable Answer Key" | Toggle | N29 | — | includes solutions |
  | Export PDF | Primary action: "Download Printable PDF" | Export file | N10 | `POST /v1/files/export` | saves to Documents |
  | Share with Class | "Distribute to Students via Join Code / Nearby" | Open share | S39 | `edu_share_create` | classroom share |
- States: rendering preview; export complete -> toast with link to N11.
- Back: S69 or S68.
- Tools covered: `edu_worksheet`, `edu_quiz_export_worksheet`, `edu_assignment_plan`.

### S68 · Student Helpers (Coaching, Socratic Tutor, STEM Solver)
- Purpose: educational AI assistant providing Socratic homework coaching, step-by-step STEM problem solving, and textbook tutoring.
- Who: student, parent.
- Entry: Tools tab (S63) Study section, Home shortcut.
- Data: agent runtime interaction tools.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Helper Grid | Homework Coach, Essay Coach, STEM Solver, Textbook Tutor, Language | Tap helper | S68 | — | switches helper |
  | Academic Level | Level Selector (Primary, Middle, High School, University) | Select level | S68 | — | adjusts difficulty |
  | Parent Mode Toggle | "Parent Coaching View" (adds guidance notes for parents) | Toggle | S68 | — | `parent_view=true` |
  | Problem Input Bar | Text problem input + Camera scan for textbook equations | Enter problem | O-SCAN | — | OCR equation scanner |
  | Step-by-Step Canvas | Socratic guided steps (prompts student to think through each stage) | Tap hint | S68 | `edu_homework_helper` | ethical guidance |
  | Make Flashcards | "Save Key Formulas to Study Deck" | Create cards | S34 | `study_add_card` | study deck export |
- States: Socratic guidance mode; no direct answers given for homework.
- Back: root tab.
- Tools covered: `edu_homework_helper`, `edu_essay_coach`, `edu_stem_solve`, `edu_textbook_tutor`, `edu_language`.

### S69 · Teacher Helpers (Lesson Plans, Rubrics, Worksheets, Assignments)
- Purpose: instructional design toolkit for teachers to create timed lesson plans, rubrics, differentiated worksheets, and draft report cards.
- Who: teacher, educator.
- Entry: Tools tab (S63) Teaching section, Tools tab (S63).
- Data: agent runtime generation tools.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Instructional Toolkit | Lesson Planner, Differentiated Worksheets, Rubric Builder, Assignment Back-Planner | Tap tool | N26 / N29 | — | launches generator |
  | Period Duration | Lesson Duration Selector (45m, 60m, 90m period) | Select time | S69 | — | configures activity slots |
  | Objective Input | Subject, Grade, Curriculum Learning Objectives | Enter prompt | S69 | — | input requirements |
  | Generate Plan | Primary button: "Generate Lesson Plan & Timed Activities" | Generate | N26 | `edu_lesson_plan` | structured lesson plan |
  | Rubric Matrix | Evaluation criteria scoring levels (1-4) | Edit rubric | O54 | `edu_marking_draft` | grading matrix |
  | Export Word/PDF | "Export Lesson Plan Document" | Export file | N10 | `POST /v1/files/export` | formatted export |
- States: plan generating; review plan before exporting.
- Back: root tab.
- Tools covered: `edu_lesson_plan`, `edu_worksheet`, `edu_marking_draft`, `edu_assignment_plan`.

---------------------------------------------------------------------------------------------------------------------
## D. Planning and Personal Organization (Tools Slot 2 or Home S11)

### S42 · Calendar
- Purpose: multi-view schedule showing events, timetabled lesson slots, leave-by travel routes, and free time blocks.
- Who: everyone.
- Entry: Home Next up, Tools tab (S63).
- Data: `GET /v1/calendar/events`, `GET /v1/calendar/conflicts`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | View Toggle | Day / Week / Month view toggle | Switch view | S42 | `GET /v1/calendar/events` | calendar view |
  | Add Event Action | "+ New Event" | Open event sheet | S15 | — | event creator |
  | Time Grid Canvas | Hourly schedule blocks showing events, study slots, and travel times | Tap event | S15 | `GET /v1/calendar/events/{id}` | event inspect |
  | Leave-By Alert | "Leave by 14:15 for Meeting (25m drive via Route 1)" badge | Open route | S45 | `POST /v1/calendar/leave-now/check` | travel integration |
  | Free Time Finder | "Find Next 2-Hour Focus Slot" | Find slot | S42 | `GET /v1/calendar/free` | automated scheduling |
- States: loading -> skeleton; schedule conflict detected -> clash alert badge.
- Back: Home or root tab.
- Tools covered: `calendar_list`, `edu_timetable_slot`, `time_difference`.

### S15 · Event Detail / Editor
- Purpose: view, create, or modify a calendar event, attendees, location, reminder alarms, and travel directions.
- Who: everyone.
- Entry: S42 event tap, Home Next up.
- Data: `GET/POST /v1/calendar/events`, `PATCH/DELETE /v1/calendar/events/{id}`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Title & Dates | Event Title, Start date/time, End date/time, All-day toggle | Edit fields | S15 | — | date/time pickers |
  | Location & Route | Location address + "Check Travel Route & Traffic" | Calculate travel | S15 | `GET /v1/travel/route` | travel time check |
  | Attendees | Contacts linked to event with invitation status | Add attendee | S46 | — | contacts picker |
  | Reminder Alarm | Notification alarm (10m before, 1h before, custom watcher) | Set watcher | S15 | `POST /v1/watchers` | reminder watcher |
  | Save / Delete | "Save Event" primary button · "Delete Event" link | Save / Delete | S42 | `PATCH/DELETE .../{id}` | delete -> D06 |
- States: unsaved changes -> D03; event conflict -> prompt to allow conflict or reschedule.
- Back: S42.
- Tools covered: `calendar_list`, `POST /v1/watchers`.

### S44 · Habits (Tracker, Streaks, Check-in)
- Purpose: daily habit tracking with streak counters, completion calendars, and daily check-in reminders.
- Who: everyone.
- Entry: Home, Tools tab (S63).
- Data: `GET /v1/habits`, `POST /v1/habits/checkin`, `GET /v1/habits/stats`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Habit Cards List | Habit name, target frequency (daily), streak days count with label | Tap habit | O56 | `GET /v1/habits/stats` | opens habit log |
  | Check-in Button | Quick "Check In Today" button on each habit card | Log check-in | S44 | `POST /v1/habits/checkin` | increments streak |
  | Add Habit Action | "+ Create Habit" | Open habit creator | O56 | `POST /v1/habits` | sets title & reminder |
  | Streak Calendar | Month calendar heat map of completed check-in days | — | — | — | completion history |
- States: all habits completed today -> congratulations badge.
- Back: root tab.
- Tools covered: `POST /v1/habits/checkin`, `GET /v1/habits`.

### S45 · Trips (Travel Itinerary, Packing, Leave-by Routes)
- Purpose: travel planning engine organizing day-by-day itineraries, AI packing lists, and departure leave-by alarms.
- Who: everyone.
- Entry: Tools tab (S63), Home Next up.
- Data: `GET/POST /v1/travel/trips`, `POST /v1/travel/trips/{trip_id}/packing/generate`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Active Trip Card | Destination, Departure date, Countdown days badge | Tap trip | S45 | `GET /v1/travel/trips/{id}` | trip details |
  | Packing List Tab | Categorized checklist (Clothes, Toiletries, Electronics, Docs) | Tick item | S45 | `PATCH /v1/travel/packing/{item_id}` | packing check |
  | Generate Packing | "Generate AI Packing List for Destination Weather" | Generate list | S45 | `POST /v1/travel/trips/{trip_id}/packing/generate` | weather-based packing |
  | Day Itinerary | Scheduled daily activities and travel connections | Add activity | S45 | `POST /v1/travel/trips/{trip_id}/itinerary` | itinerary builder |
- States: empty -> prompt to plan first trip.
- Back: root tab.
- Tools covered: `POST /v1/travel/trips`, `POST /v1/travel/trips/{trip_id}/packing/generate`.



### S47 · Opportunities
- Purpose: discover, monitor, and track matching business tenders, research grants, freelance gigs, and job postings.
- Who: business owners, researchers, job seekers.
- Entry: Home "Opportunities" shortcut, S11, Tools tab (S63).
- Data: `GET /v1/opportunities`, `POST /v1/opportunities/check`, `GET /v1/opportunities/watches`, `PATCH /v1/opportunities/watches/{watch_id}`, `POST /v1/opportunities/{opp_id}/status`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Opportunity Filters | Status filter tabs: New / Saved / Applied / Dismissed / All | Filter list | S47 | `GET /v1/opportunities?status=` | live status filter |
  | Check Now Action | "Check Opportunity Watches Now" button | Run check | S47 | `POST /v1/opportunities/check` | evaluates watches |
  | Manage Watches | "Opportunity Watches" header + "+ Add RSS/Web Watch" | Open watcher | N06 | `POST /v1/opportunities/watches` | feeds & keywords |
  | Opportunity Card | Title, Organization, Source link, Match score, Deadline, Status chip | Tap card | S47 | — | expands opportunity |
  | Mark Saved / Applied | "Save", "Mark as Applied", "Dismiss" action chips | Update status | S47 | `POST /v1/opportunities/{opp_id}/status` | updates status |
  | Open Original Link | External link icon (tender portal or job board) | Open URL | External | — | opens browser |
  | Draft Proposal | "Draft Proposal / Cover Letter via STEER" | Open composer | S71 | `POST /v1/agent/run` | launches drafting run |
- States: loading -> skeleton; empty -> "No matching opportunities found; add an RSS feed or keyword watch"; watch checking -> progress spinner.
- Back: Home or root tab.
- Tools covered: `opportunities_list`, `opportunities_check`, `opportunities_mark`, `opportunities_watch_add`, `opportunities_watch_list`.

### N04 · Tasks and Lists
- Canonical owner for N04, N05 and N06. File `10` links here; `40-TOOL-ACTIONS-A.md` describes actions only.
- Purpose: personal task list management with view filters (Today, Upcoming, Done), priority flags, and offline sync.
- Who: everyone.
- Entry: Home "Tasks", Tools tab (S63), agent result.
- Data: `GET /v1/tasks`, `POST /v1/tasks`, offline sync table `tasks`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Filter Tabs | Today / Upcoming / No Date / Completed | Switch filter | N04 | `GET /v1/tasks` | task filter |
  | Quick Add Bar | Quick task title input + Due time picker | Add task | O-TASK → N04 | `POST /v1/tasks` | quick create |
  | Task Item Row | Checkbox, Title, Due time badge, Priority flag, "From STEER" tag | Tap checkbox | N04 | `POST /v1/tasks/{id}/complete` | instant complete (undo 4s) |
  | Task Detail Tap | Tap task text | Open detail | N05 | — | opens full editor |
- States: empty filter -> "No tasks due today"; agent-created rows show `source=agent`; pending-sync glyph and conflicts route to N16; offline edits sync via `POST /v1/sync/push`.
- Back: Home or root tab.
- Tools covered: `tasks_list`, `tasks_add`, `tasks_complete`.

### N05 · Task / List Item Detail
- Purpose: inspect and edit task notes, due date-time, priority level, subtasks, and reminder watchers.
- Who: everyone.
- Entry: N04 task tap, Home Next up.
- Data: `GET /v1/tasks` (single item read from tasks cache; single-item GET route is **GAP**), `POST /v1/tasks/{id}/complete`, sync table `tasks`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Task Title | Full task title input | Edit title | N05 | — | auto-saves |
  | Notes Field | Extended markdown notes, reference links | Edit notes | N05 | — | auto-saves |
  | Due Date & Time | Date picker + Time picker | Set due | N05 | — | due time |
  | Priority Level | Low / Medium / High / Urgent selector | Select priority | N05 | — | priority flag |
  | Add Reminder | "Set Reminder Alarm" | Add watcher | N05 | `POST /v1/watchers` | reminder watcher |
  | Mark Complete | Primary action: "Mark Task as Done" | Complete | N04 | `POST /v1/tasks/{id}/complete` | completes task |
  | Delete Task | "Delete Task" link | Delete task | N04 | — | delete via sync (undo 4s) |
- States: unsaved changes -> auto-saves on leave.
- Back: N04. The actions menu offers Share, Pin to Today (**GAP**), Duplicate (**GAP**) and Delete via sync; Ask STEER about this opens S16 with the task as context.
- Tools covered: `tasks_add`, `tasks_complete`, `POST /v1/watchers`.

### N06 · Reminders and Watches
- Purpose: notification watch-list monitoring condition triggers, scheduled recurring reminders, and opportunity watches.
- Who: everyone.
- Entry: Home, Tools tab (S63).
- Data: `GET /v1/watchers`, `POST /v1/watchers`, `POST /v1/watchers/{id}/snooze`, `POST /v1/watchers/{id}/resolve`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Active Watches List | Watch title, Trigger condition (time/event/stock), Next check time | Tap watch | N06 | — | expands watch detail |
  | Resolve Action | "Mark Done / Resolve" | Resolve watch | N06 | `POST /v1/watchers/{id}/resolve` | stops watching |
  | Snooze Action | "Snooze 1 Hour / Tomorrow Morning" | Snooze | N06 | `POST /v1/watchers/{id}/snooze` | defers alert |
  | Create Reminder | "+ Create Reminder" | Open sheet | N06 | `POST /v1/watchers` | sets condition |
- States: empty -> "No active watches or alarms".
- Back: origin screen.
- Tools covered: `POST /v1/watchers`, `opportunities_watch_list`.

---------------------------------------------------------------------------------------------------------------------
## E. Documents, Creation & Web Tools (Tools Slot 2)

### N10 · Document and File Library
- Purpose: unified library managing stored documents, uploaded PDFs, scanned OCR transcripts, and web downloads.
- Who: everyone.
- Entry: Tools tab (S63) Create section, Chat attachment.
- Data: `GET /v1/documents`, `GET /v1/files`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Search & Filter | Search input + Type filters (PDF, Notes, Invoices, Worksheets, Web) | Filter library | N10 | `GET /v1/documents` | search by title/tag |
  | Upload File Action | "+ Upload File / Import Document" | Open picker | N10 | `POST /v1/documents` | file system picker |
  | Document Card | File icon, Title, Size, Date, Licence attribution badge | Tap file | N11 | `GET /v1/documents/{document_id}` | opens detail preview |
  | Quick Actions Menu | Preview, Share (O-SHARE), Send Nearby, Delete (D06) | Tap action | O-TOOLACTIONS | `DELETE /v1/documents/{document_id}` | standard actions |
- States: loading -> skeleton; empty -> prompt to upload or create first document.
- Back: root tab.
- Tools covered: `web_downloads_list`, `DELETE /v1/documents/{document_id}`.

### N11 · Document / File Detail and Preview
- Purpose: document preview canvas with text extraction, AI summarization, study deck generation, and export options.
- Who: everyone.
- Entry: N10 file tap, Chat attachment tap.
- Data: `GET /v1/documents/{document_id}`, `DELETE /v1/documents/{document_id}`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Header & Metadata | Title, File type, File size, Licence attribution note | Edit title | O58 | `GET /v1/documents/{document_id}` (rename/edit metadata is **GAP**) | metadata editor |
  | Document Canvas | Formatted preview canvas (PDF viewer, text renderer, spreadsheet grid) | Scroll / view | N11 | — | native preview (*phone*) |
  | AI Summarize | "Summarize Key Takeaways" button | Generate summary | S16 | `POST /v1/agent/run` | opens Chat with doc context |
  | Make Study Deck | "Convert into Flashcards / Quiz" button | Generate cards | S34 | `edu_lecture_capture` | creates study deck |
  | Share & Export | Share link, Send Nearby, Export Word/PDF | Open share | O-SHARE | `POST /v1/files/export` | export format |
  | Delete Document | "Delete File from Library" | Confirm delete | O-CONFIRM | `DELETE /v1/documents/{document_id}` | requires approval |
- States: loading file -> progress bar; unsupported format -> "Open in External App" (*phone*).
- Back: N10.
- Tools covered: `edu_lecture_capture`, `DELETE /v1/documents/{document_id}`.

### S74 · Files & Spreadsheets
- Purpose: file utility for converting web tables to spreadsheets, generating document exports, and managing downloaded files.
- Who: everyone.
- Entry: S63 All tools, S75 web tables.
- Data: `POST /v1/files/export`, `POST /v1/files/spreadsheet`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Convert Table | "Convert Web Table to Excel Spreadsheet" | Open converter | O59 | `POST /v1/search/page/tables/spreadsheet` | table scraper |
  | Document Export | Export template document to Word / PDF | Open exporter | N10 | `POST /v1/files/export` | document generator |
  | Storage Usage | Total storage used / available quota | — | — | — | storage stats |
- States: processing conversion -> spinner.
- Back: previous screen.
- Tools covered: `POST /v1/files/spreadsheet`, `POST /v1/files/export`.

### S40 · Templates and Invoices
- Purpose: business invoice generator and document template manager managing business profiles, line items, and payment details.
- Who: freelancers, small business owners.
- Entry: Tools tab (S63), Home shortcut.
- Data: `GET/PUT /v1/templates/profile`, `POST /v1/templates/{template}/fill`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Business Profile | Company name, Logo, Tax ID, Bank payment details, Save | Edit profile | S40 | `PUT /v1/templates/profile` | invoice branding |
  | New Invoice Action | "+ Create Professional Invoice" | Open invoice form | S40 | `POST /v1/templates/{template}/fill` | template=invoice |
  | Invoices Ledger | Invoice #, Client name, Issue date, Due date, Amount, Status (Paid/Pending) | Tap invoice | S40 | — | expands invoice |
  | Send Invoice | "Send Invoice to Client via Email / WhatsApp" | Open composer | S71 | `POST /v1/messages/draft` | shares invoice PDF |
  | Export PDF | "Download Printable PDF Invoice" | Export file | N10 | `POST /v1/templates/{template}/fill` | saves to Documents |
- States: profile missing -> prompt to set up business profile first.
- Back: root tab.
- Tools covered: `calc_quotation`, `POST /v1/templates/{template}/fill`.

### S41 · Content Studio
- Purpose: social content planner for drafting posts, generating caption variations in brand voice, and scheduling publications.
- Who: creators, marketers, shop owners.
- Entry: Tools tab (S63) Create section, Tools tab (S63).
- Data: `GET /v1/content/items`, `POST /v1/content/draft`, `GET/PUT /v1/content/voice`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Brand Voice Card | Current writing voice preset (Professional, Friendly, Bold) | Edit voice | S41 | `PUT /v1/content/voice` | writing style config |
  | Content Calendar | Calendar grid showing Idea, Draft, Scheduled, and Published posts | Tap post | S41 | `GET /v1/content/items` | post editor |
  | Repurpose Content | "Repurpose Article into 5 Social Posts" | Run agent | S16 | `POST /v1/agent/run` | content multiplier |
  | Publish Post | "Publish to Connected Channel" (requires confirmation) | Submit post | O-CONFIRM | `POST /v1/content/publish` | consequential publish |
- States: draft editing; publication requires confirm -> O-CONFIRM.
- Back: root tab.
- Tools covered: `shop_product_post_draft`, `POST /v1/content/publish`.



### S70 · Content Helpers
- Purpose: creator AI assistance toolkit for generating headlines, captions, hashtags, and repurposing long-form content.
- Who: content creators, shop owners, marketers.
- Entry: S41 Content studio, All tools (S63).
- Data: `GET /v1/content/limits`, `GET /v1/content/voice`, `POST /v1/content/draft`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Toolkit Selector | Headline Generator, Caption Writer, Hashtag Builder, Thread Repurposer | Switch tool | S70 | — | tool modes |
  | Input Material | Text prompt, article link, or product selector from Shop catalog | Enter / select | S70 | — | source context |
  | Brand Voice Chip | Active writing voice (e.g. "Direct, friendly, concise") | Change voice | S41 | `GET /v1/content/voice` | writing voice link |
  | Generate Draft | Primary action: "Generate Content Variations" | Run generator | S70 | `POST /v1/content/draft` | generates 3 options |
  | Variation Cards | 3 generated draft variations with character counts | Tap variation | S41 | — | selects preferred option |
  | Schedule Post | "Send to Content Studio Calendar" | Add to calendar | S41 | `PATCH /v1/content/items/{item_id}` | sets schedule date |
- States: generating -> progress spinner; limits reached -> D16 notice.
- Back: S41 or S63.
- Tools covered: `POST /v1/content/draft`, `GET /v1/content/voice`, `GET /v1/content/limits`.

### S101 · Code studio (added 18 Nov, user request)
- Purpose: games, learning tools and small apps that STEER (or the person) builds in **HTML, CSS and JavaScript only**.
- Who: everyone; most used by students, teachers and curious people. Entry: Today › All tools › Make › Code studio,
  `/code` in STEER chat, "build me a game…" in chat (STEER uses webcode_create), a teacher's lesson (O-NEXT "Make an
  interactive exercise").
- Data: `GET /v1/webcode/projects`, `POST /v1/webcode/projects`, `DELETE /v1/webcode/projects/{id}`.
  | Element | Shows | Action | Goes to | Route | Notes |
  |---|---|---|---|---|---|
  | Header | "Code studio" + Ask STEER | open | S16 with `/code ` typed | `POST /v1/agent/command` | — |
  | Build with STEER (primary) | "What should STEER build?" field + 3 idea chips (a game · a quiz for my class · a calculator) | type, send | S16 run; STEER's tool-call trail shows webcode_create | `POST /v1/agent/command` (`/code …`) | uses AI; no key → O-KEY |
  | Project cards | title, kind tag (Game · Learning · Tool · App), version, made by STEER/you, updated time | tap | S102 | `GET /v1/webcode/projects` | empty state: "Nothing built yet" + the 3 idea chips |
  | Start from scratch | secondary | tap | S102 (new, with a blank index.html) | `POST /v1/webcode/projects` | — |
  | Card › More | Duplicate · Export · Delete | tap | O-CONFIRM for Delete | `DELETE /v1/webcode/projects/{id}` | Delete by STEER needs approval (S19) |
- States: loading skeleton; offline: saved projects still open (bundle cached on the phone), building needs internet.
- Back: Today. Tools: webcode_list, webcode_create, webcode_delete.

### S102 · Code project (play and edit)
- Purpose: run the project and change it. Data: `GET /v1/webcode/projects/{id}`, `GET .../bundle`, `PATCH .../{id}`,
  `POST .../undo`, `GET .../export`.
  | Element | Shows | Action | Goes to | Route | Notes |
  |---|---|---|---|---|---|
  | Play area | the project running in a **sealed sandbox** (no internet, no account access, no storage) | play, tap, type | — | `GET /v1/webcode/projects/{id}/bundle` → sandboxed WebView | full-screen toggle; rotates for landscape games |
  | Ask STEER to change it (primary) | field: "Make the ball faster", "Add a timer" | send | S16; trail shows webcode_get → webcode_update | `POST /v1/agent/run/stream` | reloads the play area at the new version |
  | Files tab | index.html · style.css · script.js… with a simple code editor (monospace, line numbers) | edit, Save | S102 | `PATCH /v1/webcode/projects/{id}` | only .html/.css/.js; checks run on save; a failed check shows the plain reason and keeps the edit |
  | Version + Undo | "Version 4 · Undo" | tap | S102 (previous version) | `POST /v1/webcode/projects/{id}/undo` | last 5 versions |
  | Standard actions | Save · Share (Export .html) · Send nearby · Pin · More (Duplicate, Delete) | tap | per 40-TOOL-ACTIONS-STANDARD | `GET .../export` | exported file opens in any browser |
- States: a project with an error shows it inside the play area plus "Ask STEER to fix it"; offline: plays from the
  cached bundle, editing waits for internet.
- Back: S101. Tools: webcode_get, webcode_update, webcode_check.

### S73 · Create an Image
- Purpose: AI visual asset generator creating illustrations, diagrams, and promotional marketing cards from text prompts.
- Who: creators, shop owners, educators.
- Entry: S41 Content studio, S69 Teacher helpers, All tools (S63).
- Data: `GET /v1/images/options`, `POST /v1/images/generate`, `GET /v1/images`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Prompt Input Canvas | Visual description text box + "Inspire me" example prompts | Enter prompt | S73 | — | prompt input |
  | Model & Style Selector | Model choices, Style presets (Diagram, Photo, Vector, Watercolor) | Select style | S73 | `GET /v1/images/options` | provider options |
  | Aspect Ratio Selector | Square (1:1), Landscape (16:9), Portrait (9:16), Banner (3:1) | Select ratio | S73 | — | dimension ratio |
  | Generate Image | Primary action: "Generate Visual Asset" | Run generation | S73 | `POST /v1/images/generate` | creates image file |
  | Preview & Variations | High-resolution generated image preview + "Regenerate variation" | Tap image | N11 | — | opens preview |
  | Save to Documents | "Save Image to Documents Library" | Save file | N10 | `POST /v1/documents` | permanent storage |
  | Attach to Post / Lesson | "Use in Social Post" / "Use in Worksheet" | Attach | S41 / N29 | — | cross-tool link |
  | Recent Gallery | Grid of previously generated images with prompt tags | Tap past image | N11 | `GET /v1/images` | image history |
- States: generating -> progress animation; generation error -> D16; offline -> G06.
- Back: S41 or origin screen.
- Tools covered: `GET /v1/images/options`, `POST /v1/images/generate`, `GET /v1/images`.

### S75 · Web Saves & Search
- Purpose: web research hub for executing queries, stripping article boilerplate in web reader, and downloading web files.
- Who: everyone.
- Entry: Home Ask bar, Tools tab (S63).
- Data: `GET /v1/search`, `GET /v1/search/read`, `POST /v1/search/download`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Search Bar | Web search query input + Deep Research toggle | Execute search | S75 | `GET /v1/search?q=` | live web search |
  | Tavily Key Status | API Key status badge (Connected / Missing key) | Configure key | S28 | `PUT /v1/search/keys/tavily` | search provider key |
  | Search Results | Title, verified URL link, snippet text, "Read Article" button | Tap read | S75 | `GET /v1/search/read?url=` | opens web reader |
  | Clean Reader View | Boilerplate-free markdown article text canvas | Scroll text | S75 | — | distraction-free read |
  | Save to Documents | "Save Cleaned Article to Documents" | Save document | N10 | `POST /v1/documents` | permanent library save |
  | Download Page Files | "Scan Page for Downloadable PDFs / Syllabuses" | Scan files | S75 | `GET /v1/search/page/files` | discovers downloads |
- States: search loading -> spinner; missing Tavily key -> O-KEY prompt; offline -> G06.
- Back: origin screen.
- Tools covered: `web_search`, `web_research`, `web_read`, `web_download`, `web_page_files`, `web_page_tables`.

---------------------------------------------------------------------------------------------------------------------
## F. General Tools Hub and Look-ups (Tools Slot 2 - S63)

### S63 · All Tools Hub
- Purpose: complete searchable catalogue of every direct tool in STEER, enabling manual tool execution without AI orchestration.
- Who: everyone.
- Entry: Home "All tools" shortcut, Settings tab (S27), Tools tab (S63).
- Data: `GET /v1/tools`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Tools Search Bar | Search tools by name, everyday verb, or category | Filter grid | S63 | `GET /v1/tools` | real-time search |
  | Pinned Tools Row | User-pinned favorite tools (up to 4) with Edit button | Launch tool | that tool | — | local preference |
  | Everyday Verb Clusters | Sell, Calculate, Study, Plan, Research, Write, Care categories | Expand cluster | S63 | — | organized sections |
  | Direct Tool Card | Tool title, engine badge, description, "Direct Run" button | Run tool | S63 | `POST /v1/tools/{name}/run` | direct execution |
  | Direct Run Dialog | Form inputs generated from tool JSON schema + Run button | Submit arguments | S63 | `POST /v1/tools/{name}/run` | requires confirm=true if consequential |
- States: loading -> skeleton; filtered search empty -> "No matching tools found".
- Back: root tab.
- Tools covered: `GET /v1/tools`, `POST /v1/tools/{name}/run` (all 278 tools).

### S64 · Look-ups
- Purpose: quick reference tool for customer-safe product price/stock checks, store hours, and academic citation generation.
- Who: everyone.
- Entry: All tools (S63), S23.
- Data: `GET /v1/shop/support/availability`, `GET /v1/shop/support/hours`, `POST /v1/education/citations`.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | Product Price Check | Barcode scanner / Product name search input | Check price | S64 | `GET /v1/shop/support/availability` | retail price only (cost masked) |
  | Availability Result | Retail price, Stock status (In Stock / Out of Stock) | Copy text | S64 | — | customer-safe snippet |
  | Store Operating Hours | Today's operating schedule, Open/Closed badge, Telephone | Tap call | S64 | `GET /v1/shop/support/hours` | store reference |
  | Citation Look-up | DOI / Title search bar + Citation style picker (APA, MLA, Harvard) | Format citation | S64 | `POST /v1/education/citations` | academic citation |
- States: item not found -> G08; read-only operations.
- Back: previous screen.
- Tools covered: `shop_support_availability_lookup`, `shop_support_hours_get`, `edu_research_citations`.

### S67 · Time Tools
- Purpose: world clock timezone coordination, business day calendar arithmetic, project deadline countdown, and focus session timer.
- Who: everyone.
- Entry: All tools (S63), Calendar (S42).
- Data: `timeutil` deterministic tool routes.
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes |
  |---|---|---|---|---|---|
  | World Clock Row | Current time in saved international cities (Nairobi, London, NYC, Tokyo) | Add city | S67 | `time_now` | IANA timezone conversion |
  | 24h Meeting Slider | Interactive drag slider aligning business hours across timezones | Drag hour | S67 | `time_convert` | meeting coordinator |
  | Business Days Math | Calculate working days between dates / Target date N days away | Calculate | S67 | `working_days_between` | excludes weekends/holidays |
  | Deadline Countdown | Ticking countdown clock (Days, Hours, Minutes, Seconds) to target | Set target | S67 | `countdown_to` | target milestone timer |
  | Pomodoro / Stopwatch | Focus session timer (25m / 5m) + Split lap stopwatch | Start / Stop | S67 | — | study focus runner |
- States: timer running -> status bar indicator.
- Back: previous screen.
- Tools covered: `time_now`, `time_convert`, `time_difference`, `time_add`, `weekday_of`, `working_days_between`, `add_working_days`, `countdown_to`, `plan_backwards`.
