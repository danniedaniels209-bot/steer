# STEER mobile foundation

**UI work is on hold at the user's request.** This project intentionally renders a blank screen. There are no STEER screens, navigation, themes, visual components, or sign-in form. This handoff covers the nonvisual parts of Task H: API/authentication, offline storage/sync, lifecycle hooks, and tests. The design-token file is reserved for future UI work.

The scaffold uses Expo SDK 58 with TypeScript and React Native's New Architecture. Expo Go must support SDK 58; check the [Expo Go download page](https://expo.dev/go). No accounts, store publication, or cloud builds are needed for local development.

## Install and verify

Use Node 24 or later (Node's SQLite module powers the offline tests):

```powershell
cd C:\Users\USER\steer\mobile
npm ci
npm run typecheck
npm run lint
npm test -- --runInBand
npm run check:contract
```

Jest uses a mocked HTTP transport and a real temporary SQLite database via `node:sqlite`. Tests make no provider calls and create no server accounts. The backend runs independently; see `../docs/SETUP.md`.

## Run with Expo Go

Copy `.env.example` to `.env`, set `EXPO_PUBLIC_API_URL` to the backend computer's LAN address, then run:

```powershell
npm start
```

Scan the Metro QR code using a compatible Expo Go on the same network. On a physical phone, `localhost` points to the phone. The backend must listen on the computer's LAN interface (for example, its native startup helper with `HOST=0.0.0.0`). If no development URL is configured, the runtime uses the Metro host address on port 8000. A release build requires an explicitly configured HTTPS URL. `EXPO_PUBLIC_*` values are public; never put passwords, provider keys, or tokens there.

The application starts storage/session lifecycle only and renders nothing while UI is deferred. It does not create an account, run a chat, or approve an action automatically. Full device and end-to-end sign-in validation will follow when a UI is authorized. This foundation targets native Android/iOS; browser credential fallback is deliberately absent because SecureStore is native-only.

## Nonvisual integration API

`src/runtime.ts` exports `getMobileRuntime()`. Future screens can obtain it, call `start()` once, and subscribe to `runtime.api` for session changes and `runtime.subscribe()` for sync status. The entry component currently starts/stops this lifecycle without rendering a UI.

```ts
const runtime = await getMobileRuntime();
// Future explicitly initiated user actions:
await runtime.api.login(email, password);
await runtime.api.register({ email, password, timezone: 'Africa/Lagos' });
await runtime.createTask('Prepare tomorrow’s quote');
const cachedTasks = await runtime.tasks();
await runtime.completeTask(taskId);
await runtime.refresh(); // Also the hook for future pull-to-refresh.
await runtime.api.run('Draft a reply to this customer');
await runtime.api.approve(approvalId, 'Reviewed', { body: 'The edited reply' });
await runtime.api.reject(approvalId, 'Please revise');
await runtime.setServerUrl('https://your-steer-server.example');
await runtime.api.logout();
```

Typed API methods match `../docs/API.openapi.json`; additional response shapes come from the real engine serializers because several backend endpoints have generic OpenAPI responses. `check:contract` checks endpoint presence and the sync-write schema, not every response field. Approve-with-edits is supplied by Claude's backend update; the server validates and merges the edits before atomically claiming the approval. Approval, messaging, payment, chat, and publishing requests are **never** put into the offline outbox or automatically retried after a network failure.

## Authentication and account isolation

Access/refresh tokens and profile metadata are written together to [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/), with device-only, unlocked access. There is no token fallback to SQLite, AsyncStorage, or browser storage. A 401 triggers one shared refresh across concurrent requests; rotated tokens replace both stored credentials. An expired refresh clears the session and emits a signed-out event for a future sign-in screen. Temporary network/server failures retain the session for retry.

Requests made under an old account/server are rejected after identity changes. Changing the server clears authentication before new protected requests can be made. Logout clears local credentials even while offline; remote revocation is best effort, so offline logout does not guarantee immediate server-side refresh revocation. An in-flight refresh or native storage write cannot restore tokens after logout.

## Offline mirrors and synchronization

[Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) stores the 13 current sync namespaces: tasks, drafts, finance, finance_budgets, finance_bills, study, study_cards, habits, habit_logs, contacts, calendar, notifications, and briefings. `local_rows` is a versioned JSON mirror of their wire payloads, rather than a copy of PostgreSQL/SQLAlchemy DDL. It preserves all fields and indexes scope/table/visibility. Future server sync namespaces require an explicit client contract update.

Rows, outbox entries, and pull cursors are partitioned by **server URL plus authenticated user ID**. The outbox and optimistic row update commit atomically. Multiple offline edits to one row coalesce, while mutation IDs keep an older network response from deleting a newer edit. A stable installation ID and ordered queue survive restarts. Authentication data and provider-key tables are excluded from sync.

On sign-in, app foreground, or an explicit `runtime.refresh()`, sync pushes bounded queued batches and drains incremental pull pages. Push acknowledgements never advance the pull cursor. Each pull page and its `next_since` commit in one transaction. Server versions reject stale snapshots; timestamps resolve competing pending local edits, and the server remains authoritative on push conflicts. Naive server timestamps are interpreted as UTC. Server tombstones remove local rows. Legacy servers that omit `server_deleted` use the existing `{id}` tombstone convention.

An outage leaves the outbox intact. Background OS execution is not claimed: foreground sync resumes on app activation. Offline edits remain attached to their original account after sign-out and reappear only when that account signs in on the same server. They are not silently discarded. SQLite records use the app's private device storage and are **not additionally SQLCipher-encrypted**. Token encryption comes from SecureStore; no claim is made that all cached content has application-level encryption.

`runtime.write(table, id, payload)` supports the mirrored namespaces; callers must supply valid fields and parent references. Keep parent creation ahead of dependent rows, and avoid editing server-generated notification/briefing records unless the product flow explicitly permits it. The current backend sync endpoint can reject a batch with invalid data; the queue remains available for correction. After a server database reset or incompatible schema change, cached state may need an explicit recovery flow rather than silently dropping unsynced edits.

## Deferred work

The nonvisual [voice foundation](../docs/MOBILE-VOICE.md) adds opt-in local speech typing, recording fallback, authenticated multipart voice chat and reply speech. With the account's `natural_voice` preference enabled it plays authenticated server MP3; errors fall back to phone speech. It is available through `createNativeVoiceSession`; the app entry point does not invoke it or request microphone permission. Recognition needs a native development build and installed language support; physical-device verification is pending.

The nonvisual [nearby layer](../docs/NEARBY.md) adds explicitly paired encrypted Wi-Fi/BLE messaging, local Wi-Fi calls, selected-item/file sharing with resume, and later server reconciliation. It uses account-scoped SecureStore keys and the existing SQLite connection through `store.nearby(scope)`. Native development builds and two-phone radio/media checks are still required; Expo Go cannot load these native transports.

Task H's themes/fonts/tabs/Ask bar (step 1 beyond scaffold), all screens (step 4), and visual accessibility/motion checks (step 5) are deferred by explicit user instruction. NativeWind, Reusables, Reanimated, blur, haptics and fonts have not been added as unused dependencies. No claim is made that these deferred pieces are complete. Native secure-storage/lifecycle behavior still needs device verification; automated tests verify the API/session algorithms and real SQLite merge/transaction behavior.

## Validation snapshot

TypeScript (`--noEmit`, strict indexed access), ESLint (zero warnings), the 13-route API contract check, 25 Jest tests, and the Android JavaScript/Hermes export passed locally. The tests exercise actual SQLite transactions and disk reopen, not an in-memory map substituted for SQLite. An Android export is a bundler check, not proof of native device behavior or a published app.

The initial dependency audit reported 28 low/moderate findings in the Expo/Jest/lint dependency graph, with no high/critical findings. A non-breaking `npm audit fix --ignore-scripts` did not clear them; its proposed force remediation includes downgrading Expo to SDK 52 and Jest to 29, contrary to the selected SDK 58 toolchain. Those force changes were not applied. Review upstream fixes before a release; the app has not been deployed or published.
