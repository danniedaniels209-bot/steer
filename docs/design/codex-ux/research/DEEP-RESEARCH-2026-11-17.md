# STEER: Codex independent product and UX research

**Research date:** 17 November 2026. **Status:** desk research and read-only source audit complete. Design and build remain paused. This report does not change the existing screen inventory or implement its recommendations.

## 1. Decision brief

STEER should feel like a small, personal working environment with a large capability library behind it. My recommendation is a hybrid of visible navigation, direct tools, contextual record actions and optional AI assistance. A person should be able to record a sale without writing a prompt, ask for help without knowing a tool name, and understand exactly when a draft becomes a real action.

The most valuable changes are:

1. Keep primary navigation and user pins stable. Personalize suggestions separately.
2. Optimize for a completed, understood task, not the smallest advertised tap count.
3. Separate finding a tool, asking AI, reviewing a proposed action and executing it.
4. Make outcomes truthful: drafted, submitted, delivered, recorded and unknown are different states.
5. Use the requested black/white identity with readable type and restrained glass effects. Appearance needs its own evaluation; it cannot establish usability.
6. Treat connector eligibility, costs, permissions and native capabilities as product constraints before promising them.

An important new finding concerns WhatsApp: Meta's current AI-provider policy restricts general-purpose assistants to markets where Meta is legally required to allow them. STEER therefore needs to assess a business messaging integration separately from distributing its general assistant inside WhatsApp. Nigeria is not listed among the permitted markets on the policy page reviewed today. This is a planning constraint, not a determination of STEER's legal classification. [Meta: AI-provider policy](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers/)

## 2. Method and evidence boundaries

I independently reviewed official Apple, Android, W3C, Google PAIR, Microsoft Research, LinkedIn and Meta documentation; two primary HCI papers; and official Todoist, Notion and Shopify product documentation. I compared those findings against STEER's own specifications and selected implementation contracts. Other agents' reports were not used as research sources.

Evidence is distinguished throughout:

- **External evidence:** a platform recommendation, documented product behavior, standard or research result. Platform advice is not an experimental finding.
- **Project fact:** something visible in the inspected source or existing design inventory. Static inspection does not prove deployment behavior.
- **Recommendation:** my proposed application to STEER. It requires implementation and validation.
- **Hypothesis:** something to test with people; no STEER usability participants were recruited for this report.

The W3C Understanding pages cited below are informative explanations of the linked normative WCAG criteria. Browser CSS pixels, Android dp and Apple points are different units. An HTML prototype check does not certify a native app.

## 3. What exists, and what the research must not assume

The current specification estimates **111 active destinations, 30 overlay contracts and 19 recovery/decision entries**. These are planning artifacts, not completed mobile screens. `mobile/App.tsx` still returns `null`. The documented tool snapshot has **278 registered tools, including 277 direct/manual tools and one agent-only orchestration tool**; the engine loader lists 43 capability areas. These counts do not imply 277 separate pages or that every deployment has every capability.

| Inspected project fact | Consequence for UX |
| --- | --- |
| Direct-tool execution validates arguments and uses a confirmation flag for tools marked as requiring approval. It bypasses the agent approval queue. | A direct action and an agent proposal need distinct execution paths, even when their human review summaries look similar. |
| The authenticated `/v1/tools` catalogue iterates the loaded registry. | Use the live catalogue rather than the static HTML snapshot. Do not assume catalogue membership proves every permission, dependency or connector is ready; enforce authorization at execution too. |
| Some direct tools call AI internally. | “Use tool directly” cannot mean “free, offline, or no AI provider required.” |
| OCR defaults to `save_to_documents=true` and `create_expense=false`. | Scanning may save a document. The interface must disclose that effect and keep expense creation separate. |
| Voice cancellation explicitly stops local work; an accepted server request may finish. | Avoid promising that a local Stop button reverses or cancels server actions. |
| Activation is online first; a valid cached lease can permit later offline use. | First install and expired activation need honest connection gates. Do not advertise unrestricted offline access. |
| Tool search verifies documented names, and the HTML simulates native entry points. | Name matching is not novice findability. Simulated Share, camera capture and phone shortcuts are not installed OS integrations. |

