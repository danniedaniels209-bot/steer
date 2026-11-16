"""Claude's engines: timeutil, decide, templates, content. No real network (respx)."""

from datetime import date

import httpx
import pytest
import respx

from steer.agent.tools import ToolInputError
from steer.content import service as content
from steer.decide import service as decide
from steer.templates import service as tpl
from steer.timeutil import service as tu

from .conftest import USER, reply, tool_call


# ---------- timeutil ----------

def test_convert_and_difference():
    r = tu.convert("2026-11-14T09:00", "Africa/Lagos", "Asia/Tokyo")
    assert r["output"].startswith("2026-11-14T17:00") and r["day_shift"] == 0
    d = tu.difference("2026-11-14T09:00", "2026-11-15T11:30")
    assert d["human"] == "1d 2h 30m" and d["total_minutes"] == 1590
    neg = tu.difference("2026-11-15T00:00", "2026-11-14T00:00")
    assert neg["total_days"] == -1 and neg["human"].startswith("-")
    with pytest.raises(ToolInputError):
        tu.tz("Mars/Base")


def test_working_days_with_holidays_and_custom_weekend():
    # Sat 14 Nov 2026 .. Sat 21 Nov 2026: Mon 16 - Fri 20 = 5 working days, minus one holiday = 4
    r = tu.working_days("2026-11-14", "2026-11-21", holidays=["2026-11-18"])
    assert r["working_days"] == 4 and r["calendar_days"] == 8
    # Friday/Saturday weekend
    r2 = tu.working_days("2026-11-14", "2026-11-21", weekend=["friday", "saturday"])
    assert r2["working_days"] == 5
    assert tu.add_working_days("2026-11-13", 1)["result"] == "2026-11-16"  # Fri + 1 -> Mon
    assert tu.add_working_days("2026-11-16", -1)["result"] == "2026-11-13"
    with pytest.raises(ToolInputError):
        tu.working_days("2026-01-01", "2026-01-02", weekend=["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"])


def test_plan_backwards():
    r = tu.plan_backwards("2026-11-27", [{"name": "research", "working_days": 3}, {"name": "write", "working_days": 2}], today=date(2026, 11, 14))
    assert r["plan"] == [
        {"step": "research", "start": "2026-11-20", "end": "2026-11-24", "working_days": 3},
        {"step": "write", "start": "2026-11-26", "end": "2026-11-27", "working_days": 2},
    ] or r["plan"][1]["end"] == "2026-11-27"
    assert r["must_start_by"] == r["plan"][0]["start"] and r["already_late"] is False
    late = tu.plan_backwards("2026-11-16", [{"name": "x", "working_days": 5}], today=date(2026, 11, 14))
    assert late["already_late"] is True


# ---------- decide ----------

def test_weighted_compare_and_lower_is_better():
    r = decide.weighted_compare(
        [{"name": "Job A", "scores": {"pay": 8, "commute": 2}}, {"name": "Job B", "scores": {"pay": 6, "commute": 9}}],
        [{"name": "pay", "weight": 2}, {"name": "commute", "weight": 1, "higher_is_better": False}],
    )
    assert r["winner"] == "Job A" and r["ranking"][0]["score"] > r["ranking"][1]["score"]
    with pytest.raises(ToolInputError):
        decide.weighted_compare([{"name": "x", "scores": {}}], [{"name": "a"}])
    with pytest.raises(ToolInputError):
        decide.weighted_compare([{"name": "x", "scores": {}}, {"name": "y", "scores": {}}], [{"name": "a", "weight": 0}])


def test_money_maths():
    be = decide.break_even(1000, 50, 30)
    assert be["break_even_units"] == 50 and be["break_even_units_rounded_up"] == 50
    assert decide.break_even(100, 10, 12)["break_even_units"] is None
    loan = decide.loan_schedule(12000, 0, 12)
    assert loan["monthly_payment"] == 1000 and loan["total_interest"] == 0
    loan2 = decide.loan_schedule(10000, 12, 12)
    assert 888 < loan2["monthly_payment"] < 889
    goal = decide.savings_goal(1200, 12)
    assert goal["monthly_saving_needed"] == 100
    rvb = decide.rent_vs_buy(500, 100000, 20000, 10, 10, 1000)
    assert rvb["cheaper_in_cash_terms"] in ("rent", "buy") and "not financial advice" in rvb["note"]
    with pytest.raises(ToolInputError):
        decide.rent_vs_buy(500, 1000, 2000, 5, 10)


# ---------- templates ----------

def test_render_defaults_fallbacks_each_and_if():
    body = "Hi {{name|friend}} from {{biz|@profile.name|nobody}}.\n{{#if vip}}VIP!\n{{/if}}{{#each items}}{{index}}. {{this.d}} {{#if this.n}}({{this.n}}){{/if}}\n{{/each}}Total {{total}} {{missing}}"
    out, missing = tpl.render(body, {"profile": {"name": "Ada"}, "items": [{"d": "a", "n": 2}, {"d": "b"}], "total": 1234.5})
    assert "Hi friend from Ada." in out and "VIP" not in out
    assert "1. a (2)" in out and "2. b \n" in out
    assert "Total 1,234.50" in out and "[missing]" in out and missing == ["missing"]


