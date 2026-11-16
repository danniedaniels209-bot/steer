# Password reset and email verification

The backend supports email ownership verification and password recovery. This is a nonvisual API layer: no reset page, deep-link screen or email-provider account has been created. Existing accounts can still sign in before verification; verification status is exposed for a future product policy rather than silently changing login requirements.

## Operator configuration

Recovery mail uses an operator-controlled SMTP identity. It never uses a user's personal outbound account, public request Host header, or AI-generated recipient.

```text
STEER_AUTH_SMTP_HOST=smtp.gmail.com
STEER_AUTH_SMTP_PORT=465
STEER_AUTH_SMTP_TLS_MODE=ssl
STEER_AUTH_SMTP_USERNAME=<operator SMTP username>
STEER_AUTH_SMTP_PASSWORD=<operator SMTP app password>
STEER_AUTH_SMTP_FROM=<operator's verified sender email>
STEER_AUTH_RECOVERY_BASE_URL=https://your-app-link-host
STEER_SECRET_KEY=<persistent Fernet key>
```

Port465 uses TLS immediately; port587 requires `starttls`. Plaintext fallback is prohibited. Public-IP DNS checks, pinned connections and certificate hostname verification use the same SMTP implementation as [outbound messages](OUTBOUND-MESSAGES.md). The SMTP password remains server environment configuration. Mailbox requirements and sending quotas are provider-dependent.

`STEER_AUTH_RECOVERY_BASE_URL` must be an explicit HTTPS base without credentials, query or fragment. Email links append `/reset-password#token=...` or `/verify-email#token=...`. The fragment keeps tokens out of ordinary server access URLs. The future app/web client reads the fragment and submits the token in a POST body; merely opening a link never consumes it. Until that client exists, API developers can use the token printed in the received email. Do not paste tokens into logs or shared chat.

Restart STEER after changing configuration. Anonymous request endpoints return503 for every address when configuration is incomplete. There is no development endpoint that returns recovery tokens. No live email send or deliverability verification has been performed.

## API

| Route | Input and behavior |
| --- | --- |
| `POST /v1/auth/password/forgot` | `{email}` →202 generic acknowledgement |
| `POST /v1/auth/password/reset` | `{token,password,confirm_password}` → `{ok:true}` |
| `POST /v1/auth/email/request-verification` | `{email}` →202 generic acknowledgement |
| `POST /v1/auth/email/verify` | `{token}` → `{ok:true}` |
| `GET /v1/auth/email/status` | Authenticated current account only → `{verified,verified_at}` |

Request endpoints normalize email exactly as sign-in does and queue the encrypted request before returning. Account lookup and mail preparation happen in the background, so HTTP requests follow the same path for existing and unknown addresses. Unknown addresses and already-verified verification requests produce no email. Neither response exposes an account ID, mail job ID or token. An edge rate limiter is still appropriate for distributed abuse protection.

Tokens contain256 bits of randomness. Only their SHA256 hash, purpose, user ID and expiry are stored in the token table. Reset links expire after15minutes; verification links after24hours. Preparation of a newer request invalidates earlier links for that purpose. Consumption is atomic and one-use, including simultaneous submissions. A token cannot be used for another purpose or account. Invalid, expired and previously consumed tokens return the same400 message.

Passwords follow the existing12–1024-character policy and must match their confirmation. A reset writes a new Argon2 hash and revokes all refresh families, API/device keys and registered device sessions in the same transaction. It also blocks legacy access JWTs without a session claim using `AccountSecurity.legacy_sessions_revoked`; current JWTs are rejected when their refresh family is revoked. The API does not sign the user in automatically: sign in again with the new password. A separate notice email informs the account owner of the reset, without including the password.

`AccountSecurity` stores verification and password-change metadata separately, so no existing User-table column migration is required. Model registration creates the new security/token/mail tables. Admin roles remain based on configured account IDs and are never granted by email verification. Suspended users cannot consume tokens or receive queued recovery mail.

## Queue, privacy and recovery

Authentication validation strips raw inputs from422 responses, and auth responses use `Cache-Control:no-store`. Request/mail payloads are encrypted with tenant/job/purpose binding; credentials and tokens are not placed in API responses, activity entries or worker exception logs. The plain token exists temporarily inside an encrypted email body, then only in the user's mailbox after delivery. The SMTP provider necessarily handles the email contents.

The auth engine owns one recovery worker. Requests go through a safe preparation phase before a separate send phase. After restart, interrupted preparation is retried; interrupted sends become `unknown` and are not automatically resent. New requests are explicit new attempts and invalidate older same-purpose links when prepared. Pending mail with a used or expired token is cancelled. SMTP acceptance is recorded as acceptance, without claiming delivery to the inbox.

Limits are ten requests/minute per source IP, three/hour per normalized address across request types, ten token submissions/minute per source IP, and 500 pending/active mail jobs globally. Persisted queue caps also allow at most ten active jobs per requester and purpose, three per address and purpose, and 250 per purpose. At capacity, admission cancels the oldest pending unresolved request intent and erases its ciphertext; prepared token emails and active SMTP sends are never evicted. If those protected jobs occupy the capacity, admission returns 429. These checks perform no account lookup. The native server entry point pins one Uvicorn worker; the in-memory rolling limits reset on restart and require a shared implementation for multiple processes. Persisted queue caps survive restart. Source IP uses the socket peer, never untrusted forwarded headers; configure an edge limiter for public hosting. No automatic age-based cleanup of token/mail metadata is implemented yet. Encrypted payloads are erased on terminal outcomes.

The implementation follows the relevant [OWASP password recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html): generic requests, random expiring one-use tokens, rate limits, trusted link origins, user notification, and session invalidation.

## Verification

From `engine/`, run `uv run --locked pytest tests/test_auth_recovery.py tests/test_auth.py -q`. Tests use fake SMTP transports and cover uniform responses, no token disclosure, configured link origin, encryption/hashing, replay/expiry/purpose isolation, verification, reset notices, password change, JWT/device/refresh revocation, legacy JWT rejection, private validation, limits, suspension and restart behavior. Live mailbox/DNS/provider configuration and the future mobile/web reset flow remain separate integration checks.
