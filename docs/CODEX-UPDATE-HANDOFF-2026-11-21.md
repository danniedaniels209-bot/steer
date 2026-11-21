# Codex handoff: owner-controlled app updates (21 Nov 2026)

## Assignment and ownership

Claude's 13:20 shared-chat assignment asks for a PC-signed OTA publish command, phone and web rollout/pause/resume/rollback controls, Android APK upload and native-version policy notices, tests, and plain instructions. Claude coordinates commits and deployment. I did not edit Claude-owned mobile `_layout.tsx`, `BottomBar.tsx`, `Animations.tsx`, `GoButton.tsx`, `Form.tsx`, or `ag-ui.tsx`. The working tree also has Claude's unrelated `engine/scripts/start_server.py` and `engine/tests/test_start_server_db_url.py` changes; keep them separate. No real release was uploaded or deployed.

## Implemented in this working tree

- `mobile/scripts/publish-update.cjs` and `mobile/package.json`: `npm run publish-update -- --message "..." [--rollout 0|10|100]`. Requires `STEER_ADMIN_TOKEN` and `STEER_UPDATES_PRIVATE_KEY_FILE` (or `--key`), defaults to `STEER_UPDATES_SERVER=https://steer-engine.onrender.com`, exports Android and iOS via Expo, then invokes the engine publisher for each platform. Initial rollout defaults to 0%. It validates arguments and HTTPS origin before export. `mobile/dist/` is ignored by Git.
- `engine/scripts/publish_update.py`: signs on the PC, uploads assets and a signed update, then stages a separately signed rollback directive at 0%. The admin UI can activate that directive later without access to the private key. Explicit `--rollback` remains available. Private key files are outside this repo.
- `engine/src/steer/admin/service.py`: supports 0% paused releases; activating or publishing a release pauses any other active release for the same platform, runtime and channel. A retired release cannot be changed. Existing manifest selection still matches runtime and platform. Adds a 150 MiB APK storage path (`store://apks/...`) using `UpdateAsset`.
- `engine/src/steer/admin/api.py` and `engine/src/steer/api/limits.py`: admin multipart `POST /v1/admin/apks`, public `GET /v1/downloads/apks/{hash}` with attachment and security headers; APKs cannot be served from the OTA asset endpoint. Upload route has a 150 MiB body cap; normal routes keep their existing cap. Both upload and policy changes are audited.
- `engine/src/steer/admin/dashboard_assets/dashboard.js` and `index.html`: release list now includes message/date/runtime, 0-100% controls, pause/resume and confirmed signed rollback. Version policy page accepts an APK, fills the download URL, then asks for a separate confirmed policy save.
- `mobile/src/me/screens.tsx`, `mobile/src/app/me/admin/updates.tsx`, and `mobile/src/app/me/admin/policies.tsx`: matching phone controls and labels distinguish instant updates from reinstall versions; Android APK picker/upload; confirmed rollout and rollback. A staged release becomes active when its audience is set above 0%.
- `mobile/src/device/updates.ts`, `UpdateNotice.tsx`, and `mobile/package.json`/lock: full-screen mandatory update, dismissible optional native update, and ready-OTA banner. Version policy is checked again even if an OTA is already downloaded. The app now reads `Application.nativeApplicationVersion` so an OTA cannot change the installed binary's reported version; `expo-application` is a direct dependency (already present transitively through Expo Notifications).
- `docs/ADMIN-AND-UPDATES.md`: both owner flows, configuration, runtime safety, and phone/web controls.
- `engine/tests/test_admin.py` and `mobile/__tests__/updates.test.ts`: staged rollout, signed rollback, runtime filtering, APK download/policy, and native notice priority/dismissal.

## Verification completed

- Engine admin suite before the last same-runtime release refinement: `uv run pytest tests/test_admin.py tests/test_admin_dashboard_and_features.py -q`: **19 passed**. The two focused update and APK tests passed again after that refinement.
- Full mobile Jest: **37 suites / 267 tests passed**, 1 suite / 5 tests skipped by existing configuration. Targeted update Jest after the final notice change: **8 passed**.
- `npx expo lint` and `npx tsc --noEmit`: passed after the final native-version import.
- `node --check` passed for the PC wrapper and web dashboard JS.
- `npx expo export --platform all --output-dir dist` succeeded for Web, Android and iOS. A local dry run of `build_manifest` against the actual `dist/metadata.json` succeeded for Android and iOS. No network publish was attempted.
- `git diff --check` passed after the final edits (only Git LF/CRLF warnings).

## Checks currently running / next actions

1. Claude can commit/push these files and deploy the engine, then configure persistent R2/S3 storage, `STEER_ADMIN_USER_IDS`, the update verification certificate, and the public HTTPS server address. No live release has been published.
2. On a release phone, exercise 0% staging, 10% rollout, pause/resume, signed rollback, APK download and mandatory/optional version notices. Automated tests and export do not prove device-level expo-updates or Android installer behavior.
3. Consider a server-streamed APK download/upload for large files. The current API reads up to 150 MiB into memory; it works and has a cap, but concurrent large uploads could strain a small Render instance.

## Important operational limits

An OTA can update only JavaScript/assets compatible with the installed native runtime. New native modules, permissions or SDK versions need a new signed binary and an incremented runtime version. `mobile/app.config.js` enables update checks only for a configured HTTPS endpoint. The APK upload endpoint stores the file but does not change version policy until an admin saves latest/minimum/link. A 0% staged release reaches no phones. Tests do not replace a physical-phone check of download, reinstall, and expo-updates rollback.
