# People, support and admin: 21 destinations

Inherit [shared controls](INTERACTION-CONTRACT.md) and [overlays](OVERLAYS-AND-DECISIONS.md). Source paths are under `engine/src/steer/`. Contextual role checks are required on reads and writes; a hidden button is not authorization.

## S48 — My STEER ID

Entry Me/Connections. Public profile preview with handle, display name, bio/avatar where supported, connect QR/link and explanation of what it reveals. **Edit profile** uses people profile fields; **Copy ID; Share QR → O16; Rotate connect token → O01; Connections → S49; Nearby → S97**. Rotation warns old connect links may stop working. Account display name and public people profile are separate contracts; do not silently overwrite both. Source `people/api.py`. Why: users can be found without sharing private account credentials.

## S49 — Connections

Entry My ID/tools/messages. Connections, Incoming, Outgoing and Blocked views; constrained handle search and request status. **Search** uses people search; **Connect** creates request after preview O15; **Accept/Decline/Cancel** uses exact allowed action on request; **Remove connection → O01; Block/Unblock → O01; Report → O21-style reason form; Message → S51** through consent requirements. Blocked list uses actual blocks route. No auto-accept from scanning QR. Source `people/api.py`. Why: connection consent and a public profile lookup are different steps.

## S50 — Messages

Entry Today/Chat/tools. Conversations with last message/time/unread/request state; tabs Chats/Requests. **Open → S51; New direct/group → O15; Connections → S49; Spaces → N23; Nearby → S97**. Request rows offer **Review**, then Accept/Decline in the conversation; do not send a reply first as implied acceptance. Group creation has title/member selection and optional STEER only if supported. Source `people/conversation_api.py`. Why: direct messages and agent chat are clearly different destinations.

## S51 — Conversation

Entry messages/space/invitation. Header name/type/membership; messages, timestamps, edited/deleted states and supported receipts. **Info → N22; Call → O15 participant/media selection → S53; Attach → O14; Send** posts text/attachments once; **Message actions → O06; @STEER/Ask STEER** invokes explicit supported bot action with visible context; **Accept/Decline request** uses request decision before normal messaging. Attachments open N11 through conversation-authorized download, not an unscoped guessed URL. Group call has at most the server-supported participants. Managed-space membership goes to N24. Source conversation API. Why: communication respects current membership and prevents accidental bot access to unrelated text.

## S53 — Call

Entry explicit call start/incoming call. Show caller/conversation, audio/video type and ringing/connecting/connected/ended state. Incoming: **Accept; Decline**. Outgoing: **Cancel** while ringing. Connected: **Mute; Speaker/route; Camera on/off and switch camera** only if the native media binding supports them; **End call** posts end and stops media. **Return to conversation → S51** after ending. Back during a call offers Return to call/End rather than silently abandoning media. Handle declined, busy, expired invitation and permission failure explicitly. Source `people/call_api.py`; **internet media/native background incoming-call delivery remain integration gaps**, so signaling success must not be shown as audible conversation. Nearby transport has separate supported limits. Why: media state must agree with what the user can actually hear/see.

## S54 — Space

Entry N23/invitation. Space title, role, items with type, activity/context and managed chat link where available. **New item** chooses a supported item kind, opens labelled editor and saves via spaces API; **Item row** opens its permitted content/detail; **Edit/Delete item → editor/O01** only with write rights; **Chat → S51; Members/settings → N24; Share invitation → O15**. Member/viewer/owner differences are visible; a read-only item has no deceptive Save. Nearby copies are not automatically shared-space live records. Source `spaces/api.py`. Why: collaborative state and received copies have different ownership.

## S97 — Nearby pairing

Entry Messages/My ID/failed nearby prerequisite. Show device identity, supported transport, activation/authority status and discovery/session state. **Start discovery; Enter/scan pairing code; Review peer; Pair** require explicit local confirmation; **Cancel/Stop discovery** stops the local operation. **Devices/check authority** uses nearby backend enrollment/check/reconcile only where online required; **Continue share → S98** returns the original payload. Enroll identity is not a Bluetooth transfer by itself. Native Bluetooth/Wi-Fi permissions are requested at use; denied/unavailable offers text/code/manual alternative where supported. No companion-PC workflow. Source `people/nearby_api.py` and mobile nearby modules. Why: the user must recognize the intended receiving device.

