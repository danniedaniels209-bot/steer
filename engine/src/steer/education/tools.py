"""Agent tools for steer.education (edu_* and edu_quiz_*)."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import quizzes, service, sharing


def _base_url(ctx: ToolContext) -> str | None:
    return getattr(ctx.app.settings, "public_base_url", None)


def register_tools(registry: ToolRegistry, app: Any) -> None:
    def tool(name: str, desc: str, schema: dict[str, Any], *, permission: Permission = Permission.AUTO, summarize=None):
        kwargs: dict[str, Any] = {"permission": permission, "engine": "education"}
        if summarize is not None:
            kwargs["summarize"] = summarize
        return registry.tool(name, desc, {"type": "object", **schema}, **kwargs)

    # ----- Sharing layer -----
    @tool(
        "edu_share_create",
        "Share a deck, notes, worksheet, quiz, live quiz, assignment, project board, read-only progress summary, exam, lecture relay or hand-in. Returns a 6-character code, link and QR payload.",
        {
            "properties": {
                "kind": {"type": "string"},
                "title": {"type": "string"},
                "payload": {"type": "object"},
                "description": {"type": "string"},
                "permission_default": {"type": "string", "enum": ["editor", "viewer", "participant"]},
                "join_rule": {"type": "string", "enum": ["open", "code", "approved"]},
                "sealed_answers": {"type": "object"},
                "window_starts_at": {"type": "string"},
                "window_ends_at": {"type": "string"},
                "expires_at": {"type": "string"},
            },
            "required": ["kind", "title"],
        },
    )
    async def edu_share_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await sharing.create_share(
                ctx.session,
                ctx.user_id,
                str(args["kind"]),
                str(args["title"]),
                dict(args.get("payload") or {}),
                description=args.get("description"),
                permission_default=str(args.get("permission_default") or "participant"),
                join_rule=str(args.get("join_rule") or "code"),
                sealed_answers=args.get("sealed_answers"),
                window_starts_at=args.get("window_starts_at"),
                window_ends_at=args.get("window_ends_at"),
                expires_at=args.get("expires_at"),
                base_url=_base_url(ctx),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_share_state",
        "Get the live state of a share by code: leaderboard, per-question stats, group weak-topic heat map, submissions.",
        {"properties": {"code": {"type": "string"}}, "required": ["code"]},
    )
    async def edu_share_state(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await sharing.get_share_live_state(ctx.session, str(args["code"]), requester_id=ctx.user_id)
        except (LookupError, PermissionError) as exc:
            raise ToolInputError(str(exc)) from exc

    # ----- Quiz builder -----
    @tool(
        "edu_quiz_create",
        "Build a quiz (mcq, true_false, fill_blank, matching, ordering, short_answer, image_based) from notes, a document or an OCR scan. Targets the user's weak study topics.",
        {
            "properties": {
                "title": {"type": "string"},
                "subject": {"type": "string"},
                "notes": {"type": "string"},
                "document_id": {"type": "string"},
                "ocr_scan_id": {"type": "string"},
                "question_types": {"type": "array", "items": {"type": "string"}},
                "num_questions": {"type": "integer", "minimum": 1, "maximum": 30},
                "difficulty": {"type": "string"},
                "timed_seconds_per_round": {"type": "integer", "minimum": 5, "maximum": 3600},
            },
            "required": ["title"],
        },
    )
    async def edu_quiz_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            q = await quizzes.create_quiz(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                subject=args.get("subject"),
                notes=args.get("notes"),
                document_id=args.get("document_id"),
                ocr_scan_id=args.get("ocr_scan_id"),
                question_types=args.get("question_types"),
                num_questions=int(args.get("num_questions") or 6),
                difficulty=str(args.get("difficulty") or "adaptive"),
                timed_seconds_per_round=args.get("timed_seconds_per_round", 45),
                gateway=ctx.app.gateway if ctx.app else None,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"quiz": q.to_dict(hide_answers=True)}

    @tool(
        "edu_quiz_mark",
        "Mark answers for a quiz. Objective types are marked by code; short answers against the rubric.",
        {
            "properties": {
                "quiz_id": {"type": "string"},
                "answers": {"type": "object", "description": "question_id -> answer"},
                "duration_seconds": {"type": "integer"},
            },
            "required": ["quiz_id", "answers"],
        },
    )
    async def edu_quiz_mark(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            att = await quizzes.mark_quiz_attempt(
                ctx.session,
                ctx.user_id,
                str(args["quiz_id"]),
                dict(args.get("answers") or {}),
                duration_seconds=args.get("duration_seconds"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"attempt": att.to_dict()}

    @tool(
        "edu_quiz_export_worksheet",
        "Export a quiz to a printable worksheet (optionally with answer key) via templates.",
        {"properties": {"quiz_id": {"type": "string"}, "include_answer_key": {"type": "boolean"}}, "required": ["quiz_id"]},
    )
    async def edu_quiz_export_worksheet(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await quizzes.export_quiz_to_worksheet(
                ctx.session, ctx.user_id, str(args["quiz_id"]), include_answer_key=bool(args.get("include_answer_key", True))
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    # ----- Student -----
    @tool(
        "edu_lecture_capture",
        "Turn a lecture (transcript text or an uploaded audio/document id) into notes, key terms, review questions and a study deck.",
        {
            "properties": {
                "title": {"type": "string"},
                "subject": {"type": "string"},
                "document_id": {"type": "string"},
                "transcript_text": {"type": "string"},
            },
            "required": ["title"],
        },
    )
    async def edu_lecture_capture(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.capture_lecture(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                subject=args.get("subject"),
                document_id=args.get("document_id"),
                transcript_text=args.get("transcript_text"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_textbook_tutor",
        "Explain a question about an uploaded chapter at a chosen level, with practice problems.",
        {
            "properties": {
                "question": {"type": "string"},
                "document_id": {"type": "string"},
                "chapter_text": {"type": "string"},
                "level": {"type": "string", "enum": ["beginner", "intermediate", "advanced"]},
            },
            "required": ["question"],
        },
    )
    async def edu_textbook_tutor(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.tutor_textbook(
                ctx.session,
                ctx.user_id,
                str(args["question"]),
                document_id=args.get("document_id"),
                chapter_text=args.get("chapter_text"),
                level=str(args.get("level") or "intermediate"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_assignment_plan",
        "Plan an assignment backwards from its deadline around calendar events; creates step tasks and a deadline watcher.",
        {
            "properties": {
                "title": {"type": "string"},
                "due_at": {"type": "string"},
                "brief": {"type": "string"},
                "course_id": {"type": "string"},
                "step_names": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["title", "due_at"],
        },
    )
    async def edu_assignment_plan(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.plan_assignment(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                str(args["due_at"]),
                brief=args.get("brief"),
                course_id=args.get("course_id"),
                step_names=args.get("step_names"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_essay_coach",
        "Essay outline, structure feedback and DOI citation checks. Paraphrases ONLY the user's own text.",
        {
            "properties": {
                "topic": {"type": "string"},
                "outline_or_draft": {"type": "string"},
                "user_own_text_to_paraphrase": {"type": "string"},
                "paraphrase_requested": {"type": "boolean"},
                "dois": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["topic"],
        },
    )
    async def edu_essay_coach(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.coach_essay(
                ctx.session,
                ctx.user_id,
                str(args["topic"]),
                outline_or_draft=args.get("outline_or_draft"),
                user_own_text_to_paraphrase=args.get("user_own_text_to_paraphrase"),
                paraphrase_requested=bool(args.get("paraphrase_requested", False)),
                dois=args.get("dois"),
                connectors=ctx.app.engines.get("connectors"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_stem_solve",
        "Solve a maths/science calculation step by step with an exact computed answer.",
        {
            "properties": {
                "problem": {"type": "string"},
                "expression": {"type": "string", "description": "e.g. (3.2*9.81)**2 / 2"},
                "python_code": {"type": "string", "description": "Optional code that sets `result`."},
            },
            "required": ["problem"],
        },
    )
    async def edu_stem_solve(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.solve_stem_problem(
                str(args["problem"]),
                expression=args.get("expression"),
                python_code=args.get("python_code"),
                coderun=ctx.app.engines.get("coderun"),
            )
        except (ValueError, SyntaxError, ZeroDivisionError) as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_past_paper",
        "Create a timed mock from a past paper, or mark answers for an existing mock and add weak topics to a study deck.",
        {
            "properties": {
                "title": {"type": "string"},
                "document_id": {"type": "string"},
                "paper_text": {"type": "string"},
                "quiz_id": {"type": "string"},
                "student_answers": {"type": "object"},
                "deck_id": {"type": "string"},
            },
            "required": ["title"],
        },
    )
    async def edu_past_paper(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.practice_past_paper(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                document_id=args.get("document_id"),
                paper_text=args.get("paper_text"),
                quiz_id=args.get("quiz_id"),
                student_answers=args.get("student_answers"),
                deck_id=args.get("deck_id"),
                gateway=ctx.app.gateway,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_group_study",
        "Start a group study circle (shared deck) or a group project board with tasks split between members.",
        {
            "properties": {
                "title": {"type": "string"},
                "members": {"type": "array", "items": {"type": "string"}},
                "tasks_to_split": {"type": "array", "items": {"type": "string"}},
                "due_at": {"type": "string"},
                "deck_id": {"type": "string"},
            },
            "required": ["title"],
        },
    )
    async def edu_group_study(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.create_group_study_project(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                members=args.get("members"),
                tasks_to_split=args.get("tasks_to_split"),
                due_at=args.get("due_at"),
                deck_id=args.get("deck_id"),
                base_url=_base_url(ctx),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_language",
        "Language learning: vocabulary deck from text or pairs, pronunciation score from a transcript, translation.",
        {
            "properties": {
                "target_language": {"type": "string"},
                "source_text": {"type": "string"},
                "vocab_pairs": {"type": "array", "items": {"type": "object"}},
                "expected_phrase": {"type": "string"},
                "spoken_transcript": {"type": "string"},
                "text_to_translate": {"type": "string"},
            },
            "required": ["target_language"],
        },
    )
    async def edu_language(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        return await service.language_learning_helper(
            ctx.session,
            ctx.user_id,
            str(args["target_language"]),
            source_text=args.get("source_text"),
            vocab_pairs=args.get("vocab_pairs"),
            expected_phrase=args.get("expected_phrase"),
            spoken_transcript=args.get("spoken_transcript"),
            text_to_translate=args.get("text_to_translate"),
            gateway=ctx.app.gateway,
        )

    @tool(
        "edu_research_citations",
        "Search academic papers and return a citation list in APA, MLA or Harvard (formatted by code).",
        {
            "properties": {
                "query": {"type": "string"},
                "style": {"type": "string", "enum": ["apa", "mla", "harvard"]},
                "limit": {"type": "integer", "minimum": 1, "maximum": 20},
            },
            "required": ["query"],
        },
    )
    async def edu_research_citations(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.research_assistant(
                str(args["query"]),
                style=str(args.get("style") or "apa"),
                limit=int(args.get("limit") or 5),
                connectors=ctx.app.engines.get("connectors"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    # ----- Teacher -----
    @tool(
        "edu_lesson_plan",
        "Create a lesson plan: objectives, timed activities and materials.",
        {
            "properties": {
                "title": {"type": "string"},
                "subject": {"type": "string"},
                "grade_level": {"type": "string"},
                "duration_minutes": {"type": "integer", "minimum": 20, "maximum": 240},
            },
            "required": ["title"],
        },
    )
    async def edu_lesson_plan(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            plan = await service.create_lesson_plan(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                subject=args.get("subject"),
                grade_level=str(args.get("grade_level") or "Grade 10"),
                duration_minutes=int(args.get("duration_minutes") or 60),
                gateway=ctx.app.gateway if ctx.app else None,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"lesson_plan": plan.to_dict()}

    @tool(
        "edu_worksheet",
        "Generate a differentiated worksheet (foundation, core, extension) with an answer key.",
        {
            "properties": {
                "topic": {"type": "string"},
                "subject": {"type": "string"},
                "grade_level": {"type": "string"},
                "lesson_id": {"type": "string"},
            },
            "required": ["topic"],
        },
    )
    async def edu_worksheet(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.generate_differentiated_worksheet(
                ctx.session,
                ctx.user_id,
                str(args["topic"]),
                subject=args.get("subject"),
                grade_level=str(args.get("grade_level") or "Grade 10"),
                lesson_id=args.get("lesson_id"),
                gateway=ctx.app.gateway if ctx.app else None,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_marking_draft",
        "Draft rubric-based marking feedback and a suggested score for the teacher to review. Does not release grades.",
        {
            "properties": {
                "student_name": {"type": "string"},
                "assignment_title": {"type": "string"},
                "submission_text": {"type": "string"},
                "rubric": {"type": "object"},
                "student_id": {"type": "string"},
                "max_score": {"type": "number"},
            },
            "required": ["student_name", "assignment_title", "submission_text"],
        },
    )
    async def edu_marking_draft(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            d = await service.draft_marking_feedback(
                ctx.session,
                ctx.user_id,
                student_name=str(args["student_name"]),
                assignment_title=str(args["assignment_title"]),
                submission_text=str(args["submission_text"]),
                rubric=args.get("rubric"),
                student_id=args.get("student_id"),
                max_score=float(args.get("max_score") or 100.0),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"marking_draft": d.to_dict()}

    @tool(
        "edu_grade_release",
        "Release a marked grade into the gradebook. Always waits for the teacher's approval.",
        {
            "properties": {
                "marking_draft_id": {"type": "string"},
                "final_score": {"type": "number"},
                "final_feedback": {"type": "string"},
            },
            "required": ["marking_draft_id"],
        },
        permission=Permission.APPROVAL,
        summarize=lambda a: f"Release grade for marking draft {a.get('marking_draft_id')}"
        + (f" (score {a.get('final_score')})" if a.get("final_score") is not None else ""),
    )
    async def edu_grade_release(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.release_marked_grade(
                ctx.session,
                ctx.user_id,
                str(args["marking_draft_id"]),
                final_score=args.get("final_score"),
                final_feedback=args.get("final_feedback"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_gradebook_record",
        "Record attendance and/or a grade for a student; flags students falling behind with a watcher.",
        {
            "properties": {
                "class_name": {"type": "string"},
                "student_name": {"type": "string"},
                "parent_name": {"type": "string"},
                "parent_contact": {"type": "string"},
                "attendance_status": {"type": "string", "enum": ["present", "absent", "late", "excused"]},
                "attendance_date": {"type": "string"},
                "grade_title": {"type": "string"},
                "score": {"type": "number"},
                "max_score": {"type": "number"},
            },
            "required": ["class_name", "student_name"],
        },
    )
    async def edu_gradebook_record(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            st = await service.record_student_attendance_and_grade(
                ctx.session,
                ctx.user_id,
                class_name=str(args["class_name"]),
                student_name=str(args["student_name"]),
                parent_name=args.get("parent_name"),
                parent_contact=args.get("parent_contact"),
                attendance_status=args.get("attendance_status"),
                attendance_date=args.get("attendance_date"),
                grade_title=args.get("grade_title"),
                score=args.get("score"),
                max_score=float(args.get("max_score") or 100.0),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"student": st.to_dict()}

    @tool(
        "edu_parent_message_draft",
        "Draft a progress message to a student's parent into message drafts. Sending needs message_send approval.",
        {
            "properties": {
                "student_id": {"type": "string"},
                "note": {"type": "string"},
                "channel": {"type": "string", "enum": ["email", "sms", "telegram", "note"]},
            },
            "required": ["student_id"],
        },
    )
    async def edu_parent_message_draft(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.draft_parent_communication(
                ctx.session, ctx.user_id, str(args["student_id"]), note=args.get("note"), channel=str(args.get("channel") or "email")
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_timetable_slot",
        "Schedule a lesson or cover slot on the calendar; refuses clashes unless allow_conflicts is true.",
        {
            "properties": {
                "title": {"type": "string"},
                "starts_at": {"type": "string"},
                "ends_at": {"type": "string"},
                "lesson_id": {"type": "string"},
                "location": {"type": "string"},
                "cover_teacher": {"type": "string"},
                "notes": {"type": "string"},
                "allow_conflicts": {"type": "boolean"},
            },
            "required": ["title", "starts_at", "ends_at"],
        },
    )
    async def edu_timetable_slot(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.plan_timetable_or_cover(
                ctx.session,
                ctx.user_id,
                str(args["title"]),
                str(args["starts_at"]),
                str(args["ends_at"]),
                lesson_id=args.get("lesson_id"),
                location=args.get("location"),
                cover_teacher=args.get("cover_teacher"),
                notes=args.get("notes"),
                allow_conflicts=bool(args.get("allow_conflicts", False)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    # ----- Parent / learner -----
    @tool(
        "edu_homework_helper",
        "Help with homework by guiding, not giving the answer. parent_view=true adds a coaching guide for the parent.",
        {
            "properties": {
                "question": {"type": "string"},
                "subject": {"type": "string"},
                "student_attempt": {"type": "string"},
                "parent_view": {"type": "boolean"},
            },
            "required": ["question"],
        },
    )
    async def edu_homework_helper(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.socratic_homework_helper(
                str(args["question"]),
                subject=args.get("subject"),
                student_attempt=args.get("student_attempt"),
                parent_view=bool(args.get("parent_view", False)),
                gateway=ctx.app.gateway,
                user_id=ctx.user_id,
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_course_track",
        "Add or update an online course / certification with module progress and weekly study reminders.",
        {
            "properties": {
                "course_id": {"type": "string"},
                "title": {"type": "string"},
                "provider": {"type": "string"},
                "subject": {"type": "string"},
                "kind": {"type": "string", "enum": ["online_course", "certification", "degree_module", "language"]},
                "total_modules": {"type": "integer", "minimum": 1},
                "completed_modules": {"type": "integer", "minimum": 0},
                "target_date": {"type": "string"},
            },
        },
    )
    async def edu_course_track(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            c = await service.track_online_course(
                ctx.session,
                ctx.user_id,
                args.get("title"),
                provider=args.get("provider"),
                subject=args.get("subject"),
                kind=str(args.get("kind") or "online_course"),
                total_modules=args.get("total_modules"),
                completed_modules=args.get("completed_modules"),
                target_date=args.get("target_date"),
                course_id=args.get("course_id"),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"course": c.to_dict()}

    @tool(
        "edu_skill_roadmap",
        "Create a week-by-week roadmap for learning a trade or tool, with a habit check-in.",
        {
            "properties": {
                "skill_name": {"type": "string"},
                "goal_level": {"type": "string"},
                "weeks": {"type": "integer", "minimum": 1, "maximum": 52},
                "cadence": {"type": "string", "enum": ["daily", "weekly"]},
                "target_per_period": {"type": "integer", "minimum": 1, "maximum": 14},
            },
            "required": ["skill_name"],
        },
    )
    async def edu_skill_roadmap(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            r = await service.create_skill_roadmap(
                ctx.session,
                ctx.user_id,
                str(args["skill_name"]),
                goal_level=str(args.get("goal_level") or "intermediate"),
                weeks=int(args.get("weeks") or 6),
                cadence=str(args.get("cadence") or "weekly"),
                target_per_period=int(args.get("target_per_period") or 3),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"roadmap": r.to_dict()}


    # ----- Learning Goals & YouTube Transcripts -----
    @tool(
        "edu_goal_create",
        "Create a structured learning goal (e.g. 'Pass ICAN Skills exam', 'Learn Python basics') with a deadline ('2026-12-31' or 'in 30 days'), course details, syllabus, and study resources (books, notes, PDFs, YouTube URLs). Automatically builds a day-by-day study schedule and adds daily tasks with due dates to the user's task list.",
        {
            "properties": {
                "goal": {"type": "string"},
                "deadline": {"type": "string"},
                "course": {"type": "object"},
                "resources": {"type": "array", "items": {"type": "object"}},
                "target_daily_minutes": {"type": "integer", "minimum": 15, "maximum": 480},
                "schedule_study_blocks": {"type": "boolean"},
            },
            "required": ["goal", "deadline"],
        },
    )
    async def edu_goal_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            g = await service.create_learning_goal(
                ctx.session,
                ctx.user_id,
                str(args["goal"]),
                str(args["deadline"]),
                course=args.get("course"),
                resources=args.get("resources"),
                target_daily_minutes=int(args.get("target_daily_minutes") or 45),
                schedule_study_blocks=bool(args.get("schedule_study_blocks", False)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"goal": g.to_dict()}

    @tool(
        "edu_goal_plan",
        "Get the full day-by-day study schedule, linked resources, milestone tasks, and calendar events for a learning goal.",
        {
            "properties": {
                "goal_id": {"type": "string"},
            },
            "required": ["goal_id"],
        },
    )
    async def edu_goal_plan(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            g = await service.get_learning_goal(ctx.session, ctx.user_id, str(args["goal_id"]))
        except LookupError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"goal": g.to_dict()}

    @tool(
        "edu_goal_progress",
        "Check progress on a learning goal: completed tasks, overdue items, days left, completion percentage, next upcoming task, and pace status (on track or behind).",
        {
            "properties": {
                "goal_id": {"type": "string"},
            },
            "required": ["goal_id"],
        },
    )
    async def edu_goal_progress(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.get_goal_progress(ctx.session, ctx.user_id, str(args["goal_id"]))
        except LookupError as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_goal_replan",
        "Re-plan a learning goal when tasks are missed or overdue. Automatically re-distributes remaining study milestones across the available days before the deadline and updates task due dates. Approval not needed: changes only the user's own plan.",
        {
            "properties": {
                "goal_id": {"type": "string"},
                "new_deadline": {"type": "string"},
            },
            "required": ["goal_id"],
        },
    )
    async def edu_goal_replan(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            return await service.replan_learning_goal(
                ctx.session,
                ctx.user_id,
                str(args["goal_id"]),
                new_deadline=args.get("new_deadline"),
            )
        except (LookupError, ValueError) as exc:
            raise ToolInputError(str(exc)) from exc

    @tool(
        "edu_youtube_transcript",
        "Fetch public captions and timestamped transcript for a YouTube video URL. Captions only (never downloads video or audio). When a YouTube link is posted in STEER chat, fetch this automatically to summarize, generate study notes, flashcards or quizzes.",
        {
            "properties": {
                "url": {"type": "string"},
                "languages": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["url"],
        },
    )
    async def edu_youtube_transcript(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        from .youtube import get_youtube_transcript

        try:
            return await get_youtube_transcript(str(args["url"]), languages=args.get("languages"))
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc
