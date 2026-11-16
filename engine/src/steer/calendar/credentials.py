"""Authenticated Fernet encryption for ExternalCalendarAccount OAuth tokens."""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from steer.email.credentials import resolve_secret_key

_SCOPE = "calendar_account"
_ENC_PREFIX = "enc:v1:"


class CalendarCredentialError(RuntimeError):
    """Raised when calendar tokens cannot be encrypted, decrypted, or verified."""

    def __init__(self, message: str, *, status_code: int = 503) -> None:
        super().__init__(message)
        self.status_code = status_code


def _cipher(secret_key: str | None = None) -> Fernet:
    raw = resolve_secret_key(secret_key).strip()
    if not raw:
        raise CalendarCredentialError(
            "Calendar credential storage requires a valid Fernet STEER_SECRET_KEY",
            status_code=503,
        )
    try:
        return Fernet(raw.encode("ascii"))
    except (ValueError, UnicodeError):
        raise CalendarCredentialError(
            "Calendar credential storage requires a valid Fernet STEER_SECRET_KEY",
            status_code=503,
        ) from None


def is_encrypted_token(value: str | None) -> bool:
    return isinstance(value, str) and value.startswith(_ENC_PREFIX)


def seal_calendar_token(
    value: str,
    *,
    user_id: str,
    account_id: str,
    field: str,
    secret_key: str | None = None,
) -> str:
    """Encrypt a calendar token with Fernet bound to user_id, account_id, and field name."""
    if not user_id or not account_id:
        raise CalendarCredentialError(
            "user_id and account_id are required to bind calendar credentials",
            status_code=400,
        )
    payload = {
        "scope": _SCOPE,
        "user_id": user_id,
        "account_id": account_id,
        "field": field,
        "value": value,
    }
    token = _cipher(secret_key).encrypt(
        json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    ).decode("ascii")
    return f"{_ENC_PREFIX}{token}"


def open_calendar_token(
    stored: str,
    *,
    user_id: str,
    account_id: str,
    field: str,
    secret_key: str | None = None,
) -> str:
    """Decrypt and verify a sealed calendar token against expected user_id, account_id, and field."""
    if not is_encrypted_token(stored):
        return stored
    raw_token = stored[len(_ENC_PREFIX) :]
    try:
        raw_bytes = _cipher(secret_key).decrypt(raw_token.encode("ascii"))
        payload = json.loads(raw_bytes.decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError
        expected = (_SCOPE, user_id, account_id, field)
        actual = (
            payload.get("scope"),
            payload.get("user_id"),
            payload.get("account_id"),
            payload.get("field"),
        )
        if actual != expected:
            raise ValueError
        val = payload.get("value")
        if not isinstance(val, str):
            raise ValueError
        return val
    except CalendarCredentialError:
        raise
    except (InvalidToken, ValueError, KeyError, TypeError, UnicodeError):
        raise CalendarCredentialError(
            "Stored calendar account credentials cannot be decrypted; check STEER_SECRET_KEY",
            status_code=503,
        ) from None


def has_plaintext_tokens(acct: Any) -> bool:
    acc_tok = getattr(acct, "access_token", None)
    ref_tok = getattr(acct, "refresh_token", None)
    return (bool(acc_tok) and not is_encrypted_token(acc_tok)) or (
        bool(ref_tok) and not is_encrypted_token(ref_tok)
    )


def migrate_and_open_tokens(
    acct: Any,
    *,
    secret_key: str | None = None,
) -> tuple[str, str | None, bool]:
    """Decrypt encrypted tokens and seal any legacy plaintext tokens in-place on the ORM object.

    Returns ``(plain_access_token, plain_refresh_token, mutated)``.
    """
    mutated = False
    raw_acc = getattr(acct, "access_token", "") or ""
    if is_encrypted_token(raw_acc):
        plain_acc = open_calendar_token(
            raw_acc,
            user_id=acct.user_id,
            account_id=acct.id,
            field="access_token",
            secret_key=secret_key,
        )
    else:
        plain_acc = raw_acc
        if plain_acc:
            acct.access_token = seal_calendar_token(
                plain_acc,
                user_id=acct.user_id,
                account_id=acct.id,
                field="access_token",
                secret_key=secret_key,
            )
            mutated = True

    raw_ref = getattr(acct, "refresh_token", None)
    if raw_ref is None or raw_ref == "":
        plain_ref: str | None = None
    elif is_encrypted_token(raw_ref):
        plain_ref = open_calendar_token(
            raw_ref,
            user_id=acct.user_id,
            account_id=acct.id,
            field="refresh_token",
            secret_key=secret_key,
        )
    else:
        plain_ref = raw_ref
        acct.refresh_token = seal_calendar_token(
            plain_ref,
            user_id=acct.user_id,
            account_id=acct.id,
            field="refresh_token",
            secret_key=secret_key,
        )
        mutated = True

    return plain_acc, plain_ref, mutated


def runtime_account_view(acct: Any, plain_access_token: str, plain_refresh_token: str | None) -> Any:
    """Return a non-ORM runtime view holding plaintext tokens for adapter HTTP calls without mutating DB state."""
    return SimpleNamespace(
        id=acct.id,
        user_id=acct.user_id,
        provider=acct.provider,
        account_email=acct.account_email,
        access_token=plain_access_token,
        refresh_token=plain_refresh_token,
        token_expires_at=acct.token_expires_at,
        calendar_id=acct.calendar_id,
        sync_token=acct.sync_token,
        watch_channel_id=acct.watch_channel_id,
        watch_expiration=acct.watch_expiration,
    )
