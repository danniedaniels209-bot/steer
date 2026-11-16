"""Business logic for safe local storage, extraction, chunking, embeddings, and document search."""

from __future__ import annotations

import hashlib
import io
import logging
import math
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer import storage
from steer.db import new_id, utcnow
from steer.documents.models import DocumentChunk, DocumentRecord

logger = logging.getLogger(__name__)

_TEXT_EXTENSIONS = frozenset({".txt", ".md", ".markdown", ".csv", ".json", ".log"})
_AUDIO_EXTENSIONS = frozenset({".wav", ".mp3", ".m4a", ".ogg", ".flac", ".webm", ".opus"})
_IMAGE_EXTENSIONS = frozenset({".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff"})
_MEDIA_EXTENSIONS = _AUDIO_EXTENSIONS | _IMAGE_EXTENSIONS
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
_TOKEN_RE = re.compile(r"[a-z0-9]+")

MAX_DOCUMENT_BYTES = 25 * 1024 * 1024
MAX_PDF_PAGES = 200
MAX_EXTRACTED_CHARS = 2_000_000
MAX_CHUNKS = 5000


class DocumentTooLargeError(ValueError):
    """Raised when an uploaded document or extracted payload exceeds resource limits."""


@dataclass(frozen=True)
class TextSlice:
    index: int
    content: str
    char_start: int
    char_end: int


@dataclass(frozen=True)
class DocumentSearchHit:
    chunk: DocumentChunk
    document: DocumentRecord | None
    score: float
    match_type: str  # "hybrid", "vector", or "keyword"


def default_storage_dir() -> Path:
    return Path(os.environ.get("STEER_DOCUMENTS_DIR", "./data/documents"))


def _safe_segment(raw: str, *, fallback: str = "file") -> str:
    base = Path(raw).name
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    return cleaned[:120] or fallback


def _extract_pdf_text(data: bytes) -> str:
    """Lazily import optional PDF libraries without making them required dependencies."""
    try:
        import pypdf  # type: ignore[import-not-found]
    except ModuleNotFoundError:
        pypdf = None
    if pypdf is not None:
        try:
            reader = pypdf.PdfReader(io.BytesIO(data))
            if len(reader.pages) > MAX_PDF_PAGES:
                raise DocumentTooLargeError(f"PDF exceeds maximum page limit ({MAX_PDF_PAGES}).")
            parts: list[str] = []
            total_chars = 0
            for page in reader.pages:
                txt = page.extract_text() or ""
                total_chars += len(txt)
                if total_chars > MAX_EXTRACTED_CHARS:
                    raise DocumentTooLargeError(f"Extracted PDF text exceeds {MAX_EXTRACTED_CHARS} character limit.")
                parts.append(txt)
            return "\n\n".join(parts).strip()
        except DocumentTooLargeError:
            raise
        except Exception as exc:
            raise ValueError(f"Not a valid PDF file: {exc}") from exc

    try:
        import fitz  # type: ignore[import-not-found]
    except ModuleNotFoundError as exc:
        raise RuntimeError(
            "PDF extraction requires optional 'pypdf' or 'pymupdf' package. Only .txt/.md are built-in."
        ) from exc
    try:
        doc = fitz.open(stream=data, filetype="pdf")
        try:
            if len(doc) > MAX_PDF_PAGES:
                raise DocumentTooLargeError(f"PDF exceeds maximum page limit ({MAX_PDF_PAGES}).")
            parts = []
            total_chars = 0
            for page in doc:
                txt = page.get_text("text") or ""
                total_chars += len(txt)
                if total_chars > MAX_EXTRACTED_CHARS:
                    raise DocumentTooLargeError(f"Extracted PDF text exceeds {MAX_EXTRACTED_CHARS} character limit.")
                parts.append(txt)
            return "\n\n".join(parts).strip()
        finally:
            doc.close()
    except DocumentTooLargeError:
        raise
    except Exception as exc:
        raise ValueError(f"Not a valid PDF file: {exc}") from exc


def _extract_office_text(ext: str, data: bytes) -> str:
    """Word and Excel text (python-docx / openpyxl). Refuses zip bombs before parsing."""
    import zipfile

    try:
        if sum(i.file_size for i in zipfile.ZipFile(io.BytesIO(data)).infolist()) > 150_000_000:
            raise ValueError("Office file is too large when unpacked.")
    except zipfile.BadZipFile as exc:
        raise ValueError("Not a valid Office file.") from exc
    if ext == ".docx":
        from docx import Document

        d = Document(io.BytesIO(data))
        parts = [p.text for p in d.paragraphs if p.text.strip()]
        for t in d.tables:
            for row in t.rows:
                parts.append(" | ".join(c.text.strip() for c in row.cells))
        return "\n".join(parts).strip()
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    lines, count = [], 0
    for ws in wb.worksheets:
        lines.append(f"## {ws.title}")
        for row in ws.iter_rows(values_only=True):
            if any(v is not None for v in row):
                lines.append(" | ".join("" if v is None else str(v) for v in row))
                count += 1
                if count >= 20000:
                    break
    wb.close()
    return "\n".join(lines).strip()


