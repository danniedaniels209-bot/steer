# STEER UX/UI Specification — Part 4: Personal Organization, Study/Classroom & Shop Operations (`S23–S26, S32, S34–S37, S42–S47, S83–S90, N17–N21, N25–N33`)

**Author:** ANTIGRAVITY (Independent UX/UI Version)  
**Date:** 16 November 2026  
**Scope:** Full per-screen, per-control, and connection specifications for:
- **Area 6:** Personal Organization, Money, Calendar, Email, Contacts & Opportunities (`S32, S42–S47, N17–N21` — 12 full pages)
- **Area 7:** Study, Classroom & Teacher Workflows (`S34–S37, S83, N25–N29` — 10 full pages)
- **Area 8:** Shop Operations & Point of Sale (`S23–S26, S84–S90, N30–N33` — 15 full pages including `S23 Shop` tab root)

---

## 1. Area 6 — Personal Organization, Money, Calendar, Email, Contacts & Opportunities

### `S32` — Money Overview *(Full Page — Active #41)*
- **Purpose:** Track monthly spending against budget, category breakdowns, upcoming recurring bills, and bank statement imports (`GET /v1/finance/report`, `GET /v1/finance/expenses`, `GET /v1/finance/budgets`, `GET /v1/finance/bills`, plus offline sync mirror for `expenses`, `budgets`, `bills`).
- **Visual & Content Description:**
  - Uses a clean **Precision Ledger & Ring Dashboard** layout (inspired by `ROOUNE` metric clarity rather than a chat-centric layout).
  - Header: `Back` (`→ S63` or `S11`), title `"Money"`, month switcher `‹ NOVEMBER 2026 ›` (`Bebas Neue`), `Export Excel` icon (`→ S74`).
  - **Hero Budget Card:** `Bebas Neue 38pt` numeral `128,400` / `OF 200,000 BUDGET (64%)` with brushed silver progress ring + category breakdown bars (`Shop supplies 46,000`, `Food 22,300`, `Transport 18,500`, `Bills 14,500`, `Other`).
  - **Upcoming Bills Card:** Rows (`Electricity · 14,500 · Due Mon`, `Internet · 12,000 · Due Thu`).
- **Every Control, Exact Action & Destination:**
  1. `Add expense` primary silver button: Opens **`S33 Add Expense Sheet`** (`POST /v1/finance/expenses` / `expenses` sync table).
  2. `Scan receipt` secondary button: Opens camera/picker → `POST /v1/ocr/scan` → **`S18 Scan Result Sheet`** → saves expense (`POST /v1/finance/expenses` or `POST /v1/shop/receipts/stock-in` with `ocr_scan_id` so retries never duplicate the expense; `SCREEN-MAP.md:136`).
  3. `Import statement (CSV)` button: Opens file picker (`POST /v1/finance/import-csv` with `CsvImportIn: { csv_text, currency, negative_is_expense }`) with preview of parsed rows before committing.
  4. `Manage budgets & bills` button: Opens **`SH04 Bill / Budget Editor Sheet`** (`PUT /v1/finance/budgets`, `POST /v1/finance/bills`).
  5. Expense or Bill row tap: Opens `S33` (`PATCH /v1/finance/expenses/{expense_id}` or `DELETE /v1/finance/expenses/{expense_id}`) or `SH04`. **Honest boundary:** Recording an expense or bill updates STEER's ledger; STEER never initiates live bank transfers (`SCREEN-MAP.md:139, 162`).

---

### `S42` — Calendar Day & Schedule *(Full Page — Active #42)*
- **Purpose:** Day/week schedule view with conflict detection (`GET /v1/calendar/conflicts`), free-time finder (`GET /v1/calendar/free`), and STEER-planned study/work blocks (`GET /v1/calendar/events`, `events` sync table).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63`, `S11`, or `S27`.
  2. Horizontal 7-day strip + Date picker: Switches active day.
  3. **Clash Warning Pill (`! Clash: 2 events at 10:00` from `/v1/calendar/conflicts`):** Jumps directly to the overlapping time slot and offers `"Reschedule"` (`→ SH03`).
  4. `Free time` top-right button: Queries `GET /v1/calendar/free`, highlights open 30m/60m slots today, and offers `"Schedule a task"` (`→ SH03`).
  5. `Calendar sync / setup` icon button: Opens `SH03` calendar connection tab (`GET/POST /v1/calendar/accounts`, `POST /v1/calendar/accounts/{account_id}/sync`, `DELETE /v1/calendar/accounts/{account_id}`) or `N14 Connected services hub`.
  6. Event block tap (`11:30 Client call, Amara`): Navigates to **`S15 Event detail with leave-by`**.
  7. `+` Floating button: Opens **`SH03 Event Editor Sheet`** (`POST /v1/calendar/events`).

---

### `S43` — Email Inbox Summary *(Full Page — Active #43)*
- **Purpose:** AI-triaged synced inbox message list, thread summaries, and follow-up tracker (`GET /v1/email/accounts`, `GET /v1/email/messages`, `POST /v1/email/sync`, `GET /v1/email/followups`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63`, `S11`, or `S27`.
  2. Account / Setup pill (`dan@musaprints.com` or `No inbox connected` from `GET /v1/email/accounts`):
     - If no IMAP account is connected, shows an honest empty state card `"Connect your email inbox (IMAP) or use Forward-to-STEER"` with buttons `Connect Inbox (IMAP) → N18` and `Forward-to-STEER Address → N20`.
  3. `Sync now` icon button: Calls `POST /v1/email/sync` (`SyncIn: { account_id, limit, folder, store_body, summarize }`) and refreshes message list.
  4. **Summary Card (`Summary of 23 new emails`):** Bullet links filter or jump to `2 clients need replies (drafted) → S19/S79`, `1 invoice paid`.
  5. **Thread / Message Row Tap (`Amara · Wants the revised quote · [REPLY DRAFTED]`):** Navigates to **`N17 Email thread`**.
  6. **`Waiting for replies` Card (`GET /v1/email/followups` — `Bayo · no reply for 5 days`):** `Follow up` button calls `POST /v1/email/draft-reply` and opens **`S71 Message composer`** pre-filled with a polite follow-up to Bayo.

---

