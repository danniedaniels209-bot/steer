# Shop: 15 destinations

Includes the Shop tab root plus the canonical 14 nested pages. Inherit [shared behavior](INTERACTION-CONTRACT.md) and [overlays](OVERLAYS-AND-DECISIONS.md). Source: `engine/src/steer/shop/api.py`, `service.py`, `operations.py`, `inventory.py` and tools. Scope is the actual authenticated user's shop data; no invented multi-branch selector or staff capability model.

Amounts show the shop currency and decimal semantics. Recording cash, transfer or refund records business events; it does not initiate a bank transfer. Inspect server state after uncertain writes. Keep a stable operation ID for sale retries where the source supports it; other mutations must not be treated as idempotent merely because sales have that field.

## S23 — Shop home

Entry tab. Shop name and day summary: sales, received cash, credit owed, low stock and relevant alerts. **New sale → S24; Stock → S25; Debtors → S26; More → S84; Recent sale → N31; Held carts → S88; Orders → S89; Reports → S90; Ask STEER → S16** with shop context. **Set up shop → N32** is optional when profile incomplete; no compulsory business legal registration. A total links to its filtered underlying list only if the filter is supported. Show real empty states and timestamp, not invented revenue. Why: frequent selling stays within one or two deliberate actions.

## S24 — New sale

Entry Shop/agent proposed manual sale. Product search/barcode input; matched SKU/variant/unit/pack; cart rows with quantity, price and remove; customer picker/create O23; discount/promotion, cashier/notes where needed; total and paid/balance summary. **Add product** selects the exact item; **Quantity +/−/Edit; Remove** update local cart; **Payment → O23; Hold cart → O23; Review sale → O01; Record sale** uses create sale then **N31**. **Cancel → O07** if changed. Insufficient stock/credit/promotion conflict returns to editable cart and rechecks current totals. Do not silently allow negative stock. Text-to-sale output is a reviewed cart, not an immediate charge. Why: matching errors and unpaid balances are visible before stock changes.

## S25 — Stock

Entry Shop/low-stock alert. Search, supported category/low-stock filters, product rows with unit, quantity, price and stock status. **Add product → N30; Row → N30; Scan/lookup barcode** runs product lookup (manual entry remains available); **Stock adjustment → O22; Batches → S85; Stocktake → S86; Import/export → O25; Reorder → N33**. Native scanning is conditional on a real capture binding. Counts refresh after a successful adjustment, not optimistic fabricated stock. Why: shelf quantity, batches and receiving stay connected to the same product.

## S26 — Debtors/customers

Entry Shop/credit alert. Customer list with outstanding balance, due context and customer history detail on this page. **Add/Edit customer → O23; Customer row** shows sales/payments; **Record payment → O23 → O01** posts credit payment; **Draft reminder** calls shop draft then **S71**; **Sale row → N31**. Show credit limit and remaining balance before recording credit. No Pay customer/collect bank debit controls. A reminder never auto-sends from tapping a customer. Why: records, communication and real money movement remain distinguishable.

## S84 — Shop tools

Entry Shop More. Grouped links **Batches → S85; Stocktake → S86; Returns → S87; Held carts → S88; Catalogue/orders → S89; Reports → S90; Configuration/promotions/shifts → N32; Suppliers/orders → N33; Expenses → O18 shop variant; Import/export → O25**. No duplicated stock/customer destination. Each entry has one short description rather than an unexplained icon grid. Why: advanced work remains discoverable without slowing the sale flow.

## S85 — Batches and expiry

Entry stock/product/More. Product filter; batch code, quantity, expiry and stock movement context. **Stock in batch → O22** fields product/quantity/code/expiry/cost/notes; **Product → N30; Expiry reminder → O03** with proposed target; **Movement history** expands supported list. Display FEFO and expired-stock handling as returned by the engine; do not promise users can freely assign sale batches if source uses automatic allocation. No invented batch delete/edit endpoint. Why: expiry-aware inventory is different from changing an overall quantity.

## S86 — Stocktake

Entry stock/More. Product rows with recorded quantity, counted quantity and calculated difference; notes and reviewed total adjustments. **Add product; Enter count; Remove from count** update local draft; **Review adjustments → O01; Record stocktake** calls stocktake action and refreshes stock; **Previous stocktake** expands returned history; **Product → N30**. If stock changes while counting, flag the need to reconcile against current state. Back offers O07; offline is a draft only until a supported submission exists. Why: 'Save count' must clearly communicate that it changes inventory.

## S87 — Returns and refunds

