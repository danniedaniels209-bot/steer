"""Create, store, list and convert PDF / DOCX / XLSX files."""

from __future__ import annotations

import asyncio
import os
import re
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import new_id

from .blocks import DocumentSpecError, spec_blocks
from .models import GeneratedFile
from .render import render_docx, render_pdf, render_xlsx, to_cell

DOC_FORMATS = ("pdf", "docx")
MAX_SHEETS = 20
MAX_ROWS = 50_000
MAX_COLS = 100
MAX_IMAGES = 40
MAX_IMAGE_BYTES = 15_000_000
MAX_GENERATED_IMAGES = 6
_SAFE = re.compile(r"[^A-Za-z0-9._ -]+")


class FilesError(ValueError):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


def files_dir() -> Path:
    return Path(os.environ.get("STEER_FILES_DIR", "./data/files"))


def safe_name(title: str, ext: str) -> str:
    base = _SAFE.sub("", title).strip().replace(" ", "_")[:80] or "steer"
    return f"{base}.{ext}"


async def _store(s: AsyncSession, user_id: str, kind: str, title: str, data: bytes, source: str | None) -> GeneratedFile:
    from steer import storage

    from .models import MEDIA_TYPES

    fid = new_id()
    filename = safe_name(title, kind)
    try:
        ref = await storage.put(storage.safe_key("files", user_id, f"{fid}_{filename}"), data, MEDIA_TYPES.get(kind, "application/octet-stream"))
    except storage.StorageError as exc:
        raise FilesError(str(exc), 503) from exc
    row = GeneratedFile(id=fid, user_id=user_id, kind=kind, title=title[:240], filename=filename, storage_path=ref,
                        size_bytes=len(data), source=(source or "")[:120] or None)
    s.add(row)
    await s.flush()
    return row


async def _images(s: AsyncSession, user_id: str, blocks: list[dict[str, Any]]) -> dict[str, bytes]:
    """Load the user's own stored images that the document refers to. Other users' documents are never readable."""
    ids = list(dict.fromkeys(b["document_id"] for b in blocks if b["type"] == "image"))[:MAX_IMAGES]
    if not ids:
        return {}
    from steer.documents.models import DocumentRecord

    from steer import storage

    rows = (await s.scalars(select(DocumentRecord).where(DocumentRecord.user_id == user_id, DocumentRecord.id.in_(ids)))).all()
    out: dict[str, bytes] = {}
    for r in rows:
        if (r.size_bytes or 0) > MAX_IMAGE_BYTES:
            continue
        try:
            data = await storage.read(r.storage_path)
        except (OSError, storage.StorageError):
            continue
        if data and len(data) <= MAX_IMAGE_BYTES:
            out[r.id] = data
    return out


async def _generate_images(app, s: AsyncSession, user_id: str, blocks: list[dict[str, Any]]) -> list[str]:
    """Create the illustrations a document asks for (![caption](generate: ...)) with FLUX. Returns plain warnings."""
    wanted = [b for b in blocks if b["type"] == "image" and b.get("generate")]
    if not wanted:
        return []
    if app is None:
        return ["Illustrations can't be created here; the document was made without them."]
    from steer.imagegen import service as imagegen

    warnings: list[str] = []
    for n, b in enumerate(wanted):
        if n >= MAX_GENERATED_IMAGES:
            warnings.append(f"Only {MAX_GENERATED_IMAGES} new illustrations per document; the rest were left out.")
            break
        try:
            img = await imagegen.generate(app, s, user_id, b["generate"], size=b.get("size") or "landscape")
            b["document_id"] = img.document_id
        except imagegen.ImageGenError as exc:
            warnings.append(f"Couldn't create '{(b.get('caption') or b['generate'])[:60]}': {exc}")
            if exc.code in ("no_keys", "keys_rejected", "usage_limit", "rate_limited"):
                break  # the same problem would hit every other image
    return warnings