def extract_text(filename: str, data: bytes) -> str:
    """Extract UTF-8 text from built-in .txt/.md files, or lazily from PDFs.

    Audio and image uploads are accepted as binary media without initial text extraction
    so downstream engines (`voice`, `ocr`) can transcribe or scan them.
    """
    if len(data) > MAX_DOCUMENT_BYTES:
        raise DocumentTooLargeError(f"Document exceeds {MAX_DOCUMENT_BYTES // (1024 * 1024)} MiB upload limit.")
    ext = Path(filename).suffix.lower() or ".txt"
    if ext in _TEXT_EXTENSIONS:
        out = data.decode("utf-8", errors="replace").strip()
    elif ext == ".pdf":
        out = _extract_pdf_text(data)
    elif ext in (".docx", ".xlsx"):
        out = _extract_office_text(ext, data)
    elif ext in _MEDIA_EXTENSIONS:
        return ""
    else:
        raise ValueError(f"Unsupported document format '{ext}'. Supported built-in formats: .txt, .md (and optional .pdf).")
    if len(out) > MAX_EXTRACTED_CHARS:
        raise DocumentTooLargeError(f"Extracted text exceeds {MAX_EXTRACTED_CHARS} character limit.")
    return out


def chunk_text(text: str, *, chunk_size: int = 800, overlap: int = 120) -> list[TextSlice]:
    """Split text into overlapping chunks preferring clean word/line boundaries."""
    clean = text.strip()
    if not clean:
        return []
    if len(clean) > MAX_EXTRACTED_CHARS:
        raise DocumentTooLargeError(f"Text exceeds {MAX_EXTRACTED_CHARS} character limit.")
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("overlap must satisfy 0 <= overlap < chunk_size")

    slices: list[TextSlice] = []
    start = 0
    n = len(clean)
    idx = 0

    while start < n:
        if len(slices) >= MAX_CHUNKS:
            raise DocumentTooLargeError(f"Document exceeds maximum chunk limit ({MAX_CHUNKS}).")
        end = min(n, start + chunk_size)
        if end < n:
            split_at = clean.rfind("\n", start + chunk_size // 2, end)
            if split_at == -1:
                split_at = clean.rfind(" ", start + chunk_size // 2, end)
            if split_at != -1 and split_at > start:
                end = split_at

        piece = clean[start:end].strip()
        if piece:
            slices.append(TextSlice(index=idx, content=piece, char_start=start, char_end=end))
            idx += 1

        if end >= n:
            break
        start = max(start + 1, end - overlap)

    return slices


async def _embed_batch(
    gateway: Any | None,
    texts: list[str],
    *,
    input_type: str,
) -> tuple[list[list[float]] | None, str | None]:
    if gateway is None or not texts:
        return None, None
    try:
        res = await gateway.embed(texts, model="embed", input_type=input_type)
        vectors = getattr(res, "vectors", None) or []
        if len(vectors) == len(texts) and all(isinstance(v, list) and len(v) > 0 for v in vectors):
            model_name = getattr(res, "model", None) or "embed"
            return [[float(x) for x in vec] for vec in vectors], str(model_name)
    except Exception as exc:
        logger.warning("Document embedding failed; falling back to keyword search: %s", exc)
    return None, None


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def _keyword_score(query: str, text: str) -> float:
    q_clean = query.strip().lower()
    if not q_clean:
        return 0.0
    t_lower = text.lower()
    q_tokens = set(_TOKEN_RE.findall(q_clean))
    t_tokens = set(_TOKEN_RE.findall(t_lower))
    overlap = len(q_tokens & t_tokens) / max(len(q_tokens), 1) if q_tokens else 0.0
    phrase_bonus = 0.25 if q_clean in t_lower else 0.0
    return min(1.0, overlap + phrase_bonus)


async def ingest_document(
    session: AsyncSession,
    user_id: str,
    filename: str,
    data: bytes,
    *,
    mime_type: str | None = None,
    storage_dir: str | Path | None = None,
    chunk_size: int = 800,
    overlap: int = 120,
    gateway: Any | None = None,
) -> DocumentRecord:
    """Save file to safe local storage, extract text, chunk, optionally embed, and persist to DB."""
    if not filename or not data:
        raise ValueError("Document filename and content cannot be empty.")
    if len(data) > MAX_DOCUMENT_BYTES:
        raise DocumentTooLargeError(f"Document exceeds {MAX_DOCUMENT_BYTES // (1024 * 1024)} MiB upload limit.")

    doc_id = new_id()
    orig_name = Path(filename).name
    ext = Path(orig_name).suffix.lower() or ".txt"
    storage_key = storage.safe_key("documents", user_id, f"{doc_id}_{orig_name}")

    text = extract_text(orig_name, data)
    slices = chunk_text(text, chunk_size=chunk_size, overlap=overlap)

    sha = hashlib.sha256(data).hexdigest()
    now = utcnow()
    inferred_mime = mime_type or (
        "text/markdown"
        if ext in (".md", ".markdown")
        else (
            "application/pdf"
            if ext == ".pdf"
            else (f"audio/{ext.lstrip('.')}" if ext in _AUDIO_EXTENSIONS else (f"image/{ext.lstrip('.')}" if ext in _IMAGE_EXTENSIONS else "text/plain"))
        )
    )
    storage_ref = await storage.put(storage_key, data, content_type=inferred_mime)
    doc_status = "indexed" if slices else ("stored_media" if ext in _MEDIA_EXTENSIONS else "empty")

    doc = DocumentRecord(
        id=doc_id,
        user_id=user_id,
        filename=orig_name,
        mime_type=inferred_mime,
        extension=ext,
        storage_path=storage_ref,
        size_bytes=len(data),
        sha256=sha,
        status=doc_status,
        chunk_count=len(slices),
        created_at=now,
        updated_at=now,
    )
    session.add(doc)

    vectors_all: list[list[float] | None] = [None] * len(slices)
    embed_model: str | None = None
    if slices and gateway is not None:
        batch_size = 16
        for start in range(0, len(slices), batch_size):
            batch = slices[start : start + batch_size]
            vecs, model_name = await _embed_batch(gateway, [s.content for s in batch], input_type="passage")
            if vecs is None:
                break
            embed_model = model_name
            for offset, vec in enumerate(vecs):
                vectors_all[start + offset] = vec

    for idx, sl in enumerate(slices):
        session.add(
            DocumentChunk(
                user_id=user_id,
                document_id=doc.id,
                chunk_index=sl.index,
                content=sl.content,
                char_start=sl.char_start,
                char_end=sl.char_end,
                embedding=vectors_all[idx],
                embedding_model=embed_model if vectors_all[idx] is not None else None,
                created_at=now,
            )
        )

    await session.commit()
    await session.refresh(doc)
    return doc


async def get_document(session: AsyncSession, user_id: str, document_id: str) -> DocumentRecord | None:
    stmt = select(DocumentRecord).where(DocumentRecord.user_id == user_id, DocumentRecord.id == document_id)
    return (await session.execute(stmt)).scalars().first()


async def list_documents(session: AsyncSession, user_id: str, *, limit: int = 100) -> list[DocumentRecord]:
    stmt = (
        select(DocumentRecord)
        .where(DocumentRecord.user_id == user_id)
        .order_by(DocumentRecord.created_at.desc())
        .limit(max(1, limit))
    )
    return list((await session.execute(stmt)).scalars().all())


async def read_document_bytes(doc: DocumentRecord) -> bytes | None:
    """Read raw document bytes from object/local storage (supporting legacy disk paths)."""
    return await storage.read(doc.storage_path)


async def delete_document(session: AsyncSession, user_id: str, document_id: str) -> bool:
    doc = await get_document(session, user_id, document_id)
    if doc is None:
        return False
    storage_ref = doc.storage_path
    await session.execute(
        delete(DocumentChunk).where(DocumentChunk.user_id == user_id, DocumentChunk.document_id == document_id)
    )
    await session.execute(
        delete(DocumentRecord).where(DocumentRecord.user_id == user_id, DocumentRecord.id == document_id)
    )
    await session.commit()
    await storage.delete(storage_ref)
    return True


async def search_documents(
    session: AsyncSession,
    user_id: str,
    query: str,
    *,
    document_id: str | None = None,
    limit: int = 5,
    min_score: float = 0.05,
    gateway: Any | None = None,
) -> list[DocumentSearchHit]:
    """Search uploaded document chunks via vector similarity with automatic keyword fallback."""
    stmt = select(DocumentChunk).where(DocumentChunk.user_id == user_id)
    if document_id is not None:
        stmt = stmt.where(DocumentChunk.document_id == document_id)
    chunks = list((await session.execute(stmt)).scalars().all())
    if not chunks:
        return []

    has_vectors = any(bool(c.embedding) for c in chunks)
    query_vec: list[float] | None = None
    if has_vectors and query.strip() and gateway is not None:
        vecs, _ = await _embed_batch(gateway, [query], input_type="query")
        if vecs:
            query_vec = vecs[0]

    doc_rows = await list_documents(session, user_id, limit=500)
    docs_by_id = {d.id: d for d in doc_rows}

    hits: list[DocumentSearchHit] = []
    for ch in chunks:
        kw = _keyword_score(query, ch.content)
        if query_vec and ch.embedding and len(query_vec) == len(ch.embedding):
            vec_sim = max(0.0, _cosine_similarity(query_vec, ch.embedding))
            score = 0.8 * vec_sim + 0.2 * kw
            match_type = "hybrid" if kw > 0 else "vector"
        else:
            score = kw
            match_type = "keyword"
        if score >= min_score:
            hits.append(
                DocumentSearchHit(
                    chunk=ch,
                    document=docs_by_id.get(ch.document_id),
                    score=round(score, 4),
                    match_type=match_type,
                )
            )

    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[: max(1, limit)]
