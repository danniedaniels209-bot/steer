# Copy this prompt into ChatGPT with the attached handoff files

You are designing a complete, polished mobile app prototype for **STEER**, a general-purpose productivity app with an AI agent and direct manual tools. I want to see and interact with the design **before building the production app**.

Use the attached **STEER Codex UX handoff** as your specification. Read the actual files; do not infer the product from a screenshot alone. If an attachment cannot be read, identify it and request that specific file instead of pretending to have reviewed it. Windows paths mentioned in the documents identify source locations; do not claim you accessed my computer using those paths.

## 1. Read and reconcile the specification

Read in this order:

1. `docs/design/codex-ux/README.md`
2. `BRAND.md` and `INTERACTION-CONTRACT.md` in the same directory.
3. `NAVIGATION.md` and `docs/design/SCREEN-MAP.md`.
4. The five numbered screen documents, `01-access-today-account.md` through `05-people-support-admin.md`.
5. `OVERLAYS-AND-DECISIONS.md`.
6. `TOOL-FORMS.md` and `SOURCE-APPENDIX.md` as detailed implementation references, read by module when needed.
7. `VALIDATION.md` for the evidence and limitations.

Also read `DISCOVERY-AND-CONTEXT.md` for the latest tool-discovery requirements. Preserve its instant Ask/composer finder, exact invoice-intent prefill behavior, eight Today shortcuts, contextual next actions on records, evidence-based signal chips, Smart Scan and outside-entry/empty-state simulations. All tools uses Plan / Track money / Learn / Make / Find / Talk / Sell with at most six capability rows per group and direct action search. Match the stated budget: top eight tools one tap from Today; any documented action at most two navigation taps through the focused finder, excluding typing and required input/setup/confirmations. Clearly mark backend-supported actions versus UI-only compositions and native work; never imitate a live AI result when preparing a local intent.

`codex-comparison.png` and `comparison-preview.html` illustrate only four screens. They are visual references, not a completed interactive app. `COMPARISON.md` and `antigravity-comparison.png` are comparison context only; do not combine competing proposals without explaining the proposed change.

Create an inventory before designing. The working scope is **111 active mobile destinations**, including three role-restricted platform-admin pages, **30 overlay contracts** and **19 decision/recovery entries**. O30, the Today shortcut picker, was added in the 17 November refinement; earlier snapshots had 29 overlays. The **277 manual tools reuse existing module pages/forms**; they are not 277 extra screens. The three phone-hands pages **N36–N38 are deferred and excluded**. External surfaces are not counted as mobile destinations.

Keep the existing S/N identifiers. If combining a route or changing the count would improve UX, document the original IDs, proposed change, reason and revised total. Preserve functional coverage. Do not silently omit difficult modules or declare a four-screen sample to be the whole app.

## 2. Visual direction

Create a premium, coherent **black, white and silver** interface based on the supplied STEER mark in `preview-assets/steer-mark.png`. Preserve that exact brand asset. The source master and supplied exports are recorded in BRAND.md; their originals must remain unchanged.

Use **Inter for functional UI**, clear readable hierarchy and tabular money figures. Use **Bebas Neue sparingly** for short display moments, not long copy, form labels, navigation or approval consequences. Local font files and their OFL licenses are supplied in `preview-assets/`.

Use restrained glass, neutral light, depth and carefully composed surfaces. Keep dense text/forms readable with opaque surfaces. Honor reduced motion and reduced transparency. Use icons, words, borders and shapes to distinguish status; do not introduce orange, green, amber, red or other colored status accents.

Adapt layouts to the work: a calm Today overview, readable agent conversation, focused voice capture, consequence-first approvals, efficient checkout, clear finance lists, useful learning screens and well-scoped support/admin tools. Do not reuse one decorative dashboard layout for every module. Keep All tools and people Messages easy to find.

The reference composition is inspiration. Improve spacing, hierarchy, first-task clarity, navigation and readability while preserving the documented functionality. Describe deliberate UX improvements rather than copying the sample pixel for pixel.

