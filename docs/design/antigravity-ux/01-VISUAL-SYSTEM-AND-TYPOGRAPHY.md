# STEER UX/UI Specification — Part 1: "Obsidian & Liquid Silver" Visual System & Typography

**Author:** ANTIGRAVITY (Independent UX/UI Version for Comparison)  
**Date:** 16 November 2026  
**Scope:** Visual language, monochrome glass material system, 4-role typography hierarchy, semantic state differentiation without color dependence, accessibility guarantees, and comparison sample specifications.  
**Runtime Status:** Design and architecture specification only. `mobile/App.tsx` intentionally renders `null`; no runtime source or original icon assets were modified.

---

## 1. Brand Foundation & Visual Direction

### 1.1 Grounding in the Official App Icon (`STEER-Silver-Icons`)
The visual identity is anchored directly in the 32-file asset bundle at `C:\Users\USER\Downloads\STEER-Silver-Icons\STEER-Silver-Icons\` (inspected read-only; original files untouched):
- **Asset Inventory (31 PNGs + `README.txt`):**
  - Root master: `STEER-Silver-1024.png` (`222,047` bytes)
  - Store exports (2): `store/app-store-1024.png` (`222,047` bytes) and `store/google-play-512.png` (`45,184` bytes)
  - iOS exports (13): `ios/icon-1024.png` (`222,047` bytes, distinct header/metadata or color-space export for Xcode asset catalog alongside `180, 167, 152, 120, 87, 80, 76, 60, 58, 40, 29, 20`)
  - Android legacy (5): `icon-48, 72, 96, 144, 192.png`
  - Android adaptive (10): 5 transparent silver/white foreground PNGs (`foreground-108, 162, 216, 324, 432.png`) + 5 opaque black background PNGs (`background-108, 162, 216, 324, 432.png`). No SVG/vector file or `app.json` integration config is bundled inside the folder.
- **The Mark:** Three sculpted, curved silver-white triangular blades converging toward a central axis on a pure `#000000` obsidian field.
- **Core Mandate:** Because the brand mark is pure **Black, White, and Liquid Silver**, STEER's interface adopts a disciplined **Monochrome Obsidian & Silver Glass** aesthetic rather than a single-color neon or orange skin.

### 1.2 Multi-Reference Inspiration (Beyond Any Single Image)
Rather than revolving the entire application around a single mockup, STEER synthesizes specific compositional ideas from the reference cohort (`docs/design/DOWNLOAD-REFERENCES-2026-11-15.md`) and adapts each module to its real domain workflow:
1. **From `AI Agent Mobile App UI Animation for Automation Pl.jpg` ("Aira"):** Selective inspiration for **conversational entry points (`S11/S16`) and voice (`S99`)** — specifically the soft top atmospheric light crown, conversational greeting paired with scannable horizontal starter cards, central 3D voice orb, and docked bottom composer with an inline model pill. STEER does **not** copy its orange palette or its fabricated crypto/liquidity autonomy claims, and non-chat modules (`Shop`, `Money`, `Study`, `Calendar`, `Documents`, `Support`) use purpose-built operational layouts rather than repeating the agent home layout everywhere.
2. **From `ROOUNE UI UX.jpg`:** Crisp dark metric strips, progress rings (`S32 Money`, `S34 Study countdown`, `S59 Insights`), and `1px`-bordered connected-service status rows (`N14 Connected services`, `S27 Me`).
3. **From `Voice User Interface Design_ The 2026 Guide.jpg` & `Robin Holesinsky`:** Clear transition between live speech capture (`S17/S99`), visible word-level transcript, timer (`0:07 / 1:00`), and keyboard fallback (`needs_text`).
4. **From `Soro Co` & `Kashaf Healthcare`:** Clean rounded bento hierarchy combining an upcoming event hero (`S11/S15`) with practical action controls and status pills.
5. **From `OwlMate Offline AI Study Buddy` & `Noro AI`:** Friendly 2-column onboarding role/goal grids (`S6/S7`), calm study deck/helper cards (`S34/S68`), and explicit, honest trust badges for offline/sync status (`N16`, `N04`) without claiming on-device LLM inference.

---

## 2. Monochrome Palette & Glass Material Tokens

### 2.1 Primary Dark Theme: "Obsidian & Liquid Silver" (Default)

