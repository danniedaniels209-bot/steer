"""Education workflows: Student (#1-9), Teacher (#10-15), and Parent/Learner (#16-18)."""

from __future__ import annotations

import ast
import difflib
import logging
import math
import operator
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.calendar import service as calendar_service
from steer.db import utcnow
from steer.habits import service as habits_service
from steer.llm.types import Priority
from steer.study import service as study_service
from steer.templates import service as template_service
from steer.tools import messaging, tasks
from steer.voice import service as voice_service
from steer.watchers.service import create_watch

from . import quizzes, sharing
from .models import (
    EduAssignment,
    EduClassroomStudent,
    EduCourse,
    EduLearningGoal,
    EduLessonPlan,
    EduMarkingDraft,
    EduSkillRoadmap,
)

logger = logging.getLogger(__name__)


def _as_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return utcnow()
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _parse_iso(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return _as_utc(value)
    clean = str(value).strip()
    if not clean:
        raise ValueError("Timestamp cannot be empty.")
    if len(clean) == 10 and clean[4] == "-" and clean[7] == "-":
        clean = f"{clean}T17:00:00+00:00"
    return _as_utc(datetime.fromisoformat(clean.replace("Z", "+00:00")))


# ---------------------------------------------------------------------------
# STUDENT WORKFLOWS (#1 - #9)
# ---------------------------------------------------------------------------


async def capture_lecture(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    subject: str | None = None,
    audio_bytes: bytes | None = None,
    filename: str = "lecture.wav",
    document_id: str | None = None,
    transcript_text: str | None = None,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """#1 Lecture capture: audio/doc/transcript -> notes, key terms, questions -> study deck."""
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Lecture title cannot be empty.")

    raw_text = (transcript_text or "").strip()
    transcript_id: str | None = None
    if not raw_text and audio_bytes:
        vt = await voice_service.transcribe_audio(
            session, user_id, audio_bytes, filename=filename, document_id=document_id, gateway=gateway
        )
        raw_text, transcript_id = vt.text, vt.id
    elif not raw_text and document_id:
        raw_text = await quizzes.document_text(session, user_id, document_id)
        if not raw_text:
            vt = await voice_service.transcribe_document(session, user_id, document_id, gateway=gateway)
            raw_text, transcript_id = vt.text, vt.id

    if not raw_text:
        raise ValueError("Provide transcript_text, audio_bytes, or a valid document_id.")

    sentences = [s.strip() for s in re.split(r"[.\n]+", raw_text) if len(s.strip()) >= 8]
    bullet_notes = [f"- {s}" for s in sentences[:8]] or [f"- {raw_text[:200]}"]

    stop = {"about", "their", "there", "these", "those", "which", "where", "while", "lecture", "today"}
    key_terms: list[str] = []
    for w in re.findall(r"\b[A-Za-z][A-Za-z0-9_-]{4,}\b", raw_text):
        if w.lower() not in stop and w.lower() not in {t.lower() for t in key_terms}:
            key_terms.append(w)
        if len(key_terms) >= 6:
            break
    if not key_terms:
        key_terms = [clean_title]

    deck = await study_service.create_deck(
        session,
        user_id,
        f"Lecture: {clean_title}",
        subject=subject or "Lecture Notes",
        description=f"Auto-captured from lecture '{clean_title}'",
    )
    cards_created = 0
    for idx, term in enumerate(key_terms[:5]):
        context_sent = next(
            (s for s in sentences if term.lower() in s.lower()),
            sentences[idx % len(sentences)] if sentences else raw_text[:300],
        )
        await study_service.add_card(
            session,
            user_id,
            deck.id,
            front=f"In '{clean_title}', what is the significance of '{term}'?",
            back=context_sent,
            tags=[(subject or "lecture").lower(), term.lower()],
        )
        cards_created += 1

    return {
        "title": clean_title,
        "transcript_id": transcript_id,
        "transcript": raw_text,
        "notes": "\n".join(bullet_notes),
        "key_terms": key_terms,
        "review_questions": [f"Explain how {t} applies to {clean_title}." for t in key_terms[:3]],
        "deck_id": deck.id,
        "cards_created": cards_created,
    }


async def tutor_textbook(
    session: AsyncSession,
    user_id: str,
    question: str,
    *,
    document_id: str | None = None,
    chapter_text: str | None = None,
    level: str = "intermediate",
    gateway: Any | None = None,
) -> dict[str, Any]:
    """#2 Textbook/PDF tutor: answer over an uploaded chapter at a chosen level + practice problems."""
    clean_q = question.strip()
    if not clean_q:
        raise ValueError("Question cannot be empty.")

    passages: list[str] = []
    if chapter_text and chapter_text.strip():
        passages.append(chapter_text.strip()[:4000])
    if document_id:
        doc_text = await quizzes.document_text(session, user_id, document_id, max_chars=4000)
        if not doc_text:
            raise ValueError(f"Document '{document_id}' not found or has no extracted text.")
        passages.append(doc_text)

    ctx_text = "\n\n".join(passages) or "General academic reference."
    norm_level = level.strip().lower() or "intermediate"
    explanation = (
        f"[{norm_level.title()} explanation] From the chapter ({ctx_text[:180]}...): break '{clean_q}' into "
        "cause, governing rule, and outcome."
    )
    if gateway is not None:
        try:
            res = await gateway.chat(
                [
                    {"role": "system", "content": f"You are a clear textbook tutor explaining at a '{norm_level}' level. Use only the excerpt."},
                    {"role": "user", "content": f"Chapter excerpt:\n{ctx_text}\n\nQuestion: {clean_q}"},
                ],
                model="smart",
                priority=Priority.INTERACTIVE,
                user_id=user_id,
            )
            if getattr(res, "content", None):
                explanation = res.content.strip()
        except Exception as exc:
            logger.debug("Textbook tutor AI fallback: %s", exc)

    return {
        "question": clean_q,
        "level": norm_level,
        "document_id": document_id,
        "explanation": explanation,
        "practice_problems": [
            f"1. Concept check ({norm_level}): summarise the main rule behind '{clean_q}' in your own words.",
            f"2. Application: apply the chapter passage to a concrete example of '{clean_q}'.",
            "3. Challenge: name one assumption under which this rule would change.",
        ],
    }


async def plan_assignment(
    session: AsyncSession,
    user_id: str,
    title: str,
    due_at: str | datetime,
    *,
    brief: str | None = None,
    course_id: str | None = None,
    step_names: list[str] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """#3 Assignment planner: steps scheduled backward from the deadline, around busy calendar events."""
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Assignment title cannot be empty.")
    ref_now = _as_utc(now)
    due_dt = _parse_iso(due_at)
    if due_dt <= ref_now:
        raise ValueError("Assignment due date must be in the future.")

    stages = step_names or [
        "Deconstruct brief, rubric and requirements",
        "Gather sources and outline",
        "Complete first full draft",
        "Revise, check citations and submit",
    ]
    n = len(stages)
    span_s = (due_dt - ref_now).total_seconds()
    occs = await calendar_service.list_occurrences(session, user_id, ref_now, due_dt)
    busy = [(o.starts_at, o.ends_at) for o in occs if o.event.busy]

    milestones: list[dict[str, Any]] = []
    for idx, stage in enumerate(stages):
        target = ref_now + timedelta(seconds=span_s * ((idx + 1) / n) * 0.92)
        for b_start, b_end in busy:
            if b_start <= target < b_end:
                target = min(due_dt - timedelta(hours=1), b_end + timedelta(minutes=30))
        task_row = await tasks.create_task(
            session,
            user_id,
            f"[{clean_title}] {idx + 1}. {stage}",
            notes=brief,
            priority=1 if idx == n - 1 else 2,
            due_at=target.isoformat(),
            source="education",
        )
        milestones.append({"step": idx + 1, "title": stage, "target_at": target.isoformat(), "task_id": task_row.id})

    watch = await create_watch(
        session,
        user_id,
        f"Assignment due: {clean_title}",
        due_dt,
        kind="deadline",
        description=brief or f"Final deadline for {clean_title}",
        lead_times_minutes=[2880, 1440, 180],
        priority="high",
        source_ref=f"edu:assignment:{clean_title[:60]}",
    )
    row = EduAssignment(
        user_id=user_id,
        course_id=course_id,
        title=clean_title,
        brief=brief,
        due_at=due_dt,
        milestones=milestones,
        watch_id=watch.id,
        status="planned",
    )
    session.add(row)
    await session.flush()
    return row.to_dict()


async def coach_essay(
    session: AsyncSession,
    user_id: str,
    topic: str,
    *,
    outline_or_draft: str | None = None,
    user_own_text_to_paraphrase: str | None = None,
    paraphrase_requested: bool = False,
    dois: list[str] | None = None,
    connectors: Any | None = None,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """#4 Essay coach: outline, structure feedback, DOI checks, paraphrasing of the user's OWN text only."""
    clean_topic = topic.strip()
    if not clean_topic:
        raise ValueError("Essay topic cannot be empty.")
    own = (user_own_text_to_paraphrase or "").strip()
    if paraphrase_requested and not own:
        raise ValueError(
            "Academic integrity: the essay coach only paraphrases your OWN text. "
            "Provide it in 'user_own_text_to_paraphrase'."
        )

    paraphrased: str | None = None
    if own:
        paraphrased = own
        if gateway is not None:
            try:
                res = await gateway.chat(
                    [
                        {"role": "system", "content": "Tighten and paraphrase ONLY the student's supplied text. Do not add new claims or new sections."},
                        {"role": "user", "content": own},
                    ],
                    model="fast",
                    priority=Priority.INTERACTIVE,
                    user_id=user_id,
                )
                if getattr(res, "content", None):
                    paraphrased = res.content.strip()
            except Exception as exc:
                logger.debug("Essay paraphrase AI fallback: %s", exc)

    citation_checks: list[dict[str, Any]] = []
    for raw in dois or []:
        d = str(raw).strip()
        if not d:
            continue
        if connectors is None or not hasattr(connectors, "doi"):
            citation_checks.append({"doi": d, "verified": False, "error": "connectors unavailable"})
            continue
        try:
            meta = await connectors.doi(d)
            citation_checks.append({"doi": d, "verified": bool(meta.get("title")), "metadata": meta})
        except Exception as exc:
            citation_checks.append({"doi": d, "verified": False, "error": str(exc)})

    return {
        "topic": clean_topic,
        "outline": [
            f"I. Introduction and thesis on {clean_topic}",
            "II. Core evidence and framework",
            "III. Counterarguments and limitations",
            "IV. Synthesis and conclusion",
        ],
        "structure_feedback": (
            "Each body paragraph should open with a topic sentence and anchor claims to verified citations."
            if outline_or_draft
            else "Start with a one-sentence thesis, then map one piece of evidence to each outline section."
        ),
        "paraphrased_own_text": paraphrased,
        "citation_checks": citation_checks,
        "integrity_policy": "own_text_only",
    }


_AST_OPS: dict[type, Any] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}
_MATH_NAMES: dict[str, Any] = {
    "sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan, "log": math.log,
    "log10": math.log10, "exp": math.exp, "abs": abs, "round": round, "pi": math.pi, "e": math.e,
}
_MATH_ARG_LIMITS: dict[str, tuple[int, int]] = {"round": (1, 2), "log": (1, 2)}
_MAX_EXPR_LEN = 512
_MAX_AST_DEPTH = 40
_MAX_AST_NODES = 128
_MAX_INT_BITS = 256
_MAX_EXPONENT = 256
_MAX_FLOAT_MAG = 1e150


def _check_math_num(val: Any) -> float | int:
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        raise ValueError("Result must be a real number.")
    if isinstance(val, int):
        if val.bit_length() > _MAX_INT_BITS:
            raise ValueError("Numeric value exceeds safe bounds.")
        return val
    if not math.isfinite(val) or abs(val) > _MAX_FLOAT_MAG:
        raise ValueError("Numeric value exceeds safe bounds.")
    return val


def _eval_math(node: ast.AST, *, _depth: int = 0, _state: list[int] | None = None) -> float | int:
    if _depth > _MAX_AST_DEPTH:
        raise ValueError("Expression is too deeply nested.")
    if _state is None:
        _state = [0]
    _state[0] += 1
    if _state[0] > _MAX_AST_NODES:
        raise ValueError("Expression has too many operations.")

    if isinstance(node, ast.Expression):
        return _eval_math(node.body, _depth=_depth + 1, _state=_state)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return _check_math_num(node.value)
    if isinstance(node, ast.Name) and isinstance(_MATH_NAMES.get(node.id), (int, float)):
        return _check_math_num(_MATH_NAMES[node.id])
    if isinstance(node, ast.BinOp) and type(node.op) in _AST_OPS:
        left = _eval_math(node.left, _depth=_depth + 1, _state=_state)
        right = _eval_math(node.right, _depth=_depth + 1, _state=_state)
        if isinstance(node.op, ast.Pow):
            if abs(right) > _MAX_EXPONENT:
                raise ValueError("Exponent too large.")
            if isinstance(left, int) and isinstance(right, int) and right > 0 and abs(left) > 1:
                if right * abs(left).bit_length() > _MAX_INT_BITS:
                    raise ValueError("Power result exceeds safe bounds.")
            if isinstance(node.left, ast.BinOp) and isinstance(node.left.op, ast.Pow):
                if abs(left) > 1e12 or (isinstance(right, (int, float)) and abs(right) > 16):
                    raise ValueError("Chained exponentiation exceeds safe bounds.")
        elif isinstance(node.op, ast.Mult) and isinstance(left, int) and isinstance(right, int):
            if left and right and (abs(left).bit_length() + abs(right).bit_length()) > _MAX_INT_BITS + 1:
                raise ValueError("Product exceeds safe bounds.")
        try:
            res = _AST_OPS[type(node.op)](left, right)
        except (ZeroDivisionError, OverflowError, ValueError) as exc:
            raise ValueError(f"Math evaluation error: {exc}") from exc
        return _check_math_num(res)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _AST_OPS:
        return _check_math_num(_AST_OPS[type(node.op)](_eval_math(node.operand, _depth=_depth + 1, _state=_state)))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and callable(_MATH_NAMES.get(node.func.id)):
        if node.keywords:
            raise ValueError("Keyword arguments are not supported in math expressions.")
        fn_name = node.func.id
        min_a, max_a = _MATH_ARG_LIMITS.get(fn_name, (1, 1))
        if not (min_a <= len(node.args) <= max_a):
            raise ValueError(f"Function '{fn_name}' expects {min_a}..{max_a} argument(s).")
        args = [_eval_math(a, _depth=_depth + 1, _state=_state) for a in node.args]
        if fn_name == "exp" and isinstance(args[0], (int, float)) and args[0] > 300:
            raise ValueError("Exponent argument too large.")
        if fn_name == "round" and len(args) == 2:
            if not isinstance(args[1], int) or abs(args[1]) > 20:
                raise ValueError("round precision out of range.")
        try:
            res = _MATH_NAMES[fn_name](*args)
        except (ValueError, OverflowError) as exc:
            raise ValueError(f"Math function error: {exc}") from exc
        return _check_math_num(res)
    raise ValueError("Unsupported expression; only arithmetic and basic math functions are allowed.")


async def solve_stem_problem(
    problem: str,
    *,
    expression: str | None = None,
    python_code: str | None = None,
    coderun: Any | None = None,
) -> dict[str, Any]:
    """#5 Maths/science solver: steps + exact answer via coderun, with a safe AST arithmetic fallback."""
    clean = problem.strip()
    if not clean:
        raise ValueError("Problem statement cannot be empty.")
    expr = (expression or "").strip().replace("^", "**")
    if not expr:
        m = re.search(
            r"[(\s]*\d+(?:\.\d+)?[)\s]*(?:\s*[-+*/^]\s*[(\s]*\d+(?:\.\d+)?[)\s]*)+",
            clean,
        )
        if m:
            expr = m.group(0).strip().replace("^", "**")

    if len(expr) > _MAX_EXPR_LEN:
        raise ValueError(f"Expression exceeds {_MAX_EXPR_LEN} character limit.")

    code = python_code or (f"import math\nresult = {expr}" if expr else None)
    answer: Any = None
    runner = "none"
    if code and coderun is not None and hasattr(coderun, "run"):
        try:
            out = await coderun.run(code)
            if getattr(out, "status", None) == "ok":
                answer = out.result if out.result is not None else (out.stdout or "").strip()
                runner = "coderun"
        except Exception as exc:
            logger.debug("coderun unavailable, using AST fallback: %s", exc)
    if answer is None and expr:
        try:
            parsed = ast.parse(expr, mode="eval")
        except (SyntaxError, RecursionError, MemoryError) as exc:
            raise ValueError(f"Invalid math expression: {exc}") from exc
        answer = _eval_math(parsed)
        runner = "ast_math"
    if answer is None:
        raise ValueError("Could not find a computable expression; pass 'expression' or 'python_code'.")

    return {
        "problem": clean,
        "expression": expr or None,
        "exact_answer": answer,
        "runner": runner,
        "steps": [
            f"1. Read the problem: {clean}",
            f"2. Set up the calculation: {expr or 'custom code'}",
            f"3. Compute exactly ({runner}): {answer}",
        ],
    }


async def practice_past_paper(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    document_id: str | None = None,
    paper_text: str | None = None,
    student_answers: dict[str, Any] | None = None,
    quiz_id: str | None = None,
    deck_id: str | None = None,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """#6 Past-paper practice: timed mock from a paper, rubric marking, weak topics into a study deck."""
    if quiz_id:
        quiz = await session.get(quizzes.EduQuiz, quiz_id)
        if quiz is None or quiz.user_id != user_id:
            raise ValueError(f"Quiz '{quiz_id}' not found.")
    else:
        quiz = await quizzes.create_quiz(
            session,
            user_id,
            f"Past paper: {title.strip()}",
            gateway=gateway,
            notes=paper_text,
            document_id=document_id,
            question_types=["mcq", "fill_blank", "short_answer"],
            num_questions=3,
            timed_seconds_per_round=120,
        )
    if not student_answers:
        return {"quiz": quiz.to_dict(hide_answers=True), "attempt": None, "remedial_cards_added": 0}

    attempt = await quizzes.mark_quiz_attempt(session, user_id, quiz.id, student_answers, gateway=gateway)
    added = 0
    if attempt.weak_topics:
        target_deck = deck_id
        if not target_deck:
            target_deck = (
                await study_service.create_deck(session, user_id, f"Remedial: {title.strip()}", subject=quiz.subject or "Exam prep")
            ).id
        for wt in attempt.weak_topics:
            await study_service.add_card(
                session,
                user_id,
                target_deck,
                front=f"Past-paper weak topic ({title.strip()}): {wt}",
                back=f"Review the missed question on '{wt}' and the rubric keywords.",
                tags=[wt, "past_paper"],
            )
            added += 1
    return {"quiz": quiz.to_dict(), "attempt": attempt.to_dict(), "remedial_cards_added": added}


async def create_group_study_project(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    members: list[str] | None = None,
    tasks_to_split: list[str] | None = None,
    due_at: str | None = None,
    deck_id: str | None = None,
    base_url: str | None = None,
) -> dict[str, Any]:
    """#7 Group study: a shared study-circle deck, or a project board with tasks split round-robin."""
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Group title cannot be empty.")
    roster = [m.strip() for m in (members or []) if m and m.strip()] or [user_id]
    items = [t.strip() for t in (tasks_to_split or []) if t and t.strip()]

    board: list[dict[str, Any]] = []
    for idx, item in enumerate(items):
        owner = roster[idx % len(roster)]
        task_id: str | None = None
        if owner == user_id:
            task_id = (
                await tasks.create_task(session, user_id, f"[Group: {clean_title}] {item}", due_at=due_at, source="education")
            ).id
        board.append({"index": idx + 1, "title": item, "owner": owner, "due_at": due_at, "status": "open", "task_id": task_id})

    kind = "project_board" if items else "study_circle"
    share = await sharing.create_share(
        session,
        user_id,
        kind,
        clean_title,
        payload={"deck_id": deck_id, "members": roster, "tasks": board},
        base_url=base_url,
    )
    return {"share": share, "assigned_tasks": board}


async def language_learning_helper(
    session: AsyncSession,
    user_id: str,
    target_language: str,
    *,
    source_text: str | None = None,
    vocab_pairs: list[dict[str, str]] | None = None,
    expected_phrase: str | None = None,
    spoken_transcript: str | None = None,
    spoken_audio_bytes: bytes | None = None,
    text_to_translate: str | None = None,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """#8 Language learning: vocab decks, pronunciation scoring via voice, and translation via the gateway."""
    lang = target_language.strip() or "Spanish"
    deck_id: str | None = None
    cards_added = 0

    pairs = list(vocab_pairs or [])
    if not pairs and source_text:
        tokens = [w.strip(".,!?;:\"'") for w in source_text.split()]
        tokens = list(dict.fromkeys(t for t in tokens if len(t) >= 4))[:8]
        pairs = [{"term": t, "meaning": f"(from: \"{source_text[:60]}\")"} for t in tokens]
    if pairs:
        deck = await study_service.create_deck(session, user_id, f"{lang} vocabulary", subject=lang)
        deck_id = deck.id
        for p in pairs:
            front = str(p.get("term") or p.get("front") or "").strip()
            back = str(p.get("meaning") or p.get("back") or "").strip()
            if front and back:
                await study_service.add_card(session, user_id, deck.id, front, back, tags=[lang.lower(), "vocab"])
                cards_added += 1

    pronunciation: dict[str, Any] | None = None
    spoken = (spoken_transcript or "").strip()
    if not spoken and spoken_audio_bytes:
        vt = await voice_service.transcribe_audio(
            session, user_id, spoken_audio_bytes, filename="pronunciation.wav", language=None, gateway=gateway
        )
        spoken = vt.text
    if expected_phrase and spoken:
        exp_norm = re.sub(r"[^\w\s]", "", expected_phrase.lower()).strip()
        act_norm = re.sub(r"[^\w\s]", "", spoken.lower()).strip()
        act_words = set(act_norm.split())
        pronunciation = {
            "expected": expected_phrase,
            "transcribed": spoken,
            "accuracy_pct": round(difflib.SequenceMatcher(None, exp_norm, act_norm).ratio() * 100.0, 1),
            "words_to_practice": [w for w in exp_norm.split() if w not in act_words],
        }

    translation: str | None = None
    if text_to_translate and text_to_translate.strip():
        if gateway is None:
            translation = None
        else:
            try:
                res = await gateway.chat(
                    [
                        {"role": "system", "content": f"Translate the user's text into {lang}. Reply with the translation only."},
                        {"role": "user", "content": text_to_translate.strip()},
                    ],
                    model="fast",
                    priority=Priority.INTERACTIVE,
                    user_id=user_id,
                )
                translation = (getattr(res, "content", None) or "").strip() or None
            except Exception as exc:
                logger.debug("Translation failed: %s", exc)

    return {
        "target_language": lang,
        "deck_id": deck_id,
        "cards_added": cards_added,
        "pronunciation": pronunciation,
        "translation": translation,
    }


def format_citation(paper: dict[str, Any], style: str = "apa") -> str:
    """Deterministic APA / MLA / Harvard citation from paper metadata."""
    authors = [str(a).strip() for a in (paper.get("authors") or []) if a and str(a).strip()] or ["Unknown author"]
    year = str(paper.get("year") or "n.d.")
    title = str(paper.get("title") or "Untitled").rstrip(".")
    venue = str(paper.get("venue") or paper.get("journal") or "").strip()
    doi = str(paper.get("doi") or "").strip().removeprefix("https://doi.org/").removeprefix("doi:")
    doi_part = f" https://doi.org/{doi}" if doi else ""
    venue_part = f" {venue}." if venue else ""
    st = style.strip().lower()
    if st == "mla":
        auth = f"{authors[0]}, et al" if len(authors) > 2 else " and ".join(authors)
        return f'{auth}. "{title}."{venue_part[:-1] + "," if venue else ""} {year}.{doi_part}'.replace("  ", " ").strip()
    if st == "harvard":
        auth = " and ".join(authors) if len(authors) <= 2 else f"{authors[0]} et al."
        return f"{auth} ({year}) '{title}',{venue_part}{doi_part}".strip()
    if len(authors) == 1:
        auth = authors[0]
    elif len(authors) == 2:
        auth = f"{authors[0]} & {authors[1]}"
    else:
        auth = ", ".join(authors[:-1]) + f", & {authors[-1]}"
    return f"{auth} ({year}). {title}.{venue_part}{doi_part}".strip()


async def research_assistant(
    query: str,
    *,
    style: str = "apa",
    limit: int = 5,
    papers_override: list[dict[str, Any]] | None = None,
    connectors: Any | None = None,
) -> dict[str, Any]:
    """#9 Research assistant: paper search via connectors + deterministic citation list."""
    clean = query.strip()
    if not clean:
        raise ValueError("Research query cannot be empty.")
    st = style.strip().lower()
    if st not in ("apa", "mla", "harvard"):
        raise ValueError("style must be apa, mla or harvard.")
    papers = list(papers_override or [])
    error: str | None = None
    if not papers and connectors is not None and hasattr(connectors, "papers"):
        try:
            papers = list((await connectors.papers(clean, limit=limit)).get("papers") or [])
        except Exception as exc:
            error = str(exc)
    out = {
        "query": clean,
        "style": st,
        "papers": papers,
        "citations": [format_citation(p, st) for p in papers],
        "summary": f"{len(papers)} paper(s) for '{clean}' in {st.upper()} style.",
    }
    if error:
        out["error"] = error
    return out


# ---------------------------------------------------------------------------
# TEACHER WORKFLOWS (#10 - #15)
# ---------------------------------------------------------------------------


async def create_lesson_plan(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    subject: str | None = None,
    grade_level: str = "Grade 10",
    duration_minutes: int = 60,
    objectives: list[str] | None = None,
    materials: list[str] | None = None,
    gateway: Any | None = None,
) -> EduLessonPlan:
    """#10 Lesson planner: topic -> objectives, timed activities (summing to the duration), materials.
    With a gateway the plan is written by the AI for this topic and level (checked; deterministic fallback)."""
    clean = title.strip()
    if not clean:
        raise ValueError("Lesson title cannot be empty.")
    dur = max(20, int(duration_minutes))
    if gateway is not None and not objectives:
        from .ai_content import ai_lesson_plan

        ai = await ai_lesson_plan(gateway, user_id, clean, subject=subject, grade_level=grade_level, duration=dur)
        if ai is not None:
            plan = EduLessonPlan(user_id=user_id, title=clean, subject=subject, grade_level=grade_level, duration_minutes=dur,
                                 objectives=ai["objectives"], activities=ai["activities"], materials=materials or ai["materials"])
            session.add(plan)
            await session.flush()
            return plan
    warm = round(dur * 0.15)
    teach = round(dur * 0.30)
    practice = round(dur * 0.40)
    exit_t = dur - warm - teach - practice
    plan = EduLessonPlan(
        user_id=user_id,
        title=clean,
        subject=subject,
        grade_level=grade_level,
        duration_minutes=dur,
        objectives=objectives or [
            f"Define the core ideas of {clean}",
            f"Apply {clean} to structured problems",
            f"Identify common misconceptions about {clean}",
        ],
        activities=[
            {"phase": "Warm-up", "minutes": warm, "activity": f"Diagnostic question on {clean}"},
            {"phase": "Direct instruction", "minutes": teach, "activity": f"Worked examples for {clean}"},
            {"phase": "Practice", "minutes": practice, "activity": "Differentiated worksheet tiers"},
            {"phase": "Exit ticket", "minutes": exit_t, "activity": "Three-question mastery check"},
        ],
        materials=materials or ["Slides", "Differentiated worksheet", "Exit ticket"],
    )
    session.add(plan)
    await session.flush()
    return plan


async def generate_differentiated_worksheet(
    session: AsyncSession,
    user_id: str,
    topic: str,
    *,
    subject: str | None = None,
    grade_level: str = "Grade 10",
    lesson_id: str | None = None,
    gateway: Any | None = None,
) -> dict[str, Any]:
    """#11 Differentiated worksheet (foundation / core / extension + answer key) rendered via templates.
    With a gateway the questions and answers are written by the AI (checked; deterministic fallback)."""
    clean = topic.strip()
    if not clean:
        raise ValueError("Worksheet topic cannot be empty.")
    ai_tiers = None
    if gateway is not None:
        from .ai_content import ai_worksheet

        ai_tiers = await ai_worksheet(gateway, user_id, clean, subject=subject, grade_level=grade_level)
    tiers = ai_tiers or {
        "foundation": [f"Match the key terms of {clean} to their definitions.", f"Complete the sentence frame explaining {clean}."],
        "core": [f"Solve a standard multi-step problem using {clean}.", f"Explain why each step in {clean} is valid."],
        "extension": [f"Apply {clean} to an unfamiliar real-world case and justify your assumptions."],
        "answer_key": [
            f"Foundation: key definitions and the basic mechanism of {clean}.",
            f"Core: full worked solution for {clean}.",
            "Extension: open answer; look for stated assumptions and boundary conditions.",
        ],
    }
    body = (
        "# Worksheet: {{topic}} ({{grade_level}})\nSubject: {{subject|General}}\n\n"
        "## Foundation\n{{#each foundation}}- {{this.q}}\n{{/each}}\n"
        "## Core\n{{#each core}}- {{this.q}}\n{{/each}}\n"
        "## Extension\n{{#each extension}}- {{this.q}}\n{{/each}}\n"
        "## Answer key\n{{#each answer_key}}- {{this.q}}\n{{/each}}"
    )
    tpl = await template_service.save_template(
        session, user_id, f"Worksheet: {clean[:60]}", body, category="education", description="Differentiated worksheet"
    )
    filled = await template_service.fill(
        session,
        user_id,
        tpl,
        {
            "topic": clean,
            "subject": subject or "General",
            "grade_level": grade_level,
            **{k: [{"q": x} for x in v] for k, v in tiers.items()},
        },
        title=f"{clean} worksheet",
        save=True,
    )
    if lesson_id:
        lesson = await session.get(EduLessonPlan, lesson_id)
        if lesson is not None and lesson.user_id == user_id:
            lesson.differentiated_worksheets = tiers
            lesson.template_doc_id = filled.get("document_id")
            await session.flush()
    return {"topic": clean, "tiers": tiers, "template_id": tpl.id, "document_id": filled.get("document_id"), "rendered": filled.get("body")}


async def draft_marking_feedback(
    session: AsyncSession,
    teacher_id: str,
    *,
    student_name: str,
    assignment_title: str,
    submission_text: str,
    rubric: dict[str, Any] | None = None,
    student_id: str | None = None,
    max_score: float = 100.0,
) -> EduMarkingDraft:
    """#12 Marking helper, draft step: rubric-based suggested score + feedback. Never sends anything."""
    if not student_name.strip() or not submission_text.strip() or not assignment_title.strip():
        raise ValueError("student_name, assignment_title and submission_text are required.")
    rub = rubric or {
        "criteria": [
            {"name": "Argument and clarity", "weight": 0.4, "keywords": ["because", "therefore", "evidence"]},
            {"name": "Technical accuracy", "weight": 0.4, "keywords": ["data", "method", "analysis", "result"]},
            {"name": "Structure", "weight": 0.2, "keywords": ["conclusion", "summary"]},
        ]
    }
    criteria = rub.get("criteria") or []
    lower = submission_text.lower()
    breakdown: list[dict[str, Any]] = []
    total_weight = sum(float(c.get("weight") or 0.0) for c in criteria) or 1.0
    ratio_sum = 0.0
    for c in criteria:
        w = float(c.get("weight") or (1.0 / max(1, len(criteria)))) / total_weight
        kws = [str(k).lower() for k in (c.get("keywords") or []) if str(k).strip()]
        if kws:
            hits = sum(1 for k in kws if k in lower)
            r = 0.4 + 0.6 * (hits / len(kws))
        else:
            r = 0.8 if len(submission_text.split()) >= 30 else 0.6
        ratio_sum += w * r
        breakdown.append({"criterion": str(c.get("name") or "Criterion"), "weight": round(w, 3), "score": round(max_score * w * r, 2), "max": round(max_score * w, 2)})
    suggested = round(max_score * min(1.0, ratio_sum), 2)
    weakest = min(breakdown, key=lambda b: b["score"] / b["max"] if b["max"] else 1.0)["criterion"] if breakdown else None
    feedback = f"Suggested {suggested}/{max_score} for {student_name.strip()} on '{assignment_title.strip()}'."
    if weakest:
        feedback += f" Focus for improvement: {weakest}."
    row = EduMarkingDraft(
        teacher_id=teacher_id,
        student_id=student_id,
        student_name=student_name.strip(),
        assignment_title=assignment_title.strip(),
        submission_text=submission_text,
        rubric=rub,
        suggested_score=suggested,
        max_score=max_score,
        feedback_draft=feedback,
        criterion_breakdown=breakdown,
        status="draft",
    )
    session.add(row)
    await session.flush()
    return row


async def release_marked_grade(
    session: AsyncSession,
    teacher_id: str,
    marking_draft_id: str,
    *,
    final_score: float | None = None,
    final_feedback: str | None = None,
) -> dict[str, Any]:
    """#12 Marking helper, release step (APPROVAL tool): write the approved grade into the gradebook."""
    draft = await session.get(EduMarkingDraft, marking_draft_id)
    if draft is None or draft.teacher_id != teacher_id:
        raise ValueError(f"Marking draft '{marking_draft_id}' not found.")
    if draft.status == "approved_and_released":
        raise ValueError("This grade has already been released.")
    if final_score is not None:
        if not (0.0 <= float(final_score) <= draft.max_score):
            raise ValueError(f"final_score must be between 0 and {draft.max_score}.")
        draft.suggested_score = float(final_score)
    if final_feedback:
        draft.feedback_draft = final_feedback.strip()
    draft.status = "approved_and_released"
    draft.released_at = utcnow()
    if draft.student_id:
        student = await session.get(EduClassroomStudent, draft.student_id)
        if student is not None and student.teacher_id == teacher_id:
            await record_student_attendance_and_grade(
                session,
                teacher_id,
                class_name=student.class_name,
                student_name=student.student_name,
                grade_title=draft.assignment_title,
                score=draft.suggested_score,
                max_score=draft.max_score,
            )
    await session.flush()
    return {"released": True, "marking_draft": draft.to_dict()}


async def record_student_attendance_and_grade(
    session: AsyncSession,
    teacher_id: str,
    *,
    class_name: str,
    student_name: str,
    parent_name: str | None = None,
    parent_contact: str | None = None,
    attendance_status: str | None = None,
    attendance_date: str | None = None,
    grade_title: str | None = None,
    score: float | None = None,
    max_score: float = 100.0,
) -> EduClassroomStudent:
    """#13 Attendance and gradebook with trends and a 'falling behind' watcher."""
    c_clean, s_clean = class_name.strip(), student_name.strip()
    if not c_clean or not s_clean:
        raise ValueError("class_name and student_name are required.")
    student = await session.scalar(
        select(EduClassroomStudent).where(
            EduClassroomStudent.teacher_id == teacher_id,
            EduClassroomStudent.class_name == c_clean,
            EduClassroomStudent.student_name == s_clean,
        )
    )
    if student is None:
        student = EduClassroomStudent(
            teacher_id=teacher_id, class_name=c_clean, student_name=s_clean, attendance_records=[], grade_records=[]
        )
        session.add(student)
        await session.flush()
    if parent_name is not None:
        student.parent_name = parent_name
    if parent_contact is not None:
        student.parent_contact = parent_contact

    att = list(student.attendance_records or [])
    if attendance_status:
        st = attendance_status.strip().lower()
        if st not in ("present", "absent", "late", "excused"):
            raise ValueError("attendance_status must be present, absent, late or excused.")
        att.append({"date": attendance_date or utcnow().date().isoformat(), "status": st})
        student.attendance_records = att
    if att:
        counted = [a for a in att if a.get("status") != "excused"]
        if counted:
            student.attendance_rate_pct = round(sum(1 for a in counted if a.get("status") in ("present", "late")) / len(counted) * 100.0, 1)

    grades = list(student.grade_records or [])
    if grade_title and score is not None:
        mx = max(1.0, float(max_score))
        grades.append({"title": grade_title.strip(), "score": float(score), "max_score": mx, "pct": round(float(score) / mx * 100.0, 1), "date": utcnow().date().isoformat()})
        student.grade_records = grades
    if grades:
        student.average_grade_pct = round(sum(float(g["pct"]) for g in grades) / len(grades), 1)

    recent_drop = len(grades) >= 2 and float(grades[-1]["pct"]) < 60.0 and float(grades[-2]["pct"]) < 65.0
    student.falling_behind = bool(student.average_grade_pct < 65.0 or student.attendance_rate_pct < 80.0 or recent_drop)
    if student.falling_behind and not student.watch_id:
        watch = await create_watch(
            session,
            teacher_id,
            f"Falling behind: {student.student_name} ({student.class_name})",
            utcnow() + timedelta(days=1),
            kind="follow_up",
            description=f"Average {student.average_grade_pct}%, attendance {student.attendance_rate_pct}%.",
            priority="high",
            source_ref=f"edu:student:{student.id}",
        )
        student.watch_id = watch.id
    student.updated_at = utcnow()
    await session.flush()
    return student


async def draft_parent_communication(
    session: AsyncSession,
    teacher_id: str,
    student_id: str,
    *,
    note: str | None = None,
    channel: str = "email",
) -> dict[str, Any]:
    """#14 Parent communication drafted into message_drafts; sending stays APPROVAL via message_send."""
    student = await session.get(EduClassroomStudent, student_id)
    if student is None or student.teacher_id != teacher_id:
        raise ValueError(f"Student '{student_id}' not found.")
    parent = student.parent_name or f"Parent/guardian of {student.student_name}"
    body = (
        f"Dear {parent},\n\nA progress update for {student.student_name} in {student.class_name}: "
        f"attendance {student.attendance_rate_pct}%, average grade {student.average_grade_pct}%."
    )
    if note and note.strip():
        body += f"\n\n{note.strip()}"
    body += "\n\nKind regards,\nClass teacher"
    draft = await messaging.create_draft(
        session,
        teacher_id,
        body,
        channel,
        student.parent_contact or None,
        f"Update on {student.student_name} ({student.class_name})",
    )
    return {"draft": draft.to_dict(), "student": student.to_dict(), "send_requires_approval": True}


async def plan_timetable_or_cover(
    session: AsyncSession,
    teacher_id: str,
    title: str,
    starts_at: str | datetime,
    ends_at: str | datetime,
    *,
    lesson_id: str | None = None,
    location: str | None = None,
    cover_teacher: str | None = None,
    notes: str | None = None,
    allow_conflicts: bool = False,
) -> dict[str, Any]:
    """#15 Timetable and cover planning with calendar conflict detection (refuses clashes unless allowed)."""
    start_dt, end_dt = _parse_iso(starts_at), _parse_iso(ends_at)
    if end_dt <= start_dt:
        raise ValueError("ends_at must be after starts_at.")
    conflicts = await calendar_service.detect_conflicts(session, teacher_id, start_dt, end_dt)
    conflict_list = [{"event_id": c.event.id, "title": c.event.title, "starts_at": c.starts_at.isoformat()} for c in conflicts]
    if conflicts and not allow_conflicts:
        return {"scheduled": False, "conflict_count": len(conflicts), "conflicts": conflict_list}

    ev_title = f"[Cover: {cover_teacher}] {title.strip()}" if cover_teacher else title.strip()
    ev = await calendar_service.create_event(
        session,
        teacher_id,
        ev_title,
        start_dt,
        end_dt,
        location=location,
        description=notes or (f"Cover by {cover_teacher}" if cover_teacher else None),
    )
    if lesson_id:
        lesson = await session.get(EduLessonPlan, lesson_id)
        if lesson is not None and lesson.user_id == teacher_id:
            lesson.scheduled_at = start_dt
            lesson.calendar_event_id = ev.id
            lesson.cover_teacher = cover_teacher
            await session.flush()
    return {
        "scheduled": True,
        "event_id": ev.id,
        "title": ev.title,
        "starts_at": start_dt.isoformat(),
        "ends_at": end_dt.isoformat(),
        "cover_teacher": cover_teacher,
        "conflict_count": len(conflicts),
        "conflicts": conflict_list,
    }


# ---------------------------------------------------------------------------
# PARENT / LEARNER WORKFLOWS (#16 - #18)
# ---------------------------------------------------------------------------


async def socratic_homework_helper(
    question: str,
    *,
    subject: str | None = None,
    student_attempt: str | None = None,
    parent_view: bool = False,
    gateway: Any | None = None,
    user_id: str | None = None,
) -> dict[str, Any]:
    """#16 Homework helper that guides instead of answering; parent_view adds a coaching guide."""
    clean = question.strip()
    if not clean:
        raise ValueError("Homework question cannot be empty.")
    guidance = (
        f"Let's work through '{clean}' together. "
        + (f"Looking at your attempt ('{student_attempt.strip()}'), check how you set up the first step." if student_attempt else "Start by writing down what you know.")
    )
    if gateway is not None:
        try:
            res = await gateway.chat(
                [
                    {"role": "system", "content": "You are a Socratic tutor. Never give the final answer. Ask one guiding question at a time and explain the method."},
                    {"role": "user", "content": f"Question: {clean}\nStudent attempt: {student_attempt or '(none)'}"},
                ],
                model="fast",
                priority=Priority.INTERACTIVE,
                user_id=user_id,
            )
            if getattr(res, "content", None):
                guidance = res.content.strip()
        except Exception as exc:
            logger.debug("Homework helper AI fallback: %s", exc)
    out: dict[str, Any] = {
        "question": clean,
        "subject": subject or "General",
        "mode": "parent_view" if parent_view else "student",
        "gives_final_answer": False,
        "guidance": guidance,
        "guiding_questions": [
            "What information are you given, and what are you asked to find?",
            "Which rule or method from class fits this?",
            "Can you try the first step with a simpler example?",
        ],
    }
    if parent_view:
        out["parent_guide"] = {
            "coaching_tip": "Ask your child to explain their reasoning aloud before correcting anything.",
            "check": f"Check the setup (and units, if any) for: {clean}",
            "common_pitfall": "Plugging in numbers before identifying the rule.",
        }
    return out


async def track_online_course(
    session: AsyncSession,
    user_id: str,
    title: str | None = None,
    *,
    provider: str | None = None,
    subject: str | None = None,
    kind: str = "online_course",
    total_modules: int | None = None,
    completed_modules: int | None = None,
    target_date: str | datetime | None = None,
    course_id: str | None = None,
) -> EduCourse:
    """#17 Course/certification tracker with weekly study-reminder watcher."""
    if course_id:
        course = await session.get(EduCourse, course_id)
        if course is None or course.user_id != user_id:
            raise ValueError(f"Course '{course_id}' not found.")
    else:
        clean = (title or "").strip()
        if not clean:
            raise ValueError("Course title cannot be empty.")
        course = EduCourse(user_id=user_id, title=clean, provider=provider, subject=subject, kind=kind, total_modules=max(1, int(total_modules or 10)), completed_modules=0)
        session.add(course)
        await session.flush()
    if total_modules is not None:
        course.total_modules = max(1, int(total_modules))
    if completed_modules is not None:
        course.completed_modules = max(0, min(course.total_modules, int(completed_modules)))
    course.progress_pct = round(course.completed_modules / course.total_modules * 100.0, 1)
    course.status = "completed" if course.completed_modules >= course.total_modules else "active"
    if target_date is not None:
        course.target_date = _parse_iso(target_date)
    if course.status == "active" and not course.reminder_watch_id:
        w = await create_watch(
            session,
            user_id,
            f"Study reminder: {course.title}",
            course.target_date or (utcnow() + timedelta(days=7)),
            kind="follow_up",
            description=f"{course.completed_modules}/{course.total_modules} modules ({course.progress_pct}%).",
            repeat_interval_days=7,
            priority="normal",
            source_ref=f"edu:course:{course.id}",
        )
        course.reminder_watch_id = w.id
    course.updated_at = utcnow()
    await session.flush()
    return course


async def create_skill_roadmap(
    session: AsyncSession,
    user_id: str,
    skill_name: str,
    *,
    goal_level: str = "intermediate",
    weeks: int = 6,
    cadence: str = "weekly",
    target_per_period: int = 3,
) -> EduSkillRoadmap:
    """#18 Skill roadmap: weekly goals plus a habits-engine check-in."""
    clean = skill_name.strip()
    if not clean:
        raise ValueError("skill_name cannot be empty.")
    n = max(1, min(int(weeks), 52))
    milestones = [
        {
            "week": wk,
            "focus": f"{clean}: " + ("foundations and tools" if wk == 1 else ("capstone and self-check" if wk == n else "core projects and drills")),
            "deliverable": f"{target_per_period} practice session(s) and one small week-{wk} piece of work.",
            "completed": False,
        }
        for wk in range(1, n + 1)
    ]
    habit = await habits_service.create_habit(
        session,
        user_id,
        f"Practice {clean}",
        cadence=cadence if cadence in ("daily", "weekly") else "weekly",
        target_per_period=max(1, int(target_per_period)),
        description=f"{n}-week {goal_level} roadmap for {clean}",
    )
    roadmap = EduSkillRoadmap(
        user_id=user_id,
        skill_name=clean,
        goal_level=goal_level.strip() or "intermediate",
        weeks=n,
        weekly_milestones=milestones,
        habit_id=habit.id,
        current_week=1,
    )
    session.add(roadmap)
    await session.flush()
    return roadmap



# ---------------------------------------------------------------------------
# Learning Goals (#19): End-to-end goal planner, tracker, and auto-replanner
# ---------------------------------------------------------------------------


def parse_goal_deadline(deadline_raw: str | datetime) -> datetime:
    """Parse an ISO deadline or relative expression ('in N days', 'in N weeks') into UTC datetime."""
    if isinstance(deadline_raw, datetime):
        return deadline_raw if deadline_raw.tzinfo else deadline_raw.replace(tzinfo=timezone.utc)
    raw = str(deadline_raw).strip().lower()
    now = utcnow()
    if raw.startswith("in "):
        match_days = re.search(r"in\s+(\d+)\s+day", raw)
        if match_days:
            return now + timedelta(days=int(match_days.group(1)))
        match_weeks = re.search(r"in\s+(\d+)\s+week", raw)
        if match_weeks:
            return now + timedelta(weeks=int(match_weeks.group(1)))
    try:
        dt = datetime.fromisoformat(str(deadline_raw).replace("Z", "+00:00"))
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    except Exception as exc:
        raise ValueError(
            f"Invalid deadline '{deadline_raw}'. Expected ISO format (e.g. '2026-12-31') or 'in N days'."
        ) from exc


async def create_learning_goal(
    session: AsyncSession,
    user_id: str,
    goal: str,
    deadline: str | datetime,
    *,
    course: dict[str, Any] | None = None,
    resources: list[dict[str, Any]] | None = None,
    target_daily_minutes: int = 45,
    schedule_study_blocks: bool = False,
) -> EduLearningGoal:
    """Create a structured learning goal, break down syllabus/resources, and build day-by-day tasks."""
    clean_goal = goal.strip()
    if not clean_goal:
        raise ValueError("goal cannot be empty.")

    target_dt = parse_goal_deadline(deadline)
    now = utcnow()
    days_left = (target_dt.date() - now.date()).days
    if days_left < 1:
        raise ValueError("Deadline must be at least 1 day in the future.")

    clean_course = dict(course or {})
    raw_resources = list(resources or [])
    clean_resources: list[dict[str, Any]] = []
    for idx, r in enumerate(raw_resources, 1):
        item = dict(r)
        if "id" not in item:
            item["id"] = f"res_{idx}"
        clean_resources.append(item)

    # Extract syllabus units / topics if available
    syllabus_text = str(clean_course.get("syllabus") or clean_course.get("outline") or "").strip()
    syllabus_lines = [
        line.strip("- *#1234567890.").strip()
        for line in syllabus_text.splitlines()
        if line.strip() and len(line.strip()) > 3
    ]

    total_days = min(days_left, 180)  # capped horizon
    milestones: list[dict[str, Any]] = []

    for d in range(1, total_days + 1):
        day_date = now.date() + timedelta(days=d)
        if d == total_days:
            focus_title = "Final Review & Exam Readiness Checklist"
            focus_desc = "Consolidate all notes, review weak cards, and complete final practice quiz."
            linked_ids = [r["id"] for r in clean_resources]
        elif d == total_days - 1 and total_days > 2:
            focus_title = "Comprehensive Mock Exam & Practice Quiz"
            focus_desc = "Test overall knowledge under timed conditions; identify weak areas."
            linked_ids = [r["id"] for r in clean_resources]
        else:
            if syllabus_lines:
                topic = syllabus_lines[(d - 1) % len(syllabus_lines)]
                focus_title = f"Topic {d}: {topic}"
            else:
                focus_title = f"Study Session {d}: Core Concepts & Drills"
            focus_desc = f"Study material for {clean_goal}, review notes, and work through active exercises."
            linked_ids = [clean_resources[(d - 1) % len(clean_resources)]["id"]] if clean_resources else []

        # Create user task linked to this goal day
        res_summary = ", ".join(linked_ids) if linked_ids else "none"
        task_record = await tasks.create_task(
            session,
            user_id,
            title=f"[{clean_goal}] Day {d}: {focus_title}",
            notes=f"{focus_desc}\nLinked resources: {res_summary}",
            priority=2,
            due_at=day_date.isoformat(),
            source="agent",
        )

        cal_event_id: str | None = None
        if schedule_study_blocks:
            try:
                starts_at = datetime.combine(day_date, datetime.min.time().replace(hour=18)).replace(
                    tzinfo=timezone.utc
                )
                ends_at = starts_at + timedelta(minutes=max(15, int(target_daily_minutes)))
                evt = await calendar_service.create_event(
                    session,
                    user_id,
                    title=f"[Study] {clean_goal} - Day {d}",
                    starts_at=starts_at.isoformat(),
                    ends_at=ends_at.isoformat(),
                    notes=focus_title,
                )
                cal_event_id = evt.id
            except Exception:
                cal_event_id = None

        milestones.append(
            {
                "day": d,
                "date": day_date.isoformat(),
                "title": focus_title,
                "description": focus_desc,
                "resource_ids": linked_ids,
                "task_id": task_record.id,
                "calendar_event_id": cal_event_id,
                "status": "open",
            }
        )

    goal_obj = EduLearningGoal(
        user_id=user_id,
        goal=clean_goal,
        deadline=target_dt,
        course=clean_course,
        resources=clean_resources,
        plan={
            "target_daily_minutes": int(target_daily_minutes),
            "total_days": total_days,
            "created_at": now.isoformat(),
            "milestones": milestones,
        },
        status="active",
        created_at=now,
        updated_at=now,
    )
    session.add(goal_obj)
    await session.flush()
    return goal_obj


async def get_learning_goal(session: AsyncSession, user_id: str, goal_id: str) -> EduLearningGoal:
    """Retrieve learning goal and sync milestone statuses with actual task records."""
    stmt = select(EduLearningGoal).where(EduLearningGoal.id == goal_id, EduLearningGoal.user_id == user_id)
    goal = (await session.execute(stmt)).scalars().first()
    if not goal:
        raise LookupError(f"Learning goal '{goal_id}' not found.")

    # Synchronize milestone task statuses with live tasks table
    milestones = (goal.plan or {}).get("milestones", [])
    task_ids = [m["task_id"] for m in milestones if m.get("task_id")]
    if task_ids:
        t_stmt = select(tasks.Task).where(tasks.Task.id.in_(task_ids))
        db_tasks = {t.id: t for t in (await session.execute(t_stmt)).scalars().all()}
        modified = False
        for m in milestones:
            tid = m.get("task_id")
            if tid in db_tasks:
                actual = "done" if db_tasks[tid].status == "done" else "open"
                if m.get("status") != actual:
                    m["status"] = actual
                    modified = True
        if modified:
            goal.plan["milestones"] = milestones
            session.add(goal)
            await session.flush()

    return goal


async def list_learning_goals(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = None,
) -> list[EduLearningGoal]:
    """List all learning goals for a user, optionally filtered by status."""
    stmt = select(EduLearningGoal).where(EduLearningGoal.user_id == user_id)
    if status:
        stmt = stmt.where(EduLearningGoal.status == status)
    stmt = stmt.order_by(EduLearningGoal.deadline.asc())
    return list((await session.execute(stmt)).scalars().all())


async def update_learning_goal(
    session: AsyncSession,
    user_id: str,
    goal_id: str,
    updates: dict[str, Any],
) -> EduLearningGoal:
    """Update goal attributes, course details, status, or target deadline."""
    goal = await get_learning_goal(session, user_id, goal_id)
    if "goal" in updates and str(updates["goal"]).strip():
        goal.goal = str(updates["goal"]).strip()
    if "deadline" in updates and updates["deadline"]:
        goal.deadline = parse_goal_deadline(updates["deadline"])
    if "course" in updates and isinstance(updates["course"], dict):
        current_course = dict(goal.course or {})
        current_course.update(updates["course"])
        goal.course = current_course
    if "status" in updates and str(updates["status"]) in ("active", "completed", "paused", "abandoned"):
        goal.status = str(updates["status"])

    goal.updated_at = utcnow()
    session.add(goal)
    await session.flush()
    return goal


async def add_goal_resource(
    session: AsyncSession,
    user_id: str,
    goal_id: str,
    resource: dict[str, Any],
) -> EduLearningGoal:
    """Add a book, document, website, or YouTube video to the learning goal's resource library."""
    goal = await get_learning_goal(session, user_id, goal_id)
    res_list = list(goal.resources or [])
    new_res = dict(resource)
    if "id" not in new_res:
        new_res["id"] = f"res_{len(res_list) + 1}"

    # If YouTube link provided, try to fetch video transcript metadata
    if new_res.get("kind") == "youtube" and new_res.get("url"):
        try:
            from .youtube import get_youtube_transcript

            t_data = await get_youtube_transcript(str(new_res["url"]))
            new_res["video_id"] = t_data["video_id"]
            new_res["duration_seconds"] = t_data["duration_seconds"]
            new_res["snippet_count"] = t_data["snippet_count"]
            new_res["transcript_preview"] = t_data["text"][:300]
        except Exception as exc:
            logger.info("Could not auto-fetch YouTube transcript for %s: %s", new_res.get("url"), exc)

    res_list.append(new_res)
    goal.resources = res_list
    goal.updated_at = utcnow()
    session.add(goal)
    await session.flush()
    return goal


async def replan_learning_goal(
    session: AsyncSession,
    user_id: str,
    goal_id: str,
    *,
    new_deadline: str | datetime | None = None,
) -> dict[str, Any]:
    """Re-plan unfinished tasks when study sessions are missed or overdue.

    Redistributes remaining tasks evenly across available days up to the deadline.
    Approval not required since it only modifies the user's personal study plan.
    """
    goal = await get_learning_goal(session, user_id, goal_id)
    if new_deadline:
        goal.deadline = parse_goal_deadline(new_deadline)

    now = utcnow()
    today = now.date()
    target_date = (goal.deadline if goal.deadline.tzinfo else goal.deadline.replace(tzinfo=timezone.utc)).date()
    remaining_days = (target_date - today).days
    if remaining_days < 1:
        raise ValueError("Cannot replan: deadline is today or in the past. Please update deadline first.")

    milestones = list((goal.plan or {}).get("milestones", []))
    open_milestones = [m for m in milestones if m.get("status") != "done"]

    if not open_milestones:
        return {
            "goal_id": goal.id,
            "goal": goal.goal,
            "days_left": remaining_days,
            "changes": [],
            "plan": goal.plan,
            "message": "All milestones are completed. No rescheduling needed.",
        }

    changes: list[dict[str, Any]] = []

    for idx, m in enumerate(open_milestones):
        day_offset = int(idx * remaining_days / len(open_milestones))
        new_date_iso = (today + timedelta(days=day_offset)).isoformat()
        old_date_iso = m.get("date")

        if old_date_iso != new_date_iso:
            m["date"] = new_date_iso
            tid = m.get("task_id")
            if tid:
                t_stmt = select(tasks.Task).where(tasks.Task.id == tid)
                t = (await session.execute(t_stmt)).scalars().first()
                if t:
                    t.due_at = tasks.parse_dt(new_date_iso)
                    session.add(t)

            changes.append(
                {
                    "task_id": tid,
                    "title": m.get("title"),
                    "old_date": old_date_iso,
                    "new_date": new_date_iso,
                    "reason": "Rescheduled missed or pending study session across remaining days",
                }
            )

    goal.plan["milestones"] = milestones
    goal.plan["last_replanned_at"] = now.isoformat()
    goal.updated_at = now
    session.add(goal)
    await session.flush()

    return {
        "goal_id": goal.id,
        "goal": goal.goal,
        "days_left": remaining_days,
        "changes": changes,
        "plan": goal.plan,
        "message": f"Successfully replanned {len(changes)} study task(s) across remaining {remaining_days} day(s).",
    }


async def get_goal_progress(session: AsyncSession, user_id: str, goal_id: str) -> dict[str, Any]:
    """Calculate comprehensive progress, overdue metrics, and next upcoming study task."""
    goal = await get_learning_goal(session, user_id, goal_id)
    data = goal.to_dict()
    milestones = (goal.plan or {}).get("milestones", [])
    next_task = next((m for m in milestones if m.get("status") != "done"), None)

    return {
        "goal_id": goal.id,
        "goal": goal.goal,
        "deadline": goal.deadline.isoformat(),
        "days_left": data["days_left"],
        "progress": data["progress"],
        "next_task": next_task,
        "resources_count": len(goal.resources or []),
        "resources": goal.resources or [],
    }
