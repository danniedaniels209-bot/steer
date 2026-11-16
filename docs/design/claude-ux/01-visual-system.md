# 01 · Visual system: Chrome on Black

The app icon decides the palette: a silver-white three-blade mark on black. So the whole product is black, white and
silver. "Premium" comes from material (glass, chrome, grain, light), type and restraint, never from colour.

## 1. Colour tokens (all achromatic: R = G = B)

### Surfaces (luminance steps, darkest first)
| Token | Value | Use |
|---|---|---|
| `bg/void` | `#000000` | App background, voice screen, splash |
| `bg/raised` | `#0B0B0B` | Page sections, list backgrounds |
| `surface/1` | `#121212` | Cards, sheets (opaque base for glass) |
| `surface/2` | `#1A1A1A` | Inputs, pressed cards, chips |
| `surface/3` | `#242424` | Selected rows, hover/focus fill |
| `line/hair` | `#FFFFFF` at 9% | 1 px card and divider edges |
| `line/strong` | `#5E5E5E` (white at 37%) | Input borders, toggles, focus ring base (3.2:1, meets non-text contrast) |

### Text (white at four strengths, on `#000`)
| Token | Value | Contrast on black | Use |
|---|---|---|---|
| `text/1` | `#FFFFFF` | 21:1 | Titles, primary values |
| `text/2` | `#FFFFFF` at 74% (`#BDBDBD`) | 11.2:1 | Body |
| `text/3` | `#FFFFFF` at 56% (`#8F8F8F`) | 6.4:1 | Secondary, timestamps |
| `text/4` | `#767676` (white at 46%) | 4.6:1 | Placeholders only, never information |

### Chrome (the only "special" material)
`chrome/linear`: 160° gradient `#F5F5F5 → #BDBDBD 38% → #EDEDED 55% → #8A8A8A 100%`.
Used for: the Tri, the primary button's 1 px rim and fill highlight, the active tab indicator, Bebas hero numerals on
special moments (briefing date, sale total). Budget: about 10% of any screen. If two chrome things compete, one becomes
plain white.

### Light
`light/bloom`: one radial white glow, 14% at centre to 0% at 60% radius, placed behind the top of a page (the
"composition" taken from the orange reference). Never more than one bloom per screen. Voice screen: the bloom sits
behind the Tri and follows its state.

**Status never uses colour.** See section 6.

## 2. Typography

| Role | Font | Sizes (px / line) | Rules |
|---|---|---|---|
| Display | **Bebas Neue** (OFL) | 64/60, 44/44, 32/34 | Caps by design. Only for numerals and one- or two-word headings ("TODAY", "₦48,500", "07:42"). Never for controls, sentences, names or anything a screen reader must read case-sensitively (it gets an `accessibilityLabel` in normal case). |
| UI | **Inter** (OFL) | 28/34 title, 20/26 heading, 17/24 body large, 15/22 body, 13/18 caption | All controls, lists, forms, body. Tabular numerals (`tnum`) in tables and money. Weights 400/500/600 only. |
| Voice | **Instrument Serif** italic (OFL) | 30/36, 22/30 | STEER speaking to you: greeting, briefing lead line, onboarding questions, empty-state lines. Max two lines per screen. |
| Code | **JetBrains Mono** (OFL) | 15/22, 13/18 | Pairing codes, join codes, IDs, API keys (masked), receipt numbers. |

Minimum reading size: 15 px body, 13 px caption (captions never carry the only copy of an important fact).
Dynamic type: everything scales to 200%; Bebas headings cap at 150% and wrap rather than truncate.

## 3. Space, shape, layout

- 4 px base grid; page gutter 20 px (16 px under 360 px wide); card padding 16 px; section gap 28 px.
- Radii: card 22, sheet 28 (top corners), input 14, chip 999, button 16, Tri container circle.
- Touch targets: 48 dp minimum; 56 dp in Counter mode; tab bar 64 dp + safe area.
- One primary action per screen (chrome-rimmed white pill, black text). Secondary actions: white text on `surface/2`.
  Destructive actions: white text with a leading "×" or trash glyph and the word, on `surface/2`, never red.

## 4. Glass: "smoked glass", designed for Android first

A glass card is five layers, not a blur value:
1. Fill `surface/1` at 88% (opaque enough to read on any background).
2. 1 px border: top edge `#FFFFFF` 16%, sides and bottom 7% (light from above).
3. Inner top highlight: 1 px line, 24% white, inset 1 px, 60% of the card width, centred.
4. Shadow: `0 18 40 rgba(0,0,0,0.6)`.
5. Grain: 3% monochrome noise texture (static PNG, tiled), so large black areas don't band on cheap screens.