| Token | Value (Pure `R=G=B` Achromatic) | Purpose & Visual Role | Contrast vs `#050505` |
| :--- | :--- | :--- | :--- |
| `bg.canvas` | `#000000` | True OLED black root canvas matching `STEER-Silver-1024.png` background | — |
| `bg.elevated` | `#080808` | Secondary background for nested detail routes and bottom sheets | — |
| `bg.Input` | `#0E0E0E` | Recessed well for text inputs, search bars, and code boxes | — |
| `glow.crown` | `radial-gradient(120% 55% at 50% 0%, rgba(235,235,235,0.17) 0%, rgba(160,160,160,0.05) 52%, rgba(0,0,0,0) 100%)` | Top ambient platinum light bloom | — |
| `glow.orb` | `radial-gradient(50% 50% at 50% 50%, rgba(255,255,255,0.28) 0%, rgba(160,160,160,0.08) 60%, rgba(0,0,0,0) 100%)` | Backlight behind the S99/S17 voice orb and S1 launch mark | — |
| `glass.card.fill` | `#0C0C0C` (Opaque reading surface default) / `rgba(255, 255, 255, 0.055)` (Hero/Dock glass) | Opaque charcoal card surface for dense reading/forms (guaranteed Android & `Reduce Transparency` parity); frosted glass reserved for Hero, Composer, and Dock | — |
| `glass.hero.fill` | `linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.04) 100%)` (Fallback `#141414`) | Hero card surface (Morning Briefing, Sales Today, Active Voice Stage) | — |
| `glass.sheet.fill` | `#101010` (Opaque / `rgba(16, 16, 16, 0.96)`) | Modal bottom sheet fill for high legibility over dimmed canvas on both iOS and Android | — |
| `border.specular` | `linear-gradient(180deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.07) 100%)` | 1px top-lit rim on glass cards and pills | — |
| `border.subtle` | `rgba(255, 255, 255, 0.10)` (`#262626`) | Hairline dividers and list row separators | — |
| `border.focus` | `#F5F5F5` (1.5px solid) | Focused text input or selected option card border | `18.6:1` |
| `text.primary` | `#F5F5F5` | Primary headlines, body copy, figures, active navigation labels | `18.6:1` (AAA) |
| `text.secondary` | `#D4D4D4` | Subtitles, card descriptions, secondary metadata | `13.5:1` (AAA) |
| `text.muted` | `#A3A3A3` | Timestamps, helper captions, inactive tab labels | `7.9:1` (AAA) |
| `cta.primary.bg` | `linear-gradient(180deg, #FFFFFF 0%, #E0E0E0 100%)` | Primary action button ("Liquid Silver / White") | — |
| `cta.primary.fg` | `#050505` | Dark obsidian ink on primary silver-white buttons | `18.1:1` (AAA) |
| `cta.secondary.bg`| `rgba(255, 255, 255, 0.08)` (`#171717`) | Secondary action button ("Smoked Chrome") with `1px solid #3D3D3D` | — |
| `cta.secondary.fg`| `#F5F5F5` | Crisp white label on secondary buttons | `16.2:1` (AAA) |

### 2.2 Custom Tactile Depth & Glass Effects (Monochrome)
To make a black-and-white interface feel rich, dimensional, and unmistakable rather than flat grey:
1. **Top-Edge Specular Rim (`1px`):** Every glass card (`radius: 20pt`, hero `24pt`) has a top-inner highlight (`rgba(255,255,255,0.24)`) that simulates overhead platinum lighting catching a beveled glass edge.
2. **Micro-Grain Anti-Banding Texture (`1.5%` opacity):** Subtle monochrome noise overlay on radial gradients prevents 8-bit gradient banding on mobile OLED screens.
3. **Recessed Well Inputs:** Form fields and code boxes use a darker `#080808` inner fill with a subtle top inner shadow (`inset 0 1px 2px rgba(0,0,0,0.65)`) and a bottom `1px` `rgba(255,255,255,0.12)` lip, clearly distinguishing editable inputs from tappable cards.
4. **Anisotropic Silver Pill Badges:** Status chips (`[USES AI]`, `[NEEDS APPROVAL]`, `[OFFLINE COPY]`) use a brushed horizontal sheen (`rgba(255,255,255,0.12)` → `rgba(255,255,255,0.05)`) and `1px` border.

### 2.3 Pure Monochrome Semantic States (Zero Colored Accents — WCAG 1.4.1 Shape + Icon + Text)
Per the user's strict **Black, White, and Silver** decision (`STEER-Silver-1024.png`), **all dark-mode tokens use pure `R=G=B` achromatic values (no green, amber, red, or blue-slate hex codes)** and **vector SVG icons (no OS color-emoji glyphs)**. Every semantic state is communicated by **neutral grayscale/silver luminance + distinct border geometry + explicit vector icon + plain-language label**:

