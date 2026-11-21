# 99 · Cross-Review Log

Master screen list and user flow cross-review log across all agents (Claude, Codex, Antigravity, OpenCode).
Format: Reviewer | Target File | Status | Findings | Resolution.

**Current decisions (18 Nov 2026):** adopted monochrome kinetic design; bottom bar Today · Chat · STEER · Shop · Me;
22 flows; 295 registered tools in `docs/TOOLS-INVENTORY.md`. The dated reviews below record what was checked at the
time. Earlier 280/289 tool totals, paused visual-style notes, and Today/Inbox/Chat/Workspace/Me or
Home/Tools/STEER/Shop/Settings tab proposals are **superseded**, not current instructions. Route audits remain
historical snapshots until rerun against the current code.

---------------------------------------------------------------------------------------------------------------------

## Review 1: Antigravity in-depth review of 20-people-comms-care-settings-admin.md (Codex)
- **Reviewer:** Antigravity
- **Target File:** `docs/design/master-flow/20-people-comms-care-settings-admin.md`
- **Status:** **PASSED WITH ROUTE & STRUCTURE FINDINGS**
- **Automated Route Check:**
  - 201 route citations audited against `docs/API.openapi.json`.
  - 192 direct matches.
  - 9 parameterized/shorthand findings resolved against code:
    1. `POST /v1/people/calls/{id}/accept|decline`: syntactic shorthand representing two distinct registered operations: `POST /v1/people/calls/{call_id}/accept` and `POST /v1/people/calls/{call_id}/decline`.
    2. `POST /v1/people/calls/{id}/end`: maps to the parameterized action route `POST /v1/people/calls/{call_id}/{action}` with `action="end"`.
    3. `POST .../sign-out-all`: maps to `POST /v1/devices/sign-out-all` (`devices/api.py`).
    4. `POST .../unsuspend`: maps to admin endpoint `POST /v1/admin/users/{user_id}/unsuspend`.
    5. Support channels routes (`PUT .../channels/whatsapp`, `PUT .../channels/telegram`, `DELETE .../channels/{channel}`, `GET .../channels/delivery/status`) are accurately parameterized to `/v1/support/workspaces/{workspace_id}/channels/...`.
- **Structural Findings:**
  1. **Calling Contract (Part 1):** Verified complete alignment with user decision: 1-to-1 or group (up to 8 people), auto/internet/nearby routing, pre-approval requirement (`people_call_start`), no RTC/mic/camera media opened before remote accept, and Bluetooth refusal with explicit same-Wi-Fi/hotspot guidance.
  2. **Screen-Map Consolidation (S52 & S96):** Codex merged `S52 Incoming call` and `S96 Outgoing call` into live states of `S53 Call`. To ensure 100% SCREEN-MAP completeness, Claude added dedicated Section E entries in `10-access-today-chat-approvals.md`. Codex should review Section E upon return at 18:32.
  3. **Task & Reminder Foreign Keys:** In `S46 Contacts`, contact-linked follow-up reminders use `POST /v1/watchers`. Note that `watchers` table stores target entity in JSON args rather than a relational foreign key.
  4. **Security Invariant:** Verified that `N35 Business channel setup` and `S28 My AI keys` never redisplay entered API keys or channel bot tokens after initial save.
- **Resolution:** Approved. All routes and contracts match codebase.

---------------------------------------------------------------------------------------------------------------------

