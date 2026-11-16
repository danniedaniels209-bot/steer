"""Database models for notifications and quiet-hour user preferences."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

NOTIFICATION_PRIORITIES = ("urgent", "high", "normal", "low")
NOTIFICATION_STATUSES = ("held", "delivered", "digested")


class NotificationPrefs(Base):
    """Per-user quiet hours and digest delivery settings."""

    __tablename__ = "notification_prefs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    quiet_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    quiet_start_hour: Mapped[int] = mapped_column(Integer, default=22, nullable=False)
    quiet_end_hour: Mapped[int] = mapped_column(Integer, default=7, nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    digest_non_urgent: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class Notification(Base):
    """Inbox notification with quiet-hour hold and digest grouping support."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(48), index=True, default="general", nullable=False)
    priority: Mapped[str] = mapped_column(String(16), index=True, default="normal", nullable=False)
    status: Mapped[str] = mapped_column(String(24), index=True, default="delivered", nullable=False)
    digest_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    source_engine: Mapped[str | None] = mapped_column(String(48), nullable=True)
    action_url: Mapped[str | None] = mapped_column(String(256), nullable=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, index=True, default=False, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deliver_after: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True, nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
