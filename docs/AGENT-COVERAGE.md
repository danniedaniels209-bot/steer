# Agent and manual feature coverage

Current contract, 16 November 2026. The agent registry is also the manual `/v1/tools` catalogue. Consequential tools require an ApprovalRequest for an agent, or `confirm: true` for a direct user action. These are backend capabilities; no app UI has been built by this task. Phone hands is on hold and excluded.

T-AGENT adds **46 tools**: 35 for people/calls/nearby, five inbound email tools, three outbound delivery tools, two support channel status tools, and one personal Telegram status tool. All load through the existing `<package>/tools.py` plugin convention without changing the engine loader.

## Feature route groups

The group is the source package of the actual registered route handler, not a URL guessed by its prefix. A group must have a registered agent tool or the explicit human-only reason below. Existing groups with tools are an engine-level inventory, not proof that every older endpoint has a matching tool; T-AGENT's five owned groups additionally have endpoint-level enforcement below. Other owners can extend that stricter audit as they complete their areas.

| Route group | Agent coverage | Exception / boundary |
| --- | --- | --- |
| `auth` | None | User-only because sign-in, passwords, account recovery, provider secrets and API key ownership require the user's own authentication and consent. |
| `tools` | Core notes, tasks, message drafts and approved sending | Manual catalogue uses the same registry. |
| `outbound` | outbound_deliveries, outbound_delivery, outbound_cancel | SMTP credential setup stays in settings. |
| `search` | Registered search tools | Provider use follows the current user's key policy. |
| `coderun` | Registered coderun tools | Existing execution policy applies. |
| `connectors` | Registered connector tools | Credential entry and consent remain user actions. |
| `content` | Registered content tools | Existing permissions apply. |
| `decide` | Registered decision tools | Existing permissions apply. |
| `templates` | Registered template tools | Existing permissions apply. |
| `timeutil` | Registered time tools | Existing permissions apply. |
| `files` | Registered file tools | Existing ownership checks apply. |
| `imagegen` | Registered image tools | Current user's provider scope applies. |
| `skills` | skill_list, skill_use, skill_create, skill_update | Creating or changing a skill needs approval (agent) or is the person's own action (`/v1/skills`); skill_use is agent-only. Slash commands (`/v1/agent/command`) live in `api/commands.py`. |
| `webcode` | webcode_create, webcode_update, webcode_get, webcode_list, webcode_check, webcode_delete | HTML/CSS/JS only, self-contained, sealed sandbox (CSP blocks all network). Create/update auto with Undo history; delete needs approval. `/code` slash command. Person's routes: `/v1/webcode/projects` (+ bundle, preview, export, undo). |
| `memory` | Registered memory tools | Existing ownership checks apply. |
| `scheduler` | Registered scheduling tools | Use these for “remind me to call X”; ringing itself requires approval. |
| `notifications` | Registered notification tools | Existing permissions apply. |
| `watchers` | Registered watcher tools | Existing permissions apply. |
| `briefing` | Registered briefing tools | Existing ownership checks apply. |
| `finance` | Registered finance tools | Existing permissions apply. |
| `study` | Registered study tools | Existing ownership checks apply. |
| `documents` | Registered document tools | Existing ownership checks apply. |
| `contacts` | Registered contact tools | Existing permissions apply. |
| `calendar` | Registered calendar tools | Current user's provider scope applies. |
| `habits` | Registered habit tools | Existing permissions apply. |
| `email` | Registered inbox tools | IMAP credentials remain user actions. |
| `voice` | Registered voice tools | Phone microphone permission remains user consent. |
| `ocr` | Registered OCR tools | Camera permission remains user consent. |
| `travel` | Registered travel tools | Existing permissions apply. |
| `telegram` | telegram_link_status; message_draft/message_send for delivery | Verified-link proof stays in Telegram. |
| `sync` | None | User-only because device outbox synchronization and version/conflict acknowledgements belong to the authenticated installation; agent tools operate on the underlying records. |
| `education` | Registered classroom and education tools | Existing membership and release rules apply. |
| `shop` | Registered shop tools | Existing membership and stock invariants apply. |
| `nightshift` | Registered night-work tools | Existing autonomy policy applies. |
| `autonomy` | Registered autonomy tools | Policies can tighten action permissions. |
| `onboarding` | None | User-only because preferences and onboarding answers must come from the user, not be guessed or completed by their agent. |
| `usage` | None | User-only because which tools a person opens, pins or hides is their own app layout and privacy choice; the app records it and the agent never changes it on their behalf. |
| `questions` | Registered question tools | Existing permissions apply. |
| `people` | people_*; nearby_status, nearby_copies, nearby_copy_status | Pairing and live media stay on the phone. |
| `spaces` | Registered space tools | Existing role checks apply. |
| `inbound` | inbound_address, inbound_messages, inbound_search, inbound_message, inbound_delete | Search covers subject/sender; stored email links to documents/runs, not decrypted raw relay content. |
| `opportunities` | Registered opportunity tools | Existing permissions apply. |
| `support` | Registered support tools | Existing workspace role checks apply. |
| `support_channels` | support_channel_status, support_channel_deliveries | Read-only agent access; workspace owner/admin checks retained. |
| `chatbridge` | None | User-only because bridge configuration and inbound mentions connect human-authored conversation content to the existing agent runtime; the bridge is an orchestrator, not another agent action. |
| `admin` | None | User-only because suspension, device revocation, installation activation and app-update administration require the platform administrator or signed-in installation, not an autonomous personal agent. |

