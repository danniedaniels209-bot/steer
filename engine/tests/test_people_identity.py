import pytest
from sqlalchemy import select

from steer.auth.models import User
from steer.people.models import Connection, PeopleProfile, Report


@pytest.fixture(autouse=True)
def auth_env(monkeypatch):
    monkeypatch.setenv("STEER_AUTH_MODE", "dev")
    monkeypatch.setenv("STEER_JWT_SECRET", "people-test-signing-key-at-least-thirty-two-bytes")


@pytest.fixture
async def people(app, client):
    async with app.db.session_factory() as session:
        for number in range(1, 5):
            session.add(User(id=f"u{number}", email=f"person{number}@example.com"))
        await session.commit()
    for index, handle in enumerate(["alice", "bobby", "carol", "danny"], 1):
        response = await client.put("/v1/people/me", json={"handle": handle, "display_name": handle.title()},
                                    headers={"X-User-Id": f"u{index}"})
        assert response.status_code == 200, response.text
    return app, client


def actor(number):
    return {"X-User-Id": f"u{number}"}


async def test_handle_normalization_unique_reserved_and_minimal_public_data(people):
    _, client = people
    changed = await client.put("/v1/people/me", json={"handle": "@ALICE"})
    assert changed.status_code == 200 and changed.json()["handle"] == "alice"
    assert (await client.put("/v1/people/me", headers=actor(2), json={"handle": "ALICE"})).status_code == 409
    for invalid in ["steer", "admin", "xy", "has space", "ßßß", "a" * 31]:
        response = await client.put("/v1/people/me", json={"handle": invalid})
        assert response.status_code == 422
    public = await client.get("/p/alice", headers={"Authorization": ""})
    assert public.status_code == 200 and public.headers["cache-control"] == "no-store"
    assert set(public.json()) == {"handle", "display_name", "bio", "avatar", "profile_url"}
    assert "connect_token" not in public.json() and "qr_payload" not in public.json()
    assert "example.com" not in public.text  # No private auth email in the public page data.
    bot = await client.get("/p/steer", headers={"Authorization": ""})
    assert bot.status_code == 200 and bot.json()["display_name"] == "STEER"


async def test_private_profile_requires_connection_or_explicit_link_and_link_can_rotate(people):
    _, client = people
    before = (await client.get("/v1/people/me", headers=actor(2))).json()
    old_token = before["connect_token"]
    search_hits = (await client.get("/v1/people/search?q=bobby")).json()
    assert search_hits and "connect_token" not in search_hits[0] and "qr_payload" not in search_hits[0]
    own = await client.put("/v1/people/me", headers=actor(2), json={"discoverability": "nobody", "bio": "Private profile"})
    token = own.json()["connect_token"]
    assert token != old_token  # Changing discoverability rotates the connect nonce.
    assert (await client.get("/p/bobby", params={"connect": old_token}, headers={"Authorization": ""})).status_code == 404
    assert (await client.get("/p/bobby", headers={"Authorization": ""})).status_code == 404
    assert (await client.get("/v1/people/search?q=bobby")).json() == []
    linked = await client.get("/p/bobby", params={"connect": token}, headers={"Authorization": ""})
    assert linked.status_code == 200 and "connect_token" not in linked.json()
    await client.post("/v1/people/me/rotate-connect-token", headers=actor(2))
    assert (await client.get("/p/bobby", params={"connect": token}, headers={"Authorization": ""})).status_code == 404


async def test_second_degree_discovery_and_literal_handle_search(people):
    app, client = people
    await client.put("/v1/people/me", headers=actor(3), json={"discoverability": "connections-of-connections"})
    async with app.db.session_factory() as session:
        session.add_all([
            Connection(user_id="u1", target_id="u2", low_id="u1", high_id="u2", status="accepted"),
            Connection(user_id="u2", target_id="u3", low_id="u2", high_id="u3", status="accepted"),
        ])
        await session.commit()
    assert [p["handle"] for p in (await client.get("/v1/people/search?q=carol")).json()] == ["carol"]
    assert (await client.get("/v1/people/search?q=carol", headers=actor(4))).json() == []
    assert (await client.get("/p/carol", headers={"Authorization": ""})).status_code == 404
    await client.put("/v1/people/me", json={"handle": "ali_ce"})
    await client.put("/v1/people/me", headers=actor(4), json={"handle": "alixce"})
    assert [p["handle"] for p in (await client.get("/v1/people/search?q=ali_")).json()] == ["ali_ce"]


