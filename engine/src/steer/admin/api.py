"""Admin, devices and app updates API. No UI: these are the endpoints an admin console and the phone use.

Platform admin (only user IDs in STEER_ADMIN_USER_IDS; everyone else gets 403; every action is audited):
  GET  /v1/admin/me                         am I admin?
  GET  /v1/admin/stats                      users, devices, online now, active today/7d/30d, versions, outdated
  GET  /v1/admin/users?q=&status=           users with ID, @handle, email, last active, device count, status
  GET  /v1/admin/users/{id}                 one user + their devices + audit about them (metadata only, never private content)
  POST /v1/admin/users/{id}/suspend {reason} · /unsuspend · /sign-out-all
  GET  /v1/admin/devices?platform=&app_version=&active_days=&outdated=     every installed phone with its device ID
  GET  /v1/admin/devices/{id}               POST /v1/admin/devices/{id}/sign-out
  GET  /v1/admin/audit
  PUT  /v1/admin/app-versions               min supported / latest native version + store link per platform
  POST /v1/admin/updates/assets             upload one update file (multipart "file")
  POST /v1/admin/updates/releases           publish a release SIGNED on the admin's machine (scripts/publish_update.py)
  GET  /v1/admin/updates/releases           PATCH /v1/admin/updates/releases/{id} {status?, rollout_percent?}

Phone (signed-in user):
  POST /v1/devices/register                 on every app start: install_id, platform, versions -> device ID
  GET  /v1/devices                          my phones        DELETE /v1/devices/{id}   sign that phone out

Public (no sign-in; used by the app itself):
  GET  /v1/app/version-check?platform=&version=&channel=      ok | update_available | update_required
  GET  /v1/updates/manifest                 Expo Updates protocol v1 (signed manifest, or 204 when up to date)
  GET  /v1/updates/assets/{hash}
"""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session

from . import service as svc
from .models import AdminAudit, Device, UpdateAsset, UpdateRelease

router = APIRouter()
admin = APIRouter(prefix="/v1/admin", tags=["admin"])
devices = APIRouter(prefix="/v1/devices", tags=["devices"])
public = APIRouter(tags=["app updates"])


def _err(exc: svc.AdminError) -> HTTPException:
    return HTTPException(exc.status, str(exc))


def _dev_token_used(app, authorization: str | None) -> bool:
    import hmac

    token = (authorization or "").partition(" ")[2].strip()
    return bool(token) and hmac.compare_digest(token.encode(), (app.settings.api_token or "").encode())


async def require_admin(request: Request, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user),
                        authorization: str | None = Header(default=None)) -> str:
    # The shared dev token lets a caller pick any X-User-Id, so it must never be able to act as the admin.
    if _dev_token_used(app, authorization) and not getattr(app.settings, "admin_allow_dev_token", False):
        raise HTTPException(403, "admins only (sign in with your own account)")
    if not await svc.is_admin(s, app.settings, user):
        raise HTTPException(403, "admins only")
    if request.method == "GET" and not request.url.path.endswith(("/admin/me", "/admin/stats")):  # polled; not worth a row each time
        await svc.audit(s, user, "admin.view", "route", request.url.path[:64])
        await s.commit()
    return user


# ------------------------------------------------------------------------------------------------ admin

class SuspendIn(BaseModel):
    reason: str = Field(default="", max_length=300)


class PolicyIn(BaseModel):
    platform: str
    channel: str = "production"
    min_supported_version: str | None = None
    latest_version: str | None = None
    store_url: str = ""
    message: str = ""


class ReleaseIn(BaseModel):
    platform: str
    runtime_version: str
    channel: str = "production"
    kind: str = "update"
    body: str
    signature: str
    key_id: str = "main"
    id: str | None = None
    rollout_percent: int = 100
    message: str = ""


class ReleasePatch(BaseModel):
    status: str | None = None
    rollout_percent: int | None = None


@admin.get("/me")
async def admin_me(who: str = Depends(require_admin)):
    """200 only for the admin (the app shows the Admin row when this succeeds); everyone else gets 403."""
    return {"user_id": who, "is_admin": True}


