"""Sharing layer: 6-char codes, QR/link/Wi-Fi/Bluetooth bundles, conflict resolution, live quiz, exam, relay."""

from __future__ import annotations

import hashlib
import json
import os
import secrets
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow

from .models import (
    JOIN_RULES,
    SHARE_KINDS,
    SHARE_ROLES,
    EduShare,
    EduShareMember,
    EduShareSubmission,
    sanitize_sealed_exam_payload,
)

# Unambiguous 32-char alphabet (excludes 0/O, 1/I/L)
SHARE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
MAX_SHARE_BUNDLE_BYTES = 512_000
MAX_SHARE_SUBMISSION_BYTES = 32_768
MAX_SUBMISSIONS_PER_USER_PER_SHARE = 100


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _parse_iso(value: str | datetime | None) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return _as_utc(value)
    dt = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    return _as_utc(dt)


def compute_content_hash(kind: str, title: str, payload: dict[str, Any]) -> str:
    canonical = json.dumps(
        {"kind": kind, "title": title, "payload": payload or {}},
        sort_keys=True,
        ensure_ascii=False,
        default=str,
    )
    if len(canonical.encode("utf-8")) > MAX_SHARE_BUNDLE_BYTES:
        raise ValueError(f"Share payload exceeds maximum transport size ({MAX_SHARE_BUNDLE_BYTES} bytes).")
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


async def _generate_unique_code(session: AsyncSession, length: int = 6) -> str:
    for _ in range(30):
        candidate = "".join(secrets.choice(SHARE_CODE_ALPHABET) for _ in range(length))
        exists = await session.scalar(select(EduShare.id).where(EduShare.code == candidate))
        if exists is None:
            return candidate
    raise RuntimeError("Could not allocate unique 6-character share code.")


def build_qr_and_links(code: str, *, base_url: str | None = None) -> dict[str, Any]:
    root = (base_url or os.environ.get("STEER_PUBLIC_BASE_URL") or "http://localhost:8000").rstrip("/")
    public_url = f"{root}/s/{code}"
    join_url = f"{root}/s/{code}/join"
    return {
        "code": code,
        "public_url": public_url,
        "join_url": join_url,
        "qr_payload": json.dumps({"v": 1, "code": code, "url": public_url}, separators=(",", ":")),
    }


async def create_share(
    session: AsyncSession,
    owner_id: str,
    kind: str,
    title: str,
    payload: dict[str, Any],
    *,
    description: str | None = None,
    permission_default: str = "participant",
    join_rule: str = "code",
    sealed_answers: dict[str, Any] | None = None,
    window_starts_at: str | datetime | None = None,
    window_ends_at: str | datetime | None = None,
    expires_at: str | datetime | None = None,
    base_url: str | None = None,
) -> dict[str, Any]:
    norm_kind = kind.strip().lower()
    if norm_kind not in SHARE_KINDS:
        raise ValueError(f"Unsupported share kind '{kind}'. Allowed: {', '.join(SHARE_KINDS)}")
    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Share title cannot be empty.")
    perm = permission_default.strip().lower()
    if perm not in SHARE_ROLES:
        raise ValueError(f"Unsupported permission '{permission_default}'.")
    if norm_kind == "progress_summary":
        perm = "viewer"
    j_rule = join_rule.strip().lower()
    if j_rule not in JOIN_RULES:
        raise ValueError(f"Unsupported join_rule '{join_rule}'.")

    c_hash = compute_content_hash(norm_kind, clean_title, payload or {})
    code = await _generate_unique_code(session)

    merged_sealed = dict(sealed_answers or {})
    if norm_kind == "exam_session":
        for q in (payload or {}).get("questions") or []:
            if isinstance(q, dict):
                qid = str(q.get("id") or "")
                ans = q.get("answer", q.get("correct_answer"))
                if qid and ans is not None and qid not in merged_sealed:
                    merged_sealed[qid] = ans

    share = EduShare(
        code=code,
        owner_id=owner_id,
        kind=norm_kind,
        title=clean_title,
        description=description.strip() if description else None,
        permission_default=perm,
        join_rule=j_rule,
        version=1,
        content_hash=c_hash,
        payload=dict(payload or {}),
        sealed_answers=merged_sealed,
        window_starts_at=_parse_iso(window_starts_at),
        window_ends_at=_parse_iso(window_ends_at),
        expires_at=_parse_iso(expires_at),
        active=True,
    )
    session.add(share)
    await session.flush()

    owner_member = EduShareMember(
        share_id=share.id,
        user_id=owner_id,
        display_name="Owner",
        role="owner",
        status="joined",
    )
    session.add(owner_member)
    await session.flush()

    return {
        **share.to_dict(include_sealed=True),
        **build_qr_and_links(share.code, base_url=base_url),
    }


