# Personal organization and learning: 22 destinations

Inherit [common controls](INTERACTION-CONTRACT.md) and [overlays](OVERLAYS-AND-DECISIONS.md). All source references are under `engine/src/steer/`. Editors use the exact source schema; optional fields stay optional. None of these proposed screens is a claim of completed mobile UI.

## S32 — Money

Entry All tools/receipt result. Period selector; expenses/income entries, category totals, budgets and upcoming bills. Amounts always retain currency; never sum different currencies into one unexplained total. **Add entry → O18; Scan receipt → O14 → O17 → O18; Entry row → O18** with category edit and confirmed delete only where supported; **Budget/Bill → O19; Import CSV → O19; Calculators → S65**. **Report** reads the selected period. Bill means a recorded obligation, not automatic bank debit; no Pay button. Source `finance/api.py`. Why: users can track cash/manual records without assuming a bank connection.

## S42 — Calendar

Entry tools/Today. Agenda and calendar views of the same data, timezone/date controls and labelled account filters. **Today** jumps date; **Add event → O04; Event row → S15; Find free time** runs free lookup; **Check conflicts** shows actual overlaps; **Accounts → O12; Sync account** invokes the selected account sync. Suggestions open a filled event editor, not immediately book a meeting. Failed external sync keeps the local event/source visible. Source `calendar/api.py`. Why: planning and external calendar writes need distinct acknowledgement.

## S43 — Email inbox

Entry tools/connected-service handoff. Account/folder selector, stored message/thread rows, last successful sync and privacy/body-storage notice. **Sync** runs explicit bounded inbox sync; **Thread → N17; New email → S71; Connect inbox → N18; Sender settings → N19; Follow-ups** displays supported followup results on this page. Search only if supported by returned/local data, labelled accordingly. No invented Move, Archive or Delete mailbox message controls. Source `email/api.py`. Why: an imported view is not necessarily a full remote email client.

## S44 — Habits

Entry tools/Today. Active habits with due cadence, progress and log history. **Add/Edit → O20; Log today** records actual value/date; **Undo/correct** only through supported update semantics, not a fabricated log-delete; **History** expands logs; **Statistics** reads stats; **Archive → O01** uses archive. Fields include actual name/cadence/target/unit/reminder options from source. Source `habits/api.py`. Why: logging once should feel easy while duplicate taps and historical corrections remain explicit.

## S45 — Trips

Entry tools/travel result. Trip list and selected detail within this route: dates, destination, status, itinerary and packing. **New trip** opens O20-style trip form; **Trip row** selects detail; **Status** changes via status route; **Add itinerary; Add packing item; Generate packing list** use corresponding actions; **Packing checkbox** toggles the item; **Route estimate** reads estimate; **Check leave-now** invokes supported check. **Add calendar event → O04** is a reviewed draft. No hotel/flight purchase or automatic booking. Source `travel/api.py`. Why: estimates and preparation should not resemble reservations.

## S46 — Contacts

Entry tools/contact picker. Search, contact rows and selected detail, stale-followup list and interaction timeline. **Add → O21; Import → O21** with preview; **Row** opens detail here; **Log interaction → O21; Draft message → S71; Follow-up reminder → O03** with contact context. Device-contact permission belongs only to a real native importer. Do not show unsupported edit/delete/merge or a personal WhatsApp sync. Source `contacts/api.py`. Why: a CRM contact is distinct from a STEER connection (S49).

## S47 — Opportunities

Entry tools/notification. Available opportunities with source, deadline, eligibility and status, plus watch settings. **Open opportunity** expands returned detail; **Open source** external browser; **Mark status** uses actual allowed status values; **Add/Edit watch → O03-style form; Check now** invokes opportunity check; **Deadline reminder → O03**; **Prepare application → S16/S74** as an editable task. No automatic job application or LinkedIn integration. Source `opportunities/api.py`. Why: discovery, personal tracking and submitting an application are separate actions.

## N17 — Email thread

Entry inbox/notification. Participants, subject, chronological stored messages, source-account/body availability and attachments. **Summarize** runs thread summary; **Extract commitments** shows the supported extract result and whether records were created; do not apply them twice. **Draft reply** calls draft-reply then **S71** with recipient/thread context; **Task/Reminder results → N05/N06; Attachment → N11** if a stored permitted document exists. Do not invent GET thread detail; compose from current available message data and mark missing bodies honestly. Source `email/api.py`. Why: a suggested reply is not yet a sent email.

