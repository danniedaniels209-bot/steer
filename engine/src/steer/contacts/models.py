"""SQLAlchemy models for contacts and logged interactions."""

from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class Contact(Base):
    __tablename__ = "contacts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    name: Mapped[str] = mapped_column(String(200), index=True)
    roles_json: Mapped[str] = mapped_column(Text, default="[]")
    channels_json: Mapped[str] = mapped_column(Text, default="{}")
    primary_email: Mapped[str | None] = mapped_column(String(256), nullable=True, index=True)
    primary_phone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    birthday: Mapped[str | None] = mapped_column(String(16), nullable=True)  # YYYY-MM-DD or --MM-DD
    cadence_weeks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_contact_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    memory_ids_json: Mapped[str] = mapped_column(Text, default="[]")
    birthday_watch_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    checkin_watch_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def roles(self) -> list[str]:
        try:
            data = json.loads(self.roles_json or "[]")
            return list(data) if isinstance(data, list) else []
        except json.JSONDecodeError:
            return []

    def channels(self) -> dict[str, Any]:
        try:
            data = json.loads(self.channels_json or "{}")
            return dict(data) if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}

    def memory_ids(self) -> list[str]:
        try:
            data = json.loads(self.memory_ids_json or "[]")
            return list(data) if isinstance(data, list) else []
        except json.JSONDecodeError:
            return []

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "roles": self.roles(),
            "channels": self.channels(),
            "primary_email": self.primary_email,
            "primary_phone": self.primary_phone,
            "birthday": self.birthday,
            "cadence_weeks": self.cadence_weeks,
            "last_contact_at": self.last_contact_at.isoformat() if self.last_contact_at else None,
            "notes": self.notes,
            "memory_ids": self.memory_ids(),
            "birthday_watch_id": self.birthday_watch_id,
            "checkin_watch_id": self.checkin_watch_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ContactInteraction(Base):
    __tablename__ = "contact_interactions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    contact_id: Mapped[str] = mapped_column(String(32), index=True)
    channel: Mapped[str] = mapped_column(String(32), default="note")
    summary: Mapped[str] = mapped_column(Text)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    memory_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "contact_id": self.contact_id,
            "channel": self.channel,
            "summary": self.summary,
            "occurred_at": self.occurred_at.isoformat() if self.occurred_at else None,
            "memory_id": self.memory_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
