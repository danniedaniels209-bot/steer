# STEER handoff: what is done and what remains

**Read this first if you are a Claude (or other agent) picking up STEER work.** It is kept up to date by the
agent working on the owner's PC so work can continue on GitHub if that PC goes off.

Last updated: 2026-12-01 by OpenCode. Latest commit on `main`: see `git log -1`.

## Rules (from the owner, never break them)

- Never put API keys, passwords or tokens in the repo, a commit, an issue or a log. Keys live only on the server
  (Render environment) and in the owner's private folder, never on GitHub.
- Never type or enter the owner's keys or passwords into any app or site. The owner enters keys themselves.
- UI: no emoji, no invented sample data or real people's names, the misty-grey theme with orange, plain English.
  No internal jargon in settings (no "smart / fast / embed", routes, priorities or raw IDs shown to people).
  A tap in a list only selects; saving needs an explicit button.
- Anything that leaves STEER (messages, emails, posts) shows the exact content and waits for the person's OK.
- Never remove the approved onboarding. Do not redo the approved screen set; fix and improve within it.
- The server deploys **manually** (Render, `autoDeployTrigger: off`). Do not deploy without the owner saying so.
- Run before saying anything is done: `cd mobile && npx tsc --noEmit && npx expo lint && npx jest`, and the
  relevant `cd engine && uv run pytest -q tests/<file>.py`.
- Commits end with the attribution lines already used in `git log` on this repo.

## Where things are

- `engine/`: FastAPI server (Python, `uv`). Deployed on Render as `steer-engine`. See `docs/DEPLOYMENT.md`.
- `mobile/`: Expo SDK 58 / React Native app. Routes in `mobile/src/app/`. See `README.md` for releases.
- APK builds: GitHub Actions workflow `.github/workflows/android-release.yml` (run it manually; it uploads the APK
  as a build artifact). Version lock and update steps: `README.md` → "The version lock".

## Done in this session (2026-12-01): image settings, app 1.1.1

| Area | What |
|---|---|
| Engine `imagegen/service.py` | Images now run **only on the person's own key** on the service they choose (`nim` = NVIDIA, `openrouter`). STEER's shared keys are never used for image work. Any model ID is accepted (NVIDIA: `black-forest-labs/<id>` unless a slash is given; OpenRouter: exactly as typed). **Recraft is gone** (no default, no curated entry, no free-until logic, no special case). An explicit caller model is honoured exactly. Otherwise the saved service + model ID is used; if that fails and fallback is on, the other service is tried with its own saved model **and** the person's key there. |
| Engine `llm/prefs.py` | New per-account image columns: `image_provider`, `image_models` (per service), `image_keys` (pinned key ID per service), `image_fallback`. `image_model_nim` / `image_key_nim` style flat fields are accepted too. `smart` / `fast` / `embed` routing untouched. |
| Engine `imagegen/api.py` | `/v1/images/options` returns both services with suggested IDs, key note, and this account's saved image preferences. |
| Mobile `src/me/aiImages.tsx` (route `src/app/me/ai/images.tsx`) | Me → My AI → **Image models**: service chips, model ID field with suggestions + validation, key picker per service, "Use for all AI work" (promotes the key, restores its old priority when switched back), fallback switch, reset. |
| Mobile `src/app/make/image.tsx` | Leaving the model blank uses the saved settings (and their fallback); typing one overrides that request. |

Tests: engine `test_imagegen.py` + `test_image_prefs.py` (20 passed), with `test_ai_prefs.py` 29 passed; files /
documents / education / provider-key suites 68 passed. Mobile: `tsc` clean, lint 0 errors (2 pre-existing
`_layout.tsx` import warnings), jest 326 passed / 5 skipped.

