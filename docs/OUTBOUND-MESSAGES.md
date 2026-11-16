# Send reviewed drafts

Telegram delivery requires a link with a verified `telegram_user_id`, checked both when queued and just before transport. Legacy raw links without sender verification must be linked again through the private-chat challenge; they cannot receive generic outbound messages.

`message_send` now queues real delivery through `steer.outbound`. It supports plain-text email through the user's own SMTP account and messages to that user's active linked Telegram chats. An agent queues an approval first. A person using `/v1/messages/send?confirm=true` or `/v1/tools/message_send/run` with `confirm:true` authorizes the action directly. Without confirmation the direct API returns 428.

The saved draft body is the exact reviewed text. Creating a draft does not send it or automatically rewrite it. No UI, SMTP account, bot deployment or live provider send has been performed by this implementation.

## Configure email

The server needs its persistent Fernet `STEER_SECRET_KEY` to store credentials and queue contents. Each user configures their own account:

```text
PUT /v1/outbound/smtp
{
  "host": "smtp.gmail.com",
  "port": 465,
  "tls_mode": "ssl",
  "from_email": "you@example.com",
  "username": "you@example.com",
  "password": "<provider SMTP app password>"
}
```

Use the credentials and verified sender identity allowed by your email provider. Some providers require an app password, enablement by an administrator, OAuth or a plan that permits SMTP. Password-based SMTP is the implemented method; OAuth SMTP is not included. The code and Python SMTP library require no paid service, but mailbox rules and quotas still apply.

Only SSL on port465 or mandatory STARTTLS on port587 is accepted. Certificate/hostname validation stays enabled. The configured DNS name must be in `STEER_OUTBOUND_SMTP_HOSTS`; defaults are `smtp.gmail.com,smtp.office365.com,smtp.mail.yahoo.com,smtp.sendgrid.net,smtp-relay.brevo.com`. An operator can replace this list with approved public SMTP hosts. The transport rejects non-public DNS answers and connects to the checked IP while verifying TLS against the original hostname. It never accepts an HTTP proxy or a plaintext fallback.

Credentials are Fernet-encrypted with user/account/generation binding and never returned by the API. Changing or deleting an account cancels its pending deliveries. A send already contacting a provider cannot be recalled. An SMTP login test is `POST /v1/outbound/smtp/test`; it authenticates only and sends no email. The implementation uses Python's [`smtplib`](https://docs.python.org/3/library/smtplib.html).

## API and result states

| Route | Purpose |
| --- | --- |
| `GET /v1/outbound/smtp` | Current user's account metadata and allowed host names |
| `PUT /v1/outbound/smtp` | Replace the current user's encrypted SMTP settings |
| `DELETE /v1/outbound/smtp` | Erase credentials, disable account and cancel pending sends |
| `POST /v1/outbound/smtp/test` | Test TLS/authentication without sending email |
| `GET /v1/outbound/deliveries?limit=50` | Latest current-user deliveries; maximum100 |
| `GET /v1/outbound/deliveries/{id}` | A single delivery status |
| `POST /v1/outbound/deliveries/{id}/cancel` | Cancel a pending send; 409 once dispatch has started |

Use the existing draft tool/API to save the current reviewed content, then send its `draft_id`. Enqueue returns `{status:"queued",delivery:{...},draft:{...}}`. Poll the delivery ID for the outcome. Repeating a send for that draft returns the original delivery, including terminal failures, without another external send.

- `pending`: persisted with the approval/direct-action transaction, waiting for dispatch.
- `sending`: claimed by the worker. The provider may already be processing it.
- `accepted`: SMTP accepted the message or Telegram returned a message ID. Recipient delivery/read confirmation is not available here. The legacy draft state becomes `sent` at this point and has this same acceptance meaning.
- `failed`: a definite preflight/authentication/rejection failure; no automatic retry.
- `unknown`: timeout, disconnect, malformed provider outcome, unexpected exception after dispatch started, or process interruption during a send. It may have been sent. Never automatically resend it.
- `cancelled`: stopped while pending. A started send cannot be undone.

There is no retry endpoint. Review the provider/account and outcome, then explicitly create and confirm a new draft if a new attempt is appropriate. An unknown outcome can produce a duplicate if a person chooses to resend. The queued payload is erased on terminal outcomes; the original draft retains its normal lifetime.

## Telegram and other channels

Configure the existing personal Telegram bot and link the user's chat through the Telegram engine. A draft recipient must be one of that user's active linked chat IDs, or `me` when exactly one active chat exists. Link ownership and active state are checked again at dispatch. This does not send to arbitrary Telegram usernames or another STEER user's private linked chat.

Messages are plain text, capped at4000 UTF-16 units, so one queue item produces one [`sendMessage`](https://core.telegram.org/bots/api#sendmessage) request rather than a partially completed series of chunks. HTTPX URLs redact bot tokens. SMS, note and generic WhatsApp sends return an explicit unconnected-channel error. Business WhatsApp/Telegram use the separate [support channel adapters](SUPPORT-CHANNELS.md).

## Operational limits and verification

The worker supports one application process, handles one item per user per pass and uses atomic claims. Restart changes interrupted `sending` records to `unknown`. Multiple independent workers require distributed recovery leases. Queued account generations, Telegram links and suspension are checked before network dispatch.

Each user can enqueue ten new sends/minute and100 per rolling day. Email bodies are at most64KiB, subjects at most200 characters with no header line breaks, and recipients are one ASCII mailbox. SMTP account tests are limited to three/minute. The worker uses a15-second socket timeout; DNS and multiple SMTP operations can make total elapsed time longer. Provider limits may be lower.

Run `uv run --locked pytest tests/test_outbound.py -q` from `engine/`. Tests use fake SMTP/Telegram/network transports and verify encrypted isolation, private validation, TLS/public-IP pinning, no-DATA connection tests, direct confirmation, agent approvals, transaction rollback, idempotency, link/account revocation, honest acceptance, ambiguity and restart behavior. Live deliverability remains an operator check.
