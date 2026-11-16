# STEER UX/UI Specification — Part 2: Access, Activation, Onboarding & Today (`S1–S15, S30, S78, N01–N07`)

**Author:** ANTIGRAVITY (Independent UX/UI Version)  
**Date:** 16 November 2026  
**Scope:** Full per-screen, per-control, and connection specifications for Area 1 (Access, Activation & Onboarding: 7 full pages + 7 state/step frames) and Area 2 (Today, Briefing, Tasks, Reminders & Activity: 10 full pages including `S11` + 1 empty state frame).

---

## 1. Area 1 — Access, Activation & Onboarding

### `S1` — Launch / Splash & Version Gate *(State Frame on Root Entry)*
- **Purpose:** Cold-start entry frame while `MobileRuntime.start()` restores `SecureSessionVault`, checks `DeviceActivation.restore()`, and runs public `ApiClient.versionCheck(platform, version)` when online.
- **Visual & Content Description:**
  - Full-screen `#000000` canvas with central `glow.orb` radial platinum bloom.
  - Centered silver 3-wing emblem (`STEER-Silver-1024.png`, `88 × 88 pt`), `STEER` in `Space Grotesk Bold 32pt` (`#F8FAFC`, tracking `+0.12em`), kicker `WORKS WHILE YOU SLEEP` in `Bebas Neue 16pt` (`#94A3B8`).
  - Bottom status area (`y = 740pt`): thin silver progress line (`2pt` height) + dynamic status caption (`"Starting local runtime…"`, `"Waking server (can take up to 60s on free tier)…"`, or `"Checking device activation…"`).
- **Controls & Exact Actions:**
  - `Server settings` pill button (visible after `3s` of waiting or immediately on tap, bottom-right): Navigates to `S4 Server settings` so a user pointed at a dead/wrong host is never trapped on splash.
  - `Retry check-in` button (shown if `NetworkUnavailable` occurs before first activation): Calls `runtime.checkIn()`.
- **Automatic Routing & WHY:**
  - If `version.status === 'update_required'` → Presents `ST03 Update Required Gate` (blocks feature entry until app is updated; `S4` remains reachable). **Why:** Enforces `DeviceActivation` min-supported native version contract (`mobile/src/device/activation.ts:108`).
  - If `activation.state === 'needs_sign_in'` or `'deactivated'` → Navigates to `S2 Sign in`.
  - If `activation.state === 'needs_internet_to_activate'` or `'check_in_required'` → Presents `ST01/ST02 Activation / Lease Check-In Gate`. **Why:** Fresh installs and expired/clock-locked offline leases (`max_offline_days`, default 7) must check in via `POST /v1/devices/register` before SQLite opens (`mobile/src/runtime.ts:47–58`).
  - If `activation.state === 'activated'` and onboarding incomplete (`GET /v1/onboarding` `completed === false` and not skipped) → Navigates to `S5 Onboarding Wizard`.
  - If `activation.state === 'activated'` and onboarding complete/skipped → Navigates to `S11 Today`.

---

### `S2` — Sign In *(Full Page — Active #1)*
- **Purpose:** Authenticate an existing account and immediately register/activate this phone installation online.
- **Visual & Content Description:**
  - Top platinum crown glow; small silver STEER emblem (`40pt`), `Bebas Neue` kicker `ACCOUNT ACCESS`, `Space Grotesk` title `"Welcome back"`, subtitle `"Sign in to activate STEER on this phone."`
  - Frosted glass card containing Email input, Password input with visibility toggle, inline field-error slots (`fieldErrors` from `ApiError`), and primary silver-white CTA.
