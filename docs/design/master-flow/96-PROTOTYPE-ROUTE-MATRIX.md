# 96 · Prototype Route & Screen Coverage Matrix

**Purpose:** Single mechanical mapping between the Master Flow specifications (`01`, `10`, `20`, `30`, `40-A`, `40-B`, `95-TOOL-COVERAGE.md`, `TOOLS-INVENTORY.md`) and prototype/kit routes (`docs/design/prototype/` and `docs/design/app/`).

---

## 1. Separated Summary Metrics & Category Totals

Totals below strictly separate **Full in-app screens**, **Sub-pages / embedded frames / states**, **Overlays & sheets**, and **External surfaces** with zero cross-file double counting (`N04–N06` counted once under File `30`; `S53` counted once under File `20`; `O-PLAN` counted once under Shared Overlays in `01`).

### 1.1 Master-Flow Inventory Breakdown

| Category | File `01` (Shared) | File `10` (Claude) | File `20` (Codex) | File `30` (Antigravity) | Total | Notes / Composition |
|---|---:|---:|---:|---:|---:|---|
| **Full in-app screens** | `0` | `23` | `41` | `54` | **`118`** | Core destination screens (`10`: `S2–S5, N01–N03, S11, S13, N07, S30, S78, S16, S99, N08–N09, S79, S82, S19, S22, S14, S71, N39`; `20`: `S46, S48–S51, S53, N22–N24, S54, S97–S98, S43, N17–N21, N14–N15, S55–S59, N34–N35, S27, N12, S28–S29, S31, S76–S77, N13, N16, S80–S81, S92–S94`; `30`: `S23–S26, S84–S90, N30–N33, S32–S33, S65, S34–S39, S36B, S83, N25–N29, S68–S69, S42, S15, S44–S45, S47, N04–N06, N10–N11, S74, S40–S41, S70, S101, S102, S73, S75, S63–S64, S67`) |
| **Sub-pages / frames / states** | `0` | `2` | `1` | `2` | **`5`** | `10`: `S1` (Launch gate state), `S17` (Dictate frame of `S99`); `20`: `S27-appearance` (Appearance & accessibility sub-page); `30`: `S66` (Calculator result frame of `S65`), `S63-tool` (Generic Tool Page `tools/:name`). *(Merged state IDs: `S5-1..S5-4` / legacy `S6–S10` -> `S5`; `S12` -> `S11` empty; `S21` -> `S19` Recent; `S52, S96` -> `S53` states; prototype extras: `P-STATES`, `S27-detail`.)* |
| **Overlays & sheets** | `16` | `1` | `19` | `17` | **`53`** | `01`: `16` shared `O-*` (`O-FIND`..`O-TASK`; `O-INBOX` retired); `10`: `S20` (Edit before approving sheet); `20`: `18` local (`O20–O28, O30–O38`; `O29` unused) + `S91` (legacy Business chooser sheet); `30`: `17` local (`O40–O52, O54, O56, O58, O59`; `O53, O55, O57` removed) |
| **External surfaces** | `0` | `0` | `3` | `0` | **`3`** | `S60` Customer web chat widget, `S61` WhatsApp escalation surface, `S95` Desktop admin operations (excluded from mobile routes) |
| **Global & UI states (non-screen)** | `12` (`G`) | — | — | — | `12` + `5` (`P`) | `12` canonical global blocking/recovery states (`G01–G12` in `01 §4`) + `5` prototype display states (`P-LOADING`, `P-EMPTY`, `P-OFFLINE`, `P-ERROR`, `P-PERMISSION`) |

### 1.2 Tool & Baseline Coverage Totals
- **Registered Engine Tools (`docs/TOOLS-INVENTORY.md`):** `295` total (`291` direct user-runnable tools via `POST /v1/tools/{name}/run` + `4` agent-only primitives: `agent_delegate`, `ask_user`, `plan_update`, `skill_use`; `44` require approval). *Note: `95-TOOL-COVERAGE.md` and the current prototype snapshot `prototype/data/tools.js` still index `289` tools (`285` direct + `4` agent-only) prior to adding the `6` `webcode_*` tools (`webcode_list`, `webcode_create`, `webcode_get`, `webcode_update`, `webcode_check`, `webcode_delete`) used by `S101` / `S102`.*
- **Current Legacy Prototype Coverage (`docs/design/prototype/`, pre-kit baseline):**
  - **File `10`:** `13 / 23` owned full screens built in `screens/claude.js` + `S17` frame + `S20` sheet (`10` entry/briefing/drafts/job-detail/questions screens pending).
  - **File `20`:** `41 / 41` in-app full screens + `S27-appearance` sub-page + `S91` sheet built across `53` routes in `screens/codex.js` (`3` external surfaces `S60`, `S61`, `S95` spec-only).
  - **File `30`:** `2 / 54` dedicated full screens built (`S23` baseline in `shop-settings-base.js` + `S63` in `screens/tools.js`) + `1 / 2` sub-pages (`S63-tool` in `screens/tools.js`); the remaining rich File `30` screens (`52` full incl. `S101`, `S102` + `S66` frame) currently resolve via `tools/:name` fallback or are queued for Phase 2 build in `docs/design/app/`.
- **Mechanical Verification Convention (`data-screen`):** Every root screen container carries `data-screen="<ID>"` (e.g. `data-screen="S23"` on `shop`, `data-screen="N39"` on `dayplan`, `data-screen="S27-appearance"` on `settings/appearance`, `data-screen="S101"` on `code`) so DOM audit scripts verify `S`/`N`/`P` coverage directly without guessing from route slugs.

---

## 2. The 17-Screen Core Version Comparison Set

Every candidate UI version (`ember`, `sky`, `mint`, `aurora`) implements this exact 17-screen slice for like-for-like comparison:

