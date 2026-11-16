"""Bounded MIME parsing. No HTML renderer, remote resources, archives or nested forwarded files."""
import re
from email import policy
from email.parser import BytesParser
from html.parser import HTMLParser
from pathlib import PurePosixPath

from .config import MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS, MAX_PARTS, MAX_RAW_BYTES, MAX_TEXT_CHARS

ALLOWED_EXTENSIONS = {".txt", ".md", ".markdown", ".csv", ".json", ".log", ".pdf", ".docx", ".xlsx",
                      ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff", ".wav", ".mp3", ".m4a", ".ogg", ".flac", ".webm", ".opus"}


class MimeError(ValueError):
    pass


class HTMLText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden = 0
        self.text = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head"):
            self.hidden += 1
        if not self.hidden and tag in ("br", "p", "div", "li", "tr"):
            self.text.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head"):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)


def clean(value, limit):
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", str(value or ""))[:limit]


def safe_filename(value, index):
    base = PurePosixPath(str(value or "").replace("\\", "/")).name
    return re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._")[-120:] or f"attachment-{index}.bin"


def parse(raw: bytes) -> dict:
    if not raw or len(raw) > MAX_RAW_BYTES:
        raise MimeError("invalid_size")
    # Reject pathological nesting before the stdlib recursive parser runs.
    if len(re.findall(rb"(?im)^content-type\s*:", raw)) > MAX_PARTS:
        raise MimeError("too_many_parts")
    try:
        message = BytesParser(policy=policy.default).parsebytes(raw)
        stack, parts = [(message, 0)], []
        while stack:
            part, depth = stack.pop()
            if depth > 20 or len(parts) >= MAX_PARTS:
                raise MimeError("too_many_parts")
            parts.append(part)
            if part.is_multipart() and part.get_content_type() != "message/rfc822":
                stack.extend((child, depth + 1) for child in reversed(part.get_payload()))
    except (RecursionError, TypeError, ValueError) as exc:
        raise MimeError("invalid_mime") from exc
    plain, html, attachments, warnings = [], [], [], []
    for part in parts:
        if part.is_multipart() and part.get_content_type() != "message/rfc822":
            continue
        name = part.get_filename()
        ctype = part.get_content_type()
        if ctype == "message/rfc822":
            warnings.append("nested_email_skipped")
            continue
        blob = part.get_payload(decode=True) or b""
        if name or part.get_content_disposition() == "attachment" or not ctype.startswith("text/"):
            name = safe_filename(name, len(attachments) + 1)
            if len(attachments) >= MAX_ATTACHMENTS:
                raise MimeError("too_many_attachments")
            if len(blob) > MAX_ATTACHMENT_BYTES:
                raise MimeError("attachment_too_large")
            if not blob or PurePosixPath(name).suffix.lower() not in ALLOWED_EXTENSIONS:
                warnings.append("unsupported_attachment_skipped")
                continue
            attachments.append({"filename": name, "mime_type": ctype, "data": blob})
        elif ctype in ("text/plain", "text/html"):
            try:
                text = blob.decode(part.get_content_charset() or "utf-8", errors="replace")
            except LookupError:
                text = blob.decode("utf-8", errors="replace")
            (plain if ctype == "text/plain" else html).append(text)
    body = "\n".join(plain)
    if not body and html:
        parser = HTMLText()
        parser.feed("\n".join(html))
        body = "".join(parser.text)
    if len(body) > MAX_TEXT_CHARS:
        warnings.append("body_truncated")
    return {"subject": clean(message.get("subject") or "(no subject)", 500),
            "sender": clean(message.get("from"), 320), "body": clean(body, MAX_TEXT_CHARS),
            "attachments": attachments, "warnings": sorted(set(warnings))}
