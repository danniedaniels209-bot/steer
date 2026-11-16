from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class SupportWorkspace(Base):
    __tablename__ = "support_workspaces"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    owner_user_id: Mapped[str] = mapped_column(String(64), index=True)
    name: Mapped[str] = mapped_column(String(120))
    public_key: Mapped[str] = mapped_column(String(48), unique=True, index=True)  # identifies the widget / channels
    greeting: Mapped[str] = mapped_column(Text, default="Hi! How can we help you today?")
    tone: Mapped[str] = mapped_column(String(200), default="friendly, clear and professional")
    language: Mapped[str] = mapped_column(String(16), default="en")
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")
    hours: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)  # {"mon": [["09:00","17:00"]], ...}; empty = always open
    ai_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    sensitive_topics: Mapped[list[str]] = mapped_column(JSON, default=list)  # handoff triggers added to defaults
    handoff_message: Mapped[str] = mapped_column(Text, default="I'm connecting you with a member of our team.")
    closed_message: Mapped[str] = mapped_column(Text, default="We're closed right now. A member of our team will reply when we reopen.")
    allowed_origins: Mapped[list[str]] = mapped_column(JSON, default=list)  # websites allowed to embed the widget
    # Where handed-over problems go: {"channel": "whatsapp"|"telegram"|"app", "target": "+2348031234421" or chat id,
    #  "relay_mode": "rephrase"|"exact", "forward_customer_replies": bool, "learn_answers": bool}
    escalation: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id, "name": self.name, "public_key": self.public_key, "greeting": self.greeting, "tone": self.tone,
            "language": self.language, "timezone": self.timezone, "hours": self.hours or {}, "ai_enabled": self.ai_enabled,
            "sensitive_topics": self.sensitive_topics or [], "handoff_message": self.handoff_message,
            "closed_message": self.closed_message, "allowed_origins": self.allowed_origins or [],
            "escalation": self.escalation or {"channel": "app"},
        }

    def public_dict(self) -> dict:
        return {"name": self.name, "greeting": self.greeting, "language": self.language}


class SupportMember(Base):
    __tablename__ = "support_members"
    __table_args__ = (UniqueConstraint("workspace_id", "user_id", name="uq_support_member"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(String(32), index=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    role: Mapped[str] = mapped_column(String(16), default="agent")  # owner | admin | agent | viewer
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class KnowledgeItem(Base):
    __tablename__ = "support_knowledge"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(String(32), index=True)
    kind: Mapped[str] = mapped_column(String(16), default="faq")  # faq | policy | product | doc
    title: Mapped[str] = mapped_column(Text)
    content: Mapped[str] = mapped_column(Text)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    embedding: Mapped[list[float] | None] = mapped_column(JSON, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    times_used: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {"id": self.id, "kind": self.kind, "title": self.title, "content": self.content, "tags": self.tags or [], "active": self.active, "times_used": self.times_used}


class SupportCustomer(Base):
    __tablename__ = "support_customers"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(String(32), index=True)
    channel: Mapped[str] = mapped_column(String(16))  # web | whatsapp | telegram | email | sms
    external_id: Mapped[str] = mapped_column(String(200), index=True)  # visitor token hash, phone, chat id, email
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    def to_dict(self) -> dict:
        return {"id": self.id, "channel": self.channel, "name": self.name, "email": self.email, "phone": self.phone}


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(String(32), index=True)
    customer_id: Mapped[str] = mapped_column(String(32), index=True)
    channel: Mapped[str] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)  # open | waiting_staff | waiting_customer | resolved | closed
    ai_active: Mapped[bool] = mapped_column(Boolean, default=True)
    assignee_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    priority: Mapped[str] = mapped_column(String(8), default="normal")  # low | normal | high
    subject: Mapped[str | None] = mapped_column(Text, nullable=True)
    handoff_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    unsure_count: Mapped[int] = mapped_column(Integer, default=0)
    staff_replied: Mapped[bool] = mapped_column(Boolean, default=False)
    first_response_s: Mapped[float | None] = mapped_column(Float, nullable=True)
    csat: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1..5
    csat_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict:
        return {
            "id": self.id, "customer_id": self.customer_id, "channel": self.channel, "status": self.status, "ai_active": self.ai_active,
            "assignee_user_id": self.assignee_user_id, "priority": self.priority, "subject": self.subject,
            "handoff_reason": self.handoff_reason, "csat": self.csat, "csat_comment": self.csat_comment,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
        }


class SupportMessage(Base):
    __tablename__ = "support_messages"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    ticket_id: Mapped[str] = mapped_column(String(32), index=True)
    sender: Mapped[str] = mapped_column(String(16))  # customer | ai | staff | system | note (internal, never shown to customer)
    staff_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    body: Mapped[str] = mapped_column(Text)
    meta: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)  # sources, confidence, delivery status
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self, public: bool = False) -> dict:
        d = {"id": self.id, "sender": self.sender, "body": self.body, "created_at": self.created_at.isoformat() if self.created_at else None}
        if not public:
            d["staff_user_id"] = self.staff_user_id
            d["meta"] = self.meta or {}
        return d


class SupportEscalation(Base):
    """A handed-over ticket sent to the owner/admin's own chat (WhatsApp, Telegram or the STEER app).
    The admin replies there; STEER relays the answer to the customer and reports back."""

    __tablename__ = "support_escalations"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(String(32), index=True)
    ticket_id: Mapped[str] = mapped_column(String(32), index=True)
    code: Mapped[str] = mapped_column(String(8), index=True)  # e.g. K7M4, shown as #K7M4
    channel: Mapped[str] = mapped_column(String(16))
    target: Mapped[str] = mapped_column(String(64))  # admin phone / chat id ("" for app)
    status: Mapped[str] = mapped_column(String(16), default="active", index=True)  # active | closed
    sent_message_ids: Mapped[list[str]] = mapped_column(JSON, default=list)  # ids of messages sent to the admin
    answers: Mapped[int] = mapped_column(Integer, default=0)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_answer_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict:
        return {"id": self.id, "ticket_id": self.ticket_id, "code": "#" + self.code, "channel": self.channel, "status": self.status,
                "answers": self.answers, "reason": self.reason, "created_at": self.created_at.isoformat() if self.created_at else None}
