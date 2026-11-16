"""Tests for Engine 8: steer.documents."""

from __future__ import annotations

import base64
import sys
from pathlib import Path

import pytest

from steer.documents.service import (
    chunk_text,
    delete_document,
    ingest_document,
    search_documents,
)
from tests.conftest import USER, reply, tool_call


class _FailingEmbedGateway:
    async def embed(self, *args, **kwargs):
        raise RuntimeError("embed endpoint offline")


@pytest.mark.asyncio
async def test_documents_storage_chunking_search_and_keyword_fallback(app, tmp_path, monkeypatch):
    storage_root = tmp_path / "doc_store"
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(storage_root))

    # Boundary chunking sanity
    sample = ("Paragraph one about quarterly budgets and expenses.\n" * 8).strip()
    slices = chunk_text(sample, chunk_size=120, overlap=20)
    assert len(slices) >= 3
    assert all(len(s.content) <= 120 for s in slices)

    # Path traversal filename gets safely contained inside storage_root
    md_text = (
        "# Apartment Lease Terms\n\n"
        "Monthly rent is $1,850 due on the first of each month.\n"
        "Notice period for lease renewal or termination is 60 days prior to expiration.\n"
    ).encode("utf-8")

    async with app.db.session_factory() as session:
        doc = await ingest_document(
            session,
            "../evil_user",
            "../../etc/lease_agreement.md",
            md_text,
            storage_dir=storage_root,
            chunk_size=140,
            overlap=20,
            gateway=app.gateway,
        )
        from steer import storage

        assert doc.storage_path.startswith("store://documents/")
        assert ".." not in doc.storage_path
        assert await storage.read(doc.storage_path) == md_text
        assert doc.chunk_count >= 1

        # Hybrid vector + keyword search
        hits = await search_documents(
            session,
            "../evil_user",
            "notice period lease termination",
            gateway=app.gateway,
        )
        assert len(hits) >= 1
        assert hits[0].match_type in ("hybrid", "vector")
        assert "60 days" in hits[0].chunk.content

        # Cross-user isolation
        assert await search_documents(session, "other-user", "lease renewal", gateway=app.gateway) == []

        # Keyword fallback when embed gateway fails
        kw_hits = await search_documents(
            session,
            "../evil_user",
            "monthly rent",
            gateway=_FailingEmbedGateway(),
        )
        assert len(kw_hits) >= 1
        assert kw_hits[0].match_type == "keyword"

        # Deleting removes DB record AND stored object
        assert await delete_document(session, "../evil_user", doc.id) is True
        assert await storage.read(doc.storage_path) is None


@pytest.mark.asyncio
async def test_documents_pdf_is_optional_and_lazy(app, tmp_path, monkeypatch):
    # Attempting PDF ingestion without pypdf/pymupdf fails explicitly without crashing startup
    monkeypatch.setitem(sys.modules, "pypdf", None)
    monkeypatch.setitem(sys.modules, "fitz", None)
    async with app.db.session_factory() as session:
        with pytest.raises(RuntimeError) as exc_info:
            await ingest_document(
                session,
                USER,
                "manual.pdf",
                b"%PDF-1.4\n%fake",
                storage_dir=tmp_path / "pdf_store",
            )
        assert "pypdf" in str(exc_info.value).lower() or "pymupdf" in str(exc_info.value).lower()

    # With pypdf restored, invalid PDF bytes raise a clean ValueError (mapped to HTTP 400)
    monkeypatch.undo()
    async with app.db.session_factory() as session:
        with pytest.raises((ValueError, RuntimeError)):
            await ingest_document(
                session,
                USER,
                "manual.pdf",
                b"%PDF-1.4\n%fake",
                storage_dir=tmp_path / "pdf_store",
            )


@pytest.mark.asyncio
async def test_documents_tools_and_api(client, app, fake_gateway, tmp_path, monkeypatch):
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path / "api_docs"))

    b64_payload = base64.b64encode(
        b"Dental insurance policy #DN-992 covers two preventive cleanings per year."
    ).decode("ascii")

    up = await client.post(
        "/v1/documents",
        json={"filename": "insurance.txt", "content": b64_payload, "encoding": "base64"},
    )
    assert up.status_code == 201
    doc_id = up.json()["id"]
    assert up.json()["chunk_count"] == 1

    listed = (await client.get("/v1/documents")).json()
    assert len(listed) == 1 and listed[0]["id"] == doc_id

    search_res = (await client.get("/v1/documents/search", params={"q": "preventive cleanings"})).json()
    assert search_res["count"] == 1
    assert "DN-992" in search_res["hits"][0]["content"]

    # Agent tool documents_search
    fake_gateway.script = [
        reply(tool_calls=[tool_call("documents_search", {"query": "dental insurance cleanings"}, "d1")]),
        reply("Your dental plan covers two preventive cleanings per year."),
    ]
    run_res = await app.runtime.run(USER, "Check how many dental cleanings my insurance covers")
    assert run_res.status == "completed"
    assert "cleanings" in (run_res.output or "").lower()

    deleted = await client.delete(f"/v1/documents/{doc_id}")
    assert deleted.status_code == 200


