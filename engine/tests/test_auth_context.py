import asyncio

import pytest
from fastapi import HTTPException

from steer.api.deps import current_user
from steer.auth.models import User
from steer.auth.service import create_api_key, issue_tokens
from steer.llm.context import current_user_id, set_current_user


@pytest.fixture(autouse=True)
def context_environment(monkeypatch):
    monkeypatch.setenv("STEER_AUTH_MODE", "dev")
    monkeypatch.setenv("STEER_JWT_SECRET", "auth-context-test-secret-at-least-thirty-two-bytes")
    set_current_user(None)
    yield
    set_current_user(None)


async def test_authenticated_jwt_and_device_select_byok_identity(app):
    async with app.db.session_factory() as session:
        user = User(id="context-user", email="context@example.com")
        session.add(user)
        await session.flush()
        pair = await issue_tokens(session, app.engines["auth"], user)
        _, device = await create_api_key(session, user.id, "context device", 1)
    for token in (pair["access_token"], device):
        set_current_user("previous-user")
        assert await current_user(app, "Bearer " + token, "spoofed-header") == "context-user"
        assert current_user_id() == "context-user"
    with pytest.raises(HTTPException):
        await current_user(app, "Bearer invalid-token", "spoofed-header")
    assert current_user_id() is None


async def test_parallel_authenticated_requests_keep_separate_contexts(app):
    async def request(user_id):
        resolved = await current_user(app, "Bearer test-token", user_id)
        await asyncio.sleep(0)
        assert resolved == user_id and current_user_id() == user_id
    await asyncio.gather(request("one"), request("two"))
    assert current_user_id() is None
