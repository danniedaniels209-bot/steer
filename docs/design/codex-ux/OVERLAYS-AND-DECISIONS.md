# Overlays, decisions and recovery

**30 reusable overlay contracts** below cover forms, pickers and focused decisions. O30 was added in the 17 November navigation refinement; the original proposal had 29. A family can have several named modes; it is not a promise that a complex PO editor fits in a tiny dialog. Long or keyboard-heavy forms may use a full-height sheet while keeping the same return context. This stays within the screen map's rough 25–30 overlay estimate; do not count each variant as another mobile page.

Existing brief aliases: **S18 = O17, S20 = O13, S33 = O18, S38 = O15 join-code mode, S39 = O16, S72 = O01, S91 = O29**. These seven are overlays, not additional full pages. S1/S6–S10/S12/S17/S21/S52/S62/S66/S96 remain launch/step/empty/voice/recent/call/error/result states of their parent route.

Every sheet has a visible title, close control and safe-area/keyboard layout. Close/Back/Cancel never executes a write. Changed drafts use O07; successful Save returns to the invoking record/list with refreshed data and focus. No automatic provider request merely from opening a picker. Exact request fields/defaults/limits are in the [source appendix](SOURCE-APPENDIX.md); human labels replace API field names in the actual product.

## O01 — Action confirmation (S72)

Entry a consequential direct manual action. Show a verb-specific title, exact recipient/resource, complete content/items/amount/currency, account/channel and irreversible effects; collapse long supporting detail behind Show all, never hide the actual consequence. Buttons **Cancel** and **Send/Record sale/Delete/Submit/etc.** matching the action, not generic OK. Confirm calls the intended action once; agent actions use S19 instead. Changing arguments invalidates the prior review. Timeout goes to O08. Why: confirmation is meaningful only for a concrete current action.

## O02 — Task/list editor

Entry Today/tasks/tool result. Task fields title, notes, priority and due date/timezone; lists/local fields only from the supported sync contract. **Save/Create** validates and submits to the correct storage owner; **Remove due date** changes the draft; **Cancel** retains parent. Server core has create/complete, so Edit/Delete are not invented for it. Saving a local task shows Pending sync until acknowledged. Why: a shared editor does not erase local/server persistence differences.

## O03 — Reminder, watch and snooze

Entry reminders/opportunity/contact. Modes Create/Edit and Snooze, using actual watcher fields: title/condition/target/due or cadence as applicable; explicit timezone and supported snooze duration/until time. **Save; Snooze; Resolve; Delete → O01** are distinct actual actions; **Cancel** returns unchanged. A related entity is a visible removable context chip. Opportunity-watch forms use their own schema, not watcher field guessing. Why: users see whether they changed a future alert, paused it or ended it.

## O04 — Event editor

Entry calendar/event/tool suggestion. Title, start/end, timezone, location, notes and supported options from event schema. **Save event** creates/patches the local event; **Push to external calendar → O01** only through the chosen account action, clearly identifying that separate write; **Find free time** shows read-only candidates; **Cancel** preserves original event. End-before-start errors are inline. Why: a proposed time slot is not a calendar commitment.

## O05 — Routine / autonomy selection

Routine mode: choose returned scheduler kind, supported payload, schedule/timezone and enabled flag; **Save/Create**, **Cancel**. Raw job JSON requires a specialized editor before public exposure. Autonomy mode: area and actual returned level descriptions; **Apply choice** updates the parent draft only, then S22 Save writes it. **Reset** is a separate confirmed parent action. Why: selecting a policy and saving it should be observable.

## O06 — Message actions

Entry long-press/More in S51. Available actions only: **Reply** sets reply-to context in composer; **Copy** copies visible text; **React/remove reaction** uses supported emoji action; **Edit** for own editable text opens current text and Save/Cancel; **Delete → O01** applies source tombstone behavior; **Ask STEER** uses explicit message context. No unsupported forward-to-everyone or fake undo deletion. Why: contextual controls respect message ownership and membership.

## O07 — Unsaved work / leave task

Entry changed editor, unsent quiz or active workflow Back. Explain exactly what is only local and what has already submitted. **Keep editing** returns; **Discard unsaved changes** leaves; **Save draft** exists only with a real draft persistence binding. Already submitted effects are not discarded by this sheet. Active call uses explicit Return to call/End call instead. Why: Back must not imply rollback of a completed action.

