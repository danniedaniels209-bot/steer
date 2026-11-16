from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.tools import ToolInputError
from steer.api.deps import current_user, get_session

from . import service as s

router = APIRouter(prefix="/v1/templates", tags=["templates"])


class FillIn(BaseModel):
    values: dict[str, Any]
    title: str | None = None


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=50_000)
    category: str = Field(default="general", max_length=60)
    description: str | None = Field(default=None, max_length=500)


@router.get("")
async def list_templates(category: str | None = None, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [t.to_dict() for t in await s.list_templates(db, user, category)]


@router.post("", status_code=201)
async def create_template(body: TemplateIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        t = await s.save_template(db, user, body.name, body.body, body.category, body.description)
    except ToolInputError as exc:
        raise HTTPException(400, str(exc)) from exc
    await db.commit()
    return t.to_dict()


@router.get("/profile")
async def get_profile(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return await s.get_profile(db, user)


@router.put("/profile")
async def put_profile(data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    out = await s.update_profile(db, user, data)
    await db.commit()
    return out


@router.get("/documents")
async def documents(limit: int = 50, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [d.to_dict(with_body=False) for d in await s.list_documents(db, user, limit)]


@router.get("/documents/{doc_id}")
async def document(doc_id: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    d = await s.get_document(db, user, doc_id)
    if d is None:
        raise HTTPException(404, "document not found")
    return d.to_dict()


@router.post("/{template}/fill")
async def fill(template: str, body: FillIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    t = await s.find_template(db, user, template)
    if t is None:
        raise HTTPException(404, "template not found")
    try:
        out = await s.fill(db, user, t, body.values, body.title)
    except ToolInputError as exc:
        raise HTTPException(400, str(exc)) from exc
    await db.commit()
    return out
