# 02 · Navigation, gates and global states

## 1. Tabs

`TODAY · CHAT · APPROVALS · SHOP · ME` (kept from the brief; changing tabs is a later product decision).

| Tab | Icon | Badge | Owns this stack |
|---|---|---|---|
| Today | Tri (small) | Lifted blade when something needs a decision | S11, S13–S15, S30, S78, N04–N07, All tools S63 and every tool page opened from it |
| Chat | Speech bubble | Dot when a run finished while you were away | S16, S17, S99, N08, N09, S79, S82, S71, N10, N11, Messages S50 and its pages |
| Approvals | Shield with check | Count of waiting approvals (number, not colour) | S19, S20 sheet, S21, S22, N21 |
| Shop | Bag | "!" when stock is low or a held cart is older than a day | S23–S26, S84–S90, N30–N33 |
| Me | Person | Dot when a key, device or sync needs attention | S27–S29, S31, S76, S77, S80, S81, N12–N16, settings, Admin S92–S94 |

Why Shop is a tab for everyone: the five tabs stay fixed so muscle memory never changes. A person with no shop sees
Shop's empty state with "Set up a shop" and "Hide from tab bar" (UI preference; the tab becomes "Tools" pointing to S63).
This is a UI-only option, labelled as such.

Each tab keeps its own back-stack. Tapping the active tab scrolls to top, a second tap pops to the tab root.
Cross-module links open the destination inside the current tab's stack and Back returns to where you were; they never
create a second copy of Approvals, Documents or devices.

## 2. The Ask bar and "Ask about this"

- **Ask bar** (Today, Shop roots): smoked-glass capsule above the tab bar: paperclip · "Ask STEER or describe a task" ·
  mic. Tap the field → Chat S16 with keyboard open (text typed so far carried over). Mic → Voice chat S99.
  Paperclip → attachment sheet (SH10) → Chat with file attached.
- **"Ask about this"** chip on detail pages (event, sale, ticket, email thread, document, product, contact): opens S16
  with a context chip ("About: Sale #1042") and sends the record's ID in the goal text. Why: manual pages and the
  agent meet here; people don't retype what they're looking at.

## 3. Start-up gates (order matters)

1. **Server reachable or cached?** First run with no server set → S4. Unreachable later → continue to step 2 using
   cache.
2. **Signed in?** No → S2 Sign in. A network failure alone never signs anyone out.
3. **Registered and activated?** (`POST /v1/devices/register` returns `activated`, `server_time`, `lease_until`,
   `max_offline_days`.) Never activated → ST01 Activation required (must be online once).
4. **Lease valid?** Online: refreshed on each start. Offline: cached `lease_until` vs device clock; expired → ST02
   Check in needed. Clock moved backwards past the last server time → ST02 with "Your phone's clock changed".
5. **App version allowed?** `GET /v1/app/version-check` below minimum → ST03 Update required (store/APK link).
6. **Account suspended?** 403 suspended → ST04 Account suspended.
7. **Onboarding finished?** `GET /v1/onboarding` incomplete → S5 wizard (resumes at the first unanswered question).
8. → Today S11 (or the deep link target, after re-checking access).

Auth, registration, server settings and recovery pages (S2–S4, N01–N03) stay reachable at every gate.

## 4. Universal behaviour rules

| Situation | Rule |
|---|---|
| Back | Closes the top sheet first, then pops the page. Never discards typed text silently. |
| Unsaved changes | Back/Cancel with edits → decision D03 (Keep editing / Discard). Drafts that have a draft store (messages, notes) save automatically instead and say "Draft saved". |
| Save | Disabled until something changed and inputs are valid; on success returns to the refreshed parent and shows a 3 s toast with Undo where the backend allows it. |
| Cancel | Same as Back on forms; on running work (agent run, upload) it is the explicit Stop. |
| Retry | Only for reads and for writes the server guarantees are safe to repeat. Unknown outcomes get **Check status** first (D05). |
| Errors | Field errors under the field (422 detail). Page errors as an inline card with the plain reason and one next step. Never a raw code alone. |
| Timeouts | A write that times out opens its real status (activity N09 or delivery N21) before any retry is offered. |
| Loading | Skeletons shaped like the content, never spinners on whole pages. Over 2 s shows a line of what is happening. |
| Empty | Instrument Serif line saying what will appear here + one action that fills it. |
| Offline | Online-only actions are visible but show "Needs internet" and keep the draft; offline-capable modules (tasks, drafts, expenses, budgets, bills, decks, cards, habits, contacts, calendar, notifications, briefings: the sync tables) work and queue. |
| Missing AI key | The action stays; tapping it opens D10 "Add your own key" with the provider guide (`GET /v1/ai/key-guides`), then returns to the task with inputs kept. The owner's account uses the server keys and never sees this. |
| Permissions (role) | Controls a role can't use are hidden only when they would confuse; otherwise shown disabled with "Only group admins can do this". The server re-checks every write. |
| Links and notifications | Opening a link resolves the target, re-checks sign-in, activation and access, then opens it. A link never approves, joins, sends or pays by itself. Removed or revoked → the parent list with "This was removed". |

## 5. Global states (full-screen, numbered ST01–ST12)

| ID | State | Content | Controls → action |
|---|---|---|---|
| ST01 | Activation required | Tri outline; "Connect once to start"; why (security); network status line | **Try again** → re-run gates; **Server settings** → S4; **Sign out** → S2 |
| ST02 | Check in needed | "It's been N days offline" (N from `max_offline_days`) or clock-changed text | **Check in now** → gates; **Server settings** → S4; **Sign out** → S2 |
| ST03 | Update required | Current vs minimum version; message from admin policy | **Update** → store_url (external); **Check again** → `GET /v1/app/version-check` |
| ST04 | Account suspended | "This account is paused by the STEER owner" + reason if given | **Contact support** (mailto from policy, if set); **Sign out** |
| ST05 | Offline banner | Thin bar under the header: "Offline · changes will sync" | Tap → N16 sync page |
| ST06 | Needs internet | Inline card on online-only actions | **Keep draft** (default) · **Try again** |
| ST07 | No permission | "You don't have access to this anymore" | **Go back** → parent list |
| ST08 | Removed or not found | "This was removed or never existed" | **Go back** |
| ST09 | Rate wait | "Busy right now, try in about N seconds" (from 429 `retry_after` if given) | Countdown, then **Try again** enabled |
| ST10 | Outcome unknown | Split-blade glyph; what was attempted; "We couldn't confirm it finished" | **Check status** → N09/N21; **Contact** if still unknown; Retry only after status confirms failure |
| ST11 | Service needs setup | "Email sending isn't set up" etc. | **Set up** → the setup page (N14/N18/N19/S28/S76) with return to origin |
| ST12 | Something broke | Plain message + request ID in mono (for support) | **Try again** · **Go back** |

## 6. Run lifecycle (agent) as the user sees it

`queued → working (Tri thinking) → waiting for you (approval) → done | failed | stopped | stopped_loop | max_steps`.
Every agent answer in Chat ends with a result strip: what was done (plain chips: "✓ Expense added", "Waiting: email to
Ada"), each chip opening the record. `waiting` chips open S19 on that approval. Stop is available while working
(`POST /v1/agent/runs/{run_id}/cancel`); after Stop, the strip shows anything that already happened.

## 7. Copy rules

Plain words, second person, no jargon ("STEER" not "the agent"; "approve" not "authorise"). Money with currency from
onboarding. Times in the person's time zone with relative help ("in 25 min"). Never "Success!"; say what happened.
