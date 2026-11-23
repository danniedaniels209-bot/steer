import hashlib
import json
import re
import secrets
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import and_, case, delete, exists, or_, select, update
from sqlalchemy.exc import IntegrityError

from steer.auth.service import aware, token_hash
from steer.db import utcnow
from steer.documents.models import DocumentRecord

from . import profiles
from .models import BOT_ID, Block, Conversation, GroupInvite, Member, Message, PeopleProfile, Reaction, SteerMention

ADMIN_ROLES = {"owner", "admin"}
WRITER_ROLES = {"owner", "admin", "member"}
MAX_MESSAGE_ATTACHMENT_BYTES = 32 * 1024 * 1024


async def membership(session, conversation_id, user_id, *, write=False, requested=False, allow_blocked=False):
    room = await session.get(Conversation, conversation_id)
    member = await session.scalar(select(Member).where(Member.conversation_id == conversation_id, Member.user_id == user_id))
    allowed = ("active", "requested") if requested else ("active",)
    if room is None or member is None or member.state not in allowed:
        raise HTTPException(404, "conversation not found")
    if room.kind == "direct" and not allow_blocked:
        other = await session.scalar(select(Member.user_id).where(Member.conversation_id == room.id, Member.user_id != user_id))
        if other and await profiles.blocked(session, user_id, other):
            raise HTTPException(404, "conversation not found")
    if write and (member.state != "active" or member.role not in WRITER_ROLES):
        raise HTTPException(403, "conversation is read-only")
    return room, member


async def require_admin(session, conversation_id, user_id, manager=None):
    room, member = await membership(session, conversation_id, user_id, write=True)
    if member.role not in ADMIN_ROLES:
        raise HTTPException(403, "conversation administrator required")
    if room.managed_by and room.managed_by != manager:
        raise HTTPException(409, "manage this conversation through its space")
    return room, member


async def members(session, conversation_id, viewer):
    await membership(session, conversation_id, viewer, requested=True)
    rows = (await session.execute(select(Member, PeopleProfile).join(PeopleProfile, PeopleProfile.user_id == Member.user_id)
        .where(Member.conversation_id == conversation_id, Member.state.in_(("active", "requested"))))).all()
    result = []
    for member, profile in rows:
        if not await profiles.blocked(session, viewer, profile.user_id):
            result.append({"user_id": member.user_id, "handle": profile.handle, "display_name": profile.display_name,
                           "role": member.role, "state": member.state})
    return result


async def room_dict(session, room, viewer):
    _, member = await membership(session, room.id, viewer, requested=True)
    read_seq = max(member.read_seq, room.request_start_seq) if member.state == "requested" else member.read_seq
    return {"id": room.id, "kind": room.kind, "title": room.title, "managed_by": room.managed_by,
            "role": member.role, "state": member.state, "muted": member.muted, "last_seq": room.last_seq,
            "read_seq": read_seq, "history_start_seq": room.request_start_seq + 1 if member.state == "requested" else 1,
            "members": await members(session, room.id, viewer)}


async def create_direct(session, actor, target_handle, connect_token=None, engine=None):
    await profiles.require_profile(session, actor)
    target = await profiles.by_handle(session, target_handle, actor, connect_token, engine)
    if target.user_id == actor:
        raise HTTPException(422, "choose another participant")
    mutual = target.user_id == BOT_ID or await profiles.connected(session, actor, target.user_id)
    if not mutual and not target.allow_message_requests:
        raise HTTPException(403, "this person accepts messages from connections only")
    key = hashlib.sha256(json.dumps(sorted((actor, target.user_id))).encode()).hexdigest()
    room = await session.scalar(select(Conversation).where(Conversation.direct_key == key))
    if room:
        participant = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id == actor))
        if participant.state == "left":
            raise HTTPException(403, "ask the other participant to reopen this conversation")
        other = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id == target.user_id))
        if other.state == "left":
            # a stranger may not reopen a chat the other person walked away from (no re-messaging after they left)
            if not mutual:
                raise HTTPException(403, "recipient left this conversation")
            # between connections: never pull someone silently back in, but never lock two people out for good either.
            # The reopened chat reaches them as a message request they can accept or decline.
            other.state = "requested"
            room.request_start_seq = room.last_seq
            room.request_accepted = False
            await session.flush()
        return room
    room = Conversation(user_id=actor, kind="direct", direct_key=key, member_count=2, request_accepted=False)
    session.add(room)
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "conversation already exists; refresh your list") from None
    session.add_all([Member(conversation_id=room.id, user_id=actor, role="member"),
                     Member(conversation_id=room.id, user_id=target.user_id, role="member", state="active" if mutual else "requested")])
    await session.flush()
    return room


