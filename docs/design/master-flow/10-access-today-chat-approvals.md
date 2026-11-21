# 10 · Access, first open, Today, Chat, Inbox decisions

Owner: Claude. Format: [00-CONVENTIONS](00-CONVENTIONS.md). Navigation, overlays (O-…) and global states (G…):
[01-NAVIGATION](01-NAVIGATION.md). Decisions (D…): [90-DECISIONS](90-DECISIONS.md). **GAP** = not built yet.

Change log (17 Nov): bottom bar is now Home · Tools · STEER · Shop · Settings (user decision); the old Home tab became Home sections; Me became Settings. S6–S10 merged into S5 (one first-open screen, research decision; the later questions move to Settings › Setup
questions and to the moment they matter). S14 and S19 become sections of the Home tab (same IDs). New overlays O-PLAN,
O-ASK (the old O-INBOX root was retired when Inbox became Home sections).

---------------------------------------------------------------------------------------------------------------------
## A. Access

### S1 · Launch (state)
- Purpose: show the mark while the gates run (01 §3). Entry: app start. Data: none, then gates.
- Elements: STEER mark, "Checking your account…" after 2 s. No buttons. States: any gate failure → its G-state.

### S2 · Sign in
- Purpose: sign in. Who: anyone. Entry: gates, sign-out, N02 success, G01/G02/G04 "Sign out".
- Data: `POST /v1/auth/login` → `POST /v1/devices/register`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Email | field | type | — | — | keyboard: email |
| Password | field + show/hide | type / toggle | — | — | |
| Sign in | primary button | sign in, register phone, run gates | S11 or S5 or G-state | login, devices/register | 401 → D01 wrong details; 429 → G09; offline → G06 |
| Forgot password? | link | open | N01 (email prefilled) | — | |
| Create account | link | open | S3 | — | |
| Server: name · Change | footer link | open | S4 | — | |

- Back: closes app. Tools: none.

### S3 · Create account
| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Name, Email, Password | fields + password rules checklist | type | — | — | rules shown as text + glyph |
| Create account | primary | register, request email verification silently | S5 | `POST /v1/auth/register`, `POST /v1/auth/email/request-verification` | email in use → D02 |
| I have an account | link | | S2 | | |
- Back: S2 (D03 if typed).

### S4 · Server
| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Server address | field (mono) | type | — | — | |
| Test | button | check | result line | `GET /v1/health` | |
| Save | primary | store, close old account's views | previous | local | changing server signs out (D04) |
| Reset to default | link | local | — | — | |

### S5 · First open (one screen; S6–S10 merged)
- Purpose: name + what STEER is for; detected time zone and currency. Data: `GET /v1/onboarding`,
  `POST /v1/onboarding/answer` (name, role, goals), `POST /v1/onboarding/finish`; time zone and currency answered from
  the phone's settings.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Your first name | field | type | — | answer `name` | |
| 8 use cards (Run my shop, Study, Teach, Money and bills, Plan my day, Customer care, Create content, Family and friends) | multi-select; tap a chosen one again = Main | select | — | answer `role` (main) + `goals` (all) | at least one required |
| Found on your phone | "Lagos time · Naira" + Change | change | sheet with time zone and currency pickers | answer `timezone`, `currency` | |
| Start using STEER | primary | finish | S11 with "Start here" for the main use | `POST /v1/onboarding/finish` | offline → G06, answers kept |
- Later questions (quiet hours, briefing time, autonomy, writing voice): Settings › Setup questions (S27 → O-SETUPQ) and
  asked at the moment they matter (first briefing, first approval, first draft) — D12.
- Back: none (first run). Tools: onboarding.

### N01 · Forgot password
- Purpose: request a password reset email without confirming whether an account exists.
- Entry: `S2` "Forgot password?" link or expired token redirect from `N02`. Data: `POST /v1/auth/password/forgot`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin indicator | return | `S2` | — | discards unsent input |
| Email | field (prefilled from `S2` if typed) | type | — | — | keyboard: email |
| Send reset link | primary button | submit | neutral state on `N01` | `POST /v1/auth/password/forgot` | always shows "If an account exists…" (no enumeration); offline → `G06` |
| Resend link | countdown / retry (`60 s`) | resend | `N01` | `POST /v1/auth/password/forgot` | enabled after cooldown |
| I have a code | secondary link | open | `N02` | — | proceed with emailed reset token/code |
- States: idle; cooldown (`60 s`); rate limited → `G09`; offline → `G06`. Back: `S2`. Tools: none.

