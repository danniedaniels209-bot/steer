"""Renderers: blocks -> DOCX (python-docx) / PDF (reportlab); sheets -> XLSX (openpyxl). All free libraries.

Images are passed in as already-loaded bytes (see service.load_image), never fetched here.
"""

from __future__ import annotations

import io
import os
import re
from datetime import date, datetime
from typing import Any, Callable

from PIL import Image as PILImage

from .blocks import inline_runs, plain

ImageLoader = Callable[[str], "bytes | None"]
LETTERS = "ABCDEFGHIJ"


def normalise_image(data: bytes, max_px: int = 1600) -> tuple[bytes, int, int] | None:
    """Verify it really is an image, shrink very large ones, and re-encode as PNG/JPEG (both renderers accept those)."""
    try:
        with PILImage.open(io.BytesIO(data)) as probe:
            if probe.width * probe.height > 60_000_000:  # check size from the header, before unpacking anything
                return None
            probe.verify()
        img = PILImage.open(io.BytesIO(data))
        img.load()
    except Exception:  # noqa: BLE001 - not an image, or a corrupt one
        return None
    img.thumbnail((max_px, max_px))
    out = io.BytesIO()
    if img.mode in ("RGBA", "LA", "P"):
        img.convert("RGBA").save(out, "PNG")
    else:
        img.convert("RGB").save(out, "JPEG", quality=88)
    return out.getvalue(), img.width, img.height


def _marks(m: Any) -> str:
    if m in (None, ""):
        return ""
    try:
        f = float(m)
        n = int(f) if f.is_integer() else f
        return f"[{n} mark{'s' if f != 1 else ''}]"
    except (TypeError, ValueError):
        return f"[{m}]"


# ------------------------------------------------------------------------------------------------ DOCX

def render_docx(title: str, blocks: list[dict[str, Any]], load_image: ImageLoader, *, subtitle: str = "", landscape: bool = False) -> bytes:
    from docx import Document
    from docx.enum.section import WD_ORIENT
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Cm, Pt

    doc = Document()
    sec = doc.sections[0]
    if landscape:
        sec.orientation = WD_ORIENT.LANDSCAPE
        sec.page_width, sec.page_height = sec.page_height, sec.page_width
    for side in ("left_margin", "right_margin"):
        setattr(sec, side, Cm(2))
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(11)
    doc.core_properties.title = title[:250]

    # Page numbers in the footer.
    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    fp._p.append(fld)

    if title:
        doc.add_heading(title, level=0)
    if subtitle:
        p = doc.add_paragraph()
        r = p.add_run(subtitle)
        r.italic = True

    def runs(par, text: str, bold_all: bool = False) -> None:
        for t, b, i, c in inline_runs(text):
            r = par.add_run(t)
            r.bold = b or bold_all
            r.italic = i
            if c:
                r.font.name = "Consolas"

    for b in blocks:
        t = b["type"]
        if t == "heading":
            doc.add_heading(plain(b["text"]), level=b["level"])
        elif t == "paragraph":
            runs(doc.add_paragraph(), b["text"])
        elif t in ("bullets", "numbered"):
            style = "List Bullet" if t == "bullets" else "List Number"
            for item in b["items"]:
                runs(doc.add_paragraph(style=style), item)
        elif t == "quote":
            runs(doc.add_paragraph(style="Quote"), b["text"])
        elif t == "code":
            p = doc.add_paragraph()
            r = p.add_run(b["text"])
            r.font.name = "Consolas"
            r.font.size = Pt(9.5)
        elif t == "table":
            ncols = max([len(b["headers"])] + [len(r) for r in b["rows"]] + [1])
            table = doc.add_table(rows=0, cols=ncols)
            table.style = "Table Grid"
            if b["headers"]:
                cells = table.add_row().cells
                for j in range(ncols):
                    cells[j].text = ""
                    runs(cells[j].paragraphs[0], b["headers"][j] if j < len(b["headers"]) else "", bold_all=True)
            for row in b["rows"]:
                cells = table.add_row().cells
                for j in range(ncols):
                    runs(cells[j].paragraphs[0], row[j] if j < len(row) else "")
            doc.add_paragraph()
        elif t == "image":
            data = load_image(b["document_id"]) if b["document_id"] else None
            norm = normalise_image(data) if data else None
            if norm is None:
                doc.add_paragraph(f"[image not available: {b.get('caption') or b.get('generate') or b['document_id']}]")
                continue
            doc.add_picture(io.BytesIO(norm[0]), width=Cm(min(b["width_cm"], 24 if landscape else 17)))
            doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
            if b.get("caption"):
                cp = doc.add_paragraph()
                cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cr = cp.add_run(b["caption"])
                cr.italic = True
                cr.font.size = Pt(9)
        elif t == "question":
            p = doc.add_paragraph()
            r = p.add_run(f"{b['number']}. ")
            r.bold = True
            runs(p, b["text"])
            if b.get("marks") not in (None, ""):
                mr = p.add_run(f"  {_marks(b['marks'])}")
                mr.italic = True
            for k, opt in enumerate(b["options"]):
                op = doc.add_paragraph()
                op.paragraph_format.left_indent = Cm(0.8)
                runs(op, f"{LETTERS[k]}. {opt}")
            for _ in range(b["lines"]):
                doc.add_paragraph("_" * 86)
        elif t == "lines":
            for _ in range(b["count"]):
                doc.add_paragraph("_" * 86)
        elif t == "page_break":
            doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
        elif t == "rule":
            doc.add_paragraph("─" * 40).alignment = WD_ALIGN_PARAGRAPH.CENTER
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


