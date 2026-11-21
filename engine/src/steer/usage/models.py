"""Database models for per-user tool usage counts and Today pinning preferences.

Privacy rules:
- Stores only (user_id, tool_key, count, score, last_used_at) and per-user pinning preferences.
- Never stores user content, prompts, arguments, or parameters.
- Excluded from per-user admin views; admins can only query aggregated counts across all users with no user IDs.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, utcnow


class ToolUsage(Base):
    __tablename__ = "tool_usage"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tool_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    last_used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self, *, effective_score: float | None = None) -> dict:
        return {
            "key": self.tool_key,
            "tool_key": self.tool_key,
            "count": int(self.count),
            "score": round(float(effective_score if effective_score is not None else self.score), 4),
            "last_used_at": self.last_used_at.isoformat() if self.last_used_at else None,
        }


class ToolUsagePreference(Base):
    __tablename__ = "tool_usage_preferences"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    adaptive_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    manual_pins: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict:
        return {
            "adaptive_enabled": bool(self.adaptive_enabled),
            "manual_pins": list(self.manual_pins or []),
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