## N18 — Inbox connection

Entry N14/S43. Fields: label, email address, provider, IMAP host/port, username, password or supported access token, SSL, store-body preference and enabled flag. A **Gmail / Outlook / Other** setup selector chooses guidance without claiming OAuth. For Gmail/Outlook, fetch `GET /v1/ai/key-guides?provider=gmail|outlook` (one selected ID) and show the returned app-password steps inline next to the private **Password / App password** field, with `needed_for`, `where` and **Open account security settings** using the guide's HTTPS URL. Explain the returned two-step-verification prerequisite and any account/admin restrictions; never substitute a normal account password for an unavailable app password or promise that every account supports it. **Other** keeps the supported manual settings and names the absence of a matching guide. Incoming `provider=gmail|outlook` links select and expand the correct instructions here while preserving the originating task. **Retry instructions** keeps entered account details; **Connect** calls accounts create; **Sync now** is a separate deliberate action; **Disconnect → O01** uses account delete and explains retained imported records according to source behavior; **Cancel** returns origin. Credentials never pass through agent chat. Source `email/api.py`, `api/core.py`, `llm/guides.py`. Why: the right app-password instructions are available where the user enters them, and reading email remains separate from SMTP sending.

## N19 — Email sending setup

Entry N14/composer missing sender. Fields host, port, SSL/STARTTLS, from email, username and private password; restrict to returned allowed hosts. **Gmail / Outlook / Other** setup selector follows N18's inline guide contract: `GET /v1/ai/key-guides?provider=gmail|outlook`, matching numbered steps directly beside **Password / App password**, account/security URL, prerequisites and account restrictions. `provider=gmail|outlook` links open the corresponding instructions here when the original task is sending; they do not send the user to inbox setup. Other providers retain manual settings with an honest no-matching-guide state. **Retry instructions** preserves sender fields and the original message draft. **Save** writes SMTP; **Test connection** uses supported SMTP test and accurately states what it tests; **Disconnect → O01** deletes SMTP settings; **Return to draft → S71** without auto-send. Keep last known delivery evidence even when configuration is removed. Source `outbound/api.py`, `api/core.py`, `llm/guides.py`. Why: users can obtain the appropriate credential beside its input and understand which sender will transmit a reviewed draft.

## N20 — Forward-to-STEER

Entry integrations. Show private forwarding address, enabled status, standing processing instructions and received-message history. **Create address; Copy address; Enable/Disable; Save instructions; Rotate address → O01** call inbound actions. Rotation warns the old address changes; no email-provider forwarding rule is configured automatically. **Message row** expands metadata/status; **Document → N11; Processing run → N09; Delete message → O01** only when allowed, explaining independent documents may remain. Ingesting/running records cannot be deleted via a pretend success. Source `inbound/api.py`. Why: forwarding grants an explicit processing channel with visible history and revocation.

## N21 — Delivery detail

Entry composer/approval/activity. Recipient, sender/channel, reviewed content, queue/provider status, timestamps and safe error summary. **Refresh** reads the existing delivery; **Cancel queued delivery → O01** only while pending and supported; **Open source draft → S71** only when available; **Related run → N09**. Provider accepted is not Delivered/read unless actual evidence says so. Unknown outcome has Inspect status O08; **Prepare another message** makes an explicit new draft and warns about possible duplication. Source `outbound/api.py`. Why: users should not resend because a mobile response was lost.

## S34 — Decks

Entry learning hub/Today/material. Deck list with card/due counts when supplied. **Create deck** opens title/subject fields; **Open deck** shows supported cards; **Add card** opens front/back/source form; **Review → S35; Generate quiz → N27** after supported quiz generation; **Exam plans → S36; Materials → N25; Delete deck → O01** with scope. Source `study/api.py`. **Share → O16** only when the correct supported payload can be exported. Why: users have a manual path to learning material without needing AI generation.

## S35 — Flashcard review

Entry selected deck/material. One card, progress and source reference; front first. **Reveal answer** is local presentation; **Again/Hard/Good/Easy** submit the proposed mapping quality=0/3/4/5 respectively, all within the source's accepted 0-5 range; explain these ratings beside the choices. **Source → N26/N11; Finish/Back → originating deck**. Disable duplicate rating while pending; interrupted review loads current due state rather than rating the card twice. Source `study/api.py`. Why: reveal and assessment should not be one accidental tap.