| State Category | Border & Surface Treatment (Pure Achromatic) | Vector Icon + Explicit Badge Prefix | Luminance & Contrast Pairing |
| :--- | :--- | :--- | :--- |
| **Ready / Verified / Done** | `1px solid #A3A3A3` on `#141414` | `✓` Check vector + `[DONE]` / `[ACTIVE]` | `#F5F5F5` text on `#1C1C1C` pill (`15.4:1`) |
| **AI Plan / Suggested / Draft** | `1px solid #D4D4D4` + left `3px` solid `#E6E6E6` bar | `✦` Sparkle vector + `[DRAFTED BY STEER]` | `#E6E6E6` text on `#171717` pill (`14.1:1`) |
| **Approval / Consequential Lock** | Double-etched silver border (`1.5px solid #F5F5F5`, inner `#383838`) | Lock vector + `[NEEDS APPROVAL]` | High-contrast `#FFFFFF` pill with `#050505` ink (`18.1:1`) |
| **Warning / Low Stock / Expiring / Rate-Wait / Interrupted (`unknown`)** | `1.5px dashed #D4D4D4` on `#141414` | `!` Triangle-alert / clock vector + `[CHECK STATUS]` / `[LOW STOCK]` | `#F5F5F5` text on dashed `#1A1A1A` pill (`15.8:1`) |
| **Destructive / Reject / Conflict / Suspended** | `1.5px solid #E6E6E6` + outline box on `#0D0D0D` | `✕` Cross / octagon vector + explicit text label (`Reject`, `Delete`, `Suspended`) | `#F5F5F5` text with explicit word label (never an unlabelled `×`) |

### 2.4 Companion Light Theme: "Editorial Paper & Ink" (`S40` Document Previews & Optional Light Mode)
- **Canvas:** Warm Archival Paper `#F5F5F5`; Cards: Pure `#FFFFFF` with `1px solid #DEDEDE` border.
- **Ink:** Primary `#0A0A0A` (`18.1:1`), Secondary `#383838` (`9.4:1`), Muted `#666666` (`5.1:1`).
- **Primary Button:** Solid Obsidian `#0A0A0A` with `#FFFFFF` text.
- **Automatic Use in Dark Mode:** Document previews (`S40` Invoices/Letters, `N11` PDF previews, `N29` Worksheets) render on an inner "Editorial Paper" card so users see exactly how their exported PDF/printed page will look.

---

## 3. Deliberate 4-Role Typography System

To honor the user's request for clean, premium typography including `Bebas Neue` alongside high-legibility UI fonts, STEER assigns **four strict typographic roles**. No font is used outside its role:

### Role 1: Display Kicker & Hero Metrics — `Bebas Neue` (Regular 400, Uppercase, Tracking `+0.04em`)
- **Where it is used:**
  1. **Hero Financial & Operational Numerals:** `S23` Sales Today (`84,250`), `S32` Monthly Spend (`128,400`), `S66` Monthly Loan Repayment (`47,280`), `S90` Net Profit (`214,300`), `S37` Live Quiz Timer (`00:14`).
  2. **Architectural Section Index Kickers:** Above major cards (`01 // WHILE YOU SLEPT`, `02 // NEEDS YOUR APPROVAL · 02`, `03 // TODAY'S SCHEDULE`, `WAITING · 03`, `RECENT · 50`).
  3. **Status Posters on Full-Screen Overlays:** `S52` (`INCOMING VOICE CALL`), `S99` (`VOICE SESSION · LIVE`).
- **Where it is NEVER used:** Sentences, chat bubbles, email bodies, form inputs, error explanations, or settings descriptions (all-caps condensed type degrades reading comprehension on multi-line prose).

### Role 2: Conversational & Screen Titles — `Space Grotesk` (SemiBold 600 / Bold 700, Tracking `-0.02em`)
- **Where it is used:**
  1. **Conversational Prompts:** `S11` / `S16` Hero title (`"Good morning, Dan"`, `"What are we steering today?"`).
  2. **Screen Navigation Titles (`26–28pt`):** `Approvals`, `Products & Stock`, `Customer Care`, `Nearby Sharing`.
  3. **Card Titles (`16–18pt`):** `"Send reply to Amara"`, `"Biology Exam Plan"`.

