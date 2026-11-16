# Business support channels

`support_channels` adds business WhatsApp Cloud API and dedicated Telegram-bot delivery to the existing `support` engine. Website chat has a nonvisual JavaScript client and a visitor-authenticated socket. No screens, chat widget, deployment, provider accounts or real messages were created during implementation. SMS is an adapter interface only; email awaits the inbound integration.

These business channels run the restricted support pipeline, using the business knowledge and human handover. They never invoke the personal STEER agent. Personal Telegram integration remains a separate engine; a business bot should have its own token and webhook.

## Server prerequisites

Run the normal native Python/uv server. Set a persistent Fernet `STEER_SECRET_KEY` and the actual HTTPS `STEER_PUBLIC_BASE_URL`. Losing the encryption key makes stored channel credentials/jobs unreadable. Use durable storage for the application database; the in-process worker needs a running server. No Docker is required.

An owner/admin configures each workspace. Secrets are accepted on writes, encrypted with connection/workspace binding, and omitted from reads and validation errors. Each business phone/bot can belong to one workspace. There is one configuration per channel per workspace. Replacing credentials cancels old pending jobs; deleting a channel erases its credential ciphertext and cancels pending work. An already in-flight provider request cannot be recalled.

## Connect WhatsApp Business

1. Create or select the business's own Meta application and WhatsApp Business number externally. Obtain the phone-number ID, suitable access token and app secret. Choose a high-entropy verification token of at least 20 characters. Provider eligibility, current terms and any charges are the business's responsibility; this adapter does not provide a free messaging entitlement.
2. As workspace owner/admin, `PUT /v1/support/workspaces/{workspace_id}/channels/whatsapp` with `phone_number_id`, `access_token`, `app_secret`, `verify_token` and `api_version` (for example the version supported by the account, matching `vNN.0`). The server verifies the number through Meta before saving. Optional `owner_template` and `template_language` configure an already-approved template for owner escalation outside the service window. The template must accept one body text parameter; the summary retains its leading `#CODE` and is bounded to 900 characters.
3. Use the returned `webhook_url` in Meta's webhook configuration. Subscribe the account's message/status events externally. Supply the same verification token. The GET challenge must pass before relying on delivery. The app does not create a Meta subscription automatically.
4. Send an intentional customer test message from a permitted account when ready. Check the business ticket and delivery-status endpoint. Credential verification alone does not establish webhook delivery.
5. For owner escalation, PATCH workspace settings with `escalation.channel="whatsapp"`, the owner's international numeric `target`, `relay_mode="exact"` or `"rephrase"`, and optional reply-forwarding/FAQ-learning settings. Obtain the owner's consent and configure the approved template if the owner's service window is closed. Reply to the summary or start an answer with its `#CODE`; `done` resolves and `ai` hands back to business support.

The adapter checks raw webhook bytes with the Meta app-secret HMAC, confirms the phone-number ID, and deduplicates message/status event IDs. Text replies require a customer message within the 24-hour window. Outside it, customer delivery fails with `template_required`; the adapter does not silently send a different template. Configured templates apply to owner escalation only. The [official message guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages) explains service-window and template requirements; see also the [webhook guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview).

