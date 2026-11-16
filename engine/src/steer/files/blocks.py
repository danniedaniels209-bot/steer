"""The document model shared by the PDF and DOCX renderers.

A document is a title plus a list of blocks. The AI (or a button form, or a converter) can send either
markdown (easiest) or blocks (exact control). Block types:

  {"type": "heading", "level": 1-3, "text": "..."}
  {"type": "paragraph", "text": "... **bold** *italic* `code` ..."}
  {"type": "bullets", "items": ["...", ...]}            {"type": "numbered", "items": [...]}
  {"type": "table", "headers": [...], "rows": [[...], ...]}
  {"type": "quote", "text": "..."}                       {"type": "code", "text": "..."}
  {"type": "image", "document_id": "<id from documents/web_download>", "caption": "...", "width_cm": 12}
  {"type": "image", "generate": "<description of a NEW image to create with FLUX>", "caption": "...", "size": "landscape"}
  {"type": "question", "number": 1, "text": "...", "options": ["...", ...], "marks": 2, "lines": 3}
  {"type": "lines", "count": 4}       answer lines for worksheets
  {"type": "page_break"}              {"type": "rule"}

Markdown extras: a line "<!-- pagebreak -->" (or "\\pagebreak") starts a new page; ![caption](document:<id>) places an image;
![caption](generate: <description>) creates a new illustration with FLUX and places it.
Images only come from the user's own stored documents (download a web image first with web_download).
"""

from __future__ import annotations

import re
from typing import Any

BLOCK_TYPES = {"heading", "paragraph", "bullets", "numbered", "table", "quote", "code", "image", "question", "lines", "page_break", "rule"}
MAX_BLOCKS = 3000
MAX_TEXT = 20000
MAX_TABLE_ROWS = 2000
MAX_TABLE_COLS = 30

_INLINE = re.compile(r"(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`)")


class DocumentSpecError(ValueError):
    pass


def inline_runs(text: str) -> list[tuple[str, bool, bool, bool]]:
    """'a **b** *c* `d`' -> [(text, bold, italic, code), ...]"""
    out: list[tuple[str, bool, bool, bool]] = []
    for part in _INLINE.split(text or ""):
        if not part:
            continue
        if (part.startswith("**") and part.endswith("**")) or (part.startswith("__") and part.endswith("__")):
            out.append((part[2:-2], True, False, False))
        elif part.startswith("`") and part.endswith("`"):
            out.append((part[1:-1], False, False, True))
        elif len(part) > 2 and ((part[0] == part[-1] == "*") or (part[0] == part[-1] == "_")):
            out.append((part[1:-1], False, True, False))
        else:
            out.append((part, False, False, False))
    return out


def plain(text: str) -> str:
    return "".join(r[0] for r in inline_runs(text))


_TABLE_SEP = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$")
_IMAGE = re.compile(r"^!\[([^\]]*)\]\(document:([A-Za-z0-9_-]{1,64})\)\s*$")
_GEN_IMAGE = re.compile(r"^!\[([^\]]*)\]\(generate:\s*([^)]{3,600})\)\s*$")
IMAGE_SIZES = ("square", "portrait", "landscape", "wide")


