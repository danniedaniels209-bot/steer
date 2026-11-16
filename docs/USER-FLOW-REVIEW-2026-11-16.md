# User-flow review — 16 November 2026

The proposed structure is workable, but the flow documents are not yet consistent enough to serve as the implementation specification. Correct the capability claims and the missing transitions before building screens.

Scope: static review of `USER-FLOW.md`, the screen brief, the overview image, selected detailed Mermaid flows, and the corresponding backend/mobile source. This is not a usability test or a complete audit of all engines. There is no implemented screen journey to test: `mobile/App.tsx` still returns `null`. No UI, runtime source, deployment, native build, or provider operation was changed for this review.

## What works

- Today → briefing → approvals gives the app a clear daily purpose.
- Ask STEER and direct tool forms provide two understandable ways to complete work.
- The detailed flows already cover many useful empty states, validation errors, stale records, session failures and cancelled actions. Preserve that detail when updating the overview and screen prompts.
- Keeping each server/account's local data separate, retaining sessions during outages, and distinguishing saved messages from delivery receipts are sound foundations.

## High-priority findings

### 1. Publishing looks like delivery even though it only changes a record

**Evidence:** Screen 41 offers LinkedIn/Instagram/X/TikTok/WhatsApp platforms and a Publish button (`design/CHATGPT-SCREENS-PROMPT.md:381`); Screen 70 repeats Publish. `engine/src/steer/content/tools.py:68–83` explicitly says direct social posting is not connected and sets the local item to `published` with channel `manual`. Detailed flow 12 explains this, but the screen brief does not.

**User impact:** Someone can approve a post and believe it appeared on their social account.

**Required flow:** Draft → edit → copy/share/open the destination app → user posts there → optional explicit “Mark as posted”. Reserve a delivery success label for a supported connector's confirmed result. Keep supported connection states separate for personal messages, business WhatsApp, personal Telegram and business Telegram; their setup and permissions differ. Screen 71 must not offer working SMS/WhatsApp delivery when flow 11b correctly says those channels are not wired.

### 2. Offline classroom joining and sharing combine incompatible journeys

**Evidence:** Screens 37–39 (`design/CHATGPT-SCREENS-PROMPT.md:361–371`) combine “no internet needed”, a six-character server share code, an HTTPS QR, 32 students and a leaderboard. Flow `05b-live-classroom-and-sharing.mmd` still calls native transport planned and routes nearby joining through server share APIs. Current `NEARBY.md:7–27` describes prior online enrollment, certified device QR/SAS pairing, same-LAN/hotspot Wi-Fi, and a simple local live quiz capped at eight students. BLE carries small data, not media. Native behavior remains unverified on real phones.

**User impact:** An unprepared offline student cannot join through an HTTPS link, and the illustrated class size/results exceed the current local protocol.

**Required flow:**

1. While online: sign in → claim handle → enroll phone and cache identity authority.
2. Nearby session: enable discovery → grant required permissions → verify the other phone's certificate and matching pairing code → explicitly pair.
3. Choose a share → review sender/content → transfer → verify completion → open a receiver-owned copy.
4. Show waiting for Wi-Fi, interrupted/resuming, storage full and checksum failure separately. A small BLE transfer is a separate supported path.
5. Offer explicit server sync later; local completion is already a usable copy. Importing a bill/catalogue/memory snapshot must not execute it or update someone else's records.

Keep the online class-code/exam/leaderboard journey separate from the local eight-student question/answer journey. Provide a clear “phone not prepared for offline use” explanation. A public profile QR, server share QR and device pairing QR need distinct purposes and labels.

### 3. Stop is promised before the client has a reliable run identifier

**Evidence:** Flow 03 and the screen notes promise a Stop button while STEER works. `engine/src/steer/api/core.py:40–47` awaits the agent run and returns its result afterward; cancel requires a specific run ID at `:50–59`. The voice endpoint likewise returns the run ID in its terminal result. Detailed flow 16a qualifies cancellation with “run ID known”, leaving the initial request-to-ID transition unspecified.

**User impact:** A client cannot safely identify its own pending run from the response while that response is still pending. Guessing the latest run is ambiguous across devices or simultaneous work.

**Required flow/contract:** Return an acknowledged run ID before execution completes, or introduce an equivalent request correlation/start protocol. Then show Working → Stopping → confirmed terminal state. Until that exists, qualify availability of Stop. Closing a request or cancelling local voice playback must not say the server task stopped. Completed actions remain completed.