### N02 · Set new password
- Purpose: set a new password using a valid reset code/token and sign out all existing sessions.
- Entry: reset link deep-link or `N01` "I have a code". Data: `POST /v1/auth/password/reset`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | cancel reset | return | `S2` | — | unsaved entry guarded (`D03`) |
| Reset code | token/code input (hidden if deep-linked) | type / paste | — | — | expired token → `D05` → `N01` |
| New password | field + show/hide + rule checklist | type | — | — | rules shown as text + glyph |
| Confirm password | match indicator | type | — | — | inline mismatch check |
| Set password | primary button | reset password | `S2` ("Password changed, all phones signed out") | `POST /v1/auth/password/reset` | revokes sessions; invalid/expired → `D05` → `N01` |
- States: expired link → `D05`; validation error; offline → `G06`. Back: `S2`. Tools: none.

### N03 · Email verification
- Purpose: show email verification state and verify with code or resend link.
- Entry: `S27` / `N12`, `G01`–`G02` gate, verification deep link. Data: `GET /v1/auth/email/status`, `POST /v1/auth/email/request-verification`, `POST /v1/auth/email/verify`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin route | return | origin (`S27` / `N12` / gate) | — | re-checks verification gate |
| Status banner | Verified / Not yet verified + email | refresh | `N03` | `GET /v1/auth/email/status` | shows actual server status |
| Verification code | code input field | type / paste | — | — | — |
| Verify | primary button | submit code | origin on verified | `POST /v1/auth/email/verify` | invalid/expired code explained inline |
| Send link | button (`60 s` cooldown) | request email | `N03` countdown | `POST /v1/auth/email/request-verification` | rate limited → `G09`; offline → `G06` |
- States: unverified; cooldown; verified; offline → `G06`. Back: origin. Tools: none.

---------------------------------------------------------------------------------------------------------------------
## B. Home (tab 1)

### S11 · Home
- Purpose: what needs me, then what's next, then my tools. Entry: tab, app start, most "Done" returns.
- Data: `GET /v1/approvals?status=pending`, waiting questions (runs with `needs_input`, **GAP** dedicated list),
  `GET /v1/briefing/latest`, `GET /v1/tasks`, `GET /v1/calendar/events`, `GET /v1/watchers/upcoming`,
  `GET /v1/notifications` (count); pull to refresh = `POST /v1/sync/push` + `GET /v1/sync/pull`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Date + greeting | "TUE 17 NOV", "Good afternoon, Dan." | — | — | — | |
