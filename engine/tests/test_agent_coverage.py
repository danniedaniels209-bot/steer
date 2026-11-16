"""Prevent route groups silently shipping without agent access or a reviewed exception."""
from pathlib import Path

from fastapi.routing import APIRoute, APIWebSocketRoute


DOC = Path(__file__).resolve().parents[2] / "docs" / "AGENT-COVERAGE.md"
OWNED = {"people", "inbound", "outbound", "support_channels", "telegram"}


def manifest():
    groups, exceptions = {}, {}
    for line in DOC.read_text(encoding="utf-8").splitlines():
        if not line.startswith("| `"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        key = cells[0].strip("`")
        if len(cells) == 3:
            groups[key] = cells[1:]
        elif len(cells) == 2:
            exceptions[key] = cells[1]
    return groups, exceptions


def audit(registry, routes, groups, exceptions):
    missing = []
    by_engine = {}
    endpoints = set()
    for name in registry.names():
        tool = registry.get(name)
        by_engine.setdefault(tool.engine, set()).add(name)
        endpoints.update(getattr(tool.handler, "feature_endpoints", ()))
    for route in routes:
        if not isinstance(route, (APIRoute, APIWebSocketRoute)):
            continue
        endpoint = route.endpoint
        if not endpoint.__module__.startswith("steer."):
            continue
        package = endpoint.__module__.split(".")[1]
        row = groups.get(package)
        if row is None:
            missing.append(f"undocumented feature group: {package}")
        elif not by_engine.get(package) and not row[1].lower().startswith("user-only because "):
            missing.append(f"no tool or reason for group: {package}")
        if package in OWNED and endpoint not in endpoints:
            key = endpoint.__module__ + "." + endpoint.__name__
            reason = exceptions.get(key, "")
            if not reason.lower().startswith("user-only because "):
                missing.append(f"no tool or reason for endpoint: {key}")
    return sorted(set(missing))


async def test_all_feature_route_groups_have_tools_or_documented_user_only_reason(app, client):
    assert not app.engine_errors
    groups, exceptions = manifest()
    routes = [route for router in app.routers for route in router.routes]
    assert not (missing := audit(app.registry, routes, groups, exceptions)), "\n".join(missing)
    # The registry powers both the model's functions and the direct user catalogue.
    catalog = (await client.get("/v1/tools")).json()
    listed = {tool["name"] for tool in catalog["tools"]}
    for name in app.registry.names():
        if app.registry.get(name).engine in OWNED:
            assert name in listed


def test_coverage_audit_detects_new_groups_and_uncovered_owned_endpoints():
    from steer.agent.tools import ToolRegistry

    async def endpoint():
        return {}
    endpoint.__module__ = "steer.new_feature.api"
    route = APIRoute("/v1/new-feature", endpoint)
    registry = ToolRegistry()
    assert audit(registry, [route], {}, {}) == ["undocumented feature group: new_feature"]
    assert audit(registry, [route], {"new_feature": ["none", ""]}, {}) == ["no tool or reason for group: new_feature"]
    assert not audit(registry, [route], {"new_feature": ["none", "User-only because credentials require a human."]}, {})
    endpoint.__module__ = "steer.people.api"
    assert "no tool or reason for endpoint: steer.people.api.endpoint" in audit(registry, [route], {"people": ["none", "User-only because example."]}, {})
