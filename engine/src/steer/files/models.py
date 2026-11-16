from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

MEDIA_TYPES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


class GeneratedFile(Base):
    """A PDF, Word or Excel file STEER made for the user (download it with GET /v1/files/{id}/download)."""

    __tablename__ = "generated_files"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(8), nullable=False)  # pdf | docx | xlsx
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    filename: Mapped[str] = mapped_column(String(200), nullable=False)
    storage_path: Mapped[str] = mapped_column(String(512), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    source: Mapped[str | None] = mapped_column(String(120), nullable=True)  # e.g. "quiz:<id>", "markdown", "web_tables"
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict:
        return {"id": self.id, "kind": self.kind, "title": self.title, "filename": self.filename, "size_bytes": self.size_bytes,
                "media_type": MEDIA_TYPES.get(self.kind), "source": self.source, "download": f"/v1/files/{self.id}/download",
                "created_at": self.created_at.isoformat() if self.created_at else None}
