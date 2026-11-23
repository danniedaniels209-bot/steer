from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from steer.api.deps import current_user, get_app, get_session
from steer.db import new_id
from steer.documents.models import DocumentRecord

from . import connections, profiles
from .models import Block, PeopleProfile

router = APIRouter(tags=["people"])


def engine(app):
    value = app.engines.get("people")
    if value is None:
        raise HTTPException(503, "people engine unavailable")
    return value


async def optional_user(authorization: str | None = Header(None), x_user_id: str | None = Header(None), app=Depends(get_app)):
    if not authorization:
        from steer.llm.context import set_current_user
        set_current_user(None)
        return None
    return await current_user(app, authorization, x_user_id)


class ProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    handle: str | None = Field(default=None, min_length=3, max_length=31)
    display_name: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=500)
    avatar_document_id: str | None = Field(default=None, max_length=64)
    discoverability: Literal["everyone", "connections-of-connections", "nobody"] | None = None
    allow_message_requests: bool | None = None
    share_presence: bool | None = None


@router.get("/v1/people/me")
async def me(app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    return profiles.own_profile(await profiles.require_profile(session, user), engine(app))


@router.put("/v1/people/me")
async def update_me(body: ProfileIn, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    layer = engine(app)
    layer.limiter.check(user, "profile-update", 30, 60)
    changes = body.model_dump(exclude_unset=True)
    if any(value is None for key, value in changes.items() if key != "avatar_document_id"):
        raise HTTPException(422, "profile fields cannot be null")
    if "handle" in changes:
        clean = profiles.handle(changes["handle"])
        existing = await session.get(PeopleProfile, user)
        if existing is not None and existing.handle != clean:
            layer.limiter.check(user, "handle-change", 5, 3600)
    person = await profiles.update_profile(session, user, changes)
    await session.commit()
    return profiles.own_profile(person, layer)


@router.post("/v1/people/me/rotate-connect-token")
async def rotate_connect(app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    person = await profiles.require_profile(session, user)
    person.connect_nonce = new_id()
    await session.commit()
    return profiles.own_profile(person, engine(app))


@router.get("/p/{handle}")
async def public_profile(handle: str, request: Request, response: Response, connect: str | None = Query(None, max_length=64),
                         viewer=Depends(optional_user), app=Depends(get_app), session=Depends(get_session)):
    layer = engine(app)
    rate_key = f"user:{viewer}" if viewer else f"ip:{request.client.host if request.client else 'unknown'}"
    layer.limiter.check(rate_key, "public-profile", 60)
    person = await profiles.by_handle(session, handle, viewer, connect, layer)
    response.headers["Cache-Control"] = "no-store"
    return profiles.public_profile(person, layer)


@router.get("/p/{handle}/avatar")
async def avatar(handle: str, request: Request, connect: str | None = Query(None, max_length=64), viewer=Depends(optional_user),
                 app=Depends(get_app), session=Depends(get_session)):
    from pathlib import Path
    rate_key = f"user:{viewer}" if viewer else f"ip:{request.client.host if request.client else 'unknown'}"
    engine(app).limiter.check(rate_key, "public-avatar", 120)
    person = await profiles.by_handle(session, handle, viewer, connect, engine(app))
    doc = await session.get(DocumentRecord, person.avatar_document_id) if person.avatar_document_id else None
    if doc is None or doc.user_id != person.user_id or not Path(doc.storage_path).is_file():
        raise HTTPException(404, "avatar not found")
    return FileResponse(doc.storage_path, media_type=doc.mime_type,
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"})


@router.get("/v1/people/search")
async def search(q: str = Query(..., min_length=3, max_length=31), app=Depends(get_app),
                 user=Depends(current_user), session=Depends(get_session)):
    layer = engine(app)
    layer.limiter.check(user, "search", 30)
    return [profiles.public_profile(person, layer) for person in await profiles.search(session, user, q)]


class ConnectionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    handle: str = Field(min_length=3, max_length=31)
    connect_token: str | None = Field(default=None, max_length=64)


@router.post("/v1/people/connections", status_code=201)
async def request_connection(body: ConnectionIn, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    layer = engine(app)
    layer.limiter.check(user, "connection-request", 10)
    row = await connections.request_connection(session, user, body.handle, body.connect_token, layer)
    await session.commit()
    return {"id": row.id, "status": row.status}


@router.get("/v1/people/connections")
async def list_connections(status: Literal["accepted", "pending"] = "accepted", user=Depends(current_user), session=Depends(get_session)):
    return await connections.list_connections(session, user, status)


@router.post("/v1/people/connections/{connection_id}/{action}")
async def decide(connection_id: str, action: Literal["accept", "decline", "cancel", "remove"],
                 app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    engine(app).limiter.check(user, "connection-decision", 60)
    result = await connections.decide(session, user, connection_id, action)
    await session.commit()
    return result


class BlockIn(BaseModel):
    user_id: str = Field(min_length=1, max_length=64)


@router.post("/v1/people/blocks", status_code=204)
async def block(body: BlockIn, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    engine(app).limiter.check(user, "block", 30)
    ended_calls = await connections.block(session, user, body.user_id)
    await session.commit()
    hook = getattr(engine(app), "after_block", None)
    if hook:
        await hook(user, body.user_id, ended_calls)
    return Response(status_code=204)


@router.delete("/v1/people/blocks/{target_id}", status_code=204)
async def unblock(target_id: str, user=Depends(current_user), session=Depends(get_session)):
    await connections.unblock(session, user, target_id)
    await session.commit()
    return Response(status_code=204)


@router.get("/v1/people/blocks")
async def list_blocks(user=Depends(current_user), session=Depends(get_session)):
    rows = (await session.execute(select(Block, PeopleProfile).join(PeopleProfile, PeopleProfile.user_id == Block.blocked_id)
                                 .where(Block.user_id == user))).all()
    return [{"user_id": person.user_id, "handle": person.handle, "display_name": person.display_name} for _, person in rows]


class ReportIn(BlockIn):
    category: Literal["spam", "harassment", "impersonation", "other"]
    reason: str = Field(min_length=1, max_length=2000)
    message_id: str | None = Field(default=None, max_length=32)


@router.post("/v1/people/reports", status_code=201)
async def report(body: ReportIn, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    engine(app).limiter.check(user, "report", 5)
    row = await connections.report(session, user, body.user_id, body.category, body.reason, body.message_id)
    await session.commit()
    return {"id": row.id, "status": "received"}


from .conversation_api import router as conversation_router

router.include_router(conversation_router)

from .call_api import router as call_router
from .realtime import router as realtime_router

router.include_router(call_router)
router.include_router(realtime_router)

from .nearby_api import router as nearby_router
router.include_router(nearby_router)
from .share_import import router as share_import_router
router.include_router(share_import_router)
