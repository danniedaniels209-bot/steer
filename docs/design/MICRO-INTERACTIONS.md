# STEER micro-interaction research

**Purpose:** recommend small, useful motion and touch feedback for the STEER mobile app. Keep the black, white, grey and orange visual language calm. Motion should clarify what changed, confirm that an action registered, or help people follow a transition. Treat these as implementation recommendations for a later pass; this document does not change app code.

## Recommendation

Use a restrained motion vocabulary across the app:

- A quick pressed state for custom buttons and cards that are actionable.
- A small, direct state change for selected chips, checkboxes and switches.
- A short fade/slide for a sheet entering or leaving, matching its actual direction.
- Persistent, readable status for tool calls, saves, uploads and sync; animate only the transition between states.
- Optional light haptics for deliberate selection and successful completion, with no haptics for every tap.

Keep most repeated controls still. Avoid ambient animation, bouncing, pulsing, parallax, confetti and staggered list entrances. The interaction should remain understandable with motion turned off.

## Motion tokens to start with

These are STEER starting values to try on device, not platform standards:

| Use | Starting behavior | Duration |
| --- | --- | ---: |
| Press feedback | subtle scale to 0.98 plus a small surface/opacity change; restore on release | 100–140 ms |
| Chip, checkbox, switch | update state immediately; fade/checkmark or thumb movement only | 120–180 ms |
| Inline status change | crossfade old/new icon or label; reserve layout space | 140–200 ms |
| Sheet or compact overlay | fade scrim; enter/exit vertically from the edge it belongs to | 180–240 ms |
| List add/remove | animate only the changed row’s opacity and position; keep other rows still | 160–220 ms |

Use ease-out on entry and a slightly quicker ease-in on exit. Avoid animating layout dimensions where a fade or transform can communicate the same change. Keep the action available during motion whenever safe; an animation must not delay navigation or a server action.

## Candidate interactions for STEER

| Priority | Where | Interaction | UX benefit and guardrail |
| --- | --- | --- | --- |
| P0 | Main buttons, rows, icon buttons | On press, briefly darken or brighten the surface and compress to 0.98; restore on release/cancel. | Confirms touch immediately. Apply only to custom pressables; retain the platform’s normal feedback for native controls. Don’t add a glow or large bounce. |
| P0 | Save, send, connect, sync buttons | Keep the label visible; show a small spinner or “Saving…” while pending, then swap to a check and concise success text only after the server confirms. Restore the actionable state on failure and show an inline retry message. | Makes asynchronous work legible without pretending it finished. Prevent duplicate submissions while pending. |
| P0 | AI tool-call / “Called …” activity rows | Add the new activity row with a short opacity/position transition. Keep the tool name and status readable; expand details only when tapped. Change “Running” to “Done” or “Needs attention” when the actual event arrives. | Helps people understand what the agent did and whether it is still working. No fake progress percentage or decorative looping orb. |
| P0 | Approval cards | On Approve/Reject, show pending state on that card; after confirmed response, turn the status into a static check/label. If it fails, restore the buttons and explain what happened. | Connects the user’s decision to its result. Keep the confirmation step for consequential actions; animation does not replace consent. |
| P0 | Sheets, menus, confirmations | Fade the backdrop and move the sheet a short distance from its edge; reverse the same path on dismissal. Allow swipe/back dismissal where the screen supports it. | Shows spatial relationship and preserves context. Avoid scaling the whole screen or blurring the background. |
| P1 | Priority chips, tabs, filters | Change selected fill/border immediately; optionally fade the checkmark. Use a light selection haptic for discrete user choices, not for each item on a rapid multi-select. | Makes selection state clear without moving the page. Keep text/shape state sufficient without color alone. |
| P1 | Add/remove a task, memory, contact or draft | Animate only the changed row into/out of place. After reversible removal, show the existing Undo toast; undo restores the row and focus. | Helps users track a change while preserving recovery. Confirm irreversible deletes first and avoid animating an entire long list. |
| P1 | Voice record / dictate | Start only after microphone permission and recording state are confirmed. Show a static “Listening” label plus a restrained waveform or elapsed timer while recording; stop immediately when requested. | Communicates microphone state and duration. Never use an idle pulsing microphone or let motion be the only recording cue. |
| P1 | Offline, upload and sync | Use a small status icon/label transition (“Waiting to sync” → “Syncing” → “Up to date” or error). A spinner appears only while a request is active; queued work stays visible as a stable state. | Distinguishes offline queueing from a hung request. Do not spin indefinitely or suggest the user’s data is already synced. |
| P2 | Navigation bar | Move the active underline/fill only if it improves orientation and does not delay tab changes. Update pending-approval count without pulsing existing badges. | Provides orientation with low visual weight. Avoid bouncing the center STEER control whenever the count changes. |
| P2 | Empty-to-populated sections | Crossfade the empty guidance into the first real rows; retain section title and surrounding controls. | Preserves page structure as data arrives. Don’t make the whole screen disappear into a generic loading/error card. |

