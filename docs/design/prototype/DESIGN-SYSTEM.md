# STEER design system v1 ("Sky") — shared by every agent

Decided 18 Nov 2026 from the user's direction: clean, black and white, good spacing, no emoji, the **layout** of the
orange agent image (not its colour), and a **white-to-blue gradient** as the one creative accent. Must also pass
`docs/design/UX-STANDARDS.md`. Code: `docs/design/prototype/` (`styles.css` tokens + components, `app.js` shell,
router and helpers, `screens/*.js` one file per agent).

## 1. Colour
| Token | Value | Use |
|---|---|---|
| `--bg` | #FFFFFF | every page |
| `--surface` / `--surface-2` | #F6F7F9 / #EEF1F5 | grouped cards, inputs |
| `--line` / `--line-strong` | #E2E5EA / #C2C8D0 | dividers / control borders (≥3:1 for controls) |
| `--ink` / `--ink-2` / `--ink-3` | #0B0C0E / #474D56 / #646B75 | text (all ≥4.5:1 on white) |
| `--blue` / `--blue-ink` / `--blue-soft` | #2D5BFF / #1A3BC0 / #EAF0FF | the ONE accent |
| `--sky` | white → #F1F5FF → #DCE6FF | STEER start screen and voice screen backgrounds only |
| `--night` | #0B0C0E → #14244F → #2D5BFF | the ONE dark hero card per screen (Home, Shop, Money) |
| `--orb` | radial white → light blue → blue → deep navy | STEER's mark (tab, chat, voice) |
Rules: black is the colour of action (primary buttons, active tab). Blue is the colour of STEER (orb, thinking line,
progress, focus ring, links). Gradients appear on at most **one** surface per screen. Status is word + shape, never
colour alone: Done (check), Waiting (clock), Needs you (dot), Failed (cross), Not confirmed (question).

## 2. Type
Inter for everything (system-ui fallback). Display 32/36 600 −0.02em (one per screen: the question headline or the big
number) · Title 22/28 600 · Heading 17/24 600 · Body 16/24 400 · Small 14/20 · Label 12/16 600 uppercase +0.06em
(section labels, like the study app). Numbers use tabular figures.

## 3. Space and shape
4-pt scale: 4 8 12 16 20 24 32 40 56. Page gutter 20. Between sections 32. Inside cards 16–20. Radius: 12 (inputs,
rows), 20 (cards), 28 (hero card, sheets), 999 (pills, buttons, tab bar). Targets ≥ 48. One shadow only, for things
that float (tab bar, sheets, toast).

## 4. Components (in `app.js` → `STEER.ui`)
header (back, title, one trailing action) · section label · row (icon, title, sub, trailing, chevron) · card ·
hero card (night gradient, big number) · chips (prompt chips, filter chips) · next-step cards row (horizontal scroll,
from the orange agent) · composer (attach, model pill, input, mic/send) · orb · primary button (black, full width, arrow
circle like the health app) · secondary (outline) · destructive (text, red is NOT used: word "Delete" + confirm) ·
sheet (slides up) · confirm sheet (exact content, deliberate second tap) · toast with Undo · tool page (fields from
the tool's inputs + the standard action bar) · empty state (offers the tool that fills it) · skeleton.

## 5. Motion (calm, 150–300 ms, ease-out `cubic-bezier(.2,.8,.2,1)`, no bounce)
| When | What moves |
|---|---|
| STEER is thinking | orb breathes (scale 1 → 1.04, 2.4 s loop); a thin blue line slides under the header |
| Listening (voice) | orb scales with the voice level; words appear one by one under it |
| Sending / running | button shows a progress line, then morphs into a check and the word "Sent"/"Done" |
| Not confirmed | button settles to "Check status" with a question mark, never a check |
| Sale / total / goal | number counts up (600 ms) |
| Lists and cards | stagger in 40 ms apart, 8 px rise |
| Tab change | cross-fade 180 ms; the black active pill slides to the new tab |
| Sheet / approval | slides up 260 ms over a 30% scrim |
| To-do step done | the step's ring fills, the line strikes through |
| Loading | skeleton blocks with a slow light sweep |
`prefers-reduced-motion`: everything becomes a 120 ms fade; the orb stops breathing.

## 6. Layout patterns (from the reviewed images)
- **STEER start** (orange agent 1): avatar + "Good evening" top-left, bell + history top-right, big question
  "What are we doing today?", next-step cards row, composer pinned at the bottom.
- **Voice** (orange agent 2 + voice guide): sky background, close pill on top, centred orb, "STEER is listening",
  the words large, a row of three controls with a big mic in the middle.
- **Chat** (orange agent 3): your messages right in black bubbles, STEER's plain text left with a small orb, a
  "STEER is working" line, plan card (to-do) and question card inline, composer at the bottom.
- **Home** (health app): greeting, one night hero card (next thing / today's number), quiet stats row, labelled
  quick-access circles (pinned tools), then Needs you, Today, Messages.
- **Detail pages** (health + shoe app): title, facts, choice chips, a bottom action bar = one black primary + one
  secondary icon button.
