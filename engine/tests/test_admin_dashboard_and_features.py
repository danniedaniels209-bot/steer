"""Tests for admin feature switches, desktop admin dashboard, and strict admin privacy guarantees."""

from __future__ import annotations

from datetime import timedelta

import pytest

from steer.db import utcnow

ADMIN = {"X-User-Id": "admin-1"}
USER_A = {"X-User-Id": "user-a"}
USER_B = {"X-User-Id": "user-b"}

FORBIDDEN_KEYS = {
    "password",
    "password_hash",
    "secret",
    "secret_ciphertext",
    "api_key",
    "key_hash",
    "token",
    "access_token",
    "refresh_token",
    "token_hash",
    "private_key",
    "sign_key",
    "box_key",
    "messages",
    "memories",
    "documents",
    "provider_keys",
}


def _collect_keys_and_strings(obj, keys: set[str], strings: list[str]) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            keys.add(str(k).lower())
            _collect_keys_and_strings(v, keys, strings)
    elif isinstance(obj, list):
        for item in obj:
            _collect_keys_and_strings(item, keys, strings)
    elif isinstance(obj, str):
        strings.append(obj)


@pytest.fixture
async def admin_env(app, client, tmp_path):
    from steer.auth.models import User
    from steer.people.models import PeopleProfile

    app.settings.admin_user_ids = "admin-1"
    app.settings.admin_allow_dev_token = True
    app.settings.updates_dir = str(tmp_path / "updates")
    async with app.db.session_factory() as s:
        s.add_all(
            [
                User(id="admin-1", email="admin@example.com", display_name="Platform Owner"),
                User(id="user-a", email="alpha@example.com", display_name="Alpha Account"),
                User(id="user-b", email="beta@example.com", display_name="Beta Account"),
                PeopleProfile(user_id="user-a", handle="alpha_handle", display_name="Alpha"),
            ]
        )
        await s.commit()
    return app, client


@pytest.mark.asyncio
async def test_feature_switches_global_per_user_and_audit(admin_env):
    _, client = admin_env

    # Non-admins cannot read or modify admin feature switches
    assert (await client.get("/v1/admin/features", headers=USER_A)).status_code == 403
    assert (await client.put("/v1/admin/features", headers=USER_A, json={"key": "shop", "enabled": False})).status_code == 403

    # Signed-in users default to all features enabled
    base = (await client.get("/v1/features", headers=USER_A)).json()["features"]
    assert base["shop"] is True and base["tools"] is True and base["calls"] is True

    # Global switch OFF hides feature for all users
    r = await client.put("/v1/admin/features", headers=ADMIN, json={"key": "shop", "enabled": False})
    assert r.status_code == 200
    assert (await client.get("/v1/features", headers=USER_A)).json()["features"]["shop"] is False
    assert (await client.get("/v1/features", headers=USER_B)).json()["features"]["shop"] is False

    # Per-user override ON turns feature back on for USER_A only
    r2 = await client.put("/v1/admin/features", headers=ADMIN, json={"key": "shop", "enabled": True, "user_id": "user-a"})
    assert r2.status_code == 200
    assert (await client.get("/v1/features", headers=USER_A)).json()["features"]["shop"] is True
    assert (await client.get("/v1/features", headers=USER_B)).json()["features"]["shop"] is False

    # Per-user override OFF disables a globally-ON feature for USER_B only
    r3 = await client.put("/v1/admin/features", headers=ADMIN, json={"key": "learn", "enabled": False, "user_id": "user-b"})
    assert r3.status_code == 200
    assert (await client.get("/v1/features", headers=USER_A)).json()["features"]["learn"] is True
    assert (await client.get("/v1/features", headers=USER_B)).json()["features"]["learn"] is False

    # Reset per-user override (enabled=None) falls back to global state
    r4 = await client.put("/v1/admin/features", headers=ADMIN, json={"key": "shop", "enabled": None, "user_id": "user-a"})
    assert r4.status_code == 200
    assert (await client.get("/v1/features", headers=USER_A)).json()["features"]["shop"] is False

    # Validation: invalid feature key or missing user
    assert (await client.put("/v1/admin/features", headers=ADMIN, json={"key": "nonexistent", "enabled": False})).status_code == 422
    assert (await client.put("/v1/admin/features", headers=ADMIN, json={"key": "shop", "enabled": False, "user_id": "ghost"})).status_code == 404

    # Audit entries recorded for feature.set and feature.reset
    audit_rows = (await client.get("/v1/admin/audit", headers=ADMIN)).json()
    actions = {row["action"] for row in audit_rows}
    assert {"feature.set", "feature.reset"} <= actions


