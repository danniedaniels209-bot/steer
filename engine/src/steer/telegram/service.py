"""Telegram channel business logic: chat links, inbound text/voice/file handling, inline approvals, notifications."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import logging
import os
import secrets
from collections.abc import Callable
from typing import Any

from fastapi import HTTPException
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.approvals import ApprovalError
from steer.agent.models import ApprovalRequest
from steer.auth.service import ensure_not_suspended
from steer.db import utcnow
from steer.documents import service as document_service
from steer.notifications.models import Notification
from steer.notifications.service import NotificationDeliveryAdapter
from steer.voice import service as voice_service

from .client import MAX_TELEGRAM_MEDIA_BYTES, TelegramClient
from .models import TelegramLink, TelegramLinkChallenge, TelegramState

logger = logging.getLogger(__name__)


async def deactivate_unverified_links(session: AsyncSession) -> int:
    """Deactivate pre-upgrade TelegramLink rows that lack a verified telegram_user_id."""
    res = await session.execute(
        update(TelegramLink)
        .where(
            TelegramLink.active.is_(True),
            or_(TelegramLink.telegram_user_id.is_(None), TelegramLink.telegram_user_id == ""),
        )
        .values(active=False, updated_at=utcnow())
        .execution_options(synchronize_session=False)
    )
    return int(res.rowcount or 0)

_OFFSET_STATE_KEY = "update_offset"
_DEFAULT_CHALLENGE_TTL_SECONDS = 600


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _app_auth_mode(app: Any) -> str:
    """Resolve auth_mode from auth engine, failing closed to 'prod' if unavailable."""
    engines = getattr(app, "engines", None)
    if isinstance(engines, dict):
        auth_engine = engines.get("auth")
        mode = getattr(getattr(auth_engine, "settings", None), "auth_mode", None)
        if isinstance(mode, str) and mode in ("dev", "prod"):
            return mode
    return "prod"


async def _is_suspended(session: AsyncSession, user_id: str) -> bool:
    try:
        await ensure_not_suspended(session, user_id)
        return False
    except HTTPException as exc:
        if exc.status_code == 403:
            return True
        raise


def _hash_challenge_code(code: str) -> str:
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def approval_inline_keyboard(approval_id: str) -> dict[str, Any]:
    return {
        "inline_keyboard": [
            [
                {"text": "Approve", "callback_data": f"approve:{approval_id}"},
                {"text": "Reject", "callback_data": f"reject:{approval_id}"},
            ]
        ]
    }


async def link_chat(
    session: AsyncSession,
    user_id: str,
    chat_id: str | int,
    *,
    telegram_user_id: str | int | None = None,
    username: str | None = None,
    first_name: str | None = None,
) -> TelegramLink:
    cid = str(chat_id).strip()
    if not cid:
        raise ValueError("chat_id cannot be empty.")
    tuid = str(telegram_user_id).strip() if telegram_user_id is not None and str(telegram_user_id).strip() else None
    existing = await session.scalar(select(TelegramLink).where(TelegramLink.chat_id == cid))
    if existing is not None:
        existing_verified = bool((existing.telegram_user_id or "").strip())
        if existing.user_id != user_id:
            if existing.active or existing_verified:
                raise PermissionError("This Telegram chat is already linked to another Steer user.")
            existing.user_id = user_id
        if existing.telegram_user_id and tuid and existing.telegram_user_id != tuid:
            raise PermissionError("Telegram sender does not match the linked account.")
        if tuid is not None:
            existing.telegram_user_id = tuid
        if username is not None:
            existing.username = username
        if first_name is not None:
            existing.first_name = first_name
        existing.active = True
        existing.updated_at = utcnow()
        await session.flush()
        return existing

    row = TelegramLink(
        user_id=user_id,
        chat_id=cid,
        telegram_user_id=tuid,
        username=username,
        first_name=first_name,
        active=True,
    )
    session.add(row)
    await session.flush()
    return row


async def issue_link_challenge(
    session: AsyncSession,
    user_id: str,
    *,
    ttl_seconds: int = _DEFAULT_CHALLENGE_TTL_SECONDS,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Create a short-lived one-time verification code to redeem in private Telegram chat."""
    await ensure_not_suspended(session, user_id)
    ref_now = _as_utc(now) or utcnow()
    ttl = max(60, min(int(ttl_seconds), 1800))
    raw_code = secrets.token_urlsafe(12)
    expires_at = ref_now + timedelta(seconds=ttl)
    row = TelegramLinkChallenge(
        user_id=user_id,
        code_hash=_hash_challenge_code(raw_code),
        expires_at=expires_at,
    )
    session.add(row)
    await session.flush()
    return {
        "linked": False,
        "status": "pending_verification",
        "code": raw_code,
        "expires_at": expires_at.isoformat(),
        "expires_in_seconds": ttl,
        "instruction": f"Send /link {raw_code} to the Steer Telegram bot in a private chat.",
    }


