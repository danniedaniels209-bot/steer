# Backgrounds plan: Claude's screens (Today, STEER AI page, voice, chat, Approvals, notifications, onboarding finish)

Built on the user's language from the onboarding images: misty grey sky on top (calm, text-safe), black-and-white
photography with horizontal motion blur below, ONE orange light streak low on the left running right, frosted-glass
controls on top. The subject is a metaphor for the screen's job, never literal UI. STEER's own pages flip to the
orange-to-black atmosphere.

## Shared rules for every background
- **Stack, bottom to top:** photo (9:16, text-free, shown with "cover", so about 9% may be trimmed from each side on tall phones) → mist layer (code: white-grey gradient that guarantees a
  calm text zone) → orange streak (code, so it can move) → content → frosted glass controls.
- **The streak is alive and means something.** It is drawn in code over the photo so it can grow, brighten, pause or
  sweep. Images are delivered **without** the streak where possible (plus one version with it, for reference).
- **Scroll:** the photo moves at 40% of the scroll speed (parallax) and blurs a little more as it leaves, so
  long content always ends up on calm mist.
- **Contrast:** text never sits on a busy part of a photo; it sits on mist or frosted glass.
- **Reduced motion:** the image stays still, the streak keeps its final position, and changes are 120 ms fades.
- **Two strengths:**
  - **full** (photo band, for screens with little content);
  - **quiet** (mist plus a thin streak, for forms and long lists).

## Today (dashboard): "the road ahead" (v2: cinematic car + calendar on the horizon)
- **Concept:** a cinematic, low road-level view of a dark, unbadged premium saloon (BMW-style) driving away from us
  into a misty morning. The road surface streams past in horizontal motion blur; the car is the only sharp-ish thing.
  Its **tail lights leave a long orange light trail** back toward the lower-left corner. That trail is the screen's
  orange flow: **the day in motion**.
- **Calendar, placed cinematically:** a frosted-glass **week strip** (Mon–Sun, 7 pills) floats exactly on the
  **horizon line** (about 47% height), centred on the road's vanishing point, so the car is literally driving toward
  today. Today's pill is solid black with white text, and the orange trail's glow catches its underside.
  - Tapping a day opens the Day plan for that date.
  - Days with plans show a small dot; days with something important show a short orange underline.
  - It's a quiet strip, not a full month grid, so the scene stays clean.
- **Streak (code, over the printed trail):** a thin live line traced along the printed tail-light trail. Its length
  follows the time of day and lengthens a little with a soft flare each time a task is done.
- **Layout, top to bottom:**
  - greeting and bell on mist;
  - the headline "A head start. For your day." falls into place;
  - the week strip on the horizon;
  - the photo band;
  - then on mist below: quick tiles, "Prepared for you" cards, "Up next", and the ask bar.
- **Scroll:** the photo drifts at 40% speed and the car slowly recedes into the mist. The week strip **docks** to the
  top as a slim glass bar once you scroll past the horizon, so the calendar stays one glance away.
- **Time variants:** morning (bright mist, tail lights soft) and dusk (deeper grey, tail lights brighter, the trail
  longer and more vivid); they crossfade at 16:00.
- **Motion signature:**
  - the headline falls in;
  - the week strip slides in from the right and settles on the horizon;
  - today's pill lights last;
  - the live trail draws from the lower-left to the car (700 ms).
- **Note on the car:** use an **unbadged** car (no logo, badge or number plate) so the app doesn't show a trademark.
  If you use your own BMW photo, that's your decision; removing the badges keeps it safe for a store release.

## STEER AI page (centre tab): exactly the user's design ("STEER AI chat dashboard-4.png")
- **Background (keep as designed):** saturated orange filling the top ~55% of the screen, deepening through red
  into near-black at the bottom, edge to edge. Built in code as layered gradients so it stays crisp on every phone.
  No photo.
- **Layout (keep):**
  - top-left: steering-wheel logo, "STEER AI", and "Ready when you are";
  - top-right: bell and menu in round orange glass;
  - big white headline "What shall we get done today?";
  - three dark-glass next-step cards with orange sparkle icons, the third peeking off the edge;
  - a large dark-glass composer with attach, a model pill ("Fast") and a glowing orange mic;
  - the dark bottom bar with the raised orange STEER wheel in the centre.
- **Motion added (the screen itself stays as designed):**
  - the orange light **breathes** very slowly, about a 6 s cycle, so the page feels alive;
  - a soft **motion-blur shimmer** drifts left to right through the orange, in the same family as the onboarding
    streaks;
  - while STEER works, the glow brightens and the shimmer speeds up;
  - each tool call sends one fine bright streak across the orange as its "Called …" line appears in the chat;
  - the headline falls into place letter by letter;
  - the next-step cards slide in from the right;
  - the mic glow pulses gently.
- **Text-safe:** the white headline sits on the solid orange area; the cards and composer are dark glass, so their
  text sits on dark. Small white text directly on bright orange is avoided, because it is hard to read.
- **Image:** none needed (code), so no image request for this screen.

