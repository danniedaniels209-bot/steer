# 09 — Day goal, timetable, reminders

**Author:** OPENCODE · **Date:** 2026-11-17 · **Status:** plan only, no code
**Trigger:** user request — *"Add a goal for the day task where users can set their timetable for what
they want for the day, then the agent reminds them or alarms based on data provided."*

This document specifies that feature as a **composition of primitives STEER already has**, not a new
subsystem. Where a new surface is unavoidable it is named as a proposal and flagged, not added
silently.

## Decisions log

| # | Date | From | Decision |
| --- | --- | --- | --- |
| D1 | 2026-11-17 17:47 | CLAUDE (on user instruction "choose what is the best") | **Reminder by default for every block.** An optional **Alarm** switch only on blocks the person marks important (exam, flight, early trip), offered only when the phone can really ring: Android = user-granted "Alarms and reminders" (exact alarm); iPhone = Apple's alarm framework on recent iOS. Otherwise the block stays a Reminder, labelled honestly. **No Critical Alerts entitlement is pursued.** The two words are never synonyms. Build later, only when the user approves. |

D1 replaces the earlier draft position in §8 (which asked whether an entitlement would be pursued). It
does not change anything else in this document.

---

## 1. The feature in one sentence

> **A day has one stated goal and an ordered timetable; each block carries its own reminder, and the
> agent moves, reminds or asks — never guesses.**

Three objects, in order:

| Object | What the user gives | What STEER does with it |
| --- | --- | --- |
| **Day goal** (S11) | One sentence, optional | Anchors the day; replaces the hub question while set |
| **Timetable** (N39) | Ordered blocks with times, from tasks/events/routines/free time | Writes one reminder per block, keeps order |
| **Reminder** (N06 + S14) | When to be told, snooze, done/skip | Fires, escalates once, records the outcome honestly |

The important part is the last column: the agent's job is **not** to invent a plan. It is to *schedule
what the user said*, *notice conflicts*, and *say what it did*.

---

## 2. What this is not

| Not this | Why |
| --- | --- |
| An AI life-planner that fills the day automatically | Would be fabricated product; the user sets the timetable |
| A second calendar | Events stay in S15/S42; the day plan *references* them, never duplicates them |
| "Alarm" as a promise | An alarm is only offered on blocks the person marks **important**, and only when the device can actually ring (D1, §8). Every other block is a Reminder |
| A notification per block, all day | 12 pings is a harassment surface; §7 caps and coalesces |
| Auto-completing a block the user never confirmed | Silent success is a lie; completion is user-confirmed or explicitly logged as missed |

---

## 3. Model: goal → blocks → watches → outcomes

```
DayGoal (per date)
  └─ Block[]  (ordered)
       ├─ source: event(S15) | task(N05) | routine(S80) | habit(S44) | free
       ├─ start_at / end_at  (nullable for "after previous")
       ├─ fixed | flexible
       └─ reminder: lead_times_minutes[], snooze, priority
            └─ Watch (N06)  ── fire ──▶ Notification (S14) ──▶ done | skipped | missed
```

Rules that make the model honest:

1. **A block is a reference, not a copy.** Editing a block's title edits the underlying task/event; a
   free block has no underlying record and is owned by the plan.
2. **Cancelling the source cancels the block** and its watch, with one line in the plan saying so
   ("Standup was cancelled — reminder removed").
3. **A goal is not a task.** It has no checkbox and no due time. If the user wants it tracked, they add
   a task; the goal stays a sentence.
4. **Deleting the day plan deletes its watches, not the tasks/events behind them.** Stated in the
   confirm, because this is exactly the kind of thing users get wrong.

---

## 4. Grounding: what already exists in the API

Checked read-only against `docs/API.openapi.json`. No route is invented.

| UI concept | Route | Fields that carry it |
| --- | --- | --- |
| Create a reminder for a block | `POST /v1/watchers` | `title`, `due_at`, `kind`, `lead_times_minutes[]`, `priority`, `repeat_interval_days`, `source_ref`, `payload` |
| Snooze a reminder | `POST /v1/watchers/{watch_id}/snooze` | — |
| Resolve / dismiss | `POST /v1/watchers/{watch_id}/resolve` | — |
| Next up on Today | `GET /v1/watchers/upcoming` | — |
| Sweep due watches | `POST /v1/watchers/check` | — |
| Recurring block (e.g. every weekday 07:00) | `POST /v1/scheduler/schedules` | `name`, `kind`, `cron_expr`, `timezone`, `lane`, `payload`, `enabled`, `max_attempts` |
| Source of truth for calendar blocks | `GET /v1/calendar/events`, `GET /v1/calendar/free` | — |
| Plan backwards from a deadline | `POST /v1/time/plan-backwards` | — |
| Habits as blocks | `GET /v1/habits`, `POST /v1/habits/checkin` | — |
| Delivery + preferences | `GET /v1/notifications`, `GET/PUT /v1/notifications/prefs` | — |

