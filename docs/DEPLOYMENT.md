# Native Python deployment

STEER runs directly with Python and uv. The configuration includes a Render preview and GitHub Actions tests. No service, account, deployment, or purchase has been created. The mobile client is separate.

## Run locally

Follow [SETUP.md](SETUP.md) to install dependencies and configure `.env`. From `engine/`:

```powershell
uv sync --locked
uv run python scripts/start_server.py
```

The server binds to `127.0.0.1:8000` by default. `HOST` and `PORT` override its address. Check the server from another terminal with `uv run python scripts/health_check.py`; this fails if any installed engine failed to load. Development can use SQLite; hosted environments should use durable Postgres. Production sign-in requires `STEER_AUTH_MODE=prod` and a persistent `STEER_JWT_SECRET` containing at least 32 bytes. Set `STEER_CODERUN_MODE=off` when serving untrusted users.

Generate the JWT signing secret and a separate Fernet encryption key locally:

```powershell
uv run python -c "import secrets; print(secrets.token_urlsafe(48))"
uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Store the outputs as `STEER_JWT_SECRET` and `STEER_SECRET_KEY` respectively. Keep them server-side. Back up the Fernet key separately from the database; replacing or losing it makes existing provider keys unreadable. Shared model keys can be supplied through `NIM_API_KEYS` and `OPENROUTER_API_KEYS`, or users can add their own through the API.

## Render preview

`render.yaml` describes one free native Python web service, with automatic deployments disabled. Its root directory is `engine`, and both build/start commands select Python 3.11 through uv. `UV_VERSION` pins uv to 0.12.2. The `uv.lock` file must be included in the repository for a reproducible install. This uses [Render's native Python runtime](https://render.com/docs/deploy-fastapi) and [uv version configuration](https://render.com/docs/python-version). Creating a Blueprint is a separate deployment step.

Supply these environment variables through Render's secret settings:

| Variable | Value |
| --- | --- |
| `STEER_DATABASE_URL` | External durable Postgres URL, preferably a direct or session-pool connection compatible with asyncpg. |
| `STEER_SECRET_KEY` | A persistent Fernet key generated as above. |
| `STEER_PUBLIC_BASE_URL` | Actual public HTTPS URL, such as `https://YOUR-SERVICE.onrender.com`. |
| `NIM_API_KEYS`, `OPENROUTER_API_KEYS` | Optional shared keys; leave empty when using only users' own keys. |

Render generates the JWT signing secret once. Preserve it across deployments. The startup script listens on Render's `PORT` and `HOST=0.0.0.0`, converts `postgres://` and `postgresql://` to `postgresql+asyncpg://`, and translates the common `sslmode` query option to asyncpg's `ssl` option. Other provider-specific URL options may need adjustment. Use the database provider's TLS configuration, percent-encode special characters in credentials, and avoid logging database URLs.

Render checks `/v1/health` by HTTP status; also inspect its `engine_errors` and `config` payloads (`database`, `storage`, `storage_status`, `telegram`, `updates_signing_key`, `admins_configured` — boolean/status indicators only, never secret values) or run `scripts/health_check.py` on the host. When `STEER_STORAGE_BACKEND` is `s3` or `r2`, startup runs a small `put`/`get`/`delete` self-check under `healthcheck/` and reports `storage_status: "ok" | "failed"` without stopping the server. The current app creates missing tables with `create_all`; it does not migrate existing schemas. Versioned migrations and a real Postgres integration run remain required before a production launch.

**Free Render is a preview option.** It sleeps after 15 minutes of idle (no inbound traffic), so background schedules cannot reliably execute overnight. When the instance is asleep, the first request after sleep takes ~50 seconds while Render cold-starts the container, and the STEER app shows **"Waking the server"** until the engine responds. Its local filesystem is ephemeral, and free instances cannot attach persistent disks. External Postgres preserves database rows, and external object storage (`STEER_STORAGE_BACKEND=s3` for Supabase Storage or `r2` for Cloudflare R2) preserves uploaded and generated files across restarts. Free Render Postgres expires after 30 days, so the Blueprint deliberately does not create that database. These limits are documented in [Render's free-service guide](https://render.com/docs/free).

One worker avoids duplicate in-process scheduler runs. Multi-instance operation needs distributed job claiming and rate limits. The startup command disables proxy-header interpretation; configure trusted proxy handling deliberately before relying on client IPs. Local OCR/voice dependencies are optional and must be installed separately if needed. A public release also needs the unresolved items in [SECURITY-REVIEW.md](SECURITY-REVIEW.md).

## GitHub Actions

`.github/workflows/ci.yml` installs Python 3.11 and pinned uv, syncs the committed lockfile, and runs the full offline pytest suite on push, pull requests, or a manual trigger. It has read-only repository permission and receives no provider credentials. The workflow follows the [uv Actions integration](https://docs.astral.sh/uv/guides/integration/github/). It does not deploy anything. Model/provider checks that incur network calls remain an explicit local operation through `scripts/live_check.py`.
