from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class SMTPAccount(Base):
    __tablename__ = "outbound_smtp_accounts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    generation: Mapped[int] = mapped_column(Integer, default=1)
    host: Mapped[str] = mapped_column(String(253))
    port: Mapped[int] = mapped_column(Integer)
    tls_mode: Mapped[str] = mapped_column(String(16))
    from_email: Mapped[str] = mapped_column(String(254))
    username: Mapped[str] = mapped_column(String(254))
    credential_ciphertext: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self):
        return {key: getattr(self, key) for key in ("id", "enabled", "host", "port", "tls_mode", "from_email", "username", "updated_at")}


class Delivery(Base):
    __tablename__ = "outbound_deliveries"
    __table_args__ = (UniqueConstraint("user_id", "draft_id"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    draft_id: Mapped[str] = mapped_column(String(32), index=True)
    channel: Mapped[str] = mapped_column(String(16))
    account_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    account_generation: Mapped[int | None] = mapped_column(Integer, nullable=True)
    recipient: Mapped[str] = mapped_column(String(254))
    payload_ciphertext: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)
    provider_message_id: Mapped[str | None] = mapped_column(String(254), nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self):
        return {key: value.isoformat() if isinstance(value, datetime) else value for key in
                ("id", "draft_id", "channel", "recipient", "status", "provider_message_id", "error_code", "created_at", "finished_at")
                for value in (getattr(self, key),)}
