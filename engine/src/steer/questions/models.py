"""SQLAlchemy model for overnight/background uncertainty questions awaiting morning user answers."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

QUESTION_STATUSES = ("pending", "answered", "dismissed")


class PendingQuestion(Base):
    """A clarifying question queued by overnight/background work for the user's morning inbox."""

    __tablename__ = "pending_questions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    context: Mapped[str | None] = mapped_column(Text, nullable=True)
    options: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="general", index=True, nullable=False)
    priority: Mapped[str] = mapped_column(String(16), default="normal", nullable=False)
    source_engine: Mapped[str | None] = mapped_column(String(48), nullable=True)
    source_run_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_ref: Mapped[str | None] = mapped_column(String(160), nullable=True, index=True)
    resume_goal: Mapped[str | None] = mapped_column(Text, nullable=True)
    memory_category: Mapped[str] = mapped_column(String(32), default="preference", nullable=False)
    memory_tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True, nullable=False)
    answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    memory_item_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    resumed_run_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "question": self.question,
            "context": self.context,
            "options": list(self.options or []),
            "category": self.category,
            "priority": self.priority,
            "source_engine": self.source_engine,
            "source_run_id": self.source_run_id,
            "source_ref": self.source_ref,
            "resume_goal": self.resume_goal,
            "memory_category": self.memory_category,
            "memory_tags": list(self.memory_tags or []),
            "status": self.status,
            "answer": self.answer,
            "memory_item_id": self.memory_item_id,
            "resumed_run_id": self.resumed_run_id,
            "answered_at": self.answered_at.isoformat() if self.answered_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
