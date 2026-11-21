# STEER comparison-version briefs

These are four different product-design proposals. They share content, safety and navigation contracts, but their composition, spatial rhythm, component treatment and motion language are intentionally different.

## Common comparison set

Each version must include the same 17 destinations so the user can compare like for like:

1. First open / purpose selection
2. Home
3. STEER start
4. Voice
5. Chat with to-do, question and approval cards
6. Needs you
7. Approval detail + final confirmation
8. Tools hub with search and all 289 tools
9. Generic tool page
10. Shop home
11. New sale
12. Product detail
13. Learn home
14. Learning goal
15. Settings root
16. Appearance
17. Day plan

Each version gets its own `index.html`, stylesheet and script. Shared data may be read, but no version may depend on another version's layout code.

## Version A — Ember / Agent cinema

**Core inspiration:** orange agent reference, with the healthcare reference supplying information hierarchy outside agent mode.

**Composition**

- STEER start is an edge-to-edge atmospheric canvas, not a card dashboard.
- Large question sits in the lower-middle third; next-step cards partially peek horizontally.
- Voice becomes a full-screen stage with a dimensional but abstract STEER object and live transcript.
- Chat uses a dark central thread panel, orange user bubbles, plain STEER prose and visible working states.
- Non-agent areas use warm ivory/near-black surfaces and a single orange focal hero; they do not place glow behind every card.
- Bottom navigation is a dark floating capsule with labels and a warm-lit STEER state.

**Palette**

- Canvas dark: `#100805`
- Warm surface: `#1A0D09`
- Ivory canvas for utility screens: `#FBF7F1`
- Text on dark: `#FFF8F1`; secondary `#D8C8BD`
- Text on light: `#18120F`; secondary `#5E514A`
- Orange action: `#C54A00` with white text (verify actual pair)
- Accent light: `#FF8A3D` only for non-text light/orb detail
- Control line dark: rgba(255,255,255,.36) minimum

**Typography**

Inter; 40–44 px agent question. Bebas Neue only for a large time/total or optional section opener, never chat copy.

**Motion**

Light follows the active agent object; messages lift from composer; progress line travels toward the result. No constant screen-wide shimmer.

**Signature screen:** Voice.

## Version B — Sky / Editorial command center

**Core inspiration:** healthcare hierarchy, Copilot's restrained white-to-blue framing, iA Writer's typography and Things/Structured planning.

**Composition**

- White editorial canvas with asymmetrical header: date/context left, compact profile/status right.
- Home uses a single cobalt-to-ink “next important thing” window, then an unboxed two-column command grid and a vertical day rail.
- STEER start is a luminous white/blue field with the prompt aligned to a strong baseline grid, not centered like Ember.
- Tools is an index: search, pinned tools, grouped alphabetical/area rows; no bento-card overload.
- Day plan is a real timeline with time at left and state at right.
- Bottom navigation is a flat raised white rail with a sliding black selection lozenge.

**Palette**

- Canvas: `#FFFFFF`
- Surface: `#F4F6F9`; raised `#FFFFFF`
- Text: `#101216`; secondary `#4D5561`; tertiary `#68717D`
- Control line: `#7A828E`
- Action: `#111318` with white text
- Cobalt accent: `#2449D8`; soft `#E8EEFF`
- Hero: `#0F172A → #193A8A → #315FEA`, with text confined to verified dark sub-surface

**Typography**

Inter with stronger editorial line-height. Bebas Neue may be used for a large metric only. Section headings remain sentence case.

**Motion**

Content reveals along the baseline; selection lozenge slides; timeline items settle by 8 px; gradient shifts only on real agent activity.

**Signature screen:** Home/day plan hybrid.

## Version C — Mint / Visual utility marketplace

**Core inspiration:** study buddy, shoe commerce and Mela detail pages.

**Composition**

- Bright canvas with photo-first utility cards, labelled category rails and friendly prompt chips.
- Home begins with a compact question and one image-backed “continue” card, then horizontally scrollable pinned tools.
- Shop is the visual center: promotional product hero, category rail, product tiles and a precise new-sale workspace.
- Learn uses source imagery, goal progress and a path of explicit lessons.
- STEER start is embedded as a helpful workspace rather than an immersive stage.
- Bottom navigation is a wide pale rail; selected destination is a filled forest pill with label.

**Palette**

- Canvas: `#FCFEFC`
- Surface: `#F0F5F1`; raised `#FFFFFF`
- Text: `#102017`; secondary `#4D5F54`
- Control line: `#788A80`
- Action/forest: `#134D32` with white text
- Accent: `#287A52`; soft mint `#E1F1E7`
- Image tint only: pale mint, never behind body copy

**Typography**

Inter, slightly rounder spacing through components rather than a novelty font. 36 px questions, 24 px screen titles.

**Motion**

Image cards slide by 8 px, product choice changes use a contained cross-fade, learning steps focus by dimming adjacent content. No bouncing mascot behavior.

**Signature screen:** Shop home/product detail.

## Version D — Aurora / Voice instrument

**Core inspiration:** voice-recognition guide, ROOUNE and Linear agent work.

**Composition**

- Deep navy instrument panel with thin luminous paths, strong transcript typography and explicit timers/states.
- Home is a stacked signal dashboard: current priority, live/queued work, then concise rows.
- STEER start and Voice share an abstract line object but use different labels and controls.
- Chat separates user content, STEER draft and tool activity into clearly labelled layers.
- Tools uses a command/search surface plus dense but calm grouped rows, optimized for fast scanning.
- Bottom navigation is an anchored dark rail; active state uses filled shape + label, not glow alone.

**Palette**

- Canvas: `#050B18`
- Surface: `#0C1528`; raised `#121F36`
- Text: `#F5F8FF`; secondary `#B7C4D9`; tertiary `#93A2BA`
- Control line: rgba(255,255,255,.36)
- Action: `#2D5CE0` with white text
- Electric detail: `#65A5FF`; cyan is reserved for live voice paths
- Bright stops never sit behind body text

**Typography**

Inter with tabular time values. Bebas Neue may be used for the live timer or large number only.

**Motion**

Wave path responds to voice, transcript words fade in, agent steps illuminate sequentially, tool results resolve into receipts. Static states have no ambient motion.

**Signature screen:** Voice editing/chat activity.

## Cross-version distinctness test

A version fails if replacing only its variables makes it look like another. Reviewers must confirm different:

- hero composition;
- home information architecture;
- card/row strategy;
- STEER start placement;
- Tools browsing structure;
- Shop layout;
- motion signature;
- typography treatment;
- navigation shape and selection behavior, while retaining the required labels/order.

