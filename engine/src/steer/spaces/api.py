from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field

from steer.api.deps import current_user, get_app, get_session
from steer.people import conversations
from . import service

router = APIRouter(prefix="/v1/spaces", tags=["spaces"])


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NewSpace(Input):
    name: str = Field(min_length=1, max_length=120)
    include_steer: bool = False


class Invite(Input):
    handle: str | None = Field(default=None, max_length=31)
    role: Literal["admin", "member", "viewer"] = "member"
    max_uses: int = Field(default=20, ge=1, le=256)
    days: int = Field(default=7, ge=1, le=30)


class Accept(Input):
    token: str = Field(min_length=20, max_length=128)


class Role(Input):
    role: Literal["admin", "member", "viewer"]


class Owner(Input):
    user_id: str = Field(min_length=1, max_length=64)


class UpdateItem(service.ItemPatch):
    expected_version: int = Field(ge=1)


@router.post("", status_code=201)
async def create(body: NewSpace, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-create", 10)
    space = await service.create(session, user, **body.model_dump())
    await session.commit()
    return await service.space_dict(session, space, user)


@router.get("")
async def listing(user=Depends(current_user), session=Depends(get_session)):
    return await service.listing(session, user)


@router.get("/{space_id}")
async def detail(space_id: str, user=Depends(current_user), session=Depends(get_session)):
    space, _, _ = await service.access(session, user, space_id)
    return await service.space_dict(session, space, user)


@router.post("/{space_id}/invites", status_code=201)
async def invite(space_id: str, body: Invite, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "invite", 20)
    _, room, _ = await service.access(session, user, space_id, admin=True)
    row, token = await conversations.invite(session, user, room.id, target_handle=body.handle,
        role=body.role, max_uses=body.max_uses, days=body.days, manager="spaces")
    await session.commit()
    return {"id": row.id, "token": token, "expires_at": row.expires_at,
            "join_url": app.settings.public_base_url.rstrip("/") + "/join-space?token=" + token}


@router.post("/invites/accept")
async def accept(body: Accept, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "invite-accept", 20)
    room = await conversations.accept_invite(session, user, token=body.token, manager="spaces")
    from sqlalchemy import select
    from .models import Space
    space = await session.scalar(select(Space).where(Space.conversation_id == room.id))
    if space is None:
        raise HTTPException(404, "space invitation not found")
    await session.commit()
    return await service.space_dict(session, space, user)


@router.patch("/{space_id}/members/{target_id}")
async def role(space_id: str, target_id: str, body: Role, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-member", 30)
    _, room, _ = await service.access(session, user, space_id, admin=True)
    ended = await conversations.change_member(session, user, room.id, target_id, role=body.role, manager="spaces")
    await session.commit()
    if ended:
        await app.engines["people"].membership_revoked(target_id, ended)
    return {"user_id": target_id, "role": body.role}


@router.delete("/{space_id}/members/{target_id}", status_code=204)
async def remove(space_id: str, target_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-member", 30)
    _, room, _ = await service.access(session, user, space_id, admin=True)
    ended = await conversations.change_member(session, user, room.id, target_id, remove=True, manager="spaces")
    await session.commit()
    await app.engines["people"].membership_revoked(target_id, ended)
    return Response(status_code=204)


@router.post("/{space_id}/transfer-owner")
async def transfer(space_id: str, body: Owner, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-transfer", 10)
    space, room, _ = await service.access(session, user, space_id, admin=True)
    await conversations.transfer_owner(session, user, room.id, body.user_id, manager="spaces")
    space.user_id = body.user_id
    await session.commit()
    return {"owner_id": body.user_id}


@router.post("/{space_id}/leave", status_code=204)
async def leave(space_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-leave", 20)
    _, room, _ = await service.access(session, user, space_id)
    ended = await conversations.leave(session, user, room.id, manager="spaces")
    await session.commit()
    await app.engines["people"].membership_revoked(user, ended)
    return Response(status_code=204)


@router.get("/{space_id}/items")
async def items(space_id: str, kind: Literal["task", "chore", "grocery", "bill"] | None = None,
                after: str | None = Query(default=None, max_length=32), limit: int = Query(default=50, ge=1, le=100),
                include_deleted: bool = False, user=Depends(current_user), session=Depends(get_session)):
    return await service.items(session, user, space_id, kind=kind, after=after, limit=limit, include_deleted=include_deleted)


@router.post("/{space_id}/items", status_code=201)
async def create_item(space_id: str, body: service.ItemData, app=Depends(get_app),
                       user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-item", 60)
    row = await service.create_item(session, user, space_id, body)
    await session.commit()
    return service.item_dict(row)


@router.put("/{space_id}/items/{item_id}")
async def update_item(space_id: str, item_id: str, body: UpdateItem, app=Depends(get_app),
                       user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-item", 60)
    data = service.ItemPatch.model_validate(body.model_dump(exclude={"expected_version"}, exclude_unset=True))
    row = await service.update_item(session, user, space_id, item_id, data, body.expected_version)
    await session.commit()
    return service.item_dict(row)


@router.delete("/{space_id}/items/{item_id}")
async def delete_item(space_id: str, item_id: str, expected_version: int = Query(ge=1),
                       app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    app.engines["people"].limiter.check(user, "space-item", 60)
    row = await service.delete_item(session, user, space_id, item_id, expected_version)
    await session.commit()
    return service.item_dict(row)
