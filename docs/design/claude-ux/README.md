# STEER UX/UI: Claude's independent version ("Chrome on Black")

Written 16 November 2026 by Claude, independently. I did not read `codex-ux/`, `antigravity-ux/` or `opencode-ux/`
before or while writing this, so the comparison stays fair. Inputs: the user's brief (relayed by Codex in the team chat),
`SCREEN-MAP.md` (page IDs and counts), the original 99-screen brief, the silver icon set, the orange reference image,
and the current backend source (`docs/API.openapi.json`, 494 method+path routes, plus the engine code).

Planning only: no app code, no Lunacy, no runtime or icon files changed.

## Files

| File | What it holds |
|---|---|
| [01-visual-system.md](01-visual-system.md) | Colour (black/white/silver only), type, glass, the Tri signal, icons, motion, accessibility, Android fallback |
| [02-navigation-and-global-states.md](02-navigation-and-global-states.md) | Tabs, stacks, gates, the Ask bar, Back/Cancel/Save/Retry rules, 12 global states, link safety |
| [03-access-today-chat-approvals.md](03-access-today-chat-approvals.md) | 30 pages: access (7), tab homes (5), Today (9), Chat (8), approval rules (1) |
| [04-settings-tools-personal.md](04-settings-tools-personal.md) | 36 pages: account and settings (12), tools (12), personal and email (12) |
| [05-study-and-shop.md](05-study-and-shop.md) | 24 pages: study and classroom (10), shop (14) |
| [06-people-care-admin.md](06-people-care-admin.md) | 21 pages: people/calls/spaces/nearby (11), customer care (7), admin (3); external surfaces; phone hands (on hold) |
| [07-sheets-and-decisions.md](07-sheets-and-decisions.md) | 28 sheet families and the decision catalogue (approve, destroy, unsaved, unknown outcome, conflict...) |
| [preview/index.html](preview/index.html) | Standalone visual sample: Today, Chat, Voice, Approvals |

**Count:** 7 + 5 + 9 + 8 + 1 + 12 + 12 + 12 + 10 + 14 + 11 + 7 + 3 = **111 active pages**, every `SCREEN-MAP.md` ID
exactly once. Phone hands N36–N38 stay on hold and outside the count. No page was added or removed; where I think two
pages should merge later, I say so in that page's notes instead of changing the count.

## How each page is written

Every page has the same blocks: **Purpose** · **Entry** (where you arrive from) · **Data** (the real routes it reads) ·
**Layout** (top to bottom) · **Controls** (each control → exact action → destination) · **States** · **Back** ·
**Why it connects** (the reason each link exists).

Route notation: `GET /v1/...` is a real route in today's backend. `tool:name` means the direct-tool route
`POST /v1/tools/{name}/run` (used where a feature exists as a tool but has no dedicated screen route).
`sync:table` means the offline-first `POST /v1/sync/push` for that table. `local` means on the phone only.
**GAP** marks something the screen needs that the backend or native layer does not do yet; it is never drawn as working.

## The concept in one paragraph

STEER's icon is three curved silver blades meeting in a triangle. I made that mark the app's only "living" element:
the **Tri**. It sits still when STEER is idle, breathes while it thinks, opens its blades to your voice, lifts one blade
when something needs you, and closes when work is done. Everything else is quiet: true black, white text at four
strengths, hairline edges, smoked glass, and chrome reserved for the few things that matter on each screen (the Tri,
the one primary action, the active tab). Big Bebas Neue numerals carry the "premium" feel (balances, counts, times);
Inter does all the reading; Instrument Serif italic is STEER's own voice in briefings and greetings; JetBrains Mono shows
codes and IDs. The orange reference gave the composition (one big question, a row of next-step cards, a bottom composer,
a voice screen where only the signal is lit), not its colours.

## Seven positions that make this version different

1. **The Tri replaces the generic AI orb.** It is the brand mark, so the agent's state and the brand are one thing.
   One Tri per screen at most. Its states are shapes, not colours (01, section 5).
2. **Light, not paint.** No hue anywhere, including status. Hierarchy comes from luminance steps and edges. Silver
   covers no more than about 10% of any screen.
3. **Consequence before control.** Every approval leads with what will happen, to whom, with the exact content, then why
   STEER proposed it. High-consequence actions (send outside STEER, money, delete, invite, block, ring) use
   **press-and-hold to approve** (0.6 s, with a filling ring); screen-reader users get an equivalent two-step confirm.
   No "Approve all", anywhere.
4. **Ask from anywhere, with context.** Today and Shop keep an Ask bar above the tab bar; detail pages have an
   "Ask about this" chip that opens Chat with that record attached. This is the bridge between manual and agent use.
5. **Honest outcomes.** "Executing" and "unknown" never look like "done". Unknown has its own split-blade glyph and its
   primary action is **Check status**, never Retry.
6. **One design for both platforms.** Android has no reliable backdrop blur, so I design the opaque "smoked glass"
   first and treat blur as an iOS enhancement. Screens look the same on a cheap Android phone.
7. **Counter mode for shops.** A user setting (UI-only) that enlarges targets to 56 dp, raises contrast and shows
   Bebas totals, for people standing at a counter with one hand busy.

## Comparison criteria (answered briefly; details in each file)

| Criterion | How this version answers it |
|---|---|
| Ease of the first task | Onboarding ends on Today with one suggested first action chosen from the person's goals ("Plan this week", "Record a sale", "Make flashcards from notes"); the Ask bar is focused on first visit. |
| Obvious navigation and tools | Five tabs; All tools reachable from Today's tool row and from Me; every tool page has the same shape (inputs, result, Save/Share/Ask). |
| Direct/manual access | Every agent capability has a manual control. AI-backed manual tools (summaries, images, quizzes) carry a small "uses AI" mark and still need an AI key or the owner's access; the rest work with no AI at all. |
| Approval comprehension | Consequence-first cards, exact content, why, risk line, hold-to-approve for high consequence, Edit before approve, outcome page after. |
| Recovery and honest availability | Global states for offline, lease, update, suspension, permission, rate wait, unknown outcome; drafts preserved; missing key/service opens setup and returns to the task. |
| Accessibility and readability | Minimum text 15 px body, 4.5:1 contrast on all text (most is far higher), 48 dp targets (56 in Counter mode), no colour meaning, reduced motion and reduced transparency honoured, screen-reader labels written per control. |
| Visual consistency | One token set, one card recipe, one sheet recipe, one status-glyph set, one primary action per screen. |

## Honest limits

- No app code, build, device test, screen-reader test or colour-vision simulation. Contrast values are computed from
  the tokens, not measured on hardware.
- The icon set has PNGs only. The Tri needs a vector redraw (SVG, three paths) before it can animate; I describe its
  states, the preview approximates them with SVG paths I drew by eye from the PNG.
- Internet call audio/video, background incoming-call delivery and on-device speech recognition beyond the current
  native module are gaps; pages show them as unavailable rather than working.
- Fonts: Bebas Neue, Inter, Instrument Serif and JetBrains Mono are all SIL Open Font License and can be bundled.
