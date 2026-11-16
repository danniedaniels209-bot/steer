# STEER screen flow: buttons, server calls and where they lead

> Historical snapshot. For the current page estimate and navigation, use [SCREEN-MAP.md](design/SCREEN-MAP.md); for corrected action/error contracts, use the [reviewed flow index](design/user-flows/CODEX-FLOWS.md). Activation, account recovery, delivery, conflicts and approval states below contain superseded assumptions.

Derived from the engine code and corrected after reviews by Codex and Antigravity (2026-11-14).
There is no app UI yet (user instruction: "No UI yet"). This maps planned screens to what the backend supports.

Legend: ✅ backend ready · 🟡 being built · ⛔ gap (no endpoint yet)

**Rules that apply to every screen**
- Every call sends `Authorization: Bearer <access token>`. On 401 the app calls `POST /v1/auth/refresh` once
  (serialised: only one refresh at a time), then retries.
- Network errors and 5xx never sign the user out. Show cached data and retry.
- `200` from an action can still mean the action failed: always read `status` / `result` in the body.
- Uploads (`/voice/transcribe`, `/ocr/scan`, `/documents/upload`) are `multipart/form-data` with a `file` field.
- Voice and OCR can return `503` when not configured on the server: show "not available right now".

Navigation: five tabs: **Today · Chat · Approvals · Shop · Me**. Approvals shows a badge
(the API returns up to 50, so show "50+" above that until a count endpoint exists).
An **Ask bar** (text + mic) sits above the tabs on Today, Chat and Shop.

---

## 0. App launch ✅

| Step | Server call | Goes to |
|---|---|---|
| Saved session on device | none needed to show cached data | **Today** (cached), then refresh in background |
| Access token expired | `POST /v1/auth/refresh` `{refresh_token}` → replace BOTH tokens atomically | Today |
| Refresh returns 401/403 | none | **Sign in** (session really invalid) |
| Refresh fails with network/5xx | none | stay signed in, show cached data, retry later |
| Sync after start | push queued changes in batches `POST /v1/sync/push`, THEN pull pages `GET /v1/sync/pull?since=<cursor>` while `has_more`, saving each page and its `next_since` atomically | stays |

Local data is stored per **server URL + signed-in user**. Never move the pull cursor from a push response.

## 1. Sign in / Register ✅

| Button | Server call | Goes to |
|---|---|---|
| **Sign in** | `POST /v1/auth/login` | Today |
| **Create account** | `POST /v1/auth/register` | **Onboarding** |
| **Server settings** (also before sign-in) | none, on device. Changing server clears tokens and switches local data | stays |
| **Forgot password** | ⛔ no reset endpoint yet | not available |

## 2. Onboarding ✅ (Claude, built)

| Button | Server call | Goes to |
|---|---|---|
| Screen loads | `GET /v1/onboarding` → `next_question`, `progress` | question |
| **Next** | `POST /v1/onboarding/answer` `{question_id, answer}`; 422 shows the message under the field | next question |
| **Skip** (optional questions) | `POST /v1/onboarding/skip` `{question_id}` | next question |
| **Finish** | `POST /v1/onboarding/finish` → saves memory, profile, writing voice, autonomy preset, quiet hours, time zone and a morning-briefing schedule; `applied` lists what was saved | **Today** |
| **Start again** (Me › Settings) | `POST /v1/onboarding/restart` | first question |

Questions: name, role, work, goals, time zone, currency, quiet hours `{start, end}`, briefing time `HH:MM`,
autonomy preset `careful | balanced | hands-off`, writing voice `{tone, sample}`.

## 3. Today tab ✅

Loads: `GET /v1/briefing/latest` (**404 = no briefing yet**: show an empty state with "Make my first briefing"),
`GET /v1/approvals?status=pending`, `GET /v1/tasks`,
`GET /v1/calendar/events?start_at=<today 00:00>&end_at=<tomorrow 00:00>` (needed to expand repeating events),
`GET /v1/watchers/upcoming`.