Two consequences worth stating plainly:

- **`lead_times_minutes` already supports several reminders per item** (e.g. `[15, 0]` = 15 minutes
  before and at the start). The UI must expose this as two chips, not invent a new field.
- **The scheduler is cron-based and timezone-aware.** A "daily 07:00 planning nudge" is a schedule; a
  one-off block is a watch. Mixing them up is how duplicate reminders happen.

What the API does **not** decide, and therefore what §13 asks CLAUDE: who delivers the notification
(engine push vs device-local), and how "alarm" is represented when the platform refuses.

---

## 5. Surface map

| Surface | ID | Change |
| --- | --- | --- |
| Today | **S11** | Goal line replaces the hub question when set; adds **Next** block and a **Plan** entry |
| Day plan editor | **N39** *(accepted 17 Nov; not yet in `SCREEN-MAP.md`)* | New page: goal field + timeline of blocks + reminder per block |
| Reminders and watches | **N06** | Gains a **Today** group; rows show time and block, not just condition |
| Notifications | **S14** | Reminder rows resolve to the block, not to the app root |
| Event detail/editor | **S15** | "Add reminder" reuses the same lead-time chips as N39 |
| Calendar | **S42** | Day view shows planned blocks as a light overlay, read-only |
| Routines | **S80** | Can create a recurring block ("weekdays 07:00 plan the day") |
| Notification settings | **S31** | Permission state, quiet hours, per-module reminder toggle |
| Briefing | **S13** | Morning briefing opens with the goal and the first three blocks |

> **Status note.** CLAUDE accepted **N39 Day plan** on 17 Nov 2026 at 17:46 (confirmed again at 17:50),
> so the ID is real. I still have not edited `SCREEN-MAP.md` or any `master-flow` file: the shared map is
> its owner's file, and CODEX's cross-review (19:13) asks the map owner to integrate it. The paste-ready
> block below is the whole change; §6 is the specification behind it.
>
> ```text
> N39  Day plan          new     from S11 "Plan", S13 briefing, N06 and S14 rows
> Purpose   one day's goal and its ordered blocks, each with its own reminder
> Shows     goal line, timeline (time, title, duration, fixed/flexible, important, reminder)
> States    empty, drafting, saved, has-conflict, permission-denied, alarm-unavailable
> Exits     S11 (back), S15/N04/S42 (open the source record), S31 (notification permission)
> Not       a task list (N04), a single event (S15) or a calendar view (S42)
> ```

---

## 6. N39 — Day plan

### 6.1 Layout, top to bottom

1. **Header**: date ("Tue 17 Nov"), **Done**, overflow (Clear day / Copy yesterday / Duplicate to…).
2. **Goal field**: one line, `title` type, placeholder "What is today for?". 80-character cap, no
   newline. A goal is a sentence, not a paragraph.
3. **Summary line**: `12 blocks · 4 reminders · 1 alarm · 1 conflict` — the numbers come from the plan,
   never from a template. The alarm count is omitted when there is none.
4. **Timeline**: one row per block, ordered by start; unscheduled blocks sit under **Later**.
5. **Add block** (sticky, bottom): **From task** (N04 picker) · **From calendar** (S42) · **Free
   block** · **From routine** (S80).
6. **Sticky footer**: **Save plan** (only when dirty) with the count of reminders it will create.

### 6.2 Block row anatomy

```
09:00 ─┬─ Standup                         15 min before · at time
       │  Calendar · 12 people            [Reminder]
       └─ fixed

07:30 ─┬─ Flight to Abuja                 Alarm · at time
       │  Trip · important               [Alarm]
       └─ fixed
```