async def create_group(session, actor, title, *, include_steer=False, manager=None):
    await profiles.require_profile(session, actor)
    room = Conversation(user_id=actor, kind="group", title=title, managed_by=manager, member_count=2 if include_steer else 1)
    session.add(room)
    await session.flush()
    session.add(Member(conversation_id=room.id, user_id=actor, role="owner"))
    if include_steer:
        await profiles.ensure_steer(session)
        session.add(Member(conversation_id=room.id, user_id=BOT_ID, role="member"))
    await session.flush()
    return room


async def list_rooms(session, actor, requested=False):
    rows = (await session.scalars(select(Conversation).join(Member, Member.conversation_id == Conversation.id)
        .where(Member.user_id == actor, Member.state == ("requested" if requested else "active"))
        .order_by(Conversation.updated_at.desc()).limit(100))).all()
    result = []
    for room in rows:
        try:
            result.append(await room_dict(session, room, actor))
        except HTTPException as exc:
            if exc.status_code != 404:
                raise
    return result


async def accept_request(session, actor, conversation_id, accept):
    room, member = await membership(session, conversation_id, actor, requested=True)
    if room.kind != "direct" or member.state != "requested":
        raise HTTPException(409, "no message request is waiting")
    member.state = "active" if accept else "left"
    room.request_accepted = accept
    await session.flush()
    return {"id": room.id, "status": "accepted" if accept else "declined"}


async def invite(session, actor, conversation_id, *, target_handle=None, role="member", max_uses=20, days=7, manager=None):
    room, member = await require_admin(session, conversation_id, actor, manager)
    if room.kind != "group":
        raise HTTPException(409, "direct conversations have no group invites")
    allowed = {"member", "viewer"} if manager == "spaces" else {"member"}
    if member.role == "owner":
        allowed.add("admin")
    if role not in allowed or (role == "admin" and not target_handle):
        raise HTTPException(403, "this invitation cannot grant that role")
    target = None
    if target_handle:
        target = await profiles.by_handle(session, target_handle, actor, engine=None)
        if target.user_id != BOT_ID and not await profiles.connected(session, actor, target.user_id) and not target.allow_message_requests:
            raise HTTPException(403, "connect with this person before inviting them")
    token = secrets.token_urlsafe(32)
    invitation = GroupInvite(user_id=actor, conversation_id=room.id, target_id=target.user_id if target else None,
        role=role, token_hash=token_hash(token), max_uses=1 if target else max_uses, expires_at=utcnow() + timedelta(days=days))
    session.add(invitation)
    await session.flush()
    return invitation, token


async def activate_member(session, room, user_id, role):
    member = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id == user_id))
    if member and member.state == "active":
        return member
    changed = await session.execute(update(Conversation).where(Conversation.id == room.id, Conversation.member_count < 256)
        .values(member_count=Conversation.member_count + 1).execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise HTTPException(409, "conversation has reached 256 members")
    if member:
        member.state, member.role = "active", role
    else:
        member = Member(conversation_id=room.id, user_id=user_id, role=role)
        session.add(member)
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "membership changed; refresh and try again") from None
    return member