async def create_document(s: AsyncSession, user_id: str, fmt: str, title: str, *, markdown: str | None = None,
                          blocks: Any = None, subtitle: str = "", landscape: bool = False, source: str | None = None,
                          app: Any = None) -> GeneratedFile:
    fmt = (fmt or "").lower().strip(".")
    if fmt not in DOC_FORMATS:
        raise FilesError("format must be pdf or docx (use a spreadsheet for xlsx)")
    title = (title or "").strip()[:200] or "Document"
    try:
        parsed = spec_blocks(markdown, blocks)
    except DocumentSpecError as exc:
        raise FilesError(str(exc)) from exc
    warnings = await _generate_images(app, s, user_id, parsed)
    images = await _images(s, user_id, parsed)
    render = render_pdf if fmt == "pdf" else render_docx
    data = await asyncio.to_thread(render, title, parsed, images.get, subtitle=subtitle or "", landscape=landscape)
    row = await _store(s, user_id, fmt, title, data, source or ("markdown" if markdown else "blocks"))
    row.warnings = warnings  # not stored: shown once to the user
    return row


def validate_sheets(sheets: Any) -> list[dict[str, Any]]:
    if not isinstance(sheets, list) or not sheets:
        raise FilesError("sheets must be a non-empty list")
    if len(sheets) > MAX_SHEETS:
        raise FilesError(f"at most {MAX_SHEETS} sheets")
    total = 0
    out = []
    for i, sh in enumerate(sheets, 1):
        if not isinstance(sh, dict):
            raise FilesError(f"sheet {i} must be an object")
        rows = sh.get("rows") or []
        headers = sh.get("headers") or []
        if not isinstance(rows, list) or not isinstance(headers, list):
            raise FilesError(f"sheet {i}: headers and rows must be lists")
        if len(headers) > MAX_COLS or any(isinstance(r, list) and len(r) > MAX_COLS for r in rows):
            raise FilesError(f"sheet {i}: at most {MAX_COLS} columns")
        total += len(rows)
        if total > MAX_ROWS:
            raise FilesError(f"at most {MAX_ROWS} rows in total")
        for r in rows:
            for v in (r if isinstance(r, list) else [r]):
                if v is not None and not isinstance(v, (str, int, float, bool)):
                    raise FilesError(f"sheet {i}: cells must be text, numbers or true/false")
                if isinstance(v, str) and len(v) > 32000:
                    raise FilesError(f"sheet {i}: a cell is longer than Excel allows")
        types = sh.get("column_types") or {}
        if not isinstance(types, dict) or any(t not in ("text", "number", "integer", "money", "percent", "date") for t in types.values()):
            raise FilesError(f"sheet {i}: column_types values must be text, number, integer, money, percent or date")
        out.append(sh)
    return out


async def create_spreadsheet(s: AsyncSession, user_id: str, title: str, sheets: Any, *, source: str | None = None) -> GeneratedFile:
    title = (title or "").strip()[:200] or "Spreadsheet"
    sheets = validate_sheets(sheets)
    data = await asyncio.to_thread(render_xlsx, title, sheets)
    return await _store(s, user_id, "xlsx", title, data, source or "sheets")


async def list_files(s: AsyncSession, user_id: str, limit: int = 50) -> list[GeneratedFile]:
    q = select(GeneratedFile).where(GeneratedFile.user_id == user_id).order_by(GeneratedFile.created_at.desc()).limit(max(1, min(limit, 200)))
    return list((await s.scalars(q)).all())


async def get_file(s: AsyncSession, user_id: str, file_id: str) -> GeneratedFile | None:
    row = await s.get(GeneratedFile, file_id)
    return row if row is not None and row.user_id == user_id else None


async def delete_file(s: AsyncSession, user_id: str, file_id: str) -> bool:
    from steer import storage

    row = await get_file(s, user_id, file_id)
    if row is None:
        return False
    await storage.delete(row.storage_path)
    await s.delete(row)
    return True


# ------------------------------------------------------------------------------------------------ converters

