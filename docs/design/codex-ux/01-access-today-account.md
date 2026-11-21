# Access, Today and account: 30 destinations

All entries inherit [the shared control contract](INTERACTION-CONTRACT.md). `Oxx` refers to the [overlay catalogue](OVERLAYS-AND-DECISIONS.md). Source paths are relative to `engine/src/steer/` unless prefixed `mobile/`. Each source is an implementation binding reference, not a claim that this screen exists in the mobile app.

## S2 — Sign in

Entry: launch without an authenticated account, sign-out, or completed password reset. Show STEER mark, server identity, email and password with Show/Hide, and a short connection status. **Sign in** calls `auth/api.py` login, then registers/checks the installation before Today or resumable onboarding. **Create account → S3; Forgot password → N01; Server → S4.** Password-manager/autofill access must remain available. Keep email after an error; never log a password. Network failure stays here with Retry connection, not an incorrect-password message. Why: establish account and server before exposing scoped records.

## S3 — Create account

Entry S2. Fields: display name, email, password, locale and timezone (sensible editable device defaults). Explain the current 12-character minimum beside the password, not only after submission. **Create account** calls register then installation activation; **Sign in → S2; Server → S4; Show/Hide** affects password visibility only. Verification status appears after registration and links N03; do not invent a mandatory verification block if the server does not require it. Validation focuses its field; a failed activation preserves the new account and offers check-in, not another registration. Source `auth/api.py`, mobile activation. Why: avoid duplicate accounts on interrupted setup.

## S4 — Server

Entry S2, connection recovery or N16. Show current base URL, labelled editable URL and connection state. **Check connection** probes health without signing in; **Use this server** applies only after review of changing account/data scope; **Cancel** returns to origin. A changed server clears old scoped views through the existing installation/account contract; never send existing credentials to an unconfirmed new server. No developer token field in the ordinary UI. Source mobile API client/device activation; deployment URL is configuration, not a discoverable public directory. Why: repair connection without losing a user's drafts in the old scope.

## S5 — Resumable onboarding wizard

Entry after activation when incomplete; N12 Restart onboarding. Fetch current state and questions from `onboarding/api.py`. Current source has ten question IDs: **name, role, work, goals, timezone, currency, quiet, briefing, autonomy, voice**. Render text, role choice, multiple goals, timezone search, currency code, quiet start/end, briefing time, autonomy explanation, writing-tone/sample fields according to their types. **Continue** validates/saves the current answer; **Skip** records skip using the API; **Previous** revisits a saved answer; **Finish** applies reviewed choices and shows actual saved/failed sections; **Continue to Today → S11** after the result. Never label a failed preference write 'all set'. S6–S10 remain visual steps, not extra routes. Source `onboarding/service.py`; do not hardcode future question count. Why: personal relevance without trapping users into one occupation or compulsory shop setup.

## N01 — Request password reset

Entry S2. Email field; **Send reset instructions** calls recovery forgot; show the same neutral acknowledgement for known/unknown addresses. **Send again** obeys rate wait; **I have a token → N02**; **Back to sign in → S2**. External email link opens N02 after safe token parsing. Explain that delivery can take time without exposing account existence. Source `auth/recovery_api.py`.

## N02 — Set new password

Entry trusted reset link or N01 token input. Fields: private token if pasted manually, new password and confirmation, independent Show/Hide. **Save new password** calls reset; success clears token/password and opens S2. **Request another link → N01** on invalid/expired token; **Cancel → S2**. Never include token in analytics, agent context or provider requests. Validation preserves nonsecret context; avoid an unbounded automatic retry. Why: recovery remains possible outside a signed-in session.

## N03 — Email verification

Entry Me/security or verification link. Show current verification status and masked destination. **Request/Resend verification** calls request-verification; **Verify** consumes a pasted/deep-linked token; **Refresh status** reads status; **Done** returns to the authenticated origin, otherwise S2. Waiting, expired and already-used link states have explicit text. An expired link offers a new one, never falsely marks the email verified. Source `auth/recovery_api.py`.

## S11 — Today

Discovery follow-up: show **eight directly reachable tools**, made from up to four stable pins and adaptive For you slots. The Ask dock is also an instant tool finder; suggestions open a tool directly before any agent request. Named bill/exam/stock chips use record evidence and open the relevant context. **Scan** is visible in the header and shares the same O14/O17 routing as a pinned Scan shortcut. Receipt/email continuations expose contextual next actions. Exact behavior, controls, source limits and empty states are in [Discovery and context](DISCOVERY-AND-CONTEXT.md).