Use is limited here to business support and escalation. During research the newest Meta terms page redirected to an authenticated page, so full current terms were not independently verified. The older publicly indexed [business terms](https://www.whatsapp.com/legal/business-solution-terms/) distinguish incidental business support from primary general-purpose AI. This implementation is not a claim of approval for every business or use case; recheck the account's current terms before activation. Customer data is not sent into a model-training pipeline by this engine.

## Connect a dedicated business Telegram bot

1. Obtain a separate business bot token from BotFather. Generate a webhook secret of 20–256 letters, digits, underscores or hyphens.
2. `PUT /v1/support/workspaces/{workspace_id}/channels/telegram` with `bot_token` and `webhook_secret`. A successful `getMe` check saves the encrypted token and returns the webhook URL.
3. Configure Telegram `setWebhook` externally with that HTTPS URL and the exact `secret_token`. See the [official Bot API](https://core.telegram.org/bots/api#setwebhook). Do not put a bot token into a website, client bundle or ordinary access log.
4. Customers start a private chat with the bot. This adapter accepts private messages where sender and chat IDs match. Group messages and unrelated update types are ignored. It sends plain text without Markdown/HTML parsing.

The business bot handles customer conversations only. Owner escalation via personal Telegram uses the existing linked `telegram` engine. Do not assign the same bot token to both webhook consumers.

## Website integration without UI

`integrations/support-web/client.mjs` supplies `SupportClient`. Its README shows usage. There is no DOM, widget HTML, analytics, cookie dependency or persistent visitor-token storage. The token remains in memory and is sent as `X-Visitor-Token` for HTTP and in the first WebSocket frame, never in the URL.

Set the workspace's `allowed_origins` to the exact business website origins for cross-origin embedding. Public support routes implement matching GET/POST preflight and error headers without cookies or authenticated-core CORS. Empty `allowed_origins` does not emit browser CORS permission; same-origin requests can still work. An Origin check is a browser boundary, not proof of a nonbrowser caller's identity.

The socket is `/pub/support/{public_key}/ws`. First frame: `{"type":"auth","visitor_token":"..."}` within ten seconds; no query parameters. Events are `auth.ok`, `support.history`, `support.message`, `support.status`, and ping/pong. It is read-only: send customer messages through HTTP. History contains public messages only, not notes, private metadata or staff IDs. State is polled from the database every two seconds, with fresh visitor/workspace checks and at most three sockets per visitor. Reconnection can use HTTP history. Only the latest ticket and bounded history are streamed; this is not an archival export.

## Queue and delivery semantics

Webhook bodies are streamed with a 256,000-byte cap. Signature checks happen before persistence. Accepted inputs are encrypted and committed to a durable deduplicated inbox, then processed in the workspace owner's `user_scope`. Support ticket/message changes and outbox enqueueing share one database transaction; signed duplicate events do not repeat replies. Processing failures are recorded with a generic error code. Failed inputs are not automatically rerun; inspect the cause before any recovery to avoid duplicate effects.

Output states mean:

| State | Meaning |
|---|---|
| `pending` | Queued or waiting for an explicit rate-limit retry |
| `sending` | Provider request claimed; outcome not yet recorded |
| `accepted` | Provider returned a message ID; delivery unconfirmed |
| `sent`, `delivered`, `read` | Scoped WhatsApp status webhook, applied monotonically |
| `failed` | Known failure such as unavailable credentials, opt-out or closed window |
| `unknown` | Timeout/interruption may have occurred after provider acceptance |
| `cancelled` | Pending work cancelled on channel replacement/revocation |

Only explicit provider rate limits are retried, with a bounded attempt count and delay. Network uncertainty is never automatically replayed. At startup, an interrupted `sending` job becomes `unknown`; interrupted inbox processing becomes pending. Completed input payloads and accepted output bodies are cleared from their job ciphertext fields; normal support messages remain in ticket history. A worker failure does not expose raw provider bodies or credentials in logs.

`STOP`/`UNSUBSCRIBE` disables further sends for that channel contact; `START`/`SUBSCRIBE` resumes. Media is represented by a bounded handover placeholder; there is no automatic media download, speech transcription or attachment parsing on these channels. Closed-window customer replies remain visible to staff as failures rather than being falsely reported as delivered.

Private administration endpoints:

| Endpoint | Purpose |
|---|---|
| `GET .../channels` | Credential-free configuration metadata |
| `DELETE .../channels/{whatsapp\|telegram}` | Erase credentials and stop pending work |
| `GET .../channels/delivery/status?limit=50` | Latest delivery metadata, capped at 100 |

Ticket response `delivered` from the older support interface can initially mean adapter acceptance/queueing. Use `message.meta.delivery_status` and outbox state for actual transport progress. Telegram Bot API success confirms acceptance only; it does not provide customer read receipts here. Web replies are readable through the visitor history API after commit.

The current worker is designed for one application worker process. Database claims and uniqueness reduce duplicates, but a provider accepting a message immediately before a process/commit failure remains inherently uncertain. No exactly-once external delivery, distributed socket broker or administrator retry UI is claimed.

Generic `/v1/messages/send` is separate: it currently records a draft as sent in the generic outbox and explicitly reports that delivery is not connected. It does not use these business support adapters.

## Verification

Resumed backend check: **13 passed** across `test_support_channels.py`, `test_support_channel_realtime.py` and `test_support_channel_transports.py`. Browser client check: **4 passed** with `node --test client.test.mjs`. Tests mock provider HTTP and exercise isolation, signature/size checks, deduplication, owner relay, revocation, visitor CORS/notes privacy, encryption binding and no retry after uncertain output. No real Meta/Telegram send or external deployment was tested. Full-suite validation remains separate from these focused results.
