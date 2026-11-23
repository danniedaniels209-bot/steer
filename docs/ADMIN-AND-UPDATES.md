# Admin and app updates

Administrators can use Admin mode in the phone app or the dashboard at `/admin` with the same STEER account. Admin access is configured by account ID through `STEER_ADMIN_USER_IDS`.

## Activation and offline limit

A fresh installation must sign in online and successfully call `POST /v1/devices/register` before the mobile runtime opens SQLite, syncs, starts nearby pairing/sharing/calls or starts voice capture. Sign-in alone does not activate it. Registration appears in the owner's device list. The app exposes `needs_sign_in`, `needs_internet_to_activate`, `activated`, `deactivated` and `check_in_required` states.

Registration returns `activated`, `device_id`, `user_id`, `install_id`, `activated_at`, `version`, `server_time`, `lease_until` and `max_offline_days`. The client validates account/install identity and stores the record in SecureStore under an account/server/install-specific key. SQLite opens lazily after validation. A small file marker detects a fresh installation even when iOS Keychain data survives uninstall; missing/mismatched markers rotate the install ID and remove old sign-in credentials. This marker is bootstrap metadata, not a token store. See [Expo SDK58 SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/).

Valid cached activation permits offline features until the lease ends. Successful startup/foreground or explicit check-in renews it; a network outage keeps an unexpired lease. `GET /v1/admin/settings` and audited `PUT /v1/admin/settings {"max_offline_days": 7}` set the owner's offline allowance, 1 to 90 days, default 7. Changes reach an offline phone at its next check-in; they do not rewrite an already-issued lease remotely.

The client checks before feature access and monitors the lease while running. Expiry or a clock earlier than the highest server/local time observed locks features until a successful check-in; moving time beyond the lease also locks. Restoring wall-clock time does not unlock an expired/clock-locked record. A rooted/modified phone can bypass this client lock, and an offline phone cannot immediately learn a suspension. Current authentication and registered-device-bound nearby keys enforce server authority; this is not remote erasure or hardware-protected time.

Sign-out, account/server switching, confirmed revoked sessions and suspension clear activation. An ordinary permission-denied response does not deactivate the account. `update_required` from registration or public version check blocks features; only a successful check-in with a supported version unlocks them. Signing out the current device locks locally immediately.

Nearby enrollment requires a registered, non-signed-out `Device` for the same account and `install_id`; missing/other-user/signed-out installs are refused. The nullable nearby mapping supports old database rows, while enrollment requests now require the field. Targeted phone sign-out revokes matching nearby keys plus legacy unbound identities while keeping other mapped phones. Offline peers learn revocation on reconnect; the server refuses reconciliation from revoked keys.

Verification: full mobile **15 suites / 119 tests** passed; strict TypeScript and ESLint passed. Nearby/share/migration backend tests passed 16 checks, followed by the additional account-bound registration-denial regression passing independently. Physical-device/development-build and live-service tests are still pending.

## 1. Make yourself the admin (once)

1. Sign up in the app with your own account.
2. On the server, find your account ID:
   ```
   cd steer/engine
   uv run python scripts/find_user_id.py --email you@example.com
   ```
3. Put that ID in the server environment and restart the server:
   ```
   STEER_ADMIN_USER_IDS=<your id>
   ```

Admins are set by **account ID, not email**. Sign-up doesn't prove you own an email, so with an email list someone could register your address before you and become admin. Nobody can make themselves admin through the app. The shared development token can never act as admin.

## 2. What you can see and do

