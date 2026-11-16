"""One-process durable channel worker. Never invokes a personal agent."""
import asyncio
import logging
from contextlib import suppress
from datetime import datetime, timedelta

from sqlalchemy import select, update

from steer.auth.service import aware
from steer.db import utcnow
from steer.llm.context import user_scope
from steer.people.engine import RateLimiter
from steer.support import service as support
from steer.support.models import SupportMessage, SupportWorkspace

from . import service
from .credentials import ChannelCipher, connection_scope, job_scope
from .models import ChannelConnection, ChannelContact, ChannelInbox, ChannelOutbox
from .transports import ChannelFailure, Transports

log = logging.getLogger(__name__)


class SupportChannelsEngine:
    def __init__(self, app):
        self.app = app
        self.cipher = ChannelCipher(app.settings.secret_key)
        self.transport = Transports()
        self.limiter = RateLimiter()
        self._event = asyncio.Event()
        self._worker = None
        self.sms = None
        self.visitor_sockets = {}

    def wake(self):
        self._event.set()

    def register_sms(self, adapter):
        self.sms = adapter  # Explicit integration point; no provider or sends enabled by default.

    async def start(self):
        async with self.app.db.session_factory() as session:
            await session.execute(update(ChannelInbox).where(ChannelInbox.status == "processing").values(status="pending"))
            # A crash during an external send has an unknowable outcome. Never resend it automatically.
            await session.execute(update(ChannelOutbox).where(ChannelOutbox.status == "sending")
                .values(status="unknown", error_code="interrupted_send"))
            await session.commit()
        self._worker = asyncio.create_task(self._run())
        self.wake()

    async def stop(self):
        if self._worker:
            self._worker.cancel()
            with suppress(asyncio.CancelledError):
                await self._worker
        await self.transport.close()

    async def _run(self):
        while True:
            try:
                try:
                    await asyncio.wait_for(self._event.wait(), 5)
                except asyncio.TimeoutError:
                    pass
                self._event.clear()
                if await self.run_once() >= 20:
                    self.wake()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.warning("Support channel worker unavailable")
                await asyncio.sleep(1)

    async def run_once(self, limit=20):
        async with self.app.db.session_factory() as session:
            inbox = list((await session.scalars(select(ChannelInbox.id).where(ChannelInbox.status == "pending")
                .order_by(ChannelInbox.created_at, ChannelInbox.id).limit(limit))).all())
        for job_id in inbox:
            await self.process_inbox(job_id)
        async with self.app.db.session_factory() as session:
            outbox = list((await session.scalars(select(ChannelOutbox.id).where(ChannelOutbox.status == "pending",
                ChannelOutbox.next_attempt_at <= utcnow()).order_by(ChannelOutbox.created_at, ChannelOutbox.id).limit(limit))).all())
        for job_id in outbox:
            await self.process_outbox(job_id)
        return max(len(inbox), len(outbox))

    async def process_inbox(self, job_id):
        async with self.app.db.session_factory() as session:
            claim = await session.execute(update(ChannelInbox).where(ChannelInbox.id == job_id, ChannelInbox.status == "pending")
                .values(status="processing", attempts=ChannelInbox.attempts + 1))
            await session.commit()
            if claim.rowcount != 1:
                return
        try:
            async with self.app.db.session_factory() as session:
                job = await session.get(ChannelInbox, job_id)
                connection = await session.get(ChannelConnection, job.connection_id)
                if connection is None or not connection.enabled or connection.workspace_id != job.workspace_id:
                    raise ChannelFailure("channel_not_configured")
                workspace = await session.get(SupportWorkspace, job.workspace_id)
                if workspace is None:
                    raise ChannelFailure("workspace_unavailable")
                payload = self.cipher.open(job_scope(job, "inbox"), job.payload_ciphertext)
                with user_scope(workspace.owner_user_id):
                    if payload["type"] == "status":
                        await self._status_event(session, connection, payload)
                    else:
                        await self._customer_event(session, workspace, connection, payload)
                job.status, job.finished_at, job.payload_ciphertext = "done", utcnow(), ""
                await session.commit()  # Input completion + support reply + outbound queue are atomic.
        except Exception as exc:
            code = exc.code if isinstance(exc, ChannelFailure) else "processing_failed"
            async with self.app.db.session_factory() as session:
                await session.execute(update(ChannelInbox).where(ChannelInbox.id == job_id)
                    .values(status="failed", error_code=code, finished_at=utcnow()))
                await session.commit()
            log.warning("Support inbound processing failed")

    async def _customer_event(self, session, workspace, connection, payload):
        sender = payload["sender"]
        contact = await service.contact(session, connection, sender, datetime.fromisoformat(payload["timestamp"]))
        text = payload["text"]
        if text.strip().casefold() in {"stop", "unsubscribe"}:
            contact.opted_out = True
            return
        if text.strip().casefold() in {"start", "subscribe", "/start"}:
            contact.opted_out = False
        if contact.opted_out:
            return
        core = self.app.engines["support"]
        if connection.channel == "whatsapp" and not payload.get("media"):
            reply_to = payload.get("reply_to") or None
            if reply_to:
                previous = await session.scalar(select(ChannelOutbox).where(ChannelOutbox.connection_id == connection.id,
                    ChannelOutbox.recipient == sender, ChannelOutbox.provider_message_id == reply_to))
                if previous:
                    reply_to = "queued:" + previous.id
            result = await core.on_owner_message("whatsapp", sender, payload.get("original_text", text),
                reply_to=reply_to, workspace_id=workspace.id, session=session)
            if result is not None:
                return
        self.limiter.check(connection.id + ":" + sender, "customer-message", 12)
        started = utcnow()
        customer = await support.get_or_create_customer(session, workspace, connection.channel, sender,
            {"phone": sender} if connection.channel == "whatsapp" else {"name": payload.get("name")})
        output = await support.handle_customer_message(self.app, session, workspace, customer, text)
        replies = (await session.scalars(select(SupportMessage).where(SupportMessage.ticket_id == output["ticket"].id,
            SupportMessage.sender.in_(("ai", "system")), SupportMessage.created_at >= started)
            .order_by(SupportMessage.created_at, SupportMessage.id))).all()
        for message in replies:
            await service.queue_customer(self, workspace, output["ticket"], message)

    async def _status_event(self, session, connection, payload):
        row = await session.scalar(select(ChannelOutbox).where(ChannelOutbox.connection_id == connection.id,
            ChannelOutbox.provider_message_id == payload["message_id"], ChannelOutbox.recipient == payload["recipient"]))
        if row is None:
            return
        order = {"pending": 0, "sending": 0, "accepted": 1, "sent": 2, "delivered": 3, "read": 4}
        status = payload["status"]
        if status == "failed":
            if row.status not in ("delivered", "read"):
                row.status, row.error_code = "failed", "provider_delivery_failed"
        elif order.get(status, 0) > order.get(row.status, 0):
            row.status = status
        row.updated_at = utcnow()
        await self._message_delivery(session, row)

    async def _message_delivery(self, session, row):
        if row.message_id:
            message = await session.get(SupportMessage, row.message_id)
            if message:
                message.meta = {**(message.meta or {}), "delivery_status": row.status,
                    "delivered": row.status in ("delivered", "read"), "delivery_error": row.error_code}

    async def process_outbox(self, job_id):
        async with self.app.db.session_factory() as session:
            claim = await session.execute(update(ChannelOutbox).where(ChannelOutbox.id == job_id,
                ChannelOutbox.status == "pending", ChannelOutbox.next_attempt_at <= utcnow())
                .values(status="sending", attempts=ChannelOutbox.attempts + 1))
            await session.commit()
            if claim.rowcount != 1:
                return
        failure, result = None, None
        try:
            async with self.app.db.session_factory() as session:
                row = await session.get(ChannelOutbox, job_id)
                connection = await session.get(ChannelConnection, row.connection_id)
                if connection is None or not connection.enabled or connection.workspace_id != row.workspace_id:
                    raise ChannelFailure("channel_not_configured")
                credentials = self.cipher.open(connection_scope(connection), connection.credential_ciphertext)
                text = self.cipher.open(job_scope(row, "outbox"), row.body_ciphertext)["text"]
                contact = await session.scalar(select(ChannelContact).where(ChannelContact.connection_id == connection.id,
                    ChannelContact.external_id == row.recipient))
                if contact and contact.opted_out:
                    raise ChannelFailure("recipient_opted_out")
                if connection.channel == "whatsapp":
                    result = await self.transport.send_whatsapp(connection, credentials, row.recipient, text,
                        last_inbound=contact.last_inbound_at if contact else None, purpose=row.purpose)
                elif connection.channel == "telegram":
                    result = await self.transport.send_telegram(credentials, row.recipient, text)
                else:
                    raise ChannelFailure("channel_not_supported")
        except ChannelFailure as exc:
            failure = exc
        except Exception:
            failure = ChannelFailure("send_failed", uncertain=True)
        async with self.app.db.session_factory() as session:
            row = await session.get(ChannelOutbox, job_id)
            row.updated_at = utcnow()
            if failure:
                row.error_code = failure.code
                if failure.uncertain:
                    row.status = "unknown"
                elif failure.retry and row.attempts < 3:
                    row.status, row.next_attempt_at = "pending", utcnow() + timedelta(seconds=30 * row.attempts)
                else:
                    row.status = "failed"
                if row.status in ("failed", "unknown"):
                    from steer.notifications.service import send_notification
                    await send_notification(session, row.user_id, "Support reply needs attention",
                        "Open your business support inbox to check the reply status.", category="support", source_engine="support_channels")
            else:
                row.status, row.provider_message_id, row.error_code = "accepted", result.message_id, None
                row.body_ciphertext = ""  # Don't retain another copy after provider acceptance.
            await self._message_delivery(session, row)
            await session.commit()


def build(app):
    engine = SupportChannelsEngine(app)
    core = app.engines["support"]

    async def deliver(workspace, ticket, message):
        await service.queue_customer(engine, workspace, ticket, message)

    async def owner_send(target, text, *, workspace_id, session):
        workspace = await session.get(SupportWorkspace, workspace_id)
        if workspace is None:
            raise ChannelFailure("workspace_unavailable")
        return await service.queue_owner(engine, workspace, target, text)

    core.register_channel("whatsapp", deliver)
    core.register_channel("telegram", deliver)
    core.register_owner_channel("whatsapp", owner_send, scoped=True)
    return engine