def quiz_blocks(quiz: dict[str, Any], answers: str = "separate", *, instructions: str | None = None,
                name_line: bool = True) -> tuple[str, list[dict[str, Any]]]:
    """An EduQuiz (to_dict) -> exam paper blocks. answers: separate (answer key on a new page) | inline | none."""
    qs = quiz.get("questions") or []
    total = 0.0
    for q in qs:
        try:
            total += float(q.get("points") or q.get("marks") or 0)
        except (TypeError, ValueError):
            pass
    blocks: list[dict[str, Any]] = []
    if name_line:
        blocks.append({"type": "paragraph", "text": "Name: ______________________________    Class: ____________    Date: ____________"})
    meta = [x for x in (quiz.get("subject"), f"{len(qs)} questions", f"Total: {int(total) if total.is_integer() else total} marks" if total else None) if x]
    blocks.append({"type": "paragraph", "text": " · ".join(meta)})
    blocks.append({"type": "paragraph", "text": f"**Instructions:** {instructions or 'Answer all questions. Show your working where needed.'}"})
    blocks.append({"type": "rule"})
    key: list[list[str]] = []
    for n, q in enumerate(qs, 1):
        qt = q.get("type")
        marks = q.get("points") or q.get("marks")
        text = q.get("prompt") or q.get("question") or ""
        options: list[str] = []
        lines = 0
        if qt in ("mcq", "multiple_choice"):
            options = [str(o) for o in q.get("options") or []]
        elif qt == "true_false":
            options = ["True", "False"]
        elif qt == "matching":
            left, right = q.get("left") or [], q.get("right") or []
            text += "\n" + "  ".join(f"{i + 1}. {l}" for i, l in enumerate(left)) + "   |   " + "  ".join(f"{chr(97 + i)}) {r}" for i, r in enumerate(right))
            lines = 1
        elif qt == "ordering":
            text += "  " + "; ".join(f"({chr(97 + i)}) {it}" for i, it in enumerate(q.get("items") or []))
            lines = 1
        elif qt in ("fill_blank",):
            lines = 1
        else:
            lines = 3 if qt == "short_answer" else 2
        if qt == "image_based" and q.get("image_document_id"):
            blocks.append({"type": "image", "document_id": str(q["image_document_id"])[:64], "caption": f"Question {n}", "width_cm": 10})
        blocks.append({"type": "question", "number": n, "text": text, "options": options, "marks": marks, "lines": lines})
        ans = q.get("answer")
        if isinstance(ans, dict):
            ans = "; ".join(f"{k} → {v}" for k, v in ans.items())
        elif isinstance(ans, list):
            ans = " → ".join(str(a) for a in ans)
        if qt in ("mcq", "multiple_choice") and options and str(ans) in options:
            ans = f"{'ABCDEFGHIJ'[options.index(str(ans))]}. {ans}"
        explanation = q.get("explanation") or ""
        if answers == "inline" and ans not in (None, ""):
            blocks.append({"type": "quote", "text": f"Answer: {ans}" + (f" — {explanation}" if explanation else "")})
        key.append([str(n), str(ans or ""), str(explanation), str(marks or "")])
    if answers == "separate" and key:
        blocks += [{"type": "page_break"}, {"type": "heading", "level": 1, "text": "Answer key and marking guide"},
                   {"type": "table", "headers": ["#", "Answer", "Why / marking notes", "Marks"], "rows": key}]
    return quiz.get("title") or "Quiz", blocks