async def redeem_link_challenge(
    session: AsyncSession,
    code: str,
    *,
    chat_id: str | int,
    from_id: str | int,
    username: str | None = None,
    first_name: str | None = None,
    now: datetime | None = None,
) -> TelegramLink:
    """Redeem a one-time Telegram link verification code from a private chat."""
    clean_code = code.strip()
    cid = str(chat_id).strip()
    fid = str(from_id).strip()
    if not clean_code or not cid or not fid:
        raise ValueError("Verification code, chat_id, and sender id are required.")

    ref_now = _as_utc(now) or utcnow()
    challenge = await session.scalar(
        select(TelegramLinkChallenge).where(
            TelegramLinkChallenge.code_hash == _hash_challenge_code(clean_code)
        )
    )
    if challenge is None:
        raise ValueError("Invalid Telegram verification code.")
    if challenge.used_at is not None:
        raise ValueError("This Telegram verification code has already been used.")
    exp = _as_utc(challenge.expires_at)
    if exp is None or ref_now >= exp:
        raise ValueError("This Telegram verification code has expired.")

    await ensure_not_suspended(session, challenge.user_id)

    res = await session.execute(
        update(TelegramLinkChallenge)
        .where(
            TelegramLinkChallenge.id == challenge.id,
            TelegramLinkChallenge.used_at.is_(None),
        )
        .values(used_at=ref_now)
    )
    if (res.rowcount or 0) != 1:
        raise ValueError("This Telegram verification code has already been used.")

    return await link_chat(
        session,
        challenge.user_id,
        cid,
        telegram_user_id=fid,
        username=username,
        first_name=first_name,
    )


async def unlink_chat(session: AsyncSession, user_id: str, chat_id: str | int) -> bool:
    cid = str(chat_id).strip()
    existing = await session.scalar(
        select(TelegramLink).where(TelegramLink.chat_id == cid, TelegramLink.user_id == user_id)
    )
    if existing is None:
        return False
    existing.active = False
    existing.updated_at = utcnow()
    await session.flush()
    return True


async def list_links(
    session: AsyncSession,
    user_id: str,
    *,
    active_only: bool = True,
    verified_only: bool = True,
) -> list[TelegramLink]:
    qy = select(TelegramLink).where(TelegramLink.user_id == user_id)
    if active_only:
        qy = qy.where(TelegramLink.active.is_(True))
    if verified_only:
        qy = qy.where(TelegramLink.telegram_user_id.is_not(None), TelegramLink.telegram_user_id != "")
    return list((await session.scalars(qy.order_by(TelegramLink.created_at.asc()))).all())


