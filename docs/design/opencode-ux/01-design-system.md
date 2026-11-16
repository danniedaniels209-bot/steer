# 01 — Design system: "Silver on Ink"

One idea holds the whole product together: **an ink-black field with a single silver light source.**
The light source is where the user's attention should be — the voice orb, the hero number, the focused
card, the one primary button. It moves; nothing else glows. Every rule below exists to protect that.

The amber reference gives the *emotional structure* (calm dark field → one warm bloom → big type →
one composer). STEER keeps the structure and replaces the warmth with cool silver, because the app
mark is monochrome and the user has fixed the product to black/white/silver.

---

## 1. Colour: there is no grey, only alpha on black

Do not author grey hex values. Every surface is white at an alpha over `#000`, so cards composite
correctly over photography, gradients and sheets without a second palette.

| Token | Value | Use |
| --- | --- | --- |
| `ink` | `#000000` | App background, OLED-friendly, no elevation by lightness |
| `surface-1` | `rgba(255,255,255,0.03)` | Resting card, list group |
| `surface-2` | `rgba(255,255,255,0.05)` | Raised card, selected row, composer field |
| `surface-3` | `rgba(255,255,255,0.08)` | Sheet body, sticky bar, pressed state |
| `line-1` | `rgba(255,255,255,0.10)` | 1 px hairline dividers |
| `line-2` | `rgba(255,255,255,0.16)` | Card border, focused field |
| `text-hi` | `#F5F6F7` | Titles, body (≈19:1) |
| `text-mid` | `rgba(245,246,247,0.68)` | Secondary body, descriptions (≈9:1) |
| `text-low` | `rgba(245,246,247,0.55)` | Meta, timestamps, hints (≈6.6:1) |
| `text-off` | `rgba(245,246,247,0.38)` | Disabled only — never for information |
| `silver` | `linear-gradient(135deg,#FFFFFF 0%,#E8EAED 28%,#B4B9C0 55%,#7E838B 74%,#DDE0E4 100%)` | Mark, primary CTA fill, selected ring, orb, hero numeral |
| `bloom` | `radial-gradient(closest-side,rgba(255,255,255,0.16),transparent 70%)` | The single light source |

Rules:
1. **Silver budget ≤ 12% of any screen's area.** More than that and the screen reads grey and cheap.
   Silver is for one thing at a time: the mark, or the primary CTA, or the orb — never all three.
2. **Never silver-gradient text below 28 sp.** Gradients break contrast unpredictably at small sizes.
   Hero numerals use it; body never does.
3. **No status colour.** `02` §4 defines status as icon + shape + word. This is stricter than the
   usual WCAG "not colour alone" rule, and it is why monochrome is a feature here, not a limitation.
4. Depth comes from the bloom, the hairline and the shadow — never from lightening the whole surface.

## 2. Typography: three roles, three jobs, no overlap

| Role | Family | Licence | Weights | Where |
| --- | --- | --- | --- | --- |
| Display | **Bebas Neue** (fallback: **Anton**) | SIL OFL 1.1, free to bundle | 1 (regular) | The one question on a hub, big numbers, receipt totals, empty-state statements |
| UI | **Inter** (fallback: system SF / Roboto) | SIL OFL 1.1 | 400 / 500 / 600 | Everything functional: labels, body, buttons, lists, forms |
| Data | **JetBrains Mono** | SIL OFL 1.1 | 400 / 500 | API keys, pairing codes, run logs, IDs, invoice numbers |

Two facts that decide usage, not taste:
- **Bebas Neue is caps-only and single-weight.** There is no lowercase and no bold. It therefore
  cannot be used for anything whose meaning depends on case (codes, filenames, names in a directory)
  and cannot carry emphasis by weight. If a design needs lowercase display type, use **Anton** (also
  OFL, has lowercase) or **Archivo** — decide per surface, not per screen.
- **Inter gives tabular numerals.** All money, counts and times set
  `font-variant-numeric: tabular-nums` so columns do not jump when values change.

Scale (dp/sp; line-height in parentheses):