# ------------------------------------------------------------------------------------------------ PDF

_FONT_CANDIDATES = [
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
     "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf"),
    ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/ariali.ttf", "C:/Windows/Fonts/arialbi.ttf"),
    ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
     "/System/Library/Fonts/Supplemental/Arial Italic.ttf", "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf"),
]
_FONT: dict[str, Any] = {}
_REPLACE = {"₦": "NGN ", "“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "…": "...", "•": "-", "✓": "v", "→": "->"}


def _pdf_font() -> dict[str, Any]:
    """Pick a Unicode TTF (DejaVu, Arial) if the machine has one, else reportlab's bundled Vera."""
    if _FONT:
        return _FONT
    from reportlab import rl_config  # noqa: F401
    from reportlab.lib.fonts import addMapping
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    env = os.environ.get("STEER_PDF_FONT_DIR")
    candidates = list(_FONT_CANDIDATES)
    if env:
        candidates.insert(0, tuple(os.path.join(env, n) for n in ("DejaVuSans.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans-Oblique.ttf", "DejaVuSans-BoldOblique.ttf")))
    import reportlab
    vera = os.path.join(os.path.dirname(reportlab.__file__), "fonts")
    candidates.append(tuple(os.path.join(vera, n) for n in ("Vera.ttf", "VeraBd.ttf", "VeraIt.ttf", "VeraBI.ttf")))
    for reg, bold, ital, bi in candidates:
        if all(os.path.exists(p) for p in (reg, bold, ital, bi)):
            names = ("SteerSans", "SteerSans-Bold", "SteerSans-Italic", "SteerSans-BoldItalic")
            for name, path in zip(names, (reg, bold, ital, bi)):
                pdfmetrics.registerFont(TTFont(name, path))
            addMapping("SteerSans", 0, 0, names[0])
            addMapping("SteerSans", 1, 0, names[1])
            addMapping("SteerSans", 0, 1, names[2])
            addMapping("SteerSans", 1, 1, names[3])
            face = pdfmetrics.getFont(names[0]).face
            _FONT.update(name="SteerSans", bold=names[1], glyphs=set(getattr(face, "charToGlyph", {}) or {}))
            return _FONT
    _FONT.update(name="Helvetica", bold="Helvetica-Bold", glyphs=None)
    return _FONT


def _safe(text: str) -> str:
    """Escape for reportlab's mini-markup and replace characters the font can't draw."""
    glyphs = _pdf_font()["glyphs"]
    out = []
    for ch in text:
        if ch in "\n\t" or (glyphs is not None and ord(ch) in glyphs) or (glyphs is None and ord(ch) < 256):
            out.append(ch)
        else:
            out.append(_REPLACE.get(ch, "?" if ord(ch) > 31 else " "))
    s = "".join(out)
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _markup(text: str) -> str:
    parts = []
    for t, b, i, c in inline_runs(text):
        s = _safe(t)
        if c:
            s = f'<font face="Courier">{s}</font>'
        if i:
            s = f"<i>{s}</i>"
        if b:
            s = f"<b>{s}</b>"
        parts.append(s)
    return "".join(parts)


def render_pdf(title: str, blocks: list[dict[str, Any]], load_image: ImageLoader, *, subtitle: str = "", landscape: bool = False) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape as to_landscape
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import cm
    from reportlab.platypus import (HRFlowable, Image, KeepTogether, ListFlowable, ListItem, PageBreak, Paragraph,
                                    Preformatted, SimpleDocTemplate, Spacer, Table, TableStyle)

    font = _pdf_font()
    fn, fb = font["name"], font["bold"]
    page = to_landscape(A4) if landscape else A4
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=page, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm, bottomMargin=2 * cm,
                            title=title[:250], author="STEER")
    base = getSampleStyleSheet()
    body = ParagraphStyle("body", parent=base["BodyText"], fontName=fn, fontSize=10.5, leading=14.5, spaceAfter=6)
    st = {
        "title": ParagraphStyle("t", parent=base["Title"], fontName=fb, fontSize=20, leading=24, spaceAfter=4),
        "sub": ParagraphStyle("s", parent=body, textColor=colors.HexColor("#555555"), spaceAfter=12),
        1: ParagraphStyle("h1", parent=base["Heading1"], fontName=fb, fontSize=16, leading=20, spaceBefore=10, spaceAfter=6),
        2: ParagraphStyle("h2", parent=base["Heading2"], fontName=fb, fontSize=13.5, leading=17, spaceBefore=8, spaceAfter=4),
        3: ParagraphStyle("h3", parent=base["Heading3"], fontName=fb, fontSize=11.5, leading=15, spaceBefore=6, spaceAfter=3),
        "quote": ParagraphStyle("q", parent=body, leftIndent=18, textColor=colors.HexColor("#444444"), fontName=fn),
        "cell": ParagraphStyle("c", parent=body, fontSize=9.5, leading=12, spaceAfter=0),
        "caption": ParagraphStyle("cap", parent=body, fontSize=9, alignment=1, textColor=colors.HexColor("#555555")),
        "option": ParagraphStyle("o", parent=body, leftIndent=22, spaceAfter=2),
        "line": ParagraphStyle("l", parent=body, textColor=colors.HexColor("#999999"), spaceAfter=8),
    }
    usable_w = page[0] - 4 * cm
    story: list[Any] = []
    if title:
        story.append(Paragraph(_safe(title), st["title"]))
    if subtitle:
        story.append(Paragraph(_markup(subtitle), st["sub"]))
    line = "_" * (120 if landscape else 85)

    for b in blocks:
        t = b["type"]
        if t == "heading":
            story.append(Paragraph(_markup(b["text"]), st[b["level"]]))
        elif t == "paragraph":
            story.append(Paragraph(_markup(b["text"]), body))
        elif t in ("bullets", "numbered"):
            items = [ListItem(Paragraph(_markup(x), body), leftIndent=14) for x in b["items"]]
            story.append(ListFlowable(items, bulletType="bullet" if t == "bullets" else "1", start=None if t == "bullets" else 1,
                                      bulletFontName=fn, leftIndent=14))
        elif t == "quote":
            story.append(Paragraph(_markup(b["text"]), st["quote"]))
        elif t == "code":
            story.append(Preformatted(_safe(b["text"]).replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">"),
                                      ParagraphStyle("code", fontName="Courier", fontSize=8.5, leading=10.5, backColor=colors.HexColor("#F3F3F3"))))
        elif t == "table":
            ncols = max([len(b["headers"])] + [len(r) for r in b["rows"]] + [1])
            data = []
            if b["headers"]:
                data.append([Paragraph(f"<b>{_markup(b['headers'][j]) if j < len(b['headers']) else ''}</b>", st["cell"]) for j in range(ncols)])
            for r in b["rows"]:
                data.append([Paragraph(_markup(r[j]) if j < len(r) else "", st["cell"]) for j in range(ncols)])
            if data:
                tbl = Table(data, colWidths=[usable_w / ncols] * ncols, repeatRows=1 if b["headers"] else 0)
                style = [("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#BBBBBB")), ("VALIGN", (0, 0), (-1, -1), "TOP")]
                if b["headers"]:
                    style.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2F7")))
                tbl.setStyle(TableStyle(style))
                story += [tbl, Spacer(1, 8)]
        elif t == "image":
            data = load_image(b["document_id"]) if b["document_id"] else None
            norm = normalise_image(data) if data else None
            if norm is None:
                story.append(Paragraph(_safe(f"[image not available: {b.get('caption') or b.get('generate') or b['document_id']}]"), body))
                continue
            raw, w, h = norm
            width = min(b["width_cm"] * cm, usable_w)
            height = width * h / max(w, 1)
            max_h = page[1] - 6 * cm
            if height > max_h:
                width, height = width * max_h / height, max_h
            parts = [Image(io.BytesIO(raw), width=width, height=height)]
            if b.get("caption"):
                parts.append(Paragraph(_markup(b["caption"]), st["caption"]))
            story.append(KeepTogether(parts))
        elif t == "question":
            head = f"<b>{_safe(str(b['number']))}.</b> {_markup(b['text'])}"
            if b.get("marks") not in (None, ""):
                head += f" <i>{_safe(_marks(b['marks']))}</i>"
            parts = [Paragraph(head, body)]
            parts += [Paragraph(f"{LETTERS[k]}. {_markup(o)}", st["option"]) for k, o in enumerate(b["options"])]
            parts += [Paragraph(line, st["line"]) for _ in range(b["lines"])]
            story.append(KeepTogether(parts + [Spacer(1, 4)]))
        elif t == "lines":
            story += [Paragraph(line, st["line"]) for _ in range(b["count"])]
        elif t == "page_break":
            story.append(PageBreak())
        elif t == "rule":
            story.append(HRFlowable(width="100%", color=colors.HexColor("#CCCCCC"), spaceBefore=4, spaceAfter=8))

    def footer(canvas, d):
        canvas.saveState()
        canvas.setFont(fn, 8.5)
        canvas.setFillColor(colors.HexColor("#777777"))
        canvas.drawCentredString(page[0] / 2, 1.1 * cm, f"{d.page}")
        canvas.restoreState()

    doc.build(story or [Spacer(1, 1)], onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()


# ------------------------------------------------------------------------------------------------ XLSX

MONEY_FMT = '#,##0.00'
PERCENT_FMT = '0.0%'
DATE_FMT = 'yyyy-mm-dd'
_SHEET_BAD = re.compile(r"[\[\]:*?/\\]")


def _cell_value(v: Any, kind: str | None, allow_formulas: bool) -> tuple[Any, bool]:
    """Returns (value, force_text). Text that starts with = is kept as text unless formulas are allowed (stops formula injection
    from scraped or customer data)."""
    if v is None:
        return None, False
    if isinstance(v, bool):
        return v, False
    if isinstance(v, (int, float)):
        return v, False
    s = str(v)
    if kind in ("number", "money", "percent", "integer"):
        try:
            n = float(s.replace(",", "").replace("%", "")) if s.strip() else None
            if n is not None and kind == "percent" and "%" in s:
                n /= 100
            if n is not None and kind == "integer":
                n = int(n)
            return n, False
        except ValueError:
            pass
    if kind == "date":
        try:
            return date.fromisoformat(s[:10]), False
        except ValueError:
            pass
    if s.startswith("=") and allow_formulas:
        return s, False
    return s, s[:1] in ("=", "+", "-", "@") and not _looks_numeric(s)


def _looks_numeric(s: str) -> bool:
    try:
        float(s)
        return True
    except ValueError:
        return False


def render_xlsx(title: str, sheets: list[dict[str, Any]]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.chart import BarChart, LineChart, PieChart, Reference
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    wb.remove(wb.active)
    wb.properties.title = title[:250]
    wb.properties.creator = "STEER"
    used: set[str] = set()
    for idx, sh in enumerate(sheets, 1):
        name = _SHEET_BAD.sub(" ", str(sh.get("name") or f"Sheet{idx}")).strip()[:31] or f"Sheet{idx}"
        base, n = name, 2
        while name.lower() in used:
            name = f"{base[:28]}-{n}"
            n += 1
        used.add(name.lower())
        ws = wb.create_sheet(name)
        headers = [str(h) for h in sh.get("headers") or []]
        types = sh.get("column_types") or {}
        allow = bool(sh.get("allow_formulas"))
        row_i = 1
        if sh.get("title"):
            ws.cell(row=1, column=1, value=str(sh["title"])).font = Font(bold=True, size=14)
            row_i = 3
        header_row = row_i
        if headers:
            for j, h in enumerate(headers, 1):
                c = ws.cell(row=row_i, column=j, value=h)
                c.font = Font(bold=True, color="FFFFFF")
                c.fill = PatternFill("solid", fgColor="1F4E79")
                c.alignment = Alignment(vertical="center", wrap_text=True)
            row_i += 1
        first_data = row_i
        rows = sh.get("rows") or []
        for r in rows:
            cells = r if isinstance(r, list) else [r]
            for j, v in enumerate(cells, 1):
                kind = types.get(headers[j - 1]) if j - 1 < len(headers) else None
                val, force_text = _cell_value(v, kind, allow)
                c = ws.cell(row=row_i, column=j, value=val)
                if force_text:
                    c.data_type = "s"
                if kind == "money":
                    c.number_format = MONEY_FMT
                elif kind == "percent":
                    c.number_format = PERCENT_FMT
                elif kind == "date":
                    c.number_format = DATE_FMT
            row_i += 1
        last_data = row_i - 1
        totals = [t for t in (sh.get("totals") or []) if t in headers]
        if totals and last_data >= first_data:
            ws.cell(row=row_i, column=1, value="Total").font = Font(bold=True)
            for t in totals:
                j = headers.index(t) + 1
                col = get_column_letter(j)
                c = ws.cell(row=row_i, column=j, value=f"=SUM({col}{first_data}:{col}{last_data})")
                c.font = Font(bold=True)
                c.number_format = MONEY_FMT if types.get(t) == "money" else c.number_format
        # Widths, freeze, filter.
        for j in range(1, max(len(headers), max((len(r) if isinstance(r, list) else 1 for r in rows), default=0)) + 1):
            values = [headers[j - 1] if j - 1 < len(headers) else ""] + [str(r[j - 1]) if isinstance(r, list) and j - 1 < len(r) else "" for r in rows[:300]]
            ws.column_dimensions[get_column_letter(j)].width = max(8, min(60, max(len(v) for v in values) + 2))
        if headers and sh.get("freeze_header", True):
            ws.freeze_panes = ws.cell(row=header_row + 1, column=1)
        if headers and rows:
            ws.auto_filter.ref = f"A{header_row}:{get_column_letter(len(headers))}{last_data}"
        chart = sh.get("chart")
        if chart and headers and last_data >= first_data:
            kind = chart.get("type", "bar")
            x = chart.get("x")
            ys = [y for y in (chart.get("y") or []) if y in headers]
            if x in headers and ys:
                ch = {"bar": BarChart, "line": LineChart, "pie": PieChart}.get(kind, BarChart)()
                ch.title = str(chart.get("title") or "")[:120]
                for y in (ys[:1] if kind == "pie" else ys[:6]):
                    j = headers.index(y) + 1
                    ch.add_data(Reference(ws, min_col=j, min_row=header_row, max_row=last_data), titles_from_data=True)
                xj = headers.index(x) + 1
                ch.set_categories(Reference(ws, min_col=xj, min_row=first_data, max_row=last_data))
                ch.height, ch.width = 8, 16
                ws.add_chart(ch, f"{get_column_letter(len(headers) + 2)}{header_row}")
    if not wb.worksheets:
        wb.create_sheet("Sheet1")
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def to_cell(v: Any) -> Any:
    if isinstance(v, datetime):
        return v.date().isoformat()
    return v
