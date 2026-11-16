"""STEER makes real PDF, Word and Excel files, and exports quizzes and other records into them."""

import io

import pytest
from PIL import Image

from steer.files.blocks import markdown_to_blocks
from tests.conftest import USER

MD = """# Photosynthesis

Plants turn **light** into *chemical* energy. Costs ₦14,500 — “quoted”.

- Chlorophyll absorbs light
- Oxygen is released

1. Light reactions
2. Calvin cycle

| Stage | Where |
|---|---|
| Light | Thylakoid |
| Calvin | Stroma |

> Remember: 6CO2 + 6H2O → C6H12O6 + 6O2

<!-- pagebreak -->

## Practice
"""


def test_markdown_parsing():
    b = markdown_to_blocks(MD)
    kinds = [x["type"] for x in b]
    assert kinds == ["heading", "paragraph", "bullets", "numbered", "table", "quote", "page_break", "heading"]
    assert b[4]["rows"] == [["Light", "Thylakoid"], ["Calvin", "Stroma"]]


async def _download(client, f):
    r = await client.get(f["download"])
    assert r.status_code == 200
    return r


@pytest.mark.asyncio
async def test_pdf_and_docx(client):
    r = await client.post("/v1/files/document", json={"format": "pdf", "title": "Biology notes", "markdown": MD})
    assert r.status_code == 201, r.text
    f = r.json()
    assert f["kind"] == "pdf" and f["filename"] == "Biology_notes.pdf"
    pdf = await _download(client, f)
    assert pdf.headers["content-type"] == "application/pdf" and pdf.content[:5] == b"%PDF-"
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(pdf.content))
    text = "\n".join(p.extract_text() for p in reader.pages)
    assert len(reader.pages) == 2 and "Photosynthesis" in text and "Thylakoid" in text

    r = await client.post("/v1/files/document", json={"format": "docx", "title": "Biology notes", "markdown": MD})
    docx_bytes = (await _download(client, r.json())).content
    from docx import Document

    d = Document(io.BytesIO(docx_bytes))
    all_text = "\n".join(p.text for p in d.paragraphs)
    assert "Chlorophyll absorbs light" in all_text and d.tables[0].cell(1, 1).text == "Thylakoid"
    assert any(run.bold and run.text == "light" for p in d.paragraphs for run in p.runs)

    listed = (await client.get("/v1/files")).json()
    assert {x["kind"] for x in listed} == {"pdf", "docx"}


@pytest.mark.asyncio
async def test_bad_specs(client):
    assert (await client.post("/v1/files/document", json={"format": "pptx", "title": "x", "markdown": "hi"})).status_code == 422
    assert (await client.post("/v1/files/document", json={"format": "pdf", "title": "x"})).status_code == 422
    bad = await client.post("/v1/files/document", json={"format": "pdf", "title": "x", "blocks": [{"type": "video"}]})
    assert bad.status_code == 422 and "unknown type" in bad.json()["detail"]


@pytest.mark.asyncio
async def test_spreadsheet_types_totals_chart_and_no_formula_injection(client):
    body = {"title": "Class scores", "sheets": [{
        "name": "Scores", "headers": ["Student", "Score", "Paid", "Note"],
        "rows": [["Ada", 78, "1,200.50", "=HYPERLINK(\"http://evil\")"], ["Bayo", 64, "800", "+cmd"]],
        "column_types": {"Score": "number", "Paid": "money"}, "totals": ["Score", "Paid"],
        "chart": {"type": "bar", "title": "Scores", "x": "Student", "y": ["Score"]}}]}
    r = await client.post("/v1/files/spreadsheet", json=body)
    assert r.status_code == 201, r.text
    content = (await _download(client, r.json())).content
    from openpyxl import load_workbook

    ws = load_workbook(io.BytesIO(content))["Scores"]
    assert ws["A1"].value == "Student" and ws["B2"].value == 78 and ws["C2"].value == 1200.5
    assert ws["D2"].data_type == "s" and ws["D2"].value.startswith("=HYPERLINK")  # stored as text, never run
    assert ws["B4"].value == "=SUM(B2:B3)" and ws.freeze_panes == "A2" and len(ws._charts) == 1

    bad = await client.post("/v1/files/spreadsheet", json={"title": "x", "sheets": [{"headers": ["a"], "rows": [[{"x": 1}]]}]})
    assert bad.status_code == 422


@pytest.mark.asyncio
async def test_images_only_from_the_users_own_documents(client, app):
    from steer.documents.service import ingest_document

    buf = io.BytesIO()
    Image.new("RGB", (40, 30), (200, 30, 30)).save(buf, "PNG")
    async with app.db.session_factory() as s:
        mine = await ingest_document(s, USER, "leaf.png", buf.getvalue(), mime_type="image/png")
        theirs = await ingest_document(s, "someone-else", "secret.png", buf.getvalue(), mime_type="image/png")
        await s.commit()
    md = f"# Leaf\n\n![A leaf](document:{mine.id})\n\n![Not mine](document:{theirs.id})\n"
    r = await client.post("/v1/files/document", json={"format": "docx", "title": "Leaf", "markdown": md})
    from docx import Document

    d = Document(io.BytesIO((await _download(client, r.json())).content))
    assert len(d.inline_shapes) == 1  # only the user's own image
    assert any("image not available" in p.text for p in d.paragraphs)


@pytest.mark.asyncio
async def test_export_quiz_as_exam_paper_with_answer_key(client, app):
    from steer.education.models import EduQuiz

    async with app.db.session_factory() as s:
        q = EduQuiz(user_id=USER, title="Cells test", subject="Biology", questions=[
            {"id": "q1", "type": "mcq", "prompt": "Where does photosynthesis happen?", "options": ["Mitochondria", "Chloroplast", "Nucleus"],
             "answer": "Chloroplast", "explanation": "Chloroplasts contain chlorophyll.", "points": 1},
            {"id": "q2", "type": "short_answer", "prompt": "Explain osmosis.", "answer": "Movement of water across a membrane", "points": 3}])
        s.add(q)
        await s.commit()
        qid = q.id
    r = await client.post("/v1/files/export", json={"kind": "quiz", "id": qid, "format": "pdf"})
    assert r.status_code == 201, r.text
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO((await _download(client, r.json())).content))
    first, rest = reader.pages[0].extract_text(), "\n".join(p.extract_text() for p in reader.pages[1:])
    assert "Where does photosynthesis happen?" in first and "Total: 4 marks" in first and "Chloroplasts contain" not in first
    assert "Answer key" in rest and "B. Chloroplast" in rest
    assert (await client.post("/v1/files/export", json={"kind": "quiz", "id": "nope", "format": "pdf"})).status_code == 404


@pytest.mark.asyncio
async def test_files_are_private(client, app):
    r = await client.post("/v1/files/document", json={"format": "pdf", "title": "Mine", "markdown": "hello"})
    fid = r.json()["id"]
    other = await client.get(f"/v1/files/{fid}/download", headers={"X-User-Id": "someone-else"})
    assert other.status_code == 404
    assert (await client.delete(f"/v1/files/{fid}")).status_code == 204
    assert (await client.get(f"/v1/files/{fid}")).status_code == 404
