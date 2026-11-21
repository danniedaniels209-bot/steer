"""Platform admin: users and devices, suspension, signing phones out, audit, version policy and signed app updates."""

import base64
import json
import uuid

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from steer.admin.service import b64url_sha256

ADMIN = {"X-User-Id": "admin-1"}
BOB = {"X-User-Id": "bob-1"}


@pytest.fixture
async def setup(app, client, tmp_path):
    from steer.auth.models import User

    app.settings.admin_user_ids = "admin-1"
    app.settings.admin_allow_dev_token = True  # tests use the dev token; production never allows it
    app.settings.updates_dir = str(tmp_path / "updates")
    async with app.db.session_factory() as s:
        s.add_all([User(id="admin-1", email="owner@example.com", display_name="Owner"),
                   User(id="bob-1", email="bob@example.com", display_name="Bob")])
        await s.commit()
    return app, client


def keypair():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    return key, pub


def sign(key, body: str) -> str:
    return base64.b64encode(key.sign(body.encode(), padding.PKCS1v15(), hashes.SHA256())).decode()


@pytest.mark.asyncio
async def test_only_admins_get_in(setup):
    app, client = setup
    assert (await client.get("/v1/admin/me", headers=BOB)).status_code == 403
    for path in ("/v1/admin/stats", "/v1/admin/users", "/v1/admin/devices", "/v1/admin/audit", "/v1/admin/updates/releases"):
        assert (await client.get(path, headers=BOB)).status_code == 403, path
    assert (await client.post("/v1/admin/users/admin-1/suspend", headers=BOB, json={})).status_code == 403
    assert (await client.get("/v1/admin/me", headers=ADMIN)).json()["is_admin"] is True


@pytest.mark.asyncio
async def test_devices_users_stats_and_my_devices(setup):
    app, client = setup
    r = await client.post("/v1/devices/register", headers=BOB, json={"install_id": "inst-bob-phone-1", "platform": "android",
                                                                     "os_version": "14", "model": "Tecno Spark", "app_version": "1.0.0"})
    assert r.status_code == 200 and r.json()["version"] == {"status": "ok"}
    assert r.json()["activated"] is True and r.json()["install_id"] == "inst-bob-phone-1" and r.json()["activated_at"]
    device_id = r.json()["device_id"]
    again = await client.post("/v1/devices/register", headers=BOB, json={"install_id": "inst-bob-phone-1", "platform": "android", "app_version": "1.0.1"})
    assert again.json()["device_id"] == device_id  # same install = same device ID
    assert (await client.post("/v1/devices/register", headers=BOB, json={"install_id": "x", "platform": "android"})).status_code == 422

    users = (await client.get("/v1/admin/users", headers=ADMIN)).json()
    bob = next(u for u in users if u["id"] == "bob-1")
    assert bob["device_count"] == 1 and bob["status"] == "active" and bob["last_active"]
    detail = (await client.get("/v1/admin/users/bob-1", headers=ADMIN)).json()
    assert detail["devices"][0]["model"] == "Tecno Spark" and detail["devices"][0]["app_version"] == "1.0.1"
    stats = (await client.get("/v1/admin/stats", headers=ADMIN)).json()
    assert stats["users"] == 2 and stats["devices"] == 1 and stats["online_now"] == 1
    assert [d["id"] for d in (await client.get("/v1/devices", headers=BOB)).json()] == [device_id]
    assert (await client.get("/v1/devices", headers=ADMIN)).json() == []  # only your own


@pytest.mark.asyncio
async def test_suspend_blocks_everything_and_is_audited(setup):
    app, client = setup
    assert (await client.get("/v1/tasks", headers=BOB)).status_code == 200
    r = await client.post("/v1/admin/users/bob-1/suspend", headers=ADMIN, json={"reason": "spam"})
    assert r.status_code == 200 and r.json()["suspended"] is True
    blocked = await client.get("/v1/tasks", headers=BOB)
    assert blocked.status_code == 403 and "suspended" in blocked.json()["detail"]
    assert (await client.post("/v1/admin/users/admin-1/suspend", headers=ADMIN, json={})).status_code == 422  # not yourself
    await client.post("/v1/admin/users/bob-1/unsuspend", headers=ADMIN)
    assert (await client.get("/v1/tasks", headers=BOB)).status_code == 200
    actions = [a["action"] for a in (await client.get("/v1/admin/audit", headers=ADMIN)).json() if a["action"] != "admin.view"]
    assert actions[:2] == ["user.unsuspend", "user.suspend"]


