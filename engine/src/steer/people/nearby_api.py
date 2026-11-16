from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select

from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow
from . import nearby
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


class DeviceCheck(Input):
    devices: list[str] = Field(max_length=513)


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
    active = set((await s.scalars(select(NearbyDevice.id).where(NearbyDevice.id.in_(body.devices), NearbyDevice.revoked_at.is_(None)))).all())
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