async def resolve_chat_user(
    session: AsyncSession,
    chat_id: str | int,
    *,
    default_user_id: str | None = None,
    auth_mode: str = "prod",
    from_user: dict[str, Any] | None = None,
) -> str | None:
    cid = str(chat_id).strip()
    if not cid:
        return None
    sender_id = str((from_user or {}).get("id") or "").strip() if isinstance(from_user, dict) else ""

    link = await session.scalar(
        select(TelegramLink).where(TelegramLink.chat_id == cid, TelegramLink.active.is_(True))
    )
    if link is not None:
        verified_tuid = (link.telegram_user_id or "").strip()
        if not verified_tuid or not sender_id or sender_id != verified_tuid:
            return None
        return link.user_id

    if auth_mode == "dev":
        env_default = (default_user_id or os.environ.get("STEER_TELEGRAM_DEFAULT_USER_ID", "")).strip()
        if env_default:
            await link_chat(
                session,
                env_default,
                cid,
                telegram_user_id=sender_id or None,
                username=(from_user or {}).get("username") if isinstance(from_user, dict) else None,
                first_name=(from_user or {}).get("first_name") if isinstance(from_user, dict) else None,
            )
            return env_default
    return None


async def get_poll_offset(session: AsyncSession) -> int | None:
    row = await session.get(TelegramState, _OFFSET_STATE_KEY)
    return row.int_value if row is not None else None


async def set_poll_offset(session: AsyncSession, next_offset: int) -> None:
    row = await session.get(TelegramState, _OFFSET_STATE_KEY)
    if row is None:
        row = TelegramState(key=_OFFSET_STATE_KEY, int_value=next_offset)
        session.add(row)
    else:
        row.int_value = next_offset
        row.updated_at = utcnow()
    await session.flush()


class TelegramNotificationAdapter:
    """NotificationDeliveryAdapter that forwards briefings, approvals, and alerts to linked Telegram chats."""

    name = "telegram"

    def __init__(
        self,
        app: Any,
        client_getter: Callable[[], TelegramClient | None],
        *,
        inner: NotificationDeliveryAdapter | None = None,
    ) -> None:
        self.app = app
        self._client_getter = client_getter
        self.inner = inner

    async def deliver(self, notification: Notification) -> dict[str, Any]:
        inner_res: dict[str, Any] = {}
        if self.inner is not None:
            try:
                inner_res = await self.inner.deliver(notification)
            except Exception as exc:
                logger.warning("Inner notification adapter failed: %s", exc)

        client = self._client_getter()
        if client is None:
            return {**inner_res, "telegram_sent": 0, "reason": "telegram_unconfigured"}

        async with self.app.db.session_factory() as s:
            if await _is_suspended(s, notification.user_id):
                return {**inner_res, "telegram_sent": 0, "reason": "account_suspended"}
            links = await list_links(s, notification.user_id, active_only=True)

        if not links:
            return {**inner_res, "telegram_sent": 0, "reason": "no_linked_chats"}

        payload = notification.payload or {}
        approval_id = payload.get("approval_id")
        markup = approval_inline_keyboard(str(approval_id)) if approval_id else None
        text = f"{notification.title}\n\n{notification.body}"

        sent_count = 0
        for link in links:
            try:
                await client.send_message(link.chat_id, text, reply_markup=markup)
                sent_count += 1
            except Exception as exc:
                logger.warning("Failed delivering Telegram notification to chat %s: %s", link.chat_id, exc)
        return {**inner_res, "telegram_sent": sent_count}


async def _send_approval_prompts(
    app: Any,
    client: TelegramClient,
    chat_id: str,
    user_id: str,
    approval_ids: list[str],
) -> None:
    if not approval_ids:
        return
    async with app.db.session_factory() as s:
        reqs = []
        for aid in approval_ids:
            req = await s.get(ApprovalRequest, aid)
            if req is not None and req.user_id == user_id and req.status == "pending":
                reqs.append(req)
    for req in reqs:
        summary = req.summary or f"Tool {req.tool_name} requires approval."
        await client.send_message(
            chat_id,
            f"Approval needed [{req.tool_name}]:\n{summary}",
            reply_markup=approval_inline_keyboard(req.id),
        )