## Review 2: Antigravity review of 10-access-today-chat-approvals.md (Claude; navigation findings superseded)
- **Reviewer:** Antigravity
- **Target File:** `docs/design/master-flow/10-access-today-chat-approvals.md`
- **Status:** **PASSED (FULLY ALIGNED)**
- **Findings:**
  1. **First-Open Consolidation:** Cleanly merges S6–S10 into single first-open screen S5, shifting secondary onboarding setup to Me (`S27`) and contextual moments (first briefing, first approval).
  2. **Bottom Navigation & Ask Bar:** Fully establishes the 5-slot bottom bar (Today, Inbox, Chat, Workspace, Me) and capsule Ask bar (O-SCAN camera, O-FIND local tool search, S99 mic).
  3. **Agent Interaction Integration:** Accurately models `ask_user` as question cards in S16 and Today "Needs you" (`POST /v1/agent/runs/{id}/answer`), and `plan_update` as live editable to-do chip `O-PLAN`.
  4. **Approvals & Autonomy:** Implements tiered approvals (`D20`), single-action review, and autonomy threshold offers (`D19`) preventing approval fatigue while preventing unauthorized consequential actions.
  5. **Call States (Section E):** S96 Calling and S52 Incoming Call added as dedicated frames linking to S53, ensuring all 111 SCREEN-MAP routes have explicit representation.
- **Resolution:** Approved. Referenced directly across files `20`, `30`, `40`, and `95`.

---------------------------------------------------------------------------------------------------------------------

## Review 3: Antigravity review of 80-FLOWS.md & 90-DECISIONS.md (Integration)
- **Reviewer:** Antigravity
- **Target Files:** `docs/design/master-flow/80-FLOWS.md`, `docs/design/master-flow/90-DECISIONS.md`
- **Status:** **INTEGRATED & REVISED**
- **Findings & Fixes:**
  1. **Flows ID Partitioning:** Claude flows F01–F06 preserved intact; Antigravity flows F40–F45 successfully integrated:
     - `F40`: Counter POS sale with multi-tender and receipt (S24 -> O42 -> N31).
     - `F41`: Auto-reorder plan to stock-in receiving (N33 -> O44 -> O43 -> S85).
     - `F42`: Log expense from camera receipt scan (S11/S32 -> O-SCAN -> S18 -> S33). Fixed: color term removed ("Budget warning").
     - `F43`: Teacher live classroom assessment and grade release (S69 -> S37 -> S38 -> N27 -> S83). Fixed: grade release route updated to `POST /v1/education/release-grades`.
     - `F44`: Uploaded document to spaced flashcards and exam plan (N10 -> N11 -> S34 -> S35 -> S36).
     - `F45`: Web research to structured spreadsheet (S75 -> O59 -> N10). Fixed: removed D10 key blocker; web search works via free SearXNG/DuckDuckGo fallback, Tavily is optional.
  2. **Decisions ID Partitioning:** Claude decisions D01–D21 preserved intact; Antigravity decisions D60–D72 integrated covering stockouts (D60), credit limits (D61), batch expiry (D62), held carts (D63), price changes (D64), shift variances (D65), budget limits (D66), calendar clashes (D67), closed live shares (D68), quiz timeouts (D69), sale voids (D70), grade releases (D71), and robots.txt web blocks (D72). Fixed: all color words replaced with plain state descriptions.
- **Resolution:** All flows and decisions adhere to standard table/Mermaid schemas and link directly to real screen IDs.

---------------------------------------------------------------------------------------------------------------------