def _cells(line: str) -> list[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def markdown_to_blocks(md: str) -> list[dict[str, Any]]:
    lines = (md or "").replace("\r\n", "\n").split("\n")
    blocks: list[dict[str, Any]] = []
    para: list[str] = []
    i = 0

    def flush_para() -> None:
        if para:
            blocks.append({"type": "paragraph", "text": " ".join(p.strip() for p in para)})
            para.clear()

    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s:
            flush_para()
            i += 1
            continue
        if s in ("<!-- pagebreak -->", "\\pagebreak", "\\newpage"):
            flush_para()
            blocks.append({"type": "page_break"})
            i += 1
            continue
        if s.startswith("```"):
            flush_para()
            code: list[str] = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            blocks.append({"type": "code", "text": "\n".join(code)})
            i += 1
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", s)
        if m:
            flush_para()
            blocks.append({"type": "heading", "level": min(len(m.group(1)), 3), "text": m.group(2).strip()})
            i += 1
            continue
        if re.match(r"^(-{3,}|\*{3,}|_{3,})$", s):
            flush_para()
            blocks.append({"type": "rule"})
            i += 1
            continue
        m = _IMAGE.match(s)
        if m:
            flush_para()
            blocks.append({"type": "image", "document_id": m.group(2), "caption": m.group(1)})
            i += 1
            continue
        m = _GEN_IMAGE.match(s)
        if m:
            flush_para()
            blocks.append({"type": "image", "generate": m.group(2).strip(), "caption": m.group(1)})
            i += 1
            continue
        if s.startswith("|") and i + 1 < len(lines) and _TABLE_SEP.match(lines[i + 1]):
            flush_para()
            headers = _cells(s)
            rows = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(_cells(lines[i]))
                i += 1
            blocks.append({"type": "table", "headers": headers, "rows": rows})
            continue
        if re.match(r"^[-*+]\s+", s):
            flush_para()
            items = []
            while i < len(lines) and re.match(r"^\s*[-*+]\s+", lines[i]):
                items.append(re.sub(r"^\s*[-*+]\s+", "", lines[i]).strip())
                i += 1
            blocks.append({"type": "bullets", "items": items})
            continue
        if re.match(r"^\d+[.)]\s+", s):
            flush_para()
            items = []
            while i < len(lines) and re.match(r"^\s*\d+[.)]\s+", lines[i]):
                items.append(re.sub(r"^\s*\d+[.)]\s+", "", lines[i]).strip())
                i += 1
            blocks.append({"type": "numbered", "items": items})
            continue
        if s.startswith(">"):
            flush_para()
            quote = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote.append(lines[i].strip().lstrip(">").strip())
                i += 1
            blocks.append({"type": "quote", "text": " ".join(quote)})
            continue
        para.append(s)
        i += 1
    flush_para()
    return blocks


def _text(v: Any, field: str) -> str:
    if v is None:
        return ""
    if not isinstance(v, (str, int, float)):
        raise DocumentSpecError(f"{field} must be text")
    s = str(v)
    if len(s) > MAX_TEXT:
        raise DocumentSpecError(f"{field} is too long (max {MAX_TEXT} characters)")
    return s


def validate_blocks(blocks: Any) -> list[dict[str, Any]]:
    if not isinstance(blocks, list):
        raise DocumentSpecError("blocks must be a list")
    if len(blocks) > MAX_BLOCKS:
        raise DocumentSpecError(f"too many blocks (max {MAX_BLOCKS})")
    out = []
    for n, b in enumerate(blocks, 1):
        if not isinstance(b, dict) or b.get("type") not in BLOCK_TYPES:
            raise DocumentSpecError(f"block {n}: unknown type (use one of: {', '.join(sorted(BLOCK_TYPES))})")
        t = b["type"]
        c: dict[str, Any] = {"type": t}
        if t == "heading":
            c["level"] = max(1, min(int(b.get("level") or 1), 3))
            c["text"] = _text(b.get("text"), f"block {n} text")
        elif t in ("paragraph", "quote", "code"):
            c["text"] = _text(b.get("text"), f"block {n} text")
        elif t in ("bullets", "numbered"):
            items = b.get("items") or []
            if not isinstance(items, list):
                raise DocumentSpecError(f"block {n}: items must be a list")
            c["items"] = [_text(x, f"block {n} item") for x in items[:500]]
        elif t == "table":
            headers = [_text(x, f"block {n} header") for x in (b.get("headers") or [])][:MAX_TABLE_COLS]
            rows = b.get("rows") or []
            if not isinstance(rows, list) or len(rows) > MAX_TABLE_ROWS:
                raise DocumentSpecError(f"block {n}: rows must be a list of at most {MAX_TABLE_ROWS}")
            c["headers"] = headers
            c["rows"] = [[_text(x, f"block {n} cell") for x in (r if isinstance(r, list) else [r])][:MAX_TABLE_COLS] for r in rows]
        elif t == "image":
            did = str(b.get("document_id") or "")
            gen = str(b.get("generate") or "").strip()
            if gen:
                if len(gen) > 600:
                    raise DocumentSpecError(f"block {n}: keep the image description under 600 characters")
                c["generate"] = gen
                c["size"] = b.get("size") if b.get("size") in IMAGE_SIZES else "landscape"
                c["document_id"] = ""
            elif not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", did):
                raise DocumentSpecError(f"block {n}: image needs the document_id of a stored image, or generate: a description")
            else:
                c["document_id"] = did
            c["caption"] = _text(b.get("caption"), f"block {n} caption")
            c["width_cm"] = max(2.0, min(float(b.get("width_cm") or 12), 17.0))
        elif t == "question":
            c["number"] = _text(b.get("number") or n, f"block {n} number")
            c["text"] = _text(b.get("text"), f"block {n} text")
            c["options"] = [_text(x, f"block {n} option") for x in (b.get("options") or [])][:10]
            c["marks"] = b.get("marks")
            c["lines"] = max(0, min(int(b.get("lines") or 0), 30))
        elif t == "lines":
            c["count"] = max(1, min(int(b.get("count") or 3), 40))
        out.append(c)
    return out


def spec_blocks(markdown: str | None, blocks: Any | None) -> list[dict[str, Any]]:
    if blocks:
        return validate_blocks(blocks)
    if markdown and markdown.strip():
        if len(markdown) > 400_000:
            raise DocumentSpecError("document is too long")
        return validate_blocks(markdown_to_blocks(markdown))
    raise DocumentSpecError("send markdown or blocks")
