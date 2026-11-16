"""Quiz builder (edu_quiz_*): 7 question types, adaptive study weak-topic targeting, deterministic + AI rubric marking."""

from __future__ import annotations

import json
import logging
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.documents import service as document_service
from steer.documents.models import DocumentChunk
from steer.llm.types import Priority
from steer.ocr.models import OcrScan
from steer.study.models import Flashcard
from steer.templates import service as template_service

from .models import EduQuiz, EduQuizAttempt

logger = logging.getLogger(__name__)

QUESTION_TYPES = (
    "mcq",
    "true_false",
    "fill_blank",
    "matching",
    "ordering",
    "short_answer",
    "image_based",
)


async def document_text(session: AsyncSession, user_id: str, document_id: str, *, max_chars: int = 8000) -> str:
    """Rebuild a document's extracted text from its indexed chunks (empty if missing or not owned)."""
    doc = await document_service.get_document(session, user_id, document_id)
    if doc is None:
        return ""
    chunks = list(
        (
            await session.scalars(
                select(DocumentChunk)
                .where(DocumentChunk.user_id == user_id, DocumentChunk.document_id == document_id)
                .order_by(DocumentChunk.chunk_index.asc())
            )
        ).all()
    )
    return "\n".join(c.content for c in chunks)[:max_chars]


async def detect_user_weak_topics(session: AsyncSession, user_id: str, *, limit: int = 5) -> list[str]:
    """Inspect study engine flashcards (low ease_factor or low last_quality) to adapt quiz difficulty & topics."""
    cards = list(
        (
            await session.scalars(
                select(Flashcard)
                .where(Flashcard.user_id == user_id)
                .order_by(Flashcard.ease_factor.asc(), Flashcard.updated_at.desc())
                .limit(50)
            )
        ).all()
    )
    weak: list[str] = []
    for c in cards:
        is_weak = (c.ease_factor is not None and c.ease_factor < 2.3) or (
            c.last_quality is not None and c.last_quality <= 2
        )
        if not is_weak:
            continue
        for t in c.tags or []:
            clean = str(t).strip().lower()
            if clean and clean not in weak:
                weak.append(clean)
        if not c.tags and c.front:
            head = c.front.split("?")[0].strip()[:40].lower()
            if head and head not in weak:
                weak.append(head)
        if len(weak) >= limit:
            break
    return weak