| # | Screen Name | Master-Flow ID(s) | Kind | Canonical Route(s) | Required `data-screen` | Key Interactive & Motion Requirements |
|---|---|---|---|---|---|---|
| 1 | First Open (Purpose Picker / Onboarding) | `S5` (`S5-1..S5-4`) | Full screen | `welcome` | `S5` | Multi-select goal chips (`>=48 dp`), offline privacy line, primary CTA -> `home` (`POST /v1/onboarding/finish`). |
| 2 | Home (Today Hub) | `S11` | Full screen | `home` | `S11` | Greeting, 1 hero card, 3-col stats (`countUp`), pinned tools (`1 tap`), Needs you preview, Today blocks, inline tool search. |
| 3 | STEER Start | `S16` | Full screen | `steer` | `S16` | Big question headline, next-step prompt cards, `/` command autocomplete (`/code`, `/model`, `/tools`, `/skill`), bottom composer. |
| 4 | STEER Voice (+ Dictate frame) | `S99`, `S17` | Full + Frame | `steer/voice` | `S99` | Explicit `Close` pill, reactive voice orb, live streaming transcript words, `Type` / `Mic` / `Send` controls. |
| 5 | STEER Chat (To-do + Question + Approval + Tool Trail) | `S16`, `S78` | Full screen | `steer/chat` | `S16-chat` | User bubbles right, STEER prose left, editable `O-PLAN` to-do sheet, `O-ASK` chips, system tool-call trail (`Called ...`), inline approval preview card. |
| 6 | Needs You (Approvals List) | `S19` (`S21`) | Full screen | `approvals` | `S19` | Pending consequential actions with word+shape status tags (`Needs you`), Recent tab (`S21`). |
| 7 | Approval Detail + Edit Sheet + Final Confirm | `S19`, `S20` | Full + Sheet | `approvals/:id` | `S19-detail` | Exact payload (`To`, `Message` / `Amount`, `Why STEER asked`), `Edit before approving` (`S20`), `Reject` + `Approve` -> second-tap confirm (`O-CONFIRM` / `U.confirm`). |
| 8 | Day Plan | `N39` | Full screen | `dayplan` | `N39` | Goal progress meter, vertical time blocks (`Done`, `Now`, upcoming), tap block to edit time/reminder/alarm in sheet, `Add a block`. |
| 9 | Tools Hub (All 295 / 291 Direct Tools) | `S63` | Full screen | `tools` | `S63` | Instant search + 10 area filter chips (`Sell`, `Talk`, `Plan`, `Learn`, `Money`, `Make`, `Find`, `Customer care`, `Files and documents`, `STEER itself`); every tool reachable in `<=2` taps. |
| 10 | Generic Tool Page | `S63-tool` (`40-B`) | Sub-page | `tools/:name` | `S63-tool` | Dynamic inputs from tool schema, `More options` disclosure, 10 standard actions (`O-TOOLACTIONS`), `Approval` gate (`?confirm=true`) or `STEER only` notice. |
| 11 | Shop Home | `S23` | Full screen | `shop` | `S23` | Banner/hero with today's sales (`countUp`), category chips, 2-col product photo cards with price + quick `+` add, low-stock & recent sales, bottom `New sale` bar. |
| 12 | New Sale (POS Counter) | `S24` | Full screen | `shop/sale` | `S24` | Fast product tap-to-cart grid/search, quantity steppers, customer/credit toggle (`O45`), tender sheet (`O42`: `Cash`, `Transfer`, `POS`, `Credit`), total count-up -> `N31`. |
| 13 | Product Detail & Editor | `N30` | Full screen | `shop/product/:id` | `N30` | Product studio photo, price/cost/margin facts, variant/unit choice chips, stock level & batch expiry (`S85`), bottom `Add to sale` CTA + edit/stock (`O43`). |
| 14 | Learn Home (Study Buddy + Materials) | `S34`, `N25`, `S68` | Full screen | `learn` | `S34` | `"What are we learning today?"` headline, offline trust line, prompt starter chips, active flashcard decks (`S34`), YouTube/PDF material import (`N25`), quiz/flashcard launch. |
| 15 | Learning Goal | `S36B` | Full screen | `learn/goal` | `S36B` | Goal target & exam countdown, mastery progress bar, active study step focus, tasks/resources list, `Re-plan` action. |
| 16 | Settings Root | `S27` | Full screen | `settings` | `S27` | Grouped settings rows (`You`, `STEER`, `Connections`, `Phone`, `More`) with permanent SVG icons and subtitles. |
| 17 | Appearance / Version Picker | `S27-appearance` | Sub-page | `settings/appearance` | `S27-appearance` | Theme/version switcher (`STEER.setTheme`), text size (`100%` / `200%`), high-contrast outlines & reduced-motion live preview. |

---

## 3. Complete File-by-File Master Flow Coverage Matrix

### 3.1 File `10-access-today-chat-approvals.md` (Entry, Home, STEER, Approvals, Calls, Day Plan)

Owned counts: **`23` Full screens** · **`2` Sub-pages / frames / states** (`S1`, `S17`) · **`1` Overlay / sheet** (`S20`) = **`26` owned entries**.  
*(Cross-file references in File `10` already counted under their owning files: `N04–N06` in File `30`; `S53` in File `20`; `O-PLAN` in `01-NAVIGATION.md`.)*

