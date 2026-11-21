# STEER master screen list and user flow

One document set written by Claude, Codex and Antigravity as one team. The adopted design is locked: misty grey,
black-and-white motion-blur photography, one orange flow, two-tone falling Inter Tight headlines, frosted pills and
an orange-knob call to action. The STEER AI and voice pages follow the approved orange-to-black references. Screen
implementation follows the shared kit in `docs/design/app/` after the lead marks it ready.

## Totals
| Item | Count |
|---|---|
| Full in-app screens | 118 (`96-PROTOTYPE-ROUTE-MATRIX.md` current classification) |
| Dedicated sub-pages, frames and states | 5 |
| Pop-ups and sheets (overlays) | 53 |
| External surfaces | 3 |
| Decision tables | 32 |
| End-to-end flows | 22 in `80-FLOWS.md` |
| Registered agent tools | 295 in `docs/TOOLS-INVENTORY.md`; `95-TOOL-COVERAGE.md` still needs its 289-tool snapshot reconciled |
| Route citations checked | 560, all real except the planned to-do-list edit route (marked GAP) |
| Things marked GAP (not built yet) | 289 mentions; the main ones are listed in 40-TOOL-ACTIONS-A/B |

## Read in this order
1. [00-CONVENTIONS](00-CONVENTIONS.md): how every entry is written.
2. [01-NAVIGATION](01-NAVIGATION.md): chosen bottom bar (**Today · Chat · STEER · Shop · Me**), start-up checks, global states
   G01–G12, shared pop-ups (O-FIND, O-SCAN, O-NEXT, O-PLAN, O-ASK, O-KEY, O-PERM, O-CONFIRM, O-SHARE, O-TOOLACTIONS),
   and which old screen IDs became shared parts.
3. Screens:
   - [10](10-access-today-chat-approvals.md) Sign in, first open, Today, STEER AI chat, approvals and call states (Claude)
   - [20](20-people-comms-care-settings-admin.md) People, messages, calls, nearby, spaces, email, Telegram, customer care, Me, settings, admin (Codex)
   - [30](30-work-learn-money-plan-tools.md) Shop, money, study and teaching, planning, documents, creation, All tools and every tool (Antigravity)
4. Tools inside tools: [standard actions](40-TOOL-ACTIONS-STANDARD.md), [part A](40-TOOL-ACTIONS-A.md), [part B](40-TOOL-ACTIONS-B.md).
5. [80-FLOWS](80-FLOWS.md) journeys, [90-DECISIONS](90-DECISIONS.md) decision tables,
   [95-TOOL-COVERAGE](95-TOOL-COVERAGE.md) historical tool mapping (289 of 295), [99-REVIEW-LOG](99-REVIEW-LOG.md) review findings.

## Still open
- Reconcile the 295-tool inventory against the older 289-tool snapshot in `95-TOOL-COVERAGE.md`.
- GAPs are build work for later; nothing here claims they exist.