def _build_deterministic_questions(
    title: str,
    source_text: str,
    *,
    question_types: list[str],
    num_questions: int,
    weak_topics: list[str],
    image_document_id: str | None = None,
    timed_seconds_per_round: int | None = None,
) -> list[dict[str, Any]]:
    sentences = [
        s.strip()
        for s in re.split(r"[.\n]+", source_text or title)
        if len(s.strip()) >= 12
    ]
    if not sentences:
        sentences = [
            f"{title} establishes core principles and definitions",
            f"Applying {title} requires verifying assumptions and units",
            f"Common pitfalls in {title} involve boundary conditions",
        ]

    q_types = [t for t in question_types if t in QUESTION_TYPES] or list(QUESTION_TYPES[:6])
    questions: list[dict[str, Any]] = []
    round_time = timed_seconds_per_round or 45

    for idx in range(max(1, num_questions)):
        qtype = q_types[idx % len(q_types)]
        sent = sentences[idx % len(sentences)]
        words = [w.strip(",:;()[]") for w in sent.split() if len(w.strip(",:;()[]")) >= 4]
        key_term = words[-1] if words else "concept"
        topic = weak_topics[idx % len(weak_topics)] if weak_topics else (words[0].lower() if words else "core")
        qid = f"q{idx + 1}"

        if qtype == "mcq":
            questions.append(
                {
                    "id": qid,
                    "type": "mcq",
                    "topic": topic,
                    "prompt": f"Which statement or key term best completes: '{sent[:80]}'?",
                    "options": [key_term, "unrelated_distractor_a", "unrelated_distractor_b", "none_of_these"],
                    "answer": key_term,
                    "points": 1.0,
                    "time_limit_s": round_time,
                }
            )
        elif qtype == "true_false":
            questions.append(
                {
                    "id": qid,
                    "type": "true_false",
                    "topic": topic,
                    "prompt": f"True or False: {sent}.",
                    "options": ["true", "false"],
                    "answer": True,
                    "points": 1.0,
                    "time_limit_s": round_time,
                }
            )
        elif qtype == "fill_blank":
            masked = re.sub(re.escape(key_term), "_____", sent, count=1, flags=re.IGNORECASE)
            if "_____" not in masked:
                masked = f"{sent} (key term: _____)"
            questions.append(
                {
                    "id": qid,
                    "type": "fill_blank",
                    "topic": topic,
                    "prompt": f"Fill in the blank: {masked}",
                    "answer": key_term,
                    "points": 1.0,
                    "time_limit_s": round_time,
                }
            )
        elif qtype == "matching":
            pairs = {
                "Term A": words[0] if len(words) > 0 else "Definition 1",
                "Term B": words[-1] if len(words) > 1 else "Definition 2",
            }
            questions.append(
                {
                    "id": qid,
                    "type": "matching",
                    "topic": topic,
                    "prompt": "Match each prompt key to its corresponding concept:",
                    "left": list(pairs.keys()),
                    "right": list(pairs.values()),
                    "answer": pairs,
                    "points": 2.0,
                    "time_limit_s": round_time,
                }
            )
        elif qtype == "ordering":
            seq_items = [
                f"Step 1: Identify {words[0] if words else 'problem'}",
                f"Step 2: Analyze {key_term}",
                "Step 3: Verify final conclusion",
            ]
            questions.append(
                {
                    "id": qid,
                    "type": "ordering",
                    "topic": topic,
                    "prompt": "Place the following steps in the correct chronological/logical order:",
                    "items": list(reversed(seq_items)),
                    "answer": seq_items,
                    "points": 2.0,
                    "time_limit_s": round_time,
                }
            )
        elif qtype == "image_based":
            questions.append(
                {
                    "id": qid,
                    "type": "image_based",
                    "topic": topic,
                    "image_document_id": image_document_id or "scanned_notes",
                    "prompt": f"Based on the scanned diagram/notes ('{sent[:60]}'), identify the key term:",
                    "answer": key_term,
                    "points": 1.0,
                    "time_limit_s": round_time,
                }
            )
        else:  # short_answer
            kw_list = list(dict.fromkeys([w.lower() for w in words[:4] if len(w) >= 4])) or [key_term.lower()]
            questions.append(
                {
                    "id": qid,
                    "type": "short_answer",
                    "topic": topic,
                    "prompt": f"Explain in 1-3 sentences: {sent}",
                    "answer": sent,
                    "rubric": {
                        "required_keywords": kw_list,
                        "criteria": f"Must accurately explain {key_term} in context.",
                    },
                    "points": 3.0,
                    "time_limit_s": round_time * 2,
                }
            )
    return questions


