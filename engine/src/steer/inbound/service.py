import base64
import re
import secrets
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from steer.auth.service import ensure_not_suspended
from steer.db import new_id, utcnow

from .crypto import address_scope, digest, message_scope
from .models import InboundAddress, InboundMessage


def configured_domain(settings):
    domain = settings.inbound_domain.strip().lower()
    if len(domain) > 253 or not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?", domain) or "." not in domain:
        raise HTTPException(503, "configure STEER_INBOUND_DOMAIN first")
    if any(not label or len(label) > 63 or label.startswith("-") or label.endswith("-") for label in domain.split(".")):
        raise HTTPException(503, "invalid STEER_INBOUND_DOMAIN")
    return domain


def ready(engine):
    domain = configured_domain(engine.settings)
    if len(engine.settings.inbound_relay_secret.get_secret_value().encode()) < 32:
        raise HTTPException(503, "inbound requires STEER_INBOUND_RELAY_SECRET of at least 32 bytes")
    engine.cipher.ready()
    return domain


async def address_for(session, user_id):
    return await session.scalar(select(InboundAddress).where(InboundAddress.user_id == user_id))


def address_dict(engine, row):
    if row is None:
        return {"configured": False}
    return {"configured": True, "id": row.id, "address": engine.cipher.open(address_scope(row), row.address_ciphertext)["address"],
            "enabled": row.enabled, "instruction": row.instruction, "generation": row.generation}


async def rotate_address(engine, session, user_id, *, rotate=False):
    domain = ready(engine)
    row = await address_for(session, user_id)
    if row is not None and not rotate:
        return row
    if row is None:
        row = InboundAddress(id=new_id(), user_id=user_id, generation=1, enabled=True)
        session.add(row)
    else:
        row.generation += 1
        await cancel_queued(session, row)
    address = f"steer-{secrets.token_hex(24)}@{domain}"
    row.address_hash = digest(address.encode())
    row.address_ciphertext = engine.cipher.seal(address_scope(row), {"address": address})
    row.enabled, row.updated_at = True, utcnow()
    await session.commit()
    return row


async def cancel_queued(session, address):
    # A claimed agent run cannot be rolled back. The worker checks this generation again before launching.
    await session.execute(update(InboundMessage).where(InboundMessage.address_id == address.id,
        InboundMessage.status.in_(("pending", "ingesting"))).values(status="cancelled", payload_ciphertext="",
        error_code="address_changed", finished_at=utcnow()).execution_options(synchronize_session=False))


async def accept(engine, session, recipient, sender, raw, event):
    row = await session.scalar(select(InboundAddress).where(InboundAddress.address_hash == digest(recipient.encode()), InboundAddress.enabled.is_(True)))
    if row is None:
        raise HTTPException(404, "forwarding address unavailable")
    await ensure_not_suspended(session, row.user_id)
    previous = await session.scalar(select(InboundMessage).where(InboundMessage.address_id == row.id, InboundMessage.event_id == event))
    if previous is not None:
        return previous, True
    pending = await session.scalar(select(func.count(InboundMessage.id)).where(InboundMessage.user_id == row.user_id,
        InboundMessage.status.in_(("pending", "ingesting", "running"))))
    today = await session.scalar(select(func.count(InboundMessage.id)).where(InboundMessage.user_id == row.user_id,
        InboundMessage.created_at >= utcnow() - timedelta(days=1)))
    if pending >= 25 or today >= 100:
        raise HTTPException(429, "inbound email limit reached", headers={"Retry-After": "3600"})
    engine.limiter.check(row.user_id, "inbound-email", 20, 3600)
    job = InboundMessage(id=new_id(), user_id=row.user_id, address_id=row.id, generation=row.generation, event_id=event,
                         payload_ciphertext="", status="pending")
    job.payload_ciphertext = engine.cipher.seal(message_scope(job), {"raw": base64.b64encode(raw).decode(), "envelope_sender": sender})
    address_id = row.id
    session.add(job)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        previous = await session.scalar(select(InboundMessage).where(InboundMessage.address_id == address_id, InboundMessage.event_id == event))
        if previous is None:
            raise
        return previous, True
    return job, False