| Screen ID | Master-Flow Title | Kind | Area | Canonical Prototype Route(s) | Core 17? | Direct Tools (`95` / Inventory) | Current Prototype Status |
|---|---|---|---|---|---|---|---|
| `S1` | Launch (startup gate state) | Sub-page / state | Entry & Home | `launch` | No | `0` (navigation/state) | Planned (entry gate state) |
| `S2` | Sign in | Full screen | Entry & Home | `signin` | No | `0` (navigation/state) | Planned (entry) |
| `S3` | Create account | Full screen | Entry & Home | `signup` | No | `0` (navigation/state) | Planned (entry) |
| `S4` | Server | Full screen | Entry & Home | `server` | No | `0` (navigation/state) | Planned (entry) |
| `S5` | First open (onboarding `S5-1..S5-4`; `S6–S10` merged) | Full screen | Entry & Home | `welcome` | **YES** | `0` (navigation/state) | Built (`claude.js`, `codex.js`; full v1 in `onboarding/`) |
| `N01` | Forgot password | Full screen | Entry & Home | `forgot-password` | No | `0` (navigation/state) | Planned (entry) |
| `N02` | Set new password | Full screen | Entry & Home | `reset-password` | No | `0` (navigation/state) | Planned (entry) |
| `N03` | Email verification | Full screen | Entry & Home | `verify-email` | No | `0` (navigation/state) | Planned (entry) |
| `S11` | Home (Today hub; includes `S12` empty state) | Full screen | Entry & Home | `home` | **YES** | `9` (`edu_goal_progress`, `opportunities_check`, `opportunities_list`...) | Built (`claude.js`) |
| `S13` | Briefing | Full screen | Entry & Home | `briefing` | No | `2` (`briefing_generate`, `briefing_latest`) | Planned |
| `N07` | Briefing history | Full screen | Entry & Home | `briefing/history` | No | `2` (`briefing_generate`, `briefing_latest`) | Planned |
| `S30` | Activity | Full screen | Entry & Home | `activity` | No | `8` (`nightshift_config_update`, `nightshift_report_get`, `nightshift_status_get`...) | Planned |
| `S78` | STEER's questions list | Full screen | STEER Agent | `steer/questions` | No | `0` (navigation/state) | Planned (inline in `steer/chat` & `approvals`) |
| `S16` | STEER start & Chat with STEER | Full screen | STEER Agent | `steer , steer/chat` | **YES** | `31` (`autonomy_get`, `book_search`, `country_info`...) | Built (`claude.js`) |
| `S17` | Dictate (frame of `S99` / `S16`) | Sub-page / frame | STEER Agent | `steer/voice` | **YES** | `1` (`voice_transcribe`) | Built (`claude.js`) |
| `S99` | Voice chat | Full screen | STEER Agent | `steer/voice` | **YES** | `1` (`voice_transcribe`) | Built (`claude.js`) |
| `N08` | Past chats and jobs | Full screen | STEER Agent | `steer/history` | No | `0` (navigation/state) | Built (`claude.js`) |
| `N09` | Job detail | Full screen | STEER Agent | `steer/job/:id` | No | `0` (navigation/state) | Planned |
| `S79` | Drafts | Full screen | STEER Agent | `drafts` | No | `2` (`message_draft`, `message_send`) | Planned |
| `S82` | Scans and voice notes | Full screen | STEER Agent | `captures` | No | `0` (navigation/state) | Planned |
| `S19` | Decisions (Needs you / approvals; `S21` Recent tab) | Full screen | Approvals | `approvals , approvals/:id` | **YES** | `2` (`skill_create`, `skill_update`) | Built (`claude.js`) |
| `S20` | Edit before approving (sheet) | Overlay / sheet | Approvals | `approvals/:id (sheet)` | **YES** | `0` (navigation/state) | Built (`claude.js`) |
| `S22` | Autonomy rules | Full screen | Approvals / Settings | `settings/autonomy` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S14` | Alerts / Notifications | Full screen | Entry & Home | `notifications` | No | `3` (`notifications_list`, `notifications_mark_read`, `notifications_send`) | Built (`claude.js`) |
| `S71` | Message composer (email / Telegram) | Full screen | Comms | `email/compose` | No | `23` (`edu_parent_message_draft`, `email_draft_reply`, `email_extract_commitments`...) | Built (`codex.js`) |
| `N39` | Day plan | Full screen | Plan / Home | `dayplan` | **YES** | `0` (navigation/state) | Built (`claude.js`) |

*Cross-references in File `10` (canonical owner noted): `N04`, `N05`, `N06` -> File `30` (Plan); `S53` (`S52`, `S96` call states) -> File `20` (People & Comms); `O-PLAN` -> File `01` §5 (Shared overlays).*

### 3.2 File `20-people-comms-care-settings-admin.md` (People, Messages, Spaces, Nearby, Email, Care, Settings, Admin)

Owned counts: **`41` Full screens** · **`1` Sub-page** (`S27-appearance`) · **`1` Legacy sheet (`S91`)** (+ `18` local overlays `O20–O28, O30–O38`) · **`3` External surfaces** (`S60`, `S61`, `S95`) = **`46` `###` screen specs**.

