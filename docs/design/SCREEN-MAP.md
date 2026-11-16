# STEER screen estimate and navigation map

Planning estimate, 16 November 2026. No UI implementation is authorized or included.

For the active project scope, budget **about 110 full mobile pages**, plus **25–30 reusable sheets/dialogs** and shared loading, empty, offline, permission and recovery states. The concrete inventory below contains **111 proposed mobile routes**, including three platform-admin pages. Allow roughly **105–125 pages** as detailed design combines or separates complex editors. These are planning choices, not implemented screens or unique component designs.

The existing [99-screen brief](CHATGPT-SCREENS-PROMPT.md) contains **76 full mobile pages, seven sheets, 13 states/steps, and three external surfaces**. Adding **35 active detail/setup/recovery pages** gives the 111-route working estimate. Android and iOS reuse these common designs; they do not double the page count. **Phone hands is on hold by user decision:** N36–N38 are retained below as three deferred Android-only pages and excluded from the active total. Including that future option would give 114 routes.

## Counting rules

- A page is a distinct navigable destination with its own purpose and Back behavior. Repeated records use one detail page: 1,000 contacts do not mean 1,000 page designs.
- Waiting/Recent in Approvals, scan/voice history tabs, catalogue/order tabs, filters and calculator results reuse their parent page.
- Onboarding uses one resumable wizard route. Its questions and completion frame are steps; every implemented question still needs design coverage.
- Small add/edit, confirmation, selection, sharing and permission interactions use reusable sheets where practical. Long forms can become pages later, which explains the range.
- Incoming, outgoing and connected calls are states of one call route. Direct and group messaging share a conversation route with permissions and membership differences.
- S60 customer web chat and S95 desktop admin are separate owned web surfaces. S61 is a view inside WhatsApp, not a STEER mobile route. External provider websites, OS share/file pickers and store update links are not STEER pages.
- The count covers manual controls as well as agent entry points. It does not assume one page per API endpoint or AI tool.

## Main navigation

Retain the current five-tab specification: **Today · Chat · Approvals · Shop · Me**. Make **All tools** an obvious shortcut on Today and Me, and **Messages** an obvious shortcut on Today and Chat. Shop is available as a module; users should not need a business to finish onboarding. Changing the five tabs can be a later product decision; this map does not silently replace the existing brief.

```mermaid
flowchart TD
  Open[Open app] --> Access{Signed in and activated?}
  Access -->|No| Auth[Sign in / register / recovery]
  Auth --> Setup[Online activation and onboarding]
  Setup --> Today[Today]
  Access -->|Valid online or cached offline lease| Today
  Today <--> Chat[Chat with STEER]
  Today <--> Approvals[Approvals]
  Today <--> Shop[Shop]
  Today <--> Me[Me]
  Today --> Tools[All tools]
  Me --> Tools
  Chat --> Messages[People messages and spaces]
  Today --> Messages
  Messages --> Nearby[Nearby pairing and sharing]
  Tools --> Personal[Money / calendar / contacts / email]
  Tools --> Learning[Study / classroom / teacher tools]
  Tools --> Creation[Content / images / files / web tools]
  Me --> Support[Customer care workspaces]
  Me --> Settings[Keys / devices / integrations / offline sync]
  Me -->|Platform admin role only| Admin[Admin]
```

Every tab preserves its own navigation stack. Cross-module links open an existing destination with the right record and return context. Do not create a second copy of Approvals, Contacts, Documents or device management inside another module.

## Inventory by area

Existing numbers below are references to the screen brief, not renumbering. N01–N35 are active proposed additions; N36–N38 are on hold. A grouped row lists every full-page destination in that area; all support both direct navigation and permitted links from agent results. Security/permissions setup remains user-only.