async def accept_invite(session, actor, *, token=None, invitation_id=None, manager=None):
    await profiles.require_profile(session, actor)
    if token:
        invitation = await session.scalar(select(GroupInvite).where(GroupInvite.token_hash == token_hash(token)))
    else:
        invitation = await session.get(GroupInvite, invitation_id)
        if invitation and invitation.target_id != actor:
            invitation = None
    if invitation is None or (invitation.target_id and invitation.target_id != actor):
        raise HTTPException(404, "invitation not found")
    room, creator = await require_admin(session, invitation.conversation_id, invitation.user_id, manager)
    if invitation.role == "admin" and creator.role != "owner":
        raise HTTPException(409, "invitation is no longer authorized")
    if invitation.revoked_at or aware(invitation.expires_at) <= utcnow():
        raise HTTPException(410, "invitation expired or revoked")
    active_ids = list((await session.scalars(select(Member.user_id).where(Member.conversation_id == room.id, Member.state == "active"))).all())
    for other in active_ids:
        if await profiles.blocked(session, actor, other):
            raise HTTPException(404, "invitation not found")
    existing = await session.scalar(select(Member).where(Member.user_id == actor, Member.conversation_id == room.id, Member.state == "active"))
    if existing:
        return room
    claimed = await session.execute(update(GroupInvite).where(GroupInvite.id == invitation.id,
        GroupInvite.revoked_at.is_(None), GroupInvite.expires_at > utcnow(), GroupInvite.uses < GroupInvite.max_uses)
        .values(uses=GroupInvite.uses + 1).execution_options(synchronize_session=False))
    if claimed.rowcount != 1:
        raise HTTPException(409, "invitation has been used")
    await activate_member(session, room, actor, invitation.role)
    return room


async def change_member(session, actor, conversation_id, target_id, *, role=None, remove=False, manager=None):
    room, admin = await require_admin(session, conversation_id, actor, manager)
    target = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id == target_id, Member.state == "active"))
    if target is None:
        raise HTTPException(404, "member not found")
    if target.role == "owner" or target_id == actor:
        raise HTTPException(409, "the owner cannot be removed or demoted; use ownership transfer")
    if admin.role != "owner" and (target.role == "admin" or role == "admin"):
        raise HTTPException(403, "only the owner can manage administrators")
    if remove:
        target.state = "left"
        await session.execute(update(Conversation).where(Conversation.id == room.id)
            .values(member_count=Conversation.member_count - 1).execution_options(synchronize_session=False))
        await session.execute(update(GroupInvite).where(GroupInvite.conversation_id == room.id, GroupInvite.user_id == target_id)
            .values(revoked_at=utcnow()))
        return await end_member_calls(session, room.id, target_id)
    else:
        allowed = {"admin", "member", "viewer"} if manager == "spaces" else {"admin", "member"}
        if role not in allowed:
            raise HTTPException(422, "invalid member role")
        target.role = role
        if role == "viewer":
            return await end_member_calls(session, room.id, target_id)
    return []


async def transfer_owner(session, actor, conversation_id, target_id, manager=None):
    room, owner = await require_admin(session, conversation_id, actor, manager)
    if room.kind != "group" or owner.role != "owner":
        raise HTTPException(403, "only the group owner can transfer ownership")
    target = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id == target_id, Member.state == "active"))
    if target is None or target.user_id in (actor, BOT_ID):
        raise HTTPException(422, "choose another active human member")
    # Lock the owner row through an atomic conditional update; stale owners cannot transfer twice.
    claimed = await session.execute(update(Member).where(Member.id == owner.id, Member.role == "owner")
        .values(role="admin").execution_options(synchronize_session=False))
    if claimed.rowcount != 1:
        raise HTTPException(409, "ownership changed")
    target.role, room.user_id = "owner", target_id


