"""Provider and route configuration.

Two ways to configure, which can be combined:

1. Environment variables (simplest). Comma-separated keys, any number of them:
       NIM_API_KEYS=nvapi-aaa,nvapi-bbb
       OPENROUTER_API_KEYS=sk-or-aaa,sk-or-bbb
   Optional: NIM_RPM (default 40), OPENROUTER_RPM (default 20).

2. A providers.json file (STEER_PROVIDERS_FILE) for full control: extra entries such as a second
   NIM account or any other OpenAI-compatible endpoint, per-key RPM, and model routes.
   See providers.example.json.

A "route" is an alias such as "smart" that maps to an ordered list of provider/model targets.
The gateway tries targets in order and fails over to the next one.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping

NIM_BASE_URL = "https://integrate.api.nvidia.com/v1"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"

# Default model routes. Model IDs change over time: override them in providers.json.
DEFAULT_ROUTES: dict[str, list[dict[str, str]]] = {
    "smart": [
        {"provider": "nim", "model": "meta/llama-3.3-70b-instruct"},
        {"provider": "openrouter", "model": "meta-llama/llama-3.3-70b-instruct:free"},
    ],
    "fast": [
        {"provider": "nim", "model": "meta/llama-3.1-8b-instruct"},
        {"provider": "openrouter", "model": "meta-llama/llama-3.3-70b-instruct:free"},
    ],
    "embed": [
        {"provider": "nim", "model": "nvidia/nv-embedqa-e5-v5"},
    ],
}


@dataclass
class KeyConfig:
    key_id: str
    secret: str = field(repr=False)
    rpm: float


@dataclass
class ProviderConfig:
    name: str
    base_url: str
    keys: list[KeyConfig]
    headers: dict[str, str] = field(default_factory=dict)
    timeout_s: float = 60.0
    # Extra JSON fields some providers need on embedding calls (NIM needs input_type).
    embed_extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class RouteTarget:
    provider: str
    model: str


@dataclass
class GatewayConfig:
    providers: dict[str, ProviderConfig]
    routes: dict[str, list[RouteTarget]]
    interactive_reserve: float = 0.2


def _split_keys(value: str | None) -> list[str]:
    if not value:
        return []
    return [k.strip() for k in value.replace("\n", ",").split(",") if k.strip()]


def _env_provider(
    name: str, base_url: str, keys_var: str, rpm_var: str, default_rpm: float, env: Mapping[str, str]
) -> ProviderConfig | None:
    secrets = _split_keys(env.get(keys_var))
    if not secrets:
        return None
    rpm = float(env.get(rpm_var, default_rpm))
    keys = [KeyConfig(key_id=f"{name}-env-{i + 1}", secret=s, rpm=rpm) for i, s in enumerate(secrets)]
    headers = {}
    embed_extra: dict[str, Any] = {}
    if name == "openrouter":
        headers = {"X-Title": "STEER"}
    if name == "nim":
        embed_extra = {"truncate": "END"}
    return ProviderConfig(name=name, base_url=base_url, keys=keys, headers=headers, embed_extra=embed_extra)


def _resolve_secret(entry: Mapping[str, Any], env: Mapping[str, str]) -> str | None:
    if "env" in entry:
        return env.get(entry["env"]) or None
    return entry.get("key") or None


def load_gateway_config(
    path: str | os.PathLike | None = None, env: Mapping[str, str] | None = None
) -> GatewayConfig:
    env = os.environ if env is None else env
    providers: dict[str, ProviderConfig] = {}

    for p in (
        _env_provider("nim", NIM_BASE_URL, "NIM_API_KEYS", "NIM_RPM", 40, env),
        _env_provider("openrouter", OPENROUTER_BASE_URL, "OPENROUTER_API_KEYS", "OPENROUTER_RPM", 20, env),
    ):
        if p:
            providers[p.name] = p

    routes_raw: dict[str, list[dict[str, str]]] = {k: list(v) for k, v in DEFAULT_ROUTES.items()}
    reserve = 0.2

    if path and Path(path).is_file():
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        reserve = float(data.get("interactive_reserve", reserve))
        for entry in data.get("providers", []):
            name = entry["name"]
            default_rpm = float(entry.get("rpm", 40))
            keys: list[KeyConfig] = []
            for i, k in enumerate(entry.get("keys", [])):
                secret = _resolve_secret(k, env)
                if not secret:
                    continue  # skip keys whose env var is not set
                keys.append(
                    KeyConfig(key_id=k.get("id", f"{name}-{i + 1}"), secret=secret, rpm=float(k.get("rpm", default_rpm)))
                )
            existing = providers.get(name)
            if existing:
                # Merge: file keys are added to keys from environment variables.
                existing.keys.extend(keys)
                existing.base_url = entry.get("base_url", existing.base_url)
                existing.headers.update(entry.get("headers", {}))
                existing.embed_extra.update(entry.get("embed_extra", {}))
                existing.timeout_s = float(entry.get("timeout_s", existing.timeout_s))
            else:
                base_url = entry.get("base_url") or {"nim": NIM_BASE_URL, "openrouter": OPENROUTER_BASE_URL}.get(name)
                if not base_url:
                    raise ValueError(f"provider '{name}' needs a base_url")
                providers[name] = ProviderConfig(
                    name=name,
                    base_url=base_url,
                    keys=keys,
                    headers=dict(entry.get("headers", {})),
                    timeout_s=float(entry.get("timeout_s", 60)),
                    embed_extra=dict(entry.get("embed_extra", {"truncate": "END"} if name == "nim" else {})),
                )
        for alias, targets in data.get("routes", {}).items():
            routes_raw[alias] = list(targets)

    routes = {
        alias: [RouteTarget(provider=t["provider"], model=t["model"]) for t in targets]
        for alias, targets in routes_raw.items()
    }
    return GatewayConfig(providers=providers, routes=routes, interactive_reserve=reserve)