## O08 — Outcome uncertain

Entry timeout/interruption after a write may have reached the server. Show intended action, any known operation/delivery/run ID and last known state. **Check status → N21/N09/actual entity/activity**; **Close** keeps the warning accessible in Recent/activity; **Prepare new action** is offered only after inspection with a possible-duplicate warning. No unconditional Retry/Resend. Why: a lost response is not proof of failure.

## O09 — Provider key / model picker

Key mode: provider, label and private secret input. Fetch `GET /v1/ai/key-guides?provider=<encoded-id>` for the selected provider; place the matching `name`, `needed_for`, `cost`, optional prefix hint and numbered `steps` directly beside the paste field. **How to get this key** expands the in-place instructions; **Open provider website** is supplementary and appears only for a returned HTTPS URL. On provider change, clear the previous provider's secret and stale guide, retain non-secret origin context and load the selected instructions; do not show one service's guide under another service's field. Blank prefixes/URLs for Ollama/custom are supported; show their server/development/allowlist requirements from the guide. Loading/error stays inside the editor with **Retry instructions**; an unknown-provider 404 offers **Choose provider** without silently substituting instructions. Guide loading is read-only and never tests or stores a key. **Save; Save and test** only when supported, explaining resource use; **Cancel; Show/Hide secret**. Never populate the stored secret on reopen or persist it in route parameters, agent prompts or origin drafts. Model mode: returned models, search/provider filter and role; **Select** updates parent preference draft; **Cancel** leaves it. Advanced custom IDs require source support. Why: users can follow the correct instructions while entering a credential without silently changing ownership or spending credits.

## O10 — Memory editor

Fields actual fact/content/category options. **Save** create/patch; **Cancel**. Delete is a separate O01 naming the memory. Source memory routes. The editor must not imply that changing a memory edits original chat/documents. Why: keep personal knowledge ownership clear.

## O11 — API key creation / one-time reveal

Fields key name and supported expiry range; **Create** submits once. Result shows secret once, expiry, **Copy**, **I saved it/Done**; closing warns that the secret cannot be retrieved again, with explicit dismissal rather than trapping the user. **Revoke this key → O01** if creation was unintended. Never include it in an agent prompt. Why: credentials need a usable secure handoff.

## O12 — Calendar accounts

List actual connected accounts and last sync. **Connect** opens exact supported provider/account credentials and calendar selector; **Save** persists; **Sync** separate; **Disconnect → O01** explains record retention; **Done** returns origin. An external authorization flow exists only if the current connector supplies it; do not draw a fake Google OAuth button. Source calendar AccountConnect schema. Why: connector configuration should describe its real authentication mechanism.

## O13 — Edit approval (S20)

Show original proposal with editable allowed fields rendered from tool schema; protect identity/authority fields. **Review changes** compares changed recipient/content/amount/resource; **Approve with changes** sends merged arguments through the actual approve endpoint; **Cancel** drops local changes and returns to the still-pending card. No fake Save edits endpoint. Reject remains a distinct S19 action. Why: the approved arguments are exactly what executes.

## O14 — Attachment picker and preview

Choices **Choose file, Take photo, Existing document**, conditional on genuine native capabilities. Each choice opens OS picker/N10 and returns a preview with filename/type/size/permission scope. **Remove; Add another; Use attachments; Cancel**. Validate limits before upload and again server-side. A permission denial offers Choose file/Type instead. Downloaded group attachments use conversation authorization. Why: users can inspect what the next action will upload or share.

## O15 — Invitation, join and participant selection (S38)

Named modes: Connection request; Conversation/group creation; Group invitation/link; Space creation/invitation; Classroom join; Call participant/media selection. Each has distinct title and exact source schema. Join input is code/token, followed by preview of owner, resource, role, expiry and consent. **Preview** is read-only; **Join/Request access/Accept** is deliberate; **Decline/Cancel** returns unchanged. Invite creation has supported role/use-count/expiry fields and **Create link; Copy; Revoke → O01**. Call mode confirms named participants and audio/video before S53. No one shared 'Accept' button performs unrelated mutations. Why: opening a link must not grant membership or start media.

