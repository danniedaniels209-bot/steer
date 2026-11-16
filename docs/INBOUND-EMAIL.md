# Forward email to STEER

This optional integration gives each user a private forwarding address. A signed relay submits the raw email to STEER, attachments enter that user's Documents, and a background agent writes a summary, dates, next steps and proposed reply. No UI is implemented. The automatic run has no tools: mail cannot authorize sends, account changes, browsing or code execution. A user can act on the result separately.

## Configure the server

Use a receiving domain or subdomain you control, for example `inbound.example.com`, and a persistent backend database and Documents directory. Set these server environment variables without putting them in source control:

```text
STEER_INBOUND_DOMAIN=inbound.example.com
STEER_INBOUND_RELAY_SECRET=<random secret of at least 32 bytes>
STEER_SECRET_KEY=<persistent Fernet key>
STEER_DOCUMENTS_DIR=<persistent directory>
```

The Fernet key is the existing STEER encryption key. Keep it stable and backed up: replacing it makes existing addresses and queued mail unreadable. The relay secret is a separate shared HMAC key. Generate it locally with `python -c "import secrets; print(secrets.token_hex(32))"`; store the result in the server and relay secret stores.

Restart STEER after configuration. Missing or invalid configuration disables ingestion with 503; it never accepts unsigned mail. The engine is already registered as `inbound`. No extra Python dependency, Docker service or paid EAS service is required.

## Configure a relay

The example in [integrations/inbound-email/worker.mjs](../integrations/inbound-email/worker.mjs) implements a Cloudflare Email Worker handler. Configure Email Routing for your domain, route the generated addresses to the worker, and give that worker two bindings:

```text
STEER_INBOUND_URL=https://your-steer-host/hooks/inbound/email
STEER_INBOUND_RELAY_SECRET=<the same shared relay secret>
```

Deploying the example and configuring DNS are separate operator steps; neither has been done by this implementation. Domain registration, hosting and provider limits depend on your account. Cloudflare exposes the SMTP envelope, raw MIME stream and byte count through its [`email()` handler](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/). This relay reads those inputs and forwards bytes; it does not send replies or call `message.forward()`.

Create a user's address through the authenticated API, then enter that address as the destination in their mailbox's forwarding rule. If the mailbox sends a confirmation email, find its proposed confirmation instructions in the resulting STEER run and complete the provider's confirmation manually. Never print a private address in shared logs or publish it. Anyone who learns the address can send email content to that user's bounded summarization queue; the HMAC authenticates our relay, not the original sender's authority.

## User API

All `/v1/inbound/*` routes use the ordinary JWT/device authentication and return only the current user's records. Address and message reads use `Cache-Control: no-store`.

| Method and path | Result |
| --- | --- |
| `GET /v1/inbound/address` | Current private address/settings, or `configured:false` |
| `POST /v1/inbound/address` | Create address; repeat calls return the existing address |
| `POST /v1/inbound/address/rotate` | Replace secret address and cancel queued old-generation work |
| `PATCH /v1/inbound/address` | Set `enabled` and/or the owner's saved `instruction` (1–1500 characters) |
| `GET /v1/inbound/messages?limit=50&before=<id>` | Newest jobs; maximum 100; cursor must belong to the user |
| `GET /v1/inbound/messages/{id}` | Status, subject/sender claims, document IDs, warnings and agent run ID |
| `DELETE /v1/inbound/messages/{id}` | Clear metadata/payload and keep a deduplication tombstone; 409 during processing |

Disabling an address cancels pending ingestion. Rotation also invalidates the previous address immediately. Already ingested Documents and started agent runs have independent lifetimes and remain available; neither operation reverses them. The instruction affects summaries and draft text, not the set of available tools.

Once `run_id` is available, use the existing agent/activity APIs to read the result. The run is tagged `inbound:<message-id>`, uses background priority, and has a three-step ceiling. Images/audio are stored as Documents media; this slice does not automatically transcribe, OCR or fetch external images. Nested attached emails and unsupported formats are skipped with warnings.

