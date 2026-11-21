# STEER UX standards (mandatory for every agent)

User decision, 18 Nov 2026: **the UX must be good, and the UI must be clean.** Every screen, sheet, flow and
component that any agent (Claude, Codex, Antigravity, OpenCode) designs or builds must meet this file. A screen that
fails any **MUST** below is not done. Sources: the three research reports (`docs/research/`,
`docs/design/codex-ux/research/`, `docs/design/antigravity-ux/DEEP-RESEARCH-2026-11-17.md`), OpenCode's
`docs/design/opencode-ux/08-research-clean-ui-ux.md` (49 rules, numeric tokens), WCAG 2.2, Apple HIG and Material 3.

## 1. Clean
- MUST: one primary action per screen, visually obvious. Secondary actions are quieter; destructive ones are never
  the most prominent.
- MUST: white background with black UI elements is the default (user's direction); at most **one** accent colour, used
  only for the active tab, primary button, badges and decisions. Dark mode is an option, not the default.
- MUST: **no emoji** anywhere in the UI. Line icons from one set, always with a text label unless universally known.
- MUST: generous spacing; nothing decorative that doesn't help someone do or understand something.
- MUST: one type family for reading (plus at most one display face for big numbers/headings). Body text ≥ 15–16 px,
  line length 45–75 characters.
- MUST NOT: gradients, glow, glass or shadows as decoration on every element. Depth only where it shows layering
  (sheets, the tab bar).

## 2. Easy to find, few taps
- MUST: bottom bar **Home · Tools · STEER · Shop · Settings**, labels always visible, never changing by itself.
- MUST: the person's top 8 tools are 1 tap from Home; any tool ≤ 2 taps (Tools → tool); typing a tool's name in the
  Ask bar always finds it, before any AI is used.
- MUST: **tools inside tools.** Each tool shows a short summary where it appears; its page holds the thing, editable in
  place, plus the standard actions (Save/draft, Share, Send nearby, Export, Ask STEER, Remind, Pin, Duplicate,
  Delete, Undo, in the same place every time) and its own extra elements and settings
  (`docs/design/master-flow/40-TOOL-ACTIONS-*.md`).
- MUST: next actions on every record (a receipt offers Add expense; notes offer Make flashcards).
- MUST: pinned items never move by themselves; suggestions are shown separately and say why.

## 3. Honest and safe
- MUST: approvals show exactly what will happen (recipient, full text, amount) before the button. Reversible = one tap
  + Undo; leaves STEER or can't be undone = a deliberate second confirm. Never "Approve all".
- MUST: "sending" / "not confirmed" never look like "done". Unknown outcome → Check status first, never auto-retry.
- MUST: permissions and AI keys are asked when first needed, with a one-line reason and the step-by-step guide.
- MUST: offline, empty, error, no-permission and loading states are designed for every screen (global states G01–G12).
  Empty states offer the tool that fills them.
- MUST: never claim a feature exists when the code doesn't have it (GAPs stay labelled until built).

## 4. Accessible (minimums)
- MUST: text contrast ≥ 4.5:1; icons, borders and controls ≥ 3:1; tap targets ≥ 44 pt / 48 dp.
- MUST: colour is never the only signal: every status has a word and a shape.
- MUST: every control has a screen-reader label; supports text size up to 200% without breaking; respects reduced
  motion; press-and-hold always has a tap alternative.
- MUST: plain, short words; numbers and money in the person's currency; times in their time zone.

## 5. Fast on real phones
- MUST: designed and tested for low-cost Android (2–3 GB RAM, small screens, bright sunlight), costly data and shared
  phones (app lock, private notification previews).
- MUST: responses feel instant (< 0.1 s feedback on tap; a progress line after 1 s; no unexplained waits over 10 s).
- MUST: motion 100–300 ms, purposeful only; no heavy blur on Android.

## 6. Process (how agents work)
- MUST: no screen or styling code until the user starts the UI phase; no build without the user's approval.
- MUST: every screen follows `docs/design/master-flow/00-CONVENTIONS.md` (every button names its destination and
  route) and uses the shared overlays and decisions instead of inventing new ones.
- MUST: another agent reviews every screen against this file and runs the route and link checks before it counts as
  done; findings go in `99-REVIEW-LOG.md`. "All passed" without checks is not a review.
- SHOULD: test journeys with 5–8 real people per group (shop owner, student, teacher, support agent) on a real
  low-cost phone before building widely.

## 7. Reference apps to study (clean, shipped, well regarded)
| App | Why look at it |
|---|---|
| Things 3 (culturedcode.com/things) | Apple Design Award winner; calm, clean task lists; quick entry; great empty states |
| Copilot Money (copilot.money) | Apple Design Award finalist; money made readable; clear charts and categories |
| iA Writer (ia.net/writer) | 2025 ADA finalist; typography-first, almost no chrome |
| Mela (mela.recipes) | 2025 ADA finalist; a tool page that holds everything for one item (tools inside tools) |
| CapWords | 2025 ADA winner (Delight); photo → learning cards, close to STEER's scan → flashcards |
| Structured (structured.app) | Day planner timeline; directly relevant to the N39 Day plan |
| Monarch Money (monarch.com) | Calm money dashboard |
| Linear (linear.app) | Fast, keyboard-and-command-first; a model for STEER's finder and slash commands |
Browse real screenshots of these and others on Mobbin (mobbin.com). Study their structure, spacing and flows; never
copy their branding, layouts pixel for pixel, or assets.

## 8. Screen checklist (every screen must pass)
1. One obvious primary action. 2. Every button names its destination. 3. Loading, empty, offline, error and no-permission
states exist. 4. Text ≥ 4.5:1, controls ≥ 3:1, targets ≥ 44/48. 5. No emoji, icons have labels, one accent at most.
6. Works at 200% text and in a 360-px-wide screen. 7. Consequential actions show exact content and need a deliberate
confirm. 8. Uses shared overlays/decisions. 9. Standard tool actions in the standard place. 10. Reviewed by another
agent with route and link checks.
