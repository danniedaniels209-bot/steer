# 08 — Research: clean UI and UX best practice

**Author:** OPENCODE · **Date:** 2026-11-17 · **Status:** research, no implementation
**Scope:** evidence for the *visual* quality bar (clean UI) and the *behavioural* quality bar (UX) that
`01`–`07` are judged against.
**Independence:** written from primary sources (W3C, Apple, Google/Material, NN/g, Baymard, USWDS,
published grip/reach studies). It is not derived from CLAUDE's, CODEX's or ANTIGRAVITY's research
documents, and it does not cite them.

This file does two jobs:

1. It gives the numbers. Anything in this document that can be a number is a number, because "clean"
   and "delightful" are not review criteria but `44 pt` and `4.5:1` are.
2. It names the places where **clean and usable pull against each other**, and picks a side with a
   reason. Most bad "premium" apps are not ugly; they are beautiful and unusable, because nobody wrote
   down which way the tie breaks.

---

## 0. How to read the evidence

| Grade | Meaning | Example in this doc |
| --- | --- | --- |
| **A — normative** | A standard someone can fail you against | WCAG 2.2 SC 1.4.3, 2.5.8 |
| **B — platform rule** | First-party OS/design-system guidance with a stated value | Apple 44 pt, Material 48 dp |
| **C — large-sample research** | Studies or benchmark corpora with described method | Baymard checkout corpus, Hoober's 1,333 observations |
| **D — expert synthesis** | Reasoned guidance from recognised practitioners, no dataset | NN/g heuristics, "use ease-out for entry" |

Rules in this document carry IDs (`CU-xx` clean UI, `UX-xx` interaction) so a screen spec can cite the
rule instead of re-arguing it. Where my own plan (`01`–`07`) departs from consensus, §7 says so
explicitly rather than hiding it.

---

# Part 1 — Clean UI

## 1.1 What "clean" actually measures

NN/g's study of minimalist web interfaces is the only widely cited attempt to make the word
measurable. It counted characteristics present in at least 75% of interfaces classed as minimalist:

- **87%** contained no graphic element that served no obvious purpose.
- **96%** used flat patterns/textures instead of skeuomorphism — and NN/g notes this was "often
  ineffective", i.e. flatness alone did not make the design good.
- Minimalism correlated with **fewer elements**, not with **less structure**.

The useful conclusion is not "remove things". It is:

> **CU-01 — Every visible element must answer "what does this do for the task?" If the answer is
> "it fills the space", delete it. If the answer is "it makes the structure legible", keep it.**

That distinction is why a screen can be empty and still cluttered (floating decorative orbs, hairline
boxes with nothing in them, three competing "quiet" greys), and why a dense console can be clean.

### The four things that make an interface read as clean

Cleanliness is produced by **reduction of decision load**, not by removal of pixels:

| Lever | What it does | Failure mode when overdone |
| --- | --- | --- |
| **Alignment** | One vertical spine, one set of edges; the eye stops searching | Everything centred → no spine at all |
| **Hierarchy** | Exactly one thing is first; the rest recede in a known order | "All quiet" → nothing is first |
| **Repetition** | Same row height, same radius, same 8 pt rhythm | Uniformity → no grouping, no emphasis |
| **Restraint** | One accent, one glow, one hero | Zero emphasis → screen feels dead, not calm |

Alignment and repetition are the two that do the heavy lifting and the two most often skipped in
"minimal" design, because they are invisible when correct.

## 1.2 Density: the number nobody sets

Two competing conventions:

- **Apple**: comfortable spacing, `44 pt` minimum control, `12 pt` padding around bezelled elements,
  `24 pt` around bezel-less ones, and text `17 pt` default / `11 pt` minimum on iOS.
- **Material**: `8 dp` grid (`space100 = 8 dp`), `48 × 48 dp` touch targets with `8 dp` between them,
  compact-screen margin `16 dp`, 4-column grid below 600 dp.

**CU-02 — Density is a deliberate per-archetype decision, not a global setting.** A list row may be
dense (56–64 dp); a decision row may not (needs consequence text and a 44 dp target). Material warns
directly against raising density in focused tasks and in alerts/dialogs.

**CU-03 — Spacing comes from one scale.** `4, 8, 12, 16, 20, 24, 32, 40, 56, 72`. No `13`, no `18`.
An interface with three near-identical gaps (14/16/18) looks subtly wrong in a way users cannot name
and reviewers cannot fix.

**CU-04 — Vertical rhythm beats pixel-perfect padding.** Rows align to a shared baseline and a shared
height; the eye reads the column, not the boxes. This is what makes a list of 40 items feel calm.