@admin.get("/stats")
async def admin_stats(s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    return await svc.stats(s)


@admin.get("/users")
async def admin_users(q: str | None = None, status: str | None = None, limit: int = 50, offset: int = 0, app=Depends(get_app),
                      s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    return await svc.users_page(s, app.settings, q=q, status=status, limit=limit, offset=offset)


@admin.get("/users/{user_id}")
async def admin_user(user_id: str, app=Depends(get_app), s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    rows = await svc.users_page(s, app.settings, q=user_id, limit=5)
    user = next((u for u in rows if u["id"] == user_id), None)
    if user is None:
        raise HTTPException(404, "user not found")
    devs = await svc.device_rows(s, user_id=user_id, limit=100)
    log = (await s.scalars(select(AdminAudit).where(AdminAudit.target_id == user_id).order_by(AdminAudit.at.desc()).limit(50))).all()
    return {**user, "devices": [d.to_dict() for d in devs], "admin_history": [a.to_dict() for a in log]}


@admin.post("/users/{user_id}/suspend")
async def admin_suspend(user_id: str, body: SuspendIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    try:
        out = await svc.set_suspended(s, app.settings, who, user_id, True, body.reason)
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    return out


@admin.post("/users/{user_id}/unsuspend")
async def admin_unsuspend(user_id: str, app=Depends(get_app), s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    try:
        out = await svc.set_suspended(s, app.settings, who, user_id, False)
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    return out


@admin.post("/users/{user_id}/sign-out-all")
async def admin_sign_out_all(user_id: str, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    out = await svc.revoke_all_sessions(s, user_id)
    await svc.audit(s, who, "user.sign_out_all", "user", user_id, **out)
    await s.commit()
    return {"user_id": user_id, **out}


@admin.get("/devices")
async def admin_devices(platform: str | None = None, app_version: str | None = None, active_days: int | None = None, outdated: bool = False,
                        user_id: str | None = None, limit: int = 100, offset: int = 0, s: AsyncSession = Depends(get_session),
                        who: str = Depends(require_admin)):
    rows = await svc.device_rows(s, user_id=user_id, platform=platform, app_version=app_version, active_days=active_days,
                                 outdated=outdated, limit=limit, offset=offset)
    return [d.to_dict() for d in rows]


@admin.get("/devices/{device_id}")
async def admin_device(device_id: str, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    row = await s.get(Device, device_id)
    if row is None:
        raise HTTPException(404, "device not found")
    return row.to_dict()


@admin.post("/devices/{device_id}/sign-out")
async def admin_device_sign_out(device_id: str, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    row = await s.get(Device, device_id)
    if row is None:
        raise HTTPException(404, "device not found")
    n = await svc.sign_out_device(s, row)
    await svc.audit(s, who, "device.sign_out", "device", device_id, user_id=row.user_id, sessions_revoked=n)
    await s.commit()
    return {"device_id": device_id, "sessions_revoked": n}


class SettingsIn(BaseModel):
    max_offline_days: int = Field(ge=1, le=90)


@admin.get("/settings")
async def admin_settings(s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    return {"max_offline_days": await svc.max_offline_days(s)}


@admin.put("/settings")
async def admin_settings_put(body: SettingsIn, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    try:
        days = await svc.set_max_offline_days(s, who, body.max_offline_days)
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    return {"max_offline_days": days}


@admin.get("/audit")
async def admin_audit(limit: int = 100, action: str | None = None, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    q = select(AdminAudit).order_by(AdminAudit.at.desc()).limit(min(max(limit, 1), 500))
    if action:
        q = q.where(AdminAudit.action == action)
    return [a.to_dict() for a in (await s.scalars(q)).all()]


@admin.get("/app-versions")
async def admin_policies_list(s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    from .models import AppVersionPolicy

    rows = (await s.scalars(select(AppVersionPolicy).order_by(AppVersionPolicy.key))).all()
    return [row.to_dict() for row in rows]


@admin.put("/app-versions")
async def admin_policy(body: PolicyIn, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    try:
        row = await svc.set_policy(s, who, body.model_dump())
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    from .version_gate import forget_cached_policy
    forget_cached_policy()  # a new minimum applies to every phone straight away
    return row.to_dict()


@admin.post("/updates/assets", status_code=201)
async def admin_upload_asset(file: UploadFile = File(...), content_type: str | None = Form(default=None), app=Depends(get_app),
                             s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    data = await file.read(svc.MAX_ASSET_BYTES + 1)
    try:
        row = await svc.store_asset(s, app.settings, data, file.filename or "", content_type)
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    return {"hash": row.hash, "content_type": row.content_type, "size_bytes": row.size_bytes,
            "url": f"{app.settings.public_base_url.rstrip('/')}/v1/updates/assets/{row.hash}"}


@admin.post("/updates/releases", status_code=201)
async def admin_publish(body: ReleaseIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    try:
        row = await svc.publish_release(s, app.settings, who, body.model_dump())
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    return row.to_dict()


@admin.get("/updates/releases")
async def admin_releases(platform: str | None = None, channel: str | None = None, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    q = select(UpdateRelease).order_by(UpdateRelease.created_at.desc()).limit(100)
    if platform:
        q = q.where(UpdateRelease.platform == platform)
    if channel:
        q = q.where(UpdateRelease.channel == channel)
    return [r.to_dict() for r in (await s.scalars(q)).all()]


@admin.patch("/updates/releases/{release_id}")
async def admin_change_release(release_id: str, body: ReleasePatch, s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    try:
        row = await svc.change_release(s, who, release_id, status=body.status, rollout_percent=body.rollout_percent)
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    return row.to_dict()


# ------------------------------------------------------------------------------------------------ the user's own devices

class RegisterIn(BaseModel):
    install_id: str
    platform: str
    os_version: str = ""
    model: str = ""
    app_version: str = ""
    runtime_version: str = ""
    update_id: str = ""
    channel: str = "production"


def _session_family(app, authorization: str | None) -> str:
    """The sign-in session (refresh-token family) behind this request's access token, if any."""
    token = (authorization or "").partition(" ")[2].strip()
    if not token or token.startswith("steer_device_"):
        return ""
    try:
        import jwt

        from steer.auth.service import get_engine

        engine = get_engine(app)
        payload = jwt.decode(token, engine.secret, algorithms=["HS256"], issuer=engine.settings.jwt_issuer, audience=engine.settings.jwt_audience)
        return str(payload.get("sid") or "")
    except Exception:  # noqa: BLE001 - dev tokens and old tokens have no session id
        return ""


@devices.post("/register")
async def device_register(body: RegisterIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user),
                          authorization: str | None = Header(default=None)):
    try:
        row = await svc.register_device(s, user, body.model_dump(), _session_family(app, authorization))
    except svc.AdminError as exc:
        raise _err(exc) from exc
    await s.commit()
    check = await svc.version_check(s, row.platform, row.app_version, row.channel)
    # Activation: a new install only works after this succeeds once online (the phone stores this answer).
    lease = await svc.lease_for(s)  # the phone locks itself after lease_until unless it checks in online again
    return {"device_id": row.id, "version": check, "activated": True, "user_id": user, "install_id": row.install_id,
            "activated_at": row.first_seen.isoformat() if row.first_seen else None, **lease}


@devices.get("")
async def my_devices(s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [d.to_dict() for d in await svc.device_rows(s, user_id=user, limit=50)]


@devices.delete("/{device_id}")
async def my_device_sign_out(device_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    row = await s.get(Device, device_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "device not found")
    n = await svc.sign_out_device(s, row)
    await s.commit()
    return {"device_id": device_id, "sessions_revoked": n}


# ------------------------------------------------------------------------------------------------ public: version + Expo updates

@public.get("/v1/app/version-check")
async def version_check(platform: str, version: str, channel: str = "production", s: AsyncSession = Depends(get_session)):
    if platform not in svc.PLATFORMS:
        raise HTTPException(422, "platform must be android, ios or web")
    return await svc.version_check(s, platform, version, channel)


PROTOCOL_HEADERS = {"expo-protocol-version": "1", "expo-sfv-version": "0", "expo-manifest-filters": "",
                    "expo-server-defined-headers": "", "cache-control": "private, max-age=0"}


@public.get("/v1/updates/manifest")
async def expo_manifest(request: Request, s: AsyncSession = Depends(get_session)):
    h = request.headers
    if h.get("expo-protocol-version", "1") != "1":
        raise HTTPException(400, "unsupported expo-protocol-version")
    platform = h.get("expo-platform") or request.query_params.get("platform") or ""
    runtime = h.get("expo-runtime-version") or request.query_params.get("runtime-version") or ""
    channel = h.get("expo-channel-name") or "production"
    if platform not in ("android", "ios") or not runtime:
        raise HTTPException(400, "expo-platform (android|ios) and expo-runtime-version are required")
    if "multipart/mixed" not in (h.get("accept") or "multipart/mixed") and "*/*" not in (h.get("accept") or ""):
        raise HTTPException(406, "this server answers with multipart/mixed")
    install_id = svc.parse_sfv(h.get("expo-extra-params")).get("install_id")
    release = await svc.pick_release(s, platform, runtime, channel, install_id)
    current = h.get("expo-current-update-id") or ""
    if release is None or (release.kind == "update" and release.id.lower() == current.lower()):
        return Response(status_code=204, headers=PROTOCOL_HEADERS)
    part = "manifest" if release.kind == "update" else "directive"
    boundary = f"steer-{uuid.uuid4().hex}"
    body = (f"--{boundary}\r\ncontent-disposition: form-data; name=\"{part}\"\r\ncontent-type: application/json; charset=utf-8\r\n"
            f"expo-signature: sig=\"{release.signature}\", keyid=\"{release.key_id}\", alg=\"rsa-v1_5-sha256\"\r\n\r\n"
            f"{release.body}\r\n--{boundary}\r\ncontent-disposition: form-data; name=\"extensions\"\r\n"
            f"content-type: application/json\r\n\r\n{{\"assetRequestHeaders\":{{}}}}\r\n--{boundary}--\r\n")
    return Response(content=body.encode("utf-8"), media_type=f"multipart/mixed; boundary={boundary}", headers=PROTOCOL_HEADERS)


@public.get("/v1/updates/assets/{asset_hash}")
async def expo_asset(asset_hash: str, s: AsyncSession = Depends(get_session)):
    from steer import storage

    row = await s.get(UpdateAsset, asset_hash)
    data = await storage.read(row.storage_path) if row is not None else None
    if row is None or data is None:
        raise HTTPException(404, "asset not found")
    return Response(content=data, media_type=row.content_type,
                        headers={"cache-control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff",
                                 "Content-Security-Policy": "default-src 'none'; sandbox"})


router.include_router(admin)
router.include_router(devices)
router.include_router(public)

from .dashboard import router as dashboard_router
from .features import router as features_router

router.include_router(features_router)
router.include_router(dashboard_router)

__all__: list[Any] = ["router"]
