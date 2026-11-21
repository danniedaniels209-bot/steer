# 03 — Screens: access, tab roots, Today, Chat, Approvals

Format per screen: **Entry** · **Content** · **Controls → destination** · **States** · **Back**.
"WHY" is stated only where the connection is not obvious. Anything unbuilt in the backend is marked
**(gap)**. Nothing here is implemented.

---

## A. Access and onboarding (7)

### S2 Sign in — `Entry:` launch when no session; Deactivated state. `Back:` none (Android back exits app).
Content: mark, one-line product truth ("STEER works for you, with your approval"), email + password,
one primary action.
Controls → **Sign in** (S11 via gate) · **Forgot password?** (N01) · **Create account** (S3) ·
**Server** (S4, secondary, small) · password reveal toggle (inline, 20 px).
States: invalid credentials inline under the field (never a toast) · rate-limited = live countdown
("try again in 42 s") · network fail = inline "can't reach your server" + Retry · suspended = dedicated
copy, no retry loop · offline = blocked before submit with "Sign-in needs a connection".
WHY: sign-in is the only screen where a wrong password is a dead end, so the reset link sits beside
the field, not in help.

### S3 Create account — `Entry:` S2. `Back:` S2.
Content: email, password (with strength as a plain word, not a bar), optional display name, terms line.
Controls → **Create** (verification state) · **Sign in** (S2) · **Show password**.
States: email already exists → inline + "Sign in instead" link · weak password → one concrete rule
("at least 10 characters"), not a checklist of five · server unreachable → preserved form.
WHY: creation never drops into Today before activation; the next screen is the gate, deliberately.

### S4 Server — `Entry:` S2, N16, settings. `Back:` origin.
Content: current server (host, reachable/not), manual URL field, "Use STEER cloud" default.
Controls → **Test connection** (inline latency + version) · **Save & restart** (returns origin, clears
scoped caches first) · **Cancel**.
States: wrong host → named failure ("reachable, but not a STEER server") · TLS error → distinct copy ·
offline → cannot test, Save disabled with reason.
WHY: changing server must close old scoped views; this is where that promise is made visible.

### S5 Onboarding wizard — `Entry:` after first successful activation, if not completed. `Back:` per step.
One resumable route; steps S6–S10 are frames, not pages. Progress is honest: "Step 2 of 5", resumable.
Steps: (1) what STEER does + one permission at a time; (2) how you talk to it (text/voice); (3) what to
set up first, as a 2-column capability picker with **Skip** per tile; (4) notification permission with
the real benefit ("reminders and approvals arrive here"); (5) done + first task.
Controls → **Continue** · **Skip for now** (per step, not global) · **Back** · finish → S11.
States: permission denied → "You can turn this on later in Me" + continue, never a wall.
WHY: role selection is not a gate (`SCREEN-MAP` says avoid irreversible gates); the picker only
reorders Today's cards.