### `N17` — Email Thread Detail *(Full Page — Active #44)*
- **Purpose:** Read synced email thread messages (`GET /v1/email/messages?thread_id=...`), generate or inspect STEER's thread summary (`POST /v1/email/threads/{thread_id}/summarize`), reply via `S71` (`POST /v1/email/draft-reply`), or extract commitments (`POST /v1/email/extract`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S43 Email inbox`.
  2. `STEER Thread Summary [USES AI]` card: Displays or triggers `POST /v1/email/threads/{thread_id}/summarize`. (Note: If the IMAP account was synced with `store_body: false`, displays the stored snippet/summary and offers `"Sync full message body"` via `POST /v1/email/sync { store_body: true }`.)
  3. `Reply / Edit Draft` primary button: Calls `POST /v1/email/draft-reply` (or opens existing draft) in **`S71 Message composer`** (if no SMTP sender is configured yet on `GET /v1/outbound/smtp`, `S71` links to `N19` while preserving the draft; `SCREEN-MAP.md:140`).
  4. `Extract Tasks & Watchers [USES AI]` button: Calls `POST /v1/email/extract` (`ExtractIn: { message_id, thread_id, create_tasks, create_watchers }`) and links to created items in `N04` / `N06`.
  5. `Set Reminder` button: Opens `SH02 Reminder sheet` (`POST /v1/watchers` → `N06`).

---

### `N18` — Inbox Account Setup (IMAP) *(Full Page — Active #45)*
- **Purpose:** Connect, sync, or disconnect the user's personal inbound IMAP mailbox (`GET /v1/email/accounts`, `POST /v1/email/accounts`, `DELETE /v1/email/accounts/{account_id}`), with an inline app-password guide (`GET /v1/ai/key-guides?provider=gmail` or `outlook`) directly next to the password paste field.
- **Every Control, Exact Action & Destination:**
  1. `Back` / `Cancel` button: Returns to `N14 Connected services` or `S43 Email inbox`.
  2. **Provider Quick-Select (`Gmail` · `Outlook / Microsoft` · `Other`):** Pre-fills IMAP host/port/SSL defaults (`imap.gmail.com:993`, `outlook.office365.com:993`) and switches the inline guide (`GET /v1/ai/key-guides?provider=gmail|outlook`); supports `?provider=gmail|outlook` entry from missing-email prompts.
  3. Fields (`AccountCreateIn`): `Label` (`Primary Inbox`), `Email address`, `IMAP host`, `Port` (`993`), `Use SSL` (`true`), `Username`, `Password / App password` (stored encrypted on server; never echoed back), **Inline App-Password Guide Card next to the password field** (`needed_for`, `cost`, external `url` link to Google/Microsoft security page, numbered `steps[]` including 2-Step Verification and Outlook work/school account note), and `Store message bodies` switch (`store_body`).
  4. `Save & Sync IMAP` primary button: Calls `POST /v1/email/accounts` followed by `POST /v1/email/sync`, and navigates to `S43 Email inbox`.
  5. `Disconnect inbox` destructive button: Confirms and calls `DELETE /v1/email/accounts/{account_id}`.

---

### `N19` — Email Sending Setup (SMTP) *(Full Page — Active #46)*
- **Purpose:** Configure, test, and manage the user's personal outbound SMTP sender (`GET /v1/outbound/smtp`, `PUT /v1/outbound/smtp`, `POST /v1/outbound/smtp/test`, `DELETE /v1/outbound/smtp`), showing the matching Gmail/Outlook app-password guide (`GET /v1/ai/key-guides?provider=gmail|outlook`) inline right next to the app-password paste field.
- **Every Control, Exact Action & Destination:**
  1. `Back` / `Cancel` button: Returns to `N14` or **`S71 Message composer` with the user's draft intact**.
  2. **Provider Quick-Select (`Gmail` · `Outlook / Microsoft` · `Other`):** Pre-fills SMTP host/port/TLS defaults and binds the inline `email_password` guide (`GET /v1/ai/key-guides?provider=gmail|outlook`); supports `?provider=gmail|outlook` links.
  3. Fields (`SMTPIn`): `From email`, `SMTP host`, `Port` (`465` for `tls_mode: 'ssl'` or `587` for `tls_mode: 'starttls'` — plaintext fallback prohibited per `docs/OUTBOUND-MESSAGES.md`), `Username`, `App password` + **Inline App-Password Guide Card directly beside the paste field** (`url` link button, `steps[]`, 2-Step Verification steps, and work/school account note for Outlook).
  4. `Save & Test SMTP` primary button: Calls `PUT /v1/outbound/smtp` and `POST /v1/outbound/smtp/test`; if entered from `S71`, returns directly to `S71` so the user can finish sending their preserved draft!
  5. `Disconnect sender` destructive button: Calls `DELETE /v1/outbound/smtp` and shows link to `N21` for any existing outbound deliveries.

---

### `N20` — Forward-to-STEER Controls and History *(Full Page — Active #47)*
- **Purpose:** Manage the user's dedicated inbound forwarding address (`GET /v1/inbound/address`, `POST /v1/inbound/address`, `POST /v1/inbound/address/rotate`, `PATCH /v1/inbound/address`, `GET /v1/inbound/messages`, `GET /v1/inbound/messages/{message_id}`, `DELETE /v1/inbound/messages/{message_id}`; `docs/INBOUND-EMAIL.md`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N14 Connected services` or `S43`.
  2. **Forwarding Address Card (`JetBrains Mono`):** `Create address` (`POST /v1/inbound/address`), `Copy address`, `Rotate address` (`POST /v1/inbound/address/rotate` with confirmation sheet), and `Enabled` switch (`PATCH /v1/inbound/address`).
  3. `Standing instruction for forwarded emails` input (`AddressPatch.instruction`, max 1500 chars): e.g., `"Summarize invoices, extract tasks, and draft replies"` + `Save` (`PATCH /v1/inbound/address`).
  4. **Forwarded Processing History List (`GET /v1/inbound/messages`):** Shows each received forwarded email (`sender`, `subject`, `status`). Tapping a row calls `GET /v1/inbound/messages/{message_id}` and links to the created **`N11 Document`** or **`N09 Run detail`**, with `Delete record` (`DELETE /v1/inbound/messages/{message_id}`).

---

