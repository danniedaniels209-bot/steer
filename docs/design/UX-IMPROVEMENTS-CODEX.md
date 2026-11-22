# STEER UI/UX improvement findings (Codex)

Date: 2026-11-22  
Scope: screen-by-screen review of `mobile/src/app`, `mobile/src/lib/ag-*.tsx`, `mobile/src/me`, `mobile/src/people`, and `mobile/src/email-care`, checked against the approved images in `C:\Users\USER\Downloads\STEER-final-screens` and `docs/design/screens-final`.

This is a findings-first pass. I did not re-propose the items already marked complete by Claude/Antigravity (bottom bar, back behaviour, section headers/search, Search STEER, Today, hubs, plain labels, icon labels, number pad/quick amounts, empty states, Decisions badge, waking notice, FlatList, Overdue wording, 48 dp targets, status bar, icon set, and card radius). I also did not change shared UI, navigation, or API code while other agents are editing those areas.

## Top 15, ranked by user impact

| Rank | Screen / file | Problem observed | Why it matters | Concrete change | Effort |
|---:|---|---|---|---|:---:|
| 1 | All form sheets — `mobile/src/ui/Overlay.tsx:51` | The sheet uses a fixed `maxHeight: 560` ScrollView but no keyboard avoidance or automatic focus scrolling. | On a short Android screen, the keyboard can cover the last field or the submit button; the user cannot tell whether the form is complete. | Wrap the sheet in `KeyboardAvoidingView`, use an insets-aware scroll container, and scroll the focused field into view. Test sign-in, create account, event, habit, reminder, shop and care forms at 200% text. | M |
| 2 | Money/shop metric cards — `mobile/src/lib/ag-ui.tsx:266` | Metric values are forced to `numberOfLines={1}`. | Long Naira totals or 200% text can truncate without an affordance, making a financial value ambiguous. | Permit two lines or scale only within an accessible minimum; never clip the value. Add a long-value snapshot test. | S |
| 3 | Calendar loading/error — `mobile/src/app/plan/calendar.tsx:27-36` | `listEvents()` catches and discards errors, leaving the same “No events today” state as a successful empty calendar. | A network or server failure can lead to duplicate events or the user believing data was deleted. | Track `loading / error / empty / ready` explicitly; show an honest error with Retry and keep the last successful data when available. | M |
| 4 | Stocktake loading/error — `mobile/src/app/shop/stocktake.tsx:24-33` | Product and history failures are converted to empty arrays. | A failed inventory load makes “Product” and zero variance look real; posting a count against incomplete data is risky. | Show separate inventory/history error states, disable posting until the product list is known-good, and offer Retry. | M |
| 5 | Returns/refunds loading/error — `mobile/src/app/shop/returns.tsx:24-35` | Sales and returns failures are converted to empty arrays. | A cashier may search a sale that was never loaded, then assume it does not exist or process an incorrect refund. | Distinguish “no matching sale” from “could not load sales”; block refund/void until the sale index is loaded successfully. | M |
| 6 | Email inbox sync — `mobile/src/email-care/index.tsx:72` | “Sync now” can be tapped repeatedly; there is no busy/disabled state and feedback is only a toast. | Repeated taps can enqueue duplicate sync work and the user cannot see whether the inbox is still updating. | Add `syncing` state, disable the action while active, show inline “Syncing…” plus the last successful sync time, and reload in `finally` only after a successful request. | S |
| 7 | Email inbox actions — `mobile/src/email-care/index.tsx:64,72` | Compose/Connect or Manage inbox live in the bottom dock while Sync and Sending status are separate inline actions. | Four similarly weighted actions compete for attention; on small screens the primary next step is unclear. | Keep one primary dock action (`Compose` when connected, `Connect inbox` when not) and move secondary maintenance actions into a labelled “Inbox actions” sheet. | M |
| 8 | Email thread action row — `mobile/src/email-care/detail.tsx:325-332` | Summarize, Draft reply, Extract tasks/events and Ask STEER are four equal-width actions in one dense row. | Labels wrap or become hard to scan at large text; users may trigger the wrong side effect. | Use two rows or a primary “Summarize” button plus an “Other actions” sheet. Keep exact-content confirmation for draft/extract. | M |
| 9 | Email thread unavailable action — `mobile/src/email-care/detail.tsx:277-280` | A trash icon is presented as “Delete thread” but only shows a toast saying deletion is unavailable. | A visible destructive affordance that cannot work feels broken and wastes a tap. | Remove it from the primary header, or replace it with a disabled/explained action in More actions: “Delete in your mail app”. | S |
| 10 | Email thread message content — `mobile/src/email-care/detail.tsx:307-308` | Sender is hard-limited to one line and the message body is collapsed to two lines when closed, with no visible “Show more” label. | Long sender names and important first paragraphs can be silently hidden; the collapse affordance is only an arrow. | Add an explicit Expand/Collapse label for accessibility and preserve a readable two-line preview with a clear tap target. | S |
| 11 | Search STEER — `mobile/src/app/search.tsx:22-31` | Recent paths are parsed from SecureStore without validation; malformed stored JSON can break the screen, and save failures are ignored. | A stale/corrupt local value can make Search blank or crash on startup, with no recovery path. | Parse defensively, filter to valid registry paths, and treat storage failure as non-fatal while keeping the current search usable. | S |
| 12 | Search STEER — `mobile/src/app/search.tsx:60-67` | “Not it? Ask STEER to do it” appears beneath results, while the no-result card says STEER will “do it” or show where it lives. | This wording implies an action may execute immediately even though the route opens a chat; the expectation is unclear. | Use plain wording: “Ask STEER about this search” and state that the chat will review the request before anything is done. | S |
| 13 | Habits dashboard — `mobile/src/app/plan/habits.tsx:29-33` | Habit list and stats use independent empty fallbacks (`[]` and `null`). | The list can look healthy while its streak summary silently failed, or vice versa. | Model list and stats as separate honest states; label unavailable stats rather than showing a zero-like result. | S |
| 14 | Stocktake result wording — `mobile/src/app/shop/stocktake.tsx:105-122,138-145` | “Difference” and “Value impact” are shown before a product/count exists, with `₦0`; “Past stock counts” has a zero-like fallback. | Zero can be read as a real count rather than “not measured yet”, especially in a financial workflow. | Use “Not measured yet” until a product and counted quantity exist; show the signed variance only after calculation. | S |
| 15 | Returns/refunds primary flow — `mobile/src/app/shop/returns.tsx:95-119,166-173` | The headline CTA is always “Review refund” even when the selected mode is “Void sale”; the void action is a second card at the bottom. | The visible primary button does not match the selected mode, increasing the chance of processing the wrong operation. | Bind the CTA label/action to the selected mode (`Review refund` / `Review void`), and keep one exact-content confirmation before either side effect. | S |