| Area | Full pages | Existing page IDs and purpose | Added pages | Main connections |
| --- | ---: | --- | --- | --- |
| Access and onboarding | 7 | S2 Sign in; S3 Create account; S4 Server; S5 onboarding wizard | N01–N03 | Launch → sign in/register → online activation → wizard if incomplete → Today. Reset → sign in; verify → email status/origin. |
| Main tab roots | 5 | S11 Today; S16 STEER chat; S19 Approvals; S23 Shop; S27 Me | None | Any main tab ↔ another tab. Nested-page Back stays within its originating stack. |
| Today and planning | 9 | S13 briefing; S14 notifications; S15 event; S30 activity; S78 questions | N04–N07 | Today → briefing/tasks/events/questions/activity. Notifications → authorized underlying record. |
| Chat, drafts and stored material | 8 | S71 message composer; S79 drafts; S82 scans/transcripts; S99 voice chat | N08–N11 | Chat → history/run detail/voice/documents; draft → composer → confirmation → delivery. |
| Approval rules | 1 | S22 autonomy rules | None | S19 Waiting/Recent → edit/decision details; Rules → S22. Results link to actual delivery/run/item. |
| Account and settings | 12 | S28 AI keys; S29 memory; S31 notifications; S76 web search; S77 phones; S80 routines; S81 night work | N12–N16 | Me → settings; a missing integration/key opens its setup with a return link to the preserved task. Phone hands is excluded while on hold. |
| General tools and creation | 12 | S40 templates/invoice; S41 content studio; S63 tools hub; S64 look-ups; S65 calculators; S67 time; S68 student helpers; S69 teacher helpers; S70 content helpers; S73 images; S74 files; S75 web saves | None | Tools → selected tool → result on same page → save to Documents, share, or open related feature. |
| Personal organization and email | 12 | S32 money; S42 calendar; S43 inbox; S44 habits; S45 trips; S46 contacts; S47 opportunities | N17–N21 | Tools → module. Email thread → draft/composer; calendar → event; contact → composer. |
| Study and classroom | 10 | S34 decks; S35 review; S36 exam plan; S37 teacher live quiz; S83 gradebook | N25–N29 | Study/helpers → material → review/quiz/results; teacher controls → share/join; grade release requires review. |
| Shop operations | 14 | S24 sale; S25 stock; S26 debtors; S84 shop tools; S85 batches; S86 stocktake; S87 return/refund; S88 held carts; S89 catalogue/orders; S90 reports | N30–N33 | Shop → sale/stock/debtors/more. Sale → receipt → return. Held cart → sale; PO → receipt/stock. |
| People, calls, spaces and nearby | 11 | S48 my ID; S49 connections; S50 messages; S51 conversation; S53 call; S54 space; S97 nearby pair; S98 nearby share | N22–N24 | Messages → conversation → call/info; spaces list → space → members/items/chat; nearby requires valid activation. |
| Customer care | 7 | S55 ticket inbox; S56 ticket; S57 knowledge; S58 business setup; S59 insights | N34–N35 | Me/Tools → business chooser → inbox; ticket → controls/escalation; setup → channels/staff/knowledge. |
| Platform admin | 3 | S92 overview; S93 user; S94 phone | None | Me → Admin → user → phone. Keep separate from S77 personal phones. |
| **Active total** | **111** | **76 retained full-page destinations** | **35 active additions** | Shared sheets and states counted separately. |

The 108 non-admin destination designs cover the entire product, not the number a user sees in daily use. Show relevant modules based on their choices, with All tools retaining discoverability; avoid making role selection an irreversible gate.

## The 35 active additional pages and their connections

These fill navigation gaps exposed by the current flows. They are proposed presentation for existing features or explicit design gaps; a page title does not certify its entire UI workflow, persistence or native integration is finished.

