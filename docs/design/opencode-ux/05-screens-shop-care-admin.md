# 05 — Screens: Shop, customer care, platform admin

Shop is the densest module in the product and the one where a wrong tap costs money. Rules that apply
to every screen in this section:

- Money uses tabular numerals and always shows the currency. Never a bare "$".
- Every write that can be repeated (sale, return, stock move, PO submit) shows the **result receipt**
  immediately, and a repeat shows the *same* receipt instead of a second record.
- Any 409 conflict resolves on screen: refreshed server value + "you can keep your version as a copy",
  never a silent overwrite.
- Destructive or irreversible actions (void sale, refund, delete product, close shift) invert the
  button hierarchy and require the record's identity to be visible while confirming.

---

## A. Shop (14)

### S23 Shop root — see `03` §B.

### S24 New sale — `Entry:` S23 primary, S88 resume. `Back:` S23 (guard: unsaved cart).
Stage layout, top to bottom: scan/step search field (persistent, autofocused when opened from the
button), line list, totals block, payment block, sticky **Charge**.
Line row: item name, qty stepper, unit price, line total, remove. Tapping the row opens variants.
Totals block: subtotal, discount, tax, total — right-aligned tabular. Payment: method chips (cash,
card, credit), amount tendered, change, customer (optional, for credit).
Controls → **Charge** (records once, shows receipt N31) · scan (camera; also barcode via manual entry) ·
**Add item** (search S25) · **Discount** (sheet) · **Customer** (S46 picker) · **Hold cart** (S88) ·
**Clear** (confirm).
States: out of stock (line shows availability and blocks qty above it, with "sell anyway" only if the
backend allows negative stock — and if it does, it says so) · payment mismatch (tendered < total) ·
duplicate submit (button disabled after first tap; a repeated submit resolves to the same receipt) ·
offline: the honest version — a sale needs the server unless a local queue exists, so the button says
which.
WHY: this screen must feel like a till, not a form; scanning is the primary input, everything else is
secondary.

### S25 Stock — `Entry:` S23. `Back:` S23.
Content: search + filter (low stock, out, category), list with name, SKU, on-hand, price, and a status
word. Bulk mode toggle.
Controls → row = N30 · **+ product** · **Stocktake** (S86) · **Batches** (S85) · adjust sheet (delta +
reason) · filter chips.
States: empty ("Add your first product") · low-stock section pinned above the list · conflict on adjust
→ refresh + retry.

### S26 Debtors — `Entry:` S23. `Back:` S23.
Content: total owed header, customer rows with amount, age of debt, last contact.
Controls → row = detail (sales on credit, payments) · **Record payment** (sheet; this is bookkeeping,
not a bank transfer — the copy must say so) · **Remind** → S71 draft → approval → N21.
States: nothing owed ("No outstanding credit") · partially paid rows show both values.

### S84 Shop tools — `Entry:` S23 "More". `Back:` S23.
Content: 2-column tile grid: Batches S85, Stocktake S86, Returns S87, Held carts S88, Catalogue/orders
S89, Reports S90, Suppliers N33, Shop settings N32, Labels, Import.
Controls → tile = destination. Unavailable tile carries a reason chip (e.g. "needs a supplier first").

### S85 Batches — `Entry:` S84, N30. `Back:` origin.
Content: batch list per product (code, qty remaining, expiry, cost), and a movement log.
Controls → **New batch** · adjust · **Move stock between batches** · expire (confirm).
States: expired batches flagged by word + icon, not red.

