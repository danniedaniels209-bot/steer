# STEER Independent UX/UI Architecture & Screen Specification (`ANTIGRAVITY` Version)

**Author:** ANTIGRAVITY (Independent UX/UI Version for Comparison with Codex)  
**Date:** 16 November 2026  
**Directory:** `docs/design/antigravity-ux/`  
**Scope:** Complete per-screen, per-control, sheet/overlay, decision/recovery state, and `HOW / WHY` connection specification across STEER's entire product surface, paired with the **"Obsidian & Liquid Silver"** monochrome glass design system and 4-role typography hierarchy.  
**Constraints Respected:**
- **Zero Lunacy MCP usage** (per the user's explicit instruction: *"We will not be making use of Lunacy now"*).
- **Zero runtime/UI code edits** (`mobile/` and `engine/` untouched for this UX assignment; `STEER-Silver-Icons` inspected read-only).
- **Multi-reference synthesis:** `AI Agent Mobile App UI Animation for Automation Pl.jpg` is used **only as one compositional inspiration** (top atmospheric light bloom, conversational greeting + starter cards, voice orb stage, bottom composer with model pill) alongside `ROOUNE`, `Soro`, `OwlMate`, `Voice UI 2026 Guide`, and `Robin Holesinsky` — the design does **not** revolve around that single image, and non-chat modules (`Shop`, `Money`, `Study`, `Calendar`, `Documents`, `Support`, `Admin`) use purpose-built operational layouts unified by the **Black, White & Liquid Silver (`STEER-Silver-Icons`)** identity.

---

## 1. Document Index (`docs/design/antigravity-ux/`)

1. **[01-VISUAL-SYSTEM-AND-TYPOGRAPHY.md](file:///C:/Users/USER/steer/docs/design/antigravity-ux/01-VISUAL-SYSTEM-AND-TYPOGRAPHY.md)**
   - Audit of the 32 files in `STEER-Silver-Icons` (`31` PNGs + `README.txt`), **Obsidian & Liquid Silver** monochrome glass token table, custom depth/specular/grain effects, WCAG 1.4.1 non-color semantic state grammar, **4-Role Typography System** (`Bebas Neue`, `Space Grotesk`, `Inter`, `JetBrains Mono`), and Companion "Editorial Paper" light mode.
2. **[02-NAVIGATION-ACCESS-AND-TODAY.md](file:///C:/Users/USER/steer/docs/design/antigravity-ux/02-NAVIGATION-ACCESS-AND-TODAY.md)**
   - **Area 1 — Access, Activation & Onboarding (7 active pages + 7 state/step frames):** `S1`, `S2`, `S3`, `S4`, `N01`, `N02`, `N03`, `S5` (`S6–S10`).
   - **Area 2 — Today, Briefing, Tasks, Reminders & Activity (10 active pages + 1 empty state):** `S11` (`S12`), `S13`, `N07`, `S14`, `S15`, `S30`, `S78`, `N04`, `N05`, `N06`.
3. **[03-CHAT-VOICE-APPROVALS-AND-FILES.md](file:///C:/Users/USER/steer/docs/design/antigravity-ux/03-CHAT-VOICE-APPROVALS-AND-FILES.md)**
   - **Area 3 — Chat, Voice, Drafts, Scans & Stored Material (9 active pages + 1 listening sheet/state):** `S16`, `S17`, `S99`, `N08`, `N09`, `S71`, `S79`, `S82`, `N10`, `N11`.
   - **Area 4 — Approvals & Autonomy Rules (2 active pages + 1 edit sheet + 1 Recent state):** `S19` (`S21`), `S20`, `S22`.
   - **Area 5 — General Tools, Creation, Images, Files & Web Saves (12 active pages + 1 result state):** `S63`, `S40`, `S41`, `S70`, `S73`, `S74`, `S75`, `S64`, `S65` (`S66`), `S67`, `S68`, `S69`.
4. **[04-PERSONAL-STUDY-AND-SHOP.md](file:///C:/Users/USER/steer/docs/design/antigravity-ux/04-PERSONAL-STUDY-AND-SHOP.md)**
   - **Area 6 — Personal Organization, Money, Calendar, Email, Contacts & Opportunities (12 active pages):** `S32`, `S42`, `S43`, `N17`, `N18`, `N19`, `N20`, `N21`, `S44`, `S45`, `S46`, `S47`.
   - **Area 7 — Study, Classroom & Teacher Workflows (10 active pages):** `S34`, `S35`, `S36`, `N25`, `N26`, `S37`, `N27`, `N28`, `S83`, `N29`.
   - **Area 8 — Shop Operations & Point of Sale (15 active pages including `S23`):** `S23`, `S24`, `S25`, `N30`, `S26`, `N31`, `S84`, `S85`, `S86`, `S87`, `S88`, `S89`, `S90`, `N32`, `N33`.
5. **[05-PEOPLE-SUPPORT-ME-ADMIN-AND-DEFERRED.md](file:///C:/Users/USER/steer/docs/design/antigravity-ux/05-PEOPLE-SUPPORT-ME-ADMIN-AND-DEFERRED.md)**
   - **Area 9 — People, Calls, Team Spaces & Nearby (11 active pages + 2 call states):** `S48`, `S49`, `S50`, `S51`, `N22`, `S53` (`S52`, `S96`), `N23`, `S54`, `N24`, `S97`, `S98`.
   - **Area 10 — Customer Care & External Surfaces (7 active mobile pages + 1 chooser sheet + 2 external surfaces):** `S91`, `S55`, `S56`, `S57`, `S58`, `N34`, `N35`, `S59` (+ external `S60` Web Chat, `S61` WhatsApp Escalation).
   - **Area 11 — Me, Account, Keys, Devices, Sync & Routines (13 active pages including `S27`):** `S27`, `N12`, `S28`, `S29`, `S31`, `S76`, `S77`, `N13`, `N14`, `N15`, `N16`, `S80`, `S81`.
   - **Area 12 — Platform Admin (3 active mobile pages + 1 desktop web console):** `S92`, `S93`, `S94` (+ external `S95` Desktop Web Console).
   - **Area 13 — Deferred Android Phone Hands (3 deferred pages ON HOLD):** `N36`, `N37`, `N38`.
6. **[06-SHEETS-OVERLAYS-STATES-AND-GAPS.md](file:///C:/Users/USER/steer/docs/design/antigravity-ux/06-SHEETS-OVERLAYS-STATES-AND-GAPS.md)**
   - Complete catalogue of **all 28 Reusable Sheet Families** (`S18, S20, S33, S38, S39, S72, S91` + `SH01–SH21`), **all 21 State & Decision Frames** (`S1, S6–S10, S12, S17, S21, S52, S62, S66, S96` + `ST01–ST08`), and the **Source-Backed Implementation Gaps & Testing Limits Matrix**.
7. **[comparison-sample-preview.svg](file:///C:/Users/USER/steer/docs/design/antigravity-ux/comparison-sample-preview.svg)**
   - Standalone high-resolution SVG visual comparison sheet rendering 4 core screen archetypes (`S11 Today`, `S16 Chat`, `S99 Voice`, `S19 Approvals`) in the **Obsidian & Liquid Silver** monochrome glass direction.

---

## 2. Screen Count Reconciliation Against `SCREEN-MAP.md` Baseline

We preserve the exact IDs (`S1–S99`, `N01–N38`) from `docs/design/SCREEN-MAP.md` as our baseline so cross-referencing with Codex's version and the 40 reviewed flow diagrams is 1:1:

| Category | Count | Exact IDs Included | Notes / Reconciliation |
| :--- | ---: | :--- | :--- |
| **Retained Full Mobile Pages (`S` IDs)** | **76** | `S2–S5, S11, S13–S16, S19, S22–S32, S34–S37, S40–S51, S53–S59, S63–S65, S67–S71, S73–S90, S92–S94, S97–S99` | Matches `SCREEN-MAP.md` (76 full pages out of the 99-item ChatGPT brief). |
| **Added Active Detail / Setup / Recovery Pages (`N` IDs)** | **35** | `N01–N35` | Fills every auth recovery, task/reminder, run detail, document library, connected service, email thread/IMAP/SMTP/forwarding, delivery detail, space/conversation member, study material/quiz/result/worksheet, product/sale/shop config/PO, and support staff/channel gap. |
| **Total Active Full Mobile Pages** | **111** | **76 `S` + 35 `N`** | **Exact match (`111` active mobile routes).** In `02–05` above, the 5 main tab roots (`S11, S16, S19, S23, S27`) are documented at the head of their respective domain areas rather than in a duplicate summary section, keeping the active total at **111** (`7 + 10 + 9 + 2 + 12 + 12 + 10 + 15 + 11 + 7 + 13 + 3 = 111`). |
| **Deferred Full Mobile Pages (ON HOLD)** | **3** | `N36, N37, N38` | Android Phone Hands — excluded from active navigation by user decision (`114` if resumed). |
| **Reusable Sheet Families** | **28** | `S18, S20, S33, S38, S39, S72, S91` + `SH01–SH21` | 7 numbered `S` sheets + 21 named `SH01–SH21` sheet families (Part 6). |
| **State, Step & Global Recovery Frames** | **21** | `S1, S6–S10, S12, S17, S21, S52, S62, S66, S96` + `ST01–ST08` | 13 numbered `S` state/step frames + 8 global activation/lease/update/permission/rate-limit/interrupted states (Part 6). |
| **Owned / External Non-Mobile Surfaces** | **3** | `S60` (Customer Web Chat), `S61` (WhatsApp Owner Escalation), `S95` (Desktop Admin Web Console) | Documented separately from the 111 mobile app routes. |

---

## 3. Evaluation Against the 7 Shared Comparison Criteria

| Comparison Criterion | How the `ANTIGRAVITY` UX Version Solves It |
| :--- | :--- |
| **1. Ease of First Task** | Day-1 users can skip or complete `S5` onboarding at any step; `S12` (Empty First Day Today) offers 1-tap `"Make my first briefing now"` (`POST /v1/briefing/generate`) plus direct chips (`[+ Add a task → SH01]`, `[Add AI key → S28]`, `[Connect email → N18]`) and a docked Ask/Voice composer. |
| **2. Obvious Navigation & Tools** | Retains the stable 5-tab bar (`Today · Chat · Approvals · Shop · Me`) while placing **1-tap header pills for `All Tools (S63)` and `People Messages (S50)`** directly on `S11 Today`, `S16 Chat`, and `S27 Me` so users never hunt through settings to find manual tools or human chats. |
| **3. Direct / Manual Access (No Agent Orchestration Needed)** | Every capability has a deterministic manual form/screen (`S24` POS, `N04` Tasks, `S33` Expenses, `S40` Invoices, `S64` Look-ups, `S65` Calculators, `S73` Images, `S74` File Builder) backed by REST routes, the 51 `/v1/...` friendly feature adapters, or `/v1/tools/{name}/run` (277 runnable tools; `agent_delegate` excluded). **Important distinction:** "Direct/manual" means *no agent orchestration loop*, not that every tool runs without an AI provider — purely deterministic tools (calculators, time, public look-ups, CRUD) need no AI key, whereas AI-backed direct tools (`image_generate`, `email_summarize_thread`, `edu_essay_coach`, `content_repurpose`, `study_generate_quiz`) carry an explicit `[USES AI]` badge and require available provider/model access (`S28 My AI keys`). |
| **4. Approval Comprehension** | Strictly separates **User-Initiated Confirmation (`S72` sheet: `"You're doing this yourself, so it happens now"`)** from **STEER-Initiated Approvals (`S19` queue: `"Nothing happens until you say yes"`)**. Every `S19` card shows *what* will happen, *why* STEER prepared it, and offers `Approve`, `Edit (S20)`, or `Reject ×`. |
| **5. Recovery & Honest Availability** | Grounded in `mobile/src/`: `ST01/ST02` enforce online first activation and the renewable 7-day offline lease; `N16 + SH20` expose the transactional `sync_conflicts` archive with atomic `restoreConflictAsCopy` (never overwriting server rows or resurrecting deletions); `S21 + N21 + N09` surface `executing` and `unknown` states and prohibit blind auto-retries of interrupted consequential actions. |
| **6. Accessibility & Readability** | All body/label/caption text uses `Inter` at `>= 4.5:1` contrast (`#F8FAFC` `19.2:1`, `#CBD5E1` `13.1:1`, `#94A3B8` `6.8:1` on `#050608`). `Bebas Neue` is restricted strictly to hero KPI numerals and short section kickers. All monochrome states combine border geometry + icon + text badge (WCAG 1.4.1). All touch targets are `>= 44×44pt`. |
| **7. Visual Consistency ("Obsidian & Liquid Silver")** | Directly honors `STEER-Silver-1024.png` with true `#000000` obsidian canvases, top platinum radial blooms, `1px` specular-rimmed frosted glass cards, liquid-silver primary CTAs, and inner "Editorial Paper" previews for printable documents (`S40, N11, N29`). |
