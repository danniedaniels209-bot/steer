# People, conversations, calls and spaces

Backend only. The mobile entry point still renders nothing; no screens, microphone/camera capture or WebRTC peer implementation has been built. HTTP routes and input schemas are in [API.md](API.md). Use JWT/device authentication for production and HTTPS/WSS for transport.

## Identity and privacy

Claim a handle with `PUT /v1/people/me` (`{"handle":"alice","display_name":"Alice"}`). Handles are normalized to lowercase, 3–30 ASCII letters/numbers/underscores/periods; system words are reserved. Upload an avatar through documents first, then set `avatar_document_id` to an image owned by the same account. Supported avatar MIME types: PNG, JPEG, WebP and GIF, maximum 2 MB.

Discoverability is `everyone`, `connections-of-connections` or `nobody`. Connections remain visible to one another. Anonymous `GET /p/{handle}` reveals minimal profile data only for everyone, or with the explicit `?connect=...` capability from a share/QR link. It never returns an email or auth account ID. `STEER_PUBLIC_BASE_URL` controls profile, QR and join links. Set a persistent `STEER_JWT_SECRET`: connect tokens are HMAC-signed with that secret and the profile's rotatable nonce. `POST /v1/people/me/rotate-connect-token` invalidates old capabilities.

Search is literal handle-prefix matching and obeys privacy. Authenticated block checks apply in both directions, including when a connect capability is supplied. An intentionally public profile can still be visited anonymously; an anonymous request cannot identify a blocked viewer. Profile links/QR payloads contain bearer capabilities and should only be shared intentionally. HTTP access logs should redact query strings on capability URLs.

Connections use request/accept/decline/cancel/remove actions with directional authorization. Reports are saved for moderation; a moderation dashboard/process has not been built. Blocks remove the connection, hide authenticated discovery/messages/events and end any shared active call. Unblocking does not reconnect accounts.

## Conversations and messages

`POST /v1/people/conversations` accepts `{"kind":"direct","handle":"bobby"}` or `{"kind":"group","title":"Team","include_steer":false}`. Direct messaging defaults to accepted connections. With `allow_message_requests=true`, another person may send one initial message; the recipient must accept the request before further messages. Declining/leaving stops the sender from repeatedly reopening the request without connecting. Acceptance is mutual consent for replies. Removing a connection stops direct messages that were authorized only by that connection.

Groups allow up to 256 active members, including STEER. Owner/admin/member permissions govern hashed, expiring invitations, membership changes and ownership transfer. Admin-grant invitations must target a specific handle and come from the owner. Link invitations are bearer capabilities; only hashes are stored. The inviter must still have authority when the invite is accepted. Owners transfer ownership before leaving. Membership changes invalidate active calls involving the removed/departing member. Mute affects offline notifications.

Messages support text (10,000 characters), up to eight document attachments totaling at most 32 MiB, same-conversation replies, author edits within 15 minutes, author/admin deletion for everyone, idempotent reactions and monotonic delivered/read sequence receipts. Attachments must be owned by the sender and are downloaded only through a message membership check. Deletion clears message text, attachment references and reactions; a tombstone preserves sequence position. The original uploaded document remains in its owner's documents library. A participant who left cannot restore their own direct-message membership. Requested memberships see only messages after the stored request boundary, including by-ID and attachment access; room metadata supplies `history_start_seq` and excludes earlier messages from the unread count. Message-page reactions and receipts are loaded in batches and hide blocked users.

`GET /v1/people/conversations/{id}/messages` defaults to the latest 40, returned oldest to newest. Use `before=next_before` for older pages or `after=next_after` for newer pages, with `limit=1..100`. Never supply both. The server checks membership and hides blocked authors on each read. These engines are not in the mobile's existing 13-namespace offline sync protocol; clients currently use these APIs online and fetch history again after reconnecting.

## Realtime protocol

Open `WSS /v1/ws` without a query string. Within ten seconds send:

```json
{"type":"auth","token":"JWT_OR_DEVICE_KEY"}
```