- **Every Control, Exact Action & Destination:**
  1. `Email` input (`keyboardType="email-address"`, `autoCapitalize="none"`): Binds `email`. Inline error slot renders `fieldErrors` matching `email`.
  2. `Password` input (`secureTextEntry`, 12–1024 chars): Binds `password` + right `Show/Hide` eye icon (`44×44pt`, toggles masking locally).
  3. `Sign in` primary button:
     - Calls `api.login(email, password)` (`POST /v1/auth/login`) followed immediately by `runtime.checkIn()` (`POST /v1/devices/register`).
     - While `api.waking === true`, button label shows `"Waking server…"` with cancel/wait indicator.
     - **Success:** If account onboarding is incomplete → `S5 Onboarding Wizard`; otherwise → `S11 Today`.
     - **Error `suspended` (403):** Opens `ST04 Account Suspended State` explaining the account is suspended by platform admin.
     - **Error `401` / `invalid_input`:** Retains typed email, clears password only on explicit reject if needed, shows safe message.
  4. `Forgot password?` button (no "Coming soon" badge — backend `POST /v1/auth/password/forgot` is live!): Navigates to `N01 Request password reset`, pre-filling `email` if typed. **Why:** Connects directly to the implemented recovery flow (`engine/src/steer/auth/`).
  5. `New here? Create account` button: Navigates to `S3 Create account`.
  6. `Server settings` footer pill (gear icon + current host `steer.onrender.com`): Navigates to `S4 Server settings`.
- **Back / Offline / Role Rules:** Root unauthenticated screen (OS Back exits app). Requires internet to sign in and complete initial device activation (`POST /v1/devices/register`).

---

### `S3` — Create Account *(Full Page — Active #2)*
- **Purpose:** Register a new STEER user account (`POST /v1/auth/register`), activate the installation (`POST /v1/devices/register`), and enter onboarding (`S5`).
- **Visual & Content Description:**
  - Header with `Back` arrow (`→ S2`), `Bebas Neue` kicker `NEW ACCOUNT`, title `"Create your account"`.
  - Glass form card with Name, Email, Password + live 4-bar strength indicator (`12+ characters required`), Confirm Password, and Terms acknowledgment row.
- **Every Control, Exact Action & Destination:**
  1. `Back` icon button (`top-left`): Returns to `S2 Sign in` (prompts discard if fields are dirty).
  2. `Your name` field: Binds `display_name` (e.g., `Dan Musa`).
  3. `Email` field: Binds `email`.
  4. `Password` field + strength bar: Enforces backend policy (`12–1024` chars; `mobile/src/api/errors.ts`).
  5. `Confirm password` field: Checked locally and by backend (`password_mismatch` → inline error `"Passwords must match."`).
  6. `Terms & Privacy Policy` checkbox row: Toggles consent boolean; tapping link text opens read-only terms sheet.
  7. `Create account` primary button:
     - Calls `api.register({ email, password, display_name })` (`POST /v1/auth/register`) then `runtime.checkIn()` (`POST /v1/devices/register`).
     - **Success:** Navigates to `S5 Onboarding Wizard` (Step 1) and queues background email verification option (`N03` reachable from `S27/N13`).
  8. `Already have an account? Sign in` footer link: Navigates to `S2 Sign in`.
  9. `Server settings` icon button (`top-right`): Opens `S4 Server settings`.

---

### `S4` — Server Settings *(Full Page — Active #3)*
- **Purpose:** Inspect, test, or change the STEER backend URL before or after sign-in (`runtime.setServerUrl(url)`).
- **Visual & Content Description:**
  - Reachable from `S1`, `S2`, `S3`, `S27 Me`, and `N16 Offline Sync`.
  - Shows current server URL input, HTTPS enforcement note (`normalizeServerUrl`: HTTPS required in production; HTTP allowed only in `__DEV__`), live health probe result (`GET /v1/health`), and account-isolation warning.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to originating screen (`S1`, `S2`, `S3`, `S27`, or `N16`).
  2. `Server address` input (`JetBrains Mono`): Displays current `api.baseUrl` (default `https://steer.onrender.com` or LAN dev URL). Rejects credentials, query strings, or `#fragments` (`mobile/src/api/client.ts:25–34`).
  3. `Test connection` secondary button: Calls `GET /v1/health` with cold-start wake tolerance (`75s`). Shows status pill: `[CONNECTED · v0.1.0]` or `[UNREACHABLE — CHECK URL OR NETWORK]`.
  4. `Save server` primary button:
     - If currently signed in and URL changed: Opens confirmation sheet warning `"Changing the server signs you out on this phone and keeps each server's local data separate."`
     - On confirm: Calls `runtime.setServerUrl(value)` (increments session epoch, clears vault, scopes SQLite/activation by `[serverUrl, userId]`), and navigates to `S2 Sign in`.
  5. `Reset to default` text button: Restores default server URL in the input field and runs health check.