### `N21` — Message Delivery Detail *(Full Page — Active #48)*
- **Purpose:** Inspect the real outbound queue and provider delivery state of sent messages (`GET /v1/outbound/deliveries`, `GET /v1/outbound/deliveries/{delivery_id}`, `POST /v1/outbound/deliveries/{delivery_id}/cancel`; `docs/OUTBOUND-MESSAGES.md`) without ever blindly auto-resending an `unknown` outcome.
- **Visual & Content Description:**
  - Displays Recipient, Channel (`Email / SMS / WhatsApp`), Subject/Body snapshot, `draft_id`, timestamps, and authoritative status badge:
    - `queued` / `sending` (`[IN QUEUE]`)
    - `sent` / `accepted` (`[ACCEPTED BY PROVIDER]`)
    - `failed` (`[FAILED BEFORE SEND — SAFE TO RETRY]`)
    - `unknown` (`[INTERRUPTED AFTER CONNECTION — CHECK RECIPIENT BEFORE RESENDING]`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S71`, `S19/S21`, or `S30`.
  2. `Refresh status` button: Re-queries `GET /v1/outbound/deliveries/{delivery_id}`.
  3. `Cancel queued send` button (only when `status === 'queued'`): Calls `POST /v1/outbound/deliveries/{delivery_id}/cancel`.
  4. `Retry send` button (enabled **only** when `status === 'failed'`; replaced when `status === 'unknown'` by an explicit warning `"Delivery was interrupted after contacting the server. Check your Sent folder or recipient before creating a new draft"` + `"Open as new draft in S71"`). **Why:** Prevents duplicate emails/messages when a network drop happened mid-SMTP acceptance (`SCREEN-MAP.md:98`).

---

### `S44` — Habits *(Full Page — Active #49)*
- **Purpose:** Daily habit checklist, streak counter, and consistency logs (`GET /v1/habits`, `POST /v1/habits`, `GET /v1/habits/stats`, `POST /v1/habits/checkin`, `POST /v1/habits/{habit_id}/log`, `GET /v1/habits/{habit_id}/logs`, `PATCH /v1/habits/{habit_id}`, `DELETE /v1/habits/{habit_id}`, plus `habits` sync table).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63` or `S11`.
  2. Habit row check circle (`44×44pt`): Logs completion (`POST /v1/habits/{habit_id}/log` / local SQLite sync queue) and refreshes stats (`GET /v1/habits/stats`).
  3. Habit row tap: Opens **`SH05 Habit Editor Sheet`** (`PATCH /v1/habits/{habit_id}` or `DELETE /v1/habits/{habit_id}`).
  4. `+ Add habit` primary button: Opens `SH05 Habit Editor Sheet` (`POST /v1/habits`).

---

### `S45` — Trip and Packing *(Full Page — Active #50)*
- **Purpose:** Manage travel itineraries, route/leave-now estimates, destination weather preview, and interactive packing checklists (`GET/POST /v1/travel/trips`, `GET /v1/travel/trips/{trip_id}`, `PATCH /v1/travel/trips/{trip_id}/status`, `POST /v1/travel/trips/{trip_id}/itinerary`, `POST /v1/travel/trips/{trip_id}/packing`, `POST /v1/travel/trips/{trip_id}/packing/generate`, `PATCH /v1/travel/packing/{item_id}`, `GET /v1/travel/route`, `POST /v1/travel/leave-now/check`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63` or `S11`.
  2. Trip switcher / `+ New trip` header button: Switches between trips or creates one (`POST /v1/travel/trips`).
  3. **Weather Strip (`31°/22° · Rain 60%`):** Tapping opens `S64 Look-ups` for the destination city.
  4. **Itinerary Card:** Rows (`Thu 07:30 Flight`, `Thu 14:00 Set up stand`); tapping `+ Add item` calls `POST /v1/travel/trips/{trip_id}/itinerary` (`sync_to_calendar: true`).
  5. **Packing List Card:** Checkboxes call `PATCH /v1/travel/packing/{item_id}` (`{ packed: true|false }`); `+ Add item` calls `POST /v1/travel/trips/{trip_id}/packing`; `Generate packing list` button calls `POST /v1/travel/trips/{trip_id}/packing/generate`.

---

### `S46` — Contacts *(Full Page — Active #51)*
- **Purpose:** Personal and business CRM (`GET/POST /v1/contacts`, `GET /v1/contacts/stale`, `GET /v1/contacts/{contact_id}`, `POST /v1/contacts/{contact_id}/interactions`, `POST /v1/contacts/import`, plus `contacts` SQLite sync table for updates/deletes).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63`, `S11`, or `S23`.
  2. Search bar + Filter chips: `All` · `Clients` · `Suppliers` · `Family` · `Out of touch` (`GET /v1/contacts/stale`).
  3. Contact row tap (`Amara · Client · last spoke 3 days ago`): Opens **`SH06 Contact Detail / Editor / Interaction Sheet`** with quick actions:
     - `Message` (`→ S71 Message composer` pre-filled with contact)
     - `Log interaction` (`POST /v1/contacts/{contact_id}/interactions`)
     - `View shop credit` (`→ S26 Who owes me` if customer has balance)
     - `Edit / Delete contact` (via `contacts` SQLite sync queue).
  4. `+ Add contact` button: Opens `SH06 Contact Editor Sheet` (`POST /v1/contacts`).
  5. `Import contacts` secondary button: Opens `SH06` CSV import step (`POST /v1/contacts/import`; imported contacts never inherit automated outreach without user review; `docs/NEARBY.md:73`).

---

### `S47` — Opportunities *(Full Page — Active #52)*
- **Purpose:** Matched jobs, freelance gigs, grants, and tenders (`GET /v1/opportunities`, `POST /v1/opportunities/{opp_id}/status`, `GET/POST /v1/opportunities/watches`, `PATCH /v1/opportunities/watches/{watch_id}`, `POST /v1/opportunities/check`; no fabricated scholarships; `CHATGPT-SCREENS-PROMPT.md:417`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63` or `S11`.
  2. Segmented control: `New (4)` · `Saved` · `Applied` · `Dismissed` + `Check now` icon (`POST /v1/opportunities/check`).
  3. Opportunity card actions (`POST /v1/opportunities/{opp_id}/status`):
     - `Save` (`status: 'saved'`), `Applied` (`status: 'applied'` + offers `"Add deadline reminder → SH02"`), `Dismiss` (`status: 'dismissed'`).
     - `Tailor CV / Cover Letter` chip: Opens **`S40 Templates`** pre-filled with this opportunity's role details.
  4. `Watching keywords` footer bar (`GET/POST /v1/opportunities/watches`, `PATCH /v1/opportunities/watches/{watch_id}`): Tapping opens **`N06 Reminders and watches`** to edit watched terms.

---

## 2. Area 7 — Study, Classroom & Teacher Workflows

### `S34` — Study Decks *(Full Page — Active #53)*
- **Purpose:** Spaced-repetition flashcard deck hub (`GET /v1/study/decks`, `POST /v1/study/decks`, `GET/DELETE /v1/study/decks/{deck_id}`, `GET /v1/study/cards`, `study` sync table) with exam countdown banner.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63`, `S11`, or `S27`.
  2. `Exam countdown banner` (`Exam in 6 days · Biology`): Tapping opens **`S36 Exam plan`**.
  3. Deck tile tap (`Chapter 4: Cells · 18 due` from `GET /v1/study/decks/{deck_id}`): Opens **`S35 Flashcard review`** for that deck, or deck/card editor (`POST /v1/study/cards`, `DELETE /v1/study/decks/{deck_id}`) in `N26`.
  4. `Review 22 due cards` primary silver button: Starts **`S35 Flashcard review`** across due cards (`GET /v1/study/cards`).
  5. `Make a quiz / deck from notes [USES AI]` secondary button: Calls `POST /v1/study/quizzes` (`QuizGenerateIn`) or `POST /v1/education/quizzes` (`QuizCreateIn`) and navigates to **`N25 Learning materials`** / **`N26`**.
  6. `Join class with code` header pill: Opens **`S38 Join with Code Sheet`**.

---

### `S35` — Flashcard Review *(Full Page — Active #54)*
- **Purpose:** Focused spaced-repetition card review session (`POST /v1/study/cards/{card_id}/review` taking `CardReviewIn: { quality: int }` where `quality` is `0..5`).
- **Every Control, Exact Action & Destination:**
  1. `Close ×` button (`top-left`): Saves completed card ratings so far and returns to `S34` or `N26`.
  2. **Center Glass Flashcard (`Tap to flip`):** Toggles between Question front and Answer back.
  3. **4 Spaced-Repetition Rating Buttons (revealed after flip, mapped to `quality: 0..5`):**
     - `Again (1m → quality: 1)` · `Hard (10m → quality: 3)` · `Good (1d → quality: 4)` · `Easy (4d → quality: 5)` — calls `POST /v1/study/cards/{card_id}/review`, schedules next review interval, and advances to `card + 1` (or shows session summary with `"Back to Study → S34"` when `18/18` complete).

---

### `S36` — Exam Plan *(Full Page — Active #55)*
- **Purpose:** Day-by-day revision schedule tailored around the user's calendar/shop shifts, plus weak-topic mastery bars (`GET /v1/study/plans`, `POST /v1/study/plans` with `RevisionPlanCreateIn: { exam_name, exam_date, deck_id, daily_minutes }`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S34 Study decks`.
  2. Day session row tap (`Sat 14 · Chapter 4 cards · 25 min`): Starts **`S35 Flashcard review`** or **`N27 Practice quiz`** for that topic.
  3. Weak topic row (`Osmosis · 42%`): Tapping `"Practice weak topic"` opens **`N27`** or **`S68 Study helpers`**.
  4. `Regenerate / New plan` button: Calls `POST /v1/study/plans` and updates calendar blocks (`S42`).

---

### `N25` — Learning Materials and Shared Resources *(Full Page — Active #56)*
- **Purpose:** Library of study notes, decks (`GET /v1/study/decks`), quizzes (`GET /v1/study/quizzes`, `GET /v1/education/quizzes/{quiz_id}`), and classroom shares (`GET /s/{code}`, `GET /v1/shares/{code}/state`, `POST /v1/shares/import`, plus offline nearby copies from `classroomCopies(store, userId)` in `mobile/src/nearby/classroom.ts`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S34`, `S68`, or `S69`.
  2. Segmented tabs: `My Materials` · `Shared with Me / Class` · `Offline Nearby Copies`.
  3. `Join with Code / Nearby` button: Opens **`S38 Join with Code Sheet`** (`POST /v1/shares/{code}/join`).
  4. `+ New Material / Share` button: Opens picker from `N10 Documents` or creates a new quiz/share in **`N26`** (`POST /v1/shares` or `POST /v1/education/quizzes`).
  5. Material row tap:
     - If user is owner or admitted member (`status === 'joined'`): Opens **`N26 Learning material detail/editor`** (or `N27` if it is an active quiz/exam).
     - **Admission Privacy Contract (`Loophole #8` fix; `USER-FLOW-LOOPHOLES-2026-11-16.md:107–117`):** If share (`join_rule: 'approval'`) requires teacher approval and student is still `pending`, shows only discovery title + `[WAITING FOR TEACHER ADMISSION]` state without exposing protected body/questions!

---

### `N26` — Learning Material Detail / Editor *(Full Page — Active #57)*
- **Purpose:** View or edit a study material item or classroom share (`GET /v1/education/quizzes/{quiz_id}`, `POST /v1/shares`, `PATCH /v1/shares/{code}`, `GET /v1/shares/{code}/bundle`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N25`, `N11`, `S68`, or `S69`.
  2. Content editor (for owner/teacher): Edit title, notes sections, cards (`POST /v1/study/cards`), or share payload (`PATCH /v1/shares/{code}` with `ShareUpdateIn: { payload_patch }`) — separates private `sealed_answers` from public student question payload per `Loophole #2` fix (`USER-FLOW-LOOPHOLES-2026-11-16.md:35–45`).
  3. Action bar:
     - `Practice Flashcards` (`→ S35`)
     - `Take Quiz` (`→ N27`)
     - `Host Live Class Quiz` (teacher → `S37`)
     - `Share (Code / QR / Nearby)` (`→ S39 Share sheet` calling `POST /v1/shares` or `GET /v1/shares/{code}/bundle`)
     - `Turn into Worksheet` (`POST /v1/education/quizzes/{quiz_id}/worksheet` → `N29`)
     - `Export PDF / Word` (`→ S74 Make a file`).

---

### `S37` — Live Class Quiz (Teacher Host) *(Full Page — Active #58)*
- **Purpose:** Teacher-hosted live quiz over a classroom share (`POST /v1/shares`, `PATCH /v1/shares/{code}`, `GET /v1/shares/{code}/state`) OR offline local Wi-Fi via `NearbyClassroom` (`mobile/src/nearby/classroom.ts:18–64`).
- **Visual & Content Description:**
  - Header: `Bebas Neue` kicker `BIOLOGY · SS2 · LIVE`, title `"Class Quiz"`, connection mode badge (`[ONLINE CODE: K7M4QX]` or `[LOCAL WI-FI · UP TO 8 PAIRED STUDENTS · NO INTERNET]`).
  - Question stage: `Q6 OF 10`, timer pill `00:14`, question prompt, 4 choice bars with live student response counts (`A: 3`, `B: 24 ✓`, `C: 4`, `D: 1`), and student admission/response status.
- **Every Control, Exact Action & Destination:**
  1. `Close / End quiz` button (`top-left`): Confirms ending live session; transitions to **`N28 Quiz results and review`** (or `S83 Gradebook`).
  2. `Admit students / Manage roster` pill: Opens **`SH19 Classroom Admission & Roster Sheet`** (`POST /v1/shares/{code}/members` with `ShareApproveIn: { user_id, approve }`; revoked/rejected students cannot auto-rejoin via code per `Loophole #7` fix; `USER-FLOW-LOOPHOLES-2026-11-16.md:95–105`).
  3. `Share join code / QR` button: Opens **`S39 Share Sheet with QR`**.
  4. `Pause / Reveal Answer` secondary button & `Next question` primary silver button (`nearbyClassroom.ask(question)` in local Wi-Fi mode or `PATCH /v1/shares/{code}` live state advance).
- **Honest Source-Backed Limit:** Local Wi-Fi `NearbyClassroom` supports up to **8 paired students** in the foreground on the same LAN/hotspot and is distinct from the server share/gradebook engine (`docs/NEARBY.md:14`). The UI displays `[LOCAL WI-FI QUIZ · MAX 8 PAIRED PHONES]` when running offline.

---

### `N27` — Take a Quiz or Answer a Classroom Question (Student) *(Full Page — Active #59)*
- **Purpose:** Student quiz/exam runner (`POST /v1/shares/{code}/submit` with `ShareSubmitIn`, `POST /v1/education/quizzes/{quiz_id}/mark` with `QuizMarkIn`, or `nearbyClassroom.answer(choice)`).
- **Every Control, Exact Action & Destination:**
  1. `Exit ×` button: If answers are unsubmitted, opens confirmation prompt `"Leave quiz? Unsubmitted answers will not be scored"`; returns to `N25` or `S34`.
  2. **Role & Seal Enforcement (`Loopholes #2 & #6`):**
     - If user's share role is `viewer` (`permission_default: 'viewer'`), displays a clear banner `"Read-only view · Your role is Viewer, so answer submission is disabled"` (`USER-FLOW-LOOPHOLES-2026-11-16.md:83–93`).
     - During a sealed exam (`exam_answers_sealed: true` before `window_ends_at`), question payloads contain zero answer keys, rubrics, or explanations (`Loophole #2`).
  3. Option tiles (`A, B, C, D` or short answer): Selects answer.
  4. `Submit answer` / `Finish quiz` primary silver button: Calls `POST /v1/shares/{code}/submit` (or `POST /v1/education/quizzes/{quiz_id}/mark` for standalone quizzes) once per intended action and routes to **`N28 Quiz results and review`**.

---

### `N28` — Quiz Results and Review *(Full Page — Active #60)*
- **Purpose:** Inspect quiz scores, per-question explanations, and weak-topic follow-ups (`GET /v1/shares/{code}/state`, `GET /s/{code}`, or `POST /v1/education/quizzes/{quiz_id}/mark` response).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N25`, `S34`, or `S37`.
  2. **Sealed Exam Window State (when `exam_answers_sealed: true` prior to `window_ends_at`):** Shows `"Your submission is recorded. Solutions and sealed answers unlock after the exam window ends (window_ends_at)."` (Note: timed exam answer unsealing is governed by the share's `window_ends_at` window policy, distinct from `edu_grade_release`.)
  3. **Unsealed / Completed State:** Score hero (`Bebas Neue 38pt` `84% · 8 / 10`), question-by-question breakdown (`Your answer` vs `Correct answer` + explanation).
  4. `Practice missed questions as flashcards` button: Opens **`S35 Flashcard review`**.
  5. `Record in Gradebook` button (visible only to authorized teacher): Navigates to **`S83 Gradebook`**.

---

### `S83` — Gradebook (Teacher) *(Full Page — Active #61)*
- **Purpose:** Class gradebook, attendance recording, falling-behind alerts, and approving marking drafts into the gradebook (`POST /v1/education/gradebook` with `GradebookIn`, `POST /v1/education/marking-draft`, and `POST /v1/education/release-grades` with `marking_draft_id`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S69 Teacher tools` or `S37`.
  2. Class selector chip (`SS2 Biology`): Filters by `class_name`.
  3. Tabular student rows (`Ada · 78 · 84 · Avg 81% · Att 96%`; `Bayo · 52 · 58 · Avg 55% [! FALLING BEHIND]`): Tapping a student row opens **`SH19 Classroom Grade / Attendance Sheet`** (`POST /v1/education/gradebook` with `class_name, student_name, grade_title, score, max_score, attendance_status, attendance_date`).
  4. `Record a grade` & `Take attendance` buttons: Open `SH19` (`POST /v1/education/gradebook`).
  5. `Approve marking draft into gradebook 🔒` button (`POST /v1/education/release-grades` — `edu_grade_release`): Takes `marking_draft_id` + optional `final_score` / `final_feedback` (with `confirm: true` via `S72` or `S19`) to commit a reviewed `edu_marking_draft` into the teacher's `GradebookRecord`. **Honest boundary:** This records the approved mark in the teacher's gradebook; it does not broadcast exam answers or send external notifications by itself (parent messages are drafted separately via `POST /v1/education/parent-message` → `S71`).
  6. `Export to Excel` button: Calls `POST /v1/files/export` (`kind: 'gradebook', class_name, format: 'xlsx'`) / `S74` and opens `N11`.

---

### `N29` — Assignment / Worksheet Preview and Output *(Full Page — Active #62)*
- **Purpose:** Preview and refine a generated worksheet (`POST /v1/education/worksheet` or `POST /v1/education/quizzes/{quiz_id}/worksheet`) or assignment plan (`POST /v1/education/assignments` with `AssignmentIn`) on an inner "Editorial Paper" card and export/share it without falsely implying a full student-submission LMS (`SCREEN-MAP.md:106`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S69 Teacher tools`.
  2. `Edit questions / instructions` toggle: Edits title, instructions, and numbered questions inline + `Save to Documents` (`POST /v1/documents` → `N11`).
  3. `Include separate answer key` toggle (`answers: 'separate' | 'inline' | 'none'`): Updates preview for `POST /v1/files/export`.
  4. `Export PDF / Word` primary silver button: Navigates to **`S74 Make a file`** (`POST /v1/files/export` or `POST /v1/files/document` → `N11`).
  5. `Share with Class / Nearby` secondary button: Opens **`S39 Share sheet`** or **`S98 Nearby share`**.

---

## 3. Area 8 — Shop Operations & Point of Sale

### `S23` — Shop Dashboard (Main Tab #4) *(Full Page — Active #63)*
- **Purpose:** Daily commercial pulse for shop owners and market traders (`GET /v1/shop/today`), with 1-tap access to Point of Sale (`S24`), Stock (`S25`), Debtors (`S26`), Barcode Lookup, and More Shop Tools (`S84`).
- **Visual & Content Description:**
  - Header: `Bebas Neue` kicker `MUSA PRINTS · TODAY`, `Space Grotesk` title `"Shop"`, right action buttons: `Lookup / Scan` (`→ S24 / GET /v1/shop/products/lookup`) and `More Tools` (`⊞ → S84`).
  - **Hero Sales Card (`GET /v1/shop/today`):** `Bebas Neue 40pt` `84,250` (`SALES TODAY`), `[▲ 18% VS LAST SAT]`, hourly bar chart (`9am · Busiest 12–1pm · Now`), and 3 metric tiles:
    - `Profit: 31,400` (`→ S90 Shop reports`)
    - `Owed to you: 46,125` (`→ S26 Who owes me`)
    - `Sales today: 23` (`→ N31 Sale history`).
  - **Primary Action Strip (3 Large Glass Buttons):**
    - `+ Record a Sale` (`→ S24`)
    - `Products & Stock` (`→ S25`)
    - `Held Carts (2)` (`→ S88`).
  - **Section `NEEDS ATTENTION · 3`:**
    - `"Flour: 2 bags left · Runs out tomorrow · Order drafted"` + `[Review → S19 / N33]`
    - `"3 customers owe 46,125 · Oldest: Bayo, 12 days"` + `[Remind → S26]`
    - `"Weekend promo ends tonight · Stickers 20% off"` + `[Manage → N32]`.
  - **Docked Ask Bar (`"Sold 2 stickers to Bayo…"`):** Submits natural-language shop action to `S16 Chat` or `S17 Voice`.

---

### `S24` — Record a Sale (Point of Sale) *(Full Page — Active #64)*
- **Purpose:** Fast manual checkout (`POST /v1/shop/sales`) with cart steppers, discounts, customer credit assignment, held-cart pause (`POST /v1/shop/carts/hold`), and **strict checkout `operation_id` idempotency** (`Loophole #3` fix; `USER-FLOW-LOOPHOLES-2026-11-16.md:47–57`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: If cart has items, prompts `"Hold cart for later (POST /v1/shop/carts/hold → S88) or Discard?"`; returns to `S23 Shop`.
  2. `Find product or scan barcode` search bar + camera scan icon: Calls `GET /v1/shop/products/lookup?q=...` or searches `GET /v1/shop/products` (`S25`) to increment cart line item.
  3. Cart line rows (`Blue banner × 3 · 22,500`, `Stickers × 2 · 3,000`): `−` / `+` quantity steppers, unit price override / tier chip, remove line.
  4. `Discount / Promo` row: Percentage (`discount_pct`), fixed amount (`discount`), or `promo_code` (`SaleIn`).
  5. `Customer` selector row (`Mama Tobi`): Picks from `GET /v1/shop/customers` (`POST /v1/shop/customers` via `SH06`). Required when `amount_paid < total` (customer credit).
  6. `Payment method` segmented control: `Cash` · `Transfer` · `Mobile Money` · `Credit / Split`.
  7. `Paid now` numeric input (`amount_paid: 10,125`): Automatically computes `"Remaining 10,125 goes on Mama Tobi's credit"`.
  8. `Hold cart` secondary button: Calls `POST /v1/shop/carts/hold` (`CartHoldIn: { items, customer_id, cashier_name, discount, discount_pct, promo_code, deposit, notes }`) and navigates to **`S88 Held carts`**.
  9. `Record sale (Total 22,725)` primary silver button:
     - Generates a stable client `operation_id` (`UUID`) bound to this checkout before sending `POST /v1/shop/sales` (`SaleIn`).
     - **Why this matters (`Loophole #3`):** If the connection drops and the user taps `Retry`, the server recognizes `(user_id, operation_id)` and returns the existing receipt without double-charging or double-deducting stock!
     - **Success:** Navigates to **`N31 Sale history / detail and receipt`** for the completed sale.

---

### `S25` — Products and Stock *(Full Page — Active #65)*
- **Purpose:** Inventory catalogue (`GET /v1/shop/products`, `GET /v1/shop/products/lookup`, `products` sync table) with stock-level filters, barcode lookup, and reorder suggestions (`POST /v1/shop/purchase-orders/suggest-reorder`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S23 Shop` or `S84`.
  2. `+ Add product` header button: Opens **`N30 Product detail and editor`** (`POST /v1/shop/products` upsert).
  3. Search bar + Filter chips: `All` · `Low stock (3)` · `Out of stock` · Category chips (`Printing`, `Supplies`).
  4. Product row tap (`Flour (bag) · 4,600 · [! 2 LEFT — LOW]`): Navigates to **`N30 Product detail and editor`**.
  5. Quick `Adjust stock` icon on row: Opens **`SH15 Product Stock / Batch Adjustment Sheet`** (`POST /v1/shop/products/stock`).
  6. `Suggest reorders` floating secondary button: Calls `POST /v1/shop/purchase-orders/suggest-reorder` (`ReorderSuggestIn`) and opens **`N33 Suppliers and purchase orders`**.

---

### `N30` — Product Detail and Editor *(Full Page — Active #66)*
- **Purpose:** View or edit a single product's pricing, cost, SKU/barcode, reorder threshold, variants, price tiers, and stock movements (`POST /v1/shop/products` with `ProductUpsertIn`, `POST /v1/shop/products/{product_id}/price`, `GET /v1/shop/stock-movements`, `DELETE /v1/shop/entities/product/{entity_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S25 Products` or `S85 Batches`.
  2. Editable fields (`ProductUpsertIn`): `Product name`, `SKU`, `Barcode` (with camera scan button), `Unit price`, `Cost`, `Reorder level`, `Reorder qty`, `Preferred supplier`, `Pack unit/size/price`, `Variants`, `Price tiers` + `Save` (`POST /v1/shop/products` with `product_id`, or `POST /v1/shop/products/{product_id}/price` for quick price change with reason).
  3. `Adjust stock / Record wastage` button: Opens **`SH15 Product Stock / Batch Adjustment Sheet`** (`POST /v1/shop/products/stock` with `StockMoveIn`).
  4. `Batches & Expiry` card: Shows FIFO batches for this product and links to **`S85 Stock batches and expiry`** (`GET /v1/shop/batches`).
  5. `Write product post [USES AI]` button: Calls `POST /v1/shop/products/{product_id}/post` (`ProductPostIn`) and opens `S41 Content studio`.
  6. `Print / Export barcode labels` button: Calls `GET /v1/shop/labels` or opens `SH18`.
  7. `Delete product` destructive button: Confirms and calls `DELETE /v1/shop/entities/product/{product_id}`.

---

### `S26` — Who Owes Me (Customer Credit & Debtors) *(Full Page — Active #67)*
- **Purpose:** Track customer credit balances, debt age, payment recording, and polite reminder drafting (`GET /v1/shop/debtors`, `GET/POST /v1/shop/customers`, `GET /v1/shop/customers/{customer_id}/history`, `POST /v1/shop/customers/{customer_id}/pay`, `POST /v1/shop/messages/draft`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S23 Shop`.
  2. Debtor row (`Bayo · 21,000 · [12 DAYS]`):
     - `Record payment` button: Opens **`SH16 Payment / Credit Settlement Sheet`** (`POST /v1/shop/customers/{customer_id}/pay` with `CreditPaymentIn: { amount, amount_cents, payment_method, notes }` — clearly labeled as shop ledger bookkeeping, not a bank transfer).
     - `Remind` button: Calls `POST /v1/shop/messages/draft` (`MessageDraftIn: { recipient_type: 'customer', recipient_id, channel }`) and opens **`S71 Message composer`** (for user-reviewed send via `POST /v1/shop/messages/send` / `S72 → N21`) or queues in **`S19 Approvals`** (`SCREEN-MAP.md:139`).
     - Row tap: Calls `GET /v1/shop/customers/{customer_id}/history` showing itemized credit sales (`→ N31 Sale detail`) and payment ledger for that customer.

---

### `N31` — Sale History / Detail and Receipt *(Full Page — Active #68)*
- **Purpose:** View recent sales list or a specific sale and formatted receipt (`GET /v1/shop/sales`, `GET /v1/shop/sales/{sale_id}`, `GET /v1/shop/sales/{sale_id}/receipt`), export receipt PDF, start a return/refund (`S87`), or void an erroneous sale (`POST /v1/shop/sales/{sale_id}/void`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S23 Shop`, `S24 POS`, `S88 Held carts`, or `S90 Reports`.
  2. Receipt Preview Card (`GET /v1/shop/sales/{sale_id}/receipt`): Sale `#2231`, timestamp, cashier, line items, discount, payment breakdown, and remaining customer credit.
  3. `Share / Print Receipt PDF` primary button: Exports receipt (`POST /v1/files/document` / `S40`) and opens OS share/print sheet or `N11`.
  4. `Return or Refund Items` secondary button: Navigates to **`S87 Returns and refunds`** pre-loaded with `sale_id`.
  5. `Void entire sale` destructive button: Opens explicit confirmation sheet (`S72` variant) with `reason` and `restock: true`; calls `POST /v1/shop/sales/{sale_id}/void` (`SaleVoidIn`).

---

### `S84` — More Shop Tools (Hub) *(Full Page — Active #69)*
- **Purpose:** Structured directory of all advanced shop operations reachable from `S23 Shop`.
- **Every Control, Exact Action & Destination:**
  - Rows navigate directly to:
    1. `Stock batches and expiry (FIFO)` → **`S85`**
    2. `Stocktake (shelf count)` → **`S86`**
    3. `Returns and refunds` → **`S87`**
    4. `Held carts (paused sales)` → **`S88`**
    5. `Online catalogue and orders` → **`S89`**
    6. `Shop reports (profit & inventory)` → **`S90`**
    7. `Sales history & receipts` → **`N31`**
    8. `Shop configuration, price tiers, promos, shifts & CSV import` → **`N32`**
    9. `Suppliers and purchase orders` → **`N33`**.

---

### `S85` — Stock Batches and Expiry *(Full Page — Active #70)*
- **Purpose:** Track perishable/lot inventory by batch code and expiry date (`GET /v1/shop/batches`, `POST /v1/shop/batches` with `BatchStockIn` — FIFO oldest-first deduction).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S84` or `N30`.
  2. Filter chips: `All` · `Expiring soon (3)` · `Expired (1)`.
  3. Batch row tap (`Yoghurt · batch B12 · 14 left · expires Tue 17 Nov`): Opens **`SH15 Batch Adjustment Sheet`** (`POST /v1/shop/products/stock` with `batch_code` to write off expired stock or adjust count, or create clearance promo `→ N32`).
  4. `+ Add a batch` primary button: Opens `SH15` (`POST /v1/shop/batches` with `BatchStockIn: { product_id, qty, batch_code, expires_at, unit_cost, notes }`).

---

### `S86` — Stocktake *(Full Page — Active #71)*
- **Purpose:** Physical shelf count reconciliation against system stock (`GET /v1/shop/stocktakes`, `POST /v1/shop/stocktakes` with `StocktakeIn: { counts, notes }`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S84` (preserves in-progress count draft in local app state).
  2. Search / Barcode scan input: Jumps to product row.
  3. Product count rows (`A4 paper ream · System: 38 · Counted: [36] · Diff: -2`): Numeric input updates variance total (`12 counted · 3 differences · value -6,400`).
  4. `Save draft locally` secondary button: Saves the unfinished count in local device storage so the shopkeeper can pause and continue counting later without submitting premature stock adjustments to the server.
  5. `Finish stocktake` primary silver button: Opens confirmation sheet (`S72` variant) summarizing total variance; on confirm calls `POST /v1/shop/stocktakes` (`StocktakeIn: { counts, notes }`) once and navigates to refreshed **`S25 Products and stock`** (with past stocktake history viewable via `GET /v1/shop/stocktakes`).

---

### `S87` — Returns and Refunds *(Full Page — Active #72)*
- **Purpose:** Process customer item returns, exchanges, restock decisions, and cash/transfer/credit refunds (`POST /v1/shop/sales/{sale_id}/refund` with `SaleRefundIn` and `GET /v1/shop/returns`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N31 Sale detail` or `S84`.
  2. Sale lookup / Returns history toggle: If opened from `S84`, lets user view past returns (`GET /v1/shop/returns`) or pick a sale from `N31` (`GET /v1/shop/sales/{sale_id}`).
  3. **Per-Line Returnable Quantity Steppers (`Blue banner × 1 of 3 returnable`):** Displays the exact remaining returnable quantity per line item (subtracting any prior partial returns) so the user cannot select more than the returnable cap (`409` prevention).
  4. Reason chips (`reason`): `Damaged` · `Wrong item` · `Changed mind`.
  5. `Put back in stock` switch (`restock: bool`): Defaults to `Off` when `Damaged` is selected, `On` otherwise.
  6. `Refund method` segmented control (`refund_method`): `Cash` · `Transfer` · `Credit to customer balance`.
  7. `Exchange items` picker (`exchange_items`): Optional replacement items when customer is exchanging.
  8. `Refund 7,500` primary silver button: Opens confirmation sheet (`S72` variant); on confirm calls `POST /v1/shop/sales/{sale_id}/refund` (`SaleRefundIn`) and navigates to updated **`N31 Sale receipt`** (with links to `S25` stock and `S26` customer credit).

---

### `S88` — Held Carts *(Full Page — Active #73)*
- **Purpose:** Inspect held cart line items/deposits, complete checkout, or cancel paused carts (`GET /v1/shop/carts`, `POST /v1/shop/carts/hold`, `POST /v1/shop/carts/{cart_id}/resume`, `POST /v1/shop/carts/{cart_id}/cancel`).
- **Crucial Source Contract (`shop/operations.py: resume_held_cart`):**
  - Calling `POST /v1/shop/carts/{cart_id}/resume` (`CartResumeIn: { payment_method, extra_paid }`) **immediately converts the held cart into a completed `ShopSale` and deducts inventory**! It must **never** be called merely to open a cart for inspection.
  - **Honest Backend Boundary on Editing Held Carts:** The backend has no atomic "edit/replace held cart items or reconcile deposit into a new cart" endpoint, and doing a separate `POST /v1/shop/sales` + `POST /v1/shop/carts/{cart_id}/cancel` would be two non-atomic writes (if cancel failed, the held cart would remain completable and any existing deposit on the held cart would be stranded). Therefore, `S88` presents a read-only expandable line-item & deposit inspection view and exposes only the two atomic backend transitions (`Complete sale` and `Cancel hold`), marking in-place held-cart item editing as a backend transaction gap.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S23 Shop` or `S24 POS`.
  2. Held cart row (`Customer at counter · 3 items · 22,500 · deposit 0 · held 10m ago` from `GET /v1/shop/carts`):
     - **`Inspect items & deposit` (Row tap):** Expands the held cart's line items, discount, customer, and deposit read-only on `S88` without calling `/resume`.
     - **`Complete sale` primary silver button:** Opens a checkout confirmation sheet (`S72` variant) allowing the cashier to confirm `payment_method` (`cash / transfer / mobile_money / credit`) and `extra_paid` (`CartResumeIn`), then calls `POST /v1/shop/carts/{cart_id}/resume` and navigates directly to the created **`N31 Sale receipt`**.
     - **`Cancel hold` button:** Opens confirmation prompt (noting any recorded deposit to return/reconcile) and calls `POST /v1/shop/carts/{cart_id}/cancel` (not `DELETE`).

---

### `S89` — Online Catalogue and Orders *(Full Page — Active #74)*
- **Purpose:** Publish shop catalogue listings (`POST /v1/shop/listings/publish` with `PublishListingIn`) and manage incoming catalogue orders (`GET /v1/shop/catalog-orders`, `POST /v1/shop/catalog-orders`, `POST /v1/shop/catalog-orders/{order_id}/fulfill`, `POST /v1/shop/catalog-orders/{order_id}/cancel`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S84` or `N32`.
  2. Shop link card (`share_code` from published listing): `Copy link` and `Share QR / Link` (`→ S39`).
  3. Segmented control (reuses `S89` parent route):
     - `Listings` tab: Select products/categories (`product_ids`, `category`, `in_stock_only`, `include_order_intake`) + `Publish catalogue changes 🔒` button (confirms via `S72` or `S19` → calls `POST /v1/shop/listings/publish`).
     - `Orders (2)` tab (`GET /v1/shop/catalog-orders`): Incoming order rows (`Order #41 · Ada · 3 items · 15,000 · New`) with:
       - `Fulfill / Complete order` (`POST /v1/shop/catalog-orders/{order_id}/fulfill` with `CatalogOrderFulfillIn: { payment_method, amount_paid }` → records sale & opens `N31`)
       - `Cancel order` (`POST /v1/shop/catalog-orders/{order_id}/cancel` with `{ notes }`)
       - `Message customer` (`→ S71`).

---

### `S90` — Shop Reports (Profit & Performance) *(Full Page — Active #75)*
- **Purpose:** Financial and inventory analytics (`GET /v1/shop/reports`, `GET /v1/shop/reports/products`, `GET /v1/shop/sales/export-csv`, `GET /v1/shop/expenses`, `POST /v1/shop/expenses`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S23 Shop` or `S84`.
  2. Period selector chips: `Day` · `Week` · `Month` · `Year` + sub-tab `Sales & Profit` (`/v1/shop/reports`) | `Inventory Valuation` (`/v1/shop/reports/products`).
  3. Breakdown rows (`Sales 612,500 → N31`, `Cost of goods 318,000 → S25`, `Shop Expenses 80,200 → GET/POST /v1/shop/expenses`).
  4. `Export Sales CSV / Excel` primary button: Calls `GET /v1/shop/sales/export-csv` or `POST /v1/files/spreadsheet` (`S74` → **`N11 Document preview`**).

---

### `N32` — Shop Configuration and Commercial Controls *(Full Page — Active #76)*
- **Purpose:** Manage shop profile (`GET/PUT /v1/shop/profile`), product price tiers/packs (`POST /v1/shop/products`), promotions/coupons (`GET/POST /v1/shop/promotions`, `POST /v1/shop/promotions/{promotion_id}/active`, `POST /v1/shop/promotions/{promotion_id}/publish`), cash shifts (`POST /v1/shop/shifts/open`, `POST /v1/shop/shifts/close`), barcode labels (`GET /v1/shop/labels`), and CSV product import/export (`POST /v1/shop/products/import-csv`, `GET /v1/shop/products/export-csv`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S84 More shop tools`.
  2. Segmented sub-tabs on `N32`:
     - `Shop Profile`: `shop_name`, `currency`, `tax_rate_bps`, `low_stock_default`, `overdue_credit_days`, `opening_hours`, `address`, `support_phone`, `support_email` + `Save` (`PUT /v1/shop/profile`).
     - `Price Tiers & Packs`: Edit `pack_unit`, `pack_size`, `pack_price`, and `price_tiers` on products via **`SH18`**.
     - `Promotions & Coupons`: Create promo (`POST /v1/shop/promotions`), toggle active (`POST /v1/shop/promotions/{promotion_id}/active`), or publish promo share (`POST /v1/shop/promotions/{promotion_id}/publish`) via `SH18`.
     - `Shifts & Cash Count`: Open shift (`POST /v1/shop/shifts/open` with `opening_float`) and close shift (`POST /v1/shop/shifts/close` with `closing_cash`) via `SH18`.
     - `Labels & CSV`: `Import products CSV` (`POST /v1/shop/products/import-csv`), `Export products CSV` (`GET /v1/shop/products/export-csv`), or `Price labels` (`GET /v1/shop/labels` → `S74/N11`).

---

### `N33` — Suppliers and Purchase Orders *(Full Page — Active #77)*
- **Purpose:** Manage supplier directory (`GET/POST /v1/shop/suppliers`, `DELETE /v1/shop/entities/supplier/{entity_id}`) and purchase orders (`GET/POST /v1/shop/purchase-orders`, `POST /v1/shop/purchase-orders/suggest-reorder`, `GET/PATCH /v1/shop/purchase-orders/{po_id}`, `POST /v1/shop/purchase-orders/{po_id}/submit`, `POST /v1/shop/purchase-orders/{po_id}/receive`) on a single cohesive route.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S84`, `S25`, or `S19`.
  2. Segmented switch: `Purchase Orders` · `Suppliers`.
  3. `+ New Purchase Order` / `+ Add Supplier` button: Opens **`SH17 Supplier / Purchase Order Editor Sheet`** (`POST /v1/shop/purchase-orders` or `POST /v1/shop/suppliers`).
  4. Purchase Order row / detail card (`GET /v1/shop/purchase-orders/{po_id}` — `PO #14 · Kola Foods · 10 bags Flour · 46,000`):
     - `Edit draft PO` (`PATCH /v1/shop/purchase-orders/{po_id}` with `POUpdateIn: { items, notes }`).
     - `Submit PO` button: Confirms via `S72` and calls `POST /v1/shop/purchase-orders/{po_id}/submit` (and offers `Message supplier → S71`).
     - `Receive stock` primary button (when order arrives, including partial deliveries): Opens receive confirmation sheet (`POReceiveIn: { received_items, close_short, record_finance_expense }`), calls `POST /v1/shop/purchase-orders/{po_id}/receive`, increments product stock (`S25`), and optionally records the finance expense (`S32`).
