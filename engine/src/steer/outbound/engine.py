import asyncio
import logging
from contextlib import suppress
from datetime import timedelta

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from steer.agent.tools import ToolInputError
from steer.auth.service import ensure_not_suspended
from steer.db import new_id, utcnow
from steer.people.engine import RateLimiter
from steer.telegram.models import TelegramLink
from steer.tools.messaging import Draft

from . import service
from .config import OutboundSettings
from .credentials import Cipher, account_scope, delivery_scope
from .models import Delivery, SMTPAccount
from .transports import DeliveryFailure, Transports, mailbox

log = logging.getLogger(__name__)


class OutboundEngine:
    def __init__(self, app):
        self.app, self.settings = app, OutboundSettings()
        self.cipher, self.limiter = Cipher(app.settings.secret_key), RateLimiter()
        self.transport = Transports()
        self._worker, self._event = None, asyncio.Event()

    async def start(self):
        async with self.app.db.session_factory() as s:
            ids = select(Delivery.draft_id).where(Delivery.status == "sending")
            await s.execute(update(Draft).where(Draft.id.in_(ids)).values(status="unknown"))
            await s.execute(update(Delivery).where(Delivery.status == "sending").values(status="unknown",
                error_code="interrupted_send", payload_ciphertext="", finished_at=utcnow()))
            await s.commit()
        self._worker = asyncio.create_task(self._run())

    async def stop(self):
        if self._worker:
            self._worker.cancel()
            with suppress(asyncio.CancelledError):
                await self._worker
            self._worker = None

    async def _run(self):
        while True:
            try:
                try:
                    await asyncio.wait_for(self._event.wait(), 3)
                except asyncio.TimeoutError:
                    pass
                self._event.clear()
                await self.run_once()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.warning("Outbound worker unavailable")
                await asyncio.sleep(1)

    async def enqueue(self, s, user, draft_id):
        draft = await s.get(Draft, draft_id) if isinstance(draft_id, str) else None
        if draft is None or draft.user_id != user:
            raise ToolInputError("draft not found")
        previous = await s.scalar(select(Delivery).where(Delivery.user_id == user, Delivery.draft_id == draft_id))
        if previous is not None:
            return {"status": previous.status, "delivery": previous.to_dict(), "draft": draft.to_dict()}
        if draft.status != "draft":
            raise ToolInputError("draft is no longer sendable")
        if not draft.body.strip() or len(draft.body.encode()) > 65536 or len(draft.subject or "") > 200 or "\r" in (draft.subject or "") or "\n" in (draft.subject or ""):
            raise ToolInputError("message needs a body up to64KiB and a single-line subject up to200 characters")
        self.cipher.ready()
        await ensure_not_suspended(s, user)
        account_id, generation, recipient = None, None, str(draft.recipient or "").strip()
        if draft.channel == "email":
            try:
                recipient = mailbox(recipient)
            except DeliveryFailure as exc:
                raise ToolInputError(exc.code) from None
            account = await service.account_for(s, user)
            if account is None or not account.enabled:
                raise ToolInputError("configure your outbound SMTP account first")
            service.allowed_host(self, account.host)
            account_id, generation = account.id, account.generation
        elif draft.channel == "telegram":
            if len(draft.body.encode("utf-16-le")) // 2 > 4000:
                raise ToolInputError("Telegram message exceeds4000 UTF-16 units; shorten it before sending")
            links = list((await s.scalars(select(TelegramLink).where(TelegramLink.user_id == user, TelegramLink.active.is_(True),
                TelegramLink.telegram_user_id.is_not(None), TelegramLink.telegram_user_id != ""))).all())
            if recipient == "me" and len(links) == 1:
                recipient = links[0].chat_id
            if not any(link.chat_id == recipient for link in links):
                raise ToolInputError("Telegram recipient must be one of your active linked chats")
            telegram = self.app.engines.get("telegram")
            if telegram is None or telegram.ensure_client() is None:
                raise ToolInputError("Telegram bot is not configured")
        else:
            raise ToolInputError("delivery supports email and your linked Telegram chats; this channel is not connected")
        self.limiter.check(user, "outbound-send", 10)
        count = await s.scalar(select(func.count(Delivery.id)).where(Delivery.user_id == user, Delivery.created_at >= utcnow() - timedelta(days=1)))
        if count >= 100:
            raise ToolInputError("outbound daily limit reached")
        job = Delivery(id=new_id(), user_id=user, draft_id=draft_id, channel=draft.channel, recipient=recipient,
            account_id=account_id, account_generation=generation, status="pending", payload_ciphertext="")
        job.payload_ciphertext = self.cipher.seal(delivery_scope(job), {"subject": draft.subject or "", "body": draft.body})
        s.add(job)
        draft.status = "queued"
        try:
            await s.flush()  # The caller commits its approval/direct-action transaction before the worker can see it.
        except IntegrityError:
            await s.rollback()
            previous = await s.scalar(select(Delivery).where(Delivery.user_id == user, Delivery.draft_id == draft_id))
            if previous is None:
                raise
            return {"status": previous.status, "delivery": previous.to_dict()}
        return {"status": "queued", "delivery": job.to_dict(), "draft": draft.to_dict()}

    async def run_once(self, limit=10):
        async with self.app.db.session_factory() as s:
            rows = (await s.execute(select(Delivery.id, Delivery.user_id).where(Delivery.status == "pending")
                .order_by(Delivery.created_at, Delivery.id).limit(250))).all()
        seen, selected = set(), []
        for job_id, user in rows:
            if user not in seen and len(selected) < limit:
                seen.add(user)
                selected.append(job_id)
        for job_id in selected:
            await self.process(job_id)
        return len(selected)

    async def process(self, job_id):
        async with self.app.db.session_factory() as s:
            claim = await s.execute(update(Delivery).where(Delivery.id == job_id, Delivery.status == "pending")
                .values(status="sending").execution_options(synchronize_session=False))
            await s.commit()
            if claim.rowcount != 1:
                return
        failure, message_id, attempted = None, None, False
        try:
            async with self.app.db.session_factory() as s:
                job = await s.get(Delivery, job_id)
                await ensure_not_suspended(s, job.user_id)
                payload = self.cipher.open(delivery_scope(job), job.payload_ciphertext)
                channel, recipient = job.channel, job.recipient
                if channel == "email":
                    account = await s.get(SMTPAccount, job.account_id)
                    if account is None or not account.enabled or account.user_id != job.user_id or account.generation != job.account_generation:
                        raise DeliveryFailure("smtp_account_changed")
                    service.allowed_host(self, account.host)
                    credentials = self.cipher.open(account_scope(account), account.credential_ciphertext)
                    settings = account.to_dict()
                else:
                    link = await s.scalar(select(TelegramLink).where(TelegramLink.user_id == job.user_id,
                        TelegramLink.chat_id == recipient, TelegramLink.active.is_(True),
                        TelegramLink.telegram_user_id.is_not(None), TelegramLink.telegram_user_id != ""))
                    if link is None:
                        raise DeliveryFailure("telegram_link_removed")
            attempted = True
            if channel == "email":
                message_id = await self.transport.smtp(settings, credentials, recipient, payload["subject"], payload["body"],
                    f"<steer-{job_id}@{settings['from_email'].rsplit('@', 1)[1]}>")
            else:
                message_id = await self.transport.telegram(self.app, recipient, payload["body"])
            if not message_id:
                raise DeliveryFailure("send_outcome_unknown", uncertain=True)
        except asyncio.CancelledError:
            raise
        except DeliveryFailure as exc:
            failure = exc
        except ToolInputError:
            failure = DeliveryFailure("delivery_configuration_changed")
        except Exception:
            failure = DeliveryFailure("delivery_unavailable", uncertain=attempted)
        async with self.app.db.session_factory() as s:
            job = await s.get(Delivery, job_id)
            job.status = "unknown" if failure and failure.uncertain else "failed" if failure else "accepted"
            job.error_code = failure.code if failure else None
            job.provider_message_id = str(message_id)[:254] if message_id is not None else None
            job.payload_ciphertext, job.finished_at = "", utcnow()
            draft = await s.get(Draft, job.draft_id)
            if draft and draft.user_id == job.user_id:
                draft.status = "sent" if job.status == "accepted" else job.status
                if job.status == "accepted":
                    draft.sent_at = utcnow()
            await s.commit()


def build(app):
    return OutboundEngine(app)
