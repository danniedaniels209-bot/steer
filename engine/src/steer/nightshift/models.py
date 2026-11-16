"""SQLAlchemy models for resumable overnight orchestration, budgets, tasks, and fair round-robin state."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

CYCLE_STATUSES = ("planning", "running", "budget_exhausted", "completed", "paused")
TASK_STATUSES = ("pending", "running", "completed", "waiting_answer", "budget_deferred", "failed", "skipped")


class NightshiftConfig(Base):
    """Per-user nightshift window, timezone, and step/AI-call budget configuration."""

    __tablename__ = "nightshift_configs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    window_start_hour: Mapped[int | None] = mapped_column(Integer, nullable=True)
    window_end_hour: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_tasks_per_night: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    max_steps_per_task: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    max_ai_calls_per_night: Mapped[int] = mapped_column(Integer, default=12, nullable=False)
    max_rpm: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    focus_areas: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "enabled": self.enabled,
            "timezone": self.timezone,
            "window_start_hour": self.window_start_hour,
            "window_end_hour": self.window_end_hour,
            "max_tasks_per_night": self.max_tasks_per_night,
            "max_steps_per_task": self.max_steps_per_task,
            "max_ai_calls_per_night": self.max_ai_calls_per_night,
            "max_rpm": self.max_rpm,
            "focus_areas": list(self.focus_areas or []),
            "last_run_at": self.last_run_at.isoformat() if self.last_run_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class NightshiftCycle(Base):
    """Resumable per-user overnight cycle tracking progress and AI call budget."""

    __tablename__ = "nightshift_cycles"
    __table_args__ = (UniqueConstraint("user_id", "night_key", name="uq_nightshift_user_night"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    night_key: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="planning", index=True, nullable=False)
    tasks_planned: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tasks_completed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tasks_failed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tasks_waiting: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ai_calls_used: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ai_calls_budget: Mapped[int] = mapped_column(Integer, default=12, nullable=False)
    step_budget_per_task: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    signals_snapshot: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    summary_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "night_key": self.night_key,
            "timezone": self.timezone,
            "status": self.status,
            "tasks_planned": self.tasks_planned,
            "tasks_completed": self.tasks_completed,
            "tasks_failed": self.tasks_failed,
            "tasks_waiting": self.tasks_waiting,
            "ai_calls_used": self.ai_calls_used,
            "ai_calls_budget": self.ai_calls_budget,
            "step_budget_per_task": self.step_budget_per_task,
            "signals_snapshot": dict(self.signals_snapshot or {}),
            "summary_text": self.summary_text,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "finished_at": self.finished_at.isoformat() if self.finished_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class NightshiftTask(Base):
    """Single unit of overnight background preparation work, checkpointed for restart resumability."""

    __tablename__ = "nightshift_tasks"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    cycle_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    task_key: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    goal: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[int] = mapped_column(Integer, default=2, index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_attempts: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    checkpoint_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    context_data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    blocked_question_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    agent_run_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    approvals_created: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    result_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "cycle_id": self.cycle_id,
            "task_key": self.task_key,
            "kind": self.kind,
            "title": self.title,
            "goal": self.goal,
            "priority": self.priority,
            "status": self.status,
            "attempts": self.attempts,
            "max_attempts": self.max_attempts,
            "checkpoint_note": self.checkpoint_note,
            "context_data": dict(self.context_data or {}),
            "blocked_question_id": self.blocked_question_id,
            "agent_run_id": self.agent_run_id,
            "approvals_created": list(self.approvals_created or []),
            "result_summary": self.result_summary,
            "last_error": self.last_error,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "finished_at": self.finished_at.isoformat() if self.finished_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class NightshiftSchedulerState(Base):
    """Singleton state persisting the fair round-robin user cursor across restarts."""

    __tablename__ = "nightshift_scheduler_state"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
