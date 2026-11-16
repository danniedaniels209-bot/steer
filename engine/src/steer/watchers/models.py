"""Database models for proactive watch rules."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

WATCH_KINDS = (
    "deadline",
    "bill_renewal",
    "subscription_renewal",
    "document_expiry",
    "warranty_expiry",
    "follow_up",
    "custom",
)
WATCH_STATUSES = ("active", "snoozed", "resolved", "dismissed")


class WatchRule(Base):
    """Generic proactive watch rule evaluated on schedule without user prompts."""

    __tablename__ = "watchers_rules"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), index=True, default="deadline", nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    lead_times_minutes: Mapped[list[int]] = mapped_column(
        JSON, default=lambda: [1440, 180], nullable=False
    )
    fired_lead_times: Mapped[list[int]] = mapped_column(JSON, default=list, nullable=False)
    overdue_notified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    priority: Mapped[str] = mapped_column(String(16), default="high", nullable=False)
    repeat_interval_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(24), index=True, default="active", nullable=False)
    snoozed_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    source_ref: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
