from __future__ import annotations

import asyncio
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from steer.db import new_id, utcnow

from .models import AccountSecurity, ApiKey, Credential, RefreshToken, User


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def aware(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def unauthorized() -> HTTPException:
    return HTTPException(401, "invalid credentials or token", headers={"WWW-Authenticate": "Bearer"})


def get_engine(app):
    engine = app.engines.get("auth")
    if engine is None:
        # Fail closed if the auth plugin is missing or invalid; never fall back to dev here.
        raise HTTPException(503, "authentication is unavailable")
    return engine


def user_dict(user: User) -> dict:
    return {name: getattr(user, name) for name in ("id", "email", "display_name", "locale", "timezone", "created_at")}


async def register(session, engine, *, email, password, display_name="", locale="en", timezone="UTC"):
    password_digest = await asyncio.to_thread(engine.hasher.hash, password)
    user = User(id=new_id(), email=email, display_name=display_name, locale=locale, timezone=timezone)
    session.add(user)
    try:
        # Explicit flush respects the user FK on PostgreSQL without ORM relationships.
        await session.flush()
        session.add(Credential(user_id=user.id, password_hash=password_digest))
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "an account with this email already exists") from None
    return user


async def login(session, engine, email, password, ip):
    if not engine.limiter.allow(email, ip):
        raise HTTPException(429, "too many login attempts", headers={"Retry-After": str(engine.settings.login_window_seconds)})
    row = (await session.execute(select(User, Credential).join(Credential, Credential.user_id == User.id).where(User.email == email))).first()
    digest = row[1].password_hash if row else engine.dummy_hash
    try:
        verified = await asyncio.to_thread(engine.hasher.verify, digest, password)
    except (VerificationError, InvalidHashError):
        verified = False
    if not row or not verified:
        raise unauthorized()
    user, credential = row
    await ensure_not_suspended(session, user.id)  # [admin hook]
    if engine.hasher.check_needs_rehash(digest):
        credential.password_hash = await asyncio.to_thread(engine.hasher.hash, password)
    return user


async def issue_tokens(session, engine, user, *, family_id=None):
    now = utcnow()
    family_id = family_id or new_id()
    access = jwt.encode({
        "sub": user.id, "iss": engine.settings.jwt_issuer, "aud": engine.settings.jwt_audience,
        "iat": now, "nbf": now, "exp": now + timedelta(minutes=engine.settings.access_token_minutes),
        "jti": new_id(), "token_type": "access", "sid": family_id,  # [admin hook] sign-in session, so signing a phone out works at once
    }, engine.secret, algorithm="HS256")
    refresh = secrets.token_urlsafe(48)
    session.add(RefreshToken(
        user_id=user.id, family_id=family_id, token_hash=token_hash(refresh),
        expires_at=now + timedelta(days=engine.settings.refresh_token_days),
    ))
    await session.commit()
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "expires_in": engine.settings.access_token_minutes * 60}


async def refresh(session, engine, token):
    record = await session.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash(token)))
    now = utcnow()
    if record is None:
        raise unauthorized()
    if record.revoked_at is not None:
        # Replay of a rotated token revokes its family, including its replacement.
        await session.execute(update(RefreshToken).where(RefreshToken.family_id == record.family_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now))
        await session.commit()
        raise unauthorized()
    if aware(record.expires_at) <= now:
        raise unauthorized()
    consumed = await session.execute(update(RefreshToken).where(
        RefreshToken.id == record.id, RefreshToken.revoked_at.is_(None), RefreshToken.expires_at > now,
    ).values(revoked_at=now).execution_options(synchronize_session=False))
    if consumed.rowcount != 1:
        await session.rollback()
        raise unauthorized()
    user = await session.get(User, record.user_id)
    if user is None:
        await session.rollback()
        raise unauthorized()
    await ensure_not_suspended(session, user.id)  # [admin hook]
    return await issue_tokens(session, engine, user, family_id=record.family_id)


async def logout(session, token):
    record = await session.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash(token)))
    if record:
        await session.execute(update(RefreshToken).where(RefreshToken.family_id == record.family_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=utcnow()))
        await session.commit()


async def authenticate(session, engine, token):
    if token.startswith("steer_device_"):
        key = await session.scalar(select(ApiKey).where(ApiKey.key_hash == token_hash(token), ApiKey.revoked_at.is_(None)))
        if key is None or (key.expires_at and aware(key.expires_at) <= utcnow()):
            raise unauthorized()
        subject = key.user_id
    else:
        try:
            payload = jwt.decode(token, engine.secret, algorithms=["HS256"],
                issuer=engine.settings.jwt_issuer, audience=engine.settings.jwt_audience,
                options={"require": ["sub", "iss", "aud", "iat", "nbf", "exp", "jti", "token_type"]})
        except jwt.PyJWTError:
            raise unauthorized() from None
        if payload.get("token_type") != "access" or not isinstance(payload.get("sub"), str) or not payload["sub"]:
            raise unauthorized()
        subject = payload["sub"]
        sid = payload.get("sid")
        if sid and not await _session_alive(session, sid):  # [admin hook] signed out / device signed out by admin
            raise unauthorized()
        if not sid:
            state = await session.get(AccountSecurity, subject)
            if state and state.legacy_sessions_revoked:
                raise unauthorized()
    if await session.get(User, subject) is None:
        raise unauthorized()
    await ensure_not_suspended(session, subject)  # [admin hook]
    return subject


async def _session_alive(session, family_id) -> bool:
    now = utcnow()
    return await session.scalar(select(RefreshToken.id).where(
        RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None), RefreshToken.expires_at > now).limit(1)) is not None


async def ensure_not_suspended(session, user_id) -> None:
    """[admin hook] Accounts suspended by the platform admin are blocked everywhere."""
    try:
        from steer.admin.service import is_suspended
    except ImportError:
        return
    if await is_suspended(session, user_id):
        raise HTTPException(403, "this account is suspended")


async def create_api_key(session, user_id, name, expires_in_days):
    token = "steer_device_" + secrets.token_urlsafe(40)
    key = ApiKey(id=new_id(), user_id=user_id, name=name, key_hash=token_hash(token), prefix=token[:20],
        expires_at=utcnow() + timedelta(days=expires_in_days) if expires_in_days else None)
    session.add(key)
    await session.commit()
    return key, token
