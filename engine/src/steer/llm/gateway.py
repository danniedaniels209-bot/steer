"""LLM gateway: one entry point for every AI call in STEER.

- Routes an alias ("smart", "fast", "embed") or an explicit "provider:model" to ordered targets.
- Rotates across every key of a provider, honouring each key's requests-per-minute budget.
- Fails over: rate limit (429) or server error -> next key; bad model or request -> next target;
  invalid key (401/403) -> key disabled.
"""

from __future__ import annotations

import json
import time
from typing import Any

import httpx

from .keys import KeyPool, KeyState
from .providers import GatewayConfig, ProviderConfig, RouteTarget
from .context import current_user_id
from .prefs import Prefs, PrefsCache, PrefsUnavailable
from .userkeys import KeyProvider, UserKey, UserKeyCache
from .types import (
    AllProvidersFailed,
    Attempt,
    ChatResult,
    EmbedResult,
    NoKeyAvailable,
    Priority,
    ToolCall,
)

DEFAULT_MAX_WAIT = {Priority.INTERACTIVE: 30.0, Priority.BACKGROUND: 600.0}


def _retry_after(resp: httpx.Response) -> float | None:
    value = resp.headers.get("retry-after")
    if not value:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def _short(text: str, limit: int = 300, secrets: tuple[str, ...] = ()) -> str:
    text = " ".join(text.split())
    for sec in secrets:
        if sec and sec in text:
            text = text.replace(sec, "[redacted]")
    return text if len(text) <= limit else text[:limit] + "..."


def parse_tool_calls(message: dict[str, Any]) -> list[ToolCall]:
    calls = []
    for i, tc in enumerate(message.get("tool_calls") or []):
        fn = tc.get("function") or {}
        raw = fn.get("arguments") or "{}"
        if isinstance(raw, dict):
            args, raw = raw, json.dumps(raw)
        else:
            try:
                args = json.loads(raw) if raw.strip() else {}
                if not isinstance(args, dict):
                    args = {"value": args}
            except json.JSONDecodeError:
                args = {}
        calls.append(ToolCall(id=tc.get("id") or f"call_{i}", name=fn.get("name", ""), arguments=args, raw_arguments=raw))
    return calls