| Scan icon | camera | open | O-SCAN | — | camera permission first: O-PERM |
| Avatar | initial | open | S27 | — | |
| Needs you card | top item (approval consequence or STEER's question) + "+N more" | tap | approval → Home › Needs you (S19) at that item; question → O-ASK | — | none waiting → hidden |
| Start here card | first task for the main use (no AI needed) | tap | that tool | — | shown until done once |
| STEER is working chip | "To-do list · 2 of 5 done · View" for a running/finished job | tap | O-PLAN | `GET /v1/agent/runs` | only when a job has a plan |
| Pinned row (up to 4) + Edit | user-pinned tools | tap tool / Edit | tool page / O-PINS | local (**GAP** server pins) | never moves by itself |
| Suggested row | tools with a reason ("Electricity due Friday") | tap | tool page prefilled | various | adapts; label says why |
| Briefing card | first two lines / "Make today's briefing" | tap / make | S13 | `POST /v1/briefing/generate` | AI: O-KEY if no key |
| Next up list | events, due tasks, reminders by time | tap row | O-NEXT for that record (or S15 / N05) | — | task checkbox → complete (`POST /v1/tasks/{id}/complete`, Undo via sync) |
| All tools link | | open | S63 | | |
| Ask bar | + / field / mic | see 01 §2 | O-SCAN / O-FIND / S99 | | |
- States: first day = S12 (empty Today with three first tasks for the chosen uses); offline = G05 banner; loading =
  skeleton. Back: root. Tools: tasks_*, watchers_*, briefing_*, calendar_list, approvals.

### S13 · Briefing
- Purpose: structured morning/evening summary of today's plan, tasks, money, waiting decisions, and weather.
- Entry: `S11` Briefing card or `N07` history row. Data: `GET /v1/briefing/latest`, `POST /v1/briefing/generate`, `POST /v1/voice/speak`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | `S11` / `N07` | — | — |
| Listen | audio play/stop toggle | read briefing aloud | inline player state | `POST /v1/voice/speak` | natural voice if enabled & online, else device voice (`D13`) |
| History | icon/link | open | `N07` | `GET /v1/briefing/history` | past daily briefings |
| ⋮ Menu | overflow actions | open | `O-TOOLACTIONS` | — | Share / Export (**GAP**) |
| Lead summary | AI-generated day headline | — | — | `GET /v1/briefing/latest` | clearly labelled AI-prepared |
| Brief sections (Events, Tasks, Money, Waiting, Weather) | grouped summary rows | tap row | `N39` / `S15` / `N05` / `S32` / `S19` | — | opens underlying record |
| Regenerate | secondary / refresh CTA | regenerate briefing | `S13` (`D14` replace confirm) | `POST /v1/briefing/generate` | requires AI key (`O-KEY` if missing); offline → shows cached brief |
- States: no briefing yet; generating; offline cached; no AI key → `O-KEY`. Back: `S11`/`N07`. Tools: `briefing_latest`, `briefing_generate`.

### S30 · Activity
- Purpose: chronological ledger of everything STEER and automated routines did, with filters and Undo where reversible.
- Entry: `S11` Activity link or morning report. Data: `GET /v1/activity`, `GET /v1/nightshift/report`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | `S11` | — | — |
| Filter chips | All · Needs you · Done · Failed | filter list | `S30` | `GET /v1/activity` | updates view in place |
| "While you slept" card | night-work summary & count | inspect | `S81` / `N09` | `GET /v1/nightshift/report` | shown when nightshift ran |
| Activity row | action, time, status glyph + word | open detail | `N09` or target record | — | status never colour-only |
| Undo (on reversible rows) | inline Undo button | reverse action | `S30` | target undo/delete route | omitted for external/irreversible actions |
- States: loading; empty; offline cached; filter empty. Back: `S11`. Tools: `activity_*`, `nightshift_*`.

### S78 · STEER's questions list
- Purpose: answer or defer all waiting `ask_user` and overnight clarification questions in one queue.
- Entry: `S11` / `S30` / night-work summary. Data: `GET /v1/questions`, `POST /v1/questions/{question_id}/answer`, `POST /v1/questions/{question_id}/dismiss`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | `S11` | — | live `ask_user` prompts also surface in `S19` and `S16` |
| Question card | question text + context + quick options or input field | pick option / type | — | — | — |
| Answer | primary button per card | submit answer | next question / resumes job | `POST /v1/questions/{question_id}/answer` | offline → `G06` queued |
| Not now | secondary button per card | dismiss / defer | removes card | `POST /v1/questions/{question_id}/dismiss` | leaves record safe |
- States: loading; empty ("No questions waiting"); offline → `G06`. Back: `S11`. Tools: `ask_user`, `questions_*`.

### N07 · Briefing history
- Purpose: browse and reopen previous days' generated briefings read-only.
- Entry: `S13` History button. Data: `GET /v1/briefing/history`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | `S13` | — | — |
| Date briefing row | date, lead snippet | open | `S13` (read-only day view) | `GET /v1/briefing/history` | no regenerate on past read-only view |
- States: loading; empty; offline cached. Back: `S13`. Tools: `briefing_latest`.

### N04 · Tasks · N05 · Task detail · N06 · Reminders
Canonical screen contracts and route details are in `30-work-learn-money-plan-tools.md` §N04–N06. Today links to N04;
N04 opens N05 and O-TASK; N05 opens O-REMIND; N06 opens O-REMIND. This section is navigation only.

---------------------------------------------------------------------------------------------------------------------
## C. STEER chat (centre tab)

### S16 · Chat with STEER
- Purpose: ask, delegate, see what STEER did, answer its questions, watch its to-do list.
- Data: `POST /v1/agent/run/stream` (live events; `POST /v1/agent/run` when streaming isn't possible), `GET /v1/agent/runs`,
  `GET /v1/agent/runs/{id}` (one run with its tool-call trail), `POST /v1/agent/runs/{id}/cancel`, `POST /v1/agent/runs/{id}/answer`,
  attachments `POST /v1/documents/upload`, scan `POST /v1/ocr/scan`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Header: mark + "STEER" · History | | open | N08 | | |
| Your message | bubble | long-press: copy, edit & resend (**GAP** edit) | — | | |
| STEER reply | text, images, result chips | chip tap | the record (expense, file, event…) or Home › Needs you (S19) for "Waiting: …" | | images "Saved to Documents" → N11 |
| To-do list chip | "To-do list · 2 of 5 done · View" | tap | O-PLAN | `run.plan` | small pop-up the first time a list appears (non-blocking) |
| Question card | question, option buttons, "Type your own" | tap option / type | sends answer, job continues in place | `POST /v1/agent/runs/{id}/answer` | multi-select shows checkboxes + Send; 409 → D15 already answered |
| Call card (after a call is approved) | "Calling Tunde… nearby / internet" | tap | S53 (Calling state) | phone client_action | |
| Tool-call trail (added 18 Nov, user request) | one line per tool STEER calls, written by the system, never by the AI: "Called shop_inventory_report" (+ friendly words for STEER's own tools, e.g. "Updated its to-do list") · status shape + word: Running / Done / Failed / Waiting for your approval / Skipped · one-line result ("3 items", "12 found") · time taken | tap a line | expands in place: exact inputs and the result summary; a "Waiting for your approval" line → S20 for that item | live from `POST /v1/agent/run/stream` events `tool_call.started` / `tool_call.finished`; afterwards from `run.activity` (`GET /v1/agent/runs/{id}`) | sits between your message and STEER's reply; 3+ lines collapse to "Used 5 tools" (tap to open); never hidden for approval or failed lines; failed line keeps the plain reason |
| Working state | mark thinking + Stop | Stop | stops before next step | `.../cancel` | partial work stays (N09) |
| Composer | + · text · model pill (Smart/Fast) · mic / send | + → O-ATTACH (photo, file, scan, document); model → O-MODEL (`PUT /v1/ai/preferences`); mic tap → S17 dictate; mic hold → S99 | | | no key → O-KEY; offline → G06 |
| Empty chat | 3 example chips for the person's uses | tap | fills the field (never sends) | | |
- States: failed run → plain reason by `error_code` (D16); stopped_loop / max_steps → STEER's sentence + Continue.
- Back: root. Tools: all agent tools; ask_user; plan_update.

### O-PLAN · STEER's to-do list (sheet attached to a reply)
| Element | Action | Result | Route |
|---|---|---|---|
| Filter All / STEER's / Mine | switch | list filters | local |
| Step row: checkbox, text, owner tag, due, note | tick / edit text / long-press reorder / ⋮ delete / mark "I'll do it" | changes held locally until Update | — |
| + Add a step | add | new row | — |
| Hide finished steps | toggle | collapse done | local |
| Remind me (on your steps) | set | reminder | `POST /v1/watchers` |
| Let STEER finish the rest on its own | toggle | uses that area's autonomy for remaining steps (D17) | `PUT /v1/autonomy` if changed |
| Update list | primary | sends the edited list; STEER continues from it; your steps copied to Tasks | **GAP** `PUT /v1/agent/runs/{id}/plan` + continue run; `POST /v1/tasks` |
| Cancel | | discard edits (D03) | |
| ⋮ | Share / Export (**GAP**) / Stop the job (`.../cancel`) | | |

### S17 · Dictate (frame) · S99 · Voice chat
| Screen | Elements → action → destination |
|---|---|
| S17 | Level bars, "Listening…", Done → transcript into the S16 field (never sent) · Cancel → discard. Native recognizer or `POST /v1/voice/transcribe` |
| S99 | Close (cancel) · mark (listening/thinking/speaking) · your words · STEER's reply (text + natural voice if on, else phone voice). Questions send on a pause. If STEER's plan leads to an action (send, pay, book, record), it shows the transcript with names and amounts highlighted + "Edit text" / "Looks right" before anything goes to approval (D18). Finish & send · keyboard → S16 with transcript. `POST /v1/agent/voice`, `POST /v1/voice/speak`. Mic permission first time: O-PERM. No Groq key: O-KEY |

### N08 · Past chats and jobs
- Purpose: browse past conversations and background STEER jobs by status and resume them.
- Entry: `S16` Header History button. Data: `GET /v1/agent/runs`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | `S16` | — | — |
| Search / Status filter | query + status filter chips | filter list | `N08` | `GET /v1/agent/runs` | statuses include "Waiting for your answer" |
| Run / chat row | first prompt line, status glyph + word, time, trigger | inspect job | `N09` | — | — |
| Resume | inline button on row | reopen thread | `S16` with prior context | — | — |
- States: loading; empty; offline cached. Back: `S16`. Tools: none.

### N09 · Job detail
- Purpose: inspect one exact agent run's prompt, editable to-do list, system tool-call trail, approvals, and outputs.
- Entry: `N08` row, `S30` activity row, or `S19` Recent approval row. Data: `GET /v1/agent/runs/{run_id}`, `GET /v1/agent/runs`, `GET /v1/activity`, `POST /v1/agent/runs/{run_id}/cancel`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | `N08` / `S30` | — | — |
| Request header | original request text, trigger, status glyph + word | — | — | `GET /v1/agent/runs/{run_id}` | — |
| To-do list card | current `run.plan` steps summary | open sheet | `O-PLAN` | — | editable while running/paused |
| Tool-call trail | system-recorded calls (`Called …`), status glyph + word, one-line result | tap line to expand | inline arguments & result summary | `GET /v1/agent/runs/{run_id}` | collapsed at 3+ lines unless failed/waiting approval |
| Approvals created | linked consequential items | open decision | `S19` | — | — |
| Outputs | created records (files, events, sales) | open record | target screen (`N11`, `S15`, etc.) | — | — |
| Stop | primary danger/control button (only while running) | halt job | `N09` updated state | `POST /v1/agent/runs/{run_id}/cancel` | partial work remains visible |
| Check status (on Unknown) | unknown-outcome banner | refresh state | `N09` (`D07`) | `GET /v1/agent/runs/{run_id}` | never claims synthetic success |
| Resume in chat | secondary button | continue thread | `S16` | — | — |
- States: loading; running; waiting input; completed; failed; unknown (`D07`). Back: `N08`/`S30`. Tools: none.

### S79 · Drafts
- Purpose: list, reopen, or delete saved outbound email/Telegram drafts.
- Entry: `S16`, `S43` / Comms shortcut, or Back-save from `S71`. Data: `GET /v1/drafts` (+ sync `drafts`).

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | origin | — | — |
| Draft row | recipient, subject/snippet, channel, updated time | open in composer | `S71` | `GET /v1/drafts` | restores draft content verbatim |
| Delete (row action / swipe) | delete control | confirm & remove | `S79` (`D06`) | sync draft delete | Undo toast for recoverable window |
- States: loading; empty; offline (local drafts kept). Back: origin. Tools: `message_draft`.

### S82 · Scans and voice notes
- Purpose: browse captured OCR scans and voice transcripts and launch next-step workflows from each capture.
- Entry: `S11` / `S16` captures library. Data: `GET /v1/ocr/scans`, `GET /v1/ocr/scans/{scan_id}`, `GET /v1/voice/transcripts`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back | origin | return | origin | — | — |
| Segment switch | Scans · Voice notes | switch view | `S82` | `GET /v1/ocr/scans` / `GET /v1/voice/transcripts` | keeps filter state |
| Scan button | `+ Scan document` | capture new scan | `O-SCAN` (`O-PERM`) | `POST /v1/ocr/scan` | camera permission check first |
| Scan row | thumbnail, extracted title/amount, date | inspect scan & actions | `O-NEXT` (`S18` / `S33` / `N11`) | `GET /v1/ocr/scans/{scan_id}` | log as expense, save doc, share |
| Voice transcript row | date, duration, transcript excerpt | expand text + open actions | `O-NEXT` (Make flashcards `S34`, Ask STEER `S16`, Copy) | `GET /v1/voice/transcripts` | — |
- States: loading; empty; no camera/mic permission → `O-PERM`; offline cached. Back: origin. Tools: `ocr_scan`, `voice_transcribe`.

---------------------------------------------------------------------------------------------------------------------
## D. Needs you: decisions (opened from Home; Messages = Codex file 20 on Home; Alerts = S14 via the bell)

### Home sections that replace the old Inbox root (O-INBOX retired)
| Element | Shows | Action | Goes to |
|---|---|---|---|
| Needs you card / "See all" | approvals + waiting questions | tap | S19 Decisions list |
| Messages section (dot) | latest conversations | tap | S50 (Codex) |
| Bell (dot) | notifications | tap | S14 |
| Activity and undo | link | open | S30 |

### S19 · Decisions (approvals and STEER's questions)
- Data: `GET /v1/approvals?status=pending`, waiting questions (runs `needs_input`), `POST /v1/approvals/{id}/approve`
  (with edited arguments), `POST /v1/approvals/{id}/reject`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Suggestion card (sometimes) | "You always approve recorded expenses. Record automatically?" | Keep asking / Record automatically | — | `PUT /v1/autonomy` (area) | D19; never for sending or paying |
| Question card | STEER's question + options | answer | job continues; card leaves | `.../answer` | same as S16 card |
| Reversible approval card | consequence line, why, "You can undo this" | Approve (one tap, Undo toast) / Reject | Recent | approve / reject | Undo = reverse where the record supports it |
| Consequential approval card | consequence, exact content (to, subject, full text / amount, payee), why, risk "Leaves STEER, can't be unsent" | Send/Pay/… → inline second confirm "Yes, send now" / Edit → S20 / Reject (optional reason) | Recent, N21 delivery, N09 | approve / reject | D20 tiers; offline → stays queued G06 |
| Rules link | | open | S22 | | |
| Recent tab (S21) | done / failed / rejected / not confirmed | row | N09 / N21 / record; not confirmed → D07 Check status | `GET /v1/approvals?status=…` | |
- Never: "Approve all". Empty: "Nothing needs you right now." Back: root.

### S20 · Edit before approving (sheet) · S22 · Autonomy rules · S14 · Alerts
| Screen | Elements → action → destination (route) |
|---|---|
| S20 | The action's fields, editable (text, recipient, amount, date) · Save and approve → approve with edited arguments → back to S19 · Cancel (D03) |
| S22 | Presets Careful / Balanced / Hands-off (D21 preview of changes) · 13 areas each Off / Suggest / Draft / Ask first / Act with one plain line · Reset (D06) · `GET/PUT /v1/autonomy`, `POST /v1/autonomy/reset` |
| S14 | Held-in-quiet-hours banner → Show now (`POST /v1/notifications/flush`) · rows → mark read (`.../read`) → resolve target (01 §6) · Mark all read · Settings → S31 |

---------------------------------------------------------------------------------------------------------------------
## Screens in this file
S1, S2, S3, S4, S5 (S6–S10 merged), N01, N02, N03, S11, S12, S13, S14, S30, S78, N04, N05, N06, N07, S16, S17, S99,
N08, N09, S79, S82, S19, S20, S21, S22, O-PLAN (+ shared overlays in 01).

---------------------------------------------------------------------------------------------------------------------
## E. Call states: outgoing and incoming states of S53 Call (Codex's file 20 owns S53)

Reconciled after Codex Review 8: S96 and S52 are not separate pages. They are the **Calling** and **Incoming**
states of the one S53 Call page, so media, permissions and endings can't diverge. S96/S52 stay only as legacy IDs.

### S53 state: Calling (outgoing; legacy S96)
- Purpose: the person (or STEER, after approval) is ringing one or more STEER users. Who: caller.
- Entry: call buttons in S51 / N22 / contact page; STEER's approved call (`client_action people.call.start`, F05).
- Data: internet: `POST /v1/people/conversations/{conversation_id}/calls`, `GET /v1/people/calls/{call_id}`; nearby: phone `NearbyCalls.start` (local Wi-Fi/hotspot).

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Who | name(s), photo(s); group: "Ringing 3 people" | — | — | — | |
| Route line | "Nearby (same Wi-Fi)" or "Internet" | — | — | — | auto falls back to internet; only an explicit nearby request with a Bluetooth-only peer shows "Calls need the same Wi-Fi or a hotspot" |
| Status | Ringing… / X joined / No answer | — | — | call status | only people who accept join; others shown as missed |
| Mute, speaker, video | toggles | toggle | — | phone | mic/camera start only after the first person accepts |
| Add a person | — | — | — | **GAP** | no route adds a participant to an active call yet |
| Cancel | button | cancel ringing | back to origin | `POST /v1/people/calls/{call_id}/{action}` (action=cancel) | |
| Someone accepts | — | — | S53 Connected state | — | |
- States: nobody answers (timeout) → "No answer" + Call again / Message instead; blocked or not connected → G07;
  offline and no nearby peer → G06. Back = Cancel (D06 not needed).

### S53 state: Incoming (legacy S52)
- Purpose: someone is calling this person. Entry: push/in-app ring (background delivery on the phone is a **GAP**).
- Data: `GET /v1/people/calls/{call_id}`; actions `POST /v1/people/calls/{call_id}/{action}` (action=accept or decline); nearby: phone `NearbyCalls.accept()`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Caller | name, STEER ID, group name if a group call, route (nearby/internet) | — | — | — | |
| Accept (audio) / Accept with video | buttons | accept | S53 Connected state | `.../{action}` (accept) | mic/camera permission first time: O-PERM; media starts only now |
| Decline | button | decline | back | `.../{action}` (decline) | caller sees "Declined" |
| Message instead | button | open conversation with quick replies | S51 | — | |
- States: caller cancelled → "Missed call" notification (S14); blocked caller never rings. Back = Decline.


---------------------------------------------------------------------------------------------------------------------
## F. Message composer and day plan (added 18 Nov 2026 during the link check)

### S71 · Message composer (email / Telegram to a contact)
- Purpose: write and send a message outside STEER chat. Who: anyone with a sending channel set up.
- Entry: contact page (S46), email thread "Draft reply" (N17), drafts (S79), STEER's draft (approval edit S20), shop
  debtor reminder (S26).
- Data: `POST /v1/messages/draft` (AI draft), `POST /v1/messages/send?confirm=true` (428 without confirm),
  `GET /v1/outbound/smtp` (sender set up?), `GET /v1/drafts`.

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| To | contact picker; shows the channels this contact has | pick | — | `GET /v1/contacts` | a private contact is not a STEER user (use S51 for STEER chats) |
| Channel | Email · Telegram | switch | — | — | only channels that are set up are enabled; others show "Set up" → G11 |
| Subject (email) and Body | fields | type | — | — | draft saves automatically (D03) |
| Draft with STEER | button, marked "uses AI" | draft | fills Body | `POST /v1/messages/draft` | no key → O-KEY |
| Attach | file from Documents | pick | — | — | |
| Review and send | primary | open the final confirm | O-CONFIRM (exact recipient, channel, full text) → send → N21 delivery | `POST /v1/messages/send?confirm=true` | missing sender → G11 → N19 → back with the draft kept; offline → G06 (stays a draft) |
- States: unknown delivery outcome → D07. Back: saves to S79 drafts. Tools: message_draft, message_send.

### N39 · Day plan (accepted 17 Nov; spec by OpenCode)
- Purpose: set one daily goal and an ordered timetable of blocks referencing tasks, events, routines, or free time, each with explicit reminders (and capability-verified alarms on user-marked Important blocks).
- Entry: `S11` "Plan" / "Next up", `S13` briefing, `N06` Reminders, `S14` Notifications, or `S16` ("plan my day").
- Data: local store `mobile/src/dayplan` (works offline); `POST /v1/watchers`, `POST /v1/watchers/{watch_id}/resolve`, `POST /v1/watchers/{watch_id}/snooze`, `POST /v1/scheduler/schedules`, `GET /v1/calendar/events`, `GET /v1/calendar/free`, `POST /v1/time/plan-backwards`, `GET /v1/habits`, `GET /v1/notifications/prefs` (**GAP**: server `DayPlan` table & `delivery_class` on watches).
- Elements (top to bottom):

| Element | Shows | Action | Goes to | Route | Notes |
|---|---|---|---|---|---|
| Back / Done | date ("Tue 17 Nov") + dirty state | save or prompt discard | `S11` / origin | local store | unsaved changes trigger discard guard (`D03`) |
| Header menu (`⋮`) | Copy yesterday · Clear day · Duplicate | tap option | inline sheet / confirm | local (`D06` for Clear) | Clear deletes plan watches only (leaves source tasks/events); Undo 10 s; Copy yesterday never copies weekend without confirming date |
| Day goal field | single line ("What is today for?", max 80 chars, no newline) | type | — | local goal | replaces hub question on `S11` when set |
| Summary strip | live count (`12 blocks · 4 reminders · 1 alarm · 1 conflict`) | tap conflict count | scrolls to first conflict | local | alarm omitted when count = 0; capped at 12 warn / 16 refuse |
| Permission / revoked banner (conditional) | "Reminders are off" or "N alarms were turned off" | open OS/notification settings | `S31` / OS settings | phone permission API | shown only when notifications/exact-alarm permission is denied or revoked |
| Block row (timeline) | start (`09:00` or `+30`), source, title, duration, fixed/flex, Important badge, reminder chip (`Off` / `15 + 0`) or bell + `Alarm`, overlap warning | tap row / reminder chip; swipe Right = Done, Left = Skip | Add/Edit block sheet (below) or source record (`S15` / `N05` / `S42` / `S80`) | `POST /v1/watchers/{watch_id}/resolve` | long-press or sheet **Move up/down** reorders (non-gesture required); never Bell glyph alone without word `Alarm` |
| Ask STEER to suggest a plan | proposal CTA (visible on empty or via header) | draft non-binding schedule proposal | inline preview ("Use this plan") | `POST /v1/time/plan-backwards` + `GET /v1/calendar/free` | proposal only; agent can never mark blocks Important or set Alarm (`D1`) |
| Copy yesterday (empty state) | secondary CTA when plan has 0 blocks | clone prior day's blocks | `N39` populated draft | local | states exact copied date; resets done states |
| + Add block bar | **From task** · **From calendar** · **Free block** · **From routine** | open picker or block sheet | `N04` / `S42` / `S80` picker or Block sheet | `GET /v1/tasks`, `GET /v1/calendar/events` | edits source record rather than duplicating except Free blocks |
| Block Edit sheet: Core fields | Title, Start, Duration (`15/30/45/60/custom`), Fixed vs Flexible, Move up / Move down, Repeat, Notes | edit | — | `POST /v1/scheduler/schedules` (if Repeat set) | overlap allowed with inline warning ("Overlaps Standup 09:00–09:15") |
| Block Edit sheet: Lead-time chips | `Off · At time · 5 · 10 · 15 · 30 min` (up to 3) | toggle chips | updates reminder count | `POST /v1/watchers` (`lead_times_minutes`) | max 3 reminders; coalesced inside 5 min window |
| Block Edit sheet: Important & Alarm | **This block matters** switch + capability-checked **Alarm** switch + plain status line | toggle Important / Alarm | `S31` ("Open settings") if permission off | local OS Alarm check | Alarm switch shown **only** on Important blocks and **only** on supported OS; turning Important off removes Alarm cleanly; no disabled fake switch |
| Save plan (sticky footer) | count of reminders/alarms to schedule (only when dirty) | commit plan & register watches | `N39` receipt ("Plan saved · 4 reminders set · 1 alarm") | `POST /v1/watchers` (synced); local notifications | offline saves locally as "Will schedule when online"; full spec in `docs/design/opencode-ux/09-day-goal-and-timetable.md` |
- States: empty ("No plan for today"); drafting (unsaved); saved (with exact granted receipt); conflict; source changed in Calendar ("Review"); notification/alarm permission denied; alarm permission revoked; offline queued; past date (read-only); cleared (with 10 s Undo). Back: guards unsaved changes (`D03`), returns `S11` / origin. Tools: `calendar_*`, `watchers_*`, `tasks_*`, `habits_*`, `plan_backwards`.