## 3. Deliverable A: images for every screen

Produce a consistently styled, high-fidelity image for **each of the 111 active destinations**, with an inventory mapping ID, name and exported image. Use a consistent mobile viewport, such as 393 × 852 logical pixels, and clear safe areas. Export at useful resolution.

Prefer rendering the actual designed UI components to images so labels, layout and the interactive prototype agree. Generated decorative artwork may supplement the design, but do not use a single flattened picture as the functional UI. Text must remain accurate and legible.

Name files with their IDs, for example `S11-today.png`, `S19-approvals-waiting.png`, `N31-sale-receipt.png`. Long screens need a normal viewport image and a labelled full-scroll export. Overlay images show a representative parent screen beneath them. Include the necessary loading, empty, permission, error, offline, pending, executing and uncertain-outcome variants without counting them as new full pages.

Work in coherent batches of approximately 8–12 screens while retaining one design system. Keep a manifest of completed and remaining screens. If output/tool limits prevent the full set in one turn, finish the current batch, state the exact stopping point and provide a continuation instruction. Do not invent downloadable image links or claim exports that were not created.

## 4. Deliverable B: a working interactive preview

Build a **browser-based mobile prototype** that I can click and explore using simulated data. If this ChatGPT environment supports an interactive code preview, render it there. Otherwise deliver a runnable HTML/CSS/JavaScript prototype or a clearly packaged frontend project with exact local run instructions. State any tool limitation honestly.

Use actual UI components with state, forms, navigation and overlays. The screen images are companion exports; interactions must not be limited to clicking a few regions of a screenshot.

Requirements:

- Use the refined five-tab layout: **Today, Chat, Approvals, [everyday focus], Me**. The fourth tab is Tools (general), Shop (shop owner), Study (student), Class (teacher), or Care (business support); changeable in Me and initially derived from the user's explicit onboarding focus. A focus never gates access to other tools or grants authority. Keep each tab's stack and state. This user-requested refinement supersedes the older fixed-Shop navigation in the canonical snapshot. `nav-demo.html` is the latest interactive navigation reference; `nav-demo-v1.html` preserves the previous version. Neither file implements every screen's workflow.
- Put **STEER | People** with unread counts at the top of Chat, and a people-unread dot on the Chat tab. Use the original STEER mark as the agent signal for idle/thinking/listening/needs-you/done, with one animated mark per screen and static state shapes under reduced motion. Today has a direct mic, an approval preview naming the next consequence, and **Edit shortcuts → O30** for up to four pins. Hold Chat for voice as an additional shortcut. Explain voice auto-send on natural pause, Finish & send and Close; keyboard and reduced-motion alternatives remain obvious.
- Give every bottom-tab button at least 48 × 48 logical pixels, clear the gesture area including safe-area insets, preserve contrast for badge digits on the white active pill, and keep Approvals visible but quiet when its count is zero.
- Provide a screen directory/search and a clickable navigation map **outside the simulated app** so I can jump to every destination and inspect connections without putting developer controls into the customer UI.
- Every visible button, menu item, row, chip and icon must have its documented action: navigate, open a sheet, validate/save a form, update simulated state, show a specific result or explain a documented unavailable capability. Avoid unexplained dead controls.
- Implement Back, Close, Cancel, Save, Discard, keyboard-aware forms, scroll, confirmation and return-to-origin behavior. Keep drafts when moving through setup detours.
- Show provider-specific key/app-password instructions inline beside each credential field: S28/O09 for AI keys, S76 for Tavily, N18/N19 for Gmail/Outlook. Model the returned `GET /v1/ai/key-guides` catalogue (`rule`, `start_with`, `uses_owner_keys`) and `?provider=<id>` single-guide response. Every **Add your own key** prompt must select the correct provider and preserve the task for explicit review on return. Simulate guide loading, retry and unknown-provider recovery; never request real keys. Include Ollama development-server and custom HTTPS/owner-allowlist restrictions as returned guidance. Costs and provider steps are server-supplied content, not hardcoded promises.
- Simulate the complete flows in the documents. Do not connect real accounts, charge money, send messages, call providers, request real microphone/camera permissions or change a backend. Use deterministic demo states and an explicit prototype notice outside the mobile frame.
- Put role/persona, online/offline, permission, loading/failure and reset controls in the **external preview toolbar**. Show customer-facing consequences of those states inside the app. Do not place those testing controls in real app menus.
- Include keyboard navigation, labels, focus management, readable contrast, large-text behavior, reduced-motion and opaque-surface fallbacks.
- Use the supplied fonts/assets locally where possible. Avoid requiring secrets, an API key, paid services or Docker to run the preview.

