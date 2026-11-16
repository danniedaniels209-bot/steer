"""Authenticated Fernet encryption for EmailAccount secrets bound to user_id + account_id."""

from __future__ import annotations

import json
import os
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from steer.config import get_settings

SECRET_FIELDS = ("password", "access_token", "refresh_token", "client_secret")
_SCOPE = "email_account"
_ENC_KEY = "secrets_enc"


class EmailCredentialError(RuntimeError):
    """Raised when email credentials cannot be encrypted, decrypted, or verified."""

    def __init__(self, message: str, *, status_code: int = 503) -> None:
        super().__init__(message)
        self.status_code = status_code


def resolve_secret_key(secret_key: str | None = None) -> str:
    if secret_key is not None:
        return secret_key
    env_val = os.environ.get("STEER_SECRET_KEY")
    if env_val is not None:
        return env_val
    return get_settings().secret_key


def _cipher(secret_key: str | None = None) -> Fernet:
    raw = resolve_secret_key(secret_key).strip()
    if not raw:
        raise EmailCredentialError("Email credential storage requires a valid Fernet STEER_SECRET_KEY", status_code=503)
    try:
        return Fernet(raw.encode("ascii"))
    except (ValueError, UnicodeError):
        raise EmailCredentialError("Email credential storage requires a valid Fernet STEER_SECRET_KEY", status_code=503) from None


def parse_config_json(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
        return dict(parsed) if isinstance(parsed, dict) else {}
    except (json.JSONDecodeError, TypeError, ValueError):
        return {}


def extract_legacy_plaintext_secrets(cfg: dict[str, Any]) -> tuple[dict[str, str], dict[str, Any], bool]:
    """Separate any legacy plaintext secrets from non-secret account configuration."""
    legacy: dict[str, str] = {}
    clean: dict[str, Any] = {}
    had_plaintext = False
    for key, val in cfg.items():
        if key in SECRET_FIELDS:
            had_plaintext = True
            if isinstance(val, str) and val != "":
                legacy[key] = val
            elif val is not None and not isinstance(val, bool) and str(val) != "":
                legacy[key] = str(val)
        else:
            clean[key] = val
    return legacy, clean, had_plaintext


def has_plaintext_secrets(raw: str | None) -> bool:
    if not raw:
        return False
    cfg = parse_config_json(raw)
    return any(k in cfg for k in SECRET_FIELDS)


def has_credentials(raw: str | None) -> bool:
    cfg = parse_config_json(raw)
    if isinstance(cfg.get(_ENC_KEY), str) and cfg.get(_ENC_KEY):
        return True
    return any(bool(cfg.get(k)) for k in SECRET_FIELDS)


def seal_account_secrets(
    secrets: dict[str, str],
    *,
    user_id: str,
    account_id: str,
    secret_key: str | None = None,
) -> str:
    """Encrypt secrets dict with Fernet, cryptographically bound to user_id and account_id."""
    if not user_id or not account_id:
        raise EmailCredentialError("user_id and account_id are required to bind email credentials", status_code=400)
    clean_secrets = {k: str(v) for k, v in secrets.items() if k in SECRET_FIELDS and v is not None and v != ""}
    payload = {
        "scope": _SCOPE,
        "user_id": user_id,
        "account_id": account_id,
        "secrets": clean_secrets,
    }
    return _cipher(secret_key).encrypt(json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).decode("ascii")


def open_account_secrets(
    token: str,
    *,
    user_id: str,
    account_id: str,
    secret_key: str | None = None,
) -> dict[str, str]:
    """Decrypt and verify Fernet secret payload against expected user_id and account_id."""
    try:
        raw_bytes = _cipher(secret_key).decrypt(token.encode("ascii"))
        payload = json.loads(raw_bytes.decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError
        if (payload.get("scope"), payload.get("user_id"), payload.get("account_id")) != (_SCOPE, user_id, account_id):
            raise ValueError
        raw_secrets = payload.get("secrets")
        if not isinstance(raw_secrets, dict):
            raise ValueError
        return {k: str(v) for k, v in raw_secrets.items() if k in SECRET_FIELDS and isinstance(v, str)}
    except EmailCredentialError:
        raise
    except (InvalidToken, ValueError, KeyError, TypeError, UnicodeError):
        raise EmailCredentialError(
            "Stored email account credentials cannot be decrypted; check STEER_SECRET_KEY",
            status_code=503,
        ) from None


def read_and_migrate_config(
    raw_config: str | None,
    *,
    user_id: str,
    account_id: str,
    secret_key: str | None = None,
) -> tuple[dict[str, str], str | None, bool]:
    """Decrypt secrets and migrate any legacy plaintext secret keys into Fernet ciphertext.

    Returns ``(secrets_dict, updated_config_json, mutated)``.
    """
    cfg = parse_config_json(raw_config)
    legacy_secrets, clean_cfg, had_plaintext = extract_legacy_plaintext_secrets(cfg)
    enc_token = clean_cfg.get(_ENC_KEY)

    decrypted: dict[str, str] = {}
    if isinstance(enc_token, str) and enc_token:
        decrypted = open_account_secrets(enc_token, user_id=user_id, account_id=account_id, secret_key=secret_key)

    if had_plaintext:
        merged = {**legacy_secrets, **decrypted}
        if merged:
            clean_cfg[_ENC_KEY] = seal_account_secrets(
                merged,
                user_id=user_id,
                account_id=account_id,
                secret_key=secret_key,
            )
        else:
            clean_cfg.pop(_ENC_KEY, None)
        new_raw = json.dumps(clean_cfg) if clean_cfg else None
        return merged, new_raw, True

    return decrypted, raw_config, False


def build_config_json(
    non_secret_cfg: dict[str, Any],
    secrets: dict[str, str],
    *,
    user_id: str,
    account_id: str,
    secret_key: str | None = None,
    preserve_existing_enc: str | None = None,
) -> str | None:
    """Serialize clean non-secret config plus Fernet-encrypted secrets (never plaintext)."""
    clean = {k: v for k, v in non_secret_cfg.items() if k not in SECRET_FIELDS and k != _ENC_KEY}
    clean_secrets = {k: str(v) for k, v in secrets.items() if k in SECRET_FIELDS and v is not None and v != ""}
    if clean_secrets:
        clean[_ENC_KEY] = seal_account_secrets(
            clean_secrets,
            user_id=user_id,
            account_id=account_id,
            secret_key=secret_key,
        )
    elif preserve_existing_enc:
        clean[_ENC_KEY] = preserve_existing_enc
    return json.dumps(clean) if clean else None