| What | Call |
|---|---|
| Desktop Admin Dashboard (browser UI, same admin bearer auth) | `GET /admin` |
| Am I admin? | `GET /v1/admin/me` |
| Totals: users, devices, online now, active today / 7 days / 30 days, app versions, outdated phones | `GET /v1/admin/stats` |
| Every user: ID, @handle, email, last active, number of phones, status | `GET /v1/admin/users?q=<search>&status=active|suspended` |
| One user, their phones, and what admins did to them | `GET /v1/admin/users/{user_id}` |
| Every phone (device ID, install ID, model, OS, app version, last seen) | `GET /v1/admin/devices?platform=&app_version=&active_days=&outdated=true` |
| Sign one phone out (immediately) | `POST /v1/admin/devices/{device_id}/sign-out` |
| Sign a user out everywhere | `POST /v1/admin/users/{user_id}/sign-out-all` |
| Suspend / unsuspend a user | `POST /v1/admin/users/{user_id}/suspend {"reason": "..."}` · `POST .../unsuspend` |
| Feature switches (global and per user, audited) | `GET /v1/admin/features?user_id=` · `PUT /v1/admin/features` · signed-in app read: `GET /v1/features` |
| Platform native version policies | `GET /v1/admin/app-versions` · `PUT /v1/admin/app-versions` |
| Everything admins did | `GET /v1/admin/audit` |

Privacy (hard rule): the admin sees account and device metadata only — never anyone's API keys, provider keys, private keys, tokens, passwords, messages, memories, or documents. Enforced and regression-tested in `engine/tests/test_admin_dashboard_and_features.py`.

A suspended user can't sign in, refresh, or use any part of the app, and all their phones are signed out. You can't suspend yourself or another admin.

## 3. How phones show up

Each time the app starts, it registers itself (`POST /v1/devices/register`) with a random install ID kept in secure storage, plus its platform, OS version, model and app version. Each install gets a device ID. Users can also see and sign out their own phones (`GET /v1/devices`, `DELETE /v1/devices/{id}`).

## 4. Updating everyone's app

Choose the update type based on what changed. JavaScript, screens, logic, images and fonts can use an **instant update (no reinstall)**. New native modules, permissions, Expo SDK or React Native upgrades require a **new app version (reinstall)**. An instant update cannot add native code to an installed app.

### 4a. One-time setup

1. Keep `private-key.pem` outside the repository, for example `C:\Users\USER\steer-private\update-keys\private-key.pem`. Never upload it to the engine or phone. The matching public certificate belongs in `mobile/certs/certificate.pem` and the server setting `STEER_UPDATES_PUBLIC_KEY_FILE` (or `STEER_UPDATES_PUBLIC_KEY`). The server and phone both verify signatures.
2. Build the first Android/iOS release with `EXPO_PUBLIC_API_URL` set to the public HTTPS engine URL. `mobile/app.config.js` points expo-updates at `/v1/updates/manifest`. Development builds without a public HTTPS URL leave updates off.
3. Ship that release build. Its `runtimeVersion` in `mobile/app.json` identifies compatible native code. If native code changes, change the runtime version and ship a new binary before publishing OTA updates for it.
4. Set `STEER_ADMIN_USER_IDS` on the server to your real account ID. Admin mode appears under Me only after `/v1/admin/me` confirms that account.

### 4b. Instant update: one command on the PC

Set `STEER_ADMIN_TOKEN` to a current signed-in admin access token and `STEER_UPDATES_PRIVATE_KEY_FILE` to the private key path on your PC. Set `STEER_UPDATES_SERVER` if your engine is not at the default `https://steer-engine.onrender.com`. In `mobile/`, run:

```powershell
npm run publish-update -- --message "What changed"
```

The command exports both Android and iOS bundles, uploads their assets, signs each update on the PC, and stages both releases at **0%**. It also uploads a separate signed rollback directive for each platform/runtime/channel, paused until needed. Use `--platform android` or `--platform ios` to publish one platform; `--rollout 10` starts a 10% rollout immediately. The command fails if the key or admin token is absent. It never sends the private key to the server.

Open **Me → Switch to Admin → App updates → Instant update** on the phone, or **App releases** in the web dashboard. Review the message, date, platform, runtime and channel. Choose 10%, 50% or 100% to roll out a staged release. Pause or resume it there. **Roll back everyone** activates the prepared signed directive for that runtime and pauses matching instant updates. The server checks the signature again and records each action in the audit log. A phone gets the release or rollback on its next update check; an already running screen does not change in place.