## O16 — Share, QR and export (S39)

Show selected artifact/resource, audience/access mode, permitted content and whether it is a copy or live share. **Create share** uses actual education/space/conversation contract appropriate to the resource; **Show QR; Copy link; OS share; Download bundle; Nearby → S98** appear only after a valid share/artifact exists. Private-answer material never enters a public preview or student bundle. A profile QR is a connection invitation, not a classroom join. **Done** returns origin. Why: a visually similar QR can grant very different rights.

## O17 — OCR review (S18)

Show source preview, extracted text and editable recognized fields. **Rescan** explicitly requests another scan; **Edit text** modifies the reviewed draft; **Use as expense → O18; Use as stock receipt → O24; Use in chat → S16; Save document → document action/N11**. Select a destination before saving; no double-write to finance merely from viewing extraction. Native capture is conditional. Why: recognition errors must be corrected before money/stock records change.

## O18 — Expense/income entry (S33)

Fields merchant, amount/currency, category, description, entry type and date from finance schema. **Save entry** creates; existing finance entry allows **Save category** via its limited patch, not an invented edit-anything action; **Delete → O01**. Shop-expense mode names the shop/supplier and uses its own API, avoiding duplicate finance writes. **Cancel** leaves OCR result available. Why: a receipt can have several uses, but each actual record creation needs clear intent.

## O19 — Budget, recurring bill and finance import

Budget mode category, currency, monthly limit and alert threshold; **Save budget** upserts. Bill mode name/amount/currency/next due/kind/category/cadence/notes; **Record bill** creates, no Pay action. CSV mode file/text, currency and sign convention; **Preview columns/rows** is proposed client validation; **Import → O01** names record count/duplicates risk before create. A server preview/deduplication contract is not assumed. **Cancel** in every mode returns Money. Why: setting a budget, recording a bill and importing transactions have different effects.

## O20 — Habit / trip forms

Habit mode uses actual name/goal/cadence/target/unit fields; **Save**, log value/date if logging, **Cancel**. Trip mode uses exact trip/create schema; itinerary and packing modes have their own labelled fields; **Add/Save; Cancel**. This is a reusable form presentation, not a shared backend payload. Generated packing has a visible Generate action and a preview of resulting additions. Why: reusing the container must not make unrelated actions ambiguous.

## O21 — Contact, interaction, report and import

Contact mode supported name/contact details/notes; **Add contact**. Interaction mode contact/date/type/note; **Record interaction**. Import mode **Choose file/preview; Import → O01** with source/record scope and supported importer. Abuse-report mode names target and asks supported reason/details; **Submit report** does not automatically block unless explicitly selected through the block action. **Cancel** in every mode. No invented address-book sync/merge. Why: each form names the exact record affected.

## O22 — Stock, batch and price

Stock mode product, movement type, quantity delta, cost/notes and supported batch/expiry; show before/after. **Review adjustment → O01** then stock move. Batch mode product/quantity/code/expiry/cost/notes; **Receive batch → O01**. Price mode existing/new price/currency/reason; **Change price → O01**. Negative-stock overrides remain explicit and only where permitted; no automatic override on error. Why: unit and sign mistakes can materially change inventory.

## O23 — Customer, payment, credit and hold

Customer mode exact customer identity/contact/credit-limit/tier/notes; **Save customer**. Sale payment mode method, amount received, customer where credit and supported discount; **Apply to cart** is local until Record sale. Debt-payment mode customer/balance/amount/method/notes; **Record received payment → O01**. Hold mode items/customer/deposit/notes; **Hold cart → O01**. Held-sale completion shows existing deposit plus additional received and resulting balance, then **Complete sale → O01**, never a passive Resume. Why: payment classification must match physical cash and remaining debt.

## O24 — Supplier, purchase order and receiving

Supplier mode name/contact/lead time/notes; **Save supplier**. PO mode supplier/items/quantities/cost/notes; **Save draft; Submit → O01**. Receive mode ordered/previously received/new quantity per item, close-short and record-finance-expense flags; **Review receiving → O01** changes stock after confirmation. Receipt import mode OCR/text/matched items/supplier/expense choice; **Review stock-in → O01**. **Cancel** retains the parent draft; no automatic second expense. Why: a supplier request differs from a goods receipt.

