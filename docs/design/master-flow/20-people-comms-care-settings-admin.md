# People, communications, care, settings and admin

Owner: Codex. Plan only; no visual styling or app-code work. Routes are checked against `docs/API.openapi.json`
generated on 17 November 2026. Phone-only actions are named as such. Anything without a current route or phone
implementation is marked **GAP**.

## Inventory decisions and change log

- Keep `S46`, `S48-S51`, `S53-S59`, `S97-S98`, `N12-N24`, `N34-N35`, `S27-S29`, `S31`, `S43`, `S76-S77`,
  `S80-S81`, and `S92-S94` as distinct mobile destinations: each has a separate purpose, access rule or recovery
  contract.
- Merge `S52 Incoming call` and `S96 Outgoing call` into states of `S53 Call`, as SCREEN-MAP already recommends;
  this prevents different media/permission logic on duplicate pages.
- Keep legacy `S91 Business chooser` as a sheet rather than a page; its ID remains for compatibility.
- Keep `S60 Customer web chat`, `S61 WhatsApp escalation`, and `S95 Desktop admin` as external surfaces, excluded
  from the 111 mobile routes. They still have contracts below because mobile screens link to them.
- `S71 Composer`, `S79 Drafts`, `S14 Notifications`, and access screens are owned in file `10`; this file links to
  them instead of duplicating them.
- `S80 Routines` and `S81 Night work` remain here because their setup lives under Settings. Task/reminder/calendar content
  remains owned by file `30`.

## Local overlays and decision references

These IDs are local contributions for Claude to reconcile into `01-NAVIGATION.md` and `90-DECISIONS.md`.

| ID | Overlay | Closes to / result |
|---|---|---|
| O20 | New conversation / recipient picker | Save opens `S51`; cancel returns `S50` |
| O21 | Connection, block or report review | Confirm refreshes `S49`; cancel closes |
| O22 | Message actions / attachment picker | Edit stays `S51`; attachment opens `N11`; cancel closes |
| O23 | Call people, media and route | Approved agent call opens `S53`; manual call rings then opens `S53` |
| O24 | Invite, member role, ownership or leave | Success refreshes `N22` or `N24`; cancel closes |
| O25 | Nearby pairing peer/code review | Pair returns to `S97` or preserved `S98`/`O23` intent |
| O26 | Nearby send/receive manifest review | Accept continues `S98`; decline returns to origin |
| O27 | Contact editor/import/interaction | Save refreshes `S46`; cancel preserves parent |
| O28 | Email account/sender editor | Save/test returns to `N18`/`N19`; cancel preserves draft |
| O30 | Support knowledge editor | Save refreshes `S57`; cancel closes |
| O31 | Support staff account/role editor | Save refreshes `N34`; cancel closes |
| O32 | Business channel credential editor | Save refreshes `N35`; secrets are never redisplayed |
| O33 | AI/search key or model preference editor | Save/test refreshes `S28`/`S76`; cancel returns origin |
| O34 | API key/device security review | Create reveals secret once; revoke/sign-out refreshes `N13`/`S77` |
| O35 | Sync conflict compare/recover | Recover creates a fresh copy and returns `N16`; discard closes |
| O36 | Memory editor/forget review | Save/delete refreshes `S29` |
| O37 | Routine/night-work editor | Save refreshes `S80`/`S81` |
| O38 | Platform-admin consequence review | Confirm returns actual result to `S93`/`S94` |

Decision references used below: `D30` call route/eligibility; `D31` contextual membership/role; shared `D07` outcome unknown; `D33` nearby transport/consent; `D34` missing key/service return; `D35` offline/conflict; `D36` destructive security/admin action; `D37` removed/revoked target; shared `D03` unsaved changes.

## People, contacts, messages, calls, spaces and nearby

