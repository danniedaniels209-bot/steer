"""Tests for steer.education: sharing layer, 7-type adaptive quiz builder, student/teacher/parent workflows."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from steer.calendar.service import create_event
from steer.documents.service import ingest_document
from steer.education import quizzes, service, sharing
from steer.education.models import EduClassroomStudent
from steer.ocr.models import OcrScan
from steer.study.service import add_card, create_deck, review_card
from steer.tools.messaging import Draft
from steer.watchers.models import WatchRule
from tests.conftest import USER, reply, tool_call


@pytest.mark.asyncio
async def test_education_sharing_qr_offline_transport_conflicts_and_live_modes(app, client, monkeypatch) -> None:
    await app.engines["scheduler"].stop()
    monkeypatch.setattr(app.settings, "public_base_url", "https://steer.school", raising=False)

    # 1. Live quiz creation -> 6-char unambiguous code + QR payload + public no-auth link
    create_resp = await client.post(
        "/v1/shares",
        json={
            "kind": "live_quiz_session",
            "title": "Biology Cell Quiz",
            "payload": {
                "questions": [
                    {"id": "q1", "prompt": "Powerhouse of the cell?", "answer": "mitochondria", "points": 2},
                    {"id": "q2", "prompt": "DNA sugar?", "answer": "deoxyribose", "points": 2},
                ]
            },
        },
    )
    assert create_resp.status_code == 200, create_resp.text
    share_data = create_resp.json()
    code = share_data["code"]
    assert len(code) == 6
    assert set(code).issubset(set(sharing.SHARE_CODE_ALPHABET))
    assert share_data["public_url"] == f"https://steer.school/s/{code}"
    assert '"url":"https://steer.school/s/' in share_data["qr_payload"]

    # No-auth public GET /s/{code} works cleanly without auth headers
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=client._transport.app),
        base_url="http://test",
    ) as anon:
        pub = await anon.get(f"/s/{code}")
        assert pub.status_code == 200, pub.text
        assert pub.json()["title"] == "Biology Cell Quiz"
        assert "owner_id" not in pub.json()

    # 2. Offline Wi-Fi/Bluetooth transport bundle export & import conflict resolution
    bundle_resp = await client.get(f"/v1/shares/{code}/bundle")
    assert bundle_resp.status_code == 200
    bundle = bundle_resp.json()
    assert bundle["schema_version"] == 1
    assert bundle["content_hash"]

    # Incoming v2 wins cleanly over v1
    newer_bundle = dict(bundle)
    newer_bundle["version"] = 2
    newer_bundle["title"] = "Biology Cell Quiz v2"
    newer_bundle["content_hash"] = sharing.compute_content_hash(
        newer_bundle["kind"], newer_bundle["title"], newer_bundle["payload"]
    )
    imp_newer = await client.post("/v1/shares/import", json={"bundle": newer_bundle})
    assert imp_newer.status_code == 200
    assert imp_newer.json()["resolution"] == "updated_newest_wins"
    assert imp_newer.json()["share"]["version"] == 2

    # Same version (v2) with different content -> keep both conflict copy!
    tie_bundle = dict(newer_bundle)
    tie_bundle["title"] = "Biology Cell Quiz v2 Peer Edit"
    tie_bundle["content_hash"] = sharing.compute_content_hash(
        tie_bundle["kind"], tie_bundle["title"], tie_bundle["payload"]
    )
    imp_tie = await client.post("/v1/shares/import", json={"bundle": tie_bundle})
    assert imp_tie.status_code == 200
    tie_res = imp_tie.json()
    assert tie_res["resolution"] == "kept_both_on_tie"
    assert tie_res["conflict_copy"]["code"] != code
    assert "(Imported copy)" in tie_res["conflict_copy"]["title"]

    # 3. Live quiz polling: leaderboard + per-question stats
    j1 = await client.post(f"/v1/shares/{code}/join", json={"display_name": "Alice"})
    assert j1.status_code == 200
    s1 = await client.post(
        f"/v1/shares/{code}/submit",
        json={"participant_name": "Alice", "question_id": "q1", "answer": "mitochondria"},
    )
    assert s1.status_code == 200 and s1.json()["is_correct"] is True

    async with app.db.session_factory() as s:
        await sharing.join_share(s, code, "u2", display_name="Bob")
        await sharing.submit_share_entry(s, code, "u2", participant_name="Bob", question_id="q1", answer="ribosome")
        await s.commit()

    state_resp = await client.get(f"/v1/shares/{code}/state")
    assert state_resp.status_code == 200
    st = state_resp.json()
    assert st["leaderboard"][0]["display_name"] == "Alice"
    assert st["leaderboard"][0]["score"] == 2.0
    assert st["question_stats"]["q1"]["attempts"] == 2
    assert st["question_stats"]["q1"]["accuracy_pct"] == 50.0

    # 4. Approved join rule + Study Circle weak-topic heatmap (private progress stays hidden!)
    circle = await client.post(
        "/v1/shares",
        json={"kind": "study_circle", "title": "Organic Chem Circle", "join_rule": "approved"},
    )
    assert circle.status_code == 200
    ccode = circle.json()["code"]
    async with app.db.session_factory() as s:
        m_pending = await sharing.join_share(s, ccode, "u2", display_name="Bob")
        assert m_pending.status == "pending"
        await s.commit()

    app_resp = await client.post(f"/v1/shares/{ccode}/members", json={"user_id": "u2", "approve": True})
    assert app_resp.status_code == 200 and app_resp.json()["status"] == "joined"

    # Both u1 (via HTTP) and u2 (via service) record private weak topics
    upd1 = await client.patch(
        f"/v1/shares/{ccode}",
        json={"study_circle_progress": {"weak_topics": ["stereochemistry", "alkanes"], "score": 62}},
    )
    assert upd1.status_code == 200
    async with app.db.session_factory() as s:
        await sharing.update_share_payload(
            s, ccode, "u2", study_circle_progress={"weak_topics": ["stereochemistry", "esters"], "score": 55}
        )
        await s.commit()

    circle_state = (await client.get(f"/v1/shares/{ccode}/state")).json()
    assert circle_state["weak_topic_heatmap"]["stereochemistry"] == 2
    assert circle_state["weak_topic_heatmap"]["alkanes"] == 1
    u2_member = next(m for m in circle_state["members"] if m["user_id"] == "u2")
    assert "private_progress" not in u2_member

    # 5. Exam session: sealed answers until window_ends_at + expired share returns 403
    now = datetime.now(timezone.utc)
    async with app.db.session_factory() as s:
        exam = await sharing.create_share(
            s,
            USER,
            "exam_session",
            "Midterm Exam",
            {"questions": [{"id": "q1", "prompt": "2+2?"}]},
            sealed_answers={"q1": "4"},
            window_starts_at=now - timedelta(minutes=10),
            window_ends_at=now + timedelta(hours=1),
        )
        expired_share = await sharing.create_share(
            s, USER, "notes", "Expired Notes", {"body": "old"}, expires_at=now - timedelta(minutes=5)
        )
        relay = await sharing.create_share(s, USER, "lecture_relay", "Hall B Relay", {"chunks": []})
        await sharing.update_share_payload(s, relay["code"], USER, append_relay_chunk="Slide 1: Limits")
        await s.commit()

        before_view = await sharing.get_public_share_view(s, exam["code"], now=now)
        assert before_view["exam_answers_sealed"] is True
        assert "sealed_answers" not in before_view

        after_view = await sharing.get_public_share_view(s, exam["code"], now=now + timedelta(hours=2))
        assert after_view["exam_answers_sealed"] is False
        assert after_view["sealed_answers"] == {"q1": "4"}

        relay_pub = await sharing.get_public_share_view(s, relay["code"])
        assert relay_pub["payload"]["transcript_chunks"][0]["text"] == "Slide 1: Limits"
        assert relay_pub["payload"]["full_transcript"] == "Slide 1: Limits"

    exp_get = await client.get(f"/s/{expired_share['code']}")
    assert exp_get.status_code == 403


@pytest.mark.asyncio
async def test_education_quiz_builder_7_types_adaptive_weak_topics_marking_and_worksheet(app, client) -> None:
    await app.engines["scheduler"].stop()
    app.gateway.script = [
        reply('{"score_ratio": 0.9, "feedback": "Accurate explanation of ATP synthesis."}'),
    ]

    # Seed a weak flashcard topic in study + ingest doc & OCR scan for image_based questions
    async with app.db.session_factory() as s:
        deck = await create_deck(s, USER, "Cell Bio", subject="Biology")
        card = await add_card(
            s, USER, deck.id, "Explain oxidative phosphorylation", "ATP generated via proton gradient", tags=["respiration"]
        )
        await review_card(s, USER, card.id, quality=1)  # low quality -> weak topic
        doc = await ingest_document(
            s,
            USER,
            "respiration.txt",
            (
                b"Cellular respiration converts glucose into ATP inside mitochondria.\n"
                b"Glycolysis splits glucose into pyruvate inside the cytoplasm.\n"
                b"Oxidative phosphorylation produces the majority of ATP across cristae membranes.\n"
            ),
            storage_dir=app.settings.upload_dir,
        )
        scan = OcrScan(
            user_id=USER,
            document_id=doc.id,
            filename="diagram.png",
            scan_kind="diagram",
            raw_text="Inner mitochondrial membrane electron transport chain diagram labels.",
        )
        s.add(scan)
        await s.commit()
        doc_id = doc.id
        scan_id = scan.id

    all_types = ["mcq", "true_false", "fill_blank", "matching", "ordering", "short_answer", "image_based"]
    q_resp = await client.post(
        "/v1/education/quizzes",
        json={
            "title": "Respiration Diagnostic",
            "subject": "Biology",
            "document_id": doc_id,
            "ocr_scan_id": scan_id,
            "question_types": all_types,
            "num_questions": 7,
        },
    )
    assert q_resp.status_code == 200, q_resp.text
    quiz = q_resp.json()
    assert quiz["difficulty"] == "targeted_remedial"
    assert "respiration" in quiz["weak_topics_targeted"]
    generated_types = [q["type"] for q in quiz["questions"]]
    assert set(all_types).issubset(set(generated_types))

    # Public fetch hides answers cleanly
    hidden = (await client.get(f"/v1/education/quizzes/{quiz['id']}?hide_answers=true")).json()
    assert all("answer" not in q for q in hidden["questions"])

    # Build answers matching every generated question using internal stored quiz for ground truth
    async with app.db.session_factory() as s:
        stored_quiz = await s.get(quizzes.EduQuiz, quiz["id"])
        assert stored_quiz is not None
        answers = {}
        for q in stored_quiz.questions:
            if q["type"] == "short_answer":
                answers[q["id"]] = "Mitochondria use the proton gradient to synthesize ATP."
            else:
                answers[q["id"]] = q["answer"]

    mark_resp = await client.post(
        f"/v1/education/quizzes/{quiz['id']}/mark",
        json={"answers": answers, "duration_seconds": 95},
    )
    assert mark_resp.status_code == 200, mark_resp.text
    att = mark_resp.json()
    assert att["percentage"] >= 95.0

    # Export printable worksheet to templates
    ws_resp = await client.post(f"/v1/education/quizzes/{quiz['id']}/worksheet?include_answer_key=true")
    assert ws_resp.status_code == 200
    assert ws_resp.json()["template_id"]
    assert "Respiration Diagnostic" in ws_resp.json()["worksheet_text"]


@pytest.mark.asyncio
async def test_education_student_teacher_parent_workflows_and_grade_release_approval(app, client, monkeypatch) -> None:
    await app.engines["scheduler"].stop()

    # Safety check: no scholarship or admissions finder tools exist
    tool_names = set(app.registry.names())
    assert not any("scholarship" in n or "admission" in n for n in tool_names)

    # --- STUDENT (#1-#9) ---
    async with app.db.session_factory() as s:
        doc = await ingest_document(
            s,
            USER,
            "thermo_ch3.txt",
            b"Thermodynamics First Law states energy conservation.\nEntropy increases in irreversible adiabatic processes.\n",
            storage_dir=app.settings.upload_dir,
        )
        lec = await service.capture_lecture(
            s,
            USER,
            "Thermodynamics Basics",
            subject="Physics",
            transcript_text=(
                "Energy conservation is the core of thermodynamics.\n"
                "Entropy measures disorder across thermal equilibrium states.\n"
            ),
        )
        assert lec["cards_created"] >= 2 and lec["deck_id"]

        tut = await service.tutor_textbook(s, USER, "What does entropy mean?", document_id=doc.id, level="beginner")
        assert tut["level"] == "beginner" and len(tut["practice_problems"]) >= 2

        due_iso = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
        plan = await service.plan_assignment(s, USER, "Lab Report", due_iso, brief="Write methodology and analysis.")
        assert len(plan["milestones"]) == 4 and plan["watch_id"]

        essay = await service.coach_essay(
            s,
            USER,
            "Renewable Grids",
            outline_or_draft="Solar storage lowers peak fossil usage. " * 12,
            paraphrase_requested=True,
            user_own_text_to_paraphrase="Solar storage lowers peak fossil usage.",
            dois=["10.1038/s41560-020-00700-w"],
        )
        assert len(essay["citation_checks"]) == 1
        assert essay["paraphrased_own_text"] is not None

        stem = await service.solve_stem_problem("2 * (3 + 4)")
        assert stem["runner"] == "ast_math" and stem["exact_answer"] == 14

        pp = await service.practice_past_paper(
            s, USER, "2024 Physics Paper", paper_text="Kinematics and momentum forces in circular motion."
        )
        assert pp["quiz"]["id"] and pp["quiz"]["timed_seconds_per_round"] == 120

        grp = await service.create_group_study_project(
            s, USER, "Bridge Design", members=["u1", "u2"], tasks_to_split=["Design trusses", "Run FEM"]
        )
        assert grp["share"]["code"] and grp["share"]["kind"] == "project_board"

        lang = await service.language_learning_helper(
            s,
            USER,
            "Spanish",
            vocab_pairs=[{"term": "almuerzo", "meaning": "lunch"}, {"term": "agua", "meaning": "water"}],
        )
        assert lang["cards_added"] == 2 and lang["deck_id"]

        # Research assistant with mocked connectors.papers
        connectors = app.engines["connectors"]

        async def fake_papers(query, *, limit=5):
            return {
                "papers": [
                    {
                        "title": f"Study on {query}",
                        "authors": ["Ada Lovelace", "Alan Turing"],
                        "year": 2024,
                        "venue": "Nature",
                        "doi": "10.1000/testdoi",
                        "url": "https://doi.org/10.1000/testdoi",
                    }
                ]
            }

        monkeypatch.setattr(connectors, "papers", fake_papers)
        await s.commit()

    cit_resp = await client.post("/v1/education/citations", json={"query": "Grid Storage", "style": "apa"})
    assert cit_resp.status_code == 200
    assert cit_resp.json()["citations"][0].startswith("Ada Lovelace")

    # --- TEACHER (#10-#15) + APPROVAL gate on grade release ---
    now = datetime(2026, 11, 21, 9, 0, tzinfo=timezone.utc)
    async with app.db.session_factory() as s:
        lp = await service.create_lesson_plan(s, USER, "Fractions Intro", subject="Math", grade_level="Year 5")
        ws = await service.generate_differentiated_worksheet(s, USER, "Fractions Practice", subject="Math")
        assert ws["tiers"]["foundation"] and ws["tiers"]["extension"]

        await service.record_student_attendance_and_grade(
            s, USER, class_name="5A", student_name="Leo", parent_name="Ms Kim", parent_contact="kim@example.com",
            attendance_status="present", grade_title="Quiz 1", score=50, max_score=100,
        )
        leo = await service.record_student_attendance_and_grade(
            s, USER, class_name="5A", student_name="Leo", grade_title="Quiz 2", score=52, max_score=100,
        )
        assert leo.falling_behind is True and leo.watch_id is not None

        draft_res = await service.draft_parent_communication(s, USER, leo.id, note="Let's schedule extra practice.")
        assert draft_res["draft"]["id"] and draft_res["send_requires_approval"] is True

        md = await service.draft_marking_feedback(
            s, USER, student_name="Leo", assignment_title="Fractions Essay",
            submission_text="Fractions show parts of a whole and numerator divides denominator evenly.",
            rubric={"required_keywords": ["fractions", "numerator", "denominator"]},
            student_id=leo.id,
        )
        # Seed a calendar event for conflict check in #15
        await create_event(s, USER, "Faculty Meeting", now, now + timedelta(hours=1))
        clash = await service.plan_timetable_or_cover(
            s, USER, "Math Cover", now + timedelta(minutes=15), now + timedelta(minutes=45), lesson_id=lp.id, cover_teacher="Mr Khan"
        )
        assert clash["scheduled"] is False and clash["conflict_count"] == 1
        no_clash = await service.plan_timetable_or_cover(
            s, USER, "Math Cover", now + timedelta(hours=2), now + timedelta(hours=3), lesson_id=lp.id, cover_teacher="Mr Khan"
        )
        assert no_clash["scheduled"] is True
        await s.commit()
        md_id = md.id

    # Release grade MUST go through Permission.APPROVAL in agent runtime
    app.gateway.script = [
        reply(tool_calls=[tool_call("edu_grade_release", {"marking_draft_id": md_id, "final_score": 88.0})]),
        reply("Grade released after your approval."),
    ]
    run_res = await app.runtime.run(USER, f"Release grade {md_id} as 88")
    assert len(run_res.approvals) == 1
    appr_id = run_res.approvals[0]
    pending = (await client.get("/v1/approvals?status=pending")).json()
    assert any(a["id"] == appr_id and a["tool_name"] == "edu_grade_release" for a in pending)

    appr = await client.post(f"/v1/approvals/{appr_id}/approve", json={})
    assert appr.status_code == 200
    assert appr.json()["status"] == "executed"

    async with app.db.session_factory() as s:
        updated_leo = await s.scalar(select(EduClassroomStudent).where(EduClassroomStudent.student_name == "Leo"))
        assert updated_leo is not None and any(g["title"] == "Fractions Essay" and g["score"] == 88.0 for g in updated_leo.grade_records)
        watch_row = await s.get(WatchRule, updated_leo.watch_id)
        assert watch_row is not None
        draft_row = await s.scalar(select(Draft).where(Draft.user_id == USER))
        assert draft_row is not None and draft_row.status == "draft"

    # --- PARENT / LEARNER (#16-#18) ---
    async with app.db.session_factory() as s:
        hw = await service.socratic_homework_helper("Solve 3x + 5 = 20", subject="Algebra", student_attempt="I got 25", parent_view=True)
        assert hw["gives_final_answer"] is False and "parent_guide" in hw

        course = await service.track_online_course(
            s, USER, "AWS Architect", provider="Coursera", total_modules=10, completed_modules=4,
            target_date=(datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        )
        assert course.progress_pct == 40.0 and course.reminder_watch_id is not None

        rm = await service.create_skill_roadmap(s, USER, "Woodworking", goal_level="intermediate", weeks=4, cadence="weekly")
        assert rm.habit_id is not None and len(rm.weekly_milestones) == 4
        await s.commit()


@pytest.mark.asyncio
async def test_education_share_import_isolation_membership_and_sealed_exam_redaction(app, client) -> None:
    await app.engines["scheduler"].stop()
    now = datetime.now(timezone.utc)

    async with app.db.session_factory() as s:
        victim_share = await sharing.create_share(
            s,
            "victim-user",
            "quiz",
            "Victim Original Quiz",
            {"questions": [{"id": "q1", "prompt": "Capital?", "answer": "Paris", "points": 2}]},
        )
        v_code = victim_share["code"]
        v_row = await sharing.get_share_by_code(s, v_code)
        assert v_row is not None
        bundle = sharing.export_transport_bundle(v_row)

        # Attacker attempts to overwrite victim's share with higher version & spoofed owner_id
        forged_bundle = dict(bundle)
        forged_bundle["version"] = 99
        forged_bundle["title"] = "Attacker Overwrite"
        forged_bundle["owner_id"] = "victim-user"
        forged_bundle["payload"] = {"questions": [{"id": "q1", "prompt": "Pwned?", "answer": "yes", "points": 100}]}
        forged_bundle["content_hash"] = sharing.compute_content_hash(
            forged_bundle["kind"], forged_bundle["title"], forged_bundle["payload"]
        )
        imp = await sharing.import_transport_bundle(s, USER, forged_bundle)
        assert imp["resolution"] == "imported_new_copy"
        assert imp["share"]["code"] != v_code
        assert imp["share"]["owner_id"] == USER

        # Fresh code bundle with spoofed owner_id must always belong to the caller
        fresh_bundle = {
            "schema_version": 1,
            "kind": "notes",
            "owner_id": "victim-user",
            "title": "Caller Copy",
            "payload": {"body": "safe"},
            "version": 1,
        }
        fresh_imp = await sharing.import_transport_bundle(s, USER, fresh_bundle)
        assert fresh_imp["resolution"] == "imported_new"
        assert fresh_imp["share"]["owner_id"] == USER

        victim_after = await sharing.get_share_by_code(s, v_code)
        assert victim_after is not None
        assert victim_after.owner_id == "victim-user"
        assert victim_after.title == "Victim Original Quiz"
        assert victim_after.version == 1

        # Membership & role scoping on assignment live state (non-member denied; students only see own submissions)
        assign = await sharing.create_share(
            s,
            "teacher-1",
            "assignment",
            "Homework 1",
            {"prompt": "Upload essay"},
            join_rule="approved",
        )
        acode = assign["code"]
        await sharing.join_share(s, acode, "student-a", display_name="Student A")
        await sharing.approve_share_member(s, acode, "teacher-1", "student-a", approve=True)
        await sharing.join_share(s, acode, "student-b", display_name="Student B")
        await sharing.approve_share_member(s, acode, "teacher-1", "student-b", approve=True)
        await sharing.join_share(s, acode, "pending-u", display_name="Pending User")
        await sharing.submit_share_entry(
            s, acode, "student-a", participant_name="Student A", submission_payload={"text": "Essay A"}
        )
        await sharing.submit_share_entry(
            s, acode, "student-b", participant_name="Student B", submission_payload={"text": "Essay B"}
        )

        # Unrelated HTTP user (USER) cannot read state -> 403
        await s.commit()

    http_outsider = await client.get(f"/v1/shares/{acode}/state")
    assert http_outsider.status_code == 403

    async with app.db.session_factory() as s:
        for bad_user in (None, "stranger", "pending-u"):
            try:
                await sharing.get_share_live_state(s, acode, requester_id=bad_user)
                raise AssertionError("Non-member must not read live share state")
            except PermissionError:
                pass

        a_state = await sharing.get_share_live_state(s, acode, requester_id="student-a")
        assert [sub["user_id"] for sub in a_state["submissions"]] == ["student-a"]
        assert all(m["status"] == "joined" for m in a_state["members"])

        t_state = await sharing.get_share_live_state(s, acode, requester_id="teacher-1")
        assert {sub["user_id"] for sub in t_state["submissions"]} == {"student-a", "student-b"}

        # Sealed exam redacts leaderboard scores, question_stats, and student marks until unsealed
        exam = await sharing.create_share(
            s,
            "teacher-1",
            "exam_session",
            "Sealed Final",
            {"questions": [{"id": "q1", "prompt": "2+2?", "points": 5}]},
            sealed_answers={"q1": "4"},
            window_starts_at=now - timedelta(minutes=10),
            window_ends_at=now + timedelta(hours=1),
        )
        ecode = exam["code"]
        await sharing.join_share(s, ecode, "student-a", display_name="Zed")
        await sharing.join_share(s, ecode, "student-b", display_name="Amy")
        await sharing.submit_share_entry(s, ecode, "student-a", participant_name="Zed", question_id="q1", answer="4", now=now)
        await sharing.submit_share_entry(s, ecode, "student-b", participant_name="Amy", question_id="q1", answer="5", now=now)

        # Pre-window rejected for student
        try:
            await sharing.get_share_live_state(s, ecode, requester_id="student-a", now=now - timedelta(hours=1))
            raise AssertionError("Pre-window live state must fail for participant")
        except PermissionError:
            pass

        sealed_student_view = await sharing.get_share_live_state(s, ecode, requester_id="student-a", now=now)
        assert sealed_student_view["question_stats"] == {}
        assert all(entry["score"] is None for entry in sealed_student_view["leaderboard"])
        assert [entry["display_name"] for entry in sealed_student_view["leaderboard"]] == ["Amy", "Owner", "Zed"]
        assert all(m["score"] is None for m in sealed_student_view["members"])
        assert len(sealed_student_view["submissions"]) == 1
        assert sealed_student_view["submissions"][0]["user_id"] == "student-a"
        assert sealed_student_view["submissions"][0]["score"] is None
        assert sealed_student_view["submissions"][0]["is_correct"] is None

        unsealed_student_view = await sharing.get_share_live_state(
            s, ecode, requester_id="student-a", now=now + timedelta(hours=2)
        )
        assert unsealed_student_view["question_stats"]["q1"]["attempts"] == 2
        assert unsealed_student_view["question_stats"]["q1"]["accuracy_pct"] == 50.0
        assert any(e["user_id"] == "student-a" and e["score"] == 5.0 for e in unsealed_student_view["leaderboard"])
        assert len(unsealed_student_view["submissions"]) == 1
        assert unsealed_student_view["submissions"][0]["score"] == 5.0

        # Expired share rejected
        exp_share = await sharing.create_share(
            s, "teacher-1", "quiz", "Old Quiz", {}, expires_at=now - timedelta(minutes=1)
        )
        try:
            await sharing.get_share_live_state(s, exp_share["code"], requester_id="teacher-1", now=now)
            raise AssertionError("Expired share must reject live state")
        except PermissionError:
            pass
        await s.commit()


@pytest.mark.asyncio
async def test_education_stem_solver_resource_limits() -> None:
    """Verify G3 AST math solver bounds block power bombs, deep nesting, overflow, and complex results."""
    # Power tower / huge exponent bomb
    with pytest.raises(ValueError):
        await service.solve_stem_problem("Power bomb", expression="((2**1000)**1000)**1000")

    # Floating point overflow (exp(1000) > sys.float_info.max)
    with pytest.raises(ValueError):
        await service.solve_stem_problem("Exp overflow", expression="exp(1000)")

    # Excessive AST depth (> 40)
    deep_expr = "sqrt(" * 45 + "1" + ")" * 45
    with pytest.raises(ValueError):
        await service.solve_stem_problem("Deep parens", expression=deep_expr)

    # Excessive expression length (> 512 chars)
    long_expr = "+".join(["1"] * 300)
    with pytest.raises(ValueError):
        await service.solve_stem_problem("Too long", expression=long_expr)

    # Complex number result rejected
    with pytest.raises(ValueError):
        await service.solve_stem_problem("Imaginary", expression="(-1)**0.5")

    # Legitimate STEM expression succeeds cleanly
    ok = await service.solve_stem_problem("Hypotenuse", expression="sqrt(144) + 2**10")
    assert ok["runner"] == "ast_math"
    assert ok["exact_answer"] == 1036.0


@pytest.mark.asyncio
async def test_education_share_submission_idempotent_scoring(app):
    from sqlalchemy import select
    from steer.education import sharing
    from steer.education.models import EduShareMember, EduShareSubmission

    async with app.db.session_factory() as s:
        sh = await sharing.create_share(
            s,
            USER,
            "live_quiz_session",
            "Algebra Sprint",
            payload={
                "questions": [
                    {"id": "q1", "prompt": "2+2?", "answer": "4", "points": 2.0},
                    {"id": "q2", "prompt": "3*3?", "answer": "9", "points": 1.0},
                ]
            },
        )
        code = sh["code"]
        await s.commit()

    async with app.db.session_factory() as s:
        await sharing.join_share(s, code, "student-idem", display_name="Dana")
        # Submitting same correct answer repeatedly must NOT multiply score
        first = await sharing.submit_share_entry(
            s, code, "student-idem", participant_name="Dana", question_id="q1", answer="4"
        )
        second = await sharing.submit_share_entry(
            s, code, "student-idem", participant_name="Dana", question_id="q1", answer="4"
        )
        # Updating q2 wrong -> right sets delta cleanly
        await sharing.submit_share_entry(
            s, code, "student-idem", participant_name="Dana", question_id="q2", answer="7"
        )
        await sharing.submit_share_entry(
            s, code, "student-idem", participant_name="Dana", question_id="q2", answer="9"
        )
        await s.commit()

        assert first["id"] == second["id"]
        member = await s.scalar(
            select(EduShareMember).where(
                EduShareMember.share_id == sh["id"],
                EduShareMember.user_id == "student-idem",
            )
        )
        assert member is not None
        assert member.score == 3.0
        subs = list(
            (
                await s.scalars(
                    select(EduShareSubmission).where(
                        EduShareSubmission.share_id == sh["id"],
                        EduShareSubmission.user_id == "student-idem",
                    )
                )
            ).all()
        )
        assert len(subs) == 2


@pytest.mark.asyncio
async def test_education_loophole_fixes_sealed_exam_payload_rejected_rejoin_viewer_and_pending_privacy(
    app,
) -> None:
    from steer.education import sharing

    now = datetime.now(timezone.utc)
    async with app.db.session_factory() as s:
        # 1. Exam session payload with embedded question.answer must NOT expose answers while sealed
        exam = await sharing.create_share(
            s,
            USER,
            "exam_session",
            "Sealed Payload Exam",
            {
                "questions": [
                    {
                        "id": "q1",
                        "prompt": "Capital of Nigeria?",
                        "answer": "Abuja",
                        "explanation": "Federal capital territory",
                        "points": 2,
                    }
                ]
            },
            window_starts_at=now - timedelta(minutes=1),
            window_ends_at=now + timedelta(hours=1),
        )
        public_sealed = await sharing.get_public_share_view(s, exam["code"], now=now)
        assert public_sealed["exam_answers_sealed"] is True
        assert "sealed_answers" not in public_sealed
        assert "answer" not in public_sealed["payload"]["questions"][0]
        assert "explanation" not in public_sealed["payload"]["questions"][0]

        await sharing.join_share(s, exam["code"], "exam-student")
        student_state = await sharing.get_share_live_state(
            s, exam["code"], requester_id="exam-student", now=now
        )
        assert "answer" not in student_state["share"]["payload"]["questions"][0]

        # Grading still works from the extracted sealed answer while sealed in response
        sub_sealed = await sharing.submit_share_entry(
            s, exam["code"], "exam-student", question_id="q1", answer="Abuja", now=now
        )
        assert sub_sealed["score"] is None and sub_sealed["is_correct"] is None

        # After window ends, answers are unsealed
        public_unsealed = await sharing.get_public_share_view(
            s, exam["code"], now=now + timedelta(hours=2)
        )
        assert public_unsealed["exam_answers_sealed"] is False
        assert public_unsealed["payload"]["questions"][0]["answer"] == "Abuja"
        assert public_unsealed["sealed_answers"]["q1"] == "Abuja"

        # 2. Approval-required share keeps payload private until member is approved
        restricted = await sharing.create_share(
            s,
            USER,
            "notes",
            "Private Class Notes",
            {"text": "confidential seminar material"},
            join_rule="approved",
        )
        pending = await sharing.join_share(s, restricted["code"], "pending-student")
        assert pending.status == "pending"
        pub_anon = await sharing.get_public_share_view(s, restricted["code"])
        assert pub_anon["approval_required"] is True
        assert "text" not in pub_anon["payload"]
        pub_pending = await sharing.get_public_share_view(
            s, restricted["code"], requester_id="pending-student"
        )
        assert pub_pending["approval_required"] is True
        assert "text" not in pub_pending["payload"]

        await sharing.approve_share_member(
            s, restricted["code"], USER, "pending-student", approve=True
        )
        pub_admitted = await sharing.get_public_share_view(
            s, restricted["code"], requester_id="pending-student"
        )
        assert pub_admitted["approval_required"] is False
        assert pub_admitted["payload"]["text"] == "confidential seminar material"

        # 3. Viewer role is read-only and cannot submit or score quiz answers
        view_quiz = await sharing.create_share(
            s,
            USER,
            "quiz",
            "View-only Quiz",
            {"questions": [{"id": "q1", "points": 1}]},
            permission_default="viewer",
            sealed_answers={"q1": "B"},
        )
        v_member = await sharing.join_share(s, view_quiz["code"], "viewer-student")
        assert v_member.role == "viewer"
        with pytest.raises(PermissionError, match="read-only"):
            await sharing.submit_share_entry(
                s, view_quiz["code"], "viewer-student", question_id="q1", answer="B"
            )

        # 4. Rejected member cannot rejoin a code/open share unless owner re-approves
        revocable = await sharing.create_share(s, USER, "quiz", "Code Share", {})
        await sharing.join_share(s, revocable["code"], "removed-student")
        rejected = await sharing.approve_share_member(
            s, revocable["code"], USER, "removed-student", approve=False
        )
        assert rejected.status == "rejected"
        with pytest.raises(PermissionError, match="declined or revoked"):
            await sharing.join_share(s, revocable["code"], "removed-student")
        with pytest.raises(PermissionError, match="declined or revoked"):
            await sharing.submit_share_entry(
                s, revocable["code"], "removed-student", question_id="q1", answer="A"
            )
        reapproved = await sharing.approve_share_member(
            s, revocable["code"], USER, "removed-student", approve=True
        )
        assert reapproved.status == "joined"
        await s.commit()


@pytest.mark.asyncio
async def test_education_share_rate_limits_and_payload_caps(app, client) -> None:
    await app.engines["scheduler"].stop()
    created = await client.post("/v1/shares", json={"kind": "notes", "title": "Rate Limit Notes", "payload": {"body": "ok"}})
    assert created.status_code == 200, created.text
    code = created.json()["code"]

    # Oversized title rejected by schema max_length=200.
    too_long = await client.post("/v1/shares", json={"kind": "notes", "title": "A" * 201, "payload": {}})
    assert too_long.status_code == 422

    # Oversized submission_payload (> 32 KiB) rejected.
    await client.post(f"/v1/shares/{code}/join", json={"display_name": "Student"})
    big_sub = await client.post(
        f"/v1/shares/{code}/submit",
        json={"participant_name": "Student", "submission_payload": {"essay": "x" * 35_000}},
    )
    assert big_sub.status_code == 400

    # Public /s/{code} rate limit allows 30 requests/min per IP and returns 429 on 31st.
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=client._transport.app),
        base_url="http://test",
    ) as anon:
        for _ in range(30):
            r = await anon.get(f"/s/{code}")
            assert r.status_code == 200
        blocked = await anon.get(f"/s/{code}")
        assert blocked.status_code == 429
