"""Files API. Every button in the app can make or download a file.

POST /v1/files/document      {"format": "pdf"|"docx", "title", "markdown"? | "blocks"?, "subtitle"?, "landscape"?}
POST /v1/files/spreadsheet   {"title", "sheets": [{"name", "headers", "rows", "column_types"?, "totals"?, "chart"?, "allow_formulas"?}]}
POST /v1/files/export        {"kind": quiz|lesson_plan|deck|gradebook|expenses|template_document, "id"?, "format", "answers"?, "year"?, "month"?, "class_name"?}
GET  /v1/files               list            GET /v1/files/{id}           details
GET  /v1/files/{id}/download the file       DELETE /v1/files/{id}
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session

from . import service as svc
from .models import MEDIA_TYPES

router = APIRouter(prefix="/v1/files", tags=["files"])


class DocIn(BaseModel):
    format: str = "pdf"
    title: str = Field(default="Document", max_length=200)
    markdown: str | None = None
    blocks: list[dict[str, Any]] | None = None
    subtitle: str = Field(default="", max_length=400)
    landscape: bool = False


class SheetIn(BaseModel):
    title: str = Field(default="Spreadsheet", max_length=200)
    sheets: list[dict[str, Any]]


class ExportIn(BaseModel):
    kind: str
    id: str | None = None
    format: str = "pdf"
    answers: str = "separate"
    year: int | None = None
    month: int | None = None
    class_name: str | None = None
    illustrate: bool = False  # add a new FLUX illustration (quiz, lesson plan, flashcards)


def _err(exc: svc.FilesError) -> HTTPException:
    return HTTPException(exc.status, str(exc))


@router.post("/document", status_code=201)
async def make_document(body: DocIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await svc.create_document(s, user, body.format, body.title, markdown=body.markdown, blocks=body.blocks,
                                        subtitle=body.subtitle, landscape=body.landscape, app=app)
    except svc.FilesError as exc:
        raise _err(exc) from exc
    await s.commit()
    return {**row.to_dict(), "warnings": getattr(row, "warnings", [])}


@router.post("/spreadsheet", status_code=201)
async def make_spreadsheet(body: SheetIn, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await svc.create_spreadsheet(s, user, body.title, body.sheets)
    except svc.FilesError as exc:
        raise _err(exc) from exc
    await s.commit()
    return row.to_dict()


@router.post("/export", status_code=201)
async def export(body: ExportIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await svc.export_item(s, user, body.kind, body.id, body.format, answers=body.answers, year=body.year,
                                    month=body.month, class_name=body.class_name, illustrate=body.illustrate, app=app)
    except svc.FilesError as exc:
        raise _err(exc) from exc
    await s.commit()
    return {**row.to_dict(), "warnings": getattr(row, "warnings", [])}


@router.get("")
async def list_files(limit: int = 50, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [f.to_dict() for f in await svc.list_files(s, user, limit)]


@router.get("/{file_id}")
async def one(file_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    row = await svc.get_file(s, user, file_id)
    if row is None:
        raise HTTPException(404, "file not found")
    return row.to_dict()


@router.get("/{file_id}/download")
async def download(file_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    from steer import storage

    row = await svc.get_file(s, user, file_id)
    data = await storage.read(row.storage_path) if row is not None else None
    if row is None or data is None:
        raise HTTPException(404, "file not found")
    return Response(content=data, media_type=MEDIA_TYPES.get(row.kind, "application/octet-stream"),
                    headers={"Content-Disposition": f'attachment; filename="{row.filename}"', "X-Content-Type-Options": "nosniff",
                             "Cache-Control": "private, no-store"})


@router.delete("/{file_id}", status_code=204)
async def remove(file_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    if not await svc.delete_file(s, user, file_id):
        raise HTTPException(404, "file not found")
    await s.commit()
