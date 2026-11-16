"""Tests for Engine 12: steer.ocr."""

from __future__ import annotations

import json

from steer.documents.service import ingest_document, search_documents
from steer.finance.service import list_expenses
from steer.ocr.backends import (
    GatewayVisionOcrBackend,
    OcrBackendUnavailableError,
    PaddleOcrBackend,
    TesseractOcrBackend,
)
from tests.conftest import USER, reply, tool_call

_TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0\x00\x00"
    b"\x03\x01\x01\x00\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82"
)


async def test_local_paddle_and_tesseract_backends_and_parser():
    receipt_lines = [
        "Green Grocer Market",
        "Date: 2026-11-10",
        "Organic Apples $4.50",
        "2 x Almond Milk $3.25",
        "Subtotal $7.75",
        "Tax $0.62",
        "TOTAL $8.37",
    ]

    class _FakePaddle:
        def ocr(self, path: str):
            return [[[[[0, 0]], (ln, 0.98)] for ln in receipt_lines]]

    paddle = PaddleOcrBackend(ocr_factory=lambda: _FakePaddle())
    p_res = await paddle.extract(_TINY_PNG, filename="receipt.png")
    assert p_res.backend == "paddleocr"
    assert p_res.structured["merchant"] == "Green Grocer Market"
    assert p_res.structured["date"] == "2026-11-10"
    assert p_res.structured["currency"] == "USD"
    assert p_res.structured["total_cents"] == 837
    assert len(p_res.structured["line_items"]) == 2
    assert p_res.structured["line_items"][1]["quantity"] == 2

    tess = TesseractOcrBackend(ocr_fn=lambda b: "\n".join(receipt_lines))
    t_res = await tess.extract(_TINY_PNG, filename="receipt.png")
    assert t_res.backend == "tesseract"
    assert t_res.structured["total_cents"] == 837
    assert t_res.structured["merchant"] == "Green Grocer Market"


async def test_gateway_vision_fallback_multipart_finance_documents_and_tool(
    app, client, fake_gateway, tmp_path, monkeypatch
):
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path))

    class _MissingLocal:
        name = "local-missing"

        async def extract(self, *args, **kwargs):
            raise OcrBackendUnavailableError("local OCR not installed")

    app.engines["ocr"].set_backends([_MissingLocal(), GatewayVisionOcrBackend(app.gateway)])

    vision_json = json.dumps(
        {
            "raw_text": "Blue Bottle Coffee\n2026-11-11\nMatcha Latte $6.25\nCroissant $4.50\nTOTAL $10.75",
            "merchant": "Blue Bottle Coffee",
            "date": "2026-11-11",
            "currency": "USD",
            "total": "10.75",
            "line_items": [
                {"description": "Matcha Latte", "quantity": 1, "amount": "6.25"},
                {"description": "Croissant", "quantity": 1, "amount": "4.50"},
            ],
        }
    )
    fake_gateway.script = [reply(vision_json)]

    # Multipart upload + feed into BOTH finance and documents
    resp = await client.post(
        "/v1/ocr/scan",
        files={"file": ("coffee_receipt.png", _TINY_PNG, "image/png")},
        data={"scan_kind": "receipt", "create_expense": "true", "save_to_documents": "true"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["scan"]["merchant"] == "Blue Bottle Coffee"
    assert data["scan"]["total_cents"] == 1075
    assert data["scan"]["backend"].startswith("gateway-vision:")
    assert data["expense"]["amount_cents"] == 1075
    assert data["ocr_text_document_id"]

    # Verify image_url base64 reached gateway
    last_msg = fake_gateway.calls[-1]["messages"][0]["content"]
    assert any(p.get("type") == "image_url" for p in last_msg)

    # Check finance + documents actually recorded it
    async with app.db.session_factory() as s:
        exps = await list_expenses(s, USER, limit=10)
        assert len(exps) == 1
        assert exps[0].merchant == "Blue Bottle Coffee"
        assert exps[0].amount_cents == 1075
        assert exps[0].source == "ocr"

        hits = await search_documents(s, USER, "Matcha Latte", gateway=app.gateway)
        assert hits and "Matcha Latte" in hits[0].chunk.content

    # Upload an image document first and scan it via agent tool `ocr_scan`
    async with app.db.session_factory() as s:
        img_doc = await ingest_document(
            s,
            USER,
            "lecture_whiteboard.png",
            _TINY_PNG,
            mime_type="image/png",
        )
        await s.commit()

    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "ocr_scan",
                    {"document_id": img_doc.id, "scan_kind": "document", "save_to_documents": True},
                    "ocr1",
                )
            ]
        ),
        reply('{"raw_text": "Photosynthesis equations and light reactions", "merchant": null, "date": null, "currency": "USD", "total": null, "line_items": []}'),
        reply("Scanned the whiteboard image and saved searchable text."),
    ]
    run_res = await app.runtime.run(USER, f"Scan document {img_doc.id}", mode="interactive")
    assert run_res.status == "completed"
    assert run_res.tool_calls and "scan" in str(run_res.tool_calls)

    r_scans = await client.get("/v1/ocr/scans")
    assert r_scans.status_code == 200
    assert r_scans.json()["count"] == 2
    scan_id = r_scans.json()["scans"][0]["id"]
    r_one = await client.get(f"/v1/ocr/scans/{scan_id}")
    assert r_one.status_code == 200


async def test_ocr_g4_upload_limit_and_r2_storage_scan_document(app, client, monkeypatch):
    import steer.ocr.api as ocr_api
    from steer import storage
    from steer.documents.service import ingest_document
    from steer.ocr.backends import OcrExtraction
    from tests.test_storage import FakeS3

    monkeypatch.setattr(ocr_api, "MAX_IMAGE_BYTES", 16)
    oversize = await client.post(
        "/v1/ocr/scan",
        files={"file": ("big.png", b"B" * 32, "image/png")},
    )
    assert oversize.status_code == 413

    fake_s3 = FakeS3()
    prev_backend = storage.backend()
    storage.set_backend(storage.R2Backend("acct", "ak", "sk", "steer-files", client=fake_s3))
    try:
        class _R2FakeBackend:
            name = "fake_ocr"

            async def extract(self, image_bytes, **kwargs):
                return OcrExtraction(raw_text="Total 19.99", backend=self.name)

        app.engines["ocr"].set_backends([_R2FakeBackend()])
        async with app.db.session_factory() as s:
            img_doc = await ingest_document(s, USER, "r2_receipt.png", _TINY_PNG, mime_type="image/png")
            await s.commit()
        assert img_doc.storage_path.startswith("store://documents/")

        r = await client.post(
            "/v1/ocr/scan",
            data={"document_id": img_doc.id, "scan_kind": "receipt", "save_to_documents": "true"},
        )
        assert r.status_code == 200
        assert r.json()["scan"]["raw_text"] == "Total 19.99"
        # Both image upload and extracted *_ocr.txt companion are stored in R2
        assert len(fake_s3.objects) == 2
    finally:
        storage.set_backend(prev_backend)