async def create_quiz(
    session: AsyncSession,
    user_id: str,
    title: str,
    *,
    subject: str | None = None,
    notes: str | None = None,
    document_id: str | None = None,
    ocr_scan_id: str | None = None,
    question_types: list[str] | None = None,
    num_questions: int = 6,
    difficulty: str = "adaptive",
    timed_seconds_per_round: int | None = 45,
    custom_questions: list[dict[str, Any]] | None = None,
    gateway: Any | None = None,
) -> EduQuiz:
    """Create a multi-type quiz adapting to weak study topics and optional OCR/document sources.

    With a gateway, the questions are written by the AI from the source material and checked (education/ai_content.py);
    if the AI is unavailable or too few questions pass the checks, the deterministic builder is used instead."""
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Quiz title cannot be empty.")

    source_chunks: list[str] = []
    if notes and notes.strip():
        source_chunks.append(notes.strip())

    source_type = "notes"
    source_ref: str | None = None
    if document_id:
        source_type = "document"
        source_ref = document_id
        doc_text = await document_text(session, user_id, document_id)
        if doc_text:
            source_chunks.append(doc_text)
    if ocr_scan_id:
        source_type = "ocr"
        source_ref = ocr_scan_id
        scan = await session.get(OcrScan, ocr_scan_id)
        if scan is not None and scan.user_id == user_id and scan.raw_text:
            source_chunks.append(scan.raw_text)

    weak_topics = await detect_user_weak_topics(session, user_id)
    effective_diff = difficulty.strip().lower() or "adaptive"
    if effective_diff == "adaptive":
        effective_diff = "hard" if not weak_topics else "targeted_remedial"

    if custom_questions is not None:
        qs = list(custom_questions)
    else:
        req_types = list(question_types) if question_types else [
            "mcq",
            "true_false",
            "fill_blank",
            "matching",
            "ordering",
            "short_answer",
        ]
        qs = []
        if gateway is not None:
            from .ai_content import ai_quiz_questions

            wanted = max(1, min(num_questions, 30))
            qs = await ai_quiz_questions(gateway, user_id, clean_title, subject=subject, source_text="\n".join(source_chunks),
                                         question_types=req_types, num_questions=wanted, difficulty=effective_diff, weak_topics=weak_topics)
            if len(qs) < max(1, (wanted + 1) // 2):
                qs = []  # not enough good questions: use the deterministic builder
        if not qs and (ocr_scan_id or document_id):
            if "image_based" not in req_types:
                req_types.append("image_based")
        qs = qs or _build_deterministic_questions(
            clean_title,
            "\n".join(source_chunks),
            question_types=req_types,
            num_questions=max(1, min(num_questions, 30)),
            weak_topics=weak_topics,
            image_document_id=document_id or ocr_scan_id,
            timed_seconds_per_round=timed_seconds_per_round,
        )

    quiz = EduQuiz(
        user_id=user_id,
        title=clean_title,
        subject=subject.strip() if subject else None,
        difficulty=effective_diff,
        source_type=source_type,
        source_ref=source_ref,
        timed_seconds_per_round=timed_seconds_per_round,
        questions=qs,
        weak_topics_targeted=weak_topics,
    )
    session.add(quiz)
    await session.flush()
    return quiz


async def _mark_short_answer(
    question: dict[str, Any],
    given: Any,
    *,
    gateway: Any | None = None,
    user_id: str | None = None,
) -> tuple[float, bool, str]:
    pts = float(question.get("points") or 3.0)
    text = str(given or "").strip()
    if not text:
        return 0.0, False, "No answer provided."

    rubric = question.get("rubric") or {}
    req_kw = [str(k).lower() for k in (rubric.get("required_keywords") or []) if str(k).strip()]

    if gateway is not None:
        prompt = (
            "Mark this short-answer student response against the rubric. "
            "Return JSON ONLY: {\"score_ratio\": 0.0..1.0, \"feedback\": \"short constructive feedback\"}.\n"
            f"Question: {question.get('prompt')}\n"
            f"Reference answer: {question.get('answer')}\n"
            f"Rubric: {json.dumps(rubric)}\n"
            f"Student response: {text}"
        )
        try:
            res = await gateway.chat(
                [{"role": "user", "content": prompt}],
                model="fast",
                priority=Priority.BACKGROUND,
                user_id=user_id,
            )
            raw = (getattr(res, "content", None) or "").strip()
            m = re.search(r"\{.*\}", raw, re.S)
            if m:
                parsed = json.loads(m.group(0))
                ratio = max(0.0, min(1.0, float(parsed.get("score_ratio", 0.0))))
                score = round(pts * ratio, 2)
                return score, ratio >= 0.6, str(parsed.get("feedback") or "Marked against rubric.")
        except Exception as exc:
            logger.debug("AI short-answer rubric mark fell back to deterministic rubric: %s", exc)

    # Deterministic keyword rubric fallback
    if not req_kw:
        exp_words = [w.lower() for w in str(question.get("answer") or "").split() if len(w) >= 4]
        req_kw = exp_words[:3] or ["concept"]
    lower_resp = text.lower()
    matched = [k for k in req_kw if k in lower_resp]
    ratio = len(matched) / max(1, len(req_kw))
    score = round(pts * ratio, 2)
    is_ok = ratio >= 0.6
    missing = [k for k in req_kw if k not in lower_resp]
    fb = (
        "Strong rubric coverage."
        if is_ok
        else f"Partial credit ({len(matched)}/{len(req_kw)} key concepts). Review: {', '.join(missing[:3])}."
    )
    return score, is_ok, fb


async def mark_quiz_attempt(
    session: AsyncSession,
    user_id: str,
    quiz_id: str,
    answers: dict[str, Any],
    *,
    duration_seconds: int | None = None,
    gateway: Any | None = None,
) -> EduQuizAttempt:
    """Deterministically mark MCQ, T/F, fill-blank, matching, ordering, image_based; AI-rubric mark short_answer."""
    quiz = await session.get(EduQuiz, quiz_id)
    if quiz is None or quiz.user_id != user_id:
        raise ValueError(f"Quiz '{quiz_id}' not found.")

    marked_items: list[dict[str, Any]] = []
    total_score = 0.0
    max_score = 0.0
    weak_topics: list[str] = []

    for q in quiz.questions or []:
        qid = str(q.get("id") or "")
        qtype = str(q.get("type") or "mcq").lower()
        pts = float(q.get("points") or 1.0)
        max_score += pts
        given = answers.get(qid)
        expected = q.get("answer")
        topic = str(q.get("topic") or quiz.subject or "general").strip().lower()

        if qtype == "short_answer":
            awarded, is_correct, feedback = await _mark_short_answer(
                q, given, gateway=gateway, user_id=user_id
            )
        elif qtype == "true_false":
            norm_g = str(given).strip().lower() in ("true", "1", "yes", "t") if given is not None else None
            norm_e = bool(expected) if isinstance(expected, bool) else str(expected).strip().lower() in ("true", "1", "yes", "t")
            is_correct = norm_g == norm_e
            awarded = pts if is_correct else 0.0
            feedback = "Correct." if is_correct else f"Expected {norm_e}."
        elif qtype == "matching":
            if isinstance(given, dict) and isinstance(expected, dict) and expected:
                correct_pairs = sum(
                    1
                    for k, v in expected.items()
                    if str(given.get(k, "")).strip().lower() == str(v).strip().lower()
                )
                ratio = correct_pairs / len(expected)
                awarded = round(pts * ratio, 2)
                is_correct = correct_pairs == len(expected)
                feedback = f"Matched {correct_pairs}/{len(expected)} pairs."
            else:
                awarded, is_correct, feedback = 0.0, False, "Expected a key-value mapping."
        elif qtype == "ordering":
            norm_g_list = [str(x).strip().lower() for x in (given if isinstance(given, list) else [])]
            norm_e_list = [str(x).strip().lower() for x in (expected if isinstance(expected, list) else [])]
            is_correct = bool(norm_e_list) and norm_g_list == norm_e_list
            awarded = pts if is_correct else 0.0
            feedback = "Correct sequence." if is_correct else "Order did not match expected sequence."
        else:  # mcq, fill_blank, image_based
            norm_g_s = str(given or "").strip().lower()
            norm_e_s = str(expected or "").strip().lower()
            is_correct = bool(norm_e_s) and norm_g_s == norm_e_s
            awarded = pts if is_correct else 0.0
            feedback = "Correct." if is_correct else f"Expected '{expected}'."

        total_score += awarded
        if not is_correct and topic and topic not in weak_topics:
            weak_topics.append(topic)

        marked_items.append(
            {
                "question_id": qid,
                "type": qtype,
                "topic": topic,
                "given": given,
                "awarded": awarded,
                "points": pts,
                "is_correct": is_correct,
                "feedback": feedback,
            }
        )

    pct = round((total_score / max_score) * 100.0, 2) if max_score > 0 else 0.0
    attempt = EduQuizAttempt(
        quiz_id=quiz.id,
        user_id=user_id,
        answers=dict(answers),
        marked_items=marked_items,
        total_score=round(total_score, 2),
        max_score=round(max_score, 2),
        percentage=pct,
        weak_topics=weak_topics,
        duration_seconds=duration_seconds,
    )
    session.add(attempt)
    await session.flush()
    return attempt


async def export_quiz_to_worksheet(
    session: AsyncSession,
    user_id: str,
    quiz_id: str,
    *,
    include_answer_key: bool = True,
) -> dict[str, Any]:
    """Export a quiz into a printable worksheet and optional answer key via the templates engine."""
    quiz = await session.get(EduQuiz, quiz_id)
    if quiz is None or quiz.user_id != user_id:
        raise ValueError(f"Quiz '{quiz_id}' not found.")

    tpl_body = (
        "# {{title}}\n"
        "Subject: {{subject|General}} | Difficulty: {{difficulty}}\n\n"
        "## Questions\n"
        "{{#each items}}"
        "{{index}}. ({{this.type}}, {{this.points}} pts) {{this.prompt}}\n"
        "{{/each}}\n"
        "{{#if answer_key}}\n"
        "## Answer Key\n"
        "{{answer_key}}\n"
        "{{/if}}"
    )
    tpl = await template_service.save_template(
        session,
        user_id,
        name=f"Worksheet: {quiz.title[:60]}",
        body=tpl_body,
        category="education",
        description="Auto-exported quiz worksheet",
    )
    ak_lines = [f"{i + 1}. {q.get('id')}: {q.get('answer')}" for i, q in enumerate(quiz.questions or [])]
    filled = await template_service.fill(
        session,
        user_id,
        tpl,
        {
            "title": quiz.title,
            "subject": quiz.subject or "General",
            "difficulty": quiz.difficulty,
            "items": quiz.questions or [],
            "answer_key": "\n".join(ak_lines) if include_answer_key else "",
        },
        title=f"{quiz.title} - Worksheet",
        save=True,
    )
    quiz.worksheet_doc_id = filled.get("document_id")
    await session.flush()
    return {
        "quiz_id": quiz.id,
        "template_id": tpl.id,
        "document_id": filled.get("document_id"),
        "worksheet_text": filled.get("body"),
    }