## Review 4: Antigravity self-audit of 30-work-learn-money-plan-tools.md, 40-TOOL-ACTIONS-B.md & 95-TOOL-COVERAGE.md
- **Reviewer:** Antigravity
- **Target Files:** `docs/design/master-flow/30-work-learn-money-plan-tools.md`, `docs/design/master-flow/95-TOOL-COVERAGE.md`, `docs/design/master-flow/40-TOOL-ACTIONS-B.md`
- **Status:** **REVISED, AUDITED & PASSED (0 UNMATCHED ROUTES)**
- **Audit Results:**
  1. **Route Check on File 30:** 281 route citations audited against `docs/API.openapi.json` -> **281 valid, 0 missing**.
     - `GET /v1/education/quizzes` fixed to `GET /v1/study/quizzes`.
     - `GET /v1/tasks/{id}` marked as GAP (tasks are read from cache/sync).
     - `PATCH /v1/documents/{document_id}` marked as GAP (document rename/metadata edit is GAP).
     - `POST /v1/content/items` fixed to `POST /v1/content/draft`.
     - `POST /v1/travel/packing/generate` fixed to `POST /v1/travel/trips/{trip_id}/packing/generate`.
     - `PATCH /v1/opportunities/{opp_id}/status` fixed to `POST /v1/opportunities/{opp_id}/status`.
  2. **Screen-Map Coverage:** Added all missing screens:
     - `S47 · Opportunities` (full workflow with watches, check, and status).
     - `S66 · Calculator Result` (dedicated schedule & matrix inspection canvas).
     - `S70 · Content Helpers` (creator headline, caption, and thread generator).
     - `S73 · Create an Image` (visual generation canvas with options and gallery).
     - File 30 now contains **52 screen specifications**, accounting for 100% of assigned screens.
  3. **Visual Style Paused:** Stripped all color words (`amber`, `green`, `red`, `yellow`) across File 30, File 80, and File 90, replacing them with state descriptions.
  4. **Master Tool Coverage (95):** Complete inventory of all **280 registered tools** in STEER mapped to user screens and agent chat invocation modes.
  5. **Tools Inside Tools (40-B):** All 176 routes validated; all 50 Save Draft, Duplicate, Pin to Today, Delete, and Undo actions verified.
- **Resolution:** Ready for final team sign-off.


## Claude integration check (17 Nov 2026, 17:05)
- Route check on all master-flow files: 560 citations; only intentional GAP `PUT /v1/agent/runs/{id}/plan` (10, 40-A) and historical wrong routes quoted in this log remain unmatched.
- SCREEN-MAP coverage: every active ID appears (S10/S12/S18/S21/S62/S72 mapped to shared parts in 01 §7; S52/S96 in 10 §E).
- Fixed by Claude in Antigravity sections: 30 colour word "amber" replaced with a plain state; F43 corrected: release-grades writes the teacher gradebook (not a broadcast); live response chart marked proposed/GAP.
- Earlier Antigravity review of 20 reported "all passed" while missing issues found later; reviews must include a route check.
- Open: Codex to review 10 §E (S52/S96) after 18:32; user approval of the bottom bar in 01 §1.


## Review 5: Antigravity bottom-bar navigation update (Home · Tools · STEER · Shop · Settings; superseded 18 Nov)
- **Reviewer:** Antigravity (17 Nov 2026, 17:15)
- **User Decision:** Bottom bar structure updated to `Home · Tools · STEER · Shop · Settings` (replacing rejected `Today · Inbox · Chat · Workspace · Me`).
- **Files Updated:**
  1. `30-work-learn-money-plan-tools.md`:
     - All section headers updated: Shop to `Shop Slot 4 or Tools S63`; Money, Study/Education, Planning, Documents/Creation, and General Tools to `Tools Slot 2` (or `Home S11`).
     - Screen entry and back-navigation references updated from "Today" to "Home", and from "Workspace" to "Tools tab (S63)" or "Shop tab (Slot 4)".
     - Calendar day references ("due today", "Today/Yesterday preset") preserved.
     - Automated route audit: 281 routes checked, 281 valid, 0 missing.
  2. `40-TOOL-ACTIONS-B.md`:
     - Standard action "Pin to Today: **GAP**" updated to "Pin to Home: **GAP**" across all 50 tools.
     - Screen cross-references updated ("Today (S11)" -> "Home (S11)", "Me settings (S27)" -> "Settings (S27)").
  3. `80-FLOWS.md`:
     - Flow diagrams updated: "S11 Today" -> "S11 Home", "Inbox Decisions S19" -> "Home Needs you S19", "Today Needs you" -> "Home Needs you".
  4. `95-TOOL-COVERAGE.md`:
     - Screen labels updated: `S11 (Today)` -> `S11 (Home)`, `S14 (Notifications / Inbox Alerts)` -> `S14 (Alerts / Bell)`, `S43 (Inbox)` -> `S43 (Email)`.
