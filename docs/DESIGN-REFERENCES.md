# Ten design references for STEER mobile

Researched 14 November 2026. Ranked by usefulness to STEER's combination of proactive assistance, approvals, everyday planning, finance, education, and small-business work. Eight are shipping products; two are explicitly labelled showcases. This is a reference shortlist, not a recommendation to purchase the apps or copy their interfaces.

Sources are public product pages, developer listings, or the designers' own case studies. Historical feature tours are identified below rather than presented as the latest app release. The STEER adaptations are design recommendations, not claims that the referenced app already implements STEER's workflows. No app was installed or usability-tested in this research.

## Ranked shortlist

| Rank | Reference | Platform / status | Best STEER use |
| --- | --- | --- | --- |
| 1 | [Things 3](https://culturedcode.com/things/features/) | iPhone/iPad; shipping | Today, upcoming tasks, quiet information hierarchy |
| 2 | [Flighty](https://developer.apple.com/news/?id=970ncww4) | iPhone; shipping, Apple Design Award reference | Proactive briefing, leave-now alerts, live task status |
| 3 | [Linear Mobile](https://linear.app/mobile) | iOS + Android; shipping | Approval inbox, activity, work follow-ups |
| 4 | [Perplexity](https://apps.apple.com/us/app/perplexity-ai-agent-search/id1668000334) | iOS + Android; shipping | AI chat, research answers, sources, voice entry |
| 5 | [Monarch](https://www.monarch.com/features/tracking) | iOS + Android + web; shipping | Money overview, expenses, transaction review |
| 6 | [Square Point of Sale](https://squareup.com/us/en/app) | iOS + Android; shipping | Shop, sales entry, cart review, receipts |
| 7 | [Duolingo's core-tab redesign](https://blog.duolingo.com/core-tabs-redesign/) | iOS redesign case study; product also on Android | Study, quizzes, habit progress, consistent navigation |
| 8 | [Craft](https://www.craft.do/blog/craft-update-3-5-0) | iPhone/iPad reference; shipping product | Documents, study notes, daily plans, share previews |
| 9 | [Material 3 Expressive email examples](https://design.google/library/expressive-material-design-google-research) | Android-oriented design-system showcase | Action hierarchy, composer, accessible emphasis |
| 10 | [EverSync by Phenomenon Studio](https://dribbble.com/shots/26300984-EverSync-AI-Productivity-Planner-Mobile-App) | Mobile design showcase; shipping status unverified | Voice-to-task, planning, contextual AI suggestions |

## 1. Things 3 — a day that stays readable

**Reference evidence:** The classic Things 3 feature tour places calendar events above today's tasks, separates evening work, and exposes task details progressively. Its published iPhone example has a strong Today title, subdued secondary project labels, and generous space between sections. The tour's assets are historical, not a claim about the newest OS styling. [Feature tour and visual examples](https://culturedcode.com/things/features/).

**Borrow for STEER:** Put a compact schedule above a short priority list; make time, task title, and supporting context distinct. Let tapping a task reveal notes and tools. Use restrained surfaces for the everyday list so urgent approval cards remain noticeable. Suggest completion feedback that briefly acknowledges the action without shifting surrounding controls unexpectedly.

**Do not copy:** The star/moon identifiers, branded blue add control, exact row geometry, wording, or proprietary animations. STEER also needs a visible account of what the agent did; a conventional task list alone would hide its main value.

## 2. Flighty — proactive information with a clear next step

**Reference evidence:** Apple's 2023 design profile describes key information presented prominently, Live Activities, and adapting the presentation when connectivity disappears. The public imagery shows a compact status surface with route/timing details and a highlighted gate instruction. [Apple's design profile](https://developer.apple.com/news/?id=970ncww4).

**Borrow for STEER:** Give the morning briefing one dominant summary and the next useful action. Example: “Quote drafted; waiting for your review,” with a timestamp and a way to inspect the draft. Leave-now alerts should show the appointment, departure time, and reason. Preserve a compact status card as details expand; clearly mark stale or offline information.

**Do not copy:** Boarding-pass artwork, airline conventions, plane graphics, or the exact Live Activity composition. Do not imply that an estimate is live, or offer an iOS-specific surface as though it works identically on Android.

## 3. Linear Mobile — an inbox designed for decisions

**Reference evidence:** Linear's mobile page shows a compact dark inbox and documents read/unread, snooze, and other mobile actions. It is available on iOS and Android. [Mobile walkthrough and visuals](https://linear.app/mobile).

**Borrow for STEER:** Group pending approvals separately from completed activity. Each row should name the action, the affected person/account, and why it needs attention. Open a detail sheet with the full draft or change before presenting explicit actions such as “Send quote,” “Edit,” and “Reject.” Keep pending counts visible. Reserve swipe gestures for reversible organization such as snoozing.

**Do not copy:** Linear's issue taxonomy, brand palette, icons, exact typography, or gesture choreography. In STEER, a swipe must never silently authorize sending money, publishing, or messaging someone. A read notification and an approved action are different states.

## 4. Perplexity — conversational answers that expose their basis

**Reference evidence:** The developer's App Store listing describes cited research answers, follow-up threads, a library, assistant tasks, and voice input. The product's [mobile page](https://www.perplexity.ai/mobile) links iOS and Android. [Developer listing with preview images](https://apps.apple.com/us/app/perplexity-ai-agent-search/id1668000334).

**Borrow for STEER:** Keep the text/voice composer easy to reach. Present a short answer first, then expandable evidence and related follow-ups. Research outputs should carry inspectable source links. Agent work should use separate, clearly labelled status blocks for proposed, running, completed, and awaiting approval; this is a STEER adaptation, not a claim about Perplexity's exact implementation.

**Do not copy:** Its logomark, distinctive visual identity, preview artwork, exact source-card layout, or wording. Do not let a fluent answer stand in for proof that a tool succeeded. Sources belong to research claims; execution receipts belong to actions.

## 5. Monarch — financial overview with a path to individual records

**Reference evidence:** Monarch's public pages show account/financial summaries and describe consolidated, searchable transactions, review status, recurring spending, and support across web, iOS, and Android. [Tracking examples](https://www.monarch.com/features/tracking), [platform overview](https://www.monarch.com/).

**Borrow for STEER:** Lead Money with a few useful figures, a period selector, and a short list of changes needing attention. Let users drill from a category or total into its transactions. Pair charts with exact amounts and text explanations. Clearly distinguish recorded cash, estimates, and imported information; attach receipt access to the corresponding entry.

**Do not copy:** Monarch's brand, illustrations, category artwork, chart styling, or dashboard arrangement. Avoid assuming US banking connections or dollars. STEER's users may primarily use cash, mobile money, customer credit, and multiple currencies.

## 6. Square Point of Sale — speed with an inspectable sale

**Reference evidence:** Square distributes its POS app for iOS/Android and documents an item library, custom amounts, checkout, sales reporting, and configurable business modes. [Mobile app reference](https://squareup.com/us/en/app), [POS product overview](https://squareup.com/us/en/point-of-sale).

**Borrow for STEER:** Make product search, quantity adjustment, and a visible sale total quick to reach. Natural input such as “sold three blue shirts” should produce an inspectable receipt with the matched SKU, quantity, discount, and payment/credit status. Separate cash received from an unpaid balance. Keep a predictable path back to the day's sales.

**Do not copy:** Square's payment branding, hardware illustrations, exact checkout layout, or proprietary assets. Recording an already completed cash sale differs from initiating a payment or placing a supplier order; the latter needs STEER's approval flow. Do not imply Square's payment coverage exists in STEER.

## 7. Duolingo — consistent screens and useful learning feedback

**Reference evidence:** Duolingo's own design case study compares header, typography, spacing, and container experiments, then explains the final consistency decisions. Its lesson feedback article explains an answer-specific explanation pattern. [Core-tab design study](https://blog.duolingo.com/core-tabs-redesign/), [answer explanations](https://blog.duolingo.com/explain-my-answer-now-free/).

**Borrow for STEER:** Keep quiz progress, the current question, and the next action obvious. After answering, show correctness with text as well as colour, followed by a short explanation and the originating study material. Use a stable type/spacing system across quiz, habit, and progress screens. Celebration should be brief and optional.

**Do not copy:** The owl, characters, sounds, illustration style, button shapes, exact colour palette, or guilt-based messaging. Do not turn finance or work approvals into a game. The case study's rollout description is historical; it does not establish identical current screens on both platforms.

## 8. Craft — documents that remain connected to the day

**Reference evidence:** Craft's published task update describes unified daily-note tasks, calendar improvements, contextual completion, and iPhone/iPad task interactions. Its calendar help connects notes, scheduled tasks, and events. [Task update](https://www.craft.do/blog/craft-update-3-5-0), [calendar reference](https://support.craft.do/hc/en-us/articles/6778959743005-Event-Notes).

**Borrow for STEER:** Make a document easy to read, then expose summarise, extract tasks, or generate a quiz in a contextual action sheet. Keep extracted tasks linked to the source. A daily note can connect a briefing, meeting notes, and unfinished actions without duplicating them into unrelated screens. Show a share/export preview before an external action.

**Do not copy:** Craft's document templates, decorative covers, exact card styling, typography, or editor behaviour. Dense receipts and inventory records need practical data views. The Apple-calendar integration described in the help article is platform-specific, not a ready-made cross-platform solution for STEER.

## 9. Material 3 Expressive — emphasis that helps people find actions

**Reference evidence:** Google's design research compares email layouts and explains why a larger, more visible action near the keyboard can be easier to locate. It also cautions that expressive treatments depend on context and that removing useful labels can hurt usability. This is a design-system showcase, not a separate downloadable app. [Research and visual comparisons](https://design.google/library/expressive-material-design-google-research).

**Borrow for STEER:** Use size, contrast, and containment to establish one clear primary action. Keep text labels on important controls. Give voice entry or “Review draft” an accessible, reachable position, while keeping financial detail surfaces quiet. Create STEER's own colour roles and evaluate them in both themes.

**Do not copy:** Whole Google app screens, branded illustrations, exact component compositions, or every expressive effect at once. The research's performance numbers are not a promise about STEER. A prominent action still needs the appropriate preview and approval semantics.

## 10. EverSync — a concept for turning voice into structured work

**Reference evidence:** Phenomenon Studio's Dribbble case study describes urgency/category planning, voice-to-task, task gestures, and meeting-to-action workflows. Treat this as a designer showcase; this research did not establish a shipping app, production usability, or working AI. [Author's case study](https://dribbble.com/shots/26300984-EverSync-AI-Productivity-Planner-Mobile-App).

**Borrow for STEER:** Prototype a visible transcript that becomes editable task fields. Reveal the interpreted action, dates, people, and amounts before executing anything consequential. Keep voice capture, parsing, and the saved result visibly distinct. Use suggestions tied to the current task instead of a home screen filled with unrelated AI tools.

**Do not copy:** The EverSync name, artwork, palette, screen compositions, promotional claims, or assumed capabilities. Do not recreate a portfolio image as the finished product; first test keyboard visibility, long text, loading, corrections, and errors on a real phone.

## Suggested STEER prototype

Combine Things' readable daily structure, Flighty's proactive status hierarchy, and Linear's decision inbox. Treat these as separate problems solved consistently inside STEER's own visual identity. Use restrained surfaces for most content; keep expressive colour for the morning summary, learning feedback, and the primary action.

For the coordinator's A/B/C directions: A can test restrained dark surfaces; B can test the clearest everyday reading structure; C can test selective expressive colour. Only the available local `steer-design$o.png` was visually inspected here; it shows the bold, warm direction. The separately named A/B/C image files were not available at the posted paths, so this report does not claim to have compared all three images.

Concrete next prototype: Today with an overnight summary, two approval cards, and upcoming work; an approval detail with the full draft, recipient and effect; a shop sale with ambiguous-product correction and credit; a quiz answer with source-backed explanation. Reuse one navigation, type scale, spacing system, and set of status labels across them. Validate large text, reduced motion, light/dark contrast, offline/stale information, keyboard overlap, and long names before polishing effects. This recommendation does not select the user's final theme.

## Visual-source handling

Links point to the owners' public visual examples. No redistribution/reuse licence for third-party artwork was verified, so screenshots and assets are not bundled in `docs/design-refs/` or the app. The top three public reference images were inspected for research in a temporary local folder only. No private account, paid gallery, or paywall was accessed. Mobbin was considered as a discovery aid, but its public page did not expose enough verifiable screen detail for a ranked entry; the list uses inspectable primary references instead.
