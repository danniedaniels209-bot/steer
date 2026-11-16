from datetime import timedelta
import asyncio

import jwt
import pytest
from sqlalchemy import select

from steer.auth.config import AuthSettings
from steer.auth.engine import AuthEngine, LoginLimiter
from steer.auth.models import ApiKey, Credential, RefreshToken, User
from steer.auth.service import token_hash
from steer.db import utcnow

PASSWORD = "a sufficiently long password"


@pytest.fixture(autouse=True)
def auth_environment(monkeypatch):
    monkeypatch.setenv("STEER_AUTH_MODE", "dev")
    monkeypatch.setenv("STEER_JWT_SECRET", "test-only-secret-with-at-least-32-bytes")


async def register(client, email="person@example.com"):
    result = await client.post("/v1/auth/register", json={"email": email, "password": PASSWORD, "timezone": "Africa/Lagos"})
    assert result.status_code == 201, result.text
    return result.json()


def bearer(token):
    return {"Authorization": "Bearer " + token, "X-User-Id": "untrusted-header"}


async def test_registration_hashes_password_and_tokens(app, client):
    data = await register(client, "  Person@Example.com ")
    assert data["user"]["email"] == "person@example.com"
    assert data["expires_in"] == 900 and data["token_type"] == "bearer"
    engine = app.engines["auth"]
    claims = jwt.decode(data["access_token"], engine.secret, algorithms=["HS256"], audience="steer-api", issuer="steer")
    assert claims["exp"] - claims["iat"] == 900
    async with app.db.session_factory() as session:
        credential = await session.scalar(select(Credential))
        refresh = await session.scalar(select(RefreshToken))
        assert credential.password_hash.startswith("$argon2id$") and credential.password_hash != PASSWORD
        assert engine.hasher.verify(credential.password_hash, PASSWORD)
        assert refresh.token_hash == token_hash(data["refresh_token"]) != data["refresh_token"]
        assert 29 <= (refresh.expires_at.replace(tzinfo=utcnow().tzinfo) - utcnow()).days <= 30


async def test_duplicate_and_invalid_registration(client):
    await register(client)
    duplicate = await client.post("/v1/auth/register", json={"email": "PERSON@example.com", "password": PASSWORD})
    assert duplicate.status_code == 409
    for body in [
        {"email": "not-an-email", "password": PASSWORD},
        {"email": "a@example.com", "password": "short"},
        {"email": "a@example.com", "password": PASSWORD, "timezone": "Mars/Olympus"},
    ]:
        assert (await client.post("/v1/auth/register", json=body)).status_code == 422


async def test_login_and_generic_failures(client):
    first = await register(client)
    response = await client.post("/v1/auth/login", json={"email": "PERSON@example.com", "password": PASSWORD})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["user"]["id"] == first["user"]["id"]
    wrong = await client.post("/v1/auth/login", json={"email": "person@example.com", "password": "wrong"})
    missing = await client.post("/v1/auth/login", json={"email": "missing@example.com", "password": "wrong"})
    assert wrong.status_code == missing.status_code == 401
    assert wrong.json() == missing.json()


async def test_login_rate_limit_cannot_be_bypassed_by_forwarded_header(client):
    for i in range(5):
        response = await client.post("/v1/auth/login", json={"email": "missing@example.com", "password": "wrong"}, headers={"X-Forwarded-For": f"192.0.2.{i}"})
        assert response.status_code == 401
    response = await client.post("/v1/auth/login", json={"email": "missing@example.com", "password": "wrong"})
    assert response.status_code == 429 and response.headers["retry-after"] == "60"
    other = await client.post("/v1/auth/login", json={"email": "other@example.com", "password": "wrong"})
    assert other.status_code == 401


def test_rate_limit_window_and_ip_isolation():
    now = [1.0]
    limiter = LoginLimiter(1, 60, clock=lambda: now[0])
    assert limiter.allow("a", "ip1")
    assert not limiter.allow("a", "ip1")
    assert limiter.allow("a", "ip2")
    now[0] = 61.0
    assert limiter.allow("a", "ip1")


async def test_jwt_identity_overrides_user_header_and_profile_updates(client):
    first = await register(client)
    second = await register(client, "other@example.com")
    headers = bearer(first["access_token"])
    headers["X-User-Id"] = second["user"]["id"]
    me = await client.get("/v1/auth/me", headers=headers)
    assert me.json()["id"] == first["user"]["id"]
    changed = await client.patch("/v1/auth/me", json={"timezone": "Europe/London", "locale": "en-GB"}, headers=headers)
    assert changed.status_code == 200 and changed.json()["timezone"] == "Europe/London"
    assert (await client.patch("/v1/auth/me", json={"timezone": "invalid"}, headers=headers)).status_code == 422
    assert (await client.patch("/v1/auth/me", json={"locale": None}, headers=headers)).status_code == 422