### 4. Approval success and message delivery need different states

**Evidence:** Flow 02 maps a successful approval to toast “Done”; the master flow removes an `executed` card. Approval execution (`engine/src/steer/agent/approvals.py:101–128`) reflects the tool result. Email/message flows 11 and 11b correctly describe a separate outbound queue: pending, sending, accepted, failed or unknown. `engine/src/steer/outbound/api.py:107–114` permits cancellation only while pending.

**User impact:** “Approved”, “queued”, “provider accepted” and “delivered” can be mistaken for one another. A timeout followed by another Send can duplicate a consequential action.

**Required flow:** Approve → inspect the tool result → if queued, show “Approved · queued” and link to the existing delivery status. After a timeout, refresh that operation before offering another send. Show an uncertain result honestly. Offer Cancel only when the current operation supports it. Keep approval failures visible in Recent with their reason.

Also change “Nothing happens until you say yes” (Screen 19) to language scoped to the listed actions; routine autonomous work can already happen under the user's rules.

### 5. Password recovery is an artificial dead end in the specification

**Evidence:** `USER-FLOW.md:41` and its gaps list say reset does not exist. Screen 2 marks it Coming soon, and flow 01 ends without sending a request. `engine/src/steer/auth/recovery_api.py:46–76` now provides forgot/reset, request verification, verify and verification status routes.

**Required flow:** Forgot password → enter email → neutral request confirmation → open reset link → new password and confirmation → success → sign in again. Include expired/used/invalid links, resend/rate limits and unavailable account email. Use the same confirmation for registered and unregistered addresses. Define reset-link handling in the app or a supported web destination. Email verification needs its own status/resend/link journey; do not invent a mandatory verification login gate that current policy does not enforce.

## Medium-priority findings

### 6. The voice interaction has two conflicting send behaviors

The master flow uses transcription then `/agent/run`; flow 03 previews recognized text and waits for Send; Screen 17 shows Cancel and Send. Current `mobile/src/voice/session.ts:59–128` automatically submits after recognition ends or recording is stopped, through `/v1/agent/voice`.

Choose an explicit interaction contract: voice conversation with automatic turns, or speech input with an editable preview and Send. Both are reasonable, but need different controls. Map denied permissions, unavailable on-device recognition, server transcription unavailable, manual typing, speaking, interruption and account change. Local cancellation after submission is not proof of server cancellation. Voice messages sent to a person are a separate journey.

### 7. People and teams lack a complete global entry path

The five tabs are Today, Chat, Approvals, Shop and Me. The screen brief's Me groups (`:305–311`) provide a Tools grid and admin entry, but do not explicitly expose Connections, Messages or Team spaces. Detailed flow 07 starts from a planned “My STEER ID” row; 07b starts from an unspecified “Messages entry”. The tools hub's Messages tile is ambiguous with Screen 71's external message composer. “People” also titles the contacts screen.

Define explicit Me entries or a named communication hub for **My ID / Connections / Conversations / Team spaces**, plus matching notification destinations and back paths. Label STEER chat, conversations with people, contacts and external message composition distinctly. Surface unread conversations without requiring a user to open settings to discover them.

For broad use across jobs, keep the agreed tabs and offer role/goal-based shortcuts on Today and pinned tools. The existing large Tools grid under Me should not be the only discovery path for a student's or employee's daily work.

### 8. Reading email has setup; sending and email-to-agent do not

The master Me section exposes inbox account setup. Detailed flow 11 correctly warns that outbound SMTP is configured separately, but provides no transition to configure it. The source already has `GET/PUT/DELETE /v1/outbound/smtp` and `POST /v1/outbound/smtp/test` (`engine/src/steer/outbound/api.py:43–88`). `INBOUND-EMAIL.md` describes another independent private forwarding-address integration, missing from the main journey.

Add distinct setup paths for **Read my inbox**, **Send from my email**, and **Forward email to STEER**. Show configured/tested/failed states and a route back to the preserved draft. SMTP Test authenticates a connection; it does not send an email. Do not claim an inbox connection also enables sending or business support email replies.

### 9. “No AI” and confirmation rules need more precise wording

`USER-FLOW.md:179`, flow 17's title and the designer notes say every feature works without AI, while also describing writing helpers that invoke AI. The useful promise is “Every supported feature can be opened directly without asking the agent.” Mark AI requirements and unavailable capabilities on individual tools; deterministic public lookups still require network access.