| Screen ID | Master-Flow Title | Kind | Area | Canonical Prototype Route(s) | Core 17? | Direct Tools (`95` / Inventory) | Current Prototype Status |
|---|---|---|---|---|---|---|---|
| `S46` | Contacts | Full screen | People & Comms | `people/contacts , people/contact/:name` | No | `43` (`contacts_add`, `contacts_find`, `contacts_log_interaction`...) | Built (`codex.js`) |
| `S48` | My STEER ID | Full screen | People & Comms | `people/id` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S49` | Connections | Full screen | People & Comms | `people/connections` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S50` | Messages | Full screen | People & Comms | `people/messages , people/messages/new` | No | `44` (`contacts_add`, `contacts_find`, `contacts_log_interaction`...) | Built (`codex.js`) |
| `S51` | Conversation | Full screen | People & Comms | `people/messages/:id` | No | `43` (`contacts_add`, `contacts_find`, `contacts_log_interaction`...) | Built (`codex.js`) |
| `S53` | Call (includes `S52` Incoming & `S96` Outgoing states) | Full screen | People & Comms | `people/call/:state , call/:who` | No | `43` (`contacts_add`, `contacts_find`, `contacts_log_interaction`...) | Built (`codex.js`, `claude.js`) |
| `N22` | Conversation info and member settings | Full screen | People & Comms | `people/messages/:id/info , people/messages/:id/members` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N23` | Spaces list and create entry | Full screen | People & Comms | `spaces` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S54` | Space | Full screen | People & Comms | `spaces/:id` | No | `43` (`contacts_add`, `contacts_find`, `contacts_log_interaction`...) | Built (`codex.js`) |
| `N24` | Space members and settings | Full screen | People & Comms | `spaces/:id/members` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S97` | Nearby pairing and peer status | Full screen | People & Comms | `nearby` | No | `0` (navigation/state) | Built (`codex.js`, `claude.js`) |
| `S98` | Nearby share without internet | Full screen | People & Comms | `nearby/share` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S43` | Email inbox | Full screen | Email | `email` | No | `13` (`email_draft_reply`, `email_extract_commitments`, `email_fetch_recent`...) | Built (`codex.js`) |
| `N17` | Email thread | Full screen | Email | `email/thread/:id` | No | `13` (`email_draft_reply`, `email_extract_commitments`, `email_fetch_recent`...) | Built (`codex.js`) |
| `N18` | Inbox account setup | Full screen | Email | `email/accounts` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N19` | Email sending setup | Full screen | Email | `email/sender` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N20` | Forward-to-STEER controls and history | Full screen | Email | `email/forwarding` | No | `13` (`email_draft_reply`, `email_extract_commitments`, `email_fetch_recent`...) | Built (`codex.js`) |
| `N21` | Message delivery detail | Full screen | Email | `delivery/:id` | No | `13` (`email_draft_reply`, `email_extract_commitments`, `email_fetch_recent`...) | Built (`codex.js`) |
| `N14` | Connected services hub | Full screen | Settings | `settings/services` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N15` | Personal Telegram linking | Full screen | Settings | `settings/telegram` | No | `1` (`telegram_link_status`) | Built (`codex.js`) |
| `S91` | Business chooser (legacy sheet ID) | Overlay / sheet | Customer Care | `care (business switcher sheet)` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S55` | Customer-care inbox | Full screen | Customer Care | `care` | No | `6` (`support_knowledge_add`, `support_overview`, `support_reply_customer`...) | Built (`codex.js`) |
| `S56` | Support ticket | Full screen | Customer Care | `care/ticket/:id` | No | `6` (`support_knowledge_add`, `support_overview`, `support_reply_customer`...) | Built (`codex.js`) |
| `S57` | Customer-care knowledge | Full screen | Customer Care | `care/knowledge` | No | `6` (`support_knowledge_add`, `support_overview`, `support_reply_customer`...) | Built (`codex.js`) |
| `S58` | Customer-care business setup | Full screen | Customer Care | `care/setup` | No | `6` (`support_knowledge_add`, `support_overview`, `support_reply_customer`...) | Built (`codex.js`) |
| `N34` | Business staff management | Full screen | Customer Care | `care/staff` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N35` | Business channel and escalation setup | Full screen | Customer Care | `care/channels` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S59` | Customer-care insights | Full screen | Customer Care | `care/insights` | No | `6` (`support_knowledge_add`, `support_overview`, `support_reply_customer`...) | Built (`codex.js`) |
| `S60` | Customer web chat (external owned surface) | External surface | Customer Care | `(external web widget)` | No | `0` (navigation/state) | External surface (spec in `20`) |
| `S61` | WhatsApp escalation (external provider surface) | External surface | Customer Care | `(external provider surface)` | No | `0` (navigation/state) | External surface (spec in `20`) |
| `S27` | Settings root | Full screen | Settings | `settings` | **YES** | `0` (navigation/state) | Built (`codex.js`, base in `shop-settings-base.js`) |
| `N12` | Edit profile and preferences | Full screen | Settings | `settings/profile` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S27-appearance` | Appearance and accessibility | Sub-page | Settings | `settings/appearance` | **YES** | `0` (navigation/state) | Built (`codex.js`; reconcile `data-screen` `N12-A` -> `S27-appearance`) |
| `S28` | My AI keys and model preferences | Full screen | Settings | `settings/ai , settings/ai/guide/:provider , settings/ai/key/:provider` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S29` | What STEER knows (Memory) | Full screen | Settings | `settings/memory` | No | `3` (`memory_forget`, `memory_recall`, `memory_remember`) | Built (`codex.js`) |
| `S31` | Quiet hours and notification preferences | Full screen | Settings | `settings/notifications` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S76` | Web search key (Tavily) | Full screen | Settings | `settings/search-key` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S77` | My phones | Full screen | Settings | `settings/devices` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N13` | Security and API device keys | Full screen | Settings | `settings/security` | No | `0` (navigation/state) | Built (`codex.js`) |
| `N16` | Offline sync and conflict recovery | Full screen | Settings | `settings/sync` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S80` | Routines | Full screen | Settings | `settings/routines` | No | `4` (`scheduler_create_cron`, `scheduler_delete_schedule`, `scheduler_enqueue_job`...) | Built (`codex.js`) |
| `S81` | Night work | Full screen | Settings | `settings/night-work` | No | `4` (`nightshift_config_update`, `nightshift_report_get`, `nightshift_status_get`...) | Built (`codex.js`) |
| `S92` | Platform-admin overview | Full screen | Admin | `admin , admin/users , admin/devices , admin/audit` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S93` | Platform-admin user detail | Full screen | Admin | `admin/user/:id` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S94` | Platform-admin phone detail | Full screen | Admin | `admin/device/:id` | No | `0` (navigation/state) | Built (`codex.js`) |
| `S95` | Desktop admin operations (external owned surface) | External surface | Admin | `(external desktop surface)` | No | `0` (navigation/state) | External surface (spec in `20`) |

### 3.3 File `30-work-learn-money-plan-tools.md` (Shop, Money, Learn, Plan, Docs, Make & Code, Find, Tools Hub)

Owned counts: **`54` Full screens** (incl. `S101`, `S102`) · **`2` Sub-pages / frames** (`S66` frame of `S65`, `S63-tool` Generic Tool Page) = **`56` table entries** (`55` `###` specs in File `30` + `S63-tool`), plus **`17` local overlays (`O40–O52, O54, O56, O58, O59`)** listed in Section `3.4`.

