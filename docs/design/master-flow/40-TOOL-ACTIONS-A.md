# Tools inside tools, Part A (Claude)

Plan only. Format and standard actions: [40-TOOL-ACTIONS-STANDARD.md](40-TOOL-ACTIONS-STANDARD.md).
Route = exists today; **GAP** = needs building; *phone* = phone-side only. Screen IDs from `SCREEN-MAP.md`.
Every tool below also gets **Ask STEER about this** (`POST /v1/agent/run` with the item as context) unless noted.

---

## 1. STEER's to-do list for a job (agent plan) and your Tasks

### STEER's to-do list (per job)
- **Summary (where):** a small chip under STEER's reply in Chat and in the run detail: "To-do list · 2 of 5 done · View".
  A pop-up only the first time a list appears in a conversation, never blocking.
- **Opens:** a sheet attached to that reply (new overlay, proposed **O-PLAN**), also reachable from N09 run detail.
- **The thing:** steps with status (pending, in progress, done, skipped) from `run.plan` (`GET /v1/agent/runs`), saved live
  by the agent tool `plan_update`.
- **Edit in place:** tick, rename, reorder, delete, add a step, mark a step **STEER's** or **Yours**; **Update list**
  sends it back and STEER continues from the edited list. **GAP:** no route for the person to edit the plan
  (proposed `PUT /v1/agent/runs/{id}/plan` + "continue with this list" as a linked run).
