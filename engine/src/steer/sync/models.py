"""SQLAlchemy models for per-user change log and row version tracking."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Integer, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class SyncChange(Base):
    """Append-only ordered change log entry for incremental phone pull."""

    __tablename__ = "sync_changes"

    seq: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    table_name: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    row_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    op: Mapped[str] = mapped_column(String(16), nullable=False)  # upsert | delete
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    client_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        ts = self.client_updated_at or self.created_at
        return {
            "seq": self.seq,
            "table": self.table_name,
            "row_id": self.row_id,
            "op": self.op,
            "version": self.version,
            "payload": self.payload or {},
            "client_id": self.client_id,
            "updated_at": ts.isoformat() if ts else None,
        }


class SyncRowState(Base):
    """Current server version and canonical hash per synced (user_id, table_name, row_id)."""

    __tablename__ = "sync_row_states"
    __table_args__ = (
        UniqueConstraint("user_id", "table_name", "row_id", name="uq_sync_row_state_user_table_row"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    table_name: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    row_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_seq: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