17 November refinement: keep the visible header **All tools**, and use **Edit shortcuts → O30** for up to four pinned capabilities. The approval preview names the top consequence, such as **Send an email to Maya · Review**, plus **+2 more**; selecting it opens the exact request for review. At zero waiting, show a calm link to recent decisions. The Ask card separates **Type → Chat** and a labelled, at least 48-pixel **Mic → S99**. It uses the supplied STEER mark for a single agent status signal. These updates supersede the earlier count-only approval card and duplicate tool-directory shortcut.

Entry activated launch, onboarding finish or tab. Header: mark, date, short greeting, **Notifications → S14**. Content: latest briefing preview **Open briefing → S13**, prioritized task rows **→ N05**, compact upcoming-event rows **→ S15**, pending approvals count **→ S19**, and questions count **→ S78**. **Add task → O02; Tasks → N04; Reminders → N06; All tools → S63; Messages → S50; Activity → S30**. Ask field **Send → S16** with the entered goal; **Voice → S99**; neither opens an unsolicited microphone session. Show at most a short useful subset per section with See all. Empty state S12 offers Add task and Try a suggested editable prompt; never fake completed work. Why: the app's capabilities become discoverable from a manageable daily view.

## S13 — Briefing

Entry Today/notification/N07. Show generated-at time, period, actual summary and linked tasks/events/approvals. **Generate latest** calls `briefing/api.py` generate and labels resource usage where relevant; **History → N07; Listen** uses the proposed speaker binding with Stop (client integration required); **Ask about this → S16**; each source row opens its actual record, not a separate text copy. Keep the previous briefing visible while refreshing, labelled with its age. Never imply a fresh briefing exists before the response. Back returns to origin. Why: an overview should lead to the underlying work.

## S14 — Notifications

Entry Today bell/preferences link. All/unread filter; rows show title, time, read state and safe target summary. **Open row** rechecks target access then navigates; if absent, O28 explains it. **Mark read** updates only that row; **Mark all read** calls the actual read-all action; **Preferences → S31**. No swipe Delete unless backed by an action. Unread count refreshes after acknowledgement. Source `notifications/api.py`. Why: alerts must remain actionable after records are removed or access changes.

## S15 — Event detail

Entry calendar/Today/notification. Show title, start/end with timezone, location, notes, source account and sync state. **Edit → O04; Delete → O01** then calendar delete and origin refresh; **Ask STEER → S16**. **Check leave-now** uses the supported check route and displays its estimate, not a booking; **Open location** is an explicitly external maps action if a valid location is available. External-account event push/sync must say which calendar it affects. Source `calendar/api.py`. Why: users can distinguish STEER's record from an external calendar copy.

## S30 — Activity

Entry Today/Me/agent receipt. Chronological rows with action, actor/trigger, time, current known status and result. **Filter** works within returned data; **Run row → N09; Delivery row → N21; Entity row → its permitted detail**. **Refresh** only reads activity. Current API returns a bounded list; do not imply exhaustive search/export or endless pagination without a supported contract. Source `api/core.py`. Why: execution evidence remains separate from fluent chat prose.

## S78 — Questions from STEER

Entry Today/notification. Pending and history views with question, reason, optional choices and free-text answer. **Answer** submits to `questions/api.py` and refreshes; **Dismiss** uses dismiss, with short explanation that the question is left unanswered; **Related item** opens a validated target if provided. Selecting a choice only fills the answer until Answer is tapped. No answer automatically approves a different action. Why: clarification should preserve explicit approval boundaries.

## N04 — Tasks and lists

Entry Today/tools/agent result. Open/completed/all selector, search, dated groups and visible local sync indicators. **Add task → O02; row → N05; checkbox → complete task** once; **Sync details → N16** for local queued/conflicted items. Show online-core tasks versus phone-local/list records according to their actual storage identity; do not silently merge unrelated IDs. CRUD supported by mobile sync can expose Edit/Delete only for the corresponding local record contract. Source `api/core.py`, `sync/api.py`, mobile offline task storage. Why: local success is not server acknowledgement.

## N05 — Task/list detail

Entry N04/Today/notification. Title, notes, priority, due date/timezone, completion and sync/source badge. **Complete** calls the appropriate task contract; **Edit → O02** only where mutable fields are supported; **Delete → O01** only for a supported scoped record; **Related event → S15; Document → N11** if present. A completed server task has no invented Undo endpoint. Back restores list filters. Why: prevent offline recovery from resurrecting a deliberately deleted row.

## N06 — Reminders and watches