## S98 — Nearby share

Entry paired action/document/material. Sender chooses supported content type/items, shows manifest/size/peer, then **Review → O01; Send** through actual local transport. Receiver sees sender/type/count/size and **Accept/Decline** before import. **Cancel transfer** stops local transfer; **Retry** keeps operation identity and checks receipt; **Received item → N11/N26** or supported local detail; **Pair another device → S97**. Respect actual manifest/file limits and transport support; no arbitrary unrestricted folder transfer. Copies are labelled, hash/validation errors do not become successful imports. Source nearby protocol/importer; backend nearby authority APIs are not a generic share endpoint. Why: consent, transfer and import are separate observable stages.

## N22 — Conversation info and members

Entry conversation header. Title/type, membership roles, shared attachments and mute state. **Mute/Unmute** uses mute route; **Shared attachment → N11** through scoped URL; **Invite/Create link/Revoke invite → O15; Change role/Remove member/Transfer owner/Leave → O26/O01** with role checks. **Add STEER → O01** only for supported authorized membership. Managed-space groups show **Manage space members → N24** instead of bypassing the space authority. No unsupported conversation rename or permanent delete. Source conversation API. Why: ownership transfer precedes an owner's departure.

## N23 — Spaces list

Entry Me/Messages/tools. Space cards with name/type/role. **Create space → O15** name/kind/description per schema; **Join invitation → O15; Row → S54**. Joining rechecks invitation scope, expiry and membership; no automatic join when a link is opened. Offline lists show cached age and do not claim edits were submitted. Source spaces API. Why: multiple shared contexts remain distinct from private chats.

## N24 — Space members and settings

Entry S54/N22. Space identity and member roles; settings are editable only if an actual source action exists. **Invite → O15; Change role → O26; Remove member → O01; Transfer ownership → O26; Leave → O01; Chat → S51**. Last-owner rules explain that ownership must be transferred before leaving; target must be eligible. Revoked access closes private content and returns to N23. No invented workspace-admin power over platform accounts. Source `spaces/api.py`. Why: the user sees who will retain control.

## S55 — Customer-care inbox

Entry business chooser O29, notification. Persistent business identity and role; ticket rows with customer/channel/status/assignee/age. **Filter/search** only within supported ticket query/data; **Ticket → S56; Escalations** filters the supported escalation list; **Business chooser → O29; Knowledge → S57; Setup → S58; Insights → S59**. Switching workspace clears prior list/drafts only after review and never changes the sender invisibly. Source `support/api.py`. Why: support work needs a visible business boundary.

## S56 — Ticket

Entry inbox/escalation/authorized channel link. Timeline clearly distinguishes customer messages, staff replies and internal notes; header identifies workspace/customer/channel/status/assignee. **Reply/Internal note** is an explicit composer mode with distinct label; **Send reply → O01** reviews customer destination; **Save internal note** stays internal. **Assign; Change status; Human handoff/escalate** use supported ticket patch/actions; **Knowledge lookup → S57; Customer/order lookup** uses scoped shop support tools, not another user's shop records. Refresh after delivery/status errors; viewer cannot mutate. Source support API. Why: an internal note must never be sent to a customer by mode ambiguity.

## S57 — Support knowledge

Entry inbox/setup/ticket. Searchable workspace knowledge list, item detail and active/disabled state. **Search** uses knowledge search; **Add/Edit** opens title/body/source fields from schema; **Enable/Disable** uses supported patch; **Use in reply** returns selected content as a draft to S56, not immediately send. Do not add hard Delete if source only supports status/patch. Source support API. Why: staff can inspect which knowledge informs a customer response.

## S58 — Business setup