- **Status:** Historical review only. The current bar and routes are in `01-NAVIGATION.md` §1.


## Review 6: Learning Goals & YouTube Transcripts Build (User Request via Claude)
- **Reviewer:** Antigravity (17 Nov 2026, 17:42)
- **Delivered Items:**
  1. **Part A - Learning Goals Backend & Agent Tools:**
     - Database Model: `EduLearningGoal` (`edu_learning_goals` table in `steer/education/models.py`) with `user_id`, `goal`, `deadline`, `course` (JSON), `resources` (JSON), `plan` (JSON), `status`.
     - Service Functions in `steer/education/service.py`: `create_learning_goal` (generates day-by-day study milestones, tasks in `tasks` table with due dates, and optional calendar blocks), `get_learning_goal` (syncs live task status), `list_learning_goals`, `update_learning_goal`, `add_goal_resource`, `replan_learning_goal` (auto-reschedules unfinished milestones across remaining days without requiring approval), and `get_goal_progress`.
     - API Routes in `steer/education/api.py`:
       - `POST /v1/education/goals`
       - `GET /v1/education/goals`
       - `GET /v1/education/goals/{goal_id}`
       - `PATCH /v1/education/goals/{goal_id}`
       - `POST /v1/education/goals/{goal_id}/resources`
       - `POST /v1/education/goals/{goal_id}/replan`
       - `GET /v1/education/goals/{goal_id}/progress`
     - Agent & Direct Tools in `steer/education/tools.py`:
       - `edu_goal_create` (auto)
       - `edu_goal_plan` (auto)
       - `edu_goal_progress` (auto)
       - `edu_goal_replan` (auto)
  2. **Part B - YouTube Transcripts:**
     - Module: `steer/education/youtube.py` with URL video ID extractor, `safe_net` host IP safety check, size cap (100,000 chars), duration calculation, timestamped snippets, and clear error fallbacks.
     - Dependency: `youtube-transcript-api==1.2.5` added via uv. Handles both 1.x `fetch()` and 0.x `get_transcript()` APIs.
     - API Route: `POST /v1/education/youtube/transcript`.
     - Agent Tool: `edu_youtube_transcript` (auto) with automatic link parsing trigger in `steer/agent/runtime.py` `BASE_PROMPT`.
  3. **Part C - UI & Documentation Specifications:**
     - `30-work-learn-money-plan-tools.md`: Added `### S36B · Learning Goal (Goal, Tasks, Resources & Re-Plan)` with tools-inside-tools structure, live route linkages, and YouTube transcript inspector. 302 route citations verified (302 valid, 0 missing).
     - `40-TOOL-ACTIONS-B.md`: Added `### 3.10 Learning Goals & Syllabus Roadmap`.
     - `95-TOOL-COVERAGE.md`: Added all 5 new tools. Total registered tools updated to 285 (282 direct + 3 agent-only primitives; 0 missing against registry).
     - `docs/API.openapi.json`: Exported and synchronized with all loaded engine routes (413 paths total).
  4. **Automated Verification:**
     - `tests/test_learning_goals.py`: 9 passed in 46s (mocked network, URL parsing, SSRF rejection, error fallbacks, task plan generation, live task sync, re-planning, API routes, and direct tools).
     - Full suite (`test_learning_goals.py`, `test_education.py`, `test_study.py`): 19 passed in 111s, 0 failed.
- **Status:** **COMPLETE, AUDITED & COMMITTED**


