# 07 — Sample screens: Today, Chat, Voice, Approval

Four screens, because they carry the four jobs the product must do: **decide**, **ask**, **talk**,
**approve**. Each is described as structure → measurements → words → states, so it can be built
without a mockup and diffed against Codex's and Antigravity's versions.

The composition borrows one thing from the amber reference: *a dark field, one glow, a large question,
and controls that recede toward the bottom*. It borrows none of its colour, none of its invented
autonomous-agent content, and none of its suggestion-chip rows.

---

## 1. Today (S11)

```
┌────────────────────────────────────────────┐
│  Good evening                    ⌕    ◔ 2  │   ← 20 px margins, 40 px targets
│                                            │
│  WHAT NEEDS                                │   ← display-l, caps, 40/44
│  YOU TODAY?                                │      (Bebas Neue)
│                                            │
│  ┌──────────────┐┌──────────────┐┌─────── │   ← horizontal card row,
│  │ Approve      ││ Check-in     ││ All to │      3rd card clipped by 8 px
│  │ Post to      ││ 2 days left  ││ tools  │
│  │ Instagram    ││ Reconnect to ││        │
│  │ [Review]     ││ keep offline ││        │
│  └──────────────┘└──────────────┘└─────── │
│                                            │
│  Today                                     │   ← title 22/28
│  09:00  Standup            · 4 people      │   ← 64 dp rows, hairline
│  13:30  Invoice review     · due           │
│  18:00  Call Aisha         · 30 min        │
│  See all                              →    │
│                                            │
│  Tasks                          3 open     │
│  ☐  Send the quote to Daniel               │
│  ☐  Confirm Saturday delivery              │
│                                            │
│  ┌────────────────────────────────────────┐│
│  │ Ask STEER anything…             ◉   ↑  ││   ← level-2 composer, 56 dp
│  └────────────────────────────────────────┘│
│   ◐ Today   ◇ Chat   ◇ Approvals  ◇ Shop  ◇ Me │
└────────────────────────────────────────────┘
```

Measurements: 20 px side margin; display-l at 40/44 with 12 px above and 20 px below; card row 208 ×
132 with 12 px gutters and a 20 px radius; rows 64 dp with `line-1` hairlines; composer 56 dp tall,
level 2, 28 px bottom inset above the tab bar.

The glow: one `bloom`, 320 px, centred behind the question, 16% white. It does not animate.

Words: the question is the only caps display text. Section headers are Inter 600 17. Counts are
`micro` chips. Nothing says "AI".

States:
- **clear day** → question becomes "YOU'RE CLEAR." and the card row becomes the All-tools card only;
  a single line underneath: "Nothing is waiting on you."
- **offline** → thin inline bar under the greeting: "Offline until Fri 14:20 · changes send later",
  `text-mid` on `surface-3`, 1 px hairline, no icon screaming.
- **check-in required** → the card row collapses to one full-width card explaining the lease, with the
  one action that fixes it. Everything below is hidden, not greyed — this is a gate, and gates do not
  pretend to be content.
- **running agent** → one live card replaces the first decision card: "Booking your 3pm · step 2 of 5"
  with Stop.

Why this survives the monochrome constraint: the screen has exactly one bright thing (the question +
bloom), one action (composer), and one rhythm (rows). No colour is needed to establish hierarchy,
because there is only one thing to look at.

## 2. Chat (S16)

Structure: nav bar (title "STEER", History, New) → message stream → run strip → composer.

Message styles:
- **Agent**: plain on ink, no bubble, `body` 16/24, max 62 characters per line. Long answers open in a
  document-style card with "Open full answer".
- **User**: right-aligned, `surface-3`, 20 px radius (4 px on the bottom-right), max 78% width.
- **Action strip**: inside the stream, a 1 px hairline row with icon + "Used calendar · created
  'Standup'" + "Open". This is how tool use becomes visible without becoming a log.
- **Approval card**: level 1 card with consequence title, quoted content, two actions. Same component
  as S19, smaller.

