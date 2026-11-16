"""Saved message drafts. Confirmed sending queues through steer.outbound.

mark_sent is a local state helper retained for injected test/custom delivery adapters;
it does not contact any provider. The production send tool uses the outbound engine.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class Draft(Base):
    __tablename__ = "message_drafts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    channel: Mapped[str] = mapped_column(String(32), default="email")  # email | sms | telegram | note
    recipient: Mapped[str | None] = mapped_column(String(256), nullable=True)
    subject: Mapped[str | None] = mapped_column(Text, nullable=True)
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="draft", index=True)  # draft | sent | discarded
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "channel": self.channel,
            "recipient": self.recipient,
            "subject": self.subject,
            "body": self.body,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


async def create_draft(s: AsyncSession, user_id: str, body: str, channel: str = "email", recipient: str | None = None, subject: str | None = None) -> Draft:
    d = Draft(user_id=user_id, channel=channel, recipient=recipient, subject=subject, body=body)
    s.add(d)
    await s.flush()
    return d


async def list_drafts(s: AsyncSession, user_id: str, status: str | None = "draft", limit: int = 50) -> list[Draft]:
    qy = select(Draft).where(Draft.user_id == user_id)
    if status:
        qy = qy.where(Draft.status == status)
    return list((await s.scalars(qy.order_by(Draft.created_at.desc()).limit(max(1, min(limit, 200))))).all())


async def mark_sent(s: AsyncSession, user_id: str, draft_id: str) -> Draft | None:
    d = await s.get(Draft, draft_id)
    if d is None or d.user_id != user_id:
        return None
    if d.status == "sent":
        return d
    d.status, d.sent_at = "sent", utcnow()
    return d
