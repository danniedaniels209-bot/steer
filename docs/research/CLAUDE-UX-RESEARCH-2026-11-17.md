# STEER mobile UX research (Claude)

17 November 2026 · Researched and written by Claude alone (no helper agents), independently of the other agents.
Scope: navigation and tool discovery, first-open setup and personalisation, restrained visual design (including the
user's white-background / black-elements idea), AI-agent approvals and trust, voice, and the realities of the target
markets (Nigeria, Kenya, Ghana). Each finding is graded: **Strong** (primary research or official platform guidance),
**Moderate** (credible secondary or small studies), **Weak** (vendor, anecdote, unverified). Sources are listed at the end.

**Limits.** I worked from web search results and summaries; several primary papers were not opened in full, and I note
where a figure comes from a secondary write-up. No user testing was done. Prices and market figures change quickly.

---

## 1. The short answer

1. **Keep visible bottom navigation with text labels; no hamburger as the main menu.** Evidence is strong and consistent.
2. **But make the centre STEER button a place, not an action.** Apple says tab bars are for moving between areas, not
   for actions. "Tap = Chat" fits; "hold = voice" is an extra, never the only way to voice.
3. **Do not let the tabs change by themselves.** Adaptive menus only help when predictions are very accurate and users can
   predict them. The workspace tab should change only when the person changes it; adapt the *shortcut row*, not the tabs.
4. **The user's white-background / black-elements idea is backed by research** for reading: dark text on a light
   background is read and proofread better, for young and old. Offer dark mode as an option, not the default.
5. **Ask one question at first open, not ten.** Evidence for long personalisation quizzes is mostly anecdote; the
   permission research and time-to-value logic favour asking "What do you want to use STEER for?" plus a name, then
   asking the rest when it matters.
6. **"Bring your own AI key" is the biggest activation risk** for everyone except the owner. Give real value without AI
   first (STEER's direct tools do this), then guide key setup (STEER's new key guides do this).
7. **Approvals should be tiered by how reversible an action is,** never "approve all", always with exact content and an
   audit/undo trail. This matches STEER's design; the research adds: avoid confirmation fatigue on low-risk steps.
8. **Voice needs an editable transcript before anything consequential.** Speech recognition errors roughly double or
   triple for West African accents compared with Kenyan ones; Nigerian users will hit more mistakes.
9. **Design for cheap phones and costly data:** most phones sold in Africa cost under $200, memory costs are rising, and
   1 GB costs about $0.3–0.6. Keep the app light, offline-first (STEER already syncs 13 tables), and data-aware.

---

## 2. Navigation and finding tools

### Evidence
- **Hidden navigation hurts.** NN/g's 2016 study (179 participants) found hiding main navigation cut discoverability
  substantially (NN/g says "almost in half"; a secondary summary says 20%), made people slower (15% on mobile, 39% on
  desktop) and raised perceived difficulty. Caveat: the mobile arm compared hidden vs combined navigation, not fully
  visible. **Strong (older, foundational).**
- **3–5 destinations.** Android/Material guidance: a navigation bar for three to five destinations of equal importance,
  consistent across screens; more than five → a drawer or other pattern. **Strong.**
- **Tab bars are for navigation, with a symbol and a short title on every tab.** Apple HIG: tab bars switch between
  sections and keep each section's state; actions belong in toolbars. **Strong.**
- **Adaptive menus: accuracy first, then predictability.** Gajos et al. (CHI 2008) found accuracy had the stronger effect
  on performance and use; both raised satisfaction. Findlater et al. (CHI 2009): ephemeral adaptation is faster than static
  menus *when accuracy is high*. **Strong (older, foundational).**
- **Super-apps hide most services behind search and "recent".** NN/g's WeChat study: mini-programs are hidden by default
  (chat is the core), reached by pulling down to a *recently used* list, by search, by QR code or by links shared in chats.
  **Moderate.** A UX researcher quoted by KrAsia warns that "users like busy home screens" is an untested assumption. **Weak.**

### What this means for STEER
| Topic | STEER today | Recommendation |
|---|---|---|
| Main navigation | Design proposals: 5 labelled tabs | Keep 5, labels always visible, icon + word. No hamburger. |
| Centre STEER button | Proposed: tap = chat, hold = voice | Treat it as the **Chat destination** (HIG-compatible). Voice must also have a visible mic button (hold is not discoverable and is hard for some users). |
| Role/workspace tab | Proposed: changes with role | Stable: set at first open, changed only by the person in Me. Never auto-swap tabs. |
| "For you" shortcuts | Proposed: adaptive top 8 | Split the row: **pinned (stable) + suggested (adaptive)**, visibly separated, so adaptation never moves what people pinned. Only adapt when the signal is strong. |
| ~277 actions | Backend: every tool runnable via `/v1/tools/{name}/run`; ~43 areas | Search-first finder (works offline on a local index), **recently used** list, contextual next actions on records. These mirror the super-app pattern that works. |
| Tap depth | Proposal: top 8 = 1 tap, any tool ≤ 2 | Fine as a target; the evidence is about *findability* more than click counts, so measure "found it without help" in testing. |

---

## 3. First open, setup and personalisation

### Evidence
- **Long personalisation quizzes: weak evidence.** Results found were vendor posts and founder anecdotes (e.g. one app
  claiming Day-7 retention rose from 23% to 41% after asking a single Day-1 question, no control group). About 13% of
  ~800 tracked apps show an onboarding quiz at all. **Weak.**
- **Permissions: ask in context, explain why.** NN/g reports people were 12% more likely to grant a permission when given a
  reason; best practice is just-in-time requests, one at a time, with a path to settings after a denial. **Moderate–Strong.**
- **Capabilities must be clear from the start.** Microsoft's 18 Human-AI Interaction guidelines (Amershi et al., CHI 2019)
  begin with "make clear what the system can do" and "how well it can do it". **Strong.**

### What this means for STEER
- The backend asks **10 onboarding questions** (name, role, work, goals, timezone, currency, quiet hours, briefing time,
  autonomy, writing voice). Recommend splitting them:
  - **At first open:** name + "What do you want to use STEER for?" (multi-select, one marked main). This maps to the
    existing `role` and `goals` answers, so no backend change is needed to store it.
  - **Detect, don't ask:** timezone and currency from the phone's settings, shown for confirmation.
  - **Ask when it matters:** quiet hours and briefing time when the first briefing is offered; autonomy level when the
    first approval appears (with the three presets explained by example); writing voice the first time STEER drafts a
    message.
- **Permissions** (mic, camera, notifications, contacts): only when the feature is first used, with a one-line reason.
- **First success fast:** finish setup on Today with one suggested first action matching the main use
  (e.g. "Record your first sale", "Make flashcards from your notes").
- **Activation:** STEER requires one online sign-in and registration before anything works. That is a security choice;
  the screen must explain it in one sentence and show progress, because it sits right at the point where people drop off.

---

## 4. The key problem: bringing your own AI key

- **STEER today:** only the owner may use the server's AI keys; everyone else must add their own NVIDIA/OpenRouter/Groq
  keys. The backend now serves step-by-step guides for every key type (`GET /v1/ai/key-guides`).
- **Risk (assumption, but a strong one):** creating an account on a developer website and copying a key is a technical
  task most shop owners, students and teachers have never done. It sits *before* the main AI value.
- **Recommendations:**
  1. Lead with value that needs **no AI key**: sales, stock, expenses, tasks, calendar, flashcards, calculators, time and
     look-up tools all run without AI (direct tools).
  2. Ask for a key only when the person first uses an AI feature, with the guide inline and a "Test" that confirms success.
  3. Test the key flow with real users from each group; measure completion time and drop-off. If most cannot finish,
     the owner-only key rule may need a small free allowance or a simpler provider path (a product decision for the owner).

---

## 5. Visual design: white background, black elements, no emoji

### Evidence
- **Dark text on a light background reads better.** Piepenbrock, Mayr & Buchner (2013, 2014): better proofreading and
  smaller pupils with positive polarity, for younger and older adults; the authors "strongly recommend" it regardless of
  age. A 2024 crowdsourced study found similar acuity benefits for positive contrast. The reason (luminance vs familiarity)
  is debated, but the effect is consistent. **Strong.**
- **Accessibility floor (WCAG 2.2 AA):** text 4.5:1 (large text 3:1); UI components and graphics 3:1 against their
  surroundings; targets at least 24×24 CSS px (platform guidance is larger: Android 48 dp, Apple 44 pt). **Strong.**
- **Low-literacy users:** text-only interfaces were unusable for first-time low-literacy users in India, Kenya, the
  Philippines and South Africa (Medhi et al., ToCHI); icons help but must be culturally familiar, and text still has a
  role alongside them ("text is not the enemy"). Nigerian studies stress that standard principles do not always transfer.
  **Strong (older) to Moderate.**

### What this means for STEER
- **Adopt the user's idea as the default theme:** white/very light surfaces, black text, black for interactive elements
  (buttons, tab bar, ask bar). It gives maximum contrast (about 19–21:1) and follows the reading research.
- **Offer dark mode** as a setting (useful at night; saves battery on OLED screens, but many cheap phones use LCD, where
  it saves little).
- **No emoji, icon + word everywhere.** This fits the low-literacy evidence better than icon-only buttons. Use one
  consistent line-icon set and test unfamiliar icons with users.
- **Colour:** status must be carried by shape and words (filled/outline/dashed), so a monochrome theme loses nothing.
  If any accent is kept, use one, sparingly.
- **Size and spacing:** 48 dp targets, body text ≥ 15–16 px, support system font scaling up to 200%.
- **Outdoor use (assumption to test):** shop counters and markets are bright; a white theme with black text generally
  holds up better in sunlight than dark themes, but test on real cheap screens.

---

## 6. Approvals and trust when STEER acts for people

### Evidence
- **Human-AI guidelines** (Amershi et al. 2019): make capabilities and limits clear, support efficient correction and
  dismissal, explain why, give global controls, and notify about changes. **Strong.**
- **Trust is set per task, by reversibility.** A study of 20 students using a general AI agent found people gave broad
  freedom for low-stakes work but required confirmation for irreversible, externally visible actions. **Moderate (small).**
- **When to confirm:** a 48-participant study (2025 preprint) found users disliked confirming only at the end of
  multi-step tasks and argues confirmation timing is a design decision, not just "more or less autonomy". **Moderate.**
- **Practitioner patterns** (Smashing Magazine, 2026): intent preview, autonomy dial, explained rationale, confidence
  signal, action audit and undo, escalation path. **Weak–Moderate (practitioner).**
- **Caution:** explanations can raise acceptance even when the AI is wrong (Bansal et al., CHI 2021, cited in a survey),
  so confirmation screens must show the *actual content*, not a persuasive summary. **Moderate.**

### What this means for STEER
STEER's backend already matches most of this: per-area autonomy levels (off / suggest / draft / approve / act), an approval
queue with edit-before-approve, "executing" and "unknown" outcome states, activity logs, and agent tools that require
approval for sending, ringing, inviting, blocking and deleting. Recommendations:
- **Tier by reversibility:** reversible internal actions (add a task, record an expense) can be quick taps or automatic
  under "act"; external or irreversible ones (send, pay, delete, ring) always show exact content and a deliberate confirm.
- **No "approve all".** Batch only identical low-risk items, if at all.
- **Avoid confirmation fatigue:** if people approve the same kind of low-risk action every time, suggest raising that
  area's autonomy, and say exactly what would change.
- **Audit and undo:** every action STEER took is visible in Activity with what, when, why; offer Undo where the backend
  can reverse it, and say plainly when it cannot.

---

## 7. Voice

- **Evidence:** on African-accented English, recognition is much better for Kenyan/Ugandan English (12–18% word error rate
  in AfriSpeech-MultiBench) than for West African accents (often above 25%); models that do very well on standard
  benchmarks can show 30–45% errors on general African speech. Specialist terms (e.g. medical) are worse.
  **Moderate–Strong.**
- **STEER today:** speech-to-text through Groq Whisper (user's own key); the voice-chat screen sends automatically when the
  person pauses; replies can be read aloud by the phone or by the optional Fish Audio natural voice.
- **Recommendations:**
  - For **questions**, auto-send on pause is fine. For anything that would lead to an **action** (send, pay, book, record a
    sale), show the transcript and the planned action before it goes to approval.
  - Always offer typing as the equal alternative, and a "that's wrong" correction that edits the text.
  - Names, amounts and product names are where errors hurt most: confirm them explicitly in the action card.
  - Test with Nigerian, Ghanaian and Kenyan speakers before relying on voice for shop or money tasks.

---

## 8. Market realities: Nigeria, Kenya, Ghana

- **Devices:** about four in five smartphones sold in Africa in 2025 cost under $200 (Omdia); rising memory prices pushed
  sub-$100 phone shipments down 34% year-on-year in Q2 2026. In Sub-Saharan Africa about 60% of mobile internet users are
  on 3G smartphones or feature phones (GSMA, via secondary coverage). An entry handset can cost most of a month's income
  for the poorest 40%. **Moderate–Strong.**
- **Data:** roughly $0.3–0.6 per GB across Nigeria, Ghana and Kenya in 2025 (methods differ; Nigeria's prices rose about
  50% in 2025). **Moderate.**
- **Shared phones and WhatsApp:** about 30% of women interviewed in Kenya and Nigeria for a 2026 study used shared phones;
  WhatsApp is the shopfront for many small businesses; Meta begins charging businesses for some customer replies from
  1 October 2026. **Moderate.**

### What this means for STEER
- **Performance budget:** keep the app small, avoid heavy blur and constant animation (designs already plan an opaque
  "smoked glass" fallback), lazy-load modules, and test on 2–3 GB RAM Android phones.
- **Data:** a "data saver" setting (no auto-downloads of images, compressed uploads, text-only briefings), and show when
  something will use a lot of data (image generation, large file downloads).
- **Offline:** STEER already works offline for 13 table types with a conflict archive; make that visible and trustworthy.
- **Shared phones:** offer an app lock (PIN/biometric) and quick sign-out; keep notification previews private by default.
- **WhatsApp:** STEER's customer-care WhatsApp channel will carry new costs from October 2026; show businesses the cost
  model clearly. Personal WhatsApp automation is not part of STEER (correctly; it is not allowed by WhatsApp).

---

## 9. Evidence vs assumption summary

| Claim | Status |
|---|---|
| Visible, labelled bottom nav beats a hamburger for discoverability | Evidence (strong) |
| 3–5 tabs; tab bars for navigation, not actions | Official guidance |
| Auto-adapting tabs hurt; adaptive shortcuts help only if accurate | Evidence (strong, older) |
| Search + recents + contextual actions work for many features | Evidence (moderate) |
| One first-open question beats a long quiz | Reasoned from weak evidence; **test it** |
| Bring-your-own-key will cause drop-off | Assumption (strong); **test it** |
| White background, black text is easier to read | Evidence (strong) |
| White theme works better outdoors on cheap screens | Assumption; **test it** |
| Tier approvals by reversibility | Evidence (moderate) + guidelines |
| Voice errors higher for Nigerian/West African accents | Evidence (moderate–strong) |
| Most target users have cheap phones and costly data | Evidence (moderate–strong) |

## 10. What to test next (cheap, before building screens)

1. A clickable prototype of the white/black design with 5–8 people per group (shop owner, student, teacher, support
   agent), on a real low-cost Android phone, outdoors and indoors.
2. Tasks: "record a sale", "find the invoice tool", "make flashcards from a PDF", "approve STEER's email", "add your AI key".
3. Measure: success without help, time, wrong taps, and what people say they expected.
4. Voice: 20 sentences each from Nigerian, Ghanaian and Kenyan speakers through the actual Groq Whisper path; count errors in
   names and amounts.

---

## Sources

Navigation and discovery
- NN/g, "Hamburger Menus and Hidden Navigation Hurt UX Metrics" (2016): https://www.nngroup.com/articles/hamburger-menus/ ;
  video summary https://www.nngroup.com/videos/hamburger-menus/ ; methodology https://www.nngroup.com/articles/hidden-navigation-methodology/
- Smart Insights summary of the NN/g study: https://www.smartinsights.com/digital-marketing-strategy/are-hamburger-menus-hidden-navigation-good-for-ux/
- Android Developers, Compose navigation bar (3–5 destinations): https://developer.android.google.cn/develop/ui/compose/components/navigation-bar
- Material bottom navigation (older guidance): https://material.io/components/bottom-navigation
- SAP Fiori for Android (Material 3) navigation bar usage: https://www.sap.com/design-system/fiori-design-android/v26-4/components/m3-standard-components/navigation-bar/usage
- Apple HIG, Tab bars: https://developer.apple.com/design/human-interface-guidelines/tab-bars ; Navigation and search: https://developer.apple.com/design/human-interface-guidelines/navigation-and-search
- Gajos et al., "Predictability and Accuracy in Adaptive User Interfaces", CHI 2008: https://www.eecs.harvard.edu/~kgajos/papers/2008/gajos08predictability.shtml ; https://www.microsoft.com/en-us/research/?p=145411
- Findlater et al., ephemeral adaptation, CHI 2009: https://www.cs.ubc.ca/labs/edapt/papers/findlater2009.pdf
- NN/g, WeChat mini programs: https://www.nngroup.com/articles/wechat-mini-programs/
- web.dev, What are mini apps?: https://web.dev/articles/mini-apps/mini-app-about
- KrAsia, "Super apps: nothing much super about them": https://kr-asia.com/super-apps-nothing-much-super-about-them

Onboarding, permissions, personalisation
- NN/g, Permission requests: https://www.nngroup.com/articles/permission-requests/
- CISPA, "Explanation beats context" (runtime permission timing and rationales): https://cispa.de/en/research/publications/77184-explanation-beats-context-the-effect-of-timing-and-rationales-on-users-runtime-permission-decisions
- Android Developers Blog, runtime permissions: https://android-developers.googleblog.com/2015/08/building-better-apps-with-runtime.html
- Lazyweb, prevalence of onboarding quizzes (industry): https://www.lazyweb.com/research/what-percent-of-apps-show-an-onboarding-quiz.md
- Product Hunt, Murror founder anecdote (weak): https://www.producthunt.com/p/murror/the-onboarding-trick-that-doubled-our-day-7-retention
- ScreensDesign, personalised onboarding review (qualitative): https://screensdesign.com/articles/personalized-app-onboarding/

AI agents, approvals, trust
- Amershi et al., "Guidelines for Human-AI Interaction", CHI 2019: https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/
- "When Should Users Check? Modeling Confirmation Frequency in Multi-Step Agentic AI Tasks" (arXiv 2510.05307): https://arxiv.org/abs/2510.05307
- "Assistant or Actor? Student Trust, Control, and Delegation Regret…" (arXiv 2607.18257): https://www.alphaxiv.org/abs/2607.18257
- Smashing Magazine, "Designing For Agentic AI: Practical UX Patterns" (Feb 2026): https://www.smashingmagazine.com/2026/02/designing-agentic-ai-practical-ux-patterns/
- UXmatters, "Designing for Autonomy" (Dec 2025): https://www.uxmatters.com/mt/archives/2025/12/designing-for-autonomy-ux-principles-for-agentic-ai.php
- Human-agent interaction survey: https://llm-agents-survey.github.io/human-agent.html

Visual design and accessibility
- W3C, What's New in WCAG 2.2: https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- Piepenbrock, Mayr & Buchner (2014), positive polarity and pupil size: https://informahealthcare.com/doi/abs/10.1080/00140139.2014.948496 ; (2013) age groups: https://informahealthcare.com/doi/abs/10.1080/00140139.2013.790485
- While & Sarvghad (2024), dark mode and age (arXiv 2409.10841): https://arxiv.org/abs/2409.10841
- Cognitive Science and More, positive polarity explainer: https://cogsci.nl/blog/is-bright-text-on-a-dark-background-a-good-idea
- Medhi et al., "Designing Mobile Interfaces for Novice and Low-Literacy Users", ACM ToCHI: https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf
- Knoche et al., "Text is not the enemy": https://vbn.aau.dk/ws/files/309756266/TextIsNotTheEnemy_NUI_Workshop.pdf
- Mohammed, Danjuma et al. (Aston, Nigeria, AfriCHI 2023 / 2024): https://publications.aston.ac.uk/id/eprint/45674/6/Mobile_App_UsabiltyFXIAfriCHI23_Final.pdf ; https://publications.aston.ac.uk/id/eprint/47850/1/MohammedDanjumaKhadijah_2024.pdf

Voice
- AfriSpeech-MultiBench (arXiv 2511.14255): https://arxiv.org/abs/2511.14255
- Afonja et al., Interspeech 2024 (clinical entities, African accents): https://www.isca-archive.org/interspeech_2024/afonja24_interspeech.pdf

Markets
- GSMA, State of Mobile Internet Connectivity 2025 (affordability): https://www.gsma.com/somic/wp-content/uploads/2025/11/The-State-of-Mobile-Internet-Connectivity-2025-Affordability-of-Internet-Enabled-Handsets-and-Data.pdf
- GSMA, affordable 4G smartphone requirements: https://www.gsma.com/newsroom/press-release/gsma-and-leading-african-operators-propose-minimum-requirements-for-affordable-4g-smartphones/
- Semafor (Sept 2025) on GSMA findings: https://www.semafor.com/article/09/08/2025/basic-mobile-phone-costs-hold-back-africas-connectivity-report-says
- TechCabal (Feb 2026), 4 in 5 phones under $200: https://techcabal.com/2026/02/25/in-2025-four-in-five-smartphones-sold-in-africa-cost-under-200/
- Le360 on memory costs: https://en.le360.ma/economy/africas-low-cost-smartphone-market-comes-under-pressure-as-memory-costs-surge_6W5OOTVFVVEY5PBTKXFGPOJEMU/
- TechCabal (Dec 2025), African telecom pricing: https://techcabal.com/2025/12/23/how-pricing-fibre-and-5g-collided-in-african-telecoms-in-2025/
- Research ICT Africa, RAMP index Q4 2025: https://researchictafrica.net/2026/02/28/ramp-index-insights-quarter-4-2025/
- Nairametrics (Jan 2025), data costs compared: https://nairametrics.com/2025/01/14/tariff-increase-cost-of-data-in-nigeria-ghana-south-africa-and-kenya-compared/
- TechTrends Kenya (May 2026), WhatsApp and women's livelihoods: https://techtrendske.co.ke/2026/05/16/whatsapp-african-women-business-livelihoods/
- MSME Africa, WhatsApp business reply charges from Oct 2026: https://msmeafricaonline.com/whatsapp-to-charge-businesses-for-customer-replies-from-october-2026/