Entry Today/tools. Upcoming/active/resolved groups with due time, recurrence/condition and last check. **Add/Edit → O03; Snooze → O03; Resolve** calls watchers resolve; **Delete → O01**; **Check now** invokes the watcher check route with progress. **Target row** opens its actual entity. Distinguish a one-time watcher from a scheduler routine; **Manage routines → S80**. Source `watchers/api.py`. Why: users understand what is being watched and what a snooze changes.

## N07 — Briefing history

Entry S13. Dated rows with generated time and short preview; **Open → S13** with selected history record; **Latest → S13**; refresh reads history. If only bounded history is returned, show that scope rather than imaginary pagination. No Delete/archive button without an API. Source `briefing/api.py`. Why: retained reports can be revisited without regenerating AI output.

## S27 — Me

17 November refinement: **Your everyday focus** selects General/Tools, Shop owner/Shop, Student/Study, Teacher/Class or Business support/Care for the fourth tab. Preserve the other tab stacks and keep all modules accessible through All tools. Changing this presentation preference does not grant roles or switch the active account/business. For multiple-role users this is an explicit choice of preferred shortcut, not an irreversible profession classification. Production persistence still needs an explicit binding; the navigation HTML simulates it locally.

Entry tab. Profile header **Edit → N12**; grouped rows **AI and voice → S28; Web search → S76; Memory → S29; Notifications → S31; Connected services → N14; Security → N13; Verification → N03; Phones → S77; Offline and sync → N16; Routines → S80; Night work → S81; Activity → S30; All tools → S63; My ID → S48; Spaces → N23; Customer care → S91**. **Admin → S92** appears only for platform admin. **Sign out → O01** explains local draft/scope handling, performs supported logout and closes scoped views. Account deletion is a documented gap, not a decorative button. Why: personal keys and platform administration stay separate from daily work.

## S28 — AI keys, models and voice preferences

Entry Me or missing-key detour. Fetch `GET /v1/ai/key-guides` and display its `rule`, `start_with` recommendations and current `uses_owner_keys` policy without stored secrets. Cover all returned providers: currently `nim`, `openrouter`, `groq`, `gemini`, `mistral`, `openai`, `deepseek`, `xai`, `ollama`, `custom`. Show model roles Smart/Fast/Embedding, Own keys only and Natural voice. **Add/Replace key → O09** retains the chosen provider and shows its matching instructions inline beside the private paste field, not behind an external help link. **How to get this key** expands the numbered steps in place; **Open provider website** opens the returned HTTPS `url` when present. Render `needed_for`, `cost`, `key_starts_with` and `where` from the guide rather than hardcoding prices or guessing a key format. Empty URL/prefix is valid for advanced services. Ollama guidance must explain the self-hosted development requirement; custom guidance must explain public HTTPS and the owner's host allowlist before offering a server address. **Test key** explicitly performs a provider request if supported; **Remove key → O01**; **Choose model → O09; Save preferences** writes `api/core.py` preferences. An incoming setup link with `provider=<id>` fetches `GET /v1/ai/key-guides?provider=<encoded-id>` and selects that provider's O09 form. **Back to task** returns the preserved draft for review without auto-running it. Voice selection must not suggest a local Whisper installation is present. Source `api/core.py`, `llm/guides.py`, `auth/provider_api.py`, gateway preferences, voice speaker. Why: users can obtain and enter the correct credential in one place and understand its cost and server requirements.

## S29 — Memory

Entry Me. Search/recall results with fact, category and updated-at. **Add/Edit → O10; Forget item → O01; Clear all → O01** with scope and explicit confirmation; **Recall** uses memory recall, not a hidden full-database search. Refresh after acknowledgement. Explain that forgetting a fact does not delete source documents, conversations or provider history. Source `memory/api.py`. Why: memory control must describe the real deletion boundary.

## S31 — Notification preferences

Entry Me/S14. Render actual preference fields: enabled channels, timezone and quiet-hour options as exposed by schema. **Save** writes preferences; **Review held notifications** reads available state; **Release held now → O01** calls flush only on request. OS notification permission is separate: **Enable on device** requests it contextually or opens settings after denial. Do not claim background push delivery is implemented solely because server notification rows exist. Source `notifications/api.py` and mobile native gap.

## S76 — Web search key

