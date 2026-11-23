import re
from urllib.parse import quote

from fastapi import HTTPException
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError

from steer.auth.models import User
from steer.documents.models import DocumentRecord
from steer.db import new_id

from .models import BOT_ID, Block, Connection, PeopleProfile

RESERVED = {"steer", "admin", "administrator", "system", "support", "moderator", "root", "help", "api", "security", "official"}


def handle(value):
    clean = value.strip().removeprefix("@").lower()
    if not re.fullmatch(r"[a-z0-9_.]{3,30}", clean):
        raise HTTPException(422, "handle must have 3-30 lowercase letters, numbers, underscores or periods")
    return clean


async def ensure_steer(session):
    profile = await session.get(PeopleProfile, BOT_ID)
    if profile is None:
        profile = PeopleProfile(user_id=BOT_ID, handle="steer", display_name="STEER", bio="Your AI assistant",
                                is_system=True, discoverability="everyone")
        session.add(profile)
        try:
            await session.flush()
        except IntegrityError:
            await session.rollback()
            profile = await session.get(PeopleProfile, BOT_ID)
    return profile


async def require_profile(session, user_id):
    profile = await session.get(PeopleProfile, user_id)
    if profile is None:
        raise HTTPException(409, "claim a people handle first")
    return profile


async def blocked(session, first, second):
    if first == second:
        return False
    return bool(await session.scalar(select(Block.id).where(or_(
        and_(Block.user_id == first, Block.blocked_id == second),
        and_(Block.user_id == second, Block.blocked_id == first),
    )).limit(1)))


async def connected(session, first, second):
    low, high = sorted((first, second))
    return bool(await session.scalar(select(Connection.id).where(
        Connection.low_id == low, Connection.high_id == high, Connection.status == "accepted")))


async def peers(session, user_id):
    rows = (await session.scalars(select(Connection).where(Connection.status == "accepted", or_(
        Connection.low_id == user_id, Connection.high_id == user_id)))).all()
    return {row.high_id if row.low_id == user_id else row.low_id for row in rows}


async def visible(session, profile, viewer=None, token=None, engine=None):
    if viewer and await blocked(session, viewer, profile.user_id):
        return False
    if token is not None:
        return bool(engine and engine.valid_connect_token(profile, token))
    if viewer == profile.user_id or profile.discoverability == "everyone":
        return True
    if not viewer:
        return False
    if await connected(session, viewer, profile.user_id):
        return True
    if profile.discoverability == "connections-of-connections":
        return bool(await peers(session, viewer) & await peers(session, profile.user_id))
    return False


def public_profile(profile, engine):
    root = engine.app.settings.public_base_url.rstrip("/")
    return {"handle": profile.handle, "display_name": profile.display_name, "bio": profile.bio,
            "avatar": f"{root}/p/{quote(profile.handle)}/avatar" if profile.avatar_document_id else None,
            "profile_url": f"{root}/p/{quote(profile.handle)}"}


def own_profile(profile, engine):
    root = engine.app.settings.public_base_url.rstrip("/")
    token = engine.connect_token(profile)
    suffix = "" if profile.discoverability == "everyone" else "?connect=" + token
    return {**public_profile(profile, engine), "user_id": profile.user_id,
            "avatar": f"{root}/p/{quote(profile.handle)}/avatar{suffix}" if profile.avatar_document_id else None,
            "connect_token": token, "profile_url": f"{root}/p/{quote(profile.handle)}{suffix}",
            "qr_payload": f"{root}/p/{quote(profile.handle)}?connect={token}",
            "discoverability": profile.discoverability, "allow_message_requests": profile.allow_message_requests,
            "share_presence": profile.share_presence, "avatar_document_id": profile.avatar_document_id}


async def by_handle(session, value, viewer=None, token=None, engine=None):
    profile = await session.scalar(select(PeopleProfile).where(PeopleProfile.handle == handle(value)))
    if profile is None or not await visible(session, profile, viewer, token, engine):
        raise HTTPException(404, "profile not found")
    return profile


async def update_profile(session, user_id, changes):
    account = await session.get(User, user_id)
    if account is None or user_id == BOT_ID:
        raise HTTPException(404, "account not registered")
    profile = await session.get(PeopleProfile, user_id)
    if profile is None:
        if not changes.get("handle"):
            raise HTTPException(422, "handle is required for your first people profile")
        profile = PeopleProfile(user_id=user_id, display_name=account.display_name)
        session.add(profile)
    if "handle" in changes:
        clean = handle(changes["handle"])
        if clean in RESERVED:
            raise HTTPException(422, "handle is reserved")
        profile.handle = clean
    if "avatar_document_id" in changes and changes["avatar_document_id"]:
        doc = await session.get(DocumentRecord, changes["avatar_document_id"])
        if doc is None or doc.user_id != user_id or doc.mime_type not in {"image/png", "image/jpeg", "image/webp", "image/gif"}:
            raise HTTPException(422, "avatar must be your own uploaded PNG, JPEG, WebP or GIF image")
        if doc.size_bytes > 2_000_000:
            raise HTTPException(422, "avatar exceeds 2 MB")
    prev_discoverability = profile.discoverability
    for field in ("display_name", "bio", "avatar_document_id", "discoverability", "allow_message_requests", "share_presence"):
        if field in changes:
            setattr(profile, field, changes[field])
    if "discoverability" in changes and changes["discoverability"] != prev_discoverability:
        profile.connect_nonce = new_id()
    if "display_name" in changes:
        account.display_name = changes["display_name"]
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "handle is unavailable") from None
    return profile


async def search(session, viewer, prefix, limit=20):
    prefix = handle(prefix)
    rows = (await session.scalars(select(PeopleProfile).where(
        PeopleProfile.handle.startswith(prefix, autoescape=True)).order_by(PeopleProfile.handle).limit(200))).all()
    result = []
    for profile in rows:
        if await visible(session, profile, viewer):
            result.append(profile)
            if len(result) >= limit:
                break
    return result
