"""Single-use recovery tokens and a private operator-mail queue. No credentials in API replies."""
import asyncio
import logging
import re
import secrets
from contextlib import suppress
from datetime import timedelta
from urllib.parse import urlsplit

from fastapi import HTTPException
from sqlalchemy import func, select, update

from steer.agent.tools import ToolInputError
from steer.db import new_id, utcnow
from steer.outbound.credentials import Cipher
from steer.outbound.transports import DeliveryFailure, Transports, mailbox
from steer.people.engine import RateLimiter

from .models import AccountSecurity, AuthMailJob, Credential, OneTimeToken, User
from .service import aware, ensure_not_suspended, token_hash

log = logging.getLogger(__name__)
ACCEPTED = {"accepted": True, "message": "If this address can receive this request, an email will be sent."}
QUEUE_LIMIT = 500
PURPOSE_QUEUE_LIMIT = 250
REQUESTER_QUEUE_LIMIT = 10


def mail_scope(job):
    return f"auth-mail:{job.id}:{job.user_id}:{job.kind}"


class RecoveryWorker:
    def __init__(self, app, auth):
        self.app, self.auth = app, auth
        self.cipher, self.transport = Cipher(app.settings.secret_key), Transports()
        self.limiter, self._worker = RateLimiter(), None
        self._request_lock = asyncio.Lock()

    def ready(self):
        settings = self.auth.settings
        base = settings.auth_recovery_base_url.rstrip("/")
        url = urlsplit(base)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment:
            raise HTTPException(503, "account email is not configured")
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?", settings.auth_smtp_host.lower()) or not settings.auth_smtp_username or not settings.auth_smtp_password.get_secret_value():
            raise HTTPException(503, "account email is not configured")
        if (settings.auth_smtp_tls_mode, settings.auth_smtp_port) not in (("ssl", 465), ("starttls", 587)):
            raise HTTPException(503, "account email requires TLS")
        try:
            mailbox(settings.auth_smtp_from)
            self.cipher.ready()
        except (DeliveryFailure, ToolInputError):
            raise HTTPException(503, "account email is not configured") from None
        return base

    async def start(self):
        async with self.app.db.session_factory() as s:
            await s.execute(update(AuthMailJob).where(AuthMailJob.status == "preparing").values(status="pending"))
            await s.execute(update(AuthMailJob).where(AuthMailJob.status == "sending").values(status="unknown",
                error_code="interrupted_send", payload_ciphertext="", finished_at=utcnow()))
            await s.commit()
        try:
            self.ready()
        except HTTPException:
            return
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
                await self.run_once()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.warning("Account mail worker unavailable")
            await asyncio.sleep(3)

    async def request(self, s, email, purpose, ip):
        self.ready()
        # Identical handling for existing and unknown addresses; lookup happens only in the background.
        self.limiter.check(ip, "account-email-ip", 10)
        self.limiter.check(token_hash(email), "account-email-address", 3, 3600)
        # The supported deployment has one worker. Serialize queue admission so two
        # requests cannot both consume the last slot; persisted caps survive restart.
        async with self._request_lock:
            return await self._enqueue_request(s, email, purpose, ip)

    async def _enqueue_request(self, s, email, purpose, ip):
        kind = "request_" + purpose
        requester, recipient = token_hash(ip), token_hash(email)
        active = AuthMailJob.status.in_(("pending", "preparing", "sending"))
        owned = await s.scalar(select(func.count(AuthMailJob.id)).where(active,
            AuthMailJob.requester_hash == requester, AuthMailJob.kind.in_((kind, purpose))))
        addressed = await s.scalar(select(func.count(AuthMailJob.id)).where(active,
            AuthMailJob.recipient_hash == recipient, AuthMailJob.kind.in_((kind, purpose))))
        if owned >= REQUESTER_QUEUE_LIMIT or addressed >= 3:
            raise HTTPException(429, "too many account email requests", headers={"Retry-After": "60"})
        per_purpose = await s.scalar(select(func.count(AuthMailJob.id)).where(active, AuthMailJob.kind.in_((kind, purpose))))
        count = await s.scalar(select(func.count(AuthMailJob.id)).where(AuthMailJob.status.in_(("pending", "preparing", "sending"))))
        if count >= QUEUE_LIMIT or per_purpose >= PURPOSE_QUEUE_LIMIT:
            # Drop only an unresolved request, never a token email or an SMTP send.
            query = select(AuthMailJob.id).where(AuthMailJob.status == "pending", AuthMailJob.kind.like("request_%"))
            if per_purpose >= PURPOSE_QUEUE_LIMIT:
                query = query.where(AuthMailJob.kind == kind)
            victim = await s.scalar(query.order_by(AuthMailJob.created_at, AuthMailJob.id).limit(1))
            changed = await s.execute(update(AuthMailJob).where(AuthMailJob.id == victim, AuthMailJob.status == "pending",
                AuthMailJob.kind.like("request_%")).values(status="cancelled", payload_ciphertext="", error_code="queue_evicted", finished_at=utcnow()))
            if changed.rowcount != 1:
                raise HTTPException(429, "account email queue is busy", headers={"Retry-After": "60"})
        job = AuthMailJob(id=new_id(), user_id="", kind=kind, requester_hash=requester,
            recipient_hash=recipient, payload_ciphertext="", status="pending")
        job.payload_ciphertext = self.cipher.seal(mail_scope(job), {"email": email})
        s.add(job)
        await s.commit()
        return dict(ACCEPTED)

    async def run_once(self, limit=20):
        async with self.app.db.session_factory() as s:
            ids = (await s.scalars(select(AuthMailJob.id).where(AuthMailJob.status == "pending")
                .order_by(AuthMailJob.created_at, AuthMailJob.id).limit(limit))).all()
        for job_id in ids:
            await self.process(job_id)
        return len(ids)

    async def process(self, job_id):
        async with self.app.db.session_factory() as s:
            job = await s.get(AuthMailJob, job_id)
            if job is None or job.status != "pending":
                return
            preparing = job.kind.startswith("request_")
            claim = await s.execute(update(AuthMailJob).where(AuthMailJob.id == job_id, AuthMailJob.status == "pending")
                .values(status="preparing" if preparing else "sending").execution_options(synchronize_session=False))
            await s.commit()
            if claim.rowcount != 1:
                return
        attempted = False
        try:
            self.ready()
            if preparing:
                await self._prepare(job_id)
                return
            async with self.app.db.session_factory() as s:
                job = await s.get(AuthMailJob, job_id)
                await ensure_not_suspended(s, job.user_id)
                if job.token_id:
                    token = await s.get(OneTimeToken, job.token_id)
                    if token is None or token.used_at is not None or aware(token.expires_at) <= utcnow():
                        job.status, job.payload_ciphertext, job.finished_at = "cancelled", "", utcnow()
                        await s.commit()
                        return
                payload = self.cipher.open(mail_scope(job), job.payload_ciphertext)
            cfg = self.auth.settings
            smtp = {"host": cfg.auth_smtp_host, "port": cfg.auth_smtp_port, "tls_mode": cfg.auth_smtp_tls_mode,
                    "from_email": cfg.auth_smtp_from, "username": cfg.auth_smtp_username}
            attempted = True
            await self.transport.smtp(smtp, {"password": cfg.auth_smtp_password.get_secret_value()}, payload["recipient"],
                payload["subject"], payload["body"], f"<steer-auth-{job_id}@{cfg.auth_smtp_from.rsplit('@', 1)[1]}>")
            async with self.app.db.session_factory() as s:
                await s.execute(update(AuthMailJob).where(AuthMailJob.id == job_id).values(status="accepted", payload_ciphertext="", finished_at=utcnow()))
                await s.commit()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            uncertain = exc.uncertain if isinstance(exc, DeliveryFailure) else attempted
            async with self.app.db.session_factory() as s:
                await s.execute(update(AuthMailJob).where(AuthMailJob.id == job_id).values(status="unknown" if uncertain else "failed",
                    error_code=exc.code if isinstance(exc, DeliveryFailure) else "account_mail_unavailable", payload_ciphertext="", finished_at=utcnow()))
                await s.commit()
            log.warning("Account email delivery failed")

    async def _prepare(self, job_id):
        async with self.app.db.session_factory() as s:
            job = await s.get(AuthMailJob, job_id)
            email = self.cipher.open(mail_scope(job), job.payload_ciphertext)["email"]
            user = await s.scalar(select(User).where(User.email == email))
            purpose = job.kind.removeprefix("request_")
            state = await s.get(AccountSecurity, user.id) if user else None
            if user is None or (purpose == "verify_email" and state and state.verified_at):
                job.status, job.payload_ciphertext, job.finished_at = "ignored", "", utcnow()
                await s.commit()
                return
            await ensure_not_suspended(s, user.id)
            now = utcnow()
            await s.execute(update(OneTimeToken).where(OneTimeToken.user_id == user.id, OneTimeToken.purpose == purpose,
                OneTimeToken.used_at.is_(None)).values(used_at=now))
            token = secrets.token_urlsafe(32)
            record = OneTimeToken(id=new_id(), user_id=user.id, purpose=purpose, token_hash=token_hash(token),
                expires_at=now + (timedelta(minutes=15) if purpose == "password_reset" else timedelta(hours=24)))
            s.add(record)
            await s.flush()
            job.user_id, job.kind, job.token_id = user.id, purpose, record.id
            route = "reset-password" if purpose == "password_reset" else "verify-email"
            link = self.ready() + f"/{route}#token={token}"
            subject = "Reset your STEER password" if purpose == "password_reset" else "Verify your STEER email"
            body = (f"{subject}\n\n{link}\n\nOr paste this one-time token in STEER: {token}\n\n"
                    + ("This link expires in 15 minutes." if purpose == "password_reset" else "This link expires in 24 hours.")
                    + " If you did not ask for this, ignore this email. No change happens until you submit the token.")
            job.payload_ciphertext = self.cipher.seal(mail_scope(job), {"recipient": user.email, "subject": subject, "body": body})
            job.status = "pending"
            await s.commit()


