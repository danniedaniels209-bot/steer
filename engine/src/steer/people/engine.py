import hashlib
import hmac
import asyncio
import logging
import time
from collections import OrderedDict, deque
from contextlib import suppress

from fastapi import HTTPException
from sqlalchemy import select, update

from steer.db import utcnow
from steer.llm.context import user_scope

from .events import Broker, CallEvent, CallSignalEvent, MentionEvent
from .models import BOT_ID, Call, CallMember, Member, Message, SteerMention

log = logging.getLogger(__name__)


class RateLimiter:
    """Bounded per-process limiter. Multi-instance deployments need a shared equivalent."""
    def __init__(self):
        self.buckets = OrderedDict()

    def check(self, user_id, action, limit=30, window=60):
        now = time.monotonic()
        key = (user_id, action)
        bucket = self.buckets.setdefault(key, deque())
        self.buckets.move_to_end(key)
        while bucket and bucket[0] <= now - window:
            bucket.popleft()
        if len(bucket) >= limit:
            raise HTTPException(429, "too many requests", headers={"Retry-After": str(window)})
        bucket.append(now)
        while len(self.buckets) > 10000:
            self.buckets.popitem(last=False)


class PeopleEngine:
    def __init__(self, app):
        self.app = app
        self.secret = app.engines["auth"].secret.encode()
        self.limiter = RateLimiter()
        self.share_finish_slots = asyncio.Semaphore(2)
        self.mention_listeners = []
        self.call_listeners = []
        self.signal_listeners = []
        self.broker = Broker()
        self._wake = asyncio.Event()
        self._worker = None
        self._call_worker = None
        self._callbacks = set()

    def connect_token(self, profile):
        body = f"connect:{profile.user_id}:{profile.connect_nonce}".encode()
        return hmac.new(self.secret, body, hashlib.sha256).hexdigest()

    def valid_connect_token(self, profile, token):
        return isinstance(token, str) and hmac.compare_digest(token.encode(), self.connect_token(profile).encode())

    def add_mention_listener(self, callback):
        self.mention_listeners.append(callback)
        self.wake_mentions()

    def add_call_listener(self, callback):
        self.call_listeners.append(callback)

    def add_call_signal_listener(self, callback):
        self.signal_listeners.append(callback)

    async def start(self):
        from .profiles import ensure_steer
        from .models import NearbyShareCopy
        async with self.app.db.session_factory() as session:
            await ensure_steer(session)
            await session.execute(update(NearbyShareCopy).where(NearbyShareCopy.status == "finalizing").values(status="pending"))
            # A single-process restart may have interrupted a claimed job. Bridge handlers
            # should use message_id as their idempotency key (delivery is at least once).
            await session.execute(update(SteerMention).where(SteerMention.status == "processing").values(status="pending"))
            await session.commit()
        self._worker = asyncio.create_task(self._run_mentions())
        self._call_worker = asyncio.create_task(self._sweep_calls())

    async def stop(self):
        workers = [task for task in (self._worker, self._call_worker, *self._callbacks) if task]
        for task in workers:
            task.cancel()
        for task in workers:
            with suppress(asyncio.CancelledError):
                await task

    def wake_mentions(self):
        self._wake.set()

    async def recent_messages(self, conversation_id, invoker_id, limit=40):
        from . import conversations as service, profiles
        if not 1 <= limit <= 100 or invoker_id == BOT_ID:
            raise HTTPException(422, "limit must be 1 to 100 and invoker must be human")
        async with self.app.db.session_factory() as session:
            await service.membership(session, conversation_id, invoker_id, write=True)
            await service.membership(session, conversation_id, BOT_ID, write=True)
            if await profiles.blocked(session, invoker_id, BOT_ID):
                raise HTTPException(403, "STEER is blocked")
            result = await service.list_messages(session, invoker_id, conversation_id, limit=limit)
            return result["messages"]

    async def post_as_steer(self, conversation_id, invoker_id, text, reply_to_id=None, attachments=None):
        from . import conversations as service
        async with self.app.db.session_factory() as session:
            message = await service.post_message(session, BOT_ID, conversation_id, text,
                                                  attachments=attachments, reply_to_id=reply_to_id, invoker=invoker_id)
            await session.commit()
            result = await service.message_dict(session, message, invoker_id)
        await self.message_event("message.new", message.id)
        return result

    async def _run_mentions(self):
        while True:
            try:
                await self._wake.wait()
                self._wake.clear()
                if not self.mention_listeners:
                    continue  # Keep durable pending jobs until a bridge registers.
                async with self.app.db.session_factory() as session:
                    ids = list((await session.scalars(select(SteerMention.id).where(
                        SteerMention.status == "pending").order_by(SteerMention.created_at).limit(20))).all())
                for job_id in ids:
                    async with self.app.db.session_factory() as session:
                        claim = await session.execute(update(SteerMention).where(
                            SteerMention.id == job_id, SteerMention.status == "pending").values(status="processing"))
                        await session.commit()
                        if claim.rowcount != 1:
                            continue
                        job = await session.get(SteerMention, job_id)
                        event = MentionEvent(job.conversation_id, job.message_id, job.user_id)
                    status = "completed"
                    try:
                        await self.recent_messages(event.conversation_id, event.invoker_id, 1)
                        async with self.app.db.session_factory() as session:
                            from .conversations import get_message
                            source = await get_message(session, event.invoker_id, event.message_id)
                            if source.deleted_at:
                                raise HTTPException(409, "message deleted")
                        with user_scope(event.invoker_id):
                            for callback in tuple(self.mention_listeners):
                                await asyncio.wait_for(callback(event), timeout=120)
                    except Exception:
                        status = "failed"
                        log.warning("STEER conversation callback failed")  # Never include content/exception.
                    async with self.app.db.session_factory() as session:
                        await session.execute(update(SteerMention).where(SteerMention.id == job_id)
                                              .values(status=status, finished_at=utcnow()))
                        await session.commit()
                if len(ids) == 20:
                    self._wake.set()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.warning("Conversation event worker unavailable")
                await asyncio.sleep(1)
                self._wake.set()

    async def conversation_event(self, conversation_id, actor, event, *, include_requested=False):
        from .conversations import membership
        from .profiles import blocked
        async with self.app.db.session_factory() as session:
            recipients = (await session.scalars(select(Member).where(Member.conversation_id == conversation_id,
                Member.state.in_(("active", "requested") if include_requested else ("active",))))).all()
            for recipient in recipients:
                if recipient.user_id == BOT_ID or await blocked(session, actor, recipient.user_id):
                    continue
                try:
                    await membership(session, conversation_id, recipient.user_id, requested=include_requested)
                except HTTPException:
                    continue
                self.broker.publish(recipient.user_id, {**event, "conversation_id": conversation_id, "actor_id": actor})

    async def message_event(self, kind, message_id):
        try:
            await self._message_event(kind, message_id)
        except Exception:
            # The message is already committed. A fanout/notification outage must not
            # turn a successful send into a retryable 500 and duplicate the message.
            log.warning("Message fanout unavailable; reconnect and fetch history")

    async def _message_event(self, kind, message_id):
        # Events contain references only. The socket resolves payloads with fresh ACL checks.
        from .profiles import blocked
        from .conversations import membership, steer_invoker_for
        async with self.app.db.session_factory() as session:
            message = await session.get(Message, message_id)
            if message is None:
                return
            invoker_id = await steer_invoker_for(session, message) if message.user_id == BOT_ID else None
            recipients = (await session.scalars(select(Member).where(Member.conversation_id == message.conversation_id,
                Member.state.in_(("active", "requested"))))).all()
            for recipient in recipients:
                if recipient.user_id == BOT_ID or await blocked(session, message.user_id, recipient.user_id):
                    continue
                if invoker_id and await blocked(session, invoker_id, recipient.user_id):
                    continue
                try:
                    await membership(session, message.conversation_id, recipient.user_id, requested=True)
                except HTTPException:
                    continue
                online = self.broker.publish(recipient.user_id, {"type": kind, "message_id": message.id,
                    "conversation_id": message.conversation_id, "actor_id": message.user_id})
                if kind == "message.new" and not online and not recipient.muted and recipient.user_id != message.user_id:
                    from steer.notifications.service import send_notification
                    await send_notification(session, recipient.user_id, "New message", "You have a new STEER message.",
                        source_engine="people", action_url="steer://conversations/" + message.conversation_id)
            await session.commit()

    async def after_block(self, actor, target, ended_calls):
        # Clear queued references immediately; senders recheck authorization before delivery.
        for user_id in (actor, target):
            self.broker.publish(user_id, {"type": "resync.required"})
        for call_id in ended_calls:
            await self.call_event(call_id, "ended", actor)

    async def membership_revoked(self, user_id, ended_calls):
        self.broker.publish(user_id, {"type": "resync.required"})
        for call_id in ended_calls:
            await self.call_event(call_id, "ended", user_id)

    async def call_event(self, call_id, action, actor):
        try:
            await self._call_event(call_id, action, actor)
        except Exception:
            log.warning("Call fanout unavailable; refresh call state")

    async def _call_event(self, call_id, action, actor):
        from .calls import authorized
        async with self.app.db.session_factory() as session:
            call = await session.get(Call, call_id)
            if call is None:
                return
            participants = (await session.scalars(select(CallMember).where(CallMember.call_id == call_id))).all()
            muted_users = set((await session.scalars(select(Member.user_id).where(
                Member.conversation_id == call.conversation_id, Member.muted.is_(True)))).all())
            for member in participants:
                if member.user_id == BOT_ID:
                    continue
                try:
                    await authorized(session, member.user_id, call_id, terminal=action in ("ended", "missed"))
                except HTTPException:
                    continue
                online = self.broker.publish(member.user_id, {"type": "call." + action, "call_id": call_id,
                    "conversation_id": call.conversation_id, "actor_id": actor})
                if action == "ringing" and member.state == "invited" and not online and member.user_id not in muted_users:
                    from steer.notifications.service import send_notification
                    await send_notification(session, member.user_id, "Incoming call", "Someone is calling you on STEER.",
                        source_engine="people", action_url="steer://calls/" + call_id)
            await session.commit()
            if any(member.user_id == BOT_ID for member in participants) and self.call_listeners:
                event = CallEvent(call_id, call.conversation_id, call.user_id, action)
                if len(self._callbacks) < 32:
                    task = asyncio.create_task(self._dispatch_call(event))
                    self._callbacks.add(task)
                    task.add_done_callback(self._callbacks.discard)

    async def _dispatch_call(self, event):
        try:
            # Human and bot membership/blocks are checked again at callback time.
            await self.recent_messages(event.conversation_id, event.invoker_id, 1)
            with user_scope(event.invoker_id):
                for callback in tuple(self.call_listeners):
                    await asyncio.wait_for(callback(event), 120)
        except Exception:
            log.warning("STEER call callback failed")

    async def accept_as_steer(self, call_id, invoker_id):
        from . import calls
        async with self.app.db.session_factory() as session:
            call, _ = await calls.authorized(session, invoker_id, call_id)
            await self.recent_messages(call.conversation_id, invoker_id, 1)
            result = await calls.action(session, BOT_ID, call_id, "accept")
            await session.commit()
            data = await calls.as_dict(session, result, invoker_id)
        await self.call_event(call_id, "accept", BOT_ID)
        return data

    async def dispatch_steer_signal(self, event):
        from .calls import authorized, signal
        if not self.signal_listeners:
            raise HTTPException(503, "STEER call bridge is unavailable")
        async with self.app.db.session_factory() as session:
            call, _ = await authorized(session, event["actor_id"], event["call_id"])
            await self.recent_messages(call.conversation_id, call.user_id, 1)
            await signal(session, event["actor_id"], call.id, BOT_ID, event["kind"], event["payload"])
            bridge_event = CallSignalEvent(call.id, call.conversation_id, call.user_id,
                event["actor_id"], event["kind"], event["payload"])
        with user_scope(bridge_event.invoker_id):
            try:
                for callback in tuple(self.signal_listeners):
                    await asyncio.wait_for(callback(bridge_event), 10)
            except Exception:
                raise HTTPException(503, "STEER call bridge is unavailable") from None

    async def signal_as_steer(self, call_id, invoker_id, target_id, kind, payload):
        import json
        from .calls import authorized, signal
        if len(json.dumps(payload).encode()) > 60000:
            raise HTTPException(422, "signal payload too large")
        async with self.app.db.session_factory() as session:
            call, _ = await authorized(session, invoker_id, call_id)
            await self.recent_messages(call.conversation_id, invoker_id, 1)
            event = await signal(session, BOT_ID, call_id, target_id, kind, payload)
        self.broker.publish(target_id, event)

    async def expire_calls(self):
        from .calls import finish
        async with self.app.db.session_factory() as session:
            expired = (await session.scalars(select(Call).where(Call.status == "ringing", Call.expires_at <= utcnow()))).all()
            for call in expired:
                await finish(session, call, "timeout", "missed")
            # Once someone accepts a group call, unanswered invitations still expire.
            active = select(Call.id).where(Call.status == "active", Call.expires_at <= utcnow())
            await session.execute(update(CallMember).where(CallMember.call_id.in_(active), CallMember.state == "invited")
                .values(state="missed", updated_at=utcnow()))
            await session.commit()
        for call in expired:
            await self.call_event(call.id, "missed", call.user_id)

    async def _sweep_calls(self):
        while True:
            await asyncio.sleep(5)
            try:
                await self.expire_calls()
            except Exception:
                log.warning("Call expiry worker unavailable")


def build(app):
    return PeopleEngine(app)