@pytest.mark.asyncio
async def test_signing_a_phone_out_kills_its_tokens_at_once(setup):
    app, client = setup
    reg = await client.post("/v1/auth/register", headers={"Authorization": ""}, json={"email": "kemi@example.com", "password": "a-long-password-123"})
    assert reg.status_code in (200, 201), reg.text
    login = (await client.post("/v1/auth/login", headers={"Authorization": ""}, json={"email": "kemi@example.com", "password": "a-long-password-123"})).json()
    phone = {"Authorization": f"Bearer {login['access_token']}", "X-User-Id": ""}
    dev = await client.post("/v1/devices/register", headers=phone, json={"install_id": "inst-kemi-1", "platform": "ios", "app_version": "1.0.0"})
    assert dev.status_code == 200, dev.text
    assert (await client.get("/v1/tasks", headers=phone)).status_code == 200

    out = await client.post(f"/v1/admin/devices/{dev.json()['device_id']}/sign-out", headers=ADMIN)
    assert out.json()["sessions_revoked"] >= 1
    assert (await client.get("/v1/tasks", headers=phone)).status_code == 401  # access token dead immediately
    assert (await client.post("/v1/auth/refresh", headers={"Authorization": ""}, json={"refresh_token": login["refresh_token"]})).status_code == 401

    # Suspended users can't sign back in.
    from sqlalchemy import select

    from steer.auth.models import User

    async with app.db.session_factory() as s:
        kemi = await s.scalar(select(User).where(User.email == "kemi@example.com"))
    await client.post(f"/v1/admin/users/{kemi.id}/suspend", headers=ADMIN, json={"reason": "test"})
    again = await client.post("/v1/auth/login", headers={"Authorization": ""}, json={"email": "kemi@example.com", "password": "a-long-password-123"})
    assert again.status_code == 403


@pytest.mark.asyncio
async def test_version_policy(setup):
    app, client = setup
    r = await client.put("/v1/admin/app-versions", headers=ADMIN, json={"platform": "android", "min_supported_version": "1.2.0",
                                                                         "latest_version": "1.4.0", "store_url": "https://play.example/steer"})
    assert r.status_code == 200
    check = lambda v: client.get("/v1/app/version-check", params={"platform": "android", "version": v}, headers={"Authorization": ""})  # noqa: E731
    assert (await check("1.1.9")).json()["status"] == "update_required"
    assert (await check("1.3.0")).json()["status"] == "update_available"
    assert (await check("1.4.0")).json()["status"] == "ok"
    assert (await client.put("/v1/admin/app-versions", headers=ADMIN, json={"platform": "android", "store_url": "http://x"})).status_code == 422
    await client.post("/v1/devices/register", headers=BOB, json={"install_id": "inst-old-phone", "platform": "android", "app_version": "1.0.0"})
    outdated = (await client.get("/v1/admin/devices", params={"outdated": True}, headers=ADMIN)).json()
    assert [d["install_id"] for d in outdated] == ["inst-old-phone"]


async def _publish(client, app, key, *, rollout=100, tamper=False):
    asset = b"console.log('steer bundle v2')"
    up = await client.post("/v1/admin/updates/assets", headers=ADMIN, files={"file": ("index.hbc", asset, "application/javascript")})
    assert up.status_code == 201, up.text
    h = up.json()["hash"]
    assert h == b64url_sha256(asset)
    manifest = {"id": str(uuid.uuid4()), "createdAt": "2026-11-16T10:00:00Z", "runtimeVersion": "1.0.0",
                "launchAsset": {"hash": h, "key": "abc", "contentType": "application/javascript", "url": up.json()["url"]},
                "assets": [], "metadata": {}, "extra": {}}
    body = json.dumps(manifest, separators=(",", ":"))
    sig = sign(key, body)
    if tamper:
        body = body.replace("1.0.0", "1.0.0 ")
    return await client.post("/v1/admin/updates/releases", headers=ADMIN, json={
        "platform": "android", "runtime_version": "1.0.0", "body": body, "signature": sig, "rollout_percent": rollout}), manifest, asset


