"""Service logic for counting tool usage, 7-day half-life decay ranking, feature-switch filtering, and privacy."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.admin.feature_gate import TOOL_ENGINES
from steer.admin.features import feature_rows
from steer.db import utcnow

from .models import ToolUsage, ToolUsagePreference

HALF_LIFE_DAYS = 7.0
HALF_LIFE_SECONDS = HALF_LIFE_DAYS * 86400.0
MAX_PINS = 4
KEY_RE = re.compile(r"^[a-z0-9][a-z0-9_/-]{0,63}$")

# Canonical Today shortcut catalogue. The first four are the fallback defaults for new accounts.
TODAY_CATALOGUE: tuple[dict[str, str | None], ...] = (
    {"key": "tasks", "label": "Tasks", "icon": "tasks", "route": "/tasks", "feature": "plan"},
    {"key": "calendar", "label": "Calendar", "icon": "cal", "route": "/plan/calendar", "feature": "plan"},
    {"key": "money", "label": "Money", "icon": "wallet", "route": "/money", "feature": "money"},
    {"key": "learn", "label": "Learn", "icon": "book", "route": "/learn", "feature": "learn"},
    {"key": "shop", "label": "Shop", "icon": "bag", "route": "/shop", "feature": "shop"},
    {"key": "dayplan", "label": "Day plan", "icon": "today", "route": "/dayplan", "feature": "plan"},
    {"key": "habits", "label": "Habits", "icon": "ring", "route": "/plan/habits", "feature": "plan"},
    {"key": "make", "label": "Make", "icon": "pen", "route": "/make", "feature": "make"},
    {"key": "docs", "label": "Documents", "icon": "doc", "route": "/docs", "feature": "make"},
    {"key": "calculators", "label": "Calculators", "icon": "coins", "route": "/calculators", "feature": "money"},
    {"key": "find", "label": "Find", "icon": "search", "route": "/find", "feature": "tools"},
    {"key": "email", "label": "Email", "icon": "mail", "route": "/email", "feature": "email"},
    {"key": "chat", "label": "Chats", "icon": "chat", "route": "/chat", "feature": "people"},
    {"key": "calls", "label": "Calls", "icon": "phone", "route": "/calls", "feature": "calls"},
    {"key": "nearby", "label": "Nearby", "icon": "pin", "route": "/nearby", "feature": "nearby"},
    {"key": "care", "label": "Customer care", "icon": "help", "route": "/care", "feature": "care"},
    {"key": "scans", "label": "Captures", "icon": "scan", "route": "/scans", "feature": None},
    {"key": "briefing", "label": "Briefing", "icon": "spark", "route": "/briefing", "feature": None},
    {"key": "tools", "label": "All tools", "icon": "grid", "route": "/tools", "feature": "tools"},
)

CATALOGUE_BY_KEY: dict[str, dict[str, str | None]] = {str(item["key"]): item for item in TODAY_CATALOGUE}
DEFAULT_TOP_KEYS: tuple[str, ...] = ("tasks", "calendar", "money", "learn")

ROUTE_TO_TOOL_KEY: tuple[tuple[str, str], ...] = (
    ("/me/admin", ""),
    ("/admin", ""),
    ("/tasks", "tasks"),
    ("/plan/todo", "tasks"),
    ("/plan/tasks", "tasks"),
    ("/plan/task", "tasks"),
    ("/plan/calendar", "calendar"),
    ("/plan/event", "calendar"),
    ("/me/services/calendar", "calendar"),
    ("/dayplan", "dayplan"),
    ("/plan/habits", "habits"),
    ("/habits", "habits"),
    ("/calculators", "calculators"),
    ("/money", "money"),
    ("/finance", "money"),
    ("/learn", "learn"),
    ("/study", "learn"),
    ("/shop", "shop"),
    ("/docs", "docs"),
    ("/documents", "docs"),
    ("/files", "docs"),
    ("/make", "make"),
    ("/code", "make"),
    ("/find", "find"),
    ("/email", "email"),
    ("/inbox", "email"),
    ("/compose", "email"),
    ("/calls", "calls"),
    ("/nearby", "nearby"),
    ("/care", "care"),
    ("/chat", "chat"),
    ("/people", "chat"),
    ("/contacts", "chat"),
    ("/connections", "chat"),
    ("/spaces", "chat"),
    ("/scans", "scans"),
    ("/briefing", "briefing"),
    ("/tools", "tools"),
)

ALIAS_TO_TOOL_KEY: dict[str, str] = {
    "todo": "tasks",
    "task": "tasks",
    "cal": "calendar",
    "finance": "money",
    "expense": "money",
    "study": "learn",
    "education": "learn",
    "documents": "docs",
    "files": "docs",
    "content": "make",
    "imagegen": "make",
    "webcode": "make",
    "code": "make",
    "people": "chat",
    "contacts": "chat",
    "spaces": "chat",
    "support": "care",
    "support_channels": "care",
    "inbox": "email",
}


def _as_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return utcnow()
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def is_admin_target(raw: str) -> bool:
    s = (raw or "").strip().lower()
    if not s:
        return False
    if s in ("admin", "/admin", "/me/admin") or s.startswith(("/me/admin/", "/admin/", "admin_", "admin/", "me/admin")):
        return True
    parts = [p for p in re.split(r"[/._-]+", s) if p]
    return "admin" in parts


def normalize_tool_key(raw: str | None) -> str | None:
    """Normalize a screen path or tool identifier to a canonical tool key. Returns None for admin/excluded targets."""
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip().lower()
    if not s or is_admin_target(s):
        return None

    # Strip query string or hash if a URL/path was passed
    s = s.split("?", 1)[0].split("#", 1)[0].strip()
    if not s or is_admin_target(s):
        return None

    if s.startswith("/"):
        for prefix, mapped in ROUTE_TO_TOOL_KEY:
            if s == prefix or s.startswith(prefix + "/"):
                return mapped or None
        s = s.strip("/")
        if not s or s in ("(tabs)", "me", "sign-in", "onboarding", "steer"):
            return None

    if s in CATALOGUE_BY_KEY:
        return s
    if s in ALIAS_TO_TOOL_KEY:
        return ALIAS_TO_TOOL_KEY[s]

    if not KEY_RE.match(s) or is_admin_target(s):
        return None
    return s


def decay_factor(elapsed_seconds: float) -> float:
    if elapsed_seconds <= 0:
        return 1.0
    return float(2.0 ** (-elapsed_seconds / HALF_LIFE_SECONDS))


def effective_score(row: ToolUsage, now: datetime | None = None) -> float:
    ref_now = _as_utc(now)
    last_used = _as_utc(row.last_used_at)
    base = float(row.score) if row.score and row.score > 0 else float(row.count)
    elapsed = max(0.0, (ref_now - last_used).total_seconds())
    return base * decay_factor(elapsed)


def required_features_for_key(tool_key: str, app: Any | None = None) -> set[str]:
    """Determine which feature switch(es) govern access to tool_key."""
    cat = CATALOGUE_BY_KEY.get(tool_key)
    if cat is not None:
        feat = cat.get("feature")
        return {feat} if feat else set()

    # Check if tool_key is a registered direct tool in app.registry
    registry = getattr(app, "registry", None)
    if registry is not None and hasattr(registry, "get"):
        tool = registry.get(tool_key)
        if tool is not None:
            out = {"tools"}
            feat = TOOL_ENGINES.get(tool.engine)
            if tool.engine == "people" and any(w in tool.name.lower().split("_") for w in ("call", "calls")):
                feat = "calls"
            if feat:
                out.add(feat)
            return out

    prefix = tool_key.split("_", 1)[0].split("/", 1)[0]
    if prefix in CATALOGUE_BY_KEY and CATALOGUE_BY_KEY[prefix].get("feature"):
        return {str(CATALOGUE_BY_KEY[prefix]["feature"])}
    if prefix in TOOL_ENGINES:
        return {TOOL_ENGINES[prefix]}
    return set()


def is_tool_accessible(tool_key: str, enabled_features: set[str], app: Any | None = None) -> bool:
    if not tool_key or is_admin_target(tool_key):
        return False
    # If a direct tool was deleted/disabled in registry (and is not a catalogue shortcut), check accessibility
    if tool_key not in CATALOGUE_BY_KEY and app is not None:
        registry = getattr(app, "registry", None)
        if registry is not None and hasattr(registry, "get") and "_" in tool_key:
            # Allow custom keys in tests unless they map to a switched-off feature
            pass
    needed = required_features_for_key(tool_key, app)
    return all(f in enabled_features for f in needed)


def describe_tool_key(tool_key: str) -> dict[str, str | None]:
    cat = CATALOGUE_BY_KEY.get(tool_key)
    if cat is not None:
        return dict(cat)
    label = tool_key.replace("_", " ").replace("-", " ").strip().capitalize() or tool_key
    feat = next(iter(required_features_for_key(tool_key)), None)
    return {
        "key": tool_key,
        "label": label,
        "icon": "grid",
        "route": f"/tools/{tool_key}",
        "feature": feat,
    }


async def record_tool_use(
    s: AsyncSession,
    user_id: str,
    raw_key: str,
    *,
    count: int = 1,
    used_at: datetime | None = None,
) -> ToolUsage | None:
    """Record tool use for user_id. Returns None if key is an admin screen or invalid."""
    key = normalize_tool_key(raw_key)
    if not key or count <= 0:
        return None
    ts = _as_utc(used_at)
    inc = max(1, min(int(count), 1000))
    row = await s.get(ToolUsage, (user_id, key))
    if row is None:
        row = ToolUsage(user_id=user_id, tool_key=key, count=inc, score=float(inc), last_used_at=ts)
        s.add(row)
    else:
        prev_last = _as_utc(row.last_used_at)
        prev_base = float(row.score) if row.score and row.score > 0 else float(row.count)
        if ts >= prev_last:
            elapsed = (ts - prev_last).total_seconds()
            row.score = prev_base * decay_factor(elapsed) + float(inc)
            row.last_used_at = ts
        else:
            # Out-of-order offline event from an earlier timestamp: decay the older event to prev_last
            elapsed = (prev_last - ts).total_seconds()
            row.score = prev_base + float(inc) * decay_factor(elapsed)
        row.count = int(row.count) + inc
    await s.flush()
    return row


async def get_preferences(s: AsyncSession, user_id: str) -> ToolUsagePreference:
    pref = await s.get(ToolUsagePreference, user_id)
    if pref is None:
        return ToolUsagePreference(user_id=user_id, adaptive_enabled=True, manual_pins=[], updated_at=utcnow())
    return pref


async def update_preferences(
    s: AsyncSession,
    user_id: str,
    *,
    adaptive_enabled: bool | None = None,
    manual_pins: list[str] | None = None,
) -> ToolUsagePreference:
    pref = await s.get(ToolUsagePreference, user_id)
    if pref is None:
        pref = ToolUsagePreference(user_id=user_id, adaptive_enabled=True, manual_pins=[], updated_at=utcnow())
        s.add(pref)
    if adaptive_enabled is not None:
        pref.adaptive_enabled = bool(adaptive_enabled)
    if manual_pins is not None:
        cleaned_pins: list[str] = []
        for raw_pin in manual_pins:
            norm = normalize_tool_key(raw_pin)
            if norm and norm not in cleaned_pins:
                cleaned_pins.append(norm)
            if len(cleaned_pins) >= MAX_PINS:
                break
        pref.manual_pins = cleaned_pins
    pref.updated_at = utcnow()
    await s.flush()
    return pref


async def reset_user_usage(s: AsyncSession, user_id: str, *, clear_pins: bool = False) -> int:
    res = await s.execute(delete(ToolUsage).where(ToolUsage.user_id == user_id))
    if clear_pins:
        pref = await s.get(ToolUsagePreference, user_id)
        if pref is not None:
            pref.manual_pins = []
            pref.updated_at = utcnow()
    await s.flush()
    return int(res.rowcount or 0)


async def list_user_usage(s: AsyncSession, user_id: str, *, now: datetime | None = None) -> list[dict[str, Any]]:
    ref_now = _as_utc(now)
    rows = list((await s.scalars(select(ToolUsage).where(ToolUsage.user_id == user_id))).all())
    scored = [(effective_score(r, ref_now), _as_utc(r.last_used_at), r.count, r) for r in rows if r.count > 0]
    scored.sort(key=lambda item: (item[0], item[1], item[2]), reverse=True)
    return [r.to_dict(effective_score=sc) for sc, _, _, r in scored]


async def top_tools_for_user(
    s: AsyncSession,
    user_id: str,
    *,
    limit: int = 4,
    app: Any | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    ref_now = _as_utc(now)
    max_items = max(1, min(int(limit), 12))

    f_rows = await feature_rows(s, user_id)
    enabled_features = {str(r["key"]) for r in f_rows if r.get("enabled")}

    pref = await get_preferences(s, user_id)
    usage_rows = list((await s.scalars(select(ToolUsage).where(ToolUsage.user_id == user_id))).all())
    usage_by_key = {r.tool_key: r for r in usage_rows if r.count > 0}

    chosen: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    def _add_tool(key: str, source: str) -> None:
        if key in seen_keys or len(chosen) >= max_items:
            return
        if not is_tool_accessible(key, enabled_features, app):
            return
        seen_keys.add(key)
        meta = describe_tool_key(key)
        row = usage_by_key.get(key)
        sc = effective_score(row, ref_now) if row is not None else 0.0
        chosen.append(
            {
                **meta,
                "count": int(row.count) if row is not None else 0,
                "score": round(sc, 4),
                "last_used_at": row.last_used_at.isoformat() if row is not None and row.last_used_at else None,
                "source": source,
            }
        )

    # 1. Manual pins always win over automatic ones.
    for pin_key in pref.manual_pins or []:
        _add_tool(pin_key, "manual")

    # 2. Automatic recent-weighted top tools (when adaptive mode is enabled).
    if pref.adaptive_enabled and len(chosen) < max_items:
        ranked = [
            (effective_score(r, ref_now), _as_utc(r.last_used_at), int(r.count), r.tool_key)
            for r in usage_rows
            if r.count > 0 and is_tool_accessible(r.tool_key, enabled_features, app)
        ]
        ranked.sort(key=lambda item: (item[0], item[1], item[2]), reverse=True)
        for _, _, _, key in ranked:
            _add_tool(key, "adaptive")
            if len(chosen) >= max_items:
                break

    # 3. Fallback to the four defaults (and then other enabled catalogue tools if a default is switched off).
    if len(chosen) < max_items:
        for default_key in DEFAULT_TOP_KEYS:
            _add_tool(default_key, "default")
            if len(chosen) >= max_items:
                break
    if len(chosen) < max_items:
        for item in TODAY_CATALOGUE:
            _add_tool(str(item["key"]), "default")
            if len(chosen) >= max_items:
                break

    return {
        "tools": chosen,
        "keys": [str(t["key"]) for t in chosen],
        "adaptive_enabled": bool(pref.adaptive_enabled),
        "manual_pins": [k for k in (pref.manual_pins or []) if is_tool_accessible(k, enabled_features, app)],
    }


async def export_user_usage(s: AsyncSession, user_id: str, *, now: datetime | None = None) -> dict[str, Any]:
    pref = await get_preferences(s, user_id)
    items = await list_user_usage(s, user_id, now=now)
    return {
        "adaptive_enabled": bool(pref.adaptive_enabled),
        "manual_pins": list(pref.manual_pins or []),
        "tools": items,
    }


async def aggregated_top_tools(s: AsyncSession, *, limit: int = 20) -> list[dict[str, Any]]:
    """Admin-safe aggregated tool usage across all users: totals only, never user_id."""
    max_items = max(1, min(int(limit), 100))
    rows = (
        await s.execute(
            select(
                ToolUsage.tool_key,
                func.sum(ToolUsage.count).label("total_count"),
                func.max(ToolUsage.last_used_at).label("last_used_at"),
            )
            .where(ToolUsage.count > 0)
            .group_by(ToolUsage.tool_key)
            .order_by(func.sum(ToolUsage.count).desc(), ToolUsage.tool_key.asc())
            .limit(max_items)
        )
    ).all()
    out: list[dict[str, Any]] = []
    for tool_key, total_count, last_used_at in rows:
        if is_admin_target(tool_key):
            continue
        meta = describe_tool_key(tool_key)
        out.append(
            {
                "key": tool_key,
                "label": meta["label"],
                "total_count": int(total_count or 0),
                "last_used_at": _as_utc(last_used_at).isoformat() if last_used_at else None,
            }
        )
    return out
