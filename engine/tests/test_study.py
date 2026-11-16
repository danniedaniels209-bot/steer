"""Tests for Engine 7: steer.study."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from steer.study.service import (
    add_card,
    compute_sm2,
    create_deck,
    create_revision_plan,
    generate_quiz_from_notes,
    list_cards,
    review_card,
)
from tests.conftest import USER, reply, tool_call


class _BrokenQuizGateway:
    async def chat(self, *args, **kwargs):
        raise RuntimeError("quiz model down")


def test_sm2_spaced_repetition_algorithm():
    base = datetime(2026, 9, 1, 10, 0, tzinfo=timezone.utc)
    # First 3 passing reviews: 1d -> 6d -> round(6 * ef)
    r1, i1, ef1, due1 = compute_sm2(quality=5, repetitions=0, interval_days=0, ease_factor=2.5, now=base)
    assert (r1, i1) == (1, 1)
    assert ef1 == 2.6
    assert due1 == base + timedelta(days=1)

    r2, i2, ef2, due2 = compute_sm2(quality=5, repetitions=r1, interval_days=i1, ease_factor=ef1, now=due1)
    assert (r2, i2) == (2, 6)
    assert ef2 == 2.7
    assert due2 == due1 + timedelta(days=6)

    r3, i3, ef3, _due3 = compute_sm2(quality=4, repetitions=r2, interval_days=i2, ease_factor=ef2, now=due2)
    assert r3 == 3
    assert i3 == round(6 * ef2)  # round(16.2) = 16

    # Failing recall resets repetitions to 0 and interval to 1 day; EF clamps at 1.3
    rf, inf, eff, _ = compute_sm2(quality=0, repetitions=4, interval_days=25, ease_factor=1.4, now=base)
    assert (rf, inf) == (0, 1)
    assert eff == 1.3

    with pytest.raises(ValueError):
        compute_sm2(quality=6, repetitions=0, interval_days=0, ease_factor=2.5)


@pytest.mark.asyncio
async def test_study_decks_quizzes_fallback_and_revision_plan(app, fake_gateway):
    base = datetime(2026, 9, 1, 9, 0, tzinfo=timezone.utc)
    exam = base + timedelta(days=6)

    async with app.db.session_factory() as session:
        deck = await create_deck(session, USER, "Biology 101", subject="Biology", exam_date=exam)
        c1 = await add_card(session, USER, deck.id, "Powerhouse of cell?", "Mitochondria", due_at=base - timedelta(hours=1))
        c2 = await add_card(session, USER, deck.id, "DNA bases?", "A, T, C, G", due_at=base + timedelta(days=5))

        due = await list_cards(session, USER, deck_id=deck.id, due_only=True, now=base)
        assert [c.id for c in due] == [c1.id]

        reviewed = await review_card(session, USER, c1.id, quality=5, now=base)
        assert reviewed is not None and reviewed.repetitions == 1 and reviewed.interval_days == 1

        # AI quiz generation
        fake_gateway.script = [
            reply(
                '[{"question": "What produces ATP?", "options": ["Mitochondria", "Ribosome"], '
                '"answer": "Mitochondria", "explanation": "Cellular respiration"}]'
            )
        ]
        ai_quiz = await generate_quiz_from_notes(
            session,
            USER,
            "Cell Bio Quiz",
            "Mitochondria produce ATP during cellular respiration.",
            deck_id=deck.id,
            num_questions=1,
            gateway=fake_gateway,
        )
        assert len(ai_quiz.questions) == 1
        assert ai_quiz.questions[0]["answer"] == "Mitochondria"

        # Deterministic fallback when AI fails
        fb_quiz = await generate_quiz_from_notes(
            session,
            USER,
            "Fallback Quiz",
            "Osmosis: Diffusion of water across a semipermeable membrane\nMitosis: Nuclear division",
            num_questions=2,
            gateway=_BrokenQuizGateway(),
        )
        assert len(fb_quiz.questions) == 2
        assert fb_quiz.questions[0]["answer"] == "Diffusion of water across a semipermeable membrane"

        # Revision plan builds 6 daily sessions with final taper
        plan = await create_revision_plan(
            session, USER, "Bio Midterm", exam, deck_id=deck.id, daily_minutes=60, now=base
        )
        assert len(plan.sessions) == 6
        assert "taper" in plan.sessions[-1]["focus"].lower()


@pytest.mark.asyncio
async def test_study_tools_and_api(client, app, fake_gateway):
    d = await client.post("/v1/study/decks", json={"title": "Algorithms", "subject": "CS"})
    assert d.status_code == 201
    deck_id = d.json()["id"]

    c = await client.post(
        "/v1/study/cards",
        json={"deck_id": deck_id, "front": "Binary search time?", "back": "O(log n)", "tags": ["search"]},
    )
    assert c.status_code == 201
    card_id = c.json()["id"]

    rev = await client.post(f"/v1/study/cards/{card_id}/review", json={"quality": 4})
    assert rev.status_code == 200
    assert rev.json()["repetitions"] == 1

    # Tool flow
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call("study_add_card", {"deck_id": deck_id, "front": "Quicksort avg?", "back": "O(n log n)"}, "s1")
            ]
        ),
        reply("Card added cleanly."),
    ]
    res = await app.runtime.run(USER, "Add a Quicksort card to Algorithms")
    assert res.status == "completed"

    plan = await client.post(
        "/v1/study/plans",
        json={
            "exam_name": "Algorithms Final",
            "exam_date": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
            "deck_id": deck_id,
            "daily_minutes": 40,
        },
    )
    assert plan.status_code == 201
    assert len(plan.json()["sessions"]) == 5

    # G3 revision plan bounds: past exam_date, > 365 days out, and extreme daily_minutes
    now = datetime.now(timezone.utc)
    async with app.db.session_factory() as session:
        with pytest.raises(ValueError):
            await create_revision_plan(
                session, USER, "Past Exam", now - timedelta(days=2), deck_id=deck_id, now=now
            )
        with pytest.raises(ValueError):
            await create_revision_plan(
                session, USER, "Way Too Far", now + timedelta(days=400), deck_id=deck_id, now=now
            )
        with pytest.raises(ValueError):
            await create_revision_plan(
                session, USER, "Zero Mins", now + timedelta(days=5), deck_id=deck_id, daily_minutes=0, now=now
            )
        with pytest.raises(ValueError):
            await create_revision_plan(
                session, USER, "Too Many Mins", now + timedelta(days=5), deck_id=deck_id, daily_minutes=900, now=now
            )

    bad_plan = await client.post(
        "/v1/study/plans",
        json={
            "exam_name": "Far Exam",
            "exam_date": (now + timedelta(days=500)).isoformat(),
            "deck_id": deck_id,
            "daily_minutes": 30,
        },
    )
    assert bad_plan.status_code == 400

    assert (await client.delete(f"/v1/study/decks/{deck_id}")).status_code == 200