@pytest.mark.asyncio
async def test_signed_updates_end_to_end(setup):
    app, client = setup
    key, pub = keypair()
    r, _, _ = await _publish(client, app, key)
    assert r.status_code == 503  # no public key configured -> updates off (fail closed)

    app.settings.updates_public_key = pub
    other_key, _ = keypair()
    assert (await _publish(client, app, other_key))[0].status_code == 403  # signed by someone else
    assert (await _publish(client, app, key, tamper=True))[0].status_code == 403  # changed after signing
    r, manifest, asset = await _publish(client, app, key)
    assert r.status_code == 201, r.text

    phone = {"Authorization": "", "expo-protocol-version": "1", "expo-platform": "android", "expo-runtime-version": "1.0.0",
             "accept": "multipart/mixed", "expo-expect-signature": 'sig, keyid="main", alg="rsa-v1_5-sha256"'}
    m = await client.get("/v1/updates/manifest", headers=phone)
    assert m.status_code == 200 and m.headers["expo-protocol-version"] == "1" and m.headers["content-type"].startswith("multipart/mixed")
    text = m.text
    assert 'name="manifest"' in text and 'expo-signature: sig="' in text and manifest["id"] in text
    served_body = text.split("\r\n\r\n", 1)[1].split("\r\n--", 1)[0]
    from steer.admin.service import load_public_key, verify_signature

    sig = text.split('expo-signature: sig="', 1)[1].split('"', 1)[0]
    assert verify_signature(load_public_key(app.settings), served_body, sig)  # exactly what the admin signed

    a = await client.get(manifest["launchAsset"]["url"].split("http://localhost:8000", 1)[-1], headers={"Authorization": ""})
    assert a.status_code == 200 and a.content == asset
    assert a.headers["content-security-policy"] == "default-src 'none'; sandbox"  # load-bearing for SVG assets
    assert a.headers["x-content-type-options"] == "nosniff"

    up_to_date = await client.get("/v1/updates/manifest", headers={**phone, "expo-current-update-id": manifest["id"]})
    assert up_to_date.status_code == 204 and up_to_date.headers["expo-protocol-version"] == "1"
    other_runtime = await client.get("/v1/updates/manifest", headers={**phone, "expo-runtime-version": "2.0.0"})
    assert other_runtime.status_code == 204

    # Pause it: phones stop getting it.
    await client.patch(f"/v1/admin/updates/releases/{manifest['id']}", headers=ADMIN, json={"status": "paused"})
    assert (await client.get("/v1/updates/manifest", headers=phone)).status_code == 204
    actions = {x["action"] for x in (await client.get("/v1/admin/audit", headers=ADMIN)).json()}
    assert {"update.publish", "update.change"} <= actions


@pytest.mark.asyncio
async def test_staged_rollout_and_rollback_directive(setup):
    app, client = setup
    key, pub = keypair()
    app.settings.updates_public_key = pub
    r, manifest, _ = await _publish(client, app, key, rollout=30)
    assert r.status_code == 201
    phone = {"Authorization": "", "expo-protocol-version": "1", "expo-platform": "android", "expo-runtime-version": "1.0.0", "accept": "multipart/mixed"}
    got = 0
    for i in range(200):
        res = await client.get("/v1/updates/manifest", headers={**phone, "expo-extra-params": f'install_id="phone-{i}"'})
        got += res.status_code == 200
    assert 30 <= got <= 90  # about 30% of 200 phones
    assert (await client.get("/v1/updates/manifest", headers=phone)).status_code == 204  # no install id: only full rollouts

    body = json.dumps({"type": "rollBackToEmbedded", "parameters": {"commitTime": "2026-11-16T12:00:00Z"}}, separators=(",", ":"))
    rb = await client.post("/v1/admin/updates/releases", headers=ADMIN, json={"platform": "android", "runtime_version": "1.0.0", "kind": "rollback",
                                                                               "body": body, "signature": sign(key, body)})
    assert rb.status_code == 201, rb.text
    res = await client.get("/v1/updates/manifest", headers=phone)
    assert res.status_code == 200 and 'name="directive"' in res.text and "rollBackToEmbedded" in res.text