Only phones whose native runtime matches the release `runtimeVersion` can receive it. A release for Android never reaches iOS. A staged 0% or paused release reaches no phones.

### 4c. New app version: native changes and APKs

1. Build and sign a new app binary. Native changes cannot be delivered by the instant-update command. Android can use a signed APK; iOS needs an App Store or approved distribution link.
2. In **Admin mode → App updates → New app version**, or **Version policy** on the web dashboard, upload the Android APK (up to 150 MB) or enter the HTTPS store link. APK upload uses `POST /v1/admin/apks` and returns a public `/v1/downloads/apks/<hash>` link. The APK is stored under a `store://` key and served as an attachment. On Render, configure persistent R2/S3 storage; local disk is not durable across restarts.
3. Set the platform/channel, latest version, minimum supported version, download link and a short message, then confirm the exact values. The engine saves them with `PUT /v1/admin/app-versions` and audits the change. Uploading an APK alone does not change any phone's policy.
4. Phones below **minimum supported** get a full-screen **Update required** page with a download button and cannot continue until the native app is updated. Phones below **latest** get a dismissible **Update available** notice. The app checks `/v1/app/version-check` at startup and when it returns to the foreground. `GET /v1/admin/devices?outdated=true` lists phones behind the policy.

The server enforces the same minimum: requests from an app below **minimum supported** get HTTP 426 `update_required` (`engine/src/steer/admin/version_gate.py`), so a tampered app that hides the update page still gets no data. With `STEER_REQUIRE_APP_VERSION=true` an app that does not say its version counts as too old. See the top-level `README.md` (*The version lock*) for when to turn that on and the record of its current state.

The app reads the installed binary's native version for this policy, even after a JavaScript update. Its version number and runtime version must match the binary actually shipped. An APK download still requires the user to approve installation in Android; iOS installation uses the distribution method behind its link.

## 5. What was changed in sign-in

These are small, marked `[admin hook]` in `auth/service.py` and `api/deps.py`:

- Access tokens now carry their sign-in session (`sid`). Signing a phone out or logging out ends that session's access token immediately, not after it expires.
- Suspended accounts are refused at sign-in, at refresh and on every request.
- Signing a phone out ends **every** sign-in session ever used on that phone, not only the latest one.
- Every admin action is logged, including just viewing users or phones.
- Sign-ins from before this update have no session ID, so they can't be cut off instantly. Their access tokens expire within 15 minutes and can't be renewed after a forced sign-out. Suspension blocks them immediately anyway.

## 6. Mobile wiring status

- `expo-updates` is installed and configured via `mobile/app.json` + `mobile/app.config.js` (`certs/certificate.pem`, `keyid: "main"`, `runtimeVersion: "1.0.0"`, HTTPS-only release activation).
- `mobile/src/device/updates.ts` (`UpdateController`, `createExpoUpdateAdapter`, `startAppUpdateChecks`, `useAppUpdates`) and `mobile/src/device/UpdateNotice.tsx` wire `setUpdateInstallId`, `GET /v1/app/version-check`, and `expo-updates` download/reload states honestly.
- `mobile/src/features/flags.ts` (`FeatureFlagStore`, `useFeatureFlags`, `useFeatureFlag`, `fetchAdminFeatures`, `setAdminFeature`) connects the phone app to `GET /v1/features` and `GET/PUT /v1/admin/features`.
- Mobile admin routes `mobile/src/app/me/admin/features.tsx` and `mobile/src/app/me/admin/updates.tsx` expose feature-switch toggles and OTA/version-check diagnostics.
- Desktop web admin dashboard is served directly by the engine at `GET /admin` (`engine/src/steer/admin/dashboard.py` + `dashboard_assets/`).
