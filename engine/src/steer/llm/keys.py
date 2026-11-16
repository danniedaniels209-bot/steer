"""API key pools: per-key rate limits, rotation, cooldown and failover.

Each key has its own token bucket sized to its requests-per-minute limit (NVIDIA NIM free keys are
about 40 RPM). The pool hands out the least-recently-used key that has budget, so load spreads across
every key. Background calls must leave `interactive_reserve` of each bucket free, so the user's own
requests are never starved by overnight work.
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field

from .types import NoKeyAvailable, Priority

MAX_COOLDOWN_S = 300.0


@dataclass
class KeyState:
    key_id: str
    secret: str = field(repr=False)
    rpm: float
    capacity: float = 0.0
    tokens: float = 0.0
    updated: float = field(default_factory=time.monotonic)
    cooldown_until: float = 0.0
    disabled_reason: str | None = None
    consecutive_failures: int = 0
    requests: int = 0
    successes: int = 0
    failures: int = 0
    rate_limited: int = 0
    last_used: float = -1.0  # -1 = never used

    def __post_init__(self) -> None:
        self.capacity = float(self.rpm)
        self.tokens = float(self.rpm)

    @property
    def refill_per_s(self) -> float:
        return self.rpm / 60.0

    def refill(self, now: float) -> None:
        elapsed = max(0.0, now - self.updated)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_per_s)
        self.updated = now

    def masked(self) -> str:
        s = self.secret
        return f"{s[:4]}...{s[-4:]}" if len(s) > 10 else "****"


class KeyPool:
    def __init__(
        self,
        provider: str,
        keys: list[KeyState],
        interactive_reserve: float = 0.2,
        clock=time.monotonic,
        sleep=asyncio.sleep,
    ) -> None:
        self.provider = provider
        self.keys = keys
        self.interactive_reserve = interactive_reserve
        self._clock = clock
        self._sleep = sleep
        self._lock = asyncio.Lock()

    def _needed(self, key: KeyState, priority: Priority) -> float:
        if priority == Priority.BACKGROUND:
            return 1.0 + key.capacity * self.interactive_reserve
        return 1.0

    def usable_keys(self, exclude: set[str] | None = None) -> list[KeyState]:
        exclude = exclude or set()
        return [k for k in self.keys if k.disabled_reason is None and k.key_id not in exclude]

    async def acquire(
        self,
        priority: Priority = Priority.INTERACTIVE,
        max_wait_s: float = 30.0,
        exclude: set[str] | None = None,
    ) -> KeyState:
        deadline = self._clock() + max_wait_s
        while True:
            async with self._lock:
                now = self._clock()
                candidates = self.usable_keys(exclude)
                if not candidates:
                    raise NoKeyAvailable(f"{self.provider}: no usable keys")
                ready = []
                waits = []
                for k in candidates:
                    k.refill(now)
                    need = self._needed(k, priority)
                    if k.cooldown_until > now:
                        waits.append(k.cooldown_until - now)
                    elif k.tokens >= need:
                        ready.append(k)
                    else:
                        waits.append((need - k.tokens) / k.refill_per_s)
                if ready:
                    key = min(ready, key=lambda k: (k.last_used, self.keys.index(k)))
                    key.tokens -= 1.0
                    key.requests += 1
                    key.last_used = now
                    return key
                wait = min(waits)
                remaining = deadline - now
                if remaining <= 0 or wait > remaining:
                    raise NoKeyAvailable(
                        f"{self.provider}: all keys busy, next free in {wait:.1f}s (limit {max_wait_s:.0f}s)"
                    )
            await self._sleep(min(wait, remaining) + 0.01)

    def report_success(self, key: KeyState) -> None:
        key.successes += 1
        key.consecutive_failures = 0

    def report_rate_limited(self, key: KeyState, retry_after_s: float | None) -> None:
        key.rate_limited += 1
        key.tokens = 0.0
        key.updated = self._clock()
        cooldown = retry_after_s if retry_after_s and retry_after_s > 0 else 60.0 / max(key.rpm, 1)
        key.cooldown_until = self._clock() + min(cooldown, MAX_COOLDOWN_S)

    def report_failure(self, key: KeyState) -> None:
        key.failures += 1
        key.consecutive_failures += 1
        backoff = min(2.0 ** key.consecutive_failures, MAX_COOLDOWN_S)
        key.cooldown_until = self._clock() + backoff

    def report_auth_error(self, key: KeyState, detail: str) -> None:
        key.failures += 1
        key.disabled_reason = f"auth error: {detail}"[:200]

    def status(self) -> list[dict]:
        now = self._clock()
        out = []
        for k in self.keys:
            k.refill(now)
            out.append(
                {
                    "key_id": k.key_id,
                    "key": k.masked(),
                    "rpm": k.rpm,
                    "tokens_left": round(k.tokens, 2),
                    "cooling_down_s": round(max(0.0, k.cooldown_until - now), 1),
                    "disabled": k.disabled_reason,
                    "requests": k.requests,
                    "successes": k.successes,
                    "failures": k.failures,
                    "rate_limited": k.rate_limited,
                }
            )
        return out
