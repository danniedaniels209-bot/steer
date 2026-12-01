"""Encrypted user-owned provider credentials. Plaintext exists only when calling the gateway."""
from __future__ import annotations

import ipaddress
import json
import logging
from urllib.parse import urlsplit

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from sqlalchemy import select

from steer.db import new_id, utcnow
from steer.llm import KNOWN_PROVIDERS, UserKey

from .models import ProviderKey, User
from .service import aware

log = logging.getLogger(__name__)


def normalize_url(value: str) -> tuple[str, str]:
    """Return the normalized URL and origin, rejecting embedded credentials and URL options."""
    try:
        parsed = urlsplit(value)
        port = parsed.port
        host = parsed.hostname or ""
        if (parsed.scheme not in {"http", "https"} or not host or parsed.username is not None
                or parsed.password is not None or parsed.query or parsed.fragment
                or any(ch.isspace() or ord(ch) < 32 for ch in value) or "\\" in value or "%" in host):
            raise ValueError
        host = host.encode("idna").decode("ascii").lower().rstrip(".")
        bracketed = f"[{host}]" if ":" in host else host
        default_port = 443 if parsed.scheme == "https" else 80
        origin = f"{parsed.scheme}://{bracketed}" + (f":{port}" if port and port != default_port else "")
        return origin + parsed.path.rstrip("/"), origin
    except (ValueError, UnicodeError):
        raise HTTPException(422, "base_url must be an HTTP(S) URL without credentials, query, or fragment") from None


def private_literal_or_name(host: str) -> bool:
    try:
        return not ipaddress.ip_address(host).is_global
    except ValueError:
        return ("." not in host or host == "localhost" or host.endswith((".localhost", ".local", ".internal"))
                or all(ch in "0123456789." for ch in host))


def resolves_publicly(host: str) -> bool:
    """True when the name resolves, and only to public addresses (checked when a custom key is saved)."""
    import socket

    from steer.search.safe_net import is_private_ip

    try:
        ips = {str(i[4][0]) for i in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    except OSError:
        return False
    return bool(ips) and not any(is_private_ip(ip) for ip in ips)


def validate_endpoint(provider: str, base_url: str | None, settings) -> str | None:
    known = KNOWN_PROVIDERS.get(provider, {}).get("base_url")
    value = base_url or known
    if not value:
        raise HTTPException(422, "custom providers require base_url")
    normalized, origin = normalize_url(value)
    if settings.auth_mode == "dev":
        return normalized if base_url is not None else None
    parsed = urlsplit(normalized)
    if parsed.scheme != "https" or private_literal_or_name(parsed.hostname or ""):
        raise HTTPException(422, "production provider endpoints require HTTPS and a public host; local Ollama is development-only")
    if known and normalized == normalize_url(known)[0]:
        return normalized if base_url is not None else None
    allowed = set()
    if resolves_publicly(parsed.hostname or ""):
        # Any public HTTPS provider is fine. On a hosted server every AI request also goes through the
        # private-address guard at connect time (llm/gateway.py), so a name that later points inside is refused too.
        return normalized
    for entry in settings.provider_base_url_allowlist.split(","):
        if entry.strip():
            try:
                normalized_entry, entry_origin = normalize_url(entry.strip())
            except HTTPException:
                raise HTTPException(503, "provider endpoint allowlist is misconfigured") from None
            if normalized_entry != entry_origin:
                raise HTTPException(503, "provider endpoint allowlist must contain origins only")
            allowed.add(entry_origin)
    if origin not in allowed:
        raise HTTPException(422, "that address is not a reachable public HTTPS server; check the base URL")
    return normalized


def public_key(record: ProviderKey) -> dict:
    return {"id": record.id, "provider": record.provider, "label": record.label, "last4": record.last4,
            "created_at": aware(record.created_at), "enabled": record.enabled and record.revoked_at is None,
            "base_url": record.base_url, "rpm": record.rpm, "models": record.models, "priority": record.priority,
            "revoked_at": aware(record.revoked_at) if record.revoked_at else None}


class ProviderKeyStore:
    def __init__(self, secret_key: str, settings):
        self.settings = settings
        self._cipher = None
        if secret_key:
            try:
                self._cipher = Fernet(secret_key.encode("ascii"))
            except (ValueError, UnicodeError):
                log.error("Provider key storage disabled: STEER_SECRET_KEY is not a valid Fernet key")

    def cipher(self) -> Fernet:
        if self._cipher is None:
            raise HTTPException(503, "provider key storage requires a valid Fernet STEER_SECRET_KEY")
        return self._cipher

    def decrypt(self, record: ProviderKey) -> UserKey:
        try:
            payload = json.loads(self.cipher().decrypt(record.secret_ciphertext.encode("ascii")))
            if (payload["id"], payload["user_id"], payload["provider"]) != (record.id, record.user_id, record.provider):
                raise ValueError
            return UserKey(provider=record.provider, secret=payload["secret"], base_url=record.base_url,
                           rpm=record.rpm, models=dict(record.models), label=record.label, enabled=record.enabled,
                           priority=record.priority, id=record.id)
        except (InvalidToken, ValueError, KeyError, TypeError, UnicodeError):
            raise HTTPException(503, "stored provider key cannot be decrypted; check STEER_SECRET_KEY") from None

    async def add(self, session, user_id, body):
        cipher = self.cipher()
        if await session.get(User, user_id) is None:
            raise HTTPException(404, "account not registered")
        base_url = validate_endpoint(body.provider, body.base_url, self.settings)
        secret = body.secret.get_secret_value()
        key_id = new_id()
        encrypted = cipher.encrypt(json.dumps({"id": key_id, "user_id": user_id, "provider": body.provider,
                                              "secret": secret}).encode()).decode("ascii")
        record = ProviderKey(id=key_id, user_id=user_id, provider=body.provider, label=body.label,
                             secret_ciphertext=encrypted, last4=secret[-4:], base_url=base_url,
                             rpm=body.rpm, models=dict(body.models), enabled=body.enabled, priority=body.priority)
        session.add(record)
        await session.commit()
        return record

    async def get(self, session, user_id, key_id):
        record = await session.scalar(select(ProviderKey).where(ProviderKey.id == key_id, ProviderKey.user_id == user_id))
        if record is None:
            raise HTTPException(404, "provider key not found")
        return record

    async def revoke(self, session, user_id, key_id):
        record = await self.get(session, user_id, key_id)
        if record.revoked_at is None:
            record.enabled = False
            record.revoked_at = utcnow()
            record.secret_ciphertext = ""  # Retain metadata only after revocation.
            await session.commit()

    async def update(self, session, user_id, key_id, body):
        record = await self.get(session, user_id, key_id)
        if record.revoked_at is not None:
            raise HTTPException(409, "revoked provider keys cannot be changed")
        for name, value in body.model_dump(exclude_unset=True).items():
            setattr(record, name, value)
        await session.commit()
        return record

    async def load(self, session_factory, user_id):
        async with session_factory() as session:
            records = (await session.scalars(select(ProviderKey).where(
                ProviderKey.user_id == user_id, ProviderKey.enabled.is_(True), ProviderKey.revoked_at.is_(None),
            ).order_by(ProviderKey.priority, ProviderKey.created_at, ProviderKey.id))).all()
            keys = []
            for record in records:
                # Recheck after config changes (e.g. dev -> prod, removal from the origin allowlist).
                validate_endpoint(record.provider, record.base_url, self.settings)
                keys.append(self.decrypt(record))
            return keys


def invalidate(app, user_id):
    cache = getattr(app.gateway, "user_keys", None)
    if cache is not None:
        cache.invalidate(user_id)