async def get_share_by_code(session: AsyncSession, code: str) -> EduShare | None:
    clean = code.strip().upper()
    return await session.scalar(select(EduShare).where(EduShare.code == clean))


def is_share_expired(share: EduShare, *, now: datetime | None = None) -> bool:
    if not share.active:
        return True
    ref_now = _as_utc(now) or utcnow()
    exp = _as_utc(share.expires_at)
    return bool(exp is not None and ref_now >= exp)


def are_exam_answers_unsealed(share: EduShare, *, now: datetime | None = None) -> bool:
    if share.kind != "exam_session":
        return True
    ref_now = _as_utc(now) or utcnow()
    w_end = _as_utc(share.window_ends_at)
    return bool(w_end is not None and ref_now >= w_end)


async def get_public_share_view(
    session: AsyncSession,
    code: str,
    *,
    requester_id: str | None = None,
    base_url: str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    share = await get_share_by_code(session, code)
    if share is None:
        raise LookupError(f"Share '{code}' not found.")
    if is_share_expired(share, now=now):
        raise PermissionError(f"Share '{code}' has expired or is inactive.")

    ref_now = _as_utc(now) or utcnow()
    w_start = _as_utc(share.window_starts_at)
    not_started = bool(w_start is not None and ref_now < w_start)
    unsealed = are_exam_answers_unsealed(share, now=ref_now)

    members = list(
        (
            await session.scalars(
                select(EduShareMember).where(
                    EduShareMember.share_id == share.id,
                    EduShareMember.status == "joined",
                )
            )
        ).all()
    )
    is_admitted = bool(
        requester_id
        and (requester_id == share.owner_id or any(m.user_id == requester_id for m in members))
    )
    restricted_by_approval = share.join_rule == "approved" and not is_admitted

    if restricted_by_approval:
        public_payload: dict[str, Any] = {
            "notice": "Owner approval is required to view this shared material.",
            "approval_required": True,
        }
    elif share.kind == "exam_session" and not_started:
        public_payload = {"notice": "Exam window has not started yet.", "questions": []}
    elif share.kind == "exam_session" and not unsealed:
        public_payload = sanitize_sealed_exam_payload(share.payload)
    else:
        public_payload = dict(share.payload or {})

    out = {
        **share.to_dict(include_sealed=(unsealed and not restricted_by_approval)),
        "payload": public_payload,
        "approval_required": restricted_by_approval,
        "exam_answers_sealed": share.kind == "exam_session" and not unsealed,
        "participant_count": len(members),
        **build_qr_and_links(share.code, base_url=base_url),
    }
    return out


def export_transport_bundle(share: EduShare, *, base_url: str | None = None) -> dict[str, Any]:
    """Build a self-contained, size-capped JSON bundle for Wi-Fi Direct / Bluetooth / offline file transfer."""
    bundle = {
        "schema_version": 1,
        "code": share.code,
        "owner_id": share.owner_id,
        "kind": share.kind,
        "title": share.title,
        "description": share.description,
        "permission_default": share.permission_default,
        "join_rule": share.join_rule,
        "version": share.version,
        "content_hash": share.content_hash,
        "payload": share.payload or {},
        "window_starts_at": share.window_starts_at.isoformat() if share.window_starts_at else None,
        "window_ends_at": share.window_ends_at.isoformat() if share.window_ends_at else None,
        "expires_at": share.expires_at.isoformat() if share.expires_at else None,
        "updated_at": share.updated_at.isoformat() if share.updated_at else utcnow().isoformat(),
        **build_qr_and_links(share.code, base_url=base_url),
    }
    encoded = json.dumps(bundle, ensure_ascii=False, default=str).encode("utf-8")
    if len(encoded) > MAX_SHARE_BUNDLE_BYTES:
        raise ValueError("Transport bundle exceeds size cap.")
    return bundle


async def _ensure_owner_member(session: AsyncSession, share_id: str, owner_id: str) -> None:
    existing = await session.scalar(
        select(EduShareMember).where(
            EduShareMember.share_id == share_id,
            EduShareMember.user_id == owner_id,
        )
    )
    if existing is None:
        session.add(
            EduShareMember(
                share_id=share_id,
                user_id=owner_id,
                display_name="Owner",
                role="owner",
                status="joined",
            )
        )


async def import_transport_bundle(
    session: AsyncSession,
    user_id: str,
    bundle: dict[str, Any],
    *,
    base_url: str | None = None,
) -> dict[str, Any]:
    """Import a Wi-Fi/Bluetooth share bundle safely: owner-only updates, isolated caller copy otherwise."""
    kind = str(bundle.get("kind") or "").strip().lower()
    if kind not in SHARE_KINDS:
        raise ValueError(f"Unsupported share kind '{kind}'. Allowed: {', '.join(SHARE_KINDS)}")
    title = str(bundle.get("title") or "").strip()
    if not title:
        raise ValueError("Share title cannot be empty.")
    perm = str(bundle.get("permission_default") or "participant").strip().lower()
    if perm not in SHARE_ROLES:
        raise ValueError(f"Unsupported permission '{perm}'.")
    if kind == "progress_summary":
        perm = "viewer"
    j_rule = str(bundle.get("join_rule") or "code").strip().lower()
    if j_rule not in JOIN_RULES:
        raise ValueError(f"Unsupported join_rule '{j_rule}'.")

    payload = dict(bundle.get("payload") or {})
    incoming_version = int(bundle.get("version") or 1)
    if incoming_version < 1:
        raise ValueError("Share bundle version must be >= 1.")
    expected_hash = compute_content_hash(kind, title, payload)
    provided_hash = str(bundle.get("content_hash") or "").strip()
    if provided_hash and provided_hash != expected_hash:
        raise ValueError("Share bundle content_hash mismatch (corrupted transport payload).")

    code = str(bundle.get("code") or "").strip().upper()
    existing = await get_share_by_code(session, code) if code else None

    if existing is None:
        alloc_code = code if (code and len(code) == 6) else await _generate_unique_code(session)
        row = EduShare(
            code=alloc_code,
            owner_id=user_id,
            kind=kind,
            title=title,
            description=bundle.get("description"),
            permission_default=perm,
            join_rule=j_rule,
            version=incoming_version,
            content_hash=expected_hash,
            payload=payload,
            window_starts_at=_parse_iso(bundle.get("window_starts_at")),
            window_ends_at=_parse_iso(bundle.get("window_ends_at")),
            expires_at=_parse_iso(bundle.get("expires_at")),
            active=True,
        )
        session.add(row)
        await session.flush()
        await _ensure_owner_member(session, row.id, user_id)
        await session.flush()
        return {
            "resolution": "imported_new",
            "share": {**row.to_dict(), **build_qr_and_links(row.code, base_url=base_url)},
        }

    # Non-owners importing a known share code must never overwrite or view the owner's share:
    # always create a separate caller-owned copy with a fresh code.
    if existing.owner_id != user_id:
        copy_code = await _generate_unique_code(session)
        copy_title = f"{title} (Imported copy)"
        copy_hash = compute_content_hash(kind, copy_title, payload)
        copy_row = EduShare(
            code=copy_code,
            owner_id=user_id,
            kind=kind,
            title=copy_title,
            description=bundle.get("description"),
            permission_default=perm,
            join_rule=j_rule,
            version=incoming_version,
            content_hash=copy_hash,
            payload=payload,
            window_starts_at=_parse_iso(bundle.get("window_starts_at")),
            window_ends_at=_parse_iso(bundle.get("window_ends_at")),
            expires_at=_parse_iso(bundle.get("expires_at")),
            active=True,
        )
        session.add(copy_row)
        await session.flush()
        await _ensure_owner_member(session, copy_row.id, user_id)
        await session.flush()
        return {
            "resolution": "imported_new_copy",
            "share": {**copy_row.to_dict(), **build_qr_and_links(copy_row.code, base_url=base_url)},
        }

    # Same version + same content hash -> idempotent no-op
    if incoming_version == existing.version and expected_hash == existing.content_hash:
        return {
            "resolution": "unchanged",
            "share": {**existing.to_dict(), **build_qr_and_links(existing.code, base_url=base_url)},
        }

    # Newest version wins (owner-authorized only)
    if incoming_version > existing.version:
        existing.title = title
        existing.description = bundle.get("description")
        existing.version = incoming_version
        existing.content_hash = expected_hash
        existing.payload = payload
        existing.updated_at = utcnow()
        await session.flush()
        return {
            "resolution": "updated_newest_wins",
            "share": {**existing.to_dict(), **build_qr_and_links(existing.code, base_url=base_url)},
        }

    if incoming_version < existing.version:
        return {
            "resolution": "kept_existing_newer",
            "share": {**existing.to_dict(), **build_qr_and_links(existing.code, base_url=base_url)},
        }

    # Version tie with different content_hash -> keep both!
    fork_code = await _generate_unique_code(session)
    fork_title = f"{title} (Imported copy)"
    fork_hash = compute_content_hash(kind, fork_title, payload)
    fork_row = EduShare(
        code=fork_code,
        owner_id=user_id,
        kind=kind,
        title=fork_title,
        description=bundle.get("description"),
        permission_default=existing.permission_default,
        join_rule=existing.join_rule,
        version=incoming_version,
        content_hash=fork_hash,
        payload=payload,
        active=True,
    )
    session.add(fork_row)
    await session.flush()
    await _ensure_owner_member(session, fork_row.id, user_id)
    await session.flush()
    return {
        "resolution": "kept_both_on_tie",
        "share": {**existing.to_dict(), **build_qr_and_links(existing.code, base_url=base_url)},
        "conflict_copy": {**fork_row.to_dict(), **build_qr_and_links(fork_row.code, base_url=base_url)},
    }


async def join_share(
    session: AsyncSession,
    code: str,
    user_id: str,
    *,
    display_name: str = "Participant",
    role: str | None = None,
    now: datetime | None = None,
) -> EduShareMember:
    share = await get_share_by_code(session, code)
    if share is None:
        raise LookupError(f"Share '{code}' not found.")
    if is_share_expired(share, now=now):
        raise PermissionError(f"Share '{code}' has expired.")

    existing = await session.scalar(
        select(EduShareMember).where(
            EduShareMember.share_id == share.id,
            EduShareMember.user_id == user_id,
        )
    )
    status = "pending" if (share.join_rule == "approved" and user_id != share.owner_id) else "joined"
    assigned_role = "owner" if user_id == share.owner_id else (role or share.permission_default)
    if existing is not None:
        if existing.status == "rejected" and user_id != share.owner_id:
            raise PermissionError("Membership in this share was declined or revoked by the owner.")
        if existing.status != "joined" and status == "joined":
            existing.status = "joined"
        existing.display_name = display_name.strip() or existing.display_name
        await session.flush()
        return existing

    member = EduShareMember(
        share_id=share.id,
        user_id=user_id,
        display_name=display_name.strip() or user_id,
        role=assigned_role,
        status=status,
    )
    session.add(member)
    await session.flush()
    return member


async def approve_share_member(
    session: AsyncSession,
    code: str,
    owner_id: str,
    target_user_id: str,
    *,
    approve: bool = True,
) -> EduShareMember:
    share = await get_share_by_code(session, code)
    if share is None:
        raise LookupError(f"Share '{code}' not found.")
    if share.owner_id != owner_id:
        raise PermissionError("Only the share owner can approve members.")
    member = await session.scalar(
        select(EduShareMember).where(
            EduShareMember.share_id == share.id,
            EduShareMember.user_id == target_user_id,
        )
    )
    if member is None:
        raise LookupError("Member request not found.")
    member.status = "joined" if approve else "rejected"
    await session.flush()
    return member


async def update_share_payload(
    session: AsyncSession,
    code: str,
    user_id: str,
    *,
    payload_patch: dict[str, Any] | None = None,
    append_relay_chunk: str | None = None,
    study_circle_progress: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Support classroom broadcast updates, live lecture relay append, and study circle progress + heat map."""
    share = await get_share_by_code(session, code)
    if share is None:
        raise LookupError(f"Share '{code}' not found.")

    member = await session.scalar(
        select(EduShareMember).where(
            EduShareMember.share_id == share.id,
            EduShareMember.user_id == user_id,
            EduShareMember.status == "joined",
        )
    )
    is_owner_or_editor = (user_id == share.owner_id) or (member is not None and member.role in ("owner", "editor"))

    if study_circle_progress is not None:
        if member is None:
            member = await join_share(session, code, user_id)
        if member.status != "joined":
            raise PermissionError("Membership is pending owner approval.")
        if user_id != share.owner_id and member.role == "viewer":
            raise PermissionError("Viewer members have read-only access.")
        member.private_progress = dict(study_circle_progress)
        await session.flush()

    if append_relay_chunk is not None:
        if not is_owner_or_editor:
            raise PermissionError("Only owner or editor can append to lecture relay.")
        cur_payload = dict(share.payload or {})
        chunks = list(cur_payload.get("transcript_chunks") or [])
        chunks.append(
            {
                "seq": len(chunks) + 1,
                "text": append_relay_chunk.strip(),
                "timestamp": utcnow().isoformat(),
            }
        )
        cur_payload["transcript_chunks"] = chunks
        cur_payload["full_transcript"] = "\n".join(c["text"] for c in chunks)
        share.payload = cur_payload
        share.version += 1
        share.content_hash = compute_content_hash(share.kind, share.title, share.payload)
        share.updated_at = utcnow()

    if payload_patch is not None:
        if not is_owner_or_editor:
            raise PermissionError("Only owner or editor can modify share content.")
        merged = {**(share.payload or {}), **payload_patch}
        share.payload = merged
        share.version += 1
        share.content_hash = compute_content_hash(share.kind, share.title, share.payload)
        share.updated_at = utcnow()

    await session.flush()
    return await get_share_live_state(session, code, requester_id=user_id)


async def submit_share_entry(
    session: AsyncSession,
    code: str,
    user_id: str,
    *,
    participant_name: str = "Participant",
    question_id: str | None = None,
    answer: Any = None,
    submission_payload: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Handle live quiz answer submission, assignment hand-in upload, or timed exam submission."""
    share = await get_share_by_code(session, code)
    if share is None:
        raise LookupError(f"Share '{code}' not found.")
    if is_share_expired(share, now=now):
        raise PermissionError(f"Share '{code}' has expired.")
    if share.permission_default == "viewer" and share.kind == "progress_summary":
        raise PermissionError("progress_summary shares are read-only.")

    ref_now = _as_utc(now) or utcnow()
    if share.kind == "exam_session":
        w_start = _as_utc(share.window_starts_at)
        w_end = _as_utc(share.window_ends_at)
        if w_start and ref_now < w_start:
            raise PermissionError("Exam session has not started yet.")
        if w_end and ref_now > w_end:
            raise PermissionError("Exam session submission window has closed.")

    member = await join_share(session, code, user_id, display_name=participant_name, now=ref_now)
    if member.status != "joined":
        raise PermissionError("Membership is pending owner approval.")
    if user_id != share.owner_id and (
        member.role == "viewer"
        or (share.permission_default == "viewer" and share.kind == "progress_summary")
    ):
        raise PermissionError("Viewer members have read-only access and cannot submit entries.")

    score: float | None = None
    is_correct: bool | None = None
    feedback: str | None = None

    # Live quiz or exam automatic grading per question
    questions = (share.payload or {}).get("questions") or []
    answer_map = dict(share.sealed_answers or {})
    for q in questions:
        qid = str(q.get("id") or "")
        if qid and "answer" in q and qid not in answer_map:
            answer_map[qid] = q["answer"]

    sub_kind = (
        "hand_in"
        if share.kind in ("hand_in", "assignment")
        else ("exam_attempt" if share.kind == "exam_session" else "quiz_answer")
    )
    existing_sub: EduShareSubmission | None = None
    if question_id is not None:
        existing_sub = (
            await session.execute(
                select(EduShareSubmission).where(
                    EduShareSubmission.share_id == share.id,
                    EduShareSubmission.user_id == user_id,
                    EduShareSubmission.kind == sub_kind,
                    EduShareSubmission.question_id == question_id,
                )
            )
        ).scalars().first()

    if question_id and question_id in answer_map:
        expected = answer_map[question_id]
        pts = float(
            next((q.get("points", 1.0) for q in questions if str(q.get("id")) == question_id), 1.0)
        )
        norm_given = str(answer).strip().lower() if not isinstance(answer, (list, dict)) else answer
        norm_exp = str(expected).strip().lower() if not isinstance(expected, (list, dict)) else expected
        is_correct = norm_given == norm_exp
        score = pts if is_correct else 0.0
        prev_score = float(existing_sub.score or 0.0) if existing_sub is not None else 0.0
        member.score = max(0.0, float(member.score or 0.0) - prev_score + score)
        feedback = "Correct!" if is_correct else "Incorrect."

    new_payload = submission_payload if submission_payload is not None else {"answer": answer}
    encoded_sub = json.dumps(new_payload, ensure_ascii=False, default=str).encode("utf-8")
    if len(encoded_sub) > MAX_SHARE_SUBMISSION_BYTES:
        raise ValueError(f"Submission payload exceeds maximum size ({MAX_SHARE_SUBMISSION_BYTES} bytes).")
    if existing_sub is None:
        sub_count = await session.scalar(
            select(func.count(EduShareSubmission.id)).where(
                EduShareSubmission.share_id == share.id,
                EduShareSubmission.user_id == user_id,
            )
        )
        if int(sub_count or 0) >= MAX_SUBMISSIONS_PER_USER_PER_SHARE:
            raise ValueError("Submission limit reached for this share.")
    if existing_sub is not None:
        existing_sub.participant_name = member.display_name
        existing_sub.payload = new_payload
        existing_sub.score = score
        existing_sub.is_correct = is_correct
        existing_sub.feedback = feedback
        sub = existing_sub
    else:
        sub = EduShareSubmission(
            share_id=share.id,
            user_id=user_id,
            participant_name=member.display_name,
            kind=sub_kind,
            question_id=question_id,
            payload=new_payload,
            score=score,
            is_correct=is_correct,
            feedback=feedback,
        )
        session.add(sub)
    await session.flush()

    unsealed = are_exam_answers_unsealed(share, now=ref_now)
    out = sub.to_dict()
    if share.kind == "exam_session" and not unsealed:
        out["is_correct"] = None
        out["score"] = None
        out["feedback"] = "Submitted; answers and marks are sealed until the exam window closes."
    return out


async def get_share_live_state(
    session: AsyncSession,
    code: str,
    *,
    requester_id: str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Return live polling state scoped by share validity, membership/role, and exam seal state."""
    share = await get_share_by_code(session, code)
    if share is None:
        raise LookupError(f"Share '{code}' not found.")

    ref_now = _as_utc(now) or utcnow()
    if is_share_expired(share, now=ref_now):
        raise PermissionError(f"Share '{code}' has expired or is inactive.")

    if not requester_id:
        raise PermissionError("Membership is required to view live share state.")

    members = list(
        (await session.scalars(select(EduShareMember).where(EduShareMember.share_id == share.id))).all()
    )
    my_member = next((m for m in members if m.user_id == requester_id), None)
    is_owner = requester_id == share.owner_id
    if not is_owner and (my_member is None or my_member.status != "joined"):
        raise PermissionError("You must be an active joined member of this share to view live state.")

    w_start = _as_utc(share.window_starts_at)
    if w_start is not None and ref_now < w_start and not is_owner:
        raise PermissionError("This share window has not started yet.")

    subs = list(
        (
            await session.scalars(
                select(EduShareSubmission)
                .where(EduShareSubmission.share_id == share.id)
                .order_by(EduShareSubmission.created_at.asc())
            )
        ).all()
    )

    unsealed = are_exam_answers_unsealed(share, now=ref_now)
    seal_marks = share.kind == "exam_session" and not unsealed and not is_owner

    joined_members = [m for m in members if m.status == "joined"]
    if seal_marks:
        leaderboard = [
            {"user_id": m.user_id, "display_name": m.display_name, "score": None, "role": m.role}
            for m in sorted(joined_members, key=lambda x: ((x.display_name or "").lower(), x.joined_at))
        ]
    else:
        leaderboard = [
            {"user_id": m.user_id, "display_name": m.display_name, "score": m.score, "role": m.role}
            for m in sorted(joined_members, key=lambda x: (-float(x.score or 0.0), x.joined_at))
        ]

    # Per-question stats for live_quiz_session / quiz (hidden until unsealed for exam_session non-owners)
    q_stats: dict[str, dict[str, Any]] = {}
    if not seal_marks:
        for s_row in subs:
            if not s_row.question_id:
                continue
            st = q_stats.setdefault(s_row.question_id, {"attempts": 0, "correct": 0, "accuracy_pct": 0.0})
            st["attempts"] += 1
            if s_row.is_correct:
                st["correct"] += 1
            st["accuracy_pct"] = round((st["correct"] / st["attempts"]) * 100.0, 1)

    # Combined weak-topic heat map for study_circle (keeps individual member progress private!)
    weak_topic_heatmap: dict[str, int] = {}
    for m in members:
        priv = m.private_progress or {}
        for topic in priv.get("weak_topics") or []:
            t_clean = str(topic).strip().lower()
            if t_clean:
                weak_topic_heatmap[t_clean] = weak_topic_heatmap.get(t_clean, 0) + 1

    visible_subs = []
    for s_row in subs:
        if not is_owner and s_row.user_id != requester_id:
            continue
        d = s_row.to_dict()
        if seal_marks:
            d["is_correct"] = None
            d["score"] = None
            d["feedback"] = "Submitted; answers and marks are sealed until the exam window closes."
            d["payload"] = {"sealed": True}
        visible_subs.append(d)

    visible_members = []
    for m in members:
        if not is_owner and m.status != "joined":
            continue
        md = m.to_dict(include_private=(m.user_id == requester_id))
        if seal_marks:
            md["score"] = None
        visible_members.append(md)

    return {
        "share": share.to_dict(include_sealed=(unsealed or is_owner)),
        "leaderboard": leaderboard,
        "question_stats": q_stats,
        "weak_topic_heatmap": weak_topic_heatmap,
        "members": visible_members,
        "my_private_progress": (my_member.private_progress if my_member else None),
        "submissions": visible_subs,
    }
