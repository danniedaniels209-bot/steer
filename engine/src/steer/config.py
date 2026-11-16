"""Engine settings, read from environment variables prefixed STEER_ and from a .env file."""

from __future__ import annotations

from functools import lru_cache

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# Load .env into os.environ so provider key variables (NIM_API_KEYS, OPENROUTER_API_KEYS, ...)
# are visible to the LLM provider loader, not only to Settings.
load_dotenv(override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="STEER_", env_file=".env", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./steer.db"
    providers_file: str = "providers.json"
    api_token: str = "dev-token"
    default_model: str = "smart"
    request_timeout_s: float = 60.0
    # Safety ceiling only: STEER stops by itself when the task is done, when it needs to ask, or when it loops.
    max_agent_steps: int = 40
    interactive_max_wait_s: float = 30.0
    background_max_wait_s: float = 600.0
    tool_timeout_s: float = 30.0
    upload_dir: str = "uploads"
    # Code runner: "trusted" = enabled for trusted users (dev, single-user); "off" = tool not registered.
    # The subprocess sandbox protects against mistakes, not hostile code. Use a container/WASM boundary for untrusted users.
    coderun_mode: str = "off"  # STEER_CODERUN_MODE=trusted only for a single trusted user; never on a shared server
    public_base_url: str = "http://localhost:8000"  # STEER_PUBLIC_BASE_URL, e.g. the Render URL for share links
    secret_key: str = ""  # STEER_SECRET_KEY: encryption key for stored provider keys (auth package)
    telegram_bot_token: str = ""  # STEER_TELEGRAM_BOT_TOKEN, or TELEGRAM_BOT_TOKEN env
    # Platform admin: comma-separated ACCOUNT IDs (STEER_ADMIN_USER_IDS). Only set here, never through the API.
    # IDs, not emails: sign-up does not prove email ownership, so an email list could be claimed by someone else first.
    # Find your ID after signing up: GET /v1/auth/me, or scripts/find_user_id.py --email you@example.com on the server.
    admin_user_ids: str = ""
    # Who may use the keys in this .env: "owner" (default: only STEER_ADMIN_USER_IDS; everyone else brings their own keys)
    # or "everyone" (private single-family server only). See steer/llm/keys_policy.py.
    shared_keys: str = "owner"
    # The shared development token (STEER_API_TOKEN + X-User-Id) can never act as admin unless this is set (tests only).
    admin_allow_dev_token: bool = False
    # App updates: the PUBLIC key (PEM) that verifies releases signed on the admin's own machine (STEER_UPDATES_PUBLIC_KEY,
    # or a file path in STEER_UPDATES_PUBLIC_KEY_FILE). The private key never touches the server.
    updates_public_key: str = ""
    updates_public_key_file: str = ""
    updates_dir: str = "./data/updates"


@lru_cache
def get_settings() -> Settings:
    return Settings()
