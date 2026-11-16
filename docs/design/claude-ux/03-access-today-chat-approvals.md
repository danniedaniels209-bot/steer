# 03 · Access, tab homes, Today, Chat, Approvals (30 pages)

Format for every page: **Purpose · Entry · Data · Layout · Controls (→ action → destination) · States · Back · Why**.
Route notation is explained in the README.

---------------------------------------------------------------------------------------------------------------------
## A. Access and onboarding (7)

### S2 · Sign in
- **Purpose:** get back into your account.
- **Entry:** launch gate (not signed in); sign-out; N02 success; ST01/ST02/ST04 "Sign out".
- **Data:** `POST /v1/auth/login` → tokens; then `POST /v1/devices/register`.
- **Layout:** small Tri top-left; Instrument Serif "Welcome back"; Email; Password (show/hide eye); **Sign in**
  (primary); "Forgot password?" link; divider; "New here? Create account"; footer "Server: steer.example.com · Change".
- **Controls:** Sign in → login → register device → gates (02 §3) · Forgot password? → N01 (email prefilled) ·
  Create account → S3 · Change (server) → S4 · eye → local toggle (label "Show password").
- **States:** wrong credentials → one message under the form "Email or password is wrong" (never which one);
  429 → ST09 inline; offline → ST06 inline "Signing in needs internet" (no cached sign-in for a new account);
  suspended → ST04.
- **Back:** exits app (root of the unauthenticated stack).
- **Why:** sign-in must lead straight into activation, because a new install doesn't work until registered online.

### S3 · Create account
- **Purpose:** new account.
- **Entry:** S2.
- **Data:** `POST /v1/auth/register` (email, password, display name) → then device register → onboarding.
- **Layout:** "Create your account" (Serif); Name; Email; Password with a strength line in words ("Strong") and rules
  checklist with glyphs; consent line linking terms/privacy (external); **Create account** (primary); "I have an
  account → Sign in".
- **Controls:** Create account → register → `POST /v1/auth/email/request-verification` (silent) → S5 · Sign in → S2.
- **States:** email already used → "An account with this email exists · Sign in instead" (link) ; weak password →
  checklist shows which rule fails.
- **Back:** S2 (asks D03 if fields typed).
- **Why:** verification is requested in the background so recovery works later without blocking the first task.

### S4 · Server settings
- **Purpose:** point the app at the STEER server.
- **Entry:** first run with no server; S2 footer; ST01/ST02.
- **Data:** `GET /v1/health` on the typed URL.
- **Layout:** URL field (mono) with example; **Test connection**; result line (glyph + "Connected · version x" or the
  reason); **Save**; "Reset to default" text button.
- **Controls:** Test → health check → result · Save → stores locally, closes scoped caches → previous page ·
  Reset → local default → result line.
- **States:** invalid URL → field error; unreachable → "Can't reach this address" with the error class.
- **Back:** previous page; changing server signs out the old server's session (warned in D03 text).
- **Why:** reachable from every gate so a wrong address can always be fixed.

### S5 · Onboarding wizard (one resumable route; steps S6–S10 are its frames)
- **Purpose:** learn enough to be useful on day one.
- **Entry:** after S3; gate 7 when unfinished; Me › N12 "Answer setup questions again" (`POST /v1/onboarding/restart`).
- **Data:** `GET /v1/onboarding` (state, progress), `GET /v1/onboarding/questions`,
  `POST /v1/onboarding/answer`, `POST /v1/onboarding/skip`, `POST /v1/onboarding/finish`.
- **Layout per step:** progress as "3 of 10" text + thin bar; Instrument Serif question; helper line; the input;
  **Next** (primary, bottom); "Skip" (only on optional questions: work, voice); Back arrow.
  Steps in order (from the backend): name (text) · role (choice) · work (text, optional) · goals (multi) · timezone
  (auto-detected, editable) · currency (3-letter, suggested from region) · quiet hours (two hour pickers) · briefing
  time · autonomy (Careful / Balanced / Hands-off cards with one-line meaning each) · voice (tone + optional sample,
  optional).