The same paragraph claims every Send/Publish/Release/Delete uses query `?confirm=true`. The generic tool route instead accepts JSON `confirm: true` and gates tools whose metadata says `needs_confirmation` (`engine/src/steer/api/direct_tools.py:53,92–107`). Other dedicated CRUD routes have their own contracts. Keep one user-facing confirmation pattern, with per-route request mapping. Direct confirmation and an agent approval card remain distinct.

### 10. Money needs an explicit currency choice

Screens 32–33 (`:336–341`) show a single unlabeled amount/budget ring and no currency field. Current reports intentionally return `by_currency` and null combined totals for mixed currencies (`engine/src/steer/finance/service.py:591–643`); create forms default to USD unless a currency is supplied (`finance/api.py:47–77`).

Display a currency on amounts and forms, initialize it from the actual user preference, and let the user change it. For mixed data, choose a currency or show separate totals/rings; do not add currencies together or treat a null combined total as zero. Keep payment-method recording distinct from moving money. The illustrated “Pay electricity” approval needs a verified executable payment capability before being represented as available; the reviewed finance routes/tools track expenses, budgets and bills.

### 11. Offline, waking and background operation need separate states

Flow 16c still says messages and calls always require the server; that is accurate for the ordinary online routes but incomplete after the new nearby foundation. Screen 62's general “Changes will sync” banner should say which changes are saved locally and pending. Shop sales, approvals, agent requests and ordinary online messages must not inherit the task/list offline promise.

Add states for saved data, unsynced edits, sync conflict, server waking, server unavailable and usable nearby connectivity. `mobile/src/api/client.ts:96–140` already exposes a waking signal and shared health probe. Retain drafts and avoid automatic retries of uncertain writes.

Screen 31 shows phone notifications enabled, while flow 02 and flow 21 correctly say native push/incoming-call delivery is not built. Phone installation registration and API keys do not establish push support. Treat phone notifications and background incoming calls as unavailable until their delivery path is implemented and tested. Show overnight activity from actual results and timestamps; Screen 11's example “6 h 12 m” is not an established wall-clock-work metric.

### 12. Document versions and counts can send implementers down different paths

The overview PNG, main Markdown, screen brief and detailed flows disagree. Examples: reset unavailable versus implemented; raw Telegram chat-ID linking in the overview versus one-time verification in the master flow; planned native transport versus current nonvisual modules; older build-batch status versus completed engines. Flow 16d still calls the phone installation registry a future request, while the screen brief already includes My phones and admin screens.

Choose a canonical journey/status table, distinguish **planned screen / backend available / native module available / device verified**, update dependent Mermaid sources, then regenerate diagrams. Include My phones, role-gated admin entry and update-required/available paths in the master map. Avoid equating a green backend check with a usable mobile screen.

The approvals count also needs correction: the API returns at most 50 rows, so it cannot distinguish exactly 50 from more than 50. Use a clearly capped label at the cap. Recent fetches up to 50 *per status*, ordered by creation; “latest 50 decisions” requires merging, ordering by decision time and truncating, with an honest coverage limit or a better endpoint.

## Flow to use as the next specification

1. Launch → restore scoped session/cache → wake/check server when needed → sign in or resume onboarding. Preserve saved input during outages.
2. Onboarding → actual applied settings → first usable Today. Make “Skip for now” unambiguous: the existing detailed flow skips the current question, not the entire interview. Show actual finish errors instead of unconditional green ticks.
3. Today → pinned role-relevant tools, briefing, pending decisions and communication shortcuts.
4. Ask or direct form → validate → run → input/approval if required → explicit operation state → open the saved result. Give every pending state a safe exit and recovery path.
5. Conversations → online or explicitly enabled nearby mode → distinguish locally queued, received and server-synced history. Calls specify online versus local Wi-Fi and foreground limitations.
6. Shared item → preview → accept copy → verified local completion → optional server import. Live classes select an online or local session before displaying join instructions.
7. Me → integrations, identity/phones, preferences and role-gated admin. Any missing integration offers setup and returns to the preserved originating task.

Before UI work, resolve findings 1–5, select the voice send behavior, and reconcile the documents. Then walk through a new student, an employee, a shop owner and a teacher, including denied permissions, a slow server, no Internet, an expired session, an uncertain send and a second device. These are proposed acceptance walkthroughs, not completed tests.
