# STEER premium design system

Version 2.0, 18 November 2026. This file supersedes the earlier single-layout `DESIGN-SYSTEM.md` for the comparison prototypes.

## 1. Product principles

1. **Understand before acting.** A person can tell what STEER will do, what it needs and what happened.
2. **One strong next step.** Each screen has one visually dominant action.
3. **Stable navigation, adaptive workspaces.** The five destinations never move; the workspace layout fits the job.
4. **Premium through restraint.** Strong type, useful imagery and controlled depth replace decoration.
5. **Agent work stays visible.** Thinking, drafting, asking, waiting, sending, done and unknown are distinct states.
6. **Every consequential action is inspectable.** Exact content precedes confirmation; no approve-all.

## 2. Shared shell contract

Every version must implement:

- Fixed bottom navigation in this order: **Home · Tools · STEER · Shop · Settings**.
- Labels always visible; STEER may be visually emphasized but does not protrude unpredictably.
- Home exposes the person's eight pinned tools in one tap.
- Tools search exposes every one of the 289 tools in at most two taps.
- The top bar contains page identity, optional back action and at most two contextual actions.
- System status, offline state and private/shared-phone behavior are available without hiding in a drawer.
- At 200% text, content reflows into one column and actions remain reachable.
- Minimum tested viewport: 360 × 800 CSS px.

## 3. Core dimensions

```css
--space-1: 4px;
--space-2: 8px;
--space-3: 12px;
--space-4: 16px;
--space-5: 20px;
--space-6: 24px;
--space-8: 32px;
--space-10: 40px;
--space-12: 48px;
--space-14: 56px;

--gutter: clamp(20px, 5.6vw, 24px);
--target-min: 48px;
--radius-control: 14px;
--radius-card: 22px;
--radius-hero: 28px;
--radius-sheet: 30px;
--radius-pill: 999px;
```

Use an 8 px rhythm for layout and 4 px only for fine alignment. Touch targets never inherit the optical size of the icon.

## 4. Typography

Local fonts: `Inter` for reading and `Bebas Neue` for optional large display moments.

| Token | Size/line | Weight | Use |
|---|---:|---:|---|
| Display XL | 44/46 | 650 | One question or value; clamp to 38 at 360 px |
| Display | 36/40 | 650 | Agent prompt, voice transcript |
| Title | 28/34 | 650 | Screen title |
| Section | 20/26 | 650 | Major in-page section |
| Heading | 17/24 | 650 | Card and row title |
| Body | 16/24 | 400 | Reading and descriptions |
| Body strong | 16/24 | 600 | Emphasis and values |
| Small | 14/20 | 450 | Metadata |
| Label | 12/16 | 650 | Short uppercase section label, +0.06em |

No body text below 14 px. Approval text, prices, recipients and permission explanations are at least 16 px.

## 5. Shared semantic colour contract

Each version defines its own visual tokens, but all must expose these semantic names:

```css
--canvas;
--surface-1;
--surface-2;
--surface-raised;
--text-1;
--text-2;
--text-3;
--line-decorative;
--line-control;
--action;
--on-action;
--accent;
--accent-soft;
--focus;
--scrim;
--success-shape;
--warning-shape;
--danger-text;
```

Text pairs must pass 4.5:1; `--line-control`, icons and controls must pass 3:1. Decorative dividers may be quieter only when they do not define a control boundary.

## 6. Status language

| Status | Shape | Required copy |
|---|---|---|
| Draft | open corner | Draft |
| Ready | outlined check | Ready |
| Needs you | filled dot in ring | Needs you |
| Sending | moving line/progress ring | Sending |
| Working | progress ring | Verb phrase, e.g. “Checking stock” |
| Waiting | clock | Waiting for… |
| Done | check in solid circle | Done plus receipt/result |
| Failed | cross in outlined circle | Failed plus recovery action |
| Unknown | question in diamond | Not confirmed · Check status |
| Offline | broken link/cloud | Offline plus what remains available |

Colour never carries the meaning alone.

## 7. Component system

### Header

48 px minimum controls, one-line title, at most two trailing actions. Back actions include accessible labels. Hero screens may use a transparent header only when all content beneath remains readable.

### Hero surface

Contains one message/value, one supporting line and one primary action. At least 24 px padding. A hero never contains a dense form. If gradient stops vary in luminance, text sits on a verified solid sub-surface.

### Row