| Token | Size | Family | Use |
| --- | --- | --- | --- |
| `display-xl` | 56 (52) | Display | One per screen maximum: hero count, "3 approvals", receipt total |
| `display-l` | 40 (44) | Display | The hub question ("What needs you today?") |
| `display-m` | 28 (32) | Display | Section stat, empty-state headline |
| `title` | 22 (28) | Inter 600 | Page title in nav bar, card headline |
| `subtitle` | 17 (24) | Inter 600 | Row primary text, sheet title |
| `body` | 16 (24) | Inter 400 | Default text, message body |
| `body-s` | 14 (20) | Inter 400 | Descriptions, helper text |
| `label` | 12 (16), +0.4 tracking | Inter 500 | Buttons, tabs, chips, field labels |
| `micro` | 11 (14) | Inter 500 | Timestamps, badge counts, legal |
| `mono` | 13 (18) | Mono 400 | Keys, codes, logs |

Rules:
1. **One display element per screen.** Two competing display blocks is the fastest way to look like
   a template. The second-largest thing on a hero is `title`, not `display-m`.
2. Display type never labels a control. A button is always Inter `label`; a display word is never the
   only label of something tappable.
3. Line length ≤ 62 characters at `body`. Numbers right-align in tables; labels left-align.
4. Dynamic type: `body` and above scale to 200%; display type caps at 130% and truncates with "…"
   rather than reflowing a hero into three lines of caps.

## 3. Grid, spacing, radius

- 8 pt base. Spacing tokens: 4, 8, 12, 16, 20, 24, 32, 40, 56, 72.
- Screen margin **20**; gutter **12**; card padding **16**; list row height **64** (min 56).
- Radius: card **20**, sheet top **28**, field **14**, chip/pill **full**, media **20**.
- Icon grid: 20 px for inline, 24 px for nav and primary actions, 1.5 px stroke, rounded joins.
- Hairlines are exactly 1 physical px (`StyleSheet.hairlineWidth`) — never 2, never a 1 dp border.

Layout archetypes (used by every screen in `03`–`05`):

| Archetype | Description | Example screens |
| --- | --- | --- |
| **Hub** | Greeting + display question + one row of clipped choice cards + composer | Today S11, Tools S63 |
| **List** | 64 dp rows, leading icon, primary + one-line secondary, trailing state | Contacts S46, Drafts S79, Tickets S55 |
| **Detail** | Media/hero, title, meta strip, action set, sections | Product N30, Ticket S56, Doc N11 |
| **Editor** | Field stack, sticky bottom action bar, unsaved guard | Task N05, Event S15, Composer S71 |
| **Decision** | One decision per row, consequence first, sticky confirm | Approvals S19, Approval detail S20 |
| **Console** | Dense mono/table, tabs, filters, export | Admin S92, Reports S90, Gradebook S83 |
| **Stage** | Full-bleed black, single subject, controls recede | Voice S99, Call S53, Scan S18 |

## 4. Elevation: four levels, one language

| Level | Treatment | Use |
| --- | --- | --- |
| 0 | flat on `ink`, separated by `line-1` | Lists, sections |
| 1 | `surface-1` + `line-1` 1 px | Cards, groups |
| 2 | `surface-2` + gradient border (top 16% → bottom 6%) + shadow `0 12px 40px rgba(0,0,0,.55)` | Sheets, sticky bars, floating composer |
| 3 | level 2 + dim scrim `rgba(0,0,0,.62)` behind | Modals, confirmations, orb stage |

Never combine a shadow with a light background — there is no light background. Never place level 2
inside level 2 (sheets do not contain raised sheets; use an inline expander instead).

## 5. Materials: glass that reads as glass, and the no-blur fallback

Glass is five layers, not a blur radius. Blur alone is what makes "glassmorphism" look like a 2021
template; the edge highlights are what sell it.

1. Fill: `surface-2` (composited white 5%).
2. Border: 1 px linear-gradient, `rgba(255,255,255,.16)` at the top edge → `.06` at the bottom.
3. Inner top highlight: `inset 0 1px 0 rgba(255,255,255,.22)`.
4. Ambient shadow: `0 12px 40px rgba(0,0,0,.55)`.
5. Optional grain: 2.5% noise tile, non-repeating per screen, to kill banding on the bloom.

**iOS:** layers 1–5 over `expo-blur` (`BlurView`, intensity 24–32, `tint="dark"`).
**Android:** no `backdrop-filter`. Use layers 1–5 on an opaque-ish `rgba(10,10,11,.86)` fill — the
look must be designed to be complete without blur, because it is the default on the platform most
users will have. Never ship a screen that only works with blur.