async def leave(session, actor, conversation_id, manager=None):
    room, member = await membership(session, conversation_id, actor, requested=True, allow_blocked=True)
    if room.managed_by and room.managed_by != manager:
        raise HTTPException(409, "leave through the space")
    if member.role == "owner":
        raise HTTPException(409, "transfer ownership before leaving")
    member.state = "left"
    if room.kind == "group":
        await session.execute(update(Conversation).where(Conversation.id == room.id)
            .values(member_count=Conversation.member_count - 1).execution_options(synchronize_session=False))
    await session.execute(update(GroupInvite).where(GroupInvite.conversation_id == room.id, GroupInvite.user_id == actor)
        .values(revoked_at=utcnow()))
    return await end_member_calls(session, room.id, actor)


async def end_member_calls(session, conversation_id, user_id):
    from .calls import finish
    from .models import Call, CallMember
    ids = select(CallMember.call_id).where(CallMember.user_id == user_id)
    active = list((await session.scalars(select(Call).where(Call.conversation_id == conversation_id,
        Call.id.in_(ids), Call.status.in_(("ringing", "active"))))).all())
    for call in active:
        await finish(session, call, "member_left")
    return [call.id for call in active]


async def steer_invoker_for(session, message):
    if message.user_id != BOT_ID or not message.reply_to_id:
        return None
    invoker = await session.scalar(select(SteerMention.user_id).where(SteerMention.message_id == message.reply_to_id))
    if invoker:
        return invoker
    parent = await session.get(Message, message.reply_to_id)
    return parent.user_id if parent and parent.user_id != BOT_ID else None


def visible_messages(conversation_id, actor):
    hidden_author = exists(select(Block.id).where(or_(
        and_(Block.user_id == actor, Block.blocked_id == Message.user_id),
        and_(Block.user_id == Message.user_id, Block.blocked_id == actor))))
    # Also hide @steer replies triggered by a user whom actor blocked (or who blocked actor).
    hidden_invoker = and_(
        Message.user_id == BOT_ID,
        Message.reply_to_id.is_not(None),
        exists(select(SteerMention.id).where(
            SteerMention.message_id == Message.reply_to_id,
            exists(select(Block.id).where(or_(
                and_(Block.user_id == actor, Block.blocked_id == SteerMention.user_id),
                and_(Block.user_id == SteerMention.user_id, Block.blocked_id == actor),
            ))),
        )),
    )
    return select(Message).where(Message.conversation_id == conversation_id, ~hidden_author, ~hidden_invoker)


async def get_message(session, actor, message_id):
    message = await session.get(Message, message_id)
    if message is None:
        raise HTTPException(404, "message not found")
    room, member = await membership(session, message.conversation_id, actor, requested=True)
    if member.state == "requested" and message.seq <= room.request_start_seq:
        raise HTTPException(404, "message not found")
    if await profiles.blocked(session, actor, message.user_id):
        raise HTTPException(404, "message not found")
    if message.user_id == BOT_ID:
        invoker = await steer_invoker_for(session, message)
        if invoker and await profiles.blocked(session, actor, invoker):
            raise HTTPException(404, "message not found")
    return message


async def message_dict(session, message, viewer):
    return (await message_dicts(session, [message], viewer))[0]