**Not deployed.** Until the engine is deployed, the live server returns no `providers` / `preferences` block and
silently ignores the new `image_*` fields, so the phone's Image models screen cannot save anything yet. Image
generation itself still works from the phone (blank model -> the server's existing default).

## Done in this session (2026-11-25), all pushed to `main`

| Commit | What |
|---|---|
| `7a8bac5` | **AI page rebuilt** (`mobile/src/me/screens.tsx` → `MyAIScreen`, `ModelChooser`): one AI for everything (saves the same model to smart and fast), friendly model names, provider tabs, "Free models only" (on by default for OpenRouter), search, tap selects / "Use …" button saves, keys grouped per provider with tap-to-test, Advanced hides own-keys-only / voice / automatic. |
| `1101834` | **Floating STEER circle** (`mobile/src/steer/FloatingSteer.tsx`, `liveRun.ts`): draggable orb over every page, live "what I'm doing" bubble, chat "Minimize" keeps the run going; when the AI starts changing something it opens that page (`pageForTool`) and pages reload live (`ui/dataSignal.ts`: `dataChanged`, `useReloadKey`). Trips page shows the real itinerary and packing list. |
| `e3a64bc` | **Learn is one screen** (`mobile/src/app/learn/index.tsx`): Ask STEER box, due / decks / next exam, every education action in Study / Create / Teach / Share. Live class (`learn/live-host.tsx`) uses real room state; share page has a real QR. ~15 pages' fake sample rows replaced with honest empty states. |
| `1fad8d8` | **Date picker** (`mobile/src/ui/DatePick.tsx`, `kind: 'date' | 'datetime'` in `FormSheetBody`) with the phone's time zone. **Server** `PATCH /v1/tasks/{id}`. Reminders page lists real reminders with Done / Snooze. Quiz flags work. **Load errors** shown by `features/loadproblem/LoadProblem.tsx` instead of empty pages. |
| `2fa15f1` | **Task priority was backwards** (phone sent low=1, server/AI use 1=high); fixed in `api/plan.ts` `taskPriority`. Task page saves edits (PATCH), loads times in local zone, uses the picker. Raw ISO timestamps replaced with plain dates on many pages. |
| `c201239` | Event page: picker, end after start, "Remind me" saves `leave_now_minutes`. **Server** `DELETE /v1/tasks/{id}` (soft: cancelled). SMS buttons open the phone's SMS app. Removed 10 always-disabled buttons. |
| `8ce5317` | **Time zones**: the AI system prompt now includes the person's local time and offset (`agent/runtime.py` `_local_time_line`); the phone saves its zone to the account at start-up (`features/timezone.ts`). Shop order reply draft fixed (fields go inside `arguments`). |
| `bc149e5` | Search entry for Learn updated. |
| (next) | **Upload real files** to Materials and the Library (`features/files/upload.ts` → `POST /v1/documents/upload`, PDF/Word/slides/text/photos, several at once, 25 MB each); removed Materials filter pills that filtered nothing; quiz from written notes now sends the notes. |

Checks done and clean: every in-app link goes to a real page; every `/v1/...` call the app makes exists on the
server; no required body field is missing; user-reachable `session.get(Model, id)` calls check the owner;
no hard-coded sample numbers; icon-only buttons have accessibility labels.

Tests at the end of the session: mobile 323 passed (`npx jest`), tsc and lint clean; engine new tests pass
(`tests/test_task_update.py`, `tests/test_local_time_prompt.py`). A wider engine run (agent, calendar, core,
security tests) was still running when this was written; re-run it if unsure.

## Remaining (in order)

1. **Deploy the server** (owner must say yes, or click it themselves): Render → `steer-engine` → Manual Deploy →
   Deploy latest commit. Until then the phone's Snooze, task edit, task delete and the AI's local-time fix do not
   work (the phone calls `PATCH/DELETE /v1/tasks/{id}`, which the live server does not have yet). After deploy,
   check `https://steer-engine.onrender.com/v1/health`.
2. **APK**: app 1.1.1 (`versionCode` 3) is built by the manual Actions workflow. Download the artifact from the run
   page and install it on the owner's phone (owner plugs the phone in; `adb install -r steer-1.1.1.apk`).
3. **Waiting for the owner's decision**:
   - Live quiz, student side: students can join a live class but cannot answer from their phones yet
     (`learn/join.tsx` only joins). Building it means a student screen that polls `/v1/shares/{code}/state`,
     shows the current question and posts `/v1/shares/{code}/submit`, plus the host moving to the next question
     via `PATCH /v1/shares/{code}` (`payload_patch`). Ask before building.
   - Model fallback: if the chosen AI fails (free OpenRouter models hit limits), the gateway falls back to each
     key's default model (`llm/gateway.py` `_call` → `_user_targets`). The owner disliked an "auto-chosen" model.
     Option offered: use only the chosen model and say plainly when it is busy. Ask before changing.
4. **Later, only when the owner says "lock old versions"**: set the minimum supported version to 1.1.0 and turn on
   `STEER_REQUIRE_APP_VERSION` on Render; update the history table in `README.md`.
5. Ideas not started (ask first): a real barcode scanner for stock, CSV product import, split payments, cash
   count, custom report date range (their disabled buttons were removed rather than left greyed out).

## How to continue safely

- Start from `main`, make a branch, keep changes small, run the checks above, push, and open a PR for the owner.
- Do not deploy, publish, message anyone or change Render settings without the owner's explicit OK.
- Update this file (the "Done" table and "Remaining" list) in the same PR as your change.