Entry Me/search missing-key detour, including `provider=tavily` links. Show current free/own-key mode, service availability, masked key label and last test result. Fields via O09: Tavily key and label. Fetch `GET /v1/ai/key-guides?provider=tavily`; show `needed_for`, current `cost`, prefix hint and numbered steps inline next to **Paste your key**. **How to get a key** expands those steps; **Open Tavily website** opens the returned HTTPS URL. The existing `GET /v1/search/keys/guide` remains a compatibility source with its own typed shape, not a response interchangeable with the common guide. **Save and test** explains the guide's stated test credit use; **Save without test** if supported by the request flag; **Enable/Disable; Test; Remove → O01** use key routes. Guide loading/error has **Retry instructions** without clearing the query/key draft; free search stays available where supported. Back resumes the original search for review without auto-running paid work. Source `api/core.py`, `llm/guides.py`, `search/api.py`. Why: users find search-key instructions beside the field while free fallback and personal credits remain distinguishable.

## S77 — My phones/installations

Entry Me/security. Current installation first, then only this user's devices with nickname, platform, version and last check-in. **Details** expands device status on this page; **Refresh/check in** uses installation contract; **Sign out this phone to O01** uses the owned-device DELETE action, naming the installation and whether it is the current one; current-device success returns to S2. No rename action is established. Recovery links **N16/S4**. No phone-hands entry while on hold. Source `admin/api.py`, mobile device activation. Why: owning an account is different from platform-admin authority over devices.

## S80 — Routines

Entry Me/reminders. Cards show kind, schedule, timezone, enabled state and last known result. **Add/Edit → O05** uses returned scheduler kinds/schema; **Pause/Resume** patches schedule; **Delete → O01**; **Job detail** expands known status; **Cancel queued job → O01** uses jobs cancel; **Run/enqueue now** only for supported job kind with explicit review if consequential. **Related run → N09** when ID exists. Source `scheduler/api.py`. Why: time-based work needs visible ownership and a stop path.

## S81 — Night work

Entry Me. Show enabled configuration, quiet/schedule limits from actual schema, queued task form, last cycle and report. **Save settings** writes config; **Add task** enqueues nightshift task; **Run now → O01** explains which work will run; **Cycle row/Report** shows returned cycle/report on this page; **Pending approvals → S19**. A schedule is server work, not a guarantee that a suspended phone is running tasks. Source `nightshift/api.py`. Why: autonomy remains inspectable the following morning.

## N12 — Profile and preferences

Entry Me. Fields display name, locale and IANA timezone from auth profile. **Save/Cancel → S27**; **Review onboarding → S5** without resetting; **Restart onboarding → O01** then restart route, making clear that existing applied preferences are not automatically undone. Currency/writing-style changes use their owning feature rather than an unsupported profile field. Source `auth/api.py`, onboarding. Why: personalization can evolve without changing account identity.

## N13 — Security and API keys

Entry Me. Email/verification status and API key metadata: name, expiry, last used, revocation. **Verification → N03; Create API key → O11; Revoke → O01; Phones → S77**. Show a newly created secret once with Copy and explicit Done; never reload it from history. No invented 2FA, biometric lock, change-password or delete-account controls unless separately implemented. Source `auth/api.py`. Why: API credentials are distinct from provider keys and phone activation.

## N14 — Connected services

Entry Me or feature setup detour. Rows: **Read email → N18; Send email → N19; Forward to STEER → N20; Personal Telegram → N15; Calendar accounts → O12**. Each shows actual configured/verified/unavailable status. Support WhatsApp Business setup belongs to **N35** with workspace role. LinkedIn and personal WhatsApp do not show a functional Connect button because that connector is not supplied. Returning from setup restores the original task for explicit review. Source email/outbound/inbound/telegram/calendar APIs. Why: 'connected' must mean a real supported data path.

## N15 — Personal Telegram link

Entry N14. Show linked status and named bot. **Create link code** obtains short-lived challenge; **Copy code; Open bot** performs an external handoff; **Refresh status** verifies actual completed linking; **Unlink → O01**. Never accept an arbitrary chat ID as proof of ownership. Expired challenge offers Generate new code; opening the bot alone is not success. Business Telegram lives in N35. Source `telegram/api.py`.

## N16 — Offline sync and conflicts

Entry Me/banner/activation recovery. Show connection/lease check-in state, scope identity, local queued rows, conflict/archive entries and last successful sync. **Check in/Sync now** uses actual activation/sync contracts; **Conflict row → O27; Server → S4; Local task → N05**. **Recover as new copy** creates a fresh scoped local task after review, preserving archive provenance; never overwrite a server row or resurrect its deleted ID. Export/discard only where implemented and explicitly reviewed. Why: recovery keeps both versions inspectable without confusing local storage with server truth.