async def consume(s, worker, token, purpose, password=None):
    record = await s.scalar(select(OneTimeToken).where(OneTimeToken.token_hash == token_hash(token), OneTimeToken.purpose == purpose))
    if record is None or record.used_at is not None or aware(record.expires_at) <= utcnow():
        raise HTTPException(400, "invalid or expired token")
    await ensure_not_suspended(s, record.user_id)
    if password is not None:
        try:
            worker.cipher.ready()
        except ToolInputError:
            raise HTTPException(503, "account email encryption is unavailable") from None
    digest = await asyncio.to_thread(worker.auth.hasher.hash, password) if password is not None else None
    now = utcnow()
    # Serialize security-state creation for two different valid tokens on PostgreSQL.
    user = await s.scalar(select(User).where(User.id == record.user_id).with_for_update())
    if user is None:
        raise HTTPException(400, "invalid or expired token")
    changed = await s.execute(update(OneTimeToken).where(OneTimeToken.id == record.id, OneTimeToken.used_at.is_(None),
        OneTimeToken.expires_at > now).values(used_at=now).execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        await s.rollback()
        raise HTTPException(400, "invalid or expired token")
    state = await s.get(AccountSecurity, record.user_id)
    if state is None:
        state = AccountSecurity(user_id=record.user_id, legacy_sessions_revoked=False)
        s.add(state)
    if purpose == "verify_email":
        state.verified_at = now
    else:
        from steer.admin.service import revoke_all_sessions
        credential = await s.scalar(select(Credential).where(Credential.user_id == record.user_id))
        if credential is None:
            raise HTTPException(400, "invalid or expired token")
        credential.password_hash = digest
        state.password_changed_at, state.legacy_sessions_revoked = now, True
        await revoke_all_sessions(s, record.user_id)
        await s.execute(update(OneTimeToken).where(OneTimeToken.user_id == record.user_id, OneTimeToken.used_at.is_(None)).values(used_at=now))
        notice = AuthMailJob(id=new_id(), user_id=record.user_id, kind="reset_notice", status="pending", payload_ciphertext="")
        notice.payload_ciphertext = worker.cipher.seal(mail_scope(notice), {"recipient": user.email,
            "subject": "Your STEER password was changed", "body": "Your STEER password was reset. All sessions and device keys were signed out. If you did not make this change, contact the STEER operator."})
        s.add(notice)
    await s.commit()
    return {"ok": True}
