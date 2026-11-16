"""OCR backend interfaces (PaddleOCR, Tesseract, and Gateway Vision fallback) + receipt field parser."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import shutil
import tempfile
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Protocol

from steer.finance.service import parse_money_to_cents
from steer.llm.types import Priority


class OcrBackendError(RuntimeError):
    """Base error for OCR backends."""


class OcrBackendUnavailableError(OcrBackendError):
    """Raised when an OCR backend is unavailable in the current environment."""


@dataclass
class OcrExtraction:
    raw_text: str
    backend: str
    structured: dict[str, Any] = field(default_factory=dict)
    confidence: float | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class OcrBackend(Protocol):
    name: str

    async def extract(
        self,
        image_bytes: bytes,
        *,
        filename: str = "image.png",
        mime_type: str | None = None,
        scan_kind: str = "receipt",
        prompt: str | None = None,
    ) -> OcrExtraction: ...


_DATE_RE = re.compile(
    r"\b(20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d{2})\b"
)
_TOTAL_LINE_RE = re.compile(
    r"(?:grand\s+total|amount\s+due|total\s+due|balance\s+due|total)\s*[:\-]?\s*([$€£₦]?)\s*([0-9]+(?:[.,][0-9]{1,2})?)",
    re.IGNORECASE,
)
_ITEM_LINE_RE = re.compile(
    r"^(?:(\d+)\s*[xX*]\s+)?([A-Za-z0-9][A-Za-z0-9 &/'.,\-]{1,60}?)\s+([$€£₦]?)\s*([0-9]+\.[0-9]{2})\s*$"
)
_IGNORE_ITEM_KEYWORDS = ("subtotal", "sub-total", "sub total", "tax", "vat", "total", "change", "cash", "card", "visa", "mastercard", "balance", "tip")


def _detect_currency(text: str) -> str:
    if "EUR" in text or "€" in text:
        return "EUR"
    if "GBP" in text or "£" in text:
        return "GBP"
    if "NGN" in text or "₦" in text:
        return "NGN"
    if "KES" in text:
        return "KES"
    return "USD"


def _normalize_date_str(raw: str | None) -> str | None:
    if not raw:
        return None
    s = raw.strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%d/%m/%Y", "%m-%d-%Y"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return s


def parse_structured_fields(raw_text: str, *, scan_kind: str = "receipt") -> dict[str, Any]:
    """Deterministically parse merchant, date, currency, total_cents, and line items from OCR text."""
    lines = [ln.strip() for ln in (raw_text or "").splitlines() if ln.strip()]
    currency = _detect_currency(raw_text or "")

    merchant: str | None = None
    for ln in lines[:5]:
        lower = ln.lower()
        if any(tok in lower for tok in ("receipt", "invoice", "welcome", "thank you")):
            continue
        if re.search(r"[A-Za-z]{2,}", ln) and not re.match(r"^\d+[-/]\d+", ln):
            merchant = ln[:120]
            break

    receipt_date: str | None = None
    m_date = _DATE_RE.search(raw_text or "")
    if m_date:
        receipt_date = _normalize_date_str(m_date.group(1))

    total_cents: int | None = None
    subtotal_cents: int | None = None
    tax_cents: int | None = None
    line_items: list[dict[str, Any]] = []

    for ln in lines:
        lower = ln.lower()
        if "subtotal" in lower or "sub total" in lower or "sub-total" in lower:
            nums = re.findall(r"([0-9]+\.[0-9]{2})", ln)
            if nums:
                subtotal_cents = parse_money_to_cents(nums[-1])
            continue
        if re.search(r"\b(?:tax|vat)\b", lower):
            nums = re.findall(r"([0-9]+\.[0-9]{2})", ln)
            if nums:
                tax_cents = parse_money_to_cents(nums[-1])
            continue

        m_tot = _TOTAL_LINE_RE.search(ln)
        if m_tot:
            if m_tot.group(1):
                currency = _detect_currency(m_tot.group(1))
            total_cents = parse_money_to_cents(m_tot.group(2).replace(",", "."))
            continue

        if any(k in lower for k in _IGNORE_ITEM_KEYWORDS):
            continue

        m_item = _ITEM_LINE_RE.match(ln)
        if m_item:
            qty = int(m_item.group(1)) if m_item.group(1) else 1
            desc = m_item.group(2).strip()
            amt_str = m_item.group(4)
            amt_cents = parse_money_to_cents(amt_str)
            if m_item.group(3):
                currency = _detect_currency(m_item.group(3))
            line_items.append(
                {
                    "description": desc,
                    "quantity": qty,
                    "amount": amt_str,
                    "amount_cents": amt_cents,
                }
            )

    if total_cents is None and line_items:
        total_cents = sum(int(it["amount_cents"]) for it in line_items)

    return {
        "scan_kind": scan_kind,
        "merchant": merchant,
        "date": receipt_date,
        "currency": currency,
        "total_cents": total_cents,
        "total": f"{total_cents / 100:.2f}" if total_cents is not None else None,
        "subtotal_cents": subtotal_cents,
        "tax_cents": tax_cents,
        "line_items": line_items,
    }


def _mime_from_filename(filename: str, mime_type: str | None) -> str:
    if mime_type and mime_type.startswith("image/"):
        return mime_type
    ext = Path(filename or "image.png").suffix.lower()
    if ext in {".jpg", ".jpeg"}:
        return "image/jpeg"
    if ext == ".webp":
        return "image/webp"
    if ext == ".gif":
        return "image/gif"
    return "image/png"


class PaddleOcrBackend:
    """Local OCR backend using optional `paddleocr`."""

    name = "paddleocr"

    def __init__(self, *, lang: str = "en", ocr_factory: Callable[[], Any] | None = None) -> None:
        self.lang = lang
        self._ocr_factory = ocr_factory
        self._ocr: Any = None

    def _get_ocr(self) -> Any:
        if self._ocr is not None:
            return self._ocr
        if self._ocr_factory is not None:
            self._ocr = self._ocr_factory()
            return self._ocr
        try:
            from paddleocr import PaddleOCR  # type: ignore[import-not-found]
        except ImportError as exc:
            raise OcrBackendUnavailableError("paddleocr is not installed") from exc
        self._ocr = PaddleOCR(use_angle_cls=True, lang=self.lang)
        return self._ocr

    def _extract_sync(self, image_bytes: bytes, *, filename: str, scan_kind: str) -> OcrExtraction:
        ocr = self._get_ocr()
        suffix = Path(filename or "image.png").suffix or ".png"
        fd, tmp_path = tempfile.mkstemp(prefix="steer_paddle_", suffix=suffix)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(image_bytes)
            raw_res = ocr.ocr(tmp_path)
        finally:
            Path(tmp_path).unlink(missing_ok=True)

        lines: list[str] = []
        confidences: list[float] = []
        if isinstance(raw_res, str):
            lines = raw_res.splitlines()
        elif isinstance(raw_res, list):
            for page in raw_res:
                if not page:
                    continue
                if isinstance(page, list):
                    for det in page:
                        if isinstance(det, (list, tuple)) and len(det) >= 2 and isinstance(det[1], (list, tuple)):
                            txt = str(det[1][0]).strip()
                            if txt:
                                lines.append(txt)
                            if len(det[1]) > 1 and isinstance(det[1][1], (int, float)):
                                confidences.append(float(det[1][1]))
                        elif isinstance(det, str):
                            lines.append(det)
        raw_text = "\n".join(lines).strip()
        structured = parse_structured_fields(raw_text, scan_kind=scan_kind)
        avg_conf = (sum(confidences) / len(confidences)) if confidences else None
        return OcrExtraction(raw_text=raw_text, backend=self.name, structured=structured, confidence=avg_conf)

    async def extract(
        self,
        image_bytes: bytes,
        *,
        filename: str = "image.png",
        mime_type: str | None = None,
        scan_kind: str = "receipt",
        prompt: str | None = None,
    ) -> OcrExtraction:
        if not image_bytes:
            raise OcrBackendError("Image payload is empty")
        return await asyncio.to_thread(self._extract_sync, image_bytes, filename=filename, scan_kind=scan_kind)


class TesseractOcrBackend:
    """Local OCR backend using optional `pytesseract`+`Pillow` or `tesseract` CLI."""

    name = "tesseract"

    def __init__(
        self,
        *,
        lang: str = "eng",
        tesseract_bin: str | None = None,
        ocr_fn: Callable[[bytes], str] | None = None,
    ) -> None:
        self.lang = lang
        self.tesseract_bin = tesseract_bin or shutil.which("tesseract")
        self._ocr_fn = ocr_fn

    def _extract_python_sync(self, image_bytes: bytes, scan_kind: str) -> OcrExtraction:
        if self._ocr_fn is not None:
            raw_text = self._ocr_fn(image_bytes).strip()
            return OcrExtraction(
                raw_text=raw_text,
                backend=self.name,
                structured=parse_structured_fields(raw_text, scan_kind=scan_kind),
            )
        try:
            import io
            import pytesseract  # type: ignore[import-not-found]
            from PIL import Image  # type: ignore[import-not-found]
        except ImportError:
            raise OcrBackendUnavailableError("pytesseract/PIL unavailable")
        img = Image.open(io.BytesIO(image_bytes))
        raw_text = pytesseract.image_to_string(img, lang=self.lang).strip()
        return OcrExtraction(
            raw_text=raw_text,
            backend=self.name,
            structured=parse_structured_fields(raw_text, scan_kind=scan_kind),
        )

    async def extract(
        self,
        image_bytes: bytes,
        *,
        filename: str = "image.png",
        mime_type: str | None = None,
        scan_kind: str = "receipt",
        prompt: str | None = None,
    ) -> OcrExtraction:
        if not image_bytes:
            raise OcrBackendError("Image payload is empty")
        try:
            return await asyncio.to_thread(self._extract_python_sync, image_bytes, scan_kind)
        except OcrBackendUnavailableError:
            if not self.tesseract_bin:
                raise OcrBackendUnavailableError("Tesseract is not installed")
            suffix = Path(filename or "image.png").suffix or ".png"
            fd, tmp_path = tempfile.mkstemp(prefix="steer_tess_", suffix=suffix)
            try:
                with os.fdopen(fd, "wb") as f:
                    f.write(image_bytes)
                proc = await asyncio.create_subprocess_exec(
                    self.tesseract_bin,
                    tmp_path,
                    "stdout",
                    "-l",
                    self.lang,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                stdout, stderr = await proc.communicate()
                if proc.returncode != 0:
                    raise OcrBackendError(f"Tesseract failed: {stderr.decode('utf-8', errors='replace')[:200]}")
                raw_text = stdout.decode("utf-8", errors="replace").strip()
                return OcrExtraction(
                    raw_text=raw_text,
                    backend=self.name,
                    structured=parse_structured_fields(raw_text, scan_kind=scan_kind),
                )
            finally:
                Path(tmp_path).unlink(missing_ok=True)


class GatewayVisionOcrBackend:
    """Vision LLM fallback via app.gateway for receipts and document images."""

    name = "gateway-vision"

    def __init__(self, gateway: Any, *, model: str | None = None) -> None:
        self.gateway = gateway
        self.model = model

    def _pick_model(self) -> str:
        if self.model:
            return self.model
        for alias in ("vision", "ocr", "smart", "fast"):
            try:
                if hasattr(self.gateway, "resolve"):
                    self.gateway.resolve(alias)
                return alias
            except Exception:
                continue
        return "smart"

    async def extract(
        self,
        image_bytes: bytes,
        *,
        filename: str = "image.png",
        mime_type: str | None = None,
        scan_kind: str = "receipt",
        prompt: str | None = None,
    ) -> OcrExtraction:
        if self.gateway is None:
            raise OcrBackendUnavailableError("LLM gateway is not available for OCR vision fallback")
        if not image_bytes:
            raise OcrBackendError("Image payload is empty")

        mime = _mime_from_filename(filename, mime_type)
        b64 = base64.b64encode(image_bytes).decode("ascii")
        instruction = (
            f"Perform OCR on this {scan_kind} image. Return ONLY valid JSON with keys: "
            '{"raw_text": str, "merchant": str|null, "date": "YYYY-MM-DD"|null, '
            '"currency": "USD"|..., "total": "0.00"|null, '
            '"line_items": [{"description": str, "quantity": int, "amount": "0.00"}]}.'
        )
        if prompt:
            instruction += f" Extra hint: {prompt}"

        model_alias = self._pick_model()
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": instruction},
                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
                ],
            }
        ]
        try:
            res = await self.gateway.chat(
                messages,
                model=model_alias,
                priority=Priority.INTERACTIVE,
            )
        except Exception as exc:
            raise OcrBackendUnavailableError(f"Gateway vision OCR failed: {exc}") from exc

        content = (res.content or "").strip()
        if not content:
            raise OcrBackendError("Gateway vision OCR returned empty output")

        cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\n?", "", content)
        cleaned = re.sub(r"\n?```$", "", cleaned).strip()
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError:
            parsed = None

        if isinstance(parsed, dict):
            raw_text = str(parsed.get("raw_text") or content)
            fallback_struct = parse_structured_fields(raw_text, scan_kind=scan_kind)
            total_raw = parsed.get("total")
            total_cents = parsed.get("total_cents")
            if total_cents is None and total_raw is not None:
                try:
                    total_cents = parse_money_to_cents(str(total_raw))
                except ValueError:
                    total_cents = fallback_struct.get("total_cents")
            if total_cents is None:
                total_cents = fallback_struct.get("total_cents")

            items_out: list[dict[str, Any]] = []
            for item in parsed.get("line_items") or []:
                if not isinstance(item, dict):
                    continue
                amt = item.get("amount")
                amt_cents = item.get("amount_cents")
                if amt_cents is None and amt is not None:
                    try:
                        amt_cents = parse_money_to_cents(str(amt))
                    except ValueError:
                        amt_cents = 0
                items_out.append(
                    {
                        "description": str(item.get("description") or "Item"),
                        "quantity": int(item.get("quantity") or 1),
                        "amount": str(amt) if amt is not None else f"{(amt_cents or 0) / 100:.2f}",
                        "amount_cents": int(amt_cents or 0),
                    }
                )
            if not items_out:
                items_out = fallback_struct.get("line_items", [])

            structured = {
                "scan_kind": scan_kind,
                "merchant": parsed.get("merchant") or fallback_struct.get("merchant"),
                "date": _normalize_date_str(parsed.get("date")) or fallback_struct.get("date"),
                "currency": str(parsed.get("currency") or fallback_struct.get("currency") or "USD").upper(),
                "total_cents": total_cents,
                "total": f"{total_cents / 100:.2f}" if total_cents is not None else None,
                "line_items": items_out,
            }
        else:
            raw_text = content
            structured = parse_structured_fields(raw_text, scan_kind=scan_kind)

        return OcrExtraction(
            raw_text=raw_text,
            backend=f"{self.name}:{getattr(res, 'provider', 'gateway')}",
            structured=structured,
            metadata={"model": getattr(res, "model", model_alias)},
        )
