# What connects to what

All 111 pages are specified in the five numbered documents. This map explains the main structure and the highest-risk transitions; exact per-screen controls are in those documents. Follow the [shared Back/scope contract](INTERACTION-CONTRACT.md) on every edge.

```mermaid
flowchart TD
    Launch[Open STEER] --> Gate{Authenticated and activated?}
    Gate -->|No| Access[S2/S3 Sign in or register]
    Access --> Check[Online installation check-in]
    Check --> Setup[S5 Resumable onboarding]
    Setup --> Today[S11 Today]
    Gate -->|Valid access| Today
    Today <--> Chat[S16 Chat]
    Today <--> Approvals[S19 Approvals]
    Today <--> Shop[S23 Shop]
    Today <--> Me[S27 Me]
    Today --> Tools[S63 All tools]
    Me --> Tools
    Today --> Plan[Tasks / reminders / events / briefing]
    Chat --> Voice[S99 Voice]
    Chat --> Runs[N08/N09 Run history and status]
    Chat --> Messages[S50 People messages]
    Today --> Messages
    Chat --> Documents[N10/N11 Documents]
    Tools --> Personal[Money / Calendar / Email / Contacts]
    Tools --> Learning[Student / Teacher / Materials]
    Tools --> Creation[Content / Images / Files / Look-ups]
    Messages --> Conversation[S51 Conversation]
    Conversation --> Call[S53 Call]
    Messages --> Spaces[N23 / S54 Spaces]
    Messages --> Nearby[S97/S98 Nearby]
    Me --> Settings[Keys / integrations / phones / sync]
    Me --> Business[O29 Business chooser]
    Business --> Support[S55/S56 Customer care]
    Me -->|Platform-admin authority| Admin[S92-S94 Admin]
    Chat -->|Proposed consequential action| Approvals
    Approvals --> Evidence[Actual run / delivery / entity result]
```

These links carry scope and record identity. A module never changes account, business or space invisibly. Missing setup is a detour with a return path, not the end of a draft.

| Journey | Connection | Why / recovery |
| --- | --- | --- |
| First useful task | S11 → O02 → N05 → N04 | A short direct form gives value before configuring many integrations. Local sync state is visible. |
| Agent action | S16/S99 → S19 → O13 if editing → reviewed approval → N09/N21/entity | The user sees the exact proposed effect and later its actual outcome. Unknown status never means retry immediately. |
| Voice interrupted | S99 → stop capture/playback → S16 or N09 | Typing remains available; a server-accepted turn is not replayed. |
| Receipt → expense | O14 → O17 → O18 → S32 | Recognition is reviewed; creation occurs once after selecting the financial destination. |
| Email with missing sender | S43 → N17 → S71 → N19 → same S71 draft → O01 → N21 | Connecting SMTP does not send the preserved message automatically. |
| Notes → learning | N10 → N11 → S68/S69 → typed N26/deck/quiz → S35/N27 → N28 | Preserve source and ownership. Protected answer visibility follows admission/window rules. |
| Marking draft → gradebook | S69 draft marking → teacher review of score/feedback → O01/S19 → S83/result | Approval records the marking draft; it is not a public release or parent message. |
| Sale and return | S23 → S24 → O23 → O01 → N31 → S87 → O01 → receipt/stock/customer refresh | Paid and unpaid balances remain explicit; returns respect previous quantities. |
| Held cart | S88 open/review → payment review → Complete sale O01 → N31 | Opening a cart does not invoke the server's sale-finalizing resume mutation. |
| Supplier receiving | N33 draft PO → O01 Submit → O24 partial receipt → O01 → stock/expense result | Ordering, receiving and expense creation are distinct; the expense option is visible. |
| New group or space | S50/N23 → O15 invitation preview → deliberate accept → S51/S54 | Public links/QRs never automatically join or reveal private payloads. |
| Owner departure | N22/N24 → O26 transfer → confirmed new owner → Leave | Prevent ownerless resources and stale permissions. |
| Nearby material | N11/N26 → S97 if needed → S98 manifest → receiver consent → received copy | Pairing identity, transfer and import all need their own status; copy is not live collaboration. |
| Customer care | O29 → S55 → S56 → explicit Reply/Internal note → supported action | Workspace and audience stay visible, preventing staff notes becoming customer messages. |
| Offline conflict | Banner → N16 → O27 compare → O02 fresh copy → N04 | Preserve both versions; do not overwrite remote changes or resurrect deleted IDs. |
| Notification deep link | S14/OS link → authenticate/check in if needed → recheck role → target or O28 | A stale link never grants authority, approves an action or crosses account scope. |

The three phone-hands pages N36–N38 are intentionally absent. External support chat, WhatsApp, desktop admin, provider sites, OS pickers/settings and update destinations do not add to the mobile page count.
