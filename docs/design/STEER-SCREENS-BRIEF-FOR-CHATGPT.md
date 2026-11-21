# STEER: every screen, its buttons, the design language and the references
For: generating premium screen images (one image per screen). Written 19 Nov 2026.

## 0. How to use this brief
- Make **one portrait image per screen** (9:16 phone screen, about 1290×2796 or 1440×2560), showing the whole screen
  including the status bar area and the bottom bar where the screen has one.
- Follow **section 1 (design language)** exactly: it is the user's chosen theme. Take **layout and arrangement** ideas
  from the reference images in section 2, **never their colours**.
- Put **every element listed for that screen** (section 4) on it: buttons, tabs, chips, rows, fields, empty states.
- **No real-looking people's names, no invented businesses, no fake numbers.** Use neutral placeholders:
  "Contact", "Customer", "Item", "Supplier", "Your name", "0", "₦0", "Today 9:00". Input fields start empty with a
  short hint describing the field ("Search people", "Write a message").
- **No emoji** anywhere. Line icons from one set, each with a text label unless universally known (back, close, search).
- Text must be readable: body at least 15 to 16 px equivalent, strong contrast on photos (use a soft mist or glass
  card behind text over busy photography).
- One primary action per screen, placed low within thumb reach.

## 1. Design language (the user's theme)
**Mood:** cinematic, calm, premium. Misty grey sky, black-and-white motion-blur photography, and **one orange light
flow** that streaks through the scene. Corporate and confident, not playful.

**Colours (only these):**
| Token | Hex | Use |
|---|---|---|
| Ink | #0A0A0A | headlines, primary buttons, active chips, icons |
| Ink 2 | #3F3F3F | body text |
| Ink 3 | #5C5C5C | secondary text, captions |
| Grey | #575757 to #7C7C7C | second line of two-tone headlines |
| Mist | #F2F2F2 | light surfaces |
| White | #FFFFFF | cards, text on dark |
| Orange | #FF5B12 | THE single accent: the light flow, the knob on primary buttons, badges, the active-tab line, "waiting for you" |
| Orange light | #FF7A2A / #FFB070 | highlights inside the orange knob and glows |
| Ember | #C2410C | deep end of orange gradients |
| Glass (light) | white at 38 to 62% + white 85% hairline | frosted cards and round icon buttons over photos |
| Glass (dark) | near-black at 55 to 70% + white 14% hairline | cards over dark photos |
No green, red or blue. Status is shown with an icon + a word (check "Done", shield "Waiting for your OK", close "Didn't work").

**Agent pages** (STEER AI page, chat with STEER, voice): the user's own **orange-to-black** design: a deep orange
glow at the top and edges fading into black, white text, dark glass cards, orange bubbles for the person's messages,
the glossy marbled **orange orb** (cream swirl upper-left, dark shadow on the right) as STEER's avatar and voice visual.

