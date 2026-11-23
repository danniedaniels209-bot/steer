import logging
import secrets
import time
from collections import OrderedDict, deque
from dataclasses import dataclass, field

from argon2 import PasswordHasher

from .config import AuthSettings


@dataclass
class LoginLimiter:
    attempts: int
    window: int
    clock: object = time.monotonic
    buckets: OrderedDict = field(default_factory=OrderedDict)

    def allow(self, email: str, ip: str) -> bool:
        # per account across every address too: an attacker spreading guesses over many addresses still hits a wall
        return self._take((email, "*"), self.attempts * 4) and self._take((email, ip), self.attempts)

    def _take(self, key: tuple, limit: int) -> bool:
        now = self.clock()
        bucket = self.buckets.setdefault(key, deque())
        self.buckets.move_to_end(key)
        while bucket and bucket[0] <= now - self.window:
            bucket.popleft()
        if len(bucket) >= limit:
            return False
        bucket.append(now)
        # Bounded memory; this is intentionally a per-worker development limiter.
        while len(self.buckets) > 10_000:
            self.buckets.popitem(last=False)
        return True


def hosted_environment() -> bool:
    """True on a real host (Render and similar), where development shortcuts must never run."""
    import os

    if os.environ.get("STEER_ENV", "").lower() in ("production", "prod", "staging"):
        return True
    return any(os.environ.get(k) for k in ("RENDER", "RENDER_SERVICE_ID", "FLY_APP_NAME", "K_SERVICE", "DYNO", "RAILWAY_ENVIRONMENT"))


class AuthEngine:
    def __init__(self, settings: AuthSettings):
        self.settings = settings
        if settings.auth_mode == "dev" and hosted_environment():
            # dev mode accepts one shared token plus any X-User-Id: on a real server that would let anyone be anyone
            raise ValueError("STEER_AUTH_MODE=dev is refused on a hosted server; set STEER_AUTH_MODE=prod")
        if settings.jwt_secret and len(settings.jwt_secret.encode()) < 32:
            raise ValueError("STEER_JWT_SECRET must contain at least 32 bytes")
        if settings.auth_mode == "prod" and not settings.jwt_secret:
            raise ValueError("STEER_JWT_SECRET is required in production")
        self.secret = settings.jwt_secret or secrets.token_urlsafe(48)
        if not settings.jwt_secret:
            logging.getLogger(__name__).warning("Development-only ephemeral JWT secret: tokens expire on restart")
        self.hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
        self.dummy_hash = self.hasher.hash(secrets.token_urlsafe(32))
        self.limiter = LoginLimiter(settings.login_attempts, settings.login_window_seconds)
        self.recovery = None

    async def start(self):
        if self.recovery:
            await self.recovery.start()

    async def stop(self):
        if self.recovery:
            await self.recovery.stop()


def build(app):
    from .provider_keys import ProviderKeyStore

    engine = AuthEngine(AuthSettings())
    from .recovery import RecoveryWorker
    engine.recovery = RecoveryWorker(app, engine)
    engine.provider_keys = ProviderKeyStore(app.settings.secret_key, engine.settings)

    async def user_keys(user_id: str):
        return await engine.provider_keys.load(app.db.session_factory, user_id)

    # Lightweight fake gateways used by other engines and docs need not implement key lookup.
    register = getattr(app.gateway, "set_key_provider", None)
    if register is not None:
        register(user_keys)
    return engine
