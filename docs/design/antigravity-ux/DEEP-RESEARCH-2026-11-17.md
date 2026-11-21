# STEER Product & UX Deep Research Report

**Author:** ANTIGRAVITY (Independent Research Contribution)  
**Date:** 17 November 2026  
**Scope:** Independent UX, IA, onboarding, visual ergonomics, accessibility, and multi-persona workflow research for STEER. Zero UI implementation or app code modifications; grounded in primary UX/HCI research, official platform guidelines, and verified repository inspection (`engine/`, `mobile/`, `docs/`).

---

## 1. Executive Summary & Core Verdict

STEER sits in a rare and demanding product category: a **proactive, human-approved AI operator** coupled with **deterministic manual tools across 43 backend engines, ~278 agent/direct tools, 439 decorated HTTP route declarations, and ~111 planned mobile routes** (`engine/src/steer/plugins.py`, `docs/design/SCREEN-MAP.md`, `docs/design/codex-ux/SOURCE-APPENDIX.md`). Designing it as either a pure chatbot *or* a generic "everything-in-one" super-app menu will fail users on mobile:

1. **Product UX (Hybrid AI + Deterministic GUI):** Pure chat imposes a severe *"articulation barrier"* and blank-page cognitive load (NN/g, 2023). STEER must use a **hybrid interface** where every AI workflow maps cleanly to fast manual GUI tools, prompt controls appear visually around the Ask bar, and consequential actions stop at an unambiguous **Approvals** gate (aligned with Microsoft's 18 Human-AI Interaction Guidelines, Amershi et al., CHI 2019).
2. **Navigation & Tool Discoverability:** Evidence from NN/g benchmark testing confirms hamburger/hidden navigation cuts feature discoverability almost in half and slows task completion (~15% slower on mobile). STEER should use a **5-tab bottom bar (`Today · Chat · Approvals · [Role Workspace] · Me`)** paired with **explicit header entry (`All tools` / `Scan`)**, a **type-ahead Ask-bar tool finder**, **adaptive Top-8 Today shortcuts**, and **contextual next actions on records**—structured around everyday verbs (*Plan, Track money, Learn, Make, Find, Talk, Sell*) rather than raw backend engine names.
3. **First-Open Onboarding:** STEER's backend `engine/src/steer/onboarding/service.py` already defines 10 deterministic questions (`name`, `role`, `work`, `goals`, `timezone`, `currency`, `quiet`, `briefing`, `autonomy`, `voice`). However, NN/g mobile onboarding research warns against forcing users through long multi-step forms before reaching value. First open should collect only **Name + Multi-select Goals/Role** (1–2 lightweight steps, inferring `timezone`/`currency` locally as defaults) and defer the remaining calibration questions to contextual prompts and `Me`.
4. **Visual Direction — White Background & Black UI Elements:** Positive polarity (dark ink on white/light surfaces) yields measurably faster reading speed and crisper visual focus for normal vision than negative polarity, avoids astigmatic **halation** common in dark mode (NN/g, 2020), and excels under bright outdoor glare (market stalls, retail counters, classrooms). **Refinement to maximize ergonomics:** reserve `#0A0A0A` pure/near-black for solid structural anchors (floating bottom dock, buttons, borders, headers) while tuning body copy ink (`#1A1A1E`, ~17.4:1 on `#FFFFFF`) and page canvas wells (`#F6F6F7`) slightly off the `21:1` extreme to prevent white glare fatigue, alongside strict **WCAG 2.2 AA/AAA** text contrast, **>=48x48dp** touch targets (exceeding WCAG 2.2 SC 2.5.8 `24x24px` minimum), **zero emoji** (crisp vector SVG line icons + explicit text labels satisfying WCAG 1.4.1), and system-respecting Light/Dark mode parity (Apple HIG / Material 3).

---

## 2. Ground Truth: What Exists Today vs. Proposed UI vs. Unfinished Native Work

To prevent designing around imaginary backend capabilities, STEER's current implementation boundary is audited directly from source:

| Capability Layer | Verified Implemented Today (`engine/` & `mobile/src/`) | Proposed UI Composition (`docs/design/`) | Unfinished Native / Backend Integration Gaps |
| :--- | :--- | :--- | :--- |
| **Core Architecture** | **43 engines** in `steer.plugins.ENGINES`; 439 HTTP route declarations; 51 friendly adapters; ~278 tools (`277` manual-runnable, excluding `agent_delegate`). | **111 active mobile pages** (+3 deferred Phone Hands `N36–N38` on hold), grouped by everyday verbs without exposing engine names. | `mobile/App.tsx` intentionally renders `null`; zero React Navigation / Expo Router screens built yet. |
| **Onboarding & Personalization** | `GET/POST /v1/onboarding` (`10` sequential `QUESTIONS` validating `ROLE`/`GOALS`/`timezone`/`currency`/`quiet`/`briefing`/`autonomy`/`voice`). | Condensed 1–2 screen First-Open goal picker (`"What do you want to use STEER for?"`) setting the 4th bottom tab & Top-8 Today shortcuts. | Mapping UI answers + OS-detected locale (`timezone`, `currency`) into batch `/onboarding/answer` calls seamlessly on skip/resume. |
| **Key Discovery & Inline Help** | `GET /v1/ai/key-guides` & `?provider=<id>` covering all 10 AI providers, `tavily`, `gmail`, `outlook`; `mobile/src/api` typed `keyGuides()`/`keyGuide()`. | Inline step-by-step guides beside paste fields on `S28`, `S76`, `N18`, `N19`; every `"Add your own key"` error opens `?provider=<id>`. | Live setup UI screens and automatic key-health polling banners. |
| **Smart Scan & Intent Capture** | `POST /v1/ocr/scan` (`scan_kind`, `create_expense=false`, `save_to_documents=true`, `15 MiB` cap); `GET /v1/shop/products/lookup` barcode lookup. | Unified **1-button Smart Scan** routing receipts to expenses, barcodes to stock lookup, notes to flashcards, docs to summaries. | **Gap:** No single backend auto-classifier endpoint routes raw images across OCR vs. barcode vs. flashcards deterministically without client/AI classification; `expo-camera`/MLKit barcode native bridge not wired in UI. |
| **Offline Persistence & Sync** | `SQLiteStore` syncing **13 tables** (`tasks, lists, notes, memories, contacts, habits, expenses, budgets, bills, products, customers, events, study`) + `sync_conflicts` non-destructive recovery + renewable `7-day` `DeviceActivation` lease. | `N16 + SH20` conflict diff cards, persistent offline status strip, instant client-side Ask-bar tool search over local catalog. | Offline-created `shop` POS sales (`S24`) vs. server stock atomicity; full local search indexing over downloaded `documents`. |
| **Outside-the-App & Real-Time** | Backend `people`, `spaces`, `chatbridge`, `telegram`, `inbound`, `outbound`, `voice` + mobile `Nearby` Wi-Fi/BLE (`TweetNaCl`) & local WebRTC audio/video. | Home-screen quick actions (`New sale, Scan, Voice, New task`), OS **Share-to-STEER** sheet, `STEER \| People` chat tabs, `S99` voice. | Native OS Quick Actions library, iOS Share Extension / Android Intent Filters, background VoIP incoming call wakeups, internet WebRTC relay. |

---

## 3. Primary Research Findings & Synthesis Across the 6 Core Dimensions

### 3.1 Product UX: Hybrid Agent + Direct GUI & Human-AI Trust
- **Evidence:**
  - **Jakob Nielsen (NN/g, June 18, 2023):** Generative AI introduces computing's 3rd UI paradigm — *intent-based outcome specification* (telling the computer *what* result you want rather than *how* step-by-step). However, pure conversational chat fails as a standalone interface ([AI: First New UI Paradigm in 60 Years](https://www.nngroup.com/articles/ai-paradigm/)).
  - **NN/g Hybrid UI & Prompt Controls (August 13, 2023 & August 2, 2024):** Pure text prompts impose an *"articulation barrier"* and high typing/interaction cost on mobile. **Hybrid user interfaces** pair prompt inputs with GUI selectors, suggestion chips, and structured forms to minimize effort and expose hidden capabilities ([Overcoming the Articulation Barrier Using Hybrid Interfaces](https://www.nngroup.com/articles/ai-hybrid-ui/); [Prompt Controls in GenAI Chatbots](https://www.nngroup.com/articles/prompt-controls/)).
  - **Microsoft Research — 18 Guidelines for Human-AI Interaction (Amershi et al., ACM CHI 2019):** Explicitly mandates making clear *what the system can do* (G1) and *how well* (G2), *supporting efficient invocation, dismissal, and correction* (G7–G9), *scoping services when uncertain* (G10), *explaining why* (G11), and *mitigating cascading errors* (G17) ([Microsoft HAX Project](https://www.microsoft.com/en-us/research/project/guidelines-for-human-ai-interaction/)).
- **STEER Implication:**
  - **Never force chat for deterministic speed tasks:** Recording a shop sale, checking stock, ticking a task, or logging a `4,500` fuel expense must open an instant manual form in `<=1–2 taps` with zero LLM latency or BYOK failure risk.
  - **Consequence-First Approvals (Microsoft G9, G10, G11):** STEER's `Permission.AUTO` vs. `Permission.APPROVAL` split is an architectural strength. On `Today` and `Approvals`, cards must lead with human consequences (*"Send email to Ada · Review"*), not raw tool names (`message_send`), and distinguish *waiting approvals* cleanly from *user-confirmed direct sends*.

### 3.2 Tool Discoverability & Escaping the "Super-App Bloat" Trap
- **Evidence:**
  - **NN/g Navigation Benchmarks (Kara Pernice & Raluca Budiu, June 26, 2016):** Hiding navigation behind a **hamburger menu** cuts feature discoverability almost in half, increases mobile task time by **~15%** (up to 39% on desktop), and lowers *"information scent"* ([Hamburger Menus and Hidden Navigation](https://www.nngroup.com/articles/hamburger-menus/)).
  - **Apple HIG Tab Bars:** Reserve tab bars strictly for switching distinct top-level sections while preserving independent per-tab navigation stacks; never disable or silently hide tabs unpredictably, and avoid stuffing overflow menus ([Apple HIG: Tab Bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)).
  - **Material Design 3 Navigation & Search:** Interactive controls require **>=48x48dp** touch targets; dynamic autosuggestions below/above a search dock must announce changes to screen readers and avoid toolbar overcrowding ([M3 Navigation Bar Accessibility](https://m3.material.io/components/navigation-bar/accessibility)).
  - **Super-App Critique / Hick's Law:** Cramming 40+ unrelated mini-apps into one grid creates choice paralysis and mixed mental models (social chat vs. accounting vs. teaching).
- **Recommended Solution (Verified in Design Synthesis):**
  1. **Reject Hamburger Main Nav:** Use a **5-tab bottom bar** (`Today`, `Chat [STEER | People]`, `Approvals`, `[Adaptive Workspace]`, `Me`) with `>=48x48dp` targets and Android/iOS bottom gesture clearance.
  2. **1-Tap Personal Surface (`Top-8 "For You"` on `Today`):** Combine user pins with role + recency + time-of-day relevance so a user's top 8 daily tools require **1 tap**.
  3. **Instant Ask-Bar Tool Finder (Dual-Mode Command Dock):** Typing `"inv"` filters directly to *Invoice* and *Stock* locally with **0 AI calls**; typing a structured phrase like `"invoice Ada 20,000"` offers local intent prefill into the manual tool UI (clearly labeled as intent routing, falling back cleanly to `STEER AI` on ambiguous natural language).
  4. **Everyday-Verb Taxonomy (`<= 2 taps` ceiling):** In `All tools`, organize capabilities into 7 everyday human verbs—**`Plan · Track money · Learn · Make · Find · Talk · Sell`**—ordered by the user's selected focus, capped at ~6 visible rows per section before expand/search, and completely hiding backend snake_case module names (`nightshift`, `chatbridge`, `timeutil`).
  5. **Contextual Next-Actions ("Pull Workflows"):** Rather than forcing users back to a directory after viewing a record, surface 1-tap next steps on every detail card (Receipt -> *Add expense / Split bill*; Email -> *Draft reply / Make tasks / Summarize*; Event -> *Leave-by / Remind me*; PDF/Notes -> *Flashcards / Quiz me / Summarize / Export*; Debtor -> *Send reminder / Record payment*).

### 3.3 First-Open Onboarding, Empty States & Adaptive Personalization
- **Evidence:**
  - **NN/g Mobile-App Onboarding & Empty States:** Front-loading long tutorials or mandatory multi-question interviews drives abandonment; users forget upfront instructions immediately. Conversely, well-crafted **empty states** act as contextual onboarding—communicating status and offering direct clickable pathways into related tools ([NN/g Mobile-App Onboarding](https://www.nngroup.com/articles/mobile-app-onboarding/); [NN/g Designing Empty States](https://www.nngroup.com/articles/empty-states/)).
- **Codebase Loophole Identified (`engine/src/steer/onboarding/service.py`):**
  - The current backend `QUESTIONS` list asks **10 sequential questions** (`name`, `role`, `work`, `goals`, `timezone`, `currency`, `quiet`, `briefing`, `autonomy`, `voice`). Requiring users on mobile first-open to manually enter IANA timezones (`Africa/Lagos`), 3-letter currencies (`NGN`), and quiet hour integers before seeing `Today` adds needless friction.
  - **Recommendation:** On mobile First Open, present a fast **1-step goal & name selector** (`"What do you want to use STEER for?"` with multi-select cards: *Run my shop, Study, Teach, Customer care, Money & bills, Plan my day, Create content, Family & friends*). Silently default `timezone` and `currency` from `Intl` / OS locale and `autonomy = "balanced"` via `/v1/onboarding/answer` + `/finish`, letting users refine quiet hours, tone, or role focus later inside **Me**.
  - Ensure **role personalization adapts emphasis, never locks doors:** Choosing *Shop* sets Tab #4 to `Shop`; choosing *Study* sets it to `Study`; *Teach* -> `Class`; *Customer care* -> `Care`; general personal use -> `Tools` (or customizable shortcut). Every user retains instant access to all 43 engines via `All tools` and the Ask bar.

### 3.4 Visual Ergonomics, Accessibility & Evaluating the White + Black Aesthetic
- **Evidence:**
  - **Light vs. Dark Mode Polarity (Raluca Budiu, NN/g, Feb 2, 2020):** Normal-vision users read faster and more accurately in **positive polarity (dark text on light background)** because ambient luminance constricts the pupil, increasing optical depth of field. Conversely, **halation** (white text bleeding/blurring into pure `#000000` black backgrounds) noticeably degrades legibility for the large population with astigmatism ([NN/g Dark Mode vs. Light Mode](https://www.nngroup.com/articles/dark-mode/)).
  - **Outdoor Glare & Target Users:** Merchants operating at market counters, students in lit classrooms, and workers checking invoices outdoors suffer severe screen glare on dark glass UIs. A crisp **White Background + Black UI Elements** interface directly solves outdoor legibility while honoring the monochrome silver-black identity of `STEER-Silver-1024.png`.
  - **Avoiding the `21:1` Halation Trap in Light Mode Too:** Research on pure `#000000` ink on `#FFFFFF` screens cautions that extreme `21:1` density across long paragraphs can cause visual stress; keeping structural borders/docks/buttons crisp `#0A0A0A` black while softening body reading copy to `#1A1A1E` (`17.4:1`) on `#F7F7F8` / `#FFFFFF` paper delivers crispness without eye harshness.
  - **WCAG 2.2 (W3C Recommendation, Oct 5, 2023; minor update Dec 12, 2024):**
    - **SC 1.4.3 Contrast (Minimum):** `>= 4.5:1` normal text, `>= 3:1` large text (`18pt` / `14pt` bold).
    - **SC 1.4.1 Use of Color:** Never rely on color alone—pair icon geometry + border style (`solid`, `double-etched`, `dashed`) + explicit text status (`Waiting`, `Done`, `Offline`, `Uses AI`).
    - **SC 2.5.8 Target Size (Minimum):** `>= 24x24 CSS px` AA floor ([WCAG 2.2 SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)), exceeded by Apple/Material **48x48dp** touch targets for mobile thumbs.
  - **Restrained Palette Options Comparison:**
    1. **White Paper + Solid Black UI Elements (Recommended Primary / Daylight Default):** Unmatched sunlight readability for shops/classrooms, `0` rainbow noise, zero emoji (clean 1.5–2px monochrome SVG line icons), and iconic contrast framing the black-squircle `STEER Silver` emblem.
    2. **One Optional Micro-Accent (High-Contrast Ink + Single Slate/Teal Hairline):** Keeps 95% pure white/black monochrome while letting active focus/unread markers read effortlessly in fast scans.
    3. **Companion OS-Adaptive Dark Mode ("Obsidian & Silver"):** Per Apple HIG, users expect apps to honor OS Dark Mode at night rather than blinding them in bed—supporting both Light (Paper & Black Ink) and Dark (Obsidian & Silver) via semantic tokens satisfies both daylight legibility and nighttime comfort.

### 3.5 Cross-Persona Workflows & Edge-Case Tradeoffs
Testing STEER's IA across 5 distinct user personas exposes exact workflow requirements:

| Persona | Primary 4th Tab & Top-8 Shortcuts | Critical Friction Point Identified | Concrete Design Fix |
| :--- | :--- | :--- | :--- |
| **Shop Owner / Market Trader** | `Shop` (`Record Sale, Stock/Barcode, Debtors, Invoice, Add Expense, Suppliers, Smart Scan, Profit`) | Slow cash-counter checkout; bright sunlight glare; low connectivity in markets. | White+Black high-glare readability; 1-tap `New sale` Home Quick Action; offline `SQLiteStore` draft queue disclosure (`N16`). |
| **Student** | `Study` (`Flashcards, Quiz Me, Exam Plan, Summarize Notes, Smart Scan, Document Library, New Task, Add Expense`) | Multi-step path to convert PDF/camera lecture notes into practice quizzes. | Share-to-STEER PDF/Photo + Record next actions (`PDF -> Flashcards / Quiz me`); exam-date Today signal chips. |
| **Teacher** | `Class` (`Host Live Quiz, Gradebook, Make Worksheet, Calendar Event, Flashcards, Nearby Share, Write/Reply, Document Library`) | Distributing quizzes offline in rural/low-bandwidth classrooms + controlling grade release. | Expose `Nearby` Wi-Fi quiz (`<=8` students) directly under `Class`/`Talk`; keep `S83` grade release gated behind explicit confirmation. |
| **Small-Business Customer Care** | `Care` (`Ticket Inbox, Write/Reply, Business KB, Support Channels, Contacts, Morning Briefing, People Chat, Invoice`) | Confusing private STEER AI prompts with live customer replies & team chat (`S51` vs `S16`). | Dedicated **`STEER \| People`** top segment inside `Chat` + distinct `[CUSTOMER TICKET]` framing + Approval lock before external sends. |
| **Everyday Worker / Freelancer** | `Tools` (`New Task, Add Expense, Calendar, Email Inbox, Write/Reply, Split a Bill, Bills Due, Remind Me`) | Forgetting how to get free AI/search/email keys; leaving tasks stranded when key fails. | All `"Add your own key"` prompts route with `?provider=<id>` (`S28`, `S76`, `N18`, `N19`) showing inline steps beside the paste field and restoring drafts on Back. |

---

## 4. Key Loopholes, Tradeoffs & Assumptions Explicitly Separated

### Evidence vs. Assumptions
- **Empirical Evidence (External):** Hidden hamburger navigation impairs discoverability and slows mobile tasks (NN/g, 2016); positive contrast polarity improves reading speed and reduces astigmatic halation (NN/g, 2020); pure chat fails without hybrid GUI controls (NN/g, 2023–2024; Amershi et al., 2019); `>=48dp` targets & multi-cue states prevent motor and color-vision errors (WCAG 2.2, 2023; M3).
- **Local Repository Evidence:** 43 engines, 277 manual tools, 13 synced SQLite tables, `GET /v1/ai/key-guides?provider=`, `GET/POST /v1/onboarding`, `POST /v1/ocr/scan`, `GET /v1/shop/products/lookup` are verified implemented in Python/TypeScript.
- **Unverified Product Assumptions Requiring Live Usability Testing (with real users on device):**
  1. Whether non-tech-savvy users correctly interpret **press-and-hold `Chat` tab for Voice** without relying primarily on visible Mic buttons (hence keeping visible Mic buttons on `Today` + composer is critical).
  2. Whether a pure White + Black UI without a subtle active-accent tint distinguishes clickable controls from card headlines quickly enough for first-time users (test pure monochrome `#0A0A0A` vs. single restrained accent ring in guerrilla usability tests).
  3. Whether 10-question onboarding completion rates drop unless questions 5–10 (`timezone`, `currency`, `quiet`, `briefing`, `voice`) are defaulted and deferred.

### Critical Technical/UX Loopholes Flagged
1. **Unified Scan Routing Gap:** `POST /v1/ocr/scan` defaults `scan_kind="receipt"` and `create_expense=False`; barcode uses a separate `GET /v1/shop/products/lookup`. A single Smart Scan UX requires either an on-device lightweight barcode detector (`expo-camera` barcode scan first -> else OCR fallback) or a backend auto-classify branch so users aren't forced to pick `receipt` vs `notes` vs `barcode` manually every time.
2. **Offline Shop Sales vs. Server Inventory:** Only 13 personal/catalog tables sync cleanly in `SQLiteStore`; multi-device POS concurrent stock decrements require honest online/offline boundaries rather than faking atomic offline inventory locks.
3. **Unbuilt Native Entry Points:** Home-screen long-press shortcuts and OS Share-to-STEER extensions are high-leverage UX wins for 1-tap speed, but require native Expo config plugins before shipping.
4. **No Fake Intent Prefills:** Ask-bar deterministic intent parsing (e.g., `"invoice Ada 20,000"`) must validate parsed fields conservatively and never fabricate empty/zero amounts or auto-submit financial/outbound writes.

---

## 5. Concrete Recommendations for Next Phase (When Implementation Resumes)

1. **Adopt the White Background + Black UI Elements Primary Theme (with Semantic OS Dark Companion):** Use `#FFFFFF` cards over `#F6F6F7` canvas, `#1A1A1E` body ink, `#0A0A0A` structural anchors (floating bottom nav, active pills, primary buttons, approval frames), **zero emoji** (unified 1.5–2px monochrome SVG stroke icons + text labels), and semantic color tokens that switch cleanly to Obsidian & Silver if the user's OS uses Dark Mode.
2. **Adopt the Hybrid Navigation Standard:** 5-tab floating bottom bar (`Today · Chat [STEER | People] · Approvals · [Shop/Study/Class/Care/Tools] · Me`) with `>=48x48dp` hit boxes, gesture-bar clearance, visible Mic entry on `Today` & `Chat`, dual-mode Ask bar (instant local tool finder + AI), adaptive Top-8 Today pins, Smart Scan, and 7 everyday-verb groups in `All tools`.
3. **Condense First-Open Onboarding Over Existing `/v1/onboarding` Endpoints:** Collect Name + Goal/Role tiles immediately, auto-fill locale defaults (`timezone`, `currency`, `autonomy=balanced`), and save cleanly so first-time users reach a customized `Today` screen in `<15 seconds`.
4. **Pair Every Empty State & Error with Direct Action:** Empty tabs offer immediate starter tools; every missing-key error preserves the user's draft and links directly to `/v1/ai/key-guides?provider=<id>`.

---

## 6. Credible Primary Sources & References

1. **Nielsen Norman Group (Kara Pernice & Raluca Budiu)** — *Hamburger Menus and Hidden Navigation Hurt UX Metrics*, June 26, 2016: https://www.nngroup.com/articles/hamburger-menus/
2. **Nielsen Norman Group (Raluca Budiu)** — *Dark Mode vs. Light Mode: Which Is Better?*, February 2, 2020: https://www.nngroup.com/articles/dark-mode/
3. **Nielsen Norman Group (Jakob Nielsen)** — *AI: First New UI Paradigm in 60 Years*, June 18, 2023: https://www.nngroup.com/articles/ai-paradigm/
4. **Nielsen Norman Group** — *Overcoming the Articulation Barrier in Generative AI Using Hybrid Interfaces*, August 13, 2023: https://www.nngroup.com/articles/ai-hybrid-ui/
5. **Nielsen Norman Group (Feifei Liu)** — *Prompt Controls in GenAI Chatbots: 4 Main Uses and Best Practices*, August 2, 2024: https://www.nngroup.com/articles/prompt-controls/
6. **Nielsen Norman Group** — *Designing Empty States in Complex Applications*: https://www.nngroup.com/articles/empty-states/
7. **Nielsen Norman Group** — *Mobile-App Onboarding: An Analysis of Components and Techniques*: https://www.nngroup.com/articles/mobile-app-onboarding/
8. **Microsoft Research (Saleema Amershi et al., ACM CHI 2019)** — *Guidelines for Human-AI Interaction* (18 Principles & HAX Toolkit): https://www.microsoft.com/en-us/research/project/guidelines-for-human-ai-interaction/
9. **World Wide Web Consortium (W3C)** — *Web Content Accessibility Guidelines (WCAG) 2.2*, W3C Recommendation October 5, 2023 (updated December 12, 2024): https://www.w3.org/TR/WCAG22/ and SC 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
10. **Google Material Design 3** — *Navigation Bar Accessibility (48x48dp Targets & Search Announcements)*: https://m3.material.io/components/navigation-bar/accessibility
11. **Apple Developer** — *Human Interface Guidelines: Tab Bars, Modality & Dark Mode Contrast*: https://developer.apple.com/design/human-interface-guidelines/tab-bars
