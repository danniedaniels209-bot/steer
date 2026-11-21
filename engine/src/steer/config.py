"""Engine settings, read from environment variables prefixed STEER_ and from a .env file."""

from __future__ import annotations

import logging
import os
import re
from collections.abc import Iterable, MutableMapping
from functools import lru_cache
from typing import Any

from dotenv import load_dotenv
from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

# Load .env into os.environ so provider key variables (NIM_API_KEYS, OPENROUTER_API_KEYS, ...)
# are visible to the LLM provider loader, not only to Settings.
load_dotenv(override=False)

KNOWN_ENV_KEYS: frozenset[str] = frozenset(
    {
        "TELEGRAM_BOT_TOKEN",
        "NIM_API_KEYS",
        "NIM_RPM",
        "OPENROUTER_API_KEYS",
        "OPENROUTER_RPM",
        "TAVILY_API_KEY",
        "TAVILY_API_KEYS",
        "SEARXNG_URL",
        "SEARCH_PROVIDERS",
        "GROQ_API_KEYS",
        "OPENAI_API_KEYS",
        "OPENALEX_API_KEY",
        "PEXELS_API_KEY",
        "UNSPLASH_ACCESS_KEY",
        "OPENROUTESERVICE_API_KEY",
        "PIPER_MODEL_PATH",
        "PORT",
        "HOST",
        "RENDER_EXTERNAL_HOSTNAME",
    }
)


def _candidate_names(name: str, aliases: Iterable[str] = ()) -> list[str]:
    out: list[str] = []
    for item in (name, *aliases):
        clean = (item or "").strip()
        if not clean:
            continue
        variants = [clean, clean.upper()]
        upper = clean.upper()
        if upper.startswith("STEER_"):
            variants.append(clean[6:])
            variants.append(upper[6:])
        else:
            variants.append(f"STEER_{clean}")
            variants.append(f"STEER_{upper}")
        for v in variants:
            if v and v not in out:
                out.append(v)
    return out


def clean_setting_raw(name: str, raw: Any, *, aliases: Iterable[str] = ()) -> tuple[Any, str | None]:
    """Clean copy-paste mistakes from a raw setting value.

    - Strips surrounding whitespace/newlines.
    - Treats values starting with '#' (placeholder notes) as unset (returns None).
    - Strips a leading '<NAME>=' prefix if the full line was pasted as the value.
    Returns (cleaned_value_or_None_if_unset, warning_reason_or_None).
    """
    if raw is None or not isinstance(raw, str) or raw == "":
        return raw, None

    reasons: list[str] = []
    s = raw.strip()
    if s != raw:
        reasons.append("stripped surrounding whitespace")
    if not s:
        return "", "whitespace-only value cleared"
    if s.startswith("#"):
        return None, "placeholder comment treated as unset"

    for cand in _candidate_names(name, aliases):
        m = re.match(rf"^{re.escape(cand)}\s*=\s*(.*)$", s, flags=re.IGNORECASE | re.DOTALL)
        if m:
            s = m.group(1).strip()
            reasons.append("stripped pasted variable name prefix")
            break

    if len(s) >= 2 and s[0] == s[-1] and s[0] in ('"', "'") and reasons:
        s = s[1:-1].strip()

    if s.startswith("#"):
        return None, "placeholder comment treated as unset"

    return s, (", ".join(reasons) if reasons else None)


def _warn_setting_once(name: str, reason: str) -> None:
    logger.warning("Sanitized configuration setting %s (%s)", name, reason)


def clean_env_value(
    name: str,
    raw: str | None = None,
    *,
    default: str = "",
    aliases: Iterable[str] = (),
    warn: bool = True,
    environ: MutableMapping[str, str] | None = None,
) -> str:
    """Clean one environment/setting value, optionally updating os.environ in-place so it warns only once."""
    env = os.environ if environ is None else environ
    source_is_env = raw is None or env.get(name) == raw
    val = env.get(name) if raw is None else raw
    if val is None or val == "":
        return default

    cleaned, reason = clean_setting_raw(name, val, aliases=aliases)
    if reason:
        if warn:
            _warn_setting_once(name, reason)
        if source_is_env and name in env:
            if cleaned is None:
                env.pop(name, None)
            else:
                env[name] = cleaned

    if cleaned is None or cleaned == "":
        return default
    return str(cleaned)


def _should_inspect_env_key(key: str, raw: str) -> bool:
    upper = key.upper()
    if upper.startswith("STEER_") or upper in KNOWN_ENV_KEYS:
        return True
    stripped = raw.strip()
    return bool(re.match(rf"^{re.escape(key)}\s*=", stripped, flags=re.IGNORECASE))


def sanitize_environ(environ: MutableMapping[str, str] | None = None, *, warn: bool = True) -> list[str]:
    """Sanitize STEER and provider environment variables in-place. Returns names of sanitized settings."""
    env = os.environ if environ is None else environ
    touched: list[str] = []
    for key in list(env.keys()):
        raw = env.get(key)
        if not isinstance(raw, str) or raw == "":
            continue
        if not _should_inspect_env_key(key, raw):
            continue
        cleaned, reason = clean_setting_raw(key, raw)
        if reason:
            touched.append(key)
            if warn:
                _warn_setting_once(key, reason)
            if cleaned is None:
                env.pop(key, None)
            else:
                env[key] = cleaned
    return touched


class SteerBaseSettings(BaseSettings):
    """BaseSettings subclass that cleans copy-paste mistakes from os.environ, .env, and init kwargs."""

    def __init__(self, **values: Any) -> None:
        sanitize_environ()
        super().__init__(**values)

    @model_validator(mode="before")
    @classmethod
    def _clean_pasted_values(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        prefix = str(cls.model_config.get("env_prefix") or "STEER_")
        out = dict(data)
        for field_name, raw_val in list(out.items()):
            setting_name = f"{prefix}{field_name}".upper() if not field_name.upper().startswith(prefix.upper()) else field_name.upper()
            aliases = (field_name, field_name.upper(), setting_name)
            if isinstance(raw_val, SecretStr):
                secret_raw = raw_val.get_secret_value()
                cleaned, reason = clean_setting_raw(setting_name, secret_raw, aliases=aliases)
                if reason:
                    _warn_setting_once(setting_name, reason)
                if cleaned is None:
                    out.pop(field_name, None)
                elif reason:
                    out[field_name] = SecretStr(cleaned)
            elif isinstance(raw_val, str):
                cleaned, reason = clean_setting_raw(setting_name, raw_val, aliases=aliases)
                if reason:
                    _warn_setting_once(setting_name, reason)
                if cleaned is None:
                    out.pop(field_name, None)
                elif reason:
                    out[field_name] = cleaned
        return out


class Settings(SteerBaseSettings):
    model_config = SettingsConfigDict(env_prefix="STEER_", env_file=".env", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./steer.db"
    providers_file: str = "providers.json"
    api_token: str = "dev-token"
    # Web addresses allowed to call this engine from a browser (comma-separated, e.g. http://localhost:8082).
    # Empty = no browser access; the phone app is not a browser and does not need this.
    cors_origins: str = ""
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

    @model_validator(mode="after")
    def _fallback_telegram_token(self) -> "Settings":
        if not self.telegram_bot_token and os.environ.get("TELEGRAM_BOT_TOKEN"):
            self.telegram_bot_token = clean_env_value("TELEGRAM_BOT_TOKEN")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