### S86 Stocktake — `Entry:` S84, S25. `Back:` origin with a summary.
Content: counted vs expected per product, variance column, progress ("34 of 120"), filter to uncounted.
Controls → count entry (numeric) · **Mark all counted** · **Finish** (review sheet: N variances, N
adjustments, then confirm) · **Discard**.
States: resuming an open stocktake · finish blocked while items are uncounted (or explicit "count
remaining as zero" choice) · refresh after finish updates S25/S85 (that effect is stated).

### S87 Return/refund — `Entry:` N31 receipt, S84, S24 line. `Back:` origin.
Content: the original sale's lines with per-line returnable quantity, reason chips, refund method, and
a live refund total.
Controls → qty per line (capped at the remaining returnable amount) · reason · **Refund** (confirm,
names amount and method) · **Exchange** (where supported) · **Cancel**.
States: already fully returned (rows show 0 available) · partial return (remaining quantities shown) ·
concurrent return on another device → conflict resolves, no double refund.
WHY: per-line capacity with proportional tax is a backend guarantee; the UI must show the remaining
number so the cap is never a surprise 409.

### S88 Held carts — `Entry:` S84, S24. `Back:` origin.
Content: held carts with time, item count, total, and note.
Controls → **Resume** (S24 with the cart loaded) · delete · clear all.
States: held cart references a product that was deleted → row flags it and offers to fix.

### S89 Catalogue and orders — `Entry:` S84, N32. `Back:` origin.
Content: tabs **Catalogue** (shareable product list) / **Orders** (incoming, status).
Controls → share catalogue (S39) · order row = detail (lines, status, fulfil → stock) · **Mark
fulfilled** (confirm; adjusts stock) · export.
States: no orders yet · catalogue published/unpublished with a copyable link.

### S90 Reports — `Entry:` S23, S84. `Back:` origin.
Content: period picker, then: takings, margin, top items, stock value, credit outstanding, and a
by-day bar strip. Export action.
Controls → period chips (today/7d/30d/custom) · **Export CSV** · tap a bar = that day.
States: no data for the period (says which period is empty) · multi-currency → per-currency blocks.

### N30 Product detail and editor — `Entry:` S25, barcode lookup, batch. `Back:` origin.
Content: name, SKU/barcode, price, cost, tax, category, variants (size/colour with own stock), stock by
batch, and a 30-day movement sparkline.
Controls → **Save** · **Adjust stock** (delta + reason) · **Batches** (S85) · **Labels** (sheet:
count, preview) · **Delete** (confirm, states what happens to sales history) · barcode scan.
States: duplicate SKU → inline · unsaved guard · product sold since opening → merge refresh, no silent
overwrite.

### N31 Sale history / receipt — `Entry:` S23 recent, S90, S87 lookup. `Back:` origin.
Content: the receipt exactly as the customer would see it (shop name, lines, totals, payment, change),
plus internal facts: who recorded it, when, device, operation id (mono, small).
Controls → **Share/Print** · **Return** (S87) · **Void** (confirm; states whether stock/credit is
reversed) · **Duplicate as new sale** (explicitly a new sale).
States: voided/returned banner with the amounts already reversed · offline copy of a receipt.

### N32 Shop configuration — `Entry:` S84. `Back:` S84.
Content: tabs/sections: profile (name, address, receipt footer), pricing (tax, rounding, price tiers),
promotions, shifts, labels, import.
Controls → each section saves independently with inline confirmation · **Promotions** → rule list
(buy-one-get-one, percent, threshold) with a preview of the money effect · **Shifts** → open/close with
expected vs counted cash.
States: invalid promotion (e.g. discount > price) blocked with the actual arithmetic · open shift
prevents a second open.

### N33 Suppliers and purchase orders — `Entry:` S84, reorder suggestion. `Back:` origin.
Content: suppliers list; supplier detail (contacts, terms, products); POs with status
(Draft → Submitted → Received → Closed).
Controls → **New PO** (lines from stock/reorder) · **Submit** (confirm; it leaves the device) ·
**Receive** (per line; updates stock and batches) · edit while draft only.
States: PO submitted → read-only with an "amend" action that creates a revision · partial receipt shows
remaining.

---

## B. Customer care (7)

### S55 Ticket inbox — `Entry:` Me/Tools, business chooser S91. `Back:` origin.
Content: filters (Open, Waiting on us, Waiting on customer, Closed), ticket rows (customer, subject,
last message, age, channel badge), unread counts.
Controls → row = S56 · filter chips · **Business switcher** (S91) · search · assignee filter.
States: no business → S58 path · empty queue ("No open conversations") · channel disconnected banner
(N35).

### S56 Ticket — `Entry:` S55, notification. `Back:` S55.
Content: conversation thread (customer messages visually distinct), customer sidebar/sheet (history,
spaces, orders), internal notes clearly marked as internal, and the reply composer.
Controls → **Reply** (sends to the real channel — approval per rules; N21 to watch delivery) ·
**Internal note** · **Assign** · **Status** · **Escalate** (N35) · **Close** (confirm) · KB link.
States: channel unavailable → reply disabled with the reason and the working alternative (email) ·
customer typing · message failed → delivery detail.
WHY: internal notes and public replies sit in the same stream, so their difference must be structural
(alignment + label + tint), not a subtle colour.

### S57 Knowledge — `Entry:` S56, S58. `Back:` origin.
Content: articles list (title, updated, used-in-replies count), editor with plain text/markdown.
Controls → **New article** · edit · **Insert into reply** (S56) · delete (confirm) · search.
States: no articles (suggests the first three from recent tickets).

### S58 Business setup — `Entry:` Me, S91. `Back:` Me.
Content: business identity (name, logo, hours), then rows: channels N35, staff N34, knowledge S57,
ticket settings, escalations.
Controls → each row = its screen · **Save** per section.
States: incomplete setup blocks going live, but not exploring — each row says what is missing.

### S59 Insights — `Entry:` S55, S58. `Back:` origin.
Content: volume over time, first-response time, resolution time, top questions, and customer sentiment
as a word distribution (no invented score).
Controls → period chips · drill into a metric = filtered ticket list.
States: too little data ("Not enough conversations yet") — never a chart with invented points.

### N34 Business staff — `Entry:` S58. `Back:` S58.
Content: staff list with role (owner/admin/agent/viewer), pending invitations, and last active.
Controls → **Invite** (handle search or link; no invented email invitation) · change role · remove
(confirm) · transfer ownership.
States: cannot remove last owner · invited-but-not-joined shown separately.

### N35 Channel and escalation setup — `Entry:` S58. `Back:` S58.
Content: per channel: WhatsApp Business, business Telegram, owner email escalation — each with real
status (Connected / Not configured / Needs attention) and the exact requirement.
Controls → **Connect** (its own flow) · **Verify** · **Disconnect** · escalation rules (when to notify
the owner: keyword, after N minutes, sentiment).
States: channel connected but webhook failing → "needs attention" with the failure category; never a
green tick.

---

## C. Platform admin (3) — desktop/tablet console, not phone-first

### S92 Overview — `Entry:` Me (admin role only). `Back:` Me.
Content: console layout: left rail (Overview, Users, Devices), header with search; body: counts (users,
active devices, suspended), recent admin actions with actor and time, and system health rows.
Controls → user row = S93 · device row = S94 · search · export audit log.
States: non-admin never sees the entry (and the route still refuses).

### S93 User — `Entry:` S92. `Back:` S92.
Content: identity, status (active/suspended), roles, devices, quota/keys state (whether they use server
keys or their own), and recent activity — with redaction: never another user's message contents.
Controls → **Suspend** / **Restore** (confirm; states that it revokes sessions and nearby keys) ·
**Sign out all devices** · **Grant/revoke admin** (confirm + cannot remove last admin).
States: self-suspend blocked with reason · action result inline with timestamp.

### S94 Phone/device (admin) — `Entry:` S92, S93. `Back:` origin.
Content: device identity (name, platform, install id), activation/lease, last check-in, bound nearby
identity (install-matched), and version.
Controls → **Sign out this device** (confirm; explains offline revocation delay) · **Block device**.
States: legacy unbound nearby identity → flagged as fail-closed on sign-out (the code revokes NULL
install ids; the screen explains that those phones must re-enrol).
