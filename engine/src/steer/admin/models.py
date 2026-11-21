"""Platform admin tables: account status, admin audit log, devices (installs), app update releases and version policy."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow
from .privacy import audit_detail


def _iso(d: datetime | None) -> str | None:
    return d.isoformat() if d else None


class FeatureSwitch(Base):
    """An empty scope is global. A user scope explicitly overrides the global switch for that account."""

    __tablename__ = "admin_feature_switches"

    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    scope: Mapped[str] = mapped_column(String(64), primary_key=True, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AccountStatus(Base):
    """A row exists only for accounts an admin has acted on. suspended_at set = blocked from sign-in and the API."""

    __tablename__ = "admin_account_status"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reason: Mapped[str] = mapped_column(String(300), default="")
    by_admin: Mapped[str] = mapped_column(String(64), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AdminAudit(Base):
    __tablename__ = "admin_audit"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    admin_id: Mapped[str] = mapped_column(String(64), index=True)
    action: Mapped[str] = mapped_column(String(64), index=True)
    target_type: Mapped[str] = mapped_column(String(32), default="")
    target_id: Mapped[str] = mapped_column(String(64), default="", index=True)
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self) -> dict:
        return {"id": self.id, "admin_id": self.admin_id, "action": self.action, "target_type": self.target_type,
                "target_id": self.target_id, "detail": audit_detail(self.detail), "at": _iso(self.at)}


class Device(Base):
    """One installed copy of the app for one signed-in user. id is the device ID shown to the admin."""

    __tablename__ = "devices"
    __table_args__ = (UniqueConstraint("user_id", "install_id", name="uq_device_user_install"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    install_id: Mapped[str] = mapped_column(String(64), index=True)  # random, generated on the phone, kept in secure storage
    platform: Mapped[str] = mapped_column(String(16), default="")  # android | ios | web
    os_version: Mapped[str] = mapped_column(String(40), default="")
    model: Mapped[str] = mapped_column(String(80), default="")
    app_version: Mapped[str] = mapped_column(String(40), default="")  # native build version, e.g. 1.2.0
    runtime_version: Mapped[str] = mapped_column(String(64), default="")
    update_id: Mapped[str] = mapped_column(String(64), default="")  # OTA update currently running ("" = embedded)
    channel: Mapped[str] = mapped_column(String(32), default="production")
    session_family: Mapped[str] = mapped_column(String(64), default="", index=True)  # sign-in session this install uses
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    signed_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict:
        return {"id": self.id, "user_id": self.user_id, "install_id": self.install_id, "platform": self.platform,
                "os_version": self.os_version, "model": self.model, "app_version": self.app_version,
                "runtime_version": self.runtime_version, "update_id": self.update_id, "channel": self.channel,
                "first_seen": _iso(self.first_seen), "last_seen": _iso(self.last_seen), "signed_out_at": _iso(self.signed_out_at)}


class DeviceSession(Base):
    """Every sign-in session (refresh-token family) seen on a device, so signing the device out ends all of them."""

    __tablename__ = "device_sessions"
    __table_args__ = (UniqueConstraint("device_id", "family_id", name="uq_device_session"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    family_id: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class UpdateAsset(Base):
    """A file of an app update (JS bundle, image, font), stored by its SHA-256 (Base64URL), as the Expo protocol expects."""

    __tablename__ = "update_assets"

    hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    content_type: Mapped[str] = mapped_column(String(100), default="application/octet-stream")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    storage_path: Mapped[str] = mapped_column(String(512))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class UpdateRelease(Base):
    """A signed over-the-air update. manifest is the exact JSON the admin signed; the server serves it byte for byte."""

    __tablename__ = "update_releases"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # the manifest's UUID
    platform: Mapped[str] = mapped_column(String(16), index=True)
    runtime_version: Mapped[str] = mapped_column(String(64), index=True)
    channel: Mapped[str] = mapped_column(String(32), default="production", index=True)
    kind: Mapped[str] = mapped_column(String(16), default="update")  # update | rollback (rollBackToEmbedded directive)
    body: Mapped[str] = mapped_column(Text)  # signed manifest or directive JSON, exactly as signed
    signature: Mapped[str] = mapped_column(Text)
    key_id: Mapped[str] = mapped_column(String(64), default="main")
    status: Mapped[str] = mapped_column(String(16), default="active", index=True)  # active | paused | retired
    rollout_percent: Mapped[int] = mapped_column(Integer, default=100)
    message: Mapped[str] = mapped_column(String(300), default="")
    created_by: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self) -> dict:
        return {"id": self.id, "platform": self.platform, "runtime_version": self.runtime_version, "channel": self.channel,
                "kind": self.kind, "status": self.status, "rollout_percent": self.rollout_percent, "message": self.message,
                "created_by": self.created_by, "created_at": _iso(self.created_at)}


class PlatformSetting(Base):
    """Owner-controlled settings for the whole platform (e.g. how long a phone may stay offline)."""

    __tablename__ = "platform_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AppVersionPolicy(Base):
    """Native app versions: below min_supported the app must be updated from the store / APK (OTA can't change native code)."""

    __tablename__ = "app_version_policy"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)  # "<platform>:<channel>"
    platform: Mapped[str] = mapped_column(String(16))
    channel: Mapped[str] = mapped_column(String(32), default="production")
    min_supported_version: Mapped[str] = mapped_column(String(40), default="0.0.0")
    latest_version: Mapped[str] = mapped_column(String(40), default="")
    store_url: Mapped[str] = mapped_column(String(500), default="")
    message: Mapped[str] = mapped_column(String(300), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {"platform": self.platform, "channel": self.channel, "min_supported_version": self.min_supported_version,
                "latest_version": self.latest_version, "store_url": self.store_url, "message": self.message,
                "updated_at": _iso(self.updated_at)}