## S36 — Exam plans

Entry decks/student tools. Existing plans and selected generated plan. Create fields are exam name, exam date, optional deck and daily minutes (current range 15-480, default 45). **Create plan** validates those fields; **View plan** expands stored plan; **Start related practice → S35/N27** only with a referenced deck/quiz; **Create task → O02** prefilled and reviewed. No unsupported plan update/delete or guaranteed OS reminders. Source `study/api.py`. Why: plans should connect to doable practice without silently creating many tasks.

## S37 — Teacher live quiz

Entry teacher helpers/material. Host summary: title, join rule/code, admission list, active question and actual session state. **Create quiz** uses education quiz action; **Create classroom share → O16; Show QR → O16; Admit/Decline participant → O26; Select next question/update session** uses allowed share payload updates; **Results → N28; Gradebook → S83** for authorized teacher. A student arriving here redirects to the permitted participant experience N27. Nearby sessions require supported local transport and membership. No answer-key data in participant payloads. Source `education/api.py`, sharing, nearby. Why: host controls and student submission remain role-specific.

## S83 — Gradebook and attendance

Entry teacher tools/quiz result. Form/returned record: class, student, parent name/contact, attendance status/date, grade title, score and maximum. **Record attendance/grade** calls gradebook; **Draft marking → S69** prepares suggestions; **Parent message → S71** with reviewed text; **Approve marking draft → O01/S19** uses marking_draft_id, optional final_score and final_feedback. This records the approved draft/linked student grade; it is not a student notification or a timed-exam answer-unsealing action. A complete searchable class roster/history requires a verified list binding; current POST alone does not establish one. No fictitious Publish all. Source `education/api.py`, education tools. Why: recording, approving and communicating a grade are different decisions.

## N25 — Learning materials

Entry decks/student/teacher helpers. Show actual owned/shared documents/decks/quizzes and explicit source type. **Upload source → N10; Create material → N26** only for supported kind; **Join by code → O15; Import bundle → O16; Row → N26; Source document → N11**. This is a proposed aggregate over existing entity types; a unified material-list endpoint is not assumed. Distinguish owner, participant and received copy. Why: shared and personal material can be found without claiming the same edit rights.

## N26 — Material detail/editor

Entry material/document-derived result/share. Title, kind, owner/source, content and effective permissions. **Edit/Save** maps to the actual entity action; document text without update support offers **Create revised copy**, not unsupported overwrite. **Practice flashcards → S35; Take quiz → N27; Share → O16; Export → S74; Source → N11**. A participant sees only permitted content; pending/rejected membership cannot reveal a private payload. No generic delete across entity types. Why: one presentation can handle several resources without erasing their permission contracts.

## N27 — Quiz taker

Entry quiz/material/accepted classroom invitation. Title, teacher/source, time window, admission state and question progress; option/text answer controls follow question type. **Join/request access → O15** when needed; **Next/Previous** moves local unanswered state as permitted; **Submit → O01** states whether one answer or an entire attempt is sent; **Results → N28** only when released. Back with unsent answers opens O07; state what is actually saved. No answer key in preview or pre-release feedback, including network diagnostics. Source `education/api.py`, sharing. Why: learners understand submission finality and actual answer/score visibility timing.

## N28 — Quiz results

Entry permitted completed quiz/host. Show submitted status, permitted score/feedback and source; while protected show **Submitted — results not available yet**, naming the actual window/visibility condition when supplied. Timed-exam answers can remain sealed until the window closes; this is distinct from approving a marking draft into the teacher's gradebook. **Review question** expands only permitted feedback; **Practice → S35** for available cards; **Back to material → N26; Teacher gradebook → S83** only for authorized role. **Retry quiz** appears only if the source admits another attempt; no client-only reset of sealed submissions. Source quiz mark/share state. Why: result visibility follows the actual source policy.

## N29 — Worksheet/assignment preview

Entry teacher helper/generated assignment. Title, brief, due date, course/source, task steps and worksheet question/answer separation. **Edit preview** changes the proposed output; **Create plan** calls education assignments; **Generate worksheet** uses supported worksheet endpoint/tool; **Preview student copy** excludes protected answers; **Export → S74; Share → O16; Source → N11**. Parent page retains the draft after tool failure. No unsupported submission collection, plagiarism service or full LMS grading workflow. Why: teachers know exactly which artifact will reach students.
