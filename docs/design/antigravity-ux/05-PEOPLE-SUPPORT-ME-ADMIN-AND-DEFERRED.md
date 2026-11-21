# STEER UX/UI Specification — Part 5: People, Nearby, Customer Care, Me/Settings, Admin & Deferred Phone Hands (`S27–S29, S31, S48–S61, S76–S77, S80–S81, S91–S98, N12–N16, N22–N24, N34–N38`)

**Author:** ANTIGRAVITY (Independent UX/UI Version)  
**Date:** 16 November 2026  
**Scope:** Full per-screen, per-control, and connection specifications for:
- **Area 9:** People, Calls, Team Spaces & Nearby (`S48–S54, S96–S98, N22–N24` — 11 full pages + 2 call states)
- **Area 10:** Customer Care & External Surfaces (`S55–S61, S91, N34–N35` — 7 mobile pages + 1 chooser sheet + 2 external surfaces)
- **Area 11:** Me, Account, Keys, Devices, Sync & Routines (`S27–S29, S31, S76–S77, S80–S81, N12–N16` — 13 full pages including `S27 Me` tab root)
- **Area 12:** Platform Admin (`S92–S95` — 3 mobile pages + 1 desktop web console)
- **Area 13:** Deferred Android Phone Hands (`N36–N38` — 3 deferred pages ON HOLD)

---

## 1. Area 9 — People, Calls, Team Spaces & Nearby

### `S48` — My `@ID` and QR *(Full Page — Active #78)*
- **Purpose:** Claim or manage the user's STEER `@handle` (`GET /v1/people/me`, `PUT /v1/people/me`, `POST /v1/people/me/rotate-connect-token`, `GET /p/{handle}`), display their connection QR code, and configure handle discoverability.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S50 Messages`, `S49 Connections`, or `S27 Me`.
  2. `@handle` & Bio card (`@dan · Print shop owner · Ikeja`): `Edit handle / bio` opens inline editor (`PUT /v1/people/me` with `ProfileIn`).
  3. Connection QR code + `steer.onrender.com/p/dan` + `Rotate connect token` (`POST /v1/people/me/rotate-connect-token`):
     - `Share link` button: Opens OS share sheet.
     - `Scan someone's code` button: Opens camera QR scanner → if online connection code, opens `S49`; if offline nearby certificate QR, opens **`S97 Nearby: pair a phone`**.
  4. `Who can find me` selector row (`everyone` · `connections-of-connections` · `nobody`): Updates discoverability (`PUT /v1/people/me`).

---