## O25 — Promotions, shifts, labels and shop import

Promotion mode title/type/value/code/scope/minimum spend/start/end and actual supported buy/get options; **Create**; activation and publication are separate actions. Shift mode opening float/opened-by or closing count/shift identity; **Open/Close shift → O01** shows variance. Labels mode selected products/layout options from actual output contract; **Generate/download**. Import mode CSV preview with **Import → O01**; export uses actual read/export routes. No fake batch undo/import rollback. Why: advanced commercial actions need their own consequences and vocabulary.

## O26 — Roles, ownership, admission and grade entry

Role mode exact resource/member/current/new role; **Change role → O01**. Transfer mode eligible successor and explicit loss-of-owner explanation; **Transfer ownership → O01**. Admission mode classroom participant and **Admit/Decline**; no reveal of private class content before approval. Grade-entry mode class/student/title/score/max; **Save grade** records attendance/grade. Marking approval mode selects marking_draft_id and optional final_score/final_feedback; **Approve into gradebook → O01** is distinct from recording a new grade and from student result visibility. **Cancel** makes no change. Why: privilege changes and grade approval should never be incidental to a picker.

## O27 — Conflict comparison and copy recovery

Entry N16. Show local draft, server/current/deleted state, timestamps and archive identity without presenting timestamp alone as authority. **Keep viewing; Recover as new copy → O02; Close**. Destructive archive cleanup needs a real supported action and confirmation. No Restore over server/Delete remote shortcuts. Why: prevent overwritten changes and deleted-row resurrection.

## O28 — Notification target/action details

Entry a notification with missing/ambiguous/inaccessible target. Show alert text, age, current target status and safe parent context. **Open permitted parent; Mark read; Close**; **Sign in/check in** enters the relevant gate only when required. A revoked membership offers its parent list, not repeated access attempts. Why: stale alerts must not dead-end or execute a hidden action.

## O29 — Support business chooser (S91)

Entry Me/tools/customer-care links. List only workspaces returned for this account with effective role; **Choose business → S55**; **Create business → S58** if permitted; **Cancel** returns origin. Before switching with an unsent reply, use O07 and retain workspace scope. An incoming ticket link may preselect a permitted workspace, but it never silently sends using another identity. Why: the business boundary must be explicit before staff work.

## O30 — Today shortcut picker

Entry **S11 Edit shortcuts**. Show the currently pinned tools, **Find a tool** search and clearly checked/unselected rows. Choose zero to four available tools; a fifth selection explains **Unpin one to make room** without silently replacing another choice. **Save shortcuts** commits the selected order to the user's presentation preferences; **Cancel**, Escape, Back or dismissal discard local changes. The HTML demonstrates this in memory only; production preference storage must be bound explicitly. Admin-only and unavailable optional capabilities are not offered as ordinary shortcuts. Removing a shortcut never disables or deletes the underlying tool; All tools remains available. Return to the same Today view, announce the change and restore focus. Why: the home screen can fit different jobs without turning into a second full directory.

## Decision states and exits

