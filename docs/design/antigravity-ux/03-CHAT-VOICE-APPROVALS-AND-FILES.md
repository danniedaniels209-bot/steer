# STEER UX/UI Specification — Part 3: Chat, Voice, Approvals, Autonomy & Creation Tools (`S16–S22, S40–S41, S63–S75, S79, S82, S99, N08–N11`)

**Author:** ANTIGRAVITY (Independent UX/UI Version)  
**Date:** 16 November 2026  
**Scope:** Full per-screen, per-control, and connection specifications for:
- **Area 3:** Chat, Voice, Drafts, Scans & Stored Material (`S16, S17, S71, S79, S82, S99, N08–N11` — 8 full pages + 1 voice listening sheet/state)
- **Area 4:** Approvals & Autonomy Rules (`S19, S20, S21, S22` — 2 full pages + 1 edit sheet + 1 Recent tab/state)
- **Area 5:** General Tools, Creation, Images, Files & Web Saves (`S40, S41, S63–S70, S73–S75` — 12 full pages + 1 calculator result state)

---

## 1. Area 3 — Chat, Voice, Drafts, Scans & Stored Material

### `S16` — Chat with STEER (Main Tab #2) *(Full Page — Active #18)*
- **Purpose:** Conversational command center where the user asks STEER to execute multi-tool workflows (`POST /v1/agent/run`), inspect inline receipts/results/generated images, or jump to history/voice/human messages.
- **Visual & Content Description:**
  - **Top Atmospheric Crown (`glow.crown`):** Platinum top light fading into `#000000`.
  - **Header Row:**
    - Left: `Space Grotesk` title `"Ask STEER"` + subtitle `"Voice, text, or camera scan"`.
    - Right cluster:
      - **AI Key Status Pill (`Your key · NVIDIA` or `Add your own AI key`):** Tapping opens `S28 My AI keys` (with `?provider=nim` or the active/recommended provider's inline guide via `GET /v1/ai/key-guides?provider=<id>`). **Why:** Makes key ownership, active provider, and how to get a key transparent before sending a prompt.
      - **Run History Icon Button (`↺`):** Opens `N08 Agent conversation / run history`.
      - **People Messages Shortcut Pill (`Messages · 3`):** Opens `S50 Messages list`. **Why:** Prevents users from confusing private AI chat (`S16`) with human messaging (`S50`).
  - **Conversation Stream:**
    - **User Bubble (Right-aligned):** Brushed silver-tinted glass (`rgba(255,255,255,0.11)`, `1px solid rgba(255,255,255,0.22)`), crisp `#F8FAFC` text.
    - **STEER Reply Card (Left-aligned):** Obsidian glass (`rgba(255,255,255,0.055)`), silver 3-wing sparkle badge + `"STEER · used 3 tools"` (`Tap to open N09 Run detail`).
    - **Typed Inline Artifact Cards inside STEER Reply:**
      - *Shop Receipt Card:* Tabular `JetBrains Mono` breakdown (`Sale · 3 × Blue banner 22,500`, `Discount 10% -2,250`, `Paid 10,125`, `Owed by Mama Tobi 10,125`) + tap to open `N31 Sale detail`.
      - *Generated Image Card (`RunResult.images`):* Renders thumbnail from `img.download` (`/v1/documents/{document_id}/content`), model badge (`FLUX` / `Recraft`), and buttons `Open in Documents` (`→ N11`), `Share`, `Regenerate` (`→ S73`).
      - *Pending Approval Chip:* Double-etched silver lock pill `🔒 Waiting for your approval: Send reply to Amara · Review →` (`→ S19`).
      - *Plain-Language Action & Alert Pills:* `[✓ Sale recorded]`, `[✓ Credit balance saved]`, `[! Low stock: Blue banners (4 left) → N30]` (raw tool identifiers like `shop_record_sale` are kept inside `N09 Run / Activity Detail` diagnostics rather than cluttering the user's conversation card).
    - **Active Run State:** While `api.run()` is in flight (`120s` client timeout; `180s` backend tool floor for `imagegen`/`files`), shows `"STEER is working…"` + explicit **`Stop` button** (`POST /v1/agent/runs/{run_id}/cancel` when `run_id` is known, or aborts local wait and opens `N09 Run detail` to show partial effects already committed).
  - **Contextual Suggestion Chips Strip (Above Composer):**
    - Horizontal silver-rimmed pills (`[Reorder blue banners]`, `[Today's sales]`, `[Who owes me?]`, `[Scan a receipt]`). Tapping inserts/runs the prompt or opens the linked tool.
  - **Docked Glass Composer Capsule:**
    1. `+` Attachment / Scan button (`left`): Opens `SH14 Attachment & Scan Picker Sheet` (`Scan receipt/notes → S18`, `Pick document → N10`, `Voice note → S82`).
    2. `Model / Key` mini-pill (`✓ Key · Gemini`): Opens `SH08 AI Key / Model Quick Switcher` or `S28`.
    3. Multiline text input (`"Tell STEER anything…"`).
    4. Right action button: Shows **Liquid Silver Microphone** when text input is empty (tap opens `S17` dictate-to-composer sheet; expand button opens `S99` full-screen voice chat) or **Silver Send Arrow** when text is non-empty (`api.run(goal, history)`).

---

### `S17` — Dictate-to-Composer / Editable Transcript Sheet *(Separate Proposed Capture Flow over `S16` or `S11`)*
- **Purpose:** Deliberate dictate-and-edit capture sheet over `S16 Chat` or `S11 Today` that transcribes speech into an **editable text draft** before `POST /v1/agent/run` is ever called.
- **Crucial Non-Duplication Contract (`S17` vs `S99`):**
  - `S99 Voice Chat` uses `VoiceSession.start()`, which **auto-submits immediately** to `POST /v1/agent/voice` at the natural end of speech (`mobile/src/voice/session.ts:60, 88–107`).
  - `S17` is a **separate capture path** (using `NativeRecognizer` or `POST /v1/voice/transcribe` **without** invoking `VoiceSession.start()` or `/v1/agent/voice`) so the user can review and edit the transcript text first and tap `Send to STEER` (`POST /v1/agent/run`) exactly once — never sending the same spoken utterance twice!
- **Every Control, Exact Action & Destination:**
  1. `Switch to Live Voice (S99) ⤢` button (`top-left`, only before submission): Cancels `S17` dictation and opens full-screen `S99 Voice chat`.
  2. `Close ×` / `Cancel` button: Aborts recognizer/recorder, deletes any temporary audio file via `NativeRecorder.discard`, and closes sheet without sending.
  3. **Mode & Status Indicator (`Bebas Neue`):**
     - `ON-DEVICE SPEECH TYPING · DICTATING TO DRAFT` (when `NativeRecognizer.available() === true`, `requiresOnDeviceRecognition: true`)
     - `RECORDING AUDIO FOR TRANSCRIPTION · 0:07 / 1:00 MAX` (when `NativeRecorder` records `.m4a` up to `60s` / `25 MiB` for `POST /v1/voice/transcribe`).
  4. **Editable Transcript Box:** Populated with the transcribed text; user can edit any word or transfer it to the `S16` composer input.
  5. `Send to STEER` primary silver button: Submits the reviewed text once via `api.run(text, history)` (`POST /v1/agent/run`) on `S16`.

---

### `S99` — Voice Chat with STEER *(Full Page — Active #19)*
- **Purpose:** Dedicated full-screen, hands-free one-turn-at-a-time voice interface (`VoiceSession` in `mobile/src/voice/session.ts` + `ReplySpeaker` in `mobile/src/voice/reply-speaker.ts`), where **natural end of speech (or tapping `Stop listening` in recording mode) auto-submits the turn to `POST /v1/agent/voice`**.
- **Visual & Content Description (Demonstrated in `comparison-sample-preview.svg`):**
  - Pure `#000000` obsidian screen with top `glow.crown` and central `glow.orb`.
  - Top bar: `× Close voice` pill (`→ returns to S16 or S11`), right `Natural voice: ON/OFF` toggle pill (`api.updateAIPreferences({ natural_voice })` → `PUT /v1/ai/preferences`).
  - **Central Sculpted Liquid-Silver Orb (`172 × 172 pt`):** Metallic chrome/mercury sphere with specular rim lighting that animates distinctly per `VoiceState.status` (pure monochrome + explicit state label + auto-submit notice):
    - `idle`: Calm breathing silver sphere + label `TAP MIC TO SPEAK`.
    - `listening`: Concentric silver ripple rings + label `SPEECH RECOGNITION · LISTENING` + explicit caption `"Submits automatically when you pause · Tap Stop to send now"`.
    - `recording`: Segmented 60-second perimeter progress ring + label `RECORDING FOR SERVER · TAP STOP WHEN DONE`.
    - `sending`: Rotating orbital arc + label `STEER IS WORKING…`.
    - `speaking`: Audio waveform bars across the equator of the sphere + label `STEER IS SPEAKING · TAP TO STOP`.
    - `needs_text` / `error`: Dashed ring + clear fallback message (`"Voice transcription is unavailable right now. Type your request below."`).
  - **Transcript & Reply Stage (Below Orb):**
    - User's heard text (`result.heard`) in `Space Grotesk 19pt` (`#FFFFFF`).
    - STEER's spoken reply (`result.reply`) + full reply expandable card (`result.full_reply`).
    - **Generated Images Strip (`result.images`):** If STEER called `image_generate` during the voice turn (`api/voice_chat.py:114`), displays the generated image card right below the transcript with `Open in Documents → N11`.
    - **Pending Approval Pill (`result.approvals`):** If the turn created pending approvals, `VoiceSession` appends `"It is waiting for your approval in the app"` aloud (`session.ts:123`) and displays a high-contrast lock card `🔒 Waiting for approval: Email to Amara · Review →` (`→ S19`).
- **Every Control, Exact Action & Destination:**
  1. `× Cancel / Close` pill (`top-left`): Calls `voiceSession.cancel()` (aborts local capture/fetch/playback without submitting an unfinished recording) and pops back to `S16` or `S11`.
  2. `Type instead` circular button (`bottom-left`): Opens inline text input bar (`voiceSession.submitText(text)`) — also activates automatically when `status === 'needs_text'`.
  3. **Central Liquid-Silver Mic / Finish & Send Button (`72 × 72 pt`, `bottom-center`):**
     - When `idle` / `error`: Label reads `MIC` (`Tap to speak`) and calls `voiceSession.start()`.
     - When `listening` / `recording`: Label reads **`FINISH` (`Finish & send`)** and calls `voiceSession.stopListening()` (which finishes capture and submits the turn to `POST /v1/agent/voice`; kept explicitly distinct from `× Cancel / Close` calling `voiceSession.cancel()`).
     - When `speaking`: Calls `voiceSession.cancel()` to stop TTS playback immediately.
  4. `Open in Chat` button (`bottom-right`): Navigates to `S16 Chat` carrying the current `history` (`up to 20 turns` scoped to account/server).
- **Source-Backed Constraints & Recovery:**
  - Leaving foreground (`AppState !== 'active'`) or switching account/server automatically cancels capture and playback (`mobile/src/voice/native.ts:218–224`).
  - If server returns `503 voice_unavailable` on an audio upload and on-device speech recognition is available, `VoiceSession` automatically prompts once for on-device speech typing (`session.ts:110–118`) without re-uploading the failed audio.
  - If `POST /v1/voice/speak` (`MP3` up to `8 MiB`) fails or `natural_voice` is false, `ReplySpeaker` falls back seamlessly once to `expo-speech` device TTS (`reply-speaker.ts`).

---

### `N08` — Agent Conversation & Run History *(Full Page — Active #20)*
- **Purpose:** Browse past agent conversations and background/interactive runs (`GET /v1/agent/runs` and `GET /v1/activity`), inspect their outcomes, or resume a conversation in `S16 Chat`.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S16 Chat`.
  2. Filter chips: `All` · `Interactive (Chat/Voice)` · `Overnight / Routine` · `Running` · `Failed / Cancelled`.
  3. Run row tap: Opens `N09 Run / activity detail` with the selected run and correlated activity/approval records.
  4. `Resume in Chat` button on conversation rows: Loads conversation context into `S16 Chat`.

---

### `N09` — Run / Activity Detail *(Full Page — Active #21)*
- **Purpose:** Inspect the exact step-by-step tool calls, created artifacts, pending approvals, or partial side effects of an agent run (populated from `GET /v1/agent/runs`, `GET /v1/activity`, and `GET /v1/approvals`), and cancel an active run safely.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N08`, `S30`, `S16`, or `S19`.
  2. `Stop / Cancel run` destructive button (visible when run status is `running` and `run_id` is known): Calls `POST /v1/agent/runs/{run_id}/cancel`. Shows honest status banner: `"Cancelled. Steps already completed above remain saved; unstarted steps were stopped."`
  3. Tool step rows (shows human label + expandable diagnostic tool name, e.g., `1. Sale recorded (shop_record_sale) ✓`, `2. Send message (message_send) 🔒 Waiting for approval`):
     - Tapping a completed entity step opens the target record (`N31` receipt, `N11` document, `N05` task).
     - Tapping a pending approval step opens `S19 Approvals`.
  4. **Error / Timeout Recovery Card (when run failed or timed out):**
     - Explains the exact error category (`keys_rejected → S28?provider=<failed_or_recommended_provider>` opening its `GET /v1/ai/key-guides?provider=<id>` inline guide, `usage_limit`, `provider_down`, `rate_limited` with `Retry-After` timer).
     - **Why this connection exists:** Before retrying a timed-out request, the user sees which tool steps already succeeded on `N09` so they never blindly duplicate a completed side effect (`SCREEN-MAP.md:156`).

---

### `S71` — Message Composer (Email / SMS / WhatsApp Outbound) *(Full Page — Active #22)*
- **Purpose:** Manual or AI-assisted outbound message editor (`POST /v1/messages/draft`, `POST /v1/email/draft-reply`, `POST /v1/shop/messages/draft`, `POST /v1/messages/send`) across Email, SMS, and WhatsApp channels.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: If unsaved changes exist, opens `Keep draft / Discard` prompt; returns to originating screen (`S46 Contacts`, `N17 Email thread`, `S26 Debtors`, `S79 Drafts`).
  2. `To` recipient field: Selects contact from `S46` or types email/phone when creating a draft (`POST /v1/messages/draft`). (Note: once a `draft_id` is created, `Subject` and `Body` can be overridden on send/approval per `Loophole #9`; changing the recipient creates a fresh `draft_id` via `POST /v1/messages/draft`.)
  3. `Channel` segmented selector: `Email` · `SMS` · `WhatsApp`.
     - **Missing Sender Guard (`HOW & WHY`):** If `Email` is selected and no outbound SMTP account is configured (`GET /v1/outbound/smtp`), shows inline setup banner `"Connect your sending email (SMTP) to send emails"` with buttons `"Gmail app-password guide →"` (`→ N19?provider=gmail`) and `"Set up other SMTP →"` (`→ N19`). **Crucial:** The current draft is saved first and automatically restored upon returning from `N19` (`SCREEN-MAP.md:96, 140`).
  4. `Subject` field (shown when `Channel === 'Email'`) & `Message body` multiline field.
  5. `Help me write it ✦ [USES AI]` secondary pill: Calls `POST /v1/email/draft-reply` or `POST /v1/shop/messages/draft` (requires AI key `S28`) and lets user accept or edit the suggested wording.
  6. `Save draft` secondary button: Calls `POST /v1/messages/draft` and navigates to `S79 Drafts` (or stays with toast `"Saved to Drafts"`).
  7. `Send` primary silver button:
     - **Does NOT send without confirmation and does NOT go to Approvals (`S19`) because the user is initiating the send themselves:** Opens **`S72 Confirm Before Sending Sheet`** showing exact sender, recipient, channel, subject, and untruncated body preview.
     - Upon confirming in `S72`: Calls `POST /v1/messages/send` (`{ draft_id, confirm: true }`, idempotent by `draft_id`; `USER-FLOW-LOOPHOLES-2026-11-16.md:154`) and navigates to **`N21 Message delivery detail`**.

---

### `S79` — Drafts *(Full Page — Active #23)*
- **Purpose:** Manage unsent message/email drafts (`GET /v1/drafts`) and content post drafts (`GET /v1/content/items`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11`, `S16`, or `S63`.
  2. Filter chips: `All` · `Emails` · `Messages (SMS/WhatsApp)` · `Content Posts`.
  3. Draft row tap:
     - Message/Email draft (`/v1/drafts`) → Opens `S71 Message composer` loaded with that `draft_id`.
     - Content post item (`/v1/content/items`) → Opens `S41 Content studio` loaded with that `item_id` (`PATCH /v1/content/items/{item_id}`).
  4. `Review & Send / Publish` quick action on row: Opens `S71 → S72 Confirm before sending` (for user send) or routes to `S19` if waiting on an approval record.

---

### `S82` — Scans and Voice Notes History *(Full Page — Active #24)*
- **Purpose:** Unified history of camera OCR scans (`GET /v1/ocr/scans`, `GET /v1/ocr/scans/{scan_id}`, `POST /v1/ocr/scan`) and recorded voice transcripts (`GET /v1/voice/transcripts`, `POST /v1/voice/transcribe`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S16`, `S63`, or `S27`.
  2. Segmented control: `Scans` (`/v1/ocr/scans`) · `Voice Notes` (`/v1/voice/transcripts`) (reuses `S82` parent route per counting rules).
  3. `+ Scan Receipt / Notes` button: Opens camera/image picker → calls `POST /v1/ocr/scan` → opens `S18 Scan Result Sheet`.
  4. `+ Record Voice Note` button: Records audio note → calls `POST /v1/voice/transcribe` → saves to `Voice Notes` list.
  5. Row tap: Expands extracted text/transcript view with 1-tap action buttons:
     - `Save as Expense / Stock-In` (for receipts → opens `S18`/`S33 Add expense` or `POST /v1/shop/receipts/stock-in` with `ocr_scan_id` so retrying never duplicates; `SCREEN-MAP.md:136`)
     - `Save to Documents` (`POST /v1/documents` → `N11 Document detail`)
     - `Make Flashcards / Quiz [USES AI]` (`POST /v1/education/quizzes` with `ocr_scan_id` → `N26 Learning material detail/editor`)
     - `Copy text` (copies to clipboard with toast).

---

### `N10` — Document and File Library *(Full Page — Active #25)*
- **Purpose:** Canonical repository of all user documents, uploaded files, exported PDFs/Word/Excel files (`api.files()`), generated images (`api.images()`), web saves, and imported nearby copies (`GET /v1/documents`, `GET /v1/files`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools`, `S16 Chat`, or `S27 Me`.
  2. Search bar + Filter chips: `All` · `Documents` · `PDF / Office Exports` · `Generated Images` · `Web Saves` · `Received Nearby`.
  3. `+ Upload / Import` button: Opens OS document/image picker (`POST /v1/documents/upload`).
  4. `+ Create File` button: Navigates to `S74 Make a file (PDF / Word / Excel)`.
  5. `Share Nearby` icon button (`top-right`): Navigates to `S98 Nearby share without internet` with selected documents pre-checked.
  6. Document/File row tap: Navigates to `N11 Document / file detail and preview`.

---

### `N11` — Document / File Detail and Preview *(Full Page — Active #26)*
- **Purpose:** Preview a document, generated PDF/DOCX/XLSX (`api.file(id)`), or generated image (`/v1/documents/{id}/content`), and trigger downstream study, export, or sharing workflows.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N10` (or originating screen: `S16`, `S73`, `S74`, `S75`, `S98`).
  2. **Preview Stage:** Renders inner "Editorial Paper" card for text/PDF/tables, or full-bleed dark lightbox for generated images (`width × height`, model, provider, prompt).
  3. `Download / Save to Phone` primary button: Downloads via authenticated `api.fileDownloadUrl(id)` (`/v1/files/{id}/download` or `/v1/documents/{id}/content` with bearer header) to local storage and opens OS share/save sheet.
  4. `Share Nearby (No Internet)` button: Opens `S98 Nearby share` with this file pre-selected.
  5. `Study / Teaching Actions` row (for notes/text documents):
     - `Make Flashcards or Quiz` → Opens `S68 Study helpers` / `N26 Learning material editor`.
     - `Make Worksheet / Lesson Plan` → Opens `S69 Teacher tools` / `N29`.
     - `Export as PDF / Word / Excel` → Opens `S74 Make a file` pre-linked to this `document_id`.
  6. `Delete file` destructive button: Confirms and calls `api.deleteFile(id)` (`DELETE /v1/files/{id}` or `/v1/documents/{id}`), returning to `N10`.

---

## 2. Area 4 — Approvals & Autonomy Rules

### `S19` — Approvals, Waiting (Main Tab #3) & `S21` Recent Tab *(Full Page — Active #27)*
- **Purpose:** Explicit human-in-the-loop gate (`GET /v1/approvals?status=pending` and `api.recentApprovals()`) ensuring STEER never sends, pays, publishes, deletes, or orders without the user's explicit approval.
- **Visual & Content Description (Demonstrated in Comparison Sample):**
  - Header: `Bebas Neue` kicker `NOTHING HAPPENS UNTIL YOU SAY YES`, `Space Grotesk` title `"Approvals"`.
  - **3-Segment Top Switcher:**
    - `Waiting · 3` (Active default on `S19`)
    - `Recent` (`S21` state on same route — queries `executed`, `rejected`, `failed`, `executing`, `unknown` via `api.recentApprovals()`; `mobile/src/api/client.ts:378–388`)
    - `Rules` (Navigates to or switches to `S22 Autonomy rules`).
  - **Waiting Queue Cards (`S19`):**
    - **Full Consequence & Untruncated Review Precedes Execution:** The active card in `S19` displays the complete, untruncated payload (`From`, `To`, `Subject`, full message body, or full PO/bill details) + `"Why STEER prepared this"` + explicit `"Consequence"` line before the `Approve & send` button.
    - **Card Action Bar:**
      1. `Approve & send` / `Approve` primary silver button: Calls `api.approve(id)` (`POST /v1/approvals/{approval_id}/approve`).
         - **Atomic Claim & Interrupted Recovery:** Backend atomically claims `pending → executing` before running the tool (`USER-FLOW-LOOPHOLES-2026-11-16.md:15, 59–69`). On completion, transitions to `executed` and shows a link to the real outcome (`N21 Message delivery detail` for sends, `N33` for PO, `N09` for run detail).
         - If network drops while `Approve` is in flight: Card transitions to `[EXECUTING / CHECKING STATUS]` on `S21 Recent` with `"Inspect delivery / activity"` (`→ N21` / `N09`) rather than vanishing or re-running blindly!
      2. `Edit (S20)` secondary button: Opens **`S20 Edit Approval Sheet`** loaded with the underlying draft/arguments snapshot.
      3. `✕ Reject` button (`44×44pt`, explicit text label + monochrome border): Opens quick optional note popover or calls `api.reject(id, note)` (`POST /v1/approvals/{approval_id}/reject`), moving item to `S21 Recent` as `[DECLINED]` (and letting STEER learn the preference in `S29 Memory`).
  - **Recent Tab State (`S21`):**
    - Displays deduplicated latest 50 decisions (`executed` `[DONE]`, `rejected` `[DECLINED]`, `failed` `[FAILED]`, `executing` `[IN PROGRESS]`, `unknown` `[INTERRUPTED — CHECK OUTCOME]`).
    - Tapping any row opens the actual outcome record (`N21` delivery status, `N09` run detail, or `N33` order) so the user can verify whether an interrupted action took effect before retrying.

---

### `S20` — Edit Approval Sheet *(Bottom Sheet over `S19` or `S11`)*
- **Purpose:** Edit the parameters or message draft of a pending approval item before approving it, grounded in the corrected draft/argument contract (`USER-FLOW-LOOPHOLES-2026-11-16.md:17, 119–129`).
- **Visual & Content Description:**
  - Modal sheet (`glass.sheet.fill`) over dimmed `S19`.
  - For `message_send` approvals: Loads the linked draft snapshot (`To` read-only from the draft, editable `Subject` and `Body`; `Loophole #9` fix).
  - For tool approvals (e.g., `shop_reorder` / `expense`): Renders schema-validated fields (e.g., `Quantity: 10 bags`, `Unit price: 4,600`).
  - Inline field validation slot (`ApiError.fieldErrors`) under each input.
- **Every Control, Exact Action & Destination:**
  1. `Save and approve` primary silver button:
     - Validates fields and calls `api.approve(id, note, argumentsOverride)` (`POST /v1/approvals/{approval_id}/approve`).
     - On validation/stale conflict error (`400/409/422`): Retains the user's typed text in the sheet and highlights the specific field error (`mobile/src/api/errors.ts`).
     - On success: Closes `S20`, updates `S19/S21`, and offers direct link to `N21` / `N09`.
  2. `Cancel` button / swipe-down with dirty check: Keeps approval `pending` in `S19` without sending.

---

### `S22` — Autonomy Rules *(Full Page — Active #28)*
- **Purpose:** Configure per-domain proactive autonomy levels (`GET /v1/autonomy`, `PUT /v1/autonomy`, `POST /v1/autonomy/reset`) so the user controls how much STEER does on its own overnight vs. waiting for approval.
- **Every Control, Exact Action & Destination:**
  1. `Back` button (or `Waiting` / `Recent` segmented switch): Returns to `S19 Approvals` or `S27 Me`.
  2. **Per-Area 5-Step Segmented Sliders (`Off · Suggest · Draft · Approve · Act`):**
     - Areas: `Email`, `Messages`, `Money`, `Shop`, `Calendar`, `Tasks`, `Content`, `Study`.
     - Changing any slider calls `PUT /v1/autonomy` and saves immediately with subtle haptic/toast confirmation.
  3. **Immutable Safety Lock Card (Pinned at bottom with padlock icon):**
     - *"Sending messages, paying money, publishing posts, releasing grades, and deleting records ALWAYS ask for your approval in S19, even when an area is set to Act."*
  4. `Reset to defaults` secondary button: Opens confirmation prompt and calls `POST /v1/autonomy/reset`.

---

## 3. Area 5 — General Tools, Creation, Images, Files & Web Saves

### `S63` — All Tools Hub *(Full Page — Active #29)*
- **Purpose:** Complete manual/direct feature directory (`"Use any of these yourself. No agent orchestration needed."` backed by `GET /v1/tools`, `POST /v1/tools/{name}/run`, and the 51 `/v1/...` friendly feature adapters) reachable in 1 tap from `S11 Today` and `S27 Me`.
- **Visual & Content Description:**
  - Search input `"Search tools (invoices, flashcards, loan calculator, images…)"` with instant local filtering.
  - Grouped 4-column glass icon grids with clear labels (AI-backed direct tools carry an explicit `[USES AI]` badge and check `S28`, while deterministic calculators, time tools, and public look-ups show `[NO AI KEY NEEDED]`):
    - **Everyday:** `Tasks (N04)`, `Reminders (N06)`, `Calendar (S42)`, `Habits (S44)`, `Contacts (S46)`, `Messages (S50)`, `Documents (N10)`, `Scans & Voice (S82)`.
    - **Create & Files:** `Create Image (S73)`, `Make a File PDF/Word/Excel (S74)`, `Save from Web (S75)`, `Templates & Invoice (S40)`, `Content Studio (S41)`, `Content Helpers (S70)`, `Drafts (S79)`.
    - **Money & Decisions:** `Money Overview (S32)`, `Add Expense (S33)`, `Calculators (S65)`, `Trips & Packing (S45)`.
    - **Work & Business:** `Shop POS (S23)`, `Email Inbox (S43)`, `New Message (S71)`, `Opportunities (S47)`, `Customer Care (S55)`, `Team Spaces (N23)`.
    - **Study & Teaching:** `Study Decks (S34)`, `Exam Plan (S36)`, `Student Helpers (S68)`, `Teacher Tools (S69)`, `Learning Materials (N25)`, `Live Class Quiz (S37/S38)`.
    - **Look Up & Time:** `Look-ups (S64)`, `Time Tools (S67)`, `Nearby Share (S97/S98)`.
- **Every Control, Exact Action & Destination:**
  - Every tile navigates directly to its target screen (`S` or `N` ID listed above) with `Back` returning to `S63`.
  - Bottom Ask shortcut row (`"Prefer to ask? Tell STEER anything"` + mic): Opens `S16 Chat` or `S17 Voice`.

---

### `S40` — Templates and Invoice *(Full Page — Active #30)*
- **Purpose:** Generate structured quotations, invoices, formal letters, CVs, and site reports (`GET/POST /v1/templates`, `GET/PUT /v1/templates/profile`, `POST /v1/templates/{template}/fill`, `GET /v1/templates/documents`, `GET /v1/templates/documents/{doc_id}`, `POST /v1/files/document`), preview them on an inner "Editorial Paper" card, and export or send.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools` (or originating screen).
  2. Template type selector chips (`GET /v1/templates`): `Quotation` · `Invoice` · `Letter` · `CV` · `Site Report` + `Sender Profile` (`GET/PUT /v1/templates/profile`).
  3. Form fields (`FillIn: { values, title }`): Client/Recipient (`Amara`), Line items (`Banner × 2 · 22,500 = 45,000`), Due date, Payment/Bank notes + `Fill template` (`POST /v1/templates/{template}/fill`).
  4. **Paper Preview Card:** Renders crisp black-on-paper preview (`Invoice INV-7 · Total due 45,000`).
  5. `Save / Share PDF` button: Calls `api.createDocument(...)` (`POST /v1/files/document`) → opens `N11 Document preview` or OS share sheet.
  6. `Send to Amara` primary button: Opens `S71 Message composer` with the generated document attached, which then uses `S72 Confirm before sending` → `N21 Delivery detail`.

---

### `S41` — Content Studio *(Full Page — Active #31)*
- **Purpose:** Draft social/marketing posts for LinkedIn, Instagram, X, TikTok, or WhatsApp Status (`POST /v1/content/draft`, `GET /v1/content/items`, `PATCH /v1/content/items/{item_id}`, `GET/PUT /v1/content/voice`, `GET /v1/content/limits`), attach CC-licensed Openverse photos (`POST /v1/content/find-images`), and save/publish drafts.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63` or `S79`.
  2. Platform selector chips: `LinkedIn` · `Instagram` · `X` · `TikTok` · `WhatsApp Status` (adjusts character counter via `GET /v1/content/limits`, e.g., `186 / 2200`).
  3. Brief input + `Generate variants ✦ [USES AI]` button: Calls `POST /v1/content/draft` (`DraftIn: { kind, brief, platform, variants }`; if AI key missing → prompts `S28` while preserving brief).
  4. Swipeable Draft Variant Cards: Editable text (`PATCH /v1/content/items/{item_id}`) + hashtag chips + `"My writing voice: friendly and direct"` link (`GET/PUT /v1/content/voice` or `→ S29 Memory`).
  5. `"Free photo (Openverse · CC BY)"` picker strip: Calls `POST /v1/content/find-images` and attaches attributed CC-licensed images.
  6. `Save draft` button: Saves to `GET /v1/content/items` (`→ S79 Drafts`).
  7. `Publish / Share` button:
     - Calls `POST /v1/content/publish` (with `confirm: true` after `S72` confirmation sheet) or opens OS Share Sheet. **Honest Capability Note:** STEER does not fabricate direct OAuth auto-posting to Instagram/TikTok (`SCREEN-MAP.md:162`).

---

### `S70` — Content Helpers (Repurpose, Thread, Month Plan, Free Images) *(Full Page — Active #32)*
- **Purpose:** Specialized content transformation tools on one segmented page (`POST /v1/content/repurpose`, `POST /v1/content/thread`, `POST /v1/content/plan-calendar`, `POST /v1/content/find-images`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63` or `S41`.
  2. Segmented mode switch: `Repurpose` (`/v1/content/repurpose`) · `Thread` (`/v1/content/thread`) · `Plan a Month` (`/v1/content/plan-calendar`) · `Free Images` (`/v1/content/find-images`).
  3. Source text input + Target format chips (`Instagram caption`, `X thread`, `WhatsApp status`, `30-day calendar`) + `Transform [USES AI]` primary button.
  4. Result card actions: `Copy`, `Save to Content Drafts (→ S79)`, `Save as Document (→ N11)`.

---

### `S73` — Create an Image (`FLUX` / `Recraft`) *(Full Page — Active #33)*
- **Purpose:** Direct manual UI for generating illustrations and images (`api.imageOptions()`, `api.generateImage(input)`, `api.images()`; `mobile/src/api/client.ts:447–456` and `steer/imagegen/service.py`).
- **Visual & Content Description:**
  - Header: `Back` (`→ S63`), title `"Create an Image"`, provider status pill from `GET /v1/images/options` (`FLUX · NVIDIA key active`, `Recraft · OpenRouter`, or `Setup key → S28`).
  - Prompt box (`"A labelled-style illustration of a plant cell, clean textbook look, white background"`) + practical helper caption: `"Tip: Image models can't spell reliably, so leave text labels out."`
  - Aspect ratio chips: `Square (1024×1024)` · `Portrait (768×1024)` · `Landscape (1024×768)` · `Wide (1344×768)` + optional Model selector (`Auto: FLUX → Recraft fallback`, `FLUX.1-dev`, `Recraft V3`).
- **Every Control, Exact Action & Destination:**
  1. `Create [USES AI]` primary silver button:
     - Calls `api.generateImage({ prompt, size, model, title })` (`POST /v1/images/generate` with `180,000 ms` timeout for 30-step FLUX + key failover / Recraft fallback).
     - If no valid NVIDIA or OpenRouter key exists (`imageOptions.ready === false`), shows a clear `"Add your own key"` card with provider-specific buttons `"NVIDIA guide & paste →"` (`→ S28?provider=nim`) and `"OpenRouter guide & paste →"` (`→ S28?provider=openrouter`), backed by `GET /v1/ai/key-guides?provider=<id>`, while preserving the typed prompt.
  2. **Generated Result Card:**
     - Displays the rendered PNG (`img.download` = `/v1/documents/{document_id}/content`), dimensions, model/provider badge, and `"Saved to Documents"`.
     - Buttons:
       - `Open in Documents` (`→ N11 Document detail` for `img.document_id`)
       - `Add to a File / Worksheet` (`→ S74 Make a file` with this image pre-attached)
       - `Share Nearby` (`→ S98`)
       - `Try again` (re-runs with a new seed).
  3. **Recent Images Strip (`api.images(50)`):** Horizontal thumbnails of previously generated images; tapping any thumbnail opens `N11 Document detail`.

---

### `S74` — Make a File (PDF / Word / Excel) *(Full Page — Active #34)*
- **Purpose:** Direct manual and source-driven file builder (`api.createDocument`, `api.createSpreadsheet`, `api.exportFile` in `mobile/src/api/client.ts:421–443`, `180s` timeout when illustrations are enabled).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools` or `N10 Documents`.
  2. Format selector chips: `PDF (.pdf)` · `Word (.docx)` · `Excel (.xlsx)`.
  3. `Title` field (`"Photosynthesis revision sheet"`).
  4. `"From something you have"` source selector rows (opens picker sheet for the selected source):
     - `Quiz → Exam paper` (picks from `N25/N26`)
     - `Lesson plan` (picks from `S69/N26`)
     - `Flashcards` (picks from `S34`)
     - `Gradebook (Excel)` (picks from `S83`)
     - `Money this month (Excel)` (exports from `S32`)
     - `Invoice or letter` (from `S40`)
     - `Custom sections / table` (inline section/row editor).
  5. Options toggles:
     - `Answer key on a separate page` (On/Off — for quizzes/worksheets)
     - `Add AI illustrations [USES AI]` (On/Off — calls `api.exportFile` with `illustrate: true`, `180s` timeout; degrades gracefully without failing the document if no image key is set, per `test_document_still_made_when_no_image_key`).
  6. `Make file` primary silver button: Calls `POST /v1/files/export` (or `/document` / `/spreadsheet`) and renders the completed file card (`Photosynthesis revision sheet.pdf · 2 pages`).
  7. Result card buttons: `Open / Preview` (`→ N11`), `Save to Phone / Share` (`api.fileDownloadUrl(id)`), `Send Nearby` (`→ S98`).

---

### `S75` — Save from the Web (Images, Files, Tables & CC Search) *(Full Page — Active #35)*
- **Purpose:** Extract and save permitted images, downloadable files, or HTML tables from a webpage URL (`GET /v1/search/page/images`, `GET /v1/search/page/files`, `GET /v1/search/page/tables`, `POST /v1/search/page/tables/spreadsheet`, `POST /v1/search/download`, `GET /v1/search/downloads`), or search free CC-licensed images (`GET /v1/search/images`), saving selected items into `N10 Documents` with source and license metadata.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools` or `N10`.
  2. `Paste a link` URL input + `Inspect page` button: Calls `GET /v1/search/page/images?url=...` / `/files` / `/tables` (respects `robots.txt` / site restrictions and SSRF guards).
  3. Segmented view: `Images` (`/v1/search/page/images`) · `Files (PDF/CSV/DOC)` (`/v1/search/page/files`) · `Tables` (`/v1/search/page/tables`) · `Free CC Images` (`/v1/search/images`).
  4. Selectable grid/list of discovered items (with alt text, file size, or CC license badge `CC BY 4.0`).
  5. `Save X selected` primary button: Calls `POST /v1/search/download` (`DownloadIn: { url, filename, licence, credit }`) or `POST /v1/search/page/tables/spreadsheet` (`TablesToSheetIn`), stores items in `N10 Document and file library` with source URL + license preserved, and shows `"Open in Documents →"` (`→ N10`/`N11`).

---

### `S64` — Look-Ups (Weather, Currency, Holidays, Facts) *(Full Page — Active #36)*
- **Purpose:** Fast public-data look-ups (`POST /v1/lookup/weather`, `/v1/lookup/currency`, `/v1/lookup/holidays`, `/v1/lookup/country`, `/v1/lookup/wikipedia`, `/v1/lookup/books`, `/v1/lookup/papers`, `/v1/lookup/doi`) that require **no AI key**.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools` (or `S15` / `S45`).
  2. Segmented control (reuses `S64` parent page):
     - `Weather` (`POST /v1/lookup/weather`): City input (`Lagos`) + `Check` button → 3-day forecast card.
     - `Currency` (`POST /v1/lookup/currency`): Amount + From (`USD`) / To (`NGN`) → live conversion card (`100 USD = 154,300 NGN`).
     - `Holidays` (`POST /v1/lookup/holidays`): Country (`NG`) + Year (`2026`) → public holiday list + `"Add to Calendar"` chip (`→ SH03`).
     - `Facts & Research`: Query input + sub-tabs (`Country facts → /v1/lookup/country`, `Wikipedia → /v1/lookup/wikipedia`, `Open Library Books → /v1/lookup/books`, `Crossref Research Papers → /v1/lookup/papers`, `Verify a Citation/DOI → /v1/lookup/doi`).
  3. Result actions: `Copy`, `Save to Documents (→ N11)`, or `Add to Trip (→ S45)`.

---

### `S65` — Calculators and Money Decisions & `S66` Result State *(Full Page — Active #37)*
- **Purpose:** Deterministic financial and operational calculators (`POST /v1/money/*`, `/v1/calc/*`, `/v1/decide/*`, `/v1/code/run` — zero AI key required, instant math).
- **Visual & Content Description:**
  - `S65` presents the calculator selector list/tabs:
    1. `Loan repayments` (`POST /v1/money/loan` → `S66` result frame: monthly payment in `Bebas Neue 36pt` `47,280 / MO`, total paid, total interest, amortization schedule table)
    2. `Savings goal` (`POST /v1/money/savings-goal`)
    3. `Rent or buy` (`POST /v1/money/rent-vs-buy`)
    4. `Break-even` (`POST /v1/money/break-even`)
    5. `Split a bill` (`POST /v1/calc/split-bill` → per-person shares + `"Send to Space Bills → S54"`)
    6. `Quotation pricer` (`POST /v1/calc/quotation` → materials + labor + margin + `"Turn into Invoice → S40"`)
    7. `Shift pay` (`POST /v1/calc/shift-pay`)
    8. `Compare options` (`POST /v1/decide/compare`) & `Pros and cons` (`POST /v1/decide/pros-cons`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: If viewing a calculator form/result (`S66`), collapses back to `S65` list or returns to `S63 Tools`.
  2. Form inputs + `Calculate` primary button: Calls the corresponding `/v1/money/*`, `/v1/calc/*`, or `/v1/decide/*` endpoint and renders `S66` result card on the same route.
  3. `Save to Documents` button: Saves calculation table to `N10/N11` (`POST /v1/documents`).
  4. `Share` button: Opens OS share sheet or `S39`.

---

### `S67` — Time Tools *(Full Page — Active #38)*
- **Purpose:** Deterministic time-zone converter, exam/event countdowns, working-days calculator, and backward deadline planner (`POST /v1/time/now`, `/v1/time/convert`, `/v1/time/add`, `/v1/time/difference`, `/v1/time/weekday`, `/v1/time/countdown`, `/v1/time/working-days`, `/v1/time/add-working-days`, `/v1/time/plan-backwards`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools`.
  2. **Card 1 — Convert Time Zones (`/v1/time/convert` & `/v1/time/now`):** Base time/city (`Sat 14 Nov 09:00 · Lagos`) + `+ Add city` (`Tokyo · 17:00`, `London · 08:00`).
  3. **Card 2 — Countdowns (`/v1/time/countdown`):** Displays active countdowns (`Exam · Fri 20 Nov · 5d 23h`) + `+ Add countdown`.
  4. **Card 3 — Working Days & Date Math (`/v1/time/working-days`, `/v1/time/add-working-days`, `/v1/time/difference`, `/v1/time/weekday`):** Start date + End date + `Calculate` → working days excluding weekends/public holidays.
  5. **Card 4 — Plan Back from a Deadline (`/v1/time/plan-backwards`):** Goal title (`Proposal due Fri 27 Nov`) + `Plan steps` button → generates milestone dates (`Draft by Mon 23`, `Review by Wed 25`, `Send Thu 26`) with 1-tap button `"Add milestones to Tasks"` (`→ N04`).

---

### `S68` — Study Helpers (Student) *(Full Page — Active #39)*
- **Purpose:** Student study toolkit (`POST /v1/education/essay-coach`, `/v1/education/homework-help`, `/v1/education/stem-solve`, `/v1/education/textbook-tutor`, `/v1/education/lecture-notes`, `/v1/education/past-paper`, `/v1/education/language`, `/v1/education/skill-roadmap`, `/v1/education/course-track`, `/v1/education/group-study`, `/v1/education/citations`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools` or `S34 Study`.
  2. 2-column tool tile grid: Tapping any tile opens its interactive workspace card below on `S68` (tiles that call an LLM carry an explicit `[USES AI]` badge and check `S28`).
  3. Source input: Paste text, pick a document from `N10`, or pick a voice transcript from `S82`.
  4. Focus chips (e.g., `Structure`, `Clarity`, `Evidence` for Essay Coach; `Show working` for Solver) + Primary run button (`Get feedback` / `Generate`).
  5. Result card buttons:
     - `Save as Learning Material` (`→ N26 Learning material detail/editor`)
     - `Turn into Flashcards` (`→ S34/S35`)
     - `Turn into Practice Quiz` (`→ N27`)
     - `Export PDF/Word` (`→ S74`).

---

### `S69` — Teacher Tools *(Full Page — Active #40)*
- **Purpose:** Teacher preparation and classroom management hub (`POST /v1/education/lesson-plan`, `/v1/education/worksheet`, `/v1/education/quizzes`, `/v1/education/marking-draft`, `/v1/education/gradebook`, `/v1/education/parent-message`, `/v1/education/timetable`, `/v1/education/release-grades`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S63 Tools` or `S34`.
  2. Tool tiles:
     - `Lesson plan` (`/v1/education/lesson-plan`), `Worksheet` (`/v1/education/worksheet`), `Quiz` (`/v1/education/quizzes`), `Draft marking` (`/v1/education/marking-draft`), `Message to parents` (`/v1/education/parent-message` → creates draft for `S71`), `Timetable` (`/v1/education/timetable`): Open form card on `S69`.
     - `Release marking draft to gradebook 🔒` (`/v1/education/release-grades` — `edu_grade_release`): Takes `marking_draft_id` + optional `final_score` / `final_feedback` and **approves the teacher's marking draft into the teacher's `GradebookRecord` (`S83`)** (with `confirm: true` via `S72` or `S19`). **Crucial Source Distinction:** `edu_grade_release` approves a marking draft into the teacher gradebook; it does **not** broadcast grades to students/parents or unseal timed exam shares (timed exam answer visibility on `/s/{code}` is governed separately by `window_ends_at`).
     - `Gradebook` tile: Navigates to `S83 Gradebook`.
     - `Live Class Quiz` tile: Navigates to `S37 Teacher live quiz`.
     - `Learning Materials` tile: Navigates to `N25 Learning materials`.
  3. Result actions on generated Lesson Plan / Worksheet:
     - `Preview & Edit Assignment` (`→ N29 Assignment/worksheet preview`)
     - `Save to Materials` (`→ N26`)
     - `Export Printable PDF / Word` (`→ S74`)
     - `Share with Class (Code / QR / Nearby)` (`→ S39 Share sheet` or `S98`).