## Accessibility and calm defaults

- Respect the operating system’s Reduce Motion setting and the app’s motion preference. With reduced motion enabled, remove translation, scale, spring overshoot, parallax and looping movement; show the final state immediately or use a brief opacity change. The same information must remain available in text and control state.
- Don’t use motion as the only signal for success, error, selection, listening or sync. Pair it with labels, icons, state changes and (optionally) haptics.
- Keep haptics optional and sparse: selection for deliberate picker changes; success for completed high-value work such as a verified connection. Don’t vibrate for every button, keyboard action, chat message or repeated chip toggle.
- Don’t auto-play repeated or ambient effects. Motion should start in response to a user action or a meaningful state update, and should not require watching to proceed.
- Keep focus, accessibility labels and screen-reader announcements synchronized with the final state. Announce meaningful completion/error status, not every animation frame.
- Respect interruption: if a user taps again, navigates away, cancels or a request fails, stop or settle the animation instead of finishing a misleading success transition.

## Implementation fit for this repository

The mobile app is on Expo SDK 58 / React Native 0.88. It already depends on `expo-haptics`. For this small set of effects, prefer React Native’s built-in `Animated` for opacity/transform feedback and Expo Haptics for optional touch cues; do not add a motion dependency just to animate a button. React Native’s native driver supports common opacity/transform animations off the JS frame loop, while layout properties such as Flexbox dimensions are not supported by that driver.

`react-native-reanimated` is not currently listed in `mobile/package.json`. Expo SDK 58 documents Reanimated as available in Expo Go, with SDK-matched installation through `npx expo install react-native-reanimated react-native-worklets` (documented recommended Reanimated version: 4.7.1). Consider it only if later work needs coordinated gestures or complex layout transitions; use the system reduced-motion behavior and verify the exact installed SDK-compatible versions before adoption.

Expo Haptics already provides selection, impact and success/warning/error feedback. Haptics may be unavailable or suppressed by device settings, Low Power Mode, dictation/camera use, or browser support; every interaction must still work without it.

## Avoid

- Constantly breathing/pulsing STEER orb, buttons, badges, listening icon or empty states.
- Bouncy springs on common actions, animated counters, shaking fields on every validation pass, or confetti for routine saves.
- Large page zooms, parallax, blur-in/out, or long transitions between ordinary screens.
- Staggered entrance animations across all sections or every row after a refresh.
- Animating height/width of text-heavy cards when this causes reflow, clipping, scroll jumps or accessibility layout changes.
- Success animation before persistence/permission is confirmed; “100%” progress without actual progress data.
- Using an orange flash as the sole confirmation or error indication.

## Small rollout plan

1. Establish one press treatment and one sheet treatment in shared UI components; test on a low-end Android device and a current iPhone.
2. Add pending/success/failure transitions to one save action and one approval action, checking that errors restore retry controls.
3. Add a reduced-motion setting path and test both the device setting and STEER’s own preference.
4. Apply the same status pattern to tool calls, voice and sync only where it helps explain a real state change.
5. Review every effect in a screen recording and with slow network/reduced motion: confirm that the content remains usable, animations don’t block taps, and no decorative effect repeats without a reason.

## Sources