## 1.3 Contrast budget (the clean-UI rule that is really an attention rule)

Clean UI is not low contrast. It is **few, deliberate contrasts**.

**CU-05 — At most three levels of text emphasis per screen.** Primary, secondary, meta. A fourth
("quaternary grey") is always a sign the hierarchy was never decided.

**CU-06 — At most one accent per screen at a time.** If the accent is on the primary action, it is not
also on the selected tab, the badge, the icon and the border.

WCAG sets the floor, not the target: `4.5:1` body text, `3:1` large text (SC 1.4.3), `3:1` for
non-text UI and meaningful graphics (SC 1.4.11). Meeting 4.5:1 with five different greys is compliant
and still looks like a spreadsheet.

## 1.4 Typography: the highest-leverage clean-UI decision

Typography is where "premium" is actually won, and it is measurable:

| Rule | Number | Source |
| --- | --- | --- |
| Body line length | 45–90 chars; 50–75 for reading; **66 ideal** | USWDS; Baymard; Bringhurst |
| Line height, long text | ≥ 1.5 × size | USWDS; WCAG-adjacent practice |
| Line height, headings (1–2 lines) | 1.0–1.35 | USWDS |
| Line height, UI labels/buttons | 1.0–1.2 | USWDS |
| Minimum body size (mobile) | 16 sp / 17 pt | Apple (17 pt default) |
| Absolute minimum text | 11 pt | Apple |
| Flush left | required for blocks > 2 lines | USWDS, RGD |

**CU-07 — Body copy never exceeds 62–66 characters at reading size.** Wider lines lose the return
sweep; narrower ones break phrasing. This is the single cheapest readability win and it is entirely
invisible in a mockup review.

**CU-08 — No letter-spacing on lowercase body text; tracking only on caps-labels.** Tracking body text
is the fastest way to look like a boutique that has never set a paragraph.

**CU-09 — Numbers get tabular figures.** Any list with counts, money, durations or times will jitter
on update otherwise, and jitter reads as "cheap" even when the user cannot say why.

**CU-10 — One display element per screen, and display type never labels a control.** A condensed caps
headline is a *statement*; a button is a *control*. Mixing them makes the interface feel like a poster
you cannot press.

## 1.5 Depth and material

Material 3 replaced "shadow at every level" with **tonal elevation**: a handful of levels, surfaces
distinguished by tone, shadows only when needed to separate from a busy background. Two consequences
worth copying:

**CU-11 — Depth is a small finite set of levels, not a shadow library.** Three or four levels, each
with one meaning. If level 2 can appear inside level 2, the language has already failed.

**CU-12 — Separation must survive without shadow.** On a black field there is no darker pixel, so
separation comes from a hairline, a tonal step, or a bloom — and the design must still read with all
shadows set to zero.

**CU-13 — Glass without an edge is a smear.** A blur alone does not communicate a material; the
1 px gradient border plus the inner top highlight does. Test the component with the blur switched off:
if it stops reading as a surface, the material was never designed.

## 1.6 Clean-UI anti-patterns (each one observed in "premium" mobile apps)

| # | Anti-pattern | Why it fails |
| --- | --- | --- |
| 1 | All-quiet hierarchy (no primary) | Calm becomes unreadable; user scans everything |
| 2 | Grey-on-grey text to "reduce noise" | Fails 4.5:1; reads as disabled |
| 3 | Icon-only navigation without labels | Recognition collapses; see UX-21 |
| 4 | Decorative motion loop | Steals the only moving thing's meaning |
| 5 | Centred everything | Destroys the spine; scanning slows |
| 6 | Radius inconsistency (12/14/16) | Reads as sloppy, never as intentional |
| 7 | Three near-identical greys | Looks like an unfinished token set |
| 8 | Glass on glass on glass | No legible layer order |
| 9 | Full-bleed hero that pushes the task below the fold | Beauty at the cost of the job |
| 10 | White text at 12 sp on pure black | Halation; see §7.1 |

---

# Part 2 — UX

## 2.1 Response time: the three limits everything else is built on

Miller's thresholds, popularised by Nielsen and unchanged for decades:

| Limit | User experience | Design obligation |
| --- | --- | --- |
| **0.1 s** | Feels instantaneous, "I did that" | Press states, toggles, selection, typing echo. No spinner. |
| **1.0 s** | Flow of thought intact, but the delay is noticed | Navigation, tab switch, list load. No spinner needed; do not block input. |
| **10 s** | Attention survives | Progress + cancel. Beyond 10 s the user's context is gone. |

