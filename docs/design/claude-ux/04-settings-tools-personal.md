# 04 · Account and settings, tools, personal organisation and email (36 pages)

"uses AI" = the control calls an AI model even when used manually; it needs the person's own key (or the owner's
server keys for the owner). Everything not marked works with no AI.

---------------------------------------------------------------------------------------------------------------------
## F. Account and settings (12)

### S28 · My AI keys
- **Purpose:** each person brings their own free keys; this page makes that painless.
- **Data:** `GET /v1/providers/keys`, `POST /v1/providers/keys`, `PATCH /v1/providers/keys/{id}` (enable, priority),
  `DELETE /v1/providers/keys/{id}`, `POST /v1/providers/keys/{id}/test`, `GET /v1/ai/key-guides`,
  `GET /v1/ai/models`, `GET/PUT /v1/ai/preferences` (smart/fast/embed model, own_keys_only, natural_voice).
- **Layout:** intro line: "Your keys stay encrypted and are used only for you."; one card per provider (NVIDIA,
  OpenRouter, Groq, others the guides list): status glyph + word (Working · Not tested · Rejected), masked key in mono
  (last 4), Test, overflow (Disable, Move up/down, Remove); **Add a key** (primary) → SH08 with the provider's
  step-by-step guide (numbered steps, "Open site" external link, paste field, Test before save);
  **Model choices** section (Smart, Fast: picker from `GET /v1/ai/models`); toggles: "Use only my keys" and
  "Natural voice (Fish Audio, uses your OpenRouter key)".
- **Controls:** Test → test → glyph update · Add a key → SH08 → POST → test automatically · Remove → D02 · toggles →
  PUT preferences.
- **States:** owner account: banner "Server keys are active for you (owner)". **Back:** Me or the task that sent you
  here (D10 return).
- **Why:** every "Add your own key" message in the app lands here with the right provider preselected.

### S29 · What STEER knows (memory)
- **Data:** `GET /v1/memory`, `GET /v1/memory/recall?q=`, `POST /v1/memory`, `PATCH /v1/memory/{id}`,
  `DELETE /v1/memory/{id}`, `DELETE /v1/memory` (forget all).
- **Layout:** search; grouped by kind (About you, Preferences, People, Work); each fact as one sentence with source and
  date; + Add a fact; footer "Forget everything".
- **Controls:** fact → SH09 memory editor (edit text, delete) · + → SH09 · Forget everything → D02 with typed
  confirmation "FORGET".