| Button / tap | Server call | Goes to |
|---|---|---|
| **Avatar** | none | Me tab |
| **Full briefing** | `GET /v1/briefing/latest` | **Briefing** |
| Briefing › **Make a briefing now** | `POST /v1/briefing/generate` `{}` | refreshes Briefing |
| Briefing › **History** | `GET /v1/briefing/history` | list |
| Briefing › **Listen** | `POST /v1/voice/speak` (503 if not configured) | plays audio |
| Approval › **Approve** | `POST /v1/approvals/{id}/approve` `{}` → check `status` (`executed` or `failed`) | stays; card removed on `executed`, error shown on `failed` |
| Approval › **Edit** | none | **Edit sheet** prefilled from the approval's `arguments` |
| Edit › **Save and approve** | `POST /v1/approvals/{id}/approve` `{"arguments": {...}, "note"?}`: edits are MERGED over the original | 200 → back · **422 → stay in editor with the message** · 404/409 → refresh the list |
| Approval › **✕ Reject** | `POST /v1/approvals/{id}/reject` `{"note"?}` | stays |
| Task › **checkbox** | offline-first: update local task + outbox, then sync. Online alternative `POST /v1/tasks/{id}/complete` | stays |
| Event row | `GET /v1/calendar/events/{id}` | **Event detail** |
| Event › **When should I leave?** | `POST /v1/travel/leave-now/check` `{origin?, buffer_minutes?}` or `GET /v1/travel/route?origin=…&destination=…` (origin required) | Route sheet |
| Alert › **Done** | `POST /v1/watchers/{id}/resolve` | stays |
| Alert › **Snooze** | `POST /v1/watchers/{id}/snooze` `{"until": "<ISO time>"}` | stays |
| **Ask bar** › Send | `POST /v1/agent/run` `{goal}` | **Chat** |
| **Mic** (hold) | `POST /v1/voice/transcribe` (multipart `file`) → `transcript.text` → `POST /v1/agent/run` | Chat |
| **Pull to refresh** | sync (push, then paginated pull), then reload approvals and briefing (not part of sync) | stays |
| **Bell** | `GET /v1/notifications` | **Inbox** |
| Inbox › item | `POST /v1/notifications/{id}/read` | linked screen |
| Inbox › **Mark all read** | `POST /v1/notifications/read-all` | stays |

## 4. Chat tab ✅

| Button / tap | Server call | Goes to |
|---|---|---|
| **Send** | `POST /v1/agent/run` | reply in thread |
| Reply "waiting for your approval" › **Review** | none | Approvals |
| Suggestion chip | `POST /v1/agent/run` | reply |
| **Mic** | `POST /v1/voice/transcribe` (multipart) → `POST /v1/agent/run` | reply |
| **Attach file** | `POST /v1/documents/upload` (multipart) | file chip; the agent can search it |
| **Scan** | `POST /v1/ocr/scan` (multipart; add form field `create_expense=true` to save a receipt as an expense directly) | scan result card |
| **Past conversations** | `GET /v1/agent/runs` | history |

## 5. Approvals tab ✅

| Button / tap | Server call | Goes to |
|---|---|---|
| **Waiting** | `GET /v1/approvals?status=pending` | list |
| **Recent decisions** | `GET /v1/approvals?status=executed`, `…=failed`, `…=rejected` (three calls; each max 50; a "today only" filter does not exist yet) | list |
| **Rules** | `GET /v1/autonomy` ✅ | **Autonomy settings** |
| Rules › change an area | `PUT /v1/autonomy` `{"money": "draft", ...}` | stays |
| Rules › **Reset to defaults** | `POST /v1/autonomy/reset` | stays |
| Approve / Edit / Reject | as on Today | stays |

Autonomy levels: off · suggest · draft · approve · act. They limit what STEER does on its own; when you ask in chat
only "off" blocks. Sending, paying, publishing and deleting always ask, at every level.

## 6. Shop tab ✅ (screens planned; backend built under `/v1/shop`)

Navigation: **Today** & **Products** (`S23`, `S25`), **New sale POS** (`S24`), **Who owes me** (`S26`), plus **More shop tools** (`S84` → `S85`–`S90`). Agent calls for price changes, customer messages, PO submits, listing publishes, refunds, voids, and deletes create cards in **Approvals** (`S19`); direct user taps use `S72` confirmation (or `/v1/shop/messages/send?confirm=true` with `428` prompt).

