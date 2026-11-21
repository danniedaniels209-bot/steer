# 01 · Navigation, start-up gates and global states

Owner: Claude. Status: **current user-approved bottom bar**: Today · Chat · STEER · Shop · Me.
Screen IDs keep their SCREEN-MAP numbers. Older Home/Tools/Settings tab references elsewhere are historical and must
be read using the routes below until those sections are reconciled.

## 1. Bottom bar (5 places, labels always shown, never changes by itself)

| Slot | Label | Opens | What lives in its stack | Badge |
|---|---|---|---|---|
| 1 | Today | S11 | **Needs you** (S19 approvals and STEER's waiting questions), next up, briefing (S13, N07), pinned and suggested tools, **All tools** tile → `/tools` (S63), bell → S14 alerts, S30 activity, S78 questions list, N04/N05 tasks, N06 reminders, S15 events | number = decisions and questions waiting; bell dot = unread alerts |
| 2 | Chat | S50 people messages | S51 conversation, N22 info, S48/S49 my ID and connections, N23/S54/N24 spaces, S97/S98 nearby, S52/S53/S96 calls | unread people messages |
| 3 (centre logo) | STEER | S16 AI page | S17 dictate, S99 voice, N08 past AI chats, N09 job detail, O-PLAN to-do list, O-ASK answer sheet, S79 drafts, S71 composer, S82 scans and voice notes | approvals badge; completed job notification goes to S14 |
| 4 | Shop | S23 | S24–S26, S84–S90, N30–N33 | "!" for low stock or an old held cart |
| 5 | Me | S27 settings root | Account (N12 profile, N13 security, N03 email verification, S77 phones, N16 offline sync) · AI (S28 keys and guides, model choice, voice, S76 web search) · Connected services (N14 hub, N18 inbox, N19 sending, N20 forwarding address, N15 Telegram, calendar accounts) · STEER's behaviour (S22 autonomy, S29 memory, S80 routines, S81 night work, S31 notifications and quiet hours) · Business (S91 workspace chooser sheet, S58 setup, N34 staff, N35 channels, N32 shop settings) · Display and accessibility (S27-appearance) · Admin (S92–S94, owner only) | dot when a key, phone or sync needs attention |

Rules
- Shop is a fixed tab for everyone (user decision). Someone without a shop sees a short "Set up your shop" page there.
- Me holds every setup and configuration form; feature pages link into the right Me page when something
  is missing (G11) and come back with the work kept.
- The centre slot is a **place** (STEER AI page), not an action. Its logo carries the approvals badge. Voice has its own mic button in the AI page and in the Ask
  bar; long-press on the centre opens voice (S99) as a shortcut, never as the only way.
- Every tab keeps its own back-stack; tapping the active tab returns to its root. Cross-tab links open the target in
  the target's own tab and Back returns to where you came from.
- S63 All tools is a routed hub, not a tab. Reach it from Today's **All tools** tile, `/tools` and search (O-FIND).
- A top menu icon may appear where the user's reference images show it. It opens a sheet of secondary destinations;
  the exact menu layout awaits the user's menu images. Primary routes stay visible in the bottom bar.

## 2. The Ask bar (Today, All tools and Shop)
Black capsule above the tab bar: **+** (O-SCAN / attach) · text "Find a tool or ask STEER" · **mic**.
- Typing shows the **finder** (O-FIND) above the keyboard: matching tools (local search over the catalogue, no AI),
  "Opens filled in" intents (e.g. "invoice Ada 20000" → invoice form prefilled), and "Ask STEER" as the last row.
- Enter or "Ask STEER" → S16 with the text sent (needs an AI key: D10; offline: G06).
- Mic → S99 voice (mic permission first time: D11).

## 3. Start-up gates (in order)
1. Server known? No → S4. 2. Signed in? No → S2. 3. This phone registered and activated? No → G01.
4. Offline lease valid? No → G02. 5. App version allowed? No → G03. 6. Account suspended? → G04.
7. First open finished? No → S5 (onboarding sequence). 8. → Today S11, or the deep-link target after re-checking access.

## 4. Global states (G01–G12)
| ID | State | Primary action → | Other |
|---|---|---|---|
| G01 | Activation needed (never online) | Try again → gates | Server S4 · Sign out S2 |
| G02 | Check in needed (offline too long / clock moved) | Check in now → gates | Server S4 · Sign out |
| G03 | Update required | Update → store/APK link | Check again |
| G04 | Account suspended | Contact support (if set) | Sign out |
| G05 | Offline banner (top) | Tap → N16 sync | none |
| G06 | Needs internet (inline on online-only actions) | Keep draft | Try again |
| G07 | No permission (role) | Back to parent | none |
| G08 | Removed or not found | Back to parent | none |
| G09 | Busy, wait N seconds (429) | Try again (after countdown) | Back |
| G10 | Outcome not confirmed | Check status → N09/N21 | Contact support |
| G11 | Service not set up (email, Telegram, key) | Set up → N14/N18/N19/S28/S76, returns with draft kept | Not now |
| G12 | Something broke (request ID shown) | Try again | Back |

## 5. Shared overlays used by every file (O-codes)
| ID | Overlay | Opened from | Returns |
|---|---|---|---|
| O-FIND | Ask-bar finder | Ask bar typing | Tool page / prefilled form / S16 |
| O-SCAN | Smart scan (camera; receipt, notes, barcode, letter) | +, scan icons | O-NEXT for what was scanned |
| O-NEXT | Next actions for a record | Any record row, scan result, shared file | The chosen tool, prefilled |
| O-PLAN | STEER's to-do list (edit, filter, mine/STEER's, notes, due, reminders, let STEER finish, Update list) | "To-do list · View" chip in S16 / N09 / Today | Same reply; STEER continues from the edited list (GAP: edit route) |
| O-ASK | Answer STEER's question (options, multi-select, type your own) | Question card in S16 or Today "Needs you" | S16 with the continued job (`POST /v1/agent/runs/{id}/answer`) |
| O-KEY | Add your AI key with the provider guide (`GET /v1/ai/key-guides?provider=`) | Any AI action without a key | The action that needed it |
| O-PERM | Permission reason before the phone's own prompt (camera, mic, notifications, contacts, nearby) | First use of the feature | The feature |
| O-CONFIRM | Final confirm for consequential direct actions (`?confirm=true`) | Send, publish, release, refund, void | Result / N21 |
| O-SHARE | Share: link/QR, message, nearby, export | Any tool's Share | Back to the tool |
| O-TOOLACTIONS | Standard actions menu (⋮) for any tool: Save/draft, Share, Send nearby, Export/Print, Ask STEER, Remind, Pin (GAP), Duplicate (GAP), Delete, Undo | ⋮ on any tool page | Back to the tool |
| O-ATTACH | Attach to a chat message: Photo, File, Scan (O-SCAN), Document from library (N10) | + in S16 composer | S16 with the item attached (`POST /v1/documents/upload`) |
| O-MODEL | Choose the model for this chat: Smart, Fast and the person's saved models (same list as `/model`); "Keep as my default" | Model pill in S16, `/model` | S16; default saved via `PUT /v1/ai/preferences` |
| O-PINS | Edit pinned tools: pick up to 4; they never move by themselves | "Edit" on Today's Pinned row | S11 (pins stored on the phone; server pins = GAP) |
| O-REMIND | Reminder for an item: when, repeat, lead times; Done / Snooze / Edit / Delete for an existing one | Remind me on any item, N06 rows | Origin (`POST /v1/watchers`, `PATCH`, `/resolve`, `/snooze`, `DELETE`) |
| O-SETUPQ | Later setup questions: quiet hours, briefing time, autonomy preset, writing voice | Settings › Setup questions, and the moment each matters (D12) | Origin (`POST /v1/onboarding/answer`, `PUT /v1/notifications/prefs`, `PUT /v1/autonomy`) |
| O-TASK | New / edit task: title, notes, due, priority | + in N04, Edit in N05 | N04/N05 (`POST /v1/tasks`; edits via `POST /v1/sync/push` table tasks) |

## 6. Deep links and notifications
Resolve target → sign-in/activation gates → re-check permission → open target in its tab. A link never approves,
sends, joins or pays by itself. Removed/revoked → parent list with G08.

## 7. Screen-map IDs covered by shared parts (integration note)
| SCREEN-MAP ID | Now covered by |
|---|---|
| S10 Onboarding finished | merged into S5 (one first-open screen) |
| S12 Today, first day | S11 empty state |
| S21 Approvals, recent | S19 Recent tab |
| S62 Offline and error states | Global states G01–G12 |
| S72 Confirm before sending | O-CONFIRM |
| S18 Scan result | O-SCAN → O-NEXT (scan result with next actions) |
| S52 Incoming call, S96 Calling | States of S53 Call (10 §E, 20) |
| N39 Day plan (new, accepted 17 Nov) | Page in Today ("Today's plan" card) and All tools › Plan; spec: `docs/design/opencode-ux/09-day-goal-and-timetable.md`; phone engine `mobile/src/dayplan` (UI not built; server delivery_class field = GAP) |