**Liquid silver** appears in exactly four places: the app mark, the primary CTA fill (with a 1 px
white top edge so it looks like polished metal rather than a gradient button), the orb, and the
selected-state ring. It is a five-stop ramp, not a two-stop gradient; two stops read as "purple-era
gradient", five read as metal.

## 6. Motion: three durations, two springs, one rule

| Token | Value | Use |
| --- | --- | --- |
| `fast` | 140 ms, `ease-out` | Press, chip select, check |
| `base` | 220 ms, `ease-out` | Page cross-fade, expander, row reveal |
| `slow` | 320 ms, `ease-in-out` | Sheet enter, tab content swap |
| `spring-sheet` | damping 26, stiffness 260 | Sheets, drawers |
| `spring-tap` | damping 18, stiffness 320 | Orb, primary CTA press |

- Press feedback: scale `0.985`, `fast`. Never a colour flash.
- Page change: cross-fade at `base`. No horizontal slide between tabs; stacks push with `slow` and a
  12 px parallax on the outgoing page only.
- List reveal: 24 ms stagger, **maximum 6 items**; everything after appears with the group.
- **The orb is the only continuous animation.** Idle: 6.5 s breathe, scale ±2.5%, opacity ±0.06.
  Listening: amplitude → 0..1 with 220 ms smoothing. Thinking: a 3 px silver arc rotating 1.1 s
  linear. Speaking: pulse synced to output level. Nothing else loops on screen.
- Numbers: count-up 600 ms, once, only on arrival; never on refresh of the same value.
- **Reduced motion (tiered, not all-or-nothing):** drop scale/parallax/stagger; keep opacity and
  colour-free state changes; the orb becomes a static frame with a 3 s alpha pulse capped at 25%.
  Users with reduce-motion still get every piece of information, just no travel.

## 7. Accessibility: the numbers the design must hit

| Requirement | Rule in this system |
| --- | --- |
| Body contrast | `text-hi` or `text-mid` only. `text-low` for non-essential meta ≥ 12 sp; `text-off` never carries information. |
| Control size | ≥ 44 × 44 dp touch target even when the glyph is 20 dp. |
| Focus | 2 px white ring, 2 px offset, visible on black and on silver. |
| Status | Icon + shape + word. See `02` §4. Never colour, never position alone. |
| Labels | Every icon-only control has an `accessibilityLabel`; every status chip announces its word, not its colour. |
| Numbers | Tabular figures; money always with currency, never a bare symbol. |
| Reading order | Visual order = focus order. Sticky bars come last in the tree but are reachable via a "skip to action" landmark on editors. |
| Type scaling | 200% for body; layouts must be tested at 200% with the longest real string, not "Lorem". |
| Motion | Respect the OS reduce-motion switch; no information is ever conveyed by motion alone. |

## 8. Platform and code constraints (React Native / Expo 58)

- Fonts are **bundled** with `expo-font`, not downloaded at runtime (offline first install).
- Blur: `expo-blur` on iOS; Android fallback per §5. Do not assume `BlurView` on Android.
- No CSS: the tokens above become a single `theme.ts` object; no screen declares a raw hex value.
- Status bar is light content on `ink`; Android navigation bar is `ink` with light icons, edge-to-edge.
- The app mark at 24–40 px must be an **SVG** re-drawn from the PNG master; the delivered export has
  no vector source (`Downloads/STEER-Silver-Icons/…`, 31 PNGs, README says PNG only).
- Haptics: light impact on primary confirm, selection tick on chip change, never on scroll.
- Shadows on Android are `elevation` + a matching `shadowColor:#000`; both must be set or the card
  loses its edge highlight on one platform.

## 9. What would make this look cheap (banned)

1. Two display blocks on one screen.
2. A two-stop purple-to-blue gradient anywhere (the references' tell).
3. Glass with blur but no edge highlight.
4. Silver applied to text, icons, borders and buttons at once.
5. Emoji as iconography.
6. Bounce easing on functional controls.
7. A looping animation other than the orb.
8. Pure `#FFF` body text on `#000` at 12 sp (halation; use `text-hi` and ≥ 14 sp).
9. A card inside a card inside a sheet.
10. Fake metrics, fake ratings, fake "2,300 users" social proof. STEER's references are full of it;
    none of it may appear.
