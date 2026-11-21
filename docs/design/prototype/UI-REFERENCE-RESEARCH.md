# STEER premium UI reference research

Status: approved foundation for prototype work, 18 November 2026.  
Owner: Codex, overall project lead.  
Scope: all 18 local references dated 15 November plus the official shipped-app reference packs in `Downloads/STEER-UI-References/`.

## Executive conclusion

The references do not point to one colour scheme. They point to one quality bar:

1. One dominant visual idea per screen.
2. A clear reading order: context, primary object, next action, detail.
3. Large type used for a real question, number or state—not decoration.
4. Depth used to separate layers, not to decorate every card.
5. Images used where recognition matters: products, people, places and learning material.
6. Persistent controls stay predictable while content layouts adapt to the task.
7. Motion explains state changes and continuity.

STEER must therefore feel like one premium product with four deliberately different design proposals, not one template recoloured four times.

## Measured visual grammar

The following ranges are the common, reusable proportions visible across the strongest references when normalized to a 390 px mobile viewport.

| Property | Working range | STEER rule |
|---|---:|---|
| Page gutter | 20–24 px | 20 px at 360; 24 px at 390+ |
| Section gap | 28–40 px | Default 32 px |
| Card padding | 16–22 px | 20 px default; never below 16 |
| Control height | 48–58 px | 52 px default; never below 48 |
| Card radius | 18–28 px | 20/24/28 tiers |
| Sheet radius | 28–34 px | 30 px top corners |
| Main headline | 32–44 px | 36/40 default; reflows at 200% text |
| Screen title | 22–28 px | 24/28 depending on version |
| Body | 15–17 px | 16/24 default |
| Metadata | 12–14 px | 13/18 minimum with strong contrast |
| Bottom navigation | 72–88 px | 80 px plus safe area |
| Hero depth | 26–42% of first viewport | Must still reveal the next section edge |

The premium effect comes from consistent ratios and quiet empty space. It does not require tiny text, many shadows or heavy blur.

## What each local reference contributes

| Reference | Keep | Do not copy |
|---|---|---|
| Orange AI agent | Big opening question, horizontal next-step cards, edge-to-edge agent atmosphere, central listening object, right/left conversation rhythm, bottom composer | Autonomous-deployment claims, orange body text, low-contrast glow, icon-only controls, model clutter |
| Healthcare app | Greeting → hero object → compact metrics → labelled quick access; image-led detail with one fixed CTA | Healthcare claims, tiny KPI captions, four-tab navigation |
| Study buddy | Direct learning question, prompt starters, trust line, uncluttered white canvas | Mascot dependence, unsupported offline-AI claim, three-tab shell |
| Shoe shop | Product-first hero, category rail, strong product cards, variant chips, fixed detail CTA | Hamburger navigation, floating unlabelled cart, brand marks, green everywhere |
| Voice guide | Visible transcript, timer, one main microphone, editing as a distinct state | Decorative waveforms replacing status text, tiny toolbar targets, glow behind body copy |
| Noro assistant | Simple purpose selection, visible setup progress, generous white space | Robot mascot, pastel contrast, long onboarding before value |
| Language learning | Path/progress structure, labelled practice actions, explicit voice practice | Reward/flame symbols, lock states communicated only by colour, mascot |
| Soro interiors | Warm editorial photography, layered dashboard, content plus useful controls | Low-contrast brown text, photo on every surface, ornamental card overload |
| ROOUNE | Restrained metric groups, connected-service states, confident dark presentation | Tiny labels, unlabelled glyphs, dark mode as the only mode |
| Dola assistant | Mode chips, creation parameters, clear voice/image mode changes | Purple/orange neon mix, multiple glowing focal points |
| Zentra finance | Focused message, explicit Next and Skip, soft cobalt light as one hero atmosphere | Paywall pressure, gradient behind fine print, ambiguous locked/check states |
| Direct-manipulation gift | Strong selected-object treatment and physicality | Essential drag-only gesture; promotional content |
| DiWander travel | Search/filter/result hierarchy and image cards | Glass clutter, crypto imagery, tiny marketing labels |
| AgentAI landing | One-accent discipline and bold editorial rhythm | Website density, invented claims, tiny mobile sections |
| Kinetic presentation | Confident typography and monochrome imagery | Angled phone collage as app UI, oversize decorative type inside tasks |
| Paywall concept | Selected-plan hierarchy and fixed primary action | Urgency pressure, reviews as manipulation, inconsistent prices |
| Motion-blur poster | Controlled photographic energy for marketing-only moments | Blurred functional text or controls |