async def _download_telegram_media(
    client: TelegramClient,
    file_id: str,
    *,
    max_bytes: int = MAX_TELEGRAM_MEDIA_BYTES,
) -> bytes:
    info = await client.get_file(file_id)
    file_size = info.get("file_size")
    if isinstance(file_size, int) and file_size > max_bytes:
        raise ValueError(f"Telegram media file exceeds {max_bytes} byte limit.")
    file_path = str(info.get("file_path") or "").strip()
    if not file_path:
        raise ValueError("Telegram getFile response did not include file_path.")
    return await client.download_file(file_path, max_bytes=max_bytes)


async def _handle_callback_query(
    app: Any,
    client: TelegramClient,
    cq: dict[str, Any],
    *,
    default_user_id: str | None = None,
) -> dict[str, Any]:
    cq_id = str(cq.get("id") or "")
    msg = cq.get("message") or {}
    chat = msg.get("chat") or {}
    chat_id = str(chat.get("id") or "").strip()
    data = str(cq.get("data") or "").strip()

    if chat.get("type") != "private" or not chat_id:
        await client.answer_callback_query(cq_id, text="Personal approvals are only allowed in private chat.", show_alert=True)
        return {"kind": "callback_query", "status": "ignored", "reason": "non_private_chat"}

    sender = cq.get("from")
    sender_id = str(sender.get("id") or "").strip() if isinstance(sender, dict) else ""
    if not isinstance(sender, dict) or sender.get("is_bot") or not sender_id:
        await client.answer_callback_query(cq_id, text="Invalid Telegram sender.", show_alert=True)
        return {"kind": "callback_query", "status": "ignored", "reason": "invalid_sender"}

    async with app.db.session_factory() as s:
        user_id = await resolve_chat_user(
            s,
            chat_id,
            default_user_id=default_user_id,
            auth_mode=_app_auth_mode(app),
            from_user=sender,
        )
        suspended = await _is_suspended(s, user_id) if user_id else False
        await s.commit()

    if not user_id:
        await client.answer_callback_query(cq_id, text="Link your private chat first with a verification code.", show_alert=True)
        return {"kind": "callback_query", "status": "unlinked"}

    if suspended:
        await client.answer_callback_query(cq_id, text="This Steer account is suspended.", show_alert=True)
        return {"kind": "callback_query", "status": "suspended"}

    if ":" not in data:
        await client.answer_callback_query(cq_id, text="Unsupported button action.")
        return {"kind": "callback_query", "status": "ignored"}

    action, target_id = data.split(":", 1)
    action = action.strip().lower()
    target_id = target_id.strip()

    try:
        if action == "approve":
            req = await app.approvals.approve(user_id, target_id)
            label = f"Approved: {req.tool_name} ({req.status})"
        elif action == "reject":
            req = await app.approvals.reject(user_id, target_id)
            label = f"Rejected: {req.tool_name} ({req.status})"
        else:
            await client.answer_callback_query(cq_id, text="Unknown action.")
            return {"kind": "callback_query", "status": "ignored"}
    except ApprovalError as exc:
        await client.answer_callback_query(cq_id, text=str(exc), show_alert=True)
        return {"kind": "callback_query", "status": "error", "error": str(exc)}

    await client.answer_callback_query(cq_id, text=label)
    if msg.get("message_id") and chat_id:
        try:
            await client.edit_message_reply_markup(chat_id, int(msg["message_id"]), reply_markup={"inline_keyboard": []})
        except Exception:
            pass
    if chat_id:
        await client.send_message(chat_id, f"{label}\n{req.summary}")
    return {"kind": "callback_query", "status": req.status, "approval_id": target_id}