| Screen ID | Master-Flow Title | Kind | Area | Canonical Prototype Route(s) | Core 17? | Direct Tools (`95` / Inventory) | Current Prototype Status |
|---|---|---|---|---|---|---|---|
| `S23` | Shop Root | Full screen | Shop | `shop` | **YES** | `2` (`shop_today_summary`, `shop_watchers_check`) | Baseline in `shop-settings-base.js`; rich version pending |
| `S24` | Sale (POS Counter / New sale) | Full screen | Shop | `shop/sale` | **YES** | `16` (`shop_cart_cancel`, `shop_cart_hold`, `shop_cart_resume`...) | Generic tool fallback (`tools/shop_sale_record`); rich screen pending |
| `N30` | Product Detail and Editor | Full screen | Shop | `shop/product/:id` | **YES** | `9` (`shop_batch_stock_in`, `shop_batches_expiring_list`, `shop_csv_import`...) | Generic tool fallback (`tools/shop_product_upsert`); rich screen pending |
| `S25` | Stock (Inventory) | Full screen | Shop | `shop/stock` | No | `9` (`shop_csv_import`, `shop_labels_get`, `shop_price_change`...) | Generic tool fallback (`tools/shop_products_list`); rich screen pending |
| `S26` | Debtors (Customer Accounts & Credit) | Full screen | Shop | `shop/debtors` | No | `7` (`shop_credit_payment`, `shop_customer_history_get`, `shop_customer_upsert`...) | Generic tool fallback (`tools/shop_debtors_list`); rich screen pending |
| `S84` | Shop Tools Hub | Full screen | Shop | `shop/tools` | No | `21` (`shop_expense_record`, `shop_expenses_list`, `shop_export_report`...) | Covered by `tools` (Sell filter); dedicated route pending |
| `S85` | Batches (Lot Expiry FEFO) | Full screen | Shop | `shop/batches` | No | `2` (`shop_batch_stock_in`, `shop_batches_expiring_list`) | Generic tool fallback (`tools/shop_batches_list`); rich screen pending |
| `S86` | Stocktake (Cycle Count) | Full screen | Shop | `shop/stocktake` | No | `2` (`shop_stocktake_record`, `shop_stocktakes_list`) | Generic tool fallback (`tools/shop_stocktake_start`); rich screen pending |
| `S87` | Return / Refund (Returns, Exchanges, Voids) | Full screen | Shop | `shop/returns` | No | `0` (navigation/state) | Generic tool fallback (`tools/shop_return_preview`); rich screen pending |
| `S88` | Held Carts & Layaways | Full screen | Shop | `shop/carts` | No | `11` (`shop_cart_cancel`, `shop_cart_hold`, `shop_cart_resume`...) | Generic tool fallback (`tools/shop_carts_list`); rich screen pending |
| `S89` | Catalogue / Orders (Inbound Customer Orders) | Full screen | Shop | `shop/orders` | No | `0` (navigation/state) | Generic tool fallback (`tools/shop_catalog_orders_list`); rich screen pending |
| `S90` | Reports (Shop Performance & Valuation) | Full screen | Shop | `shop/reports` | No | `2` (`finance_monthly_report`, `shop_today_summary`) | Generic tool fallback (`tools/shop_sales_report`); rich screen pending |
| `N31` | Sale History / Detail and Receipt | Full screen | Shop | `shop/sales , shop/sale/:id` | No | `11` (`shop_cart_cancel`, `shop_cart_hold`, `shop_cart_resume`...) | Generic tool fallback (`tools/shop_sales_list`); rich screen pending |
| `N32` | Shop Configuration and Commercial Controls | Full screen | Shop | `shop/config` | No | `13` (`shop_csv_import`, `shop_labels_get`, `shop_listing_publish`...) | Generic tool fallback (`tools/shop_config_get`); rich screen pending |
| `N33` | Suppliers and Purchase Orders | Full screen | Shop | `shop/suppliers` | No | `15` (`shop_export_report`, `shop_inventory_report`, `shop_po_draft`...) | Generic tool fallback (`tools/shop_suppliers_list`); rich screen pending |
| `S32` | Money Root | Full screen | Money | `money` | No | `8` (`finance_add_expense`, `finance_add_recurring_bill`, `finance_delete_expense`...) | Generic tool fallback (`tools/finance_spending_summary`); rich screen pending |
| `S33` | Expense Sheet | Full screen | Money | `money/expense` | No | `3` (`finance_add_expense`, `finance_delete_expense`, `finance_list_expenses`) | Generic tool fallback (`tools/finance_add_expense`); rich screen pending |
| `S65` | Calculators (Commercial, Personal, Decision Matrices) | Full screen | Money / Tools | `calculators` | No | `9` (`decide_compare`, `decide_pros_cons`, `money_break_even`...) | Generic tool fallback (`tools/calc_loan`); rich screen pending |
| `S66` | Calculator Result (Frame of S65) | Sub-page / frame | Money / Tools | `calculators/:type` | No | `0` (navigation/state) | Inline frame of `calculators` (`S65`) |
| `S34` | Decks (Study Flashcard Decks / Learn Home) | Full screen | Learn | `learn , learn/decks` | **YES** | `4` (`edu_lecture_capture`, `edu_past_paper`, `study_add_card`...) | Generic tool fallback (`tools/study_decks_list`); rich screen pending |
| `S35` | Review (SM-2 Spaced Repetition) | Full screen | Learn | `learn/review` | No | `2` (`study_due_cards`, `study_review_card`) | Generic tool fallback (`tools/study_due_cards`); rich screen pending |
| `S36` | Exam Plan (Revision Timeline) | Full screen | Learn | `learn/exam-plan` | No | `2` (`edu_timetable_slot`, `study_create_revision_plan`) | Generic tool fallback (`tools/study_exam_plan`); rich screen pending |
| `S36B` | Learning Goal (Goal, Tasks, Resources & Re-Plan) | Full screen | Learn | `learn/goal` | **YES** | `5` (`edu_goal_create`, `edu_goal_plan`, `edu_goal_progress`...) | Generic tool fallback (`tools/edu_goal_progress`); rich screen pending |
| `S37` | Teacher Live Quiz (Classroom Host Console) | Full screen | Learn | `learn/live-host` | No | `3` (`edu_group_study`, `edu_share_create`, `edu_share_state`) | Generic tool fallback (`tools/edu_quiz_create`); rich screen pending |
| `S38` | Join Code (6-Character PIN & QR Entry) | Full screen | Learn | `learn/join` | No | `3` (`edu_group_study`, `edu_share_create`, `edu_share_state`) | Generic tool fallback (`tools/edu_share_fetch`); rich screen pending |
| `S39` | Share / QR (Educational Package Distribution) | Full screen | Learn | `learn/share` | No | `3` (`edu_group_study`, `edu_share_create`, `edu_share_state`) | Generic tool fallback (`tools/edu_share_create`); rich screen pending |
| `S83` | Gradebook (Teacher Evaluation & Grade Release) | Full screen | Learn | `learn/gradebook` | No | `3` (`edu_grade_release`, `edu_gradebook_record`, `edu_parent_message_draft`) | Generic tool fallback (`tools/edu_submissions_list`); rich screen pending |
| `N25` | Learning Materials & Shared Resources (incl. YouTube transcript) | Full screen | Learn | `learn/materials` | No | `0` (navigation/state) | Generic tool fallback (`tools/edu_youtube_transcript`); rich screen pending |
| `N26` | Learning Material Detail / Editor | Full screen | Learn | `learn/material/:id` | No | `8` (`edu_lesson_plan`, `edu_marking_draft`, `edu_quiz_create`...) | Generic tool fallback; rich screen pending |
| `N27` | Take a Quiz / Answer Classroom Question | Full screen | Learn | `learn/quiz/:id` | No | `5` (`edu_past_paper`, `edu_quiz_create`, `edu_quiz_export_worksheet`...) | Generic tool fallback (`tools/edu_quiz_take`); rich screen pending |
| `N28` | Quiz Results and Review | Full screen | Learn | `learn/quiz/:id/results` | No | `3` (`edu_quiz_create`, `edu_quiz_export_worksheet`, `edu_quiz_mark`) | Generic tool fallback (`tools/edu_quiz_grade`); rich screen pending |
| `N29` | Assignment / Worksheet Preview & Output | Full screen | Learn | `learn/worksheet/:id` | No | `2` (`edu_assignment_plan`, `edu_worksheet`) | Generic tool fallback (`tools/edu_worksheet_make`); rich screen pending |
| `S68` | Student Helpers (Coaching, Socratic Tutor, STEM Solver) | Full screen | Learn | `learn/student-helpers` | No | `8` (`edu_course_track`, `edu_essay_coach`, `edu_homework_helper`...) | Generic tool fallback (`tools/edu_explain`); rich screen pending |
| `S69` | Teacher Helpers (Lesson Plans, Rubrics, Worksheets, Assignments) | Full screen | Learn | `learn/teacher-helpers` | No | `5` (`edu_grade_release`, `edu_gradebook_record`, `edu_lesson_plan`...) | Generic tool fallback (`tools/edu_lesson_plan`); rich screen pending |
| `S42` | Calendar | Full screen | Plan | `plan/calendar` | No | `16` (`calendar_add`, `calendar_detect_conflicts`, `calendar_external_add`...) | Generic tool fallback (`tools/calendar_list`); rich screen pending |
| `S15` | Event Detail / Editor | Full screen | Plan | `plan/event/:id` | No | `5` (`calendar_add`, `calendar_detect_conflicts`, `calendar_external_add`...) | Generic tool fallback (`tools/calendar_add`); rich screen pending |
| `S44` | Habits (Tracker, Streaks, Check-in) | Full screen | Plan | `plan/habits` | No | `7` (`edu_course_track`, `edu_skill_roadmap`, `habits_add`...) | Generic tool fallback (`tools/habits_list`); rich screen pending |
| `S45` | Trips (Travel Itinerary, Packing, Leave-by Routes) | Full screen | Plan | `plan/trips` | No | `6` (`travel_itinerary_add`, `travel_leave_now_check`, `travel_packing_update`...) | Generic tool fallback (`tools/travel_itinerary`); rich screen pending |
| `S47` | Opportunities | Full screen | Plan | `plan/opportunities` | No | `5` (`opportunities_check`, `opportunities_list`, `opportunities_mark`...) | Generic tool fallback (`tools/opportunities_list`); rich screen pending |
| `N04` | Tasks and Lists | Full screen | Plan | `plan/tasks` | No | `6` (`edu_assignment_plan`, `edu_goal_create`, `edu_goal_replan`...) | Generic tool fallback (`tools/tasks_list`); rich screen pending |
| `N05` | Task / List Item Detail | Full screen | Plan | `plan/task/:id` | No | `3` (`tasks_add`, `tasks_complete`, `tasks_list`) | Generic tool fallback (`tools/tasks_update`); rich screen pending |
| `N06` | Reminders and Watches | Full screen | Plan | `plan/reminders` | No | `5` (`shop_watchers_check`, `watchers_create`, `watchers_list`...) | Generic tool fallback (`tools/watchers_list`); rich screen pending |
| `N10` | Document and File Library | Full screen | Docs & Files | `docs` | No | `18` (`documents_list`, `documents_search`, `edu_lecture_capture`...) | Generic tool fallback (`tools/documents_list`); rich screen pending |
| `N11` | Document / File Detail and Preview | Full screen | Docs & Files | `docs/:id` | No | `7` (`documents_list`, `documents_search`, `files_create_document`...) | Generic tool fallback (`tools/documents_get`); rich screen pending |
| `S74` | Files & Spreadsheets | Full screen | Docs & Files | `files` | No | `7` (`documents_list`, `documents_search`, `files_create_document`...) | Generic tool fallback (`tools/files_list`); rich screen pending |
| `S40` | Templates and Invoices | Full screen | Make | `make/templates` | No | `9` (`documents_generated_list`, `profile_get`, `profile_update`...) | Generic tool fallback (`tools/templates_list`); rich screen pending |
| `S41` | Content Studio | Full screen | Make | `make` | No | `13` (`content_draft`, `content_find_images`, `content_list`...) | Generic tool fallback (`tools/content_list`); rich screen pending |
| `S70` | Content Helpers | Full screen | Make | `make/helpers` | No | `0` (navigation/state) | Generic tool fallback (`tools/content_draft`); rich screen pending |
| `S101` | Code studio | Full screen | Make & Code | `code , make/code` | No | `3` (`webcode_list`, `webcode_create`, `webcode_delete`) | Planned (`18 Nov` spec in `30`; Phase 2 build) |
| `S102` | Code project (play and edit) | Full screen | Make & Code | `code/:id , make/code/:id` | No | `3` (`webcode_get`, `webcode_update`, `webcode_check`) | Planned (`18 Nov` spec in `30`; Phase 2 build) |
| `S73` | Create an Image | Full screen | Make | `make/image` | No | `0` (navigation/state) | Generic tool fallback (`tools/image_generate`); rich screen pending |
| `S75` | Web Saves & Search | Full screen | Find | `find` | No | `10` (`web_crawl`, `web_download`, `web_downloads_list`...) | Generic tool fallback (`tools/web_search`); rich screen pending |
| `S63` | All Tools Hub | Full screen | Tools Hub | `tools` | **YES** | `291` direct (`/v1/tools`, `/v1/tools/{name}/run`) | Built (`screens/tools.js`; sync to `291` direct tools) |
| `S63-tool` | Generic Tool Page (`40-B` fallback) | Sub-page | Tools Hub | `tools/:name` | **YES** | `291` direct (`POST /v1/tools/{name}/run`) | Built (`screens/tools.js`) |
| `S64` | Look-ups | Full screen | Find | `find/lookups` | No | `1` (`edu_research_citations`) | Generic tool fallback (`tools/weather_current`); rich screen pending |
| `S67` | Time Tools | Full screen | Find | `find/time` | No | `9` (`add_working_days`, `countdown_to`, `plan_backwards`...) | Generic tool fallback (`tools/timezone_convert`); rich screen pending |