## What the shipped apps contribute

| Pattern | Source | Application in STEER |
|---|---|---|
| One calm row anatomy | Things, Mela, Linear | Icon/image, title, one context line, right-aligned state/action |
| Fixed events and movable tasks together | Things, Structured | Day plan uses one timeline, not separate disconnected tabs |
| Tools inside an item | Mela | Detail pages expose labelled standard actions in place |
| Current step at full contrast | Mela cooking mode | Active routine, lesson, call or agent step; other steps dim but remain readable |
| Provenance by emphasis | iA Writer | User text full contrast; STEER draft labelled and visually quieter |
| Number → visual → rows | Monarch | Money, reports and summary screens |
| Exact proposal + reason | Copilot | Approval rows show object, amount/content, recipient and reason |
| Separate agent work block | Linear | Agent activity never merges invisibly into user-authored content |

## Typography research

The strongest screens use a neutral grotesk for almost everything. Their premium quality comes from weight, line-height and spacing rather than novelty fonts.

- Inter is the reading face because it is already licensed in the project, clear at small sizes and reliable on Android.
- Bebas Neue may appear only in large numeric moments, section openers or optional marketing art. It is never body text, form text, approval text or navigation.
- Headlines use sentence case. Uppercase is reserved for short 12–13 px section labels with tracking.
- A screen has at most four simultaneous weights: 400, 500, 600 and 700.
- Money and time use tabular figures.
- User-authored and STEER-authored text must be labelled, not distinguished only by font style.

## Colour and gradient research

The good references treat a gradient as atmosphere around one focal object. The weak references place glow behind copy or use different saturated colours for every category.

Rules:

1. One named accent family per version.
2. One gradient-bearing region per screen, excluding the tiny persistent STEER mark.
3. Body copy always sits on a verified solid or sufficiently dark sub-surface.
4. White text is not placed over a gradient stop unless every possible stop beneath it passes 4.5:1.
5. Controls and borders pass 3:1 against their immediate surface.
6. Status always has a word and shape; colour is secondary.

## Depth, glass and shadow research

Premium depth has three levels only:

1. Canvas: no shadow.
2. Raised content: subtle border or tonal separation, normally no shadow.
3. Floating layer: navigation, sheet, composer or toast; one soft shadow and optional restrained glass.

Glass is allowed only when the background remains legible, Android blur has a flat translucent fallback, and the glass object represents a floating layer. Lists and ordinary cards are not glass.

## Imagery research

Images are functional when they let a person recognize something faster than text:

- Shop: product photo, shop interior and people.
- Learn: source material and study context.
- People: recognizable portraits.
- Travel/place: photo where available.

All generated prototype imagery must be unbranded, contain no text or logos, use consistent focal length and lighting, and have a second background treatment for dark and light versions. Decorative AI robots and mascots are excluded.

## Icon research

- Use the user's STEER silver mark as the product mark, not as every action icon.
- Functional icons use one 1.75–2 px rounded line family.
- Every unfamiliar icon has a visible label.
- Bottom-navigation labels are always visible.
- Filled shapes indicate selection; outline shapes indicate availability. State words remain present.
- No emoji and no mixed icon families.

## Motion research

Motion must answer one of four questions: what changed, where did it go, is it still working, or what needs attention?

| Event | Motion | Duration |
|---|---|---:|
| Tap/press | 0.98 scale or tonal response | 80–120 ms |
| Route change | shared header/content cross-fade with 8–12 px travel | 180–240 ms |
| Sheet | bottom entry over scrim | 240–280 ms |
| Message send | composer content lifts into the thread | 180–220 ms |
| Agent work | thin progress path plus explicit verb and Stop | continuous, stateful |
| Approval complete | button progress → receipt row | 220–300 ms |
| Voice | amplitude-reactive object plus live transcript | live; not decorative |
| Count | restrained numeric interpolation | 300–600 ms |

Reduced motion replaces transforms and loops with a 120 ms opacity change. Long-running agent work always has text and a Stop control; the animation is never the only state indicator.

## Rejected patterns

- A single layout recoloured four ways.
- Plain black-and-white without hierarchy, imagery or atmosphere.
- Multiple accent colours competing on one screen.
- Approve all or ambiguous approval consequences.
- Decorative glass on ordinary rows.
- Body copy over a bright gradient.
- Emoji, mascots and unlabelled icon-only navigation.
- Tiny chips below 48 px.
- Form dumps for complex tools.
- Claims that a feature, integration or outcome exists when it is unknown.