---

### `N01` — Request Password Reset *(Full Page — Active #4)*
- **Purpose:** Request a one-time password reset email (`POST /v1/auth/password/forgot`) with uniform response privacy and rate-limit clarity.
- **Visual & Content Description:**
  - Header: `Back` (`→ S2`), kicker `ACCOUNT RECOVERY`, title `"Reset your password"`.
  - State A (Form): Email field + `"Send reset link"` primary button + `"Already have a reset token?"` link (`→ N02`).
  - State B (Neutral Sent Confirmation): Shows uniform message `"If that email is registered, a reset link is on its way. Links expire in 15 minutes."` (Matches backend `202 Accepted` uniform response in `docs/ACCOUNT-RECOVERY.md`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S2 Sign in`.
  2. `Email` input: Normalized identically to sign-in.
  3. `Send reset link` / `Resend` button: Calls `POST /v1/auth/password/forgot { email }`.
     - **202 Accepted:** Switches card to State B with 60s visual cooldown before `Resend` is re-enabled (note: preparing a new request invalidates older reset links).
     - **429 Rate Limited:** Renders `Retry-After` countdown (`ApiError.retryAfterSeconds`).
     - **503 Unavailable:** Shows honest notice `"Password recovery email is not configured on this server yet. Contact the server administrator."`
  4. `Enter reset token manually` secondary button: Navigates to `N02 Set new password` (essential when deep linking isn't configured or user copies token from desktop email).

---

### `N02` — Set New Password *(Full Page — Active #5)*
- **Purpose:** Consume a 256-bit one-use reset token (from `#token=...` deep link fragment or manual paste) and set a new password (`POST /v1/auth/password/reset`).
- **Visual & Content Description:**
  - Reads `#token=...` from URL fragment into memory only (never logged or sent in a GET query string). If opened from `N01` manually, displays a `JetBrains Mono` token field.
  - Fields for `New password` (12–1024 chars) and `Confirm new password`, plus security notice: `"Resetting your password signs out all your phones and revokes existing API/device keys."`
- **Every Control, Exact Action & Destination:**
  1. `Cancel` / `Back` button: Clears in-memory token and returns to `S2 Sign in`.
  2. `Reset token` input (shown if not supplied by deep-link fragment; masked toggle): Binds `token`.
  3. `New password` & `Confirm new password` inputs: Validate length (`>=12`) and equality.
  4. `Save new password` primary button: Calls `POST /v1/auth/password/reset { token, password, confirm_password }`.
     - **Success (`{ok: true}`):** Clears local session/activation state (`api.logout()`), shows success banner `"Password updated. Sign in with your new password."`, and navigates to `S2 Sign in` (backend does not auto-login after reset).
     - **Error `400` (Expired / invalid / already used token):** Shows clear state `"This reset link has expired or was already used"` with primary button `"Request a new link"` (`→ N01`).

---

### `N03` — Email Verification Status & Link *(Full Page — Active #6)*
- **Purpose:** View current email verification status (`GET /v1/auth/email/status`), request a 24-hour verification email (`POST /v1/auth/email/request-verification`), or consume a `#token=...` verification link (`POST /v1/auth/email/verify`).
- **Visual & Content Description:**
  - Reachable from `S27 Me`, `N12 Edit Profile`, `N13 Security`, or a `/verify-email#token=...` deep link.
  - Status card shows `[VERIFIED · 14 NOV 2026]` or `[UNVERIFIED]` with explanation that existing login still works while verification proves email ownership.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to originating screen (`N12`, `N13`, `S27`, or `S2` if unauthenticated).
  2. `Send verification email` button (when unverified): Calls `POST /v1/auth/email/request-verification { email }`.
  3. `Verify now` button (when opened via `#token=...` deep link or manual token entry — **opening the link never auto-consumes the token via GET**): Calls `POST /v1/auth/email/verify { token }`, then refreshes `GET /v1/auth/email/status`.

---

### `S5` (with Step Frames `S6–S10`) — Onboarding Wizard *(1 Full Route + 6 Step Frames — Active #7)*
- **Purpose:** Single resumable wizard route (`S5`) that steps through the 10 backend onboarding questions (`GET /v1/onboarding`, `GET /v1/onboarding/questions`, `POST /v1/onboarding/answer`, `POST /v1/onboarding/skip`, `POST /v1/onboarding/finish`), saving progress after each step so users can quit or skip at any time and resume later from `N12` (`POST /v1/onboarding/restart`).
- **Visual & Content Description:**
  - Top bar: Segmented progress bar (`Step X of 10`), `Back` chevron (steps back 1 question), and `Skip for now` text action (`top-right`).
  - **Step 1 (`S5` Welcome Frame):** Title `"Let's calibrate STEER for your day"`, three silver glass summary rows (`Learns your routines`, `Prepares your morning briefing overnight`, `Always asks before sending, paying, or deleting`). Buttons: `Start setup` (→ Step 2) and `Skip for now` (`→ S11 Today` / `S12`).
  - **Step 2 (`S6` Role Frame — Question 1/2):** `"What do you mostly do?"` 2-column selectable glass tile grid (`Student`, `Employee`, `Business owner`, `Market trader`, `Freelancer`, `Teacher`, `Health worker`, `Tradesperson`, `Creator`, `Job seeker`, `Parent`, `Other`). **Crucial UX rule:** Selecting a role highlights relevant modules on `S11 Today`, `S27 Me`, and `S63 Tools`, but **never locks out** any module.
  - **Step 3–6 (`S7` Goals, Work Context & Priorities):** Multi-select silver-rimmed chips (`Money`, `Study`, `Shop`, `Clients & email`, `Schedule`, `Writing content`, `Habits & routines`, `Travel`, `Documents & forms`) + short optional context inputs (e.g., business/shop name `Musa Prints`, currency `NGN`).
  - **Step 7 (`S8` Quiet Hours & Briefing Time):** Interactive 24-hour monochrome silver dial (`From 22:00` to `To 06:00`) + `Morning briefing at 06:30` time selector + timezone chip (`Africa/Lagos`).
  - **Step 8 (Writing Voice & Tone):** Pick chips (`Friendly & direct`, `Warm & professional`, `Concise & formal`) saved to memory/preferences.
  - **Step 9 (`S9` Autonomy Preset):** Three stacked glass cards:
    - `Careful` (Shield icon): `"Prepares everything, asks before any change."`
    - `Balanced` (Recommended silver badge): `"Does routine prep alone, asks for anything important."`
    - `Hands-off` (Rocket icon): `"Most freedom. Sending, paying, publishing and deleting still always ask you."`
  - **Step 10 (`S10` Finished Frame):** Silver check emblem + summary card (`Remembered X things about you`, `Quiet 22:00–06:00`, `Briefing at 06:30`, `Autonomy: Balanced`).
- **Every Control, Exact Action & Destination:**
  1. `Next` primary button on each step: Calls `POST /v1/onboarding/answer` (`AnswerIn: { question_id, answer }`) and advances to `step + 1`.
  2. `Back` button on Steps 2–9: Returns to `step - 1` with previous answer pre-populated.
  3. `Skip question / Skip for now` button: Calls `POST /v1/onboarding/skip` (`SkipIn: { question_id }`) or defers wizard and navigates to `S11 Today` (`S12` empty state if first day).
  4. `Go to Today` primary button on `S10`: Calls `POST /v1/onboarding/finish` and navigates to `S11 Today`.
  5. `See what STEER knows` secondary link on `S10`: Navigates to `S29 What STEER knows (Memory)` with Back returning to `S11 Today`.

---

## 2. Area 2 — Today, Briefing, Tasks, Reminders & Activity

### `S11` — Today (Main Tab #1) & `S12` (Empty First-Day State Frame) *(Full Page — Active #8)*
- **Purpose:** Daily command center showing overnight work, urgent items awaiting approval, today's schedule/study/tasks, and immediate 1-tap access to **All Tools (`S63`)**, **People Messages (`S50`)**, **Chat (`S16`)**, and **Voice (`S99`)**.
- **Visual & Content Description (Demonstrated in `comparison-sample-preview.svg`):**
  - **Top Atmospheric Crown (`glow.crown`):** Platinum top glow fading into `#000000`.
  - **Header Row:** Left avatar badge (`D`) + `Bebas Neue` date kicker `SATURDAY 14 NOVEMBER` + `Space Grotesk` greeting `"Good morning, Dan"`. Right action cluster:
    - `People` pill button with unread count (`People · 3` → `S50 Messages`)
    - `Tools` pill button (`Tools` → `S63 All tools`)
    - `Notifications` bell icon button with unread dot (`🔔` → `S14 Notifications inbox`)
  - **Sync / Offline / Overnight Status Strip:**
    - Online normal: White/silver dot + `"STEER worked 6h 12m overnight · 9 actions · 2 need you"` (tapping opens `S30 While you slept`).
    - When `runtime.syncState.status === 'offline'`: Shows compact offline banner `"Offline · Showing saved tasks & lists. Changes sync when connected"` + `Sync details` link (`→ N16`).
    - When `syncConflicts().length > 0`: Shows high-contrast dashed banner `"X offline edits had a conflict — Review & recover"` (`→ N16`).
  - **Section `01 // WHILE YOU SLEPT` (Hero Glass Card):**
    - Summary prose from `api.latestBriefing()` (`GET /v1/briefing/latest`): *"Rent is due Monday and your balance covers it. Two client emails got draft replies. Your 10:00 moved to 11:30."*
    - Quick-link chips: `[3 Drafts → S79]`, `[Today's Plan → S42]`, `[2 Questions → S78]`.
    - Primary card link `Full briefing →` (`→ S13 Morning briefing`).
    - **Empty First-Day Variant (`S12`):** When `latestBriefing()` returns empty on Day 1, replaces the hero card with a dashed silver glass card: `"No briefing yet · Your first briefing arrives tomorrow at 06:30"` + primary button `"Make my first briefing now"` (`POST /v1/briefing/generate` → renders `S13`) + quick-setup chips (`[Add AI key → S28]`, `[Connect email → N18]`, `[Add a task → SH01]`).
  - **Section `02 // NEEDS YOUR APPROVAL` (Consequence-Safe Summary Cards, Count Badge `2`):**
    - Shows top `pending` items from `api.approvals('pending')` + `"Open queue →"` link (`→ S19`).
    - **Crucial Consequence-Review Rule:** Because `S11 Today` shows compact summary cards, it **never places a blind 1-tap `Approve` button beside a truncated email/action preview**. Instead:
      - Card 1 (`🔒 Send email reply to Amara · To: amara@client.com · Subject: Revised quote`): Buttons are **`Review & decide (S19) →`** (opens `S19` where the full untruncated sender, recipient, subject, body, and consequence precede `Approve & send`) and **`Edit draft (S20)`**.
      - Card 2 (`🔒 Record electricity bill · 14,500 · Due Monday`): Tapping opens `S19` focused on that item.
  - **Section `03 // TODAY'S FOCUS` (2-Column Bento + Quick Tasks):**
    - Left Bento Tile (`Event`): `"11:30 · Client call, Amara"` · `"Leave by 11:05"` → Tapping opens `S15 Event detail`.
    - Right Bento Tile (`Study` or `Tasks`): `"Exam in 6 days · Chapter 4"` · `"18 cards due"` → Tapping opens `S34 Study decks`.
    - Compact `Tasks & Reminders` strip below: Shows top 3 open tasks from `runtime.tasks()` (offline-capable SQLite mirror!) with 1-tap completion checkboxes (`runtime.completeTask(id)`), `"All tasks →"` (`→ N04`), `"Reminders →"` (`→ N06`), and `"+ Task"` (`→ SH01 Task editor sheet`).
  - **Docked Ask Bar + 5-Tab Bar (`Bottom`):**
    - Ask capsule: Left `+` button (opens `SH14 Attachment / Quick Scan picker`), text area `"Tell STEER anything…"`, right silver Microphone button (`→ S17` inline voice sheet, or long-press / full-screen toggle `→ S99 Voice chat`). Submitting text navigates to `S16 Chat` and executes `api.run(goal)`.

---

### `S13` — Morning Briefing Detail *(Full Page — Active #9)*
- **Purpose:** Read or listen to the full structured daily briefing (`GET /v1/briefing/latest` or specific briefing ID from `N07`) and jump directly to each referenced item.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today` (or `N07` if opened from history).
  2. `Listen · 1 min` pill button (`top-right`): Calls `ReplySpeaker` (`api.voiceSpeak(text)` if `natural_voice` is enabled, with automatic fallback to `expo-speech` phone voice; `mobile/src/voice/reply-speaker.ts`). Changes to `Stop` while playing; stops automatically if user leaves foreground.
  3. `"Top 3 today"` interactive rows:
     - Row 1 (`Call Amara at 11:30`) → Opens `S15 Event detail`.
     - Row 2 (`Approve electricity payment`) → Opens `S19 Approvals`.
     - Row 3 (`Revise Chapter 4`) → Opens `S34 Study decks` / `S35 Flashcard review`.
  4. `"Money"` summary card (`Spent 18,200 this week · 62% of budget`) → Tapping opens `S32 Money overview`.
  5. `"Shop"` alert card (`Flour runs out tomorrow · Order drafted for Kola`) → Tapping opens `S19 Approvals` (if draft order is pending) or `S25 Products & stock`.
  6. `"Overnight I..."` audit card (`Drafted 2 email replies`, `Moved 10:00 to 11:30`, `Checked 4 bills`) → Tapping `"See full timeline"` opens `S30 While you slept`.
  7. `History` bottom secondary button: Navigates to `N07 Briefing history`.
  8. `Make a new one` bottom button: Calls `POST /v1/briefing/generate` (requires online + AI key; if no AI key configured, prompts to open `S28 My AI keys` with return context).

---

### `N07` — Briefing History *(Full Page — Active #10)*
- **Purpose:** Browse past morning briefings (`GET /v1/briefing/history`) by date.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S13 Morning briefing`.
  2. Date search / month filter chips: Filters briefing list locally.
  3. Briefing row (`e.g., Fri 13 Nov · 06:30 · 4 highlights`): Opens `S13 Morning briefing` loaded with that briefing's ID.

---

### `S14` — Notifications Inbox *(Full Page — Active #11)*
- **Purpose:** Unified in-app notification center (`GET /v1/notifications`) with quiet-hours held-digest transparency and safe target resolution.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today` (or originating screen).
  2. `Mark all read` text button (`top-right`): Calls `POST /v1/notifications/read-all` and clears unread dots.
  3. Segmented filter: `All` · `Unread (3)` · `Held in Quiet Hours`.
  4. `Quiet hours held banner` (`"3 notifications held during quiet hours · 22:00–06:00"`): Includes `"Release held now"` (`POST /v1/notifications/flush`) and `"Quiet settings"` (`→ S31 Quiet hours and notifications`).
  5. Notification row tap:
     - Marks notification read (`POST /v1/notifications/{notification_id}/read`) and resolves target safely (**opening a notification never auto-approves, auto-joins, or auto-sends**; `SCREEN-MAP.md:144`):
       - Approval notification → `S19 Approvals`
       - Email reply notification → `N17 Email thread`
       - Low stock notification → `N30 Product detail` or `S25 Products`
       - Task/reminder notification → `N05 Task detail` or `N06 Reminders`
       - Support escalation notification → `S56 Support ticket` (re-verifies staff role on load)
       - If underlying record was deleted or permission revoked → Opens `SH21 Notification Target / Removed Record Sheet` and falls back to parent list.

---

### `S15` — Event Detail with Leave-By *(Full Page — Active #12)*
- **Purpose:** Inspect a calendar event (`GET /v1/calendar/events/{event_id}`), STEER's meeting preparation brief, travel/leave-by calculation (`POST /v1/calendar/leave-now/check` / `GET /v1/travel/route`), and participant context.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today` or `S42 Calendar day`.
  2. `"Brief from STEER"` card: Displays meeting talking points and `"Open related document / quote"` chip (`→ N11 Document detail`).
  3. `"Getting there & Leave-by"` card: Shows calculated departure time (`Leave by 11:05 · 22 min drive`) + weather chip (`→ S64 Look-ups`) + `"Remind me at 10:55"` button (creates a deadline watcher in `N06` via `POST /v1/watchers` and shows confirmation toast).
  4. `"People"` card (`Amara · Last spoke 3 days ago`): Tapping opens contact sheet (`SH06`) or `S46 Contacts`; `"Message Amara"` icon opens `S71 Message composer` pre-filled with Amara.
  5. `Edit / Reschedule` button: Opens `SH03 Event Editor Sheet` pre-populated with this event (`PATCH /v1/calendar/events/{event_id}` or offline sync queue for `events` table).
  6. `Cancel event` destructive button: Opens confirmation sheet (`S72` variant); on confirm deletes event (`DELETE /v1/calendar/events/{event_id}` or `store.queue(scope, { table: 'events', rowId, op: 'delete' })`) and returns to `S42`/`S11`.

---

### `S30` — While You Slept (Activity Timeline) *(Full Page — Active #13)*
- **Purpose:** Chronological audit log (`GET /v1/activity`) of every action STEER took, drafted, or was blocked from taking by `S22 Autonomy rules`.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today` or `S27 Me`.
  2. Filter chips: `All` · `Overnight` · `Needs You` · `Blocked by Rules`.
  3. Timeline item tap: Opens `N09 Run / Activity Detail` for that run/event, or jumps directly to the created artifact (`S19` for pending approval, `N17` for email thread, `S42` for moved calendar event, `S47` for found opportunities).
  4. Blocked item row (`"Wanted to post your promo, but Content is set to Draft"`): Includes `[Rules → S22]` chip so the user can adjust the area's autonomy slider if desired.

---

### `S78` — STEER's Questions for You *(Full Page — Active #14)*
- **Purpose:** Answer clarifying questions STEER queued during overnight or background work (`GET /v1/questions`, `POST /v1/questions/{id}/answer`, `POST /v1/questions/{id}/dismiss`) so blocked tasks can finish safely.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today`.
  2. Question Card quick-reply chips (e.g., `[GTBank]`, `[Opay]`, `[Yes, draft it]`): Tapping populates or submits the answer (`POST /v1/questions/{id}/answer`).
  3. Custom answer text field + `Answer` primary button: Submits typed answer; if the resulting action is consequential (e.g., drafting a reminder or payment), shows link to the created draft/approval (`→ S19` or `S79`).
  4. `Not now` / `Dismiss` button: Calls `POST /v1/questions/{id}/dismiss` and archives the question.
  5. Empty state (`"Nothing to answer"`): Button `"Back to Today"` (`→ S11`).

---

### `N04` — Tasks and Lists *(Full Page — Active #15)*
- **Purpose:** Full manual and offline-capable task and checklist manager backed directly by `SQLiteStore` (`tasks` and `lists` sync tables in `mobile/src/offline/store.ts` and `mobile/src/runtime.ts:163–179`).
- **Visual & Content Description:**
  - Header: `Back`, title `"Tasks & Lists"`, offline sync indicator pill (`Synced`, `Syncing…`, `Offline · 2 pending`, or `1 Conflict → N16`), `+ New` button.
  - Segmented switch: `Tasks` (with filter chips `Open · Due Today · High Priority · Completed`) | `Lists` (checklists like `Packing`, `Shop supplies`, `Groceries`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today`, `S63 Tools`, or originating screen.
  2. `Sync status / Conflict pill` (`top-right`): Opens `N16 Offline sync and conflict recovery`. **Why:** Tasks and lists are part of the 13-table offline SQLite sync engine; users need immediate visibility when an offline edit is queued or archived as a conflict.
  3. `Checkbox` on each task row: Calls `runtime.completeTask(id)` (writes to `local_rows` + `sync_outbox` and triggers background `runtime.refresh()`). Works 100% offline under an active lease!
  4. Task row tap: Navigates to `N05 Task / list item detail`.
  5. `+ New task / list` floating button: Opens `SH01 Task / List Editor Sheet` (calls `runtime.createTask(title, notes)`).

---

### `N05` — Task / List Item Detail *(Full Page — Active #16)*
- **Purpose:** View and edit a single task or list (`row(scope, 'tasks', id)`), inspect its sync/version status, and open linked events or documents.
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `N04 Tasks and lists` (prompts keep/discard if unsaved edits exist).
  2. `Title`, `Notes`, `Priority` (`Low / Medium / High`), `Due date/time` fields: Editable inline; `Save` calls `runtime.write('tasks', id, payload)` and returns to `N04`.
  3. `Mark complete / Reopen` button: Updates `status: 'done' | 'open'` via `runtime.write(...)`.
  4. `Set reminder` button: Opens `SH02 Reminder / Snooze Sheet` linked to this task (`→ N06`).
  5. `Related item` chip (if linked to an `S15` event, `N11` document, or `N17` email): Navigates to that record.
  6. `Delete task` destructive button: Opens confirm sheet; queues `op: 'delete'` in `SQLiteStore` and returns to `N04`.

---

### `N06` — Reminders and Watches *(Full Page — Active #17)*
- **Purpose:** Manage time-based deadline reminders/watchers (`GET /v1/watchers`, `GET /v1/watchers/upcoming`, `POST /v1/watchers`, `GET/PATCH/DELETE /v1/watchers/{watch_id}`) and opportunity condition watches (`GET/POST /v1/opportunities/watches`, `PATCH /v1/opportunities/watches/{watch_id}`).
- **Every Control, Exact Action & Destination:**
  1. `Back` button: Returns to `S11 Today` or `S63 All tools`.
  2. Segmented control: `Upcoming Reminders` (`/v1/watchers/upcoming`) · `All Watchers` (`/v1/watchers`) · `Opportunity Watches` (`/v1/opportunities/watches`).
  3. `Check due now` header icon button: Calls `POST /v1/watchers/check`.
  4. Reminder / Watcher row actions:
     - `Resolve / Done` button: Marks watcher resolved (`POST /v1/watchers/{watch_id}/resolve` with `{ advance_recurring: true }`).
     - `Snooze` button: Opens `SH02 Reminder / Snooze Sheet` (`POST /v1/watchers/{watch_id}/snooze { until }`).
     - `Delete` action: Confirms and calls `DELETE /v1/watchers/{watch_id}`.
     - Row tap: Opens linked entity (`N05` task, `S15` event, `S26` debtor, `N17` email) or `SH02` editor (`PATCH /v1/watchers/{watch_id}` or `PATCH /v1/opportunities/watches/{watch_id}`).
  5. `+ New reminder / watch` button: Opens `SH02 Reminder / Snooze Sheet` (`POST /v1/watchers` or `POST /v1/opportunities/watches`).