Composer (the product's most important 56 dp):
```
┌──────────────────────────────────────────────┐
│  Fast · OpenRouter                        ▾  │  ← honest route, 12 px
│  ┌────────────────────────────────────────┐  │
│  │ Message…                          ⌘  ◉  │  │  ← attach, mic
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```
The route pill is not decoration: with per-user keys, "which key answered" is a user fact, and when
none is set the pill becomes the entry to S28 ("Add a key to chat").

States: streaming (text grows, Stop replaces send) · thinking (three-dot spread, 1.1 s, and the word
"Thinking" for screen readers) · no key (inline card, draft preserved) · offline (send disabled with
"needs a connection"; the draft stays) · 429 (countdown inline) · failed (reason + Retry).

## 3. Voice (S99)

Full-bleed ink. One object: the orb. Everything else recedes to `text-low`.

```
        ┌──────────────────────────────┐
        │                              │
        │            ◍                 │   ← orb, 220 px, the only light
        │         (silver)             │
        │                              │
        │         Listening            │   ← 17/24, text-mid, one word state
        │                              │
        │  "remind me to call the      │   ← live transcript, body-s,
        │   bank before four"          │      text-low, 2 lines max, scrolls
        │                              │
        │   ⌨        ◉ 64px        ✕   │   ← keyboard · mic/stop · close
        └──────────────────────────────┘
```

- Orb: 220 px, five-stop silver ramp, `bloom` behind it, 1 px inner top highlight. Idle 6.5 s breathe;
  listening amplitude-mapped; thinking = a rotating 3 px arc on the rim; speaking = pulse. One object,
  one animation.
- The state word is the accessible signal; the orb is the emotion. A screen-reader user loses nothing.
- After listening: transcript becomes editable text in the composer (S16) rather than a separate
  review screen — one fewer screen, one fewer place a draft can be lost.
- Controls: keyboard (hands the transcript to S16), mic/stop, close. Close with captured speech →
  `Keep transcript / Discard`.
- No "local AI" claim: on-device transcription is not installed, so the copy never implies it.

## 4. Approval (S19 / S20)

Card anatomy, in this order (the order is the design):
1. **Consequence line** — `subtitle` 17/24: "Post this to Instagram story".
2. **The exact content** — quote block: `surface-2`, 1 px left rule at 2 px, `body`; for money, the
   amount in `display-m` with tabular numerals.
3. **Why it needs you** — `body-s` `text-mid`: "Posting to social accounts always needs approval."
4. **Status triple** — Waiting / Executing / Unknown.
5. **Actions** — `[Reject]` outline + `[Approve]` silver fill. On `unknown`, the pair becomes
   `[Check status]` + `[Send again]` (behind confirmation naming the duplicate risk).

S20 detail adds: what it touches (account, recipient, amount), when it was requested and by which run
(link N09), the editable arguments where the tool allows them, and a plain statement of what happens
after approval ("STEER posts it, then shows you the result here").

Deliberately absent: a big green check, a "swipe to approve" gesture, and any batch "Approve all".
Batch approval of consequential actions is exactly how people approve something they did not read.

---

## 5. What each reference contributed, and what was refused

| Reference | Taken (pattern-level) | Refused |
| --- | --- | --- |
| Amber AI agent (user-supplied) | dark field + one bloom; greeting row with two quiet icons; one large question; clipped choice row; bottom composer with model pill; voice view where only the orb is lit | amber palette, molten orb colour, "liquidity pool" agent cards, fabricated capability chips, "core agent parameters" copy |
| Speech/Robin-style orb screens | orb as the single continuous element; label under it; mic as the only primary | blue gradients, waveform bars as decoration |
| Voice UI 2026 | post-recording scrubber concept → used in S82 transcript review instead of voice screen | multi-screen recording setup |
| Dola | model/route pill inside the composer; full-screen voice with timer/pause/close | magenta gradient, image-generator control cluster |
| ROOUNE | 3-metric strip, hairline rows, connected-apps rows | sport-specific data, rings |
| OwlMate / offline study | explicit "works offline / private by design" trust line → adapted to activation + lease copy | mascot, pastel palette |
| Noro | 2-column capability picker for onboarding | mascot, lavender |
| Medical clinic | hero appointment card, quick-access icon row, price CTA | stock photography as a load-bearing element, invented ratings |
| DesignNest | bento hub, hero + scrim + pill CTA, schedule row with pencil | warm taupe palette, serif display |
| DiWander | destination cards with price chip, segmented trip type | cobalt gradients, globe imagery |
| Shoe shop | segmented category with active filled pill; sticky dual CTA; swatch/size selection | mint palette, floating FAB |
| Paywall (lime) | radio-row plan selection with consequence lines; sticky CTA | "55% off" urgency, fake reviews, lime |
| Zentra | two-tone headline, segmented toggle, benefit rows with lock/check | blue glow, "more control" upsell framing |
| AgentAI | hairline-bordered editorial sections, numbered process, per-section labels | red accent, vanity metrics ("230K") |
| Motion in Blur | motion-trail treatment of display type for a launch/empty state only | grain-heavy photography as UI |
| Language coach | locked-progress timeline with taut connecting line; speed chip near mic | gamified mascot, purple gradient |
| KINETIC | mixed-weight headline where one word carries the meaning; huge cropped wordmark | orange accent, cropped type that clips information |
| Welcome gift | gesture affordance (drag) shown with an explicit instruction line | drag-to-claim for anything consequential |
| Icon export | monochrome mark, adaptive layers, silver ramp | PNG-only source (needs an SVG re-draw) |

## 6. Open decisions this plan does not make for the user

1. **Bebas Neue vs Anton** for display: Bebas is caps-only, single weight. If any hero needs lowercase
   or emphasis by weight, Anton (or Archivo) replaces it — decide once, not per screen.
2. **Pure `#000` vs `#0A0A0B`**: pure black is better on OLED and matches the icon's ground; off-black
   gives softer elevation. This plan uses `#000` and gets depth from the bloom.
3. **Glass on Android**: real blur is not available everywhere. Either accept the layered fallback as
   the look, or restrict glass to iOS and use matte surfaces on Android (two looks, one product).
4. **Shop as a tab**: the map keeps five tabs including Shop. If most users never sell, Shop moving
   under All tools frees the tab bar for Messages — a product decision, not a visual one.
5. **Voice router route**: S99 depends on a vision/voice-capable candidate and the user's key. If the
   free candidate is slow, voice needs a stated fallback rather than a spinner.