## 5. Functional truths that the preview must preserve

- **Agent proposals and direct manual actions differ.** Consequential agent work goes to Approvals. A consequential manual action has an explicit review/confirmation. Approving never happens merely by opening a link or screen.
- Direct access means no agent orchestration; AI-backed direct tools may still require model/provider access in the eventual product. Do not claim all tools are free or work offline.
- Before approving an email, show exact recipient, sender, subject and full message. No blind Approve from a truncated card. Pending, executing, executed, rejected, failed and unknown are different states.
- An uncertain result leads to checking actual status in the simulated delivery/run/entity view. Never auto-resend, auto-approve or recreate a sale after a timeout.
- Current voice-session behavior submits at natural speech end in recognition mode. The explicit **Finish & send** control uses stopListening(), finishing capture and submitting in recognition/recording mode. **Close/Type instead** cancels local capture; it does not undo an already accepted server request. Make those different actions clear before starting the simulation. A proposed editable-transcript flow is a separate contract, not another Send after the same turn already ran.
- Opening a held cart must not complete a sale. Review it first; the explicit Complete sale action represents the current server's sale-finalizing resume mutation.
- Recorded payments/refunds are bookkeeping, not live bank transfers. Show paid amount, currency and debt balance honestly.
- Partial purchase-order receiving shows remaining quantities and whether an expense will be recorded. Do not create duplicate expenses.
- Quiz membership, timed windows and protected answer/score visibility are enforced in simulated states. Approving a marking draft into the teacher's gradebook is distinct from broadcasting results or unsealing exam answers.
- First activation and expired-lease recovery are gates. Supported offline tasks, nearby copies and live shared-space records have different contracts. Do not invent a universal offline outbox.
- Internal support notes never become customer replies. Workspace/account/space scope and role changes are explicit.
- No invented LinkedIn integration, personal WhatsApp automation, bank-transfer feature, full LMS, phone-hands feature or completed native media implementation.
- Follow documented implementation gaps. An attractive prototype should demonstrate intended behavior while clearly identifying what still needs backend/native/client implementation.

## 6. Deliverable C: navigation and review package

Provide:

1. A screen index: ID, name, entry points, outgoing destinations, overlay IDs and image filename.
2. A clickable navigation map and a readable flow diagram.
3. A per-control action manifest: screen/control → action or destination → resulting state → return path.
4. A working preview link within the environment, or the actual downloadable prototype files with run instructions.
5. The exported images, organized by module, plus a completion manifest.
6. A short review report: improved UX decisions, unresolved questions, deliberate deviations and implementation gaps.

Validate at least these journeys in the prototype: first task; voice permission denial and typing fallback; edited approval; receipt correction to expense; email with missing sender setup and preserved draft; uncertain send status; partial-credit sale; opening and completing a held cart; partial PO receiving; notes to quiz with protected results; group ownership transfer/leave; internal support note versus customer reply; offline conflict recovered as a new copy.

Start by stating which supplied files you read, reconciling the inventory and creating the shared component/type/material system. Then produce the first representative screens and **working navigation**, followed by the remaining modules and image exports. Continue through the complete documented scope, tracking progress honestly. This is the preview and design phase; production app development comes after we review it.