Source anchors: [mobile root](../../../../mobile/App.tsx), [direct tools](../../../../engine/src/steer/api/direct_tools.py), [engine loader](../../../../engine/src/steer/plugins.py), [OCR](../../../../engine/src/steer/ocr/api.py), [voice lifecycle](../../../../mobile/src/voice/session.ts), [activation](../../../../mobile/src/device/activation.ts). The relative paths resolve from this report's research folder to the STEER repository root.

## 4. Navigation: stable locations, adaptable content

Apple treats tabs as persistent top-level destinations, recommends labels and preserved section state, and warns that hidden overflow destinations are harder to discover. Android's compact navigation guidance uses three to five peer destinations; drawers are less suitable for frequent navigation on small screens. These recommendations support a small visible navigation structure, but do not prove our exact five labels are optimal. [Apple tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [Android navigation patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns)

A CHI 2004 study compared static, user-customized and automatically adapting desktop split menus with 27 participants. Static menus were faster than adaptive menus; user customization also outperformed adaptation under some conditions and was preferred overall by most participants. This is relevant caution about moving controls, not direct evidence about modern mobile tabs. [Findlater and McGrenere, primary paper](https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf)

**Recommendation:** retain Today, Chat, Approvals, a chosen workspace and Me as the baseline to test. Let the user explicitly select Shop, Study, Class or another workspace. Keep that choice and tab order until they change it. Preserve each tab's position and unsent draft where appropriate. Do not automatically reorder Chat and Approvals because a different interest became popular.

User pins should remain in their chosen order. Recommendations belong in a separate For you area with a short reason and Pin/Dismiss controls. Avoid moving suggestions while someone is reaching for them. Never insert an urgent-looking bill, exam or low-stock alert without an actual qualifying record.

An empty Approvals section should explain that nothing needs review. A Chat tab opens Chat; a visible microphone can open voice. Long-press voice may be an extra shortcut, but cannot be the only discoverable route.

## 5. Discoverability: people know their problem before our tool names

The current two-navigation-tap claim is precise but narrow: All tools, type a known action, select it. It excludes typing, scrolling, setup, form fields and confirmation. It does not demonstrate that a novice knows what to type or can finish the task quickly.

**Recommendation:** make the finder resolve ordinary task language, spelling variants and ambiguous requests. Show distinct result types with plain explanations: a tool to open, an existing record, or a draft question for AI. Selecting an AI option should require an explicit send. Finding a tool should not silently start a paid AI call.

Examples for testing, not claims of implemented language support:

| Person says/types | Expected interpretation | Ambiguity to expose |
| --- | --- | --- |
| “Someone owes me” | Customer/debtor ledger | Find an existing debt or record a new one? |
| “Money I spent” | Add expense | Amount, currency, date and personal/business scope |
| “Make questions from these notes” | Source-based quiz preparation | Practice quiz versus a teacher's controlled assessment |
| “inv” | Several plausible matches | Invoice, inventory and invite must not silently collapse into one |
| “Send Ada 20,000” | Clarify intent | Message, invoice, ledger entry or an unsupported funds transfer? |

Search examples need participant vocabulary from the intended launch market. Do not claim support for Pidgin or another language solely because a model sometimes understands it. Pair a searchable index with browsable groups and concrete examples so users can recover when words fail them.

## 6. Useful comparisons, with limits

These are documented interaction patterns, not evidence that STEER will achieve the same results or that the products are interchangeable.