### S31 · Notifications and quiet hours
- **Data:** `GET/PUT /v1/notifications/prefs`.
- **Layout:** quiet hours (start/end pickers, "Urgent can still reach me" toggle); briefing time; per-type toggles
  (Approvals, Reminders, Messages, Shop, Night work report); delivery: in app, push, Telegram (if linked, else "Link
  Telegram" → N15).

### S76 · Web search
- **Data:** `GET /v1/search/keys`, `GET /v1/search/keys/guide`, `PUT/PATCH/DELETE /v1/search/keys/tavily`,
  `POST /v1/search/keys/tavily/test`.
- **Layout:** current provider line ("Free search (SearXNG / DuckDuckGo)" or "Your Tavily key"); Tavily card with guide
  steps, paste field, Test, Save; explanation of free fallback.

### S77 · My phones
- **Data:** `GET /v1/devices`, `DELETE /v1/devices/{id}` (sign that phone out).
- **Layout:** this phone first ("This phone"); others with model, app version, last seen ("3 days ago"), offline lease
  end; **Sign out** per phone (D02: "It will need to sign in and go online again").

### S80 · Routines
- **Data:** `GET/POST /v1/scheduler/schedules`, `GET/PATCH/DELETE /v1/scheduler/schedules/{id}`,
  `GET /v1/scheduler/kinds`, `GET/POST/DELETE /v1/scheduler/jobs`.
- **Layout:** list of routines in words ("Every weekday at 07:00 · Prepare my plan"); on/off toggle per routine; + New
  routine → SH07 (what: kind picker in plain words; when: daily/weekly/monthly/custom with preview "Next: Tue 07:00").
- **Controls:** toggle → PATCH enabled · row → SH07 edit · delete → D02.

### S81 · Night work
- **Data:** `GET/PUT /v1/nightshift/config`, `GET /v1/nightshift/cycles`, `POST /v1/nightshift/tasks`,
  `POST /v1/nightshift/run`.
- **Layout:** master toggle; window (from/to); what STEER may do overnight (checklist, all "prepare only": plans,
  summaries, drafts); "Add a night task" (text); last cycles list with result → S30.
- **Controls:** Run now (test) → run → toast "Started" → S30.

### N12 · Edit profile
- **Data:** `GET/PATCH /v1/auth/me`, `GET/PUT /v1/people/me`, `POST /v1/onboarding/restart`.
- **Layout:** photo, display name, STEER handle (people profile), timezone, currency, writing voice (from onboarding);
  "Answer setup questions again" → S5. **Save** returns to Me.

### N13 · Account security
- **Data:** `GET/POST /v1/auth/api-keys`, `DELETE /v1/auth/api-keys/{id}`, `GET /v1/auth/email/status`.
- **Layout:** email + verification status (→ N03); change password (→ N01 flow while signed in); API keys for scripts
  (list with name, created, last used; Create → SH11 shows the key once in mono with Copy and "You won't see this
  again"; Revoke → D02); link to My phones (S77).

### N14 · Connected services
- **Data:** `GET /v1/email/accounts`, `GET /v1/outbound/smtp`, `GET /v1/inbound/address`, `GET /v1/telegram/status`,
  `GET /v1/calendar/accounts`.
- **Layout:** one row per service with glyph + word: Email inbox (IMAP) → N18 · Email sending (SMTP) → N19 ·
  Forward-to-STEER address → N20 · Telegram → N15 · Calendar accounts → SH03b calendar account sheet
  (`POST/DELETE /v1/calendar/accounts`, Sync, Watch). Services not available are not listed (no fake connectors).

### N15 · Telegram
- **Data:** `GET /v1/telegram/status`, `POST /v1/telegram/link` (returns one-time code), `DELETE /v1/telegram/link/{chat_id}`.
- **Layout:** status; **Link Telegram** → shows code in mono + "Open the STEER bot and send this code" (external link)
  + "I've sent it" → refresh status; linked chats list with Unlink (D02).

### N16 · Offline sync and recovery
- **Data:** `GET /v1/sync/tables`, `POST /v1/sync/push`, `GET /v1/sync/pull`, local queue and conflict archive.
- **Layout:** status ("All changes synced" / "4 changes waiting"); queue by table with counts; **Sync now**;
  "Conflicts (2)" section: each shows the record, "Your version" vs "Server version" side by side → SH20 compare →
  **Keep server version** or **Save mine as a copy** (never overwrite silently); lease line: "This phone works offline
  until Fri 20 Nov".
- **Why:** without a page, the conflict archive the backend keeps would be invisible.

---------------------------------------------------------------------------------------------------------------------
## G. General tools and creation (12)

Every tool page uses one shape: **inputs card → Run → result card → Save / Share / Ask about this**. Inputs keep their
values on Back. Results that are files go to Documents automatically.

### S63 · All tools
- **Data:** `GET /v1/tools` (catalogue), recent use (local).
- **Layout:** search ("Find a tool"); Recent row; groups as tiles: Plan (Calendar, Tasks, Reminders, Routines,
  Habits, Trips) · Money (Money, Calculators, Money decisions) · Learn (Study, Student helpers, Teacher tools) ·
  Create (Images, Files, Content studio, Templates) · Find (Look-ups, Web, Time tools) · People (Contacts, Messages,
  Spaces, Opportunities) · Work (Shop, Customer care, Email).
- **Controls:** tile → page · search result for a tool without its own page → generic tool form (inputs from the
  tool's JSON schema, `POST /v1/tools/{name}/run`, with `confirm` for sending tools). **Why:** guarantees every one of
  the tools is reachable by hand, not only the ones with designed pages.

### S64 · Look-ups
- **Data:** `POST /v1/lookup/{wikipedia, weather, currency, country, holidays, books, papers, doi}`.
- **Layout:** segmented picker (8 kinds) → one input each (place, amount+currencies, country, ISBN/title, DOI...) →
  result card with source link and "Save to notes" (Documents) / "Ask about this".

### S65 · Calculators and money decisions (S66 is its result frame)
- **Data:** `POST /v1/calc/{split-bill, shift-pay, quotation}`, `POST /v1/money/{loan, savings-goal, rent-vs-buy,
  break-even}`, `POST /v1/decide/{compare, pros-cons}` (decide = uses AI).
- **Layout:** tiles → form → result (S66 frame: big Bebas figure, plain explanation, table, "Save as file" → S74).

### S67 · Time tools
- `POST /v1/time/{now, convert, difference, add, add-working-days, working-days, weekday, countdown,
  plan-backwards}`. Picker + form + result; "Add to calendar" on dates (→ SH03 prefilled).

### S68 · Student helpers (uses AI)
- **Data:** `POST /v1/education/{homework-help, essay-coach, stem-solve, textbook-tutor, language, lecture-notes,
  past-paper, citations, timetable, skill-roadmap, course-track, group-study}`.
- **Layout:** helper tiles with one-line purpose; each form accepts text or a document from N10; results with
  "Make flashcards" (→ N26), "Save", "Share".
- **Honesty line:** homework help explains steps; it doesn't produce work to hand in as your own.

### S69 · Teacher tools (uses AI)
- **Data:** `POST /v1/education/{quizzes, worksheet, lesson-plan, assignments, marking-draft, gradebook,
  parent-message, release-grades}`, `POST /v1/education/quizzes/{id}/worksheet`, `POST /v1/education/quizzes/{id}/mark`.
- **Layout:** tiles: Quiz from notes · Worksheet · Lesson plan · Assignment (→ N29) · Marking draft · Gradebook (S83) ·
  Message to parents (→ S71 review) · Live class quiz (S37).
- **Controls:** Release grades → D01 with exactly which marking draft and final score/feedback → `release-grades`
  (writes the teacher gradebook record; it is not a broadcast).

### S70 · Content helpers (uses AI)
- `POST /v1/content/{draft, thread, repurpose, plan-calendar, find-images}`; results go to S41.

### S40 · Templates and invoices
- **Data:** `GET/POST /v1/templates`, `GET/PUT /v1/templates/profile`, `POST /v1/templates/{template}/fill`,
  `GET /v1/templates/documents`, `GET /v1/templates/documents/{doc_id}`.
- **Layout:** business profile card (name, address, logo, bank details) → edit; template list (Invoice, Receipt,
  Quotation, Letter...); filled documents list. Fill → form → preview → **Create PDF** → N11.

### S41 · Content studio
- **Data:** `GET /v1/content/items`, `PATCH /v1/content/items/{id}`, `GET/PUT /v1/content/voice`,
  `GET /v1/content/limits`, `POST /v1/content/publish?confirm` (publishing is consequential).
- **Layout:** items by status (Idea · Draft · Scheduled · Posted); item editor; "Your writing voice" card; **Publish**
  → D01 (where it goes, exact text) → publish. No automatic social posting: Publish only where a real channel exists;
  otherwise "Copy text" and "Share".

### S73 · Create an image (uses AI)
- **Data:** `GET /v1/images/options` (only models this person can use now, with free-until dates),
  `POST /v1/images/generate`, `GET /v1/images`.
- **Layout:** prompt field (with "Tips" link); size chips (Square, Portrait, Landscape, Wide); model picker (FLUX.1-dev
  default; Recraft "free until 28 Nov" while available); **Create**; result with licence line ("FLUX.1-dev:
  non-commercial use"); gallery of past images below.
- **Controls:** Create → generate → image + Save is automatic (Documents) · Use in a file → S74 with image ·
  Share · Ask about this.
- **States:** safety filter → "The image service blocked this description. Try different wording."; no key → D10.

### S74 · Make a file
- **Data:** `POST /v1/files/document` (PDF/DOCX from text, with inline generated illustrations), `POST
  /v1/files/spreadsheet`, `POST /v1/files/export` (quiz, lesson plan, gradebook, expenses), `GET /v1/files`.
- **Layout:** type (PDF · Word · Excel); title; content editor (plain text with headings) or "Export from…" picker;
  "Add illustrations" toggle (uses AI); **Make file** → N11; warnings shown if an illustration couldn't be made
  ("Made without the picture: add your own NVIDIA key").

### S75 · Saved from the web
- **Data:** `GET /v1/search`, `GET /v1/search/read`, `GET /v1/search/page/{images, files, tables}`,
  `POST /v1/search/download`, `GET /v1/search/downloads`, `POST /v1/search/page/tables/spreadsheet`,
  `POST /v1/search/crawl`, `GET /v1/search/images` (open-licence images).
- **Layout:** search field; results; page view with tabs (Text · Images · Files · Tables); per item: Save (→ Documents),
  "Table to Excel"; Downloads list. Respect line: "Pages that ask not to be read are skipped."

---------------------------------------------------------------------------------------------------------------------
## H. Personal organisation and email (12)

### S32 · Money
- **Data:** `GET/POST /v1/finance/expenses`, `PATCH/DELETE /v1/finance/expenses/{id}`, `GET/PUT /v1/finance/budgets`,
  `GET/POST /v1/finance/bills`, `GET /v1/finance/report`, `POST /v1/finance/import-csv`.
- **Layout:** month in Bebas + spent total; budget bars (white fill on `surface/2`, with "₦12,000 left" in words);
  bills due soon; recent expenses; + Add expense (S33 sheet); Scan receipt (→ S18 via `POST /v1/ocr/scan`
  create_expense) ; overflow: Import CSV, Monthly report (→ file via S74 export).
- **Controls:** expense row → S33 edit · bill → SH04 · budget → SH04 budget.

### S42 · Calendar
- **Data:** `GET/POST /v1/calendar/events`, `GET /v1/calendar/free`, `GET /v1/calendar/conflicts`, accounts.
- **Layout:** day/week toggle; days strip; events with conflict glyph; "Find free time" → sheet (duration, range) →
  result slots → tap creates event (SH03 prefilled); + New event.

### S43 · Email inbox
- **Data:** `GET /v1/email/accounts`, `POST /v1/email/sync`, `GET /v1/email/messages`, `GET /v1/email/followups`.
- **Layout:** account switcher; "Needs reply" section (follow-ups); threads list (sender, subject, one-line summary if
  made); pull to sync. No full mail client: reading, summarising and drafting replies only.
- **Controls:** thread → N17 · no account → N18.

### S44 · Habits
- **Data:** `GET/POST /v1/habits`, `PATCH/DELETE /v1/habits/{id}`, `POST /v1/habits/checkin`,
  `POST /v1/habits/{id}/log`, `GET /v1/habits/{id}/logs`, `GET /v1/habits/stats`.
- **Layout:** today's habits with one-tap check-in; streak in Bebas; habit → history grid (filled/empty squares, with
  dates for screen readers); + New habit (SH05).

### S45 · Trips
- **Data:** `GET/POST /v1/travel/trips`, `GET /v1/travel/trips/{id}`, itinerary, packing (generate uses AI),
  `PATCH /v1/travel/packing/{item_id}`, `PATCH /v1/travel/trips/{id}/status`, `GET /v1/travel/route`.
- **Layout:** trip list → trip page: dates, itinerary days, packing checklist, "Generate packing list" (AI), status.

### S46 · Contacts
- **Data:** `GET/POST /v1/contacts`, `GET /v1/contacts/{id}`, `POST /v1/contacts/import`,
  `POST /v1/contacts/{id}/interactions`, `GET /v1/contacts/stale`; edits via `sync:contacts`.
- **Layout:** search; "Haven't talked in a while" row (stale); list; contact page: details, interactions timeline,
  actions Message (S71) · Log a call/meeting (SH06) · Ask about this · Edit (SH06 via sync).

### S47 · Opportunities
- **Data:** `GET /v1/opportunities`, `POST /v1/opportunities/check`, `GET/POST /v1/opportunities/watches`,
  `PATCH /v1/opportunities/watches/{watch_id}`, `POST /v1/opportunities/{opp_id}/status`.
- **Layout:** watches (what to look for: jobs, scholarships, grants, tenders); found items with status (New, Saved,
  Applied, Not for me); "Check now".

### N17 · Email thread
- **Data:** `GET /v1/email/messages?thread_id=`, `POST /v1/email/threads/{thread_id}/summarize` (AI),
  `POST /v1/email/draft-reply` (AI), `POST /v1/email/extract` (tasks/events/expenses from email).
- **Layout:** summary card (on demand); messages; actions: Draft reply → S71 prefilled · Extract → sheet listing found
  tasks/events with checkboxes → creates them (N04/S42) · Ask about this.

### N18 · Inbox account setup (IMAP)
- **Data:** `POST /v1/email/accounts`, `DELETE /v1/email/accounts/{id}`, `POST /v1/email/sync`.
- **Layout:** provider presets (Gmail, Outlook, Other) with app-password guide; host, port, username, password;
  **Connect** (tests by syncing); connected accounts with Disconnect (D02).

### N19 · Email sending setup (SMTP)
- **Data:** `GET/PUT/DELETE /v1/outbound/smtp`, `POST /v1/outbound/smtp/test`.
- **Layout:** same preset pattern; **Send test email** → result; Save. Return: if opened from S71, back to the kept draft.

### N20 · Forward-to-STEER address
- **Data:** `GET/POST/PATCH /v1/inbound/address`, `POST /v1/inbound/address/rotate`, `GET /v1/inbound/messages`,
  `GET/DELETE /v1/inbound/messages/{id}`.
- **Layout:** your address in mono + Copy; on/off; instructions field ("What should STEER do with forwarded mail?");
  Rotate address (D02: "The old address stops working"); received list → item detail (what STEER did → N09).

### N21 · Delivery detail
- **Data:** `GET /v1/outbound/deliveries`, `GET /v1/outbound/deliveries/{id}`,
  `POST /v1/outbound/deliveries/{id}/cancel`.
- **Layout:** recipient, channel, exact content, status timeline (Queued → Sending → Sent / Failed / Not confirmed),
  provider message if any; **Cancel** only while queued; unknown → "Check again" (never auto-resend).
