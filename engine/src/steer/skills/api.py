"""Skills API: /v1/skills (the person's own skills; creating here is the person acting, so no approval queue)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_session

from . import service

router = APIRouter(prefix="/v1/skills", tags=["skills"])


class SkillIn(BaseModel):
    name: str = Field(max_length=41)
    title: str | None = Field(default=None, max_length=80)
    description: str = Field(max_length=300)
    instructions: str = Field(max_length=service.MAX_INSTRUCTIONS)
    tools: list[str] | None = None
    enabled: bool = True


class SkillPatch(BaseModel):
    name: str | None = Field(default=None, max_length=41)
    title: str | None = Field(default=None, max_length=80)
    description: str | None = Field(default=None, max_length=300)
    instructions: str | None = Field(default=None, max_length=service.MAX_INSTRUCTIONS)
    tools: list[str] | None = None
    enabled: bool | None = None


def _http(exc: Exception) -> HTTPException:
    if isinstance(exc, LookupError):
        return HTTPException(404, str(exc))
    return HTTPException(422, str(exc))


@router.get("")
async def list_skills(s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [r.to_dict(full=False) for r in await service.list_skills(s, user)]


@router.post("", status_code=201)
async def create_skill(body: SkillIn, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await service.create(s, user, body.model_dump(exclude_none=True))
    except (service.SkillError, LookupError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return row.to_dict()


@router.get("/{skill_id}")
async def get_skill(skill_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        return (await service.get(s, user, skill_id)).to_dict()
    except LookupError as exc:
        raise _http(exc) from exc


@router.patch("/{skill_id}")
async def update_skill(skill_id: str, body: SkillPatch, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await service.update(s, user, skill_id, body.model_dump(exclude_unset=True))
    except (service.SkillError, LookupError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return row.to_dict()


@router.delete("/{skill_id}", status_code=204)
async def delete_skill(skill_id: str, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        await service.delete(s, user, skill_id)
    except LookupError as exc:
        raise _http(exc) from exc
    await s.commit()