| ID | Page | Entry | Connects to / Back |
| --- | --- | --- | --- |
| N01 | Request password reset | S2 Forgot password | Neutral email-sent state; resend; Back S2; email token → N02 |
| N02 | Set new password | Trusted reset deep link or pasted token | Success → S2; expired → N01; Cancel → S2 |
| N03 | Email verification status/link | Me/account; verification deep link | Request/resend/verify; Back Me or sign in if unauthenticated |
| N04 | Tasks and lists | Today; All tools; agent result | N05 task; add/edit sheet; scoped offline sync |
| N05 | Task/list item detail | N04; notification; agent result | Edit/complete; related event/document if present; Back N04/origin |
| N06 | Reminders and watches | Today; All tools; routine/result link | Resolve/snooze sheet; related entity; Back origin |
| N07 | Briefing history | S13 | Selected briefing on S13; Back S13 |
| N08 | Agent conversation/run history | S16 | N09; resume in S16 with appropriate context |
| N09 | Run/activity detail | N08; S30; notification/result | Known-ID Stop/status; partial effects; S19 if approval pending; Back origin |
| N10 | Document and file library | Tools; Chat attachments; generated result | N11; upload/import picker; nearby share S98 |
| N11 | Document/file detail and preview | N10; source result; received copy | Download/share; S68/S69 study actions; S74 file actions; Back origin |
| N12 | Edit profile and preferences | S27 | Save/Cancel → Me; restart onboarding → S5 |
| N13 | Security and API device keys | S27 | Create/revoke API key sheet; N03 verification; S77 phones is separate |
| N14 | Connected services hub | S27; missing integration prompt | N18 IMAP; N19 SMTP; N20 forwarding; N15 Telegram; calendar setup sheet; return origin |
| N15 | Personal Telegram linking | N14 | Link code → external bot → refresh verified status; unlink confirmation; Back N14 |
| N16 | Offline sync and conflict recovery | Me; sync banner; activation/check-in gate | Queue/archive inspection; compare/recover-as-copy sheet; S4 server; Back origin |
| N17 | Email thread | S43 inbox; agent/notification link | Summary; draft → S71; extract → N04/N06; Back inbox |
| N18 | Inbox account setup | N14; S43 no-account state | Save/disconnect IMAP; sync → S43; Cancel returns origin |
| N19 | Email sending setup | N14; composer missing sender | Save/test SMTP; return preserved S71 draft; disconnect → actual delivery status |
| N20 | Forward-to-STEER controls and history | N14 | Create/rotate/disable address; instruction editor; processing detail → N11/N09; Back N14 |
| N21 | Message delivery detail | S71; S19 executed result; activity | Inspect real queue/provider state; cancel pending; Back origin; never auto-resend unknown outcome |
| N22 | Conversation info and member settings | S51 header | Invitations, roles, transfer, leave, mute, shared files; managed-space members → N24; Back S51 |
| N23 | Spaces list/create entry | Messages; Me; All tools | Create-space sheet; invitation preview; S54 space; Back origin |
| N24 | Space members and settings | S54 | Invite/role/transfer/leave sheets; S51 managed chat; Back S54 |
| N25 | Learning materials and shared resources | S34; S68/S69 | N26; import/join preview; documents N11; Back origin |
| N26 | Learning material detail/editor | N25; document-derived output; shared link | Flashcards S35; quiz N27; share S39; export via S74; Back origin |
| N27 | Take a quiz or answer a classroom question | N26; admitted class/share; join sheet | Submit once per intended action; N28 when permitted; exit confirmation if unfinished |
| N28 | Quiz results and review | N27; teacher host S37 | Released results only; S35 practice; S83 gradebook for authorized teacher; Back origin |
| N29 | Assignment/worksheet preview and output | S69 teacher tools; generated assignment | Edit/review; document export; share; Back S69. Do not imply a full submission/grading LMS exists. |
| N30 | Product detail and editor | S25 stock; barcode lookup; batch | Stock/price/variant controls; S85 batches; labels/export sheet; Back origin |
| N31 | Sale history/detail and receipt | Shop recent sales; report; return lookup | Receipt/export; S87 return; explicit void confirmation; Back Shop/origin |
| N32 | Shop configuration and commercial controls | S84 | Shop profile, price tiers, promotions, shifts, labels/import as tabs/sheets; S89 catalogue; Back S84 |
| N33 | Suppliers and purchase orders | S84; stock reorder result | Supplier editor; PO detail/editor on same route; submit confirmation; receive stock; Back origin |
| N34 | Business staff management | S58 | List/add/remove existing staff with role checks; Back S58; no invented invitation email |
| N35 | Business channel and escalation setup | S58 | WhatsApp Business / business Telegram / owner escalation as configured forms; verify status; Back S58 |

## Deferred pages: phone hands on hold

These three routes are excluded from the active count and navigation. Resume only if the user restores the feature to scope.

| ID | Deferred page | Entry if resumed | Connections if resumed |
| --- | --- | --- | --- |
| N36 | Phone hands setup and status — Android only, on hold | Me; Chat request to control another app | Off by default; disclosure → OS accessibility settings → return and verify permission; S28 if key missing; N37 app policy; N38 active run; off stops service |
| N37 | Phone hands allowed/blocked apps — Android only, on hold | N36 | Review apps STEER may open; banking/payment/password apps blocked by default; save/back N36; agent never edits its own permissions |
| N38 | Phone hands run and step history — Android only, on hold | Chat task; N36; active-run notification | Start/watch/Stop; approval-required step → S19 → return after current-state check; secret field → hand back to user; timeout/touch/lock stops; text history only; Back origin |

## Sheets and shared states

The seven existing sheet designs are S18 scan result, S20 approval edit, S33 expense, S38 join code, S39 share/QR, S72 confirmation, and S91 business chooser. Plan about 21 additional reusable sheet families: task/list editor; reminder/snooze; event editor; bill/budget; habit; contact editor/interaction/import; routine editor; AI-key/model editor; memory editor; API-key creation; invitation preview/create; role/ownership controls; message action/reaction/edit; attachment picker/preview; product stock/batch adjustment; payment/credit; supplier/PO editor; promotion/shift/import controls; classroom admission/grade entry; conflict comparison/recovery; notification target/action detail. These are families that may contain multiple form steps, not 21 identical small dialogs.

