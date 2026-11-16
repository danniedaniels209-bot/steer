# 04 — Screens: settings, tools, personal modules, study, people

Same format: **Entry** · **Content** · **Controls → destination** · **States** · **Back**.

---

## A. Account, settings, devices (12 + 5)

### S28 AI keys — `Entry:` Me; any "no key" prompt. `Back:` origin (return-to-task preserved).
Content: the honest key rule at the top — "Server keys belong to the owner. Everyone else adds their
own." — then one row per provider (NVIDIA, OpenRouter, Groq, Tavily): status (Connected / Not set /
Invalid), masked key, last used, and what it powers.
Controls → **Add/Replace key** (sheet: paste, validate) · **Test** (one tiny live call) · **Remove**
(confirm) · **Get a key** → step-by-step guide (`GET /v1/ai/key-guides`, rendered as an in-app page,
not an external jump) · route rows for Smart/Fast/Embed with the model each resolves to.
States: owner account with server keys → row says "Using server key (owner)" and Replace is optional ·
non-owner without key → "Add your key to use AI chat" and the feature that sent them here is named ·
invalid key → provider message paraphrased, never leaked fully.
WHY: because keys are per-user, the failure mode is a blocked feature, so this screen must be reachable
from the blocked feature without losing the draft.

### S29 Memory — `Entry:` Me; chat "what do you remember". `Back:` Me.
Content: memory items grouped (about you, people, preferences, work), each with text, source (you /
inferred), last used, and a confidence word.
Controls → **Edit** · **Delete** (immediate, undo) · **Add** · **Pause memory** toggle (stops new
inferred memories) · filter.
States: nothing stored ("STEER hasn't saved anything yet") · inferred item marked, with "why this was
saved" line.
WHY: inferred memory is the creepiest surface in the app; provenance is shown on every row.

### S31 Notifications — `Entry:` Me, S14 permission state. `Back:` Me.
Content: OS permission status, then per-category toggles (approvals, reminders, briefings, messages,
deliveries, low stock), quiet hours, and a "test notification" button.
Controls → toggles (save instantly, inline confirmation) · **Open OS settings** · quiet-hours picker.
States: OS permission denied → toggles disabled with explanation + OS button (never pretend they work).