## Explicit endpoint exceptions in the owned groups

Keys are actual Python route-handler identities. New routes in these groups fail the regression unless a tool covers their handler or this table records a reason. A tool covering a handler is still restricted to its declared argument schema: notably people_call_end cannot accept media; channel setup is not exposed.

| Route handler | Human-only reason |
| --- | --- |
| `steer.people.api.me` | User-only because the own-profile response includes a connect capability; inspect personal identity/QR in the app. |
| `steer.people.api.update_me` | User-only because profile visibility and message-request/presence consent are personal privacy controls. |
| `steer.people.api.rotate_connect` | User-only because rotating a connect capability invalidates links and requires the owner's privacy decision. |
| `steer.people.api.public_profile` | User-only because this is the public profile/QR capability entry surface; the agent uses authenticated, privacy-filtered people_search instead. |
| `steer.people.api.avatar` | User-only because this is binary avatar transport for the profile surface, not an agent action. |
| `steer.people.conversation_api.accept_link` | User-only because joining from an external bearer invite link requires the user's inspection of the link; the agent can accept an invitation already addressed to that user. |
| `steer.people.conversation_api.attachment` | User-only because this is binary attachment download transport; visible document references come from the scoped message tools. |
| `steer.people.conversation_api.ask` | User-only because Ask STEER is a human trigger for the agent bridge; an agent recursively starting itself is not a feature action. |
| `steer.people.call_api.ice` | User-only because ICE/TURN credentials and live WebRTC negotiation belong to the phone's call client. |
| `steer.people.realtime.websocket` | User-only because authenticated realtime delivery, presence and transient media signaling belong to the phone client; agent actions use the scoped REST handlers. |
| `steer.people.nearby_api.authority` | User-only because certificate trust bootstrap belongs to the phone transport; agent status does not need trust material. |
| `steer.people.nearby_api.register` | User-only because device enrollment needs installation-bound private-key proof generated on the phone. |
| `steer.people.nearby_api.revoke` | User-only because nearby device revocation is a device-security decision in settings. |
| `steer.people.nearby_api.check_devices` | User-only because peer certificate freshness is part of phone pairing and must not be used for agent discovery. |
| `steer.people.nearby_api.reconcile` | User-only because reconciliation requires the actual signed nearby payload and recipient receipt from the phone. |
| `steer.people.share_import.begin` | User-only because transfer import begins from a signed payload/receipt received on the phone. |
| `steer.people.share_import.chunk` | User-only because authenticated binary chunk upload belongs to the phone transfer protocol. |
| `steer.people.share_import.finish` | User-only because completing transfer reconciliation is driven by the phone's verified transfer state. |
| `steer.people.share_import.remove` | User-only because cancelling an in-progress nearby import belongs to its phone transfer controls; agent nearby access is read-only. |
| `steer.inbound.api.create_address` | User-only because enabling automatic email forwarding/processing is a setup consent decision. |
| `steer.inbound.api.rotate_address` | User-only because rotating the forwarding capability invalidates the user's forwarding rules. |
| `steer.inbound.api.patch_address` | User-only because enabling automatic processing or changing its standing instruction requires the user's settings decision. |
| `steer.inbound.api.inbound_hook` | User-only because this signed relay transport is owned by the user's mail infrastructure, not a callable agent action. |
| `steer.outbound.api.get_smtp` | User-only because sender account details and host setup are integration settings; agent delivery status is separate. |
| `steer.outbound.api.put_smtp` | User-only because SMTP credentials must be entered privately by the user. |
| `steer.outbound.api.delete_smtp` | User-only because disconnecting a sender and invalidating its queued deliveries requires a settings decision. |
| `steer.outbound.api.test_smtp` | User-only because checking private sender credentials belongs to the user's setup flow. |
| `steer.support_channels.api.whatsapp` | User-only because WhatsApp Business credentials and ownership verification must be supplied privately by the user. |
| `steer.support_channels.api.telegram` | User-only because a business bot's token and webhook secret must be supplied privately by the user. |
| `steer.support_channels.api.revoke` | User-only because disconnecting a business channel changes its credential and delivery configuration. |
| `steer.support_channels.api.verify_hook` | User-only because this external provider verification challenge is authenticated transport, not an agent action. |
| `steer.support_channels.api.webhook` | User-only because provider-signed input must originate from the configured provider. |
| `steer.support_channels.realtime.websocket` | User-only because realtime workspace event transport belongs to the authenticated app client. |
| `steer.telegram.api.link_telegram_chat_route` | User-only because linking requires possession verification in the user's private Telegram chat; do not expose codes to the agent. |
| `steer.telegram.api.unlink_telegram_chat_route` | User-only because removing a verified account link belongs to the user's connection settings. |
| `steer.telegram.api.send_telegram_test_route` | User-only because this setup test is a settings action; agent sending goes through the approved message_draft/message_send durable delivery path. |

