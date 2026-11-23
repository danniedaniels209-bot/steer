"""HTTP API router for document upload, listing, semantic search, and deletion."""

from __future__ import annotations

import base64
import binascii
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.documents.models import DocumentRecord
from steer.documents.service import (
    DocumentTooLargeError,
    MAX_DOCUMENT_BYTES,
    delete_document,
    get_document,
    ingest_document,
    list_documents,
    read_document_bytes,
    search_documents,
)

_UPLOAD_READ_CHUNK = 64 * 1024


async def _read_bounded_upload(file: UploadFile, max_bytes: int = MAX_DOCUMENT_BYTES) -> bytes:
    """Read an UploadFile in bounded chunks, rejecting oversized streams with 413 before full RAM buffering."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(_UPLOAD_READ_CHUNK)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                413,
                f"Document exceeds {max_bytes // (1024 * 1024)} MiB upload limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)

router = APIRouter(prefix="/v1/documents", tags=["documents"])


class DocumentUploadIn(BaseModel):
    filename: str
    content: str
    encoding: str = "utf-8"  # "utf-8" | "base64"
    mime_type: str | None = None
    chunk_size: int = Field(default=800, ge=100, le=4000)
    overlap: int = Field(default=120, ge=0, le=1000)


def _doc_out(doc: DocumentRecord) -> dict[str, Any]:
    return {
        "id": doc.id,
        "filename": doc.filename,
        "mime_type": doc.mime_type,
        "extension": doc.extension,
        "size_bytes": doc.size_bytes,
        "sha256": doc.sha256,
        "status": doc.status,
        "chunk_count": doc.chunk_count,
        "created_at": doc.created_at,
        "updated_at": doc.updated_at,
    }


@router.get("/search")
async def documents_search(
    q: str = Query(..., min_length=1),
    document_id: str | None = None,
    limit: int = Query(default=5, ge=1, le=50),
    min_score: float = Query(default=0.05, ge=0.0, le=1.0),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    hits = await search_documents(
        s,
        user,
        q,
        document_id=document_id,
        limit=limit,
        min_score=min_score,
        gateway=app.gateway,
    )
    return {
        "query": q,
        "count": len(hits),
        "hits": [
            {
                "document_id": h.chunk.document_id,
                "filename": h.document.filename if h.document else None,
                "chunk_index": h.chunk.chunk_index,
                "score": h.score,
                "match_type": h.match_type,
                "content": h.chunk.content,
            }
            for h in hits
        ],
    }


@router.get("")
async def documents_list(
    limit: int = Query(default=100, ge=1, le=500),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    docs = await list_documents(s, user, limit=limit)
    return [_doc_out(d) for d in docs]


@router.post("", status_code=201)
async def documents_upload(
    body: DocumentUploadIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    enc = body.encoding.strip().lower()
    if enc == "utf-8":
        if len(body.content) > MAX_DOCUMENT_BYTES:
            raise HTTPException(413, f"Document exceeds {MAX_DOCUMENT_BYTES // (1024 * 1024)} MiB upload limit.")
        raw = body.content.encode("utf-8")
    elif enc == "base64":
        if len(body.content) > ((MAX_DOCUMENT_BYTES * 4) // 3) + 16:
            raise HTTPException(413, f"Document exceeds {MAX_DOCUMENT_BYTES // (1024 * 1024)} MiB upload limit.")
        try:
            raw = base64.b64decode(body.content, validate=True)
        except binascii.Error as exc:
            raise HTTPException(400, f"Invalid base64 content: {exc}") from exc
    else:
        raise HTTPException(400, f"Unsupported encoding '{body.encoding}'. Expected 'utf-8' or 'base64'.")

    if len(raw) > MAX_DOCUMENT_BYTES:
        raise HTTPException(413, f"Document exceeds {MAX_DOCUMENT_BYTES // (1024 * 1024)} MiB upload limit.")

    try:
        doc = await ingest_document(
            s,
            user,
            body.filename,
            raw,
            mime_type=body.mime_type,
            chunk_size=body.chunk_size,
            overlap=body.overlap,
            gateway=app.gateway,
        )
    except DocumentTooLargeError as exc:
        raise HTTPException(413, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(501, str(exc)) from exc
    return _doc_out(doc)


@router.post("/upload", status_code=201)
async def documents_upload_multipart(
    file: UploadFile = File(...),
    chunk_size: int = Form(default=800, ge=100, le=4000),
    overlap: int = Form(default=120, ge=0, le=1000),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    raw = await _read_bounded_upload(file, max_bytes=MAX_DOCUMENT_BYTES)
    try:
        doc = await ingest_document(
            s,
            user,
            file.filename or "upload.bin",
            raw,
            mime_type=file.content_type,
            chunk_size=chunk_size,
            overlap=overlap,
            gateway=app.gateway,
        )
    except DocumentTooLargeError as exc:
        raise HTTPException(413, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(501, str(exc)) from exc
    return _doc_out(doc)


@router.get("/{document_id}")
async def documents_get(
    document_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    doc = await get_document(s, user, document_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    return _doc_out(doc)


def _safe_download_filename(raw: str | None) -> str:
    base = Path(raw or "document").name
    clean = re.sub(r"[^A-Za-z0-9._ -]+", "_", base).strip(" .")
    return clean or "document"


@router.get("/{document_id}/content")
async def documents_download(
    document_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    doc = await get_document(s, user, document_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    raw = await read_document_bytes(doc)
    if raw is None:
        raise HTTPException(404, "Document content not found")
    safe_name = _safe_download_filename(doc.filename)
    raw_mime = (doc.mime_type or "application/octet-stream").strip().lower()
    if any(tok in raw_mime for tok in ("html", "svg", "javascript", "xml", "android.package", "x-msdownload", "x-sh")):
        raw_mime = "application/octet-stream"
    return Response(
        content=raw,
        media_type=raw_mime,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{document_id}")
async def documents_delete(
    document_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_document(s, user, document_id)
    if not deleted:
        raise HTTPException(404, "Document not found")
    return {"deleted": True, "id": document_id}