@pytest.mark.asyncio
async def test_zero_rollout_stages_then_phone_admin_can_roll_out_and_revert(setup):
    app, client = setup
    key, pub = keypair()
    app.settings.updates_public_key = pub
    update, manifest, _ = await _publish(client, app, key, rollout=0)
    assert update.status_code == 201 and update.json()["status"] == "paused"
    assert update.json()["rollout_percent"] == 0
    phone = {"Authorization": "", "expo-protocol-version": "1", "expo-platform": "android",
             "expo-runtime-version": "1.0.0", "accept": "multipart/mixed"}
    assert (await client.get("/v1/updates/manifest", headers=phone)).status_code == 204

    rolled = await client.patch(f"/v1/admin/updates/releases/{manifest['id']}", headers=ADMIN,
                                json={"status": "active", "rollout_percent": 100})
    assert rolled.status_code == 200 and rolled.json()["status"] == "active"
    assert manifest["id"] in (await client.get("/v1/updates/manifest", headers=phone)).text

    rb_body = json.dumps({"type": "rollBackToEmbedded", "parameters": {"commitTime": "2026-11-16T12:00:00Z"}}, separators=(",", ":"))
    rollback = await client.post("/v1/admin/updates/releases", headers=ADMIN, json={
        "platform": "android", "runtime_version": "1.0.0", "kind": "rollback", "body": rb_body,
        "signature": sign(key, rb_body), "rollout_percent": 0})
    assert rollback.status_code == 201 and rollback.json()["status"] == "paused"
    rb_id = rollback.json()["id"]
    activated = await client.patch(f"/v1/admin/updates/releases/{rb_id}", headers=ADMIN,
                                   json={"status": "active", "rollout_percent": 100})
    assert activated.status_code == 200
    response = await client.get("/v1/updates/manifest", headers=phone)
    assert response.status_code == 200 and 'name="directive"' in response.text
    releases = (await client.get("/v1/admin/updates/releases", headers=ADMIN)).json()
    assert next(row for row in releases if row["id"] == manifest["id"])["status"] == "paused"
    assert (await client.get("/v1/updates/manifest", headers={**phone, "expo-runtime-version": "2.0.0"})).status_code == 204

    newer, newer_manifest, _ = await _publish(client, app, key)
    assert newer.status_code == 201
    releases = (await client.get("/v1/admin/updates/releases", headers=ADMIN)).json()
    assert next(row for row in releases if row["id"] == rb_id)["status"] == "paused"
    resumed = await client.patch(f"/v1/admin/updates/releases/{manifest['id']}", headers=ADMIN,
                                 json={"status": "active"})
    assert resumed.status_code == 200
    releases = (await client.get("/v1/admin/updates/releases", headers=ADMIN)).json()
    assert next(row for row in releases if row["id"] == newer_manifest["id"])["status"] == "paused"
    assert manifest["id"] in (await client.get("/v1/updates/manifest", headers=phone)).text


@pytest.mark.asyncio
async def test_drive_link_policy_locks_below_announced_version(setup):
    app, client = setup
    url = "https://drive.google.com/file/d/example-id/view?usp=sharing"
    policy = await client.put("/v1/admin/app-versions", headers=ADMIN, json={
        "platform": "android", "min_supported_version": "1.2.0", "latest_version": "1.2.0",
        "store_url": url, "message": "New version released"})
    assert policy.status_code == 200
    assert policy.json()["min_supported_version"] == policy.json()["latest_version"] == "1.2.0"
    for version, expected in (("1.0.0", "update_required"), ("1.2.0", "ok"), ("1.3.0", "ok")):
        check = await client.get("/v1/app/version-check", params={"platform": "android", "version": version},
                                 headers={"Authorization": ""})
        assert check.json()["status"] == expected
        assert check.json()["store_url"] == url
    bad = await client.put("/v1/admin/app-versions", headers=ADMIN, json={
        "platform": "android", "min_supported_version": "1.3.0", "latest_version": "1.3.0",
        "store_url": "http://drive.google.com/file/d/example-id/view"})
    assert bad.status_code == 422
    assert (await client.post("/v1/admin/apks", headers=ADMIN,
                              files={"file": ("x.apk", b"PK\x03\x04", "application/octet-stream")})).status_code == 404