async def message_dicts(session, messages, viewer):
    if not messages:
        return []
    reactions = (await session.scalars(select(Reaction).where(Reaction.message_id.in_([m.id for m in messages])))).all()
    receipts = (await session.scalars(select(Member).where(
        Member.conversation_id.in_({m.conversation_id for m in messages}),
        Member.state == "active"))).all()
    blocks = (await session.scalars(select(Block).where(or_(Block.user_id == viewer, Block.blocked_id == viewer)))).all()
    hidden = {b.blocked_id if b.user_id == viewer else b.user_id for b in blocks}
    by_message = {}
    for reaction in reactions:
        if reaction.user_id not in hidden:
            by_message.setdefault(reaction.message_id, []).append({"user_id": reaction.user_id, "emoji": reaction.emoji})
    by_room = {}
    for recipient in receipts:
        if recipient.user_id not in hidden:
            by_room.setdefault(recipient.conversation_id, []).append(recipient)
    result = []
    for message in messages:
        peers = [p for p in by_room.get(message.conversation_id, []) if p.user_id != message.user_id]
        result.append({"id": message.id, "conversation_id": message.conversation_id, "user_id": message.user_id, "seq": message.seq,
            "text": message.text if not message.deleted_at else "", "attachments": message.attachments if not message.deleted_at else [],
            "reply_to_id": message.reply_to_id, "created_at": message.created_at, "edited_at": message.edited_at,
            "deleted_at": message.deleted_at, "reactions": by_message.get(message.id, []),
            "delivered_to": [p.user_id for p in peers if p.delivered_seq >= message.seq],
            "read_by": [p.user_id for p in peers if p.read_seq >= message.seq]})
    return result


async def post_message(session, actor, conversation_id, text, attachments=None, reply_to_id=None, *, invoker=None):
    room, _ = await membership(session, conversation_id, actor, write=True)
    pending_request = False
    if actor == BOT_ID:
        if not invoker or invoker == BOT_ID:
            raise HTTPException(403, "STEER posts require a human invoker")
        await membership(session, conversation_id, invoker, write=True)
        if await profiles.blocked(session, invoker, BOT_ID):
            raise HTTPException(403, "STEER is blocked")
    elif invoker is not None:
        raise HTTPException(403, "invalid trusted sender")
    text = text.strip()
    attachment_ids = list(dict.fromkeys(attachments or []))
    if (not text and not attachment_ids) or len(text) > 10000 or len(attachment_ids) > 8:
        raise HTTPException(422, "message needs text or up to 8 attachments; text maximum is 10000 characters")
    if room.kind == "direct":
        other = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id != actor))
        if other.state == "left":
            raise HTTPException(403, "recipient is not accepting messages")
        mutual = BOT_ID in (actor, other.user_id) or await profiles.connected(session, actor, other.user_id)
        target = await profiles.require_profile(session, other.user_id)
        if not mutual and not room.request_accepted and not (target.allow_message_requests and other.state == "requested"):
            raise HTTPException(403, "connect before messaging this person")
        if other.state == "requested" and room.last_seq > room.request_start_seq:
            raise HTTPException(409, "wait for the message request to be accepted")
        pending_request = other.state == "requested"
    if reply_to_id:
        parent = await get_message(session, actor, reply_to_id)
        if parent.conversation_id != conversation_id or parent.deleted_at:
            raise HTTPException(422, "reply target is unavailable in this conversation")
    attachment_bytes = 0
    for document_id in attachment_ids:
        doc = await session.get(DocumentRecord, document_id)
        if doc is None or doc.user_id not in (actor, invoker):
            raise HTTPException(404, "attachment not found")
        attachment_bytes += doc.size_bytes
    if attachment_bytes > MAX_MESSAGE_ATTACHMENT_BYTES:
        raise HTTPException(422, "message attachments exceed 32 MiB in total")
    conditions = [Conversation.id == room.id]
    if pending_request:
        conditions.append(Conversation.last_seq == Conversation.request_start_seq)
    seq = (await session.execute(update(Conversation).where(*conditions)
        .values(last_seq=Conversation.last_seq + 1, updated_at=utcnow()).returning(Conversation.last_seq)
        .execution_options(synchronize_session=False))).scalar_one_or_none()
    if seq is None:
        raise HTTPException(409, "wait for the message request to be accepted")
    message = Message(user_id=actor, conversation_id=conversation_id, seq=seq, text=text,
                      attachments=attachment_ids, reply_to_id=reply_to_id)
    session.add(message)
    await session.flush()
    if actor != BOT_ID and re.search(r"(?<![a-z0-9_.])@steer(?![a-z0-9_.])", text, re.I):
        bot = await session.scalar(select(Member).where(Member.conversation_id == room.id, Member.user_id == BOT_ID, Member.state == "active"))
        if bot and not await profiles.blocked(session, actor, BOT_ID):
            session.add(SteerMention(user_id=actor, conversation_id=room.id, message_id=message.id))
    return message