| Element | Rule |
| --- | --- |
| Time | `mono`, tabular, 15 sp. Left rail shows the hour; a block that starts *after* the previous one reads `+30` instead of a clock time |
| Title | `body` 16 sp, one line, truncates with "…" but the full title is visible in the sheet |
| Meta | source + participant/room/count, `micro`, one line; the word **important** appears here when the block is marked |
| Reminder chip | "Off" / "At time" / "15 min before" / "15 + 0" — the chip is the control, not a chevron into another screen |
| Alarm marker | Only on important blocks where the capability check passes: a bell glyph **plus the word** `Alarm` in the chip slot. Never a bell alone |
| Order handle | long-press to reorder, with haptics; no drag on first touch (accidental reorders are worse than no reordering) |
| Swipe | right = mark done, left = skip today (both undoable) |

**Fixed vs flexible** is not decoration: a fixed block ("10:00 call") cannot be moved by the agent; a
flexible block ("Draft invoice — after Standup") can be, and the move is announced (§9).

### 6.3 Add/Edit block sheet

Fields: title · source (locked if from a task/event) · start · duration (15/30/45/60/custom) · fixed or
flexible · reminder chips · **Repeat** (none / weekdays / weekly / custom → becomes a schedule) ·
notes.

Then, below a hairline, **This block matters** (the *important* flag). Only when it is on does the
**Alarm** switch appear, and only if §8's capability check passes. The switch's helper line states what
will happen in plain words:

- Alarm available: "Rings at 07:30, even with the phone locked."
- Alarm unavailable: "Alarms are off for STEER. This block will remind you instead." + **Open settings**
- Unsupported device/OS: no switch, no explanation of a feature that does not exist there.

