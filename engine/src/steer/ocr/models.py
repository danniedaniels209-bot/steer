"""SQLAlchemy model for OCR scan records."""

from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow


class OcrScan(Base):
    __tablename__ = "ocr_scans"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    document_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    expense_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    backend: Mapped[str] = mapped_column(String(64), default="unknown")
    scan_kind: Mapped[str] = mapped_column(String(32), default="receipt")
    raw_text: Mapped[str] = mapped_column(Text, default="")
    merchant: Mapped[str | None] = mapped_column(String(256), nullable=True)
    total_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="USD")
    receipt_date: Mapped[str | None] = mapped_column(String(64), nullable=True)
    structured_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self) -> dict:
        structured = None
        if self.structured_json:
            try:
                structured = json.loads(self.structured_json)
            except json.JSONDecodeError:
                structured = None
        return {
            "id": self.id,
            "document_id": self.document_id,
            "expense_id": self.expense_id,
            "filename": self.filename,
            "backend": self.backend,
            "scan_kind": self.scan_kind,
            "raw_text": self.raw_text,
            "merchant": self.merchant,
            "total_cents": self.total_cents,
            "currency": self.currency,
            "receipt_date": self.receipt_date,
            "structured": structured,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