- **Controls:** Next → answer → next step (422 shows under the field) · Skip → skip → next · Back → previous step
  (answers kept) · Finish (on S10) → finish → Today with first-task suggestion.
- **S10 finished frame:** "Ready, {name}" + three summary lines (quiet hours, briefing time, autonomy) each with
  "Change" → that step; **Go to Today**.
- **States:** offline → ST06 (answers typed so far kept locally); finish fails → stays on S10 with Try again.
- **Back:** step back; on step 1, D03 "Leave setup? You can finish later" → sign-out not implied, app shows S5 next start.
- **Why:** autonomy chosen here feeds approvals; quiet hours feed notifications; currency/timezone feed every number.

### N01 · Request password reset
- **Data:** `POST /v1/auth/password/forgot` {email}.
- **Layout:** Serif "Reset your password"; Email; **Send reset link**; after sending: neutral state "If an account
  exists for this email, a link is on its way" (never confirms an account exists) + "Resend" (disabled 60 s with
  countdown) + "I have a code" → N02.
- **Back:** S2. **Why:** neutral wording prevents account discovery.

### N02 · Set new password
- **Entry:** reset deep link (token kept out of logs) or "I have a code" (paste token field).
- **Data:** `POST /v1/auth/password/reset` {token, new_password}.
- **Layout:** New password + checklist; Confirm; **Set password**.
- **Controls:** Set password → reset → success card "Password changed · all devices signed out" → **Sign in** (S2).
- **States:** expired/used token → "This link expired" + **Send a new link** (N01). **Back:** S2 (D03 if typed).
- **Why:** reset revokes sessions (backend behaviour), so the success copy says so.

### N03 · Email verification
- **Entry:** Me › N12/N13 "Verify email"; verification deep link.
- **Data:** `GET /v1/auth/email/status`, `POST /v1/auth/email/request-verification`, `POST /v1/auth/email/verify`.
- **Layout:** status glyph + "Verified" / "Not verified yet"; **Send link** (60 s cooldown); paste-code field.
- **Back:** origin (Me or S2 if signed out). **Why:** verified email is what makes password recovery possible.

---------------------------------------------------------------------------------------------------------------------
## B. The five tab homes (5)

### S11 · Today
- **Purpose:** answer "what needs me?" before "what can I do?".
- **Entry:** app start; Today tab; most "Done" returns.
- **Data:** `GET /v1/briefing/latest` (404 = none yet), `GET /v1/approvals?status=pending`, `GET /v1/tasks`,
  `GET /v1/calendar/events` (today), `GET /v1/watchers/upcoming`, `GET /v1/questions` (open), `GET /v1/notifications`
  (unread count). Pull to refresh → `POST /v1/sync/push` then `GET /v1/sync/pull`, then the reads.
