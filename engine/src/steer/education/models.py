"""SQLAlchemy models for the education engine, sharing layer, and quiz builder."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

SHARE_KINDS = (
    "deck",
    "notes",
    "worksheet",
    "quiz",
    "live_quiz_session",
    "assignment",
    "project_board",
    "progress_summary",
    "exam_session",
    "lecture_relay",
    "hand_in",
    "classroom_broadcast",
    "study_circle",
    "shared_space",
)

SHARE_ROLES = ("owner", "editor", "viewer", "participant")
JOIN_RULES = ("open", "code", "approved")

_SEALED_QUESTION_KEYS = (
    "answer",
    "correct_answer",
    "correct_option",
    "correct_index",
    "solution",
    "explanation",
    "rubric",
    "marking_guide",
    "marking_notes",
)
_SEALED_PAYLOAD_KEYS = ("answers", "answer_key", "sealed_answers", "solutions", "rubric")


def sanitize_sealed_exam_payload(payload: dict[str, Any] | None) -> dict[str, Any]:
    """Return a copy of an exam payload with answer keys, explanations, and rubrics removed."""
    raw = dict(payload or {})
    for k in _SEALED_PAYLOAD_KEYS:
        raw.pop(k, None)
    questions = raw.get("questions")
    if isinstance(questions, list):
        clean_questions: list[Any] = []
        for q in questions:
            if isinstance(q, dict):
                cq = {k: v for k, v in q.items() if k not in _SEALED_QUESTION_KEYS}
                opts = cq.get("options")
                if isinstance(opts, list):
                    cq["options"] = [
                        {ok: ov for ok, ov in o.items() if ok not in ("is_correct", "correct")}
                        if isinstance(o, dict)
                        else o
                        for o in opts
                    ]
                clean_questions.append(cq)
            else:
                clean_questions.append(q)
        raw["questions"] = clean_questions
    return raw


class EduShare(Base):
    """Self-contained shareable educational object supporting link/QR, Wi-Fi, and Bluetooth JSON transport."""

    __tablename__ = "edu_shares"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True, nullable=False)
    owner_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    permission_default: Mapped[str] = mapped_column(String(24), default="participant", nullable=False)
    join_rule: Mapped[str] = mapped_column(String(24), default="code", nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    sealed_answers: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    window_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    window_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self, *, include_sealed: bool = False) -> dict[str, Any]:
        payload_out = (
            sanitize_sealed_exam_payload(self.payload)
            if (self.kind == "exam_session" and not include_sealed)
            else (self.payload or {})
        )
        out = {
            "id": self.id,
            "code": self.code,
            "owner_id": self.owner_id,
            "kind": self.kind,
            "title": self.title,
            "description": self.description,
            "permission_default": self.permission_default,
            "join_rule": self.join_rule,
            "version": self.version,
            "content_hash": self.content_hash,
            "payload": payload_out,
            "window_starts_at": self.window_starts_at.isoformat() if self.window_starts_at else None,
            "window_ends_at": self.window_ends_at.isoformat() if self.window_ends_at else None,
            "expires_at": self.expires_at.isoformat() if self.expires_at else None,
            "active": self.active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_sealed:
            out["sealed_answers"] = self.sealed_answers or {}
        return out


class EduShareMember(Base):
    """Participant or collaborator in an EduShare session."""

    __tablename__ = "edu_share_members"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    share_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(24), default="participant", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="joined", nullable=False)  # joined | pending | rejected
    private_progress: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self, *, include_private: bool = False) -> dict[str, Any]:
        out: dict[str, Any] = {
            "id": self.id,
            "share_id": self.share_id,
            "user_id": self.user_id,
            "display_name": self.display_name,
            "role": self.role,
            "status": self.status,
            "score": self.score,
            "joined_at": self.joined_at.isoformat() if self.joined_at else None,
        }
        if include_private:
            out["private_progress"] = self.private_progress or {}
        return out


class EduShareSubmission(Base):
    """Participant submission for live quizzes, hand-in shares, or offline exam sessions."""

    __tablename__ = "edu_share_submissions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    share_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    participant_name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), default="quiz_answer", nullable=False)
    question_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "share_id": self.share_id,
            "user_id": self.user_id,
            "participant_name": self.participant_name,
            "kind": self.kind,
            "question_id": self.question_id,
            "payload": self.payload or {},
            "score": self.score,
            "is_correct": self.is_correct,
            "feedback": self.feedback,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class EduQuiz(Base):
    """Multi-type quiz with deterministic and rubric-based marking support."""

    __tablename__ = "edu_quizzes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    subject: Mapped[str | None] = mapped_column(String(120), nullable=True)
    difficulty: Mapped[str] = mapped_column(String(24), default="medium", nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), default="notes", nullable=False)
    source_ref: Mapped[str | None] = mapped_column(String(64), nullable=True)
    timed_seconds_per_round: Mapped[int | None] = mapped_column(Integer, nullable=True)
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    weak_topics_targeted: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    worksheet_doc_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self, *, hide_answers: bool = False) -> dict[str, Any]:
        qs = []
        for q in self.questions or []:
            if hide_answers:
                qs.append({k: v for k, v in q.items() if k not in ("answer", "rubric", "explanation")})
            else:
                qs.append(dict(q))
        return {
            "id": self.id,
            "title": self.title,
            "subject": self.subject,
            "difficulty": self.difficulty,
            "source_type": self.source_type,
            "source_ref": self.source_ref,
            "timed_seconds_per_round": self.timed_seconds_per_round,
            "questions": qs,
            "weak_topics_targeted": self.weak_topics_targeted or [],
            "worksheet_doc_id": self.worksheet_doc_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class EduQuizAttempt(Base):
    """Marked attempt on an EduQuiz."""

    __tablename__ = "edu_quiz_attempts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    quiz_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    answers: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    marked_items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    total_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    weak_topics: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "quiz_id": self.quiz_id,
            "total_score": self.total_score,
            "max_score": self.max_score,
            "percentage": self.percentage,
            "weak_topics": self.weak_topics or [],
            "marked_items": self.marked_items or [],
            "duration_seconds": self.duration_seconds,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class EduCourse(Base):
    """Academic course, online course, certification, or language track."""

    __tablename__ = "edu_courses"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    provider: Mapped[str | None] = mapped_column(String(120), nullable=True)
    subject: Mapped[str | None] = mapped_column(String(120), nullable=True)
    kind: Mapped[str] = mapped_column(String(32), default="online_course", nullable=False)
    target_language: Mapped[str | None] = mapped_column(String(48), nullable=True)
    total_modules: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    completed_modules: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    progress_pct: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    target_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reminder_watch_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    deck_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "provider": self.provider,
            "subject": self.subject,
            "kind": self.kind,
            "target_language": self.target_language,
            "total_modules": self.total_modules,
            "completed_modules": self.completed_modules,
            "progress_pct": self.progress_pct,
            "target_date": self.target_date.isoformat() if self.target_date else None,
            "reminder_watch_id": self.reminder_watch_id,
            "deck_id": self.deck_id,
            "metadata": self.metadata_json or {},
            "status": self.status,
        }


class EduAssignment(Base):
    """Planned assignment with backward-scheduled milestones around calendar events."""

    __tablename__ = "edu_assignments"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    course_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    brief: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    milestones: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    rubric: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    watch_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="planned", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "course_id": self.course_id,
            "title": self.title,
            "brief": self.brief,
            "due_at": self.due_at.isoformat() if self.due_at else None,
            "milestones": self.milestones or [],
            "rubric": self.rubric or {},
            "watch_id": self.watch_id,
            "status": self.status,
        }


class EduLessonPlan(Base):
    """Teacher lesson plan, differentiated worksheet set, and timetable/cover slot."""

    __tablename__ = "edu_lesson_plans"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    subject: Mapped[str | None] = mapped_column(String(120), nullable=True)
    grade_level: Mapped[str | None] = mapped_column(String(64), nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    objectives: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    activities: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    materials: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    differentiated_worksheets: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    calendar_event_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    cover_teacher: Mapped[str | None] = mapped_column(String(120), nullable=True)
    template_doc_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "subject": self.subject,
            "grade_level": self.grade_level,
            "duration_minutes": self.duration_minutes,
            "objectives": self.objectives or [],
            "activities": self.activities or [],
            "materials": self.materials or [],
            "differentiated_worksheets": self.differentiated_worksheets or {},
            "scheduled_at": self.scheduled_at.isoformat() if self.scheduled_at else None,
            "calendar_event_id": self.calendar_event_id,
            "cover_teacher": self.cover_teacher,
            "template_doc_id": self.template_doc_id,
        }


class EduClassroomStudent(Base):
    """Teacher gradebook & attendance record per student with falling-behind detection."""

    __tablename__ = "edu_classroom_students"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    teacher_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    class_name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    student_name: Mapped[str] = mapped_column(String(160), nullable=False)
    parent_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    parent_contact: Mapped[str | None] = mapped_column(String(200), nullable=True)
    attendance_records: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    grade_records: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    attendance_rate_pct: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    average_grade_pct: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    falling_behind: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    watch_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "class_name": self.class_name,
            "student_name": self.student_name,
            "parent_name": self.parent_name,
            "parent_contact": self.parent_contact,
            "attendance_records": self.attendance_records or [],
            "grade_records": self.grade_records or [],
            "attendance_rate_pct": self.attendance_rate_pct,
            "average_grade_pct": self.average_grade_pct,
            "falling_behind": self.falling_behind,
            "watch_id": self.watch_id,
        }


class EduMarkingDraft(Base):
    """Rubric-marked feedback draft waiting for teacher APPROVAL before grade release."""

    __tablename__ = "edu_marking_drafts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    teacher_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    student_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    student_name: Mapped[str] = mapped_column(String(160), nullable=False)
    assignment_title: Mapped[str] = mapped_column(String(200), nullable=False)
    submission_text: Mapped[str] = mapped_column(Text, nullable=False)
    rubric: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    suggested_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_score: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    feedback_draft: Mapped[str] = mapped_column(Text, nullable=False)
    criterion_breakdown: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False)  # draft | approved_and_released
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "student_id": self.student_id,
            "student_name": self.student_name,
            "assignment_title": self.assignment_title,
            "suggested_score": self.suggested_score,
            "max_score": self.max_score,
            "feedback_draft": self.feedback_draft,
            "criterion_breakdown": self.criterion_breakdown or [],
            "status": self.status,
            "released_at": self.released_at.isoformat() if self.released_at else None,
        }


class EduSkillRoadmap(Base):
    """Skill/trade learning roadmap linked to weekly habit check-ins."""

    __tablename__ = "edu_skill_roadmaps"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    skill_name: Mapped[str] = mapped_column(String(200), nullable=False)
    goal_level: Mapped[str] = mapped_column(String(80), default="intermediate", nullable=False)
    weeks: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    weekly_milestones: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    habit_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    current_week: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "skill_name": self.skill_name,
            "goal_level": self.goal_level,
            "weeks": self.weeks,
            "weekly_milestones": self.weekly_milestones or [],
            "habit_id": self.habit_id,
            "current_week": self.current_week,
        }


class EduLearningGoal(Base):
    """Day-by-day learning goal linking course details, syllabus, resources, and task plan."""

    __tablename__ = "edu_learning_goals"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    goal: Mapped[str] = mapped_column(String(240), nullable=False)
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    course: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    resources: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    plan: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        from datetime import timezone
        now_dt = utcnow()
        target_dt = self.deadline if self.deadline.tzinfo else self.deadline.replace(tzinfo=timezone.utc)
        days_left = max(0, (target_dt.date() - now_dt.date()).days)
        milestones = (self.plan or {}).get("milestones", [])
        total_tasks = len(milestones)
        completed_tasks = sum(1 for m in milestones if m.get("status") == "done")
        overdue_tasks = sum(
            1 for m in milestones
            if m.get("status") != "done" and m.get("date") and m.get("date") < now_dt.date().isoformat()
        )
        pct = round((completed_tasks / total_tasks * 100), 1) if total_tasks > 0 else 0.0
        if completed_tasks == total_tasks and total_tasks > 0:
            pace = "completed"
        elif overdue_tasks > 0:
            pace = "behind"
        else:
            pace = "on_track"

        return {
            "id": self.id,
            "goal": self.goal,
            "deadline": self.deadline.isoformat(),
            "days_left": days_left,
            "course": self.course or {},
            "resources": self.resources or [],
            "plan": self.plan or {},
            "status": self.status,
            "progress": {
                "total_tasks": total_tasks,
                "completed_tasks": completed_tasks,
                "overdue_tasks": overdue_tasks,
                "completion_pct": pct,
                "pace_status": pace,
                "on_track": (overdue_tasks == 0),
            },
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
