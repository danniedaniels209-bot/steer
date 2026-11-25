# STEER

STEER is a proactive AI assistant for the phone. This repository holds both halves:

| Folder | What it is |
|---|---|
| `mobile/` | The phone app (Expo / React Native). Android APKs are built from here. |
| `engine/` | The server (Python, FastAPI). Live at **https://steer-engine.onrender.com** on Render, with Supabase for the database and file storage. |
| `docs/` | Guides. Start with [`docs/ADMIN-AND-UPDATES.md`](docs/ADMIN-AND-UPDATES.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). |
| `render.yaml` | The Render Blueprint for the server. |

> **For AI agents (Claude, Antigravity, Codex) and anyone else working on this repo:** read the whole
> *Rules that must never be broken* section and the *Releasing a new app version* section before you change
> anything about versions, updates, sign-in or security. The owner relies on this file to know how to update the app.

---

> **Picking up work?** Read [`docs/HANDOFF.md`](docs/HANDOFF.md) first: what was just done, what remains, and the rules.

## Rules that must never be broken

1. **Never commit secrets.** Keys live outside the repo: `engine/.env` (local only), `C:\Users\USER\steer-private\`
   (Render settings and the instant-update private key). Only the *public* update certificate
   `mobile/certs/certificate.pem` belongs in the repo.
2. **The server enforces every rule.** Never move a check (approvals, admin, feature switches, version lock,
   privacy between users) into the app only. A modified APK can skip anything the app does.
3. **Keep the security tests passing.** `engine/tests/test_security_isolation.py` (no user can reach another user's
   records), `engine/tests/test_security_hardening.py` and `engine/tests/test_images_when_asked.py` must pass.
   Never weaken or skip them to make a change pass.
4. **Run every test before shipping.** Server: `cd engine && uv run pytest -q` (about 30 minutes; the owner's PC
   is slow, so this is usually run on Google Colab). App: `cd mobile && npx tsc --noEmit && npx expo lint && npx jest`.
5. **Sign every Android release with the same key.** Release APKs are signed with the keystore that
   `npx expo prebuild` writes to `mobile/android/app/debug.keystore`. If the signature changes, phones refuse to
   install the update over the old app and people must uninstall (losing local data). Do not switch keys without
   a migration plan.

---

## Deploying the server

Render does **not** deploy automatically (`autoDeployTrigger: off` in `render.yaml`). After pushing to `main`:

1. Open the `steer-engine` service on Render → **Manual Deploy** → **Deploy latest commit**.
2. Check it is live: `https://steer-engine.onrender.com/v1/health` returns `{"ok": true, ...}`, and
   `https://steer-engine.onrender.com/docs` returns **404** (the route map is hidden in production on purpose).

Server settings (environment variables) are changed in Render → `steer-engine` → **Environment**. Changing one
restarts the server. The full list is in `render.yaml` and `docs/DEPLOYMENT.md`.

---

## Releasing a new app version (APK)

There are two kinds of update. Pick by what changed:

| What changed | Kind of update | Reinstall? |
|---|---|---|
| Screens, text, logic, images, fonts (JavaScript only) | **Instant update** - see `docs/ADMIN-AND-UPDATES.md` section 4b (`npm run publish-update`) | No |
| Native code: new native modules, permissions, Expo SDK / React Native upgrade, `app.json` Android settings | **New app version (APK)** - the steps below | Yes |

### Step 1 - Bump the version (in `mobile/`)

Change **all four** together, and keep them consistent:

| File | Field | Example |
|---|---|---|
| `mobile/app.json` | `expo.version` | `1.1.0` -> `1.2.0` |
| `mobile/app.json` | `expo.runtimeVersion` | same as `version` |
| `mobile/app.json` | `expo.android.versionCode` | whole number, always +1 (`2` -> `3`) |
| `mobile/package.json` | `version` | same as `version` |

The server's version lock reads the **installed app's** version, so this number must really change with each APK.

### Step 2 - Build the release APK (pointed at the live server)

**Easiest: let GitHub build it** (the PC can be off while it runs, about 25-35 minutes):

1. GitHub → this repo → **Actions** → **Android release APK** → **Run workflow** (keep the default server address).
   From a terminal instead: `gh workflow run android-release.yml`.
2. When the run shows a green tick, open it → **Artifacts** → download **steer-<version>** (a zip holding the APK).

The steps it runs are in `.github/workflows/android-release.yml`. It only runs when started by hand.

**Or build it yourself** on Linux (Google Colab works) with Java 17, Android SDK platforms 36/37, build-tools 36/37,
NDK `27.1.12297006`, CMake `3.22.1`. From the `mobile/` source:

```bash
npm ci
export EXPO_PUBLIC_API_URL=https://steer-engine.onrender.com STEER_RELEASE_BUILD=1 NODE_ENV=production
npx expo prebuild --platform android --clean --no-install
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# result: android/app/build/outputs/apk/release/app-release.apk
```

On Colab, pick **Runtime → Change runtime type → High-RAM** (or a GPU machine) *before* starting: the build uses
only the CPU, but those machines have 8-12 processors instead of 2, so it takes 10-20 minutes instead of 30-45.
Do not switch machines mid-build (it wipes everything). On the standard 12 GB machine the build can run out of
memory ("Gradle build daemon disappeared unexpectedly"); add these to the `gradlew` line and rerun - it resumes
from what was already compiled: `-Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" -Dorg.gradle.workers.max=2
-Pkotlin.compiler.execution.strategy=in-process` (and `export NODE_OPTIONS=--max-old-space-size=2048`).

`EXPO_PUBLIC_API_URL` and `STEER_RELEASE_BUILD=1` are required: they point the app at the live server and switch on
signed instant updates (`mobile/app.config.js` refuses a release build without them).

### Step 3 - Share the APK

Upload the APK to the owner's Google Drive, set sharing to "Anyone with the link", and copy the link.
(Or upload it in **Admin mode → App updates → New app version**, which hosts it on the server.)

### Step 4 - Tell every phone about it (version policy)

On the phone: **Me → Switch to Admin → App updates → Version policy** (or the web admin dashboard). Set:

| Field | Meaning |
|---|---|
| Platform / channel | `android` / `production` |
| Latest version | the new version, e.g. `1.2.0` - older apps see a dismissible "Update available" notice |
| Minimum supported version | the oldest version still allowed - older apps are **locked** on "UPDATE NOW" |
| Download link | the Google Drive link from step 3 |
| Message | one short line about what is new |

Raising **minimum supported** is what forces everyone to update. Leave it lower if the old version may keep working.

---

## The version lock (two layers)

When an app is older than **minimum supported version**:

1. **On the phone:** a full-screen **UPDATE NOW** page with the download button. Back is blocked.
2. **On the server:** every request from that app is refused with **HTTP 426 `update_required`**
   (`engine/src/steer/admin/version_gate.py`). So even a modified APK that hides the update page gets no data.

The app sends `X-Steer-Platform` and `X-Steer-App-Version` on every request (`mobile/src/api/client.ts`,
set at start-up in `mobile/src/app/_layout.tsx`). Health checks, the version check itself and the instant-update
download routes stay open so a locked phone can still find and download the update. The web app on an address
listed in `STEER_CORS_ORIGINS` is treated as always current.

### `STEER_REQUIRE_APP_VERSION` (server setting)

| Value | What happens to a request that does **not** say which app version it is |
|---|---|
| not set / `false` | Allowed (needed while old apps, which never send a version, are still in use). |
| `true` | Treated as version `0.0.0` -> refused with 426 whenever a minimum supported version is set. This stops a tampered app from hiding its version to dodge the lock. |

**Turn it on** only after every phone runs an app that sends its version (**1.1.0 or newer**) - otherwise those
phones are locked out until they reinstall:

1. Render → `steer-engine` → **Environment** → add `STEER_REQUIRE_APP_VERSION` = `true` → **Save** (the server restarts).
2. Make sure a version policy exists for `android` / `production` with a minimum supported version (step 4 above).
3. Test: the phone still works, and a request that does not say its version is refused before anything else:
   `curl -i https://steer-engine.onrender.com/v1/tasks` answers **426** `update_required`, while
   `curl -i -H "X-Steer-Platform: android" -H "X-Steer-App-Version: 1.1.0" https://steer-engine.onrender.com/v1/tasks`
   answers **401** (allowed through, then asks for sign-in).

**Turn it off** (emergency, e.g. a phone that cannot update): set it to `false` or delete it, Save.

Current state is recorded in the table below. **Whoever changes it must update this table.**

| Date | Setting | Minimum supported version | Changed by |
|---|---|---|---|
| 2026-11-23 | not set (off) | none | Claude - app 1.1.0 is the first version that sends its version |

---

## Running locally

- Server: see `docs/DEPLOYMENT.md` (`cd engine && uv sync && uv run python scripts/start_server.py`).
- App: `cd mobile && npm ci && npx expo start`. Point it at a server with `EXPO_PUBLIC_API_URL`.
- Web preview against the live server: `EXPO_PUBLIC_API_URL=https://steer-engine.onrender.com npx expo start --web`
  (the address must be listed in `STEER_CORS_ORIGINS` on Render).