- **Layout (top → bottom):**
  1. Header: Tri 64 (state from section 5 of 01) · date in Bebas ("MON 16 NOV") · bell with unread count · avatar → Me.
  2. Bloom behind header; Instrument Serif greeting: "Good morning, Dan. Two things need you."
  3. **Needs you** row (max 3 cards, the third clipped to show there are more): approval cards ("Email to Ada ·
     Review →"), due-today watchers, STEER's questions. Each card: glyph, one-line consequence, "Review" text button.
  4. **Briefing** card: first two lines of today's briefing + "Read briefing" (or "Make today's briefing" if none).
  5. **Next up**: time-ordered list mixing events and due tasks (event rows show "Leave by 09:20" when travel is set).
  6. **Tools row**: 4 recent tools + "All tools →" (S63).
  7. **Ask bar** (02 §2).
- **Controls:** Review (approval) → S19 scrolled to that item · Read briefing → S13 · Make briefing → `POST
  /v1/briefing/generate` → S13 when ready · event row → S15 · task checkbox → `sync:tasks` (offline-first) then
  `POST /v1/tasks/{id}/complete`; toast "Done · Undo" (Undo → sync:tasks status open) · task row → N05 · watcher row →
  N06 item sheet · question card → S78 item · bell → S14 · avatar → S27 · tool tile → that tool · All tools → S63 ·
  "Tasks" header link → N04 · "Activity" (overflow) → S30.
- **States:** first day → S12 frame (empty Today: Serif "Let's set up your day" + 3 first-task suggestions from goals);
  offline → ST05 banner, cached content, Ask bar shows "Needs internet" on send.
- **Back:** none (root). **Why:** approvals come first because nothing consequential happens without them.

### S16 · Chat with STEER
- **Purpose:** ask, delegate, see what STEER did.
- **Entry:** Chat tab; Ask bar; "Ask about this"; N08 resume.
- **Data:** `POST /v1/agent/run` {goal, conversation context}; `GET /v1/agent/runs`;
  `POST /v1/agent/runs/{run_id}/cancel`; attachments via `POST /v1/documents/upload`; scan via `POST /v1/ocr/scan`.
- **Layout:** header: Tri 20 + "STEER" + history icon (N08) + overflow (New chat, Voice settings); message list (your
  messages right, on `surface/2`; STEER left, no bubble, Inter body, with result strip chips under each answer, and
  generated images inline with "Saved to Documents"); bottom composer: paperclip · text field (grows to 6 lines) ·
  model pill ("Smart" / "Fast", from AI preferences) · mic / send (send replaces mic when text exists).
- **Controls:** Send → run → Tri thinking; while working the send button becomes **Stop** (cancel) · chip "Waiting:
  Email to Ada" → S19 item · chip "✓ Expense added" → that record · image → N11 preview · paperclip → SH10 (Photo,
  File, Scan receipt, Document from library) · mic tap → S17 dictate into the field; mic long-press → S99 voice chat ·
  model pill → sheet with Smart/Fast (`PUT /v1/ai/preferences`) · history → N08 · suggestion chips under an empty chat
  ("Plan my week", "Summarise my inbox", "Make flashcards from a file") → fill the field (never auto-send).
- **States:** no AI key (non-owner) → D10; run failed → error line with the plain code meaning (no_internet,
  usage_limit, rate_limited, keys_rejected...) and Try again; stopped_loop/max_steps → STEER's own sentence + "Continue".
- **Back:** root. **Why:** the result strip turns words into openable records, so chat is never a dead end.

### S19 · Approvals (Waiting / Recent)
- **Purpose:** decide what STEER may do.
- **Data:** `GET /v1/approvals?status=pending`; Recent: `?status=executed`, `failed`, `rejected`, plus `unknown`;
  `POST /v1/approvals/{id}/approve` (with edited arguments), `POST /v1/approvals/{id}/reject`.
- **Layout:** segmented "Waiting (3) | Recent"; each Waiting card (consequence-first):
  1. Line 1 (Inter 17/600): what will happen — "Send an email to Ada Okafor".
  2. Exact content block (scrollable): To / Subject / full body, or amount and payee, or the message text.
  3. "Why": STEER's reason in one or two lines, with source chip ("From: your request at 08:12").
  4. Risk line with glyph: "Leaves STEER · can't be unsent" / "Changes stock" / "Reversible".
  5. Actions: **Reject** (secondary) · **Edit** (→ S20 sheet) · **Hold to approve** (primary, 0.6 s ring) for
     high-consequence; plain **Approve** tap for reversible ones.
  "Rules" link in header → S22.
- **Controls:** Hold to approve → approve → card animates to Recent with "Sending…" → final glyph · Approve (tap) →
  same · Edit → S20 → "Save and approve" · Reject → optional reason sheet (one line) → reject · Recent row → N09 run
  detail or N21 delivery detail · "unknown" row → **Check status** (N21/N09).
- **States:** none waiting → Serif "Nothing needs you" + link to Rules; approval expired/changed → D07 "This changed
  since you opened it" + Reload.
- **Back:** root. **Why:** exact content before the button; nobody approves a summary of an email.

### S23 · Shop (root)
- **Purpose:** today's trading at a glance and the fastest path to a sale.
- **Data:** `GET /v1/shop/today`, `GET /v1/shop/products?low_stock_only=true`, `GET /v1/shop/debtors`,
  `GET /v1/shop/carts` (held count), `GET /v1/shop/profile`.
