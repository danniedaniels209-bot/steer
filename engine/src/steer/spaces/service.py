from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlalchemy import select, update

from steer.db import utcnow
from steer.education.sharing import compute_content_hash
from steer.people import conversations, profiles
from steer.people.models import BOT_ID, Member

from .models import Space, SpaceItem


class ItemData(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["task", "chore", "grocery", "bill"]
    title: str = Field(min_length=1, max_length=200)
    status: Literal["open", "done", "paid"] = "open"
    assignee_id: str | None = Field(default=None, max_length=64)
    due_at: datetime | None = None
    notes: str = Field(default="", max_length=4000)
    quantity: Decimal | None = Field(default=None, gt=0, le=Decimal("1000000"), max_digits=12, decimal_places=4)
    unit: str = Field(default="", max_length=24)
    amount: Decimal | None = Field(default=None, ge=0, le=Decimal("999999999.99"), max_digits=11, decimal_places=2)
    currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    recurrence: Literal["daily", "weekly", "monthly"] | None = None

    @model_validator(mode="after")
    def validate_kind(self):
        self.title = self.title.strip()
        if not self.title:
            raise ValueError("title cannot be blank")
        if self.due_at is not None and self.due_at.tzinfo is None:
            raise ValueError("due_at needs a timezone")
        if self.kind == "bill":
            if self.amount is None or self.currency is None or self.status == "done":
                raise ValueError("bills need amount/currency and status open or paid")
        elif self.amount is not None or self.currency is not None or self.status == "paid":
            raise ValueError("amount/currency/paid are bill fields")
        if self.kind != "grocery" and (self.quantity is not None or self.unit):
            raise ValueError("quantity/unit are grocery fields")
        if self.kind != "chore" and self.recurrence:
            raise ValueError("recurrence is a chore field")
        return self


class ItemPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["task", "chore", "grocery", "bill"] | None = None
    title: str | None = None
    status: Literal["open", "done", "paid"] | None = None
    assignee_id: str | None = None
    due_at: datetime | None = None
    notes: str | None = None
    quantity: Decimal | None = None
    unit: str | None = None
    amount: Decimal | None = None
    currency: str | None = None
    recurrence: Literal["daily", "weekly", "monthly"] | None = None


async def access(session, actor, space_id, *, write=False, admin=False):
    space = await session.get(Space, space_id)
    if space is None:
        raise HTTPException(404, "space not found")
    if admin:
        room, member = await conversations.require_admin(session, space.conversation_id, actor, "spaces")
    else:
        room, member = await conversations.membership(session, space.conversation_id, actor, write=write)
    if room.managed_by != "spaces":
        raise HTTPException(404, "space not found")
    return space, room, member


async def create(session, actor, name, include_steer=False):
    if not name.strip() or len(name) > 120:
        raise HTTPException(422, "space name must contain 1 to 120 characters")
    room = await conversations.create_group(session, actor, name.strip(), include_steer=include_steer, manager="spaces")
    space = Space(user_id=actor, conversation_id=room.id, name=name.strip())
    session.add(space)
    await session.flush()
    return space


async def space_dict(session, space, actor):
    _, room, _ = await access(session, actor, space.id)
    return {"id": space.id, "name": space.name, "conversation_id": room.id,
            "conversation": await conversations.room_dict(session, room, actor), "created_at": space.created_at}


async def listing(session, actor):
    rows = (await session.scalars(select(Space).join(Member, Member.conversation_id == Space.conversation_id)
        .where(Member.user_id == actor, Member.state == "active").order_by(Space.created_at.desc()).limit(100))).all()
    return [await space_dict(session, row, actor) for row in rows]


def item_dict(item):
    return {**(item.details or {}), **{name: getattr(item, name) for name in ("id", "space_id", "kind", "title", "status", "assignee_id",
        "due_at", "details", "version", "content_hash", "created_at", "updated_at", "deleted_at")}
        }


async def visible_item_dict(session, actor, item):
    result = item_dict(item)
    if result["assignee_id"] and await profiles.blocked(session, actor, result["assignee_id"]):
        result["assignee_id"] = None
    if item.user_id != actor and await profiles.blocked(session, actor, item.user_id):
        result["title"] = "[Hidden item]"
        result["notes"] = ""
        if isinstance(result.get("details"), dict):
            result["details"] = {**result["details"], "notes": ""}
        result["redacted"] = True
    return result


async def items(session, actor, space_id, *, kind=None, after=None, limit=50, include_deleted=False):
    await access(session, actor, space_id)
    query = select(SpaceItem).where(SpaceItem.space_id == space_id)
    if kind:
        query = query.where(SpaceItem.kind == kind)
    if not include_deleted:
        query = query.where(SpaceItem.deleted_at.is_(None))
    if after:
        query = query.where(SpaceItem.id > after)
    rows = list((await session.scalars(query.order_by(SpaceItem.id).limit(limit + 1))).all())
    return {"items": [await visible_item_dict(session, actor, item) for item in rows[:limit]], "has_more": len(rows) > limit,
            "next_after": rows[limit - 1].id if len(rows) > limit else None}


async def item(session, actor, space_id, item_id, write=False):
    space, room, member = await access(session, actor, space_id, write=write)
    result = await session.scalar(select(SpaceItem).where(SpaceItem.id == item_id, SpaceItem.space_id == space_id))
    if result is None or result.deleted_at:
        raise HTTPException(404, "space item not found")
    return space, room, member, result


async def validate_assignee(session, room, actor, target):
    if target:
        await conversations.membership(session, room.id, target, write=True)
        if target == BOT_ID or await profiles.blocked(session, actor, target):
            raise HTTPException(404, "assignee unavailable")


def values(data):
    payload = data.model_dump(mode="json")
    basic = {name: payload.pop(name) for name in ("kind", "title", "status", "assignee_id")}
    basic["due_at"] = data.due_at
    payload.pop("due_at")
    basic["details"] = payload
    basic["content_hash"] = compute_content_hash(data.kind, data.title, data.model_dump(mode="json"))
    return basic


async def create_item(session, actor, space_id, data):
    _, room, _ = await access(session, actor, space_id, write=True)
    await validate_assignee(session, room, actor, data.assignee_id)
    result = SpaceItem(user_id=actor, space_id=space_id, **values(data))
    session.add(result)
    await session.flush()
    return result


async def update_item(session, actor, space_id, item_id, data, expected_version):
    _, room, _, row = await item(session, actor, space_id, item_id, write=True)
    prior = {name: getattr(row, name) for name in ("kind", "title", "status", "assignee_id", "due_at")}
    try:
        data = ItemData.model_validate({**(row.details or {}), **prior, **data.model_dump(exclude_unset=True)})
    except ValidationError:
        raise HTTPException(422, "invalid shared item fields") from None
    await validate_assignee(session, room, actor, data.assignee_id)
    if row.kind != data.kind:
        raise HTTPException(422, "item kind cannot change")
    changed = await session.execute(update(SpaceItem).where(SpaceItem.id == row.id, SpaceItem.deleted_at.is_(None),
        SpaceItem.version == expected_version).values(**values(data), version=SpaceItem.version + 1, updated_at=utcnow())
        .execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise HTTPException(409, "item changed; reload before editing")
    await session.refresh(row)
    return row


async def delete_item(session, actor, space_id, item_id, expected_version):
    _, _, member, row = await item(session, actor, space_id, item_id, write=True)
    if member.role not in ("owner", "admin") and row.user_id != actor:
        raise HTTPException(403, "only the creator or administrator can delete an item")
    changed = await session.execute(update(SpaceItem).where(SpaceItem.id == row.id, SpaceItem.deleted_at.is_(None),
        SpaceItem.version == expected_version).values(deleted_at=utcnow(), updated_at=utcnow(), version=SpaceItem.version + 1)
        .execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise HTTPException(409, "item changed; reload before deleting")
    await session.refresh(row)
    return row