| Area / screen | Button / action | Server call | Outcome / note |
|---|---|---|---|
| **Shop today (`S23`)** | Screen loads | `GET /v1/shop/today`, `GET /v1/shop/profile` (`PUT` to save settings) | Sales, profit, owed total, low-stock & overdue alerts |
| **Record a sale (`S24`)** | Search / scan barcode | `GET /v1/shop/products/lookup?query=…&barcode=…` | Matches product, SKU, alias, or barcode (incl. variant) |
| **New sale (`S24`)** | **Hold cart** | `POST /v1/shop/carts/hold` | Parks paused cart for `S88`; `400` if cart empty or bad customer |
| **New sale (`S24`)** | **Record sale** | `POST /v1/shop/sales` | Deducts stock oldest batch first (`FEFO`), checks stock & credit limit (`400` if short/over), returns receipt (`GET /v1/shop/sales/{id}/receipt`), triggers low-stock alert |
| **Products (`S25`)** | Add / stock / CSV / labels | `GET`/`POST /v1/shop/products`, `POST /v1/shop/products/stock`, `GET /v1/shop/labels`, `POST`/`GET /v1/shop/products/import-csv` · `export-csv` | Variants, price tiers, reorder levels; `DELETE /v1/shop/entities/{type}/{id}` deactivates |
| **Price change (`S25`)** | **Save price** | `POST /v1/shop/products/{id}/price` | Logs price history; via chat uses `shop_price_change` approval |
| **Who owes me (`S26`)** | List / **Record payment** | `GET /v1/shop/debtors`, `GET /v1/shop/customers/{id}/history`, `POST /v1/shop/customers/{id}/pay` | Clears overdue alert when credit reaches zero |
| **Debtor reminder (`S26`)** | **Remind** → **Send** | `POST /v1/shop/messages/draft` → `POST /v1/shop/messages/send?confirm=true` | `428` without `confirm=true`; queues email/Telegram (SMS/WhatsApp planned) |
| **Restock & POs (`S25`/`S84`)** | **Suggest reorders** / **Submit** / **Receive** | `POST /v1/shop/purchase-orders/suggest-reorder`, `PATCH /v1/shop/purchase-orders/{id}`, `POST …/submit`, `POST …/receive` | Suggests quantities from sales velocity; receive adds stock (+ optional expense) |
| **Supplier receipt (`S18`)** | Scan receipt → **Save** | `POST /v1/ocr/scan` → `POST /v1/shop/receipts/stock-in` | Adds stock + shop/finance expense (`503` if OCR unavailable) |
| **Batches (`S85`)** | List / **Add a batch** | `GET`/`POST /v1/shop/batches?expiring_within_days=…` | Filter expiring soon or expired; sales consume oldest batch first |
| **Stocktake (`S86`)** | **Finish stocktake** | `GET`/`POST /v1/shop/stocktakes` | Records physical count vs system variance and adjusts stock |
| **Returns (`S87`)** | **Refund** / **Exchange** / **Void** | `GET /v1/shop/sales/{id}`, `POST …/refund`, `POST …/void`, `GET /v1/shop/returns` | Restocks item if enabled, adjusts credit & open shift; `400` if already refunded/voided or qty invalid |
| **Held carts (`S88`)** | **Resume** / **Discard** | `GET /v1/shop/carts`, `POST /v1/shop/carts/{id}/resume`, `POST …/cancel` | Completes held cart into sale (checks stock) or cancels |
| **Online catalogue (`S89`)** | **Publish** / **Accept** / **Decline** | `POST /v1/shop/listings/publish`, `GET`/`POST /v1/shop/catalog-orders`, `POST …/fulfill`, `POST …/cancel`, `/v1/shop/promotions` | Fulfilling order converts to sale and deducts stock |
| **Shifts & Reports (`S90`)** | Open/close shift · Reports | `POST /v1/shop/shifts/open`, `POST …/close`, `GET /v1/shop/reports`, `GET /v1/shop/reports/products`, `GET /v1/shop/sales/export-csv` | Cash reconciliation variance + day/week/month/year profit, dead-stock & expiry insights |

## 7. Me tab ✅