- **Own extra elements:** filter All / STEER's / Mine · hide finished steps · note on a step · due time on your steps ·
  "Let STEER finish the rest on its own" (applies the area's autonomy) · Stop the job (`POST /v1/agent/runs/{id}/cancel`).
- **Standard actions:** Share or Export the list (**GAP**: export as PDF/text) · Remind me (for steps marked Yours) ·
  Copy to my Tasks (**GAP**: steps marked Yours become tasks via `POST /v1/tasks`).
- **Links:** each done step links to what it produced (a file, an approval, an expense).

### Your Tasks (N04 list, N05 detail)
- **Summary:** Today "Next up" rows and the Tasks count; agent results "Task added".
- **Opens:** N04 (list) → N05 (detail).
- **Edit in place:** title, notes, due, priority; complete / reopen / cancel. Create `POST /v1/tasks`; complete
  `POST /v1/tasks/{id}/complete`; edit, reopen, cancel through offline sync (`POST /v1/sync/push` table `tasks`).
- **Own extra elements:** views Today / Upcoming / No date / Done · "from STEER" tag (`source=agent`) · quick add ·
  swipe to complete · group by due.
- **Standard actions:** Remind me (`POST /v1/watchers`) · Share (as a message or file) · Pin (**GAP**) · Duplicate
  (**GAP**) · Delete/cancel (sync) · Undo complete (sync).
- **GAPs:** named lists (no list field in the model) · subtasks (no field).

## 2. Chat items and runs
- **Chat reply (S16):** summary = the reply + result chips ("Expense added", "Waiting: email to Ada", "To-do list").
  Extras: Stop while working · regenerate (**GAP**) · copy text · speak it (`POST /v1/voice/speak`) · each chip opens its item.
- **STEER's question (ask_user):** summary card in the conversation: question, option buttons, "Type your own";
  answer `POST /v1/agent/runs/{id}/answer`; a question waiting also shows on Today "Needs you" (**GAP**: list endpoint
  for waiting questions, today only via `GET /v1/agent/runs`).
- **Run detail (N09):** steps, plan, approvals created, outputs; Stop; Resume as new chat. **GAP:** single-run route.

## 3. Approvals (S19)
- **Summary:** Today "Needs your decision" card; approvals badge on the centre STEER logo.
- **The thing:** exact content of the action; Edit before approve (`POST /v1/approvals/{id}/approve` with edited
  arguments); Reject (`.../reject`).
- **Own extra elements:** why STEER proposed it · risk line (reversible / leaves STEER) · Recent tab with outcome ·
  Check status for unknown outcomes · "Stop asking for this kind" (writes autonomy `PUT /v1/autonomy`).
- **Standard actions:** no Share/Export/Duplicate (not meaningful); Ask STEER about this = "Why?".

## 4. Today and briefing
- **Briefing (S13):** Listen (`/v1/voice/speak`) · Regenerate (`POST /v1/briefing/generate`) · History
  (`GET /v1/briefing/history`) · every line opens its item · Share/Export as text (**GAP**).
- **Today (S11):** Pinned row (**GAP** pins storage, phone-only first) · Suggested row with reasons · Edit shortcuts.

## 5. Reminders and watches (N06) and Routines (S80)
- **Reminder:** create `POST /v1/watchers`; edit `PATCH`; Done `POST .../resolve`; Snooze `POST .../snooze`; delete.
  Extras: snooze choices · repeat · link to the item it is about. Duplicate (**GAP**).
- **Routine:** `GET/POST /v1/scheduler/schedules`, `PATCH/DELETE .../{id}`, kinds `GET /v1/scheduler/kinds`.
  Extras: on/off toggle · next run time preview · run now (**GAP** for most kinds) · history of runs (via Activity).

## 6. Calendar and events (S42, S15)
- **Event:** `GET/POST /v1/calendar/events`, `GET/PATCH/DELETE /v1/calendar/events/{id}`.
  Extras: leave-by (`POST /v1/calendar/leave-now/check`, `GET /v1/travel/route`) · conflicts (`GET /v1/calendar/conflicts`)
  · find free time (`GET /v1/calendar/free`) · attendees (contacts) · reminder · directions (*phone* maps link) ·
  add to external calendar account (`POST /v1/calendar/accounts/{id}/events`).
  Standard: Share (as message/file) · Duplicate (**GAP**) · Export .ics (**GAP**).

## 7. Habits (S44)
- `GET/POST /v1/habits`, `PATCH/DELETE /v1/habits/{id}`, check-in `POST /v1/habits/checkin`, `POST /v1/habits/{id}/log`,
  history `GET .../logs`, stats `GET /v1/habits/stats`.
- Extras: streak · calendar of check-ins · reminder time · pause habit (**GAP** field) · notes on a check-in.

## 8. Trips (S45)
- `GET/POST /v1/travel/trips`, `GET .../{id}`, itinerary `POST .../itinerary`, packing `POST .../packing`,
  generate packing (AI) `POST .../packing/generate`, tick `PATCH /v1/travel/packing/{item_id}`, status `PATCH .../status`.
- Sub-tools: itinerary days · packing list (tick, add, generate) · route/leave-by.
- Extras: "mark all packed" (**GAP**) · share with travel partners (as message; **GAP** shared trip) · export PDF (**GAP**).

## 9. Email (S43, N17, N18–N21)
- **Thread:** `GET /v1/email/messages?thread_id=` · summarise (AI) `POST /v1/email/threads/{id}/summarize` ·
  draft reply (AI) `POST /v1/email/draft-reply` · extract tasks/events `POST /v1/email/extract` · follow-ups `GET /v1/email/followups`.
- **Draft / composer (S71):** `POST /v1/messages/draft`, send `POST /v1/messages/send?confirm=true`; drafts list
  `GET /v1/drafts`. Extras: channel choice · attach file · schedule send (**GAP**) · delivery detail
  (`GET /v1/outbound/deliveries/{id}`, cancel while queued).
- **Forwarded mail (N20):** address, rotate, instructions, received list.

## 10. Messages, calls, contacts, spaces
- **Conversation (S51):** messages, reactions, edit/delete own, receipts, mute, leave, invites, roles, transfer owner,
  add STEER (`/v1/people/conversations/...`). Extras: attachments · Ask STEER on a message
  (`POST /v1/people/messages/{id}/ask-steer`) · call buttons · search in chat (**GAP**) · pin message (**GAP**).
- **Call (S53/S96):** start `POST /v1/people/conversations/{id}/calls`, status `GET /v1/people/calls/{id}`,
  accept/decline/end `POST .../{action}`; nearby one-to-one *phone* (local Wi-Fi). Extras: mute · speaker · video on/off ·
  add person (group up to 8; only those who accept join) · switch route. **GAP:** internet call media on the phone;
  group nearby calls.
- **Contact (S46):** `GET/POST /v1/contacts`, detail, interactions, import, stale list; edit via sync.
  Extras: message · call · log a meeting · reminder to follow up · notes · history.
- **Space (S54, N23, N24):** items `GET/POST /v1/spaces/{space_id}/items`, `PUT/DELETE /v1/spaces/{space_id}/items/{item_id}`, members, invites, roles, leave,
  transfer. Extras: shared list items · ask STEER in the space.

## 11. Documents and files (N10, N11, S74)
- `GET /v1/documents`, search, upload, detail, content, delete; `GET /v1/files`, download, delete.
- Extras on a document: preview · make flashcards / quiz from it (education) · summarise (AI) · make a file ·
  send nearby · share · rename (**GAP**) · move to folder (**GAP**, no folders) · licence note for generated files.

## 12. Templates and invoices (S40)
- Templates `GET/POST /v1/templates`, fill `POST /v1/templates/{template}/fill`, filled list
  `GET /v1/templates/documents`, business profile `GET/PUT /v1/templates/profile`.
- **Invoice sub-tools:** customer, line items, tax, currency, logo, payment details (from profile).
  Extras: mark as paid (**GAP** status), payment reminder (via message draft), duplicate for a repeat customer (**GAP**),
  export PDF (exists via fill), share (message/file).

## 13. Content studio (S41)
- Items `GET /v1/content/items`, `PATCH .../{id}`; draft/thread/repurpose/plan calendar/find images (AI);
  writing voice `GET/PUT /v1/content/voice`; limits; publish `POST /v1/content/publish?confirm` (consequential).
- Extras: status Idea/Draft/Scheduled/Posted · schedule (**GAP** where no channel) · copy text · duplicate (**GAP**).

## 14. Notifications (S14) and Memory (S29)
- **Notifications:** list, read, read-all, flush held, prefs. Extras: per-item "Turn off this kind" (prefs).
- **Memory:** list, recall (search), add, edit, delete, forget all. Extras: source and date of each fact ·
  "Why do you know this?" (source) · export my data (**GAP**).

---

## GAP summary (Part A)
1. Edit STEER's to-do list and continue from it (`PUT /v1/agent/runs/{id}/plan` + continue run).
2. Steps marked Yours → Tasks; to-do list export.
3. Waiting questions list for Today; single-run route.
4. Pin to Today (start as a phone-only preference).
5. Duplicate (tasks, events, reminders, invoices, content).
6. Save-draft state for invoices and other documents; invoice "paid" status.
7. Export: trips, to-do lists, briefings, calendar .ics.
8. Task named lists and subtasks; habit pause; trip "mark all packed"; shared trips.
9. Document rename and folders; chat search and pinned messages; scheduled send.
10. Internet call media on the phone; group nearby calls.
