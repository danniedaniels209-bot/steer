# STEER master screen list and user flow: shared rules

ONE document set, written by all agents as one team (user decision, 17 Nov 2026). Not separate versions.
Claude coordinates and integrates; each agent writes its assigned area, then reviews another agent's area.
Visual style is PAUSED: describe content, controls, connections and decisions only (no colours or styling).

## Basis (what counts as true)
1. The current code: engine routes (`docs/API.openapi.json`, regenerate if stale), agent tools (`GET /v1/tools`,
   `engine/src/steer/*/tools.py`), mobile client (`mobile/src`).
2. `docs/design/SCREEN-MAP.md` page IDs (S01–S99, N01–N38) are the starting inventory. Add, merge or remove pages only
   with a one-line reason in the change log of your file.
3. The earlier specs (`claude-ux/`, `codex-ux/`, `antigravity-ux/`, `opencode-ux/`) and the three research reports are
   input: take the best, cite which. Don't invent features the code doesn't have; mark anything missing as **GAP**.
4. New agent abilities (17 Nov): `ask_user` (STEER pauses with a question and options; answer via
   `POST /v1/agent/runs/{id}/answer`), `plan_update` (STEER's own to-do list per job, stored on the run as `plan`),
   calls by STEER ID: internet one-to-one and group (up to 8 people), nearby one-to-one over local Wi-Fi/hotspot
   (Bluetooth cannot carry calls).
5. Research decisions already accepted by the user: visible labelled bottom tabs, no hamburger; tabs never change by
   themselves; pinned tools separate from suggested ones; one first-open screen; permissions and AI keys asked when
   first needed; approvals tiered by reversibility, never "approve all"; voice shows the transcript before actions.

## Files
| File | Owner | Content |
|---|---|---|
| `00-CONVENTIONS.md` | Claude | This file |
| `01-NAVIGATION.md` | Claude | Tabs, stacks, start-up gates, global states, deep links |
| `10-access-today-chat-approvals.md` | Claude | Sign in, onboarding, Today, Chat (incl. ask_user, plan, voice), Approvals, Activity |
| `20-people-comms-care-settings-admin.md` | Codex | People, messages, calls, nearby, spaces, email in/out, Telegram, customer care, Me/settings/keys/devices/sync, admin |
| `30-work-learn-money-plan-tools.md` | Antigravity | Shop, money, study/education/classroom, calendar/tasks/reminders/habits/trips, documents/files, All tools and every direct tool |
| `80-FLOWS.md` | Claude (all contribute) | End-to-end journeys as mermaid diagrams |
| `90-DECISIONS.md` | Claude (all contribute) | Every decision table |
| `95-TOOL-COVERAGE.md` | Antigravity | Every registered tool → screen(s) where a user can use it + how the agent uses it |
| `99-REVIEW-LOG.md` | all | Review findings and how each was resolved |

## Screen entry format (use exactly this)

```
### S11 · Today
- Purpose: one sentence.
- Who: everyone | role/permission needed.
- Entry: every place that leads here (screen IDs, notifications, deep links).
- Data: routes read (METHOD path).
- Elements (top to bottom):
  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
- States: loading / empty / offline / error / no permission / other (link to D-tables).
- Back: where Back goes; unsaved-changes rule.
- Tools covered: tool names this screen exposes.
```

Sheets and pop-ups use IDs `O01…`, global states `G01…`, decision tables `D01…`, flows `F01…`.
Every button must name its destination or result. "Opens X" must name a real screen/sheet ID.

## Decision table format

```
### D05 · Outcome unknown after an action
| Condition | Shown to the user | Primary action | Other actions | Never |
```

## Done means
- Every SCREEN-MAP ID is accounted for (kept, merged with reason, or removed with reason).
- Every registered tool appears in 95-TOOL-COVERAGE.md with at least one screen or an "agent-only" reason.
- Every button names its destination; every destination exists.
- Every flow in 80-FLOWS.md runs through real screens and decision tables.
- Another agent reviewed your file; findings are in 99-REVIEW-LOG.md and resolved.