async def test_connection_actions_are_directional_and_account_scoped(people):
    _, client = people
    requested = await client.post("/v1/people/connections", json={"handle": "bobby"})
    assert requested.status_code == 201
    key = requested.json()["id"]
    assert (await client.post(f"/v1/people/connections/{key}/accept")).status_code == 409
    assert (await client.post(f"/v1/people/connections/{key}/accept", headers=actor(3))).status_code == 404
    assert (await client.post(f"/v1/people/connections/{key}/accept", headers=actor(2))).json()["status"] == "accepted"
    assert len((await client.get("/v1/people/connections")).json()) == 1
    assert (await client.post(f"/v1/people/connections/{key}/remove")).json()["status"] == "removed"
    assert (await client.get("/v1/people/connections")).json() == []
    second = await client.post("/v1/people/connections", json={"handle": "bobby"})
    assert second.status_code == 201
    assert (await client.post(f"/v1/people/connections/{key}/decline", headers=actor(2))).json()["status"] == "declined"
    # Re-requesting immediately after a decline is blocked by the 7-day decline cooldown.
    assert (await client.post("/v1/people/connections", json={"handle": "bobby"})).status_code == 429
    # Cancelling a pending request to another user works cleanly.
    carol_req = await client.post("/v1/people/connections", json={"handle": "carol"})
    assert carol_req.status_code == 201
    carol_key = carol_req.json()["id"]
    assert (await client.post(f"/v1/people/connections/{carol_key}/cancel")).json()["status"] == "cancelled"
    # After the 7-day cooldown elapses, re-requesting bobby is allowed again.
    from datetime import timedelta
    from steer.db import utcnow
    app, _ = people
    async with app.db.session_factory() as session:
        row = await session.get(Connection, key)
        row.updated_at = utcnow() - timedelta(days=8)
        await session.commit()
    third = await client.post("/v1/people/connections", json={"handle": "bobby"})
    assert third.status_code == 201
    assert (await client.post(f"/v1/people/connections/{key}/cancel")).json()["status"] == "cancelled"


async def test_block_hides_authenticated_discovery_requests_and_existing_connections(people):
    _, client = people
    key = (await client.post("/v1/people/connections", json={"handle": "bobby"})).json()["id"]
    await client.post(f"/v1/people/connections/{key}/accept", headers=actor(2))
    assert (await client.post("/v1/people/blocks", json={"user_id": "u2"})).status_code == 204
    assert (await client.get("/v1/people/connections")).json() == []
    assert (await client.get("/v1/people/search?q=bobby")).json() == []
    assert (await client.get("/v1/people/search?q=alice", headers=actor(2))).json() == []
    assert (await client.get("/p/alice", headers=actor(2))).status_code == 404
    assert (await client.post("/v1/people/connections", json={"handle": "alice"}, headers=actor(2))).status_code == 404
    blocked = await client.get("/v1/people/blocks")
    assert blocked.json()[0]["handle"] == "bobby"
    await client.delete("/v1/people/blocks/u2")
    assert (await client.get("/v1/people/connections")).json() == []  # Unblocking does not reconnect.


async def test_private_unrelated_users_cannot_be_enumerated_through_reporting_or_blocking(people):
    app, client = people
    await client.put("/v1/people/me", headers=actor(2), json={"discoverability": "nobody"})
    for person in ["u2", "does-not-exist"]:
        assert (await client.post("/v1/people/blocks", json={"user_id": person})).status_code == 404
        assert (await client.post("/v1/people/reports", json={"user_id": person, "category": "spam", "reason": "Review"})).status_code == 404
    reported = await client.post("/v1/people/reports", json={"user_id": "u3", "category": "spam", "reason": "Please investigate"})
    assert reported.status_code == 201 and reported.json()["status"] == "received"
    async with app.db.session_factory() as session:
        row = await session.scalar(select(Report))
        assert row.user_id == "u1" and row.target_id == "u3"


async def test_connection_request_rate_limit(people):
    _, client = people
    for _ in range(10):
        response = await client.post("/v1/people/connections", json={"handle": "missing-person"})
        assert response.status_code in (404, 422)
    assert (await client.post("/v1/people/connections", json={"handle": "bobby"})).status_code == 429


async def test_can_block_and_report_nobody_sender_of_request_or_invite(people):
    _, client = people
    await client.put("/v1/people/me", headers=actor(2), json={"allow_message_requests": True})
    await client.put("/v1/people/me", headers=actor(1), json={"discoverability": "nobody"})
    dm = await client.post("/v1/people/conversations", headers=actor(1), json={"kind": "direct", "handle": "bobby"})
    assert dm.status_code == 201
    # Victim (u2) can report and block u1 even though u1 has discoverability="nobody" and DM is still requested.
    assert (await client.post("/v1/people/reports", headers=actor(2), json={"user_id": "u1", "category": "spam", "reason": "Unsolicited"})).status_code == 201
    assert (await client.post("/v1/people/blocks", headers=actor(2), json={"user_id": "u1"})).status_code == 204
    # Targeted group invite from a nobody user (u3 -> u4) also authorizes blocking/reporting before accepting.
    await client.put("/v1/people/me", headers=actor(4), json={"allow_message_requests": True})
    await client.put("/v1/people/me", headers=actor(3), json={"discoverability": "nobody"})
    grp = (await client.post("/v1/people/conversations", headers=actor(3), json={"kind": "group", "title": "Spam"})).json()["id"]
    inv = await client.post(f"/v1/people/conversations/{grp}/invites", headers=actor(3), json={"handle": "danny"})
    assert inv.status_code == 201
    assert (await client.post("/v1/people/blocks", headers=actor(4), json={"user_id": "u3"})).status_code == 204


async def test_handle_change_is_rate_limited_to_prevent_enumeration(people):
    _, client = people
    await client.put("/v1/people/me", headers=actor(2), json={"discoverability": "nobody"})
    for idx in range(5):
        r = await client.put("/v1/people/me", headers=actor(1), json={"handle": "bobby"})
        assert r.status_code == 409, f"attempt {idx} expected 409 got {r.status_code}"
    assert (await client.put("/v1/people/me", headers=actor(1), json={"handle": "bobby"})).status_code == 429