| Button | Server call | Goes to |
|---|---|---|
| **Profile** | `GET/PATCH /v1/auth/me`, `GET/PUT /v1/templates/profile` | Profile |
| **My AI keys** | `GET /v1/providers/keys` (revoked keys stay listed with their status) | list |
| › **Add key** | `POST /v1/providers/keys` `{provider, secret, label?, base_url?, rpm?, models?, enabled?}` → 201, secret never shown again | list |
| › **Test** | `POST /v1/providers/keys/{id}/test` `{route?: fast|smart}` → 200 ok · 409 disabled · 502 provider failed · 503 unavailable · 422 invalid | shows result |
| › **Remove** | `DELETE /v1/providers/keys/{id}` → 204 | list |
| **What STEER knows** | `GET /v1/memory`; `PATCH` / `DELETE /v1/memory/{id}`; `DELETE /v1/memory` (confirm first) | Memory |
| **While you slept** | `GET /v1/activity` | Activity log |
| **Notifications and quiet hours** | `GET/PUT /v1/notifications/prefs` | Settings |
| **Email accounts** | `GET /v1/email/accounts`, `POST /v1/email/accounts`, `DELETE /v1/email/accounts/{id}` | Accounts |
| **Calendar accounts** | `GET /v1/calendar/accounts`, `POST …`, `POST /v1/calendar/accounts/{id}/sync`, `DELETE /v1/calendar/accounts/{id}` | Accounts |
| **Telegram** | `GET /v1/telegram/status`; request one-time code with `POST /v1/telegram/link` `{}` and redeem via `/link <code>` in private Telegram chat; unlink `DELETE /v1/telegram/link/{chat_id}` | Telegram |
| **Device keys** | `GET /v1/auth/api-keys`, `POST /v1/auth/api-keys` `{name, expires_in_days?}` (secret shown once), `DELETE /v1/auth/api-keys/{id}` → 204 | list |
| **Server settings** | on device; also reachable from Sign in | stays |
| **Theme** | on device | stays |
| **Sign out** | `POST /v1/auth/logout` `{refresh_token}` → 204; clear local tokens even if offline | **Sign in** |

## 8. More tools ✅

