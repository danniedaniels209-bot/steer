# Navigation and shared control contract

The mobile UI is still a design proposal. Every destination below needs a client implementation. Existing backend actions do not prove that its proposed button is already wired.

## Shell and route identity

Keep five labelled tabs: **Today (S11), Chat (S16), Approvals (S19), Shop (S23), Me (S27)**. Today prioritizes the next useful action; Chat is the agent; Approvals is a visible decision queue; Shop keeps frequent trade actions reachable; Me holds account and configuration. A user without a shop sees a simple optional setup entry, not a compulsory business-registration journey.

Each tab preserves its own stack. A route carries the account/server scope, record identifier and return origin. A cross-link opens the same record design rather than creating another Contacts, Documents or Approvals screen. The back destination is the actual origin, not always the module root. A notification cannot silently change the active shop, support workspace, account or space.

All tools is prominently available on Today and Me. Messages is available on Today and Chat. Do not put 111 routes in a drawer. The hub groups Planning, Money, Learning, Creation, People and Work; search makes less frequent tools discoverable. Role choices personalize order and suggestions; they do not permanently lock ordinary tools away.

## Controls inherited by every applicable screen

| Control | What it does and why |
| --- | --- |
| Back / platform Back gesture | Close keyboard first when appropriate, then the top overlay, then pop one route to its origin. Tab roots do not invent a Back loop. Active call/quiz/edit exceptions are specified on their pages. |
| Close / Cancel in an editor | Return to its parent without applying unsaved changes. If changed, open O07 with Keep editing / Discard. A confirmation dismissal never executes the action. |
| Save / Create | Validate visible required fields locally and on the server; focus the first error. Submit once; disable duplicate taps while pending. On success refresh the parent and return to the saved record or list as specified. No generic 'success' before acknowledgement. |
| Search | A labelled field with a clear-text button; empty query restores the list. Search stays within the current module unless clearly labelled All tools. No invented global search of private conversations. |
| Filter / section tabs | Update the current list/result on the same page; expose the selected filter and an accessible count. Clear filters restores the full permitted list. Empty filtered state offers Clear filters. |
| Row / card | Open the record destination named in its screen spec, carrying the record ID. A chevron implies navigation. A checkbox changes selection/completion only; avoid overlapping tap targets. |
| Refresh / pull-to-refresh | Reload a read operation; keep scroll position and unsaved input. It never repeats Send, Pay, Submit, Approve, Import, Generate or a sale. |
| More | Only contains the actions explicitly listed for that page/record. No unexplained three-dot control. Its accessible label names the record. |
| Retry | Retry failed reads automatically only when harmless. For mutations inspect current status first; an uncertain result goes to O08 and the actual record/activity, never blindly repeats. |
| Share / Download | O16 selects an explicitly permitted artifact, then OS share/save where available. Show exactly what leaves the app. Share does not grant space membership or reveal quiz answers. |
| Add attachment | O14: choose file/camera/available document, show preview and remove before submission. Request permission at use; cancellation preserves the draft. No fake camera scan if native capture is not implemented. |
| Ask STEER about this | S16 with a visible context chip and an editable prompt, not an immediate consequential action. Removing the chip removes that context. Attach only the fields the user is entitled to share. |
| Help / permission explanation | Inline short explanation plus the specific recovery action. Show device settings only after permission denial; provide an alternative such as typing or choosing a file. |

## Action and state semantics

The user's direct manual action and an agent proposal are distinct. A manual consequential action opens O01 with exact recipient/items/amount/channel and calls the source action after explicit confirmation. The generic tool runner uses its actual confirmation contract. Agent consequential actions open **S19**; editing and approving remain one deliberate operation. Autonomy rules never override mandatory approvals. Authentication, secrets, device authority and permission configuration stay user-only.

Preserve draft, record identity and operation identity through setup detours. A missing sender/key opens N19/S28/S76 (N18 for inbox access), then returns to the original editor with a **Review again** step. Every **Add your own key** message, including Chat S16, run detail N09, composer S71, direct tool S73 and D06 recovery, carries the actual provider ID plus origin/scope; it opens `GET /v1/ai/key-guides?provider=<encoded-id>` in the matching setup form with instructions inline beside its paste field. Missing provider identity requires an explicit choice. AI IDs route to S28/O09, `tavily` to S76, `gmail`/`outlook` to N18 for reading or N19 for sending. Never include credentials or entire message contents in route URLs; preserve drafts in the existing scoped workflow. A guide request returning 404, failing or changing provider must not show stale instructions, clear the originating task or trigger the pending action. Configuration success never auto-sends. A link or QR preview never automatically joins, approves, transfers ownership or starts a call.

Data-backed screens show Loading, Ready, Empty, Stale/offline and Failed states. No skeleton flashes forever: explain server waking and provide connection help. Network failure alone does not log out the account. First activation is online; cached offline access requires a valid scoped lease. An expired lease, device suspension, required update or confirmed invalid session follows D01–D04 in the decision catalogue.

Only task/list offline persistence and supported nearby transport have the documented local contracts. Other forms can preserve a local draft where implemented, but must say **Not submitted**. Do not display a queued server action unless a real outbox owns it. Shared-space items, phone-local task copies and nearby received copies remain visibly different.

## Visual composition by work type

Today has one large useful question, a compact day summary, a short priority list and reachable Ask/voice controls. Chat gives text the space; action receipts and citations expand separately. Approvals puts the consequence before the approve button. Shop keeps search, cart total and payment classification visible. Me is a quiet grouped list. Dense learning, finance and admin screens prioritize readable data over glass effects. Long forms use a sticky Save footer only when it does not cover focused fields.

Use plain language: 'Send email to Ada' rather than `message_send`; 'Recorded payment' rather than 'bank transfer complete'; 'Provider accepted' rather than 'Read'; 'Stop requested' rather than 'Stopped' until confirmed. Currency and timezone accompany ambiguous amounts/times. Destructive sheets name affected records and say whether related copies remain.

## Accessibility and recovery acceptance

Every icon-only control needs a spoken name and state. Every input has a persistent label, units, required/optional status and inline error. Reading order matches visual order. Keyboard/switch users can reach sheets, dismiss them, and return focus to the triggering control. At large text, cards grow; primary actions remain available by scrolling. Voice never excludes typed input. Glass has an opaque fallback; motion has a static equivalent. These are design acceptance criteria, not a claim of tested accessibility in a built app.