Minimum 64 px; 72–84 px when an image or two lines are present. Anatomy: optional 40–48 px image/icon, title, one supporting line, right-aligned value/state, optional chevron. Duplicate generic titles add the engine or object name.

### Card

Cards group one object or decision. Adjacent simple rows use sections and dividers instead of putting every row in a card.

### Prompt/choice chip

Minimum 48 px high. Text wraps; it never truncates the decision. Selected state uses fill plus check/word, not colour alone.

### Composer

Floating layer with attachment, input, context/mode label and mic/send. Attachment and mic each have 48 px targets. Agent context is visible. Sending animates into the thread; unknown sends become “Check status”.

### Approval card

Always shows action, recipient/destination, exact text/amount/object, timing, reversibility and source. Actions are per item. External or irreversible actions open the final confirmation sheet.

### Final confirmation sheet

Restates exact consequences and offers one clear Confirm button plus Cancel. Confirmation produces a receipt with timestamp and Undo when genuinely reversible.

### Tool page

Shows purpose, current object/result, up to five primary fields, then “More options”. Tools with eight or more parameters must use grouped sections or a dedicated workflow—never a raw form dump. Standard actions keep the same order.

### Standard action row

Save draft · Share · Send nearby · Export · Ask STEER · Remind · Pin · More. Destructive actions live under More and require the appropriate confirmation.

### Global state panel

Loading, empty, offline, error and no-permission variants use the same footprint to prevent layout jumps. Each includes a plain explanation and one recovery/fill action.

## 8. Overlays and decision surfaces

| Surface | Use | Behavior |
|---|---|---|
| Bottom sheet | Short choices, filters, recurrence, permissions | 30 px top radius, 40% scrim, drag handle plus explicit Close |
| Full-screen task | Creation/editing with more than one section | Preserves draft and warns before discarding |
| Popover | Nonessential contextual actions on large screens only | Converts to bottom sheet at 360 px |
| Toast | Reversible acknowledgement | Includes Undo; never for unknown outcomes |
| Inline decision | Question in chat/workflow | Stays in context and records the answer |
| Final confirm | External/irreversible action | Exact preview, Confirm and Cancel |

## 9. Motion system

Base easing: `cubic-bezier(.2,.8,.2,1)`.

- Immediate press feedback: 90 ms.
- Chip/filter selection: 140–180 ms.
- Route transition: 200–240 ms.
- Sheet: 260 ms.
- Approval to receipt: 280 ms.
- Count interpolation: 400–600 ms.
- Voice amplitude: live response, smoothed; state label remains visible.
- Agent progress may loop only while real work is active and must include Stop.

Named prototype loops are limited to state-bearing feedback: Sky's `.btn.busy:after` is the temporary execution progress sweep and `.workline i` is the visible in-chat working indicator. Both appear only while work is active, stop when the state changes, and are disabled by `prefers-reduced-motion`. Ambient voice-orb and waveform motion must always retain a readable state label.

No spring overshoot on consequential actions. A gentle critically damped spring is allowed only for the voice object and nonessential card placement. Reduced motion disables loops, parallax, shared-element travel and scale; use a 120 ms fade.

## 10. Imagery system

Two coordinated sets are required:

- `assets/light/`: soft neutral daylight, warm-white or pale-grey background, gentle contact shadow.
- `assets/dark/`: warm charcoal-to-umber background, controlled orange rim, preserved object colour and clean edges.

Framing:

- Products: 4:3 or square, 15% breathing room, three-quarter front angle, no logos/text.
- Portraits: chest-up, direct or slight three-quarter view, neutral wardrobe, authentic Nigerian/West African diversity, no beauty-filter look.
- Learning: 4:3 editorial still life/lifestyle, negative space kept away from important content.
- Shop interior: 16:9, realistic small independent shop, shelves readable but unbranded.

Generated assets are provenance-labelled in `assets/SOURCES.md`. No user API keys are used.

## 11. Accessibility and test gates

Every version must pass before gallery inclusion:

1. Text contrast ≥ 4.5:1; controls ≥ 3:1.
2. All targets ≥ 48 px.
3. 360 px width and 200% text without horizontal scrolling.
4. Reduced-motion mode.
5. Visible focus and screen-reader labels.
6. No emoji.
7. Loading, empty, offline, error and no-permission states.
8. Exact approval previews; no approve-all.
9. All 289 tools reachable in at most two taps.
10. Fixed labelled five-tab navigation.
11. Another agent reviews the version and records findings.