**UX-01 — Feedback is owed at 100 ms, not at completion.** Acknowledge the tap immediately, then
resolve. The acknowledgement may be a press state, an optimistic row, or a skeleton — never a blank.

**UX-02 — Anything over 1 s needs a shape, not a spinner.** A skeleton that matches the incoming
layout preserves spatial memory; a centered spinner destroys it and makes the wait feel longer.

**UX-03 — Anything over 10 s needs progress, cancel, and the ability to leave.** A long agent run must
survive backgrounding; returning to the app must show the outcome, not restart the wait.

**UX-04 — Optimistic UI only where reversal is cheap and visible.** A sent message can be optimistic.
A payment, a send-to-unknown-recipient, or an approval cannot.

## 2.2 Targets and reach

| Source | Value | Note |
| --- | --- | --- |
| Apple | 44 × 44 pt hit region | Default control 44; floor 28 |
| Material | 48 × 48 dp target, 8 dp apart | Target may exceed the visual |
| WCAG 2.2 AA (2.5.8) | 24 × 24 CSS px | With spacing/essential exceptions |
| WCAG 2.2 AAA (2.5.5) | 44 × 44 CSS px | Fewer exceptions |
| BBC | 7–10 mm | Physical-size framing |

**UX-05 — Design at 44–48 dp; treat 24 px as the legal floor, never the design target.** The number
that matters is the *hit frame*, which may be larger than the glyph. A 20 dp icon inside a 44 dp frame
is correct; a 28 dp chip with a 28 dp frame is not.

**UX-06 — Spacing between targets is part of the target.** Roughly 8 dp between neighbouring targets;
Apple suggests ~12 pt around bezelled controls. Adjacent destructive actions need more.

**UX-07 — Interactive things live low and central; content lives high.** Hoober's 1,333 field
observations: 49% one-handed, 36% cradled, 15% two-handed; ~75% of interactions are thumb-driven. The
bottom third is easy, the middle comfortable, the top edge a stretch, the top far corner the worst
place on the screen.

**UX-08 — Do not put the primary action in a top corner.** Put navigation and secondary routes there.
If a top-right action is unavoidable, give it an oversized hit frame and a duplicate path lower down.

**UX-09 — Respect safe areas and the keyboard.** Nothing tappable under the home indicator, the
Dynamic Island, or the IME. A composer that hides behind the keyboard is a failed screen, not a
layout bug.

## 2.3 Navigation and wayfinding

**UX-10 — Persistent, labelled destinations, ≤ 5.** More than five bottom destinations forces
guesswork; fewer than three usually means one destination is doing two jobs.

**UX-11 — Back must always mean "undo my navigation", never "lose my work".** Editors guard with an
explicit unsaved-changes decision; they never rely on the back gesture to be safe.

**UX-12 — Preserve scroll position and input on return.** Re-entering a list at the top after viewing a
detail is the most common "this app hates me" moment in mobile software.

**UX-13 — The current location is stated in words, not just an icon state.** A selected tab is a
colour/shape change plus a title in the header. Never position alone.

**UX-14 — Deep entry points must reconstruct a back stack.** Opening a chat from a notification and
pressing back must land somewhere sensible, not exit the app.

## 2.4 Forms (the most evidence-backed section of this document)

Baymard's checkout corpus is large-sample and unusually specific:

| Finding | Number | Rule |
| --- | --- | --- |
| Multicolumn forms cause skipped/misread fields | 16% of sites still do it | **UX-15 — single column, always** |
| Sites marking both required *and* optional fields | 14% desktop, 6% mobile | **UX-16 — mark both, explicitly** |
| Sites with no inline validation | 31% | **UX-17 — validate inline, on blur** |
| Fields actually needed for checkout | ~8; average is 11.3 | **UX-18 — delete fields before designing them** |
| Field width vs expected input | mismatch causes "did I misunderstand the label?" | **UX-19 — width encodes expected length** |

**UX-20 — Labels above fields, persistent.** Placeholder-as-label is banned: it vanishes exactly when
the user needs to check what the field was.

**UX-21 — Validate after the field is finished, not while typing, and never on focus.** Premature
validation is classed as a hostile pattern. The exception is a genuinely error-prone field (password
rules, API key format) where a live checklist prevents a wrong submit.

**UX-22 — Errors sit next to the field, in a sentence, with the fix.** Not a toast at the top, not a
code, not "Invalid input". The message must name the problem and the repair.

**UX-23 — Never block paste; never clear a field to "help".** Both are common in mobile forms and both
cost more than they save.

