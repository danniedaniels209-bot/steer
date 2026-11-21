"""Platform admin: who is admin, users and devices, suspension and sign-out, audit log, and signed app updates."""

from __future__ import annotations

import base64
import hashlib
import json
import re
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow

from .models import AccountStatus, AdminAudit, AppVersionPolicy, Device, DeviceSession, UpdateAsset, UpdateRelease
from .privacy import audit_detail

PLATFORMS = ("android", "ios", "web")
INSTALL_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
VERSION_RE = re.compile(r"^\d{1,4}(\.\d{1,4}){0,3}$")
CONTENT_TYPES = {".js": "application/javascript", ".hbc": "application/javascript", ".bundle": "application/javascript",
                 ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
                 ".ttf": "font/ttf", ".otf": "font/otf", ".json": "application/json", ".svg": "image/svg+xml", ".mp3": "audio/mpeg",
                 ".wav": "audio/wav"}
MAX_ASSET_BYTES = 50_000_000


class AdminError(Exception):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


def _aware(d: datetime | None) -> datetime | None:
    if d is None:
        return None
    from datetime import timezone

    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


# ------------------------------------------------------------------------------------------------ who is admin

def admin_ids(settings) -> set[str]:
    return {e.strip() for e in (getattr(settings, "admin_user_ids", "") or "").split(",") if e.strip()}


async def is_admin(s: AsyncSession, settings, user_id: str) -> bool:
    if user_id not in admin_ids(settings):
        return False
    from steer.auth.models import User

    return await s.get(User, user_id) is not None


async def audit(s: AsyncSession, admin_id: str, action: str, target_type: str = "", target_id: str = "", **detail: Any) -> None:
    s.add(AdminAudit(admin_id=admin_id, action=action, target_type=target_type, target_id=target_id or "", detail=audit_detail(detail)))
    await s.flush()


# ------------------------------------------------------------------------------------------------ suspension + sessions

async def is_suspended(s: AsyncSession, user_id: str) -> bool:
    row = await s.get(AccountStatus, user_id)
    return bool(row and row.suspended_at)


async def revoke_family(s: AsyncSession, family_id: str) -> int:
    from steer.auth.models import RefreshToken

    if not family_id:
        return 0
    res = await s.execute(update(RefreshToken).where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
                          .values(revoked_at=utcnow()).execution_options(synchronize_session=False))
    return res.rowcount or 0