## Relay wire contract

`POST /hooks/inbound/email` takes exact raw MIME bytes with `Content-Type: message/rfc822`, no content compression. Headers:

```text
X-Steer-Timestamp: <UTC epoch seconds>
X-Steer-Event-Id: <lowercase SHA256 hex below>
X-Steer-To: <lowercase generated address>
X-Steer-From: <SMTP envelope sender, or empty for a bounce>
X-Steer-Signature: <lowercase HMAC-SHA256 hex below>
```

All strings use UTF-8 for hashing; the supplied relay supports printable ASCII SMTP envelopes. Let `body_hash = SHA256(raw_bytes).hexdigest()`. The event ID is SHA256 of `recipient + "\n" + sender + "\n" + body_hash`. The HMAC input is these six lines joined with `\n`, with no trailing newline:

```text
v1
timestamp
event_id
recipient
sender
body_hash
```

The server verifies both digests and a timestamp within five minutes using constant-time comparison. A retry keeps identical recipient/sender/MIME bytes and event ID, but creates a fresh timestamp/signature. Reused or forged RFC Message-ID headers cannot select another user's job. Successful persistence returns 202 with `{id,status,duplicate}`. A duplicate returns the original job without another agent attempt, including deleted tombstones.

The sample does not automatically retry failed HTTP requests. It throws a sanitized failure, rather than reporting success; operators must use their provider's delivery behavior or a durable relay queue where guaranteed retry is needed. A server timeout after acceptance can be retried safely with the same bytes. Do not claim exactly-once SMTP delivery.

## Limits and recovery

- Raw MIME: 8 MiB, enforced for declared and streamed sizes. Decoded attachments: at most ten, 4 MiB each; MIME at most 100 parts and nesting depth 20. Text extraction/input is truncated and warnings identify skipped attachments. PDFs and Office files use the Documents engine's parsers and limits.
- Per user: 20 new messages per hour, 100 per rolling day, at most 25 queued/active jobs. Per-process HTTP limiter: 60 relay requests/minute per socket peer and recipient-address hash, so a shared relay/proxy does not combine different recipients' budgets. Duplicates still use the HTTP budget. Forwarded headers are not trusted. Limits supplement provider spam controls and edge request limits.
- One background worker, one message per user per pass. Use one STEER application process for this worker. Multiple independent processes require a distributed lease before startup recovery can be used safely.
- `pending` → `ingesting` → `running` → `done` / `agent_failed`. Ingestion failures become `failed`. Queued revocation becomes `cancelled`. Deletes become `deleted`.
- After restart, `ingesting` returns to `pending`; deterministic attachment names/hash let it reuse previously committed Documents. A `running` job becomes `unknown` with `interrupted_agent` and is not replayed. An exception after launch is also `unknown`. Review activity before explicitly starting new work.
- Address tokens are hashed for lookup; recoverable addresses and queued raw MIME are encrypted with tenant/purpose binding. Raw payload is erased before the agent launches and on failure/cancel/delete. Subjects, sender claims, Documents and AgentRun records follow their normal storage lifetimes. There is no automatic age-based cleanup of job metadata or deduplication tombstones yet.
- Suspension is checked at receipt and before launch. No email content, private address or relay secret is included in worker exception logs. Sender headers and envelope identity remain untrusted data.

This personal email-to-agent relay does not supply a business support email reply channel or SMTP sending. Business WhatsApp/Telegram and visitor chat remain documented in [SUPPORT-CHANNELS.md](SUPPORT-CHANNELS.md).

## Verify locally

```powershell
# From engine/
uv run --locked pytest tests/test_inbound.py -q
# From integrations/inbound-email/
node --test worker.test.mjs
```

Tests use fake gateways and fetchers. They cover envelope/body/time tampering, streamed limits, isolation/encryption, rotation, MIME HTML handling, attachment ingestion, delivery deduplication, safe runtime tool exclusion, crash recovery, deletion, missing configuration and suspended accounts. No Cloudflare deployment or live mail delivery has been tested.
