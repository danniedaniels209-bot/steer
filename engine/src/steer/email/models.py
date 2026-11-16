"""SQLAlchemy models for the email engine.

Stores only message metadata and AI summaries by default; raw email bodies are
omitted (``body_text = None``) unless ``store_body=True`` is explicitly enabled.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class EmailAccount(Base):
    __tablename__ = "email_accounts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    provider: Mapped[str] = mapped_column(String(32), default="imap")  # imap | microsoft_graph | custom
    label: Mapped[str] = mapped_column(String(128), default="Primary Inbox")
    email_address: Mapped[str | None] = mapped_column(String(256), nullable=True)
    host: Mapped[str | None] = mapped_column(String(256), nullable=True)
    port: Mapped[int] = mapped_column(Integer, default=993)
    username: Mapped[str | None] = mapped_column(String(256), nullable=True)
    use_ssl: Mapped[bool] = mapped_column(Boolean, default=True)
    # Encrypted credentials (Fernet bound to user_id + account_id) + non-secret config; never returned by API.
    config_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    store_body: Mapped[bool] = mapped_column(Boolean, default=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def to_dict(self) -> dict:
        from .credentials import has_credentials

        return {
            "id": self.id,
            "provider": self.provider,
            "label": self.label,
            "email_address": self.email_address,
            "host": self.host,
            "port": self.port,
            "username": self.username,
            "use_ssl": self.use_ssl,
            "store_body": self.store_body,
            "enabled": self.enabled,
            "has_credentials": has_credentials(self.config_json),
            "last_synced_at": self.last_synced_at.isoformat() if self.last_synced_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class EmailMessage(Base):
    __tablename__ = "email_messages"
    __table_args__ = (
        UniqueConstraint("user_id", "account_id", "external_id", name="uq_email_user_account_ext"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    account_id: Mapped[str] = mapped_column(String(32), default="default", index=True)
    external_id: Mapped[str] = mapped_column(String(256), index=True)
    thread_id: Mapped[str] = mapped_column(String(256), index=True)
    message_id_header: Mapped[str | None] = mapped_column(String(512), nullable=True)
    in_reply_to: Mapped[str | None] = mapped_column(String(512), nullable=True)
    subject: Mapped[str] = mapped_column(Text, default="(no subject)")
    sender: Mapped[str] = mapped_column(String(320))
    recipients_json: Mapped[str] = mapped_column(Text, default="[]")
    folder: Mapped[str] = mapped_column(String(64), default="INBOX")
    direction: Mapped[str] = mapped_column(String(16), default="inbound", index=True)  # inbound | outbound
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Opt-in only: stays None unless account.store_body (or sync opt-in) is True.
    body_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    needs_reply: Mapped[bool] = mapped_column(Boolean, default=True)
    replied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    followup_watch_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    extracted_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def to_dict(self) -> dict:
        import json

        try:
            recipients = json.loads(self.recipients_json or "[]")
        except json.JSONDecodeError:
            recipients = []
        try:
            extracted = json.loads(self.extracted_json) if self.extracted_json else None
        except json.JSONDecodeError:
            extracted = None
        return {
            "id": self.id,
            "account_id": self.account_id,
            "external_id": self.external_id,
            "thread_id": self.thread_id,
            "message_id_header": self.message_id_header,
            "in_reply_to": self.in_reply_to,
            "subject": self.subject,
            "sender": self.sender,
            "recipients": recipients,
            "folder": self.folder,
            "direction": self.direction,
            "received_at": self.received_at.isoformat() if self.received_at else None,
            "summary": self.summary,
            "body_stored": self.body_text is not None,
            "body_text": self.body_text,
            "needs_reply": self.needs_reply,
            "replied_at": self.replied_at.isoformat() if self.replied_at else None,
            "followup_watch_id": self.followup_watch_id,
            "extracted": extracted,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
