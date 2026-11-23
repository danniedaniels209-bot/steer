"""Authenticated conversation and message APIs. No message bodies are logged."""
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow
from steer.documents.models import DocumentRecord

from . import conversations as service
from .models import BOT_ID, GroupInvite, Member, SteerMention

router = APIRouter(prefix="/v1/people", tags=["conversations"])


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NewConversation(Input):
    kind: Literal["direct", "group"]
    handle: str | None = Field(default=None, max_length=31)
    connect_token: str | None = Field(default=None, max_length=64)
    title: str = Field(default="", max_length=120)
    include_steer: bool = False


class Invitation(Input):
    handle: str | None = Field(default=None, max_length=31)
    role: Literal["admin", "member"] = "member"
    max_uses: int = Field(default=20, ge=1, le=256)
    days: int = Field(default=7, ge=1, le=30)


class Token(Input):
    token: str = Field(min_length=20, max_length=128)


class MessageIn(Input):
    text: str = Field(default="", max_length=10000)
    attachments: list[str] = Field(default_factory=list, max_length=8)
    reply_to_id: str | None = Field(default=None, max_length=32)


class TextIn(Input):
    text: str = Field(max_length=10000)


class Receipt(Input):
    delivered_seq: int | None = Field(default=None, ge=0)
    read_seq: int | None = Field(default=None, ge=0)


class Mute(Input):
    muted: bool


class Role(Input):
    role: Literal["admin", "member"]


class Owner(Input):
    user_id: str = Field(min_length=1, max_length=64)


def people(app):
    return app.engines["people"]


@router.post("/conversations", status_code=201)
async def create(body: NewConversation, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "conversation-create", 15)
    if body.kind == "direct":
        if not body.handle:
            raise HTTPException(422, "direct conversations require a handle")
        room = await service.create_direct(session, user, body.handle, body.connect_token, people(app))
    else:
        if not body.title.strip():
            raise HTTPException(422, "groups require a title")
        room = await service.create_group(session, user, body.title.strip(), include_steer=body.include_steer)
    await session.commit()
    return await service.room_dict(session, room, user)


@router.get("/conversations")
async def listing(requested: bool = False, user=Depends(current_user), session=Depends(get_session)):
    return await service.list_rooms(session, user, requested)


@router.get("/conversations/{conversation_id}")
async def detail(conversation_id: str, user=Depends(current_user), session=Depends(get_session)):
    room, _ = await service.membership(session, conversation_id, user, requested=True)
    return await service.room_dict(session, room, user)


@router.post("/conversations/{conversation_id}/request/{action}")
async def request_decision(conversation_id: str, action: Literal["accept", "decline"],
                           app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "request-decision", 30)
    result = await service.accept_request(session, user, conversation_id, action == "accept")
    await session.commit()
    return result


@router.post("/conversations/{conversation_id}/invites", status_code=201)
async def invite(conversation_id: str, body: Invitation, app=Depends(get_app),
                  user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "invite", 20)
    row, token = await service.invite(session, user, conversation_id, target_handle=body.handle,
        role=body.role, max_uses=body.max_uses, days=body.days)
    await session.commit()
    return {"id": row.id, "token": token, "target_id": row.target_id, "expires_at": row.expires_at,
            "join_url": app.settings.public_base_url.rstrip("/") + "/join?token=" + token}


@router.get("/invites")
async def invitations(user=Depends(current_user), session=Depends(get_session)):
    rows = (await session.scalars(select(GroupInvite).where(GroupInvite.target_id == user,
        GroupInvite.revoked_at.is_(None), GroupInvite.expires_at > utcnow(), GroupInvite.uses < GroupInvite.max_uses)
        .order_by(GroupInvite.created_at.desc()).limit(100))).all()
    from .profiles import blocked
    result = []
    for row in rows:
        if not await blocked(session, user, row.user_id):
            result.append({"id": row.id, "conversation_id": row.conversation_id, "inviter_id": row.user_id,
                           "role": row.role, "expires_at": row.expires_at})
    return result


@router.post("/invites/accept")
async def accept_link(body: Token, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "invite-accept", 20)
    room = await service.accept_invite(session, user, token=body.token)
    await session.commit()
    await session.refresh(room)
    return await service.room_dict(session, room, user)


@router.post("/invites/{invitation_id}/accept")
async def accept_targeted(invitation_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "invite-accept", 20)
    room = await service.accept_invite(session, user, invitation_id=invitation_id)
    await session.commit()
    await session.refresh(room)
    return await service.room_dict(session, room, user)


@router.post("/invites/{invitation_id}/decline")
async def decline_targeted(invitation_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "invite-decline", 30)
    row = await session.get(GroupInvite, invitation_id)
    if row is None or row.target_id != user or row.revoked_at is not None:
        raise HTTPException(404, "invitation not found")
    row.revoked_at = utcnow()
    await session.commit()
    return {"id": invitation_id, "status": "declined"}


@router.delete("/conversations/{conversation_id}/invites/{invitation_id}", status_code=204)
async def revoke_invite(conversation_id: str, invitation_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "invite-revoke", 30)
    await service.require_admin(session, conversation_id, user)
    row = await session.get(GroupInvite, invitation_id)
    if row is None or row.conversation_id != conversation_id:
        raise HTTPException(404, "invitation not found")
    row.revoked_at = utcnow()
    await session.commit()
    return Response(status_code=204)


