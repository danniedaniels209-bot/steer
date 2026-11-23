"""Device-key attestation and idempotent reconciliation of mutually signed nearby deliveries."""
import base64
import hashlib
import json
from datetime import datetime, timedelta
from typing import Literal

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import func, select

from steer.auth.service import ensure_not_suspended
from steer.db import utcnow
from . import conversations, profiles
from .models import Conversation, Member, Message, NearbyDevice, NearbyImport

RECEIPT_PREFIX = b"steer-nearby-receipt-v1\n"


def unbase(value, length):
    try:
        decoded = base64.b64decode(value, validate=True)
        if len(decoded) != length:
            raise ValueError()
        return decoded
    except (ValueError, TypeError):
        raise HTTPException(422, "invalid nearby key or signature") from None


def authority(app):
    seed = hashlib.sha256(b"steer-nearby-authority-v1\0" + app.engines["auth"].secret.encode()).digest()
    key = Ed25519PrivateKey.from_private_bytes(seed)
    public = key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    return key, {"realm": hashlib.sha256(public).hexdigest(), "public_key": base64.b64encode(public).decode()}


def verify(key, signature, message):
    try:
        Ed25519PublicKey.from_public_bytes(unbase(key, 32)).verify(unbase(signature, 64), message)
    except (InvalidSignature, ValueError):
        raise HTTPException(403, "nearby signature verification failed") from None


async def enroll(s, app, user, device_id, sign_key, box_key, proof, install_id=None):
    from steer.admin.models import Device

    device = await s.scalar(select(Device).where(Device.user_id == user, Device.install_id == install_id)) if install_id else None
    if device is None or device.signed_out_at is not None:
        raise HTTPException(403, {"code": "activation_required"})
    profile = await profiles.require_profile(s, user)
    unbase(sign_key, 32)
    unbase(box_key, 32)
    verify(sign_key, proof, f"steer-nearby-enroll-v1\n{device_id}\n{sign_key}\n{box_key}".encode())
    row = await s.get(NearbyDevice, device_id)
    if row and (row.user_id != user or row.sign_key != sign_key or row.box_key != box_key or row.revoked_at):
        raise HTTPException(409, "nearby device identity cannot be reassigned")
    if row and row.install_id and install_id and row.install_id != install_id:
        raise HTTPException(409, "nearby device installation cannot be reassigned")
    if row and row.install_id is None and install_id:
        row.install_id = install_id
    if row is None:
        count = await s.scalar(select(func.count(NearbyDevice.id)).where(NearbyDevice.user_id == user, NearbyDevice.revoked_at.is_(None)))
        if count >= 5:
            raise HTTPException(409, "revoke an old nearby device first")
        s.add(NearbyDevice(id=device_id, user_id=user, install_id=install_id, sign_key=sign_key, box_key=box_key))
    key, issuer = authority(app)
    now = utcnow()
    payload = {"v": 1, "realm": issuer["realm"], "user_id": user, "handle": profile.handle,
        "device_id": device_id, "sign_key": sign_key, "box_key": box_key,
        "issued_at": int(now.timestamp()), "expires_at": int((now + timedelta(days=14)).timestamp())}
    body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
    await s.commit()
    return {"authority": issuer, "certificate": {"body": body, "signature": base64.b64encode(key.sign(body.encode())).decode()}}


class Content(BaseModel):
    model_config = ConfigDict(extra="forbid")
    v: Literal[1]
    realm: str = Field(pattern=r"^[0-9a-f]{64}$")
    id: str = Field(pattern=r"^[0-9a-f]{32}$")
    from_user: str = Field(min_length=1, max_length=64)
    to_user: str = Field(min_length=1, max_length=64)
    from_device: str = Field(pattern=r"^[0-9a-f]{32}$")
    to_device: str = Field(pattern=r"^[0-9a-f]{32}$")
    created_at: datetime
    kind: Literal["text", "bundle", "share"]
    payload: dict


