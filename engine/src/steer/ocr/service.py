"""OCR service: run local/gateway extraction, persist scans, feed finance expenses and documents."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.documents.service import get_document, ingest_document
from steer.finance.service import add_expense

from .backends import (
    GatewayVisionOcrBackend,
    OcrBackend,
    OcrBackendUnavailableError,
    PaddleOcrBackend,
    TesseractOcrBackend,
)
from .models import OcrScan


def _parse_receipt_dt(date_str: str | None) -> datetime | None:
    if not date_str:
        return None
    s = date_str.strip()
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        pass
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(s, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


async def scan_image(
    session: AsyncSession,
    user_id: str,
    image_bytes: bytes,
    *,
    filename: str = "image.png",
    mime_type: str | None = None,
    scan_kind: str = "receipt",
    prompt: str | None = None,
    document_id: str | None = None,
    save_to_documents: bool = True,
    create_expense: bool = False,
    category: str | None = None,
    ocr_backends: list[OcrBackend] | None = None,
    gateway: Any = None,
) -> dict[str, Any]:
    backends: list[OcrBackend] = (
        list(ocr_backends)
        if ocr_backends is not None
        else [
            PaddleOcrBackend(),
            TesseractOcrBackend(),
            GatewayVisionOcrBackend(gateway),
        ]
    )

    last_error: Exception | None = None
    extraction = None
    for backend in backends:
        try:
            extraction = await backend.extract(
                image_bytes,
                filename=filename,
                mime_type=mime_type,
                scan_kind=scan_kind,
                prompt=prompt,
            )
            break
        except OcrBackendUnavailableError as exc:
            last_error = exc
            continue

    if extraction is None:
        raise OcrBackendUnavailableError(str(last_error or "No OCR backend available"))

    struct = dict(extraction.structured or {})
    merchant = struct.get("merchant")
    total_cents = struct.get("total_cents")
    currency = str(struct.get("currency") or "USD").upper()
    receipt_date = struct.get("date")

    linked_doc_id = document_id
    ocr_text_doc_id: str | None = None
    if save_to_documents:
        if linked_doc_id is None:
            img_doc = await ingest_document(
                session,
                user_id,
                filename,
                image_bytes,
                mime_type=mime_type,
                gateway=gateway,
            )
            linked_doc_id = img_doc.id
        if extraction.raw_text.strip():
            text_doc = await ingest_document(
                session,
                user_id,
                f"{Path(filename).stem}_ocr.txt",
                extraction.raw_text.encode("utf-8"),
                mime_type="text/plain",
                gateway=gateway,
            )
            ocr_text_doc_id = text_doc.id

    expense_dict: dict[str, Any] | None = None
    expense_id: str | None = None
    if create_expense and total_cents is not None:
        items_summary = ", ".join(
            str(it.get("description") or "") for it in (struct.get("line_items") or [])[:4] if it.get("description")
        )
        desc = f"OCR receipt ({items_summary})" if items_summary else "OCR receipt scan"
        exp = await add_expense(
            session,
            user_id,
            merchant or "Scanned Receipt",
            int(total_cents),
            category=category,
            description=desc,
            entry_type="expense",
            currency=currency,
            spent_at=_parse_receipt_dt(receipt_date),
            source="ocr",
            gateway=gateway,
        )
        expense_id = exp.id
        expense_dict = {
            "id": exp.id,
            "merchant": exp.merchant,
            "amount_cents": exp.amount_cents,
            "currency": exp.currency,
            "category": exp.category,
            "spent_at": exp.spent_at.isoformat() if exp.spent_at else None,
        }

    scan = OcrScan(
        user_id=user_id,
        document_id=linked_doc_id,
        expense_id=expense_id,
        filename=filename,
        backend=extraction.backend,
        scan_kind=scan_kind,
        raw_text=extraction.raw_text,
        merchant=merchant,
        total_cents=int(total_cents) if total_cents is not None else None,
        currency=currency,
        receipt_date=receipt_date,
        structured_json=json.dumps({**struct, "ocr_text_document_id": ocr_text_doc_id}),
    )
    session.add(scan)
    await session.flush()

    out = {"scan": scan.to_dict()}
    if ocr_text_doc_id:
        out["ocr_text_document_id"] = ocr_text_doc_id
    if expense_dict:
        out["expense"] = expense_dict
    return out


async def scan_document(
    session: AsyncSession,
    user_id: str,
    document_id: str,
    *,
    scan_kind: str = "receipt",
    prompt: str | None = None,
    save_to_documents: bool = True,
    create_expense: bool = False,
    category: str | None = None,
    ocr_backends: list[OcrBackend] | None = None,
    gateway: Any = None,
) -> dict[str, Any]:
    doc = await get_document(session, user_id, document_id)
    if doc is None:
        raise ValueError("Document not found")
    from steer import storage

    image_bytes = await storage.read(doc.storage_path)
    if image_bytes is None:
        raise ValueError("Stored document file is missing in storage")
    return await scan_image(
        session,
        user_id,
        image_bytes,
        filename=doc.filename,
        mime_type=doc.mime_type,
        scan_kind=scan_kind,
        prompt=prompt,
        document_id=doc.id,
        save_to_documents=save_to_documents,
        create_expense=create_expense,
        category=category,
        ocr_backends=ocr_backends,
        gateway=gateway,
    )


async def list_scans(session: AsyncSession, user_id: str, *, limit: int = 20) -> list[OcrScan]:
    qy = select(OcrScan).where(OcrScan.user_id == user_id).order_by(OcrScan.created_at.desc()).limit(limit)
    return list((await session.scalars(qy)).all())


async def get_scan(session: AsyncSession, user_id: str, scan_id: str) -> OcrScan | None:
    rec = await session.get(OcrScan, scan_id)
    if rec is None or rec.user_id != user_id:
        return None
    return rec
