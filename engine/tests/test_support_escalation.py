"""Escalation relay: handed-over problems go to the owner's WhatsApp/Telegram; their replies are relayed back."""

import re

import pytest

from .conftest import reply
from .test_support import add_kb, make_ws, start

OWNER_PHONE = "+234 803 123 4421"


class FakeWhatsApp:
    def __init__(self):
        self.sent: list[tuple[str, str, str]] = []

    async def send(self, target: str, text: str) -> str:
        mid = f"wamid.{len(self.sent) + 1}"
        self.sent.append((target, text, mid))
        return mid


async def setup(client, app, relay_mode="rephrase"):
    wa = FakeWhatsApp()
    app.engines["support"].register_owner_channel("whatsapp", wa.send)
    ws = await make_ws(client)
    r = await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {"channel": "whatsapp", "target": OWNER_PHONE, "relay_mode": relay_mode}})
    assert r.status_code == 200, r.text
    assert r.json()["escalation"]["target"] == "2348031234421"
    token = await start(client, ws["public_key"])
    return ws, token, wa


@pytest.mark.asyncio
async def test_escalation_sent_to_owner_whatsapp(client, app):
    ws, token, wa = await setup(client, app)
    r = await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "The banner is blurry, I want a refund"}, headers={"X-Visitor-Token": token})
    assert r.json()["handed_to_person"] is True
    assert len(wa.sent) == 1
    target, text, _ = wa.sent[0]
    assert target == "2348031234421"
    assert "a customer needs you" in text and "Ada (website chat)" in text and "refund" in text and "blurry" in text
    assert re.search(r"\[#[A-Z0-9]{4}\]", text)
    esc = (await client.get(f"/v1/support/workspaces/{ws['id']}/escalations")).json()
    assert len(esc) == 1 and esc[0]["channel"] == "whatsapp"


@pytest.mark.asyncio
async def test_owner_reply_is_reworded_relayed_and_reported(client, app, fake_gateway):
    ws, token, wa = await setup(client, app)
    hdr = {"X-Visitor-Token": token}
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "I want a refund, order MP-2231"}, headers=hdr)
    first_mid = wa.sent[0][2]

    fake_gateway.script = [reply("Hi Ada, so sorry about that! Please send your order number and we'll reprint it for free within 2 days.")]
    out = await app.engines["support"].on_owner_message("whatsapp", "+2348031234421", "tell her sorry, we reprint free within 2 days, need order number", reply_to=first_mid)
    assert out["action"] == "relayed" and out["reworded"] is True and out["delivered"] is True
    msgs = (await client.get(f"/pub/support/{ws['public_key']}/messages", headers=hdr)).json()["messages"]
    assert msgs[-1]["sender"] == "staff" and "reprint it for free within 2 days" in msgs[-1]["body"]
    report = wa.sent[-1][1]
    assert report.startswith("[#") and "Sent to Ada" in report and "reprint" in report
    # the AI rewording call had no tools and was told to keep facts
    call = fake_gateway.calls[-1]
    assert call["tools"] is None and "keep EVERY fact" in call["messages"][0]["content"]
    # a suggested FAQ was created but is inactive until the owner approves it
    kb = (await client.get(f"/v1/support/workspaces/{ws['id']}/knowledge")).json()
    assert any(k["active"] is False and "suggested" in k["tags"] for k in kb)


@pytest.mark.asyncio
async def test_rewording_that_drops_a_number_falls_back_to_exact(client, app, fake_gateway):
    ws, token, wa = await setup(client, app)
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "talk to a person"}, headers={"X-Visitor-Token": token})
    code = re.search(r"#([A-Z0-9]{4})", wa.sent[0][1]).group(1)
    fake_gateway.script = [reply("Hi! We'll reprint it soon.")]  # lost "48 hours"
    out = await app.engines["support"].on_owner_message("whatsapp", "2348031234421", f"#{code} we reprint within 48 hours")
    assert out["action"] == "relayed" and out["reworded"] is False
    msgs = (await client.get(f"/pub/support/{ws['public_key']}/messages", headers={"X-Visitor-Token": token})).json()["messages"]
    assert msgs[-1]["body"] == "we reprint within 48 hours"


@pytest.mark.asyncio
async def test_customer_replies_forwarded_and_commands(client, app):
    ws, token, wa = await setup(client, app, relay_mode="exact")
    hdr = {"X-Visitor-Token": token}
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "can I speak to a human"}, headers=hdr)
    code = re.search(r"#([A-Z0-9]{4})", wa.sent[0][1]).group(1)
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "my order number is MP-2231"}, headers=hdr)
    assert wa.sent[-1][1] == f"[#{code}] Ada: my order number is MP-2231"

    out = await app.engines["support"].on_owner_message("whatsapp", "2348031234421", f"#{code} done")
    assert out["action"] == "closed"
    t = (await client.get(f"/v1/support/workspaces/{ws['id']}/tickets?status=all")).json()[0]
    assert t["status"] == "resolved"
    assert "Closed" in wa.sent[-1][1]