The 13 existing state/step frames are S1 launch, S6–S10 onboarding steps, S12 empty Today, S17 listening/preview, S21 Recent tab, S52 incoming call, S62 offline/error, S66 calculator result, and S96 outgoing call. Keep S99 voice chat's natural-end submission distinct from a future editable S17 transcript-preview interaction. Include additional global variants for activation required, lease expired/check-in, update required, suspended account, no permission, empty/removed record, rate wait and uncertain action outcome. Do not make a separate full route for each HTTP error.

## Connections that must work across modules

| Journey | Required connection and return |
| --- | --- |
| Ask by text or voice | Today/Shop Ask → S16 or S99 → typed result/entity; approval chip → S19; Back returns to originating conversation |
| Agent action awaiting approval | S16/S99/S13/notification → S19 → optional S20 → actual result N09/N21/item; Recent remains accessible after failure/interruption |
| Receipt to spending | Chat/Money scanner → S18 review → S33 expense → S32; no duplicate expense on retry |
| Notes to education | N11 → S68/S69 → N26 → S35/N27 → N28; share → S39 or S98; receiver gets scoped copy |
| Sales and stock | S24 → N31 receipt → S87 return → stock/debt views; S88 resumes S24; S86 finish refreshes S25/S85 |
| Debt reminder | S26 → contact/message draft S71 → S72 or S19 as appropriate → N21; payment recording is distinct from moving real bank funds |
| Email action | S43 → N17 → S71 → N19 if sender missing → preserved draft → S72 → N21 |
| Business support | S91 → S55 → S56; internal notes never go to customer; escalation → existing ticket; external channel leads back to permitted workspace |
| People and nearby | S50 → S51 → S53; nearby not paired → S97 → original action; share → S98 → received material N11/N26 |
| Missing key/service | Feature → S28/S76/N14 setup → original draft/action; support/owner platform credentials and personal AI keys remain distinct |
| Notification or link | Resolve safe target → authenticate/activate if needed → re-check current access → target; removed/revoked → parent list; opening a link never approves/joins/sends |
| Offline conflict | Banner → N16 → inspect archive/compare → recover a fresh copy → N04; no overwritten draft or deleted-row resurrection |
| Phone hands — ON HOLD, excluded from active navigation | If resumed: S16 explicit task → N36 if disabled/permission missing → N38 run → S19 exact-action review when needed → N38. Stop remains reachable from notification; user touches/locks phone → stop and hand back control. No companion PC. |

## Access and recovery rules

All feature destinations follow the activation gate: first online sign-in and installation registration, then a valid online response or an unexpired cached lease. Expired/clock-locked/update-required states lead to check-in/update help, not an exposed offline feature. Auth, registration, server correction and recovery remain reachable. Network failure alone does not sign someone out. Admin/account suspension and confirmed session invalidation do lock access.

Online-only actions retain drafts and show an honest unavailable state. Task/list offline sync, nearby transport copies and online shared-space items have different persistence contracts; a common visual style must not imply all modules work offline. Nearby calls need native device permission and a supported local connection. Internet call media and background incoming-call delivery remain integration gaps.

Customer support owner/admin/agent/viewer, space owner/admin/member/viewer, teacher/student and platform admin are contextual permissions. Re-check them on each destination and write. Hiding a button does not grant security. Private chat text and downloaded material remain data, never an authorization to access another account.

Back closes the current sheet before leaving its parent page; save returns to a refreshed parent; unsaved changes offer keep/discard; dangerous actions require explicit review; a timeout opens actual activity/status before retry. Changing account/server closes old scoped views. Recovery deep links keep tokens out of logs and URLs sent to providers.

## Scope boundaries and basis

This estimate reconciles all 99 brief entries with the current engine loader, education/shop APIs, feature-route adapters, account recovery, outbound/inbound email, activation, nearby, voice, reviewed flow sources with the [phone-hands plan](../PHONE-HANDS.md) retained separately on hold. See [Codex flows](user-flows/CODEX-FLOWS.md), [Antigravity flows](user-flows/ANTIGRAVITY-FLOWS.md), [loophole findings](../USER-FLOW-LOOPHOLES-2026-11-16.md), [activation/device contract](../ADMIN-AND-UPDATES.md), and [People/spaces](../PEOPLE-AND-SPACES.md). Older USER-FLOW.md and requirements snapshots contain superseded assumptions; use current source and corrected diagrams for individual contracts.

The full inventory is not an MVP cut or a reason to show 111 menu entries. Launch can use the same architecture and expose fewer finished modules. No extra LinkedIn integration, personal WhatsApp automation, live bank transfer, subscription login, automatic social posting, new LMS, or local Whisper installation is assumed. A connector information page can show genuine availability without pretending an unimplemented connector is connected.