class LLMGateway:
    def __init__(self, config: GatewayConfig, client: httpx.AsyncClient | None = None) -> None:
        self.config = config
        if client is None:
            from steer.auth.engine import hosted_environment

            # On a real server, AI requests may only reach public addresses (users can add custom base URLs).
            if hosted_environment():
                from steer.search.safe_net import safe_transport

                client = httpx.AsyncClient(transport=safe_transport())
                self._owns_client = True
        self._owns_client = getattr(self, "_owns_client", False) or client is None
        self._client = client or httpx.AsyncClient()
        self.pools: dict[str, KeyPool] = {
            name: KeyPool(
                name,
                [KeyState(key_id=k.key_id, secret=k.secret, rpm=k.rpm) for k in p.keys],
                interactive_reserve=config.interactive_reserve,
            )
            for name, p in config.providers.items()
        }
        self.user_keys = UserKeyCache()
        self._user_pools: dict[str, KeyPool] = {}  # fingerprint -> pool (one key each)
        self.prefs = PrefsCache()  # per-user preferred model IDs; session factory attached by AppContext

    def set_prefs_source(self, session_factory) -> None:
        self.prefs = PrefsCache(session_factory)

    def set_key_provider(self, provider: KeyProvider | None, ttl_s: float = 60.0) -> None:
        """Register the callback that returns a user's own provider keys (owned by the auth package)."""
        self.user_keys = UserKeyCache(provider, ttl_s)
        self._user_pools.clear()

    def _user_pool(self, uk: UserKey) -> KeyPool:
        fp = uk.fingerprint()
        pool = self._user_pools.get(fp)
        if pool is None:
            pool = KeyPool(f"user:{uk.provider}", [KeyState(key_id=f"user-{uk.provider}-{fp[:6]}", secret=uk.secret, rpm=uk.rpm or 30)], interactive_reserve=0.0)
            if len(self._user_pools) > 5000:
                self._user_pools.clear()
            self._user_pools[fp] = pool
        return pool

    async def _user_targets(self, user_id: str | None, route: str, explicit: list[RouteTarget]) -> list[tuple[RouteTarget, ProviderConfig, KeyPool]]:
        """Targets built from the user's own keys for this route alias (or explicit provider:model)."""
        out = []
        keys = sorted(await self.user_keys.get(user_id or ""), key=lambda k: getattr(k, "priority", 100))
        for uk in keys:
            model = None
            if explicit and explicit[0].provider == uk.provider:
                model = explicit[0].model
            elif not explicit:
                model = uk.models.get(route)
            if not model:
                continue
            cfg = ProviderConfig(
                name=uk.provider,
                base_url=uk.base_url or "",
                keys=[],
                headers={"X-Title": "STEER"} if uk.provider == "openrouter" else {},
                embed_extra={"truncate": "END"} if uk.embed_needs_input_type() else {},
            )
            out.append((RouteTarget(provider=uk.provider, model=model), cfg, self._user_pool(uk)))
        return out

    async def test_user_key(self, key: UserKey, model: str | None = None, timeout_s: float = 15.0) -> ChatResult:
        """One tiny chat call on exactly this key, no fallback, no shared keys. Raises AllProvidersFailed/NoKeyAvailable."""
        uk = key.resolved()
        route = model or "fast"
        target_model = uk.models.get(route) or uk.models.get("fast") or uk.models.get("smart")
        if not target_model:
            raise ValueError(f"no model configured for route '{route}' on provider '{uk.provider}'")
        cfg = GatewayConfig(
            providers={uk.provider: ProviderConfig(name=uk.provider, base_url=uk.base_url or "", keys=[], timeout_s=timeout_s,
                                                   headers={"X-Title": "STEER"} if uk.provider == "openrouter" else {})},
            routes={"test": [RouteTarget(provider=uk.provider, model=target_model)]},
        )
        iso = LLMGateway(cfg, client=self._client)
        iso.pools[uk.provider] = KeyPool(uk.provider, [KeyState(key_id=f"test-{uk.provider}", secret=uk.secret, rpm=uk.rpm or 30)])
        return await iso.chat([{"role": "user", "content": "Reply with the single word: ok"}], model="test", max_wait_s=0, max_tokens=5)

    async def list_models(self, provider: str, user_id: str | None = None) -> list[str]:
        """Model IDs a provider offers (OpenAI-compatible GET /models), using the user's own key for that provider
        when they have one, else a shared key. Helps users find an exact model ID to type."""
        key_secret, base_url, headers = None, None, {}
        for uk in await self.user_keys.get(user_id or current_user_id() or ""):
            if uk.provider == provider:
                key_secret, base_url = uk.secret, uk.base_url
                break
        if key_secret is None and provider in self.config.providers and self.pools[provider].keys:
            cfg = self.config.providers[provider]
            key_secret, base_url, headers = self.pools[provider].keys[0].secret, cfg.base_url, dict(cfg.headers)
        if key_secret is None or not base_url:
            raise ValueError(f"no active key for provider '{provider}'")
        resp = await self._client.get(base_url.rstrip("/") + "/models", headers={"Authorization": f"Bearer {key_secret}", **headers}, timeout=20)
        if resp.status_code >= 400:
            raise ValueError(f"{provider} returned HTTP {resp.status_code}: {_short(resp.text, 200, secrets=(key_secret,))}")
        data = resp.json()
        items = data.get("data") if isinstance(data, dict) else data
        ids = sorted({str(m.get("id")) for m in (items or []) if isinstance(m, dict) and m.get("id")})
        return ids[:2000]

    # ---------- public API ----------

    def resolve(self, model: str) -> list[RouteTarget]:
        if model in self.config.routes:
            return self.config.routes[model]
        if ":" in model:
            provider, _, name = model.partition(":")
            if provider in self.config.providers:
                return [RouteTarget(provider=provider, model=name)]
        raise ValueError(f"Unknown model or route '{model}'. Known routes: {sorted(self.config.routes)}")

    async def chat(
        self,
        messages: list[dict[str, Any]],
        model: str = "smart",
        tools: list[dict[str, Any]] | None = None,
        priority: Priority = Priority.INTERACTIVE,
        max_wait_s: float | None = None,
        user_id: str | None = None,
        **params: Any,
    ) -> ChatResult:
        def build(target: RouteTarget, provider: ProviderConfig) -> dict[str, Any]:
            body: dict[str, Any] = {"model": target.model, "messages": messages, **params}
            if tools:
                body["tools"] = tools
                body.setdefault("tool_choice", "auto")
            return body

        data, target, key, latency = await self._call("/chat/completions", build, model, priority, max_wait_s, user_id)
        choice = (data.get("choices") or [{}])[0]
        message = choice.get("message") or {}
        return ChatResult(
            content=message.get("content"),
            tool_calls=parse_tool_calls(message),
            finish_reason=choice.get("finish_reason"),
            usage=data.get("usage") or {},
            provider=target.provider,
            model=target.model,
            key_id=key.key_id,
            latency_ms=latency,
            raw=data,
        )

    async def embed(
        self,
        texts: list[str],
        model: str = "embed",
        input_type: str = "passage",
        priority: Priority = Priority.BACKGROUND,
        max_wait_s: float | None = None,
        user_id: str | None = None,
    ) -> EmbedResult:
        def build(target: RouteTarget, provider: ProviderConfig) -> dict[str, Any]:
            body: dict[str, Any] = {"model": target.model, "input": texts, **provider.embed_extra}
            if provider.name == "nim" or "input_type" in provider.embed_extra:
                body["input_type"] = input_type
            return body

        data, target, key, _ = await self._call("/embeddings", build, model, priority, max_wait_s, user_id)
        items = sorted(data.get("data") or [], key=lambda d: d.get("index", 0))
        return EmbedResult(
            vectors=[d["embedding"] for d in items],
            provider=target.provider,
            model=target.model,
            key_id=key.key_id,
            usage=data.get("usage") or {},
        )

    def status(self) -> dict[str, Any]:
        return {
            "providers": {
                name: {"base_url": self.config.providers[name].base_url, "keys": pool.status()}
                for name, pool in self.pools.items()
            },
            "routes": {
                alias: [f"{t.provider}:{t.model}" for t in targets] for alias, targets in self.config.routes.items()
            },
        }

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    # ---------- internals ----------

    def _resolve_lenient(self, model: str) -> tuple[list[RouteTarget], bool]:
        try:
            return self.resolve(model), model in self.config.routes
        except ValueError:
            if ":" in model:  # explicit provider:model for a provider only the user has a key for
                provider, _, name = model.partition(":")
                return [RouteTarget(provider=provider, model=name)], False
            raise

    async def _call(self, path, build, model, priority, max_wait_s, user_id=None):
        user_id = user_id or current_user_id()  # implicit user from the calling context (agent run, job, request)
        configured, is_alias = self._resolve_lenient(model)
        wait = DEFAULT_MAX_WAIT[priority] if max_wait_s is None else max_wait_s
        attempts: list[Attempt] = []

        plan: list[tuple[RouteTarget, ProviderConfig | None, KeyPool | None]] = []
        # Preferences apply to EVERY call (aliases and explicit provider:model). If they cannot be read, fail closed:
        # treat the user as "own keys only" rather than silently spending shared keys.
        try:
            prefs = await self.prefs.get(user_id)
        except PrefsUnavailable:
            prefs = Prefs(models={}, own_keys_only=True)
        own_only = bool(prefs and prefs.own_keys_only)
        from .keys_policy import NO_OWN_KEY, may_use_shared

        shared_allowed = may_use_shared(user_id)  # server .env keys belong to the platform owner only
        own_only = own_only or not shared_allowed
        preferred = prefs.models.get(model) if (prefs and is_alias) else None  # model override: aliases only

        # Order: the user's own keys always come first (preferred model, then the route), shared keys after.
        if preferred:
            p_provider, _, p_model = preferred.partition(":")
            plan += await self._user_targets(user_id, preferred, [RouteTarget(provider=p_provider, model=p_model)])
        plan += await self._user_targets(user_id, model, [] if is_alias else configured)
        if not own_only:
            if preferred and p_provider in self.config.providers:
                plan.append((RouteTarget(provider=p_provider, model=p_model), self.config.providers.get(p_provider), self.pools.get(p_provider)))
            for t in configured:
                plan.append((t, self.config.providers.get(t.provider), self.pools.get(t.provider)))
        if own_only and not plan:
            attempts.append(Attempt("own keys", model, None, "own keys only is on, but none of your active keys covers this"
                                    if shared_allowed else NO_OWN_KEY))

        for target, provider, pool in plan:
            if provider is None or pool is None or not pool.keys:
                attempts.append(Attempt(target.provider, target.model, None, "provider not configured"))
                continue
            tried: set[str] = set()
            while True:
                try:
                    key = await pool.acquire(priority, wait, exclude=tried)
                except NoKeyAvailable as exc:
                    attempts.append(Attempt(target.provider, target.model, None, "no key available", detail=str(exc)))
                    break
                tried.add(key.key_id)
                outcome, data, latency = await self._send(
                    path, build(target, provider), provider, pool, key, target, attempts
                )
                if outcome == "ok":
                    return data, target, key, latency
                if outcome == "next_target":
                    break
                # outcome == "next_key": loop and try another key of the same provider

        raise AllProvidersFailed(attempts)

    async def _send(self, path, body, provider, pool, key, target, attempts) -> tuple[str, Any, int]:
        outcome, data, latency = await self._send_once(path, body, provider, pool, key, target, attempts)
        return outcome, data, latency

    async def _send_once(self, path, body, provider, pool, key, target, attempts) -> tuple[str, Any, int]:
        headers = {"Authorization": f"Bearer {key.secret}", "Content-Type": "application/json", **provider.headers}
        url = provider.base_url.rstrip("/") + path
        started = time.monotonic()
        try:
            resp = await self._client.post(url, json=body, headers=headers, timeout=provider.timeout_s)
        except httpx.HTTPError as exc:
            pool.report_failure(key)
            attempts.append(Attempt(target.provider, target.model, key.key_id, "network error", detail=_short(repr(exc), secrets=(key.secret,))))
            return "next_key", None, 0
        latency = int((time.monotonic() - started) * 1000)
        code = resp.status_code

        if 200 <= code < 300:
            try:
                data = resp.json()
            except ValueError:
                pool.report_failure(key)
                attempts.append(Attempt(target.provider, target.model, key.key_id, "invalid JSON", code))
                return "next_key", None, latency
            if isinstance(data, dict) and data.get("error"):
                # Some providers (OpenRouter) report upstream errors inside a 200 response.
                pool.report_success(key)
                attempts.append(
                    Attempt(target.provider, target.model, key.key_id, "provider error", code, _short(json.dumps(data["error"]), secrets=(key.secret,)))
                )
                return "next_target", None, latency
            pool.report_success(key)
            return "ok", data, latency

        detail = _short(resp.text, secrets=(key.secret,))
        if code == 429:
            pool.report_rate_limited(key, _retry_after(resp))
            attempts.append(Attempt(target.provider, target.model, key.key_id, "rate limited", code, detail))
            return "next_key", None, latency
        if code in (401, 403):
            pool.report_auth_error(key, f"{code} {detail}")
            attempts.append(Attempt(target.provider, target.model, key.key_id, "key rejected", code, detail))
            return "next_key", None, latency
        if code == 402:
            # Out of credits on this key (OpenRouter): disable it for this session.
            pool.report_auth_error(key, f"402 payment required: {detail}")
            attempts.append(Attempt(target.provider, target.model, key.key_id, "key out of credits", code, detail))
            return "next_key", None, latency
        if code >= 500 or code == 408:
            pool.report_failure(key)
            attempts.append(Attempt(target.provider, target.model, key.key_id, "server error", code, detail))
            return "next_key", None, latency
        # Other 4xx: the request or model is wrong for this target, not the key.
        pool.report_success(key)
        attempts.append(Attempt(target.provider, target.model, key.key_id, "request rejected", code, detail))
        return "next_target", None, latency