async def list_messages(session, actor, conversation_id, *, before=None, after=None, limit=40):
    room, member = await membership(session, conversation_id, actor, requested=True)
    if before is not None and after is not None:
        raise HTTPException(422, "use before or after, not both")
    query = visible_messages(conversation_id, actor)
    if member.state == "requested":
        query = query.where(Message.seq > room.request_start_seq)
    if before is not None:
        query = query.where(Message.seq < before)
    if after is not None:
        query = query.where(Message.seq > after).order_by(Message.seq.asc())
    else:
        query = query.order_by(Message.seq.desc())
    rows = list((await session.scalars(query.limit(limit + 1))).all())
    more, rows = len(rows) > limit, rows[:limit]
    if after is None:
        rows.reverse()
    return {"messages": await message_dicts(session, rows, actor), "has_more": more,
            "next_before": rows[0].seq if rows else before, "next_after": rows[-1].seq if rows else after}


async def edit_message(session, actor, message_id, text):
    message = await get_message(session, actor, message_id)
    await membership(session, message.conversation_id, actor, write=True)
    if message.user_id != actor:
        raise HTTPException(403, "only the author can edit a message")
    if message.deleted_at or aware(message.created_at) + timedelta(minutes=15) < utcnow():
        raise HTTPException(409, "the 15-minute edit window has closed")
    if not text.strip() and not message.attachments:
        raise HTTPException(422, "message cannot be empty")
    message.text, message.edited_at = text.strip(), utcnow()
    return message


async def delete_message(session, actor, message_id):
    message = await get_message(session, actor, message_id)
    _, member = await membership(session, message.conversation_id, actor, write=True)
    if message.user_id != actor and member.role not in ADMIN_ROLES:
        raise HTTPException(403, "only the author or group administrator can delete this message")
    message.text, message.attachments, message.deleted_at = "", [], utcnow()
    await session.execute(delete(Reaction).where(Reaction.message_id == message.id))
    return message


async def react(session, actor, message_id, emoji, remove=False):
    message = await get_message(session, actor, message_id)
    await membership(session, message.conversation_id, actor, write=True)
    if message.deleted_at:
        raise HTTPException(409, "message was deleted")
    if not emoji.strip() or len(emoji) > 16 or any(ord(ch) < 32 for ch in emoji):
        raise HTTPException(422, "invalid reaction")
    existing = await session.scalar(select(Reaction).where(Reaction.message_id == message_id, Reaction.user_id == actor, Reaction.emoji == emoji))
    if remove and existing:
        await session.delete(existing)
    elif not remove and not existing:
        try:
            async with session.begin_nested():
                session.add(Reaction(user_id=actor, message_id=message_id, emoji=emoji))
                await session.flush()
        except IntegrityError:
            pass  # An identical concurrent reaction is already present.
    return message


async def receipt(session, actor, conversation_id, delivered_seq=None, read_seq=None):
    room, member = await membership(session, conversation_id, actor)
    delivered = max(delivered_seq or 0, read_seq or 0)
    if delivered > room.last_seq or min(delivered_seq or 0, read_seq or 0) < 0:
        raise HTTPException(422, "receipt sequence is outside the conversation")
    await session.execute(update(Member).where(Member.id == member.id).values(
        delivered_seq=case((Member.delivered_seq < delivered, delivered), else_=Member.delivered_seq),
        read_seq=case((Member.read_seq < (read_seq or 0), read_seq or 0), else_=Member.read_seq))
        .execution_options(synchronize_session=False))
    await session.refresh(member)
    return {"conversation_id": room.id, "user_id": actor, "delivered_seq": member.delivered_seq, "read_seq": member.read_seq}