### S76 Web search key — `Entry:` Me, S28, search results. `Back:` origin.
Content: same key logic as S28 for Tavily, plus the free fallbacks stated plainly ("without a key you
still get DuckDuckGo / SearXNG results, lower quality").
Controls → **Add key** · **Remove** · **Test search** (one query).
States: fallback active (banner says so; results labelled).

### S77 Phones — `Entry:` Me. This is **personal devices**, not admin (S94). `Back:` Me.
Content: list of this account's registered devices: name, platform, install id (short), last check-in,
activation state, and "this device" marker.
Controls → row = device detail (versions, activation/lease, notification health) · **Sign out this
device** (confirm; states what stops working, incl. nearby identity) · **Rename**.
States: device unbound/legacy → flagged and explained (re-pair when online) · signed-out device row
stays for history with a timestamp.
WHY: targeted sign-out is a security action; the screen must say that offline peers can't learn it
until they reconnect — that is true and users deserve to know.

### S80 Routines — `Entry:` Me, All tools, Today. `Back:` origin.
Content: routines (what, when, what it does), last run, next run, enabled toggle.
Controls → row = editor (name, schedule, steps: briefing / reminder / report / agent task) ·
**Run now** · enable toggle · delete (confirm).
States: schedule invalid → inline · last run failed → row shows the triple + N09 link.

### S81 Night work — `Entry:` Me, All tools. `Back:` origin.
Content: what runs overnight, the window, what it may do without asking, results of last night.
Controls → enable toggle · window picker · **Allowed actions** (same rule rows as S22, scoped) ·
**Last night's results** → S30 filtered.
States: disabled (default) shows what it would do, not a fake log.

### N12 Profile and preferences — `Entry:` Me. `Back:` Me.
Content: name, handle (S48 rules), avatar, language, timezone, currency, units, week start.
Controls → **Save** (Me refreshed) · **Change avatar** (picker) · **Restart onboarding** → S5 (confirm).
States: handle taken → suggestion · unsaved guard.

### N13 Security and API device keys — `Entry:` Me. `Back:` Me.
Content: password change, sessions list, API keys list (name, created, last used, prefix only), email
verification status (N03).
Controls → **Change password** (signs out everywhere; says so) · **Create API key** (sheet, one-time
reveal + copy; mono type) · **Revoke** (confirm) · **Sign out everywhere** (confirm).
States: no keys ("API keys let scripts call STEER") · newly created key shown once, with a copy button
and a warning it cannot be shown again.

### N14 Connected services hub — `Entry:` Me, missing-integration prompt. `Back:` origin.
Content: one row per service with real status: Calendar, Email inbox (N18), Email sending (N19),
Forward-to-STEER (N20), Telegram (N15), web search (S76), storage.
Controls → row = its setup/status · **Test** where safe · disconnect (confirm + what stops).
States: partially configured (e.g. IMAP ok, SMTP missing) shown as two lines, not one green tick.
WHY: "connected" is three different transports for email alone; collapsing them is how users lose mail.

### N15 Personal Telegram linking — `Entry:` N14. `Back:` N14.
Content: what linking does, one-time code (mono, big, copyable), status, and the bot to open.
Controls → **Copy code** → **Open Telegram** (external) · **I've linked** (refresh) · **Unlink**
(confirm).
States: pending (waiting), linked (shows the account), code expired (regenerate), unlink failed.

### N16 Offline sync and conflicts — `Entry:` Me, sync banner, gate. `Back:` origin.
Content: queue (what will sync, in order), last successful sync, storage used, then **conflicts**: each
with the record, local version, server version, and what happened.
Controls → **Compare** (side-by-side sheet) · **Keep mine as a copy** · **Keep server** · **Retry
sync** · **Clear resolved**.
States: no queue ("Everything is synced") · blocked sync (reason: offline, signed out, lease expired) ·
conflict resolved shows an inline "kept as copy" confirmation.
WHY: the backend now archives the local payload instead of deleting it; a screen must exist or the
archive is invisible and the fix is worthless.

---

## B. General tools and creation (12)

### S63 All tools — `Entry:` Today, Me. `Back:` origin.
Content: search field at top, then groups as 2-column tiles with 20 px icons and one-line purpose:
Organise (Tasks N04, Calendar S42, Notes), Money (S32), People (S46, S49), Work (Shop S23, Business
S55), Learn (S34, S68, S69), Create (S41, S73, S74, S75), Look up (S64, S65, S67).
Controls → tile = module · **Search** filters tiles and actions (e.g. "invoice" → S40) · **Edit**
pins/hides tiles (reorder with drag, save instantly).
States: module unavailable (no key/no permission) → tile present with `text-low` and a reason chip, so
discoverability is preserved.

### S40 Templates and invoice — `Entry:` Tools, result. `Back:` Tools.
Content: template list (name, type, last used) + preview of the selected; fields panel; output area.
Controls → **Fill** (fields) · **Preview** · **Export/Share** (PDF via N11) · **Save template** ·
**Duplicate**.
States: no templates (two starter options) · missing business details → inline link to S58.

### S41 Content studio — `Entry:` Tools. `Back:` Tools.
Content: draft list + editor (platform, tone, length), generated variants, and an explicit note that
STEER does **not** post to social networks — publishing is copy/export.
Controls → **Generate** (streams) · **Rewrite tone** · **Copy** · **Share** · **Mark as posted**
(manual record) · **Save draft** (S79).
States: no AI key → S28 path · rate limit → countdown.
WHY: the honest boundary between "wrote it" and "posted it" must be in the UI, because the backend only
records manual publishing.

### S64 Look-ups — `Entry:` Today search icon, Tools. `Back:` origin.
Content: search across contacts, documents, notes, tasks, messages (results grouped by type, with
reason "matched title"), plus a "Web" group when a search key or fallback exists.
Controls → result = destination · filter by type · **Ask STEER** with the query prefilled (S16).

### S65 Calculators — `Entry:` Tools, agent result. `Back:` Tools.
Content: picker of calculators (split expense, loan, savings, unit/currency conversion, margin),
inputs, live result block (S66 frame), explanation line ("how this was computed").
Controls → inputs · **Copy result** · **Save to notes/document** · **Reset**.
States: invalid input inline with the exact problem (the backend now rejects NaN/null rate ranges — the
UI must not present those as possible).

### S67 Time tools — `Entry:` Tools. `Back:` Tools.
Content: timezone converter, duration/date math, working-day planner.
Controls → inputs · **Copy** · **Add to calendar** (S15).

### S68 Student helpers — `Entry:` Tools, S34, N11. `Back:` origin.
Content: tools (explain, summarise, flashcards from text, plan revision, solve with steps) with the
source visible ("from: Document X" / "pasted text").
Controls → choose tool → run (streams) · **Save as material** (N26) · **Make flashcards** (S35).
States: source too large → says the cap and offers trimming · no key → S28.

### S69 Teacher helpers — `Entry:` Tools, S83. `Back:` origin.
Content: lesson plan, quiz/assignment generator, worksheet, marking guide — with class/level inputs.
Controls → run · **Preview** (N29) · **Share** (S39) · **Export** (N11).
States: no class yet → inline "Create a class" path (no invented LMS).

### S70 Content helpers — `Entry:` Tools, S41. `Back:` origin.
Content: caption, hashtags, product description, email copy, translation.
Controls → inputs → run · **Insert into draft** (S71/S41) · **Copy**.

### S73 Images — `Entry:` Tools, chat result. `Back:` origin.
Content: prompt, style/size controls, result grid, and per-image actions.
Controls → **Generate** (progress, cancel) · **Variants** · **Upscale** (if available) · **Save**
(N10) · **Share** · **Use in chat**.
States: no image key → S28 · generation failed (reason, no fake image) · credits/quota → honest message.

### S74 Files — `Entry:` Tools, N10. `Back:` origin.
Content: file utilities (convert, compress, rename batch, extract text) applied to selected items.
Controls → pick files (N10) → choose action → run → result saved to N10.
States: unsupported type (say which), size cap (say the cap).

### S75 Web saves — `Entry:` Tools. `Back:` origin.
Content: saved links with title, domain, excerpt, date, and extracted text availability.
Controls → **Save link** (paste; fetch title) · open · **Extract** (summarise) · delete · tag.
States: fetch blocked (robots/private host) → "couldn't fetch this site" + keep the URL.

---

## C. Personal organisation and email (12 + 5)

### S32 Money — `Entry:` Tools, Today. `Back:` origin.
Content: month summary (income, spend, net) with tabular numerals, category breakdown as a horizontal
bar (no pie), then recent transactions; currency switcher when multiple currencies exist, and a clear
"totals are per currency" rule instead of a fake combined number.
Controls → **Add expense** (S33) · **Scan receipt** (S18) · transaction row = detail · **Report** ·
budget rows.
States: multi-currency → per-currency blocks, never summed · empty → "Add your first expense".

### S33 Expense sheet — `Entry:` S32, scan result, chat. `Back:` S32.
Content: amount (numeric keypad first), currency, category chips, merchant, date, note, receipt image.
Controls → **Save** (list refreshed) · **Save and add another** · **Split** (S65).
States: duplicate detection ("looks like this receipt was added") with keep/ignore.

### S42 Calendar — `Entry:` Today schedule, Tools, event links. `Back:` origin.
Content: month strip + day list (default), week toggle, events with time, calendar colour replaced by a
source badge (monochrome), "today" marker.
Controls → day cell = day list · event = S15 · **+** = new event · calendar filter · **Today**.
States: no calendars → connect path N14 · all-day section · conflict indicator.

### S43 Inbox — `Entry:` Tools, notification. `Back:` origin.
Content: account header (which inbox), search, filter chips (unread, flagged), thread rows (sender,
subject, excerpt, time, unread dot).
Controls → row = N17 · **Compose** (S71) · refresh · account switcher.
States: no account → N18 path with "Connect your inbox" · auth error → reconnect · offline → cached
with "last synced" line.

### S44 Habits — `Entry:` Tools, Today. `Back:` origin.
Content: habit list with today's state, streak, and a 7-day dot row.
Controls → tap = mark done (instant, undo) · row = habit detail (history, edit, reminder) · **+**.
States: streak broken → neutral copy, no shaming.

### S45 Trips — `Entry:` Tools. `Back:` origin.
Content: trip cards (destination, dates, countdown), inside: itinerary, bookings, checklist, docs.
Controls → **New trip** · add item · attach document (N10) · **Open in calendar**.
States: no dates → asks for them; past trip archived.

### S46 Contacts — `Entry:` Tools, S49, messages. `Back:` origin.
Content: search, alphabetical list with avatar/initials, handle, last interaction; contact detail:
channels, notes, shared spaces, recent messages.
Controls → row = contact detail · **Message** (S51/S71) · **Call** (S53) · **Share contact** · edit
sheet · **Connect** (S49) where not connected.
States: duplicate merge prompt · blocked contact shows blocked banner with unblock.

### S47 Opportunities — `Entry:` Tools. `Back:` origin.
Content: saved opportunities (title, source, deadline, fit note), filters, and a watch toggle.
Controls → item = detail (source link, summary, extract to task/event) · **Watch** · **Dismiss**.
States: no feeds configured → explain + add feed; feeding unavailable → honest error.

### N17 Email thread — `Entry:` S43, notification, agent link. `Back:` S43.
Content: subject, participants, messages (collapsed quotes), attachments, and an AI summary block at the
top with a "generated" label.
Controls → **Reply** / **Reply all** / **Forward** (S71) · **Summarise** · **Extract** → N04 (task) or
N06 (reminder) · attachment = N11 · **Archive/Delete** (confirm).
States: remote content blocked (privacy default) with "load images" · thread changed on server.

### N18 Inbox account setup — `Entry:` N14, S43 empty. `Back:` origin.
Content: provider presets or manual IMAP host/port/TLS, username, app password, and a plain warning
that many providers need an app password.
Controls → **Test & save** (shows the real failure, e.g. auth vs TLS vs timeout) · **Cancel** ·
**Disconnect** later.
States: STARTTLS required (explained, not silently upgraded) · private/blocked host rejected with reason
(SSRF guard is real; the UI must say "that address isn't allowed" instead of hanging).

### N19 Email sending setup — `Entry:` N14, composer missing sender. `Back:` origin.
Content: SMTP host/port/TLS, username, password, from-name, and **Send test email**.
Controls → **Save** · **Send test** (to yourself) · **Disconnect** · return to preserved draft.
States: test failed (verbatim reason category) · success shows what will appear as sender.

### N20 Forward-to-STEER — `Entry:` N14. `Back:` N14.
Content: the unique forwarding address (mono, copyable), on/off, what STEER does with forwarded mail
(instruction text, editable), and a processing history.
Controls → **Create address** · **Rotate** (confirm; old address stops) · **Disable** · history row →
N11/N09.
States: address not created · delivery failures listed with reason.

### N21 Message delivery detail — `Entry:` S71 result, S19 executed, S30. `Back:` origin.
Content: the exact thing sent, channel, timestamps, and the delivery triple with provider detail that
is useful and redacted: Queued → Sent → Delivered, or Failed with reason, or **Unknown** with an
explicit "check before retrying".
Controls → **Cancel** (only while queued) · **Check status** · **Retry** (only when Known-failed) ·
**Open conversation**.
States: unknown is the important one — the primary action is Check status, and Retry is behind a
confirmation that names the duplicate risk.
WHY: this screen exists because "sent" is a lie three different transports can tell.

---

## D. Study and classroom (10 + 5)

### S34 Decks and study — `Entry:` Tools, Today, N11. `Back:` origin.
Content: decks (title, cards due, last studied), **Review due** primary, create deck, import.
Controls → deck = card list/materials (N25) · **Review** (S35) · **+ deck** · import from N11.
States: nothing due ("Nothing due until tomorrow") · empty deck.

### S35 Review session — `Entry:` S34, N26. `Back:` S34 with a session summary.
Content: card front, tap to reveal back, self-grade buttons, progress (3/20), and an exit control.
Controls → **Again / Hard / Good / Easy** (or 2-grade variant) · **Exit** (confirm: progress kept to
here) · **Undo last**.
States: session complete → summary (correct, time, next due) with S34 / N28 links.

### S36 Exam plan — `Entry:` Tools, S34. `Back:` origin.
Content: exam date, subjects, available minutes/day, generated plan as day rows with sessions, and an
honest note about what it cannot know.
Controls → inputs · **Build plan** · **Add to calendar** · **Regenerate**.
States: date in the past / beyond a year → inline error (backend bounds exist) · plan too dense → warns.

### S37 Teacher live quiz — `Entry:` Tools, S83, N26. `Back:` origin.
Content: quiz picker, join code (mono, large) + QR (S39), live roster with answered counts, controls,
and **no answers shown while running**.
Controls → **Start** · **End question** · **Show results** (only after close) · **End session**.
States: nobody joined ("Share the code to begin") · connection lost (state unknown, says so).

### S83 Gradebook — `Entry:` Tools, S37. `Back:` origin.
Content: class tabs, grade table (student rows × assessment columns), per-cell entry, totals, and a
**release** state per column.
Controls → cell = entry sheet · column header = assessment detail · **Release results** (requires
review step; confirms what students will see) · export.
States: unreleased column clearly marked · viewer/student role → read-only with reason.

### N25 Learning materials — `Entry:` S34, S68/S69. `Back:` origin.
Content: materials list (title, type, source, shared badge), import/join preview.
Controls → item = N26 · **Import** (from N10) · **Join** (code/share, S38) · filter.

### N26 Material detail/editor — `Entry:` N25, doc-derived output, share link. `Back:` origin.
Content: material content, source, derived artefacts (flashcards, quiz), sharing state.
Controls → **Edit** · **Study** (S35) · **Quiz** (N27) · **Share** (S39/S98) · **Export** (N11) ·
**Delete** (confirm).
States: shared with you but read-only → explained by role · answers sealed → the UI must not show them
even if the payload historically did (backend fixed; UI never assumes).

### N27 Take a quiz / answer a classroom question — `Entry:` N26, admitted share. `Back:` with exit guard.
Content: question, options or input, progress, and a submit-once confirmation.
Controls → select option · **Next** · **Submit** (confirm: cannot change) · **Exit** (confirm: answers
kept locally where supported).
States: deadline passed · already submitted (shows submitted state, no re-submit) · rejected membership
→ "the owner hasn't admitted you" (backend now blocks rejoin; the UI says why once).

### N28 Quiz results and review — `Entry:` N27, teacher host, S83. `Back:` origin.
Content: score, per-question review (your answer vs correct, where release allows), and next actions.
Controls → **Practice weak items** (S35) · **Back to material** · teacher variant → S83.
States: results not released → "Your teacher hasn't released results yet", no fake score.

### N29 Assignment/worksheet preview — `Entry:` S69. `Back:` S69.
Content: rendered worksheet/assignment, edit fields, export options, explicit note that STEER does not
run a full LMS submission.
Controls → **Edit** · **Export PDF** (N11) · **Share** (S39) · **Print**.

---

## E. People, calls, spaces, nearby (11 + 3)

### S48 My ID — `Entry:` Me identity, S49, S97. `Back:` origin.
Content: avatar, name, @handle, and the QR that pairs/shows identity (S39 family), with copy handle.
Controls → **Copy handle** · **Share QR** · **Edit profile** (N12) · **Privacy** (who can find me).
States: no handle yet → claim flow.

### S49 Connections — `Entry:` Tools, S48, messages. `Back:` origin.
Content: tabs **Connections** / **Requests** (count), rows with avatar, name, handle, and context
("connected 12 Mar").
Controls → **Accept / Decline** (instant, undo) · row = contact (S46) or conversation (S51) ·
**Add by handle** (search) · **Invite** (share link).
States: empty (explain the value) · request expired · blocked.

### S50 Messages — `Entry:` Chat header shortcut, Today. `Back:` origin.
Content: conversation list: avatar/stack, name(s), last message excerpt, time, unread count, and a
muted indicator; separate section for spaces.
Controls → row = S51 · **New message** (picker → S71/S51) · search · filter unread.
States: empty ("Message someone — STEER can draft it for you") · offline: rows still readable from cache
with a "may be behind" line.

### S51 Conversation — `Entry:` S50, S46, notifications. `Back:` S50 (or origin).
Content: header (name, presence/space, **info** → N22, call icon), message list with day separators,
attachments, and a composer.
Controls → send · attach · mic (voice note) · long-press message = react/reply/copy · call icon = S53 ·
header = N22 · **Ask STEER about this** (draft a reply; approval before send).
States: member removed (composer disabled + reason) · offline (queued indicator where supported) ·
message failed to send (row state, retry) · someone blocked you (no composer, reason).

### S53 Call — `Entry:` S51 header, S46, notification (S52 incoming / S96 outgoing). `Back:` returns to origin with call summary.
Content: stage layout: remote name + avatar/orb, state word, duration, and controls that recede:
mute, speaker, camera, end. Nearby calls use the same screen with a "local Wi-Fi" badge.
Controls → **Accept / Decline** (incoming) · **End** (red is forbidden; use inverted white fill) ·
mute/speaker/camera toggles · **Switch to speaker** etc.
States: permission missing (mic/camera) with OS path · weak connection (honest quality word) · call
dropped (reason + call back) · internet call media is a **gap** → the UI must not present it as live
unless the module is enabled.
WHY: call states are one route because the user experiences one screen; the differences are badges.

### S54 Space — `Entry:` S50 spaces section, N23. `Back:` origin.
Content: space header (name, members count, role), tabs Items / Chat / Members, items list with
type + owner.
Controls → item = its detail (document, task, note) · **Chat** (S51 managed) · **Members** (N24) ·
**Add item**.
States: read-only for viewer (explain) · pending membership (payload hidden until approved — backend
fix; UI shows "waiting for approval" rather than an empty list).

### S97 Nearby: pair a phone — `Entry:` S49/S50/S98 when unpaired. `Back:` origin.
Content: purpose in one line ("works without internet, over Wi-Fi or Bluetooth"), then either **Scan
QR** or **Compare codes**: two 12-hex-character groups in mono (e.g. `4F7A 91C2 0BDE`) with "Codes
match" / "They don't match".
Controls → scan QR (camera) · **Codes match** · **They don't match** (aborts) · retry · **Cancel**.
States: Bluetooth off / Wi-Fi off → explains which transport is possible · pairing failed · revoked peer
(re-pair).
WHY: SAS comparison is a security ceremony; big mono characters and an explicit negative button are the
whole design.

### S98 Nearby: share without internet — `Entry:` S51/S54/N10. `Back:` origin.
Content: recipient (paired device), item list with sizes, transport chosen automatically and **named**
("Wi-Fi · fast" / "Bluetooth · small items"), total size, and progress per item.
Controls → **Send** · cancel · retry failed items · **Open received** on the other device (instructions).
States: over caps (25 MiB/file, 100 MiB/share) with the exact cap · connection lost → resume point
shown · Bluetooth chosen but item too big → the send button explains why.
WHY: users cannot reason about transport, so the UI picks and then says which one, and why.

### N22 Conversation info and member settings — `Entry:` S51 header. `Back:` S51.
Content: participants with roles, shared files, mute, block, leave, and for managed spaces a link to
N24.
Controls → role/transfer (owner) · **Leave** (confirm; what happens to your messages) · **Mute**
(duration) · **Block** (confirm) · shared file = N11.
States: last owner leaving → must transfer or close (explicit).

### N23 Spaces list/create — `Entry:` Messages, Me, Tools. `Back:` origin.
Content: spaces you are in (name, members, unread), plus **Create space**.
Controls → space = S54 · create sheet (name, description, invite preview) · invitations.
States: none yet (what a space is for, one example) · pending invitation shown distinctly.

### N24 Space members and settings — `Entry:` S54. `Back:` S54.
Content: member list with roles, pending invitations, and settings (who can invite, who can add items).
Controls → change role · remove (confirm) · invite (sheet: handle search or link) · transfer ownership ·
archive space.
States: viewer sees read-only list with reason · invite pending/expired.