- **Layout:** header "SHOP" Bebas + shop name; hero: today's sales total in Bebas 64 with count and "vs yesterday" in
  words; big **New sale** (primary, bottom third); 3 tiles: Stock (low count) · Who owes me (total) · Held carts
  (count); "Recent sales" list (5); "More shop tools →"; Ask bar.
- **Controls:** New sale → S24 · Stock → S25 · Who owes me → S26 · Held carts → S88 · sale row → N31 · More shop tools →
  S84 · Ask bar → S16 with "About: my shop".
- **States:** no shop profile → Serif "Set up your shop in a minute" → N32 (profile tab) ; "Hide Shop" link (UI
  preference). **Why:** a sale is the most frequent shop action, so it is the one primary button.

### S27 · Me
- **Purpose:** you, your settings, your devices, and admin if you own the platform.
- **Data:** `GET /v1/auth/me`, `GET /v1/people/me`, `GET /v1/providers/keys` (count), `GET /v1/devices`,
  `GET /v1/admin/me` (decides Admin row visibility).
- **Layout:** profile card (name, STEER ID in mono, avatar; "Edit" → N12); groups:
  **STEER for you**: What STEER knows (S29) · STEER's questions (S78) · Routines (S80) · Night work (S81) ·
  Autonomy rules (S22) · Display (Counter mode, reduce transparency, text size: UI-only local settings).
  **Connections**: My AI keys (S28) · Web search (S76) · Connected services (N14) · Notifications (S31).
  **Security**: Account security (N13) · My phones (S77) · Offline sync (N16) · Email verification (N03).
  **Work**: Customer care (S91 → S55) · Spaces (N23) · All tools (S63).
  **Admin** (only if `GET /v1/admin/me` allows): Admin (S92).
  Footer: app version · server · **Sign out**.
- **Controls:** each row → its page · Sign out → D02 confirm → `POST /v1/auth/logout` (local clear even offline) → S2.
- **Back:** root. **Why:** setup links live here once; feature pages deep-link to them and come back.

---------------------------------------------------------------------------------------------------------------------
## C. Today and planning (9)

### S13 · Morning briefing
- **Data:** `GET /v1/briefing/latest`, `POST /v1/briefing/generate`, `POST /v1/voice/speak` (natural voice if on,
  else phone voice).
- **Layout:** Bebas date; Instrument Serif lead line; sections as cards (Today's events, Due tasks, Money, Waiting for
  you, Weather if set); each item tappable; bottom bar: **Listen** · "History" (N07) · "Regenerate".