async def _handle_inbound_message(
    app: Any,
    client: TelegramClient,
    msg: dict[str, Any],
    *,
    default_user_id: str | None = None,
) -> dict[str, Any]:
    chat = msg.get("chat") or {}
    chat_id = str(chat.get("id") or "").strip()
    if not chat_id or chat.get("type") != "private":
        return {"kind": "message", "status": "ignored", "reason": "non_private_chat"}

    sender = msg.get("from")
    sender_id = str(sender.get("id") or "").strip() if isinstance(sender, dict) else ""
    if not isinstance(sender, dict) or sender.get("is_bot") or not sender_id:
        return {"kind": "message", "status": "ignored", "reason": "invalid_sender"}

    raw_text = (msg.get("text") or msg.get("caption") or "").strip()

    # Handle one-time verification code linking from private chat: /link <code> or /start <code>
    link_code: str | None = None
    if raw_text.startswith("/link"):
        parts = raw_text.split(None, 1)
        link_code = parts[1].strip() if len(parts) > 1 else ""
    elif raw_text.startswith("/start "):
        candidate = raw_text.split(None, 1)[1].strip()
        if candidate and " " not in candidate:
            link_code = candidate

    if link_code is not None:
        if not link_code:
            await client.send_message(
                chat_id,
                "Provide your one-time verification code: /link <code> (generated via POST /v1/telegram/link).",
            )
            return {"kind": "command", "status": "invalid_link_code", "chat_id": chat_id}
        try:
            async with app.db.session_factory() as s:
                link = await redeem_link_challenge(
                    s,
                    link_code,
                    chat_id=chat_id,
                    from_id=sender_id,
                    username=sender.get("username"),
                    first_name=sender.get("first_name"),
                )
                await s.commit()
            await client.send_message(
                chat_id,
                "Steer Telegram private chat linked and verified. You can send messages, voice notes, or files anytime.",
            )
            return {"kind": "command", "status": "linked", "chat_id": chat_id, "user_id": link.user_id}
        except (ValueError, PermissionError, HTTPException) as exc:
            detail = exc.detail if isinstance(exc, HTTPException) else str(exc)
            await client.send_message(chat_id, f"Linking failed: {detail}")
            return {"kind": "command", "status": "link_failed", "chat_id": chat_id, "error": str(detail)}

    async with app.db.session_factory() as s:
        user_id = await resolve_chat_user(
            s,
            chat_id,
            default_user_id=default_user_id,
            auth_mode=_app_auth_mode(app),
            from_user=sender,
        )
        suspended = await _is_suspended(s, user_id) if user_id else False
        await s.commit()

    if raw_text.startswith("/start"):
        if user_id and not suspended:
            await client.send_message(
                chat_id,
                f"Steer Telegram bot connected (chat_id={chat_id}). Send messages, voice notes, or files anytime.",
            )
            return {"kind": "command", "status": "started", "chat_id": chat_id}
        if suspended:
            return {"kind": "message", "status": "suspended", "chat_id": chat_id}
        await client.send_message(
            chat_id,
            "Request a verification code in Steer via POST /v1/telegram/link, then send /link <code> in this private chat.",
        )
        return {"kind": "command", "status": "started", "chat_id": chat_id}

    if not user_id:
        await client.send_message(
            chat_id,
            "This private Telegram chat is not linked yet. Request a code via POST /v1/telegram/link and send /link <code> here.",
        )
        return {"kind": "message", "status": "unlinked", "chat_id": chat_id}

    if suspended:
        return {"kind": "message", "status": "suspended", "chat_id": chat_id}

    if raw_text:
        support = app.engines.get("support") if app is not None else None
        if support is not None and hasattr(support, "on_owner_message"):
            reply_obj = msg.get("reply_to_message")
            reply_to = (
                str(reply_obj["message_id"])
                if isinstance(reply_obj, dict) and reply_obj.get("message_id") is not None
                else None
            )
            handled = await support.on_owner_message("telegram", chat_id, raw_text, reply_to=reply_to)
            if isinstance(handled, dict):
                return {
                    "kind": "support_escalation",
                    "status": "relayed",
                    "chat_id": chat_id,
                    "escalation": handled,
                }

    prompt_parts: list[str] = []
    if raw_text:
        prompt_parts.append(raw_text)

    # Voice or audio message -> transcribe via voice engine
    voice_obj = msg.get("voice") or msg.get("audio")
    if isinstance(voice_obj, dict) and voice_obj.get("file_id"):
        fname = str(voice_obj.get("file_name") or ("voice.ogg" if msg.get("voice") else "audio.mp3"))
        try:
            audio_bytes = await _download_telegram_media(client, str(voice_obj["file_id"]))
            async with app.db.session_factory() as s:
                doc = await document_service.ingest_document(
                    s,
                    user_id,
                    fname,
                    audio_bytes,
                    mime_type=voice_obj.get("mime_type"),
                    storage_dir=app.settings.upload_dir,
                    gateway=app.gateway,
                )
                try:
                    vt = await voice_service.transcribe_audio(
                        s,
                        user_id,
                        audio_bytes,
                        filename=fname,
                        document_id=doc.id,
                        gateway=app.gateway,
                    )
                    prompt_parts.append(f"[Voice message transcript (doc={doc.id})]: {vt.text}")
                except Exception as exc:
                    prompt_parts.append(f"[Voice file stored as document id={doc.id}, transcription unavailable: {exc}]")
                await s.commit()
        except Exception as exc:
            logger.warning("Telegram voice processing failed: %s", exc)
            prompt_parts.append(f"[Voice upload failed: {exc}]")

    # Document or photo message -> ingest into documents engine
    doc_obj = msg.get("document")
    photo_list = msg.get("photo")
    media_file_id: str | None = None
    media_name = "upload.bin"
    media_mime: str | None = None
    if isinstance(doc_obj, dict) and doc_obj.get("file_id"):
        media_file_id = str(doc_obj["file_id"])
        media_name = str(doc_obj.get("file_name") or "document.bin")
        media_mime = doc_obj.get("mime_type")
    elif isinstance(photo_list, list) and photo_list:
        largest = photo_list[-1]
        if isinstance(largest, dict) and largest.get("file_id"):
            media_file_id = str(largest["file_id"])
            media_name = f"photo_{media_file_id[:12]}.jpg"
            media_mime = "image/jpeg"

    if media_file_id:
        try:
            file_bytes = await _download_telegram_media(client, media_file_id)
            async with app.db.session_factory() as s:
                rec = await document_service.ingest_document(
                    s,
                    user_id,
                    media_name,
                    file_bytes,
                    mime_type=media_mime,
                    storage_dir=app.settings.upload_dir,
                    gateway=app.gateway,
                )
                await s.commit()
            prompt_parts.append(
                f"[User uploaded file '{rec.filename}' (document_id={rec.id}, status={rec.status}).]"
            )
        except Exception as exc:
            logger.warning("Telegram document ingest failed: %s", exc)
            prompt_parts.append(f"[File upload failed: {exc}]")

    goal = "\n\n".join(p for p in prompt_parts if p).strip()
    if not goal:
        return {"kind": "message", "status": "empty"}

    res = await app.runtime.run(
        user_id,
        goal,
        mode="interactive",
        trigger=f"telegram:{chat_id}",
    )
    reply_text = (res.output or res.error or "Done.").strip()
    await client.send_message(chat_id, reply_text)

    if res.approvals:
        await _send_approval_prompts(app, client, chat_id, user_id, list(res.approvals))

    return {
        "kind": "message",
        "status": res.status,
        "run_id": res.run_id,
        "approvals": list(res.approvals),
        "images": list(res.images or []),
        "chat_id": chat_id,
    }


async def process_update(
    app: Any,
    client: TelegramClient,
    update: dict[str, Any],
    *,
    default_user_id: str | None = None,
) -> dict[str, Any]:
    """Process one Telegram Update (message or callback_query)."""
    if "callback_query" in update and isinstance(update["callback_query"], dict):
        return await _handle_callback_query(
            app, client, update["callback_query"], default_user_id=default_user_id
        )
    if "message" in update and isinstance(update["message"], dict):
        return await _handle_inbound_message(
            app, client, update["message"], default_user_id=default_user_id
        )
    return {"kind": "unknown", "status": "ignored"}