### Role 3: UI Body, Forms & Dense Lists — `Inter` (Regular 400, Medium 500, SemiBold 600)
- **Where it is used:**
  1. All chat messages, email summaries, approval draft previews, button labels, form labels, field error hints, and settings rows.
  2. **Type Scale:**
     - `body.lg`: `15pt / 22pt` (Chat bubbles, draft previews, primary list titles)
     - `body.md`: `14pt / 20pt` (Standard card descriptions, form inputs)
     - `label.md`: `13pt / 18pt Medium` (Button labels, segmented tabs, filter chips)
     - `caption`: `12pt / 16pt` (Timestamps, tool badges, secondary metadata — minimum `4.5:1` contrast)

### Role 4: Technical, Verification & Tabular Monospace — `JetBrains Mono` (Medium 500)
- **Where it is used:**
  1. **Security & Verification Codes:** `S97` 12-hex-character nearby pairing code (`4F7A 91C2 0BDE`), `S37`/`S38` 6-character classroom join code (`K7M4QX`), `N15` Telegram link code, `N02` manual reset token input.
  2. **Masked Keys & Device IDs:** `S28` (`••••7Q2c`), `S76` (`tvly-…1234`), `S93`/`S94` (`u_8f2…`, `d_41c…`).
  3. **Tabular Receipt & Stocktake Columns:** `S16` inline sale receipt, `S24` POS line items, `S86` stocktake `[system 38 | counted 36 | diff -2]`.

---

## 4. Global Layout & Ergonomic Invariants

1. **Viewport Grid:** `390 × 844 pt` baseline (scales fluidly from `360pt` compact Android to `430pt` Pro Max / tablet split-view); `20pt` horizontal screen margins; `14pt` vertical gap between cards; `16pt` internal card padding.
2. **Touch Targets:** Minimum `44 × 44 pt` hit area on every interactive control, including icon-only header buttons (`Back`, `Notifications`, `Close ×`, `Reject ×`).
3. **Persistent 5-Tab Bottom Navigation (`S11, S16, S19, S23, S27`):**
   - Tabs: **Today** (sun icon) · **Chat** (message-sparkle icon) · **Approvals** (shield-check icon + high-contrast white/silver badge count when `pending > 0`) · **Shop** (bag icon) · **Me** (user-circle icon).
   - **Why 5 tabs remain stable:** Matches `SCREEN-MAP.md` and `tokens.json`. Users without a business still see `Shop` as an optional module without being forced to configure a shop during onboarding.
4. **Top-Level Shortcut Architecture (Solving Deep-Menu Burying):**
   - `S11 Today` header includes three immediate pills/buttons: **Messages** (`S50`, with unread count), **All Tools** (`S63`), and **Notifications** (`S14`).
   - `S16 Chat` header includes a segmented mode switch (**Ask STEER** `S16` | **People Messages** `S50` | **Run History** `N08`) so users never confuse private AI chat with human-to-human messaging.
   - `S27 Me` surfaces **All Tools (`S63`)**, **Offline Sync & Conflicts (`N16`)**, and **Connected Services (`N14`)** in the top fold.
5. **Two Distinct Confirmation Models (Never Mixed):**
   - **User-Initiated Consequential Action (`S72 Confirm Before Sending` / Destructive Confirm Sheet):** When the user manually taps `Send`, `Publish`, `Release grades`, `Refund`, or `Void` themselves, a compact bottom sheet confirms immediate execution (`"You're sending this yourself, so it goes now"`).
   - **STEER-Initiated Consequential Action (`S19 Approvals` + `S20 Edit Approval`):** When STEER proposes sending, paying, publishing, deleting, or ordering overnight or during an agent run, it queues an `Approval` record (`status: pending`) and waits in `S19`.

---

## 5. Standalone Comparison Sample Artifact (No Lunacy Used)

Per the user's explicit instruction (*"We will not be making use of Lunacy now"*), no Lunacy MCP boards are created or modified. Instead, a self-contained visual comparison sheet (`docs/design/antigravity-ux/comparison-sample-preview.svg`) renders the four core screens side-by-side in the **Obsidian & Liquid Silver** monochrome glass direction:
1. `S11 Today (Obsidian & Silver)`
2. `S16 Chat with STEER (Obsidian & Silver)`
3. `S99 Voice Chat Orb (Obsidian & Silver)`
4. `S19 Approvals Queue (Obsidian & Silver)`