## Quick wins

These are intentionally limited to wording or spacing in one screen. No quick-win code changes were applied in this pass because the affected screens are concurrently being bug-hunted by Antigravity and Claude.

- `mobile/src/app/search.tsx`: change “Not it? Ask STEER to do it” to “Ask STEER about this search”; clarify that chat reviews the request before acting.
- `mobile/src/email-care/index.tsx`: label `↻ Sync now` as “Sync inbox” and expose a visible busy/last-sync state when the sync implementation is changed.
- `mobile/src/app/shop/stocktake.tsx`: replace zero-like pre-selection copy with “Not measured yet”.
- `mobile/src/app/shop/returns.tsx`: change the mode-sensitive primary CTA copy so it cannot say “Review refund” while “Void sale” is selected.
- `mobile/src/email-care/detail.tsx`: add visible “Expand message” / “Collapse message” text alongside the arrow-only disclosure.

## Questions for owner confirmation

1. Should the email thread keep a header trash icon when deletion is deliberately unsupported, or should it be removed until the engine supports it?
2. Is “Sending status” intended to be a read-only status page, or should it be grouped with inbox setup? The current inbox has both a dock action and inline maintenance actions.
3. For Calendar, Stocktake and Returns, should a previous successful list remain visible with an error banner during refresh, or should the whole screen switch to Retry?
4. Should the primary email-thread action be Summarize, or should Ask STEER be primary for users who prefer natural language?

## Verification

This document only adds design notes; no production code was changed. Before any implementation, run the whole mobile checks again because the app is being edited concurrently:

```text
npx tsc --noEmit
npx expo lint
npx jest --runInBand
```

