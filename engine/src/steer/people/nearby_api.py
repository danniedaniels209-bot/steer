import json
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select

from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow
from . import nearby, profiles
from .models import NearbyDevice

router = APIRouter(prefix="/v1/people/nearby", tags=["nearby"])


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Enrollment(Input):
    device_id: str = Field(pattern=r"^[0-9a-f]{32}$")
    install_id: str = Field(pattern=r"^[A-Za-z0-9_-]{8,64}$")
    sign_key: str = Field(min_length=44, max_length=44)
    box_key: str = Field(min_length=44, max_length=44)
    proof: str = Field(min_length=88, max_length=88)


class Import(Input):
    body: str = Field(max_length=100_000)
    signature: str = Field(min_length=88, max_length=88)
    receipt: str = Field(min_length=88, max_length=88)


class PeerCertificate(Input):
    body: str = Field(max_length=2000)
    signature: str = Field(min_length=88, max_length=88)


class DeviceCheck(Input):
    devices: list[str] = Field(max_length=513)
    certificates: list[PeerCertificate] = Field(default_factory=list, max_length=512)


@router.get("/authority")
async def authority(app=Depends(get_app), user=Depends(current_user)):
    return nearby.authority(app)[1]


@router.post("/devices")
async def register(body: Enrollment, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "nearby-enroll", 10)
    try:
        return await nearby.enroll(s, app, user, **body.model_dump())
    except IntegrityError:
        await s.rollback()
        raise HTTPException(409, "nearby device enrollment conflicted; reload") from None


@router.delete("/devices/{device_id}")
async def revoke(device_id: str, s=Depends(get_session), user=Depends(current_user)):
    row = await s.get(NearbyDevice, device_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "nearby device not found")
    row.revoked_at = utcnow()
    await s.commit()
    return {"revoked": True}


@router.post("/devices/check")
async def check_devices(body: DeviceCheck, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "nearby-check", 30)
    if any(len(value) != 32 or any(c not in "0123456789abcdef" for c in value) for value in body.devices):
        raise HTTPException(422, "invalid nearby device ID")
    # Only allow checking the caller's own devices, mutual connections' devices, or devices whose
    # server-signed QR pairing certificate the caller holds (prevents probing overheard Wi-Fi IDs).
    _, issuer = nearby.authority(app)
    certified_devices: set[str] = set()
    for cert in body.certificates:
        try:
            nearby.verify(issuer["public_key"], cert.signature, cert.body.encode())
            parsed = json.loads(cert.body)
        except (HTTPException, ValueError, TypeError):
            continue
        if isinstance(parsed, dict) and parsed.get("realm") == issuer["realm"]:
            dev_id = parsed.get("device_id")
            if isinstance(dev_id, str) and len(dev_id) == 32:
                certified_devices.add(dev_id)
    rows = (await s.scalars(select(NearbyDevice).where(
        NearbyDevice.id.in_(body.devices), NearbyDevice.revoked_at.is_(None)))).all()
    active: set[str] = set()
    for row in rows:
        if row.user_id == user or row.id in certified_devices:
            active.add(row.id)
        elif not await profiles.blocked(s, user, row.user_id) and await profiles.connected(s, user, row.user_id):
            active.add(row.id)
    # Public device pseudonyms only; never expose another account's IDs, handle or public keys here.
    return {device: device in active for device in body.devices}


@router.post("/reconcile")
async def reconcile(body: Import, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "nearby-reconcile", 120)
    try:
        result = await nearby.reconcile(s, app, user, **body.model_dump())
        await s.commit()
    except IntegrityError:
        await s.rollback()
        # Re-read after another device committed the same delivery. All ACL/signature checks run again.
        result = await nearby.reconcile(s, app, user, **body.model_dump())
        await s.commit()
    if result["conversation_id"] and not result["duplicate"]:
        await app.engines["people"].message_event("message.new", result["id"])
    return result