iOS adds `backdrop blur 24` behind layer 1 as an enhancement. Android (no reliable blur in Expo) uses the same five
layers with fill at 94%. Both must pass the same contrast checks. "Reduce transparency" (iOS) or the in-app setting:
fill 100%, grain off.

## 5. The Tri: STEER's living signal

A vector redraw of the icon's three blades (two side blades, one base blade). It appears in three sizes: 20 px (inline,
chat avatar, tab), 64 px (Today header), 200 px (voice screen). Only one animated Tri per screen.

| State | Shape / motion | Where | Screen-reader text |
|---|---|---|---|
| Idle | Still, `text/3` grey | Headers, chat avatar | "STEER, ready" |
| Thinking | Blades rotate 6° in and out, 1.6 s loop; chrome | Chat while a run is working | "STEER is working" |
| Listening | Blades open outward with voice level (0–14 px gap), bloom brightens | Voice chat | "Listening" |
| Speaking | Base blade pulses with output audio | Voice chat, natural voice | "STEER is speaking" |
| Needs you | Right blade lifted 8 px, still, chrome | Today header, tab badge, notification | "STEER needs your decision" |
| Done | Blades close to touch, then rest | Run finished | "Done" |
| Unknown | Base blade drawn as dashed outline | Run/approval with unknown outcome | "Outcome not confirmed" |
| Offline | Outline only, no fill | Header when offline | "Offline" |

Reduced motion: no rotation or pulsing; states change by shape only (lifted blade, dashed blade, outline).

## 6. Status without colour

| Meaning | Glyph | Word always shown |
|---|---|---|
| Done / sent / paid | Filled circle with check | "Done", "Sent", "Paid" |
| Waiting / pending | Outlined circle | "Waiting for you", "Queued" |
| Working / executing | Outlined circle with moving arc (static arc in reduced motion) | "Sending…" |
| Unknown | Dashed circle with "?" | "Not confirmed" |
| Failed / rejected | Circle with "×" | "Failed", "Rejected" |
| Warning / low | Triangle with "!" | "Low stock", "Due today" |
| Off / disabled | Outlined circle with slash | "Off" |

Shape + word, every time. A status is never conveyed by brightness alone.

## 7. Icons

Line icons, 1.75 px stroke, 24 px grid, rounded joins (a free set such as Lucide fits; ISC licence). Filled variant only
for the active tab. Icons never stand alone on unfamiliar actions; they carry a text label or an accessibility label.

## 8. Motion

| Token | Duration | Easing | Use |
|---|---|---|---|
| `tap` | 90 ms | ease-out | Press scale 0.98 |
| `move` | 240 ms | cubic-bezier(0.2, 0.8, 0.2, 1) | Page push, sheet rise |
| `reveal` | 360 ms | same | Cards entering, staggered 40 ms |
| `tri` | 1600 ms loop | sine | Thinking |
| `hold` | 600 ms | linear | Press-and-hold approve ring |

Haptics: light on tab change, success on approval done, warning on rejection or failure. Reduced motion removes
movement but keeps cross-fades of 120 ms.

## 9. Accessibility floors

- Text contrast ≥ 4.5:1 (body text is 11:1); non-text UI ≥ 3:1 (`line/strong` #5E5E5E = 3.2:1 for input borders and toggles; decorative hairlines are exempt).
- Focus ring: 2 px white + 2 px black gap, always visible for keyboard and switch access.
- Every control has a written accessibility label (in the page specs).
- Press-and-hold always has a screen-reader alternative: a two-step "Approve" → "Confirm approve" sheet.
- Time limits: none on reading or deciding; only live quiz rounds have timers, and those are announced.

## 10. Counter mode (shop, UI-only setting)

Targets 56 dp, body 17 px, totals in Bebas 44, one-hand reach (primary actions in the bottom third), barcode button
always visible on Sale. Turn on from Shop › More shop tools › Counter mode, or Me › Display.

## 11. What I took from references, and what I refused

- Orange "AI Agent Mobile App" image: took the big question on the home screen, the horizontal row of next-step cards,
  the bottom composer with model pill and mic, the voice screen with one lit object and the spoken text below it.
  Refused: orange/amber colour, the molten orb, crypto/"tactical trading bot" copy, invented capability chips.
- Silver icon: took the three-blade geometry (the Tri), the silver-on-black material.
- Not taken: any third-party brand layouts beyond these general patterns.
