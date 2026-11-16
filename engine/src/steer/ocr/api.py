"""FastAPI router for /v1/ocr."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service
from .backends import OcrBackendError, OcrBackendUnavailableError

router = APIRouter(prefix="/v1/ocr", tags=["ocr"])

MAX_IMAGE_BYTES = 15 * 1024 * 1024
_UPLOAD_CHUNK_SIZE = 1024 * 1024


async def _read_bounded_upload(file: UploadFile, max_bytes: int | None = None) -> bytes:
    limit = MAX_IMAGE_BYTES if max_bytes is None else max_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(_UPLOAD_CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(
                status_code=413,
                detail=f"Image upload exceeds maximum allowed size of {limit} bytes.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/scan")
async def scan_image_route(
    file: UploadFile | None = File(None),
    document_id: str | None = Form(None),
    scan_kind: str = Form("receipt"),
    prompt: str | None = Form(None),
    create_expense: bool = Form(False),
    save_to_documents: bool = Form(True),
    category: str | None = Form(None),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    eng = app.engines["ocr"]
    try:
        if file is not None:
            data = await _read_bounded_upload(file)
            out = await eng.scan_bytes(
                s,
                user,
                data,
                filename=file.filename or "upload.png",
                mime_type=file.content_type,
                scan_kind=scan_kind,
                prompt=prompt,
                save_to_documents=save_to_documents,
                create_expense=create_expense,
                category=category,
            )
            await s.commit()
            return out
        if document_id:
            out = await eng.scan_document(
                s,
                user,
                document_id,
                scan_kind=scan_kind,
                prompt=prompt,
                save_to_documents=save_to_documents,
                create_expense=create_expense,
                category=category,
            )
            await s.commit()
            return out
        raise HTTPException(status_code=400, detail="Either multipart image 'file' or 'document_id' is required")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except OcrBackendUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except OcrBackendError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/scans")
async def list_scans_route(
    limit: int = Query(20, ge=1, le=100),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = await service.list_scans(s, user, limit=limit)
    return {"scans": [r.to_dict() for r in rows], "count": len(rows)}


@router.get("/scans/{scan_id}")
async def get_scan_route(
    scan_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rec = await service.get_scan(s, user, scan_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="OCR scan not found")
    return {"scan": rec.to_dict()}