**UX-24 — Autofill and keyboard type are part of the design.** Correct `textContentType` /
`autoComplete` / `keyboardType` is worth more than any visual polish on a form.

**UX-25 — Progressive disclosure, not hidden requirements.** Show what the current step needs; reveal
the rest when the answer makes it relevant. Never hide a required field until submit.

**UX-26 — Destructive and irreversible actions are not the default button.** Confirm with the
consequence in the label ("Delete 3 tasks"), not with "OK".

## 2.5 Feedback, errors, empty and unknown states

**UX-27 — Error severity picks the surface.** Inline message for a field; inline banner for a
non-blocking warning; modal only when the user cannot continue. Material explicitly warns against
raising density in alerts and dialogs; the same logic applies to using a dialog for something small.

**UX-28 — An empty screen must say which empty it is.** "No tasks today" ≠ "still loading" ≠ "search
returned nothing" ≠ "you don't have access". Each needs different words and a different action.
NN/g: with no message, users refresh repeatedly because they cannot tell "none" from "broken".

**UX-29 — An empty state offers one next step, not a menu.** Carbon: do not cover multiple options in
one empty state; pick the most important.

**UX-30 — Never render "0" for "unknown".** A count you have not received is unknown, and the UI must
look unknown (see `02` §4). Rendering 0 is a false statement, not a placeholder.

**UX-31 — Unknown outcome is its own state with its own primary action.** When a send/approval may or
may not have landed, the primary action is *Check status*, not *Retry*. Retry on an unknown outcome is
how duplicates are born.