@pytest.mark.asyncio
async def test_documents_g3_size_page_char_and_chunk_limits(client, app, tmp_path, monkeypatch):
    """Verify G3 size, PDF page, extracted-char, and chunk-count bounds."""
    import types

    from steer.documents import service as doc_service
    from steer.documents.service import DocumentTooLargeError, MAX_DOCUMENT_BYTES

    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path / "limit_docs"))

    # 1. Multipart upload > 25 MiB -> HTTP 413
    oversized = b"x" * (MAX_DOCUMENT_BYTES + 1)
    up_big = await client.post(
        "/v1/documents/upload",
        files={"file": ("huge.txt", oversized, "text/plain")},
    )
    assert up_big.status_code == 413

    # 2. JSON UTF-8 / base64 upload exceeding patched MAX_DOCUMENT_BYTES -> HTTP 413
    monkeypatch.setattr(doc_service, "MAX_DOCUMENT_BYTES", 64)
    up_json_utf8 = await client.post(
        "/v1/documents",
        json={"filename": "note.txt", "content": "A" * 100, "encoding": "utf-8"},
    )
    assert up_json_utf8.status_code == 413

    big_b64 = base64.b64encode(b"B" * 100).decode("ascii")
    up_json_b64 = await client.post(
        "/v1/documents",
        json={"filename": "note.txt", "content": big_b64, "encoding": "base64"},
    )
    assert up_json_b64.status_code == 413

    # 3. Chunk count & extracted chars limits
    monkeypatch.setattr(doc_service, "MAX_CHUNKS", 3)
    with pytest.raises(DocumentTooLargeError):
        chunk_text("Word " * 200, chunk_size=50, overlap=0)

    monkeypatch.setattr(doc_service, "MAX_DOCUMENT_BYTES", 1024 * 1024)
    monkeypatch.setattr(doc_service, "MAX_CHUNKS", 5000)
    monkeypatch.setattr(doc_service, "MAX_EXTRACTED_CHARS", 50)
    async with app.db.session_factory() as session:
        with pytest.raises(DocumentTooLargeError):
            await ingest_document(session, USER, "dense.txt", b"C" * 100, storage_dir=tmp_path / "limit_docs")

    # 4. PDF page count limit
    monkeypatch.setattr(doc_service, "MAX_EXTRACTED_CHARS", 100_000)
    monkeypatch.setattr(doc_service, "MAX_PDF_PAGES", 2)

    class _FakePage:
        def extract_text(self):
            return "Page text"

    class _FakeReader:
        def __init__(self, _stream):
            self.pages = [_FakePage(), _FakePage(), _FakePage()]

    fake_pypdf = types.SimpleNamespace(PdfReader=_FakeReader)
    monkeypatch.setitem(sys.modules, "pypdf", fake_pypdf)
    async with app.db.session_factory() as session:
        with pytest.raises(DocumentTooLargeError):
            await ingest_document(session, USER, "many.pdf", b"%PDF-1.4\n%", storage_dir=tmp_path / "limit_docs")



@pytest.mark.asyncio
async def test_documents_g4_download_endpoint_owner_isolation_and_r2_roundtrip(app, client, tmp_path):
    from steer import storage
    from steer.documents.models import DocumentRecord
    from tests.test_storage import FakeS3

    # 1. R2 object store roundtrip + safe Content-Disposition & nosniff header via HTTP download
    fake_s3 = FakeS3()
    prev_backend = storage.backend()
    storage.set_backend(storage.R2Backend("acct", "ak", "sk", "steer-files", client=fake_s3))
    try:
        up = await client.post(
            "/v1/documents/upload",
            files={"file": ('evil"name\r\n.txt', b"<h1>Hello</h1>", "text/html")},
        )
        assert up.status_code == 201
        doc_id = up.json()["id"]
        assert len(fake_s3.objects) == 1
        async with app.db.session_factory() as s:
            from steer.documents.service import get_document

            db_doc = await get_document(s, USER, doc_id)
            assert db_doc is not None and db_doc.storage_path.startswith("store://documents/")
            assert await get_document(s, "other-user", doc_id) is None

        dl = await client.get(f"/v1/documents/{doc_id}/content")
        assert dl.status_code == 200
        assert dl.content == b"<h1>Hello</h1>"
        assert dl.headers.get("x-content-type-options") == "nosniff"
        disp = dl.headers.get("content-disposition", "")
        assert disp.startswith("attachment; filename=")
        assert "\r" not in disp and "\n" not in disp

        assert (await client.get("/v1/documents/does-not-exist/content")).status_code == 404

        assert (await client.delete(f"/v1/documents/{doc_id}")).status_code == 200
        assert len(fake_s3.objects) == 0
    finally:
        storage.set_backend(prev_backend)

    # 2. Legacy local disk path remains readable via GET /v1/documents/{id}/content
    legacy_file = tmp_path / "legacy_note.txt"
    legacy_file.write_bytes(b"Legacy local content")
    async with app.db.session_factory() as s:
        legacy_rec = DocumentRecord(
            user_id=USER,
            filename="legacy_note.txt",
            mime_type="text/plain",
            extension=".txt",
            storage_path=str(legacy_file),
            size_bytes=20,
            sha256="1" * 64,
            status="indexed",
            chunk_count=0,
        )
        s.add(legacy_rec)
        await s.commit()
        legacy_id = legacy_rec.id

    dl_legacy = await client.get(f"/v1/documents/{legacy_id}/content")
    assert dl_legacy.status_code == 200
    assert dl_legacy.content == b"Legacy local content"
