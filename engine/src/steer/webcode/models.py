"""Code projects: HTML, CSS and JavaScript files only."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class WebProject(Base):
    __tablename__ = "web_projects"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(400), default="")
    kind: Mapped[str] = mapped_column(String(16), default="app")  # game | learning | tool | app
    files: Mapped[dict] = mapped_column(JSON, default=dict)  # {"index.html": "...", "style.css": "...", "game.js": "..."}
    history: Mapped[list | None] = mapped_column(JSON, nullable=True)  # last versions of `files`, newest first (Undo)
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_by: Mapped[str] = mapped_column(String(16), default="user")  # user | steer
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self, with_files: bool = False) -> dict:
        d = {"id": self.id, "title": self.title, "description": self.description, "kind": self.kind,
             "version": self.version, "created_by": self.created_by, "file_names": sorted((self.files or {}).keys()),
             "size_bytes": sum(len(v.encode("utf-8")) for v in (self.files or {}).values()),
             "can_undo": bool(self.history), "created_at": self.created_at, "updated_at": self.updated_at}
        if with_files:
            d["files"] = dict(self.files or {})
        return d
