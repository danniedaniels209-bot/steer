"""OcrEngine: configures local PaddleOCR/Tesseract backends with gateway vision fallback."""

from __future__ import annotations

from typing import Any

from . import service
from .backends import (
    GatewayVisionOcrBackend,
    OcrBackend,
    PaddleOcrBackend,
    TesseractOcrBackend,
)


class OcrEngine:
    def __init__(self, app: Any) -> None:
        self.app = app
        self.backends: list[OcrBackend] = [
            PaddleOcrBackend(),
            TesseractOcrBackend(),
            GatewayVisionOcrBackend(getattr(app, "gateway", None)),
        ]

    def set_backends(self, backends: list[OcrBackend]) -> None:
        self.backends = list(backends)

    async def scan_bytes(
        self,
        session: Any,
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
    ) -> dict[str, Any]:
        return await service.scan_image(
            session,
            user_id,
            image_bytes,
            filename=filename,
            mime_type=mime_type,
            scan_kind=scan_kind,
            prompt=prompt,
            document_id=document_id,
            save_to_documents=save_to_documents,
            create_expense=create_expense,
            category=category,
            ocr_backends=self.backends,
            gateway=getattr(self.app, "gateway", None),
        )

    async def scan_document(
        self,
        session: Any,
        user_id: str,
        document_id: str,
        *,
        scan_kind: str = "receipt",
        prompt: str | None = None,
        save_to_documents: bool = True,
        create_expense: bool = False,
        category: str | None = None,
    ) -> dict[str, Any]:
        return await service.scan_document(
            session,
            user_id,
            document_id,
            scan_kind=scan_kind,
            prompt=prompt,
            save_to_documents=save_to_documents,
            create_expense=create_expense,
            category=category,
            ocr_backends=self.backends,
            gateway=getattr(self.app, "gateway", None),
        )


def build(app: Any) -> OcrEngine:
    return OcrEngine(app)