**UX-32 — Undo beats confirm.** A confirm dialog taxes every user to protect against a minority; an
undo toast protects the same users and costs one tap only when needed. Use confirm only where undo is
impossible (money, deletion of others' data, external side effects).

## 2.6 Cognitive load

**UX-33 — Recognition over recall.** Keep the options visible; do not require the user to remember a
code, a name, or a previous screen's value.

**UX-34 — Chunk by task, not by field type.** Five grouped steps beat one 20-field page and beat
twenty one-field screens. Progressive disclosure is a split decision: get the initial/secondary split
right *and* make the path to the secondary obvious.

**UX-35 — Defaults are content.** A pre-filled sensible default is worth more than an explanation. But
a default that is wrong for 30% of users is a trap; show what was assumed and let it be changed in one
tap.

**UX-36 — One decision per screen when the decision has consequences.** Consequence first, then the
choice, then the confirm. Multi-approve batches obscure the consequence of the batch.

**UX-37 — Long content gets a summary line and a full view.** Do not truncate the information the user
must judge; truncate the *preview* and make the full text one tap away.

## 2.7 Motion

| Rule | Value | Source |
| --- | --- | --- |
| Micro-feedback (press, toggle, check) | ~100 ms | NN/g |
| Menus, sheets, modals | 200–300 ms | NN/g; Material medium1–2 |
| Large traversal | up to ~400 ms | NN/g |
| 500 ms+ | feels like a drag | NN/g |
| Exits | faster than entrances (≈ 2/3) | Material; NN/g |
| Entry easing | decelerate (fast out, soft landing) | Material; NN/g |

**UX-38 — Motion explains a change of state; it never decorates one.** If removing the animation loses
no information, it is decoration and should be removed or reduced.

**UX-39 — One looping animation per screen, maximum.** A loop is a claim on attention; multiple loops
cancel each other and read as a screensaver.

**UX-40 — Reduced motion is tiered, not all-or-nothing.** Keep opacity and immediate state changes;
drop travel, scale, parallax and stagger. The user must still receive every piece of information.
(WCAG 2.3.3 covers motion triggered by interaction.)

**UX-41 — Never encode meaning in motion alone.** "It flashed, therefore it saved" fails for anyone
who looked away, and for anyone with reduced motion.

## 2.8 Accessibility baseline (the part that is not optional)

| Criterion | Level | Requirement in practice |
| --- | --- | --- |
| 1.4.3 Contrast (Minimum) | AA | 4.5:1 text; 3:1 large text |
| 1.4.11 Non-text Contrast | AA | 3:1 for UI components and meaningful graphics |
| 1.4.12 Text Spacing | AA | Layout survives 1.5 line-height, 2em paragraphs, 0.12em letter, 0.16em word spacing |
| 1.4.4 Resize Text | AA | 200% without loss |
| 2.5.8 Target Size (Minimum) | AA | 24 × 24 CSS px |
| 2.5.5 Target Size (Enhanced) | AAA | 44 × 44 CSS px |
| 2.3.3 Animation from Interactions | AAA | Interaction-triggered motion can be disabled |
| 1.4.8 Visual Presentation | AAA | ≤ 80 chars/line; space-and-a-half available |

**UX-42 — Every icon-only control has a spoken label, and every status announces its word.** Not its
colour, not its shape, not "image".

**UX-43 — Focus is visible on every surface, including on silver and on glass.** A 2 px ring with a
2 px offset, in a colour that is legible against both the fill and the page.

**UX-44 — Reading order equals visual order; sticky bars come last in the tree but are reachable.**
Otherwise a screen reader user hears the confirm button before the consequence.

**UX-45 — Test at 200% text with the longest real string.** Not "Lorem ipsum". Layouts break on real
Khmer, German and long email addresses.

## 2.9 Content and tone

**UX-46 — Plain language, no error codes in the message body.** Codes go in a copyable details block
for support, never in the sentence the user must understand.

**UX-47 — Buttons name the outcome.** "Send to Priya" beats "Submit"; "Approve 2 payments" beats "OK".

**UX-48 — Never blame the user.** "That code has expired" not "You entered an invalid code".

**UX-49 — No emoji as iconography, no fake numbers, no invented social proof.** This is a trust rule
before it is a style rule.

---

# Part 3 — Where clean and usable conflict

This is the section that determines whether the plan survives contact with real screens.

| # | Conflict | Clean says | Usable says | Ruling |
| --- | --- | --- | --- | --- |
| 1 | **Minimalism vs discoverability** | Fewer elements, fewer labels | Recognition needs visible affordances | **Label the primary paths; hide only secondary ones.** Every icon-only control that is not universally understood (search, back, close, share) gets a word. |
| 2 | **Monochrome vs status** | No colour, one accent | Status must never be colour alone | **Monochrome wins, and is stricter**: status is icon + shape + word (`02` §4). WCAG asks "not colour alone"; we go further. |
| 3 | **Glass vs contrast** | Translucent, layered | 4.5:1 against the *composited* pixels | **Compute contrast after compositing.** Blur over a photo is a variable background; the text layer needs its own scrim. |
| 4 | **Pure black vs halation** | OLED-deep black | Very high contrast smears for astigmatic readers | **Pure black is allowed only with a non-white text colour and a 14 sp floor** (§7.1). |
| 5 | **Display type vs legibility** | Big condensed caps | Caps reduce word-shape cues; condensed reduces spacing | **Display type is a statement, never a label or a paragraph.** ≤ 10 words, one per screen. |
| 6 | **Skeleton vs honest spinner** | Skeleton looks designed | Skeleton lies about content that may not arrive | **Skeleton only when the layout is known**; otherwise a quiet inline state with words. |
| 7 | **Progressive disclosure vs hidden cost** | Show less | Hidden requirements feel like a trap | **Disclose anything that changes the price, the recipient, or the consequence.** |
| 8 | **Density vs target size** | Fit more | 44 dp minimum | **Target size wins.** Reduce content per row before shrinking the row. |
| 9 | **Motion vs speed** | Animated, premium | Every animation is a delay | **Cut duration before cutting clarity.** 100–300 ms, exits faster, nothing over 400 ms for a routine change. |
| 10 | **Silence vs trust** | No chrome, no badges | The user needs proof the agent did the thing | **Show the receipt.** Timestamp, status word, and what changed — small, but present. |

---

# Part 4 — The token sheet (all numbers in one place)

| Token | Value | Applies to |
| --- | --- | --- |
| Target | 44 × 44 dp (48 preferred), 8 dp apart | All interactive |
| Legal floor | 24 × 24 px | WCAG AA, not a design target |
| Body contrast | ≥ 4.5:1 | Text |
| Large text contrast | ≥ 3:1 (≥ 24 px, or 19 px bold) | Text |
| Non-text contrast | ≥ 3:1 | Icons, borders, focus, chart marks |
| Text size floor | 11 pt absolute; 14 sp for information | Any text |
| Reading measure | 62–66 chars (hard cap 75–80) | Paragraphs |
| Line height | 1.5 long text; 1.0–1.35 headings | Text |
| Spacing scale | 4/8/12/16/20/24/32/40/56/72 | All layout |
| Screen margin | 20 dp (16 dp is the Material compact minimum) | All screens |
| Radius set | 14 field · 20 card · 28 sheet · full pill | Components |
| Hairline | 1 physical px | Dividers |
| Feedback | 100 ms | Press/toggle |
| Transition | 220 ms base, 320 ms sheet, exits ≈ 2/3 | Navigation |
| Instant limit | 0.1 s | Perceived causality |
| Flow limit | 1.0 s | Navigation stays fluid |
| Attention limit | 10 s | Progress + cancel |
| Emphasis levels | 3 max per screen | Hierarchy |
| Accents | 1 at a time | Colour |
| Loops | 1 per screen | Motion |
| Destinations | ≤ 5, labelled | Navigation |

---

# Part 5 — Mapping to STEER screens

Only screens that exist in `SCREEN-MAP.md`; no features are invented here.

## 5.1 Today (S11)

- The hub question is the one display element (CU-10). Everything else is `title`/`subtitle`.
- The three "what needs you" cards must each be **one decision with a consequence**, not three
  decorative tiles (UX-36). Card height ≥ 96 dp so the consequence line survives 200% text (UX-45).
- If the list is empty, say *which* empty (UX-28) and offer one action (UX-29).
- If a count is unknown, render unknown, never 0 (UX-30).

## 5.2 Chat (S16)

- Composer sits in the thumb zone with the keyboard inset handled (UX-07/09).
- Optimistic send is allowed, but a failed *or unknown* send is its own row state with Check status as
  the primary action (UX-04/31).
- Long agent output: summary line + full view (UX-37); never truncate the part being judged.
- The transcript must be readable at 200% without the composer covering the last message (UX-45).

## 5.3 Approval detail (S20)

- One decision per screen; consequence first, confirm last (UX-36).
- No "Approve all" (from `06`): a batch hides consequence and is a UX-36 failure by construction.
- The confirm button names the outcome and the count (UX-47).
- Denial/approval is irreversible in the external world: this is a legitimate confirm case (UX-32),
  but the dialog states the consequence, not "Are you sure?".

## 5.4 Voice (S99)

- The orb is the only loop (UX-39) and the only continuous motion; reduced-motion converts it to a
  static frame with a capped alpha pulse (UX-40).
- Listening state is announced in words, not by amplitude alone (UX-41/42).
- Transcript hands off to the S16 composer for editing — voice is an input method, not a separate
  inbox.

## 5.5 Lists and directories (Contacts S46, Drafts S79, Tickets S55)

- 56–64 dp rows, 44 dp trailing target, one secondary line (CU-02, UX-05).
- Scroll position preserved on return (UX-12).
- Empty, filtered-empty and permission-empty are three different states (UX-28).

## 5.6 Editors (N05, S15, S71)

- Single column, labels above, both required and optional marked, inline validation on blur
  (UX-15/16/17/20/21).
- Sticky action bar is last in the accessibility tree but reachable (UX-44).
- Unsaved guard is explicit; back never silently discards (UX-11).

## 5.7 Consoles (Admin S92, Reports S90, Gradebook S83)

- Density is legitimate here (CU-02) — but targets stay ≥ 44 dp and text ≥ 14 sp.
- Tabular numerals, right-aligned numbers, left-aligned labels (CU-09).
- Filters announce the active set in words; a filtered empty is not an empty (UX-28).

---

# Part 6 — Review checklist (pass/fail, no opinions)

A screen is not reviewable until it can answer all of these. Failing any **bold** item blocks the
screen; the rest are fixes.

**Visual**
1. **Exactly one primary element.**
2. **≤ 3 text emphasis levels.**
3. **Spacing values all from the scale.**
4. **One accent at a time.**
5. Body measure ≤ 66 chars.
6. Radii from the set; hairlines exactly 1 px.
7. Layout still reads with all shadows removed.
8. Glass still reads with blur removed.

**Interaction**
9. **Every target ≥ 44 dp, ≥ 8 dp apart.**
10. **Every state has a word** (loading / empty / error / unknown / done).
11. **Feedback visible within 100 ms of every tap.**
12. **Any wait > 1 s has a shape; any wait > 10 s has progress + cancel.**
13. Back never destroys work.
14. Scroll and input preserved on return.
15. Unknown outcome ≠ retry.

**Forms**
16. **Single column, labels above, required and optional both marked.**
17. **Error is adjacent, in a sentence, with the fix.**
18. No validation before blur (except live requirement checklists).
19. Field width matches expected input.
20. Correct keyboard and autofill metadata.

**Accessibility**
21. **Text ≥ 4.5:1 against composited background.**
22. **Non-text ≥ 3:1.**
23. **Icon-only controls have labels; status announces its word.**
24. **Layout survives 200% text with the longest real string.**
25. Focus visible on every surface.
26. Reduced motion keeps all information.
27. Reading order = visual order.

**Trust**
28. **No fabricated numbers, ratings or social proof.**
29. **No emoji as iconography.**
30. **Every consequential action states its consequence before it happens.**

---

# Part 7 — Where this research departs from my own plan

Honesty is more useful than consistency. These are the four places `01`–`07` knowingly diverge from
the consensus above, with the mitigation each one requires.

## 7.1 Pure black instead of `#121212`

Material recommends a dark grey base (`#121212`) for three stated reasons: shadows are visible on grey,
text on grey strains less than text on black, and grey leaves room for lighter elevated surfaces.
Independent practice adds a fourth: on OLED, pure black pixels switch off and can **smear** when light
content scrolls across them.

My plan uses `#000` deliberately (OLED depth, single-bloom language). That is a departure, and it is
only defensible with all four of these:

1. **Text is not pure white.** `text-hi` is `#F5F6F7`, not `#FFFFFF` — halation is a function of
   contrast, not of blackness alone.
2. **A 14 sp floor for information; 12 sp only for non-essential meta.** Small white-ish text on black
   is where halation actually bites.
3. **Depth never depends on shadow.** Separation is hairline + alpha step + bloom (CU-12).
4. **Scrolling surfaces need an explicit smearing test on a real OLED device.** If list scrolling shows
   trails, the affected surface moves to `rgba(255,255,255,0.03)` over black — which is enough to keep
   pixels on.

This should be re-tested on hardware, not argued about in a document. If it fails, the fallback is a
`#0A0A0B` base, not a redesign.

## 7.2 Glass as a designed material, not a blur

Platform guidance does not cover glass at all; the "liquid glass" idiom is recent and its accessibility
story is still being written. My rule (`01` §5) is stricter than the trend: five layers, and a complete
no-blur Android rendering. The research supports the instinct — contrast must be computed on
composited pixels — but there is no standard to cite, so this stays a **design decision under test**,
not a best practice.

## 7.3 Monochrome status

WCAG requires "not colour alone". My plan removes colour from status entirely and uses icon + shape +
word. This is a superset of the requirement and a genuine usability risk in one direction: fewer
redundant channels. It survives only if the *word* is always present and the shapes are unmistakable
at a glance (filled = terminal, outline = pending, dashed = unknown). If a screen ever relies on shape
alone, it violates both the plan and the standard.

## 7.4 Display type at hero scale

Bebas Neue is caps-only and single-weight. Caps slow word recognition and the face has no lowercase
cues, so it cannot carry any text the user must parse under time pressure. The plan already restricts
it to one statement per screen and bans it from controls; the research makes the reason explicit: it
is a poster face, and posters are not interfaces.

---

# Part 8 — What this changes in `01`–`07`

Small, additive, no restructuring:

| Doc | Change | Why |
| --- | --- | --- |
| `01` §7 | Add "contrast computed on composited pixels" and the OLED smearing test to the a11y table | CU-12/13, §7.1 |
| `01` §6 | Add exit durations (≈ 2/3 of entry) explicitly | UX-38, Material |
| `02` §4 | State that an unknown count is never rendered as `0` | UX-30 |
| `03` S11 | Empty state must name which empty it is; one action only | UX-28/29 |
| `03` S16 | Failed vs unknown send are separate rows; unknown → Check status | UX-31 |
| `04` editors | Single column, labels above, both required/optional marked, blur validation | UX-15/16/17/20/21 |
| `06` | Confirm dialogs must state consequence in the button label | UX-26/47 |
| `07` | Add the Part 6 checklist as the sample-sheet review gate | Part 6 |

Nothing here requires code, and nothing here changes the 111 screen IDs or the ownership boundaries.

---

## Sources

**Normative**
- W3C, *Web Content Accessibility Guidelines (WCAG) 2.2*, W3C Recommendation, 12 Dec 2024 —
  <https://www.w3.org/TR/WCAG22/> (SC 1.4.3, 1.4.4, 1.4.8, 1.4.11, 1.4.12, 2.3.3, 2.5.5, 2.5.8)
- W3C WAI, *Understanding SC 2.5.8 Target Size (Minimum)* —
  <https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html>

**Platform**
- Apple, *Human Interface Guidelines — Buttons* (44 × 44 pt hit region) —
  <https://developer.apple.com/design/human-interface-guidelines/buttons>
- Apple, *HIG — Accessibility* (default/minimum control and type sizes; 12 pt / 24 pt padding) —
  <https://developer.apple.com/design/human-interface-guidelines/accessibility>
- Apple, *HIG — Layout* (safe areas, guides, margins) —
  <https://developer.apple.com/design/human-interface-guidelines/layout>
- Google, *Material Design 3 — Designing: structure / target sizes* (48 dp, 8 dp spacing) —
  <https://m3.material.io/foundations/designing/structure>
- Google, *Material Design 3 — Spacing* (`space100 = 8 dp`) —
  <https://m3.material.io/m3/pages/spacing>
- Google, *Material Design 3 — Elevation* (tonal elevation, limited levels) —
  <https://m3.material.io/styles/elevation>
- Google, *Material Design 2 — Dark theme* (`#121212`, 15.8:1, OLED smearing caution) —
  <https://m2.material.io/design/color/dark-theme.html>
- Google, *Material Design 3 — Easing and duration* (duration tokens) —
  <https://m3.material.io/styles/motion/easing-and-duration/tokens-specs>
- Google, *Material Design 2 — Speed* (exit faster than entry) —
  <https://material.io/design/motion/speed.html>

**Large-sample research**
- Baymard Institute, *Form Field Usability: Avoid Extensive Multicolumn Layouts* —
  <https://baymard.com/research-articles/avoid-multi-column-forms>
- Baymard, *Usability Testing of Inline Form Validation* (31% have none) —
  <https://baymard.com/research-articles/inline-form-validation>
- Baymard, *E-Commerce Checkouts Need to Mark Both Required Fields and Optional Fields Explicitly*
  (14% desktop / 6% mobile) — <https://baymard.com/research-articles/required-optional-form-fields>
- Baymard, *Checkout Optimization: Minimize Form Fields* (8 needed vs 11.3 average) —
  <https://baymard.com/research-articles/checkout-flow-average-form-fields>
- Baymard, *Form Field Usability: Matching User Expectations* (field width) —
  <https://baymard.com/research-articles/form-field-usability-matching-user-expectations>
- Baymard, *Readability: The Optimal Line Length* (50–75 chars) —
  <https://baymard.com/research-articles/line-length-readability>
- S. Hoober, *How Do Users Really Hold Mobile Devices?* (n = 1,333; 49/36/15) —
  <https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php>
- A List Apart, *How We Hold Our Gadgets* (thumb zone, bottom-centre dominance) —
  <https://alistapart.com/article/how-we-hold-our-gadgets>
- NN/g, *The Characteristics of Minimalism in Web Design* —
  <https://www.nngroup.com/articles/characteristics-minimalism>

**Expert synthesis**
- NN/g, *Response Time Limits* (0.1 / 1 / 10 s) —
  <https://www.nngroup.com/articles/response-times-3-important-limits>
- NN/g, *Executing UX Animations: Duration and Motion Characteristics* (100–500 ms) —
  <https://www.nngroup.com/articles/animation-duration>
- NN/g, *10 Usability Heuristics for User Interface Design* —
  <https://www.nngroup.com/articles/ten-usability-heuristics>
- NN/g, *Error-Message Guidelines* —
  <https://www.nngroup.com/articles/error-message-guidelines>
- NN/g, *10 Design Guidelines for Reporting Errors in Forms* —
  <https://www.nngroup.com/articles/errors-forms-design-guidelines>
- NN/g, *Fewer Guesses, More Success: 4 Principles to Reduce Cognitive Load in Forms* —
  <https://www.nngroup.com/articles/4-principles-reduce-cognitive-load>
- NN/g, *Progressive Disclosure* — <https://www.nngroup.com/articles/progressive-disclosure>
- NN/g, *Memory Recognition and Recall in User Interfaces* —
  <https://www.nngroup.com/articles/recognition-and-recall>
- NN/g, *Designing Empty States in Complex Applications: 3 Guidelines* —
  <https://www.nngroup.com/articles/empty-state-interface-design>
- NN/g, *Dark Mode: How Users Think About It and Issues to Avoid* —
  <https://www.nngroup.com/articles/dark-mode-users-issues>
- USWDS, *Typography* (measure, line height) — <https://designsystem.digital.gov/typography>
- Carbon Design System, *Empty states* —
  <https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states>
- Superhuman, *How to design delightful dark themes* (smearing, halation, `#010101`) —
  <https://blog.superhuman.com/how-to-design-delightful-dark-themes/>
- Addy Osmani, *Modern Touch-Friendly Design* (centre preference, grip variance) —
  <https://addyosmani.com/blog/touch-friendly-design>

**Notes on use:** Baymard's numbers are e-commerce checkout samples; the *mechanisms* (single column,
labels above, both required/optional, blur validation) transfer to any multi-field form, but the
percentages should not be quoted as STEER-specific. Hoober's grip percentages are from 2013 and are
directionally stable, not a law; the safe conclusion is "bottom is easier than top", not "49%".