def lesson_blocks(plan: dict[str, Any]) -> tuple[str, list[dict[str, Any]]]:
    meta = " · ".join(x for x in (plan.get("subject"), plan.get("grade_level"), f"{plan.get('duration_minutes')} minutes") if x)
    blocks: list[dict[str, Any]] = [{"type": "paragraph", "text": meta}]
    if plan.get("objectives"):
        blocks += [{"type": "heading", "level": 2, "text": "Learning objectives"}, {"type": "numbered", "items": [str(o) for o in plan["objectives"]]}]
    acts = plan.get("activities") or []
    if acts:
        rows = [[str(a.get("phase", "")), str(a.get("minutes", "")), str(a.get("activity", "")), str(a.get("teacher_notes", a.get("notes", "")))] for a in acts]
        blocks += [{"type": "heading", "level": 2, "text": "Lesson flow"},
                   {"type": "table", "headers": ["Phase", "Minutes", "Activity", "Notes"], "rows": rows}]
    if plan.get("materials"):
        blocks += [{"type": "heading", "level": 2, "text": "Materials"}, {"type": "bullets", "items": [str(m) for m in plan["materials"]]}]
    ws = plan.get("differentiated_worksheets") or {}
    for tier, content in ws.items() if isinstance(ws, dict) else []:
        blocks += [{"type": "page_break"}, {"type": "heading", "level": 2, "text": f"Worksheet: {str(tier).title()}"}]
        items = content if isinstance(content, list) else [content]
        for n, it in enumerate(items, 1):
            text = it.get("question") or it.get("prompt") or str(it) if isinstance(it, dict) else str(it)
            blocks.append({"type": "question", "number": n, "text": text, "options": [], "lines": 3})
    return plan.get("title") or "Lesson plan", blocks


def deck_blocks(title: str, cards: list[tuple[str, str]]) -> list[dict[str, Any]]:
    return [{"type": "paragraph", "text": f"{len(cards)} cards. Cut along the lines or fold down the middle to test yourself."},
            {"type": "table", "headers": ["Front (question)", "Back (answer)"], "rows": [[f, b] for f, b in cards]}]


def gradebook_sheets(students: list[Any]) -> list[dict[str, Any]]:
    by_class: dict[str, list[Any]] = {}
    for st in students:
        by_class.setdefault(st.class_name, []).append(st)
    sheets = []
    for cls, sts in sorted(by_class.items()):
        titles = list(dict.fromkeys(g.get("title") for st in sts for g in (st.grade_records or []) if g.get("title")))
        headers = ["Student", *titles, "Average %", "Attendance %", "Falling behind"]
        rows = []
        for st in sorted(sts, key=lambda x: x.student_name.lower()):
            pct = {g.get("title"): g.get("pct") for g in st.grade_records or []}
            rows.append([st.student_name, *[pct.get(t) for t in titles], st.average_grade_pct, st.attendance_rate_pct, "yes" if st.falling_behind else ""])
        sheets.append({"name": cls, "title": f"Gradebook: {cls}", "headers": headers, "rows": rows,
                       "column_types": {**{t: "number" for t in titles}, "Average %": "number", "Attendance %": "number"},
                       "chart": {"type": "bar", "title": "Average %", "x": "Student", "y": ["Average %"]} if rows else None})
    return sheets or [{"name": "Gradebook", "headers": ["Student"], "rows": []}]


def expense_sheets(expenses: list[Any], title: str) -> list[dict[str, Any]]:
    rows = [[to_cell(e.spent_at), e.merchant, e.category, e.entry_type, e.amount_cents / 100, e.currency, e.description or ""] for e in expenses]
    by_cat: dict[str, float] = {}
    for e in expenses:
        if e.entry_type == "expense":
            by_cat[e.category] = by_cat.get(e.category, 0) + e.amount_cents / 100
    return [
        {"name": "Transactions", "title": title, "headers": ["Date", "Merchant", "Category", "Type", "Amount", "Currency", "Note"],
         "rows": rows, "column_types": {"Date": "date", "Amount": "money"}, "totals": ["Amount"]},
        {"name": "By category", "headers": ["Category", "Spent"], "rows": [[k, round(v, 2)] for k, v in sorted(by_cat.items(), key=lambda x: -x[1])],
         "column_types": {"Spent": "money"}, "totals": ["Spent"], "chart": {"type": "pie", "title": "Spending by category", "x": "Category", "y": ["Spent"]}},
    ]


EXPORT_KINDS = ("quiz", "lesson_plan", "deck", "gradebook", "expenses", "template_document")


def _illustration(title: str, subject: str | None) -> dict[str, Any]:
    topic = f"{title} ({subject})" if subject else title
    return {"type": "image", "caption": "", "size": "wide", "width_cm": 14,
            "generate": f"Clear, friendly educational illustration for students about {topic}. Clean textbook style, "
                        f"bright but calm colours, white background, no words or letters in the image."}