- [Apple Human Interface Guidelines — Motion](https://developer.apple.com/design/human-interface-guidelines/motion/): purposeful, brief feedback; follow gesture expectations; make motion optional and avoid gratuitous effects.
- [Apple Human Interface Guidelines — Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback/): feedback should communicate status, success/failure and recovery; match interruption level to importance.
- [W3C WCAG 2.2 — Animation from Interactions (2.3.3)](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html): non-essential interaction-triggered motion should be disableable; system reduced-motion preferences are a way to support this.
- [React Native — Animations](https://reactnative.dev/docs/animations): native driver behavior and its support/caveats for properties.
- [Expo SDK 58 — Haptics](https://docs.expo.dev/versions/v58.0.0/sdk/haptics/): available selection, impact and notification feedback and platform limitations.
- [Expo SDK 58 — Reanimated](https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/): SDK 58 installation/version guidance.
- [React Native Reanimated — Accessibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/): system reduced-motion behavior for Reanimated effects.

**Evidence note:** platform sources provide principles and APIs. The priority table, motion values and rollout sequence are STEER-specific recommendations inferred from those principles and the current app’s SDK/dependencies; they should be validated on physical devices and with reduced-motion users before becoming shared design-system rules.

---

## Antigravity Report: Premium Tactile & Native Polish for STEER

**Author:** Antigravity  
**Context:** Expo SDK 58 / React Native 0.88.1 (New Architecture / Fabric) · Visual language: misty monochrome sky, dark motion-blurred photography, frosted glass chrome, and **one** `#FF5B12` orange light streak.  
**Rule:** Everything below extends — never contradicts — the calm, truthful, reduced-motion guardrails above. This is a design & technical report; it does not change app code.

### Why these fit STEER's visual world

The sharpest mobile apps (Apple system surfaces, Linear, Things 3, Arc Search) feel expensive not because things bounce, but because **materials obey light**, **gestures obey velocity and physical detents**, and **the OS treats the app as a first-class citizen**. On STEER's misty grey + B&W + single-orange-streak canvas, restraint makes each tactile detail register immediately.

---

### Tier 1 — Zero-dependency upgrades (available right now in `mobile/package.json`)

Everything in Tier 1 works with packages STEER already ships (`react-native@0.88.1`, `expo-blur`, `expo-linear-gradient`, `expo-haptics`, `expo-audio`, `react-native-screens`).

| Technique | Where in STEER | Why it feels premium | Reduced-motion & guardrail |
| :--- | :--- | :--- | :--- |
| **Continuous squircle corners (`borderCurve: 'continuous'`)** | Glass cards, pills, sheets, floating bottom bar, primary CTA | Replaces harsh circular arc corners on iOS with Apple's smooth superellipse geometry; pairs naturally with `1px` white glass hairlines. | Static geometry — zero motion cost, always on. |
| **Progressive edge blur (layered `expo-blur` + `expo-linear-gradient`)** | Top bar (`StTop`) mist fade and bottom dock above the floating bar | Eliminates the visible hard cutoff line where scrolled rows meet a frosted header/footer; content dissolves organically into the misty sky. | Static optical layer — no animation needed; fall back to soft gradient veil on low-end Android. |
| **Native OS form sheets (`presentation: 'formSheet'`)** | `O-PLAN` (To-do sheet), `S33` (Log expense), filter pickers, quick confirmations | Uses native iOS/Android sheet physics: real momentum drag-to-dismiss, detent snapping, and native background depth without JS frame drops. | Follows OS sheet accessibility & Reduce Motion automatically. |
| **Sliding active pill indicator** | `PillTray` tabs (`All / STEER's / Mine`, `Ideas / Drafts / Scheduled / Published`, `Day / Week / Month`) | The solid black active capsule glides smoothly beneath the labels (`140–180 ms`, high damping, zero bounce) paired with one `selectionAsync()` haptic. | With Reduce Motion on, swap fill instantly with no slide. |
| **Tactile sound + haptic pairing (`expo-audio` + `expo-haptics`)** | POS barcode match (`S24`), server-confirmed sale/approval, focus timer completion (`S67`) | An **opt-in** ultra-quiet acoustic click/chime synchronized to the exact millisecond of a haptic tick makes high-value actions feel physical (like a real POS terminal or camera shutter). | Off by default or toggleable in Settings; never play on routine taps; respect hardware mute switch. |

---

### Tier 2 — Signature native UI & gesture upgrades (high-leverage SDK 58 packages)

Adopt selectively where they replace fragile JS workarounds or elevate daily-driver flows.

| Package / API | Where in STEER | What it unlocks | Guardrail & fallback |
| :--- | :--- | :--- | :--- |
| **`expo-glass-effect` (`GlassView` + `isLiquidGlassAvailable`)** | Floating bottom bar, `N39` top pills (`Back`, `...`, `Done`), floating action overlays | Real native optical refraction on modern iOS so STEER's horizontal `#FF5B12` light streak subtly refracts through the edge of floating chrome — true Liquid Glass without darkening legibility. | Use **only on floating chrome**, never full-page content. Automatically fall back to `expo-blur` + translucent tint on Android and older iOS. |
| **`react-native-keyboard-controller`** | `Ask STEER`, `Chat`, POS barcode/notes (`S24`), Expense & Task forms | Locks bottom composers and docked actions 1:1 to every native keyboard frame (60/120fps) on both iOS and Android edge-to-edge, with interactive drag-to-dismiss and translucent keyboard bleed-through. | Eliminates `KeyboardAvoidingView` jumps; improves usability even with Reduce Motion on. |
| **`zeego` (native `UIMenu` / Android popups)** | Task rows (`N04`), Products (`S25`), Receipts (`N31`), Documents (`N10`), Approvals | Long-pressing a row lifts it cleanly over a native blurred backdrop to expose contextual actions (`Complete`, `Refund`, `Share`, `Delete`) with real OS haptics and zero custom modal clutter. | Never hide primary actions exclusively behind long-press; destructive actions still route through STEER's explicit confirm sheet. |
| **`react-native-gesture-handler` + `react-native-reanimated`** | Tasks (`N04`, `O-PLAN`), POS cart rows (`S24`), Approvals | Velocity-sensitive swipe actions (Linear / Things 3 pattern): gentle elastic resistance while dragging, then **one crisp rigid haptic** at the exact commit threshold, followed by an Undo toast. | Require `npx expo install` SDK-58-matched versions; keep tap buttons accessible for every swipe action; disable spring overshoot under Reduce Motion. |
| **`@shopify/react-native-skia` (SkSL shaders)** | Voice & Dictate (`steer/voice`, `S53`), active streaming AI response edge | Renders a 120fps GPU orange-to-black light ribbon or fine acoustic waveform driven **strictly by live microphone amplitude or active token stream** — visually echoing STEER's signature orange motion streak. | **Zero idle pulsing.** Static/hidden when not actively listening or streaming; replace with a static `"Listening"` indicator + elapsed timer under Reduce Motion. |

---

### Tier 3 — System-level OS presence ("feels built into the phone")

Requires Expo Prebuild / Development Builds (not Expo Go) and native target config plugins; highest perceived value for a personal + business assistant.

1. **Live Activities & Dynamic Island / Android Ongoing Updates (`expo-widgets` / `expo-live-activity`):**
   - Live countdown for **Focus Timer** (`S67`) on the Lock Screen and Dynamic Island.
   - Real-time progress for a **long-running STEER AI job** or **"1 action needs your OK"** status without reopening the app.
   - Active **Voice / Nearby call** (`S53`) or **open Shop shift** indicator.
2. **Siri, Shortcuts & Spotlight via App Intents (`expo-app-intents`):**
   - Expose core STEER actions (*"Ask STEER..."*, *"Log an expense in STEER"*, *"Start a new sale"*, *"Open my day plan"*) with native cold-start queuing so commands execute cleanly as soon as the app wakes.
3. **Interactive Home Screen Widgets & App Icon Quick Actions (`expo-widgets` / `expo-quick-actions`):**
   - Long-pressing the STEER icon opens direct jumps to **New sale**, **Ask STEER**, **Log expense**, and **Day plan**.
   - Interactive Today / Tasks widget displaying real day-plan blocks that can be checked off straight from the Home Screen (synced via App Groups).

---

### Recommended starting trio (highest impact per hour)

If we sequence these after the core screen pass is complete:

1. **Pass A (zero new deps):** Add `borderCurve: 'continuous'` in shared `src/ui/` surfaces, progressive edge mist blur, sliding active pill indicator, and millisecond-aligned `expo-haptics` on verified commits.
2. **Pass B (daily-driver feel):** Add `react-native-keyboard-controller` for 120fps composer/form keyboard tracking across `Ask STEER`, Chat, Shop POS, and Forms.
3. **Pass C (signature craft):** Layer `expo-glass-effect` (with `expo-blur` fallback) onto floating chrome + `zeego` native long-press menus on list rows, followed by Live Activities (`S67` timer & active STEER jobs) once native prebuild targets are enabled.

### Additional sources (Antigravity research)

- [Expo — `expo-glass-effect` & native UI primitives](https://docs.expo.dev/versions/latest/sdk/glass-effect/): `GlassView`, `isLiquidGlassAvailable`, and cross-platform fallbacks with `expo-blur`.
- [React Native Keyboard Controller](https://kirillzyusko.github.io/react-native-keyboard-controller/): frame-synchronized keyboard transitions and Android edge-to-edge support.
- [Zeego — Native Menus for React Native](https://zeego.dev/): native iOS `UIMenu` / `ContextMenu` and Android popup menu bindings.
- [Shopify React Native Skia — Shaders & Runtime Effects](https://shopify.github.io/react-native-skia/docs/shaders/overview/): GPU-accelerated SkSL rendering off the JS thread.
- [Expo — App Targets, Widgets & Live Activities](https://docs.expo.dev/guides/ios-app-extensions/): native extension workflows via Continuous Native Generation (`prebuild`).
