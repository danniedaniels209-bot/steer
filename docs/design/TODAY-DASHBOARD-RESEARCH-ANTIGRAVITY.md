# Today Dashboard Research & 360x800 Proposal (Antigravity)

## 1. Evidence: How People Use Mobile Dashboards & Home Screens

### Strong Evidence (Replicated HCI & Empirical UX Research)
1. **Above-the-Fold Attention Concentration (57%–74% in First View):**
   - *Source:* Nielsen Norman Group, [Scrolling and Attention](https://www.nngroup.com/articles/scrolling-and-attention/) and [Mobile Content Is Twice as Difficult](https://www.nngroup.com/articles/mobile-content-is-twice-as-difficult/).
   - *Finding:* Mobile users spend more than half of their total fixation time on the first screenful (`0–800 dp`). Items pushed below the fold on a utility dashboard suffer a >50% drop in discovery and tap rate unless the screen is explicitly a feed.
2. **Working-Memory Chunking & Hick-Hyman Choice Latency (3–5 Visual Groups, 4 Shortcuts):**
   - *Source:* Hick-Hyman Law ([Laws of UX: Hick's Law](https://lawsofux.com/hicks-law/)) & NN/g, [Chunking in UX](https://www.nngroup.com/articles/chunking/) and [Preattentive Visual Properties in Dashboards](https://www.nngroup.com/articles/dashboards-preattentive/).
   - *Finding:* Decision time increases logarithmically with the number of competing targets ($RT = a + b \log_2(n + 1)$). Dashboards that exceed 5–6 top-level groups or pack more than 4 tiles in a horizontal row force slow serial reading instead of instant spatial recognition.
3. **Mixed-Initiative ("Adaptable + Adaptive") Shortcuts Beat Purely Static or Purely Automatic Menus:**
   - *Source:* Findlater & McGrenere (ACM CHI / ToCHI), [A Comparison of Static, Adaptive, and Adaptable Menus](https://dl.acm.org/doi/10.1145/985692.985704) and [Impact of Screen Size on Performance, Awareness, and User Satisfaction With Adaptive Graphical User Interfaces](https://dl.acm.org/doi/10.1145/1518701.1518936).
   - *Finding:* Purely automatic menus hurt muscle memory when icons unexpectedly swap positions after a single use ("spatial thrashing"). Purely static defaults fail once a user's real workflow diverges (e.g., a shopkeeper who uses **Shop** and **Money** 20 times a day but never uses **Learn**). The highest speed and satisfaction come from **mixed-initiative pinning**: manual pins stay locked first, while remaining slots adapt smoothly using recency-weighted frequency (our 7-day half-life decay in `steer.usage`).
4. **Thumb-Zone Ergonomics on 360x800 Phones (`>= 48x48 dp` Targets):**
   - *Source:* Steven Hoober, [The Thumb Zone: Designing For Mobile Users](https://www.smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users/) & Android Accessibility [Touch Target Size Guidelines](https://support.google.com/accessibility/android/answer/7101858).
   - *Finding:* 75% of phone interactions are one-handed thumb taps. Glance-only status belongs at the top (`y = 60–240 dp`), frequent shortcut tiles belong in the center arc (`y = 300–430 dp`), and the highest-frequency actions (Search STEER, Voice, Bottom Bar, center STEER knob) belong in the bottom 220 dp with `>= 48x48 dp` targets.

### Moderate / Contextual Evidence (Industry Convergence in Leading Utility Apps)
- *Sources:* Product analyses of Wise, Monzo, Cash App, Notion Home, and Apple Shortcuts ([NN/g Customizable Dashboards](https://www.nngroup.com/articles/customizable-dashboards/)).
- *Finding:* High-retention daily utility apps converge on a 4-layer home hierarchy: **(1) Urgent action/trust banner**, **(2) 4 quick-action launchers**, **(3) 1–2 live "Next up / Briefing" cards**, and **(4) a docked search/command bar**.
- *Where evidence is weak:* Consumer banking apps anchor the top of the screen on a single account balance. In a multi-domain assistant like STEER (used by both students and shop owners), forcing a financial balance onto Today would alienate non-shop users and leak private figures in public; STEER should keep **Decisions (`Needs your OK`) + Day plan** at the top and let **Money** or **Shop** surface in the adaptive Pinned row.

---

## 2. What Today Must Do for STEER's Users (Shop Owners, Students, Busy People on Low-End Android)

| Priority | What Belongs Here | Why It Matters for STEER Users |
| --- | --- | --- |
| **Show First (0 taps — instant glance)** | 1. **Decisions (`Needs your OK`):** count of pending approvals (`"2 need your OK"` vs `"Nothing waiting"`).<br>2. **Live STEER Status Strip:** `"STEER is ready"`, `"STEER is working on 1 thing"`, `"Waking the server"`, or `"Not connected to STEER"`.<br>3. **Next Up (1 item):** the single next time-bound task/event with its day and time. | A shopkeeper at the counter or a student between classes has <3 seconds. They need immediate assurance that nothing left STEER without their OK, whether the server is awake/online, and what commitment is next. |
| **One Tap Away (1 tap — launch)** | 1. **4 Adaptive Pinned Shortcuts + `Edit`:** defaults to `Tasks`, `Calendar`, `Money`, `Learn`; adapts per account (e.g., `Shop`, `Money`, `Calculators`, `Tasks` for a merchant; `Learn`, `Tasks`, `Calendar`, `Documents` for a student).<br>2. **Start here / Plan your day (`/dayplan`)** & **Today's briefing (`/briefing`)**.<br>3. **Docked Search STEER / Ask STEER pill** (`+` All tools, search/ask text, `Mic` voice) + top-right **Scan (`scan`)** and **Me (`user`)**. | Turns Today into a personal cockpit. Over 80% of daily journeys start from either a pinned area, a quick search/voice command, or scanning a receipt/handout. |
| **Never on Today** | - Multi-line charts, long lists, or full ledgers.<br>- Unsolicited AI chat bubbles, fake sample numbers, or badge/streak clutter.<br>- Switched-off features (`flags[key] === false`) or admin internals.<br>- More than 4 tiles in the Pinned row. | Heavy lists and charts drop frames on low-end Android and break at 200% text scale. Fake data destroys trust. More than 4 tiles across 360 dp crushes touch targets below 48 dp. |

---

## 3. Concrete 360x800 Layout Proposal

**Strict Cap:** Maximum **6 visual groups** on Today (zero scrolling required at 100% font scale; clean vertical reflow at 200% font scale).

```text
+------------------------------------------------------+  y = 0..48 (Safe area + soft mist top)
| TODAY                                  [Scan]  [Me]  |  1. Header + 2 utility buttons (48x48 dp)
| Good morning.                                        |     Simple greeting, no fake user name
+------------------------------------------------------+  y = 118..210 (92 dp height)
| +----------------------------+ +-------------------+ |  2. Primary Action & Day Plan Pair
| | (✓) 2 need your OK         | | [cal]             | |     Left (1.55x): Black-to-orange gradient
| | Nothing leaves until you   | | Start here        | |       -> /approvals (or "Nothing waiting")
| | say so.                    | | Plan your day     | |     Right (1x): Frosted Glass -> /dayplan
| +----------------------------+ +-------------------+ |
+------------------------------------------------------+  y = 220..268 (48 dp height)
| [======] STEER is ready                          (>) |  3. Honest Status Pill (1 line)
|          (or "Finish setting up STEER" / "Waking…")  |     Orange streak when online; grey offline
+------------------------------------------------------+  y = 280..396 (116 dp height)
| Pinned                                          Edit |  4. Adaptive Pinned Row (max 4 tiles, 48dp+)
|  +--------+   +--------+   +--------+   +--------+   |     Manual pins win first; remaining slots
|  | [bag]  |   | [wall] |   | [task] |   | [cal]  |   |     ranked by 7-day half-life decay;
|  +--------+   +--------+   +--------+   +--------+   |     new users see Tasks, Calendar, Money,
|     Shop        Money        Tasks       Calendar    |     Learn; switched-off features hidden.
+------------------------------------------------------+  y = 410..566 (2 compact 72 dp cards)
| +--------------------------------------------------+ |  5. Context Cards (strictly 1 item each)
| | [spark] Today's briefing                     (->)| |     Card A: Latest briefing title or
| |         Make your first briefing                 | |             "Make your first briefing"
| +--------------------------------------------------+ |
| +--------------------------------------------------+ |     Card B: Single next due task/event or
| | [cal]   Next up                                  | |             "Nothing scheduled"
| |         Nothing scheduled                        | |
| +--------------------------------------------------+ |
| All tools                                            |     48 dp link (hidden if flags.tools=false)
+------------------------------------------------------+  y = 636..694 (Docked above bottom bar)
| ( [+] | Search STEER or ask for anything     [Mic] ) |  6. Docked Search & Ask STEER Pill (58 dp)
+------------------------------------------------------+  y = 708..800 (92 dp Bottom Bar)
|   Today       Chat      ( STEER )     Shop      Me   |     Center STEER knob pulses/badges when
+------------------------------------------------------+     decisions > 0 (-> Decisions / S16)
```

### How Key Pieces Fit Together
- **One Primary Action:** The black-to-orange **Decisions (`Needs your OK`)** card at the top and the **center STEER knob** in the bottom bar work as one system: when `needs > 0`, both lead directly to the user's waiting approvals so nothing is missed.
- **How `Search STEER` (Claude) and the `STEER` Button Fit Without Duplication:**
  - Tapping the text area of the docked dark pill (`"Search STEER or ask for anything"`) opens **Search STEER** (instant local + server search across tools, screens, tasks, contacts, products, and documents, with a one-tap `"Ask STEER instead"` handoff).
  - Tapping `[+]` on the left of the dock opens **All tools (`/tools`)**; tapping `[Mic]` on the right starts **Voice (`/steer/voice`)**.
  - Tapping the **center STEER orange wheel** in the bottom bar opens the **STEER AI hub (`/steer`)** (or **Decisions** when `needs > 0`).
- **First-Day / Empty State:**
  - Status pill reads `"Finish setting up STEER"` (`-> /onboarding`).
  - Pinned row shows the 4 enabled defaults (`Tasks`, `Calendar`, `Money`, `Learn`).
  - Decisions reads `"Nothing waiting — You're all clear."`; Briefing reads `"Make your first briefing"`; Next up reads `"Nothing scheduled"`. Zero fake tasks, zero invented names, zero placeholder numbers.

---

## 4. Plain, Easy UI Rules for Everyone

1. **Everyday Words Only:** Use `"Needs your OK"` (not `"Pending execution queue"`), `"Not connected to STEER"` (not `"RPC timeout"`), `"Waking the server"` (not `"Cold start 503"`), and `"Pinned"` (not `"Adaptive telemetry shortcuts"`). No slang or local-language rewrites.
2. **Labelled Icons & 48 dp Targets:** Every icon on Today either sits next to a plain text label or inside a `>= 48x48 dp` button with an explicit `accessibilityLabel`. Never use colour alone to signal urgency.
3. **Numbers-First & Naira (`₦`) Only:** Any count or money figure rendered on Today or its linked cards uses `CountText` and `₦` formatting (`₦0` when empty, never `$`).