async def export_item(s: AsyncSession, user_id: str, kind: str, ref: str | None, fmt: str, *,
                      answers: str = "separate", year: int | None = None, month: int | None = None,
                      class_name: str | None = None, illustrate: bool = False, app: Any = None) -> GeneratedFile:
    """Turn something the user already has into a file. Only the user's own records are ever read."""
    from sqlalchemy import extract

    fmt = (fmt or "pdf").lower()
    if kind not in EXPORT_KINDS:
        raise FilesError(f"kind must be one of: {', '.join(EXPORT_KINDS)}")

    async def own(model, ident, field="user_id"):
        row = await s.get(model, ident) if ident else None
        if row is None or getattr(row, field) != user_id:
            raise FilesError(f"{kind.replace('_', ' ')} not found", 404)
        return row

    if kind == "quiz":
        from steer.education.models import EduQuiz

        quiz = await own(EduQuiz, ref)
        if answers not in ("separate", "inline", "none"):
            raise FilesError("answers must be separate, inline or none")
        title, blocks = quiz_blocks(quiz.to_dict(), answers)
        if illustrate:
            blocks.insert(0, _illustration(title, quiz.subject))
        return await create_document(s, user_id, fmt, title, blocks=blocks, source=f"quiz:{quiz.id}", app=app)
    if kind == "lesson_plan":
        from steer.education.models import EduLessonPlan

        plan = await own(EduLessonPlan, ref)
        title, blocks = lesson_blocks(plan.to_dict())
        if illustrate:
            blocks.insert(1, _illustration(title, plan.subject))
        return await create_document(s, user_id, fmt, title, blocks=blocks, source=f"lesson_plan:{plan.id}", app=app)
    if kind == "deck":
        from steer.study.models import Flashcard, StudyDeck

        deck = await own(StudyDeck, ref)
        cards = [(c.front, c.back) for c in (await s.scalars(select(Flashcard).where(Flashcard.user_id == user_id, Flashcard.deck_id == deck.id))).all()]
        if fmt == "xlsx":
            return await create_spreadsheet(s, user_id, deck.title, [{"name": "Cards", "headers": ["Front", "Back"], "rows": [list(c) for c in cards]}],
                                            source=f"deck:{deck.id}")
        blocks = deck_blocks(deck.title, cards)
        if illustrate:
            blocks.insert(0, _illustration(deck.title, deck.subject))
        return await create_document(s, user_id, fmt, f"Flashcards: {deck.title}", blocks=blocks, source=f"deck:{deck.id}", app=app)
    if kind == "gradebook":
        from steer.education.models import EduClassroomStudent

        q = select(EduClassroomStudent).where(EduClassroomStudent.teacher_id == user_id)
        if class_name:
            q = q.where(EduClassroomStudent.class_name == class_name)
        students = list((await s.scalars(q)).all())
        if not students:
            raise FilesError("no students recorded yet", 404)
        return await create_spreadsheet(s, user_id, f"Gradebook {class_name or ''}".strip(), gradebook_sheets(students), source="gradebook")
    if kind == "expenses":
        from steer.finance.models import Expense

        if not year or not month or not 1 <= int(month) <= 12:
            raise FilesError("give year and month, e.g. year 2026 and month 11")
        rows = list((await s.scalars(select(Expense).where(
            Expense.user_id == user_id, extract("year", Expense.spent_at) == int(year),
            extract("month", Expense.spent_at) == int(month)).order_by(Expense.spent_at))).all())
        title = f"Money {year}-{int(month):02d}"
        return await create_spreadsheet(s, user_id, title, expense_sheets(rows, title), source=f"expenses:{year}-{int(month):02d}")
    # template_document: an invoice, quotation, letter... made from a template (its body is markdown or plain text)
    from steer.templates.models import GeneratedDocument

    gd = await own(GeneratedDocument, ref)
    return await create_document(s, user_id, fmt, gd.title, markdown=gd.body or " ", source=f"template_document:{gd.id}")
