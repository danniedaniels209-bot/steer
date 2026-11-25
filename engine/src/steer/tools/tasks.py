"""Tasks and reminders: the simplest user-owned data, used by the briefing and watchers."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    title: Mapped[str] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    priority: Mapped[int] = mapped_column(Integer, default=2)  # 1 high, 2 normal, 3 low
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)  # open | done | cancelled
    source: Mapped[str] = mapped_column(String(32), default="user")  # user | agent
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "notes": self.notes,
            "priority": self.priority,
            "due_at": self.due_at.isoformat() if self.due_at else None,
            "status": self.status,
            "source": self.source,
        }


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        from datetime import timezone

        dt = dt.replace(tzinfo=timezone.utc)
    return dt


async def create_task(s: AsyncSession, user_id: str, title: str, notes: str | None = None, priority: int = 2, due_at: str | None = None, source: str = "user") -> Task:
    t = Task(user_id=user_id, title=title.strip(), notes=notes, priority=int(priority), due_at=parse_dt(due_at), source=source)
    s.add(t)
    await s.flush()
    return t


async def list_tasks(s: AsyncSession, user_id: str, status: str | None = "open", due_before: datetime | None = None, limit: int = 100) -> list[Task]:
    qy = select(Task).where(Task.user_id == user_id)
    if status:
        qy = qy.where(Task.status == status)
    if due_before:
        qy = qy.where(Task.due_at.is_not(None), Task.due_at <= due_before)
    qy = qy.order_by(Task.due_at.is_(None), Task.due_at, Task.priority).limit(max(1, min(limit, 500)))
    return list((await s.scalars(qy)).all())


_UNSET = object()


async def update_task(s: AsyncSession, user_id: str, task_id: str, *, title: str | None = None, notes: object = _UNSET,
                      priority: int | None = None, due_at: object = _UNSET) -> Task | None:
    """Change a task the user owns: rename, reschedule (snooze) or re-prioritise. due_at/notes None clears them."""
    t = await s.get(Task, task_id)
    if t is None or t.user_id != user_id:
        return None
    if title is not None:
        if not title.strip():
            raise ValueError("title cannot be empty")
        t.title = title.strip()
    if notes is not _UNSET:
        t.notes = notes  # type: ignore[assignment]
    if priority is not None:
        t.priority = int(priority)
    if due_at is not _UNSET:
        t.due_at = parse_dt(due_at)  # type: ignore[arg-type]
    return t


async def cancel_task(s: AsyncSession, user_id: str, task_id: str) -> Task | None:
    t = await s.get(Task, task_id)
    if t is None or t.user_id != user_id:
        return None
    t.status = "cancelled"
    return t


async def complete_task(s: AsyncSession, user_id: str, task_id: str) -> Task | None:
    t = await s.get(Task, task_id)
    if t is None or t.user_id != user_id:
        return None
    t.status, t.completed_at = "done", utcnow()
    return t