## Runtime rules and validation

`agent/route_tools.py` validates complete Pydantic inputs, rejects extra keys/forged actor/session inputs, rechecks suspension, requires approval/direct mode for consequential actions, supplies identity only from ToolContext, and calls the same authenticated handler as the API. Rates, ACLs, commits and realtime hooks are preserved. Results are JSON encoded before approval/activity persistence. No new tool calls an AI provider or reads a provider key; any enclosing agent run retains its existing per-user `user_scope` and owner-key policy.

Call start accepts exactly one conversation ID or an already-connected handle. It rings the call; the user handles microphone/camera consent and talks in the app. Call accept/SDP/ICE are never agent inputs. Blocks, message sends/edits/deletes/reactions/receipts, invitations/member changes, call actions and email deletion/cancellation require approval. Muting only changes the user's notifications.

Regression: `engine/tests/test_agent_coverage.py` checks the real registered routes, catalogue and endpoint exceptions, and proves a new undocumented group/owned endpoint fails the audit. `test_feature_agent_tools.py` exercises every new tool through the real registry plus suspension, approval, tenant, membership, block, callback and deletion/cancellation rules. These checks do not replace physical phone or external provider acceptance tests.

Verification: seven new regression tests passed in 32.59 seconds; the preceding combined run with the four existing direct-tool tests passed all ten tests before the additional explicit approval-classification assertion was added. Mobile nearby crypto tests passed 13/13 in 42.127 seconds with explicit 30-second per-test allowances; TypeScript and ESLint both exited successfully. No providers were contacted by these tests.
