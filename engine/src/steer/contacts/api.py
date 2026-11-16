"""FastAPI router for /v1/contacts."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service
from .models import ContactInteraction

router = APIRouter(prefix="/v1/contacts", tags=["contacts"])


class ContactCreateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    roles: list[str] = Field(default_factory=list, max_length=25)
    channels: dict[str, Any] = Field(default_factory=dict)
    email: str | None = Field(default=None, max_length=320)
    phone: str | None = Field(default=None, max_length=64)
    birthday: str | None = Field(default=None, max_length=32)
    cadence_weeks: int | None = Field(default=None, ge=1, le=104)
    last_contact_at: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=5000)


class ContactImportIn(BaseModel):
    format: str = Field(default="csv", max_length=16)  # csv | vcard
    content: str = Field(..., min_length=1, max_length=2_000_000)


class InteractionCreateIn(BaseModel):
    channel: str = Field(default="note", max_length=64)
    summary: str = Field(..., min_length=1, max_length=5000)
    occurred_at: str | None = Field(default=None, max_length=64)
    remember: bool = True


@router.get("")
async def find_contacts_route(
    q: str | None = Query(None),
    role: str | None = Query(None),
    limit: int = Query(25, ge=1, le=100),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    return await service.find_contacts(
        s,
        user,
        query=q,
        role=role,
        limit=limit,
        gateway=app.gateway,
    )


@router.post("", status_code=201)
async def add_contact_route(
    body: ContactCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        c = await service.add_or_update_contact(
            s,
            user,
            body.name,
            roles=body.roles,
            channels=body.channels,
            email=body.email,
            phone=body.phone,
            birthday=body.birthday,
            cadence_weeks=body.cadence_weeks,
            last_contact_at=body.last_contact_at,
            notes=body.notes,
            gateway=app.gateway,
        )
        await s.commit()
        return {"contact": c.to_dict()}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/import")
async def import_contacts_route(
    body: ContactImportIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    fmt = body.format.strip().lower()
    if fmt in ("vcard", "vcf"):
        rows = await service.import_contacts_vcard(s, user, body.content, gateway=app.gateway)
    elif fmt == "csv":
        rows = await service.import_contacts_csv(s, user, body.content, gateway=app.gateway)
    else:
        raise HTTPException(status_code=400, detail="format must be 'csv' or 'vcard'")
    await s.commit()
    return {"imported": len(rows), "contacts": [c.to_dict() for c in rows]}


@router.get("/stale")
async def stale_contacts_route(
    weeks: int | None = Query(None, ge=1, le=104),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = await service.find_stale_contacts(s, user, weeks=weeks, create_watchers=True)
    await s.commit()
    return {"stale": rows, "count": len(rows)}


@router.get("/{contact_id}")
async def get_contact_route(
    contact_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    c = await service.get_contact(s, user, contact_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Contact not found")
    interactions = list(
        (
            await s.scalars(
                select(ContactInteraction)
                .where(ContactInteraction.user_id == user, ContactInteraction.contact_id == c.id)
                .order_by(ContactInteraction.occurred_at.desc())
            )
        ).all()
    )
    return {"contact": c.to_dict(), "interactions": [i.to_dict() for i in interactions]}


@router.post("/{contact_id}/interactions", status_code=201)
async def log_interaction_route(
    contact_id: str,
    body: InteractionCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        out = await service.log_interaction(
            s,
            user,
            contact_id,
            body.summary,
            channel=body.channel,
            occurred_at=body.occurred_at,
            gateway=app.gateway,
            remember=body.remember,
        )
        await s.commit()
        return out
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
