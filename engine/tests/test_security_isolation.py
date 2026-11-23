"""Security sweep: one person must never read or change another person's records.

User A creates records through every create route the server has (bodies are built from the API schema).
User B then calls every route that takes an id, with A's real ids, and every list route.
Any success that exposes or touches A's record is a leak. Public-by-design routes are listed with a reason.
"""

from __future__ import annotations

import json
import re
from typing import Any

import pytest

A, B = "sec-user-a", "sec-user-b"

# Routes that are public or shared by design (anyone with the link/code may use them); each needs a reason.
PUBLIC_BY_DESIGN = {
    "/v1/support/public/": "customer web chat for a business is public by design",
    "/v1/webchat/": "public web chat widget",
    "/v1/invites/": "an invite code is a bearer secret the owner chose to share",
    "/v1/people/invites/": "an invite code is a bearer secret the owner chose to share",
    "/v1/inbound/webhook": "mail provider webhook, signed",
    "/v1/support_channels/webhook": "channel webhook, signed",
    "/v1/support/channels/webhook": "channel webhook, signed",
    "/v1/telegram/webhook": "telegram webhook, signed",
}


# Routes keyed by another PERSON's id that only ever act on the caller's own list (safe; reason given).
CALLER_SCOPED = {
    "/v1/people/blocks/{target_id}": "unblocking removes the caller's own block of that person; nothing of theirs changes",
}


def _public(path: str) -> bool:
    return any(path.startswith(p) for p in PUBLIC_BY_DESIGN)


def _sample(schema: dict[str, Any], comps: dict[str, Any], depth: int = 0) -> Any:
    if depth > 4:
        return None
    if "$ref" in schema:
        return _sample(comps[schema["$ref"].split("/")[-1]], comps, depth + 1)
    for key in ("anyOf", "oneOf", "allOf"):
        if key in schema:
            options = [s for s in schema[key] if s.get("type") != "null"]
            return _sample(options[0], comps, depth + 1) if options else None
    if "enum" in schema:
        return schema["enum"][0]
    if "default" in schema and schema["default"] is not None:
        return schema["default"]
    t = schema.get("type")
    if t == "object" or "properties" in schema:
        props = schema.get("properties", {})
        req = schema.get("required", list(props))
        return {k: _sample(props[k], comps, depth + 1) for k in req if k in props}
    if t == "array":
        item = _sample(schema.get("items", {}), comps, depth + 1)
        return [item] if item is not None else []
    if t == "integer":
        return max(1, int(schema.get("minimum", 1)))
    if t == "number":
        return max(1.0, float(schema.get("minimum", 1)))
    if t == "boolean":
        return True
    fmt = schema.get("format", "")
    if fmt == "date-time":
        return "2030-01-01T09:00:00Z"
    if fmt == "date":
        return "2030-01-01"
    if fmt == "email":
        return "a@example.com"
    n = max(int(schema.get("minLength", 1)), 4)
    return ("secret-of-a-" + "x" * n)[: max(n, 12)] if schema.get("maxLength", 99) >= 12 else "x" * n


def _ids(obj: Any, out: set[str]) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if (k == "id" or k.endswith("_id")) and isinstance(v, str) and 6 <= len(v) <= 64 and k not in ("user_id", "owner_id"):
                out.add(v)
            _ids(v, out)
    elif isinstance(obj, list):
        for v in obj:
            _ids(v, out)


@pytest.mark.asyncio
async def test_no_route_lets_one_user_reach_another_users_records(app, client):
    spec = client._transport.app.openapi()  # type: ignore[attr-defined]
    comps = spec.get("components", {}).get("schemas", {})

    # 1. user A creates whatever the schema lets us create, keeping every id the server hands back
    client.headers["X-User-Id"] = A
    a_ids: set[str] = set()
    for path, ops in spec["paths"].items():
        op = ops.get("post")
        if not op or "{" in path or _public(path) or "/admin" in path or path.endswith(("/run", "/chat", "/stream")):
            continue
        body_schema = op.get("requestBody", {}).get("content", {}).get("application/json", {}).get("schema")
        body = _sample(body_schema, comps) if body_schema else None
        try:
            r = await client.post(path, json=body) if body is not None else await client.post(path)
        except Exception:  # noqa: BLE001 - a crash here is reported by other tests; this sweep is about access
            continue
        if r.status_code < 300:
            try:
                _ids(r.json(), a_ids)
            except ValueError:
                pass
    print(f"user A created {len(a_ids)} records for the sweep")
    assert len(a_ids) >= 15, f"sweep created too few records to be meaningful: {len(a_ids)}"

    # 2. user B tries every id-taking route with A's ids, and every list route
    client.headers["X-User-Id"] = B
    leaks: list[str] = []
    for path, ops in spec["paths"].items():
        if _public(path) or "/admin" in path or path in CALLER_SCOPED:
            continue
        params = re.findall(r"{(\w+)}", path)
        for method in ("get", "patch", "put", "delete", "post"):
            op = ops.get(method)
            if not op:
                continue
            if not params:
                if method != "get":
                    continue
                r = await client.get(path)
                if r.status_code < 300 and any(i in r.text for i in a_ids):
                    leaks.append(f"LIST {path} shows user A's record")
                continue
            if len(params) != 1:
                continue
            body_schema = op.get("requestBody", {}).get("content", {}).get("application/json", {}).get("schema")
            body = _sample(body_schema, comps) if body_schema else None
            for rid in a_ids:
                url = path.replace("{" + params[0] + "}", rid)
                try:
                    r = await client.request(method.upper(), url, json=body) if body is not None else await client.request(method.upper(), url)
                except Exception:  # noqa: BLE001
                    continue
                if r.status_code < 300 and (method != "get" or rid in r.text):
                    leaks.append(f"{method.upper()} {path} with A's {rid} -> {r.status_code}: {r.text[:120]}")
                    break
    assert not leaks, "user B reached user A's records:\n" + "\n".join(sorted(set(leaks)))
