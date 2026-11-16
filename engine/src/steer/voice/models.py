"""SQLAlchemy model for stored voice transcriptions."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class VoiceTranscript(Base):
    __tablename__ = "voice_transcripts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    document_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    backend: Mapped[str] = mapped_column(String(64), default="unknown")
    language: Mapped[str | None] = mapped_column(String(32), nullable=True)
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    text: Mapped[str] = mapped_column(Text, default="")
    metadata_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self) -> dict:
        import json

        meta = None
        if self.metadata_json:
            try:
                meta = json.loads(self.metadata_json)
            except json.JSONDecodeError:
                meta = None
        return {
            "id": self.id,
            "document_id": self.document_id,
            "filename": self.filename,
            "backend": self.backend,
            "language": self.language,
            "duration_seconds": self.duration_seconds,
            "size_bytes": self.size_bytes,
            "text": self.text,
            "metadata": meta,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