@pytest.mark.asyncio
async def test_feature_switches_gate_real_routes_but_never_admin_or_unknown(admin_env):
    _, client = admin_env
    shop = "/v1/shop/products"
    assert (await client.get(shop, headers=USER_A)).status_code == 200
    catalogue = (await client.get("/v1/tools", headers=USER_A)).json()["tools"]
    shop_tool = next(tool["name"] for tool in catalogue if tool["engine"] == "shop")
    assert (await client.put("/v1/admin/features", headers=ADMIN,
                             json={"key": "shop", "enabled": False})).status_code == 200
    for who in (USER_A, USER_B, ADMIN):
        blocked = await client.get(shop, headers=who)
        assert blocked.status_code == 403 and blocked.json() == {"detail": "This feature is switched off"}
    blocked_tool = await client.get(f"/v1/tools/{shop_tool}", headers=USER_A)
    assert blocked_tool.status_code == 403 and blocked_tool.json() == {"detail": "This feature is switched off"}
    assert (await client.get("/v1/admin/features", headers=ADMIN)).status_code == 200
    assert (await client.get("/v1/features", headers=USER_A)).status_code == 200
    assert (await client.get("/v1/does-not-exist", headers=USER_A)).status_code == 404
    assert (await client.put("/v1/admin/features", headers=ADMIN,
                             json={"key": "shop", "enabled": True, "user_id": "user-a"})).status_code == 200
    assert (await client.get(shop, headers=USER_A)).status_code == 200
    assert (await client.get(shop, headers=USER_B)).status_code == 403
    assert (await client.put("/v1/admin/features", headers=ADMIN,
                             json={"key": "shop", "enabled": None, "user_id": "user-a"})).status_code == 200
    assert (await client.get(shop, headers=USER_A)).status_code == 403


def test_feature_path_map_respects_specific_routes_and_exemptions():
    from steer.admin.feature_gate import feature_for_path

    assert feature_for_path("/v1/people/nearby/devices") == "nearby"
    assert feature_for_path("/v1/people/calls/abc") == "calls"
    assert feature_for_path("/v1/people/conversations/abc/calls") == "calls"
    assert feature_for_path("/v1/people/conversations/abc/messages") == "people"
    assert feature_for_path("/v1/tasks") == "plan"
    assert feature_for_path("/v1/money/loan") == "money"
    assert feature_for_path("/v1/messages/send") == "people"
    assert feature_for_path("/v1/contacts") == "people"
    assert feature_for_path("/v1/code/run") == "make"
    assert feature_for_path("/v1/support/workspaces") == "care"
    for path in ("/v1/auth/me", "/v1/admin/features", "/v1/features", "/v1/devices/register",
                 "/v1/app/version-check", "/v1/updates/manifest", "/v1/unknown"):
        assert feature_for_path(path) is None


@pytest.mark.asyncio
async def test_dashboard_shell_assets_policies_and_handle_search(admin_env):
    _, client = admin_env

    # Static shell & assets served cleanly with strict security headers
    for path in ("/admin", "/admin/"):
        res = await client.get(path, headers={"Authorization": ""})
        assert res.status_code == 200
        assert "text/html" in res.headers["content-type"]
        assert res.headers["x-frame-options"] == "DENY"
        assert res.headers["cache-control"] == "no-store"
        assert "script-src 'self'" in res.headers["content-security-policy"]
        assert "STEER Administration" in res.text
        assert "alpha@example.com" not in res.text

    for asset, ctype in (("dashboard.js", "javascript"), ("dashboard.css", "text/css"), ("admin.jpg", "image/jpeg")):
        ares = await client.get(f"/admin/assets/{asset}", headers={"Authorization": ""})
        assert ares.status_code == 200, asset
        assert ctype in ares.headers["content-type"]
        assert len(ares.content) > 100

    assert (await client.get("/admin/assets/private-key.pem", headers={"Authorization": ""})).status_code == 404

    # Protected dashboard endpoints reject non-admins
    assert (await client.get("/v1/admin/dashboard/bootstrap", headers=USER_A)).status_code == 403
    assert (await client.get("/v1/admin/dashboard/policies", headers=USER_A)).status_code == 403
    assert (await client.get("/v1/admin/app-versions", headers=USER_A)).status_code == 403

    # Admin bootstrap + policy creation + listing
    assert (await client.get("/v1/admin/dashboard/bootstrap", headers=ADMIN)).json() == {"user_id": "admin-1", "is_admin": True}
    await client.put(
        "/v1/admin/app-versions",
        headers=ADMIN,
        json={"platform": "android", "min_supported_version": "1.1.0", "latest_version": "1.2.0", "store_url": "https://play.example/steer"},
    )
    policies = (await client.get("/v1/admin/dashboard/policies", headers=ADMIN)).json()
    assert len(policies) == 1 and policies[0]["platform"] == "android" and policies[0]["min_supported_version"] == "1.1.0"
    assert (await client.get("/v1/admin/app-versions", headers=ADMIN)).json() == policies

    # Searching users by @handle works
    by_handle = (await client.get("/v1/admin/users", params={"q": "@alpha_handle"}, headers=ADMIN)).json()
    assert len(by_handle) == 1 and by_handle[0]["id"] == "user-a" and by_handle[0]["handle"] == "alpha_handle"


