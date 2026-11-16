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

    def publish(self, user_id, event):
        queues = self.subscribers.get(user_id, set())
        for queue in tuple(queues):
            if queue.full():
                # Reconnect + fetch history rather than silently losing message events.
                while not queue.empty():
                    queue.get_nowait()
                queue.put_nowait({"type": "resync.required"})
            else:
                queue.put_nowait(event)
        return bool(queues)