- **Controls:** item → its record · Listen → speak (MP3) or phone voice on 503 `use_phone_voice` · Regenerate →
  generate (confirm if today's exists: "Replace today's briefing?") · History → N07.
- **Back:** Today. **Why:** the briefing is a launch pad, so every line opens the thing it mentions.

### S14 · Notifications
- **Data:** `GET /v1/notifications`, `POST /v1/notifications/{id}/read`, `POST /v1/notifications/read-all`,
  `POST /v1/notifications/flush` (send held ones now).
- **Layout:** "Held during quiet hours (N) · Show now" banner when relevant; list grouped Today/Earlier; unread rows in
  `text/1` with a dot glyph; "Mark all read".
- **Controls:** row → mark read → resolve target (02 §4 link rule) · Show now → flush · Settings (header) → S31.
- **Back:** Today.

### S15 · Event detail
- **Data:** `GET/PATCH/DELETE /v1/calendar/events/{id}`, `POST /v1/calendar/leave-now/check`, `GET /v1/travel/route`,
  `GET /v1/calendar/conflicts`.
- **Layout:** title (Inter 28); time range in Bebas; place with "Leave by 09:20 · 25 min by car" when route known;
  conflict line with glyph if overlapping; notes; attendees (contacts); actions row: Edit · Remind me · Ask about this ·
  Delete.
- **Controls:** Edit → SH03 event editor → PATCH · Remind me → SH02 reminder (creates a watcher `POST /v1/watchers`
  or scheduler job; labelled by what it creates) · Directions → external maps · Delete → D02 → DELETE → back with Undo
  not available (honest) · conflict line → the other event · attendee → contact S46 detail.
- **Back:** origin.

### S30 · Activity (what STEER did / while you slept)
- **Data:** `GET /v1/activity`, `GET /v1/nightshift/report`.
- **Layout:** "While you slept" summary card when a night cycle ran; timeline grouped by day; each row: glyph, plain
  sentence, time, source ("Night work", "Your request", "Routine").
- **Controls:** row → N09 run detail or the record · filter chips (All, Needs you, Done, Failed) → local filter.

### S78 · STEER's questions
- **Data:** `GET /v1/questions`, `POST /v1/questions/{id}/answer`, `POST /v1/questions/{id}/dismiss`.
- **Layout:** one question per card, Serif text, answer input or choices, **Answer**, "Not now".
- **Controls:** Answer → answer → next card · Not now → dismiss. **Why:** answers become memory (S29).

### N04 · Tasks
- **Data:** `GET /v1/tasks`, `POST /v1/tasks`, `POST /v1/tasks/{id}/complete`; edits/deletes/reopen via `sync:tasks`
  (offline-first; the backend has no separate edit route).
- **Layout:** segmented views: Today · Upcoming · No date · Done (views are filters on due date and status; there is
  no user-defined "list" field in the backend, so I don't draw named lists); rows: checkbox, title, due in words,
  priority glyph (!! high, none normal, ↓ low), "from STEER" tag when `source=agent`; + button (bottom-right).
- **Controls:** + → SH01 task editor → create · checkbox → complete (Undo via sync) · row → N05 · swipe left →
  "Cancel task" (D02) via sync.
- **States:** pending sync glyph on rows not yet uploaded; conflict → N16.

### N05 · Task detail
- Title, notes, due, priority, source, created/completed times; **Edit** (SH01) · **Complete/Reopen** · **Cancel task** ·
  "Ask about this". Data via tasks routes + `sync:tasks`. Back → N04 or origin.

### N06 · Reminders and watches
- **Data:** `GET /v1/watchers`, `GET /v1/watchers/upcoming`, `POST /v1/watchers`, `PATCH /v1/watchers/{id}`,
  `POST /v1/watchers/{id}/resolve`, `POST /v1/watchers/{id}/snooze`, `DELETE /v1/watchers/{id}`.
- **Layout:** Upcoming list (what, when, repeat), "Resolved" collapsed; + New reminder.
- **Controls:** row → SH02 (Done · Snooze 1 h / tomorrow / pick · Edit · Delete) · + → SH02 create.

### N07 · Briefing history
- `GET /v1/briefing/history`; list by date (Bebas day + first line); row → S13 showing that briefing (read-only).

---------------------------------------------------------------------------------------------------------------------
## D. Chat, drafts and stored material (8)

### S17 · Dictate into the composer (state frame of S16)
- Listening strip replaces the composer: live level bars, "Listening…", **Done** and **Cancel**. Data:
  native recognizer or `POST /v1/voice/transcribe`. Done → text lands in the S16 field for editing (never auto-sent).
  Cancel → discard. Why separate from S99: dictation is for editing; voice chat is a conversation.

### S99 · Voice chat
- **Data:** `POST /v1/agent/voice` (audio → transcript → run → reply), `POST /v1/voice/speak` for replies when natural
  voice is on, phone voice otherwise.
- **Layout:** `bg/void`; "× Close" pill top-left; Tri 200 centred with bloom; state line under it ("Listening…",
  "Thinking…", "Speaking…"); your last words in Inter 20 and STEER's reply in Instrument Serif 22 below; bottom:
  keyboard icon (→ S16 with transcript), big **Finish & send** button (ends listening now), "Stop speaking" when
  speaking.
- **Behaviour (from current code):** a natural pause ends your turn and submits automatically (one turn per pause); the
  screen says so: "Sends when you pause · tap Finish to send now". Close cancels without sending.
- **Controls:** Finish & send → stop listening → submit · × Close → cancel → back · keyboard → S16 (transcript in the
  field, not sent) · approval chip in a reply → S19 item.
- **States:** mic permission denied → OS settings link; offline → "Voice chat needs internet"; no Groq key → D10.

### S71 · Message composer (email / Telegram / SMS draft to a contact)
- **Data:** `POST /v1/messages/draft`, `POST /v1/messages/send?confirm=true` (428 without confirm), contacts.
- **Layout:** To (contact picker, shows channel options the contact has); Channel segmented (Email · Telegram);
  Subject (email); Body; "Draft with STEER" (AI, marked "uses AI"); **Review & send**.
- **Controls:** Review & send → S72 confirmation sheet (full content, channel, recipient) → send with confirm → N21
  delivery detail · Draft with STEER → draft → fills body · missing sender → ST11 → N19 → back with draft kept.
- **Back:** saves to Drafts (S79) automatically ("Draft saved").

### S79 · Drafts
- `GET /v1/drafts`; edits via `sync:drafts`. Rows: recipient, first line, channel, updated. Row → S71 with the draft.
  Swipe → Delete (D02, via sync).

### S82 · Scans and transcripts
- `GET /v1/ocr/scans`, `GET /v1/ocr/scans/{id}`, `GET /v1/voice/transcripts`. Segmented Scans | Voice notes.
  Scan row → S18 scan result (read-only if already saved). Transcript row → text with "Ask about this", "Make
  flashcards" (→ N26), "Copy".

### N08 · Past conversations and runs
- `GET /v1/agent/runs`; list: first line of your request, status glyph + word, time, trigger (You, Voice, Night work,
  Routine, Chat @steer). Row → N09. "Resume" on a row → S16 with that context.

### N09 · Run detail
- **Data:** the run from `GET /v1/agent/runs` and its steps from `GET /v1/activity` (filtered on the phone by run ID);
  `POST /v1/agent/runs/{id}/cancel`. **GAP:** there is no single-run route (`GET /v1/agent/runs/{id}`) and activity has
  no run filter, so an old run beyond the list limit can't be opened from a link yet.
- **Layout:** your request; status line; step list (plain sentences: "Looked up your calendar", "Drafted an email");
  each tool step expandable to show technical name and inputs (diagnostics, collapsed by default); approvals created
  (→ S19); records created (→ records); **Stop** if still running.
- **Why:** this is where "unknown" gets resolved by looking, not guessing.

### N10 · Documents and files
- **Data:** `GET /v1/documents`, `GET /v1/documents/search`, `POST /v1/documents/upload`, `GET /v1/files`,
  `DELETE /v1/documents/{id}`, `DELETE /v1/files/{id}`.
- **Layout:** search field; filter chips (All, Uploaded, Generated, Images, Received nearby); grid/list toggle; + Upload.
- **Controls:** item → N11 · + → picker (Files, Photos, Scan) → upload · long-press → Share (S39) · Send nearby (S98) ·
  Delete (D02).

### N11 · Document / file detail
- **Data:** `GET /v1/documents/{id}`, `GET /v1/documents/{id}/content`, `GET /v1/files/{id}/download`.
- **Layout:** preview (image/PDF first page/text); name, size, source, licence note for generated images; actions:
  Download · Share · Send nearby · Make flashcards / quiz (→ S68 with this file) · Make a file from it (S74) ·
  Ask about this · Delete.

---------------------------------------------------------------------------------------------------------------------
## E. Approval rules (1)

### S22 · Autonomy rules
- **Data:** `GET /v1/autonomy`, `PUT /v1/autonomy`, `POST /v1/autonomy/reset`.
- **Layout:** preset row (Careful · Balanced · Hands-off, the current one marked); then one row per area (email,
  messages, money, shop, calendar, tasks, content, study, documents, travel, contacts, habits, spaces), each with a
  5-step control: Off · Suggest · Draft · Ask first · Act, and one line explaining the chosen step in plain words
  ("STEER drafts emails; you send them"). Note under Act: "Sending and paying always ask, whatever you choose" when the
  backend enforces approval for those tools.
- **Controls:** preset → PUT all areas (D01-style preview of what changes) · step → PUT that area · Reset → D02 → reset.
- **Back:** S19 or Me.