@pytest.mark.asyncio
async def test_hand_back_to_ai(client, app):
    ws, token, wa = await setup(client, app)
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "agent please"}, headers={"X-Visitor-Token": token})
    code = re.search(r"#([A-Z0-9]{4})", wa.sent[0][1]).group(1)
    out = await app.engines["support"].on_owner_message("whatsapp", "2348031234421", f"#{code} ai")
    assert out["action"] == "back_to_ai"
    t = (await client.get(f"/v1/support/workspaces/{ws['id']}/tickets?status=all")).json()[0]
    assert t["ai_active"] is True


@pytest.mark.asyncio
async def test_only_the_configured_admin_can_answer(client, app):
    ws, token, wa = await setup(client, app)
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "refund please"}, headers={"X-Visitor-Token": token})
    code = re.search(r"#([A-Z0-9]{4})", wa.sent[0][1]).group(1)
    before = len(wa.sent)
    out = await app.engines["support"].on_owner_message("whatsapp", "+2340000000000", f"#{code} sure, full refund of 50,000")
    assert out is None and len(wa.sent) == before
    msgs = (await client.get(f"/pub/support/{ws['public_key']}/messages", headers={"X-Visitor-Token": token})).json()["messages"]
    assert all("50,000" not in m["body"] for m in msgs)
    # unrelated owner messages are not captured either (adapter handles them normally)
    assert await app.engines["support"].on_owner_message("whatsapp", "2348031234421", "remind me to buy ink") is None


@pytest.mark.asyncio
async def test_app_channel_fallback_and_settings_validation(client, app):
    ws = await make_ws(client)
    bad = await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {"channel": "whatsapp", "target": "123"}})
    assert bad.status_code == 422
    bad2 = await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {"channel": "pigeon"}})
    assert bad2.status_code == 422
    token = await start(client, ws["public_key"])
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "speak to a person"}, headers={"X-Visitor-Token": token})
    notes = (await client.get("/v1/notifications")).json()
    items = notes if isinstance(notes, list) else notes.get("items", notes.get("notifications", []))
    assert any("customer needs you" in (n.get("body") or "") for n in items)


class ScopedWhatsApp(FakeWhatsApp):
    async def send(self, target: str, text: str, workspace_id: str | None = None, session=None) -> str:
        assert session is not None
        self.workspaces = getattr(self, "workspaces", []) + [workspace_id]
        return await super().send(target, text)


@pytest.mark.asyncio
async def test_one_admin_for_two_businesses_is_scoped(client, app):
    from sqlalchemy import select

    from steer.support.models import SupportEscalation

    wa = ScopedWhatsApp()
    eng = app.engines["support"]
    eng.register_owner_channel("whatsapp", wa.send, scoped=True)
    tickets = []
    for _ in range(2):
        ws = await make_ws(client)
        await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {"channel": "whatsapp", "target": OWNER_PHONE, "relay_mode": "exact"}})
        token = await start(client, ws["public_key"])
        await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "refund please"}, headers={"X-Visitor-Token": token})
        tickets.append((ws, token))
    (a, a_tok), (b, b_tok) = tickets
    assert wa.workspaces == [a["id"], b["id"]]  # each business's escalation went out through its own sender
    code_a, code_b = (re.search(r"#([A-Z0-9]{4})", t).group(1) for _, t, _ in wa.sent[:2])
    assert code_a != code_b  # codes are unique per admin, not just per business

    # Adapter knows the message came in on business B's number: A's code is not matched there.
    assert await eng.on_owner_message("whatsapp", OWNER_PHONE, f"#{code_a} hello", workspace_id=b["id"]) is None

    # Force a clash (e.g. codes issued before this fix): without a workspace the code is ambiguous, never guessed.
    async with app.db.session_factory() as s:
        for e in (await s.scalars(select(SupportEscalation))).all():
            e.code = "K7M4"
        await s.commit()
    out = await eng.on_owner_message("whatsapp", OWNER_PHONE, "#K7M4 yes, full refund")
    assert out["status"] == "ambiguous"
    out = await eng.on_owner_message("whatsapp", OWNER_PHONE, "#K7M4 yes, full refund", workspace_id=a["id"])
    assert out is not None and out.get("status") != "ambiguous"
    a_msgs = (await client.get(f"/pub/support/{a['public_key']}/messages", headers={"X-Visitor-Token": a_tok})).json()["messages"]
    b_msgs = (await client.get(f"/pub/support/{b['public_key']}/messages", headers={"X-Visitor-Token": b_tok})).json()["messages"]
    assert any("full refund" in m["body"] for m in a_msgs) and not any("full refund" in m["body"] for m in b_msgs)


@pytest.mark.asyncio
async def test_owner_message_in_callers_transaction(client, app):
    ws, token, wa = await setup(client, app, relay_mode="exact")
    await client.post(f"/pub/support/{ws['public_key']}/messages", json={"text": "refund please"}, headers={"X-Visitor-Token": token})
    code = re.search(r"#([A-Z0-9]{4})", wa.sent[0][1]).group(1)
    async with app.db.session_factory() as s:
        out = await app.engines["support"].on_owner_message("whatsapp", OWNER_PHONE, f"#{code} rolled back", session=s)
        assert out is not None
        await s.rollback()  # caller decides: nothing was committed by the engine
    msgs = (await client.get(f"/pub/support/{ws['public_key']}/messages", headers={"X-Visitor-Token": token})).json()["messages"]
    assert not any("rolled back" in m["body"] for m in msgs)
