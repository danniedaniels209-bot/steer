# 06 — Sheets, overlays and the decision catalogue

A sheet is a **decision**, not a page. If the content needs scrolling past 90% of the viewport or a
second decision inside it, it becomes a page (`02` §9). Every sheet below states: size class, fields,
actions, validation, and the states it must handle.

Size classes: **compact** (hugs content, 1–3 fields), **medium** (up to 60%), **tall** (up to 90%; at
that point prefer a page). All sheets: scrim `rgba(0,0,0,.62)`, top radius 28, drag-to-dismiss only
when clean, sticky action bar 12 px above the keyboard.

---

## 1. The seven existing sheets

| ID | Sheet | Size | Fields / controls | Actions | Validation & states |
| --- | --- | --- | --- | --- | --- |
| S18 | Scan result | medium | preview image, detected text/amount/merchant/date, confidence | **Use this** → S33/N04/N11 · **Retake** · **Edit text** | low confidence → "check the highlighted values"; extraction failed → retake or keep original |
| S20 | Approval edit | tall | the approval's own arguments only (e.g. subject, body, recipient) | **Save and approve** (primary) · **Back** · **Reject** | invalid edit → inline, nothing claimed; editing after claim is impossible (state says "already started") |
| S33 | Expense | medium | amount (numeric first), currency, category chips, merchant, date, note, receipt | **Save** · **Save and add another** · **Cancel** | unknown category → "Other" always available; duplicate detection prompt |
| S38 | Join code | compact | 6-char code (mono, auto-uppercase), paste | **Join** · **Cancel** | wrong/expired code distinct copy; rejected membership explained (no silent rejoin) |
| S39 | Share / QR | tall | QR, copyable link/text, recipients, transport choice (nearby vs link) | **Share** (OS sheet) · **Send nearby** (S98) · **Copy** | not paired → S97 offer inside the sheet; expired link → regenerate |
| S72 | Confirmation | compact | title, one-line consequence, optional "don't ask again" | **Confirm** (wording is the verb: Delete / Void / Remove) · **Cancel** | destructive wording never "OK"; irreversible states it plainly |
| S91 | Business chooser | medium | business list with role | **Switch** · **Create business** (S58) | no business → create path; suspended business shows why |

## 2. The 21 sheet families

| Family | Size | Content | Primary / secondary | Notes |
| --- | --- | --- | --- | --- |
| Task/list editor | tall | title, notes, due, list, priority, reminder | **Save** / **Cancel** | due picker is relative-first ("Today 18:00"), absolute second |
| Reminder / snooze | compact | when chips (15 m, 1 h, tonight, tomorrow, custom) | **Set** / **Cancel** | custom opens date-time page, not a nested sheet |
| Event editor | tall | title, start/end, all-day, place, attendees, calendar, reminder | **Save** / **Delete** | recurring delete asks scope; read-only source explains |
| Bill / budget | medium | name, amount, period, category, currency | **Save** / **Cancel** | multi-currency: currency is required, never defaulted silently |
| Habit | medium | name, cadence, reminder, icon (monochrome glyph set) | **Save** / **Archive** | no streak shaming copy |
| Contact editor / interaction / import | tall | name, handle, channels, notes, tags | **Save** / **Delete** | duplicate merge prompt; import previews rows before writing |
| Routine editor | tall | name, schedule, steps, scope | **Save** / **Run now** | step type list is closed (no free-form code) |
| AI key / model editor | medium | provider, key field (secure), route rows | **Save & test** / **Remove** | key never re-displayed; test is one tiny call |
| Memory editor | medium | memory text, source, scope | **Save** / **Delete** | inferred memories show why they exist |
| API key creation | medium | name, scopes | **Create** / **Cancel** | one-time reveal + copy; warns it cannot be shown again |
| Invitation preview / create | medium | who, role, what they will see, expiry | **Send invite** / **Cancel** | "no email is sent" is stated where true |
| Role / ownership controls | compact | role radio rows with consequence lines | **Save** / **Cancel** | last-owner transfer is required, not optional |
| Message action / reaction / edit | compact | react set, reply, copy, delete-for-me/everyone | **Apply** / **Cancel** | "delete for everyone" is a destructive variant |
| Attachment picker / preview | tall | sources: library, camera, scan, files; preview per item | **Attach** / **Cancel** | size/type limits stated before upload |
| Product stock / batch adjustment | medium | delta, reason, batch, note | **Save** / **Cancel** | shows before → after; reason required |
| Payment / credit | medium | amount, method, reference, date | **Record** / **Cancel** | copy says this records, it does not move money |
| Supplier / PO editor | tall | supplier, lines, quantities, cost, expected date | **Save draft** / **Submit** | submit leaves the device → confirmation names it |
| Promotion / shift / import controls | tall | promotion rules with live money preview; shift open/close; import preview | **Save** / **Cancel** | arithmetic preview prevents "discount > price" |
| Classroom admission / grade entry | medium | student, state (admit/reject), grade | **Save** / **Cancel** | grade release is a separate reviewed action |
| Conflict comparison / recovery | tall | two full versions side by side (stacked on phones), differing fields marked | **Keep mine as copy** / **Keep server** | the archived local version is never destroyed here |
| Notification target / action detail | compact | what it points at, why it arrived, safe actions | **Open** / **Dismiss** | opening never approves or sends |