Entry receipt/More. Sale lookup, original items, prior returns, remaining returnable quantity, reason, refund method, restock choice and optional exchange items. **Find sale → N31/context; Select items; Edit quantities; Review return → O01; Record return** calls sale refund and shows actual returned receipt/result. **Exchange** explicitly includes new item stock/cash difference; **Return history** reads returns. Bound quantity to unreturned quantities; failed validation returns to draft. A bookkeeping refund is not proof money reached a bank. Source refund route and operations. Why: a partial return cannot accidentally refund the entire sale twice.

## S88 — Held carts

Entry Shop/More. Rows show hold code, customer, items, deposit, balance and state. **Open cart** expands review on this page; **Choose payment/additional paid → O23; Complete sale → O01** calls `carts/{id}/resume`, then **N31**. This endpoint **converts the held cart into a sale**; the button must not merely say 'Resume' or silently invoke it to open an editor. **Cancel held cart → O01** calls cancel and explains deposit treatment from the actual response. Returning to editable S24 without finalizing requires a deliberate copy/import presentation and supported semantics, not this mutation. Why: opening a parked cart must not surprise users by changing stock and revenue.

## S89 — Catalogue and orders

Entry Shop/More/published-listing result. Catalogue/Orders views. **Select products; Preview listing; Publish catalogue → O01** calls listings publish with product scope/order-intake options; **Copy/share published link → O16** after creation. Orders show customer/items/delivery/payment/status. **Create order** uses reviewed order form; **Order row** expands detail; **Fulfill → O23 → O01** calls fulfill and links resultant **N31**; **Cancel order → O01** calls cancel with notes. Publishing listing content is different from connecting personal WhatsApp. Customer public order entry is an external share surface. Why: order intake, fulfillment and recorded sale are separate states.

## S90 — Shop reports

Entry Shop/More/summary. Date range, report type and supported product/category filters; exact totals and labelled monochrome charts. **Run report** uses sales/product report; **Sale row → N31; Product row → N30; Export sales/products** uses actual CSV export; **Share exported file → O16** only after a file exists. No unsupported profit certainty when costs are missing; label estimates/incomplete basis. Currency remains explicit. Why: each aggregate can be traced to its underlying records.

## N30 — Product detail/editor

Entry stock/barcode/batch. Details: name, SKU/barcode, category, unit, cost, price, quantity, reorder level/quantity, preferred supplier, aliases, description, image, pack unit/size/price, variants and price tiers supported by schema. Keep basic fields first; advanced groups expand. **Save** upserts product; **Change price → O22; Adjust stock → O22; Batches → S85; Supplier → N33; Generate product post → S41; Labels → O25; Delete/archive → O01** only if accepted by entity-delete contract. Image selection opens N10/S73. Existing stock edits use movements rather than overwriting initial-stock repeatedly. Why: merchandising and inventory changes have different effects and audit records.

## N31 — Sale detail and receipt

Entry sale completion/history/report. Sale number/time, customer, exact line items/discount/tax, payment classification, paid/balance and return/void state. **Receipt** uses receipt endpoint; **Download/share** only a supported returned/rendered artifact; **Return items → S87; Void sale → O01** with reason/restock consequences; **Customer → S26; Product → N30**. **New sale → S24** starts a new operation, not a replay. Missing sale offers list recovery. Why: receipt evidence anchors later return/debt actions.

## N32 — Shop configuration and commercial controls

Entry Shop setup/More. Sections Profile, Promotions, Shift and Labels/import. Profile fields shop name/currency/tax basis points, stock/credit defaults, address, support contacts and opening hours. **Save profile** updates only profile. **Create promotion → O25; Activate/deactivate** uses actual active route; **Publish promotion → O01** reviews published content. **Open shift/Close shift → O25** shows opening float/closing counted cash and returned variance; never creates a second active shift silently. **Labels/import → O25; Catalogue → S89**. No unsupported edit of a promotion's entire history. Why: commercial settings should not be mixed into a checkout tap.

## N33 — Suppliers and purchase orders

Entry More/reorder/product. Suppliers/Orders views; supplier name/contact/lead time/notes. **Add supplier → O24; Create PO → O24; Suggest reorder** previews suggestions and states whether Create drafts is selected; **PO row** opens detail here; **Edit draft → O24; Submit PO → O01; Receive goods → O24 → O01**. Receiving shows exact items/quantities, close-short choice and **Record finance expense** explicitly; it changes stock and may create an expense. **Message supplier → S71; Product → N30; Receipt/stock-in scan → O17 → O24** with reviewed matches and expense flag. Partial receipt must show remaining quantity. Source purchase-order and receipt-stock-in routes. Why: ordering, physical receiving and supplier communication are distinct commitments.