### N01 Request password reset — `Entry:` S2. `Back:` S2.
Content: one sentence that says the reply is the same for known and unknown addresses (this is the
anti-enumeration promise, stated to the user), email field.
Controls → **Send reset link** (neutral sent state: "If that address has an account, a link is on its
way") · **Resend** (disabled with countdown) · **Back to sign in**.
States: sent · rate-limited · mail provider failure (honest: "we couldn't send right now").
WHY: the neutral state is shown identically for both cases; that is the whole security property.

### N02 Set new password — `Entry:` reset deep link or pasted token. `Back:` S2.
Content: new password, confirm, one-line consequence: "This signs you out everywhere, including
paired phones."
Controls → **Set password** → success → S2 (no auto sign-in) · **Cancel** → S2.
States: expired token → explanation + "Request a new link" (N01) · used token → same · mismatch inline.
WHY: revoking sessions/devices/nearby keys is a real backend behaviour; the screen says so before it
happens, not after.

### N03 Email verification status — `Entry:` Me/account; verification link. `Back:` Me or S2.
Content: verified / not verified, the address, what stays limited until verified (honest list).
Controls → **Resend email** · **Change address** (N12/N13 path) · **I've verified** (re-check) ·
unauthenticated variant → **Continue to sign in**.
States: pending, verified, expired link, address changed under you.

---

## B. Tab roots (5)

### S11 Today — `Entry:` tab; after gate. `Back:` exits app (root).
Content, top to bottom:
1. Greeting row: "Good evening" + optional avatar + two 40 px icon actions: **Search** (S64) and
   **Notifications** (S14, with count).
2. The one question: display-l, e.g. **"What needs you today?"** — changes to a factual variant when
   there is nothing: "You're clear." When a day goal is set (`09`), the goal takes this slot verbatim
   and the question does not appear; tapping the goal opens **N39 Day plan**.
3. **Needs you** strip: up to 3 cards, horizontally peeking (third clipped by 8 px) — each card is one
   decision, not a module: "Approval: post to Instagram", "Check-in: 2 days left", "Task due 18:00".
4. Composer (see S16 component, compact): "Ask STEER anything" + mic + send.
5. Then sections in this order: **Next** (the next timed block + its reminder chip, or "No plan for
   today · Plan the day" → N39, `09`), Today's schedule (S15 items, 3 max + "See all" → S42), Tasks
   (N04, 3 max), Briefing card (S13), Reminders (N06), Activity (S30, 2 lines).
6. **All tools** is the last card of the Needs-you row when the row is short, and always present as
   the final "More" row — never buried.
Controls → card = its destination (S19/N16/N05) · composer = S16 with context · mic = S99 ·
long-press a task = complete sheet (S72 family).
States: empty (S12) = "Nothing is waiting on you. Ask for something, or set up a routine." + two
chips (S80, N04) · offline = inline "Offline until Fri 14:20 · queued changes send later" · lease
expired = Check-in required · running agent = one live card with Stop.
WHY: Today answers "what needs me" before "what can I do". Three cards is a decision budget, not a
feature list.

### S16 Chat — `Entry:` tab; every "Ask" in the app; agent result. `Back:` root.
Content: message list (agent text is plain on ink, user bubbles are `surface-3` right-aligned, 20 px
radius), a run/tool strip inside the stream for actions ("Used calendar · created event"), then the
composer.
Composer: text field (multiline, grows to 5 lines), left **attachment** (N10 picker), right **mic**
(S99) and **send** (circle, silver only when there is text), plus a quiet **model/route pill** above
the field ("Fast" / "Smart") that opens S28 when a key is missing.
Controls → send (streams; Stop replaces send while running) · attachment (library/camera/scan S82) ·
message long-press = copy/quote/ask-again · result card = Open / Undo / Ask again · header actions:
**History** (N08), **New chat**.
States: streaming · provider wait (step list, Stop) · no key (inline card → S28, never a dead end) ·
offline (draft kept, send disabled with "queued — needs a connection" only where the backend queues
it; otherwise "needs a connection", which is the honest version) · approval requested = the approval
card inline, tap → S19 · 429 = countdown · failed = reason + Retry.
WHY: the composer is the product's front door; it is the only place where "which model answered" is
visible, because the key rule makes that a user concern.

### S19 Approvals — `Entry:` tab; notification; chat card. `Back:` root.
Tabs: **Waiting** (default) · **Recent** (S21).
Content: one card per decision — **consequence first**, then exact action, then what it touches.
Card anatomy: app/module + who/what · the exact text or amount in a quote block · why it needs you
("sends a message", "spends money", "deletes a record") · status triple (Waiting/Executing/Unknown) ·
two actions.
Controls → **Review** (S20 detail) · **Approve** (primary; claim → executing) · **Reject** (secondary)
· overflow: **Rules** (S22) · Recent rows → outcome detail (N09/N21) · **Undo** where the backend
supports it.
States: empty = "Nothing is waiting. STEER will ask here before it sends, posts, pays or deletes."
· unknown row is visually distinct (dashed diamond) and offers **Check status**, not Approve ·
batch with >3 items groups by module with counts, not a flat infinite list.
WHY: an approval is a decision, so it gets a decision layout, not a notification layout.

### S23 Shop — `Entry:` tab (module may be off). `Back:` root.
Content: if no business yet → business chooser entry (S91) + "Sell without a business" escape;
otherwise: today's numbers strip (sales count, takings, low stock), primary **New sale** (S24),
then rows: Stock S25, Debtors S26, More tools S84.
Controls → New sale / Stock / Debtors / More · business switcher in header (S91) · report shortcut S90.
States: module disabled by user choice → S23 explains and links to enable, does not vanish silently ·
no records → single-sized empty with "Record first sale".
WHY: the shop is a tool, not a shopfront; the first action is always New sale.

### S27 Me — `Entry:` tab. `Back:` root.
Content: identity block (avatar, name, @handle S48), verification/activation line (honest: "Activated ·
check-in 6 days left"), then grouped rows:
- Account: N12 profile, N13 security & keys, S28 AI keys, S76 web search, S31 notifications.
- Devices & data: S77 phones, N16 offline & conflicts, S29 memory, N14 connections.
- Work: S55–S59 business, S80 routines, S81 night work, S92 admin (role only).
- Help: support, about, sign out.
Controls → each row · sign out (confirm, lists consequences: local data stays/clears per contract).
States: unverified email banner · check-in warning banner · admin row hidden for non-admins.

---

## C. Today and planning (9)

### S13 Briefing — `Entry:` Today card; notification. `Back:` Today.
Content: date, greeting, 3-line summary, sections (calendar, tasks due, money/stock heads-up, one
suggestion), "generated at" timestamp, honest "based on what STEER knows".
Controls → **Refresh** · **N07 history** · section item → its record · **Ask about this** → S16 with
briefing context.
States: not generated yet (what it needs), stale (>24 h, says so), generation failed (reason).
WHY: a briefing that hides its staleness is worse than none.

### S14 Notifications — `Entry:` Today bell. `Back:` Today.
Content: chronological, grouped by day, unread dot on the left, each row: icon, title, one-line body,
relative time, and the module it belongs to.
Controls → row = resolved destination (`02` §6, never approves) · **Mark all read** · filter chips by
module · swipe = dismiss (with 5 s Undo).
States: empty ("Nothing yet — reminders and approvals land here") · permission off (explain + OS
button) · stale token (silent, no user-facing error).

### S15 Event detail/editor — `Entry:` Today schedule, S42, agent result. `Back:` origin.
Content: title, when (start/end, all-day), where/link, attendees, notes, calendar source, reminder.
Controls → **Save** (origin refreshed) · **Delete** (confirm; recurring → "this event / series") ·
**Add reminder** (sheet) · **Open in calendar** (S42) · attendee → S46.
States: read-only calendar (external) shows lock + reason · conflict warning (overlaps another event,
informational) · offline edit → queued with honest label.

### S30 Activity — `Entry:` Today, Me, notifications. `Back:` origin.
Content: unified log of what STEER did: time, module, action, outcome triple, and a link to the record.
Filters: all / actions / runs / deliveries / errors.
Controls → row = N09 (run) or N21 (delivery) · filter chips · **Export** (gap: none specified → omit).
WHY: this is the trust surface; it must be complete enough that "did it send?" is answerable here.

### S78 Questions — `Entry:` Today, notification. `Back:` Today.
Content: a question STEER needs answered to continue (one per card), the reason it is asking, and
answer controls (choice chips, short text, date/time).
Controls → answer (submits, card resolves inline) · **Skip** (where the backend allows) · **Not now**.
States: expired question (says so, no answer control) · answered (shows the answer, 1 line).

### N04 Tasks and lists — `Entry:` Today, All tools, agent result. `Back:` origin.
Content: segmented **Tasks / Lists**, grouped by due (Overdue, Today, Tomorrow, Later, No date),
64 px rows with checkbox, title, due chip, list tag.
Controls → checkbox = complete (instant, 5 s Undo) · row = N05 · **+** = add sheet · filter by list ·
swipe = snooze / delete (both undoable).
States: empty per group (hidden if empty; one global empty) · offline = queued badge on the row ·
conflict = row shows "changed on server" and opens N16 compare.
WHY: completing a task is the highest-frequency action in the app, so it never requires a detail page.

### N05 Task/list item detail — `Entry:` N04, notification, agent result. `Back:` N04/origin.
Content: title, notes, due, list, priority, linked event/document if any, created/updated.
Controls → **Save** · **Complete** · **Delete** · **Remind me** (sheet) · linked record → destination.
States: unsaved guard on Back · deleted elsewhere → "This task was removed" + parent list.

### N06 Reminders and watches — `Entry:` Today, All tools, routine link. `Back:` origin.
Content: list of watches grouped **Today** (blocks from the day plan, `09`), **Upcoming**, **Watching**
(condition-based). Each row: time, what it is for, the block or record it belongs to, last check / next
check.
Controls → row = detail (condition, history) · **Snooze** sheet (5/10/15/30) · **Resolve** · **Delete**
· Today rows → their block (N39).
States: watcher unavailable (source disconnected) — says which connection is missing and links N14 ·
quiet-hours hold ("Held until 07:00") · missed ("Missed · 09:00") · delivery unknown ("Scheduled, not
yet confirmed", never Done).

### N39 Day plan (proposed, `09`) — `Entry:` S11 goal or Next row. `Back:` S11.
Content: goal field, summary count, timeline of blocks with a reminder chip each, add block, sticky
**Save plan**. Full spec, timing rules and states in `09-day-goal-and-timetable.md`.
Note: not in `SCREEN-MAP.md` yet; if the map owner rejects the ID, this becomes the reminder/snooze
sheet family without reordering.

### N07 Briefing history — `Entry:` S13. `Back:` S13.
Content: list of past briefings by date; tap → S13 in read-only mode with a "back to latest" chip.

---

## D. Chat, drafts, library (8)

### S71 Message composer — `Entry:` Chat, S51, email draft, agent draft. `Back:` origin.
Content: recipient(s) chip row, subject (email only), body, attachment row, and a footer that names the
real channel ("Sends via your SMTP account" / "Sends as a STEER message").
Controls → **Send** (approval if the module requires it; then S19, then N21) · **Save draft** (S79) ·
**Schedule** (gap unless backend supports) · attachment → N10 · **Discard** (guard).
States: no sender configured → inline "Set up email sending" → N19, draft preserved · offline →
draft only, Send disabled with reason · approval-required → explicit "STEER will ask you before this
sends" (so the second step is not a surprise) · send failed → N21 with the real provider state.
WHY: the composer is where honesty about delivery begins; the footer names the channel because three
different transports exist.

### S79 Drafts — `Entry:` Chat, Me, composer. `Back:` origin.
Content: drafts by module (messages, email, content), each with target, excerpt, edited time, and
status ("not sent" / "waiting for approval").
Controls → open (S71) · delete (undo) · **Clear all** (confirm).

### S82 Scans and transcripts — `Entry:` composer attachment, Tools. `Back:` origin.
Content: tabs **Scans** / **Transcripts**; each item: thumbnail or duration, source, created, extracted
text availability.
Controls → item = extracted text view + **Send to** (chat, task, expense S33, document N11) · delete ·
**New scan** (camera permission state).
States: extraction failed (retry, and "keep the original" is offered) · text low confidence → marked
"check this", never silently trusted.

### S99 Voice chat — `Entry:` mic anywhere; Today. `Back:` origin.
Content: full-bleed ink, one silver orb centred (the only light), live status word under it
("Listening" / "Thinking" / "Speaking"), live transcript in `body` grey below, and a receding control
row: **keyboard** (left, small), **mic/stop** (centre, 64 px), **close** (right, 40 px).
Controls → mic = stop listening and submit · keyboard = hand the transcript to S16 as editable text ·
close = discard with confirm if speech already captured · **Cancel while speaking** stops output.
States: permission denied → inline with OS button · no network → "Voice needs a connection" (local STT
is not installed; do not imply it) · silence timeout → "I didn't catch that" + retry · long answer →
scrollable transcript, orb shrinks but stays.
WHY: voice is the emotional screen, so it gets the most restraint: one object, one word, one action.

### N08 Run history — `Entry:` Chat header, S30. `Back:` origin.
Content: past runs: goal, module, status triple, duration, cost/quota hint if available.
Controls → row = N09 · filter by status · **Resume** (chats where resume is valid).

### N09 Run detail — `Entry:` N08, S30, notification, result card. `Back:` origin.
Content: goal, step list (text only: step, action, outcome, reason), status triple, effects summary
("created 1 event, sent 0 messages"), Stop while running, and links to created records.
Controls → **Stop** (only while running; requires known run id — this is why the id is surfaced early) ·
**Open record** · **Check status** (after unknown) · **Ask again** (new run, prefilled).
States: running/executing/unknown/partial/failed with the copy from `02` §4 · interrupted runs say "may
or may not have happened" and never auto-retry.
WHY: this is the only debugging surface when things go wrong on a phone with no log access.

### N10 Document and file library — `Entry:` Tools, attachments, results, nearby receive. `Back:` origin.
Content: search, filter chips (type, source, date), list/grid toggle, items with name, type, size, source
badge ("Uploaded" / "Generated" / "Received from Aisha" / "Nearby copy").
Controls → item = N11 · **Upload** (picker) · **New folder** (if supported) · sort.
States: empty · storage full (reason + what to delete) · received-but-not-synced item marked local-only.

### N11 Document/file detail — `Entry:` N10, source result, received copy. `Back:` origin.
Content: preview (image/pdf/text), name, size, dates, origin, and actions grouped by intent.
Controls → **Download/Share** (OS sheet) · **Open in** (app that claims the type) · study actions
(S68/S69) where applicable · **Rename** · **Delete** (confirm) · source link back to the generating run.
States: preview unsupported (offer download) · missing file (say so, offer re-fetch) · offline received
copy is readable with a "local copy" badge.

---

## E. Approval rules (1)

### S22 Autonomy rules — `Entry:` S19 overflow, Me. `Back:` S19/Me.
Content: per-module rule rows (messages, money, shop, email, calendar, files), each with the current
level as words: **Always ask** / **Ask for money and sending** / **Act without asking**, plus a plain
sentence of what that means and one example.
Controls → row = level sheet (radio rows, consequence under each) · **Reset to safest** · per-module
exceptions list (blocked apps/categories where applicable).
States: rule stricter than a request → the approval card explains "your rule asks you here".
WHY: this screen is the reason approvals are comprehensible; a level without an example is a guess.
