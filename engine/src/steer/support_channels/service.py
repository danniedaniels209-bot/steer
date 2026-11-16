"""Tenant-scoped channel configuration, durable input and transactional output queues."""
import secrets

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_object_session

from steer.db import new_id, utcnow
from steer.support import service as support
from steer.support.models import SupportCustomer

from .credentials import connection_scope, job_scope
from .models import ChannelConnection, ChannelContact, ChannelInbox, ChannelOutbox
from .transports import ChannelFailure, digits


async def manage(session, workspace_id, actor):
    try:
        return await support.require_role(session, workspace_id, actor, support.CAN_MANAGE)
    except support.SupportError as exc:
        raise HTTPException(exc.status, str(exc)) from None


def metadata(connection, public_base):
    return {"id": connection.id, "workspace_id": connection.workspace_id, "channel": connection.channel,
        "external_id": connection.external_id, "enabled": connection.enabled, "settings": connection.settings,
        "webhook_url": public_base.rstrip("/") + "/hooks/support/" + connection.id,
        "created_at": connection.created_at, "updated_at": connection.updated_at}


async def configure(session, engine, workspace, channel, external_id, credentials, settings):
    engine.cipher.cipher()  # Missing encryption configuration fails before even checking the provider.
    row = await session.scalar(select(ChannelConnection).where(ChannelConnection.workspace_id == workspace.id,
        ChannelConnection.channel == channel))
    if row is None:
        row = ChannelConnection(id=new_id(), user_id=workspace.owner_user_id, workspace_id=workspace.id,
            channel=channel, external_id=external_id, settings=settings)
        session.add(row)
    else:
        # Old queued messages must never silently use a newly configured business number/bot.
        await cancel_pending(session, row.id)
        row.external_id, row.settings, row.enabled, row.updated_at = external_id, settings, True, utcnow()
    row.credential_ciphertext = engine.cipher.seal(connection_scope(row), credentials)
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, "that business number or bot is already configured") from None
    return row


async def cancel_pending(session, connection_id):
    await session.execute(update(ChannelInbox).where(ChannelInbox.connection_id == connection_id,
        ChannelInbox.status == "pending").values(status="failed", error_code="connection_changed", finished_at=utcnow()))
    await session.execute(update(ChannelOutbox).where(ChannelOutbox.connection_id == connection_id,
        ChannelOutbox.status == "pending").values(status="cancelled", error_code="connection_changed"))


async def revoke(session, connection):
    connection.enabled, connection.credential_ciphertext = False, ""
    await cancel_pending(session, connection.id)


async def active_connection(session, workspace_id, channel):
    row = await session.scalar(select(ChannelConnection).where(ChannelConnection.workspace_id == workspace_id,
        ChannelConnection.channel == channel, ChannelConnection.enabled.is_(True)))
    if row is None:
        raise ChannelFailure("channel_not_configured")
    return row


async def persist_event(session, engine, connection, event_id, payload):
    existing = await session.scalar(select(ChannelInbox).where(ChannelInbox.connection_id == connection.id,
        ChannelInbox.event_id == event_id))
    if existing:
        return False
    if len(event_id) > 200 or not event_id:
        raise HTTPException(422, "invalid channel event identifier")
    row = ChannelInbox(id=new_id(), user_id=connection.user_id, workspace_id=connection.workspace_id,
        connection_id=connection.id, event_id=event_id)
    row.payload_ciphertext = engine.cipher.seal(job_scope(row, "inbox"), payload)
    try:
        async with session.begin_nested():
            session.add(row)
            await session.flush()
    except IntegrityError:
        return False  # Provider retries/concurrent deliveries are idempotent.
    return True


async def enqueue(session, engine, workspace, connection, recipient, text, *, event_key=None, purpose="customer", message=None):
    if not connection.enabled or connection.workspace_id != workspace.id:
        raise ChannelFailure("channel_not_configured")
    if connection.channel == "whatsapp":
        recipient = digits(recipient)
    if not isinstance(text, str) or not text.strip() or len(text) > 4096:
        raise ChannelFailure("invalid_message")
    key = event_key or "owner:" + secrets.token_hex(20)
    existing = await session.scalar(select(ChannelOutbox).where(ChannelOutbox.connection_id == connection.id,
        ChannelOutbox.event_key == key))
    if existing:
        return existing
    row = ChannelOutbox(id=new_id(), user_id=workspace.owner_user_id, workspace_id=workspace.id,
        connection_id=connection.id, event_key=key, recipient=recipient, purpose=purpose,
        message_id=message.id if message else None)
    row.body_ciphertext = engine.cipher.seal(job_scope(row, "outbox"), {"text": text})
    session.add(row)
    await session.flush()
    if message:
        message.meta = {**(message.meta or {}), "delivery_status": "queued", "outbox_id": row.id}
    engine.wake()
    return row


async def queue_customer(engine, workspace, ticket, message):
    session = async_object_session(message) or async_object_session(workspace)
    if session is None:
        raise ChannelFailure("transaction_required")
    connection = await active_connection(session, workspace.id, ticket.channel)
    customer = await session.get(SupportCustomer, ticket.customer_id)
    if customer is None or customer.workspace_id != workspace.id or customer.channel != ticket.channel:
        raise ChannelFailure("customer_unavailable")
    await enqueue(session, engine, workspace, connection, customer.external_id, message.body,
        event_key="message:" + message.id, message=message)


async def queue_owner(engine, workspace, target, text):
    session = async_object_session(workspace)
    if session is None:
        raise ChannelFailure("transaction_required")
    connection = await active_connection(session, workspace.id, "whatsapp")
    row = await enqueue(session, engine, workspace, connection, target, text, purpose="owner")
    # The webhook maps real reply-to IDs back to this unique queue reference.
    return "queued:" + row.id


async def contact(session, connection, external_id, timestamp):
    row = await session.scalar(select(ChannelContact).where(ChannelContact.connection_id == connection.id,
        ChannelContact.external_id == external_id))
    if row is None:
        row = ChannelContact(user_id=connection.user_id, connection_id=connection.id,
            external_id=external_id, last_inbound_at=timestamp)
        session.add(row)
        await session.flush()
    else:
        from steer.auth.service import aware
        if aware(row.last_inbound_at) < timestamp:
            row.last_inbound_at = timestamp
    return row
