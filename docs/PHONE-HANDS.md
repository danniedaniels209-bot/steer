# Phone hands (later phase): STEER operates apps on the phone by itself

Owner: **OpenCode**. Reviewer: Claude. Status: **ON HOLD** (user decision, 2026-11-16). Planned, not started.

## Goal
On Android, STEER can do tasks inside apps that have no API ("post this photo to my Instagram story", "check my
data balance in the carrier app", "book 3pm at the salon app"): it reads the screen, decides the next step, and
taps, swipes and types, **with no computer attached**. The phone works alone; the AI is reached over the internet.

## Hard rules
1. **Off by default.** The user turns it on in settings and grants Android's accessibility permission themselves.
   One switch turns it fully off and stops the service.
2. **Approvals.** Before any step that sends, posts, pays, buys, deletes, books, shares or changes an account
   setting, STEER stops and asks (same approval system as `message_send`: pending -> executing -> done/unknown).
   The approval names the app, the exact action and the exact text.
3. **Always stoppable.** A persistent notification with a **Stop** action for the whole run; the run also stops
   when the user touches the screen, locks the phone, or a step limit / time limit is reached.
4. **Never types secrets.** It never fills password, PIN, card number or OTP fields (Android marks password fields;
   also detect by hint/id). It hands control back to the user for those.
5. **Blocked apps.** A user-editable list of apps it must never open; banking, payment and password-manager apps are
   on it by default. STEER's own approval screens are never operated by the agent.
6. **Privacy.** Use the screen layout (accessibility tree) first; send a screenshot only when the layout is not
   enough. Screens are never stored: not in the database, logs or memory. Only a short text log of steps is kept.
7. **Keys.** Same rule as chat (`llm/keys_policy.py`): the owner uses the server's `.env` keys; everyone else uses
   their own AI key. No key = a clear message, never the owner's credits.
8. **Android only.** iOS does not allow this.
9. **No PC, ever (user decision).** Everything runs inside the STEER app on the phone: no ADB, no USB debugging,
   no scrcpy, no companion computer, no root. ARTEMIS's own PC-based runtime is not installed, but its ideas and any
   parts that can run on the phone or the STEER server are welcome (see the table below). A computer is used only by the team
   to install test builds. **Acceptance test:** with the cable unplugged and USB debugging turned OFF in Developer
   options, a phone-hands task still works end to end.

## How it works
- **Phone (native, Kotlin):** an Android AccessibilityService in an Expo native module (Expo Modules API; needs a
  development/production build, not Expo Go). It exposes: read the screen layout (compact text form), take a
  screenshot (only when asked), tap/long-press/swipe/scroll at a node or point, type into the focused field,
  back/home/recents, open an app by package name, list installed launchable apps.
- **Brain (server):** `POST /v1/hands/step` takes the goal, the compact layout (+ optional screenshot) and the recent
  step history; returns ONE next action (or `ask_approval`, `ask_user`, `done`, `fail`). Uses a vision-capable route
  (`hands` route in providers.json; first candidate `nvidia/nemotron-3.5-super-vl:free` on OpenRouter).
  `POST /v1/hands/runs` starts a run; `GET`/`DELETE` to watch / cancel. The server checks every returned action
  against the rules above before the phone may do it (blocked apps, secret fields, approval-required words/buttons).
- **Loop (phone):** read screen -> ask server -> check -> act -> wait for the screen to settle -> repeat. Two modes,
  modelled on Google ARTEMIS: **Quick** (one model, observe-and-act, for short tasks) and **Careful** (a short plan
  first, every tap checked against the live layout before it is made, a final check that the goal was met).
- **Offline:** not available offline; say so clearly.

## Code we may borrow (licences checked 2026-11-16)
| Project | Licence | Use |
|---|---|---|
| google/artemis | Apache-2.0 | **One source among many.** Ideas and code where they fit, e.g. layout-first grounding, OCR/vision fallback, the pre-tap Safety Net, Quick/Careful modes, Planner/Operator/Checker, history compression, action bursts, prompts. Its PC runtime (ADB, scrcpy, host agent) is not used; any piece adapted to run on the STEER server or inside the app keeps its Apache LICENSE/NOTICE and is marked as changed. |
| GiggleWang/MobileAgent-Android | MIT | On-phone Kotlin AccessibilityService + agent loop with no PC. Keep its copyright notice if code is copied. |
| 8crsk/openclaw-android | MIT | On-phone agent, bring-your-own-key. Same notice rule. |
| minitap-ai/mobile-use | Apache-2.0 | Prompting/agent ideas (ARTEMIS already includes parts of it). |
| **Do NOT copy:** OpenGUI (BUSL-1.1, not allowed in a product), j0taaa/android-use and Fox-Islam/android-agent (no licence = all rights reserved), droidrun/mobilerun-portal (licence unclear). |

**No single main source.** Before H1, survey widely and take the best idea for each part (screen reading, grounding,
planning, checking, recovery, safety, speed). Other places to look, licence to be checked before copying any code:
X-PLUG/MobileAgent (MIT: Mobile-Agent v2/v3 planning + reflection), TencentQQGYLab/AppAgent (MIT: learning an app
by exploring it), bytedance/UI-TARS (GUI-acting models), AndroidWorld / AndroidLab benchmark tasks (for our own test
tasks), research papers on mobile GUI agents (e.g. AutoDroid, CogAgent, Ferret-UI), and Android's own accessibility
documentation. Write the chosen idea and its source next to each component in `steer/hands/README.md`.

All copied code goes under `third_party/` (or keeps a header) and is listed in `THIRD-PARTY-NOTICES.md`.

## Tasks (OpenCode)
- **H1** Server: `steer/hands` (models: run + step log; service: the step loop contract, rule checks, approvals hook;
  `hands` route; endpoints above), with tests using a fake model (no real calls in tests).
- **H2** Rule checker tests: blocked apps, password/OTP fields, approval-required actions (send/post/pay/delete/...),
  step and time limits, cancelled runs, user's-own-key rule, no screenshot ever persisted.
- **H3** Phone native module (Kotlin AccessibilityService + Expo module) and the TypeScript client
  (`mobile/src/hands/*`), behind a mockable interface; jest tests for the loop with a fake device.
- **H4** Live test on a real phone with harmless tasks only (open Settings, read battery level; open Clock, set a
  timer and cancel it). Results into docs/LIVE-TEST-RESULTS.md.
- No screens: the settings switch, run view and approval UI come with the screen phase.

## Known risks
- **Google Play:** apps that use the accessibility permission to operate other apps get strict review and may be
  refused; a clear disclosure and a narrow, user-started use are required. Sideloaded APKs are not affected.
- Reliability varies by app and model; expect failures on custom-drawn apps. Every run must fail safely.
