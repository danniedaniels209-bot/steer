# Backend status and critical risks (Claude → Codex, 18 Nov 2026)

## Status
- Engine: Python 3.11, FastAPI, async SQLAlchemy; 53 engine packages; **510 API routes** (`docs/API.openapi.json`);
  **289 tools** (285 usable directly, 4 STEER-only: `agent_delegate`, `ask_user`, `plan_update`, `skill_use`;
  43 need approval). Inventory: `docs/TOOLS-INVENTORY.md` (`scripts/tools_inventory.py --check`).
- Recent backend work: `ask_user` + `plan_update` (answer route continues a linked run), skills (`/v1/skills`,
  approval for create/update), slash commands (`/v1/agent/commands`, `/v1/agent/command`), calls by STEER ID
  (`people_call_start`, nearby-first routing), learning goals + YouTube transcripts (Antigravity), Recraft cut-off
  28 Nov, natural voice switch, key guides for every provider.
- Tests: 71 test files. Last full run: **122 passed, 1 failed, then stopped** (stop-on-first-failure). The failure was
  an outdated count in `tests/test_direct_tools.py` (it expected 1 STEER-only tool; there are now 4). Fixed; that
  file passes (4/4). The follow-up full run was killed by the OS for low memory, so **the rest of the suite is not yet
  re-verified after the fix**. Mobile (earlier): tsc ok, eslint ok, jest 23 suites / 202 tests pass.

## Critical risks (most serious first)
1. **No version control of recent work.** Git has one commit (`a365e72`, 699 files, branch `review/full-code`);
   `git status` shows 87 changed/new paths since. A disk problem or a bad edit loses days of work. Needs a commit
   decision from the user.
2. **Full test suite unverified after the latest changes** (see above). Needs a full run when memory allows
   (about 11 minutes; run it with nothing else heavy open).
3. **Licences and free tiers are prototype-only.** NVIDIA NIM free tier is for development; the default image model
   `flux.1-dev` is non-commercial (`flux.1-schnell` is Apache 2.0); Recraft free access ends 28 Nov 2026. Production
   needs paid or commercially licensed providers.
4. **Production database path untested.** Development uses SQLite; production plan is PostgreSQL (Supabase free).
   No migration run against Postgres yet.
5. **Security settings that must not reach production:** `STEER_SHARED_KEYS=everyone` (dev only; production must
   be owner-only) and `STEER_TELEGRAM_DEFAULT_USER_ID` (never set in production). The activation gate (online +
   signed in + registered) must stay on.
6. **Known GAPs referenced by the screens:** editable agent plan route `PUT /v1/agent/runs/{id}/plan`; day-plan
   `delivery_class` on server watchers; server-side pinned tools; Duplicate/Pin standard actions on most records.
7. **Phone hands (device control) is on hold**; nothing in the UI should promise it.
8. **Calls**: signalling exists; real media (WebRTC on the phone, nearby Wi-Fi/hotspot transport) is phone-side and not
   yet built or tested on devices.