| Primary product source | Documented pattern | STEER application to test |
| --- | --- | --- |
| [Todoist Quick Add](https://www.todoist.com/help/todoist/features/use-task-quick-add-in-todoist-va4Lhpzz) | Structured task details can be recognized while typing; recognized date text can be corrected or parsing disabled. | Show interpreted fields as editable values before commitment. Keep ordinary forms available. |
| [Notion search](https://www.notion.com/help/search) | Search includes recent content and distinguishes an AI search mode. | Keep recent work accessible; distinguish record/tool lookup from AI assistance. Desktop shortcuts are not a mobile navigation specification. |
| [Shopify POS smart grid](https://help.shopify.com/en/manual/sell-in-person/getting-started/smart-grid) | Users configure tiles for frequently used products and features, with location and permission context. | Offer stable user-owned shortcuts and make business context visible. Personalization must not grant business privileges. |

For STEER, contextual actions may reduce effort more than a more intelligent home page. A receipt already has an amount and merchant; an email already has a thread and participants. Carry that source into the next draft instead of asking the user to re-enter it.

## 7. First use: reach one useful result without a configuration interview

Apple recommends brief onboarding, contextual teaching and postponing nonessential setup. Android recommends requesting permissions in context and supporting useful alternatives after denial. Those recommendations favor progressive setup, with genuine prerequisites explained separately. [Apple onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding), [Android permissions](https://developer.android.com/training/permissions/requesting)

**Recommendation:** keep the requested name and multiple-interest introduction short. Explain that interests arrange suggestions and can be edited; they do not restrict which tools are available. Offer a concrete first task next: add a task, review a receipt, or prepare a study aid. Defer microphone, camera, inbox connection and provider credentials until the selected task needs them. Do not promise a specific onboarding time before measuring it.

The implementation needs a mapping between presentation choices and backend onboarding fields. The existing backend separates role and goals, and uses question answers plus a finish operation. A card called Care or Family is not automatically a valid goal enum. Locale can suggest timezone and currency, but those values must be editable, especially for business records and travel. Proposed shortcuts must not silently grant an account role.

Sources: [onboarding API](../../../../engine/src/steer/onboarding/api.py), [questions and allowed values](../../../../engine/src/steer/onboarding/service.py). Provider instructions already have a server route; [key-guide endpoint](../../../../engine/src/steer/api/core.py) can support contextual setup and return to the preserved draft. Configuring a key must not automatically execute that draft.

## 8. AI interaction: clear authority and visible outcomes

Microsoft's CHI 2019 guidelines recommend communicating capabilities and limitations, supporting correction and dismissal, handling uncertainty, adapting cautiously and explaining consequences. Google PAIR similarly distinguishes a useful mental model from human-like presentation that encourages inflated expectations. These are design foundations, not proof that an animated agent is trusted or understood. [Microsoft primary paper](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf), [PAIR mental models](https://pair.withgoogle.com/guidebook-v2/chapter/mental-models/)

**Proposed common journey:**

```text
Input or source record
  -> choose/resolve intent
  -> clarify missing or ambiguous fields
  -> edit draft and inspect consequences
  -> authorize the specific action where needed
  -> execute
  -> show verifiable result, partial result, failure or unknown outcome
```

Each transition needs a distinct label. “Draft reply” does not send email. “Record payment received” changes a ledger; it does not transfer money. “Saved document” does not mean an expense was recorded. “Listening” and “Working” describe different stages. A living STEER mark can accompany status, but cannot replace it.

Review should name the actual recipient, amount/currency, account/workspace, channel and resulting change. If critical arguments change after review, require a new review. For harmless local edits, avoid repetitive confirmation dialogs. WCAG's error-prevention criterion provides reversible, checked or confirmed approaches for consequential submissions; it does not demand a modal before every ordinary save. [W3C error prevention](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html)

**Recovery recommendation:** preserve the draft when access or setup fails. After a potentially accepted write times out, show “Outcome not confirmed” and inspect status or the destination record before offering another submission. A safe retry depends on the operation's actual backend semantics; a universal Retry button cannot establish duplicate prevention. A robust start/status/cancel contract remains a prerequisite for promising reliable immediate agent cancellation.

## 9. Concrete loopholes to close before implementation

These are source-grounded design risks or proposed checks. They are not demonstrated security exploits.

| Risk or misleading shortcut | Required behavior |
| --- | --- |
| Selecting a goal is treated as authorization | Keep presentation preferences separate from effective server roles and resource permissions. |
| Switching account/server/business while editing | Bind drafts, source IDs, cached views and credentials to scope. Ask how to handle a scoped unsent draft before switching; never silently send it through another identity. |
| OCR is described as read-only | Show whether the image/document will be uploaded and saved. Inspect extraction, especially totals, before creating an expense. |
| A person called Ada matches several contacts | Show disambiguating business/contact details before selecting the recipient. Never infer currency from a name. |
| A timed-out send offers immediate Send again | Inspect delivery/activity where supported; preserve an unknown state when verification is unavailable. |
| A stale approval remains actionable | Refresh current arguments and status; prevent repeat decisions and explain already-completed or revoked items. |
| A support reply and internal note share an unlabeled composer | Make audience explicit before typing and again before an external send. |
| Teacher help exposes private answers or results | Separate draft assistance, assessment access and permitted result release. |
| A document tells the agent to send data elsewhere | Treat retrieved content as untrusted data; validate tool authority and arguments outside model output. |
| A successful-looking overlay replaces an unavailable capability | Explain the missing dependency, preserve work and offer a real alternative; never invent delivery or native access. |

OWASP identifies indirect prompt injection through external documents and websites and recommends privilege controls and human review for high-risk operations. For STEER, source content should not become authority to send, publish or disclose. The table above applies that threat model; it does not assert a reproduced injection against this repository. [OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)

## 10. Different jobs: contextual workspaces, shared foundations

PAIR recommends beginning with real workflows and determining where AI adds value rather than assuming automation is always appropriate. This supports choosing bounded jobs that STEER can demonstrably complete. [PAIR user needs](https://pair.withgoogle.com/guidebook-v2/chapter/user-needs/)

| Context | End-to-end journey to validate | Boundary that must stay visible |
| --- | --- | --- |
| Shop/market trader | Find product -> review sale -> receipt -> customer ledger | Stock effects, business scope and payment recording; no implied bank settlement |
| Student | Import notes -> inspect source -> create/review cards -> practice | OCR/model errors; practice content differs from a released formal assessment |
| Teacher | Select material -> draft questions -> inspect marking -> record permitted results | Human review, protected answers, class membership and release rules |
| Employee/freelancer | Select email -> draft tasks/reply -> review -> save/send | Imported inbox access does not imply a complete mail client or working outbound delivery |
| Household | View bill -> reminder or reviewed expense -> receipt/history | Recording or reminding does not pay a utility bill |
| Customer-care staff | Open permitted business -> ticket -> internal note or external reply | Audience, business identity and current role |

One person may use several contexts. Shared contacts, documents, tasks and history should reduce repeated input while preserving ownership. A job-specific home should prioritize relevant actions, not hide the rest of the library. “Useful across many jobs” is credible positioning; “can perform any job” needs much more evidence and ignores unsupported specialist workflows.

## 11. Visual direction and accessibility

My proposed direction remains compatible with the supplied silver STEER mark: a white or restrained near-white canvas, black primary elements, readable gray hierarchy and carefully bounded translucent surfaces. This is a design recommendation, not an experimentally proven premium palette. Compare light and dark versions using the same content, font size and tasks; do not attribute a layout advantage to color alone.

Use Inter or platform text styles for functional content. Reserve Bebas Neue or another display face for occasional large headings, if it improves the hierarchy. Keep money, names, warnings and form labels in a highly readable face. Apple advises preserving text hierarchy under user size changes and avoiding weights that are hard to read. [Apple typography](https://developer.apple.com/design/human-interface-guidelines/typography)

Specific acceptance checks:

- **Touch:** design Android targets around 48dp, including clear, send, chips and close controls. Check expanded hit areas for overlap. The HTML's measured 48 CSS pixels are not native dp evidence. [Android accessible defaults](https://developer.android.com/develop/ui/compose/accessibility/api-defaults)
- **Web minimum:** WCAG 2.2 AA's target-size criterion uses 24 CSS pixels or qualifying spacing/exceptions; its enhanced criterion uses 44. Neither value should be misreported as a universal 48px standard. [W3C target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- **Text contrast:** normal text generally requires 4.5:1 and qualifying large text 3:1. Evaluate the actual composite background under glass. Inactive controls have an exception; a disabled button below 4.5:1 is not automatically a failure of this criterion. [W3C contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- **Scaling:** test the web prototype with text enlarged to 200% without loss of function; separately test native platform text settings. Reduce columns and let content grow instead of shrinking labels. [W3C resize text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)
- **Meaning:** use labels, shape or other visible cues alongside any status color. Black/white alone does not solve accessible naming, focus or contrast. [W3C use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- **Focus:** a sticky Ask dock, keyboard or overlay must not hide the focused control. Test form errors and bottom records as well as the home screen. [W3C focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)

Additional proposed checks: VoiceOver and TalkBack names/order/status announcements; native Back and dismissal behavior; portrait/landscape and small displays; reduced-motion and reduced-transparency settings. Glass and spring animation should be enhancements with readable, static fallbacks. Do not place required explanations behind animation or rely on a moving mark to convey progress.

## 12. Offline, quick actions and incoming shares

Android's offline-first guidance requires an actual local data source and explicit network synchronization design. It supports useful offline subsets, not a promise that every remote mutation can be safely queued. [Android offline-first](https://developer.android.com/topic/architecture/data-layer/offline-first)

**Recommendation:** distinguish local draft, not submitted, pending supported sync, synced, failed and uncertain. Do not infer a universal outbox from the presence of task synchronization. Keep offline stock/sales assumptions explicit. A cached view should state when it was last updated, without implying its permissions or balances are current.

Native shortcuts and inbound shares require real OS registration and routing. Android documents static, dynamic and pinned shortcuts, and receiving shared content through declared types and handlers. Apple's archived Share Extension guide also emphasizes previewing and validating shared input; that archived document is an interaction reference, not a current SDK recipe. [Android shortcuts](https://developer.android.com/develop/ui/compose/system/shortcuts/creating-shortcuts), [Android receiving shares](https://developer.android.com/develop/ui/compose/sharing/receive), [Apple archived Share guide](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html)

A proposed incoming path is: shared artifact -> required sign-in/activation gate -> inspect artifact and destination -> choose a relevant action -> review. Preserve the original intent through the gate where supported. Opening STEER from a notification, quick action or shared PDF must not automatically upload, message or write under an unexpected account. Reuse existing destination families instead of creating duplicate versions of every screen.

## 13. Integrations and honest cost language

LinkedIn provides different permissions and partner programs; most require explicit approval, while some sign-in and sharing permissions are self-service. A LinkedIn button therefore cannot promise unrestricted inbox, recruiting or Sales Navigator access. The inspected STEER design should classify this as planned until the specific connector and allowed operations are implemented and verified. [LinkedIn API access](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access)

Meta's platform is business messaging with business account resources, permissions and delivery webhooks. It is not a grant of unrestricted access to someone's personal WhatsApp conversations. Its current documentation also distinguishes AI-provider eligibility and pricing. Do not reuse older assumptions about universally free service messages. Exact eligibility and costs must be checked for the use case, market and account before launch. [Meta platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform/), [Meta AI-provider policy](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers/)

**Proposed connector states:** Available -> Setup needed -> Connected -> Tested -> Action submitted -> Delivered/failed/unknown, where those states are actually supported. Keep authentication separate from delivery verification. Show concrete requirements and any known charge before a paid action. If cost is unavailable, say that rather than inventing a free estimate. User-supplied API keys change who pays; they do not make computation free.

## 14. Priorities when design/build resumes

These are proposed acceptance gates, not completed fixes.

| Priority | Change | Evidence needed to accept it |
| --- | --- | --- |
| P0 | Truthful draft/execute/outcome states and consequential review | Users can explain what will happen; accepted writes are not blindly repeated after interruption. |
| P0 | Scope and permission boundaries | Account/business changes, stale approvals and revoked access cannot silently reuse an old identity. |
| P0 | Readable forms and controls | Actual device text scaling, focus and assistive-technology checks pass; every required control remains usable. |
| P0 | Capability and connector truth | Enabled actions correspond to implemented, permitted operations; limitations have a real recovery path. |
| P1 | Stable primary navigation and pins | Users can return to a learned location across sessions without automatic relocation. |
| P1 | Short first use and contextual setup | First useful task can finish without unrelated credentials/permissions; denied permissions preserve alternatives. |
| P1 | Finder vocabulary and record actions | Unprompted participants find tools using their own words; source context survives the handoff. |
| P2 | Native shortcuts, incoming shares and richer motion | Real OS entry points and lifecycle tests work; visual polish does not obscure task state or degrade accessibility. |

The existing 111/30/19 inventory remains the planning baseline. Some items may become shared sheets, conditional destinations or later-release features. Freeze the launch count after choosing launch journeys and validating navigation; additional research findings are not automatically additional screens.

## 15. Validation plan: what desk research cannot answer

Run an initial formative study with a proposed **12-16 participants across four overlapping cohorts**: shop operators; students/teachers; employees/freelancers; household or care organizers. Include people with lower digital confidence and relevant accessibility needs. This is a practical recruitment proposal, not a statistically representative sample or a universal minimum. Use pilot results to size any later confirmatory comparison.

Use identical mock records and counterbalance design order. Give task goals, not tool names. Keep style preference ratings separate from task results. No real credentials, payments or customer messages are necessary.

| Scenario | What it tests |
| --- | --- |
| “You bought supplies. Record what you spent from this receipt.” | Vocabulary, Scan disclosure, extraction correction, currency and scope |
| “Ada owes your shop money. Prepare a reminder.” | Contact ambiguity, record context, draft versus send comprehension |
| “Use these notes to practice for an exam.” | Source discovery, review and practice/assessment distinction |
| “Turn this email into work you can track.” | Context handoff, selection of extracted tasks, hidden write effects |
| Return tomorrow and find yesterday's tool | Spatial memory, stable pins and changes in For you |
| Deny microphone permission, then continue | Permission recovery and visible text alternative |
| Interrupt after submitting a consequential action | Unknown-state comprehension and duplicate-submission behavior |
| Change business with an unsent reply | Audience/identity awareness and draft preservation |
| Enlarge text and complete the bottom form fields | Real layout, focus, keyboard and touch behavior |

Measure unassisted task completion, time including typing/setup, wrong-tool selections, backtracks, lost context, recovery success and whether the participant correctly explains the effect and audience before commitment. Record repeat-session performance. A fast journey that sends to the wrong person is a failed task.

Questions still open: whether five tabs fit actual users' priorities; whether Approvals deserves permanent primary placement for mostly manual users; which words/groupings work in launch languages; how much personalization helps repeat use; which first task provides value without a connector; and which glass/light/dark treatment people prefer after accessibility and task performance are controlled.

## 16. Source register and handoff

All **27 linked web sources** were accessed **17 November 2026**. The two research papers are dated **CHI 2004** and **CHI 2019**; they are foundational evidence, not current mobile-product trials. Current platform/help pages were checked directly. Android navigation showed an update of 10 November 2026; the final check of Todoist Quick Add showed 11 November 2026. Meta's AI-provider page includes an October 2026 update and remains especially time-sensitive. The Apple extension document is explicitly archived.

The inline links are the source register: Apple HIG navigation/onboarding/typography; Android navigation/permissions/accessibility/offline/shortcuts/sharing; six W3C criterion explanations; Microsoft and UBC primary papers; two Google PAIR chapters; three official product guides; LinkedIn access documentation; and Meta platform/policy documentation. Recommendations and proposed tests are my synthesis rather than reported results from these sources.

Project specifications used: [inventory and scope](../README.md), [discovery and context](../DISCOVERY-AND-CONTEXT.md), [overlays and recovery](../OVERLAYS-AND-DECISIONS.md), [tool schemas](../TOOL-FORMS.md), [navigation](../NAVIGATION.md), [source appendix](../SOURCE-APPENDIX.md).

No mobile code, paused HTML demo, other agent proposal, existing Downloads ZIP or handoff prompt was modified for this research. The main recommendation is to validate a small set of complete journeys with truthful state and scope before expanding visual polish or advertising the whole tool catalogue as a finished app.
