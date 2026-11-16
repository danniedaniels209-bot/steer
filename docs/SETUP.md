# STEER backend setup

The backend is Python 3.11+ and FastAPI, managed with uv. The mobile UI is a separate, later phase. Run the following commands from `C:\Users\USER\steer\engine` (or your checkout's `engine/` directory).

## Install and configure

Install Python 3.11 or later and [uv](https://docs.astral.sh/uv/getting-started/installation/), then:

```powershell
uv sync --group dev
Copy-Item .env.example .env
```

Edit `.env` locally; do not paste keys into chat or commit them. Example values below are placeholders, not usable credentials:

```dotenv
NIM_API_KEYS=your-first-nim-key,your-second-nim-key
NIM_RPM=40
OPENROUTER_API_KEYS=your-first-openrouter-key,your-second-openrouter-key
OPENROUTER_RPM=20
STEER_DATABASE_URL=sqlite+aiosqlite:///./steer.db
STEER_PROVIDERS_FILE=providers.json
STEER_DEFAULT_MODEL=smart
STEER_AUTH_MODE=dev
STEER_API_TOKEN=choose-a-local-development-token
STEER_JWT_SECRET=replace-with-a-random-secret-of-at-least-32-bytes
```

Generate a JWT signing secret with `uv run python -c "import secrets; print(secrets.token_urlsafe(48))"` and store its output privately in `.env`. In development, omitting the secret generates an ephemeral one; JWTs stop working when that backend restarts. In production, a missing or short secret is rejected.

`NIM_API_KEYS` and `OPENROUTER_API_KEYS` accept multiple comma-separated entries. Rotation, cooldown, rate budgets and failover belong to the gateway. Per-key limits do not override provider/account-wide limits or terms. Do not create extra accounts/keys to evade a provider's limits. The example RPM values are configuration defaults, not guarantees of service capacity or free usage.

The gateway uses only available credentials. Without any provider keys, deterministic tools and non-AI tests work, but real AI calls do not. Obtain credentials from your provider accounts and verify model availability and pricing there. A provider's OpenAI-compatible HTTP format does not imply every model supports tools, audio, vision, or embeddings.

## Optional providers.json

```powershell
Copy-Item providers.example.json providers.json
```

Edit `providers.json` before use. The sample includes a local Ollama provider: remove it if not needed. Prefer `env` references over literal `key` values:

```json
{
  "interactive_reserve": 0.2,
  "providers": [
    {
      "name": "nim",
      "keys": [
        {"id": "nim-main", "env": "NIM_KEY_1", "rpm": 40},
        {"id": "nim-backup", "env": "NIM_KEY_2", "rpm": 40}
      ]
    }
  ]
}
```

Set the referenced `NIM_KEY_1`/`NIM_KEY_2` variables locally. File entries and comma-separated environment entries are **merged**: avoid listing the same secret twice, because the current gateway does not deduplicate them. Give every key a distinct non-secret ID.

Routes are ordered provider/model targets under aliases `smart`, `fast`, and `embed`. Override model IDs in `providers.json` when models change. The default embedding route targets NIM only; add an available OpenRouter embedding model explicitly if you want to check embeddings on both providers. Do not invent a model ID or silently treat missing support as a passing check.

## Start the API

```powershell
uv run uvicorn steer.api.server:app --host 127.0.0.1 --port 8000 --reload
```

Development health: `GET http://127.0.0.1:8000/v1/health`. Inspect `engine_errors`; an `ok` value alone does not mean every plugin loaded. Interactive Swagger: `http://127.0.0.1:8000/docs`. Generated API reference: [API.md](API.md).

Development authorization uses BOTH `Authorization: Bearer <STEER_API_TOKEN>` and `X-User-Id: <local-user-id>`. This mode deliberately trusts that header. Bind to localhost and never expose it as production sign-in.

## Real sign-in

Production settings (see also [DEPLOYMENT.md](DEPLOYMENT.md) for native Python/uv hosting):

```dotenv
STEER_AUTH_MODE=prod
STEER_JWT_SECRET=your-long-random-secret
```

Use HTTPS through the deployment's trusted proxy. The legacy dev token is rejected in `prod` mode. The auth plugin must be present in `plugins.ENGINES`, and its tables in `db.MODEL_MODULES`; Claude registered both.

1. `POST /v1/auth/register` with JSON `{"email":"person@example.com","password":"a long unique password","display_name":"Person","timezone":"Africa/Lagos","locale":"en"}`. Passwords must have at least 12 characters. This returns a user, access token, and refresh token. Email is normalized for uniqueness.
2. `POST /v1/auth/login` with email/password to sign in later. Failed/missing accounts return the same error. Requests are limited by normalized email + socket peer IP (default 5 attempts / 60 seconds, including successful attempts).
3. Send `Authorization: Bearer <access_token>` to protected endpoints. JWT access defaults to 15 minutes. `X-User-Id` cannot override JWT identity.
4. `POST /v1/auth/refresh` with `{"refresh_token":"..."}` returns a replacement access/refresh pair. Persist the replacement securely and discard the previous refresh token. Refresh expiry defaults to 30 days from issuance. Replaying a consumed refresh token revokes its entire refresh family. The phone should serialize refreshes rather than racing duplicate requests.
5. `POST /v1/auth/logout` with a refresh token revokes its family. Access tokens already issued remain valid until expiry (at most the configured access lifetime). Logout does not revoke separate device API keys.
6. `GET /v1/auth/me` and `PATCH /v1/auth/me` read/update display name, locale, and IANA timezone. Email/password changes are not implemented.

Device credentials: `POST /v1/auth/api-keys` with `{"name":"My phone","expires_in_days":90}` returns a secret **once**. Use it as a bearer token. `GET /v1/auth/api-keys` lists identifiers/metadata; `DELETE /v1/auth/api-keys/{id}` revokes your own key. Store access/refresh/device tokens in OS secure storage, not in an unencrypted sync payload or general SQLite tables.

Passwords use Argon2id; refresh/device tokens are SHA-256 hashed at rest. JWT signing secrets and AI provider secrets remain server-side. The login limiter is in-memory per worker, not a distributed abuse-control service; deploy gateway rate limits before a public launch. Email verification, account recovery, MFA, and immediate access-token revocation are not implemented in this task.

## Users' own AI provider keys

Set a persistent `STEER_SECRET_KEY` before accepting provider keys. Generate it locally with `uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. It must be a Fernet key, separate from the JWT secret; keep a secure backup. Storage is disabled with HTTP 503 when this is missing or invalid, while sign-in still works. A changed encryption key cannot decrypt existing records. Encryption uses [Fernet authenticated encryption](https://cryptography.io/en/latest/fernet/); the encrypted payload also binds each secret to its record, user, and provider.

After signing in, the phone can use these endpoints with the user's bearer token:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/v1/providers/keys` | Save a provider key, optional label/base_url/rpm/models/enabled/priority. |
| GET | `/v1/providers/keys` | List that user's metadata, including revoked entries. |
| PATCH | `/v1/providers/keys/{id}` | Edit enabled/label/models/priority; supplied models replace overrides. Revoked keys cannot be changed. |
| DELETE | `/v1/providers/keys/{id}` | Revoke the key, erase its ciphertext, and invalidate the local gateway cache. |
| POST | `/v1/providers/keys/{id}/test` | Make one tiny real chat call on exactly that key, without fallback. Optional JSON: `{"route":"fast"}` or `{"route":"smart"}`. |

`priority` is an integer (default 100); lower numbers are tried first. Disabled keys stay saved but are excluded from routing. Updating models replaces that key's overrides; `{}` restores provider defaults. Changes invalidate this process's key cache. An existing database created before priority support needs `uv run python scripts/migrate_provider_priority.py` with the server stopped; the idempotent migration adds the column with default 100 without changing encrypted secrets. New databases need no migration.

Add request example: `{"provider":"openai","secret":"YOUR_API_KEY","label":"Personal","models":{"fast":"YOUR_MODEL_ID"}}`. The API accepts `nim`, `openrouter`, `openai`, `gemini`, `xai`, `groq`, `mistral`, `deepseek`, `ollama`, and `custom`. Custom providers require a base URL and explicit model mappings for the route aliases you want. Anthropic's native API is unsupported; its models can be used through OpenRouter. API access uses provider API keys, independently of consumer chat subscriptions.

Keys are encrypted at rest, never returned in full, and omitted from validation/upstream error responses. Responses contain provider, label, last four characters, timestamps, enabled state, endpoint, RPM, and model mappings. Secrets must contain 8 to 4096 characters without whitespace; a local Ollama configuration can use a placeholder such as `ollama-local`. The test endpoint returns only success/provider/model/latency, discarding generated content. It can use provider quota or incur the provider's normal charge. Gateway calls carrying `user_id`, including the agent runtime, try that user's enabled keys before shared keys; other engine call sites must also pass identity to use personal keys. Revocation stops future lookups on this process; calls already in flight can finish. This cache design assumes the single-process deployment documented above.

In production, canonical public provider endpoints are allowed. Custom endpoints and overrides require HTTPS plus an administrator-approved origin in `STEER_PROVIDER_BASE_URL_ALLOWLIST`, such as `https://approved-provider.example,https://other.example:8443`. Origins must contain no path, query, credentials, or fragment. Literal private IPs/local names are rejected in production; local Ollama is development-only. Endpoint policy is checked again on key lookup and testing after configuration changes. Only approve origins the operator trusts; this allowlist does not replace outbound-network controls or DNS protections.

## Tests

```powershell
uv run pytest -q
uv run pytest tests/test_auth.py -q
```

Pytest uses temporary databases, FakeGateway, and mocked services. It must not call real providers or the internet. In-progress engines are being added by other agents, so include full-suite results when handing off changes. A passing engine-specific test does not establish that every plugin loads or integrates.

## Explicit live provider check

The following command makes real provider requests when credentials exist. It is separate from pytest:

```powershell
uv run python scripts/live_check.py --preflight
uv run python scripts/live_check.py --output .local/live-check.json
```

The harness checks `smart`, `fast`, and `embed` separately for both NIM and OpenRouter, reports latency and non-secret key IDs, then runs a real agent quotation workflow (expected USD total 241.88). It creates a temporary database and starts no scheduler, Telegram worker, or other background engine. It does not print key secrets. Missing keys, missing provider routes, model errors, or failure to call the calculator cause a nonzero exit.

Configure an unavailable per-provider route through `providers.json`, or use a repeatable override such as `--model openrouter:embed=YOUR_AVAILABLE_EMBEDDING_MODEL_ID`. To test only one provider, use `--providers nim`. `--preflight` makes no network calls and checks configuration only; READY is not proof of live success. Default chat/embed model IDs are snapshots; check your actual provider catalogue before relying on them. The same shared key pool is used throughout, so counters identify which entries were exercised. This smoke check does not deliberately exhaust limits or prove every failover condition; deterministic gateway tests cover those paths.

At the time of Codex's first run, no provider keys were configured; it correctly exited 1. Live success has therefore not been established yet.

## Regenerate API documentation

```powershell
uv run python scripts/generate_api_docs.py
uv run python scripts/generate_api_docs.py --check
```

The generator builds routes without starting background workers, uses a no-network gateway, fails on plugin-load errors, and saves `docs/API.md` plus `docs/API.openapi.json` at the project root. Regenerate after engine/API changes. Production schemas may evolve while other agents add engines.

## Databases and optional engines

The current server uses SQLite in development and includes asyncpg for PostgreSQL hosting. Set `STEER_DATABASE_URL` to `postgresql+asyncpg://...`; the native startup helper also adapts ordinary hosting Postgres URLs. A live Postgres integration run and versioned migrations are still required before a public launch. `create_all` creates missing tables; it is not a schema migration system. Phone SQLite/offline sync is separate from server database setup.

Optional OCR, voice and PDF dependencies are imported lazily by their owners; check the engine's implementation before installing heavyweight libraries. Telegram is disabled when no bot token is configured. Use `STEER_TELEGRAM_BOT_TOKEN` (or the documented `TELEGRAM_BOT_TOKEN` fallback) only when ready to connect that channel.

Before exposing the backend to untrusted users, read [SECURITY-REVIEW.md](SECURITY-REVIEW.md). In particular, the current Python runner is not an OS security sandbox. Do not enable it for untrusted multi-tenant production until the identified isolation issues are resolved.