async def validate_delivery(s, app, actor, body, signature, receipt):
    if len(body.encode()) > 100_000:
        raise HTTPException(413, "nearby content exceeds import limit")
    try:
        content = Content.model_validate_json(body)
    except (ValidationError, RecursionError):
        raise HTTPException(422, "invalid nearby content") from None
    if actor not in (content.from_user, content.to_user) or content.from_user == content.to_user:
        raise HTTPException(403, "nearby delivery belongs to other accounts")
    now = utcnow()
    if (content.realm != authority(app)[1]["realm"] or content.created_at.tzinfo is None
            or content.created_at > now + timedelta(minutes=5)
            or content.created_at < now - timedelta(days=90)):
        raise HTTPException(422, "invalid nearby realm or timestamp")
    for user in (content.from_user, content.to_user):
        await ensure_not_suspended(s, user)
        await profiles.require_profile(s, user)
    if await profiles.blocked(s, content.from_user, content.to_user):
        raise HTTPException(403, "nearby peer is blocked")
    for device_id, owner, signed, prefix in ((content.from_device, content.from_user, signature, b""),
            (content.to_device, content.to_user, receipt, RECEIPT_PREFIX)):
        device = await s.get(NearbyDevice, device_id)
        if device is None or device.user_id != owner or device.revoked_at:
            raise HTTPException(403, "nearby device is missing or revoked")
        verify(device.sign_key, signed, prefix + body.encode())
    return content


async def reconcile(s, app, actor, body, signature, receipt):
    data = await validate_delivery(s, app, actor, body, signature, receipt)
    if data.kind == "share":
        raise HTTPException(422, "use /v1/share/import for generic bundles")
    digest = hashlib.sha256(body.encode()).hexdigest()
    prior = await s.get(NearbyImport, data.id)
    if prior:
        if prior.body_hash != digest:
            raise HTTPException(409, "nearby message ID already has different content")
        return {"id": data.id, "conversation_id": prior.conversation_id, "share_id": prior.share_id, "duplicate": True}
    result = NearbyImport(id=data.id, body_hash=digest)
    if data.kind == "text":
        text = data.payload.get("text")
        if set(data.payload) != {"text"} or not isinstance(text, str) or not text.strip() or len(text) > 10000:
            raise HTTPException(422, "invalid nearby text message")
        direct_key = hashlib.sha256(json.dumps(sorted((data.from_user, data.to_user))).encode()).hexdigest()
        room = await s.scalar(select(Conversation).where(Conversation.direct_key == direct_key).with_for_update())
        if room is None:
            receiver = await profiles.require_profile(s, data.to_user)
            mutual = await profiles.connected(s, data.from_user, data.to_user)
            if not mutual and not receiver.allow_message_requests:
                raise HTTPException(403, "receiver does not accept message requests; connect before reconciling")
            room = Conversation(user_id=data.from_user, kind="direct", direct_key=direct_key, member_count=2, request_accepted=False)
            s.add(room)
            await s.flush()
            s.add_all([
                Member(conversation_id=room.id, user_id=data.from_user, role="member", state="active"),
                Member(conversation_id=room.id, user_id=data.to_user, role="member", state="active" if mutual else "requested"),
            ])
            await s.flush()
        else:
            await conversations.membership(s, room.id, data.from_user, write=True)
            await conversations.membership(s, room.id, data.to_user, requested=True)
            if not room.request_accepted and not await profiles.connected(s, data.from_user, data.to_user):
                raise HTTPException(409, "accept the existing conversation before importing nearby history")
        if await s.get(Message, data.id):
            raise HTTPException(409, "message ID is already used")
        message = await conversations.post_message(s, data.from_user, room.id, text)
        message.id, message.created_at = data.id, data.created_at
        result.conversation_id = room.id
    else:
        if actor != data.to_user:
            raise HTTPException(403, "only the receiver can import a classroom copy")
        from steer.education.sharing import import_transport_bundle
        bundle = data.payload.get("bundle")
        if set(data.payload) != {"bundle"} or not isinstance(bundle, dict):
            raise HTTPException(422, "invalid classroom bundle")
        # A nearby import is always a new receiver-owned copy, never an update by code.
        clean = {key: bundle[key] for key in ("kind", "title", "payload", "description") if key in bundle}
        clean.update(version=1, permission_default="viewer", join_rule="code")
        try:
            imported = await import_transport_bundle(s, actor, clean, base_url=app.settings.public_base_url)
        except (ValueError, TypeError, RecursionError):
            raise HTTPException(422, "invalid classroom bundle") from None
        result.share_id = imported["share"]["id"]
    s.add(result)
    await s.flush()
    return {"id": data.id, "conversation_id": result.conversation_id, "share_id": result.share_id, "duplicate": False}
