# Codex flow handoff

These are 47 planning diagrams, refreshed for Tasks F/F2 on 16 November 2026. Screens/widget UI have not been built. Each PNG has matching editable source under `src/`. APIs are relative to `/v1` unless a public/webhook route is named; People conversation routes use `/v1/people`. Native modules are not evidence of physical-device testing.

| Goal | Diagrams |
| --- | --- |
| Sign-in, setup, onboarding, reset and verification | [01](01-first-time-setup.png), [01b](01b-onboarding-and-first-briefing.png), [01c](01c-password-recovery.png), [01d](01d-email-verification.png) |
| Overnight and approval outcomes | [02](02-overnight-and-morning-approvals.png) |
| Business support setup, customer journey and owner replies | [06a](06a-customer-care-setup.png), [06b](06b-customer-care-journey.png), [06c](06c-owner-support-replies.png) |
| Identity and connections | [07](07-people-chat-calls.png) |
| Conversations, privacy, STEER, actions, members and nearby messages | [07b](07b-messages-and-steer.png), [07c](07c-people-controls.png), [07d](07d-ask-steer-in-chat.png), [07e](07e-message-actions.png), [07f](07f-group-membership.png), [07g](07g-nearby-messages.png), [07h files](07h-shared-files.png), [07i group controls](07i-group-controls.png) |
| Email, contacts, SMTP delivery and private forwarding | [11](11-email-and-contacts.png), [11b](11b-contacts-and-messages.png), [11c](11c-outbound-email-setup.png), [11d](11d-forward-email-to-steer.png), [11e inbox accounts](11e-email-account-setup.png), [11f compose/send](11f-write-message.png) |
| Tickets, knowledge and insights | [15](15-customer-care-manage.png), [15b](15b-knowledge-and-insights.png), [15c ticket controls](15c-ticket-controls.png) |
| Stop, errors, notifications, offline data, profile, voice, phones and search | [16a](16a-stopping-and-errors.png), [16b](16b-notifications-offline-settings.png), [16c](16c-offline-and-server.png), [16d](16d-profile-device-keys-and-sign-out.png), [16e](16e-voice-chat.png), [16f](16f-my-phones.png), [16g](16g-web-search-key.png), [16h agent errors](16h-agent-errors.png) |
| Shared spaces/items | [20](20-team-spaces.png), [20b](20b-shared-items-and-conflicts.png), [20c space members](20c-space-members.png) |
| Calls: start, answer, connect/end | [21](21-calls.png), [21b](21b-answer-a-call.png), [21c](21c-in-a-call.png) |
| Business channels, owner escalation and personal Telegram | [22](22-connect-whatsapp-telegram.png), [22b](22b-connect-business-telegram.png), [22c](22c-owner-escalation-and-channels.png), [22d](22d-personal-telegram.png) |
| Nearby pairing, sharing anything, local classroom | [23](23-nearby-pairing.png), [23b](23b-nearby-sharing.png), [23c](23c-nearby-classroom.png) |

Generic `message_send` queues configured SMTP or the user's verified linked Telegram chats. Provider acceptance is not delivery. Draft creation stores supplied text. Online calls have server signaling with Internet media hookup deferred; local paired Wi-Fi calls have a nonvisual WebRTC module, with device tests pending. Bluetooth never carries media. Task/list offline sync and the nearby durable journal are separate. Local quizzes support eight students and simple responses, not the online exam/leaderboard contract.

S76/S77 mean web search/phones; S96 outgoing Calling; S97 pairing; S98 sharing; S99 voice chat. The implementation and revised brief compare a **12-hex-character** pairing code. API keys, phone sessions and nearby identities are separate records; nearby registration now binds the installation ID for targeted revocation.

The early run-ID acknowledgement gap is marked. Targeted phone sign-out now revokes mapped nearby identities and legacy unbound keys; offline peers learn revocation on reconnect. Recent includes executing/unknown approvals; sync conflicts retain an archive and can be recovered as a new copy. Other-author chat text is quoted context. See [the loophole review](../../USER-FLOW-LOOPHOLES-2026-11-16.md) for findings and closure evidence. Support visitor tokens remain separate from People identity. Task A activation and offline lease are built in the nonvisual runtime: sign in and register this installation online first; an unexpired lease permits scoped offline work, while expiry, clock rollback and required updates block it. Flows 01/16c/23 include this gate.

The independent review is preserved in [TASK-F2-REVIEW.md](TASK-F2-REVIEW.md). F2 splits the eight widest flows across focused action sheets and corrects missing/error/navigation contracts. Server AI keys are owner-only; non-owners use their own supported keys, with keyless web-search fallback where available. Global authentication/suspension checks still apply to every authenticated API, even where a diagram lists only domain-specific errors.

Screen names refer to `../CHATGPT-SCREENS-PROMPT.md`. Render with `python tools/render_flow.py <slug>` from this directory. The shared renderer is unchanged.
