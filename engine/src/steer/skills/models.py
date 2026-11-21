"""Skill table."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class AgentSkill(Base):
    __tablename__ = "agent_skills"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_skill_user_name"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    name: Mapped[str] = mapped_column(String(40))  # slash-command name: lowercase letters, digits, hyphens
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(300))  # when to use it (shown to STEER in every run)
    instructions: Mapped[str] = mapped_column(Text)  # how to do the job (loaded with skill_use)
    tools: Mapped[list | None] = mapped_column(JSON, nullable=True)  # optional: tools this skill expects
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[str] = mapped_column(String(16), default="user")  # user | steer
    uses: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self, full: bool = True) -> dict:
        d = {"id": self.id, "name": self.name, "title": self.title, "description": self.description,
             "enabled": bool(self.enabled), "created_by": self.created_by, "uses": self.uses or 0,
             "command": f"/{self.name}", "tools": self.tools or [],
             "created_at": self.created_at.isoformat() if self.created_at else None,
             "updated_at": self.updated_at.isoformat() if self.updated_at else None}
        if full:
            d["instructions"] = self.instructions
        return d