| Area | Buttons → server calls |
|---|---|
| **Money** | List `GET /v1/finance/expenses` · Add `POST /v1/finance/expenses` · Edit/Delete `PATCH`/`DELETE /v1/finance/expenses/{id}` · Scan receipt `POST /v1/ocr/scan` with `create_expense=true` · Import statement `POST /v1/finance/import-csv` · Budgets `GET/PUT /v1/finance/budgets` · Bills `GET/POST /v1/finance/bills` · Report `GET /v1/finance/report?year=2026&month=11` (both required) |
| **Study** | Decks `GET/POST /v1/study/decks` · Due cards `GET /v1/study/cards?deck_id=…&due_only=true` · Review `POST /v1/study/cards/{id}/review` `{"quality": 0-5}` · Quizzes `GET/POST /v1/study/quizzes` · Plans `GET/POST /v1/study/plans` |
| **Documents** | List `GET /v1/documents` · Upload `POST /v1/documents/upload` (multipart) or JSON `POST /v1/documents` · Info `GET /v1/documents/{id}` · Download `GET /v1/documents/{id}/content` · Search `GET /v1/documents/search?q=…&document_id=…` · Delete `DELETE /v1/documents/{id}` |
| **Templates** | List `GET /v1/templates` · Fill `POST /v1/templates/{name}/fill` `{values}` · Documents `GET /v1/templates/documents`, `GET /v1/templates/documents/{id}` |
| **Content** | Write `POST /v1/content/draft` `{kind, brief, platform?}` · Voice `GET/PUT /v1/content/voice` · Items `GET /v1/content/items`, `PATCH /v1/content/items/{id}` · Limits `GET /v1/content/limits` |
| **Calendar** | Events `GET /v1/calendar/events?start_at&end_at`, `POST/PATCH/DELETE` · Free time `GET /v1/calendar/free?start_at&end_at` · Clashes `GET /v1/calendar/conflicts?start_at&end_at` · Leave now `POST /v1/calendar/leave-now/check` |
| **Email** | Inbox `GET /v1/email/messages` · Sync `POST /v1/email/sync` `{}` · Summarise `POST /v1/email/threads/{id}/summarize` · Draft reply `POST /v1/email/draft-reply` `{message_id or thread_id, ...}` · Follow-ups `GET /v1/email/followups` (creates reminders by default) |
| **Habits** | List `GET /v1/habits` · Add `POST /v1/habits` · Edit/Delete `PATCH`/`DELETE /v1/habits/{id}` · **Mark done** `POST /v1/habits/{id}/log` `{notes?, completed_at?}` · History `GET /v1/habits/{id}/logs` · Stats `GET /v1/habits/stats` (note: `POST /v1/habits/checkin` sends reminders, it does not mark done) |
| **Travel** | Trips `GET/POST /v1/travel/trips` · Trip `GET /v1/travel/trips/{id}` · Packing `POST …/packing/generate`, tick `PATCH /v1/travel/packing/{item_id}` · Route `GET /v1/travel/route?origin&destination` |
| **Contacts** | List `GET /v1/contacts` · Detail `GET /v1/contacts/{id}` · Add `POST /v1/contacts` · Import `POST /v1/contacts/import` `{format: csv|vcard, content}` · Log a chat `POST /v1/contacts/{id}/interactions` · Out of touch `GET /v1/contacts/stale` |
| **Opportunities** ✅ | Found `GET /v1/opportunities?status=new` · Save/Applied/Dismiss `POST /v1/opportunities/{id}/status` · Watches `GET/POST /v1/opportunities/watches`, `PATCH …/{id}` · Check now `POST /v1/opportunities/check` |
| **Classroom** 🟡 | Batch 3: public `GET /s/{code}`, `/v1/shares` (create, join, members, submit, state, bundle, import), `/v1/education` (quizzes, marking, worksheets, assignments, citations, gradebook) |
| **Calculators** ✅ | Each button is `POST` with the form fields as JSON: `/v1/money/loan` · `/v1/money/savings-goal` · `/v1/money/rent-vs-buy` · `/v1/money/break-even` · `/v1/decide/compare` · `/v1/decide/pros-cons` · `/v1/calc/quotation` · `/v1/calc/shift-pay` · `/v1/calc/split-bill` |
| **Look-ups** ✅ | `/v1/lookup/weather` · `/currency` · `/holidays` · `/country` · `/wikipedia` · `/books` · `/papers` · `/doi` |
| **Time** ✅ | `/v1/time/now` · `/convert` · `/add` · `/difference` · `/weekday` · `/countdown` · `/working-days` · `/add-working-days` · `/plan-backwards` |
| **Messages** ✅ | Draft `POST /v1/messages/draft` · Send `POST /v1/messages/send?confirm=true` |
| **Study and teaching helpers** ✅ | `/v1/education/essay-coach` · `/homework-help` · `/stem-solve` · `/textbook-tutor` · `/language` · `/lecture-notes` · `/past-paper` · `/skill-roadmap` · `/course-track` · `/timetable` · `/group-study` · `/lesson-plan` · `/worksheet` · `/marking-draft` · `/parent-message` · `/release-grades?confirm=true` |
| **Content helpers** ✅ | `/v1/content/repurpose` · `/thread` · `/plan-calendar` · `/find-images` · `/publish?confirm=true` |
| **All tools hub** ✅ | `GET /v1/tools?engine=&q=` lists every feature with its input form (JSON schema), so the hub screen and search can be built from it |

**Every feature works without the AI.** All of the above are plain buttons. Send, publish, release and delete need `?confirm=true`; without it the server answers 428 with the confirmation text for the "Are you sure?" sheet. The user's own tap is the decision, so nothing goes to the Approvals queue. Bad inputs get 422 with a message for under the field. Writing helpers (essay coach, lesson plan...) make one AI call for that job, with no agent; calculators, look-ups and records use no AI. See flow 17.

## 9. People and teams 🟡 (Codex Task I, Claude for STEER-in-chat)

Planned: choose a handle (`@dan`), public profile page and QR on the website (`/p/{handle}`), connection requests,
block and report, direct and group chats with live delivery (`/v1/ws`), voice and video calls between people
(WebRTC; the server only relays the call setup), team spaces with shared tasks, chores, groceries and bills, and
**@steer** inside any conversation (STEER reads the chat only when called in, and acts with the caller's
autonomy and approvals).

## Gaps (none block starting the app)

1. ⛔ Password reset and email verification.
2. ⛔ Register a phone for push notifications (device token).
3. ⛔ Approvals: total count and "decided today" filter with paging.
4. 🟡 Shop (Batch 4), Classroom (Batch 3), overnight work and morning questions (Batch 5), people and teams (Task I).
5. Optional: a single "home summary" call so Today loads in one request.
