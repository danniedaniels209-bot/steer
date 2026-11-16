import re
import asyncio
from datetime import timedelta

import jwt
import pytest
import pytest_asyncio
from cryptography.fernet import Fernet
from sqlalchemy import select

from steer.auth.models import AccountSecurity, AuthMailJob, OneTimeToken
from steer.auth.recovery import mail_scope
from steer.auth.service import token_hash
from steer.db import utcnow

PASSWORD = "my initial password with enough length"
NEW_PASSWORD = "my changed password with enough length"


@pytest.fixture(autouse=True)
def env(monkeypatch):
    monkeypatch.setenv("STEER_SECRET_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("STEER_AUTH_SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setenv("STEER_AUTH_SMTP_USERNAME", "operator@example.com")
    monkeypatch.setenv("STEER_AUTH_SMTP_PASSWORD", "operator-private-password")
    monkeypatch.setenv("STEER_AUTH_SMTP_FROM", "operator@example.com")
    monkeypatch.setenv("STEER_AUTH_RECOVERY_BASE_URL", "https://app.example.com")
    monkeypatch.setenv("STEER_JWT_SECRET", "test-jwt-secret-at-least-32-bytes-long")


@pytest_asyncio.fixture
async def recovery(app, monkeypatch):
    worker = app.engines["auth"].recovery
    await worker.stop()
    worker.sent = []
    async def smtp(settings, credentials, recipient, subject, body, message_id):
        worker.sent.append({"recipient": recipient, "subject": subject, "body": body})
        return message_id
    monkeypatch.setattr(worker.transport, "smtp", smtp)
    return worker


async def register(client, email="owner@example.com"):
    response = await client.post("/v1/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201, response.text
    return response.json()


async def issue(client, recovery, app, email="owner@example.com", purpose="password_reset"):
    path = "/v1/auth/password/forgot" if purpose == "password_reset" else "/v1/auth/email/request-verification"
    response = await client.post(path, json={"email": email})
    assert response.status_code == 202, response.text
    await recovery.run_once()  # Prepare the token/email durably, without network.
    async with app.db.session_factory() as s:
        job = await s.scalar(select(AuthMailJob).where(AuthMailJob.kind == purpose, AuthMailJob.status == "pending")
            .order_by(AuthMailJob.created_at.desc()))
        body = recovery.cipher.open(mail_scope(job), job.payload_ciphertext)["body"]
        token = re.search(r"#token=([A-Za-z0-9_-]+)", body)[1]
        assert token not in response.text
        record = await s.get(OneTimeToken, job.token_id)
        assert record.token_hash == token_hash(token) and token not in job.payload_ciphertext
    return token


def reset_body(token):
    return {"token": token, "password": NEW_PASSWORD, "confirm_password": NEW_PASSWORD}


async def test_uniform_queued_requests_no_account_lookup_or_token_response(recovery, app, client):
    await register(client)
    known = await client.post("/v1/auth/password/forgot", json={"email": "owner@example.com"}, headers={"Host": "attacker.example.com"})
    absent = await client.post("/v1/auth/password/forgot", json={"email": "absent@example.com"})
    assert known.status_code == absent.status_code == 202 and known.json() == absent.json()
    assert known.headers["cache-control"] == absent.headers["cache-control"] == "no-store"
    async with app.db.session_factory() as s:
        assert not (await s.scalars(select(OneTimeToken))).all()
        jobs = (await s.scalars(select(AuthMailJob))).all()
        assert len(jobs) == 2 and all(j.user_id == "" and "@example.com" not in j.payload_ciphertext for j in jobs)
    await recovery.run_once()
    await recovery.run_once()
    assert len(recovery.sent) == 1 and recovery.sent[0]["recipient"] == "owner@example.com"
    assert "https://app.example.com/reset-password#token=" in recovery.sent[0]["body"]
    assert "attacker.example.com" not in recovery.sent[0]["body"]
    assert "expires in 15 minutes" in recovery.sent[0]["body"]
    async with app.db.session_factory() as s:
        assert all(not j.payload_ciphertext for j in (await s.scalars(select(AuthMailJob))).all())


async def test_invalid_token_never_hashes_a_password(recovery, client, monkeypatch):
    def forbidden(self, password):
        raise AssertionError("invalid token must be rejected before Argon2")
    monkeypatch.setattr(type(recovery.auth.hasher), "hash", forbidden)
    response = await client.post("/v1/auth/password/reset", json=reset_body("x" * 43))
    assert response.status_code == 400


async def test_queue_evicts_only_old_request_intents_and_preserves_other_purpose(recovery, app, monkeypatch):
    import steer.auth.recovery as module
    monkeypatch.setattr(module, "QUEUE_LIMIT", 4)
    monkeypatch.setattr(module, "PURPOSE_QUEUE_LIMIT", 2)
    async with app.db.session_factory() as s:
        for email, purpose, ip in (("a@example.com", "password_reset", "ip1"),
                ("b@example.com", "password_reset", "ip2"), ("c@example.com", "verify_email", "ip3")):
            await recovery.request(s, email, purpose, ip)
        rows = (await s.scalars(select(AuthMailJob).order_by(AuthMailJob.created_at, AuthMailJob.id))).all()
        first_id = rows[0].id
        verify_id = rows[2].id
        await recovery.request(s, "d@example.com", "password_reset", "ip4")
        await s.refresh(rows[0])
        assert rows[0].status == "cancelled" and rows[0].payload_ciphertext == "" and rows[0].id == first_id
        await s.refresh(rows[2])
        assert rows[2].id == verify_id and rows[2].status == "pending"
        active = (await s.scalars(select(AuthMailJob).where(AuthMailJob.status == "pending"))).all()
        assert len(active) == 3


async def test_persisted_requester_cap_survives_limiter_restart(recovery, app, monkeypatch):
    import steer.auth.recovery as module
    from fastapi import HTTPException
    from steer.people.engine import RateLimiter
    monkeypatch.setattr(module, "REQUESTER_QUEUE_LIMIT", 2)
    async with app.db.session_factory() as s:
        await recovery.request(s, "a@example.com", "password_reset", "ip1")
        await recovery.request(s, "b@example.com", "password_reset", "ip1")
        recovery.limiter = RateLimiter()
        with pytest.raises(HTTPException) as err:
            await recovery.request(s, "c@example.com", "password_reset", "ip1")
        assert err.value.status_code == 429
        assert (await recovery.request(s, "c@example.com", "verify_email", "ip1"))["accepted"]


async def test_reset_revokes_access_refresh_device_keys_and_legacy_tokens(recovery, app, client):
    user = await register(client)
    auth = {"Authorization": "Bearer " + user["access_token"]}
    key = (await client.post("/v1/auth/api-keys", json={"name": "Phone"}, headers=auth)).json()["api_key"]
    engine = app.engines["auth"]
    legacy_claims = jwt.decode(user["access_token"], engine.secret, algorithms=["HS256"], audience="steer-api", issuer="steer")
    legacy_claims.pop("sid")
    legacy = jwt.encode(legacy_claims, engine.secret, algorithm="HS256")
    token = await issue(client, recovery, app)
    assert (await client.post("/v1/auth/password/reset", json=reset_body(token))).json() == {"ok": True}
    for access in (user["access_token"], key, legacy):
        assert (await client.get("/v1/auth/me", headers={"Authorization": "Bearer " + access})).status_code == 401
    assert (await client.post("/v1/auth/refresh", json={"refresh_token": user["refresh_token"]})).status_code == 401
    assert (await client.post("/v1/auth/login", json={"email": "owner@example.com", "password": PASSWORD})).status_code == 401
    assert (await client.post("/v1/auth/login", json={"email": "owner@example.com", "password": NEW_PASSWORD})).status_code == 200
    assert (await client.post("/v1/auth/password/reset", json=reset_body(token))).status_code == 400
    await recovery.run_once()
    assert any("was changed" in mail["subject"] for mail in recovery.sent)
    assert all(NEW_PASSWORD not in mail["body"] for mail in recovery.sent)


async def test_verification_bound_to_user_and_purpose_expiry_and_resend(recovery, app, client):
    user = await register(client)
    auth = {"Authorization": "Bearer " + user["access_token"]}
    assert (await client.get("/v1/auth/email/status", headers=auth)).json()["verified"] is False
    first = await issue(client, recovery, app, purpose="verify_email")
    assert (await client.post("/v1/auth/password/reset", json=reset_body(first))).status_code == 400
    second = await issue(client, recovery, app, purpose="verify_email")
    assert (await client.post("/v1/auth/email/verify", json={"token": first})).status_code == 400
    assert (await client.post("/v1/auth/email/verify", json={"token": second})).status_code == 200
    assert (await client.get("/v1/auth/email/status", headers=auth)).json()["verified"] is True
    assert (await client.post("/v1/auth/email/verify", json={"token": second})).status_code == 400
    third = await issue(client, recovery, app)
    async with app.db.session_factory() as s:
        record = await s.scalar(select(OneTimeToken).where(OneTimeToken.token_hash == token_hash(third)))
        record.expires_at = utcnow() - timedelta(seconds=1)
        await s.commit()
    assert (await client.post("/v1/auth/password/reset", json=reset_body(third))).status_code == 400


async def test_private_validation_missing_operator_config_and_rate(recovery, app, client):
    token, password = "x" * 200, "s" * 1100
    response = await client.post("/v1/auth/password/reset", json={"token": token, "password": password, "confirm_password": password})
    assert response.status_code == 422 and token not in response.text and password not in response.text
    bad_login = await client.post("/v1/auth/login", json={"email": "invalid", "password": "private-password-marker"})
    assert bad_login.status_code == 422 and "private-password-marker" not in bad_login.text
    recovery.auth.settings.auth_recovery_base_url = ""
    for email in ("unknown@example.com", "known@example.com"):
        assert (await client.post("/v1/auth/password/forgot", json={"email": email})).status_code == 503
    recovery.auth.settings.auth_recovery_base_url = "https://app.example.com"
    for _ in range(3):
        assert (await client.post("/v1/auth/password/forgot", json={"email": "unknown@example.com"})).status_code == 202
    assert (await client.post("/v1/auth/password/forgot", json={"email": "unknown@example.com"})).status_code == 429
    assert not recovery.sent


async def test_suspended_user_cannot_consume_or_receive_queued_mail(recovery, app, client):
    from steer.admin.models import AccountStatus
    user = await register(client)
    token = await issue(client, recovery, app)
    async with app.db.session_factory() as s:
        s.add(AccountStatus(user_id=user["user"]["id"], suspended_at=utcnow(), reason="test", by_admin="owner"))
        await s.commit()
    assert (await client.post("/v1/auth/password/reset", json=reset_body(token))).status_code == 403
    await recovery.run_once()
    assert not recovery.sent


async def test_two_simultaneous_reset_submissions_consume_once(recovery, app, client):
    await register(client)
    token = await issue(client, recovery, app)
    responses = await asyncio.gather(*(client.post("/v1/auth/password/reset", json=reset_body(token)) for _ in range(2)))
    assert sorted(response.status_code for response in responses) == [200, 400]


async def test_recovery_restart_does_not_retry_uncertain_send(recovery, app, client):
    await register(client)
    await issue(client, recovery, app)
    async with app.db.session_factory() as s:
        job = await s.scalar(select(AuthMailJob).where(AuthMailJob.status == "pending"))
        job.status = "sending"
        await s.commit()
    await recovery.start()
    await recovery.stop()
    await recovery.run_once()
    async with app.db.session_factory() as s:
        job = await s.scalar(select(AuthMailJob))
        assert job.status == "unknown" and job.error_code == "interrupted_send" and job.payload_ciphertext == ""
    assert not recovery.sent
