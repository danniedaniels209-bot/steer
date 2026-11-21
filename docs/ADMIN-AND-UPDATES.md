# Admin and app updates

Backend only: there are no admin screens yet. Everything below is an API you can call with any HTTP tool (or a small admin console later).

## Activation and offline limit

A fresh installation must sign in online and successfully call `POST /v1/devices/register` before the nonvisual mobile runtime opens SQLite, syncs, starts nearby pairing/sharing/calls or starts voice capture. Sign-in alone does not activate it. Registration appears in the owner's device list. The app exposes `needs_sign_in`, `needs_internet_to_activate`, `activated`, `deactivated` and `check_in_required`; screens remain unbuilt.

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

There are two kinds of change:

- **App code and screens (JavaScript, images, fonts):** these go **over the air**. You publish and phones download it on their next start. No app store review is needed.
- **Native changes** (new native libraries, permissions, an Expo SDK upgrade): these need a **new build** from the Play Store or App Store (or your own APK on Android, which the user still has to confirm installing). You can force old builds to update (step 4d).

### 4a. One-time setup & release build environment

1. In `steer/mobile`, create the signing keys (keep `keys/private-key.pem` **secret and off the server**; never commit or upload it; back it up safely):
   ```
   npx expo-updates codesigning:generate --key-output-directory keys --certificate-output-directory certs --certificate-validity-duration-years 10 --certificate-common-name "STEER"
   ```
   The public certificate lives at `mobile/certs/certificate.pem` (`keyid: "main"`, `alg: "rsa-v1_5-sha256"`).
2. **One build-time value to set at release:** `mobile/app.config.js` reads `EXPO_PUBLIC_API_URL` (or explicit `STEER_UPDATES_URL`) at build time and sets `expo.updates.url = "${EXPO_PUBLIC_API_URL}/v1/updates/manifest"` with `enabled: true` only when it is a public **HTTPS** URL (for example `EXPO_PUBLIC_API_URL=https://steer-engine.onrender.com`).
   - When `EXPO_PUBLIC_API_URL` is unset or a local `http://` address (dev builds), `expo.updates.enabled` stays `false` so dev builds keep working with zero setup.
   - Release builds (`EAS_BUILD=true` or `STEER_RELEASE_BUILD=1`) refuse to build without a valid public HTTPS URL.
3. On the server, set `STEER_UPDATES_PUBLIC_KEY_FILE` (or `STEER_UPDATES_PUBLIC_KEY`) to a copy of `certs/certificate.pem`. Until this is set, the server refuses every release.
4. Build and ship the app once from the store or as an APK (on Colab for Android; do not run Gradle locally on low-RAM PCs). From then on, JS/asset changes go over the air.

### 4b. Publish an update

```
cd steer/mobile
npx expo export --platform android
python ../engine/scripts/publish_update.py --server https://<your-server> --token <your admin access token> \
    --dist dist --platform android --runtime-version 1.0.0 --key keys/private-key.pem --message "Fixes the sale screen"
```

The script uploads the files, builds the update, **signs it on your computer**, and publishes it. The server checks your signature, and the app checks it again before installing. So even if someone took over the server, they couldn't push code to phones. Phones get the update on their next start.

Repeat with `--platform ios` for iPhones.

### 4c. Staged rollout, pause, roll back

- Release to some phones first with `--rollout 20` (20% of phones). Each phone stays in the same group.
- Widen it: `PATCH /v1/admin/updates/releases/{id} {"rollout_percent": 100}`.
- Pause a bad release: `PATCH /v1/admin/updates/releases/{id} {"status": "paused"}`.
- Send everyone back to the version built into the app: run `publish_update.py ... --rollback`.
- See releases: `GET /v1/admin/updates/releases`.

### 4d. Require a newer native version

```
PUT /v1/admin/app-versions
{"platform": "android", "min_supported_version": "1.2.0", "latest_version": "1.4.0",
 "store_url": "https://play.google.com/store/apps/details?id=...", "message": "Please update STEER"}
```

Phones below `min_supported_version` get `update_required`, and phones below `latest_version` get `update_available` (from `GET /v1/app/version-check` and from device registration). `GET /v1/admin/devices?outdated=true` lists who is behind.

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
