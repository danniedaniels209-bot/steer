# Backgrounds plan v2: Antigravity's screens (`Shop`, `Learn`, `Money`, `Plan`, `Make & Docs`, `Find`, `Tools Hub` + `Generic Tool Page`)

Plan only — no UI code modified.  
Upgraded per user feedback (`[2026-11-18 16:29]`):
- **Deeper, stronger imagery across every major & corporate workspace:** Replaced "mist-only" placeholders on **Corporate / Official screens** (`Invoices S40`, `Reports S90`, `Suppliers & POs N33`, `Money S32`, `Docs & Files N10/S74`, `POS Counter S24`, `Calendar S42`) with **disciplined architectural & studio B&W photography** (glass towers, brushed steel corridors, limestone monoliths, obsidian boardroom glass, architectural skylights) paired with horizontal motion blur so serious work feels executive, kinetic, and crisp.
- **Cinematic Unbadged Sport Sedan (`Trips S45`):** Features an aerodynamic BMW-style dark sports coupe/sedan (unbadged, zero plates/trademarks in prompt so the user can swap in their own BMW shot seamlessly) banking across a misty coastal viaduct, its glowing orange light streak trailing like a departure countdown.
- **Follows [`image-spec.md`](file:///C:/Users/USER/steer/docs/design/backgrounds/image-spec.md) (`9:16` master + Phone Safe-Area Rule):** One `9:16` vertical master (`1440×2560` ideal, min `1080×1920`; optional `3:4` `2048×2732` only if shipping tablet layout) in `docs/design/backgrounds/images/<screen>-9x16.png`. Tall phones (`19.5:9` to `21:9`) trim up to `~13%` off left/right edges while top/bottom never crop. Every prompt locks main subjects inside the **safe composition box (`central 80% width, 7% from top, 5% from bottom`)**, starts a glowing **orange light flow from the left edge**, and ends cleanly in the shared `9:16` tail. Interactive screens layer live CSS/SVG streaks on top.
- **Text, buttons & screen frames strictly safe-area compliant (`360 × 800 dp` main frame):** Code places all headlines, lists, and sticky buttons strictly inside device safe areas (`env(safe-area-inset-*)` / `SafeAreaView`) per [`image-spec.md`](file:///C:/Users/USER/steer/docs/design/backgrounds/image-spec.md):
  - **Frames to design & test:** Main design frame = **Android standard `360 × 800 dp` (`20:9`)**; validate across `360 × 640 dp` (`16:9` Android small), `412 × 915 dp` (Android large), `375 × 667 pt` (iPhone SE), `390 × 844` / `393 × 852 pt` (iPhone standard, second design frame), `430 × 932 pt` (iPhone Plus/Pro Max), and optional tablet `768 × 1024 pt` (`3:4`).
  - **Safe areas & fluid grid:** iPhone top `47–59 pt` + bottom `34 pt` (SE `20 pt` / `0 pt`); Android top `24–32 dp` + bottom `16–24 dp` gesture bar **or `48 dp` 3-button nav**. Nothing fixed to the bottom may sit inside the bottom safe area. Side gutters `20 dp` (`16 dp` at widths `<= 360 dp`, including our `360 × 800` main frame), max content width `480 dp` on phones (`560 dp` on tablets), tap targets `>= 48 dp`, tested at **`200%` text**. Images keep top `7%+` (actually `54%–74%`) and bottom `5%` calm with zero detail; contrast `>= 4.5:1`; reduced motion locks parallax & loops to `120 ms` fades.
  - **UI & card assets:** UI icons/logo = **SVG (vector)** only; in-card product/preview photos = `1:1` or `4:3` (`1200 px` long side); background masters = `9:16` `1440×2560` (exports `720×1280`, `1080×1920`, `1440×2560` WebP/AVIF); app icons (`1024×1024` iOS / `432×432` Android adaptive with `264×264` safe zone) & splash SVG per `IMAGE-SPEC.md`.

---

## Shared Layer Stack & Corporate Discipline
- **5-Layer Stack (bottom to top):**
  1. **Base Photo (`9:16` vertical master — `1440 × 2560`, min `1080 × 1920`):** Rendered via CSS `cover` centered on the safe composition box (tall phones trim sides up to `~13%`, `16:9` shows full frame, tablets without `-3x4` extend sides with blurred darkened mirror per onboarding). Main subject stays inside the **central 80% width, `7%` from top, `5%` from bottom**; top `54%–74%` stays serene mist; bottom `5%` stays smooth calm with zero subject detail; B&W editorial photography + horizontal motion blur + orange flow entering from an edge (zero UI/text/logos/plates).
  2. **Mist Sky Gradient (CSS):** Guarantees calm `#F2F3F5 -> #EAECEF` sky over top `52%–74%` for sharp typography (`#0A0A0A` line 1 + `#4A4D52` line 2, verified `>= 4.5:1`).
  3. **Live Code Accent Streak (CSS/SVG):** Reactive orange light filament synced to scroll, progress, live jobs, or button completion (adds dynamic life on top of the image's atmospheric streak).
  4. **Frosted Glass & Charcoal Focus Surfaces:** Clean pill controls, data rows, and dark charcoal active cards (`#222428` with bottom-left ember rim glow).
  5. **Motion Grammar (`150–550 ms` ease-out):** Letter-by-letter display entrance (`.lt`), `8 px` staggered card entry, sliding orange-blur CTA knob (`.knob`), and scroll `40%` parallax with `+4 px` soft progressive blur.

---

# 1. SHOP (`S23`–`S26`, `S84`–`S90`, `N30`–`N33`)

## `S23 · Shop Home` *(Full)*
1. **Concept + photo subject:** Modern minimalist independent market hall / boutique atelier shelves shot low along a sleek concrete counter: frosted glass vessels, wrapped sacks, and crisp steel shelf mullions rushing into directional left-to-right panning blur.
2. **Where the orange streak sits & meaning:** Cuts horizontally across the lower stone counter edge (`y ~ 73%`) beneath the frosted KPI & category layer; live length mirrors today's sales pace against shift goal and flares `240 ms` on every completed transaction.
3. **Text-safe zone:** Top `54%` pure bright mist holds `"Shop open." / "₦48,200 today."`, shift KPI pill (`14 sales · ₦6,300 ahead`), and horizontally scrollable SVG-badged category chips inside `16 dp` gutters on the `360 × 800 dp` main frame. Product photo cards (`1:1` or `4:3`, `1200 px` long side) sit inside opaque-frosted tiles (`rgba(255,255,255,0.88)`) with `>= 48 dp` tap targets.
4. **Scroll & state behaviour:** Parallax counter recedes at `40%` speed and softens (`+4 px` blur) as the product grid rises onto serene mist. Closed shift cools image contrast and rests the code streak as a thin charcoal hairline; low-stock alert illuminates a quiet amber tick on the `Stock` action tile.
5. **Motion signature:** Two-tone headline drops letter by letter; sales counter rolls up (`450 ms`); `New sale ->` pill slides the glowing orange motion knob across to the arrow.
6. **Image brief:** Uses Prompt #1 (`shop-home-9x16.png`).

## `S24 · New Sale / POS Counter` & `N31 · Receipt` *(Architectural Acrylic Band)*
1. **Concept + photo subject:** Dark anodized brushed-steel POS tray & matte smoked glass surface anchored strictly across the **bottom `24%`** (`y = 76%–100%`), tapering cleanly upward into `76%` calm `#F4F5F7` mist so scanned barcodes, qty steppers (`>= 48 dp`), SVG tool icons, and tabular naira rows are razor-sharp.
2. **Where the orange streak sits & meaning:** Slices across the beveled front edge of the dark counter tray like an optical laser scanner beam — pulsing `160 ms` from left to right whenever a product is added to basket, sweeping full-width in `550 ms` on sale completion to print the sharp monochrome `N31 Receipt` sheet, or holding steady at 50% amber-dim if network confirmation is pending (`Not confirmed · Check status`).
3. **Text-safe zone:** Upper `76%` unbroken bright mist + high-contrast cart cards (`>= 12:1`, `16 dp` gutters at `<= 360 dp`, tested at `200%` text).
4. **Scroll & state behaviour:** Bottom counter tray stays softly pinned strictly **above the bottom safe area** (`34 pt` iPhone / `16–24 dp` gesture or `48 dp` 3-button Android nav) beneath the floating `Charge ₦X,XXX ->` capsule bar — verified never to clip on compact `360 × 640 dp` or iPhone SE (`375 × 667 pt`). During `N31` printable receipt view, frosted white paper card lifts cleanly centered inside `480 dp` max width over dimmed mist.
5. **Motion signature:** Scan pulse sweeps horizontally (`160 ms`); checkout confirmation drops receipt lines cleanly from top to bottom without bounce.
6. **Image brief:** Uses Prompt #2 (`pos-steel-tray-9x16.png`).

## `N30 · Product Detail & Editor` *(Full-bleed Studio Shadow Stage)*
1. **Concept + photo subject:** Sculptural pale-concrete architectural studio plinth with dramatic side skylight falloff and horizontal wind-sweep gradient shadow across the lower `42%` — providing a museum-grade stage for floating unbranded `1:1` / `4:3` (`1200 px` long-side) product packshots (`rice`, `milk`, `oil`, `soap`, `drinks`) in code above it.
2. **Where the orange streak sits & meaning:** Skims smoothly across the studio plinth crease (`y ~ 68%`) right beneath the product photo and echoes as a tight `.sweepline` underline beneath whichever price/pack variant chip (`50 kg | 25 kg | 5 kg`, `>= 48 dp` target) is selected.
3. **Text-safe zone:** Product image centered at top on frosted/plinth stage; pack variants, margin KPI strip, and batch details read on clean frosted cards below.
4. **Scroll & state behaviour:** Scrolling down to `Edit price / Adjust stock` compresses the plinth band upward into pure mist; saving updates flashes a `200 ms` orange confirmation line across the modified row.
5. **Motion signature:** Variant chip selection cross-dissolves price and sweeps the `18 px` ember underline beneath the new unit amount (`180 ms`).
6. **Image brief:** Uses Prompt #3 (`product-studio-plinth-9x16.png`).

## `S25 · Stock`, `S85 · Batches`, `S86 · Stocktake` & `N33 · Suppliers & POs` *(Corporate Industrial Logistics)*
1. **Concept + photo subject:** **Corporate Upgrade** — Architectural photography looking down a spotless modern automated logistics warehouse aisle: repeating tall dark-steel racking bays, polished concrete floor reflections, and crisp linear motion blur sweeping horizontally past, kept cleanly inside the **lower `36%`** with deep mist above. Professional, industrial, high-scale.
2. **Where the orange streak sits & meaning:** Runs straight like an infrared logistics guidewire along the lower concrete rack base (`y ~ 78%`), snapping crisply to each **Below reorder** row marker (`Indomie 1 left · Rice 4 left`) and lighting the `Submit Purchase Order ->` approval button.
3. **Text-safe zone:** Top `64%` pale mist keeps SKU lists, batch expiry badges (`FEFO`), supplier tables, and cycle-count inputs `>= 11:1` crisp.
4. **Scroll & state behaviour:** Logistics perspective scrolls at `40%` speed and softens (`+5 px` blur) as user works down long stock lists. Submitting a PO triggers approval-sheet dim (`30%` scrim) before dispatching.
5. **Motion signature:** Cycle-count verification ticks off with a `150 ms` ember dash along the row left edge.
6. **Image brief:** Uses Prompt #4 (`corp-warehouse-aisle-9x16.png`).

## `S26 · Debtors`, `S87–S90 · Returns, Carts, Orders & Corporate Reports`, `N32 · Shop Config` *(Corporate Glass Boardroom / Executive Reports)*
1. **Concept + photo subject:** **Corporate Upgrade** — Sharp B&W architectural perspective from inside a dark-framed executive glass tower / minimalist steel-and-granite conference table edge (`S90 Reports`, `S26 Debtors`), angled horizontally into soft kinetic blur across the bottom `34%` so executive sales reports, profit margins, and debtor aging schedules sit inside a serious financial environment without noisy grids.
2. **Where the orange streak sits & meaning:** Traces along the sleek granite/glass architectural mullion (`y ~ 74%`); on `S90 Reports`, a code streak draws cleanly along the active period's benchmark line (`This Week` / `Monthly Valuation`).
3. **Text-safe zone:** Upper `66%` clean mist for tabular naira ledgers (`Mr. Okafor · ₦17,500 left`), bar/trend charts, and config controls.
4. **Scroll & state behaviour:** Period filter switches (`Today | 7D | 30D | All`) re-draw chart bars in `320 ms` ease-out with the highlighted bar capped by a crisp orange crest.
5. **Motion signature:** Numbers interpolate (`450 ms`); report chart bars rise monotonically (`300 ms`) with zero bounce.
6. **Image brief:** Uses Prompt #5 (`corp-executive-glass-9x16.png`).

---

# 2. LEARN (`S34`–`S39`, `S68`–`S69`, `S83`, `N25`–`N29`)

## `S34 · Learn Home & Study Decks` *(Full — Adapted Open Book Wave)*
1. **Concept + photo subject:** Directly builds on `STEER onboarding with open-book photo-2.png` — macro monochrome photography of heavy linen book pages lifting in an aerodynamic wave across the bottom `40%` with horizontal breeze blur, zero printed letters or equations on the paper.
2. **Where the orange streak sits & meaning:** Rides along the lifted page edge (`y ~ 74%`) as a glowing ribbon representing daily review momentum (dimmer ember at `0` cards done; expanding continuously rightward across your daily `18 cards due` goal).
3. **Text-safe zone:** Top `60%` clean mist holds the falling two-tone headline (`"What are we"` / `"learning today?"`), prompt starter pills (`Explain · YouTube lecture · 18 Due cards`), and frosted deck cards.
4. **Scroll & state behaviour:** Parallax page lifts smoothly out of frame as deck library scrolls onto pale mist.
5. **Motion signature:** Letter-by-letter display fall on headline; starter pills stagger upward (`40 ms` each).
6. **Image brief:** Uses Prompt #6 (`learn-pages-wave-9x16.png`).

## `S36B · Learning Goal (Goal, Active Step & Re-Plan)` *(Full lower + Focused Charcoal Step Card)*
1. **Concept + photo subject:** Atmospheric monochrome desk study in bottom `34%`: dark brushed architectural study surface with a focused geometric lamp light pool feathering horizontally left-to-right (no messy clutter, no calendars, no readable handwriting).
2. **Where the orange streak sits & meaning:** Ignites inside the **single Active Module Card** (`Choose how far STEER goes-3.png` treatment: dark charcoal `#282A2E` card + bottom-left orange ember light wash) so attention snaps to `"Step 3 · Hypothesis Testing"`, while completed/future steps rest quietly on pale frosted mist.
3. **Text-safe zone:** Goal summary bar and module step cards float in top `72%` mist; active step typography renders in pure white (`>= 12:1` over charcoal).
4. **Scroll & state behaviour:** Tapping another step smoothly slides the charcoal + orange ember card treatment onto the selected step (`260 ms`); `Re-plan` sweeps a horizontal light pulse across the timeline rail.
5. **Motion signature:** Mastery bar interpolates (`500 ms`); quick-check question chips snap cleanly with shape + word feedback (`Correct` / `Try again`).
6. **Image brief:** Uses Prompt #7 (`learn-goal-lamp-9x16.png`).

## `S35 · Flashcards`, `N27 · Quiz`, `N28 · Results` & `S37–S38 · Live Classroom PIN` *(Quiet Focus & Auditorium Band)*
1. **Concept + photo subject:** **Auditorium / Lecture Hall Upgrade** (`S37`, `S38`, `S36`) — wide minimal architectural tiered lecture-hall / acoustic concrete balcony curve cropped gently to the lower `28%`, soft panning motion blur across rows with zero students/text, leaving top `72%` serene mist for active recall cards (`S35`), exam countdown (`S36`), and classroom live quiz PIN (`#A7X9K2`).
2. **Where the orange streak sits & meaning:** Runs quietly as a razor-thin progress line along the architectural balustrade and syncs to quiz/flashcard completion percentage (`Question 3 of 10` -> advances smoothly across top progress track).
3. **Text-safe zone:** All question stems, formulas, SM-2 rating pills (`Again · Hard · Good · Easy`), and PIN digits sit on pure mist / high-contrast dark beacons.
4. **Scroll & state behaviour:** Exam/quiz card flips with clean horizontal light sweep (`180 ms`) rather than dizzy 3D spin; releasing grades in `S83` requires final confirmation first.
5. **Motion signature:** Card-to-card glide (`8 px`, `180 ms`); live classroom join count increments cleanly.
6. **Image brief:** Uses Prompt #8 (`learn-auditorium-mist-9x16.png`).

---

# 3. MONEY (`S32`, `S33`, `S65`, `S66`)

## `S32 · Money Root` *(Corporate Monolith & Treasury Architecture)*
1. **Concept + photo subject:** **Corporate Executive Upgrade** — Towering monumental B&W architectural stone & brushed-steel financial atrium / colonnade perspective angled cleanly in the lower `42%`: sharp vertical granite piers giving way to crisp horizontal panning blur across a dark marble floor — projecting institutional calm, permanence, and treasury precision.
2. **Where the orange streak sits & meaning:** Slices horizontally across the dark reflective floor plane (`y ~ 75%`) directly beneath the cashflow summary, acting as an equilibrium meter between inflows and expenses; exceeding a monthly category shifts a deliberate left-edge indicator while pairing explicitly with written over-budget text.
3. **Text-safe zone:** Top `58%` unbroken mist holds `"Monthly balance." / "₦142,800 net."`, `Income · Expenses · Savings` 3-col frosted summary, and stacked budget progress cards below.
4. **Scroll & state behaviour:** Parallax recedes cleanly (`40%`) as transaction ledger and imported bank statements scroll onto pure pale mist.
5. **Motion signature:** Headline letter fall + `500 ms` tabular currency roll-up; budget progress tracks fill monotonically left-to-right.
6. **Image brief:** Uses Prompt #9 (`corp-treasury-columns-9x16.png`).

## `S33 · Expense Sheet` & `S65/S66 · Calculators + Results` *(Minimal Steel Fin-Desk Band)*
1. **Concept + photo subject:** Ultra-quiet mist (`78%` clear top) anchored over a tight bottom `22%` macro shot of dark anodized brushed steel caliper/ledger edge (`Grey motion` family) so calculator inputs (`Loan`, `Margin`, `FX`) and receipt OCR forms never blur numbers, while retaining corporate steel authority.
2. **Where the orange streak sits & meaning:** Follows whichever currency/numeric field currently has focus (`.sweepline` `2 px` beam beneath active input) and charges the `Save expense` / `Compute ->` knobbed pill CTA.
3. **Text-safe zone:** Top `78%` pure calm mist.
4. **Scroll & state behaviour:** Receipt scan handoff flashes a brief horizontal amber line as OCR amounts populate into `S33`.
5. **Motion signature:** Keypresses glide into tabular figures (`land` transition); calculation result breakdown rows stagger cleanly (`30 ms`).
6. **Image brief:** Uses Prompt #10 (`corp-fin-desk-edge-9x16.png`).

---

# 4. PLAN (`N04`–`N06`, `N39`, `S42`, `S15`, `S44`, `S45`, `S47`)

## `S45 · Trips (Travel Itinerary & Leave-By)` *(Full — Cinematic Unbadged Sports Sedan / BMW-Style Theme)*
1. **Concept + photo subject:** **User's Cinematic BMW Request (Trips Hero)** — Dramatic low panning B&W photograph of an aerodynamic dark German-style sports sedan (unbadged, zero logos, zero kidney/emblem marks, blank plate so the user can swap their own BMW photograph anytime) accelerating right-to-left or left-to-right across a misty architectural coastal viaduct, wheels & guardrails streaking sharply in horizontal speed blur!
2. **Where the orange streak sits & meaning:** The **signature orange tail-light / aerodynamic light streak** erupts horizontally right behind the moving car along the highway deck (`y ~ 72%`), acting dynamically as the live **`"Leave by 14:20"` countdown line**: cool amber while hours remain, intensifying and racing across as departure time approaches!
3. **Text-safe zone:** Top `54%` pure pale overcast sky frames `"Abuja trip." / "Leave in 2h 15m."`, weather destination strip, and frosted itinerary cards (`Flight / Packing / Hotel`) below without touching the car silhouette.
4. **Scroll & state behaviour:** Scrolling down through packing checklists and route segments slides the viaduct car smoothly downward at `40%` parallax into mist (`+4 px` blur), keeping dense itinerary times 100% legible.
5. **Motion signature:** Route segment tabs glide horizontally (`+/- 6%`) swept by the signature `550 ms` cross-screen orange streak; `"Leave by"` timer ticks cleanly in tabular `Inter Tight`.
6. **Image brief:** Uses Prompt #11 (`trips-cinematic-sedan-9x16.png`).

## `N39 · Day Plan` & `S42/S15 · Calendar & Event` *(Minimalist Architectural Skylight Horizon)*
1. **Concept + photo subject:** Respecting calm readability behind time blocks and the user's permission for tasteful floating calendar geometry (`S42` Calendar & `N39` Day Plan): bottom `26%` holds a serene architectural shot of long sunlit concrete skylight louvers casting parallel diagonal shadows softening into horizontal blur (`74%` clean top mist so floating frosted week-strip & timeline blocks read effortlessly without visual clash).
2. **Where the orange streak sits & meaning:** Anchors horizontally off the left `1 px` timeline rail squarely beside whichever block is **"Happening now"** (wrapped in the dark charcoal `#282A2E` card with soft left orange glow from `Choose how far STEER goes-3.png`). On `Save plan`, one crisp `400 ms` light thread runs bottom-left-to-right above the receipt (`"Plan saved · 4 reminders set · 1 alarm"`).
3. **Text-safe zone:** Upper `74%` unbroken bright mist + high-contrast frosted & charcoal timeline blocks (`>= 10:1` for clock times & `"Reminder"` / `"Alarm"` words).
4. **Scroll & state behaviour:** Skylight concrete louver band recedes softly at `40%` parallax when scrolling past 6+ blocks; revoked OS alarm permissions display a crisp high-contrast banner at the top without hiding timeline blocks.
5. **Motion signature:** Completing a block strikes/dims cleanly and smoothly slides the charcoal + orange-glow focus frame onto the next upcoming block (`240 ms`).
6. **Image brief:** Uses Prompt #12 (`plan-skylight-horizon-9x16.png`).

## `S44 · Habits (Tracker & Streaks)` *(Full — Concentric Dark Water Ripples)*
1. **Concept + photo subject:** Overhead B&W macro of rhythmic ripples moving across dark mirror water in the bottom `40%`, sheared rightward by soft horizontal wind blur — embodying daily momentum and continuity.
2. **Where the orange streak sits & meaning:** Slices across the water ripples (`y ~ 72%`) as a segmented kinetic chain: each habit checked off today adds one crisp luminous segment to the horizontal orange trail.
3. **Text-safe zone:** Top `60%` clean mist for `"Daily momentum." / "5 of 6 completed."` and habit check-in cards below.
4. **Scroll & state behaviour:** Parallax softens water ripples cleanly beneath the 30-day dot matrix.
5. **Motion signature:** Tapping check-in fills the dark charcoal ring and ripples an `200 ms` orange horizontal wave across the card.
6. **Image brief:** Uses Prompt #13 (`plan-habits-water-9x16.png`).

## `N04/N05 · Tasks`, `N06 · Reminders` & `S47 · Opportunities` *(Sleek Corporate Desk Edge)*
1. **Concept + photo subject:** Quiet corporate version built from the `STEER Onboarding Over a Monochrome Desk-1.png` aesthetic — strictly zoomed/cropped cleanly onto the **matte black anodized notebook edge + single architectural metal pen** (zero spiral calendar!), pushed into the bottom `22%` mist zone so task checklists, snooze sheets, and opportunity pipelines stay clutter-free.
2. **Where the orange streak sits & meaning:** Ignites briefly along a completed row (`200 ms` sweep) and marks active `"Due soon"` / `"High priority"` pill borders without harsh red clutter.
3. **Text-safe zone:** Top `78%` clear bright mist.
4. **Scroll & state behaviour:** Long task lists scroll onto pure calm mist; `O-REMIND` snooze chip toggles snap immediately (`140 ms`).
5. **Motion signature:** Swipe-done sweeps an ember trace through the task row into Toast Undo (`4 s`).
6. **Image brief:** Uses Prompt #14 (`plan-tasks-desk-edge-9x16.png`).

---

# 5. MAKE (`S40`, `S41`, `S70`, `S73`) & DOCUMENTS / FILES (`N10`, `N11`, `S74`)

## `S41 · Content Studio`, `S70 · Helpers`, `S73 · Create an Image` *(Full Optical Glass Prism)*
1. **Concept + photo subject:** B&W macro of a heavy triangular optical glass prism & dark brushed metal optical rail across the lower `38%`, splitting crisp specular studio highlights horizontally into cinematic motion blur — a clean creative tool metaphor without fake mascots or AI sparkles.
2. **Where the orange streak sits & meaning:** Slices straight through the prism's bevel (`y ~ 74%`); **stays quiet at idle**, then **races rhythmically across the prism and active canvas frame while FLUX / Recraft / Draft generation runs**, snapping razor-sharp when output lands.
3. **Text-safe zone:** Top `62%` clear mist holds prompt composer, channel/aspect chips, SVG helper icons, and `1:1` / `4:3` (`1200 px`) framed image previews inside `16 dp` gutters (`360 × 800 dp`) / `20 dp` (`>= 412 dp`).
4. **Scroll & state behaviour:** Parallax recedes softly when scrolling past generated variations.
5. **Motion signature:** Onboarding orange knob glides right inside `Generate / Draft ->` (`300 ms`), triggering the traveling beam with explicit `"Creating..."` status + visible `Cancel`.
6. **Image brief:** Uses Prompt #15 (`make-glass-prism-9x16.png`).

## `S40 · Templates & Invoices` *(Corporate Executive Steel & Obsidian Folio)*
1. **Concept + photo subject:** **Corporate Upgrade** — Clean editorial overhead angle across the **lower `32%`** showing a dark charcoal architectural portfolio folder corner, matte black metallic fountain-pen edge, and crisp linen letterhead texture receding into smooth horizontal panning blur (100% blank, zero printed numbers/signatures). Communicates high-trust B2B billing and contracts.
2. **Where the orange streak sits & meaning:** Skims horizontally along the dark portfolio bevel (`y ~ 78%`), echoing as the total summary line above `Send / Export invoice ->` confirmation.
3. **Text-safe zone:** Upper `68%` unbroken bright mist ensures invoice line items, tax rates, and recipient previews remain completely clean.
4. **Scroll & state behaviour:** Scrolling down through 10+ invoice items shifts the portfolio edge off screen cleanly at `40%` parallax.
5. **Motion signature:** Adding line items counts invoice total upward (`350 ms`); export runs a `220 ms` hairline sweep.
6. **Image brief:** Uses Prompt #16 (`corp-invoice-folio-9x16.png`).

## `N10 · Documents`, `N11 · Document Detail` & `S74 · Files & Spreadsheets` *(Corporate Glass Louvre Archive)*
1. **Concept + photo subject:** **Corporate Upgrade** — Repeating translucent architectural glass fins & crisp brushed-steel elevator/corridor perspective tucked into the **lower-right `30%`** receding gently into mist, turning to `100%` calm `#F4F5F7` reading mist inside `N11 Document reader` & `S74 Spreadsheet cells`.
2. **Where the orange streak sits & meaning:** Runs subtly along the recessed architectural floor channel on `N10 Library`, and moves across active OCR scan rows while text indexing completes.
3. **Text-safe zone:** File names, folder chips, extracted OCR text, and spreadsheet columns sit exclusively on clean mist/frosted containers.
4. **Scroll & state behaviour:** Reader view (`N11`) fades the architectural band completely out once scrolling begins so reading multi-page PDFs is zero-distraction.
5. **Motion signature:** Opening a file slides preview up smoothly (`240 ms`).
6. **Image brief:** Uses Prompt #17 (`corp-archive-louvers-9x16.png`).

---

# 6. FIND (`S75`, `S64`, `S67`) & 7. TOOLS HUB (`S63`, `S63-tool`)

## `S75 · Web Saves & Search`, `S64 · Look-ups`, `S67 · Time Tools` *(Optical Horizon Search Beam)*
1. **Concept + photo subject:** Uses a high-mist atmospheric horizon echoing `Grey motion, glowing red streak.png`: `74%` bright serene silver-grey sky cascading into a crisp dark slate-and-silver speed field along the bottom `26%`.
2. **Where the orange streak sits & meaning:** Slices cleanly across the horizon seam (`y ~ 78%`); while live web/DOI/weather/FX lookup is running, a focused orange scan filament glides rhythmically beneath the capsule Search bar and settles calm once verified sources land.
3. **Text-safe zone:** Top `74%` clear mist keeps search queries, source citation links, and currency/timezone tables razor sharp.
4. **Scroll & state behaviour:** Parallax holds the horizon calmly below search results without distracting scrolling table comparisons (`web_page_tables`).
5. **Motion signature:** Verified result rows enter in crisp `35 ms` staggers (`8 px`, max 5 rows).
6. **Image brief:** Uses Prompt #18 (`horizon-motion-field-9x16.png` — clean `9:16` mist-topped adaptation of `Grey motion, glowing red streak.png` / matching companion, central-80% safe).

## `S63 · All Tools Hub (289 Tools)` & `S63-tool · Generic Tool Page` *(Corporate Index Horizon + Live Knob Bar)*
1. **Concept + photo subject:**
   - `S63 Tools Hub`: Anchored gently over `horizon-motion-field-9x16.png` (`Grey motion` pushed smoothly into lower `24%` mist) — framing the 10-area index of all 289 tools with SVG icons, `>= 48 dp` rows, `16 dp` gutters on the `360 × 800 dp` main frame (`480 dp` phone / `560 dp` tablet max width), and zero clutter.
   - `S63-tool Generic Tool Page`: Quiet upper `82%` architectural mist fading softly above the sticky CTA bar so dynamic parameters (`<= 5` primary + `More options`), approval warnings, and standard actions stay unclipped at **`200%` text** across `360 × 800 dp`, compact `360 × 640 dp`, and iPhone SE `375 × 667 pt`.
2. **Where the orange streak sits & meaning:** Underlines the active area chip (`All · Sell · Talk · Plan · Learn · Money · Make · Find · Care · Files`) on `S63`; on `S63-tool`, lives inside the sticky `Run tool ->` / `Review & confirm ->` capsule knob anchored strictly **above the bottom safe area** (`48 dp` Android 3-button nav / `16–24 dp` gesture / `34 pt` iPhone home indicator), gliding `300 ms` on tap -> pulsing steadily during execution -> settling crisp check on `Done` or halting at `? Not confirmed` on unknown outcome.
3. **Text-safe zone:** Full `100%` scrollable area over calm `#F3F4F6` mist & `1.5 px` bordered frosted cards.
4. **Scroll & state behaviour:** Opening the Approval Confirm sheet dims the background mist (`32%` scrim) and pauses any ambient motion behind exact parameter confirmation (pinned cleanly above the `48 dp` / `34 pt` bottom safe area).
5. **Motion signature:** Area filter cross-fades cleanly (`150 ms`); sticky knobbed button (`>= 48 dp` height) inherits onboarding's exact `0.985` tap compress + orange blur sweep.
6. **Image brief:** Reuses `horizon-motion-field-9x16.png` (`#18` above).

---

# Image Prompts (Ready to Generate — Every Prompt Carries Orange Flow, `9:16` & Safe-Area Framing)

**Phone placement, frames & `9:16` spec rules (iOS + Android — per [`image-spec.md`](file:///C:/Users/USER/steer/docs/design/backgrounds/image-spec.md)):**
- **One `9:16` master per screen (`1440 × 2560`, min `1080 × 1920`):** Save originals to `docs/design/backgrounds/images/<screen>-9x16.png` (optional `<screen>-3x4.png` at `2048 × 2732` only if shipping a tablet layout). Build pipeline exports `720×1280`, `1080×1920`, and `1440×2560` WebP/AVIF. UI icons = SVG; in-card photos = `1:1` / `4:3` at `1200 px` long side.
- **Target frames & code safe areas:** Main design frame = **Android standard `360 × 800 dp` (`20:9`)**; also verified across `360 × 640 dp`, `412 × 915 dp`, `375 × 667 pt` (SE), `390 × 844` / `393 × 852 pt`, `430 × 932 pt`, and optional `768 × 1024 pt`. Code places all text, `>= 48 dp` targets, `200%` text scaling, `16/20 dp` gutters (`480 dp` max width), and fixed bottom CTAs strictly inside the safe area (`47–59 pt / 34 pt` iPhone; `24–32 dp / 16–24 dp or 48 dp 3-button` Android) via `env(safe-area-inset-*)` / `SafeAreaView`.
- **Safe composition box (`central 80% width, 7% from top, 5% from bottom`):** Tall phones (`19.5:9` to `21:9`) trim up to `~13%` off left/right edges under CSS `cover`, while top `7%` and bottom `5%` sit behind status bar / home bar. Every prompt keeps its subject inside this safe box, keeps top `54%–74%` serene mist and bottom `5%` calm with zero detail, starts the **orange light flow at the left image edge**, and carries the full verbatim generator tail so each block copies cleanly on its own.

1. **`shop-home-9x16.png` (`S23 Shop Home`)**
   > Editorial architectural retail still-life in the lower half showing unbranded matte ceramic jars, neatly folded burlap grain sacks, and sleek dark steel counter shelves centered within the central 80% width from a low three-quarter perspective, clean uncluttered geometry, one glowing orange light streak (the only colour in the image) entering from the left image edge and skimming horizontally across the dark counter lip, top 54% soft misty grey sky left completely empty for text, bottom 5% smoothly shadowed calm foreground for the home indicator, no product labels, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

2. **`pos-steel-tray-9x16.png` (`S24 New Sale / POS Counter`)**
   > Macro minimalist studio view positioned cleanly in the lower band above the bottom 5% showing a dark brushed anodized steel checkout counter tray and smoked glass bevel centered within the central 80% width at a tight low angle, sweeping into sleek abstraction, one glowing orange light streak (the only colour in the image) entering from the left image edge and slicing laser-straight across the brushed steel bevel, top 72% soft misty grey sky left completely empty for text, bottom 5% soft calm dark charcoal foreground fade with no detail for the home indicator, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

3. **`product-studio-plinth-9x16.png` (`N30 Product Detail Stage`)**
   > Minimalist architectural pale-concrete studio pedestal surface curving gently in the lower third inside the central 80% width under clean directional skylight with soft contact shadow, one glowing orange light streak (the only colour in the image) entering from the left image edge and running horizontally along the plinth crease above the bottom 5%, top 62% soft misty grey sky left completely empty for text, bottom 5% calm smooth pale-grey concrete fade with no detail, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

4. **`corp-warehouse-aisle-9x16.png` (`S25 / S85 / S86 / N33 Stock & Corporate Suppliers`)**
   > Corporate industrial architecture photograph looking down a spotless high-bay automated logistics aisle framed cleanly inside the central 80% width with dark minimalist steel pallet racking in the lower third above a calm foreground, one glowing orange light streak (the only colour in the image) entering from the left image edge and racing along the steel pallet rail, top 62% soft misty grey sky left completely empty for text, bottom 5% smooth dark out-of-focus floor calm with no detail for the home indicator, no barcodes, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

5. **`corp-executive-glass-9x16.png` (`S26 / S90 / N32 Corporate Reports, Debtors & Config`)**
   > Corporate financial architecture photograph in the lower third looking across a sleek dark granite boardroom surface inside the central 80% width toward minimalist steel-and-glass skyscraper curtain-wall mullions diffusing into bright atmospheric fog, one glowing orange light streak (the only colour in the image) entering from the left image edge and flowing horizontally along the dark granite table edge, top 64% soft misty grey sky left completely empty for text, bottom 5% calm smooth dark granite surface with no detail for the home indicator, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

6. **`learn-pages-wave-9x16.png` (`S34 Learn Home`)**
   > Sculptural close-up photograph across the lower third showing thick blank linen-bound book pages lifting in a graceful aerodynamic wave centered inside the central 80% width in quiet morning light, completely blank paper with zero printed ink, one glowing orange light streak (the only colour in the image) entering from the left image edge and tracing smoothly beneath the curling paper crest, top 60% soft misty grey sky left completely empty for text, bottom 5% calm out-of-focus linen shadow with no detail for the home indicator, no printed formulas, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

7. **`learn-goal-lamp-9x16.png` (`S36B Learning Goal`)**
   > Minimalist studio still-life in the bottom third showing the sleek dark edge of a closed blank leather-bound notebook beside a crisp pool of directional architectural desk-lamp light on a matte slate table inside the central 80% width, one glowing orange light streak (the only colour in the image) entering from the left image edge, hugging the notebook spine above the bottom 5% and sweeping right, top 64% soft misty grey sky left completely empty for text, bottom 5% smooth matte slate calm with no detail for the home indicator, no calendars, no clocks, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

8. **`learn-auditorium-mist-9x16.png` (`S35–S38 Flashcards, Exam Plan & Classroom Auditorium`)**
   > Architectural photograph of wide curving minimalist concrete auditorium balustrade tiers fading smoothly into fog across the lower 30% band inside the central 80% width above a calm foreground margin, clean empty hall with executive acoustic stillness, one glowing orange light streak (the only colour in the image) entering from the left image edge and gliding along the balustrade lip, top 68% soft misty grey sky left completely empty for text, bottom 5% calm soft-focus concrete floor with no detail for the home indicator, no people, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

9. **`corp-treasury-columns-9x16.png` (`S32 Money Root`)**
   > Monumental corporate architecture photograph in the lower 40% showing tall monolithic limestone piers and brushed dark steel atrium framing centered inside the central 80% width and mirrored faintly across a sleek honed basalt floor in overcast daylight, one glowing orange light streak (the only colour in the image) entering from the left image edge and cutting razor-sharp horizontally across the dark basalt floor horizon above the bottom 5%, top 58% soft misty grey sky left completely empty for text, bottom 5% calm smooth dark basalt floor fade with no detail for the home indicator, no coins, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

10. **`corp-fin-desk-edge-9x16.png` (`S33 / S65 / S66 Expense & Calculators`)**
    > Tight minimalist corporate desk-edge study positioned cleanly above the bottom 5% showing brushed dark steel precision ruler bevel meeting matte charcoal slate inside the central 80% width at a shallow camera angle, one glowing orange light streak (the only colour in the image) entering from the left image edge and running cleanly along the brushed steel bevel toward the right, top 74% soft misty grey sky left completely empty for text, bottom 5% smooth matte charcoal calm with no detail for the home indicator, no numbers, no markings, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

11. **`trips-cinematic-sedan-9x16.png` (`S45 Trips & Travel — Cinematic BMW-Style Hero`)**
    > Dramatic low panning three-quarter rear-side tracking shot in the lower 42% of a sleek dark aerodynamic German-style sports sedan (completely unbadged, smooth bumper, no grille emblem, no brand mark) placed inside the central 80% width accelerating swiftly across an empty concrete coastal viaduct surrounded by mist, crisp body silhouette with high-speed wheel and guardrail blur above a calm bottom foreground, one glowing orange light streak (the only colour in the image) entering from the left image edge as a long tail-light trail leading straight to the car, top 54% soft misty grey sky left completely empty for text, bottom 5% smooth motion-blurred dark asphalt calm with no sharp detail for the home indicator, no license plates, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

12. **`plan-skylight-horizon-9x16.png` (`N39 Day Plan & S42/S15 Calendar`)**
    > Minimalist architectural study in the lower band above the bottom 5% showing crisp angled concrete skylight louvers receding smoothly across a clean horizon band framed inside the central 80% width with directional daylight shadow ribs, one glowing orange light streak (the only colour in the image) entering from the left image edge and threading horizontally along the architectural horizon, top 72% soft misty grey sky left completely empty for text, bottom 5% calm smooth pale-grey mist fade with no detail for the home indicator, no numbers, no calendar grids, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

13. **`plan-habits-water-9x16.png` (`S44 Habits`)**
    > High-contrast minimal nature study in the lower 40% showing rhythmic concentric ripples centered inside the central 80% width sweeping across still dark obsidian mirror water grazed by wind above a calm foreground margin, one glowing orange light streak (the only colour in the image) entering from the left image edge and skimming horizontally through the crest of the dark water ripples, top 60% soft misty grey sky left completely empty for text, bottom 5% calm flat dark water surface with no ripples or detail for the home indicator, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

14. **`plan-tasks-desk-edge-9x16.png` (`N04–N06 Tasks, Reminders & S47 Opportunities`)**
    > Clean corporate minimalism positioned smoothly between top 74% mist and bottom 5% calm showing hands-free top edge of a closed matte-black linen notebook and a sleek dark titanium pen resting on brushed architectural concrete inside the central 80% width, one glowing orange light streak (the only colour in the image) entering from the left image edge and flowing horizontally along the notebook edge, top 74% soft misty grey sky left completely empty for text, bottom 5% calm smooth architectural concrete fade with no detail for the home indicator, no calendars, no writing, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

15. **`make-glass-prism-9x16.png` (`S41 / S70 / S73 Content & Image Studio`)**
    > Sculptural studio macro in the lower 38% showing a heavy geometric bevelled optical glass prism resting on dark anodized brushed aluminum centered inside the central 80% width, catching crisp refractive light ribbons in darkroom clarity above a calm foreground margin, one glowing orange light streak (the only colour in the image) entering cleanly from the left image edge and refracting horizontally across the glass prism edge, top 62% soft misty grey sky left completely empty for text, bottom 5% smooth dark brushed-metal calm with no detail for the home indicator, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

16. **`corp-invoice-folio-9x16.png` (`S40 Templates & Invoices`)**
    > Corporate executive tabletop still-life in the lower 32% band above the bottom 5% showing a sleek dark charcoal leather portfolio folder, heavyweight unprinted cream-white cotton bond sheet corner, and dark brushed aluminum pen arranged inside the central 80% width receding into quiet shadow, one glowing orange light streak (the only colour in the image) entering from the left image edge and gliding horizontally along the portfolio bevel, top 66% soft misty grey sky left completely empty for text, bottom 5% smooth dark tabletop calm fade with no detail for the home indicator, no numbers, no signatures, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

17. **`corp-archive-louvers-9x16.png` (`N10 / N11 / S74 Documents & Spreadsheets`)**
    > Sleek corporate architectural corridor in the lower 30% band above the bottom 5% showing repeating frosted structural glass louvers and dark brushed steel wall fins centered inside the central 80% width mirroring onto a calm wet-look stone floor, one glowing orange light streak (the only colour in the image) entering from the left image edge and grazing horizontally along the floor channel, top 68% soft misty grey sky left completely empty for text, bottom 5% calm smooth dark stone reflection with no sharp detail for the home indicator, no signs, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.

18. **`horizon-motion-field-9x16.png` (`S75 Find, S63 Tools Hub, S63-tool Generic Page`)**
    > Pure abstract kinetic atmosphere along a narrow lower horizon band above the bottom 5% with layered dark slate wind-streaks and silver cloud currents concentrated inside the central 80% width beneath serene bright overcast fog (zero physical objects, pure speed and precision), one glowing orange light streak (the only colour in the image) entering from the left image edge, slicing horizontally across the wind horizon and tapering smoothly right, top 72% soft misty grey sky left completely empty for text, bottom 5% soft calm pale-slate mist fade with no detail for the home indicator, 9:16 vertical portrait (1080x1920 or larger, ideally 1440x2560), cinematic black-and-white photograph, strong horizontal motion blur, subtle film grain, main subject inside the central 80% of the width, the orange light flow entering from the image edge, no text, no logos, no watermark, no UI elements.