@pytest.mark.parametrize("mutation", ["expired", "wrong_signature", "wrong_audience", "wrong_issuer", "missing_exp", "refresh_type", "missing_subject", "unsigned"])
async def test_invalid_jwt_rejected(app, client, mutation):
    data = await register(client)
    engine = app.engines["auth"]
    payload = jwt.decode(data["access_token"], options={"verify_signature": False})
    secret = engine.secret
    algorithm = "HS256"
    if mutation == "expired":
        payload["exp"] = int((utcnow() - timedelta(minutes=1)).timestamp())
    elif mutation == "wrong_signature":
        secret = "wrong-secret-with-more-than-thirty-two-bytes"
    elif mutation == "wrong_audience":
        payload["aud"] = "other-service"
    elif mutation == "wrong_issuer":
        payload["iss"] = "other-issuer"
    elif mutation == "missing_exp":
        del payload["exp"]
    elif mutation == "refresh_type":
        payload["token_type"] = "refresh"
    elif mutation == "missing_subject":
        payload["sub"] = "nonexistent-user"
    elif mutation == "unsigned":
        secret, algorithm = "", "none"
    token = jwt.encode(payload, secret, algorithm=algorithm)
    assert (await client.get("/v1/auth/me", headers=bearer(token))).status_code == 401


async def test_dev_token_only_works_in_explicit_dev_mode(app, client):
    # Existing fixtures keep their token + user-id behavior.
    assert (await client.get("/v1/tasks")).status_code == 200
    assert (await client.get("/v1/tasks", headers={"Authorization": "Basic test-token"})).status_code == 401
    client.headers.pop("X-User-Id")
    assert (await client.get("/v1/tasks")).status_code == 400
    app.engines["auth"].settings.auth_mode = "prod"
    assert (await client.get("/v1/tasks", headers={"X-User-Id": "victim"})).status_code == 401
    data = await register(client)
    assert (await client.get("/v1/auth/me", headers=bearer(data["access_token"]))).status_code == 200


def test_production_requires_a_strong_secret():
    with pytest.raises(ValueError, match="required"):
        AuthEngine(AuthSettings(auth_mode="prod", jwt_secret=""))
    with pytest.raises(ValueError, match="32 bytes"):
        AuthEngine(AuthSettings(auth_mode="prod", jwt_secret="short"))


async def test_refresh_rotation_and_replay_revoke_family(client):
    data = await register(client)
    response = await client.post("/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    rotated = response.json()
    assert rotated["refresh_token"] != data["refresh_token"]
    assert (await client.get("/v1/auth/me", headers=bearer(rotated["access_token"]))).status_code == 200
    assert (await client.post("/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})).status_code == 401
    assert (await client.post("/v1/auth/refresh", json={"refresh_token": rotated["refresh_token"]})).status_code == 401


async def test_expired_refresh_and_logout(app, client):
    expired = await register(client)
    async with app.db.session_factory() as session:
        record = await session.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash(expired["refresh_token"])))
        record.expires_at = utcnow() - timedelta(seconds=1)
        await session.commit()
    assert (await client.post("/v1/auth/refresh", json={"refresh_token": expired["refresh_token"]})).status_code == 401
    active = await register(client, "active@example.com")
    assert (await client.post("/v1/auth/logout", json={"refresh_token": active["refresh_token"]})).status_code == 204
    assert (await client.post("/v1/auth/logout", json={"refresh_token": active["refresh_token"]})).status_code == 204
    assert (await client.post("/v1/auth/refresh", json={"refresh_token": active["refresh_token"]})).status_code == 401
    assert (await client.post("/v1/auth/refresh", json={"refresh_token": "random"})).status_code == 401


async def test_refresh_can_only_be_consumed_once_concurrently(client):
    data = await register(client)
    responses = await asyncio.gather(*[
        client.post("/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})
        for _ in range(2)
    ])
    assert sorted(response.status_code for response in responses) == [200, 401]


async def test_device_keys_are_hashed_revocable_and_user_scoped(app, client):
    first = await register(client)
    second = await register(client, "other@example.com")
    headers = bearer(first["access_token"])
    response = await client.post("/v1/auth/api-keys", json={"name": "My phone", "expires_in_days": 30}, headers=headers)
    assert response.status_code == 201
    key = response.json()
    async with app.db.session_factory() as session:
        stored = await session.get(ApiKey, key["id"])
        assert stored.key_hash == token_hash(key["api_key"]) != key["api_key"]
    listing = await client.get("/v1/auth/api-keys", headers=headers)
    assert key["api_key"] not in listing.text and "key_hash" not in listing.text
    assert (await client.get("/v1/auth/me", headers=bearer(key["api_key"]))).json()["id"] == first["user"]["id"]
    assert (await client.delete("/v1/auth/api-keys/" + key["id"], headers=bearer(second["access_token"]))).status_code == 404
    assert (await client.delete("/v1/auth/api-keys/" + key["id"], headers=headers)).status_code == 204
    assert (await client.get("/v1/auth/me", headers=bearer(key["api_key"]))).status_code == 401


async def test_expired_device_key_rejected(app, client):
    data = await register(client)
    key = (await client.post("/v1/auth/api-keys", json={"name": "expired"}, headers=bearer(data["access_token"])) ).json()
    async with app.db.session_factory() as session:
        stored = await session.get(ApiKey, key["id"])
        stored.expires_at = utcnow() - timedelta(seconds=1)
        await session.commit()
    assert (await client.get("/v1/auth/me", headers=bearer(key["api_key"]))).status_code == 401


async def test_missing_auth_engine_fails_closed_in_production(app, client, monkeypatch):
    app.engines.pop("auth")
    monkeypatch.setenv("STEER_AUTH_MODE", "prod")
    assert (await client.get("/v1/tasks")).status_code == 503
