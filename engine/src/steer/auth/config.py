"""Authentication configuration, kept separate from shared application settings."""
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import SettingsConfigDict

from steer.config import SteerBaseSettings


class AuthSettings(SteerBaseSettings):
    model_config = SettingsConfigDict(env_prefix="STEER_", env_file=".env", extra="ignore")

    auth_mode: Literal["dev", "prod"] = "dev"
    jwt_secret: str = ""
    jwt_issuer: str = "steer"
    jwt_audience: str = "steer-api"
    access_token_minutes: int = Field(default=15, ge=1, le=60)
    refresh_token_days: int = Field(default=30, ge=1, le=90)
    login_attempts: int = Field(default=5, ge=1, le=100)
    login_window_seconds: int = Field(default=60, ge=1)
    provider_base_url_allowlist: str = ""  # Comma-separated origins; custom BYOK endpoints in prod.
    # Separate operator identity for account recovery; never a user's SMTP account.
    auth_smtp_host: str = ""
    auth_smtp_port: int = 465
    auth_smtp_tls_mode: Literal["ssl", "starttls"] = "ssl"
    auth_smtp_username: str = ""
    auth_smtp_password: SecretStr = SecretStr("")
    auth_smtp_from: str = ""
    auth_recovery_base_url: str = ""