@pytest.mark.asyncio
async def test_dev_token_can_never_be_admin_by_default(setup):
    app, client = setup
    app.settings.admin_allow_dev_token = False
    r = await client.get("/v1/admin/stats", headers=ADMIN)  # shared dev token + X-User-Id of the admin
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_admin_reads_are_audited(setup):
    app, client = setup
    await client.get("/v1/admin/users", headers=ADMIN)
    log = (await client.get("/v1/admin/audit", headers=ADMIN)).json()
    assert any(a["action"] == "admin.view" and a["target_id"] == "/v1/admin/users" for a in log)


@pytest.mark.asyncio
async def test_device_sign_out_ends_every_session_on_that_phone(setup):
    app, client = setup
    await client.post("/v1/auth/register", headers={"Authorization": ""}, json={"email": "tunde@example.com", "password": "a-long-password-123"})
    creds = {"email": "tunde@example.com", "password": "a-long-password-123"}
    first = (await client.post("/v1/auth/login", headers={"Authorization": ""}, json=creds)).json()
    second = (await client.post("/v1/auth/login", headers={"Authorization": ""}, json=creds)).json()
    dev_id = None
    for tok in (first, second):  # two sign-ins on the same install (e.g. signed out and back in)
        h = {"Authorization": f"Bearer {tok['access_token']}", "X-User-Id": ""}
        r = await client.post("/v1/devices/register", headers=h, json={"install_id": "inst-tunde-1", "platform": "android"})
        dev_id = r.json()["device_id"]
    out = await client.post(f"/v1/admin/devices/{dev_id}/sign-out", headers=ADMIN)
    assert out.json()["sessions_revoked"] == 2
    for tok in (first, second):
        assert (await client.get("/v1/tasks", headers={"Authorization": f"Bearer {tok['access_token']}", "X-User-Id": ""})).status_code == 401


@pytest.mark.asyncio
async def test_sign_out_all_revokes_nearby_device_keys(setup):
    from sqlalchemy import select

    from steer.people.models import NearbyDevice

    app, client = setup
    async with app.db.session_factory() as s:
        s.add(NearbyDevice(id="nd-1", user_id="bob-1", sign_key="a" * 44, box_key="b" * 44))
        await s.commit()
    out = (await client.post("/v1/admin/users/bob-1/sign-out-all", headers=ADMIN)).json()
    assert out["nearby_devices"] == 1
    async with app.db.session_factory() as s:
        assert (await s.scalar(select(NearbyDevice).where(NearbyDevice.id == "nd-1"))).revoked_at is not None


@pytest.mark.asyncio
async def test_offline_lease_follows_the_owner_setting(setup):
    from datetime import datetime

    app, client = setup
    r = (await client.post("/v1/devices/register", headers=BOB, json={"install_id": "inst-lease-1", "platform": "android"})).json()
    assert r["max_offline_days"] == 7
    days = (datetime.fromisoformat(r["lease_until"]) - datetime.fromisoformat(r["server_time"])).days
    assert days == 7
    assert (await client.put("/v1/admin/settings", headers=BOB, json={"max_offline_days": 3})).status_code == 403
    assert (await client.put("/v1/admin/settings", headers=ADMIN, json={"max_offline_days": 0})).status_code == 422
    assert (await client.put("/v1/admin/settings", headers=ADMIN, json={"max_offline_days": 3})).json() == {"max_offline_days": 3}
    r2 = (await client.post("/v1/devices/register", headers=BOB, json={"install_id": "inst-lease-1", "platform": "android"})).json()
    assert r2["max_offline_days"] == 3
