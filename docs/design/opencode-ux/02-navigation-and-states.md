# 02 — Navigation, gates and global states

## 1. Shape of the app

Five tab roots, unchanged from the brief: **Today · Chat · Approvals · Shop · Me**.
No sixth tab. Every other destination lives inside one of the five stacks, and every module is
owned by exactly one stack — there is no second copy of Approvals, Contacts, Documents, Phones or
Business settings anywhere.

| Tab | Stack root | Owns |
| --- | --- | --- |
| Today | S11 | S13 briefing, N07 history, S14 notifications, S15 event, S30 activity, S78 questions, N04–N06 tasks/reminders, S63 All tools (push) |
| Chat | S16 | S99 voice, N08 run history, N09 run detail, S79 drafts, S71 composer, S82 scans, N10 library, N11 document detail, S50 Messages, S51 conversation, N22 info, S53 call, N23 spaces, S54 space, N24 members, S97/S98 nearby |
| Approvals | S19 | S20 edit, S22 rules, S21 Recent |
| Shop | S23 | S24–S26, S84–S90, N30–N33 |
| Me | S27 | S28–S31, S76/S77, S80/S81, N12–N16, S55–S59 business care, S92–S94 admin |

Cross-module links open the **existing** destination with a return context, never a duplicate page.
The rule for developers: a link is `push(route, params)` where `params.returnTo` is the originating
route + record; Back pops to it. Deep links and notifications go through the same resolver as taps
(`02` §6).

Bottom bar: 5 items, 24 px icons, `label` type, active = white icon + white label + a 2 px silver
underline that animates `base`; inactive = `text-low`. Badge counts are `micro` on a `surface-3` pill,
capped at "9+".

## 2. Two entry doors per feature, always

Every feature in the inventory has a **manual path** and an **agent path**, and the manual path is
never hidden behind the agent:

- Manual: tab → module → screen, all controls present and usable.
- Agent: Chat/Voice → result card → the same destination, opened with the right record.
- Agent results that created something show a card with three actions: **Open**, **Undo** (where the
  backend supports it), **Ask again**. Undo is absent rather than fake.

`All tools` (S63) is the escape hatch and is reachable from **Today** (first-choice card row, last
card "All tools") and from **Me** (first row). It must stay reachable when the personalisation model
hides modules, because discoverability is the point.

## 3. The activation gate (blocks everything, explains itself)

Order of checks at launch, before any content is trusted:

1. `update_required` → blocking screen with store link; nothing else renders.
2. Not signed in → S2 (register S3, server S4, reset N01).
3. Signed in but this install not registered/activated → **Activation required** state: copy "STEER
   needs one connection to finish setting up this phone", one network action, no offline store
   opened, no nearby discovery started.
4. Lease expired / clock suspect → **Check-in required**: "Your phone has been offline for N days …
   reconnect to keep using STEER locally", with the last successful check-in time shown.
5. Suspended / signed out remotely → **Deactivated**, sign-in only. Not a retryable error.
6. Otherwise → Today, online or offline per the lease.

Honesty rules: the gate never says "offline mode" while it is blocking; a network failure alone never
signs anyone out; the app never claims a remote wipe it cannot perform (a modified client can bypass
client-side checks — document says so, UI must not lie).

## 4. Status system: icon + shape + word

Monochrome forbids colour coding, so every state is a triple. Shape is a **filled white glyph on
black** for terminal states, an **outlined** glyph for pending, and a **halved/dashed** glyph for
unknown.

| State | Glyph | Word shown | Meaning / promise |
| --- | --- | --- | --- |
| queued | outline dot | "Queued" | Accepted locally, not sent |
| running | pulsing ring | "Running · step 2" | Work in progress, Stop available |
| waiting | outline clock | "Waiting for you" | Approval needed |
| executing | filled dot | "Executing" | Claimed; may have side effects now |
| done | filled check | "Done" | Confirmed by the provider/server |
| partial | half-filled circle | "Partly done" | Some effects happened; list them |
| unknown | dashed diamond | "May have happened" | Interrupted; check before retry |
| failed | crossed circle | "Failed" | Nothing happened (only when true) |
| unavailable | ring with slash | "Not available" | Feature honestly off (no key, no permission, no native module) |