Entry support chooser or authorized setup link. Workspace name/public identity, support behavior/settings and allowed origins/options from actual schema. **Create/Save** uses workspace create/patch; **Knowledge → S57; Staff → N34; Channels/escalation → N35; Preview customer entry** opens the public surface with a separate visitor session, not staff token; **Insights → S59**. Public key Copy requires an explanation of where it will be used. Role-restricted settings are read-only for staff lacking authority. Why: business public access is distinct from private staff administration.

## S59 — Support insights

Entry inbox/setup. Workspace/time range and actual analytics: volume/status/response/escalation metrics when returned. **Refresh/report** reads analytics; **Metric drill-down → S55** only with supported filter mapping; **Escalation row → S56; Business chooser → S91**. Missing metric says Not available; no invented model-confidence percentages or unsupported CSV export. Source support analytics. Why: totals must lead to inspectable work and name their period.

## N34 — Business staff

Entry S58. Member account IDs/display names and owner/admin/agent/viewer roles. **Add existing account** requires actual account ID and supported role; **Change role; Remove → O01** use member put/delete with workspace authorization. Do not invent an invitation email or public people-search permission to enumerate staff accounts. Explain how to obtain one's own ID using S48/profile where compatible identifiers are returned. Ownership-changing behavior is only exposed if source supports it; no make-self-owner shortcut. Source support members API. Why: public business entry should not grant staff access.

## N35 — Business channels and escalation

Entry S58, authorized business owner/admin. Separate sections **WhatsApp Business**, **Business Telegram**, **Owner escalation**. WhatsApp fields number/provider token/app secret/verify token per schema; Telegram fields supported bot credentials; escalation options use the owning workspace configuration schema, not an invented route. **Save; Check status; Disconnect → O01** call channel/config actions. Show webhook instructions and verified/current status; saving credentials alone is not proof of inbound delivery. Delivery status can be read without revealing tokens. **Test** only if a real supported test action exists, describing any message sent. Personal WhatsApp and personal Telegram linking are separate. Source `support_channels/api.py`, support config. Why: users know which business account receives customer traffic.

## S92 — Platform admin overview

Entry Me only after actual admin check. Stats, user/device lists, supported search/filter, audit and settings/version-policy sections. **User → S93; Device → S94; Save platform settings/version policy → O01** using exact source schema. Release asset upload/metadata controls belong to the external desktop operations surface S95 until a deliberately designed mobile uploader/signing workflow is supplied; never expose a private signing key in the phone. Source `admin/api.py`. Why: platform operations stay visibly separate from personal preferences.

## S93 — Platform-admin user detail

Entry S92. Account status, allowed profile metadata, devices and audit context. **Suspend → O01** captures actual required reason; **Unsuspend → O01; Sign out all sessions → O01; Device row → S94; Back → S92/origin**. Recheck admin on each write; a support workspace admin cannot use this route. Results state exactly which account was affected. No reading another user's private chats merely because user metadata is visible. Source admin user routes. Why: cross-account actions need unmistakable scope and consequences.

## S94 — Platform-admin device detail

Entry S92/S93. Device/installation/account identity, version, last check-in and state. **Sign out device → O01** calls admin device sign-out; **User → S93; Refresh** reads detail. Do not confuse the admin sign-out with personal device deletion or nearby peer revocation. Unsupported remote control/lock/wipe buttons are absent. Source admin device routes. Why: intervention must target a specific installation with an auditable result.

## External surfaces, excluded from the 111

**S60 customer web chat:** business name/notice, customer name/session start, conversation, message box, Send and post-conversation Rating. Uses public support routes with visitor credentials and origin controls; no staff API key. Recovery must preserve only the correct visitor session. **S61 WhatsApp:** an external channel controlled by WhatsApp, not a STEER screen; STEER exposes configuration and delivery state in N35/N21. **S95 desktop admin:** release assets, signed manifest/version policy and audit using admin authority; this is an external owned operational UI plan, not a fourth mobile admin route.

External education share previews, OS pickers/settings, maps, provider sites and app-store updates are likewise not additional STEER mobile screens. Every return rechecks account/role and preserves the original task when valid.