## Voice: "the engine listens"
- **Concept:** the user's voice image: black centre, orange vignette, one glowing orb. Pure code, no photo needed.
- **Streak:** fine orange trails orbit behind the orb and **stretch with the voice level**; when you stop speaking
  they settle into one calm line.
- **Text-safe zone:** the transcript sits on black in the middle. Spoken words turn bright as they're heard; the rest
  stays soft grey (from the user's image).
- **Motion signature:**
  - the orb scales with your voice;
  - each new word falls into place;
  - on Send, the transcript slides up into the chat.

## Chat thread: "the trail of the work"
- **Concept:** calmer than the start page: dark charcoal mist with the orange glow held at the top edge, dimming as
  the conversation grows.
- **Streak:** a thin orange line along the top of the composer = the run in progress. It moves while STEER works,
  and each tool call adds a bright tick along it, matching the tool-call trail in the thread. It stops and fades when
  the reply is done.
- **Text-safe zone:** the whole thread sits on dark mist. No photo behind messages, ever.
- **Motion signature:**
  - your message lifts from the composer;
  - STEER's lines fall in by line, not by letter, so long answers aren't slow;
  - the trail lines slide in from the left.
- **Image:** none needed (code only).

## Approvals: "Your call."
- **Concept:** from the user's Approvals image: a sheet of paper **lifting off a stack**, caught mid-motion with blur,
  as if about to fly out. Placed at the top right, with mist at the top left for the "Your call." headline.
- **Streak:** passes **behind** the lifting paper, meaning "ready to go, waiting for you".
  - **Approve:** the streak completes its run across the screen and the paper's blur sharpens for a moment (sent).
  - **Reject:** the streak retracts to the left and fades.
- **Text-safe zone:** everything below the headline is mist; approval cards are frosted glass with exact text.
- **Motion signature:** the headline falls into place, and the cards settle in one by one.
  - Opening a card expands it in place.
  - The "Approve & send" arrow carries a short streak that runs toward the arrow when pressed.
- **Image brief:** 852 × 1846, B&W, a stack of plain paper at the right with the top sheet curling up and away,
  motion blur on the moving sheet. Top-left 55% plain mist, no text on the paper.

## Approval detail and final confirm: quiet
- **Background:** quiet variant: mist only, with a thin static streak behind the bottom action bar. This screen
  holds exact text, recipients and amounts, so nothing competes with it.
- **Final confirm sheet:** the background dims and the streak **pauses**, holding its breath until you confirm.
  - **Confirm:** the streak releases and runs off the right edge.
  - **Cancel:** it relaxes back.
- **Image:** none (code only).

## Notifications: quiet
- **Background:** mist with very faint horizontal motion lines, like rain on a window seen at speed. New
  notifications slide in from the right with a short streak under the newest one.
- **Image:** optional, 852 × 1846: pale B&W motion-blur texture (rain streaks or wind), no subject.

## Onboarding finish ("You're set.")
- **Background:** the walking-figure image, pushed further into blur, with the streak sweeping fully across: you're
  on your way. The summary card is frosted glass.
- **Motion signature:** "You're set, [name]." falls into place, the summary rows rise, then the screen dissolves
  into Today, with the streak handing over to Today's time-of-day streak.

## Images to request (summary)
| Screen | Image | Notes |
|---|---|---|
| Today | cinematic unbadged car on a misty road, orange tail-light trail (morning + dusk) | see Image prompts 1–2 |
| Approvals | paper stack, top sheet lifting, orange streak beneath | see Image prompt 3 |
| Notifications (optional) | rain on glass with a smeared orange city light | see Image prompt 6 |
| Activity / job detail | dark tunnel with orange light streaks | see Image prompt 4 |
| Scans | paper with an orange scanning light | see Image prompt 5 |
| STEER AI page, voice, chat, approval detail | none (code, as the user designed them) | |

## Added after the coverage check: the remaining screens in Claude's and shared areas
All of these are **quiet** (mist + thin streak, no photo), because they hold lists, exact text or settings. Each one
uses the shared stack and the falling-headline intro; only what differs is listed.

| Screen | Background | Streak and motion |
|---|---|---|
| S13 Briefing ("Your morning") | Today's road image, cropped to a short band at the top, fading into mist | Streak sits at the time-of-day length from Today; each briefing section rises in turn |
| N07 Briefing history | quiet | Rows slide up 8 px; the streak marks the day you're viewing |
| S30 Activity ("What STEER did") | quiet, with a faint version of the night light-trail texture in the header only | Each activity row's tool-call trail draws in from the left; Undo makes the streak retract on that row |
| N08 Past chats and jobs | quiet, dark charcoal variant (part of the STEER family) | A thin orange line marks jobs still running; it moves until they finish |
| N09 Job detail | quiet, dark charcoal | Shows the run's full tool-call trail: lines drop in in order, the running one carries a moving streak, failed lines stay still with their reason |
| S78 STEER's questions | quiet | Unanswered questions have a short waiting streak; answering one sends it across and the card settles into "answered" |
| S79 Drafts | quiet | Nothing moves until you act; "Send" runs the streak toward the arrow, only after the final confirm |
| S82 Scans and voice notes | quiet; a pale paper-grain texture for scans | A new scan slides in from the right with a short sweep, like paper coming out of a scanner |
| S17 Dictate (frame of S99 Voice) | same as Voice (user's design, code) | Same orb and trails, smaller, docked above the keyboard |
| S22 Autonomy rules | quiet, plus the paper-wave image from "How far should STEER go?" as a low band, so it reads as the same decision | Choosing a preset moves the selected card's orange glow across, like the onboarding cards; a preview of changes rises before saving |
| S27-appearance Appearance (Me) | quiet | Text-size and motion changes preview live on a sample card; "Calm motion" instantly stops all streak movement |
| S71 Message composer | quiet | Hairline on the composer; it runs once on send, after the exact confirm, and stays still while waiting or unknown |
| S91 Business chooser | not a screen (legacy sheet inside Me) | Uses the shared sheet style: frosted glass over a dimmed background |

## Image prompts (v2): ready for an image generator; every one contains the orange flow
Shared tail for every prompt: *"9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic
black-and-white photograph, strong horizontal motion blur, subtle film grain, premium editorial mood, main subject
kept inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no
watermark, no UI elements"*.

**Phone placement rules (iOS and Android):**
- **Text and buttons are always code,** placed inside each phone's safe area: below the status bar, notch or camera
  hole, and above the home indicator or gesture bar. So they're never covered, whatever the image.
- **Keep the top ~7% and bottom ~5% of every image calm** (mist or soft darkness, no subject or detail). On many
  phones those strips sit behind the status bar and the home bar.
- **Subject inside the central 80% of the width.**
- **Orange flow entering from an edge.**

**Format:** create at **9:16**. The app fills the screen with it ("cover"): on today's tall phones (about 19.5:9)
about 9% is trimmed from each side and nothing from the top or bottom; on wider phones the whole image shows. That's
why the subject stays in the central 80% and the orange flow starts at an edge (trimming only shortens it). Heights
in the prompts ("top 45% mist", "horizon at 47%") are the same in 9:16, because the height is never trimmed.

1. **Today (morning):** "A dark unbadged premium sports saloon driving away down an empty wet highway into soft
   morning fog, camera low at road level behind and slightly to the left, road surface streaking with horizontal
   motion blur, the car's tail lights leaving one long glowing orange light trail that runs from the lower-left
   corner to the car, the only colour in the image. Horizon at 47% height, top 45% soft bright misty grey sky left
   completely empty for text" + shared tail.
2. **Today (dusk):** same as 1 but "late evening, deeper charcoal fog, tail lights brighter, the orange trail longer
   and more vivid, faint wet reflections of the orange on the road" + shared tail.
3. **Approvals ("Your call."):** "A neat stack of plain white paper on a dark desk at the right, the top sheet curling
   up and lifting away mid-air with motion blur, a glowing orange light streak passing just beneath the lifted
   sheet's edge from left to right, top-left 55% soft misty grey empty space" + shared tail.
4. **Activity and job detail (STEER's dark family):** "Inside a long dark tunnel seen in one-point perspective,
   long-exposure orange light streaks flowing along the lower walls toward the far end, everything else near-black
   charcoal, top 40% dark and empty" + shared tail.
5. **Scans and voice notes:** "Close-up of a single sheet of paper on a dark matte surface, a thin horizontal orange
   scanning light sweeping across the paper with motion blur, soft grey mist in the top 60%" + shared tail.
6. **Notifications (optional):** "Rain on a tall glass window at dusk, streaks of water blurred sideways, a single
   distant orange city light smeared into a horizontal glow at the lower left, top 65% pale grey and calm" + shared
   tail.
Reused from your existing images (no new prompt): Briefing (a crop of Today), Autonomy rules (the paper wave from
"How far should STEER go?"), Onboarding finish (the walking figure). The STEER AI page, Voice and Chat are your
designs built in code, so they need no image.

## Code studio (S101) and Code project (S102): "the </> arrives"
- **Concept:** a large sculptural `</>` in dark steel and black glass, standing in the misty space as if it has just
  arrived at speed (motion blur trailing to the left). The orange flow passes **through the gap** between the bracket
  and the slash: code in motion.
- **S101 Code studio:** full image. The headline "What should STEER build?" sits on the mist at the top; project cards
  are frosted glass below. While STEER is building (webcode_create running), the orange streak in code brightens and
  runs through the gap again; when the project is saved it settles and the new card rises into the list.
- **S102 Code project:** the dark variant as a **header band only**. The play area and the code editor sit on solid
  surfaces, so the running project and the code are never on top of an image. Each successful save sends one short
  streak along the header; a failed check stays still and shows the plain reason.
- **Motion:** the headline falls into place; the three parts of `</>` drift together by a few pixels on open (parallax
  of a code-drawn outline over the photo); Undo slides the version number back with a short reverse streak.
- **Images:** `code-studio-9x16.png` and `code-project-dark-9x16.png` (ALL-IMAGE-PROMPTS.md #49 and #50).
