# Today dashboard: evidence and proposal (Codex)

Research note for the owner, 21 November 2026. This proposes a later design decision; it does not change the approved Today screen.

## What the evidence supports

| Finding | Confidence and limit | Implication for STEER |
| --- | --- | --- |
| People devote more viewing time to the first part of a page. NN/g eye tracking found 57% of viewing time above the fold and 74% in the first two screenfuls. | **Strong for web pages; indirect for a native app.** The figures are viewing time, not tap rates. [NN/g](https://www.nngroup.com/articles/scrolling-and-attention/) | Put the next useful action and urgent state in the first screenful. Let lower content scroll. |
| In Baymard's mobile commerce testing, 70% of people scanned nearly the whole homepage on first arrival to learn what it offered. | **Strong for first visits to mobile commerce; indirect for repeat STEER users.** [Baymard](https://baymard.com/mcommerce-usability/benchmark/mobile-page-types/homepage) | First-day Today should show the range of things STEER can help with; do not make it a single-purpose page. |
| Important actions should be prominent and related items grouped. | **Design guidance, not a measured ideal tile count.** [Material Design](https://m1.material.io/usability/accessibility.html) | One clear primary action; a small, labelled shortcut group. |
| Personalization is a prediction and may be wrong as needs change. | **Established usability guidance; no STEER-specific A/B evidence.** [NN/g](https://www.nngroup.com/articles/personalization/) | Keep manually pinned tools stable. Fill only unpinned slots from actual use, and provide Edit/Reset. |
| Leading task products show work due today and separate later work: Todoist's Today view spans projects; its Upcoming view handles future tasks. | **Product pattern, not proof it will work for STEER.** [Todoist](https://www.todoist.com/help/todoist/get-started/get-started-with-todoist-OgNNJR) | Show one next due item on Today; keep the full list in Tasks/Calendar. |

There is **no defensible universal number of items people scan** or proof that STEER users mainly use Today. Treat a four-shortcut row and two live cards as a design hypothesis. Measure first-week Today taps by destination, search starts, scroll depth, time to first action, and repeated visits by user segment; then revise. Avoid inventing an "80% of journeys" figure. On low-RAM Android, render only the visible summary here and defer large lists and expensive content to their own screens ([Android guidance](https://developer.android.com/topic/performance/improving-overview)).

## What Today should contain

- **First:** pending decisions with count and plain wording (or "Nothing waiting"), one next due task with a real time, and an honest connection/working state. If approvals exist, their card is the primary action and opens Decisions. Otherwise, "Plan your day" is primary.
- **One tap away:** four labelled shortcuts, editable and ordered by the user; vacant slots may adapt from actual use. Search STEER opens search for a tool, item, or question. The center STEER control remains the direct agent entry, or Decisions when approvals need an answer. Briefing and full task lists stay one tap away.
- **Keep elsewhere:** account balances and private message previews, long feeds, charts, every tool tile, promotions, streaks, sample data, and automation controls. Money and Shop surface as shortcuts only when pinned or genuinely relevant; sensitive amounts should not appear on the home screen by default.

## Proposed 360 × 800 dp composition

```text
0–115    Safe area; TODAY / concise greeting; labelled Scan and Me buttons
115–215  One wide primary card: "2 need your OK" → Decisions
         Otherwise "Plan your day" → Day plan
215–270  Status line: "STEER is ready / working / waking / offline"
270–390  Pinned [Edit] — up to four labelled, 48 dp+ shortcuts
390–470  Next up — one actual due item and time → Tasks or Calendar
470–545  Today's briefing — title or "Make your first briefing" → Briefing
545–625  Space for scroll cue / large text; no filler card
625–700  Fixed Search STEER field; + opens All tools, mic opens Voice
700–800  App navigation; center STEER button remains visible
```

The first screenful holds the primary action, current state, and shortcuts. The briefing may sit below the fold at large text sizes; the screen scrolls without covering the fixed search and navigation. Never shrink text to force all groups above the fold. First-day state uses enabled default shortcuts, "Nothing waiting", "Nothing scheduled", and an explicit "Finish setting up STEER" action. Loading, offline, and error states must not look like zero data.

## Plain UI rules

Use everyday labels ("Needs your OK", "Next up", "Search STEER"), text alongside icons, 48 dp touch areas, visible dates and Naira where money is genuinely shown, and immediate action feedback. Colour may reinforce urgency but cannot be its only signal. Keep the misty grey, black/white, single orange accent. Do not change language or add slang by guessed user identity. Test this layout on 360 × 800 and 200% text, including a shop owner, a student, and a new user with no data.