Success: `{"type":"auth.ok","user_id":"..."}`. The legacy development shared token is deliberately rejected here. Tokens are checked again for incoming events, outgoing events and at least every 30 seconds when idle; device revocation and access-token expiry require reconnect/authentication. JWT logout retains the existing JWT-until-expiry semantics.

Incoming examples:

```json
{"type":"typing","conversation_id":"...","active":true}
{"type":"read","conversation_id":"...","delivered_seq":12,"read_seq":10}
{"type":"presence.get","conversation_id":"..."}
{"type":"presence","conversation_id":"..."}
{"type":"ping"}
{"type":"call.signal","call_id":"...","target_id":"...","kind":"offer","payload":{"type":"offer","sdp":"..."}}
```

Presence is opt-in (`share_presence=false` by default) and available only within shared conversations, filtered by blocks. Typing requires a writer role. Read events require active membership. Message creation/edit/deletion remains HTTP; sockets emit `message.new`, `message.edited`, `message.deleted`, typing/read/presence and `call.*` events. Event delivery resolves current membership, author blocks and message state rather than trusting a queued payload. Clients apply tombstones and monotonic sequence receipts.

Each user may open five sockets, with 128 queued events each. Frame size is capped at 64 KiB (also configured in the native Uvicorn entry point). Overflow, block or membership revocation can send `resync.required` and close with 4410. Clients must close all associated peer connections on socket closure/resync, then authenticate again and refetch memberships/history before resuming. This is necessary because the server cannot terminate already-negotiated peer media itself. Invalid authentication closes 4401; query strings close 4400. Errors omit credentials and message bodies.

Offline recipients receive generic notifications through the notifications engine, respecting mute and notification preferences. Notification delivery depends on the configured notifications adapter; recording a notification does not itself establish native push delivery. No message text or SDP is placed in notification bodies or application logs.

## Calls

`POST /v1/people/conversations/{id}/calls` accepts `{"media":"audio"}` or `{"media":"video","participant_ids":["..."]}`. With no participant list, active writers are invited; choose a subset for groups with more than eight participants. All participants must be members, accepted direct-message peers where applicable, and unblocked pairwise. One ringing/active call is allowed per conversation. Call actions are `/v1/people/calls/{id}/accept|decline|cancel|end`. Ending hangs up the entire call. Unanswered ringing expires after 45 seconds; history is scoped to conversations and the caller's actual participation.

After both peers accept, relay `offer`, `answer` and `ice` using `call.signal`. Signal payloads are transient; the server never stores them or touches media. Native clients/WebRTC libraries must negotiate and render media separately. The eight-person limit assumes peer-to-peer connections, not a media server/SFU.

