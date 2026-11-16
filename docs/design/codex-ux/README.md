# STEER: Codex independent UI/UX specification

Design proposal, 16 November 2026. This folder is separate from Antigravity's proposal so the two can be compared. **No Lunacy. No mobile UI or backend implementation is included.** The supplied silver mark and black/white direction supersede the earlier orange and blue references.

The working inventory is **111 mobile destinations: 108 ordinary/contextual-role pages and three platform-admin pages**. It reuses the IDs in [the canonical screen map](../SCREEN-MAP.md). Android/iOS share these designs. The three phone-hands pages remain deferred. This is a whole-product planning estimate, not 111 launch screens or a claim that the mobile UI is built.

Read the specification in this order:

1. [Brand, typography and supplied icon inventory](BRAND.md).
2. [Navigation, common controls and interaction rules](INTERACTION-CONTRACT.md).
3. [Access, Today and account screens](01-access-today-account.md).
4. [Agent, approvals, tools and creation screens](02-agent-tools.md).
5. [Personal organization and learning screens](03-personal-learning.md).
6. [Shop screens](04-shop.md).
7. [People, support and admin screens](05-people-support-admin.md).
8. [Sheets, decisions, recovery and implementation gaps](OVERLAYS-AND-DECISIONS.md).

Use the [connection map](NAVIGATION.md) to follow end-to-end journeys. The [manual-tool form appendix](TOOL-FORMS.md) covers **277 available manual tool schemas** from an isolated source-registration inspection (278 registered tools including one agent-only orchestration tool). These forms reuse module pages; they are not 277 additional screens and some still require an AI provider.

The [four-screen image](codex-comparison.png) and [standalone HTML design sheet](comparison-preview.html) illustrate Today, Chat, Voice and Approvals with sample data. They are static design artifacts with no live actions. [Comparison notes](COMPARISON.md) describe differences from Antigravity's independently authored sample and the verification still needed.

Every screen inherits the common controls and state rules. Its own entry describes the additional visible controls, their destination/action, and the reason for the connection. Data fields derive from the cited source modules; a proposed presentation must not be mistaken for a completed client binding. Optional controls are conditional on actual record capabilities, ownership and server configuration.

The [source appendix](SOURCE-APPENDIX.md) records static route declarations and request fields for implementation review. It is evidence of source contracts, not a live deployment test. The screen documents intentionally keep endpoint names out of customer-facing wording.

For comparison, score both independent proposals on first-task completion, discoverability without prompting the agent, approval comprehension, recovery from interruption, accessibility, visual coherence and completeness of control destinations. Do not select a winner from a moodboard alone; walk through the same tasks using both sets of screen specifications.