---

### 3.4 Canonical Overlays & Sheets Inventory (`53` Total)

#### A. File `30` Local Overlays (`O40–O52, O54, O56, O58, O59` — `17` Active Overlays)

Regenerated 1:1 from canonical definitions in `30-work-learn-money-plan-tools.md` (`lines 11–31`). Removed/unused IDs: `O53`, `O55`, `O57`.

| Overlay ID | Host Screen(s) | Canonical Overlay Title & Purpose | Route / Engine Action & Cancel Target | Prototype Mechanism | Direct Tools (`95` / `30`) |
|---|---|---|---|---|---|
| `O40` | `S25` | CSV product import sheet (paste/file input, `name`, `sku`, `barcode`, `cost`, `price`, `stock_qty` preview) | `POST /v1/shop/products/import-csv` -> refreshes `S25` (cancel -> `S25`, `D03`) | Sheet / drawer | `0` (`shop_csv_import` listed on `S25`/`N30`/`N32`) |
| `O41` | `S84, S85, N30, N32` | Shelf price & barcode labels sheet (product/category filter, qty, printable barcode + price preview) | `GET /v1/shop/labels` -> closes to origin (`S84`, `S85`, `N30`, or `N32`) | Sheet / preview | `0` (`shop_labels_get` listed on `S25`/`N32`) |
| `O42` | `S24` | POS tender & payment sheet (Cash, Card, Debtor Credit, Transfer, Split, coupon input, change due) | `POST /v1/shop/sales` -> opens `N31`; or `POST /v1/shop/carts/hold` -> `S88` (cancel -> `S24` cart kept) | Bottom sheet | `0` |
| `O43` | `S25, S85, N33` | Stock adjust, batch stock-in & PO receive sheet (qty delta, received/damaged, lot #, expiry, reason) | `POST /v1/shop/products/stock` (`S25`), `POST /v1/shop/batches` (`S85`), or `POST /v1/shop/purchase-orders/{po_id}/receive` (`N33`) | Sheet / drawer | `0` |
| `O44` | `N33` | Purchase order & supplier editor sheet (supplier fields, draft PO lines, costs, submit via `O-CONFIRM`) | `POST /v1/shop/suppliers`, `POST / PATCH /v1/shop/purchase-orders`, `POST .../submit` -> refreshes `N33` | Sheet / drawer | `0` |
| `O45` | `S24, S26` | Customer & debtor repayment drawer (customer search/credit limit/history, repayment amount) | `GET / POST /v1/shop/customers`, `GET .../history`, `POST .../pay` -> returns `S24` or refreshes `S26` | Drawer / sheet | `0` |
| `O46` | `S23, S84, N32` | Register shift open/close & Z-report drawer (opening float `open`, counted cash & Z-report `close`) | `POST /v1/shop/shifts/open` or `POST /v1/shop/shifts/close` -> refreshes origin (`S23`, `S84`, `N32`) | Drawer / confirm | `0` |
| `O47` | `S84` | Shop expense entry sheet (amount cents, category, payee, date, payment method, `steer.finance` sync flag) | `POST /v1/shop/expenses` -> refreshes `S84` / `S23` KPIs (cancel -> `S84`, `D03`) | Sheet | `0` |
| `O48` | `S32` | Monthly category budget editor (category / `__total__`, monthly cap input, utilization meter) | `PUT /v1/finance/budgets` -> refreshes `S32` (cancel -> `S32`, `D03`) | Sheet | `1` (`finance_set_budget`) |
| `O49` | `S32` | Recurring bill & subscription editor (bill title/provider, amount, cadence, due date, mark-paid toggle) | `POST /v1/finance/bills` -> saves watcher & refreshes `S32` (cancel -> `S32`, `D03`) | Sheet | `1` (`finance_add_recurring_bill`) |
| `O50` | `S34, N26` | Study deck & flashcard builder sheet (deck title/subject/exam date or front/back/tags card editor) | `POST /v1/study/decks` (`S34` -> opens `N26`) or `POST /v1/study/cards` (`N26` -> refreshes deck) | Sheet / modal | `0` |
| `O51` | `N26` | Quiz & learning material item editor (question prompt, options/key, rubric/points; single-item `PATCH` is `GAP`) | `POST /v1/education/quizzes` or `POST /v1/study/quizzes` -> refreshes `N26` | Sheet / drawer | `0` |
| `O52` | `S36` | Exam revision plan wizard (exam name, target date, linked deck picker, daily study minutes) | `POST /v1/study/plans` -> builds spaced sessions & refreshes `S36` | Wizard sheet | `0` |
| `O54` | `S83, S69` | Gradebook cell & rubric matrix editor (attendance, score/max on `S83`; rubric levels on `S69`; release via `O-CONFIRM`) | `POST /v1/education/gradebook` (`S83`) or `POST /v1/education/marking-draft` (`S69`) -> refreshes origin | Editor sheet | `0` |
| `O56` | `S44` | Habit creator & check-in sheet (title, `daily`/`weekly` cadence, target, reminder hour, `GET /v1/habits/stats`) | `POST /v1/habits` or `POST /v1/habits/{habit_id}/log` -> refreshes `S44` | Sheet | `0` |
| `O58` | `N11` | Document title & metadata sheet (read-only size/type/licence, proposed title/tags; `PATCH` edit = `GAP`, delete via `O-CONFIRM`) | `GET /v1/documents/{document_id}`, `DELETE /v1/documents/{document_id}` -> closes to `N11` | Sheet | `0` |
| `O59` | `S74, S75` | Web table to spreadsheet converter (HTML table preview, `.xlsx` title, selected table/columns) | `GET /v1/search/page/tables`, `POST /v1/search/page/tables/spreadsheet` -> opens/saves in `N10` / `S74` | Converter sheet | `0` |

#### B. Complete System Overlays Summary (`53` Active)
- **Shared Overlays (`01-NAVIGATION.md §5`, `16` active):** `O-FIND` (Ask-bar finder), `O-SCAN` (Smart scan), `O-NEXT` (Next actions for a record), `O-PLAN` (STEER's editable to-do list), `O-ASK` (Answer STEER's question), `O-KEY` (Add AI key with guide), `O-PERM` (Permission rationale), `O-CONFIRM` (Final exact-payload confirm `?confirm=true`), `O-SHARE` (Share / QR / nearby / export), `O-TOOLACTIONS` (Standard actions `⋮` menu), `O-ATTACH` (Chat composer attachment picker), `O-MODEL` (Model picker `/model`), `O-PINS` (Edit pinned tools), `O-REMIND` (Reminder create/snooze/resolve), `O-SETUPQ` (Deferred setup questions), `O-TASK` (New/edit task sheet). *Retired: `O-INBOX`.*
- **File `10` Local Sheet (`1`):** `S20` (Edit before approving sheet).
- **File `20` Local Overlays & Legacy Sheet (`18 + 1 = 19`):** `O20`..`O28`, `O30`..`O38` (`O29` unused) + `S91` (Business chooser legacy sheet).
- **File `30` Local Overlays (`17`):** `O40–O52, O54, O56, O58, O59` itemized above (`O53`, `O55`, `O57` removed).

---

### 3.5 Prototype Display States (`P-*`) vs Canonical Global States (`G01–G12`)

Prototype display states are strictly prefixed **`P-*`** so they never collide with canonical app-wide gates and recovery states **`G01–G12`** in `01-NAVIGATION.md §4`:

#### A. Per-Screen Prototype UI Display States (`P-LOADING`..`P-PERMISSION`)
- **Loading (`P-LOADING`):** `.sk` / `.skeleton-block` shimmer skeleton blocks (no full-screen blocking spinners).
- **Empty (`P-EMPTY`):** Empty state panel explaining what belongs here and offering the primary action or tool that populates the screen.
- **Offline (`P-OFFLINE`):** Top banner or inline card stating what continues working on-device offline (`01` / `G05`) and what waits until connected (`G06`).
- **Error / Retry (`P-ERROR`):** Plain-English explanation + single `Try again` or `Check status` action (maps to `G09` / `G12` depending on route failure).
- **No Permission (`P-PERMISSION`):** Inline permission row / rationale (`O-PERM`) explaining why hardware or OS permission is required + `Allow` action (distinguished from `G07` role permission denial).
- **Not Confirmed (`P-NOT-CONFIRMED` / `UX-STANDARDS §3` -> `G10`):** `outcome: 'unknown'` settles strictly to `? Not confirmed · Check status` (never a synthetic success checkmark).

#### B. Canonical Global States (`G01–G12` from `01-NAVIGATION.md §4`)
- `G01` Activation needed (never online) · `G02` Check in needed (offline lease expired / clock moved) · `G03` Update required · `G04` Account suspended · `G05` Offline banner (top) · `G06` Needs internet (inline on online-only actions) · `G07` No permission (role) · `G08` Removed or not found · `G09` Busy, wait N seconds (`429`) · `G10` Outcome not confirmed · `G11` Service not set up (`N14` / `N18` / `N19` / `S28` / `S76`) · `G12` Something broke (request ID shown).

#### C. Allowed Comparison Sub-Pages & State Showcase Routes
- **`data-screen="P-STATES"`** (`?pstate=loading|empty|offline|error|permission` or `states` route): dedicated prototype display-state showcase route (non-colliding `P-*` replacement).
- **`data-screen="S27-appearance"`** (`settings/appearance`): canonical Accessibility & Version Picker sub-page (`100%`/`200%` reflow, reduced motion, high-contrast outlines, theme switcher).
- **`data-screen="S27-detail"`** (`settings/x/:t` or `settings/:section`): generic Settings sub-page fallback for non-core settings rows in comparison prototypes.