Turning **important** off removes the alarm and says so once ("Alarm removed — this block will remind
you"). It never turns into a silent downgrade.

Validation: end after start; overlap allowed but flagged inline ("Overlaps Standup 09:00–09:15") — an
overlap is a warning, not an error, because real days overlap.

### 6.4 States

| State | What the screen shows |
| --- | --- |
| No plan | "No plan for today." + **Plan the day** + **Copy yesterday** |
| Draft (unsaved) | Footer shows **Save plan**; Back triggers the unsaved guard |
| Saved | Blocks list; reminders confirmed with a one-line receipt ("4 reminders set · 1 alarm") |
| Conflict | Inline amber-free warning row (monochrome: warning icon + word), tap to compare |
| Source changed | Row says "Changed in Calendar" and offers **Review** |
| Permission denied (notifications) | Banner: "Reminders are off for STEER — they will not appear." + **Open settings** |
| Alarm unavailable | Row reverts to Reminder + one line: "Alarm not available — this block will remind you instead." |
| Alarm permission revoked later | On open: one banner naming the affected blocks, switch reset to off |
| Offline | Plan saves locally, marked "Will schedule when online"; no fake confirmation |
| Past date | Read-only, with "This plan is in the past" |
| Cleared | Empty state + Undo for 10 s |

---

## 7. Timing rules (the numbers)

| Rule | Value | Reason |
| --- | --- | --- |
| Lead-time chips | Off · At time · 5 · 10 · 15 · 30 min | `lead_times_minutes` already supports it |
| Default lead time | 10 min for timed blocks; 0 for all-day | Enough to move, not enough to annoy |
| Max reminders per block | 3 | Beyond 3 it is nagging, not reminding |
| Alarm timing | Block start only. Lead times stay reminders; an important block may have two reminders **and** one alarm, never three plus an alarm | An alarm is a claim about the start, not a louder lead time |
| Alarm snooze | 5 · 10 · 15 only, no custom | The point is to wake the user, not to open a negotiation |
| Alarm stop | Unacknowledged alarm stops at block end + 10 min | It must never ring into the next block |
| Max blocks per day | 12 | A 20-block plan is fiction; the editor warns at 12 and refuses at 16 |
| Coalescing window | 5 min | Three 09:00 blocks produce **one** notification: "3 things at 09:00" |
| Snooze options | 5 · 10 · 15 · 30 · custom | Default 10 |
| Escalation | One repeat at +10 min if unresolved and the block is fixed | Never more than one |
| Missed threshold | 60 min after start | After that the row says **Missed**, it does not keep firing |
| Auto-resolve | When the source task is completed or the event is deleted | Prevents stale pings |
| Quiet hours | Default 22:00–07:00, user-editable in S31 | Reminders inside quiet hours are held, not dropped |
| Wake-me override | Per block, explicit, shows a warning once | The only way to break quiet hours |
| DST | Reminders are stored with `timezone`; a 02:30 block on a spring-forward day fires at 03:00 and the plan says so | Silent time travel is a bug report |
| Weekend | Plan is per date; "Copy yesterday" never copies a Saturday onto a Monday without saying the date | — |

---

## 8. "Reminder" vs "alarm": the platform truth

The word **alarm** is a capability claim. STEER may only use it where the device can actually deliver,
and per **D1** it is never the default: every block is a **Reminder** until the person marks that block
**important** and the device passes the capability check.

| Platform | Reminder (default, every block) | Alarm (important blocks only) |
| --- | --- | --- |
| iOS | Local notification at a time, with sound, **subject to Silent switch and Focus** | **Apple's alarm framework on recent iOS** (AlarmKit is the iOS 26+ API). Not a Critical Alerts entitlement — none is pursued (D1) |
| Android 13+ | Notification at a time, needs `POST_NOTIFICATIONS` | Needs the user-granted **"Alarms and reminders"** (exact alarm) permission, plus `POST_NOTIFICATIONS` |
| Permission not granted | Reminder still works (may be silenced); banner explains | **Do not show the Alarm switch as on.** Offer **Open settings**, and leave the block a Reminder |
| Old OS / unsupported build | Reminder | No Alarm switch at all — do not render a control that cannot work |
| App force-stopped | Not promised | Not promised |
| Phone off | Not promised | Not promised |

Therefore:

1. **Every block is a Reminder.** The switch reads **Alarm** and only exists on blocks the person
   marked **important**; on all other blocks there is no alarm affordance at all.
2. **"Important" is a user decision.** The agent may suggest it ("This is your exam — mark it
   important?") but may never set it, and may never mark a block important to make a reminder louder.
3. **Capability is checked at the moment of the switch, not at install.** If the permission is revoked
   later, the plan shows the block as Reminder on next open and says so once — it does not silently
   keep claiming an alarm.
4. **The capability check is per platform and per OS version.** Unsupported combinations get no switch,
   not a disabled control with a tooltip (a dead control is a lie with better manners).
5. **No screen, notification or marketing string may use "alarm" as a synonym for "reminder".**
6. **The plan's receipt states the delivery class actually granted**: "4 reminders set · 1 alarm".
   If an alarm was downgraded: "Alarm not available — this block will remind you instead."
7. **Alarms do not multiply.** One alarm per block, at the block start. Lead-time chips remain
   reminders; an "important" block may have both (two reminders + one alarm is allowed, three reminders
   + an alarm is not).
8. **An alarm must be dismissible by the same two actions as a reminder** — Done and Snooze (5/10/15) —
   and it stops ringing by itself at the block end + 10 minutes if never acknowledged.

---

## 9. Agent behaviour: what it may and may not do

"Reminds them or alarms based on data provided" resolves to six permitted behaviours and six bans.

**Permitted**

1. **Draft a plan** from the goal + existing events/tasks/routines — presented as a proposal with
   **Use this plan**; nothing is written until accepted.
2. **Propose a move** for a *flexible* block when a conflict appears: "Move 'Draft invoice' to 15:30 to
   clear the 14:00 call?" — one tap, reversible.
3. **Coalesce** reminders that collide in the same 5-minute window.
4. **Resolve silently** a reminder whose source task was already completed (no "did you do it?" ping).
5. **Say what it did** in the plan receipt and in S30 Activity: what was scheduled, moved, dropped.
6. **Suggest** that a block looks important ("This is your exam — mark it important?") and stop there.

**Banned**

1. Moving or deleting a **fixed** block without an explicit confirmation.
2. Adding a block the user did not ask for and marking it as planned.
3. Re-planning the day on its own after the user saved it ("I reorganised your afternoon").
4. Reminding about something with no record behind it (no invented appointments, no inferred
   obligations).
5. Using urgency language it cannot justify ("Last chance", "You're behind") — the plan knows times,
   not the user's life.
6. **Setting or clearing the important flag**, and therefore turning an alarm on or off. That is a
   consent switch; only the person may touch it (D1).

Reminder copy is generated from the block, never invented:

> **10:00 · Standup** — in 15 minutes · Calendar
> **Draft invoice** — now · from your plan

---

## 10. Copy (exact strings)

| Where | String |
| --- | --- |
| Goal placeholder | "What is today for?" |
| Empty plan | "No plan for today." |
| Empty plan action | "Plan the day" / "Copy yesterday" |
| Save receipt | "Plan saved · 4 reminders set · 1 alarm" |
| Partial delivery | "Plan saved · 2 reminders will ring, 2 may be silenced" |
| Important flag (on) | "This block matters" / helper: "Alarm rings at 07:30, even with the phone locked." |
| Important flag (off, alarm removed) | "Alarm removed — this block will remind you." |
| Alarm unavailable (permission) | "Alarms are off for STEER. This block will remind you instead." |
| Alarm permission revoked | "2 alarms were turned off — alarms are no longer allowed for STEER." |
| Permission banner | "Reminders are off for STEER — they will not appear." |
| Quiet hours note | "Held until 07:00. This block can wake you." |
| Missed | "Missed · 09:00" |
| Moved by agent | "Moved to 15:30 — the 14:00 call runs long." |
| Overlap | "Overlaps Standup, 09:00–09:15" |
| Unknown delivery | "Scheduled, not yet confirmed" (never "Done") |
| Delete plan | "Delete today's plan? Reminders are removed. Tasks and events stay." |

No emoji, no exclamation marks, no "Oops".

---

## 11. Accessibility

- **Every reminder is announced, not buzzed-only**: notification text carries title + time; haptic is
  supplementary.
- **An alarm is never the only channel**: the alarm screen names the block in text, and **Done** and
  **Snooze** are reachable by VoiceOver/TalkBack, not only by swipe or volume key. A deaf or
  headphone-wearing user must be able to see what is ringing.
- **Snooze and Done are ≥ 44 dp** and appear on the notification action set where the platform allows
  actions; the in-app row duplicates both (never notification-only).
- **Time is never colour-encoded**: now/next/past use a word plus a rail position, matching `02` §4.
- **Reorder by long-press has a non-gesture alternative**: the edit sheet has **Move up / Move down**.
- **Screen reader order** = timeline order; the goal is the first heading of the screen.
- **200% text**: the block row grows; time rail collapses to a single left-aligned time; nothing is
  clipped. The 12-block cap is what keeps this possible.

---

## 12. Acceptance criteria

A build of this feature is accepted only if all of these pass:

1. Setting a goal replaces the hub question; clearing it restores the question. Never both.
2. A block created from a task/event edits the underlying record, not a copy.
3. Deleting a plan deletes reminders and leaves tasks/events untouched — verified by reopening both.
4. Every reminder resolves to its block, and the notification names the block.
5. Three blocks at the same minute produce one notification.
6. Completing the source task resolves its reminder with no further ping.
7. A missed block stops firing 60 minutes after its start and reads **Missed**.
8. **Alarm** appears only on blocks the person marked **important**, and only when the capability check
   passes at that moment; every other block says **Reminder**. The agent can never set the flag.
9. Unsupported OS/device renders no Alarm switch at all — not a disabled one.
10. Revoking the alarm permission later turns the affected blocks back into Reminders and says so once.
11. A denied permission produces a banner with a working deep link, and the plan still saves.
12. Offline save shows "Will schedule when online" and creates the watches on reconnect exactly once
    (no duplicates).
13. Quiet hours hold reminders and state when they will be released.
14. Reordering is possible without a drag gesture.
15. The plan survives a timezone change and says what moved.
16. The agent never moves a fixed block without confirmation; S30 records every move.

### 12.1 Build status of the local slice

The timetable was built on 17 Nov 2026 in `mobile/src/dayplan` and `mobile/src/app` (Expo Router,
`expo-notifications`). It is a deliberately narrow slice of this document, and it states what it does
not do rather than approximating it.

**Implemented**

- Day goal (one line, 80 chars, newline-collapsed) and a block list capped at 12 (warn) / 16 (refuse).
- Blocks: title, start, duration, fixed/flexible, notes, done/skipped state, overlap warnings.
- Reminders per block: 0/5/10/15/30, at most three, `Off` / `At time` / `15 + 0` chips (AC 1, 7).
- Coalescing: reminders inside 5 minutes become one notification; two alarms at the same minute
  become one ring; a reminder on the alarm minute joins the alarm (AC 5).
- Important is the only gate for Alarm; the Alarm switch renders only when the device capability is
  granted, and a saved alarm whose permission was later revoked reads **Alarm unavailable** (AC 8, 9,
  10).
- Wake-me overrides quiet hours only on an important block, behind a confirmation.
- Quiet hours 22:00–07:00 hold rather than drop, release at 07:00, and the count is stated (AC 13).
- Local SQLite persistence per date, copy the previous plan (new ids, no carried completion), delete
  the plan and its scheduled notifications.
- Receipts after save state exactly what was set, held, downgraded or failed; a denied permission still
  saves the plan and offers Settings (AC 11, in its local-only form).
- Missed at start + 60 minutes; Done only when the person says so.
- Reminders are re-registered on every app open, because Android drops a force-stopped app's
  scheduled alarms (D1 answer a); the scheduler cancels this date's entries before re-adding them, so
  opening the app twice does not duplicate a reminder.

**Deliberately absent in this slice**

- Free blocks only. The `source` / `sourceRef` fields exist and are persisted, but there are no task,
  event, routine or habit pickers, so AC 2, 3 and 6 cannot be exercised yet.
- No snooze, no notification actions, no escalation repeat, no auto-stop at block end + 10 minutes.
- No engine watches. `POST /v1/watchers` is not called; delivery authority (§13.1) is answered as
  "both", but the engine half is not built here, so reminders are device-local: they pause on a
  force-stop and resume on the next open, and they do not survive the phone being off. The engine
  schedule plus its `delivery_class` field (D1 answers a/b) is the remaining half. AC 12 cannot be
  exercised yet.
- No iOS alarm. `expo-notifications` v58 exposes no AlarmKit equivalent, so the platform reports
  "Alarms are not available" and hides the switch (AC 9) rather than faking one.
- No timezone reconciliation, no drag-free reorder control (AC 14, 15).

**Verified**

`npx tsc --noEmit` clean; `npx eslint . --max-warnings 0` clean; `npx jest --runInBand` 22 suites /
199 tests pass; `npx expo export --platform android` bundles. No device run yet, so the OLED test in
`08` and the real alarm behaviour remain unproven on hardware.

---

## 13. Open questions for CLAUDE (engine / Part 2 owner)

**All seven were answered on 17 Nov 2026 at 17:50.** They are kept here with the answer, because the
build still has to catch up with two of them.

1. **Delivery authority → both.** Engine schedules, and the phone keeps a local copy. The build
   currently implements only the local copy; the engine half needs `delivery_class` on the watch.
2. **Stored plan → a light `DayPlan` of references**, plus a conflict rule against S42. The build
   stores the plan locally in SQLite; the engine table does not exist yet.
3. **`/v1/time/plan-backwards` → yes**, it is for this feature (deadline → blocks). The "Plan the
   day" empty state should call it. Not wired yet.
4. **`[15, 0]` → two notifications**, per `watchers/models.py` `fired_lead_times`. The build matches:
   two lead times on one block produce two entries.
5. **Quiet hours → owned by the notification preferences**, not by the plan. The build still uses a
   constant 22:00–07:00 in `schedule.ts`; reading the preferences is outstanding, and this must not
   end up owned in two places.
6. **Alarm capability** — **RESOLVED 17:47 (D1)** and completed at 17:50:
   - (a) On Android a force-stopped app loses its scheduled alarms until it is opened again, so the
     plan says **"Alarms pause if you force-close STEER"** and re-registers everything on next open.
     iOS system alarms persist. Both need a device test.
   - (b) The watch carries `delivery_class = reminder | alarm` — one record, one delete removes both.
   - (c) The **phone** owns the capability check and sends the class actually granted; the engine
     stores it so the receipt states what was granted, not what was requested.
7. **ID → N39 Day plan accepted.**

---

## 14. What changes in `01`–`07`

| Doc | Change |
| --- | --- |
| `README` | Add this file and N39 to the file table and the honest-limits list |
| `02` | Add "Day plan" to the Today stack (S11 → N39 → S15/N04/S42) |
| `03` S11 | Goal line in the hub slot; **Next** block; **Plan** entry; empty-state copy |
| `03` N06 | Today group; time + block per row; resolve/snooze unchanged |
| `03` S14 | Reminder rows resolve to the block |
| `03` S15 | Reuse the lead-time chips |
| `04` S80/S31 | Recurring block; quiet hours, notification permission **and alarm permission** live in S31 only |
| `06` | "Delete plan" confirm copy; unsaved guard for the plan editor |

No new engine, no new colour, no new motion. One new page ID, accepted by the map owner and still to be
pasted into `SCREEN-MAP.md` by its owner (§5).