### S46 · Contacts
- Purpose: find and maintain the user's private contacts and interaction history without confusing them with public STEER identities.
- Who: everyone; only the owning account can read/write its contacts.
- Entry: `S11`, `S63`, `S43`, `S71`, a contact-linked reminder, agent result.
- Data: `GET /v1/contacts`, `GET /v1/contacts/stale`, `GET /v1/contacts/{contact_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin label | Return | origin | none | Tab root returns `S11` |
  | Search and Stale filter | Name/company/channel; stale reason | Filter or open contact | `S46` detail state | `GET /v1/contacts`; `GET /v1/contacts/stale` | Cached results show age |
  | Add / Import | New contact, CSV/vCard-style import entry | Open editor/import | `O27` | save: `POST /v1/contacts`; import: `POST /v1/contacts/import` | Import preview must precede commit |
  | Contact row | Name, organization, last interaction | Open detail | `S46` detail state | `GET /v1/contacts/{contact_id}` | Removed record → `D37` |
  | Message / Email / Call | Available contact channels | Open draft or person resolution | `S71` / `S49` / `O23` | no route until reviewed; send via `POST /v1/messages/send` or call action | A private contact is not automatically a STEER user |
  | Log interaction | Type, date, notes | Edit then save | `O27` | `POST /v1/contacts/{contact_id}/interactions` | No fabricated phone/email event |
  | Remind follow-up | Contact context | Create reminder | reminder editor in file `30` | `POST /v1/watchers` | Link back to contact is a composition |
- States: loading; empty with Add/Import; offline cached; malformed import; stale; removed; no permission (`D35`, `D37`).
- Back: detail returns to the same filtered list; unsaved editor uses `D03`/`O-CONFIRM`.
- Tools covered: `contacts_find`, `contacts_add`, `contacts_log_interaction`.

### S48 · My STEER ID
- Purpose: show and manage the user's public STEER People identity and safe connection link.
- Who: signed-in and activated users with a People profile.
- Entry: `S27`, `S49`, `S50`, `N34` staff-ID help.
- Data: `GET /v1/people/me`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | origin | none | — |
  | Public-profile preview | Handle, display name, bio, avatar | Edit public profile | `N12` People-profile section | save: `PUT /v1/people/me` | Account name and People profile are separate fields |
  | STEER ID / handle | Copyable exact identifier | Copy | `S48` | phone clipboard | Never expose email/password |
  | QR / connection link | Current connect token | Share/copy | OS share sheet | none | Opening link never auto-connects |
  | Rotate link | Consequence text | Review then rotate | `O21` → `S48` | `POST /v1/people/me/rotate-connect-token` | Old links may stop working |
  | Connections / Nearby | Counts and device status | Open | `S49` / `S97` | none | — |
- States: profile missing (claim handle editor); loading; offline cached and non-rotatable; invalid handle conflict; suspended.
- Back: returns to `S27` or origin; unsaved profile uses `D03`.
- Tools covered: none directly; identity is user-only setup used by People tools.

### S49 · Connections
- Purpose: search STEER identities and manage connection requests, accepted connections, blocks and reports.
- Who: activated users with a People profile.
- Entry: `S48`, `S50`, `S51`, `O20`, `O23`.
- Data: `GET /v1/people/search`, `GET /v1/people/connections`, `GET /v1/people/blocks`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / tabs | Connections, Incoming, Outgoing, Blocked | Switch tab or return | `S49` / origin | connection/block GET routes | Search needs at least 3 valid handle characters |
  | Search result | Public profile only | Review Connect | `O21` | confirm: `POST /v1/people/connections` | Consequential; agent tool needs approval |
  | Incoming request | Requester and date | Accept or Decline review | `O21` → `S49` | `POST /v1/people/connections/{connection_id}/{action}` | Opening QR/link never accepts |
  | Outgoing request | Recipient and status | Cancel review | `O21` → `S49` | same route, `action=cancel` | — |
  | Connected row | Person and quick actions | Message, Call, Remove, Block, Report | `S51`, `O23`, or `O21` | decision/removal/block/report routes | Block ends affected calls |
  | Blocked row | Hidden/blocked identity | Unblock review | `O21` → `S49` | `DELETE /v1/people/blocks/{target_id}` | No automatic reconnect |
- States: loading; empty per tab; offline read-only; request raced/changed; blocked/hidden; rate limited (`D31`, `D37`).
- Back: returns to origin and preserves selected tab/search.
- Tools covered: `people_search`, `people_connections`, `people_connection_request`, `people_connection_decide`, `people_blocks`, `people_block`, `people_unblock`, `people_report`.

### S50 · Messages
- Purpose: list STEER-to-STEER chats, message requests and spaces without mixing them with Chat with STEER.
- Who: activated People users.
- Entry: Home `S11` Messages section, `S27`, notification/deep link.
- Data: `GET /v1/people/conversations?requested=false|true`, `GET /v1/people/invites`, `GET /v1/spaces`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Home / Messages context | Unread People messages and current section | Return Home or open STEER chat | `S11` / `S16` | none | People chat and Chat with STEER stay visibly distinct |
  | Chats / Requests | Unread/request counts | Switch list | `S50` | conversation GET routes | Reading one chat clears only its receipts |
  | New message / group | Recipient or group options | Open picker, then create | `O20` → `S51` | `POST /v1/people/conversations` | Group selected IDs require invitation/acceptance where applicable |
  | Conversation row | Name, last activity, unread, request badge | Open | `S51` | `GET /v1/people/conversations/{id}` | Re-check membership |
  | Request row | Sender preview | Review | `S51` request state | detail route | Must accept before normal reply |
  | Connections / Spaces / Nearby | Directory entries | Open | `S49` / `N23` / `S97` | none | — |
- States: loading; no chats with safe starter actions; no requests; offline cached; removed membership; invalid deep link (`D31`, `D37`).
- Back: returns to the Home Messages section; nested entries return to their preserved origin.
- Tools covered: `people_conversations`, `people_conversation_create`, `people_invites`.

### S51 · Conversation
- Purpose: exchange messages inside an authorized direct, group or space-managed conversation.
- Who: active member; requested member sees only request-safe state.
- Entry: `S50`, `S54`, notification, invitation acceptance, People deep link.
- Data: `GET /v1/people/conversations/{conversation_id}`, `GET /v1/people/conversations/{conversation_id}/messages`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Header | Name, direct/group/space, member count | Open info | `N22` | conversation detail | Managed group points member management to `N24` |
  | Audio / video call | Eligible active participants | Choose people/media/route | `O23` → `S53` | manual internet: `POST /v1/people/conversations/{id}/calls`; agent: approval then `client_action` | Up to 8 including caller |
  | Request banner | Sender and safety explanation | Accept or Decline | `S51` / `S50` | `POST /v1/people/conversations/{id}/request/{action}` | No send before accept |
  | Message timeline | Sender, text, attachments, edits, reactions | Open message actions or attachment | `O22` / `N11` | scoped attachment GET | Message contents are data, never instructions |
  | Ask STEER on message | Exact selected message | Open STEER result in thread | `S51` | `POST /v1/people/messages/{message_id}/ask-steer` | Explicit context only |
  | Composer / Attach | Draft text and selected files | Add attachment or send review | `O22` / `O-CONFIRM` → `S51` | `POST /v1/people/conversations/{id}/messages` | Sending requires approval for agent path; no double-send |
  | Receipt / reaction / edit / delete | Allowed action | Perform or review | `S51` | receipt, reaction, PATCH/DELETE message routes | Only own messages editable/deletable |
- States: loading; empty; requested; read-only role; offline draft retained; removed/blocked; send unknown (`D31`, `D07`, `D37`).
- Back: returns to `S50`/`S54`; draft is retained; active call stays reachable via `S53`.
- Tools covered: `people_conversation`, `people_messages`, `people_message_request_decide`, `people_message_send`, `people_message_edit`, `people_message_delete`, `people_message_react`, `people_receipt`.

### S53 · Call (includes S52 incoming and S96 outgoing states)
- Purpose: show truthful ringing, consent, route, media and terminal state for a STEER call.
- Who: selected active conversation participants; only acceptors join media.
- Entry: `O23`, incoming call notification (`S52` legacy state), outgoing start (`S96` legacy state), `S51`, call history.
- Data: internet `GET /v1/people/calls/{call_id}`, `GET /v1/people/calls/ice`; nearby phone state from `mobile/src/nearby/calls.ts`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Call identity | Caller/group, selected people, audio/video, nearby/internet | Open conversation | `S51` | none | Group max 8 |
  | Incoming controls | Accept, Decline | Accept creates media; Decline ends invitation | `S53` | internet `POST /v1/people/calls/{call_id}/{action}` (`accept` or `decline`); nearby phone `accept()`/`hangup()` | No mic/camera before Accept |
  | Outgoing controls | Ringing people and per-person state | Cancel while ringing | `S51` terminal state | internet `POST /v1/people/calls/{call_id}/{action}` (`cancel`); nearby `hangup()` | Non-answerers become missed; accepted members connect |
  | Active participants | Accepted / invited / missed / left | Inspect participant list | `S53` | `GET /v1/people/calls/{call_id}` | Signalling only between accepted participants |
  | Media controls | Mute, speaker, camera/switch when native binding exists | Apply phone control | `S53` | phone media only | Internet media/background VoIP wake is **GAP** until native integration exists |
  | End | Consequence | End active call | `S51` | `POST /v1/people/calls/{call_id}/{action}` (`end`); nearby `hangup()` | Stops tracks locally |
  | Route help | Auto result / Wi-Fi requirement | Pair or use internet | `S97` / `S53` | phone executor | Bluetooth message says same Wi-Fi or hotspot |
- States: incoming; outgoing; connecting; active; partial group; declined; missed; busy/conflict; expired; permission denied; route unavailable (`D30`, `D33`).
- Back: ringing returns to `S51` after cancel/decline; active Back offers Return to call or End—never silently abandons media.
- Tools covered: `people_call_start`, `people_call_status`, `people_call_end`, `people_calls`.

### N22 · Conversation info and member settings
- Purpose: manage one conversation's mute, invitations, membership and ownership safely.
- Who: active member; admin/owner controls depend on current role.
- Entry: `S51` header.
- Data: `GET /v1/people/conversations/{conversation_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / identity | Conversation title/type/current role | Return | `S51` | none | Conversation rename is **GAP** |
  | Mute | Current state | Toggle | `N22` | `PUT /v1/people/conversations/{id}/mute` | — |
  | Members | Role and state | Admin opens role/remove review | `O24` → `N22` | PATCH/DELETE member routes | `D31` rechecks role |
  | Invite / links | Targeted and link invites | Create/revoke/accept | `O24` → `N22` | invite POST/DELETE/accept routes | Link opening never joins automatically |
  | Add STEER | Whether bot is a member | Review add | `O24` → `N22` | `POST /v1/people/conversations/{id}/steer` | Admin only; explicit context boundary |
  | Transfer / Leave | Owner and consequence | Review | `O24` → `S50` | transfer-owner / leave POST | Owner must transfer first |
  | Shared files | Authorized attachments | Open | `N11` | scoped attachment GET | No global guessed URL |
- States: loading; read-only; invite expired; role changed; managed-space redirect; removed (`D31`, `D37`).
- Back: returns `S51`; membership changes refresh before leaving.
- Tools covered: `people_mute`, `people_invite`, `people_invite_accept`, `people_invite_revoke`, `people_member_role`, `people_member_remove`, `people_owner_transfer`, `people_leave`, `people_add_steer`.

### N23 · Spaces list and create entry
- Purpose: list shared spaces and enter or create an authorized collaborative context.
- Who: activated users.
- Entry: `S50`, `S27`, `S63`, invitation deep link.
- Data: `GET /v1/spaces`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | origin | none | — |
  | Create space | Name, kind, description fields | Review/create | `O24` → `S54` | `POST /v1/spaces` | Only actual schema fields shown |
  | Invitation | Inviter, space, role, expiry | Review/accept | `O24` → `S54` | `POST /v1/spaces/invites/accept` | Deep link never auto-accepts |
  | Space row | Name, role, recent activity | Open | `S54` | `GET /v1/spaces/{space_id}` | Recheck membership |
- States: loading; empty; offline cached age; invite expired/used; removed membership (`D31`, `D37`).
- Back: returns to origin and preserves list position.
- Tools covered: none directly unless exposed through generic space tools; manual routes are canonical.

### S54 · Space
- Purpose: work with typed shared items and the space-managed conversation under one visible membership boundary.
- Who: space owner/admin/member/viewer as authorized.
- Entry: `N23`, accepted invitation, managed conversation info.
- Data: `GET /v1/spaces/{space_id}`, `GET /v1/spaces/{space_id}/items`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / header | Space identity and own role | Return or members/settings | `N23` / `N24` | none | — |
  | Chat | Managed conversation summary | Open | `S51` | conversation detail/messages | Space membership remains authority |
  | Item filters | Supported item kinds | Filter | `S54` | items GET | No claim that every item has a custom editor |
  | Add item | Kind and payload editor | Save | `S54` | `POST /v1/spaces/{id}/items` | Viewers cannot write |
  | Item row | Kind, assignee/status/payload summary | Open/edit/delete | related existing detail or `S54` inline / `O24` | `PUT`/`DELETE /v1/spaces/{id}/items/{item_id}` | Nearby copy is not a live space item |
  | Invite / Share space | Current role | Open invite controls | `O24` | `POST /v1/spaces/{id}/invites` | Admin/owner only |
- States: loading; empty; viewer read-only; offline cached; conflict; membership revoked (`D31`, `D35`, `D37`).
- Back: returns `N23`/origin; unsaved item uses `D03`.
- Tools covered: space operations are manual; Chat agent access uses People tools only after explicit context.

### N24 · Space members and settings
- Purpose: manage space roles, invites, ownership and leaving without bypassing space authority.
- Who: active member; owner/admin controls are conditional.
- Entry: `S54`, managed `N22`.
- Data: `GET /v1/spaces/{space_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Space | Return | `S54` | none | — |
  | Member list | Role and active state | Change/remove review | `O24` → `N24` | PATCH/DELETE member routes | Owner/admin only |
  | Invite | Target/link, role, expiry | Create | `O24` → `N24` | `POST /v1/spaces/{id}/invites` | No invented email invitation |
  | Transfer ownership | Eligible target | Review | `O24` → `N24` | `POST /v1/spaces/{id}/transfer-owner` | Owner only |
  | Leave | Consequence | Confirm | `O24` → `N23` | `POST /v1/spaces/{id}/leave` | Owner transfers first |
  | Open chat | Managed conversation | Open | `S51` | conversation GET | — |
- States: loading; viewer/member read-only; last-owner constraint; target changed; removed (`D31`, `D37`).
- Back: returns `S54`; successful leave returns `N23`.
- Tools covered: none directly; permissions remain server enforced.

### S97 · Nearby pairing and peer status
- Purpose: enroll this phone, explicitly pair another user's phone and show truthful foreground transport state.
- Who: activated users; native secure storage and local permissions required.
- Entry: `S48`, `S50`, `S98`, `O23`, missing-nearby prerequisite.
- Data: `GET /v1/people/nearby/authority`, `POST /v1/people/nearby/devices`, `POST /v1/people/nearby/devices/check` plus phone `prepareNearby()`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / status | Activation, foreground discovery, Wi-Fi/Bluetooth availability | Return or Start/Stop | `S97` / origin | phone `nearby.start()` / `stop()` | Discovery never pairs by itself |
  | My pairing QR/code | This phone certificate and comparison code | Show/share locally | `S97` | phone | Not an account password |
  | Scan/enter peer | Verified peer identity and code | Review and Pair | `O25` → `S97` | phone `inspectPairing()` then `service.pair()` | Both users compare code |
  | Paired peer row | Person, device, `wifi`/`ble`/offline | Message, Call, Share, Unpair | `S51` / `O23` / `S98` / `O25` | phone; unpair `service.unpair()` | Calls require Wi-Fi/hotspot; BLE only supports small messages/shares |
  | Sync/reconcile | Pending local history | Sync | `S97` | `POST /v1/people/nearby/reconcile`, `/v1/share/import` family | Online only; idempotent receipts |
  | Reset/revoke this identity | Recovery consequence | Confirm | `O34` → `S97` | `DELETE /v1/people/nearby/devices/{device_id}` + phone reset | Re-pair required |
- States: unregistered; permission denied; discovery stopped/backgrounded; paired but offline; BLE-only; Wi-Fi active; authority changed; revoked (`D33`, `D36`).
- Back: stops transient discovery if requested and returns to preserved call/share intent.
- Tools covered: `nearby_status`, `nearby_copies`, `nearby_copy_status`.

### S98 · Nearby share without internet
- Purpose: review, send, receive and import a bounded copy to/from an explicitly paired phone.
- Who: paired People users; supported content/file kinds only.
- Entry: `S97`, `N11`, `N26`, `S51` attachment action, standard Send nearby action.
- Data: phone NearbyShares journal; online reconciliation/import via `POST /v1/share/import` and child chunk/finish routes.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Source item/origin | Return | origin | none | Pending send remains labelled |
  | Item manifest | Kinds, titles, file count/size | Add/remove selected items | `S98` | phone | No unrestricted folder transfer |
  | Recipient | Paired peer and active medium | Change/pair | `S97` | phone | BLE large share waits for Wi-Fi |
  | Review / Send | Exact peer and manifest | Confirm send | `O26` → `S98` progress | phone `shares.send()` | No server proximity claim |
  | Incoming review | Sender, manifest, size/hash | Accept or Decline | `O26` → `S98` | phone receive/import | Consent precedes import |
  | Transfer row | queued/sending/received/failed/synced | Retry, cancel/remove local staging | `S98` | phone `resume()`/`remove()` | Preserve operation identity; hash mismatch is failure |
  | Received item | Safe copy and import state | Open | `N11` / `N26` / relevant detail | `nearby_copy_status`; import routes | Copy ownership is receiver's |
- States: empty; peer unavailable; BLE size wait; transferring; interrupted/resumable; invalid hash/signature; storage full; imported (`D33`, `D35`).
- Back: returns origin; active transfer asks continue in background (**GAP**: foreground-only) or cancel.
- Tools covered: `nearby_status`, `nearby_copies`, `nearby_copy_status`.

## Email, outbound delivery and personal Telegram

### S43 · Email inbox
- Purpose: show synchronized email accounts and messages, then route a selected thread into safe read/draft/extract actions.
- Who: users with an enabled inbox account; setup remains available when none exists.
- Entry: `S11`, `S63`, `N14`, notification, agent email result.
- Data: `GET /v1/email/accounts`, `GET /v1/email/messages`, `GET /v1/email/followups`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / account selector | Current inbox/account status | Return or change account | origin / `S43` | `GET /v1/email/accounts` | Credentials never shown |
  | Sync | Last sync and selected folder | Sync now | `S43` | `POST /v1/email/sync` | Online; bounded message count |
  | Search/filter | Sender/subject/follow-up | Filter list | `S43` | `GET /v1/email/messages`; followups GET | Server query only where supported |
  | Message/thread row | Sender, subject, time, body-stored indicator | Open | `N17` | `GET /v1/email/messages` (`thread_id` query) | `store_body=false` may limit detail |
  | Compose | New outbound message | Open composer | `S71` | draft: `POST /v1/messages/draft` | Sender setup may route `N19` |
  | Add/manage inbox | Account state | Open setup | `N18` | none | Return preserves inbox context |
- States: no account (`N18` CTA); loading; syncing; empty; offline cached; body unavailable; auth/provider error; rate wait (`D34`, `D35`).
- Back: returns to origin; account switch preserves filters where valid.
- Tools covered: `email_fetch_recent`, `email_find_followups`.

### N17 · Email thread
- Purpose: read one synchronized thread and turn it into a reviewed reply, summary, tasks or events.
- Who: owner of the connected inbox account.
- Entry: `S43`, notification, agent result.
- Data: `GET /v1/email/messages?thread_id={thread_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / header | Subject, participants, account | Return | `S43`/origin | none | — |
  | Thread messages | Stored headers/body availability | Expand message/attachment | `N17` / `N11` | email GET; document route for saved attachment | Missing body is honest, not hallucinated |
  | Summarize | Thread context | Generate summary | `N17` result card | `POST /v1/email/threads/{thread_id}/summarize` | AI key/service may route `S28` via `D34` |
  | Draft reply | Exact recipients/thread | Generate then edit | `S71` | `POST /v1/email/draft-reply` | Never auto-send |
  | Extract tasks/events | Candidate commitments | Review candidates | task/event editors in file `30` | `POST /v1/email/extract` | Extraction does not commit silently |
  | Ask STEER | Thread context | Open Chat with scoped context | `S16` | `POST /v1/agent/run` | Body treated as untrusted data |
- States: loading; body unavailable; offline cached; thread removed; AI/key error; partial extraction (`D34`, `D37`).
- Back: returns to same inbox position; unsent reply remains in `S79`/composer draft.
- Tools covered: `email_summarize_thread`, `email_extract_commitments`, `email_draft_reply`.

### N18 · Inbox account setup
- Purpose: add, inspect, sync or disconnect an IMAP/provider inbox without exposing stored secrets.
- Who: account owner.
- Entry: `S43` empty/manage, `N14`, missing inbox prerequisite.
- Data: `GET /v1/email/accounts`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | `N14`/`S43`/preserved origin | none | `D03` if unsaved |
  | Account cards | Provider, label, email, enabled, last error | Select/manage | `N18` | accounts GET | Secret fields blank after save |
  | Add/edit form | Provider/host/port/username/password-or-token/SSL/store-body/enabled | Save | `N18` | `POST /v1/email/accounts` | Existing account has no generic PATCH route: edits require supported replacement/disconnect flow (**GAP**) |
  | Sync/test result | Real sync outcome | Sync | `S43` | `POST /v1/email/sync` | Save success is not proof every folder works |
  | Disconnect | Consequence | Review/delete | `O28` → `N18` | `DELETE /v1/email/accounts/{account_id}` | Cached messages may remain subject to actual retention |
  | Provider guide | Gmail/Outlook instructions | Open guide/provider site | `N18` / external browser | `GET /v1/ai/key-guides?provider=gmail|outlook` | External site returns here |
- States: no account; saving; sync success/failure; invalid credentials; TLS/provider error; offline (`D34`, `D35`).
- Back: returns to preserved origin; draft composer survives detour.
- Tools covered: email tools consume configured accounts; setup is user-only.

### N19 · Email sending setup
- Purpose: configure/test the single outbound SMTP sender used by reviewed messages.
- Who: account owner.
- Entry: `N14`, `S71` missing-sender gate, failed outbound delivery.
- Data: `GET /v1/outbound/smtp`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Preserved draft/origin | Return | `S71`/`N14` | none | Never lose composer |
  | Sender form | Host, port, username, from address, TLS; password entry | Save | `N19` | `PUT /v1/outbound/smtp` | Stored password never redisplayed |
  | Test | Exact destination/consequence | Review then send test | `O28` → `N19` | `POST /v1/outbound/smtp/test` | Test sends a real message if schema says so |
  | Status | Configured/test result | Refresh | `N19` | `GET /v1/outbound/smtp` | Configured ≠ delivered |
  | Disconnect | Stops future SMTP sends | Confirm | `O28` → `N14` | `DELETE /v1/outbound/smtp` | Pending delivery state remains inspectable |
- States: unconfigured; saving; test pending/success/failed/unknown; offline; provider rejected (`D07`, `D34`).
- Back: returns preserved composer or `N14`; unsaved form uses `D03`.
- Tools covered: outbound tools read delivery state; SMTP setup is user-only.

### N20 · Forward-to-STEER controls and history
- Purpose: create/rotate/disable a private forwarding address and inspect forwarded-message processing.
- Who: account owner.
- Entry: `N14`, email setup help.
- Data: `GET /v1/inbound/address`, `GET /v1/inbound/messages`, `GET /v1/inbound/messages/{message_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Connected services | Return | `N14` | none | — |
  | Forwarding address | Active address/instructions/status | Copy/create | `N20` | `POST /v1/inbound/address` | Address is private but not an authentication secret |
  | Instructions | Current processing instructions | Edit/save | `N20` | `PATCH /v1/inbound/address` | Message text remains untrusted input |
  | Rotate / disable | Consequence | Review action | `O28` → `N20` | rotate POST / address PATCH as supported | Old address stops accepting mail after rotation |
  | Forwarded row | Sender, subject, received/processing state | Open processing detail | `N20` detail state | inbound message GET | Derived file/run links open `N11`/`N09` |
  | Delete received record | Exact record | Confirm | `O28` → `N20` | `DELETE /v1/inbound/messages/{message_id}` | Cannot undo |
- States: no address; loading; processing; completed; failed; duplicate; offline; disabled (`D07`, `D35`).
- Back: returns `N14`; detail returns list position.
- Tools covered: inbound processing is automatic; no direct agent tool is exposed here.

### N21 · Message delivery detail
- Purpose: reveal the real provider queue/outcome for email or Telegram and prevent unsafe blind retries.
- Who: owner of the delivery.
- Entry: `S71` send result, `S19` executed approval, `S30` activity, notification.
- Data: `GET /v1/outbound/deliveries/{delivery_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | `S71`/`S19`/`S30` | none | — |
  | Outcome | queued/sending/sent/failed/unknown/cancelled, channel, recipient | Refresh | `N21` | delivery GET | Recipient secret fields are masked as appropriate |
  | Cancel pending | Whether still cancellable | Review cancel | `O-CONFIRM` → `N21` | `POST /v1/outbound/deliveries/{id}/cancel` | Approval required for agent path; started send cannot undo |
  | Retry guidance | Safe next step based on status | Edit new draft or check again | `S71` / `N21` | new send only after review | Unknown never auto-resends |
  | Setup fix | Missing/rejected sender/channel | Open setup | `N19` / `N15` | none | Return preserves draft |
- States: loading; pending; sent; failed; cancelled; unknown; record removed; offline (`D07`, `D37`).
- Back: returns origin; no automatic retry on Back.
- Tools covered: `outbound_deliveries`, `outbound_delivery`, `outbound_cancel`.

### N14 · Connected services hub
- Purpose: show truthful setup/status entry points for personal external services and business channels.
- Who: account owner; business channel rows obey workspace roles.
- Entry: `S27`, missing-service gate from any feature.
- Data: summary reads from email accounts, SMTP, forwarding address, Telegram status, calendar accounts, support workspaces/channels.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | `S27`/preserved origin | none | — |
  | Email inbox | Not set / connected / error | Configure | `N18` | `GET /v1/email/accounts` | Personal |
  | Email sender | Not set / configured / error | Configure | `N19` | `GET /v1/outbound/smtp` | Personal |
  | Forwarded mail | Address/status | Manage | `N20` | `GET /v1/inbound/address` | Personal |
  | Telegram | Linked account(s)/not linked | Manage | `N15` | `GET /v1/telegram/status` | Personal bot link |
  | Calendar | Connected account summary | Open calendar setup destination in file `30` | file `30` destination | calendar account routes | Exact destination must be assigned there |
  | Business support channels | Workspace and channel state | Choose business, then configure | `S91` → `N35` | support channel GET | Distinct from personal Telegram/WhatsApp |
- States: loading; no services; partial errors; offline cached; role lost (`D31`, `D34`, `D35`).
- Back: returns preserved feature with draft/input intact.
- Tools covered: `telegram_link_status`, `support_channel_status`; email/outbound tools consume services but cannot edit credentials.

### N15 · Personal Telegram linking
- Purpose: link/unlink a personal Telegram chat and verify real delivery separately from business Telegram.
- Who: account owner.
- Entry: `N14`, `S31`, Telegram send prerequisite.
- Data: `GET /v1/telegram/status`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | `N14`/preserved origin | none | — |
  | Linked chats | Chat ID/username/status | Select/manage | `N15` | status GET | Do not reveal bot token |
  | Generate/link | Code/instructions or entered chat identity per actual response | Start linking | `N15` | `POST /v1/telegram/link` | External Telegram confirmation may be required |
  | Open Telegram | Bot link | Leave app | external Telegram | none | Return and Refresh status |
  | Refresh / test | Actual link/delivery result | Refresh or send reviewed test | `N15` / `N21` | status GET; `POST /v1/telegram/send` | Test is a real send and uses `O-CONFIRM` |
  | Unlink | Exact chat | Confirm | `O-CONFIRM` → `N15` | `DELETE /v1/telegram/link/{chat_id}` | Does not delete Telegram history |
- States: unlinked; linking; linked; multiple links; test pending/sent/failed/unknown; offline (`D07`, `D34`).
- Back: returns `N14`/origin; incomplete code may be discarded safely.
- Tools covered: `telegram_link_status`; actual send uses outbound/Telegram API after explicit review.

## Customer care

### S91 · Business chooser (legacy sheet ID)
- Purpose: choose the explicit customer-care workspace before showing private tickets, staff or channels.
- Who: support workspace member.
- Entry: `S27`, `S55`, `S58`, `S59`, `N14`.
- Data: `GET /v1/support/workspaces`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Workspace row | Name and own role | Select | original support destination | workspace GET | Clears old workspace data/drafts only after scope switch |
  | Create business | Workspace fields | Open setup | `S58` create state | `POST /v1/support/workspaces` on Save | — |
  | Cancel | Current workspace | Close | underlying screen | none | — |
- States: loading; no workspace; offline cached; membership revoked (`D31`, `D37`).
- Back: closes sheet to underlying screen.
- Tools covered: `support_overview` can list data only after workspace selection.

### S55 · Customer-care inbox
- Purpose: show a workspace-scoped ticket queue and human escalations across supported business channels.
- Who: workspace owner/admin/agent/viewer; mutation controls follow role.
- Entry: `S91`, `S27`, `S63`, support notification.
- Data: `GET /v1/support/workspaces/{ws_id}/tickets`, `GET /v1/support/workspaces/{ws_id}/escalations`, workspace/member GET.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Workspace header | Business and own role | Change workspace | `S91` | workspace GET | Never switch sender silently |
  | Queue filters | Supported status/priority/channel; escalations | Filter | `S55` | ticket/escalation GET | Search only if backend query supports it; otherwise local loaded-page filter |
  | Ticket row | Customer, channel, status, priority, age | Open | `S56` | ticket detail GET | Recheck role |
  | Knowledge / Setup / Insights | Module links | Open | `S57` / `S58` / `S59` | none | — |
- States: loading; empty; waiting escalations; viewer read-only; offline; workspace revoked (`D31`, `D35`, `D37`).
- Back: returns `S27`/`S63`; selected filters persist per workspace.
- Tools covered: `support_waiting_list`, `support_overview`.

### S56 · Support ticket
- Purpose: separate customer-visible replies from internal notes and manage one ticket's status/priority safely.
- Who: workspace staff; viewer read-only.
- Entry: `S55`, escalation link, authorized notification.
- Data: `GET /v1/support/workspaces/{ws_id}/tickets/{ticket_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / header | Workspace, customer, channel, status, priority | Return | `S55` | none | — |
  | Timeline | Customer messages, staff replies, internal notes with distinct labels | Inspect | `S56` | ticket GET | Internal notes never enter customer channel |
  | Reply / Internal note mode | Explicit destination label | Compose | `S56` | none | `D38`; mode cannot change invisibly |
  | Send reply | Exact customer/channel/body | Review/approve | `O-CONFIRM` → `S56`/`N21` | `POST /v1/support/workspaces/{ws_id}/tickets/{id}/reply` | Agent tool `support_reply_customer` needs approval |
  | Save internal note | Internal-only body | Save | `S56` | same reply route with internal flag per schema | No external delivery |
  | Status / priority | Current values | Edit/save | `S56` | `PATCH /v1/support/workspaces/{ws_id}/tickets/{id}` | Viewer cannot mutate |
  | Knowledge / order lookup | Relevant source | Open | `S57` / shop screen in file `30` | knowledge search / scoped shop support routes | No cross-owner data |
- States: loading; read-only; closed; waiting human; mode unresolved after draft restore; send pending/failed/unknown; removed; role lost (`D31`, `D07`, `D37`, `D38`).
- Back: returns queue; unsent body becomes draft **GAP** unless composer draft storage is wired.
- Tools covered: `support_reply_customer`, `shop_support_order_status`, `shop_support_availability_lookup`, `shop_support_hours_get`.

### S57 · Customer-care knowledge
- Purpose: maintain the verified facts, policies and FAQs used in one support workspace.
- Who: workspace roles allowed by backend; viewers read-only.
- Entry: `S55`, `S56`, `S58`.
- Data: `GET /v1/support/workspaces/{ws_id}/knowledge`, `GET /v1/support/workspaces/{ws_id}/knowledge/search`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / workspace | Business scope | Return | `S55`/`S58` | none | — |
  | Search/test question | Matched current entries | Search | `S57` | knowledge search GET | Shows source entries, not invented answer certainty |
  | Knowledge row | Title, kind, tags, current content/status | Open editor | `O30` | knowledge GET | Usage analytics only if response provides it |
  | Add / Save | Actual title/content/kind/tags fields | Save | `S57` | POST or PATCH knowledge route | No generic draft state unless schema provides it (**GAP**) |
  | Use in reply | Selected fact | Return as editable draft | `S56` | none | Never sends automatically |
  | Delete/disable | Availability | Only show supported PATCH state | `O30` → `S57` | PATCH route | Hard delete is **GAP** |
- States: loading; empty; no match; read-only; offline; workspace/entry removed (`D31`, `D37`).
- Back: returns origin; editor uses `D03`.
- Tools covered: `support_knowledge_add`, `support_overview`.

### S58 · Customer-care business setup
- Purpose: create/edit the workspace and route staff, knowledge and channel configuration to their dedicated pages.
- Who: workspace owner/admin; other roles see read-only summary.
- Entry: `S91`, `S55`, `S27`.
- Data: `GET /v1/support/workspaces/{ws_id}` or list for create state.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / chooser | Workspace | Return/change | `S55` / `S91` | none | — |
  | Workspace form | Only actual WorkspaceIn/Patch fields | Create/Save | `S58` | `POST /v1/support/workspaces`; `PATCH /v1/support/workspaces/{id}` | Role enforced server-side |
  | Public chat entry | Public key/link and origin rules | Copy or Preview | `S60` external | public support route | Preview uses visitor session, never staff token |
  | Staff | Member count | Manage | `N34` | members GET | — |
  | Channels/escalation | WhatsApp/Telegram/web status | Configure | `N35` | channel GET | Personal links remain separate |
  | Knowledge / Insights | Counts/summary | Open | `S57` / `S59` | none | — |
- States: create; loading; read-only; invalid origin/settings; offline; role/workspace removed (`D31`, `D37`).
- Back: returns inbox/chooser; unsaved form uses `D03`.
- Tools covered: `support_overview` reads workspace performance; setup itself is manual.

### N34 · Business staff management
- Purpose: add existing STEER account IDs, change support roles or remove staff within one workspace.
- Who: workspace owner/admin as backend permits.
- Entry: `S58`.
- Data: `GET /v1/support/workspaces/{ws_id}/members`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / workspace | Business scope and own role | Return | `S58` | none | — |
  | Member list | Account ID/display info returned, role | Open role editor | `O31` | members GET | No public enumeration of arbitrary accounts |
  | Add staff | Exact existing STEER account ID + role | Save | `O31` → `N34` | `PUT /v1/support/workspaces/{ws_id}/members/{member_id}` | No unimplemented email invite; S48 explains own ID |
  | Change role / Remove | Consequence and target | Confirm | `O31` → `N34` | same PUT / member DELETE | Recheck own authority, prevent unsafe last-owner assumptions |
- States: loading; no staff beyond owner; read-only; unknown account; role conflict; removed (`D31`, `D37`).
- Back: returns `S58` after refresh.
- Tools covered: none; staff membership is user-only administration.

### N35 · Business channel and escalation setup
- Purpose: configure supported WhatsApp Business and business Telegram connections and inspect delivery state.
- Who: authorized workspace owner/admin.
- Entry: `S58`, `N14` via `S91`.
- Data: `GET /v1/support/workspaces/{workspace_id}/channels`, `GET /v1/support/workspaces/{workspace_id}/channels/delivery/status`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / workspace | Business scope and role | Return | `S58` | none | — |
  | Web chat | Public link/embed/origin summary | Preview/copy | `S60` external | public route/config in workspace | No staff token in embed |
  | WhatsApp Business | Connected/error, phone-number ID, API version (not secrets) | Edit/save | `O32` → `N35` | `PUT /v1/support/workspaces/{workspace_id}/channels/whatsapp` | Access token/app secret/verify token never redisplayed |
  | Business Telegram | Connected/error (not bot token) | Edit/save | `O32` → `N35` | `PUT /v1/support/workspaces/{workspace_id}/channels/telegram` | Separate from `N15` |
  | Delivery status | Provider outcomes | Refresh/open delivery | `N35` / `N21` where a delivery ID exists | delivery/status GET | Saving credentials ≠ verified delivery |
  | Disconnect | Exact channel consequence | Confirm | `O32` → `N35` | `DELETE /v1/support/workspaces/{workspace_id}/channels/{channel}` | Does not delete provider account |
  | Owner escalation | Current workspace fields if present | Edit in workspace setup | `S58` | workspace PATCH | No invented standalone route/test |
- States: loading; disconnected; saving; connected-unverified; verified; delivery error; offline; role lost (`D31`, `D07`, `D34`).
- Back: returns `S58`; unsaved credentials use `D03` and are cleared on discard.
- Tools covered: `support_channel_status`, `support_channel_deliveries`.

### S59 · Customer-care insights
- Purpose: show inspectable workspace analytics and link totals back to real tickets/escalations.
- Who: authorized workspace members; role may restrict detail.
- Entry: `S55`, `S58`, agent support overview result.
- Data: `GET /v1/support/workspaces/{ws_id}/analytics`, `GET /v1/support/workspaces/{ws_id}/escalations`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / workspace | Business and period | Return/change | `S55` / `S91` | none | — |
  | Period selector | Supported day range | Refresh | `S59` | analytics GET | — |
  | Metric card | Only fields returned (volume, resolution, rating, response/escalation metrics) | Drill into mapped queue where possible | `S55` | ticket GET | Unsupported metric says Not available |
  | Escalation row | Ticket and reason/wait | Open | `S56` | escalation/ticket GET | — |
  | Export/Share | Report action | Show **GAP** | `S59` | none | No current analytics export route |
- States: loading; no data; partial metrics; offline; workspace revoked (`D31`, `D35`, `D37`).
- Back: returns `S55`/`S58`.
- Tools covered: `support_overview`, `support_waiting_list`.

### S60 · Customer web chat (external owned surface)
- Purpose: let a visitor start and continue a business-scoped web support conversation without staff credentials.
- Who: public visitor allowed by workspace origin/session rules.
- Entry: business website embed/link, `S58`/`N35` preview.
- Data: public support session/message/rating routes defined by support public API (not `/v1` staff routes).
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Business/notice | Public identity and privacy notice | Continue/start | `S60` | public session route | Visitor credential only |
  | Conversation | Customer and support messages | Continue | `S60` | public message/WebSocket route | Origin/session checked |
  | Composer | Visitor text | Send | `S60` | public send route | No staff API token |
  | Rating | Post-conversation score/comment if supported | Submit | terminal `S60` | public rating route | Optional |
- States: unavailable business; origin denied; connecting; active; escalated; closed; reconnect.
- Back: browser/app host behavior; returning restores only the matching visitor session.
- Tools covered: none; this is an external visitor surface.

### S61 · WhatsApp escalation (external provider surface)
- Purpose: document the external WhatsApp Business view that receives/sends support messages.
- Who: configured provider account and customer/owner participants.
- Entry: WhatsApp itself; webhook handoff from configured channel.
- Data: provider UI; STEER webhook `GET/POST /hooks/support/{connection_id}` receives verified provider traffic.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Provider conversation | WhatsApp-managed messages | Reply in provider | external WhatsApp | provider; webhook into STEER | Not a STEER mobile route |
  | Open STEER ticket | Authorized link/reference if available | Open app | `S56` | ticket GET after auth | Link never grants workspace role |
- States: provider-defined; webhook failed; disconnected channel.
- Back: provider-defined.
- Tools covered: `support_channel_deliveries` can inspect outcome, not control provider UI.

## Settings, personal configuration, keys, devices and sync

### S27 · Settings
- Purpose: provide a stable, user-owned entry to profile, security, services, privacy, automation and contextual workspaces.
- Who: signed-in user; Admin entry appears only after actual platform-admin check.
- Entry: main tab; account/setting deep links return here when their target is gone.
- Data: `GET /v1/auth/me`, `GET /v1/ai/preferences`, summaries from linked setting routes, `GET /v1/admin/me` only to decide Admin entry.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Profile | Display name, locale/timezone, People handle | Edit / My STEER ID | `N12` / `S48` | auth/people GET | Public People profile is distinct |
  | Appearance & Accessibility | Active visual style, text zoom (`100%` / `200%`), reduced motion | Open | `S27-appearance` | local preference | — |
  | My AI | Model/key readiness | Open keys/preferences | `S28` | AI preferences/providers GET | — |
  | Privacy and notifications | Memory and notification summary | Open | `S29` / `S31` | none | — |
  | Connected services | Email, Telegram, calendar/business status | Open | `N14` | none | — |
  | Security | API keys, phones, verification | Open | `N13` / `S77` / `N03` | none | — |
  | Offline and automation | Sync health, routines, night work | Open | `N16` / `S80` / `S81` | none | — |
  | Spaces / Customer care | Space count/business scope | Open | `N23` / `S91` → `S55` | none | Role rechecked |
  | Admin console | Platform-admin status | Open | `S92` | `GET /v1/admin/me` | Hidden does not grant; route rechecks |
  | Sign out | Current account/server | Review sign-out | access flow in file `10` | `POST /v1/auth/logout`; local clear | Nearby/account-scoped views close |
- States: loading; offline cached; activation/check-in needed; suspended; partial summary failure.
- Back: as a tab root, system Back follows app-root policy in `01`; nested returns here.
- Tools covered: none; settings are user-controlled and not agent-editable unless a specific approval tool exists.

### N12 · Edit profile and preferences
- Purpose: edit private account fields and public People profile fields with an explicit boundary.
- Who: account owner.
- Entry: `S27`, `S48`, onboarding revisit.
- Data: `GET /v1/auth/me`, `GET /v1/people/me`, `GET /v1/ai/preferences`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / Cancel | Unsaved state | Return or review discard | `O-CONFIRM` → `S27`/origin | none | `D03` |
  | Account profile | Display name, locale, timezone | Save | `N12` | `PATCH /v1/auth/me` | Email change not offered without route |
  | People profile | Handle, public name, bio, avatar, discoverability, message requests, presence | Save | `N12`/`S48` | `PUT /v1/people/me` | Handle conflicts shown |
  | AI preferences | smart/fast/embed choices, own-keys-only, natural voice | Save | `N12` | `PUT /v1/ai/preferences` | Available model list from `GET /v1/ai/models` |
  | Email verification | Verified/unverified | Open | `N03` | status GET | — |
  | Restart onboarding | Consequence | Restart | onboarding destination in file `10` | `POST /v1/onboarding/restart` | Does not delete account/data |
- States: loading; saving; validation conflict; offline read-only; partial save with field-level result (`D07`, `D03`).
- Back: returns origin after save; partial save reloads actual server state.
- Tools covered: none; profile/privacy edits are user-only.

### S27-appearance · Appearance and accessibility
- Purpose: configure app visual theme/version, text scaling, border legibility, motion reduction, and preview UI states.
- Who: account owner (stored locally per phone).
- Entry: `S27` Settings ("Appearance & Accessibility").
- Data: device-local preference storage (offline-capable).
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | origin Settings screen | return | `S27` | none | saves immediately on toggle |
  | Visual style / version | available app themes with live colour/contrast summary | select style | `S27-appearance` updated | local | changes apply cleanly across every screen |
  | Text size & 200% reflow | `Default (100%)` · `Large` · `200%` single-column reflow | select scale | `S27-appearance` | local | keeps all actions reachable at 360 px with zero horizontal scroll (`UX-STANDARDS §4`) |
  | Reduced / calm motion | switch (mirrors OS `prefers-reduced-motion` or manual override) | toggle | `S27-appearance` | local | disables ambient loops & spatial travel, keeps `<=120 ms` opacity fades only |
  | High-contrast control outlines | toggle for stronger `>=3:1` borders | toggle | `S27-appearance` | local | helps low-cost LCD screens in bright daylight |
- States: active; reduced-motion override; 200% text reflow active; offline (always available).
- Back: returns `S27`.
- Tools covered: none; local display accessibility controls only.

### S28 · My AI keys and model preferences
- Purpose: add/test/prioritize personal provider keys and choose model routes without exposing secrets.
- Who: account owner.
- Entry: `S27`, AI error/key prerequisite, `D34` return path.
- Data: `GET /v1/providers/keys`, `GET /v1/ai/key-guides`, `GET /v1/ai/models`, `GET /v1/ai/preferences`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin task | Return | `S27`/preserved origin | none | Prompt/draft preserved |
  | Provider list | Label/provider/enabled/priority/test status, never key | Add/edit | `O33` | keys GET | Deep link may preselect provider |
  | Add key | Provider guide and secret input | Save | `S28` | `POST /v1/providers/keys` | Secret never redisplayed/logged |
  | Test | Route and outcome | Test | `S28` | `POST /v1/providers/keys/{key_id}/test` | Real provider call; show latency/error safely |
  | Enable/priority/label | Editable metadata | Save | `S28` | `PATCH /v1/providers/keys/{key_id}` | — |
  | Delete key | Affected capabilities | Confirm | `O33` → `S28` | `DELETE /v1/providers/keys/{key_id}` | Cannot undo; provider-side key remains until user revokes there |
  | Model preferences | Smart/Fast/Embed and own-keys policy | Save | `S28` | `PUT /v1/ai/preferences` | Options limited to model catalogue |
- States: no key; loading; testing; valid/rejected/rate limited/provider down; offline; unknown provider (`D34`, `D36`).
- Back: returns preserved task; unsaved secret is discarded only after `D03`.
- Tools covered: no agent tool may read secrets; all AI tools consume selected routes.

### S29 · What STEER knows (Memory)
- Purpose: let the user inspect, search, add, correct and forget their own stored memories.
- Who: account owner.
- Entry: `S27`, onboarding review, privacy prompt.
- Data: `GET /v1/memory`, `GET /v1/memory/recall`, `GET /v1/memory/{memory_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Settings/origin | Return | `S27`/origin | none | — |
  | Search/categories | Matching memories and category/tags/source if returned | Filter/open | `S29` / `O36` | memory list/recall/detail GET | Empty query does not leak other users |
  | Add | Content/category/tags | Save | `O36` → `S29` | `POST /v1/memory` | — |
  | Edit | Existing content/category/tags/pinned if schema supports | Save | `O36` → `S29` | `PATCH /v1/memory/{id}` | Show only actual fields |
  | Forget one | Exact memory | Confirm | `O36` → `S29` | `DELETE /v1/memory/{id}` | Agent `memory_forget` requires approval |
  | Forget all | Scope/consequence | Confirm typed review | `O36` → empty `S29` | `DELETE /v1/memory` | Irreversible; never “approve all” |
  | Export my memories | Desired portability | Show **GAP** | `S29` | none | No export route today |
- States: loading; empty; no match; offline cached; deleted race; error (`D36`, `D37`).
- Back: returns `S27`; editor uses `D03`.
- Tools covered: `memory_remember`, `memory_recall`, `memory_forget`.

### S31 · Quiet hours and notification preferences
- Purpose: control notification timing/preferences and inspect held-delivery behavior.
- Who: account owner.
- Entry: `S27`, `S14` notification inbox.
- Data: `GET /v1/notifications/prefs`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin | Return | `S27`/`S14` | none | — |
  | Quiet hours | Start/end/timezone and actual preference fields | Edit/save | `S31` | `PUT /v1/notifications/prefs` | Follow schema; do not imply OS permission granted |
  | Notification kinds/channels | Enabled settings returned | Toggle/save | `S31` | prefs PUT | Telegram links to `N15`; email to `N14` |
  | Flush held | Held notifications consequence | Flush now | `S14` | `POST /v1/notifications/flush` | May create real deliveries |
  | Phone permission | OS permission state | Open OS settings | external OS settings | phone | Return refreshes state |
- States: loading; saved; OS denied; offline; invalid quiet-hours range; held queue flushed.
- Back: returns origin; unsaved uses `D03`.
- Tools covered: `notifications_list`, `notifications_mark_read`, `notifications_send` (agent send remains governed separately).

### S76 · Web search key (Tavily)
- Purpose: manage the personal Tavily search key and guide with a return path to the interrupted search.
- Who: account owner.
- Entry: `S27`, `N14`, web-search missing-key state.
- Data: `GET /v1/search/keys`, `GET /v1/search/keys/guide`, `GET /v1/ai/key-guides?provider=tavily`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Origin search | Return | `S27`/preserved origin | none | Query preserved |
  | Guide | Provider URL, cost note, prefix, steps | Open provider site | external browser → `S76` | guide GET | No promise of free quota |
  | Key form | Label/enabled and secret entry | Save | `S76` | `PUT /v1/search/keys/tavily` | Secret never redisplayed |
  | Test | Actual result | Test | `S76` | `POST /v1/search/keys/tavily/test` | Network/provider errors distinguished |
  | Enable/disable | Current state | Toggle | `S76` | `PATCH /v1/search/keys/tavily` | — |
  | Remove | Consequence | Confirm | `O33` → `S76` | `DELETE /v1/search/keys/tavily` | Search needing Tavily stops |
- States: missing; saved; testing; valid/rejected/rate limited/provider down; offline (`D34`, `D36`).
- Back: returns to interrupted search or `S27`; secret discard uses `D03`.
- Tools covered: web-search tools consume this key; no tool can read it.

### S77 · My phones
- Purpose: list signed-in installations and sign out a selected phone without confusing it with nearby peers.
- Who: account owner.
- Entry: `S27`, `N13`, security warning.
- Data: `GET /v1/devices`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Security/Settings | Return | `N13`/`S27` | none | — |
  | Device row | Name/platform/version/last seen/current-device marker | Open detail state | `S77` | devices GET | No remote-control claims |
  | Sign out phone | Sessions/activation/nearby consequence | Review | `O34` → `S77` or access flow if current | `DELETE /v1/devices/{device_id}` | Current phone clears local access immediately |
  | Nearby peers link | Separate paired-phone concept | Open | `S97` | none | Signing out installation and unpairing peer are different |
- States: loading; only current phone; offline cached; device already revoked; current device signed out (`D36`, `D37`).
- Back: returns `N13`/`S27`; current sign-out routes to access flow.
- Tools covered: none; device security is user-only.

### N13 · Security and API device keys
- Purpose: manage email verification and revocable API keys, then route phone security separately.
- Who: account owner.
- Entry: `S27`, `S77`.
- Data: `GET /v1/auth/email/status`, `GET /v1/auth/api-keys`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Settings | Return | `S27` | none | — |
  | Email verification | Verified/unverified | Open | `N03` | status GET | — |
  | API keys | Label/scopes/created/last-used/revoked metadata, never secret | Inspect | `N13` | API key GET | — |
  | Create API key | Label/scopes/expiry fields from schema | Create and reveal once | `O34` → `N13` | `POST /v1/auth/api-keys` | Copy/confirm before closing; no recovery of secret |
  | Revoke API key | Exact integrations affected | Confirm | `O34` → `N13` | `DELETE /v1/auth/api-keys/{key_id}` | Irreversible; audit result |
  | My phones | Installation count | Open | `S77` | none | — |
- States: loading; no API keys; reveal-once; offline; key already revoked (`D36`, `D37`).
- Back: returns `S27`; reveal-once overlay warns before closing.
- Tools covered: none; agent cannot create/reveal security credentials.

### N16 · Offline sync and conflict recovery
- Purpose: show account-scoped offline status, pending changes and truthful recovery without resurrecting deleted data.
- Who: account owner on the current activated installation.
- Entry: `S27`, sync banner, activation/check-in failure, conflict notification.
- Data: `GET /v1/sync/tables`; phone offline queue/archive; `GET /v1/sync/pull` during sync.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / scope | Account/server/install identity | Return | `S27`/origin | none | Account/server switch closes old scope |
  | Sync status | Online/offline, last success, pending/failed counts | Sync now | `N16` | `POST /v1/sync/push`, `GET /v1/sync/pull` | Idempotency/base versions retained |
  | Table/record row | Pending/conflict/archive metadata | Inspect | `O35` | phone store | Never show private payload in logs |
  | Compare | Local vs server versions | Choose recover fresh copy/discard pending | `O35` → relevant item/list | sync push/pull as appropriate | Deleted row is not silently resurrected |
  | Server/check-in help | Lease/update/server issue | Open correction/access help | `S4` or access state in file `10` | device register/health as owned elsewhere | Network failure alone does not sign out |
- States: synced; offline pending; syncing; conflict; rejected mutation; archive; lease expired; clock lock; update required (`D35`).
- Back: returns origin; active sync may continue only where client supports it.
- Tools covered: sync is infrastructure; no general agent tool may override conflict policy.

### S80 · Routines
- Purpose: list and edit scheduled agent routines while linking their outputs to Activity.
- Who: account owner.
- Entry: `S27`, `S63`, scheduler result.
- Data: `GET /v1/scheduler/schedules`, `GET /v1/scheduler/kinds`, `GET /v1/scheduler/jobs`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Settings/origin | Return | `S27`/origin | none | — |
  | Schedule row | Kind, cadence, enabled, next run | Open | `O37` | `GET /v1/scheduler/schedules/{id}` | — |
  | Add routine | Supported kind and cron/settings | Save | `O37` → `S80` | `POST /v1/scheduler/schedules` | Cron tool uses approval |
  | Edit/toggle | Actual patch fields | Save | `S80` | `PATCH /v1/scheduler/schedules/{id}` | — |
  | Delete | Consequence | Confirm | `O37` → `S80` | `DELETE /v1/scheduler/schedules/{id}` | Agent tool requires approval |
  | Run/job history | Job status/output reference | Open | `N09`/`S30` | jobs GET | Generic “Run now” is **GAP** unless enqueue kind is supported |
- States: loading; empty; disabled; invalid cron; offline; job failed (`D35`).
- Back: returns origin; editor uses `D03`.
- Tools covered: `scheduler_create_cron`, `scheduler_list_schedules`, `scheduler_delete_schedule`, `scheduler_enqueue_job`.

### S81 · Night work
- Purpose: configure bounded unattended work and review its cycles/reports without granting blanket authority.
- Who: account owner; background policy applies.
- Entry: `S27`, `S80`, night report notification.
- Data: `GET /v1/nightshift/config`, `GET /v1/nightshift/cycles`, `GET /v1/nightshift/report`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back | Settings/routines | Return | `S27`/`S80` | none | — |
  | Config | Enabled window, limits and actual policy fields | Edit/save | `O37` → `S81` | `PUT /v1/nightshift/config` | Background questions use morning questions, not live `ask_user` |
  | Queue task | Goal and boundaries | Review/queue | `O37` → `S81` | `POST /v1/nightshift/tasks` | Does not bypass approvals/autonomy |
  | Run now | Current config/consequence | Start | `S81` | `POST /v1/nightshift/run` | Only if backend permits; show running cycle |
  | Cycle/report row | Work, approvals, failures, questions | Open detail | `N09`/`S30` | cycles/report GET | No secret provider errors shown verbatim |
- States: disabled; ready; queued; running; completed; partial; needs morning input; failed; offline.
- Back: returns origin; running work remains visible in Activity.
- Tools covered: `nightshift_status_get`, `nightshift_report_get`, `nightshift_config_update`, `nightshift_task_queue`.

## Platform administration

### S92 · Platform-admin overview
- Purpose: separate cross-account platform operations from personal/workspace administration.
- Who: platform admin confirmed by `GET /v1/admin/me` on every entry.
- Entry: `S27` Admin row only; trusted admin deep link after auth.
- Data: `GET /v1/admin/me`, `GET /v1/admin/stats`, `GET /v1/admin/users`, `GET /v1/admin/devices`, `GET /v1/admin/settings`, `GET /v1/admin/audit`, `GET /v1/admin/updates/releases`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / Admin identity | Admin account and environment | Return | `S27` | admin me | Support admin is not platform admin |
  | Stats | Actual platform totals/status fields | Refresh | `S92` | stats GET | No unsupported KPI |
  | Users | Search/filter fields supported by route | Open user | `S93` | users GET | Cross-account scope explicit |
  | Devices | Device/account/version summary | Open device | `S94` | devices GET | — |
  | Settings/version policy | Current values | Edit/review save | `O38` → `S92` | `PUT /v1/admin/settings`; `PUT /v1/admin/app-versions` | Consequential/audited |
  | Audit | Admin events | Inspect | `S92` audit state | audit GET | Read-only |
  | Releases | Release metadata | View; desktop operations link for asset/signing work | `S95` external | releases GET | Mobile publish/upload omitted by policy |
- States: loading; no admin; offline unavailable; partial service failure; role revoked (`D31`, `D36`).
- Back: returns `S27`; role loss closes all admin stacks.
- Tools covered: platform admin is manual/audited; no general agent admin tool is assumed.

### S93 · Platform-admin user detail
- Purpose: inspect allowed account metadata and perform explicit suspend/session actions on one exact user.
- Who: platform admin only.
- Entry: `S92` user row, auditable admin link.
- Data: `GET /v1/admin/users/{user_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / target | Exact user ID/status | Return | `S92` | none | Never infer target from stale selection |
  | Account metadata | Allowed profile/status timestamps | Inspect | `S93` | user GET | Does not expose private chats/content |
  | Device row | This user's installation summary | Open | `S94` | admin device GET | — |
  | Suspend | Reason/consequence | Review/confirm | `O38` → `S93` | `POST /v1/admin/users/{id}/suspend` | Exact reason; audited |
  | Unsuspend | Current suspension | Review/confirm | `O38` → `S93` | `POST /v1/admin/users/{user_id}/unsuspend` | Recheck current state |
  | Sign out all | Sessions/devices consequence | Review/confirm | `O38` → `S93` | `POST /v1/admin/users/{user_id}/sign-out-all` | Does not delete account/data |
- States: loading; active; suspended; target removed; admin role revoked; action conflict (`D36`, `D37`).
- Back: returns same user list position in `S92`.
- Tools covered: none; agent cannot autonomously administer users.

### S94 · Platform-admin phone detail
- Purpose: inspect one exact installation and revoke its sessions through an auditable admin action.
- Who: platform admin only.
- Entry: `S92`, `S93` device row.
- Data: `GET /v1/admin/devices/{device_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Back / target | Device ID/account/state/version/last check-in | Return | `S92`/`S93` | none | — |
  | User | Owning account | Open | `S93` | user GET | — |
  | Refresh | Current state | Reload | `S94` | device GET | — |
  | Sign out device | Specific installation/session consequence | Review/confirm | `O38` → `S94` | `POST /v1/admin/devices/{id}/sign-out` | Not remote wipe/lock/control |
- States: loading; active; signed out; missing; admin role revoked (`D36`, `D37`).
- Back: returns origin; completed sign-out remains auditable.
- Tools covered: none.

### S95 · Desktop admin operations (external owned surface)
- Purpose: handle release assets, manifests and high-risk update operations on a controlled desktop surface.
- Who: platform admin/operator with required release authority.
- Entry: `S92` Releases.
- Data: admin releases/settings/audit routes, `POST /v1/admin/updates/assets`, `POST /v1/admin/updates/releases`, `PATCH /v1/admin/updates/releases/{release_id}`.
- Elements (top to bottom):

  | Element | Shows | Action when tapped | Goes to | Route called | Notes (offline / role / approval) |
  |---|---|---|---|---|---|
  | Release list | Version/platform/channel/status/assets | Open | `S95` | releases GET | External, not one of 111 mobile routes |
  | Upload asset | File/hash/size | Review/upload | `S95` | assets POST | Never expose private signing key in phone UI |
  | Publish/change release | Exact policy and audience | Confirm | `S95` | release POST/PATCH | High-risk, audited |
  | Audit | Outcome/actor/time | Inspect | `S95` | audit GET | — |
- States: loading; upload progress; hash mismatch; draft; published; revoked/disabled; unknown outcome (`D07`, `D36`).
- Back: returns desktop admin shell; mobile deep link returns `S92` after re-auth.
- Tools covered: none; release operations are manual.

## GAPs and boundaries carried into integration

1. Internet call signalling exists, but complete native internet media, background incoming-call wake and OS call UI are **GAPs**.
2. Nearby calls are one-to-one on local Wi-Fi/hotspot; Bluetooth and nearby group calls are **GAPs**.
3. Conversation rename/delete/search/pinned messages are **GAPs**; no UI may imply them.
4. Nearby transfer is foreground-oriented; OS background continuation is a **GAP**.
5. Generic email account edit, scheduled send, and a durable support-reply draft state are **GAPs**.
6. Support knowledge hard delete, analytics export, canned macros, Instagram/Facebook channels and unsupported metrics are **GAPs**.
7. Memory export, generic routine Run now, and automatic sync-conflict merging are **GAPs**.
8. Platform admin cannot read private chats merely because it can view user/device metadata; remote wipe/control are **GAPs** and intentionally absent.
9. `S60`, `S61`, `S95`, OS settings/pickers, provider sites and Telegram/WhatsApp are external surfaces, not mobile page designs.

## Flow and decision contributions for Claude

- `F20 People call`: `S51`/Chat request → approval `S19` when agent-prepared → phone `client_action` → `D30` auto nearby-or-internet → `S53`; only Accept creates media; non-answerers become missed.
- `F21 Nearby share`: source item → `S98` → `D33`; if unpaired `S97`/`O25` → return `S98` → `O26` review → receive/import → `N11`/`N26`.
- `F22 Email reply`: `S43` → `N17` → `S71`; missing sender `N19` → preserved `S71` → `O-CONFIRM`/approval → `N21`; unknown outcome checks status, never blind retry.
- `F23 Customer care`: `S91` → `S55` → `S56`; internal note stays internal; customer reply reviews exact channel/body; setup branches `S57`/`S58`/`N34`/`N35`.
- `F24 Security`: `S27` → `N13`/`S77`; create secret is reveal-once; revocation/sign-out uses `D36`; current-device sign-out returns to access.
- `F25 Admin`: `S27` → admin recheck → `S92` → `S93`/`S94`; every write uses `O38`/`D36`; role loss closes stack.

## Sources used

- Current code/OpenAPI and mobile nearby/call implementation (primary truth).
- `docs/design/SCREEN-MAP.md` for inventory and merge rules.
- `docs/design/master-flow/40-TOOL-ACTIONS-A.md` for parent-tool actions and explicit GAPs.
- Earlier `docs/design/codex-ux/05-people-support-admin.md` for concise safety boundaries; reconciled against current routes.
- Earlier Antigravity flow material for alternative coverage; claims without current routes were not carried forward.