**Type:** Inter Tight for headlines, Inter for everything else.
- Headlines are **two-tone**: first line black (#0A0A0A), second line grey (#575757), tight letter-spacing (-0.03em),
  large (38 to 48 px on a phone). Example: "Your call." / "Nothing goes out without your OK." On dark/orange pages the
  first line is white and the second is white at 62%.
- Animation (describe in the image as the settled state): letters **fall into place** with a slight bounce.

**Components (premium set, from the references):**
- **Primary button:** wide black pill (height about 64 px), label on the left (optional smaller second line under it),
  a round **orange knob with a white arrow** on the right. On dark photos: white pill, black text, same orange knob.
- **Secondary button:** frosted light-glass pill with black text, or a thin-outline pill.
- **Round icon buttons** (48 px) in frosted glass: back (top-left), menu or bell (top-right). Bell has an orange count badge.
- **Photo tile:** rounded 24 px, black-and-white photo, soft dark gradient at the bottom, white title + one line
  bottom-left, a small white round arrow button bottom-right.
- **Feature card:** dark card (near-black) with one big number and a label (like "Your next appointment 08").
- **Three-number overview card:** one light card split in three columns: small label, big number, small unit.
- **Quick access:** a row of round icon buttons (60 px) with labels underneath; the selected one filled black.
- **Chips / tabs:** pills; selected = filled black with white text; others frosted glass.
- **Segmented switch:** two options in one glass capsule, the active half black.
- **Lists:** frosted glass card holding rows (round icon, bold title, grey second line, chevron).
- **Detail page:** full-width photo on the top ~45%, a light sheet with rounded top corners sliding over it holding the
  title, details and the primary button at the bottom.
- **Sheets:** slide up from the bottom, grab handle, rounded top, frosted.
- **Exact-content confirm:** every action that leaves STEER (send, pay, share, post) shows a sheet listing exactly
  what will happen (To, the full text, amount, "Can it be undone"), then the primary button.
- **Tool-call trail** (agent pages): small dark rows "Called tool_name · running…" → "✓ Done · summary" printed as STEER works
  (use a check icon, not an emoji).
- **Empty states:** a frosted card with a round outlined icon, a short title ("Nothing waiting") and one line of help,
  plus one action where useful.

**Bottom bar (every main screen):** black capsule docked to the bottom with five labelled tabs:
**Today · Chat · STEER · Shop · Me**. The centre STEER item is a **raised orange disc** with the STEER steering-wheel
logo and an orange-and-white count badge (things needing approval). Active tab: white label + short orange underline.
Hidden on full-screen tasks (chat thread, voice, camera, code editor).

**Safe areas:** keep text and buttons inside the central area: clear of the status bar/notch at the top (about 59 px
on iPhone, 32 px on Android) and the home indicator at the bottom (34 px iPhone, up to 48 px Android 3-button bar).
Photos go edge to edge behind them.

**Photography per screen:** each screen has its own black-and-white background with the orange light flow, already
made (1440×2560): `C:\Users\USER\steer\docs\design\backgrounds\images\<name>-9x16.png`. The screen-to-image map
is in `C:\Users\USER\steer\docs\design\backgrounds\claude-screens.md`, `codex-screens.md`, `antigravity-screens.md`,
and the prompts in `C:\Users\USER\Downloads\STEER-ALL-IMAGE-PROMPTS.md`. Several screens feature a cinematic
dark sports car with orange tail-light streaks (Today), corporate architecture (Money, Me), desks and paper (Learn,
Scans, Approvals), and a chrome </> sculpture (Code studio).

## 1b. Motion (already built; every screen keeps it)
Images are still frames: draw each screen in its settled state, and under each image write one line saying how it animates.
- **Falling headline letters:** each letter drops into place with a small bounce (curve cubic-bezier(.22,1.45,.36,1)),
  about 24 ms apart, line by line; the grey second line lands after the black first line. On leaving, letters lift away.
- **Wordmark:** on Welcome the big "steer" wordmark falls in last.
- **Sub-text and cards:** fade up 8 to 14 px after the headline; cards and list rows lift in one after another (60 ms apart).
- **Backgrounds:** photos crossfade when the step or screen changes; light parallax on scroll.
- **Primary button:** on press it shrinks slightly (scale .97) and an orange streak sweeps across it; the knob arrow nudges right.
- **Name step:** typed letters land one by one, an orange cursor blinks, then "Nice to meet you, [name]." appears.
- **Choices:** a selected option fills black with a soft orange glow sliding in from the left.
- **Screen changes:** new screens slide in from the right; Back slides them out to the right.
- **Numbers:** count up from 0 to the real value.
- **Loading:** grey skeleton lines with a gentle shimmer.
- **Sheets:** slide up from the bottom over a dimmed screen.
- **STEER AI page:** the orange glow breathes slowly; prompt cards slide in from the right one after another; the mic
  button glows and pulses.
- **Chat with STEER:** bubbles lift in; "STEER is working…" has an orange line sweeping under it; each tool-call line appears
  as "running" with a spinner, then turns into "Done" with a check.
- **Voice:** the orb swirls; while you talk it grows, brightens and sends out soft rings in time with your voice; the mic ring
  pulses with your voice; heard words appear one by one (newest grey, then white).
- **Badges:** the STEER disc badge pops in when something new needs approval.
- **Reduced motion:** when the phone asks for less motion, everything appears in place without moving.

## 2. References
### 2a. The user's own STEER designs (follow these closely)
| File (in C:\Users\USER\Downloads) | What it defines |
|---|---|
| STEER welcome screen in cinematic motion-2.png | Onboarding welcome: the look of the whole app |
| Choose your priorities with Steer-1.png | Onboarding priorities step |
| Choose how far STEER goes-3.png | Onboarding autonomy step ("How far should STEER go?") |
| Button-free STEER onboarding screen-3.png | Onboarding layout without buttons in the artwork |
| STEER Onboarding Over a Monochrome Desk-1.png | Onboarding desk scene |
| STEER onboarding with open-book photo-2.png | Onboarding open-book scene |
| STEER AI chat dashboard-4.png | **The STEER AI page** (centre tab): orange-to-black, "What shall we get done today?", prompt cards, big composer with attach, model pill and orange mic |
| STEER AI voice listening screen-3.png | **Voice**: the marbled orange orb, "STEER is listening…", words appearing, mic button in a dark ring, Close voice pill |
| Orange Approvals tab with STEER wheel logo-2.png | The raised orange STEER disc in the bottom bar with badge |
| Approvals button featuring the STEER logo-1.png | Approvals entry and the "Your call." approvals screen styling |
| Innoson steering wheel at sunset-7.png | The steering-wheel motif of the STEER logo |
| STEER-Silver-Icons (folder) | Icon style |

### 2b. Layout references (arrangement only, NOT colours): `C:\Users\USER\Downloads\STEER-UI-Reference-Images\images`
| Image | Take this arrangement |
|---|---|
| Robotium AI Agent Home Screen-1.png | AI page: logo + greeting top-left, bell + menu round buttons top-right, big question headline mid-screen, swipeable prompt cards, large composer at the bottom |
| Futuristic AI Agent Chat on Phone-3.png | Chat with STEER: "Close chat" pill at the top, right-aligned person bubbles, left-aligned STEER bubbles with the orb avatar, "STEER is working…" line, pill composer at the bottom |
| Glowing AI voice interface-2.png | Voice: big orb centred, status line, spoken words large and centred, three controls at the bottom (keyboard, mic in a ring, send) |
| Kashaf maryam khan (healthcare app).jpg | Home: greeting + bell, dark feature card with big number, three-number overview card, round quick-access buttons, list, pill bottom bar with labelled active tab; Detail: full photo + sheet + wide button with round arrow knob; Search pill + round filter button; photo tiles with round arrow buttons |
| Soro Co (interior design app).jpg | Welcome: full photo + headline + wide button with arrow knob; Home: avatar greeting, project card, "My spaces" round tiles, "Quick tools" cards with arrow, "Recent projects" photo strip; Detail: photo, filter chips, selectable tiles, From/Until schedule card |
| What do you think this app design is about (shoe shop).jpg | Shop: hero banner card with "Shop now" pill, category icon tiles (active filled), product cards with heart + round add button, product detail with big image, size chips, heart button + wide "Add to cart" |
| KINETIC SMM STUDIO WEBSITE.jpg | Typography: huge two-tone headlines, motion photography, pill button with an orange blob |

### 2c. Research behind the premium rules
- Glass only as an accent, strong text contrast, 44 px minimum touch targets, primary actions low in thumb reach,
  bottom sheets instead of floating buttons: uxpilot.ai/blogs/mobile-app-design-trends, vp0.com/blogs/aesthetic-app-design-examples,
  uxpin.com/studio/blog/what-is-mobile-ui
- Alerts: group by day, every alert links back to its item, separate "no alerts" / "no matches" / "couldn't load":
  screensdesign.com/articles/mobile-app-notification-center-design-examples, saasui.design/blog/saas-notification-center-ux-patterns
- Activity: vertical timeline with a track, status dots and time labels: superdesign.dev/library/timeline-app-home
- Full UX rules: `C:\Users\USER\steer\docs\design\UX-STANDARDS.md` (note: the bottom bar there is old; the current one is
  Today · Chat · STEER · Shop · Me).

## 3. Navigation, start-up gates, global states and shared overlays

### 3.1 Bottom bar (5 places, labels always shown, never changes by itself)

| Slot | Label | Opens | What lives in its stack | Badge |
|---|---|---|---|---|
| 1 | Today | S11 | **Needs you** (S19 approvals and STEER's waiting questions), next up, briefing (S13, N07), pinned and suggested tools, **All tools** tile → `/tools` (S63), bell → S14 alerts, S30 activity, S78 questions list, N04/N05 tasks, N06 reminders, S15 events | number = decisions and questions waiting; bell dot = unread alerts |
| 2 | Chat | S50 people messages | S51 conversation, N22 info, S48/S49 my ID and connections, N23/S54/N24 spaces, S97/S98 nearby, S52/S53/S96 calls | unread people messages |
| 3 (centre logo) | STEER | S16 AI page | S17 dictate, S99 voice, N08 past AI chats, N09 job detail, O-PLAN to-do list, O-ASK answer sheet, S79 drafts, S71 composer, S82 scans and voice notes | approvals badge; completed job notification goes to S14 |
| 4 | Shop | S23 | S24–S26, S84–S90, N30–N33 | "!" for low stock or an old held cart |
| 5 | Me | S27 settings root | Account (N12 profile, N13 security, N03 email verification, S77 phones, N16 offline sync) · AI (S28 keys and guides, model choice, voice, S76 web search) · Connected services (N14 hub, N18 inbox, N19 sending, N20 forwarding address, N15 Telegram, calendar accounts) · STEER's behaviour (S22 autonomy, S29 memory, S80 routines, S81 night work, S31 notifications and quiet hours) · Business (S91 workspace chooser sheet, S58 setup, N34 staff, N35 channels, N32 shop settings) · Display and accessibility (S27-appearance) · Admin (S92–S94, owner only) | dot when a key, phone or sync needs attention |

Rules
- Shop is a fixed tab for everyone (user decision). Someone without a shop sees a short "Set up your shop" page there.
- Me holds every setup and configuration form; feature pages link into the right Me page when something
  is missing (G11) and come back with the work kept.
- The centre slot is a **place** (STEER AI page), not an action. Its logo carries the approvals badge. Voice has its own mic button in the AI page and in the Ask
  bar; long-press on the centre opens voice (S99) as a shortcut, never as the only way.
- Every tab keeps its own back-stack; tapping the active tab returns to its root. Cross-tab links open the target in
  the target's own tab and Back returns to where you came from.
- S63 All tools is a routed hub, not a tab. Reach it from Today's **All tools** tile, `/tools` and search (O-FIND).
- A top menu icon may appear where the user's reference images show it. It opens a sheet of secondary destinations;
  the exact menu layout awaits the user's menu images. Primary routes stay visible in the bottom bar.

### 3.2 The Ask bar (Today, All tools and Shop)
Black capsule above the tab bar: **+** (O-SCAN / attach) · text "Find a tool or ask STEER" · **mic**.
- Typing shows the **finder** (O-FIND) above the keyboard: matching tools (local search over the catalogue, no AI),
  "Opens filled in" intents (e.g. "invoice [contact] 20000" → invoice form prefilled), and "Ask STEER" as the last row.
- Enter or "Ask STEER" → S16 with the text sent (needs an AI key: D10; offline: G06).
- Mic → S99 voice (mic permission first time: D11).

### 3.3 Start-up gates (in order)
1. Server known? No → S4. 2. Signed in? No → S2. 3. This phone registered and activated? No → G01.
4. Offline lease valid? No → G02. 5. App version allowed? No → G03. 6. Account suspended? → G04.
7. First open finished? No → S5 (onboarding sequence). 8. → Today S11, or the deep-link target after re-checking access.

### 3.4 Global states (G01–G12)
| ID | State | Primary action → | Other |
|---|---|---|---|
| G01 | Activation needed (never online) | Try again → gates | Server S4 · Sign out S2 |
| G02 | Check in needed (offline too long / clock moved) | Check in now → gates | Server S4 · Sign out |
| G03 | Update required | Update → store/APK link | Check again |
| G04 | Account suspended | Contact support (if set) | Sign out |
| G05 | Offline banner (top) | Tap → N16 sync | none |
| G06 | Needs internet (inline on online-only actions) | Keep draft | Try again |
| G07 | No permission (role) | Back to parent | none |
| G08 | Removed or not found | Back to parent | none |
| G09 | Busy, wait N seconds (429) | Try again (after countdown) | Back |
| G10 | Outcome not confirmed | Check status → N09/N21 | Contact support |
| G11 | Service not set up (email, Telegram, key) | Set up → N14/N18/N19/S28/S76, returns with draft kept | Not now |
| G12 | Something broke (request ID shown) | Try again | Back |

### 3.5 Shared overlays used by every file (O-codes)
| ID | Overlay | Opened from | Returns |
|---|---|---|---|
| O-FIND | Ask-bar finder | Ask bar typing | Tool page / prefilled form / S16 |
| O-SCAN | Smart scan (camera; receipt, notes, barcode, letter) | +, scan icons | O-NEXT for what was scanned |
| O-NEXT | Next actions for a record | Any record row, scan result, shared file | The chosen tool, prefilled |
| O-PLAN | STEER's to-do list (edit, filter, mine/STEER's, notes, due, reminders, let STEER finish, Update list) | "To-do list · View" chip in S16 / N09 / Today | Same reply; STEER continues from the edited list (GAP: edit route) |
| O-ASK | Answer STEER's question (options, multi-select, type your own) | Question card in S16 or Today "Needs you" | S16 with the continued job (`POST /v1/agent/runs/{id}/answer`) |
| O-KEY | Add your AI key with the provider guide (`GET /v1/ai/key-guides?provider=`) | Any AI action without a key | The action that needed it |
| O-PERM | Permission reason before the phone's own prompt (camera, mic, notifications, contacts, nearby) | First use of the feature | The feature |
| O-CONFIRM | Final confirm for consequential direct actions (`?confirm=true`) | Send, publish, release, refund, void | Result / N21 |
| O-SHARE | Share: link/QR, message, nearby, export | Any tool's Share | Back to the tool |
| O-TOOLACTIONS | Standard actions menu (⋮) for any tool: Save/draft, Share, Send nearby, Export/Print, Ask STEER, Remind, Pin (GAP), Duplicate (GAP), Delete, Undo | ⋮ on any tool page | Back to the tool |
| O-ATTACH | Attach to a chat message: Photo, File, Scan (O-SCAN), Document from library (N10) | + in S16 composer | S16 with the item attached (`POST /v1/documents/upload`) |
| O-MODEL | Choose the model for this chat: Smart, Fast and the person's saved models (same list as `/model`); "Keep as my default" | Model pill in S16, `/model` | S16; default saved via `PUT /v1/ai/preferences` |
| O-PINS | Edit pinned tools: pick up to 4; they never move by themselves | "Edit" on Today's Pinned row | S11 (pins stored on the phone; server pins = GAP) |
| O-REMIND | Reminder for an item: when, repeat, lead times; Done / Snooze / Edit / Delete for an existing one | Remind me on any item, N06 rows | Origin (`POST /v1/watchers`, `PATCH`, `/resolve`, `/snooze`, `DELETE`) |
| O-SETUPQ | Later setup questions: quiet hours, briefing time, autonomy preset, writing voice | Settings › Setup questions, and the moment each matters (D12) | Origin (`POST /v1/onboarding/answer`, `PUT /v1/notifications/prefs`, `PUT /v1/autonomy`) |
| O-TASK | New / edit task: title, notes, due, priority | + in N04, Edit in N05 | N04/N05 (`POST /v1/tasks`; edits via `POST /v1/sync/push` table tasks) |


## 4. Every screen and what must be on it
IDs: S = screen, N = sub-screen, O = overlay/sheet, G = global state. "Goes to" names the screen that opens.
Each screen also has loading, empty, offline and error versions (see "States" lines); design the main state first.

**Onboarding (already designed and built, see section 5):** Welcome → What should STEER call you? (name) → Choose your
priorities → How far should STEER go? (autonomy) → Done, with Back on every step and letters falling into place.


## 4a. Access, Today, STEER (AI page, chat, voice), approvals, activity

### S1 · Launch (state)
**Purpose:** show the mark while the gates run (01 §3). Entry: app start. Data: none, then gates.

### S2 · Sign in
**Purpose:** sign in. Who: anyone. Entry: gates, sign-out, N02 success, G01/G02/G04 "Sign out".

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Email | field | type | — |
| Password | field + show/hide | type / toggle | — |
| Sign in | primary button | sign in, register phone, run gates | S11 or S5 or G-state |
| Forgot password? | link | open | N01 (email prefilled) |
| Create account | link | open | S3 |
| Server: name · Change | footer link | open | S4 |

### S3 · Create account

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Name, Email, Password | fields + password rules checklist | type | — |
| Create account | primary | register, request email verification silently | S5 |
| I have an account | link |  | S2 |

### S4 · Server

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Server address | field (mono) | type | — |
| Test | button | check | result line |
| Save | primary | store, close old account's views | previous |
| Reset to default | link | local | — |

### S5 · First open (one screen; S6–S10 merged)
**Purpose:** name + what STEER is for; detected time zone and currency. Data: GET /v1/onboarding,

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Your first name | field | type | — |
| 8 use cards (Run my shop, Study, Teach, Money and bills, Plan my day, Customer care, Create content, Family and friends) | multi-select; tap a chosen one again = Main | select | — |
| Found on your phone | "Lagos time · Naira" + Change | change | sheet with time zone and currency pickers |
| Start using STEER | primary | finish | S11 with "Start here" for the main use |

### N01 · Forgot password
**Purpose:** request a password reset email without confirming whether an account exists.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin indicator | return | S2 |
| Email | field (prefilled from S2 if typed) | type | — |
| Send reset link | primary button | submit | neutral state on N01 |
| Resend link | countdown / retry (60 s) | resend | N01 |
| I have a code | secondary link | open | N02 |

*States: idle; cooldown (60 s); rate limited → G09; offline → G06. Back: S2. Tools: none.*

### N02 · Set new password
**Purpose:** set a new password using a valid reset code/token and sign out all existing sessions.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | cancel reset | return | S2 |
| Reset code | token/code input (hidden if deep-linked) | type / paste | — |
| New password | field + show/hide + rule checklist | type | — |
| Confirm password | match indicator | type | — |
| Set password | primary button | reset password | S2 ("Password changed, all phones signed out") |

*States: expired link → D05; validation error; offline → G06. Back: S2. Tools: none.*

### N03 · Email verification
**Purpose:** show email verification state and verify with code or resend link.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin route | return | origin (S27 / N12 / gate) |
| Status banner | Verified / Not yet verified + email | refresh | N03 |
| Verification code | code input field | type / paste | — |
| Verify | primary button | submit code | origin on verified |
| Send link | button (60 s cooldown) | request email | N03 countdown |

*States: unverified; cooldown; verified; offline → G06. Back: origin. Tools: none.*

### S11 · Home
**Purpose:** what needs me, then what's next, then my tools. Entry: tab, app start, most "Done" returns.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Date + greeting | "TUE 17 NOV", "Good afternoon, Dan." | — | — |
| Scan icon | camera | open | O-SCAN |
| Avatar | initial | open | S27 |
| Needs you card | top item (approval consequence or STEER's question) + "+N more" | tap | approval → Home › Needs you (S19) at that item; question → O-ASK |
| Start here card | first task for the main use (no AI needed) | tap | that tool |
| STEER is working chip | "To-do list · 2 of 5 done · View" for a running/finished job | tap | O-PLAN |
| Pinned row (up to 4) + Edit | user-pinned tools | tap tool / Edit | tool page / O-PINS |
| Suggested row | tools with a reason ("Electricity due Friday") | tap | tool page prefilled |
| Briefing card | first two lines / "Make today's briefing" | tap / make | S13 |
| Next up list | events, due tasks, reminders by time | tap row | O-NEXT for that record (or S15 / N05) |
| All tools link |  | open | S63 |
| Ask bar | + / field / mic | see 01 §2 | O-SCAN / O-FIND / S99 |

*States: first day = S12 (empty Today with three first tasks for the chosen uses); offline = G05 banner; loading =*

### S13 · Briefing
**Purpose:** structured morning/evening summary of today's plan, tasks, money, waiting decisions, and weather.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | S11 / N07 |
| Listen | audio play/stop toggle | read briefing aloud | inline player state |
| History | icon/link | open | N07 |
| ⋮ Menu | overflow actions | open | O-TOOLACTIONS |
| Lead summary | AI-generated day headline | — | — |
| Brief sections (Events, Tasks, Money, Waiting, Weather) | grouped summary rows | tap row | N39 / S15 / N05 / S32 / S19 |
| Regenerate | secondary / refresh CTA | regenerate briefing | S13 (D14 replace confirm) |

*States: no briefing yet; generating; offline cached; no AI key → O-KEY. Back: S11/N07. Tools: briefing_latest, briefing_generate.*

### S30 · Activity
**Purpose:** chronological ledger of everything STEER and automated routines did, with filters and Undo where reversible.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | S11 |
| Filter chips | All · Needs you · Done · Failed | filter list | S30 |
| "While you slept" card | night-work summary & count | inspect | S81 / N09 |
| Activity row | action, time, status glyph + word | open detail | N09 or target record |
| Undo (on reversible rows) | inline Undo button | reverse action | S30 |

*States: loading; empty; offline cached; filter empty. Back: S11. Tools: activity_*, nightshift_*.*

### S78 · STEER's questions list
**Purpose:** answer or defer all waiting ask_user and overnight clarification questions in one queue.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | S11 |
| Question card | question text + context + quick options or input field | pick option / type | — |
| Answer | primary button per card | submit answer | next question / resumes job |
| Not now | secondary button per card | dismiss / defer | removes card |

*States: loading; empty ("No questions waiting"); offline → G06. Back: S11. Tools: ask_user, questions_*.*

### N07 · Briefing history
**Purpose:** browse and reopen previous days' generated briefings read-only.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | S13 |
| Date briefing row | date, lead snippet | open | S13 (read-only day view) |

*States: loading; empty; offline cached. Back: S13. Tools: briefing_latest.*

### S16 · Chat with STEER
**Purpose:** ask, delegate, see what STEER did, answer its questions, watch its to-do list.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Header: mark + "STEER" · History |  | open | N08 |
| Your message | bubble | long-press: copy, edit & resend (GAP edit) | — |
| STEER reply | text, images, result chips | chip tap | the record (expense, file, event…) or Home › Needs you (S19) for "Waiting: …" |
| To-do list chip | "To-do list · 2 of 5 done · View" | tap | O-PLAN |
| Question card | question, option buttons, "Type your own" | tap option / type | sends answer, job continues in place |
| Call card (after a call is approved) | "Calling [contact]… nearby / internet" | tap | S53 (Calling state) |
| Tool-call trail (added 18 Nov, user request) | one line per tool STEER calls, written by the system, never by the AI: "Called shop_inventory_report" (+ friendly words for STEER's own tools, e.g. "Updated its to-do list") · status shape + word: Running / Done / Failed / Waiting for your approval / Skipped · one-line result ("3 items", "12 found") · time taken | tap a line | expands in place: exact inputs and the result summary; a "Waiting for your approval" line → S20 for that item |
| Working state | mark thinking + Stop | Stop | stops before next step |
| Composer | + · text · model pill (Smart/Fast) · mic / send | + → O-ATTACH (photo, file, scan, document); model → O-MODEL (PUT /v1/ai/preferences); mic tap → S17 dictate; mic hold → S99 |  |
| Empty chat | 3 example chips for the person's uses | tap | fills the field (never sends) |

*States: failed run → plain reason by error_code (D16); stopped_loop / max_steps → STEER's sentence + Continue.*

### O-PLAN · STEER's to-do list (sheet attached to a reply)

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Filter All / STEER's / Mine | switch | list filters | local |
| Step row: checkbox, text, owner tag, due, note | tick / edit text / long-press reorder / ⋮ delete / mark "I'll do it" | changes held locally until Update | — |
| + Add a step | add | new row | — |
| Hide finished steps | toggle | collapse done | local |
| Remind me (on your steps) | set | reminder | POST /v1/watchers |
| Let STEER finish the rest on its own | toggle | uses that area's autonomy for remaining steps (D17) | PUT /v1/autonomy if changed |
| Update list | primary | sends the edited list; STEER continues from it; your steps copied to Tasks | GAP PUT /v1/agent/runs/{id}/plan + continue run; POST /v1/tasks |
| Cancel |  | discard edits (D03) |  |
| ⋮ | Share / Export (GAP) / Stop the job (.../cancel) |  |  |

### S17 · Dictate (frame) · S99 · Voice chat

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Screen | Elements → action → destination |  |  |
| S17 | Level bars, "Listening…", Done → transcript into the S16 field (never sent) · Cancel → discard. Native recognizer or POST /v1/voice/transcribe |  |  |
| S99 | Close (cancel) · mark (listening/thinking/speaking) · your words · STEER's reply (text + natural voice if on, else phone voice). Questions send on a pause. If STEER's plan leads to an action (send, pay, book, record), it shows the transcript with names and amounts highlighted + "Edit text" / "Looks right" before anything goes to approval (D18). Finish & send · keyboard → S16 with transcript. POST /v1/agent/voice, POST /v1/voice/speak. Mic permission first time: O-PERM. No Groq key: O-KEY |  |  |

### N08 · Past chats and jobs
**Purpose:** browse past conversations and background STEER jobs by status and resume them.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | S16 |
| Search / Status filter | query + status filter chips | filter list | N08 |
| Run / chat row | first prompt line, status glyph + word, time, trigger | inspect job | N09 |
| Resume | inline button on row | reopen thread | S16 with prior context |

*States: loading; empty; offline cached. Back: S16. Tools: none.*

### N09 · Job detail
**Purpose:** inspect one exact agent run's prompt, editable to-do list, system tool-call trail, approvals, and outputs.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | N08 / S30 |
| Request header | original request text, trigger, status glyph + word | — | — |
| To-do list card | current run.plan steps summary | open sheet | O-PLAN |
| Tool-call trail | system-recorded calls (Called …), status glyph + word, one-line result | tap line to expand | inline arguments & result summary |
| Approvals created | linked consequential items | open decision | S19 |
| Outputs | created records (files, events, sales) | open record | target screen (N11, S15, etc.) |
| Stop | primary danger/control button (only while running) | halt job | N09 updated state |
| Check status (on Unknown) | unknown-outcome banner | refresh state | N09 (D07) |
| Resume in chat | secondary button | continue thread | S16 |

*States: loading; running; waiting input; completed; failed; unknown (D07). Back: N08/S30. Tools: none.*

### S79 · Drafts
**Purpose:** list, reopen, or delete saved outbound email/Telegram drafts.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | origin |
| Draft row | recipient, subject/snippet, channel, updated time | open in composer | S71 |
| Delete (row action / swipe) | delete control | confirm & remove | S79 (D06) |

*States: loading; empty; offline (local drafts kept). Back: origin. Tools: message_draft.*

### S82 · Scans and voice notes
**Purpose:** browse captured OCR scans and voice transcripts and launch next-step workflows from each capture.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin | return | origin |
| Segment switch | Scans · Voice notes | switch view | S82 |
| Scan button | + Scan document | capture new scan | O-SCAN (O-PERM) |
| Scan row | thumbnail, extracted title/amount, date | inspect scan & actions | O-NEXT (S18 / S33 / N11) |
| Voice transcript row | date, duration, transcript excerpt | expand text + open actions | O-NEXT (Make flashcards S34, Ask STEER S16, Copy) |

*States: loading; empty; no camera/mic permission → O-PERM; offline cached. Back: origin. Tools: ocr_scan, voice_transcribe.*

### Home sections that replace the old Inbox root (O-INBOX retired)

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Needs you card / "See all" | approvals + waiting questions | tap | S19 Decisions list |
| Messages section (dot) | latest conversations | tap | S50 (Codex) |
| Bell (dot) | notifications | tap | S14 |
| Activity and undo | link | open | S30 |

### S19 · Decisions (approvals and STEER's questions)

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Suggestion card (sometimes) | "You always approve recorded expenses. Record automatically?" | Keep asking / Record automatically | — |
| Question card | STEER's question + options | answer | job continues; card leaves |
| Reversible approval card | consequence line, why, "You can undo this" | Approve (one tap, Undo toast) / Reject | Recent |
| Consequential approval card | consequence, exact content (to, subject, full text / amount, payee), why, risk "Leaves STEER, can't be unsent" | Send/Pay/… → inline second confirm "Yes, send now" / Edit → S20 / Reject (optional reason) | Recent, N21 delivery, N09 |
| Rules link |  | open | S22 |
| Recent tab (S21) | done / failed / rejected / not confirmed | row | N09 / N21 / record; not confirmed → D07 Check status |

### S20 · Edit before approving (sheet) · S22 · Autonomy rules · S14 · Alerts

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Screen | Elements → action → destination (route) |  |  |
| S20 | The action's fields, editable (text, recipient, amount, date) · Save and approve → approve with edited arguments → back to S19 · Cancel (D03) |  |  |
| S22 | Presets Careful / Balanced / Hands-off (D21 preview of changes) · 13 areas each Off / Suggest / Draft / Ask first / Act with one plain line · Reset (D06) · GET/PUT /v1/autonomy, POST /v1/autonomy/reset |  |  |
| S14 | Held-in-quiet-hours banner → Show now (POST /v1/notifications/flush) · rows → mark read (.../read) → resolve target (01 §6) · Mark all read · Settings → S31 |  |  |

### S53 state: Calling (outgoing; legacy S96)
**Purpose:** the person (or STEER, after approval) is ringing one or more STEER users. Who: caller.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Who | name(s), photo(s); group: "Ringing 3 people" | — | — |
| Route line | "Nearby (same Wi-Fi)" or "Internet" | — | — |
| Status | Ringing… / X joined / No answer | — | — |
| Mute, speaker, video | toggles | toggle | — |
| Add a person | — | — | — |
| Cancel | button | cancel ringing | back to origin |
| Someone accepts | — | — | S53 Connected state |

*States: nobody answers (timeout) → "No answer" + Call again / Message instead; blocked or not connected → G07;*

### S53 state: Incoming (legacy S52)
**Purpose:** someone is calling this person. Entry: push/in-app ring (background delivery on the phone is a GAP).

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Caller | name, STEER ID, group name if a group call, route (nearby/internet) | — | — |
| Accept (audio) / Accept with video | buttons | accept | S53 Connected state |
| Decline | button | decline | back |
| Message instead | button | open conversation with quick replies | S51 |

*States: caller cancelled → "Missed call" notification (S14); blocked caller never rings. Back = Decline.*

### S71 · Message composer (email / Telegram to a contact)
**Purpose:** write and send a message outside STEER chat. Who: anyone with a sending channel set up.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| To | contact picker; shows the channels this contact has | pick | — |
| Channel | Email · Telegram | switch | — |
| Subject (email) and Body | fields | type | — |
| Draft with STEER | button, marked "uses AI" | draft | fills Body |
| Attach | file from Documents | pick | — |
| Review and send | primary | open the final confirm | O-CONFIRM (exact recipient, channel, full text) → send → N21 delivery |

*States: unknown delivery outcome → D07. Back: saves to S79 drafts. Tools: message_draft, message_send.*

### N39 · Day plan (accepted 17 Nov; spec by OpenCode)
**Purpose:** set one daily goal and an ordered timetable of blocks referencing tasks, events, routines, or free time, each with explicit reminders (and capability-verified alarms on user-marked Important blocks).

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / Done | date ("Tue 17 Nov") + dirty state | save or prompt discard | S11 / origin |
| Header menu (⋮) | Copy yesterday · Clear day · Duplicate | tap option | inline sheet / confirm |
| Day goal field | single line ("What is today for?", max 80 chars, no newline) | type | — |
| Summary strip | live count (12 blocks · 4 reminders · 1 alarm · 1 conflict) | tap conflict count | scrolls to first conflict |
| Permission / revoked banner (conditional) | "Reminders are off" or "N alarms were turned off" | open OS/notification settings | S31 / OS settings |
| Block row (timeline) | start (09:00 or +30), source, title, duration, fixed/flex, Important badge, reminder chip (Off / 15 + 0) or bell + Alarm, overlap warning | tap row / reminder chip; swipe Right = Done, Left = Skip | Add/Edit block sheet (below) or source record (S15 / N05 / S42 / S80) |
| Ask STEER to suggest a plan | proposal CTA (visible on empty or via header) | draft non-binding schedule proposal | inline preview ("Use this plan") |
| Copy yesterday (empty state) | secondary CTA when plan has 0 blocks | clone prior day's blocks | N39 populated draft |
| + Add block bar | From task · From calendar · Free block · From routine | open picker or block sheet | N04 / S42 / S80 picker or Block sheet |
| Block Edit sheet: Core fields | Title, Start, Duration (15/30/45/60/custom), Fixed vs Flexible, Move up / Move down, Repeat, Notes | edit | — |
| Block Edit sheet: Lead-time chips | Off · At time · 5 · 10 · 15 · 30 min (up to 3) | toggle chips | updates reminder count |
| Block Edit sheet: Important & Alarm | This block matters switch + capability-checked Alarm switch + plain status line | toggle Important / Alarm | S31 ("Open settings") if permission off |
| Save plan (sticky footer) | count of reminders/alarms to schedule (only when dirty) | commit plan & register watches | N39 receipt ("Plan saved · 4 reminders set · 1 alarm") |

*States: empty ("No plan for today"); drafting (unsaved); saved (with exact granted receipt); conflict; source changed in Calendar ("Review"); notification/alarm permission denied; alarm permission revoked; offline queued; past date (read-only); cleared (with 10 s Undo). Back: guards unsaved changes (D03), returns S11 / origin. Tools: calendar_*, watchers_*, tasks_*, habits_*, plan_backwards.*


## 4b. People, chat, calls, email, customer care, Me (settings), admin

### S46 · Contacts
**Purpose:** find and maintain the user's private contacts and interaction history without confusing them with public STEER identities.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin label | Return | origin |
| Search and Stale filter | Name/company/channel; stale reason | Filter or open contact | S46 detail state |
| Add / Import | New contact, CSV/vCard-style import entry | Open editor/import | O27 |
| Contact row | Name, organization, last interaction | Open detail | S46 detail state |
| Message / Email / Call | Available contact channels | Open draft or person resolution | S71 / S49 / O23 |
| Log interaction | Type, date, notes | Edit then save | O27 |
| Remind follow-up | Contact context | Create reminder | reminder editor in file 30 |

*States: loading; empty with Add/Import; offline cached; malformed import; stale; removed; no permission (D35, D37).*

### S48 · My STEER ID
**Purpose:** show and manage the user's public STEER People identity and safe connection link.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | origin |
| Public-profile preview | Handle, display name, bio, avatar | Edit public profile | N12 People-profile section |
| STEER ID / handle | Copyable exact identifier | Copy | S48 |
| QR / connection link | Current connect token | Share/copy | OS share sheet |
| Rotate link | Consequence text | Review then rotate | O21 → S48 |
| Connections / Nearby | Counts and device status | Open | S49 / S97 |

*States: profile missing (claim handle editor); loading; offline cached and non-rotatable; invalid handle conflict; suspended.*

### S49 · Connections
**Purpose:** search STEER identities and manage connection requests, accepted connections, blocks and reports.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / tabs | Connections, Incoming, Outgoing, Blocked | Switch tab or return | S49 / origin |
| Search result | Public profile only | Review Connect | O21 |
| Incoming request | Requester and date | Accept or Decline review | O21 → S49 |
| Outgoing request | Recipient and status | Cancel review | O21 → S49 |
| Connected row | Person and quick actions | Message, Call, Remove, Block, Report | S51, O23, or O21 |
| Blocked row | Hidden/blocked identity | Unblock review | O21 → S49 |

*States: loading; empty per tab; offline read-only; request raced/changed; blocked/hidden; rate limited (D31, D37).*

### S50 · Messages
**Purpose:** list STEER-to-STEER chats, message requests and spaces without mixing them with Chat with STEER.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Home / Messages context | Unread People messages and current section | Return Home or open STEER chat | S11 / S16 |
| Chats / Requests | Unread/request counts | Switch list | S50 |
| New message / group | Recipient or group options | Open picker, then create | O20 → S51 |
| Conversation row | Name, last activity, unread, request badge | Open | S51 |
| Request row | Sender preview | Review | S51 request state |
| Connections / Spaces / Nearby | Directory entries | Open | S49 / N23 / S97 |

*States: loading; no chats with safe starter actions; no requests; offline cached; removed membership; invalid deep link (D31, D37).*

### S51 · Conversation
**Purpose:** exchange messages inside an authorized direct, group or space-managed conversation.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Header | Name, direct/group/space, member count | Open info | N22 |
| Audio / video call | Eligible active participants | Choose people/media/route | O23 → S53 |
| Request banner | Sender and safety explanation | Accept or Decline | S51 / S50 |
| Message timeline | Sender, text, attachments, edits, reactions | Open message actions or attachment | O22 / N11 |
| Ask STEER on message | Exact selected message | Open STEER result in thread | S51 |
| Composer / Attach | Draft text and selected files | Add attachment or send review | O22 / O-CONFIRM → S51 |
| Receipt / reaction / edit / delete | Allowed action | Perform or review | S51 |

*States: loading; empty; requested; read-only role; offline draft retained; removed/blocked; send unknown (D31, D07, D37).*

### S53 · Call (includes S52 incoming and S96 outgoing states)
**Purpose:** show truthful ringing, consent, route, media and terminal state for a STEER call.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Call identity | Caller/group, selected people, audio/video, nearby/internet | Open conversation | S51 |
| Incoming controls | Accept, Decline | Accept creates media; Decline ends invitation | S53 |
| Outgoing controls | Ringing people and per-person state | Cancel while ringing | S51 terminal state |
| Active participants | Accepted / invited / missed / left | Inspect participant list | S53 |
| Media controls | Mute, speaker, camera/switch when native binding exists | Apply phone control | S53 |
| End | Consequence | End active call | S51 |
| Route help | Auto result / Wi-Fi requirement | Pair or use internet | S97 / S53 |

*States: incoming; outgoing; connecting; active; partial group; declined; missed; busy/conflict; expired; permission denied; route unavailable (D30, D33).*

### N22 · Conversation info and member settings
**Purpose:** manage one conversation's mute, invitations, membership and ownership safely.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / identity | Conversation title/type/current role | Return | S51 |
| Mute | Current state | Toggle | N22 |
| Members | Role and state | Admin opens role/remove review | O24 → N22 |
| Invite / links | Targeted and link invites | Create/revoke/accept | O24 → N22 |
| Add STEER | Whether bot is a member | Review add | O24 → N22 |
| Transfer / Leave | Owner and consequence | Review | O24 → S50 |
| Shared files | Authorized attachments | Open | N11 |

*States: loading; read-only; invite expired; role changed; managed-space redirect; removed (D31, D37).*

### N23 · Spaces list and create entry
**Purpose:** list shared spaces and enter or create an authorized collaborative context.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | origin |
| Create space | Name, kind, description fields | Review/create | O24 → S54 |
| Invitation | Inviter, space, role, expiry | Review/accept | O24 → S54 |
| Space row | Name, role, recent activity | Open | S54 |

*States: loading; empty; offline cached age; invite expired/used; removed membership (D31, D37).*

### S54 · Space
**Purpose:** work with typed shared items and the space-managed conversation under one visible membership boundary.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / header | Space identity and own role | Return or members/settings | N23 / N24 |
| Chat | Managed conversation summary | Open | S51 |
| Item filters | Supported item kinds | Filter | S54 |
| Add item | Kind and payload editor | Save | S54 |
| Item row | Kind, assignee/status/payload summary | Open/edit/delete | related existing detail or S54 inline / O24 |
| Invite / Share space | Current role | Open invite controls | O24 |

*States: loading; empty; viewer read-only; offline cached; conflict; membership revoked (D31, D35, D37).*

### N24 · Space members and settings
**Purpose:** manage space roles, invites, ownership and leaving without bypassing space authority.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Space | Return | S54 |
| Member list | Role and active state | Change/remove review | O24 → N24 |
| Invite | Target/link, role, expiry | Create | O24 → N24 |
| Transfer ownership | Eligible target | Review | O24 → N24 |
| Leave | Consequence | Confirm | O24 → N23 |
| Open chat | Managed conversation | Open | S51 |

*States: loading; viewer/member read-only; last-owner constraint; target changed; removed (D31, D37).*

### S97 · Nearby pairing and peer status
**Purpose:** enroll this phone, explicitly pair another user's phone and show truthful foreground transport state.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / status | Activation, foreground discovery, Wi-Fi/Bluetooth availability | Return or Start/Stop | S97 / origin |
| My pairing QR/code | This phone certificate and comparison code | Show/share locally | S97 |
| Scan/enter peer | Verified peer identity and code | Review and Pair | O25 → S97 |
| Paired peer row | Person, device, wifi/ble/offline | Message, Call, Share, Unpair | S51 / O23 / S98 / O25 |
| Sync/reconcile | Pending local history | Sync | S97 |
| Reset/revoke this identity | Recovery consequence | Confirm | O34 → S97 |

*States: unregistered; permission denied; discovery stopped/backgrounded; paired but offline; BLE-only; Wi-Fi active; authority changed; revoked (D33, D36).*

### S98 · Nearby share without internet
**Purpose:** review, send, receive and import a bounded copy to/from an explicitly paired phone.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Source item/origin | Return | origin |
| Item manifest | Kinds, titles, file count/size | Add/remove selected items | S98 |
| Recipient | Paired peer and active medium | Change/pair | S97 |
| Review / Send | Exact peer and manifest | Confirm send | O26 → S98 progress |
| Incoming review | Sender, manifest, size/hash | Accept or Decline | O26 → S98 |
| Transfer row | queued/sending/received/failed/synced | Retry, cancel/remove local staging | S98 |
| Received item | Safe copy and import state | Open | N11 / N26 / relevant detail |

*States: empty; peer unavailable; BLE size wait; transferring; interrupted/resumable; invalid hash/signature; storage full; imported (D33, D35).*

### S43 · Email inbox
**Purpose:** show synchronized email accounts and messages, then route a selected thread into safe read/draft/extract actions.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / account selector | Current inbox/account status | Return or change account | origin / S43 |
| Sync | Last sync and selected folder | Sync now | S43 |
| Search/filter | Sender/subject/follow-up | Filter list | S43 |
| Message/thread row | Sender, subject, time, body-stored indicator | Open | N17 |
| Compose | New outbound message | Open composer | S71 |
| Add/manage inbox | Account state | Open setup | N18 |

*States: no account (N18 CTA); loading; syncing; empty; offline cached; body unavailable; auth/provider error; rate wait (D34, D35).*

### N17 · Email thread
**Purpose:** read one synchronized thread and turn it into a reviewed reply, summary, tasks or events.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / header | Subject, participants, account | Return | S43/origin |
| Thread messages | Stored headers/body availability | Expand message/attachment | N17 / N11 |
| Summarize | Thread context | Generate summary | N17 result card |
| Draft reply | Exact recipients/thread | Generate then edit | S71 |
| Extract tasks/events | Candidate commitments | Review candidates | task/event editors in file 30 |
| Ask STEER | Thread context | Open Chat with scoped context | S16 |

*States: loading; body unavailable; offline cached; thread removed; AI/key error; partial extraction (D34, D37).*

### N18 · Inbox account setup
**Purpose:** add, inspect, sync or disconnect an IMAP/provider inbox without exposing stored secrets.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | N14/S43/preserved origin |
| Account cards | Provider, label, email, enabled, last error | Select/manage | N18 |
| Add/edit form | Provider/host/port/username/password-or-token/SSL/store-body/enabled | Save | N18 |
| Sync/test result | Real sync outcome | Sync | S43 |
| Disconnect | Consequence | Review/delete | O28 → N18 |
| Provider guide | Gmail/Outlook instructions | Open guide/provider site | N18 / external browser |

*States: no account; saving; sync success/failure; invalid credentials; TLS/provider error; offline (D34, D35).*

### N19 · Email sending setup
**Purpose:** configure/test the single outbound SMTP sender used by reviewed messages.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Preserved draft/origin | Return | S71/N14 |
| Sender form | Host, port, username, from address, TLS; password entry | Save | N19 |
| Test | Exact destination/consequence | Review then send test | O28 → N19 |
| Status | Configured/test result | Refresh | N19 |
| Disconnect | Stops future SMTP sends | Confirm | O28 → N14 |

*States: unconfigured; saving; test pending/success/failed/unknown; offline; provider rejected (D07, D34).*

### N20 · Forward-to-STEER controls and history
**Purpose:** create/rotate/disable a private forwarding address and inspect forwarded-message processing.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Connected services | Return | N14 |
| Forwarding address | Active address/instructions/status | Copy/create | N20 |
| Instructions | Current processing instructions | Edit/save | N20 |
| Rotate / disable | Consequence | Review action | O28 → N20 |
| Forwarded row | Sender, subject, received/processing state | Open processing detail | N20 detail state |
| Delete received record | Exact record | Confirm | O28 → N20 |

*States: no address; loading; processing; completed; failed; duplicate; offline; disabled (D07, D35).*

### N21 · Message delivery detail
**Purpose:** reveal the real provider queue/outcome for email or Telegram and prevent unsafe blind retries.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | S71/S19/S30 |
| Outcome | queued/sending/sent/failed/unknown/cancelled, channel, recipient | Refresh | N21 |
| Cancel pending | Whether still cancellable | Review cancel | O-CONFIRM → N21 |
| Retry guidance | Safe next step based on status | Edit new draft or check again | S71 / N21 |
| Setup fix | Missing/rejected sender/channel | Open setup | N19 / N15 |

*States: loading; pending; sent; failed; cancelled; unknown; record removed; offline (D07, D37).*

### N14 · Connected services hub
**Purpose:** show truthful setup/status entry points for personal external services and business channels.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | S27/preserved origin |
| Email inbox | Not set / connected / error | Configure | N18 |
| Email sender | Not set / configured / error | Configure | N19 |
| Forwarded mail | Address/status | Manage | N20 |
| Telegram | Linked account(s)/not linked | Manage | N15 |
| Calendar | Connected account summary | Open calendar setup destination in file 30 | file 30 destination |
| Business support channels | Workspace and channel state | Choose business, then configure | S91 → N35 |

*States: loading; no services; partial errors; offline cached; role lost (D31, D34, D35).*

### N15 · Personal Telegram linking
**Purpose:** link/unlink a personal Telegram chat and verify real delivery separately from business Telegram.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | N14/preserved origin |
| Linked chats | Chat ID/username/status | Select/manage | N15 |
| Generate/link | Code/instructions or entered chat identity per actual response | Start linking | N15 |
| Open Telegram | Bot link | Leave app | external Telegram |
| Refresh / test | Actual link/delivery result | Refresh or send reviewed test | N15 / N21 |
| Unlink | Exact chat | Confirm | O-CONFIRM → N15 |

*States: unlinked; linking; linked; multiple links; test pending/sent/failed/unknown; offline (D07, D34).*

### S91 · Business chooser (legacy sheet ID)
**Purpose:** choose the explicit customer-care workspace before showing private tickets, staff or channels.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Workspace row | Name and own role | Select | original support destination |
| Create business | Workspace fields | Open setup | S58 create state |
| Cancel | Current workspace | Close | underlying screen |

*States: loading; no workspace; offline cached; membership revoked (D31, D37).*

### S55 · Customer-care inbox
**Purpose:** show a workspace-scoped ticket queue and human escalations across supported business channels.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Workspace header | Business and own role | Change workspace | S91 |
| Queue filters | Supported status/priority/channel; escalations | Filter | S55 |
| Ticket row | Customer, channel, status, priority, age | Open | S56 |
| Knowledge / Setup / Insights | Module links | Open | S57 / S58 / S59 |

*States: loading; empty; waiting escalations; viewer read-only; offline; workspace revoked (D31, D35, D37).*

### S56 · Support ticket
**Purpose:** separate customer-visible replies from internal notes and manage one ticket's status/priority safely.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / header | Workspace, customer, channel, status, priority | Return | S55 |
| Timeline | Customer messages, staff replies, internal notes with distinct labels | Inspect | S56 |
| Reply / Internal note mode | Explicit destination label | Compose | S56 |
| Send reply | Exact customer/channel/body | Review/approve | O-CONFIRM → S56/N21 |
| Save internal note | Internal-only body | Save | S56 |
| Status / priority | Current values | Edit/save | S56 |
| Knowledge / order lookup | Relevant source | Open | S57 / shop screen in file 30 |

*States: loading; read-only; closed; waiting human; mode unresolved after draft restore; send pending/failed/unknown; removed; role lost (D31, D07, D37, D38).*

### S57 · Customer-care knowledge
**Purpose:** maintain the verified facts, policies and FAQs used in one support workspace.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / workspace | Business scope | Return | S55/S58 |
| Search/test question | Matched current entries | Search | S57 |
| Knowledge row | Title, kind, tags, current content/status | Open editor | O30 |
| Add / Save | Actual title/content/kind/tags fields | Save | S57 |
| Use in reply | Selected fact | Return as editable draft | S56 |
| Delete/disable | Availability | Only show supported PATCH state | O30 → S57 |

*States: loading; empty; no match; read-only; offline; workspace/entry removed (D31, D37).*

### S58 · Customer-care business setup
**Purpose:** create/edit the workspace and route staff, knowledge and channel configuration to their dedicated pages.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / chooser | Workspace | Return/change | S55 / S91 |
| Workspace form | Only actual WorkspaceIn/Patch fields | Create/Save | S58 |
| Public chat entry | Public key/link and origin rules | Copy or Preview | S60 external |
| Staff | Member count | Manage | N34 |
| Channels/escalation | WhatsApp/Telegram/web status | Configure | N35 |
| Knowledge / Insights | Counts/summary | Open | S57 / S59 |

*States: create; loading; read-only; invalid origin/settings; offline; role/workspace removed (D31, D37).*

### N34 · Business staff management
**Purpose:** add existing STEER account IDs, change support roles or remove staff within one workspace.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / workspace | Business scope and own role | Return | S58 |
| Member list | Account ID/display info returned, role | Open role editor | O31 |
| Add staff | Exact existing STEER account ID + role | Save | O31 → N34 |
| Change role / Remove | Consequence and target | Confirm | O31 → N34 |

*States: loading; no staff beyond owner; read-only; unknown account; role conflict; removed (D31, D37).*

### N35 · Business channel and escalation setup
**Purpose:** configure supported WhatsApp Business and business Telegram connections and inspect delivery state.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / workspace | Business scope and role | Return | S58 |
| Web chat | Public link/embed/origin summary | Preview/copy | S60 external |
| WhatsApp Business | Connected/error, phone-number ID, API version (not secrets) | Edit/save | O32 → N35 |
| Business Telegram | Connected/error (not bot token) | Edit/save | O32 → N35 |
| Delivery status | Provider outcomes | Refresh/open delivery | N35 / N21 where a delivery ID exists |
| Disconnect | Exact channel consequence | Confirm | O32 → N35 |
| Owner escalation | Current workspace fields if present | Edit in workspace setup | S58 |

*States: loading; disconnected; saving; connected-unverified; verified; delivery error; offline; role lost (D31, D07, D34).*

### S59 · Customer-care insights
**Purpose:** show inspectable workspace analytics and link totals back to real tickets/escalations.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / workspace | Business and period | Return/change | S55 / S91 |
| Period selector | Supported day range | Refresh | S59 |
| Metric card | Only fields returned (volume, resolution, rating, response/escalation metrics) | Drill into mapped queue where possible | S55 |
| Escalation row | Ticket and reason/wait | Open | S56 |
| Export/Share | Report action | Show GAP | S59 |

*States: loading; no data; partial metrics; offline; workspace revoked (D31, D35, D37).*

### S60 · Customer web chat (external owned surface)
**Purpose:** let a visitor start and continue a business-scoped web support conversation without staff credentials.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Business/notice | Public identity and privacy notice | Continue/start | S60 |
| Conversation | Customer and support messages | Continue | S60 |
| Composer | Visitor text | Send | S60 |
| Rating | Post-conversation score/comment if supported | Submit | terminal S60 |

*States: unavailable business; origin denied; connecting; active; escalated; closed; reconnect.*

### S61 · WhatsApp escalation (external provider surface)
**Purpose:** document the external WhatsApp Business view that receives/sends support messages.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Provider conversation | WhatsApp-managed messages | Reply in provider | external WhatsApp |
| Open STEER ticket | Authorized link/reference if available | Open app | S56 |

*States: provider-defined; webhook failed; disconnected channel.*

### S27 · Settings
**Purpose:** provide a stable, user-owned entry to profile, security, services, privacy, automation and contextual workspaces.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Profile | Display name, locale/timezone, People handle | Edit / My STEER ID | N12 / S48 |
| Appearance & Accessibility | Active visual style, text zoom (100% / 200%), reduced motion | Open | S27-appearance |
| My AI | Model/key readiness | Open keys/preferences | S28 |
| Privacy and notifications | Memory and notification summary | Open | S29 / S31 |
| Connected services | Email, Telegram, calendar/business status | Open | N14 |
| Security | API keys, phones, verification | Open | N13 / S77 / N03 |
| Offline and automation | Sync health, routines, night work | Open | N16 / S80 / S81 |
| Spaces / Customer care | Space count/business scope | Open | N23 / S91 → S55 |
| Admin console | Platform-admin status | Open | S92 |
| Sign out | Current account/server | Review sign-out | access flow in file 10 |

*States: loading; offline cached; activation/check-in needed; suspended; partial summary failure.*

### N12 · Edit profile and preferences
**Purpose:** edit private account fields and public People profile fields with an explicit boundary.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / Cancel | Unsaved state | Return or review discard | O-CONFIRM → S27/origin |
| Account profile | Display name, locale, timezone | Save | N12 |
| People profile | Handle, public name, bio, avatar, discoverability, message requests, presence | Save | N12/S48 |
| AI preferences | smart/fast/embed choices, own-keys-only, natural voice | Save | N12 |
| Email verification | Verified/unverified | Open | N03 |
| Restart onboarding | Consequence | Restart | onboarding destination in file 10 |

*States: loading; saving; validation conflict; offline read-only; partial save with field-level result (D07, D03).*

### S27-appearance · Appearance and accessibility
**Purpose:** configure app visual theme/version, text scaling, border legibility, motion reduction, and preview UI states.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | origin Settings screen | return | S27 |
| Visual style / version | available app themes with live colour/contrast summary | select style | S27-appearance updated |
| Text size & 200% reflow | Default (100%) · Large · 200% single-column reflow | select scale | S27-appearance |
| Reduced / calm motion | switch (mirrors OS prefers-reduced-motion or manual override) | toggle | S27-appearance |
| High-contrast control outlines | toggle for stronger >=3:1 borders | toggle | S27-appearance |

*States: active; reduced-motion override; 200% text reflow active; offline (always available).*

### S28 · My AI keys and model preferences
**Purpose:** add/test/prioritize personal provider keys and choose model routes without exposing secrets.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin task | Return | S27/preserved origin |
| Provider list | Label/provider/enabled/priority/test status, never key | Add/edit | O33 |
| Add key | Provider guide and secret input | Save | S28 |
| Test | Route and outcome | Test | S28 |
| Enable/priority/label | Editable metadata | Save | S28 |
| Delete key | Affected capabilities | Confirm | O33 → S28 |
| Model preferences | Smart/Fast/Embed and own-keys policy | Save | S28 |

*States: no key; loading; testing; valid/rejected/rate limited/provider down; offline; unknown provider (D34, D36).*

### S29 · What STEER knows (Memory)
**Purpose:** let the user inspect, search, add, correct and forget their own stored memories.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Settings/origin | Return | S27/origin |
| Search/categories | Matching memories and category/tags/source if returned | Filter/open | S29 / O36 |
| Add | Content/category/tags | Save | O36 → S29 |
| Edit | Existing content/category/tags/pinned if schema supports | Save | O36 → S29 |
| Forget one | Exact memory | Confirm | O36 → S29 |
| Forget all | Scope/consequence | Confirm typed review | O36 → empty S29 |
| Export my memories | Desired portability | Show GAP | S29 |

*States: loading; empty; no match; offline cached; deleted race; error (D36, D37).*

### S31 · Quiet hours and notification preferences
**Purpose:** control notification timing/preferences and inspect held-delivery behavior.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin | Return | S27/S14 |
| Quiet hours | Start/end/timezone and actual preference fields | Edit/save | S31 |
| Notification kinds/channels | Enabled settings returned | Toggle/save | S31 |
| Flush held | Held notifications consequence | Flush now | S14 |
| Phone permission | OS permission state | Open OS settings | external OS settings |

*States: loading; saved; OS denied; offline; invalid quiet-hours range; held queue flushed.*

### S76 · Web search key (Tavily)
**Purpose:** manage the personal Tavily search key and guide with a return path to the interrupted search.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Origin search | Return | S27/preserved origin |
| Guide | Provider URL, cost note, prefix, steps | Open provider site | external browser → S76 |
| Key form | Label/enabled and secret entry | Save | S76 |
| Test | Actual result | Test | S76 |
| Enable/disable | Current state | Toggle | S76 |
| Remove | Consequence | Confirm | O33 → S76 |

*States: missing; saved; testing; valid/rejected/rate limited/provider down; offline (D34, D36).*

### S77 · My phones
**Purpose:** list signed-in installations and sign out a selected phone without confusing it with nearby peers.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Security/Settings | Return | N13/S27 |
| Device row | Name/platform/version/last seen/current-device marker | Open detail state | S77 |
| Sign out phone | Sessions/activation/nearby consequence | Review | O34 → S77 or access flow if current |
| Nearby peers link | Separate paired-phone concept | Open | S97 |

*States: loading; only current phone; offline cached; device already revoked; current device signed out (D36, D37).*

### N13 · Security and API device keys
**Purpose:** manage email verification and revocable API keys, then route phone security separately.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Settings | Return | S27 |
| Email verification | Verified/unverified | Open | N03 |
| API keys | Label/scopes/created/last-used/revoked metadata, never secret | Inspect | N13 |
| Create API key | Label/scopes/expiry fields from schema | Create and reveal once | O34 → N13 |
| Revoke API key | Exact integrations affected | Confirm | O34 → N13 |
| My phones | Installation count | Open | S77 |

*States: loading; no API keys; reveal-once; offline; key already revoked (D36, D37).*

### N16 · Offline sync and conflict recovery
**Purpose:** show account-scoped offline status, pending changes and truthful recovery without resurrecting deleted data.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / scope | Account/server/install identity | Return | S27/origin |
| Sync status | Online/offline, last success, pending/failed counts | Sync now | N16 |
| Table/record row | Pending/conflict/archive metadata | Inspect | O35 |
| Compare | Local vs server versions | Choose recover fresh copy/discard pending | O35 → relevant item/list |
| Server/check-in help | Lease/update/server issue | Open correction/access help | S4 or access state in file 10 |

*States: synced; offline pending; syncing; conflict; rejected mutation; archive; lease expired; clock lock; update required (D35).*

### S80 · Routines
**Purpose:** list and edit scheduled agent routines while linking their outputs to Activity.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Settings/origin | Return | S27/origin |
| Schedule row | Kind, cadence, enabled, next run | Open | O37 |
| Add routine | Supported kind and cron/settings | Save | O37 → S80 |
| Edit/toggle | Actual patch fields | Save | S80 |
| Delete | Consequence | Confirm | O37 → S80 |
| Run/job history | Job status/output reference | Open | N09/S30 |

*States: loading; empty; disabled; invalid cron; offline; job failed (D35).*

### S81 · Night work
**Purpose:** configure bounded unattended work and review its cycles/reports without granting blanket authority.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back | Settings/routines | Return | S27/S80 |
| Config | Enabled window, limits and actual policy fields | Edit/save | O37 → S81 |
| Queue task | Goal and boundaries | Review/queue | O37 → S81 |
| Run now | Current config/consequence | Start | S81 |
| Cycle/report row | Work, approvals, failures, questions | Open detail | N09/S30 |

*States: disabled; ready; queued; running; completed; partial; needs morning input; failed; offline.*

### S92 · Platform-admin overview
**Purpose:** separate cross-account platform operations from personal/workspace administration.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / Admin identity | Admin account and environment | Return | S27 |
| Stats | Actual platform totals/status fields | Refresh | S92 |
| Users | Search/filter fields supported by route | Open user | S93 |
| Devices | Device/account/version summary | Open device | S94 |
| Settings/version policy | Current values | Edit/review save | O38 → S92 |
| Audit | Admin events | Inspect | S92 audit state |
| Releases | Release metadata | View; desktop operations link for asset/signing work | S95 external |

*States: loading; no admin; offline unavailable; partial service failure; role revoked (D31, D36).*

### S93 · Platform-admin user detail
**Purpose:** inspect allowed account metadata and perform explicit suspend/session actions on one exact user.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / target | Exact user ID/status | Return | S92 |
| Account metadata | Allowed profile/status timestamps | Inspect | S93 |
| Device row | This user's installation summary | Open | S94 |
| Suspend | Reason/consequence | Review/confirm | O38 → S93 |
| Unsuspend | Current suspension | Review/confirm | O38 → S93 |
| Sign out all | Sessions/devices consequence | Review/confirm | O38 → S93 |

*States: loading; active; suspended; target removed; admin role revoked; action conflict (D36, D37).*

### S94 · Platform-admin phone detail
**Purpose:** inspect one exact installation and revoke its sessions through an auditable admin action.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Back / target | Device ID/account/state/version/last check-in | Return | S92/S93 |
| User | Owning account | Open | S93 |
| Refresh | Current state | Reload | S94 |
| Sign out device | Specific installation/session consequence | Review/confirm | O38 → S94 |

*States: loading; active; signed out; missing; admin role revoked (D36, D37).*

### S95 · Desktop admin operations (external owned surface)
**Purpose:** handle release assets, manifests and high-risk update operations on a controlled desktop surface.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Release list | Version/platform/channel/status/assets | Open | S95 |
| Upload asset | File/hash/size | Review/upload | S95 |
| Publish/change release | Exact policy and audience | Confirm | S95 |
| Audit | Outcome/actor/time | Inspect | S95 |

*States: loading; upload progress; hash mismatch; draft; published; revoked/disabled; unknown outcome (D07, D36).*


## 4c. Shop, learn, money, plan, make, tools, code studio

### S23 · Shop Root
**Purpose:** overview of store performance, quick entry to POS counter, and operational alerts.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Shop Header | Store name, active shift status | Tap settings | N32 |
| Quick Sale Button | Large primary action: "New Sale" | Open counter | S24 |
| Today KPI Cards | Revenue, margin %, sales count, low stock count | Tap card | S90 |
| Held Carts Alert | "N held carts waiting" (if >0) | Resume cart | S88 |
| Operational Row | Stock, Debtors, Catalogue Orders, Tools | Tap item | S25, S26, S89, S84 |
| Recent Sales List | Last 5 completed sales (receipt #, total, time) | Tap row | N31 |
| Ask Bar | + (O-SCAN), field, mic | Tap / type | O-SCAN / O-FIND / S99 |

*States: loading -> skeleton; shift closed -> prompt to open shift (O46); offline -> G05 banner.*

### S24 · Sale (POS Counter)
**Purpose:** counter checkout register for ringing up sales, scanning barcodes, applying discounts, and accepting multi-tender payments.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Register Header | Register name, shift #, Hold Cart, ⋮ menu | Tap ⋮ | O-TOOLACTIONS |
| Barcode Scanner Bar | Camera icon + manual text/barcode input | Scan or enter | O-SCAN |
| Line Items Table | Item name, variant, qty (+/-), unit price, subtotal | Tap item | O-NEXT |
| Customer Chip | "Walk-in Customer" or assigned debtor | Select customer | O45 |
| Discount / Coupon | Promo code field / Auto-promo chip | Apply coupon | S24 |
| Order Summary | Subtotal, Tax (bps), Total Due | — | — |
| Tender Payment Bar | Cash, Card, Debtor Credit, Mobile Transfer, Split | Tap tender | O42 |

*States: empty cart -> prompt to scan or search; item out of stock -> D60 out of stock warning; offline -> G06 if credit check needed.*

### S25 · Stock (Inventory)
**Purpose:** browse and filter product inventory, monitor stock levels, and log physical stock movements.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Search & Filter | Search input + Category chips + Status (All/Low/Out) | Filter list | S25 |
| Stock Action Bar | "+ Add Product", "Stock In", "Scan Barcode" | Tap action | N30 / O43 / O-SCAN |
| Inventory Table | Product name, SKU, retail price, stock level, status badge | Tap row | N30 |
| Movement Log Tab | Recent stock in, sales, adjustments, waste audit rows | Tap tab | S25 |

*States: loading -> skeleton; empty -> prompt to add products or import CSV (O40); offline -> cached lease.*

### S26 · Debtors (Customer Accounts & Credit)
**Purpose:** track customer store credit balances, view overdue debts, record repayments, and draft collection reminders.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Outstanding Header | Total credit owed to store, total overdue count | Tap stats | S90 |
| Debtors Filter | All / Overdue (>30d) / Credit Limit Exceeded | Filter list | S26 |
| Debtor Row | Customer name, phone, balance owed, days overdue | Tap row | O45 |
| Record Payment | "+ Repayment" action on debtor row | Tap pay | O45 |
| Remind Button | "Draft Reminder" button on overdue row | Draft message | S71 |
| Add Customer | "+ Add Customer" | Open sheet | O45 |

*States: empty -> "No outstanding debtor accounts"; credit limit breach -> D61.*

### S84 · Shop Tools Hub
**Purpose:** central launcher for specialized shop management utilities: stocktaking, batches, purchase orders, labels, and returns.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Operations Grid | Batches & Expiry (S85), Stocktake (S86), Returns (S87), Held Carts (S88) | Tap card | that screen |
| Commercial Grid | Suppliers & POs (N33), Catalogue Orders (S89), Price Labels (O41), Promotions (N32) | Tap card | that screen |
| Shop Expenses | "Log Shop Expense" (rent, utility, cleaner) | Open expense | O47 |
| Register Controls | Open/Close Shift, Count Cash, Z-Report | Open sheet | O46 |

*States: standard tool hub grid.*

### S85 · Batches (Lot Expiry FEFO)
**Purpose:** track inventory production batches, monitor expiration dates, and enforce First-Expired-First-Out sales order.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Expiry Horizon Bar | Expired (critical alert), <30 Days (urgent warning), <90 Days (approaching expiry), Safe | Tap filter | S85 |
| Stock-In Batch Action | "+ Stock In Lot/Batch" | Open sheet | O43 |
| Batch Table | Product name, Lot #, Expiry date, Qty remaining, Days left chip | Tap row | N30 |
| Clearance Action | "Create Markdown Promotion" for near-expiry batch | Create promo | N32 |

*States: empty -> "No tracked lot batches"; expired batches present -> D62 alert banner.*

### S86 · Stocktake (Cycle Count)
**Purpose:** perform physical inventory cycle counts, compare physical counts against system stock, and record audit variances.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Active Count Header | Stocktake reference #, Date, Products counted counter | — | — |
| Scan / Count Row | Barcode scanner + Product row with expected qty and counted input | Tap / scan | S86 |
| Variance Table | Item, System Qty, Counted Qty, Variance (+/-), Value impact | — | — |
| Post Adjustments | Primary action: "Post Stock Adjustments" | Confirm post | O-CONFIRM |
| Stocktake History | Past stocktake reports list with net shrinkage loss | Tap past row | S86 |

*States: active counting; unposted changes -> D03; variance confirmed -> O-CONFIRM before posting.*

### S87 · Return / Refund (Returns, Exchanges, Voids)
**Purpose:** process customer returns, issue cash or credit refunds, log defective waste, or void errant sales transactions.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Receipt Lookup Bar | Scan receipt barcode or enter Sale # | Search sale | S87 |
| Sale Items Selector | Items from sale with checkboxes and return qty selector | Select items | S87 |
| Restock Decision | Toggle: "Restock to inventory" vs "Mark as damaged/waste" | Toggle | S87 |
| Refund Method | Cash refund, Store credit note, Item exchange | Select tender | S87 |
| Complete Refund | Primary action: "Process Refund" (requires confirmation) | Submit | O-CONFIRM |
| Void Entire Sale | Secondary button: "Void Entire Transaction" | Confirm void | O-CONFIRM |
| Returns Log | List of historical refunds, exchanges, and voids | Tap row | N31 |

*States: sale not found -> G08; refund consequential -> D20 / O-CONFIRM; offline -> G06.*

### S88 · Held Carts & Layaways
**Purpose:** manage suspended customer carts and layaway deposits awaiting final pickup or payment.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Held Carts List | Cart ID, Customer name, Item count, Deposit paid, Total, Held time | Tap row | S88 |
| Resume Button | "Resume in POS Counter" | Load into counter | S24 |
| Cancel / Discard | "Cancel Held Cart" | Discard cart | O-CONFIRM |
| Send Quote | "Send Cart Quote" | Draft message | S71 |

*States: empty -> "No held carts"; resuming expired cart -> D63.*

### S89 · Catalogue / Orders (Inbound Customer Orders)
**Purpose:** receive and fulfill customer orders placed through public web catalogues or social listings.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Status Filter | Pending Fulfillment / Fulfilled / Cancelled | Filter orders | S89 |
| Order Card | Order #, Customer name & phone, Delivery note, Items summary, Total | Tap card | S89 |
| Fulfill to Sale | Primary button: "Fulfill to Sale" | Open counter | S24 |
| Cancel Order | Secondary button: "Decline / Cancel Order" | Confirm cancel | O-CONFIRM |
| Message Customer | WhatsApp / SMS icon | Open composer | S71 |

*States: empty -> "No pending customer orders"; stock shortage on fulfillment -> D60.*

### S90 · Reports (Shop Performance & Valuation)
**Purpose:** financial intelligence dashboard analyzing store sales, profit margins, top products, dead stock, and inventory valuation.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Date Preset Bar | Today / Yesterday / Last 7 Days / Month / Year / Custom | Select period | S90 |
| Executive Cards | Gross Revenue, COGS, Gross Profit, Margin %, Net Profit | Tap card | S90 |
| Inventory Valuation | Total stock valuation at cost vs retail potential | Tap valuation | S25 |
| Top Selling Products | Top 5 products by revenue and units sold | Tap product | N30 |
| Export Actions | "Export Sales CSV", "Export Catalog CSV" | Download file | N10 |

*States: loading -> skeleton; no sales in period -> empty chart state.*

### N30 · Product Detail and Editor
**Purpose:** inspect and edit product catalog metadata, pricing tiers, barcode, supplier links, and promotional drafts.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Header & Actions | Product name, SKU, Status badge, Save, ⋮ menu | Tap Save / ⋮ | S25 / O-TOOLACTIONS |
| Barcode & Category | Barcode field (scan button), Category selector, Unit (pcs/kg) | Tap scan / select | O-SCAN |
| Pricing Tier Matrix | Cost Price, Retail Price, Margin % calculation, Wholesale Tier | Edit prices | N30 |
| Stock & Threshold | Current Stock Level, Low-Stock Alert Threshold | Edit threshold | N30 |
| Promotional Draft | "Draft Social Media Promo Card" | Generate promo | S41 |
| Print Label | "Print Price & Barcode Label" | Open label sheet | O41 |

*States: changes unsaved -> D03; price change requires audit reason -> D64; delete product -> D06 / approval.*

### N31 · Sale History / Detail and Receipt
**Purpose:** view completed sale line items, payments, customer attribution, thermal receipt preview, and return actions.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Receipt Header | Sale #1042, Date/time, Cashier name, Paid status badge | — | — |
| Items Breakdown | Item name, qty, unit price, discounts, line total | Tap item | N30 |
| Payment Summary | Subtotal, Tax (bps), Grand Total, Tender methods used | — | — |
| Print Receipt | Primary action: "Print Thermal Receipt" | Send to printer | O-TOOLACTIONS |
| Share Receipt | "Share Receipt via WhatsApp / SMS" | Open composer | S71 |
| Return / Refund | "Return Items / Refund" button | Process return | S87 |

*States: loading -> skeleton; voided sale -> "VOIDED" watermark banner.*

### N32 · Shop Configuration and Commercial Controls
**Purpose:** configure store profile, tax rates, register shifts, price promotions, shelf labels, and bulk catalog CSV import.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Store Profile | Shop Name, Currency code, Tax rate (basis points), Save | Edit & save | N32 |
| Register Shifts Tab | Open/Close active shift, set opening cash float, Z-report | Open shift drawer | O46 |
| Promotions Manager | Active promotional discounts (pct_off, amount_off, bogo) | Add/toggle promo | N32 |
| Shelf Labels Queue | Select category or price changes -> generate printable labels | Generate labels | O41 |
| CSV Catalog Import | "Import Products CSV", "Export Catalog CSV" | Select file | N10 |

*States: unsaved profile changes -> D03; shift discrepancy -> D65.*

### N33 · Suppliers and Purchase Orders
**Purpose:** manage wholesale suppliers, track purchase orders, preview auto-reorder plans, and ingest supplier invoices.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Reorder Plan Banner | "Auto-Reorder Plan: N low-stock items across M suppliers" | Preview plan | N33 |
| Create PO Action | "+ Draft Purchase Order" | Open PO editor | O44 |
| Purchase Orders List | PO #, Supplier name, Items count, Total value, Status (Draft/Submitted/Received) | Tap PO row | O44 |
| Receive Goods | "Receive Stock" button on submitted PO | Open receiver | O43 |
| OCR Invoice Ingest | "Scan Supplier Receipt / Invoice" | Open scanner | O-SCAN |
| Suppliers Directory | Supplier name, contact phone, email, lead time days | Tap supplier | O44 |

*States: empty suppliers -> prompt to add first supplier; submit PO -> O-CONFIRM (approval required).*

### S32 · Money Root
**Purpose:** personal and commercial financial dashboard for tracking expenses, category budgets, recurring subscriptions, and cash flow reports.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Monthly Summary Card | Total Income, Total Expenses, Net Savings, Savings Rate % | Tap card | S32 |
| Log Expense Button | Large primary button: "+ Log Expense" | Open expense sheet | S33 |
| Category Budgets Row | Category progress bars (Groceries, Rent, Fuel, Total) | Tap budget | O48 |
| Upcoming Bills Row | Subscriptions due in next 7 days with due date chips | Tap bill | O49 |
| Recent Transactions | List of last 10 expenses/income with category icons | Tap transaction | S33 |
| CSV Bank Import | "Import Bank Statement CSV" link | Select file | N10 |
| Calculators Shortcut | "Financial Calculators & Decisions" | Open calculators | S65 |

*States: loading -> skeleton; no expenses -> prompt to log first expense or import CSV; over budget -> D66 alert banner.*

### S33 · Expense Sheet
**Purpose:** record or edit an expense or income transaction, attach receipt scans, assign categories, and track tax deductions.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Sheet Header | "Log Transaction", Type Toggle (Expense vs Income), Save | Toggle / Save | S32 |
| Amount Field | Large currency input (e.g. $45.00) | Type amount | S33 |
| Merchant / Payee | Merchant name input with auto-complete suggestions | Type / pick | S33 |
| Category Picker | Groceries, Transport, Utilities, Dining, Health, Business | Select category | S33 |
| Date & Payment | Transaction date picker + Payment method (Card/Cash/Bank) | Edit date/method | S33 |
| Receipt Attachment | Camera icon + Attached receipt image preview | Scan receipt | O-SCAN |
| Split with Others | "Split this bill with friends / roommates" | Open splitter | S65 |
| Delete Transaction | "Delete Transaction" (when editing existing row) | Confirm delete | O-CONFIRM |

*States: invalid amount -> inline error; unsaved changes -> D03.*

### S65 · Calculators (Commercial, Personal, Decision Matrices)
**Purpose:** operational calculation utilities for quotations, shift pay, split expenses, loan schedules, break-even, and decision comparisons.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Commercial Calculators | Quotation & Tax (calc_quotation), Shift Pay (calc_shift_pay) | Select calculator | S65 |
| Expense Splitter | Split Shared Bill (calc_split_expense) | Select calculator | S65 |
| Decision Models | Break-Even Analysis (money_break_even), Loan Repayment (money_loan_schedule) | Select calculator | S65 |
| Investment & Property | Rent vs Buy Property Comparison (money_rent_vs_buy), Savings Target (money_savings_goal) | Select calculator | S65 |
| Decision Matrix | Multi-Criteria Comparison (decide_compare), Pros & Cons (decide_pros_cons) | Select calculator | S65 |
| Save to Documents | "Save Calculation Scenario to Documents" | Save document | N10 |

*States: interactive parameter sliders and numeric inputs; recalculates live.*

### S66 · Calculator Result (Frame of S65)
**Purpose:** inspection view and export canvas for detailed calculation schedules, amortization tables, and settlement matrices generated on S65.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Result Header | Calculation title, primary metric (e.g. "Total Interest: $2,100"), Date | — | — |
| Detailed Schedule Table | Multi-row amortization schedule, quotation line items, or debt settlement matrix | Scroll rows | S66 |
| Export to Excel | Primary button: "Export to Excel Spreadsheet" | Download file | N10 |
| Save to Documents | "Save Formatted PDF Document" | Export file | N10 |
| Share Breakdown | "Share Settlement with Group" | Open composer | S71 |
| Re-calculate | "Adjust Parameters" | Return to calculator | S65 |

*States: calculation complete; large table scrollable.*

### S34 · Decks (Study Flashcard Decks)
**Purpose:** knowledge flashcard deck organizer tracking cards, review schedules, and subject exam dates.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Decks Overview | Total cards, Cards due today, Active study streak | — | — |
| Quick Review Button | Primary action: "Review N Cards Due" | Start review session | S35 |
| Create Deck Action | "+ Create Study Deck" | Open deck modal | O50 |
| Decks Grid | Deck card (Title, Subject, Total cards, Due count, Exam badge) | Tap deck | N26 |
| Import Notes | "Generate Deck from Notes / Document" | Open file picker | N10 |

*States: loading -> skeleton; no decks -> prompt to create first deck or import notes; all caught up -> "Zero cards due today".*

### S35 · Review (SM-2 Spaced Repetition)
**Purpose:** distraction-free flashcard review session powered by the SM-2 algorithm, grading recall difficulty and scheduling due intervals.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Session Header | Deck title, Card N of M progress bar, Close button | Tap close | S34 |
| Flashcard Canvas | Front text / prompt (tap card to flip and reveal back answer) | Tap card | S35 |
| Audio Pronunciation | Speaker icon (for language vocabulary cards) | Play audio | S35 |
| SM-2 Rating Bar | 6 buttons: 0 (Blackout), 1 (Wrong), 2 (Hard), 3 (Good), 4 (Easy), 5 (Perfect) | Select rating | S35 |
| Projected Interval | Interval badges above buttons (e.g. "1d", "3d", "14d", "2m") | — | — |
| Session Summary | Final completion screen with accuracy % and cards mastered | Tap finish | S34 |

*States: active card front; active card back (ratings visible); session complete -> celebration card.*

### S36 · Exam Plan (Revision Timeline)
**Purpose:** backward-scheduled exam revision timetable mapping curriculum topics across available calendar days before an exam.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Exam Target Header | Exam Subject, Target Date, Days Remaining countdown | Tap edit | S36 |
| Revision Schedule | Daily timetable calendar with planned topics and review slots | Tap day | S42 |
| Weak Topics Priority | Highlighted topics identified as weak from past quizzes | Tap topic | N26 |
| Create Plan Button | "+ Generate Spaced Revision Plan" | Open wizard | O52 |
| Sync to Calendar | "Add Revision Slots to Calendar" | Sync calendar | S42 |

*States: loading -> skeleton; no exam set -> prompt to enter exam date; clash detected -> D67 conflict sheet.*

### S36B · Learning Goal (Goal, Tasks, Resources & Re-Plan)
**Purpose:** comprehensive personal learning goal manager breaking down courses and syllabi into day-by-day task plans, linking learning resources (books, notes, PDFs, YouTube captions), tracking completion pace, and providing 1-tap re-planning when sessions are missed.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Goal Hero & Days Left | Goal title ("Pass ICAN Skills exam"), Target deadline, Days remaining pill, Pace badge (On track / Behind) | Tap edit | S36B |
| Progress Bar & Stats | % Complete, Total milestones, Completed count, Overdue count | Tap stats | S36B |
| Today's Study Tasks | Day N milestone title, Description, Checkbox to complete task | Tap checkbox | N04 |
| Study Resources & YouTube Row | Carousel of books, document IDs, websites, YouTube videos with caption badge | Tap resource | N25 |
| YouTube Transcript Inspector | Timestamped caption snippets, video duration, "Summarize" chip, "Create Flashcards" chip | Tap chip | S16 |
| Add Resource Button | "+ Add Book, Document, Website or YouTube Link" | Open sheet | O-NEXT |
| Milestone Timeline | Day-by-day schedule accordion, linked resources, associated task status | Tap milestone | N04 |
| Re-plan Schedule Button | Primary action: "Re-plan Missed Tasks" (re-spaces unfinished work across remaining days) | Tap replan | S36B |
| Ask STEER About Goal | "Ask STEER: Quiz me on today's topic" or "Explain Chapter concepts" | Open chat | S16 |

*States: loading -> skeleton; no goals -> "+ Set your first learning goal"; falling behind -> warning banner with 1-tap "Re-plan now" CTA; completed -> congratulations card.*

### S37 · Teacher Live Quiz (Classroom Host Console)
**Purpose:** classroom engagement console broadcasting live interactive quizzes, advancing questions, and displaying real-time leaderboards.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Room Header | 6-Character Join PIN (e.g. #A7X9K2), Joined students count | Tap code | S38 |
| Active Question Card | Question text, answer options, countdown timer, live response counter | — | — |
| Host Controls | "Reveal Answers", "Next Question", "End Quiz Session" | Tap control | S37 |
| Response Histogram | Real-time distribution of student choices across options | — | — |
| Class Heat Map | Weak-topic heat map (% of class missing specific questions) | Tap review | N28 |
| Final Leaderboard | Top student scores, average class accuracy %, Export results | Export | S83 |

*States: waiting for students to join; question active; answers revealed; session terminated.*

### S38 · Join Code (6-Character PIN & QR Entry)
**Purpose:** student entry screen to input a 6-character classroom PIN or scan a QR code to join a live quiz or shared study circle.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Join PIN Field | 6 large character input boxes (auto-advancing) | Type PIN | N27 |
| QR Camera Scanner | "Scan Teacher's QR Code" | Open camera | O-SCAN |
| Nickname Field | Student display name (defaults to account first name) | Edit name | S38 |
| Join Action | Primary button: "Join Classroom" | Submit join | N27 |

*States: invalid code -> "Classroom code not found" (G08); room closed -> D68; room joined -> N27.*

### S39 · Share / QR (Educational Package Distribution)
**Purpose:** generate and display shareable join codes, web links, and printable QR codes for educational decks, notes, and worksheets.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Share Code Display | Large 6-character code (e.g. #B4Y8M1) with Copy button | Tap copy | S39 |
| QR Code Graphic | High-contrast QR payload graphic formatted for projection | Tap expand | S39 |
| Direct Web Link | Public web URL (/s/{code}) with native Share button | Tap share | O-SHARE |
| Send Nearby | "Broadcast to Nearby Phones" (local Wi-Fi) | Broadcast | S39 |
| Permissions Rule | Open to all / Code required / Teacher approval required | Edit rule | S39 |

*States: share active; link copied toast.*

### S83 · Gradebook (Teacher Evaluation & Grade Release)
**Purpose:** master evaluation register tracking student attendance, assignment scores, rubric feedback, and controlled two-step grade release.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Class Selector | Course / Class dropdown (e.g. "Grade 10 Chemistry") | Switch class | S83 |
| Roster Table | Student name, Attendance status, Assignment scores, Average grade | Tap cell | O54 |
| Falling Behind Alert | "3 students falling behind threshold (<60%)" badge | Filter alert | S83 |
| Release Grades | Primary button: "Release Marked Grades to Students" | Confirm release | O-CONFIRM |
| Draft Parent Message | "Draft Progress Update to Parents" button | Open composer | S71 |
| Export Spreadsheet | "Export Gradebook to Excel" | Export file | N10 |

*States: grades not yet released -> "Draft" label with an outline badge; release requires confirmation -> D20 / O-CONFIRM.*

### N25 · Learning Materials & Shared Resources
**Purpose:** curriculum resource library aggregating flashcard decks, quizzes, worksheets, lecture notes, and textbook summaries.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Resource Filter | All / Decks / Quizzes / Worksheets / Lesson Plans | Filter grid | N25 |
| Resource Card | Title, Subject, Author, Items count, Created date | Tap card | N26 |
| Quick Actions | Practice, Share, Export PDF, Make Quiz | Tap action | S35 / S39 / N10 |
| Create Resource | "+ Create New Material" (select type) | Open creator | N26 |

*States: empty -> prompt to create or import first learning material.*

### N26 · Learning Material Detail / Editor
**Purpose:** structured editor for modifying flashcard items, quiz questions, lesson plan activities, or worksheet content.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Title & Subject | Material title, Subject tag, Grade level, Save button | Edit & save | N26 |
| Items Editor List | Questions / Cards list (reorder handles, edit, delete, add item) | Edit item | O50 / O51 |
| Preview Mode | Toggle "Preview as Student" | Test preview | N27 |
| Standard Actions | Save, Share (S39), Send nearby, Export PDF, Ask STEER | Tap action | O-TOOLACTIONS |
| Related Tools Link | "Make Quiz from this Deck" / "Make Worksheet from this Quiz" | Cross-generate | N26 |

*States: unsaved changes -> D03; delete item -> D06.*

### N27 · Take a Quiz / Answer Classroom Question
**Purpose:** student assessment interface for completing quizzes with multiple choice, matching, short answer, and timer countdown.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Quiz Header | Quiz title, Progress (Question N of M), Remaining timer clock | — | — |
| Question Canvas | Question prompt text, accompanying diagram or passage | — | — |
| Answer Options | Radio buttons (MCQ), Matching columns, or Short answer text box | Select answer | N27 |
| Navigation Bar | "Previous", "Flag for Review", "Next Question" | Navigate | N27 |
| Submit Assessment | Primary button on final question: "Submit Answers" | Confirm submit | O-CONFIRM |

*States: time expired -> auto-submits answers (D69); leaving early -> D03 confirm quit.*

### N28 · Quiz Results and Review
**Purpose:** review scored assessment results, examine correct answers and explanations, and generate targeted revision decks.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Score Card | Overall Score (e.g. 85%), Grade, Mastery level badge | — | — |
| Question Review List | Questions with student answer vs correct answer and explanation | Tap question | N28 |
| Weak Topics Detected | List of missed syllabus topics with "Create Study Deck" button | Create deck | S34 |
| Retake Quiz | "Practice Again" (if permitted by teacher) | Retake test | N27 |
| Send to Gradebook | "Record Grade in Gradebook" (teacher view only) | Save grade | S83 |

*States: released results only; unreleased results -> "Answers hidden by teacher".*

### N29 · Assignment / Worksheet Preview & Output
**Purpose:** review differentiated worksheets (Foundation, Core, Extension) and structured assignment briefs before printing or sharing.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Preview Canvas | Formatted printable worksheet document with student header | Scroll preview | N29 |
| Differentiation Tabs | Foundation Tier / Core Tier / Extension Tier tabs | Switch tier | N29 |
| Answer Key Toggle | Toggle "Include Detachable Answer Key" | Toggle | N29 |
| Export PDF | Primary action: "Download Printable PDF" | Export file | N10 |
| Share with Class | "Distribute to Students via Join Code / Nearby" | Open share | S39 |

*States: rendering preview; export complete -> toast with link to N11.*

### S68 · Student Helpers (Coaching, Socratic Tutor, STEM Solver)
**Purpose:** educational AI assistant providing Socratic homework coaching, step-by-step STEM problem solving, and textbook tutoring.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Helper Grid | Homework Coach, Essay Coach, STEM Solver, Textbook Tutor, Language | Tap helper | S68 |
| Academic Level | Level Selector (Primary, Middle, High School, University) | Select level | S68 |
| Parent Mode Toggle | "Parent Coaching View" (adds guidance notes for parents) | Toggle | S68 |
| Problem Input Bar | Text problem input + Camera scan for textbook equations | Enter problem | O-SCAN |
| Step-by-Step Canvas | Socratic guided steps (prompts student to think through each stage) | Tap hint | S68 |
| Make Flashcards | "Save Key Formulas to Study Deck" | Create cards | S34 |

*States: Socratic guidance mode; no direct answers given for homework.*

### S69 · Teacher Helpers (Lesson Plans, Rubrics, Worksheets, Assignments)
**Purpose:** instructional design toolkit for teachers to create timed lesson plans, rubrics, differentiated worksheets, and draft report cards.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Instructional Toolkit | Lesson Planner, Differentiated Worksheets, Rubric Builder, Assignment Back-Planner | Tap tool | N26 / N29 |
| Period Duration | Lesson Duration Selector (45m, 60m, 90m period) | Select time | S69 |
| Objective Input | Subject, Grade, Curriculum Learning Objectives | Enter prompt | S69 |
| Generate Plan | Primary button: "Generate Lesson Plan & Timed Activities" | Generate | N26 |
| Rubric Matrix | Evaluation criteria scoring levels (1-4) | Edit rubric | O54 |
| Export Word/PDF | "Export Lesson Plan Document" | Export file | N10 |

*States: plan generating; review plan before exporting.*

### S42 · Calendar
**Purpose:** multi-view schedule showing events, timetabled lesson slots, leave-by travel routes, and free time blocks.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| View Toggle | Day / Week / Month view toggle | Switch view | S42 |
| Add Event Action | "+ New Event" | Open event sheet | S15 |
| Time Grid Canvas | Hourly schedule blocks showing events, study slots, and travel times | Tap event | S15 |
| Leave-By Alert | "Leave by 14:15 for Meeting (25m drive via Route 1)" badge | Open route | S45 |
| Free Time Finder | "Find Next 2-Hour Focus Slot" | Find slot | S42 |

*States: loading -> skeleton; schedule conflict detected -> clash alert badge.*

### S15 · Event Detail / Editor
**Purpose:** view, create, or modify a calendar event, attendees, location, reminder alarms, and travel directions.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Title & Dates | Event Title, Start date/time, End date/time, All-day toggle | Edit fields | S15 |
| Location & Route | Location address + "Check Travel Route & Traffic" | Calculate travel | S15 |
| Attendees | Contacts linked to event with invitation status | Add attendee | S46 |
| Reminder Alarm | Notification alarm (10m before, 1h before, custom watcher) | Set watcher | S15 |
| Save / Delete | "Save Event" primary button · "Delete Event" link | Save / Delete | S42 |

*States: unsaved changes -> D03; event conflict -> prompt to allow conflict or reschedule.*

### S44 · Habits (Tracker, Streaks, Check-in)
**Purpose:** daily habit tracking with streak counters, completion calendars, and daily check-in reminders.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Habit Cards List | Habit name, target frequency (daily), streak days count with label | Tap habit | O56 |
| Check-in Button | Quick "Check In Today" button on each habit card | Log check-in | S44 |
| Add Habit Action | "+ Create Habit" | Open habit creator | O56 |
| Streak Calendar | Month calendar heat map of completed check-in days | — | — |

*States: all habits completed today -> congratulations badge.*

### S45 · Trips (Travel Itinerary, Packing, Leave-by Routes)
**Purpose:** travel planning engine organizing day-by-day itineraries, AI packing lists, and departure leave-by alarms.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Active Trip Card | Destination, Departure date, Countdown days badge | Tap trip | S45 |
| Packing List Tab | Categorized checklist (Clothes, Toiletries, Electronics, Docs) | Tick item | S45 |
| Generate Packing | "Generate AI Packing List for Destination Weather" | Generate list | S45 |
| Day Itinerary | Scheduled daily activities and travel connections | Add activity | S45 |

*States: empty -> prompt to plan first trip.*

### S47 · Opportunities
**Purpose:** discover, monitor, and track matching business tenders, research grants, freelance gigs, and job postings.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Opportunity Filters | Status filter tabs: New / Saved / Applied / Dismissed / All | Filter list | S47 |
| Check Now Action | "Check Opportunity Watches Now" button | Run check | S47 |
| Manage Watches | "Opportunity Watches" header + "+ Add RSS/Web Watch" | Open watcher | N06 |
| Opportunity Card | Title, Organization, Source link, Match score, Deadline, Status chip | Tap card | S47 |
| Mark Saved / Applied | "Save", "Mark as Applied", "Dismiss" action chips | Update status | S47 |
| Open Original Link | External link icon (tender portal or job board) | Open URL | External |
| Draft Proposal | "Draft Proposal / Cover Letter via STEER" | Open composer | S71 |

*States: loading -> skeleton; empty -> "No matching opportunities found; add an RSS feed or keyword watch"; watch checking -> progress spinner.*

### N04 · Tasks and Lists
**Purpose:** personal task list management with view filters (Today, Upcoming, Done), priority flags, and offline sync.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Filter Tabs | Today / Upcoming / No Date / Completed | Switch filter | N04 |
| Quick Add Bar | Quick task title input + Due time picker | Add task | O-TASK → N04 |
| Task Item Row | Checkbox, Title, Due time badge, Priority flag, "From STEER" tag | Tap checkbox | N04 |
| Task Detail Tap | Tap task text | Open detail | N05 |

*States: empty filter -> "No tasks due today"; agent-created rows show source=agent; pending-sync glyph and conflicts route to N16; offline edits sync via POST /v1/sync/push.*

### N05 · Task / List Item Detail
**Purpose:** inspect and edit task notes, due date-time, priority level, subtasks, and reminder watchers.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Task Title | Full task title input | Edit title | N05 |
| Notes Field | Extended markdown notes, reference links | Edit notes | N05 |
| Due Date & Time | Date picker + Time picker | Set due | N05 |
| Priority Level | Low / Medium / High / Urgent selector | Select priority | N05 |
| Add Reminder | "Set Reminder Alarm" | Add watcher | N05 |
| Mark Complete | Primary action: "Mark Task as Done" | Complete | N04 |
| Delete Task | "Delete Task" link | Delete task | N04 |

*States: unsaved changes -> auto-saves on leave.*

### N06 · Reminders and Watches
**Purpose:** notification watch-list monitoring condition triggers, scheduled recurring reminders, and opportunity watches.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Active Watches List | Watch title, Trigger condition (time/event/stock), Next check time | Tap watch | N06 |
| Resolve Action | "Mark Done / Resolve" | Resolve watch | N06 |
| Snooze Action | "Snooze 1 Hour / Tomorrow Morning" | Snooze | N06 |
| Create Reminder | "+ Create Reminder" | Open sheet | N06 |

*States: empty -> "No active watches or alarms".*

### N10 · Document and File Library
**Purpose:** unified library managing stored documents, uploaded PDFs, scanned OCR transcripts, and web downloads.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Search & Filter | Search input + Type filters (PDF, Notes, Invoices, Worksheets, Web) | Filter library | N10 |
| Upload File Action | "+ Upload File / Import Document" | Open picker | N10 |
| Document Card | File icon, Title, Size, Date, Licence attribution badge | Tap file | N11 |
| Quick Actions Menu | Preview, Share (O-SHARE), Send Nearby, Delete (D06) | Tap action | O-TOOLACTIONS |

*States: loading -> skeleton; empty -> prompt to upload or create first document.*

### N11 · Document / File Detail and Preview
**Purpose:** document preview canvas with text extraction, AI summarization, study deck generation, and export options.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Header & Metadata | Title, File type, File size, Licence attribution note | Edit title | O58 |
| Document Canvas | Formatted preview canvas (PDF viewer, text renderer, spreadsheet grid) | Scroll / view | N11 |
| AI Summarize | "Summarize Key Takeaways" button | Generate summary | S16 |
| Make Study Deck | "Convert into Flashcards / Quiz" button | Generate cards | S34 |
| Share & Export | Share link, Send Nearby, Export Word/PDF | Open share | O-SHARE |
| Delete Document | "Delete File from Library" | Confirm delete | O-CONFIRM |

*States: loading file -> progress bar; unsupported format -> "Open in External App" (*phone*).*

### S74 · Files & Spreadsheets
**Purpose:** file utility for converting web tables to spreadsheets, generating document exports, and managing downloaded files.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Convert Table | "Convert Web Table to Excel Spreadsheet" | Open converter | O59 |
| Document Export | Export template document to Word / PDF | Open exporter | N10 |
| Storage Usage | Total storage used / available quota | — | — |

*States: processing conversion -> spinner.*

### S40 · Templates and Invoices
**Purpose:** business invoice generator and document template manager managing business profiles, line items, and payment details.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Business Profile | Company name, Logo, Tax ID, Bank payment details, Save | Edit profile | S40 |
| New Invoice Action | "+ Create Professional Invoice" | Open invoice form | S40 |
| Invoices Ledger | Invoice #, Client name, Issue date, Due date, Amount, Status (Paid/Pending) | Tap invoice | S40 |
| Send Invoice | "Send Invoice to Client via Email / WhatsApp" | Open composer | S71 |
| Export PDF | "Download Printable PDF Invoice" | Export file | N10 |

*States: profile missing -> prompt to set up business profile first.*

### S41 · Content Studio
**Purpose:** social content planner for drafting posts, generating caption variations in brand voice, and scheduling publications.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Brand Voice Card | Current writing voice preset (Professional, Friendly, Bold) | Edit voice | S41 |
| Content Calendar | Calendar grid showing Idea, Draft, Scheduled, and Published posts | Tap post | S41 |
| Repurpose Content | "Repurpose Article into 5 Social Posts" | Run agent | S16 |
| Publish Post | "Publish to Connected Channel" (requires confirmation) | Submit post | O-CONFIRM |

*States: draft editing; publication requires confirm -> O-CONFIRM.*

### S70 · Content Helpers
**Purpose:** creator AI assistance toolkit for generating headlines, captions, hashtags, and repurposing long-form content.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Toolkit Selector | Headline Generator, Caption Writer, Hashtag Builder, Thread Repurposer | Switch tool | S70 |
| Input Material | Text prompt, article link, or product selector from Shop catalog | Enter / select | S70 |
| Brand Voice Chip | Active writing voice (e.g. "Direct, friendly, concise") | Change voice | S41 |
| Generate Draft | Primary action: "Generate Content Variations" | Run generator | S70 |
| Variation Cards | 3 generated draft variations with character counts | Tap variation | S41 |
| Schedule Post | "Send to Content Studio Calendar" | Add to calendar | S41 |

*States: generating -> progress spinner; limits reached -> D16 notice.*

### S101 · Code studio (added 18 Nov, user request)
**Purpose:** games, learning tools and small apps that STEER (or the person) builds in HTML, CSS and JavaScript only.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Header | "Code studio" + Ask STEER | open | S16 with /code  typed |
| Build with STEER (primary) | "What should STEER build?" field + 3 idea chips (a game · a quiz for my class · a calculator) | type, send | S16 run; STEER's tool-call trail shows webcode_create |
| Project cards | title, kind tag (Game · Learning · Tool · App), version, made by STEER/you, updated time | tap | S102 |
| Start from scratch | secondary | tap | S102 (new, with a blank index.html) |
| Card › More | Duplicate · Export · Delete | tap | O-CONFIRM for Delete |

*States: loading skeleton; offline: saved projects still open (bundle cached on the phone), building needs internet.*

### S102 · Code project (play and edit)
**Purpose:** run the project and change it. Data: GET /v1/webcode/projects/{id}, GET .../bundle, PATCH .../{id},

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Play area | the project running in a sealed sandbox (no internet, no account access, no storage) | play, tap, type | — |
| Ask STEER to change it (primary) | field: "Make the ball faster", "Add a timer" | send | S16; trail shows webcode_get → webcode_update |
| Files tab | index.html · style.css · script.js… with a simple code editor (monospace, line numbers) | edit, Save | S102 |
| Version + Undo | "Version 4 · Undo" | tap | S102 (previous version) |
| Standard actions | Save · Share (Export .html) · Send nearby · Pin · More (Duplicate, Delete) | tap | per 40-TOOL-ACTIONS-STANDARD |

*States: a project with an error shows it inside the play area plus "Ask STEER to fix it"; offline: plays from the*

### S73 · Create an Image
**Purpose:** AI visual asset generator creating illustrations, diagrams, and promotional marketing cards from text prompts.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Prompt Input Canvas | Visual description text box + "Inspire me" example prompts | Enter prompt | S73 |
| Model & Style Selector | Model choices, Style presets (Diagram, Photo, Vector, Watercolor) | Select style | S73 |
| Aspect Ratio Selector | Square (1:1), Landscape (16:9), Portrait (9:16), Banner (3:1) | Select ratio | S73 |
| Generate Image | Primary action: "Generate Visual Asset" | Run generation | S73 |
| Preview & Variations | High-resolution generated image preview + "Regenerate variation" | Tap image | N11 |
| Save to Documents | "Save Image to Documents Library" | Save file | N10 |
| Attach to Post / Lesson | "Use in Social Post" / "Use in Worksheet" | Attach | S41 / N29 |
| Recent Gallery | Grid of previously generated images with prompt tags | Tap past image | N11 |

*States: generating -> progress animation; generation error -> D16; offline -> G06.*

### S75 · Web Saves & Search
**Purpose:** web research hub for executing queries, stripping article boilerplate in web reader, and downloading web files.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Search Bar | Web search query input + Deep Research toggle | Execute search | S75 |
| Tavily Key Status | API Key status badge (Connected / Missing key) | Configure key | S28 |
| Search Results | Title, verified URL link, snippet text, "Read Article" button | Tap read | S75 |
| Clean Reader View | Boilerplate-free markdown article text canvas | Scroll text | S75 |
| Save to Documents | "Save Cleaned Article to Documents" | Save document | N10 |
| Download Page Files | "Scan Page for Downloadable PDFs / Syllabuses" | Scan files | S75 |

*States: search loading -> spinner; missing Tavily key -> O-KEY prompt; offline -> G06.*

### S63 · All Tools Hub
**Purpose:** complete searchable catalogue of every direct tool in STEER, enabling manual tool execution without AI orchestration.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Tools Search Bar | Search tools by name, everyday verb, or category | Filter grid | S63 |
| Pinned Tools Row | User-pinned favorite tools (up to 4) with Edit button | Launch tool | that tool |
| Everyday Verb Clusters | Sell, Calculate, Study, Plan, Research, Write, Care categories | Expand cluster | S63 |
| Direct Tool Card | Tool title, engine badge, description, "Direct Run" button | Run tool | S63 |
| Direct Run Dialog | Form inputs generated from tool JSON schema + Run button | Submit arguments | S63 |

*States: loading -> skeleton; filtered search empty -> "No matching tools found".*

### S64 · Look-ups
**Purpose:** quick reference tool for customer-safe product price/stock checks, store hours, and academic citation generation.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| Product Price Check | Barcode scanner / Product name search input | Check price | S64 |
| Availability Result | Retail price, Stock status (In Stock / Out of Stock) | Copy text | S64 |
| Store Operating Hours | Today's operating schedule, Open/Closed badge, Telephone | Tap call | S64 |
| Citation Look-up | DOI / Title search bar + Citation style picker (APA, MLA, Harvard) | Format citation | S64 |

*States: item not found -> G08; read-only operations.*

### S67 · Time Tools
**Purpose:** world clock timezone coordination, business day calendar arithmetic, project deadline countdown, and focus session timer.

| Element / button | Shows | When tapped | Goes to |
|---|---|---|---|
| World Clock Row | Current time in saved international cities (Nairobi, London, NYC, Tokyo) | Add city | S67 |
| 24h Meeting Slider | Interactive drag slider aligning business hours across timezones | Drag hour | S67 |
| Business Days Math | Calculate working days between dates / Target date N days away | Calculate | S67 |
| Deadline Countdown | Ticking countdown clock (Days, Hours, Minutes, Seconds) to target | Set target | S67 |
| Pomodoro / Stopwatch | Focus session timer (25m / 5m) + Split lap stopwatch | Start / Stop | S67 |

*States: timer running -> status bar indicator.*


## 5. The onboarding we agreed on: full code
Folder: `C:\Users\USER\steer\docs\design\onboarding\` (open `index.html` in a browser). Images used (text-free 9:16 photos
the user approved): `assets/welcome-9x16.png`, `assets/name-9x16.png`, `assets/priorities-9x16.png`,
`assets/autonomy-9x16.png`, `assets/done-9x16.png` (the font `Inter.ttf` is loaded from `../codex-ux/preview-assets/`).
Preview options: `?safe=iphone|se|android` shows a phone's status/home bars; `?name=` pre-fills the name step for review.
`frames.html` in the same folder shows every step on six phone sizes at once.


### onboarding/index.html
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>STEER · Onboarding</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;650;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="onboarding.css">
</head>
<body>
<div class="device"><div class="phone" id="phone"><div class="bgl" id="bgA" aria-hidden="true"></div><div class="bgl" id="bgB" aria-hidden="true"></div><div class="pveil" id="pveil" aria-hidden="true"></div><div class="sbar" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="bat"></span></div><div class="art" id="art">

  <!-- 1 · Welcome -->
  <section class="step s-welcome" id="welcome" aria-labelledby="h-welcome">
    <div class="brand"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4"/></svg><b>STEER</b></div>
    <h1 class="sr" id="h-welcome" tabindex="-1">Less to remember. More gets done. STEER plans ahead, prepares useful work and keeps you in control.</h1>
    <div class="wordmark" aria-hidden="true">steer</div>
    <button class="toplink" data-skip style="top:calc(4.95% - 24px)">Skip</button>
    <button class="cta glass" data-next="name" style="left:15.61%;top:42.09%;width:68.66%;height:8.18%;--knob-end:57%">
      <span class="knob" style="left:4.6%;width:27.7%;height:63%"></span>
      <span class="label" style="left:40.5%;font-size:calc(100cqw * 39 / 852)">Begin setup</span>
      <span class="arrow" style="left:84.6%"><svg viewBox="0 0 24 24"><path d="M3 12h17M14 6l6 6-6 6"/></svg></span>
    </button>
  </section>

  <!-- 2 · What should STEER call you? (headline, field, logo and dots are code on the user's background) -->
  <section class="step s-name" id="name" aria-labelledby="h-name">
    <div class="brand"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4"/></svg><b>STEER</b></div>
    <div class="dots" aria-hidden="true"><i class="on"></i><i class="on"></i><i></i><i></i></div>
    <button class="toplink" data-back="welcome">Back</button>
    <h1 class="head" id="h-name" tabindex="-1" aria-live="polite"></h1>
    <p class="sub" id="name-sub">We'll use it to greet you. You can change it later.</p>
    <label class="field glass" id="field"><span class="sr">Your name</span>
      <input id="name-input" type="text" autocomplete="given-name" autocapitalize="words" spellcheck="false" maxlength="30" enterkeyhint="next">
      <span class="typed" id="typed" aria-hidden="true"></span><span class="sweepline" id="sweep"></span>
    </label>
    <span class="hint" id="name-hint">First name or nickname</span>
    <button class="cta glass" id="name-go" aria-disabled="true" style="left:7.04%;top:45%;width:85.92%;height:6.77%;--knob-end:62%">
      <span class="knob" style="left:4.6%;width:20%;height:62%"></span>
      <span class="label" style="left:30%;font-size:calc(100cqw * 42 / 852)">Continue</span>
      <span class="arrow" style="left:86.3%"><svg viewBox="0 0 24 24"><path d="M3 12h17M14 6l6 6-6 6"/></svg></span>
    </button>
    <button class="notnow" id="name-skip">Not now</button>
  </section>

  <!-- 3 · What matters most right now? -->
  <section class="step s-priorities" id="priorities" aria-labelledby="h-prio">
    <div class="brand"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4"/></svg><b>STEER</b></div>
    <h1 class="sr" id="h-prio" tabindex="-1">What matters most right now? Choose any that fit. You can change this later. Step 3 of 4.</h1>
    <div class="dots" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i><i></i></div>
    <button class="toplink" data-back="name">Back</button>
    <div role="group" aria-label="What matters most" id="prio"></div>
    <button class="cta glass" data-next="autonomy" style="left:7.04%;top:89.92%;width:85.92%;height:6.77%;--knob-end:62%">
      <span class="knob soft" style="left:6%;width:17.5%;height:30%"></span>
      <span class="label" style="left:28%;font-size:calc(100cqw * 42 / 852)">Continue</span>
      <span class="arrow" style="left:86.3%"><svg viewBox="0 0 24 24"><path d="M3 12h17M14 6l6 6-6 6"/></svg></span>
    </button>
  </section>

  <!-- 4 · How far should STEER go? -->
  <section class="step s-autonomy" id="autonomy" aria-labelledby="h-auto">
    <div class="brand"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4"/></svg><b>STEER</b></div>
    <h1 class="sr" id="h-auto" tabindex="-1">How far should STEER go? It can prepare work freely. Important actions always wait for your approval. Step 4 of 4.</h1>
    <div class="dots" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i></div>
    <button class="toplink" data-back="priorities">Back</button>
    <div role="radiogroup" aria-label="How far should STEER go" id="auto"></div>
    <button class="cta glass" data-finish style="left:8.57%;top:64.19%;width:82.98%;height:8.13%;--knob-end:58%">
      <span class="knob" style="left:4.8%;width:25.3%;height:67%"></span>
      <span class="label" style="left:35%;font-size:calc(100cqw * 45 / 852)">Continue</span>
      <span class="arrow" style="left:86.6%"><svg viewBox="0 0 24 24"><path d="M3 12h17M14 6l6 6-6 6"/></svg></span>
    </button>
  </section>

  <!-- Finish (prototype end of onboarding) -->
  <section class="step s-done" id="done" aria-labelledby="h-done">
    <div class="veil"></div>
    <div class="brand"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4"/></svg><b>STEER</b></div>
    <button class="toplink" data-back="autonomy">Back</button>
    <div class="done-card glass">
      <h2 id="h-done" tabindex="-1"><span class="setname">You're set.</span><br><span>Today is ready.</span></h2>
      <p>STEER will put what matters to you first. Important actions always wait for your approval.</p>
      <dl id="summary"></dl>
      <button class="again" data-restart>Preview onboarding again</button>
    </div>
  </section>

  <div class="streak" id="streak" aria-hidden="true"></div>
</div></div></div>
<script src="onboarding.js"></script>
</body>
</html>
```


### onboarding/onboarding.css
```css
/* STEER onboarding — built on the user's three button-free backgrounds (852 × 1846). Every control is placed at the
   position it has in the user's onboarding mockups, using % of the artboard and container units (cqw), so it stays
   exact at any phone size. */
@font-face{font-family:Inter;src:url('../codex-ux/preview-assets/Inter.ttf') format('truetype');font-display:swap}

:root{
  --ink:#0A0A0A; --ink-2:#4A4A4A; --paper:#F2F2F2;
  --glass:rgba(255,255,255,.34); --glass-line:rgba(255,255,255,.82);
  --ease:cubic-bezier(.2,.8,.2,1);
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#1d1d1f;display:flex;align-items:center;justify-content:center;-webkit-font-smoothing:antialiased;color:var(--ink)}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:3px solid #FF6A1A;outline-offset:3px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* device + artboard. The artboard always keeps the mockup ratio 852:1846 so every control sits exactly on the
   printed artwork; on phones with another shape the spare edges show a soft blurred extension of the same image. */
.device{border-radius:46px;padding:9px;background:#050505;box-shadow:0 40px 90px rgba(0,0,0,.5)}
.phone{position:relative;height:min(calc(100vh - 40px),860px);aspect-ratio:852/1846;border-radius:38px;overflow:hidden;background:var(--paper);container-type:size;display:grid;place-items:center}
.phone::before{content:"";position:absolute;inset:-40px;background:var(--fill,none) center/cover;filter:blur(28px) saturate(.9);opacity:.85;transition:background-image .4s}
.art{position:relative;width:min(100cqw,calc(100cqh * 852 / 1846));aspect-ratio:852/1846;container-type:inline-size;overflow:hidden}
@media (max-width:520px){body{display:block;background:var(--paper)}.device{width:100vw;height:100dvh;border-radius:0;padding:0;box-shadow:none}.phone{border-radius:0;width:100vw;height:100dvh;aspect-ratio:auto}}

/* steps */
.step{position:absolute;inset:0;background-size:100% 100%;background-position:center;visibility:hidden;opacity:0;transform:translateX(6%);transition:opacity .42s var(--ease),transform .42s var(--ease),visibility 0s .42s}
.step.on{visibility:visible;opacity:1;transform:none;transition:opacity .42s var(--ease),transform .42s var(--ease),visibility 0s}
.step.out{visibility:visible;opacity:0;transform:translateX(-6%)}
.s-welcome{background-image:url(assets/welcome.png)}
.s-priorities{background-image:url(assets/priorities.png)}
.s-autonomy{background-image:url(assets/autonomy.png)}
.abs{position:absolute}

/* top text buttons (Skip / Back) */
.toplink{position:absolute;right:4.2%;top:2.6%;min-width:48px;min-height:48px;padding:0 8px;display:flex;align-items:center;justify-content:center;font-size:calc(100cqw * 34 / 852);font-weight:500;color:var(--ink)}

/* frosted glass pill (shared) */
.glass{background:var(--glass);border:1.5px solid var(--glass-line);backdrop-filter:blur(14px) saturate(1.1);-webkit-backdrop-filter:blur(14px) saturate(1.1);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 10px 28px rgba(0,0,0,.08)}

/* primary pill with the orange motion knob */
.cta{position:absolute;border-radius:999px;display:flex;align-items:center;overflow:hidden;transition:transform 90ms var(--ease)}
.cta:active{transform:scale(.985)}
.cta .label{position:absolute;font-weight:600;letter-spacing:-.01em;color:var(--ink)}
.cta .arrow{position:absolute;top:50%;transform:translateY(-50%);height:34%;aspect-ratio:1}
.cta .arrow svg{width:100%;height:100%;stroke:var(--ink);stroke-width:1.6;fill:none;stroke-linecap:round;stroke-linejoin:round}

/* the orange knob: a capsule of motion-blurred light (pure CSS) */
.knob{position:absolute;top:50%;transform:translateY(-50%);border-radius:999px;overflow:hidden;
  background:
    linear-gradient(180deg,transparent 41%,rgba(255,246,226,.95) 48%,#fff 50%,rgba(255,226,180,.9) 52%,transparent 59%),
    linear-gradient(180deg,transparent 22%,rgba(255,150,70,.85) 29%,transparent 35%,transparent 65%,rgba(255,150,70,.75) 71%,transparent 78%),
    linear-gradient(90deg,#3a0f03 0%,#b8360a 14%,#ff5b12 34%,#ff7a2a 52%,#e8480c 72%,#9a2a06 88%,#3a0f03 100%);
  box-shadow:inset 0 0 0 1px rgba(40,10,2,.6),inset 0 -6px 12px rgba(40,8,0,.55),inset 0 6px 10px rgba(255,190,140,.25),0 6px 18px rgba(230,70,10,.35);
  transition:left .3s var(--ease)}
.knob::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,.0) 30%,rgba(255,240,215,.75) 50%,rgba(255,255,255,0) 70%,transparent 100%);background-size:220% 100%;mix-blend-mode:screen;animation:sweep 2.6s var(--ease) infinite}
.knob::after{content:"";position:absolute;inset:-20% -10%;background:repeating-linear-gradient(180deg,transparent 0 3px,rgba(255,200,150,.12) 3px 4px);filter:blur(.6px)}
@keyframes sweep{from{background-position:120% 0}to{background-position:-120% 0}}
/* soft streak variant (priorities Continue): light only, no capsule edge */
.knob.soft{background:linear-gradient(90deg,rgba(255,90,20,0) 0%,rgba(255,90,20,.55) 18%,#ff6a1a 45%,#ffb27a 62%,rgba(255,106,26,.6) 82%,rgba(255,90,20,0) 100%);
  box-shadow:none;filter:blur(2.4px)}
.knob.soft::after{display:none}
.cta.go .knob{left:var(--knob-end)!important}

/* priorities: selectable pills */
.opt{position:absolute;border-radius:999px;display:flex;align-items:center;text-align:left;transition:background .2s var(--ease),color .2s var(--ease),border-color .2s,transform 90ms var(--ease)}
.opt:active{transform:scale(.985)}
.opt .ic{position:absolute;top:50%;transform:translateY(-50%);width:calc(100cqw * 60 / 852);height:calc(100cqw * 60 / 852)}
.opt .ic svg{width:100%;height:100%;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}
.opt .tx{position:absolute;font-weight:600;letter-spacing:-.01em}
.opt[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:#fff;box-shadow:0 12px 30px rgba(0,0,0,.25)}

/* autonomy: radio cards */
.card{position:absolute;border-radius:calc(100cqw * 34 / 852);text-align:left;overflow:hidden;transition:background .25s var(--ease),color .25s var(--ease),box-shadow .25s,transform 90ms var(--ease)}
.card:active{transform:scale(.985)}
.card .t{position:absolute;font-weight:650;letter-spacing:-.015em}
.card .d{position:absolute;color:#4A4A4A;transition:color .25s}
.card .radio{position:absolute;top:50%;transform:translateY(-50%);border-radius:50%;border:calc(100cqw * 3 / 852) solid #555;transition:all .25s var(--ease)}
.card .glow{position:absolute;inset:0;opacity:0;transition:opacity .3s var(--ease);pointer-events:none;
  background:radial-gradient(60% 120% at -6% 70%,rgba(255,96,20,.95) 0%,rgba(255,96,20,.55) 22%,rgba(255,96,20,0) 55%),
             linear-gradient(90deg,rgba(255,120,40,.0) 0%,rgba(255,140,60,.25) 8%,rgba(0,0,0,0) 30%)}
.card[aria-checked="true"]{background:linear-gradient(90deg,#3a2a24 0%,#2b2b2b 30%,#3b3b3b 100%);border-color:rgba(255,255,255,.35);color:#fff;
  box-shadow:0 18px 40px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.18)}
.card[aria-checked="true"] .glow{opacity:1}
.card[aria-checked="true"] .d{color:rgba(255,255,255,.88)}
.card[aria-checked="true"] .radio{border-color:#fff;box-shadow:inset 0 0 0 calc(100cqw * 6 / 852) #2b2b2b;background:#fff}

/* page-change light streak that sweeps across the screen */
.streak{position:absolute;left:-60%;width:60%;height:calc(100cqw * 22 / 852);top:72%;pointer-events:none;z-index:20;opacity:0;
  background:linear-gradient(90deg,rgba(255,90,20,0),#ff5b12 40%,#fff1dc 62%,#ff7a2a 75%,rgba(255,90,20,0));filter:blur(3px)}
.streak.run{animation:streak .55s var(--ease)}
@keyframes streak{0%{left:-60%;opacity:0}15%{opacity:1}100%{left:110%;opacity:0}}

/* finish */
.s-done{background-image:url(assets/welcome.png)}
.s-done .veil{position:absolute;inset:0;background:rgba(242,242,242,.55);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.done-card{position:absolute;left:7%;right:7%;top:30%;border-radius:calc(100cqw * 40 / 852);padding:calc(100cqw * 48 / 852);text-align:left}
.done-card h2{font-size:calc(100cqw * 64 / 852);line-height:1.02;font-weight:650;letter-spacing:-.035em}
.done-card h2 span{color:#6B6B6B}
.done-card p{font-size:calc(100cqw * 30 / 852);line-height:1.45;color:#3F3F3F;margin-top:calc(100cqw * 18 / 852)}
.done-card dl{margin-top:calc(100cqw * 30 / 852);display:grid;grid-template-columns:auto 1fr;gap:calc(100cqw * 12 / 852) calc(100cqw * 24 / 852);font-size:calc(100cqw * 28 / 852)}
.done-card dt{color:#5A5A5A}
.done-card dd{font-weight:600}
.again{margin-top:calc(100cqw * 36 / 852);min-height:48px;font-size:calc(100cqw * 30 / 852);font-weight:600;text-decoration:underline}

@media (prefers-reduced-motion:reduce){
  .step,.step.on,.step.out{transform:none!important;transition:opacity .12s linear,visibility 0s!important}
  .knob::before,.streak.run{animation:none!important}
  .knob{transition:none}
}
h1[tabindex="-1"]:focus,h2[tabindex="-1"]:focus{outline:none}

/* ---------- step 2 · What should STEER call you? (headline, field, logo and dots are code; background is the user's) ---------- */
.s-name{background-image:url(assets/name.png)}
.brand{position:absolute;left:7.04%;top:4.3%;height:3.4%;display:flex;align-items:center;gap:calc(100cqw * 18 / 852);color:var(--ink)}
.brand svg{height:100%;aspect-ratio:1;stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round}
.brand b{font-family:"Inter Tight",Inter,sans-serif;font-weight:700;letter-spacing:.01em;font-size:calc(100cqw * 38 / 852)}
.dots{position:absolute;left:50%;transform:translateX(-50%);top:5.35%;display:flex;gap:calc(100cqw * 12 / 852);z-index:2}
.dots i{width:calc(100cqw * 17 / 852);aspect-ratio:1;border-radius:50%;background:#B9B9B9}
.dots i.on{background:var(--ink)}
.patch{position:absolute;-webkit-mask-image:radial-gradient(closest-side,#000 62%,transparent);mask-image:radial-gradient(closest-side,#000 62%,transparent)}

.head{position:absolute;left:7.04%;right:6%;top:12.6%;margin:0;font-family:"Inter Tight",Inter,sans-serif;font-weight:600;letter-spacing:-.04em;line-height:.98;font-size:calc(100cqw * 94 / 852)}
.head .l1{color:var(--ink)} .head .l2{color:#7C7C7C}
.wd{display:inline-block;opacity:0;transform:translateX(-22px);filter:blur(9px);will-change:transform,filter}
.wd.in{opacity:1;transform:none;filter:none;transition:opacity .5s var(--ease),transform .55s var(--ease),filter .55s var(--ease)}
.wd.leave{opacity:0;transform:translateX(26px);filter:blur(9px);transition:all .32s var(--ease)}
.sub{position:absolute;left:7.04%;right:8%;top:25.6%;font-size:calc(100cqw * 30 / 852);line-height:1.4;color:#4F4F4F;transition:opacity .3s}

.field{position:absolute;left:7.04%;width:85.92%;top:30.6%;height:8.9%;border-radius:999px;cursor:text}
.field input{position:absolute;inset:0;width:100%;height:100%;border:0;outline:0;background:transparent;color:transparent;caret-color:transparent;
  padding:0 7%;font-family:"Inter Tight",Inter,sans-serif;font-weight:600;letter-spacing:-.03em;font-size:calc(100cqw * 62 / 852);border-radius:999px}
.field input::selection{background:rgba(255,106,26,.25);color:transparent}
.field:focus-within{border-color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 0 0 calc(100cqw * 5 / 852) rgba(255,106,26,.28),0 14px 34px rgba(0,0,0,.10)}
.typed{position:absolute;left:7%;right:7%;top:0;bottom:0;display:flex;align-items:center;pointer-events:none;white-space:pre;overflow:hidden;
  font-family:"Inter Tight",Inter,sans-serif;font-weight:600;letter-spacing:-.03em;font-size:calc(100cqw * 62 / 852);color:var(--ink)}
.typed .ph{color:#8A8A8A;font-weight:500}
.typed .ch{display:inline-block}
.typed .ch.new{animation:land .34s var(--ease)}
@keyframes land{from{opacity:0;transform:translateX(-16px);filter:blur(7px)}to{opacity:1;transform:none;filter:none}}
.typed .cur{display:inline-block;width:calc(100cqw * 6 / 852);height:58%;margin-left:calc(100cqw * 6 / 852);border-radius:4px;
  background:linear-gradient(180deg,#FFB27A,#FF5B12 55%,#B8360A);box-shadow:0 0 12px rgba(255,91,18,.65);animation:blink 1.1s steps(1) infinite}
.field:not(:focus-within) .typed .cur{opacity:0;animation:none}
@keyframes blink{50%{opacity:.25}}
.sweepline{position:absolute;left:7%;bottom:20%;height:calc(100cqw * 6 / 852);width:0;border-radius:4px;pointer-events:none;opacity:0;
  background:linear-gradient(90deg,rgba(255,91,18,0),#FF5B12 55%,#FFF1DC 85%,rgba(255,255,255,0));filter:blur(1.5px)}
.sweepline.run{animation:under .5s var(--ease)}
@keyframes under{0%{opacity:0}20%{opacity:1}100%{opacity:0}}
.hint{position:absolute;left:9.5%;top:40.3%;font-size:calc(100cqw * 26 / 852);color:#4F4F4F}
.cta[aria-disabled="true"]{opacity:.55}
.notnow{position:absolute;left:0;right:0;top:53.4%;margin:auto;width:max-content;min-height:48px;padding:0 12px;font-size:calc(100cqw * 30 / 852);font-weight:500;text-decoration:underline;color:var(--ink)}
@media (prefers-reduced-motion:reduce){.wd,.wd.in,.wd.leave{filter:none!important;transform:none!important}.typed .ch.new,.sweepline.run{animation:none}.typed .cur{animation:none}}

/* ---------- intro effects ----------
   Glitch: on screens whose headline is printed in the artwork, a copy of the headline region (same image, same
   position) is sliced, shifted and echoed in orange, then settles exactly onto the printed text and disappears.
   Fall: on the name screen the headline is live text, so each letter drops into place. */
.gl{position:absolute;pointer-events:none;opacity:0;z-index:3}
.gl .lay{position:absolute;inset:0;background:inherit}
.gl .cover{position:absolute;inset:-6%;background:inherit;filter:blur(18px);opacity:0}
.gl.play{opacity:1}
.gl.play .cover{animation:glCover .75s var(--ease) forwards}
.gl.play .a{animation:glA .8s steps(1,end) forwards}
.gl.play .b{animation:glB .8s steps(1,end) forwards;filter:sepia(1) saturate(7) hue-rotate(-18deg) brightness(1.05);mix-blend-mode:multiply}
.gl.done{opacity:0;transition:opacity .2s}
@keyframes glCover{0%{opacity:1}55%{opacity:.9}100%{opacity:0}}
@keyframes glA{
  0%{clip-path:inset(12% 0 78% 0);transform:translateX(-14px)}
  8%{clip-path:inset(46% 0 30% 0);transform:translateX(12px)}
  16%{clip-path:inset(72% 0 8% 0);transform:translateX(-8px)}
  24%{clip-path:inset(24% 0 52% 0);transform:translateX(9px)}
  32%{clip-path:inset(0 0 60% 0);transform:translateX(-5px)}
  40%{clip-path:inset(38% 0 0 0);transform:translateX(4px)}
  50%{clip-path:inset(0);transform:translateX(-2px)}
  62%{clip-path:inset(0);transform:translateX(1px)}
  72%,100%{clip-path:inset(0);transform:none}}
@keyframes glB{
  0%{clip-path:inset(30% 0 50% 0);transform:translateX(16px);opacity:.9}
  10%{clip-path:inset(60% 0 22% 0);transform:translateX(-12px);opacity:.8}
  20%{clip-path:inset(8% 0 70% 0);transform:translateX(10px);opacity:.8}
  30%{clip-path:inset(50% 0 30% 0);transform:translateX(-6px);opacity:.6}
  42%{clip-path:inset(0);transform:translateX(5px);opacity:.45}
  56%{clip-path:inset(0);transform:translateX(-2px);opacity:.25}
  70%,100%{clip-path:inset(0);transform:none;opacity:0}}

/* letters falling into place (live-text headline) */
.lt{display:inline-block;opacity:0;transform:translateY(-55%) rotate(-6deg);filter:blur(6px);will-change:transform,filter}
.lt.in{opacity:1;transform:none;filter:none;transition:opacity .35s var(--ease),transform .55s cubic-bezier(.2,1.25,.35,1),filter .4s var(--ease)}
.wd.fall{opacity:1;transform:none;filter:none}

@media (prefers-reduced-motion:reduce){.gl{display:none}.lt,.lt.in{transform:none!important;filter:none!important;transition:opacity .12s linear!important}}
.screen-calm .gl{display:none}
.wd.fall.leave{opacity:0;transform:translateX(26px);filter:blur(9px);transition:all .32s var(--ease)}

/* ---------- headlines as live text that falls into place (replaces the glitch) ---------- */
.erase{position:absolute;pointer-events:none;z-index:1;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent),linear-gradient(180deg,transparent,#000 7%,#000 93%,transparent);
  -webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent),linear-gradient(180deg,transparent,#000 7%,#000 93%,transparent);
  mask-composite:intersect}
.hl{position:absolute;z-index:2;margin:0;font-family:"Inter Tight",Inter,sans-serif;font-weight:600;letter-spacing:-.026em;pointer-events:none}
.hl .k{color:#0A0A0A} .hl .g{color:#8E8E8E}
.hl .ln{display:block;white-space:nowrap}
.hsub{position:absolute;z-index:2;margin:0;font-family:Inter,sans-serif;line-height:1.38;color:#5E5E5E;opacity:0;transform:translateY(10px);transition:opacity .5s var(--ease),transform .6s var(--ease)}
.hsub.in{opacity:1;transform:none}
/* the fall: from above, tilted and blurred, landing with a small bounce */
.lt{display:inline-block;opacity:0;transform:translateY(-140%) rotate(var(--r,-8deg)) scale(1.08);filter:blur(5px);will-change:transform,filter}
.lt.in{opacity:1;transform:none;filter:none;
  transition:opacity .28s var(--ease),transform .7s cubic-bezier(.22,1.45,.36,1),filter .45s var(--ease)}
.gl{display:none!important}
@media (prefers-reduced-motion:reduce){.lt,.lt.in{transform:none!important;filter:none!important;transition:opacity .12s linear!important}.hsub{transform:none!important}}

.toplink{z-index:4}
.s-done .toplink{z-index:5}
.toplink{top:calc(5.85% - 24px)}

/* ---------- real-phone safe areas ----------
   The artwork (and every control placed on it) always sits inside the safe part of the screen: below the status
   bar / notch / camera hole and above the home indicator / gesture bar. The blurred extension of the same image
   fills those strips, so nothing looks cut off. env() values come from iOS and Android (viewport-fit=cover). */
.phone{padding:max(env(safe-area-inset-top),0px) max(env(safe-area-inset-right),0px) max(env(safe-area-inset-bottom),0px) max(env(safe-area-inset-left),0px);box-sizing:border-box}
/* (container units measure the padded content box, so .art already fits inside the safe area)
   desktop preview: show an iPhone-style status bar and home indicator so the fit can be judged */
@media (min-width:521px){
  .phone{padding:50px 0 26px}
  .device .phone::after{content:"";position:absolute;left:50%;bottom:9px;width:36%;height:5px;border-radius:3px;background:#111;transform:translateX(-50%);z-index:9}
  .sbar{position:absolute;top:0;left:0;right:0;height:50px;display:flex;align-items:center;justify-content:space-between;padding:6px 26px 0;font:600 15px Inter,sans-serif;color:#111;z-index:9;pointer-events:none}
  .sbar .island{position:absolute;left:50%;top:11px;width:30%;height:28px;border-radius:16px;background:#000;transform:translateX(-50%)}
  .sbar .bat{width:24px;height:11px;border:1.5px solid #111;border-radius:3px;position:relative}
  .sbar .bat::after{content:"";position:absolute;inset:1.5px 5px 1.5px 1.5px;background:#111;border-radius:1px}
}
@media (max-width:520px){.sbar{display:none}}

/* text-free backgrounds (18 Nov): logo, headlines and the giant word are all live */
.s-done{background-image:url(assets/done.png)}
.s-done .veil{background:rgba(242,242,242,.38)}
.wordmark{position:absolute;left:0;right:0;bottom:-2.2%;text-align:center;z-index:2;pointer-events:none;
  font-family:"Inter Tight",Inter,sans-serif;font-weight:600;letter-spacing:-.055em;line-height:.8;color:#fff;
  font-size:calc(100cqw * 330 / 852)}
/* finish: let the coat figure walk into view under the card */
.s-done .veil{background:linear-gradient(180deg,rgba(242,242,242,.55) 0%,rgba(242,242,242,.25) 45%,rgba(242,242,242,0) 70%);backdrop-filter:none;-webkit-backdrop-filter:none}
.done-card{top:13%}
.wordmark{font-size:calc(100cqw * 365 / 852);bottom:-3%}
/* never let the frame scroll (focus could shift it by the blurred edge layer); clip instead of hidden */
.phone,.art{overflow:clip}

/* ---------- full-bleed 9:16 backgrounds (18 Nov) ----------
   Backgrounds now fill the whole phone ("cover"), edge to edge, on every screen shape. They live on two layers behind
   the content that crossfade between steps. The buttons and text stay in the artboard, inside the safe area. */
.bgl{position:absolute;inset:0;background-size:cover;background-position:center 58%;opacity:0;transition:opacity .5s var(--ease);z-index:0}
.bgl.on{opacity:1}
.phone::before{display:none}
.art{z-index:1}
.step{background-image:none!important}
.s-done .veil{background:linear-gradient(180deg,rgba(242,242,242,.6) 0%,rgba(242,242,242,.25) 45%,rgba(242,242,242,0) 70%)}
@media (prefers-reduced-motion:reduce){.bgl{transition:opacity .12s linear}}
/* finish wash spans the whole phone, not just the content column */
.s-done .veil{display:none}
.pveil{position:absolute;inset:0;z-index:0;pointer-events:none;opacity:0;transition:opacity .5s var(--ease);background:linear-gradient(180deg,rgba(242,242,242,.6) 0%,rgba(242,242,242,.25) 45%,rgba(242,242,242,0) 70%)}
.pveil.on{opacity:1}
```


### onboarding/onboarding.js
```javascript
/* STEER onboarding: Welcome -> Name -> What matters most -> How far should STEER go -> finish.
   Positions are taken from the user's mockups on the 852 x 1846 artboard. */
(function () {
  "use strict";
  const pct = (x, y, w, h) => `left:${(x / 852 * 100).toFixed(2)}%;top:${(y / 1846 * 100).toFixed(2)}%;width:${(w / 852 * 100).toFixed(2)}%;height:${(h / 1846 * 100).toFixed(2)}%`;
  const fs = (px) => `font-size:calc(100cqw * ${px} / 852)`;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ICON = {
    book: '<path d="M3 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0v-14Z"/><path d="M12 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0"/>',
    laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="1.5"/><path d="M2.5 18.5h19l-1.5-3h-16l-1.5 3Z"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M15.5 12.5h5.5v-3h-5.5a1.5 1.5 0 0 0 0 3Z"/><path d="M6 6V5a2 2 0 0 1 2-2h8"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V20H4v-9.5Z"/><path d="M10 20v-5.5h4V20"/>',
  };

  /* --- options exactly as in the mockups --- */
  const PRIOS = [["study", "Study and learning", "book", 553], ["work", "Work and projects", "laptop", 697], ["money", "Money and errands", "wallet", 845], ["daily", "Daily life", "home", 993]];
  const AUTOS = [["suggest", "Suggest only", "Show ideas and wait.", 616], ["prepare", "Prepare things for me", "Make plans and drafts, then show me.", 794], ["ahead", "Work ahead when safe", "Handle reminders and routine preparation.", 969]];
  const state = { prios: new Set(["study"]), auto: "prepare", name: "" };

  const prio = document.getElementById("prio");
  prio.innerHTML = PRIOS.map(([id, label, ic, y]) => `<button class="opt glass" data-prio="${id}" aria-pressed="${state.prios.has(id)}" style="${pct(60, y, 732, 124)}">
      <span class="ic" style="left:7.4%"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg></span>
      <span class="tx" style="left:22.3%;${fs(39)}">${label}</span></button>`).join("");
  prio.querySelectorAll("[data-prio]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.prio, on = !state.prios.has(id);
    on ? state.prios.add(id) : state.prios.delete(id);
    b.setAttribute("aria-pressed", on);
  }));

  const auto = document.getElementById("auto");
  auto.innerHTML = AUTOS.map(([id, t, d, y]) => `<button class="card glass" role="radio" data-auto="${id}" aria-checked="${state.auto === id}" tabindex="${state.auto === id ? 0 : -1}" style="${pct(73, y, 707, 146)}">
      <span class="glow"></span>
      <span class="t" style="left:6.9%;top:19%;${fs(42)}">${t}</span>
      <span class="d" style="left:6.9%;top:56%;${fs(27)}">${d}</span>
      <span class="radio" style="left:88.4%;width:calc(100cqw * 40 / 852);height:calc(100cqw * 40 / 852)"></span></button>`).join("");
  const pick = (id, focus) => {
    state.auto = id;
    auto.querySelectorAll("[data-auto]").forEach((c) => { const on = c.dataset.auto === id; c.setAttribute("aria-checked", on); c.tabIndex = on ? 0 : -1; if (on && focus) c.focus(); });
  };
  auto.querySelectorAll("[data-auto]").forEach((c) => c.addEventListener("click", () => pick(c.dataset.auto)));
  auto.addEventListener("keydown", (e) => {
    const i = AUTOS.findIndex((a) => a[0] === state.auto);
    if (["ArrowDown", "ArrowRight"].includes(e.key)) { e.preventDefault(); pick(AUTOS[(i + 1) % 3][0], true); }
    if (["ArrowUp", "ArrowLeft"].includes(e.key)) { e.preventDefault(); pick(AUTOS[(i + 2) % 3][0], true); }
  });


  /* --- step 2: What should STEER call you? --- */
  const esc = (t) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const head = document.getElementById("h-name"), input = document.getElementById("name-input"), typed = document.getElementById("typed");
  const sweep = document.getElementById("sweep"), nameGo = document.getElementById("name-go");
  function headline(l1, l2) {  // same fall as every other headline
    const word = (w) => `<span class="wd fall">${[...w].map((ch) => `<span class="lt">${esc(ch)}</span>`).join("")}</span>`;
    head.innerHTML = `<span class="l1">${l1.split(" ").map(word).join(" ")}</span><br><span class="l2">${l2.split(" ").map(word).join(" ")}</span>`;
    head.setAttribute("aria-label", `${l1} ${l2}`);
    fall(head);
  }
  function leaveHeadline(then) {
    head.querySelectorAll(".wd").forEach((w, i) => setTimeout(() => w.classList.add("leave"), reduced() ? 0 : 40 * i));
    setTimeout(then, reduced() ? 0 : 360);
  }
  let shown = "";
  function renderName() {
    const v = input.value, grew = v.length > shown.length && v.startsWith(shown);
    typed.innerHTML = v
      ? [...v].map((ch, i) => `<span class="ch${grew && i >= shown.length ? " new" : ""}">${esc(ch)}</span>`).join("") + '<span class="cur"></span>'
      : '<span class="cur"></span><span class="ph">Your name</span>';
    if (grew && !reduced()) {  // a light streak runs under the new letter
      const last = typed.querySelector(".ch:last-of-type");
      sweep.style.width = (last ? last.offsetLeft + last.offsetWidth : 0) + "px";
      sweep.classList.remove("run"); void sweep.offsetWidth; sweep.classList.add("run");
    }
    shown = v;
    const ok = !!v.trim();
    nameGo.setAttribute("aria-disabled", String(!ok));
    state.name = v.trim();
  }
  input.addEventListener("input", renderName);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); nameGo.click(); } });
  nameGo.addEventListener("click", () => {
    if (!input.value.trim()) { input.focus(); return; }
    advance(nameGo, () => {
      input.blur();
      ["name-sub", "name-hint"].forEach((id) => (document.getElementById(id).style.opacity = 0));
      leaveHeadline(() => {
        headline("Nice to meet you,", state.name + ".");
        setTimeout(() => show("priorities"), reduced() ? 600 : 1500);
      });
    });
  });
  document.getElementById("name-skip").addEventListener("click", () => { state.name = ""; show("priorities"); });
  function enterName() {  // run each time the step opens
    ["name-sub", "name-hint"].forEach((id) => (document.getElementById(id).style.opacity = 1));
    nameGo.classList.remove("go");
    headline("What should", "STEER call you?");
    const demo = new URLSearchParams(location.search).get("name");  // preview only: ?name=YourName
    if (demo && !input.value) input.value = demo.slice(0, 30);
    renderName();
    setTimeout(() => input.focus({ preventScroll: true }), reduced() ? 50 : 700);
  }


  /* --- intro glitch over the printed headlines (regions on the 852 x 1846 artboard) --- */
  const GL = { welcome: [140, 205, 580, 535], priorities: [50, 225, 740, 280], autonomy: [100, 235, 690, 330] };
  Object.entries(GL).forEach(([id, [x, y, w, h]]) => {
    const g = document.createElement("div");
    g.className = "gl"; g.setAttribute("aria-hidden", "true");
    g.style.cssText = `left:${x / 852 * 100}%;top:${y / 1846 * 100}%;width:${w / 852 * 100}%;height:${h / 1846 * 100}%;` +
      `background-image:url(assets/${id}.png);background-size:${852 / w * 100}% ${1846 / h * 100}%;` +
      `background-position:${x / (852 - w) * 100}% ${y / (1846 - h) * 100}%`;
    g.innerHTML = '<span class="cover"></span><span class="lay a"></span><span class="lay b"></span>';
    document.getElementById(id).appendChild(g);
  });
  function glitch(id) {
    const g = document.querySelector(`#${id} .gl`);
    if (!g || reduced()) return;
    g.classList.remove("play", "done"); void g.offsetWidth;
    g.classList.add("play");
    setTimeout(() => { g.classList.add("done"); setTimeout(() => g.classList.remove("play"), 220); }, 820);
  }


  /* --- printed headlines are covered by matching sky and re-set as live text that falls into place ---
     erase = [x, y, w, h] to cover, then [sx, sy, sw, sh] = empty sky in the same image used as the patch */
  const HEADS = {
    welcome: { lines: [["Less to", "k"], ["remember.", "k"], ["More gets", "g"], ["done.", "g"]], align: "center", x: 60, y: 214, w: 732, size: 110, lh: 0.9,
      sub: "STEER plans ahead, prepares<br>useful work and keeps you in control.", subY: 642 },
    priorities: { lines: [["What matters", "k"], ["most right now?", "g"]], align: "left", x: 60, y: 230, w: 780, size: 101, lh: 0.94,
      sub: "Choose any that fit. You can change this later.", subY: 452 },
    autonomy: { lines: [["How far should", "k"], ["STEER go?", "g"]], align: "center", x: 40, y: 246, w: 772, size: 103, lh: 0.94,
      sub: "It can prepare work freely. Important<br>actions always wait for your approval.", subY: 478 },
  };
  const P = (v, of) => (v / of * 100).toFixed(3) + "%";
  Object.entries(HEADS).forEach(([id, h]) => {
    const sec = document.getElementById(id);
    const hl = document.createElement("div");
    hl.className = "hl"; hl.setAttribute("aria-hidden", "true");
    hl.style.cssText = `left:${P(h.x, 852)};top:${P(h.y, 1846)};width:${P(h.w, 852)};text-align:${h.align};font-size:calc(100cqw * ${h.size} / 852);line-height:${h.lh}`;
    hl.innerHTML = h.lines.map(([t, c]) => `<span class="ln ${c}">${t.split(" ").map((wd) => `<span style="display:inline-block">${[...wd].map((ch) => `<span class="lt">${ch}</span>`).join("")}</span>`).join(" ")}</span>`).join("");
    sec.appendChild(hl);
    const sb = document.createElement("p");
    sb.className = "hsub"; sb.setAttribute("aria-hidden", "true");
    sb.style.cssText = `left:${P(h.x, 852)};top:${P(h.subY, 1846)};width:${P(h.w, 852)};text-align:${h.align};font-size:calc(100cqw * 30 / 852)`;
    sb.innerHTML = h.sub;
    sec.appendChild(sb);
  });
  function fall(root) {  // letters drop in one after another, each with its own small tilt
    const letters = root.querySelectorAll(".lt");
    letters.forEach((t, i) => {
      t.classList.remove("in");
      t.style.setProperty("--r", `${(i % 2 ? 1 : -1) * (4 + (i * 7) % 9)}deg`);
    });
    void root.offsetWidth;
    letters.forEach((t, i) => setTimeout(() => t.classList.add("in"), reduced() ? 0 : 140 + i * 26));
    return letters.length;
  }
  function introText(id) {
    const sec = document.getElementById(id), hl = sec.querySelector(".hl"), sb = sec.querySelector(".hsub");
    if (!hl) return;
    if (sb) sb.classList.remove("in");
    const n = fall(hl);
    if (sb) setTimeout(() => sb.classList.add("in"), reduced() ? 0 : 140 + n * 26 + 250);
    const wm = sec.querySelector(".wordmark");  // the giant word lands last, heavier and slower
    if (wm) {
      if (!wm.dataset.split) { wm.innerHTML = [...wm.textContent].map((ch) => `<span class="lt">${ch}</span>`).join(""); wm.dataset.split = "1"; }
      wm.querySelectorAll(".lt").forEach((t, i) => { t.classList.remove("in"); t.style.setProperty("--r", `${i % 2 ? 6 : -6}deg`); });
      void wm.offsetWidth;
      wm.querySelectorAll(".lt").forEach((t, i) => setTimeout(() => t.classList.add("in"), reduced() ? 0 : 140 + n * 26 + 380 + i * 70));
    }
  }

  /* --- moving between steps --- */
  let current = null;
  const streak = document.getElementById("streak");
  function show(id, { back = false } = {}) {
    const next = document.getElementById(id);
    if (!next || next === current) return;
    if (current) {
      const prev = current;
      prev.classList.remove("on");
      prev.style.transform = back ? "translateX(6%)" : "translateX(-6%)";
      setTimeout(() => (prev.style.transform = ""), 450);
      if (!reduced()) { streak.classList.remove("run"); void streak.offsetWidth; streak.classList.add("run"); }
    }
    if (!current) {  // the very first screen appears at once, no entrance animation
      next.style.transition = "none"; next.classList.add("on"); void next.offsetWidth; next.style.transition = "";
    } else {
      next.style.transform = back ? "translateX(-6%)" : "translateX(6%)";
      requestAnimationFrame(() => { next.classList.add("on"); next.style.transform = ""; });
    }
    current = next;
    next.querySelectorAll(".cta").forEach((c) => c.classList.remove("go"));
    const BG = { welcome: "welcome-9x16.png", name: "name-9x16.png", priorities: "priorities-9x16.png", autonomy: "autonomy-9x16.png", done: "done-9x16.png" };
    setBackground(`assets/${BG[id]}`);
    document.getElementById("pveil").classList.toggle("on", id === "done");
    if (HEADS[id]) introText(id);
    next.dataset.seen = "1";
    if (id === "name") enterName();
    else setTimeout(() => { const h = next.querySelector("h1, h2"); if (h) h.focus({ preventScroll: true }); }, 460);  // screen readers hear the new step
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
  }
  /* full-bleed background: two layers crossfade so the photo changes smoothly behind the sliding content */
  let bgFront = "bgA";
  function setBackground(url) {
    const cur = document.getElementById(bgFront);
    if (cur.dataset.url === url) { cur.classList.add("on"); return; }
    const nextId = bgFront === "bgA" ? "bgB" : "bgA", nx = document.getElementById(nextId);
    nx.style.backgroundImage = `url(${url})`; nx.dataset.url = url;
    nx.classList.add("on"); cur.classList.remove("on"); bgFront = nextId;
  }
  /* the knob slides toward the arrow, then the page moves on */
  function advance(btn, then) {
    if (btn.classList.contains("go")) return;
    btn.classList.add("go");
    setTimeout(then, reduced() ? 0 : 300);
  }
  document.addEventListener("click", (e) => {
    const n = e.target.closest("[data-next]");
    if (n) return advance(n, () => show(n.dataset.next));
    const b = e.target.closest("[data-back]");
    if (b) return show(b.dataset.back, { back: true });
    const f = e.target.closest("[data-finish]");
    if (f) return advance(f, finish);
    if (e.target.closest("[data-skip]")) { state.prios.clear(); state.auto = "prepare"; state.name = ""; return finish(true); }
    if (e.target.closest("[data-restart]")) { input.value = ""; shown = ""; state.name = ""; state.prios = new Set(["study"]); pick("prepare"); prio.querySelectorAll("[data-prio]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.prio === "study")); return show("welcome", { back: true }); }
  });

  function finish(skipped) {
    const names = PRIOS.filter((p) => state.prios.has(p[0])).map((p) => p[1]);
    const a = AUTOS.find((x) => x[0] === state.auto);
    document.getElementById("summary").innerHTML =
      (state.name ? `<dt>Name</dt><dd>${esc(state.name)}</dd>` : "") + `<dt>First on Today</dt><dd>${names.length ? names.join(", ") : "Everything equally (you skipped)"}</dd><dt>STEER may</dt><dd>${a[1]}</dd>`;
    document.querySelector("#h-done .setname").textContent = state.name ? `You're set, ${state.name}.` : "You're set.";
    // In the app: POST /v1/onboarding/answer (name, areas), PUT /v1/autonomy (preset), POST /v1/onboarding/finish.
    try { localStorage.setItem("steer-onboarding", JSON.stringify({ name: state.name, priorities: [...state.prios], autonomy: state.auto, skipped: !!skipped })); } catch (e) {}
    show("done");
  }

  /* preview only: ?safe=iphone|se|android simulates a real phone's status bar and home/gesture bar insets */
  const SAFE = { iphone: [59, 34], se: [20, 0], android: [32, 24] }[new URLSearchParams(location.search).get("safe")];
  if (SAFE) { const ph = document.getElementById("phone"); ph.style.paddingTop = SAFE[0] + "px"; ph.style.paddingBottom = SAFE[1] + "px";
    if (new URLSearchParams(location.search).get("strip") !== "0") ph.insertAdjacentHTML("beforeend", `<i style="position:absolute;left:0;right:0;top:0;height:${SAFE[0]}px;background:rgba(255,0,0,.18);z-index:20;pointer-events:none"></i><i style="position:absolute;left:0;right:0;bottom:0;height:${SAFE[1]}px;background:rgba(255,0,0,.18);z-index:20;pointer-events:none"></i>`); }
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (["welcome", "name", "priorities", "autonomy"].includes(h)) show(h); });
  const start = (location.hash || "#welcome").slice(1);
  show(["welcome", "name", "priorities", "autonomy", "done"].includes(start) ? start : "welcome");
})();
```