## 3. Decision catalogue

Every decision surface answers five questions in this order: **what will happen · to what · why now ·
what if I'm wrong · what happens next.** Anything that skips one is redesigned.

### D1 Approval
`Consequence title` → `exact content in a quote block` → `why it needs you` → `[Reject] [Approve]`.
Copy examples:
- Good: "**Send this message to Aisha** — 'Running 10 minutes late, start without me.' Sending messages always needs your approval."
- Bad: "Approve action?" (no object, no consequence)
- Unknown state: "**This may have happened.** STEER was interrupted while sending. Check the message status before trying again." → `[Check status]` primary, `[Send again]` behind confirmation that names the duplicate risk.

### D2 Destructive
Verb as the button, object in the title, scope stated. Recoverable actions use undo instead of a
dialog (complete task, archive, dismiss). Irreversible ones (void sale, delete product, revoke key,
sign out everywhere) require the record identity visible *in* the dialog — no "are you sure?".

### D3 Unsaved changes
`Keep editing` (primary) · `Discard` (secondary, no undo). Copy names what is unsaved: "Your note
isn't saved." Back gesture and hardware back behave identically.

### D4 Conflict
Server wins by default *visually*, but the user's version survives: "**This task changed on another
device.** Yours: 'Call the bank'. Server: 'Call the bank at 4pm'." → `[Keep server]` `[Keep mine as a
copy]`. Never auto-overwrite, never delete the outbox silently.

### D5 Delivery uncertain
Never "Failed" unless proven. Three states with different actions: **Queued** (cancel), **Unknown**
(check status), **Failed** (retry, safe). The action set changes with the state; that is the point.

### D6 Permission
Explain the benefit in the first line, the OS path in the second, and offer "Not now" that does not
block unrelated work. Never show a permission wall for a feature the user did not ask for.

### D7 Rate / quota wait
Live countdown ("try again in 42 s"), and a statement of what is being limited (this key, this hour).
No "Something went wrong".

### D8 Offline queue
"Saved on this phone. Sends when you're back online." is used **only** where a queue exists. Where it
does not, the button is disabled with "needs a connection" — the difference between those two sentences
is the whole honesty contract.

### D9 Re-authentication
For sensitive actions (keys, device sign-out, admin), one sheet: password field, reason line, and a
cancel that leaves everything as it was.

### D10 Last owner / last admin
Blocked action with a resolution path, not an error: "Transfer ownership first" with the control that
does it, inline.

### D11 Secret field (phone hands, on hold)
If resumed: the run stops, the field is never filled, and the screen says "STEER stopped at a password
field — finish this step yourself", with `[Continue after I do]`.

## 4. Copy rules (apply to every string in the product)

1. Say what happened, then what to do. Never both in one sentence.
2. Name the object: "this message", "3 products", "your SMTP password" — never "the item".
3. No exclamation marks, no "Oops", no "Uh oh", no "Something went wrong" as a complete message.
4. Never claim a state the code cannot prove: no "delivered" before a receipt, no "posted to Instagram",
   no "offline mode" while blocking, no "erased remotely".
5. Time is absolute where it matters ("today 18:00", "Fri 14:20") and relative only for recency
   ("2 min ago").
6. Numbers carry units and currency; counts carry nouns ("3 approvals", not "3").
7. Buttons are verbs in sentence case: "Save and approve", "Send", "Check status", "Keep server".
8. The word "AI" is not a status. Say what the system did ("STEER drafted this"), not that it is
   intelligent.
9. Approval copy names the approval rule when it is the reason: "Your rules ask you before money moves."
10. Anything unavailable says *why* in the same line it says *no*.