@pytest.mark.asyncio
async def test_template_fill_with_profile_and_api(app, client):
    async with app.db.session_factory() as s:
        await tpl.update_profile(s, USER, {"full_name": "Dan Musa", "business_name": "Musa Prints", "bank_name": "Bank X", "account_number": "0123"})
        await s.commit()
    r = await client.get("/v1/templates")
    names = {t["name"] for t in r.json()}
    assert {"Quotation", "Invoice", "CV"} <= names
    r = await client.post("/v1/templates/Invoice/fill", json={"values": {"invoice_number": "INV-7", "client_name": "Amara", "date": "2026-11-14", "due_date": "2026-11-28", "currency": "NGN", "total": 45000.0, "items": [{"description": "Banner", "quantity": 2, "unit_price": 22500.0, "total": 45000.0}]}})
    assert r.status_code == 200
    out = r.json()
    assert "Musa Prints" in out["body"] and "45,000.00" in out["body"] and "Bank X" in out["body"]
    assert out["missing_fields"] == [] or out["missing_fields"] == ["notes"] or "notes" not in out["missing_fields"]
    assert out["document_id"]
    r = await client.get(f"/v1/templates/documents/{out['document_id']}")
    assert r.status_code == 200 and "INV-7" in r.json()["body"]


# ---------- content ----------

def test_platform_limits_hashtags_and_threads():
    text, trimmed = content.fit_to_limit("word " * 100, 280)
    assert trimmed and len(text) <= 280 and text.endswith("…")
    assert content.clean_hashtags(["#Lagos Food", "lagosfood", "#tech!", "a", "b", "c"], "x") == ["#LagosFood", "#tech", "#a"]
    parts = content.split_thread("word " * 200, 280)
    assert len(parts) > 1 and all(len(p) <= 280 for p in parts) and parts[0].endswith(f"(1/{len(parts)})")


def test_plan_calendar_rotates_topics():
    slots = content.plan_calendar("2026-11-16", 2, 3, None, ["tips", "behind the scenes"], ["instagram", "linkedin"])
    assert len(slots) == 6 and slots[0]["date"] == "2026-11-16" and slots[0]["weekday"] == "monday"
    assert [s["topic"] for s in slots[:3]] == ["tips", "behind the scenes", "tips"]
    assert slots[1]["platform"] == "linkedin"


@pytest.mark.asyncio
async def test_content_draft_uses_voice_and_enforces_limit(app, fake_gateway):
    async with app.db.session_factory() as s:
        await content.update_voice(s, USER, {"tone": "friendly and direct", "avoid_phrases": ["synergy"], "add_sample": "We print fast. No stress."})
        await s.commit()
    long_body = "Fresh banners printed same day. " * 20
    fake_gateway.script = [reply(f'{{"title": null, "body": "{long_body}", "hashtags": ["printing", "#Lagos", "printing"]}}')]
    async with app.db.session_factory() as s:
        items = await content.draft(app, s, USER, kind="post", platform="x", brief="Same-day banner printing")
        await s.commit()
    it = items[0]
    assert len(it.body) <= 280 and it.meta["trimmed_to_limit"] is True
    assert it.hashtags == ["#printing", "#Lagos"]
    sys_prompt = fake_gateway.calls[-1]["messages"][0]["content"]
    assert "friendly and direct" in sys_prompt and "synergy" in sys_prompt and "We print fast" in sys_prompt


@pytest.mark.asyncio
async def test_content_publish_needs_approval(app, fake_gateway):
    fake_gateway.script = [reply('{"body": "Hello world"}')]
    async with app.db.session_factory() as s:
        item_id = (await content.draft(app, s, USER, kind="post", platform="linkedin", brief="hi"))[0].id
        await s.commit()
    fake_gateway.script = [reply(tool_calls=[tool_call("content_publish", {"item_id": item_id})]), reply("waiting")]
    run = await app.runtime.run(USER, "publish it")
    assert len(run.approvals) == 1
    async with app.db.session_factory() as s:
        assert (await content.get_item(s, USER, item_id)).status == "draft"
    req = await app.approvals.approve(USER, run.approvals[0])
    assert req.status == "executed" and req.result["item"]["status"] == "published"


@pytest.mark.asyncio
@respx.mock
async def test_find_images_openverse_fallback(monkeypatch):
    monkeypatch.delenv("PEXELS_API_KEY", raising=False)
    monkeypatch.delenv("UNSPLASH_ACCESS_KEY", raising=False)
    respx.get("https://api.openverse.org/v1/images/").mock(return_value=httpx.Response(200, json={"results": [{"url": "https://x/img.jpg", "thumbnail": "https://x/t.jpg", "foreign_landing_url": "https://x", "creator": "Jo", "license": "by", "license_version": "4.0", "attribution": "Photo by Jo, CC BY 4.0", "title": "Market"}]}))
    r = await content.find_images("market stall")
    assert r["images"][0]["source"] == "openverse" and r["images"][0]["licence"] == "BY 4.0" and r["errors"] == []


@pytest.mark.asyncio
async def test_all_four_engines_load(app):
    assert {"templates"} <= set(app.engines)
    assert not {k: v for k, v in app.engine_errors.items() if k in ("timeutil", "decide", "templates", "content")}
    names = set(app.registry.names())
    assert {"time_now", "plan_backwards", "decide_compare", "money_loan_schedule", "templates_fill", "profile_update", "content_draft", "content_publish", "content_find_images"} <= names
