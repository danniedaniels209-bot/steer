"""Support engine object: channel delivery registry and in-memory rate limiting for public endpoints."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Any, Awaitable, Callable

Deliver = Callable[[Any, Any, Any], Awaitable[None]]  # (workspace, ticket, message) -> None


class RateLimiter:
    """Sliding-window limiter. Per process; a shared store (Redis) is needed with several server instances."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window_s: float) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window_s:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        if len(self._hits) > 50_000:
            self._hits.clear()
        return True


class SupportEngine:
    def __init__(self, app) -> None:
        self.app = app
        self.adapters: dict[str, Deliver] = {}
        self.owner_channels: dict[str, Any] = {}  # channel -> async send(target, text) -> message id
        self.owner_channel_scoped: dict[str, bool] = {}
        self.limiter = RateLimiter()

    def register_owner_channel(self, channel: str, send, scoped: bool = False) -> None:
        """How to message the business owner/admin on their own chat app (escalations and reports).
        send(target, text) must return the sent message id (used to match the admin's replies).
        scoped=True: send is called as send(target, text, workspace_id=...), so a platform adapter can send from
        that business's own number/bot. Pass the same workspace_id back to on_owner_message."""
        self.owner_channels[channel] = send
        self.owner_channel_scoped[channel] = scoped

    async def on_owner_message(self, channel: str, sender: str, text: str, reply_to: str | None = None,
                               workspace_id: str | None = None, session=None) -> dict | None:
        """Adapters call this for every message the admin sends. None means it was not about an escalation,
        so the adapter should handle it normally (e.g. pass it to the admin's personal STEER)."""
        from .escalation import handle_owner_message

        if session is not None:  # caller's transaction: we neither commit nor roll back
            return await handle_owner_message(self.app, self, session, channel, sender, text, reply_to, workspace_id)
        async with self.app.db.session_factory() as s:
            out = await handle_owner_message(self.app, self, s, channel, sender, text, reply_to, workspace_id)
            if out is not None:
                await s.commit()
            return out

    def register_channel(self, channel: str, deliver: Deliver) -> None:
        """Channels (whatsapp, telegram, email, sms) register how to send staff/AI replies to the customer.
        The web widget needs none: it reads replies from the public messages endpoint or the realtime socket."""
        self.adapters[channel] = deliver

    async def deliver(self, workspace, ticket, message) -> bool:
        fn = self.adapters.get(ticket.channel)
        if fn is None:
            return ticket.channel == "web"
        try:
            await fn(workspace, ticket, message)
            return True
        except Exception:  # noqa: BLE001 - delivery problems are reported on the message, not raised
            return False


def build(app) -> SupportEngine:
    return SupportEngine(app)