async def revoke_all_sessions(s: AsyncSession, user_id: str) -> dict[str, int]:
    from steer.auth.models import ApiKey, RefreshToken

    now = utcnow()
    tokens = await s.execute(update(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
                             .values(revoked_at=now).execution_options(synchronize_session=False))
    keys = await s.execute(update(ApiKey).where(ApiKey.user_id == user_id, ApiKey.revoked_at.is_(None))
                           .values(revoked_at=now).execution_options(synchronize_session=False))
    await s.execute(update(Device).where(Device.user_id == user_id, Device.signed_out_at.is_(None))
                    .values(signed_out_at=now).execution_options(synchronize_session=False))
    nearby = 0
    try:  # offline (Wi-Fi/Bluetooth) messaging identities, owned by the people engine; peers learn on reconnect
        from steer.people.models import NearbyDevice

        res = await s.execute(update(NearbyDevice).where(NearbyDevice.user_id == user_id, NearbyDevice.revoked_at.is_(None))
                              .values(revoked_at=now).execution_options(synchronize_session=False))
        nearby = res.rowcount or 0
    except ImportError:
        pass
    return {"sessions": tokens.rowcount or 0, "device_keys": keys.rowcount or 0, "nearby_devices": nearby}


async def set_suspended(s: AsyncSession, settings, admin_id: str, user_id: str, suspended: bool, reason: str = "") -> dict:
    from steer.auth.models import User

    user = await s.get(User, user_id)
    if user is None:
        raise AdminError("user not found", 404)
    if suspended and user_id == admin_id:
        raise AdminError("you can't suspend your own account")
    if suspended and user_id in admin_ids(settings):
        raise AdminError("admins can't be suspended here; remove them from STEER_ADMIN_USER_IDS first")
    row = await s.get(AccountStatus, user_id) or AccountStatus(user_id=user_id)
    s.add(row)
    row.suspended_at = utcnow() if suspended else None
    row.reason, row.by_admin = (reason or "")[:300], admin_id
    revoked = await revoke_all_sessions(s, user_id) if suspended else {}
    await audit(s, admin_id, "user.suspend" if suspended else "user.unsuspend", "user", user_id, reason=reason[:300], **revoked)
    return {"user_id": user_id, "suspended": suspended, **revoked}


# ------------------------------------------------------------------------------------------------ devices

def _clean(v: Any, n: int) -> str:
    return re.sub(r"[\x00-\x1f]", "", str(v or ""))[:n]


async def register_device(s: AsyncSession, user_id: str, info: dict[str, Any], session_family: str = "") -> Device:
    install_id = str(info.get("install_id") or "")
    if not INSTALL_ID_RE.match(install_id):
        raise AdminError("install_id must be 8-64 letters, numbers, - or _")
    platform = str(info.get("platform") or "").lower()
    if platform not in PLATFORMS:
        raise AdminError("platform must be android, ios or web")
    row = await s.scalar(select(Device).where(Device.user_id == user_id, Device.install_id == install_id))
    if row is None:
        row = Device(user_id=user_id, install_id=install_id)
        s.add(row)
    row.platform = platform
    # A check-in only changes what it sends; anything left out keeps its last known value.
    for field, size in (("os_version", 40), ("model", 80), ("app_version", 40), ("runtime_version", 64), ("channel", 32)):
        if info.get(field):
            setattr(row, field, _clean(info[field], size))
    if "update_id" in info and info.get("update_id") is not None:
        row.update_id = _clean(info["update_id"], 64)
    row.channel = row.channel or "production"
    row.last_seen = utcnow()
    await s.flush()
    if session_family:
        row.session_family, row.signed_out_at = session_family, None
        known = await s.scalar(select(DeviceSession).where(DeviceSession.device_id == row.id, DeviceSession.family_id == session_family))
        if known is None:
            s.add(DeviceSession(device_id=row.id, family_id=session_family))
        await s.flush()
    return row


async def sign_out_device(s: AsyncSession, device: Device) -> int:
    """Ends EVERY sign-in session ever used on this device, not only the latest."""
    families = set((await s.scalars(select(DeviceSession.family_id).where(DeviceSession.device_id == device.id))).all())
    if device.session_family:
        families.add(device.session_family)
    n = 0
    for fam in families:
        n += await revoke_family(s, fam)
    try:  # this phone's offline (Wi-Fi/Bluetooth) messaging identity, matched by its install ID
        from steer.people.models import NearbyDevice

        if hasattr(NearbyDevice, "install_id") and device.install_id:
            # Matched install, plus legacy keys with no install recorded (fail closed: they can't be told apart).
            await s.execute(update(NearbyDevice).where(NearbyDevice.user_id == device.user_id,
                                                       or_(NearbyDevice.install_id == device.install_id, NearbyDevice.install_id.is_(None)),
                                                       NearbyDevice.revoked_at.is_(None))
                            .values(revoked_at=utcnow()).execution_options(synchronize_session=False))
    except ImportError:
        pass
    device.signed_out_at = utcnow()
    await s.flush()
    return n


def parse_version(v: str) -> tuple[int, ...]:
    parts = [int(x) for x in re.findall(r"\d+", v or "")[:4]]
    return tuple(parts + [0] * (4 - len(parts)))


async def device_rows(s: AsyncSession, *, user_id: str | None = None, platform: str | None = None, app_version: str | None = None,
                      active_days: int | None = None, outdated: bool = False, limit: int = 100, offset: int = 0) -> list[Device]:
    q = select(Device)
    if user_id:
        q = q.where(Device.user_id == user_id)
    if platform:
        q = q.where(Device.platform == platform)
    if app_version:
        q = q.where(Device.app_version == app_version)
    if active_days:
        q = q.where(Device.last_seen >= utcnow() - timedelta(days=active_days))
    rows = list((await s.scalars(q.order_by(Device.last_seen.desc()).limit(min(max(limit, 1), 500)).offset(max(offset, 0)))).all())
    if outdated:
        pol = {p.key: p for p in (await s.scalars(select(AppVersionPolicy))).all()}
        rows = [d for d in rows if (p := pol.get(f"{d.platform}:{d.channel}")) and parse_version(d.app_version) < parse_version(p.min_supported_version)]
    return rows


# ------------------------------------------------------------------------------------------------ users + stats

async def users_page(s: AsyncSession, settings, *, q: str | None = None, status: str | None = None, limit: int = 50, offset: int = 0) -> list[dict]:
    from steer.auth.models import User

    stmt = select(User)
    if q:
        raw_q = q.strip()
        like = f"%{raw_q.lower()}%"
        conds = [func.lower(User.email).like(like), func.lower(User.display_name).like(like), User.id == raw_q]
        try:
            from steer.people.models import PeopleProfile

            handle_like = f"%{raw_q.lstrip('@').lower()}%"
            matched_ids = (await s.scalars(select(PeopleProfile.user_id).where(func.lower(PeopleProfile.handle).like(handle_like)))).all()
            if matched_ids:
                conds.append(User.id.in_(list(matched_ids)))
        except Exception:  # noqa: BLE001 - people engine optional
            pass
        stmt = stmt.where(or_(*conds))
    users = list((await s.scalars(stmt.order_by(User.created_at.desc()).limit(min(max(limit, 1), 200)).offset(max(offset, 0)))).all())
    ids = [u.id for u in users]
    if not ids:
        return []
    statuses = {r.user_id: r for r in (await s.scalars(select(AccountStatus).where(AccountStatus.user_id.in_(ids)))).all()}
    dev = {uid: (n, last) for uid, n, last in (await s.execute(
        select(Device.user_id, func.count(Device.id), func.max(Device.last_seen)).where(Device.user_id.in_(ids)).group_by(Device.user_id))).all()}
    handles: dict[str, str] = {}
    try:
        from steer.people.models import PeopleProfile

        handles = {p.user_id: p.handle for p in (await s.scalars(select(PeopleProfile).where(PeopleProfile.user_id.in_(ids)))).all() if p.handle}
    except Exception:  # noqa: BLE001 - people engine optional
        handles = {}
    admins = admin_ids(settings)
    out = []
    for u in users:
        st = statuses.get(u.id)
        suspended = bool(st and st.suspended_at)
        if status == "suspended" and not suspended or status == "active" and suspended:
            continue
        n, last = dev.get(u.id, (0, None))
        out.append({"id": u.id, "email": u.email, "display_name": u.display_name, "handle": handles.get(u.id),
                    "created_at": u.created_at.isoformat() if u.created_at else None,
                    "last_active": _aware(last).isoformat() if last else None, "device_count": n,
                    "status": "suspended" if suspended else "active", "suspended_reason": st.reason if suspended else None,
                    "is_admin": u.id in admins})
    return out


async def stats(s: AsyncSession) -> dict:
    from steer.auth.models import User

    now = utcnow()

    async def active(days: int) -> int:
        return await s.scalar(select(func.count(func.distinct(Device.user_id))).where(Device.last_seen >= now - timedelta(days=days))) or 0

    by_version = [{"platform": p, "app_version": v, "devices": n} for p, v, n in (await s.execute(
        select(Device.platform, Device.app_version, func.count(Device.id)).group_by(Device.platform, Device.app_version)
        .order_by(func.count(Device.id).desc()))).all()]
    outdated = len(await device_rows(s, outdated=True, limit=500))
    return {"users": await s.scalar(select(func.count(User.id))) or 0,
            "suspended": await s.scalar(select(func.count(AccountStatus.user_id)).where(AccountStatus.suspended_at.is_not(None))) or 0,
            "devices": await s.scalar(select(func.count(Device.id))) or 0,
            "online_now": await s.scalar(select(func.count(Device.id)).where(Device.last_seen >= now - timedelta(minutes=5))) or 0,
            "active_users": {"today": await active(1), "7d": await active(7), "30d": await active(30)},
            "devices_by_version": by_version, "outdated_devices": outdated}


# ------------------------------------------------------------------------------------------------ offline lease

DEFAULT_MAX_OFFLINE_DAYS = 7


async def max_offline_days(s: AsyncSession) -> int:
    from .models import PlatformSetting

    row = await s.get(PlatformSetting, "max_offline_days")
    try:
        return int((row.value or {}).get("days", DEFAULT_MAX_OFFLINE_DAYS)) if row else DEFAULT_MAX_OFFLINE_DAYS
    except (TypeError, ValueError):
        return DEFAULT_MAX_OFFLINE_DAYS


async def set_max_offline_days(s: AsyncSession, admin_id: str, days: int) -> int:
    from .models import PlatformSetting

    if not 1 <= int(days) <= 90:
        raise AdminError("days must be between 1 and 90")
    row = await s.get(PlatformSetting, "max_offline_days") or PlatformSetting(key="max_offline_days")
    s.add(row)
    row.value = {"days": int(days)}
    await s.flush()
    await audit(s, admin_id, "settings.max_offline_days", "setting", "max_offline_days", days=int(days))
    return int(days)


async def lease_for(s: AsyncSession) -> dict:
    """What the phone stores after an online check-in: it stops working after lease_until until it checks in again."""
    days = await max_offline_days(s)
    now = utcnow()
    return {"server_time": now.isoformat(), "lease_until": (now + timedelta(days=days)).isoformat(), "max_offline_days": days}


# ------------------------------------------------------------------------------------------------ version policy

async def set_policy(s: AsyncSession, admin_id: str, data: dict) -> AppVersionPolicy:
    platform, channel = str(data.get("platform") or "").lower(), _clean(data.get("channel") or "production", 32)
    if platform not in PLATFORMS:
        raise AdminError("platform must be android, ios or web")
    for f in ("min_supported_version", "latest_version"):
        if data.get(f) and not VERSION_RE.match(str(data[f])):
            raise AdminError(f"{f} must look like 1.2.3")
    url = str(data.get("store_url") or "")
    from urllib.parse import urlsplit
    parsed = urlsplit(url)
    if url and (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password):
        raise AdminError("store_url must be a complete HTTPS link")
    key = f"{platform}:{channel}"
    row = await s.get(AppVersionPolicy, key) or AppVersionPolicy(key=key, platform=platform, channel=channel)
    s.add(row)
    row.min_supported_version = str(data.get("min_supported_version") or row.min_supported_version or "0.0.0")
    row.latest_version = str(data.get("latest_version") or row.latest_version or "")
    row.store_url, row.message = url[:500], _clean(data.get("message"), 300)
    await s.flush()
    await audit(s, admin_id, "app.version_policy", "policy", key, **row.to_dict())
    return row


async def version_check(s: AsyncSession, platform: str, version: str, channel: str = "production") -> dict:
    row = await s.get(AppVersionPolicy, f"{platform}:{channel}")
    if row is None:
        return {"status": "ok"}
    v = parse_version(version)
    if v < parse_version(row.min_supported_version):
        return {"status": "update_required", "message": row.message or "Please update STEER to keep using it.", "store_url": row.store_url,
                "min_supported_version": row.min_supported_version, "latest_version": row.latest_version}
    if row.latest_version and v < parse_version(row.latest_version):
        return {"status": "update_available", "message": row.message or "A new version of STEER is available.", "store_url": row.store_url,
                "latest_version": row.latest_version}
    return {"status": "ok", "min_supported_version": row.min_supported_version,
            "latest_version": row.latest_version, "store_url": row.store_url, "message": row.message}


# ------------------------------------------------------------------------------------------------ signed OTA updates

def b64url_sha256(data: bytes) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode()


def load_public_key(settings):
    from cryptography.hazmat.primitives.serialization import load_pem_public_key

    pem = getattr(settings, "updates_public_key", "") or ""
    path = getattr(settings, "updates_public_key_file", "") or ""
    if not pem and path and Path(path).is_file():
        pem = Path(path).read_text(encoding="utf-8")
    if not pem.strip():
        return None
    pem = pem.replace("\\n", "\n").strip()
    if "BEGIN CERTIFICATE" in pem:
        from cryptography.x509 import load_pem_x509_certificate

        return load_pem_x509_certificate(pem.encode()).public_key()
    return load_pem_public_key(pem.encode())


def verify_signature(public_key, body: str, signature_b64: str) -> bool:
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding

    try:
        public_key.verify(base64.b64decode(signature_b64, validate=True), body.encode("utf-8"), padding.PKCS1v15(), hashes.SHA256())
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def updates_dir(settings) -> Path:
    return Path(getattr(settings, "updates_dir", "") or "./data/updates")


async def store_asset(s: AsyncSession, settings, data: bytes, filename: str, content_type: str | None = None) -> UpdateAsset:
    if not data:
        raise AdminError("empty file")
    if len(data) > MAX_ASSET_BYTES:
        raise AdminError("asset is larger than 50 MB", 413)
    h = b64url_sha256(data)
    row = await s.get(UpdateAsset, h)
    if row is not None:
        return row
    ext = Path(filename or "").suffix.lower()
    ctype = content_type if content_type and re.fullmatch(r"[a-z]+/[a-z0-9.+-]+", content_type) else CONTENT_TYPES.get(ext, "application/octet-stream")
    if not (ctype in ("application/javascript", "application/octet-stream", "application/json")
            or re.fullmatch(r"(image/(png|jpeg|gif|webp|svg\+xml)|font/(ttf|otf|woff2?)|audio/(mpeg|wav|mp4|aac))", ctype)):
        raise AdminError(f"asset type {ctype} is not allowed in app updates")
    from steer import storage

    try:
        ref = await storage.put(storage.safe_key("updates", "assets", h), data, ctype)
    except storage.StorageError as exc:
        raise AdminError(str(exc), 503) from exc
    row = UpdateAsset(hash=h, content_type=ctype, size_bytes=len(data), storage_path=ref)
    s.add(row)
    await s.flush()
    return row


async def publish_release(s: AsyncSession, settings, admin_id: str, data: dict) -> UpdateRelease:
    """Accept a release only if its signature verifies with the configured public key (fail closed) and every asset exists."""
    key = load_public_key(settings)
    if key is None:
        raise AdminError("updates are switched off: set STEER_UPDATES_PUBLIC_KEY on the server first", 503)
    platform = str(data.get("platform") or "").lower()
    if platform not in ("android", "ios"):
        raise AdminError("platform must be android or ios")
    runtime = _clean(data.get("runtime_version"), 64)
    channel = _clean(data.get("channel") or "production", 32)
    kind = data.get("kind") or "update"
    body, sig = data.get("body") or "", data.get("signature") or ""
    if kind not in ("update", "rollback") or not runtime or not body or not sig:
        raise AdminError("give platform, runtime_version, kind (update|rollback), body and signature")
    if len(body) > 2_000_000:
        raise AdminError("manifest is too large")
    if not verify_signature(key, body, sig):
        raise AdminError("signature does not match the server's public key: release refused", 403)
    try:
        doc = json.loads(body)
    except ValueError as exc:
        raise AdminError("body is not valid JSON") from exc
    if kind == "update":
        try:
            rid = str(uuid.UUID(str(doc.get("id"))))
        except ValueError as exc:
            raise AdminError("manifest id must be a UUID") from exc
        if doc.get("runtimeVersion") != runtime:
            raise AdminError("manifest runtimeVersion doesn't match runtime_version")
        assets = [doc.get("launchAsset") or {}] + list(doc.get("assets") or [])
        if not assets[0].get("url"):
            raise AdminError("manifest needs a launchAsset with a url")
        base = f"{settings.public_base_url.rstrip('/')}/v1/updates/assets/"
        for a in assets:
            h = str(a.get("hash") or "")
            if not h or await s.get(UpdateAsset, h) is None:
                raise AdminError(f"asset {a.get('key') or h or '?'} was not uploaded first")
            if a.get("url") != base + h:
                raise AdminError(f"asset url must be {base}<hash>")
    else:
        if doc.get("type") != "rollBackToEmbedded":
            raise AdminError('a rollback body must be {"type": "rollBackToEmbedded", ...}')
        rid = str(uuid.UUID(str(data.get("id")))) if data.get("id") else str(uuid.uuid4())
    if await s.get(UpdateRelease, rid) is not None:
        raise AdminError("a release with this id already exists", 409)
    try:
        pct = int(data.get("rollout_percent", 100))
    except (TypeError, ValueError) as exc:
        raise AdminError("rollout_percent must be between 0 and 100") from exc
    if not 0 <= pct <= 100:
        raise AdminError("rollout_percent must be between 0 and 100")
    row = UpdateRelease(id=rid, platform=platform, runtime_version=runtime, channel=channel, kind=kind, body=body, signature=sig,
                        key_id=_clean(data.get("key_id") or "main", 64), rollout_percent=pct, message=_clean(data.get("message"), 300),
                        created_by=admin_id, status="paused" if pct == 0 else "active")
    if pct > 0:
        await s.execute(update(UpdateRelease).where(
            UpdateRelease.platform == platform, UpdateRelease.runtime_version == runtime,
            UpdateRelease.channel == channel,
            UpdateRelease.status == "active").values(status="paused"))
    s.add(row)
    await s.flush()
    await audit(s, admin_id, "update.publish", "release", rid, platform=platform, runtime_version=runtime, channel=channel, kind=kind, rollout_percent=pct)
    return row


async def change_release(s: AsyncSession, admin_id: str, release_id: str, *, status: str | None = None, rollout_percent: int | None = None) -> UpdateRelease:
    row = await s.get(UpdateRelease, release_id)
    if row is None:
        raise AdminError("release not found", 404)
    if row.status == "retired":
        raise AdminError("retired releases cannot be changed", 409)
    if status is not None:
        if status not in ("active", "paused", "retired"):
            raise AdminError("status must be active, paused or retired")
    if rollout_percent is not None:
        if not 0 <= rollout_percent <= 100:
            raise AdminError("rollout_percent must be between 0 and 100")
        row.rollout_percent = rollout_percent
        if rollout_percent == 0:
            row.status = "paused"
    if status == "active":
        if row.rollout_percent == 0:
            raise AdminError("set a rollout above 0 before resuming")
        await s.execute(update(UpdateRelease).where(
            UpdateRelease.platform == row.platform, UpdateRelease.runtime_version == row.runtime_version,
            UpdateRelease.channel == row.channel, UpdateRelease.id != row.id,
            UpdateRelease.status == "active").values(status="paused"))
    if status is not None:
        row.status = status
    await s.flush()
    await audit(s, admin_id, "update.change", "release", release_id, status=row.status, rollout_percent=row.rollout_percent)
    return row


def parse_sfv(value: str | None) -> dict[str, str]:
    """Tiny parser for the simple SFV dictionaries Expo sends, e.g.  install_id="abc", other="x"."""
    out: dict[str, str] = {}
    for part in (value or "").split(","):
        k, _, v = part.strip().partition("=")
        if k:
            out[k.strip()] = v.strip().strip('"')
    return out


def in_rollout(release: UpdateRelease, install_id: str | None) -> bool:
    if release.rollout_percent >= 100:
        return True
    if not install_id:
        return False
    bucket = int(hashlib.sha256(f"{release.id}:{install_id}".encode()).hexdigest(), 16) % 100
    return bucket < release.rollout_percent


async def pick_release(s: AsyncSession, platform: str, runtime: str, channel: str, install_id: str | None) -> UpdateRelease | None:
    rows = (await s.scalars(select(UpdateRelease).where(
        UpdateRelease.platform == platform, UpdateRelease.runtime_version == runtime, UpdateRelease.channel == channel,
        UpdateRelease.status == "active").order_by(UpdateRelease.created_at.desc()).limit(20))).all()
    return next((r for r in rows if in_rollout(r, install_id)), None)
