"""Tests for steer.usage: counting, 7-day decay ranking, feature-switch filtering, manual pins, reset, and privacy."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from steer.auth.models import User


@pytest.mark.asyncio
async def test_usage_default_fallback_counting_and_admin_screen_exclusion(app, client) -> None:
    # 1. New user with no recorded usage falls back to the 4 defaults: Tasks, Calendar, Money, Learn
    top0 = await client.get("/v1/usage/tools/top?limit=4")
    assert top0.status_code == 200, top0.text
    data0 = top0.json()
    assert data0["keys"] == ["tasks", "calendar", "money", "learn"]
    assert data0["adaptive_enabled"] is True
    assert data0["manual_pins"] == []
    assert [t["source"] for t in data0["tools"]] == ["default", "default", "default", "default"]

    # 2. Record real tool usage (single key, route path, and batched items)
    r1 = await client.post("/v1/usage/tools", json={"key": "shop"})
    assert r1.status_code == 200, r1.text
    assert r1.json()["recorded_count"] == 1
    assert r1.json()["recorded"][0]["key"] == "shop"
    assert r1.json()["recorded"][0]["count"] == 1

    r2 = await client.post(
        "/v1/usage/tools",
        json={
            "items": [
                {"key": "/shop/sale", "count": 3},
                {"key": "/make", "count": 2},
                {"key": "/me/admin/users", "count": 10},
                {"key": "admin_audit", "count": 5},
            ]
        },
    )
    assert r2.status_code == 200, r2.text
    body2 = r2.json()
    # /shop/sale -> shop, /make -> make; both admin items are excluded
    assert body2["recorded_count"] == 2
    assert body2["ignored_count"] == 2

    # 3. Top tools now rank shop (count=4) and make (count=2) first, then fill remaining slots from defaults
    top1 = await client.get("/v1/usage/tools/top?limit=4")
    assert top1.status_code == 200
    data1 = top1.json()
    assert data1["keys"] == ["shop", "make", "tasks", "calendar"]
    assert data1["tools"][0]["key"] == "shop" and data1["tools"][0]["count"] == 4 and data1["tools"][0]["source"] == "adaptive"
    assert data1["tools"][1]["key"] == "make" and data1["tools"][1]["count"] == 2 and data1["tools"][1]["source"] == "adaptive"


@pytest.mark.asyncio
async def test_usage_decay_ranking_half_life_7_days(app, client) -> None:
    now = datetime.now(timezone.utc)
    three_weeks_ago = now - timedelta(days=21)  # 3 half-lives -> weight * 2^-3 = 0.125

    # Tool 'docs' used 4 times 21 days ago -> decayed score = 4 * 0.125 = 0.5
    r_old = await client.post(
        "/v1/usage/tools",
        json={"key": "docs", "count": 4, "used_at": three_weeks_ago.isoformat()},
    )
    assert r_old.status_code == 200

    # Tool 'shop' used 1 time today -> decayed score = 1.0 > 0.5
    r_recent = await client.post(
        "/v1/usage/tools",
        json={"key": "shop", "count": 1, "used_at": now.isoformat()},
    )
    assert r_recent.status_code == 200

    top = await client.get("/v1/usage/tools/top?limit=4")
    assert top.status_code == 200
    tools = top.json()["tools"]
    assert tools[0]["key"] == "shop"
    assert tools[1]["key"] == "docs"
    assert tools[0]["score"] > tools[1]["score"]


@pytest.mark.asyncio
async def test_usage_feature_switch_filtering_and_manual_pins_and_reset(app, client, monkeypatch) -> None:
    # Make current test user an admin so we can toggle feature switches via /v1/admin/features
    monkeypatch.setattr(app.settings, "admin_user_ids", "u1")
    monkeypatch.setattr(app.settings, "admin_allow_dev_token", True)
    async with app.db.session_factory() as s:
        if await s.get(User, "u1") is None:
            s.add(User(id="u1", email="u1@example.com", display_name="User 1"))
            await s.commit()

    # Record usage for shop (count=10), email (count=6), make (count=4)
    await client.post(
        "/v1/usage/tools",
        json={"items": [{"key": "shop", "count": 10}, {"key": "email", "count": 6}, {"key": "make", "count": 4}]},
    )

    # Pin 'care' and 'learn' manually -> manual pins always win over automatic ones
    pref_resp = await client.put(
        "/v1/usage/tools/preferences",
        json={"manual_pins": ["care", "learn"], "adaptive_enabled": True},
    )
    assert pref_resp.status_code == 200
    assert pref_resp.json()["keys"] == ["care", "learn", "shop", "email"]
    assert [t["source"] for t in pref_resp.json()["tools"]] == ["manual", "manual", "adaptive", "adaptive"]

    # Switch 'shop' and 'care' OFF for user u1 -> neither manual 'care' nor automatic 'shop' may appear!
    sw1 = await client.put("/v1/admin/features", json={"key": "shop", "enabled": False, "user_id": "u1"})
    assert sw1.status_code == 200
    sw2 = await client.put("/v1/admin/features", json={"key": "care", "enabled": False, "user_id": "u1"})
    assert sw2.status_code == 200

    top_filtered = await client.get("/v1/usage/tools/top?limit=4")
    assert top_filtered.status_code == 200
    keys_filtered = top_filtered.json()["keys"]
    assert "shop" not in keys_filtered
    assert "care" not in keys_filtered
    assert keys_filtered == ["learn", "email", "make", "tasks"]

    # Turn 'Adapt Today to how I use STEER' off -> only manual pin ('learn') + defaults
    pref_off = await client.put("/v1/usage/tools/preferences", json={"adaptive_enabled": False})
    assert pref_off.status_code == 200
    assert pref_off.json()["keys"] == ["learn", "tasks", "calendar", "money"]

    # Turn adaptive back on and reset counts -> clears counts and falls back to manual pin + defaults
    await client.put("/v1/usage/tools/preferences", json={"adaptive_enabled": True, "manual_pins": []})
    reset_resp = await client.post("/v1/usage/tools/reset")
    assert reset_resp.status_code == 200
    assert reset_resp.json()["reset"] is True
    assert reset_resp.json()["deleted_count"] == 3
    assert reset_resp.json()["keys"] == ["tasks", "calendar", "money", "learn"]


@pytest.mark.asyncio
async def test_usage_privacy_account_isolation_export_delete_and_admin_aggregation(app, client, monkeypatch) -> None:
    monkeypatch.setattr(app.settings, "admin_user_ids", "u1")
    monkeypatch.setattr(app.settings, "admin_allow_dev_token", True)
    async with app.db.session_factory() as s:
        for uid, email in (("u1", "u1@example.com"), ("u2", "u2@example.com")):
            if await s.get(User, uid) is None:
                s.add(User(id=uid, email=email, display_name=uid))
        await s.commit()

    # User u1 uses 'shop' (5); User u2 uses 'learn' (8) and 'shop' (2)
    await client.post("/v1/usage/tools", json={"key": "shop", "count": 5})
    await client.post(
        "/v1/usage/tools",
        headers={"Authorization": "Bearer test-token", "X-User-Id": "u2"},
        json={"items": [{"key": "learn", "count": 8}, {"key": "shop", "count": 2}]},
    )

    # 1. Account isolation: u1 never sees u2's 'learn' usage
    u1_data = await client.get("/v1/usage/tools")
    assert u1_data.status_code == 200
    assert [t["key"] for t in u1_data.json()["tools"]] == ["shop"]

    # 2. Visible in "Your data" memory export and cleared by "Forget all" (DELETE /v1/memory)
    mem_exp = await client.get("/v1/memory/export", headers={"Authorization": "Bearer test-token", "X-User-Id": "u2"})
    assert mem_exp.status_code == 200
    assert [t["key"] for t in mem_exp.json()["tool_usage"]["tools"]] == ["learn", "shop"]

    # 3. Admin privacy: /v1/admin/users/{id} has zero tool usage; /v1/admin/usage/tools rejects user_id and returns only aggregates
    adm_user = await client.get("/v1/admin/users/u2")
    assert adm_user.status_code == 200
    assert "tool_usage" not in adm_user.json()
    assert "learn" not in adm_user.text

    adm_forbidden = await client.get("/v1/admin/usage/tools?user_id=u2")
    assert adm_forbidden.status_code == 403
    assert "private" in adm_forbidden.json()["detail"]

    adm_agg = await client.get("/v1/admin/usage/tools")
    assert adm_agg.status_code == 200
    agg_tools = adm_agg.json()["tools"]
    assert agg_tools[0]["key"] == "learn" and agg_tools[0]["total_count"] == 8
    assert agg_tools[1]["key"] == "shop" and agg_tools[1]["total_count"] == 7
    assert "user_id" not in adm_agg.text
    assert "u2" not in adm_agg.text

    # 4. Calling DELETE /v1/memory ("Forget all") for u2 also clears u2's tool usage
    del_mem = await client.delete("/v1/memory", headers={"Authorization": "Bearer test-token", "X-User-Id": "u2"})
    assert del_mem.status_code == 200
    u2_after = await client.get("/v1/usage/tools", headers={"Authorization": "Bearer test-token", "X-User-Id": "u2"})
    assert u2_after.status_code == 200
    assert u2_after.json()["tools"] == []