Rules: `executing` and `unknown` are **never** rendered as Done; `failed` is only used when the code
can prove no effect; the same run shown in two places (Recent, notification, detail) must show the
same state — dedupe by run id with terminal state winning.

## 5. Back, Cancel, save, retry

- **Back** closes the topmost overlay first; only then leaves the page. Android hardware back and the
  nav-bar chevron behave identically.
- **Cancel** on an editor with changes opens **Keep editing / Discard** (S72-family). Never silently
  drops typed text; never auto-saves without saying so.
- **Save** returns to a refreshed parent and shows an inline confirmation on the parent ("Task saved"),
  not a blocking toast that hides the result.
- **Sticky action bars** sit above the keyboard, respect the safe area, and hold at most one primary
  and one secondary. Destructive is never the primary's position.
- **Retry** is offered only where it is safe. Anything `unknown` offers **Check status first**, not
  Retry. A retry never duplicates: request carries an operation id where the backend supports it.
- **Timeouts** open the real activity/status (N09 or N21) instead of a generic "something went
  wrong", because the user's next decision depends on whether the action happened.
- **Empty states** always contain the reason and one action. An empty list never shows a spinner.

## 6. Link and notification safety

Opening a notification or deep link resolves a target, then: authenticate → activation gate →
re-check current access on that record → open. Opening a link **never** approves a pending item,
never joins a share, never sends a message. A removed/revoked record lands on its parent list with a
one-line reason. Reset tokens stay out of logs and out of URLs sent to providers.

## 7. Roles and permissions

Role is contextual and re-checked on every destination and every write; hiding a button is never the
security. Role sets that affect the UI: platform admin (S92–S94), business owner/admin/agent/viewer
(S55–S59, N34/N35), space owner/admin/member/viewer (S54, N22, N24), teacher/student (S37, S83,
N27/N28), and every user's own account.

UI consequence, not just a 403:
- A control the role cannot use is **absent**, not disabled, unless the reason is useful ("Only the
  owner can remove a member") — in which case it is present, `text-off`, with that sentence.
- Viewer tries to write → inline explanation + "Ask the owner", no red toast.
- Teacher tries to release results before review → blocked with what is missing.

## 8. Global state inventory (design once, reuse everywhere)

| State | Trigger | What the user sees | Exit |
| --- | --- | --- | --- |
| Launch (S1) | cold start | Mark + single restrained bloom, no spinner text for < 400 ms | Gate or Today |
| Activation required | step 3 above | Explanation + one action | Activation succeeds |
| Check-in required | lease expired / clock back | Days offline, last check-in, one action | Successful register |
| Update required | version below minimum | Store link; no partial app | Update installed |
| No permission | camera/mic/notifications/accessibility | What it is for, why, and the OS button | Permission granted |
| Offline | no network but lease valid | Quiet inline banner on affected screens; offline-capable actions keep working | Network returns |
| Empty | list with no records | Reason + one action | Record created |
| Rate wait | 429 | "Too many requests · try again in 42 s" with a live countdown | Countdown ends |
| Provider wait | slow AI/tool | Streaming text or step list, Stop always reachable | Result or timeout |
| Uncertain outcome | timeout/interruption | "May have happened" + Check status (N09/N21) | Verified |
| Suspended | 403 suspended | Deactivated screen, sign-in only | Account restored |
| Removed record | deleted/revoked | Parent list + reason line | User moves on |

No HTTP status code ever becomes its own page. These twelve covers are the whole vocabulary.

## 9. Sheet behaviour (one model for all 21 families)

- Enter with `spring-sheet`, scrim `rgba(0,0,0,.62)`, drag-to-dismiss only when there are no unsaved
  changes; otherwise a 24 px downward drag snaps back and shows the Keep/Discard guard.
- One sheet level only. A second decision inside a sheet is an inline expander, not a nested sheet.
- Height: content-hug up to 90% of the viewport; past that the content becomes its own page and the
  sheet is not used. This is the rule that stops "form in a sheet" from becoming a scrolling trap.
- Keyboard: the sheet lifts, the sticky action stays 12 px above the keyboard, and the focused field
  scrolls into view with 24 px of breathing room.