@pytest.mark.asyncio
async def test_admin_responses_never_leak_private_data_or_keys(admin_env):
    """Hard privacy rule: admins never see API keys, provider keys, private keys, tokens, passwords, messages, memories, or documents."""
    from steer.admin.models import AdminAudit
    from steer.auth.models import ApiKey, Credential, ProviderKey, RefreshToken
    from steer.documents.models import DocumentRecord
    from steer.memory.models import MemoryItem
    from steer.people.models import Conversation, Message, NearbyDevice

    app, client = admin_env

    sentinels = [
        "SENTINEL_PASSWORD_HASH_991",
        "SENTINEL_API_KEY_HASH_992",
        "SENTINEL_PROVIDER_SECRET_993",
        "SENTINEL_REFRESH_TOKEN_994",
        "SENTINEL_MEMORY_PRIVATE_995",
        "SENTINEL_DOCUMENT_FILE_996",
        "SENTINEL_CHAT_MESSAGE_997",
        "SENTINEL_NEARBY_SIGNKEY_998",
        "SENTINEL_POISON_AUDIT_KEY_999",
    ]

    async with app.db.session_factory() as s:
        s.add_all(
            [
                Credential(user_id="user-a", password_hash="SENTINEL_PASSWORD_HASH_991"),
                ApiKey(user_id="user-a", name="Phone key", key_hash="SENTINEL_API_KEY_HASH_992", prefix="steer_k_"),
                ProviderKey(user_id="user-a", provider="openai", secret_ciphertext="SENTINEL_PROVIDER_SECRET_993", last4="9993"),
                RefreshToken(user_id="user-a", token_hash="SENTINEL_REFRESH_TOKEN_994", expires_at=utcnow() + timedelta(days=7)),
                MemoryItem(user_id="user-a", content="SENTINEL_MEMORY_PRIVATE_995", summary="Private note"),
                DocumentRecord(
                    user_id="user-a",
                    filename="SENTINEL_DOCUMENT_FILE_996.pdf",
                    storage_path="/tmp/private-doc",
                    sha256="a" * 64,
                ),
                Conversation(id="conv-priv-1", user_id="user-a", kind="direct", title="Private DM"),
                Message(user_id="user-a", conversation_id="conv-priv-1", seq=1, text="SENTINEL_CHAT_MESSAGE_997"),
                NearbyDevice(id="nd-priv-1", user_id="user-a", install_id="inst-priv-1", sign_key="SENTINEL_NEARBY_SIGNKEY_998", box_key="b" * 44),
                # Legacy/poisoned audit detail must be stripped by privacy.audit_detail on read
                AdminAudit(
                    admin_id="admin-1",
                    action="user.suspend",
                    target_type="user",
                    target_id="user-a",
                    detail={
                        "api_key": "SENTINEL_POISON_AUDIT_KEY_999",
                        "password": "SENTINEL_PASSWORD_HASH_991",
                        "messages": ["SENTINEL_CHAT_MESSAGE_997"],
                        "sessions": 2,
                    },
                ),
            ]
        )
        await s.commit()

    reg = await client.post(
        "/v1/devices/register",
        headers=USER_A,
        json={"install_id": "inst-priv-1", "platform": "android", "model": "Pixel", "app_version": "1.0.0"},
    )
    assert reg.status_code == 200
    device_id = reg.json()["device_id"]

    endpoints = [
        "/v1/admin/me",
        "/v1/admin/stats",
        "/v1/admin/users",
        "/v1/admin/users/user-a",
        "/v1/admin/devices",
        f"/v1/admin/devices/{device_id}",
        "/v1/admin/audit",
        "/v1/admin/settings",
        "/v1/admin/features",
        "/v1/admin/features?user_id=user-a",
        "/v1/admin/updates/releases",
        "/v1/admin/app-versions",
        "/v1/admin/dashboard/bootstrap",
        "/v1/admin/dashboard/policies",
    ]

    for url in endpoints:
        res = await client.get(url, headers=ADMIN)
        assert res.status_code == 200, (url, res.text)
        data = res.json()
        found_keys: set[str] = set()
        found_strings: list[str] = []
        _collect_keys_and_strings(data, found_keys, found_strings)
        leaked_keys = found_keys & FORBIDDEN_KEYS
        assert not leaked_keys, f"{url} exposed forbidden keys: {leaked_keys}"
        blob = "\n".join(found_strings)
        for sentinel in sentinels:
            assert sentinel not in blob, f"{url} leaked sentinel {sentinel}"

    # Verify poisoned audit entry retained only safe allowlisted counts
    audit_rows = (await client.get("/v1/admin/audit", headers=ADMIN)).json()
    poisoned = [row for row in audit_rows if row["action"] == "user.suspend" and row["target_id"] == "user-a"]
    assert poisoned and poisoned[0]["detail"] == {"sessions": 2}
