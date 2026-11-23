"""Process-local bounded event subscriptions; REST history remains authoritative."""
import asyncio
from dataclasses import dataclass, field


@dataclass(frozen=True)
class MentionEvent:
    conversation_id: str
    message_id: str
    invoker_id: str


@dataclass(frozen=True)
class CallEvent:
    call_id: str
    conversation_id: str
    invoker_id: str
    action: str


@dataclass(frozen=True)
class CallSignalEvent:
    call_id: str
    conversation_id: str
    invoker_id: str
    actor_id: str
    kind: str
    payload: dict = field(repr=False)


EPHEMERAL_EVENT_TYPES = frozenset({"typing", "presence", "presence.snapshot", "read", "pong", "ack"})


def _coalesce_key(event):
    if not isinstance(event, dict):
        return None
    kind = event.get("type")
    if kind == "typing":
        return ("typing", event.get("conversation_id"), event.get("actor_id") or event.get("user_id"))
    if kind == "presence":
        return ("presence", event.get("conversation_id"), event.get("user_id") or event.get("actor_id"))
    if kind == "presence.snapshot":
        return ("presence.snapshot", event.get("conversation_id"))
    if kind == "read":
        return ("read", event.get("conversation_id"), event.get("user_id") or event.get("actor_id"))
    return None


class Broker:
    def __init__(self):
        self.subscribers = {}

    def subscribe(self, user_id):
        queues = self.subscribers.setdefault(user_id, set())
        if len(queues) >= 5:
            raise ValueError("too many connections")
        queue = asyncio.Queue(maxsize=128)
        queues.add(queue)
        return queue

    def unsubscribe(self, user_id, queue):
        queues = self.subscribers.get(user_id, set())
        queues.discard(queue)
        if not queues:
            self.subscribers.pop(user_id, None)

    def _enqueue(self, queue, event):
        key = _coalesce_key(event)
        items = queue._queue  # Bounded single-thread asyncio deque
        if key is not None:
            for index, existing in enumerate(items):
                if _coalesce_key(existing) == key:
                    items[index] = event
                    return
        if not queue.full():
            queue.put_nowait(event)
            return
        if isinstance(event, dict) and event.get("type") in EPHEMERAL_EVENT_TYPES:
            # Shed ephemeral events rather than disconnecting the peer with 4410.
            return
        # Evict the oldest ephemeral event to preserve durable message/call events.
        for index, existing in enumerate(items):
            if isinstance(existing, dict) and existing.get("type") in EPHEMERAL_EVENT_TYPES:
                del items[index]
                queue.put_nowait(event)
                return
        # Reconnect + fetch history only when all 128 slots hold non-ephemeral events.
        while not queue.empty():
            queue.get_nowait()
        queue.put_nowait({"type": "resync.required"})

    def publish(self, user_id, event):
        queues = self.subscribers.get(user_id, set())
        for queue in tuple(queues):
            self._enqueue(queue, event)
        return bool(queues)