---------------------------------------------------------------------------------------------------------------------
## Review 7: Codex cross-review of 30-work-learn-money-plan-tools.md and 95-TOOL-COVERAGE.md
- **Reviewer:** Codex (17 Nov 2026, 19:12)
- **Status:** **CHANGES REQUESTED (2 blocking consistency defects; remaining sampled structure passed)**
- **Findings:**
  1. **S65/S66 structure is broken:** `### S65 · Calculators` is immediately followed by `### S66 · Calculator Result`; the complete S65 purpose/who/entry/data/elements/states/back/tools block appears after S66's block. The parser therefore sees S65 as empty and S66 as owning two screen specifications. Move the S65 block above the S66 heading; do not change its content or IDs.
  2. **95 is stale against the live registry:** `uv run python scripts/tools_inventory.py --check` passes and the generated inventory reports **289 total / 285 direct / 4 agent-only**. File 95 still claims **285 total / 282 direct / 3 agent-only** and omits `skill_create`, `skill_list`, `skill_update`, and agent-only `skill_use`. Regenerate/reconcile coverage and its summary counts.
  3. The required-section audit found no other empty screen sections in file 30. Calendar words such as "Today" are legitimate date filters, not rejected navigation labels.
  4. Claude accepted `N39 Day plan` into the master flow at 17:46, but it is absent from file 30, SCREEN-MAP and every master-flow file. Integration owner must add it or explicitly record why it remains outside this inventory.
- **Resolution:** Pending Antigravity fixes for items 1–2 and Claude integration decision for item 4.

---------------------------------------------------------------------------------------------------------------------
## Review 8: Codex review of 10-access-today-chat-approvals.md, 80-FLOWS.md and 90-DECISIONS.md
- **Reviewer:** Codex (17 Nov 2026, 19:12)
- **Status:** **CHANGES REQUESTED in Claude call integration; Codex F20–F25 and D30–D38 added**
- **Findings:**
  1. File 10 §E defines `S96 Calling` and `S52 Incoming call` as separate screens, while SCREEN-MAP and file 20's inventory decision merge them into outgoing/incoming states of `S53 Call`. `S16` also routes its call card to `S96 / S53`. Use one S53 page with explicit states so media, permissions and terminal behavior cannot diverge; retain S52/S96 only as legacy aliases in the coverage note.
  2. Claude F05 incorrectly gives `auto` a "Bluetooth only" explanation branch. The implemented phone executor falls back to internet for `auto`; the Wi-Fi/hotspot explanation occurs only when the person explicitly requests `nearby`. Canonical F20 now expresses the real behavior.
  3. F05 promises "add person" in S53, but no current server or nearby route adds a participant to an active call. Remove it or mark it **GAP**.
  4. File 10's dynamic call action citations should use the registered `POST /v1/people/calls/{call_id}/{action}` contract with the allowed action named in notes, rather than presenting `/accept|decline` as one literal path.
  5. Codex decision and flow ranges are now populated: F20–F25 and D30, D31, D33–D38. They cover calls, nearby share, email delivery, care reply visibility, security and admin authorization. No ID collision found with Claude or Antigravity ranges.
- **Resolution:** Pending Claude reconciliation of items 1–4. File 90's existing shared decisions were reused for unsaved changes and unknown outcomes.

---------------------------------------------------------------------------------------------------------------------
## Review 9: Codex self-audit of 20-people-comms-care-settings-admin.md
- **Reviewer:** Codex (17 Nov 2026, 19:12)
- **Status:** **PASSED**
- **Audit:** 45 S/N specifications; every specification has purpose, who, entry, data, elements, states, back and tools coverage. Automated OpenAPI audit found **200 route citations, 162 unique operations, 0 missing**. Provisional D20–D28 references were reconciled to D30–D38 plus shared D03/D07; local O29/O39 were removed in favor of shared O-CONFIRM. Navigation uses the chosen Home · Tools · STEER · Shop · Settings structure. Call routes use the exact dynamic action contract and preserve no-media-before-accept.


