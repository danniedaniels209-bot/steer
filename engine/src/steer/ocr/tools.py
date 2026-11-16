"""Agent tools for the OCR engine."""

from __future__ import annotations

import base64
import binascii
from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from .backends import OcrBackendError, OcrBackendUnavailableError


def register_tools(registry: ToolRegistry, app: Any) -> None:
    @registry.tool(
        "ocr_scan",
        (
            "Run OCR on an uploaded image document (by document_id) or base64 image payload, extract structured "
            "receipt/document fields (merchant, date, total, line items), index text into documents, and optionally "
            "record a finance expense."
        ),
        {
            "type": "object",
            "properties": {
                "document_id": {"type": "string"},
                "image_base64": {"type": "string"},
                "filename": {"type": "string"},
                "scan_kind": {"type": "string", "enum": ["receipt", "document", "auto"]},
                "prompt": {"type": "string"},
                "create_expense": {"type": "boolean"},
                "category": {"type": "string"},
                "save_to_documents": {"type": "boolean"},
            },
        },
        permission=Permission.AUTO,
        engine="ocr",
    )
    async def ocr_scan(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        eng = ctx.app.engines["ocr"]
        scan_kind = args.get("scan_kind") or "receipt"
        create_expense = bool(args.get("create_expense", False))
        save_to_documents = bool(args.get("save_to_documents", True))
        try:
            if args.get("document_id"):
                return await eng.scan_document(
                    ctx.session,
                    ctx.user_id,
                    args["document_id"],
                    scan_kind=scan_kind,
                    prompt=args.get("prompt"),
                    save_to_documents=save_to_documents,
                    create_expense=create_expense,
                    category=args.get("category"),
                )
            if args.get("image_base64"):
                try:
                    raw = base64.b64decode(args["image_base64"], validate=True)
                except binascii.Error as exc:
                    raise ToolInputError(f"Invalid image_base64: {exc}") from exc
                return await eng.scan_bytes(
                    ctx.session,
                    ctx.user_id,
                    raw,
                    filename=args.get("filename") or "scan.png",
                    scan_kind=scan_kind,
                    prompt=args.get("prompt"),
                    save_to_documents=save_to_documents,
                    create_expense=create_expense,
                    category=args.get("category"),
                )
            raise ToolInputError("Provide either 'document_id' or 'image_base64'")
        except (ValueError, OcrBackendUnavailableError, OcrBackendError) as exc:
            raise ToolInputError(str(exc)) from exc
