# Keys, accounts and live testing (before the screens)

Goal: connect every real service, prove each one works end to end with real calls, and fix what breaks, before any screen is built.
**Keys in `.env` are the owner's only.** Every other user adds their own keys in the app (guides: `GET /v1/ai/key-guides`); without a key they get a clear message, never the owner's credits.
Put secrets only in `steer/engine/.env` (never in chat, code or screenshots). Template: `steer/engine/.env.example`.

## Phase 1: the core (needed for anything to work)

| # | What | Where to get it | Cost | Setting |
|---|---|---|---|---|
| 1 | Server secrets | Claude generates them on your PC (no account) | free | `STEER_SECRET_KEY`, `STEER_JWT_SECRET` |
| 2 | NVIDIA API key (AI chat + FLUX images) | build.nvidia.com, sign in, "Get API Key" | free credits | `NIM_API_KEYS` |
| 3 | OpenRouter key (backup AI, Recraft images, natural voice) | openrouter.ai/keys | free models available | `OPENROUTER_API_KEYS` |

Test: `uv run python scripts/live_check.py` (chat on both providers + one real agent run with tools), then a FLUX test image, then a quiz from notes, a PDF with an illustration, and a lesson plan.

## Phase 2: free extras

| # | What | Where | Cost | Setting |
|---|---|---|---|---|
| 4 | Groq key (voice: speech to text) | console.groq.com/keys | free plan | `GROQ_API_KEYS` |
| 5 | Tavily keys (better web search; yours rotate) | app.tavily.com | free 1,000/month each | `TAVILY_API_KEYS` (comma-separated) |
| 6 | Telegram bot (notifications, approvals, owner escalation) | Telegram: message @BotFather, `/newbot` | free | `TELEGRAM_BOT_TOKEN` |

Tests: voice chat with a recorded clip; a web search using your Tavily key; link Telegram with the one-time code and approve something from Telegram.

## Phase 3: going live

| # | What | Where | Cost | Setting |
|---|---|---|---|---|
| 7 | Postgres database | supabase.com (free project) | free tier | `STEER_DATABASE_URL` |
| 8 | Cloudflare R2 file storage | dash.cloudflare.com, R2 (see docs/FILE-STORAGE.md) | free tier | `STEER_STORAGE_BACKEND=r2`, `STEER_R2_*` |
| 9 | Render server | render.com (render.yaml is ready) | free | set all of the above in Render |
| 10 | Wake-up timer | cron-job.org (see docs/STAY-AWAKE.md) | free | none |
| 11 | Your admin account | sign up, then `scripts/find_user_id.py` | free | `STEER_ADMIN_USER_IDS` |

## Phase 4: email and business messaging (when needed)

| # | What | Where | Cost | Setting / doc |
|---|---|---|---|---|
| 12 | Email for password reset (operator) | e.g. a Gmail address with an App Password, or Brevo/Resend free tier | free tier | `STEER_AUTH_SMTP_*`, `STEER_AUTH_RECOVERY_BASE_URL` (docs/ACCOUNT-RECOVERY.md) |
| 13 | Your own email for sending messages | entered per user in the app (SMTP) | free | docs/OUTBOUND-MESSAGES.md |
| 14 | Incoming email to STEER | Cloudflare Email Routing + the worker in integrations/inbound-email | free | `STEER_INBOUND_DOMAIN`, `STEER_INBOUND_RELAY_SECRET` (docs/INBOUND-EMAIL.md) |
| 15 | WhatsApp Business (customer care) | Meta for Developers, WhatsApp Cloud API | paid per message | docs/SUPPORT-CHANNELS.md |
| 16 | App signing keys for updates | `npx expo-updates codesigning:generate` (docs/ADMIN-AND-UPDATES.md) | free | `STEER_UPDATES_PUBLIC_KEY` |

Optional, any time: Pexels/Unsplash keys (more photos), OpenRouteService key (routes), `CROSSREF_MAILTO` (polite DOI lookups).

## How we test each one

For every service: (1) add the key, (2) run its check, (3) do one real action through the API exactly as a button would, (4) confirm the result where it lands (file, message, image, Telegram), (5) note cost/limits. Results go in docs/LIVE-TEST-RESULTS.md with date, pass/fail and any fix made. Nothing goes to real customers during testing.

## Live results so far (2026-11-16)

| What | Result |
|---|---|
| FLUX.1-dev (NVIDIA) through STEER | OK, 1344x768 landscape saved to Documents. NVIDIA now rejects a `seed` field, so STEER no longer sends one. FLUX.1-schnell's safety filter wrongly blocked a plain leaf: not recommended. |
| Recraft V4.1 Flash (OpenRouter, free until 28 Nov 2026) through STEER | OK, about 2 s, honours portrait/landscape; WebP saved as PNG. Used automatically when FLUX can't be (no key, service down). Hidden after the date unless the person adds their own paid OpenRouter key. |
| Fish Audio S2.1 Pro natural voice (OpenRouter) through STEER | OK, MP3 in about 4 s (the service offers MP3 only). Off by default; each person turns it on (`natural_voice` in /v1/ai/preferences). |
| Model routes | `providers.json`: NIM Llama first, then OpenRouter `nvidia/nemotron-3.5-super-vl:free` and `openrouter/free` (both confirmed to exist). |