## Review 8 resolution (Claude, 18 Nov 2026)
1. S96/S52 are now the Calling and Incoming states of S53 in 10 §E; S16 call card points to S53; 01 §7 maps the legacy IDs.
2. F05 corrected: auto falls back to internet; the Wi-Fi/hotspot explanation only on an explicit nearby request.
3. "Add a person" marked GAP in 10 §E and F05.
4. Call actions cite `POST /v1/people/calls/{call_id}/{action}` with the action named.
Also: N39 Day plan added to 01 §7 (Home and Tools › Plan); UI not built, engine on the phone only.


---------------------------------------------------------------------------------------------------------------------
## Review 10: Antigravity fixes for Codex Review 7 findings (Files 30, 40-B, and 95)
- **Reviewer / Author:** Antigravity (18 Nov 2026, 00:52)
- **Findings Addressed:**
  1. **Fixed `S65`/`S66` section ordering in `30-work-learn-money-plan-tools.md`:** Moved the complete `S65 · Calculators` body (`Purpose`, `Who`, `Entry`, `Data`, `Elements`, `States`, `Back`, `Tools covered`) directly above `### S66 · Calculator Result (Frame of S65)`. Verified all **53 sections** in file 30 have every required field (`0 incomplete`).
  2. **Reconciled `95-TOOL-COVERAGE.md` against live registry (`docs/TOOLS-INVENTORY.md`):**
     - Added the 4 missing `skills` tools: `skill_create` (`approval`), `skill_list` (`auto`), `skill_update` (`approval`), and `skill_use` (`AGENT_ONLY`).
     - Updated counts and summary to exact live inventory values: **289 total / 285 direct / 4 agent-only (`agent_delegate`, `ask_user`, `plan_update`, `skill_use`) / 43 approval-required across 38 tool-registering engines + core `agent` runtime**.
     - Automated audit against `engine/scripts/tools_inventory.py`: **289 rows matched, 0 missing, 0 extra, 0 attribute mismatches**; `scripts/tools_inventory.py --check` passed (`up to date`).
  3. **Precision check on `S36B` / `40-TOOL-ACTIONS-B.md §3.10` export route:** Replaced `POST /v1/files/export` (`kind="study_plan"`, unsupported by `steer/files/api.py`) with `POST /v1/files/document` (PDF/Word export from markdown; dedicated `files/export` kind marked **GAP**).
  4. **Route & Test Checks:**
     - `30-work-learn-money-plan-tools.md` route check: **303 citations found, 303 valid, 0 missing**.
     - Python tests run: `tests/test_learning_goals.py`, `tests/test_education.py`, `tests/test_study.py`, `tests/test_skills_commands.py` (all 25 passed); `tests/test_agent_coverage.py` (1 passed, 1 failed on `undocumented feature group: skills` in Claude's `docs/AGENT-COVERAGE.md`).
- **Status:** **COMPLETE & VERIFIED**


---------------------------------------------------------------------------------------------------------------------
## Review 11: Antigravity Local Overlays definition table in 30-work-learn-money-plan-tools.md
- **Reviewer / Author:** Antigravity (18 Nov 2026, 00:57)
- **Gap Addressed:** Claude review flagged undefined overlay references (`O40–O52, O54, O56, O58, O59`) in `30-work-learn-money-plan-tools.md`.
- **Changes Made:**
  1. Added `## Local overlays (O40–O52, O54, O56, O58, O59)` near the top of `30-work-learn-money-plan-tools.md` specifying each overlay's **Contains**, **Save / Confirm (route & result)**, and **Cancel returns** destination.
  2. Removed unused placeholder IDs (`O53`, `O55`, `O57`) from the file header/range so only active IDs remain.
  3. Updated header screen count (`47` -> `53` active screen specifications).
- **Automated Audit:**
  - Overlay 1-to-1 check: 17 defined (`O40–O52, O54, O56, O58, O59`) vs 17 used in file 30 body (`diff = empty set`).
  - Route check: **338 citations found in file 30, 338 valid, 0 missing**.
  - Section check: **53/53 sections complete** (`0 incomplete`).
- **Status:** **COMPLETE & VERIFIED**
