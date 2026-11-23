from datetime import timedelta
from fastapi import HTTPException
from sqlalchemy import and_, delete, or_, select, update
from sqlalchemy.exc import IntegrityError

from steer.auth.service import aware
from steer.db import utcnow

from . import profiles
from .models import BOT_ID, Block, Call, CallMember, Connection, GroupInvite, Member, Message, NearbyShareCopy, PeopleProfile, Report


async def edge(session, first, second):
    low, high = sorted((first, second))
    return await session.scalar(select(Connection).where(Connection.low_id == low, Connection.high_id == high))


async def known_profile(session, actor, target_id):
    profile = await session.get(PeopleProfile, target_id)
    if profile is None:
        raise HTTPException(404, "person not found")
    if await profiles.visible(session, profile, actor):
        return profile
    # Prior contact, shared/requested room, targeted invite, or nearby share authorizes blocking/reporting without exposing strangers.
    if await edge(session, actor, target_id):
        return profile
    actor_rooms = select(Member.conversation_id).where(Member.user_id == actor, Member.state.in_(("active", "requested")))
    if await session.scalar(select(Member.id).where(Member.user_id == target_id, Member.state.in_(("active", "requested")),
                                                    Member.conversation_id.in_(actor_rooms)).limit(1)):
        return profile
    if await session.scalar(select(GroupInvite.id).where(
            GroupInvite.target_id == actor, GroupInvite.user_id == target_id,
            GroupInvite.revoked_at.is_(None)).limit(1)):
        return profile
    if await session.scalar(select(NearbyShareCopy.id).where(or_(
            and_(NearbyShareCopy.user_id == actor, NearbyShareCopy.source_user == target_id),
            and_(NearbyShareCopy.user_id == target_id, NearbyShareCopy.source_user == actor))).limit(1)):
        return profile
    if await session.scalar(select(Block.id).where(Block.user_id == actor, Block.blocked_id == target_id)):
        return profile
    raise HTTPException(404, "person not found")


DECLINE_COOLDOWN_DAYS = 7


async def request_connection(session, actor, target, token, engine):
    await profiles.require_profile(session, actor)
    person = await profiles.by_handle(session, target, actor, token, engine)
    if person.user_id == actor or person.user_id == BOT_ID:
        raise HTTPException(422, "choose another person; STEER can be added directly to a conversation")
    current = await edge(session, actor, person.user_id)
    if current and current.status in ("pending", "accepted"):
        raise HTTPException(409, "a pending request or connection already exists")
    if (current and current.status == "declined" and current.user_id == actor
            and aware(current.updated_at) + timedelta(days=DECLINE_COOLDOWN_DAYS) > utcnow()):
        raise HTTPException(429, "connection request was declined; wait 7 days before requesting again")
    if current:
        current.user_id, current.target_id, current.status = actor, person.user_id, "pending"
        current.created_at = current.updated_at = utcnow()
    else:
        low, high = sorted((actor, person.user_id))
        current = Connection(user_id=actor, target_id=person.user_id, low_id=low, high_id=high)
        session.add(current)
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "connection request already exists") from None
    return current


async def decide(session, actor, connection_id, action):
    current = await session.get(Connection, connection_id)
    if current is None or actor not in (current.user_id, current.target_id):
        raise HTTPException(404, "connection not found")
    other = current.target_id if actor == current.user_id else current.user_id
    if await profiles.blocked(session, actor, other):
        raise HTTPException(404, "connection not found")
    if action in ("accept", "decline"):
        allowed = actor == current.target_id and current.status == "pending"
        new_status = "accepted" if action == "accept" else "declined"
    elif action == "cancel":
        allowed = actor == current.user_id and current.status == "pending"
        new_status = "cancelled"
    else:
        allowed = current.status == "accepted"
        new_status = "removed"
    if not allowed:
        raise HTTPException(409, "this connection action is not available")
    changed = await session.execute(update(Connection).where(Connection.id == connection_id,
        Connection.status == current.status).values(status=new_status, updated_at=utcnow())
        .execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise HTTPException(409, "connection changed; refresh and try again")
    await session.flush()
    return {"id": connection_id, "status": new_status}


async def list_connections(session, actor, status="accepted"):
    rows = (await session.scalars(select(Connection).where(or_(Connection.user_id == actor,
        Connection.target_id == actor), Connection.status == status).order_by(Connection.created_at.desc()).limit(200))).all()
    visible = []
    for row in rows:
        other = row.target_id if row.user_id == actor else row.user_id
        if await profiles.blocked(session, actor, other):
            continue
        person = await session.get(PeopleProfile, other)
        if person:
            visible.append({"id": row.id, "status": row.status, "direction": "outgoing" if row.user_id == actor else "incoming",
                "user_id": person.user_id, "handle": person.handle, "display_name": person.display_name})
    return visible


async def block(session, actor, target_id):
    if actor == target_id:
        raise HTTPException(422, "cannot block yourself")
    await known_profile(session, actor, target_id)
    existing = await session.scalar(select(Block).where(Block.user_id == actor, Block.blocked_id == target_id))
    if existing is None:
        session.add(Block(user_id=actor, blocked_id=target_id))
    low, high = sorted((actor, target_id))
    await session.execute(update(Connection).where(Connection.low_id == low, Connection.high_id == high)
                          .values(status="removed", updated_at=utcnow()))
    # Stop further signaling on any shared active call. Clients must close already-negotiated media.
    actor_calls = select(CallMember.call_id).where(CallMember.user_id == actor)
    other_calls = select(CallMember.call_id).where(CallMember.user_id == target_id)
    calls = list((await session.scalars(select(Call).where(Call.id.in_(actor_calls), Call.id.in_(other_calls),
                                                      Call.status.in_(("ringing", "active"))))).all())
    for call in calls:
        call.status, call.ended_at, call.end_reason, call.active_key = "ended", utcnow(), "blocked", None
        await session.execute(update(CallMember).where(CallMember.call_id == call.id,
            CallMember.state.in_(("invited", "accepted"))).values(state="left", updated_at=utcnow()))
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        # Concurrent duplicate blocks are harmless, but callers should refresh the canonical state.
        raise HTTPException(409, "block state changed; refresh and try again") from None
    return [call.id for call in calls]


async def unblock(session, actor, target_id):
    await session.execute(delete(Block).where(Block.user_id == actor, Block.blocked_id == target_id))


async def report(session, actor, target_id, category, reason, message_id=None):
    if actor == target_id:
        raise HTTPException(422, "cannot report yourself")
    await known_profile(session, actor, target_id)
    if message_id:
        message = await session.get(Message, message_id)
        member = await session.scalar(select(Member.id).where(Member.user_id == actor,
            Member.conversation_id == message.conversation_id, Member.state.in_(("active", "requested")))) if message else None
        if not member or message.user_id != target_id:
            raise HTTPException(404, "message not found")
    record = Report(user_id=actor, target_id=target_id, category=category, reason=reason, message_id=message_id)
    session.add(record)
    await session.flush()
    return record
