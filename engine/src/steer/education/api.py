"""FastAPI routes: public share view (/s/{code}), share API (/v1/shares), quizzes and education (/v1/education)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.people.engine import RateLimiter

from . import quizzes, service, sharing

router = APIRouter(tags=["education"])
_share_limiter = RateLimiter()


def _rate_limit(app: AppContext, key: str, action: str, limit: int, window: int = 60) -> None:
    edu = app.engines.get("education") if hasattr(app, "engines") else None
    limiter = getattr(edu, "share_limiter", None)
    if limiter is None:
        if edu is not None:
            limiter = RateLimiter()
            edu.share_limiter = limiter
        else:
            limiter = _share_limiter
    limiter.check(key, action, limit, window)


def _base(app: AppContext) -> str | None:
    return getattr(app.settings, "public_base_url", None)


def _http(exc: Exception) -> HTTPException:
    if isinstance(exc, LookupError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, PermissionError):
        return HTTPException(status_code=403, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


# ---------- public (no auth) ----------


@router.get("/s/{code}")
async def public_share_view(
    code: str,
    request: Request,
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    ip = request.client.host if request.client else "unknown"
    _rate_limit(app, f"ip:{ip}", "public-share-view", 30, 60)
    try:
        view = await sharing.get_public_share_view(s, code, base_url=_base(app))
    except (LookupError, PermissionError) as exc:
        raise _http(exc) from exc
    view.pop("owner_id", None)
    return view


# ---------- shares (auth) ----------


class ShareCreateIn(BaseModel):
    kind: str
    title: str = Field(..., min_length=1, max_length=200)
    payload: dict[str, Any] = Field(default_factory=dict)
    description: str | None = Field(default=None, max_length=1000)
    permission_default: str = "participant"
    join_rule: str = "code"
    sealed_answers: dict[str, Any] | None = None
    window_starts_at: str | None = None
    window_ends_at: str | None = None
    expires_at: str | None = None


class ShareJoinIn(BaseModel):
    display_name: str = Field(default="Participant", max_length=80)


class ShareApproveIn(BaseModel):
    user_id: str = Field(..., max_length=64)
    approve: bool = True


class ShareUpdateIn(BaseModel):
    payload_patch: dict[str, Any] | None = None
    append_relay_chunk: str | None = Field(default=None, max_length=16000)
    study_circle_progress: dict[str, Any] | None = None


class ShareSubmitIn(BaseModel):
    participant_name: str = Field(default="Participant", max_length=80)
    question_id: str | None = Field(default=None, max_length=64)
    answer: Any = None
    submission_payload: dict[str, Any] | None = None


class ShareImportIn(BaseModel):
    bundle: dict[str, Any]


@router.post("/v1/shares")
async def create_share_route(body: ShareCreateIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-create", 20, 60)
    try:
        res = await sharing.create_share(
            s, user, body.kind, body.title, body.payload,
            description=body.description, permission_default=body.permission_default, join_rule=body.join_rule,
            sealed_answers=body.sealed_answers, window_starts_at=body.window_starts_at,
            window_ends_at=body.window_ends_at, expires_at=body.expires_at, base_url=_base(app),
        )
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.post("/v1/shares/import")
async def import_share_route(body: ShareImportIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-import", 30, 60)
    try:
        res = await sharing.import_transport_bundle(s, user, body.bundle, base_url=_base(app))
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.get("/v1/shares/{code}/bundle")
async def export_share_bundle_route(code: str, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-export", 30, 60)
    share = await sharing.get_share_by_code(s, code)
    if share is None:
        raise HTTPException(status_code=404, detail="Share not found")
    if share.owner_id != user:
        raise HTTPException(status_code=403, detail="Only the owner can export the transport bundle")
    try:
        return sharing.export_transport_bundle(share, base_url=_base(app))
    except ValueError as exc:
        raise _http(exc) from exc


@router.post("/v1/shares/{code}/join")
async def join_share_route(code: str, body: ShareJoinIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-join", 30, 60)
    try:
        m = await sharing.join_share(s, code, user, display_name=body.display_name)
    except (LookupError, PermissionError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return m.to_dict()


@router.post("/v1/shares/{code}/members")
async def approve_member_route(code: str, body: ShareApproveIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-approve", 60, 60)
    try:
        m = await sharing.approve_share_member(s, code, user, body.user_id, approve=body.approve)
    except (LookupError, PermissionError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return m.to_dict()


@router.patch("/v1/shares/{code}")
async def update_share_route(code: str, body: ShareUpdateIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-update", 60, 60)
    try:
        res = await sharing.update_share_payload(
            s, code, user,
            payload_patch=body.payload_patch, append_relay_chunk=body.append_relay_chunk,
            study_circle_progress=body.study_circle_progress,
        )
    except (LookupError, PermissionError, ValueError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.post("/v1/shares/{code}/submit")
async def submit_share_route(code: str, body: ShareSubmitIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-submit", 60, 60)
    try:
        res = await sharing.submit_share_entry(
            s, code, user,
            participant_name=body.participant_name, question_id=body.question_id,
            answer=body.answer, submission_payload=body.submission_payload,
        )
    except (LookupError, PermissionError, ValueError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.get("/v1/shares/{code}/state")
async def share_state_route(code: str, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    _rate_limit(app, user, "share-state", 120, 60)
    try:
        return await sharing.get_share_live_state(s, code, requester_id=user)
    except (LookupError, PermissionError) as exc:
        raise _http(exc) from exc


# ---------- quizzes ----------


class QuizCreateIn(BaseModel):
    title: str = Field(..., min_length=1)
    subject: str | None = None
    notes: str | None = None
    document_id: str | None = None
    ocr_scan_id: str | None = None
    question_types: list[str] | None = None
    num_questions: int = Field(default=6, ge=1, le=30)
    difficulty: str = "adaptive"
    timed_seconds_per_round: int | None = 45


class QuizMarkIn(BaseModel):
    answers: dict[str, Any]
    duration_seconds: int | None = None


@router.post("/v1/education/quizzes")
async def create_quiz_route(body: QuizCreateIn, request: Request, user: str = Depends(current_user), s: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    try:
        q = await quizzes.create_quiz(s, user, body.title, **body.model_dump(exclude={"title"}), gateway=request.app.state.ctx.gateway)
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return q.to_dict()


@router.get("/v1/education/quizzes/{quiz_id}")
async def get_quiz_route(quiz_id: str, hide_answers: bool = True, user: str = Depends(current_user), s: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    q = await s.get(quizzes.EduQuiz, quiz_id)
    if q is None or q.user_id != user:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return q.to_dict(hide_answers=hide_answers)


@router.post("/v1/education/quizzes/{quiz_id}/mark")
async def mark_quiz_route(quiz_id: str, body: QuizMarkIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    try:
        att = await quizzes.mark_quiz_attempt(s, user, quiz_id, body.answers, duration_seconds=body.duration_seconds, gateway=app.gateway)
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return att.to_dict()


@router.post("/v1/education/quizzes/{quiz_id}/worksheet")
async def quiz_worksheet_route(quiz_id: str, include_answer_key: bool = True, user: str = Depends(current_user), s: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    try:
        res = await quizzes.export_quiz_to_worksheet(s, user, quiz_id, include_answer_key=include_answer_key)
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


# ---------- selected workflow endpoints ----------


class AssignmentIn(BaseModel):
    title: str
    due_at: str
    brief: str | None = None
    course_id: str | None = None
    step_names: list[str] | None = None


class CitationsIn(BaseModel):
    query: str
    style: str = "apa"
    papers: list[dict[str, Any]] | None = None


class GradebookIn(BaseModel):
    class_name: str
    student_name: str
    parent_name: str | None = None
    parent_contact: str | None = None
    attendance_status: str | None = None
    attendance_date: str | None = None
    grade_title: str | None = None
    score: float | None = None
    max_score: float = 100.0


@router.post("/v1/education/assignments")
async def plan_assignment_route(body: AssignmentIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    try:
        res = await service.plan_assignment(s, user, body.title, body.due_at, brief=body.brief, course_id=body.course_id, step_names=body.step_names)
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.post("/v1/education/citations")
async def citations_route(body: CitationsIn, _user: str = Depends(current_user), app: AppContext = Depends(get_app)) -> dict[str, Any]:
    try:
        return await service.research_assistant(body.query, style=body.style, papers_override=body.papers, connectors=app.engines.get("connectors"))
    except ValueError as exc:
        raise _http(exc) from exc


@router.get("/v1/education/gradebook")
async def list_gradebook_route(class_name: str | None = None, user: str = Depends(current_user), s: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    from sqlalchemy import select
    from .models import EduClassroomStudent

    stmt = select(EduClassroomStudent).where(EduClassroomStudent.teacher_id == user)
    if class_name and class_name.strip():
        stmt = stmt.where(EduClassroomStudent.class_name == class_name.strip())
    rows = list((await s.scalars(stmt.order_by(EduClassroomStudent.student_name.asc()))).all())
    grades: list[dict[str, Any]] = []
    for st in rows:
        recs = list(st.grade_records or [])
        if recs:
            for g in recs:
                grades.append({
                    "id": st.id,
                    "student_id": st.id,
                    "class_name": st.class_name,
                    "student_name": st.student_name,
                    "assessment": g.get("title") or "Assessment",
                    "grade_title": g.get("title") or "Assessment",
                    "score": g.get("score", 0),
                    "max_score": g.get("max_score", 100),
                    "falling_behind": st.falling_behind,
                })
        else:
            grades.append({
                "id": st.id,
                "student_id": st.id,
                "class_name": st.class_name,
                "student_name": st.student_name,
                "assessment": "Average",
                "grade_title": "Average",
                "score": st.average_grade_pct,
                "max_score": 100,
                "falling_behind": st.falling_behind,
            })
    return {"students": [st.to_dict() for st in rows], "grades": grades}


@router.post("/v1/education/gradebook")
async def gradebook_route(body: GradebookIn, user: str = Depends(current_user), s: AsyncSession = Depends(get_session)) -> dict[str, Any]:
    try:
        st = await service.record_student_attendance_and_grade(s, user, **body.model_dump())
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return st.to_dict()


# ---------- Learning Goals & YouTube Transcripts ----------


class GoalCreateIn(BaseModel):
    goal: str = Field(..., min_length=1)
    deadline: str = Field(..., min_length=1)
    course: dict[str, Any] = Field(default_factory=dict)
    resources: list[dict[str, Any]] = Field(default_factory=list)
    target_daily_minutes: int = 45
    schedule_study_blocks: bool = False


class GoalUpdateIn(BaseModel):
    goal: str | None = None
    deadline: str | None = None
    status: str | None = None
    course: dict[str, Any] | None = None


class GoalResourceIn(BaseModel):
    kind: str = "book"
    title: str = Field(..., min_length=1)
    author: str | None = None
    isbn: str | None = None
    document_id: str | None = None
    url: str | None = None


class GoalReplanIn(BaseModel):
    new_deadline: str | None = None


class YoutubeTranscriptIn(BaseModel):
    url: str = Field(..., min_length=1)
    languages: list[str] = Field(default_factory=lambda: ["en", "en-US", "en-GB"])


@router.post("/v1/education/goals")
async def create_goal_route(
    body: GoalCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        goal = await service.create_learning_goal(
            s,
            user,
            body.goal,
            body.deadline,
            course=body.course,
            resources=body.resources,
            target_daily_minutes=body.target_daily_minutes,
            schedule_study_blocks=body.schedule_study_blocks,
        )
    except ValueError as exc:
        raise _http(exc) from exc
    await s.commit()
    return goal.to_dict()


@router.get("/v1/education/goals")
async def list_goals_route(
    status: str | None = None,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> list[dict[str, Any]]:
    goals = await service.list_learning_goals(s, user, status=status)
    return [g.to_dict() for g in goals]


@router.get("/v1/education/goals/{goal_id}")
async def get_goal_route(
    goal_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        goal = await service.get_learning_goal(s, user, goal_id)
    except LookupError as exc:
        raise _http(exc) from exc
    await s.commit()
    return goal.to_dict()


@router.patch("/v1/education/goals/{goal_id}")
async def update_goal_route(
    goal_id: str,
    body: GoalUpdateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        goal = await service.update_learning_goal(
            s,
            user,
            goal_id,
            body.model_dump(exclude_unset=True),
        )
    except (LookupError, ValueError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return goal.to_dict()


@router.post("/v1/education/goals/{goal_id}/resources")
async def add_resource_route(
    goal_id: str,
    body: GoalResourceIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        goal = await service.add_goal_resource(s, user, goal_id, body.model_dump())
    except (LookupError, ValueError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return goal.to_dict()


@router.post("/v1/education/goals/{goal_id}/replan")
async def replan_goal_route(
    goal_id: str,
    body: GoalReplanIn | None = None,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        res = await service.replan_learning_goal(
            s,
            user,
            goal_id,
            new_deadline=body.new_deadline if body else None,
        )
    except (LookupError, ValueError) as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.get("/v1/education/goals/{goal_id}/progress")
async def goal_progress_route(
    goal_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        res = await service.get_goal_progress(s, user, goal_id)
    except LookupError as exc:
        raise _http(exc) from exc
    await s.commit()
    return res


@router.post("/v1/education/youtube/transcript")
async def youtube_transcript_route(
    body: YoutubeTranscriptIn,
    _user: str = Depends(current_user),
) -> dict[str, Any]:
    from .youtube import get_youtube_transcript

    try:
        return await get_youtube_transcript(body.url, languages=body.languages)
    except ValueError as exc:
        raise _http(exc) from exc
