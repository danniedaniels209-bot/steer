"""Code studio API: /v1/webcode (the person's own HTML/CSS/JS projects)."""

from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_session

from . import service

router = APIRouter(prefix="/v1/webcode", tags=["webcode"])


class ProjectIn(BaseModel):
    title: str = Field(max_length=80)
    description: str = Field(default="", max_length=400)
    kind: str = "app"
    files: dict[str, str]


class ProjectPatch(BaseModel):
    title: str | None = Field(default=None, max_length=80)
    description: str | None = Field(default=None, max_length=400)
    kind: str | None = None
    files: dict[str, str] | None = None
    remove: list[str] | None = None
    replace_all: bool = False


def _http(exc: Exception) -> HTTPException:
    return HTTPException(404, str(exc)) if isinstance(exc, LookupError) else HTTPException(422, str(exc))


def _sealed_headers() -> dict[str, str]:
    return {"Content-Security-Policy": service.CSP, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
            "Cache-Control": "no-store", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()"}


@router.get("/projects")
async def list_projects(s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return {"projects": [p.to_dict() for p in await service.list_projects(s, user)]}


@router.post("/projects", status_code=201)
async def create_project(body: ProjectIn, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await service.create(s, user, title=body.title, description=body.description, kind=body.kind, files=body.files)
    except (service.WebCodeError, LookupError) as exc:
        raise _http(exc) from exc
    return row.to_dict(with_files=True)


@router.get("/projects/{project_id}")
async def get_project(project_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        return (await service.get(s, user, project_id)).to_dict(with_files=True)
    except LookupError as exc:
        raise _http(exc) from exc


@router.patch("/projects/{project_id}")
async def update_project(project_id: str, body: ProjectPatch, s: AsyncSession = Depends(get_session),
                         user: str = Depends(current_user)):
    try:
        row = await service.update(s, user, project_id, files=body.files, remove=body.remove, replace_all=body.replace_all,
                                   title=body.title, description=body.description, kind=body.kind)
    except (service.WebCodeError, LookupError) as exc:
        raise _http(exc) from exc
    return row.to_dict(with_files=True)


@router.post("/projects/{project_id}/undo")
async def undo_project(project_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        return (await service.undo(s, user, project_id)).to_dict(with_files=True)
    except (service.WebCodeError, LookupError) as exc:
        raise _http(exc) from exc


@router.delete("/projects/{project_id}", status_code=204)
async def delete_project(project_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        await service.delete(s, user, project_id)
    except LookupError as exc:
        raise _http(exc) from exc
    return Response(status_code=204)


@router.get("/projects/{project_id}/bundle")
async def bundle_project(project_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """The whole project as one sealed HTML page (JSON). The phone loads it into a sandboxed WebView with no network,
    so it also works offline once fetched."""
    try:
        row = await service.get(s, user, project_id)
    except LookupError as exc:
        raise _http(exc) from exc
    return {"id": row.id, "title": row.title, "version": row.version, "csp": service.CSP, "html": service.bundle(row.files)}


@router.get("/projects/{project_id}/preview", response_class=HTMLResponse)
async def preview_project(project_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """The sealed page itself, served with a CSP that blocks all network access and sandboxes it (unique origin)."""
    try:
        row = await service.get(s, user, project_id)
    except LookupError as exc:
        raise _http(exc) from exc
    return HTMLResponse(service.bundle(row.files), headers=_sealed_headers())


@router.get("/projects/{project_id}/export")
async def export_project(project_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Download as one .html file that opens in any browser (Share / Save to files)."""
    try:
        row = await service.get(s, user, project_id)
    except LookupError as exc:
        raise _http(exc) from exc
    name = re.sub(r"[^a-z0-9]+", "-", row.title.lower()).strip("-") or "project"
    return Response(service.bundle(row.files), media_type="text/html; charset=utf-8",
                    headers={**_sealed_headers(), "Content-Disposition": f'attachment; filename="{name}.html"'})
