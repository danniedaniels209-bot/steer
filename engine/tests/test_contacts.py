"""Tests for Engine 13: steer.contacts."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from steer.contacts import service as contacts_service
from steer.memory.models import MemoryItem
from steer.watchers.models import WatchRule
from tests.conftest import USER, reply, tool_call


async def test_vcard_csv_import_memory_links_and_watchers(app):
    await app.engines["scheduler"].stop()
    now = datetime.now(timezone.utc)
    vcf = (
        "BEGIN:VCARD\r\n"
        "VERSION:3.0\r\n"
        "FN:Dr. Maya Lin\r\n"
        "EMAIL;TYPE=WORK:maya@clinic.org\r\n"
        "TEL:+1-555-0101\r\n"
        "BDAY:1985-12-15\r\n"
        "ROLE:advisor\r\n"
        "NOTE:Prefers afternoon calls\r\n"
        " and clear agendas.\r\n"
        "END:VCARD\r\n"
    )
    csv_text = (
        "name,email,phone,roles,birthday,cadence_weeks,last_contact,notes\n"
        f"Sam Patel,sam@startup.io,+1-555-0202,\"founder,mentor\",--03-20,3,{(now - timedelta(days=30)).isoformat()},Met at demo day\n"
    )

    async with app.db.session_factory() as s:
        v_rows = await contacts_service.import_contacts_vcard(s, USER, vcf, gateway=app.gateway)
        c_rows = await contacts_service.import_contacts_csv(s, USER, csv_text, gateway=app.gateway)
        assert len(v_rows) == 1
        assert len(c_rows) == 1

        maya = v_rows[0]
        assert maya.name == "Dr. Maya Lin"
        assert maya.primary_email == "maya@clinic.org"
        assert maya.birthday == "1985-12-15"
        assert "advisor" in maya.roles()
        assert "afternoon calls" in (maya.notes or "")
        assert len(maya.memory_ids()) == 1
        assert maya.birthday_watch_id is not None

        sam = c_rows[0]
        assert sam.cadence_weeks == 3
        assert sam.birthday_watch_id is not None
        assert sam.checkin_watch_id is not None

        # WatchRules exist in DB for birthdays & cadence
        watches = list((await s.scalars(select(WatchRule).where(WatchRule.user_id == USER))).all())
        watch_titles = [w.title for w in watches]
        assert any("Birthday: Dr. Maya Lin" in t for t in watch_titles)
        assert any("Reconnect with Sam Patel" in t for t in watch_titles)

        # Memory item linked
        mem = await s.get(MemoryItem, maya.memory_ids()[0])
        assert mem is not None and mem.category == "person"

        # Haven't spoken in N weeks check flags Sam Patel (30 days > 3 weeks)
        stale = await contacts_service.find_stale_contacts(s, USER, now=now)
        assert any(item["contact"]["id"] == sam.id for item in stale)

        # Log recent interaction -> updates last_contact_at & clears stale check
        await contacts_service.log_interaction(
            s,
            USER,
            sam.id,
            "Had 30-min sync on Q1 roadmap",
            channel="call",
            occurred_at=now,
            gateway=app.gateway,
        )
        stale_after = await contacts_service.find_stale_contacts(s, USER, now=now)
        assert not any(item["contact"]["id"] == sam.id for item in stale_after)
        await s.commit()


async def test_contacts_agent_tools_and_rest_api(app, client, fake_gateway):
    await app.engines["scheduler"].stop()
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "contacts_add",
                    {
                        "name": "Elena Rostova",
                        "roles": ["client", "design"],
                        "email": "elena@studio.co",
                        "birthday": "1992-07-08",
                        "cadence_weeks": 4,
                        "notes": "Works on brand systems.",
                    },
                    "ca1",
                )
            ]
        ),
        reply(
            tool_calls=[
                tool_call(
                    "contacts_log_interaction",
                    {"contact": "Elena Rostova", "summary": "Sent brand draft feedback", "channel": "email"},
                    "ci1",
                )
            ]
        ),
        reply(tool_calls=[tool_call("contacts_find", {"query": "brand"}, "cf1")]),
        reply("Added Elena, logged your email feedback, and verified she shows up under 'brand'."),
    ]
    res = await app.runtime.run(USER, "Add Elena Rostova and log our email", mode="interactive")
    assert res.status == "completed"
    assert len(res.tool_calls) == 3

    # REST API check
    r_list = await client.get("/v1/contacts?q=Elena")
    assert r_list.status_code == 200
    assert r_list.json()["count"] == 1
    cid = r_list.json()["contacts"][0]["id"]
    assert len(r_list.json()["related_memories"]) >= 1

    r_get = await client.get(f"/v1/contacts/{cid}")
    assert r_get.status_code == 200
    assert len(r_get.json()["interactions"]) == 1

    r_imp = await client.post(
        "/v1/contacts/import",
        json={"format": "csv", "content": "name,email,cadence_weeks\nLucas Meyer,lucas@co.de,2\n"},
    )
    assert r_imp.status_code == 200
    assert r_imp.json()["imported"] == 1


async def test_contacts_g4_input_bounds(client):
    assert (await client.post("/v1/contacts", json={"name": "N" * 201})).status_code == 422
    assert (await client.post("/v1/contacts", json={"name": "Ok", "notes": "n" * 5001})).status_code == 422
    ok = await client.post("/v1/contacts", json={"name": "Bounded Person"})
    assert ok.status_code == 201
    cid = ok.json()["contact"]["id"]
    bad_inter = await client.post(
        f"/v1/contacts/{cid}/interactions",
        json={"channel": "note", "summary": "s" * 5001},
    )
    assert bad_inter.status_code == 422
