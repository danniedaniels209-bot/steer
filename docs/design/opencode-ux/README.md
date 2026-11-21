# STEER UI plan — OpenCode version

Planning only. No UI exists yet: `mobile/App.tsx` is a 17-line stub whose own comment says
"Only storage/session lifecycle is active. Screens and styling are on hold by user request."
Nothing in this folder is implemented, and no runtime/UI source is edited by it.

This is a third, independent reading of the same brief handed to Codex and Antigravity. It does not
replace, extend or correct `docs/design/codex-ux/` or `docs/design/antigravity-ux/`; those are
separate opinions on purpose, so the user can compare three.

Baseline: `docs/design/SCREEN-MAP.md` — **111 active pages** (76 retained brief pages + 35 additions),
3 phone-hands pages deferred, ~21 reusable sheet families, 13 existing state frames.
S- and N-IDs are used unchanged so the three versions can be diffed by ID.

## What is in this folder

| File | Contents |
| --- | --- |
| `01-design-system.md` | The monochrome system: colour/alpha rules, type roles and licences, grid, materials (glass + liquid silver), elevation, motion, accessibility, React Native/Expo constraints. |
| `02-navigation-and-states.md` | Five tabs, per-tab stacks, the activation gate, the seven global states, Back/Cancel/save/retry rules, permission re-checks. |
| `03-screens-access-today-chat.md` | S2–S5, N01–N03, S11/S16/S19/S23/S27, S13–S15, S30, S78, N04–N07, S71, S79, S82, S99, N08–N11, S22. |
| `04-screens-tools-settings-people.md` | S28/S29/S31/S76/S77/S80/S81, N12–N16, S40/S41/S63–S75, S32/S42–S47, N17–N21, S34–S37/S83, N25–N29, S48–S54, S97/S98, N22–N24. |
| `05-screens-shop-care-admin.md` | S24–S26, S84–S90, N30–N33, S55–S59, N34/N35, S92–S94. |
| `06-overlays-and-decisions.md` | Sheet families, the decision catalogue (approval, destructive, unsaved, conflict, delivery-unknown, permission, rate-wait), copy patterns. |
| `07-sample-screens.md` | Today, Chat, Voice, Approval written out in this direction, with the layout reasoning. |
| `08-research-clean-ui-ux.md` | Evidence base: clean-UI rules (CU-01–13), UX rules (UX-01–49), the clean-vs-usable conflicts with rulings, a 30-item review checklist, and the places this plan departs from consensus. |
| `09-day-goal-and-timetable.md` | Day goal + timetable + reminders: model, API grounding, **N39 Day plan** (accepted 17 Nov, pending paste into `SCREEN-MAP.md`), timing rules, reminder-vs-alarm capability truth, agent limits, and the engine answers. |
| `preview/index.html` | Standalone monochrome preview of those four screens. Planning artifact, not app code. |

## Sources of inspiration, and what was deliberately not taken

The brief allows inspiration from the amber AI-agent reference the user supplied
(`Downloads/AI Agent Mobile App UI Animation for Automation Pl.jpg`). What is taken is **structure
only**: one greeting + two quiet icon actions at the top, one large editorial question, one row of
choice cards where the third card is deliberately clipped by the screen edge as an affordance, one
calm composer pinned at the bottom with a model pill and a single circular action, and a voice view
in which everything except the orb recedes.

Deliberately **not** taken: the amber/orange palette, the molten orb colour, the fabricated
crypto-liquidity agent cards, the "AlphaRaptor / core agent parameters" body copy, and the
chip-heavy suggestion rows that imply features STEER does not have. The user's later decision is
black/white/liquid silver, and STEER's real grammar is approvals, honest availability and recovery —
not autonomous trading.

The other references in `Downloads` from 2026-11-15 were read for component-level craft (radio-row
decisions, locked-progress timelines, trust/offline badges, bento hubs, sticky dual CTAs). No layout
from any of them is reproduced; each pattern is re-expressed in monochrome against STEER's own
inventory. See `07-sample-screens.md` §6 for the pattern-to-screen mapping and the explicit
"do not copy" list.

## The seven comparison criteria, answered up front

| Criterion | Where this plan answers it |
| --- | --- |
| Ease of first task | `02` §3: Today opens on one question and one composer; the activation gate is the only blocker and it explains itself. |
| Obvious navigation / tools | `02` §1–2: five tabs, unlimited-depth stacks, **All tools** reachable from Today and Me, every module owned once (no duplicate Approvals/Contacts/Documents). |
| Direct / manual access | `03`–`05`: every screen lists manual controls first, agent entry as an equal path; no feature is agent-only. |
| Approval comprehension | `06` §2: consequence-first cards, exact action + exact text, `executing`/`unknown` never collapsed into "done". |
| Recovery and honest availability | `02` §4–5 and `06` §3: offline/lease/update/suspended/unknown states each say what is true and what to do next. |
| Accessibility / readability | `01` §7: contrast floors, control sizes, focus, dynamic type, monochrome status triples (icon + shape + text, never colour alone). |
| Visual consistency | `01` §2–6: one bloom, one primary per screen, one elevation language, one silver budget. |

## Honest limits of this version

- This folder is still a specification, with one exception: the day goal + timetable slice described
  by `09` (and its §12.1 build status) now exists in `mobile/src/dayplan` and `mobile/src/app`. The
  other 111 screens remain drawn on paper only, with no code and no device test.
- No colour-vision simulation was run. Monochrome removes hue confusions but not luminance ones; the
  spec therefore forbids colour-only signals everywhere, which also covers it.
- The icon export has **no vector source**. The app mark needs a re-drawn SVG before it is used inside
  the UI at 24–40 px; the PNGs are only safe for launcher/store use.
- Android cannot do iOS-style backdrop blur everywhere. `01` §5 defines a no-blur fallback that must
  be designed as a first-class look, not a degradation.
- Sheet and state counts follow the map's families; individual form steps inside a family are named
  but not each drawn as its own page.
- The built slice has never run on a phone. The OLED-black test, real alarm delivery, and the
  force-stop behaviour are untested claims until someone runs it on hardware.