| ID | Trigger | Visible choices and connection |
| --- | --- | --- |
| D01 | First installation / no activation | Explain online check-in; Retry activation, Server S4, Sign in S2. No offline feature bypass. |
| D02 | Expired lease / clock rollback | Keep scoped local drafts, show check-in reason, Check in, Server S4, Sign out. Do not extend lease locally. |
| D03 | Required update | Show actual minimum version and trusted update destination; Update/Check again/connection help. Never fake an in-app installer for iOS. |
| D04 | Suspended device/account or confirmed invalid session | Lock protected views; actual reason/help where supplied; Sign in/recovery only as allowed. A transient timeout is not this state. |
| D05 | Server waking/network unavailable | Last useful data labelled stale, Retry connection, Server S4; draft kept. No repeated mutation or forced logout. |
| D06 | Missing provider key/integration | Explain feature requirement; every **Add your own key** prompt opens the matching `provider=<id>` guide in S28/O09 (AI), S76 (Tavily), or N18/N19 (email read/send), fetched via `GET /v1/ai/key-guides?provider=<encoded-id>`. Keep task input and return context. If provider is unknown, offer an explicit provider choice instead of guessing. Instructions load inline beside the credential field, with retry and unknown-provider recovery. Resume requires review; setup never auto-runs the pending action. |
| D07 | Permission denied/native capability absent | Explain capability; Allow at use, Open device settings after denial, Type/Choose file alternative, Cancel. Native gap is not an enabled button that always fails. |
| D08 | Empty / no search results | Specific explanation plus relevant Create/Add, Clear search/filter, or Back. No sample records masquerading as live data. |
| D09 | Forbidden/removed/revoked target | Neutral unavailable record; return permitted parent and refresh role. No cross-account data in the error. |
| D10 | Validation error | Preserve draft, focus offending field, show units/example; Review again. Never dismiss the entire form for one error. |
| D11 | Rate limit/quota/model unavailable | Explain actual returned wait/limit; show retry time, choose permitted alternative model or keep draft. No automatic paid fallback. |
| D12 | Approval no longer pending | Show current executed/rejected/failed/unknown status and evidence; no double decision or stale editable Approve. |
| D13 | Uncertain mutation | O08 → actual record/activity/delivery/run. Retry only with known semantics and stable operation identity where supported. |
| D14 | Offline unsupported write | Label Not submitted; keep a local draft only where implemented, connect/check in then Review. No fictional universal outbox. |
| D15 | Offline supported local work | Local scope/sync badge; queued task → N16, nearby copy → local received detail. Neither implies a server/shared-space write. |
| D16 | Quiz admission/window/release | Request access, Wait, return material, refresh permitted state. No sealed answers or grade disclosure before release. |
| D17 | Owner leaving / role revoked mid-edit | Transfer first if allowed O26; otherwise remain. Revocation abandons attempted write and returns to permitted parent without revealing private refresh data. |
| D18 | Interrupted voice/call | Stop capture/playback/media; show last known server state; Type instead/Return conversation/Check run. No automatic replay of accepted utterance. |
| D19 | Account/server/workspace changed | Close old scoped surfaces, review unsent draft ownership, open new permitted root. Never reuse credentials, tokens or record IDs across scopes. |

## Gaps that must be resolved before these designs become a functional app

The mobile root is not a finished implementation of these screens. Per-control bindings, navigation persistence, accessibility checks and native permission wiring still need implementation. This specification deliberately does not modify runtime source.

- Chat run-start/cancellation: synchronous run submission does not supply an immediate run ID. Local abort cannot guarantee server cancellation; a start/status/stream contract is needed for a reliable immediate Stop experience.
- Conversation history: run records are not automatically a complete durable chat transcript store.
- Universal materials/search/bookmarks: aggregate screens require typed adapters over actual entities; do not invent shared CRUD merely from a screen title.
- Complex tool schemas: a generic JSON schema is not a finished usable form. Nested inputs need specialized controls; otherwise use the existing manual module and mark missing manual coverage clearly.
- Mailbox scope: imported messages do not prove remote archive/delete/search capabilities. IMAP and SMTP remain separate setups.
- Calls/push/camera: signaling/server rows do not establish native media, background delivery, OS capture or notification integration.
- Teacher workflows: recording a grade does not establish a full class roster/list/history, submission LMS or unrestricted grade-release endpoint.
- Personal devices have list/delete/register actions; rename is not established. Platform-admin controls must not be reused as personal controls.
- A saved key can still be rejected; a configured channel can still fail webhook/delivery verification. Status must reflect actual verification.
- No implemented LinkedIn, personal WhatsApp automation, bank transfer, universal subscription payment, or phone-hands UI is assumed. Phone hands N36–N38 stays excluded.

These are implementation constraints found during source review, not evidence that all existing backend paths are broken. They prevent attractive proposed UI from promising functionality that is not yet wired.

## Walkthroughs for comparing Codex and Antigravity

Use the same scenarios and count confusing choices, lost drafts and unexplained states: create the first task; ask by voice then type after denied microphone permission; inspect/edit an approval; receipt → corrected expense; email → missing sender setup → preserved draft → delivery; sale with partial credit; inspect held cart without completing it; receive partial PO without duplicate expense; notes → quiz → waiting for release; group owner transfer/leave; support internal note versus customer reply; recover an offline conflict as a new copy. Visual comparison should include Today, Chat, Voice and Approvals plus one dense form at large text.
