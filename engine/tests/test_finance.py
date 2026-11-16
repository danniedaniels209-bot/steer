"""Tests for Engine 6: steer.finance."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from steer.finance.service import (
    add_expense,
    add_recurring_bill,
    generate_monthly_report,
    import_csv_statement,
    list_expenses,
    parse_money_to_cents,
    set_budget,
)
from steer.llm.types import Priority
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_integer_cents_rules_csv_dedupe_and_batch_ai_categorization(app, fake_gateway):
    assert parse_money_to_cents("12.34") == 1234
    assert parse_money_to_cents("$1,250.00") == 125000
    assert parse_money_to_cents("($45.10)") == -4510

    # AI replies in ONE batch only for unknown merchants (indices 1 and 2 of uncategorized list)
    fake_gateway.script = [reply('{"1": "shopping", "2": "education"}')]

    csv_data = "\n".join(
        [
            "date,merchant,amount,description",
            "2026-08-02,Whole Foods Market,-84.20,Weekly groceries",
            "2026-08-03,Mystery Boutique,-39.99,Gift item",
            "2026-08-04,Campus Bookstore,-55.00,Textbook",
            "2026-08-05,Acme Payroll,2500.00,Salary",
        ]
    )

    async with app.db.session_factory() as session:
        res1 = await import_csv_statement(session, USER, csv_data, gateway=fake_gateway)
        assert res1 == {"imported": 4, "skipped_duplicates": 0}
        # Only one AI call for the 2 unknown expense merchants (Whole Foods ruled, Payroll is income)
        assert len(fake_gateway.calls) == 1
        assert fake_gateway.calls[0]["priority"] == Priority.BACKGROUND
        assert fake_gateway.calls[0]["model"] == "fast"

        # Re-importing same CSV skips all duplicates without AI call
        res2 = await import_csv_statement(session, USER, csv_data, gateway=fake_gateway)
        assert res2 == {"imported": 0, "skipped_duplicates": 4}
        assert len(fake_gateway.calls) == 1

        # Budgets, recurring bills & deterministic monthly report
        await set_budget(session, USER, "groceries", 7000, alert_threshold_pct=80)  # $70 -> over!
        await set_budget(session, USER, "__total__", 20000, alert_threshold_pct=80)  # $200 -> 179.19 warning!
        await add_recurring_bill(
            session,
            USER,
            "Yearly Cloud Storage",
            12000,
            datetime(2026, 9, 1, tzinfo=timezone.utc),
            cadence="yearly",
        )
        await add_recurring_bill(
            session,
            USER,
            "Streaming Music",
            1000,
            datetime(2026, 9, 5, tzinfo=timezone.utc),
            cadence="monthly",
        )

        report = await generate_monthly_report(session, USER, 2026, 8)
        assert report["transaction_count"] == 4
        assert report["total_spent_cents"] == 8420 + 3999 + 5500  # 17919
        assert report["total_income_cents"] == 250000
        assert report["net_cents"] == 250000 - 17919
        assert report["by_category_cents"]["groceries"] == 8420
        assert report["by_category_cents"]["shopping"] == 3999
        assert report["by_category_cents"]["education"] == 5500
        assert report["recurring_monthly_estimate_cents"] == 1000 + 1000  # $120/yr + $10/mo

        budgets_by_cat = {b["category"]: b for b in report["budgets"]}
        assert budgets_by_cat["groceries"]["status"] == "over"
        assert budgets_by_cat["__total__"]["status"] == "warning"


@pytest.mark.asyncio
async def test_finance_agent_tools_and_approval_on_delete(app, fake_gateway):
    async with app.db.session_factory() as session:
        exp = await add_expense(session, USER, "Coffee Shop", 550, category="dining")
        exp_id = exp.id

    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call("finance_add_expense", {"merchant": "Trader Joe", "amount": "42.50"}, "f1"),
                tool_call("finance_delete_expense", {"expense_id": exp_id}, "f2"),
            ]
        ),
        reply("Added groceries expense and queued deletion for approval."),
    ]
    res = await app.runtime.run(USER, "Log $42.50 at Trader Joe and delete the Coffee Shop entry")
    assert res.status == "completed"
    assert len(res.approvals) == 1

    async with app.db.session_factory() as session:
        txs = await list_expenses(session, USER)
        assert any(t.merchant == "Trader Joe" and t.amount_cents == 4250 and t.category == "groceries" for t in txs)
        assert any(t.id == exp_id for t in txs)

    approved = await app.approvals.approve(USER, res.approvals[0])
    assert approved.status == "executed"

    async with app.db.session_factory() as session:
        txs_after = await list_expenses(session, USER)
        assert all(t.id != exp_id for t in txs_after)


@pytest.mark.asyncio
async def test_finance_api_endpoints(client):
    e = await client.post(
        "/v1/finance/expenses",
        json={"merchant": "Corner Pharmacy", "amount": "19.95", "spent_at": "2026-08-10T12:00:00Z"},
    )
    assert e.status_code == 201
    eid = e.json()["id"]
    assert e.json()["amount_cents"] == 1995
    assert e.json()["category"] == "health"

    patched = await client.patch(f"/v1/finance/expenses/{eid}", json={"category": "groceries"})
    assert patched.status_code == 200 and patched.json()["category"] == "groceries"

    b = await client.put("/v1/finance/budgets", json={"category": "groceries", "amount": "200.00"})
    assert b.status_code == 200 and b.json()["monthly_limit_cents"] == 20000

    bill = await client.post(
        "/v1/finance/bills",
        json={
            "name": "Fiber Internet",
            "amount": "65.00",
            "next_due_at": "2026-09-01T09:00:00Z",
            "kind": "bill",
            "cadence": "monthly",
        },
    )
    assert bill.status_code == 201

    rep = await client.get("/v1/finance/report", params={"year": 2026, "month": 8})
    assert rep.status_code == 200
    assert rep.json()["total_spent_cents"] == 1995
    assert rep.json()["recurring_monthly_estimate_cents"] == 6500

    deleted = await client.delete(f"/v1/finance/expenses/{eid}")
    assert deleted.status_code == 200


@pytest.mark.asyncio
async def test_finance_csv_debit_credit_type_and_multicurrency_monthly_report(app, client) -> None:
    """Verify G2 fixes: debit/credit CSV columns, per-currency budgets, unbounded monthly aggregation, and multi-currency separation."""
    from datetime import datetime, timezone
    from sqlalchemy import select
    from steer.finance.models import Budget, Expense
    from steer.finance.service import generate_monthly_report, import_csv_statement, set_budget

    # 1. Explicit debit / credit positive columns + zero row + type hint + per-row currency
    csv_text = "\n".join(
        [
            "date,merchant,debit,credit,type,currency,category",
            "2026-09-02,Grocery Mart,45.50,0.00,,USD,groceries",
            "2026-09-03,Acme Client,0.00,1200.00,,USD,income",
            "2026-09-04,Cafe Paris,18.25,0.00,,EUR,dining",
            "2026-09-05,EU Grant,0.00,300.00,income,EUR,income",
            "2026-09-06,Zero Noise,0.00,0.00,,USD,other",
        ]
    )
    res_csv = await client.post("/v1/finance/import-csv", json={"csv_text": csv_text, "currency": "USD"})
    assert res_csv.status_code == 200
    body_csv = res_csv.json()
    assert body_csv["imported"] == 4

    async with app.db.session_factory() as s:
        entries = list((await s.scalars(select(Expense).order_by(Expense.spent_at.asc()))).all())
        by_merch = {e.merchant: e for e in entries}
        assert by_merch["Grocery Mart"].entry_type == "expense"
        assert by_merch["Grocery Mart"].amount_cents == 4550
        assert by_merch["Grocery Mart"].currency == "USD"
        assert by_merch["Acme Client"].entry_type == "income"
        assert by_merch["Acme Client"].amount_cents == 120000
        assert by_merch["Acme Client"].currency == "USD"
        assert by_merch["Cafe Paris"].entry_type == "expense"
        assert by_merch["Cafe Paris"].amount_cents == 1825
        assert by_merch["Cafe Paris"].currency == "EUR"
        assert by_merch["EU Grant"].entry_type == "income"
        assert by_merch["EU Grant"].amount_cents == 30000
        assert by_merch["EU Grant"].currency == "EUR"

        # Single amount + explicit type column
        cnt2 = await import_csv_statement(
            s,
            USER,
            "date,merchant,amount,type,currency,category\n2026-09-07,Bookshop,12.00,expense,EUR,education\n2026-09-07,Refund,5.00,income,EUR,other\n",
        )
        assert cnt2["imported"] == 2

        # 2. Separate per-currency budgets for identical category
        b_usd = await set_budget(s, USER, category="groceries", monthly_limit_cents=10000, currency="USD")
        b_eur = await set_budget(s, USER, category="groceries", monthly_limit_cents=8000, currency="EUR")
        assert b_usd.id != b_eur.id
        all_budgets = list((await s.scalars(select(Budget).where(Budget.user_id == USER))).all())
        assert {(b.category, b.currency, b.monthly_limit_cents) for b in all_budgets} >= {
            ("groceries", "USD", 10000),
            ("groceries", "EUR", 8000),
        }

        # 3. Multi-currency monthly report keeps USD and EUR cleanly separated (no silent summing)
        rep_multi = await generate_monthly_report(s, USER, year=2026, month=9)
        assert rep_multi["multi_currency"] is True
        assert rep_multi["currency"] is None
        assert rep_multi["total_spent_cents"] is None
        assert rep_multi["total_income_cents"] is None
        assert rep_multi["by_currency"]["USD"]["total_spent_cents"] == 4550
        assert rep_multi["by_currency"]["USD"]["total_income_cents"] == 120000
        assert rep_multi["by_currency"]["EUR"]["total_spent_cents"] == 1825 + 1200
        assert rep_multi["by_currency"]["EUR"]["total_income_cents"] == 30500
        # EUR groceries budget must reflect EUR spending (0 EUR spent in groceries), not USD 4550c
        eur_groceries = next(b for b in rep_multi["by_currency"]["EUR"]["budgets"] if b["category"] == "groceries")
        assert eur_groceries["spent_cents"] == 0

        # Currency-filtered report returns exact single-currency scalar totals
        rep_eur = await generate_monthly_report(s, USER, year=2026, month=9, currency="eur")
        assert rep_eur["multi_currency"] is False
        assert rep_eur["currency"] == "EUR"
        assert rep_eur["total_spent_cents"] == 3025
        assert rep_eur["total_income_cents"] == 30500

        # 4. Unbounded SQL aggregation (> 5000 rows in one month)
        bulk_ts = datetime(2026, 10, 15, 12, 0, tzinfo=timezone.utc)
        s.add_all(
            [
                Expense(
                    user_id=USER,
                    entry_type="expense",
                    amount_cents=100,
                    currency="USD",
                    category="misc",
                    merchant=f"Bulk-{i}",
                    spent_at=bulk_ts,
                )
                for i in range(5005)
            ]
        )
        await s.commit()
        rep_bulk = await generate_monthly_report(s, USER, year=2026, month=10)
        assert rep_bulk["transaction_count"] == 5005
        assert rep_bulk["by_currency"]["USD"]["total_spent_cents"] == 500500
        rep_bulk_usd = await generate_monthly_report(s, USER, year=2026, month=10, currency="USD")
        assert rep_bulk_usd["total_spent_cents"] == 500500