@router.patch("/conversations/{conversation_id}/members/{target_id}")
async def change_role(conversation_id: str, target_id: str, body: Role,
                       app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "member-role", 30)
    ended = await service.change_member(session, user, conversation_id, target_id, role=body.role)
    await session.commit()
    if ended:
        await people(app).membership_revoked(target_id, ended)
    return {"user_id": target_id, "role": body.role}


@router.delete("/conversations/{conversation_id}/members/{target_id}", status_code=204)
async def remove(conversation_id: str, target_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "member-remove", 30)
    ended = await service.change_member(session, user, conversation_id, target_id, remove=True)
    await session.commit()
    await people(app).membership_revoked(target_id, ended)
    return Response(status_code=204)


@router.post("/conversations/{conversation_id}/transfer-owner")
async def transfer(conversation_id: str, body: Owner, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "owner-transfer", 10)
    await service.transfer_owner(session, user, conversation_id, body.user_id)
    await session.commit()
    return {"owner_id": body.user_id}


@router.post("/conversations/{conversation_id}/leave", status_code=204)
async def leave(conversation_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "conversation-leave", 20)
    ended = await service.leave(session, user, conversation_id)
    await session.commit()
    await people(app).membership_revoked(user, ended)
    return Response(status_code=204)


@router.put("/conversations/{conversation_id}/mute")
async def mute(conversation_id: str, body: Mute, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "conversation-mute", 60)
    _, member = await service.membership(session, conversation_id, user, requested=True)
    member.muted = body.muted
    await session.commit()
    return {"muted": member.muted}


@router.post("/conversations/{conversation_id}/steer", status_code=201)
async def add_bot(conversation_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "add-steer", 10)
    room, _ = await service.require_admin(session, conversation_id, user)
    await service.activate_member(session, room, BOT_ID, "member")
    await session.commit()
    return {"user_id": BOT_ID}


@router.post("/conversations/{conversation_id}/messages", status_code=201)
async def post(conversation_id: str, body: MessageIn, app=Depends(get_app),
                user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "message", 60)
    row = await service.post_message(session, user, conversation_id, **body.model_dump())
    await session.commit()
    await people(app).message_event("message.new", row.id)
    people(app).wake_mentions()
    return await service.message_dict(session, row, user)


@router.get("/conversations/{conversation_id}/messages")
async def messages(conversation_id: str, before: int | None = Query(default=None, ge=1),
                   after: int | None = Query(default=None, ge=0), limit: int = Query(default=40, ge=1, le=100),
                   user=Depends(current_user), session=Depends(get_session)):
    return await service.list_messages(session, user, conversation_id, before=before, after=after, limit=limit)


@router.patch("/messages/{message_id}")
async def edit(message_id: str, body: TextIn, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "message-edit", 60)
    row = await service.edit_message(session, user, message_id, body.text)
    await session.commit()
    await people(app).message_event("message.edited", row.id)
    return await service.message_dict(session, row, user)


@router.delete("/messages/{message_id}")
async def delete(message_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "message-delete", 60)
    row = await service.delete_message(session, user, message_id)
    await session.commit()
    await people(app).message_event("message.deleted", row.id)
    return await service.message_dict(session, row, user)


@router.put("/messages/{message_id}/reactions/{emoji}")
@router.delete("/messages/{message_id}/reactions/{emoji}")
async def reaction(message_id: str, emoji: str, request: Request, app=Depends(get_app),
                    user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "reaction", 60)
    row = await service.react(session, user, message_id, emoji, remove=request.method == "DELETE")
    await session.commit()
    await people(app).message_event("message.edited", row.id)
    return await service.message_dict(session, row, user)


@router.post("/conversations/{conversation_id}/receipts")
async def receipt(conversation_id: str, body: Receipt, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "receipt", 120)
    result = await service.receipt(session, user, conversation_id, **body.model_dump())
    await session.commit()
    await people(app).conversation_event(conversation_id, user, {"type": "read", **result})
    return result


@router.get("/messages/{message_id}/attachments/{document_id}")
async def attachment(message_id: str, document_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "attachment-download", 60)
    message = await service.get_message(session, user, message_id)
    document = await session.get(DocumentRecord, document_id) if document_id in message.attachments and not message.deleted_at else None
    if document is None or not Path(document.storage_path).is_file():
        raise HTTPException(404, "attachment not found")
    return FileResponse(document.storage_path, filename=document.filename, media_type="application/octet-stream",
                        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/messages/{message_id}/ask-steer", status_code=202)
async def ask(message_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    people(app).limiter.check(user, "ask-steer", 10)
    message = await service.get_message(session, user, message_id)
    await service.membership(session, message.conversation_id, user, write=True)
    await service.membership(session, message.conversation_id, BOT_ID, write=True)
    from . import profiles
    if message.deleted_at or await profiles.blocked(session, user, BOT_ID):
        raise HTTPException(409, "STEER is unavailable for this message")
    job = await session.scalar(select(SteerMention).where(SteerMention.message_id == message_id))
    if job is None:
        try:
            async with session.begin_nested():
                job = SteerMention(user_id=user, conversation_id=message.conversation_id, message_id=message_id)
                session.add(job)
                await session.flush()
        except IntegrityError:
            job = await session.scalar(select(SteerMention).where(SteerMention.message_id == message_id))
    await session.commit()
    people(app).wake_mentions()
    return {"id": job.id, "status": job.status}