Authenticated `GET /v1/people/calls/ice` returns a public STUN endpoint and optional TURN settings. The STUN hostname is used in the [WebRTC project's own tests](https://webrtc.googlesource.com/src/+/refs/heads/main/pc/peer_connection_factory_unittest.cc); availability is best effort. Without TURN, some NAT/firewall/mobile networks cannot connect. Configure a relay you operate or a provider:

```dotenv
STEER_TURN_URLS=turn:relay.example:3478,turns:relay.example:5349
STEER_TURN_USERNAME=your-user
STEER_TURN_CREDENTIAL=your-secret
```

Incomplete TURN configuration fails closed. The response has `Cache-Control: no-store`; do not log it. Static relay credentials are shared by authorized callers; a public deployment should use short-lived TURN credentials and relay quotas before broadly enabling calls. No paid service/account/deployment is provisioned by this code.

## STEER bridge (Claude owns the AI/media implementation)

System ID `steer` is a PeopleProfile, with no human auth account or login credential. A human explicitly includes it at group creation or an administrator adds it with `POST /v1/people/conversations/{id}/steer`. Direct conversations with handle `steer` also establish explicit membership. Mention matching recognizes the complete `@steer` handle, not prefixes of other handles. `POST /v1/people/messages/{id}/ask-steer` uses the same durable job, at most one invocation per source message.

Interfaces on `app.engines["people"]`:

```python
engine.add_mention_listener(on_mention)  # async callback(MentionEvent)
# MentionEvent(conversation_id, message_id, invoker_id)
history = await engine.recent_messages(conversation_id, invoker_id, limit=40)
reply = await engine.post_as_steer(conversation_id, invoker_id, text, reply_to_id=None)

engine.add_call_listener(on_call)  # async callback(CallEvent)
# CallEvent(call_id, conversation_id, invoker_id, action)
await engine.accept_as_steer(call_id, invoker_id)
engine.add_call_signal_listener(on_signal)  # async callback(CallSignalEvent)
# CallSignalEvent(call_id, conversation_id, invoker_id, actor_id, kind, payload)
await engine.signal_as_steer(call_id, invoker_id, target_id, kind, payload)
```

Mention/read/post methods recheck both human and bot membership; viewers cannot invoke it. Blocked/deleted source messages and revoked membership fail before callbacks. Pending mention jobs survive restart, use an atomic claim, and run with `user_scope(invoker_id)` so BYOK applies. Delivery after an interrupted callback is at least once: bridge handlers must deduplicate by source `message_id`. Completed/failed jobs are not automatically retried. Bot replies do not enqueue mentions. The bridge should only call AI through the app gateway and execute any agent tools through the runtime's approval/autonomy policy.

Call listeners/signals are transient and run with the caller's user scope. The bridge supplies its own WebRTC peer; without a registered signal bridge, STEER signaling returns 503. SDP/ICE payloads are excluded from event representations and never persisted. An API call ringing the bot is not proof an AI audio session exists.

## Spaces

A space owns a group conversation with `managed_by="spaces"`. Owner/admin/member/viewer roles use the same people Member records. Viewers may read shared items/chat but cannot send messages, be assigned work, invoke STEER or mutate shared data. Membership/invite/leave/ownership changes go through `/v1/spaces`; the ordinary group management routes reject managed conversations. Removal revokes both kinds of access immediately.

Shared items are `task`, `chore`, `grocery` or `bill`, with a title, optional active-writer assignee, timezone-aware due time and notes. Chores may record daily/weekly/monthly recurrence (metadata only; it does not generate future instances). Groceries support positive decimal quantities and units. Bills use decimal strings with up to two fractional digits and a three-letter currency; recording paid status does not transfer money. Members may create/edit; only an item's creator or an administrator may delete.

`PUT /v1/spaces/{id}/items/{item_id}` edits supplied fields and requires `expected_version`; omitted fields retain their values. Item responses expose notes, quantity and other detail fields at the top level, while retaining the legacy `details` object. A stale version returns 409; deletion similarly requires the expected version and keeps a tombstone. Content hashes reuse education's canonical hashing function, not its public sharing/access codes. Item-list UUID cursors paginate a listing; they are not incremental sync cursors. Refetch listings to find newly inserted or changed items. `next_after` is null when the page exhausts the listing.

AI tools `spaces_list` and `spaces_items_list` read only authorized spaces. `spaces_item_create`, `spaces_item_update` and `spaces_item_delete` require approval, and recheck membership when executed so old approvals cannot restore removed access. The existing spaces autonomy setting also applies.

## Deployment limits and verification

Use one Uvicorn worker. Broker, connection limits, request limits, call sweepers and mention jobs currently assume a single active process. Multiple instances need shared authenticated event fanout (for example Redis), distributed limits/presence, database-coordinated worker leases and reliable notification outboxes. SQLite dev/PostgreSQL production remain supported. No Docker is needed.

Sleeping/ephemeral free hosting does not guarantee timely background processing. A persistent database/filesystem and an always-running host are needed for reliable calls, documents and overnight work. Call creation also expires overdue rings opportunistically.

Tests use temporary SQLite, fake AI, synthetic WebSocket ASGI frames and local files; no paid providers, real TURN, microphones/cameras or mobile devices are contacted. Relevant tests: `test_people_identity.py`, `test_people_conversations.py`, `test_people_realtime_calls.py`, `test_spaces.py`, `test_provider_keys.py` and `test_provider_priority_migration.py`.