### `S49` — Connections and Requests *(Full Page — Active #79)*
- **Purpose:** Search people by `@id`, accept/decline incoming connection requests, and manage blocked/reported accounts (`GET /v1/people/search`, `GET /v1/people/connections`, `POST /v1/people/connections`, `POST /v1/people/connections/{connection_id}/{action}`, `GET/POST /v1/people/blocks`, `DELETE /v1/people/blocks/{target_id}`, `POST /v1/people/reports`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S50 Messages`.
  2. `My @ID & QR` header button: Opens **`S48 My @ID and QR`**.
  3. `Find people by @id` search input: Queries `GET /v1/people/search?q=...` + `Connect` button (`POST /v1/people/connections` with `ConnectionIn: { handle, connect_token }`).
  4. **Section `Requests · 2`:** `Accept` (`POST /v1/people/connections/{connection_id}/accept`) and `Decline` (`POST /v1/people/connections/{connection_id}/decline`) buttons on each row.
  5. **Section `Connected · 48`:**
     - `Message` icon button: Opens **`S51 Conversation`** with that person.
     - `Call` icon button: Starts **`S53 / S96 Call`** (checks local Wi-Fi nearby link or `POST /v1/people/conversations/{conversation_id}/calls`).
     - `⋯` Overflow menu: `Block` (`POST /v1/people/blocks` + `nearby.service.block(userId)` which immediately closes any active nearby link/call and persists offline block intent; `mobile/src/nearby/service.ts:184–193`), `Unblock` (`DELETE /v1/people/blocks/{target_id}`), and `Report` (`POST /v1/people/reports`).

---

### `S50` — Messages List (People & Spaces Entry) *(Full Page — Active #80)*
- **Purpose:** Unified human messaging inbox (`GET /v1/people/conversations`, `GET /v1/people/invites` + merged nearby history `nearby.history(...)` from `mobile/src/nearby/native.ts:184`), reachable in 1 tap from `S11 Today` and `S16 Chat`.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today` or `S16 Chat`.
  2. Top shortcut bar:
     - `Spaces` pill (`→ N23 Spaces list / create entry`)
     - `Connections` pill (`→ S49 Connections and requests`)
     - `Nearby (Offline)` pill (`→ S97 Nearby: pair a phone` / `S98 Share`).
  3. `+ Compose / New Group` button: Opens conversation/group creator sheet (`SH11` → `POST /v1/people/conversations`).
  4. Conversation row tap (`Study circle (6)`, `Amara`, `Musa Prints team`): Navigates to **`S51 Conversation`** (if a message request is pending, offers `Accept / Decline` via `POST /v1/people/conversations/{conversation_id}/request/{action}`).
  5. Missed-call row tap (`Kola · missed voice call`): Opens `S51` or initiates callback (`S96`).

---

### `S51` — Direct & Group Conversation with `@steer` *(Full Page — Active #81)*
- **Purpose:** Real-time and nearby-capable direct/group conversation route (`GET/POST /v1/people/conversations/{conversation_id}/messages`, `PATCH/DELETE /v1/people/messages/{message_id}`, `PUT/DELETE /v1/people/messages/{message_id}/reactions/{emoji}`, `POST /v1/people/messages/{message_id}/ask-steer`, `POST /v1/people/conversations/{conversation_id}/receipts`, `GET /v1/people/messages/{message_id}/attachments/{document_id}` + `nearby.service.send(device, 'text', { text })`) with explicit, attribution-safe `@steer` invocation (`Loophole #1` fix; `USER-FLOW-LOOPHOLES-2026-11-16.md:23–33`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S50 Messages list` (or `S54 Team space` if opened from a space).
  2. **Header Title / Avatars Tap:** Navigates to **`N22 Conversation info and member settings`**.
  3. `Voice Call` & `Video Call` header icons: Start **`S53 Call` (`S96 Outgoing call` state)** (`NearbyCalls.start(device, video)` over local Wi-Fi or `POST /v1/people/conversations/{conversation_id}/calls`).
  4. **Message Long-Press / `⋯` Action Sheet (`SH13 Message Action / Reaction / Edit / Ask STEER Sheet`):**
     - `React` (`PUT/DELETE /v1/people/messages/{message_id}/reactions/{emoji}`), `Reply` (`reply_to_id`), `Edit` (`PATCH /v1/people/messages/{message_id}` — author only, within 15-minute window), `Delete` (`DELETE /v1/people/messages/{message_id}`).
     - **`Ask @steer about this message` (`POST /v1/people/messages/{message_id}/ask-steer` — `Loophole #1` Security Fix):** Binds the selected third-party message as **escaped, untrusted quoted context** (`<quoted_context>`) with a fixed caller-attributed instruction. Shows explicit notice: *"STEER will run under your account (@dan) and post the reply to this group. Private account data always requires your review before posting."*
  5. **Inline `@steer` Reply Bubble:** Renders STEER's answer (`ChatBridge.on_mention`) + any generated image attachments (`result.images` `document_id`s up to 8; `steer/chatbridge/engine.py:105–109`) or shared quiz cards (`→ N27`).
  6. **Composer Bar:**
     - `+` Attachment button: Opens `SH14` (attach document from `N10`, image, or nearby share `S98`).
     - `@steer` quick chip: Inserts `@steer ` into composer (or calls `POST /v1/people/conversations/{conversation_id}/steer` to enable `@steer` in the group).
     - Text field + `Send` button (sends online via `POST /v1/people/conversations/{conversation_id}/messages`, or queues encrypted Ed25519/XSalsa20-Poly1305 packet via `nearby.service.send` when offline with a paired peer!).

---

### `N22` — Conversation Info and Member Settings *(Full Page — Active #82)*
- **Purpose:** Manage group/direct conversation participants, invitations, roles, mute settings, shared files, and ownership transfer (`GET /v1/people/conversations/{conversation_id}`, `POST /v1/people/conversations/{conversation_id}/invites`, `DELETE /v1/people/conversations/{conversation_id}/invites/{invitation_id}`, `PATCH/DELETE /v1/people/conversations/{conversation_id}/members/{target_id}`, `POST /v1/people/conversations/{conversation_id}/transfer-owner`, `POST /v1/people/conversations/{conversation_id}/leave`, `PUT /v1/people/conversations/{conversation_id}/mute`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S51 Conversation`.
  2. `Add / Invite members` button: Opens **`SH11 Invitation Preview / Create Sheet`** (`POST /v1/people/conversations/{conversation_id}/invites`).
  3. `Shared files & media` section: Tapping any file (`GET /v1/people/messages/{message_id}/attachments/{document_id}`) opens **`N11 Document detail`**.
  4. Member row `⋯` (for group owner/admin): Opens **`SH12 Role / Ownership Controls Sheet`** (`PATCH .../members/{target_id}` for `admin`/`member`, `POST .../transfer-owner`, `DELETE .../members/{target_id}`).
  5. `Managed Space Members` link (if conversation belongs to a `S54` Team Space): Navigates to **`N24 Space members and settings`** (`SCREEN-MAP.md:99`).
  6. `Mute notifications` switch (`PUT .../mute`) & `Leave conversation` destructive button (`POST .../leave`; if owner, requires transferring ownership first via `SH12`).

---

### `S53` — Call Route (with `S52` Incoming Call State & `S96` Outgoing Call State) *(1 Full Route + 2 States — Active #83)*
- **Purpose:** Unified voice/video call destination supporting **Offline Local Wi-Fi WebRTC Calls** (`NearbyCalls` + `nativeRtcFactory` in `mobile/src/nearby/calls.ts`) and **Server Call Signaling** (`GET /v1/people/calls/ice`, `GET/POST /v1/people/conversations/{conversation_id}/calls`, `GET /v1/people/calls/{call_id}`, `POST /v1/people/calls/{call_id}/{action}`).
- **State 1: `S52` Incoming Call Frame:**
  - Full-screen obsidian glass with caller avatar (`Amara`), transport badge (`[LOCAL WI-FI · ENCRYPTED]` or `[INTERNET CALL]`).
  - **Crucial Privacy Invariant (`mobile/src/nearby/calls.ts:27`):** A remote invite **only rings**; microphone and camera are never opened until the user explicitly taps `Accept`!
  - Controls: `Accept` (`nearbyCalls.accept()` or `POST /v1/people/calls/{call_id}/accept` → requests mic/camera permissions → transitions to `S53`), `Decline` (`nearbyCalls.hangup()` or `POST /v1/people/calls/{call_id}/decline` → returns to previous screen), `Message` (`→ S51`), `Remind me` (`→ SH02`).
- **State 2: `S96` Outgoing Call Frame (`Calling…`):**
  - Shows caller avatar, pulsing silver rings, transport chip (`[NEARBY WI-FI · NO INTERNET NEEDED]` or `[OVER THE INTERNET]`), `"Rings for 45 seconds"` (`calls.ts:47`), and controls: `Speaker`, `Mute`, `End call` (`nearbyCalls.hangup()` / `POST /v1/people/calls/{call_id}/end`).
- **State 3: `S53` Connected In-Call Frame:**
  - Remote video/audio stage, self-view PIP (`top-right`), call timer (`04:12`), and bottom glass dock: `Mute`, `Camera On/Off`, `Speaker`, `Ask STEER` (captures action items into `N04`/`N11`), and `End Call` (`nearbyCalls.hangup()` / `POST /v1/people/calls/{call_id}/end`).
- **Honest Source-Backed Limit:** Local Wi-Fi WebRTC media (`react-native-webrtc` with host/mDNS `.local` ICE candidates only) is implemented in `mobile/src/nearby/calls.ts` (requires native dev build, not Expo Go). Internet call signaling exists on the server, while full internet TURN/media relay and background push wake for incoming calls remain explicit integration boundaries (`SCREEN-MAP.md:152`).

---

### `N23` — Spaces List and Create Entry *(Full Page — Active #84)*
- **Purpose:** Browse all Team / Family Spaces (`GET /v1/spaces`), accept space invitations (`POST /v1/spaces/invites/accept`), or create a new Space (`POST /v1/spaces`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S50 Messages`, `S27 Me`, or `S63 Tools`.
  2. `+ Create Space` primary button: Opens **`SH11 Invitation / Space Create Sheet`** (`POST /v1/spaces` with `NewSpace: { name, include_steer }`).
  3. Pending Space Invitation card: Opens `SH11` preview (`Accept` calls `POST /v1/spaces/invites/accept { token }` — opening a link never auto-joins without confirmation; `SCREEN-MAP.md:144`).
  4. Space row tap (`Musa Prints team · 4 members · Owner`): Navigates to **`S54 Team space`**.

---

### `S54` — Team Space *(Full Page — Active #85)*
- **Purpose:** Shared workspace (`GET /v1/spaces/{space_id}`, `GET/POST /v1/spaces/{space_id}/items`, `PUT/DELETE /v1/spaces/{space_id}/items/{item_id}`) combining group chat, assigned team tasks, shared checklists, and split bills with role-based permissions (`Owner`, `Admin`, `Member`, `Viewer`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N23 Spaces list`.
  2. `Members & Settings` header button (`4 members · ⚙`): Navigates to **`N24 Space members and settings`**.
  3. **Segmented Workspace Tabs (reuses `S54` parent route, backed by `/v1/spaces/{space_id}/items`):**
     - `Chat`: Opens/embeds the space's managed **`S51 Conversation`**.
     - `Tasks`: Shared task rows with assignee avatars (`Deliver Amara's banners · Tunde · Today`); `+ Add task` calls `POST /v1/spaces/{space_id}/items` (disabled with clear badge if user role is `Viewer`).
     - `Lists`: Shared checklists (`Shared grocery / supply list`).
     - `Bills Split`: Shared expenses (`Internet 12,000 · 3 people · Kemi owes 4,000`) + `+ Split bill` (`POST /v1/spaces/{space_id}/items` / `S65`).
  4. **Conflict / Stale Edit Handling:** Online shared-space items check version on write (`PUT /v1/spaces/{space_id}/items/{item_id}`); if another member edited the same space item concurrently, opens **`SH20 Conflict Comparison Sheet`** (`Flow 20b`).

---

### `N24` — Space Members and Settings *(Full Page — Active #86)*
- **Purpose:** Manage Space roster, invitations, member roles (`Owner / Admin / Member / Viewer`), ownership transfer, and leaving a Space (`GET /v1/spaces/{space_id}`, `POST /v1/spaces/{space_id}/invites`, `PATCH /v1/spaces/{space_id}/members/{target_id}`, `DELETE /v1/spaces/{space_id}/members/{target_id}`, `POST /v1/spaces/{space_id}/transfer-owner`, `POST /v1/spaces/{space_id}/leave`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S54 Team space`.
  2. `Invite member` button (Owner/Admin): Opens **`SH11 Invitation Create Sheet`** (`POST /v1/spaces/{space_id}/invites` with `Invite: { handle, role, max_uses, days }`).
  3. Member row tap (Owner/Admin): Opens **`SH12 Role / Ownership Controls Sheet`** (`PATCH .../members/{target_id}`, `POST .../transfer-owner`, `DELETE .../members/{target_id}`).
  4. `Open Space Chat` button: Navigates to `S51 Conversation`.
  5. `Leave Space` destructive button: Confirms via sheet (`POST /v1/spaces/{space_id}/leave`; `Owner` must transfer ownership first via `POST .../transfer-owner`).

---

### `S97` — Nearby: Pair a Phone *(Full Page — Active #87)*
- **Purpose:** Offline-capable peer-to-peer cryptographic device pairing (`prepareNearby`, `nearby.pairingQr`, `nearby.inspectPairing`, `nearby.service.pair`, `nearby.start` in `mobile/src/nearby/native.ts` & `service.ts`).
- **Visual & Content Description:**
  - Header: `Back` (`→ S50`, `N10`, or `S63`), title `"Nearby"`, radio status card (`Wi-Fi mDNS + Bluetooth BLE · Foreground only`).
  - **Activation & Enrollment Gate:** Checks `api.requireActivated()`. If this phone has never enrolled its nearby Ed25519/X25519 identity online (`POST /v1/people/nearby/devices` bound to `install_id`), prompts `"Connect to the internet once to enroll your nearby identity (valid 90 days offline under active lease)"`.
  - **Segmented Pairing Flow:** `Show My Code` (renders `nearby.pairingQr` signed 90-day certificate QR + `@dan`) | `Scan a Code` (scans peer QR → runs `nearby.inspectPairing(qr)`).
  - **12-Hex-Character Sas Verification Card (`JetBrains Mono 22pt`):**
    - Displays `4F7A 91C2 0BDE` (`pairingCode(identity, peer)`).
    - Buttons: `Codes match — Pair device` (calls `nearby.service.pair(certificate, confirmedCode)` and starts/resumes discovery) and `They don't match — Cancel`. **Why:** Untrusted mDNS/BLE discovery never pairs a device automatically (`mobile/src/nearby/service.ts:13`).
- **Every Control, Exact Action & Destination:**
  1. `Start / Stop Nearby Discovery` toggle button: Calls `nearby.start({ wifi: true, bluetooth: true })` or `nearby.stop()`.
  2. **Section `Nearby & Paired Devices`:**
     - Paired peer row (`Amara (@amara) · Wi-Fi · Paired`): Buttons `Message (→ S51)`, `Call (→ S96/S53)`, `Share Items (→ S98)`, `Unpair` (`nearby.service.unpair(device)`).
  3. `Sync nearby history to server` button (when online): Calls `nearby.sync()` (`/v1/people/nearby/reconcile` + `/v1/share/import`).
  4. `Reset nearby identity` link (for revoked/rotated authority recovery; `native.ts:191`): Calls `resetNearbyIdentity(api)` after explicit confirmation.

---

### `S98` — Nearby: Share Without Internet *(Full Page — Active #88)*
- **Purpose:** Send and receive chunked, SHA-256-verified files (`up to 25 MiB/file, 16 files, 100 MiB/share`) and typed snapshots (decks, quizzes, notes, tasks, contacts, invoices, products) to a paired nearby phone (`nearby.shares.send`, `nearby.shares.copies`, `nearby.shares.remove`; `docs/NEARBY.md:65–74`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S97`, `N10`, `N26`, or `S51`.
  2. `Recipient` selector pill (`Amara · Nearby Wi-Fi` or `BLE ≤ 16 KiB`): If peer is not paired yet, routes to **`S97 Pair a phone`** first and returns to `S98`.
  3. **Selectable Item Checklist:** Pick from `Documents & Files (N10)`, `Flashcards & Quizzes (N25)`, `Tasks & Lists (N04)`, `Shop Catalogue / Invoices (S40/S89)`.
     - If total size `> 16 KiB` and only Bluetooth (`ble`) is connected, shows honest notice `"Switch both phones to the same Wi-Fi / hotspot for transfers over 16 KB"` (`service.ts:147, 204`).
  4. `Send X items` primary silver button: Calls `nearby.shares.send(peerDeviceId, title, items, files)`.
  5. **Active & Completed Transfers Card:**
     - Shows chunk progress (`Sending… 64% · Resumes missing chunks if connection drops`).
     - **Received Copies Section (`nearby.shares.copies()`):** Tapping a received file/material opens **`N11 Document detail`** or **`N26 Learning material`** immediately as a **receiver-owned local copy** (never executes instructions or alters another user's records; `docs/NEARBY.md:15`).
     - `Free local staging storage` button: Calls `nearby.shares.remove(id)` (`256 MiB` retained file cap).

---

## 2. Area 10 — Customer Care & External Surfaces

### `S91` — Customer Care: Choose a Business *(Bottom Sheet over `S55` or `S27`)*
- **Purpose:** Switch between support workspaces the user owns or staffs (`GET /v1/support/workspaces`), or start setting up a new business workspace (`POST /v1/support/workspaces` → `S58`).
- **Controls:** Workspace rows (`Musa Prints · Owner · 2 waiting`, `Musa Prints Abuja · Agent · 0 waiting`) → loads `S55`; `+ Set up another business` → opens `S58` in create mode (`POST /v1/support/workspaces`).

---

### `S55` — Customer Care Inbox (Business) *(Full Page — Active #89)*
- **Purpose:** Multi-channel business support queue (`GET /v1/support/workspaces/{ws_id}/tickets`, `GET /v1/support/workspaces/{ws_id}/escalations`) for Website Chat, WhatsApp Business, and Business Telegram.
- **Role Verification (`SCREEN-MAP.md:154`):** Checks user's staff role (`Owner`, `Admin`, `Agent`, `Viewer` from `GET /v1/support/workspaces/{ws_id}/members`) on load.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` or `S63 Tools`.
  2. Business switcher chip (`Musa Prints ▾`): Opens **`S91 Business chooser sheet`**.
  3. Header action icons: `Knowledge Base (→ S57)`, `Insights (→ S59)`, `Setup & Staff (⚙ → S58)`.
  4. Filter chips: `Waiting for a person (2)` · `AI handling (5)` · `Waiting for customer` · `Solved`.
  5. Ticket row tap (`Ada · Website · 'I want a refund for the blurry print' · [NEEDS YOU]`): Navigates to **`S56 Support conversation (ticket)`**.

---

### `S56` — Support Conversation (Ticket Detail) *(Full Page — Active #90)*
- **Purpose:** Inspect customer conversation history, AI handover reason, staff-only internal notes, and reply as staff or hand back to AI (`GET /v1/support/workspaces/{ws_id}/tickets/{ticket_id}`, `POST /v1/support/workspaces/{ws_id}/tickets/{ticket_id}/reply`, `PATCH /v1/support/workspaces/{ws_id}/tickets/{ticket_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S55 Customer care inbox`.
  2. **Mode Switch in Composer (`Customer Reply` vs `🔒 Internal Team Note`):**
     - **Safety Invariant (`SCREEN-MAP.md:141`):** When `Internal Team Note` (`internal: true`) is active, the composer box gets a distinct etched border and label `"Only your team sees this — never sent to the customer"`.
     - If staff role is `Viewer`, composer is disabled with badge `[VIEWER ROLE — READ ONLY]`.
  3. `Send reply` / `Save internal note` button: Calls `POST /v1/support/workspaces/{ws_id}/tickets/{ticket_id}/reply` (`ReplyIn: { body, internal }`).
  4. `Suggest reply as FAQ` chip: Sends answer to **`S57 Knowledge base`** (`POST /v1/support/workspaces/{ws_id}/knowledge`).
  5. `Resolve ticket` & `Hand back to AI` buttons: Update ticket state (`PATCH /v1/support/workspaces/{ws_id}/tickets/{ticket_id}`).

---

### `S57` — Knowledge Base (Customer Care) *(Full Page — Active #91)*
- **Purpose:** Manage the strict grounding facts (`FAQ`, `Policies`, `Products`, `Documents`) that the business AI is allowed to use when answering customers (`GET/POST /v1/support/workspaces/{ws_id}/knowledge`, `PATCH /v1/support/workspaces/{ws_id}/knowledge/{item_id}`, `GET /v1/support/workspaces/{ws_id}/knowledge/search`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S55` or `S58`.
  2. Category tabs: `FAQ` · `Policies` · `Products` · `Documents`.
  3. **Suggested FAQ Card (from owner's WhatsApp/ticket replies):** `Add to knowledge` (`POST /v1/support/workspaces/{ws_id}/knowledge`) and `Ignore` buttons.
  4. `+ Add knowledge` button (Owner/Admin/Agent): Opens knowledge editor (`KnowledgeIn: { title, content, kind, tags }`).
  5. `"Test a customer question"` sandbox box (`"Do you deliver to Kano?"` + `Test`): Calls `GET /v1/support/workspaces/{ws_id}/knowledge/search?q=...` and shows exact knowledge entry matched without creating a ticket.

---

### `S58` — Customer Care Setup and Escalation *(Full Page — Active #92)*
- **Purpose:** Configure workspace profile, opening hours, handover trigger topics (`refund`, `complaint`, `legal`, `asks for a person`), and navigate to dedicated Staff (`N34`) and Channel (`N35`) configuration pages (`GET/POST /v1/support/workspaces`, `GET/PATCH /v1/support/workspaces/{ws_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S55 Customer care inbox`.
  2. `Business profile & opening hours` card (`WorkspaceIn`): Edit `name`, `greeting`, `tone`, `language`, `timezone`, `hours`, `ai_enabled`, `sensitive_topics`, `handoff_message`, `closed_message`, `allowed_origins` + `Save` (`PATCH /v1/support/workspaces/{ws_id}`; Owner/Admin only).
  3. `Channels & Owner Escalation` card: Summarizes status of Website widget, WhatsApp Business, Business Telegram, and Owner Escalation → tapping `Configure channels & escalation →` navigates to **`N35 Business channel and escalation setup`**.
  4. `Always hand over when` (`sensitive_topics`) chips: Add/remove escalation keywords.
  5. `Staff & Roles` card (`Dan (Owner)`, `Kemi (Agent)`, `Tunde (Viewer)`): Tapping `Manage staff →` navigates to **`N34 Business staff management`**.

---

### `N34` — Business Staff Management *(Full Page — Active #93)*
- **Purpose:** List, add/update (by existing STEER `member_id`), change role (`Admin`, `Agent`, `Viewer`), or remove support staff (`GET /v1/support/workspaces/{ws_id}/members`, `PUT /v1/support/workspaces/{ws_id}/members/{member_id}`, `DELETE /v1/support/workspaces/{ws_id}/members/{member_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S58 Customer care setup`.
  2. `+ Add staff member` button (Owner/Admin only): Resolves existing STEER account (`GET /v1/people/search`) + role selector (`admin / agent / viewer`) + `Save` (`PUT /v1/support/workspaces/{ws_id}/members/{member_id}` with `MemberIn: { role }`; **Honest boundary:** adds existing STEER accounts directly; does not pretend to send unimplemented external staff-invite emails; `SCREEN-MAP.md:111`).
  3. Staff row `Role / Remove` controls: Opens **`SH12 Role Controls Sheet`** (`PUT .../members/{member_id}` or `DELETE .../members/{member_id}`).

---

### `N35` — Business Channel and Escalation Setup *(Full Page — Active #94)*
- **Purpose:** Configure and verify Website Chat widget code, WhatsApp Business Cloud API credentials, Business Telegram bot token, and Owner Escalation delivery status (`GET /v1/support/workspaces/{workspace_id}/channels`, `PUT /v1/support/workspaces/{workspace_id}/channels/whatsapp`, `PUT /v1/support/workspaces/{workspace_id}/channels/telegram`, `DELETE /v1/support/workspaces/{workspace_id}/channels/{channel}`, `GET /v1/support/workspaces/{workspace_id}/channels/delivery/status`; `docs/SUPPORT-CHANNELS.md`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S58 Customer care setup`.
  2. **Website Chat Widget Card (`public_key` from workspace):** Enable toggle + `Copy embed snippet` button + preview link (`S60`).
  3. **WhatsApp Business Card (`WhatsAppIn`):** `phone_number_id`, `access_token`, `app_secret`, `verify_token`, `api_version`, `owner_template`, `template_language` inputs + `Save & Verify` (`PUT .../channels/whatsapp`) + `Disconnect` (`DELETE .../channels/whatsapp`).
  4. **Business Telegram Bot Card (`TelegramIn`):** `bot_token`, `webhook_secret` inputs + `Save & Connect Webhook` (`PUT .../channels/telegram`) + `Disconnect` (`DELETE .../channels/telegram`).
  5. **Owner Escalation & Delivery Status Card (`GET .../channels/delivery/status`):** Inspects real webhook/escalation delivery status and escalation settings (`GET /v1/support/workspaces/{ws_id}/escalations`).

---

### `S59` — Customer Care Insights *(Full Page — Active #95)*
- **Purpose:** Support metrics (`GET /v1/support/workspaces/{ws_id}/analytics`): AI resolution rate (`71%`), median first reply (`4s`), customer rating (`4.6 ★`), handover reasons breakdown, and top cited knowledge entries.
- **Controls:** `Back` (`→ S55`), range chips (`7 days · 30 days · 90 days`), tap handover reason (`Refund · 8`) to view filtered tickets in `S55`, tap top answer to view in `S57`.

---

### `S60` & `S61` — External Support Surfaces *(Not Counted in the 111 Mobile App Routes)*
- **`S60` Customer Web Chat (Owned Web Widget Surface — `/pub/support/{public_key}`):** Hosted browser widget (`GET /pub/support/{public_key}`, `POST /pub/support/{public_key}/start`, `GET/POST /pub/support/{public_key}/messages`, `POST /pub/support/{public_key}/rating`) where customers chat with the business's support assistant, tap quick replies (`Get a quote`, `Opening hours`, `Talk to a person`), and rate the conversation.
- **`S61` WhatsApp Escalation on Owner's Phone (External Messaging View — `/hooks/support/{connection_id}`):** Shows how the owner receives `[#K7M4] Ada (website chat)` escalation messages in their messaging app and replies (`"Tell her sorry, we'll reprint free..."`, `"done"`, or `"ai"`).

---

## 3. Area 11 — Me, Account, Keys, Devices, Sync & Routines

### `S27` — Me / Settings (Main Tab #5) *(Full Page — Active #96)*
- **Purpose:** Personal profile, AI keys, memory, connected integrations, offline sync/conflict center, device security, routines, and (for platform admins only) the Admin console entry.
- **Every Control, Exact Action & Destination:**
  1. **Profile Header Card (`Dan Musa · @dan · Musa Prints`):**
     - `Edit profile` button → **`N12 Edit profile and preferences`**
     - `My @ID & QR` icon button → **`S48 My @ID and QR`**.
  2. **Top Quick-Access Strip:**
     - `All Tools` tile → **`S63 All tools`**
     - `Offline Sync & Conflicts` tile (with pending/conflict badge) → **`N16 Offline sync and conflict recovery`**
     - `Connected Services` tile → **`N14 Connected services hub`**.
  3. **Section `STEER`:**
     - `What STEER knows (Memory)` → **`S29`**
     - `While you slept (Activity)` → **`S30`**
     - `Autonomy rules` → **`S22`**
     - `Quiet hours and notifications` → **`S31`**
     - `Routines and scheduled jobs` → **`S80`**
     - `Overnight work settings` → **`S81`**.
  4. **Section `AI & Search Keys`:**
     - `My AI keys` (`Gemini · Active`) → **`S28`**
     - `Web search key (Tavily)` → **`S76`**.
  5. **Section `Business & Spaces`:**
     - `Customer care` (`2 waiting`) → **`S91` / `S55`**
     - `Team spaces` → **`N23`**.
  6. **Section `Security, Phones & Server`:**
     - `My phones (signed-in devices)` → **`S77`**
     - `Security, password & API device keys` → **`N13`**
     - `Email verification` → **`N03`**
     - `Server settings` (`https://steer.onrender.com`) → **`S4`**
     - `Admin Console` (rendered **only** when `GET /v1/admin/me` confirms platform admin role) → **`S92 Admin overview`**
     - `Sign out` destructive row: Opens confirmation sheet; calls `api.logout()` (clears local vault/activation immediately and best-effort revokes refresh token online; `mobile/src/api/client.ts:253–269`) → **`S2 Sign in`**.

---

### `N12` — Edit Profile and Preferences *(Full Page — Active #97)*
- **Purpose:** Edit display name, locale (`en`), timezone (`Africa/Lagos`), theme preference (`Obsidian Dark` / `Editorial Paper Light`), natural voice TTS preference (`AIPreferences.natural_voice`), or restart onboarding (`GET/PATCH /v1/auth/me`, `GET/PUT /v1/ai/preferences`, `POST /v1/onboarding/restart`).
- **Every Control, Exact Action & Destination:**
  1. `Back` / `Cancel` button: Returns to `S27 Me` (prompts if unsaved changes).
  2. Fields: `Display name`, `Locale`, `Time zone` (`ProfilePatch` on `PATCH /v1/auth/me`), `Theme` selector, `Natural voice replies` switch (`api.updateAIPreferences({ natural_voice })` → `PUT /v1/ai/preferences`).
  3. `Save changes` primary button: Calls `PATCH /v1/auth/me` and `PUT /v1/ai/preferences`, then returns to `S27 Me`.
  4. `Email verification status` row: Opens **`N03`**.
  5. `Restart onboarding wizard` secondary button: Calls `POST /v1/onboarding/restart` and opens **`S5 Onboarding wizard`**.

---

### `S28` — My AI Keys *(Full Page — Active #98)*
- **Purpose:** Add, test, prioritize, enable/disable, or remove personal BYOK AI provider keys across all 10 supported providers (`nim`, `openrouter`, `groq`, `gemini`, `mistral`, `openai`, `deepseek`, `xai`, `ollama`, `custom`; `GET /v1/providers/keys`, `POST /v1/providers/keys`, `PATCH /v1/providers/keys/{key_id}`, `DELETE /v1/providers/keys/{key_id}`, `POST /v1/providers/keys/{key_id}/test`, `GET /v1/ai/key-guides`, `GET /v1/ai/key-guides?provider=<id>`, `GET /v1/ai/models`). Supports `?provider=<id>` deep-links from any `"add your own key"` prompt so users land directly on that provider's paste field and inline guide.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` **or returns directly to the originating feature screen (`S16`, `S13`, `S41`, `S73`, `S82`) with the user's draft/prompt preserved** (`SCREEN-MAP.md:60, 143`).
  2. **Recommended Start Banner (`GET /v1/ai/key-guides`):** Renders the server `rule` and `start_with` pills (`NVIDIA`, `OpenRouter`, `Groq` for AI/images/voice) so first-time users know which free-to-start keys to add first.
  3. Saved Key Cards (`Gemini · ••••7Q2c · [✓ ACTIVE]` from `GET /v1/providers/keys`):
     - `Test` button: Calls `POST /v1/providers/keys/{key_id}/test` (`TestProviderKey: { route: 'fast' | 'smart' }`) and shows latency toast (`"Gemini test passed · 412 ms"`).
     - `Enable / Priority` controls: Calls `PATCH /v1/providers/keys/{key_id}` (`UpdateProviderKey`).
     - `Remove` button: Confirms and calls `DELETE /v1/providers/keys/{key_id}`.
  4. `+ Add key` primary silver button (or automatic open when routed with `?provider=<id>`): Opens **`SH08 AI-Key / Model Editor Sheet`** (`POST /v1/providers/keys` with `AddProviderKey`) with the selected provider's guide (`GET /v1/ai/key-guides?provider=<id>`) displayed **inline directly next to the key paste field** (`needed_for`, `cost`, tappable `url`, `key_starts_with` prefix hint, `where`, numbered `steps[]`, plus `ollama` dev-mode-only / local-network rules and `custom` public HTTPS + owner-allowlist rules; `GET /v1/ai/models` populates model choices).
  5. **Honest Subscription Disclosure Card:** Explicitly states that consumer chat subscriptions (`ChatGPT Plus, Claude Pro, Gemini Advanced, SuperGrok`) do not provide API keys and cannot be logged into; lists free-tier API key options (`NVIDIA, OpenRouter, Groq, Gemini`).

---

### `S29` — What STEER Knows (Memory) *(Full Page — Active #99)*
- **Purpose:** Inspect, search, pin, edit, or delete facts and learned preferences STEER remembers about the user (`GET /v1/memory`, `POST /v1/memory`, `GET /v1/memory/recall`, `GET/PATCH/DELETE /v1/memory/{memory_id}`, `DELETE /v1/memory`, plus `memories` sync table).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` or `S10`.
  2. Search bar (`GET /v1/memory/recall?q=...`) + Category chips: `All` · `About you` · `Routines` · `Goals` · `People` · `Preferences` · `Learned from rejections`.
  3. Memory row `⋯` / tap: Opens **`SH09 Memory Editor Sheet`** (`PATCH /v1/memory/{memory_id}` for `Pin/Unpin` or `content/category/tags`, or `DELETE /v1/memory/{memory_id}`).
  4. `+ Add memory` button: Opens `SH09` (`POST /v1/memory`).
  5. `Forget everything` destructive button: Opens high-friction confirmation sheet requiring explicit confirm; calls `DELETE /v1/memory`.

---

### `S31` — Quiet Hours and Notifications *(Full Page — Active #100)*
- **Purpose:** Configure quiet hours window (`22:00 – 06:00`), digest grouping, and delivery preferences (`GET /v1/notifications/prefs`, `PUT /v1/notifications/prefs`, `POST /v1/notifications/flush`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` or `S14 Notifications inbox`.
  2. `Quiet hours` switch (`quiet_enabled`) + `From 22:00` (`quiet_start_hour`) / `To 06:00` (`quiet_end_hour`) + `Time zone` (`timezone`) + `Group non-urgent into morning digest` switch (`digest_non_urgent`) → saves via `PUT /v1/notifications/prefs`.
  3. `Flush held notifications now` button: Calls `POST /v1/notifications/flush`.
  4. Delivery channel links: `Phone notifications`, `Telegram` (`→ N15 Personal Telegram linking`), `Email` (`→ N14`).

---

### `S76` — Web Search Key (Tavily) with Guide *(Full Page — Active #101)*
- **Purpose:** Inspect web-search status (`api.searchKeyStatus()` → `GET /v1/search/keys`), read the inline Tavily guide right beside the paste field (`GET /v1/ai/key-guides?provider=tavily`, with `api.searchKeyGuide()` → `GET /v1/search/keys/guide` compatibility), and save/test/toggle/remove the user's personal `tvly-...` key (`PUT /v1/search/keys/tavily`, `POST /v1/search/keys/tavily/test`, `PATCH /v1/search/keys/tavily`, `DELETE /v1/search/keys/tavily`; `mobile/src/api/client.ts:482–496`). Also handles `?provider=tavily` links from any `"add your own key"` web-search prompt.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` or originating search tool.
  2. Status Card: Shows `[USING: FREE PUBLIC SEARCH]` or `[✓ USING: YOUR TAVILY KEY · tvly-…1234 · WORKING]`.
  3. `Paste your key` input (`key_starts_with: "tvly-"`) + `Save and test` primary button: Calls `api.saveSearchKey(apiKey, label, true)` (`PUT /v1/search/keys/tavily`, `60s` timeout).
  4. **Inline Guide Card (`GET /v1/ai/key-guides?provider=tavily`, directly next to the paste field):** Displays `needed_for`, `cost` (`"free 1,000 searches a month"`), `key_starts_with` (`tvly-`), `"Open app.tavily.com"` external link button (`guide.url`), and numbered `steps[]`.
  5. `Use my key` toggle (`PATCH /v1/search/keys/tavily { enabled }`), `Test key` (`POST /v1/search/keys/tavily/test`), & `Remove key` (`DELETE /v1/search/keys/tavily`) buttons when a key is saved.

---

### `S77` — My Phones (Signed-In Devices) *(Full Page — Active #102)*
- **Purpose:** View all phones/tablets registered to this account (`api.devices()` → `GET /v1/devices`) and sign out any lost or old phone immediately (`api.signOutDevice(id)` → `DELETE /v1/devices/{device_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` or `N13`.
  2. Device rows (`Tecno Spark 20 · Android 14 · STEER 1.0.1 · [THIS PHONE — ACTIVE NOW]`; `iPhone 12 · iOS 18 · Last used 3 days ago`):
     - `Sign out` destructive button on any device row: Opens confirmation sheet; calls `api.signOutDevice(id)` (`DELETE /v1/devices/{device_id}`).
     - **Immediate Session & Nearby Revocation (`Loophole #11` fix; `docs/ADMIN-AND-UPDATES.md:17`):** Revokes all sign-in sessions ever used on that phone **plus** its installation-bound nearby cryptographic keys (`NearbyDevice`)! If the user signs out the current phone, `featureAccess.signedOut(id)` invalidates local activation immediately (`mobile/src/device/activation.ts:48`).
     - **Honest Offline Peer Disclosure:** Caption explains `"Signing a phone out blocks its server access and revokes its nearby identity immediately on the server; completely offline peer phones learn the revocation when they next reconnect."`

---

### `N13` — Security and API Device Keys *(Full Page — Active #103)*
- **Purpose:** Manage password recovery/change (`N01/N02`), email verification link (`N03`), and programmatic/device API keys (`GET /v1/auth/api-keys`, `POST /v1/auth/api-keys`, `DELETE /v1/auth/api-keys/{key_id}`), kept distinct from `S77 My phones` (`SCREEN-MAP.md:90`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me`.
  2. `Email verification` row: Shows `[VERIFIED]` / `[UNVERIFIED]` (`GET /v1/auth/email/status`) and opens **`N03 Email verification status`**.
  3. `Reset / Change password` button: Routes to `N01/N02` (revokes all refresh families, API keys, and device sessions on reset).
  4. **API / Device Keys Section (`GET /v1/auth/api-keys`):** Lists active programmatic keys (`prefix`, `name`, `created_at`, `expires_at`).
     - `+ Create API Key` button: Opens **`SH10 API-Key Creation Sheet`** (`POST /v1/auth/api-keys` with `ApiKeyRequest: { name, expires_in_days }` — displays the generated secret **once** in `JetBrains Mono` with `Copy` button; never shown again after closing).
     - `Revoke` button on key row: Confirms and calls `DELETE /v1/auth/api-keys/{key_id}`.
  5. `Manage signed-in phones` link: Navigates to **`S77 My phones`**.

---

### `N14` — Connected Services Hub *(Full Page — Active #104)*
- **Purpose:** Honest, single-screen status and setup hub for all real external integrations (`Email Inbox IMAP`, `Email Sender SMTP`, `Forward-to-STEER`, `Personal Telegram`, `Business Channels`, `Calendar`). Never pretends unimplemented connectors exist (`SCREEN-MAP.md:91, 162`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me` or the originating screen that needed the integration.
  2. Integration Cards (each with live status pill `[✓ CONNECTED]`, `[NOT CONFIGURED]`, or `[! ERROR]`):
     - `Email Inbox (IMAP)` (`GET /v1/email/accounts`) → **`N18 Inbox account setup`**
     - `Email Sending (SMTP)` (`GET /v1/outbound/smtp`) → **`N19 Email sending setup`**
     - `Forward-to-STEER Email Address` (`GET /v1/inbound/address`) → **`N20 Forward-to-STEER controls & history`**
     - `Personal Telegram Bot Link` (`GET /v1/telegram/status`) → **`N15 Personal Telegram linking`**
     - `Calendar Accounts` (`GET /v1/calendar/accounts`) → Opens **`SH03 Calendar Setup Sheet`**
     - `Business Support Channels (WhatsApp Business / Telegram / Web Chat)` → **`N35 Business channel setup`**.

---

### `N15` — Personal Telegram Linking *(Full Page — Active #105)*
- **Purpose:** Link, test, or unlink the user's personal Telegram chat (`GET /v1/telegram/status`, `POST /v1/telegram/link`, `DELETE /v1/telegram/link/{chat_id}`, `POST /v1/telegram/send`; `Flow 22d`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N14 Connected services` or `S31`.
  2. `Start linking / Generate code` button: Calls `POST /v1/telegram/link` (`TelegramLinkIn`) and displays the instructions/code in `JetBrains Mono` with `Copy`.
  3. `Open Telegram` button: Opens external Telegram bot link if installed.
  4. `Refresh status` primary button: Calls `GET /v1/telegram/status` and updates card to `[✓ LINKED · @dan_tg]`.
  5. `Send test message` secondary button: Calls `POST /v1/telegram/send` (`TelegramSendIn: { text, chat_id }`).
  6. `Unlink Telegram` destructive button: Confirms and calls `DELETE /v1/telegram/link/{chat_id}`.

---

### `N16` — Offline Sync and Conflict Recovery *(Full Page — Active #106)*
- **Purpose:** Inspect the local SQLite outbox (`runtime.pendingCount()`), device activation lease window (`activation.state`, `lease_until`, `max_offline_days`), and resolve archived sync conflicts (`runtime.syncConflicts()`, `runtime.restoreConflictAsCopy(id, reviewedPayload)`, `runtime.discardConflict(id)` in `mobile/src/runtime.ts:181–201` & `mobile/src/offline/store.ts:248–283`).
- **Visual & Content Description:**
  - **Card 1 — Activation Lease & Server Connection:** Shows `Server: https://steer.onrender.com` (`Change → S4`), `Sync state: Idle / Syncing / Offline / Error`, and `Offline lease valid until: 21 Nov 2026 (7-day allowance)` + `Check in / Sync now` button (`runtime.checkIn()` / `runtime.refresh()`).
  - **Card 2 — Pending Outbox Queue (`sync_outbox`):** Lists queued offline writes (`tasks`, `lists`, `habits`, `expenses`, etc.) waiting for connectivity (`GET /v1/sync/pull`, `POST /v1/sync/push`).
  - **Card 3 — Sync Conflicts Archive (`sync_conflicts` — `Loophole #5` Fix):**
    - Explains: *"When another device updated or deleted an item while you edited it offline, the server kept the latest remote version and safely archived your offline edit here."*
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me`, `S11 Today`, or `N04 Tasks`.
  2. `Sync & Check In Now` primary button: Calls `runtime.checkIn()` and `runtime.refresh()`.
  3. **Conflict Row Tap:** Opens **`SH20 Conflict Comparison & Recovery Sheet`** showing side-by-side `Your Offline Edit (local_write)` vs `Current Server Record (server_payload / server_deleted)`:
     - `Save my offline version as a new copy` primary button: Calls `runtime.restoreConflictAsCopy(id, reviewedPayload)` (atomically creates a new record with a fresh `rowId`, removes the conflict archive, and **never resurrects a server-deleted row or overwrites the server record**; `store.ts:261–283`). If the recovered item is a task, offers `"Open recovered task → N05"`.
     - `Discard my offline edit` destructive button: Confirms and calls `runtime.discardConflict(id)`.

---

### `S80` — Routines and Scheduled Jobs *(Full Page — Active #107)*
- **Purpose:** Manage recurring cron schedules and background jobs (`GET /v1/scheduler/kinds`, `GET /v1/scheduler/schedules`, `POST /v1/scheduler/schedules`, `GET/PATCH/DELETE /v1/scheduler/schedules/{schedule_id}`, `GET/POST /v1/scheduler/jobs`, `DELETE /v1/scheduler/jobs/{job_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me`.
  2. Schedule row switch: Toggles `enabled` (`PATCH /v1/scheduler/schedules/{schedule_id}`).
  3. Schedule row tap: Opens **`SH07 Routine Editor Sheet`** (`name`, `kind` from `/v1/scheduler/kinds`, `cron_expr`, `timezone`, `payload`, `Enqueue now → POST /v1/scheduler/jobs`, `Delete → DELETE /v1/scheduler/schedules/{schedule_id}`).
  4. `Running / Queued Jobs` section (`GET /v1/scheduler/jobs`): Tapping a job opens **`N09 Run detail`** or cancels a queued job via `DELETE /v1/scheduler/jobs/{job_id}`.
  5. `+ New routine` floating button: Opens `SH07` (`POST /v1/scheduler/schedules`).

---

### `S81` — Overnight Work Settings *(Full Page — Active #108)*
- **Purpose:** Configure STEER's autonomous night-shift window, task cap, and AI call budget (`GET /v1/nightshift/config`, `PUT /v1/nightshift/config`, `POST /v1/nightshift/tasks`, `POST /v1/nightshift/run`, `GET /v1/nightshift/cycles`, `GET /v1/nightshift/report`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me`.
  2. `Let STEER work overnight` master switch (`enabled` in `NightshiftConfigIn`).
  3. Configuration rows (`PUT /v1/nightshift/config`): `Window (window_start_hour: 22 – window_end_hour: 6, timezone)`, `Max tasks per night (12)`, `Max steps per task`, `Max AI calls per night (80)`, `Focus areas` + `Save` + `+ Queue custom overnight task` (`POST /v1/nightshift/tasks`).
  4. `Last night's report` card (`GET /v1/nightshift/report` & `GET /v1/nightshift/cycles` — `6h 12m · 9 actions · 2 questions`):
     - `See activity timeline` → **`S30 While you slept`**
     - `Answer 2 questions` → **`S78 STEER's questions for you`**.
  5. `Run overnight check now` secondary button: Calls `POST /v1/nightshift/run` (`NightshiftRunIn`) and opens `N09` / `S30`.

---

## 4. Area 12 — Platform Admin (`S92–S94` Mobile + `S95` Desktop Web)

*(Visible ONLY when the authenticated user ID is in `STEER_ADMIN_USER_IDS` via `GET /v1/admin/me`; `docs/ADMIN-AND-UPDATES.md`. Admins see account and device metadata only — never private messages, memories, documents, or keys.)*

### `S92` — Admin (Phone): Overview *(Full Page — Active #109)*
- **Purpose:** Mobile platform administration dashboard (`GET /v1/admin/stats`, `GET /v1/admin/users`, `GET /v1/admin/updates/releases`, `GET/PUT /v1/admin/settings`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S27 Me`.
  2. **2×2 Stat Grid:** `Users (1,284)`, `Online now (37)`, `Active today (412)`, `Outdated phones (58)` (tapping `Outdated phones` filters device list `GET /v1/admin/devices?outdated=true`).
  3. `Max offline lease days` setting row (`default 7 days, range 1–90`): Updates `PUT /v1/admin/settings {"max_offline_days": ...}` (`docs/ADMIN-AND-UPDATES.md:11`).
  4. `Search users by name, email or @ID` input + status filter (`All · Active · Suspended`): Queries `GET /v1/admin/users`.
  5. User row tap (`Ada Okafor · @ada · 2 phones`): Navigates to **`S93 Admin: one user`**.
  6. **OTA Updates Card (`Live: v1.0.3 to 20% of Android phones`):**
     - `Widen to 100%` button: Confirms and calls `PATCH /v1/admin/updates/releases/{id} {"rollout_percent": 100}`.
     - `Pause release` button: Confirms and calls `PATCH /v1/admin/updates/releases/{id} {"status": "paused"}`.

---

### `S93` — Admin (Phone): One User *(Full Page — Active #110)*
- **Purpose:** Inspect one user's account metadata, registered phones, and admin audit trail (`GET /v1/admin/users/{user_id}`), and execute session/account enforcement.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S92 Admin overview`.
  2. Phone row tap (`Tecno Spark · Android 14 · v1.0.3`): Navigates to **`S94 Admin: one phone`**.
  3. Phone row `Sign out` button: Confirms and calls `POST /v1/admin/devices/{device_id}/sign-out`.
  4. `Sign out everywhere` secondary button: Confirms and calls `POST /v1/admin/users/{user_id}/sign-out-all` (revokes all sessions + all nearby identities).
  5. `Suspend user` / `Unsuspend user` destructive button: Opens confirmation sheet requiring a reason string; calls `POST /v1/admin/users/{user_id}/suspend {"reason": "..."}` (cannot suspend self or another admin; `docs/ADMIN-AND-UPDATES.md:52`).

---

### `S94` — Admin (Phone): One Phone *(Full Page — Active #111)*
- **Purpose:** Inspect a specific device installation (`GET /v1/admin/devices/{device_id}`) and force sign-out.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S93 Admin user` or `S92`.
  2. Metadata rows: `Owner` (`→ S93`), `Device ID (d_41c…)`, `Install ID (i_9a2…)`, `OS`, `App version & OTA update ID`, `Channel`, `First seen / Last seen`.
  3. `Sign this phone out` destructive button: Confirms and calls `POST /v1/admin/devices/{device_id}/sign-out`.

---

### `S95` — Admin Web Console (Desktop Surface — `1440 × 900`) *(Owned External Web Surface)*
- **Purpose:** Desktop browser console for managing OTA releases (`Widen`, `Pause`, `Retire`), copying the local code-signing command (`publish_update.py`), setting minimum/latest native app versions (`PUT /v1/admin/app-versions`), and inspecting `GET /v1/admin/audit`.

---

## 5. Area 13 — Deferred Pages: Android Phone Hands (ON HOLD — Excluded from Active 111 Total)

*(Retained per `SCREEN-MAP.md:114–123` and `docs/PHONE-HANDS.md` as 3 deferred Android-only pages `N36–N38`. Do not expose in active navigation unless user restores Phone Hands to scope.)*

- **`N36` Phone Hands Setup and Status (Deferred #1):** Off by default; explicit disclosure → Android Accessibility Settings → verify permission; checks `S28` AI key; links to `N37` app policy and `N38` run history; turning off stops the service immediately.
- **`N37` Phone Hands Allowed / Blocked Apps (Deferred #2):** User-only allowlist/blocklist (banking, payment, password managers, and system security apps blocked by default; STEER can never edit its own permissions).
- **`N38` Phone Hands Run and Step History (Deferred #3):** Text-only step log, `Stop` button (also on persistent OS notification; touching or locking the phone immediately hands control back to the user), hands secret/password fields back to user, and routes consequential steps through `S19 Approvals`.
