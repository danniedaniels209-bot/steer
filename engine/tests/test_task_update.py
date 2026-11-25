"""Tasks can be renamed and rescheduled (snoozed) after they are made, only by their owner."""

import pytest


@pytest.mark.asyncio
async def test_snooze_and_rename_a_task(client):
    t = (await client.post("/v1/tasks", json={"title": "Pay rent", "due_at": "2026-12-01T09:00:00+01:00"})).json()
    r = await client.patch(f"/v1/tasks/{t['id']}", json={"due_at": "2026-12-02T09:00:00+01:00", "title": "Pay the rent"})
    assert r.status_code == 200, r.text
    from datetime import datetime, timezone
    when = datetime.fromisoformat(r.json()["due_at"]).astimezone(timezone.utc)
    assert r.json()["title"] == "Pay the rent" and when == datetime(2026, 12, 2, 8, 0, tzinfo=timezone.utc)  # same moment
    # only the fields sent change
    r2 = await client.patch(f"/v1/tasks/{t['id']}", json={"priority": 1})
    assert r2.json()["title"] == "Pay the rent" and r2.json()["due_at"] is not None
    # clearing the time
    assert (await client.patch(f"/v1/tasks/{t['id']}", json={"due_at": None})).json()["due_at"] is None


@pytest.mark.asyncio
async def test_cannot_change_someone_elses_task(client):
    t = (await client.post("/v1/tasks", json={"title": "Mine"})).json()
    owner = client.headers["X-User-Id"]
    client.headers["X-User-Id"] = "someone-else"
    try:
        assert (await client.patch(f"/v1/tasks/{t['id']}", json={"title": "Hacked"})).status_code == 404
    finally:
        client.headers["X-User-Id"] = owner
    assert (await client.patch(f"/v1/tasks/{t['id']}", json={"title": "  "})).status_code in (400, 422)


@pytest.mark.asyncio
async def test_delete_hides_a_task_and_only_for_its_owner(client):
    t = (await client.post("/v1/tasks", json={"title": "Old idea"})).json()
    owner = client.headers["X-User-Id"]
    client.headers["X-User-Id"] = "someone-else"
    try:
        assert (await client.delete(f"/v1/tasks/{t['id']}")).status_code == 404
    finally:
        client.headers["X-User-Id"] = owner
    assert (await client.delete(f"/v1/tasks/{t['id']}")).json()["status"] == "cancelled"
    assert t["id"] not in [x["id"] for x in (await client.get("/v1/tasks")).json()]
