"""Email service: privacy-first metadata + summary sync, commitments -> tasks/watchers, follow-ups, and draft replies."""

from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import new_id
from steer.llm.types import Priority
from steer.tools import messaging, tasks as core_tasks
from steer.watchers.models import WatchRule
from steer.watchers.service import create_watch

from .adapters import IMAPAdapter, MailAdapterError, MailInboxAdapter, MicrosoftGraphMailAdapter, RawEmailMessage, validate_imap_host_literal
from .credentials import (
    EmailCredentialError,
    SECRET_FIELDS,
    build_config_json,
    extract_legacy_plaintext_secrets,
    has_plaintext_secrets,
    parse_config_json,
    read_and_migrate_config,
)
from .models import EmailAccount, EmailMessage


def _as_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\n?", "", cleaned)
        cleaned = re.sub(r"\n?```$", "", cleaned)
    return cleaned.strip()


def _heuristic_extract_commitments(text: str, subject: str = "") -> dict[str, Any]:
    combined = f"{subject}\n{text}".strip()
    iso_dates = re.findall(r"\b(20\d{2}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?)?)\b", combined)
    deadlines: list[dict[str, Any]] = []
    commitments: list[str] = []

    for line in [ln.strip() for ln in combined.splitlines() if ln.strip()]:
        lower = line.lower()
        if any(k in lower for k in ("deadline", "due", "by ", "before ", "submit", "send ", "promise", "will send", "please review", "action item")):
            commitments.append(line[:200])
            line_dates = re.findall(r"\b(20\d{2}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?)?)\b", line)
            due_str = line_dates[0] if line_dates else (iso_dates[0] if iso_dates else None)
            if due_str and len(due_str) == 10:
                due_str = f"{due_str}T17:00:00+00:00"
            deadlines.append({"title": line[:140], "due_at": due_str, "priority": 1 if "urgent" in lower or "deadline" in lower else 2})

    if not deadlines and iso_dates:
        due_str = iso_dates[0]
        if len(due_str) == 10:
            due_str = f"{due_str}T17:00:00+00:00"
        deadlines.append({"title": f"Follow up: {subject or 'Email deadline'}", "due_at": due_str, "priority": 2})

    summary = f"Subject: {subject or '(no subject)'}."
    if commitments:
        summary += " Key points: " + "; ".join(commitments[:2])
    return {"summary": summary, "deadlines": deadlines, "commitments": commitments, "needs_reply": "?" in combined or "please" in combined.lower()}


async def _load_and_migrate_account_secrets(
    session: AsyncSession | None,
    account: EmailAccount,
    *,
    secret_key: str | None = None,
) -> dict[str, str]:
    """Decrypt stored credentials and migrate any legacy plaintext row in place."""
    secrets, new_raw, mutated = read_and_migrate_config(
        account.config_json,
        user_id=account.user_id,
        account_id=account.id,
        secret_key=secret_key,
    )
    if mutated:
        account.config_json = new_raw
        if session is not None:
            await session.flush()
    return secrets


async def create_or_update_account(
    session: AsyncSession,
    user_id: str,
    *,
    provider: str = "imap",
    label: str = "Primary Inbox",
    email_address: str | None = None,
    host: str | None = None,
    port: int = 993,
    username: str | None = None,
    password: str | None = None,
    access_token: str | None = None,
    use_ssl: bool = True,
    store_body: bool = False,
    enabled: bool = True,
    account_id: str | None = None,
    secret_key: str | None = None,
) -> EmailAccount:
    acc = await session.get(EmailAccount, account_id) if account_id else None
    if acc is not None and acc.user_id != user_id:
        raise ValueError("Email account not found")
    if provider.strip().lower() == "imap" and host:
        try:
            host = validate_imap_host_literal(host)
        except MailAdapterError as exc:
            raise ValueError(str(exc)) from exc

    acc_id = acc.id if acc is not None else (account_id or new_id())
    secret_inputs_supplied = password is not None or access_token is not None

    clean_cfg: dict[str, Any] = {}
    secrets: dict[str, str] = {}
    preserve_enc: str | None = None

    if acc is not None and acc.config_json:
        raw_cfg = parse_config_json(acc.config_json)
        _, clean_cfg, had_plaintext = extract_legacy_plaintext_secrets(raw_cfg)
        if had_plaintext or secret_inputs_supplied:
            secrets = await _load_and_migrate_account_secrets(session, acc, secret_key=secret_key)
            refreshed = parse_config_json(acc.config_json)
            preserve_enc = refreshed.get("secrets_enc") if isinstance(refreshed.get("secrets_enc"), str) else None
        elif isinstance(clean_cfg.get("secrets_enc"), str):
            preserve_enc = clean_cfg["secrets_enc"]

    if password is not None:
        if password:
            secrets["password"] = password
        else:
            secrets.pop("password", None)
    if access_token is not None:
        if access_token:
            secrets["access_token"] = access_token
        else:
            secrets.pop("access_token", None)

    encoded_cfg = build_config_json(
        clean_cfg,
        secrets,
        user_id=user_id,
        account_id=acc_id,
        secret_key=secret_key,
        preserve_existing_enc=None if secret_inputs_supplied else preserve_enc,
    )

    if acc is None:
        acc = EmailAccount(
            id=acc_id,
            user_id=user_id,
            provider=provider,
            label=label,
            email_address=email_address,
            host=host,
            port=int(port),
            username=username,
            use_ssl=use_ssl,
            config_json=encoded_cfg,
            store_body=store_body,
            enabled=enabled,
        )
        session.add(acc)
    else:
        acc.provider = provider
        acc.label = label
        acc.email_address = email_address
        acc.host = host
        acc.port = int(port)
        acc.username = username
        acc.use_ssl = use_ssl
        acc.config_json = encoded_cfg
        acc.store_body = store_body
        acc.enabled = enabled
    await session.flush()
    return acc


async def list_accounts(
    session: AsyncSession,
    user_id: str,
    *,
    secret_key: str | None = None,
) -> list[EmailAccount]:
    qy = select(EmailAccount).where(EmailAccount.user_id == user_id).order_by(EmailAccount.created_at.desc())
    rows = list((await session.scalars(qy)).all())
    for acc in rows:
        if has_plaintext_secrets(acc.config_json):
            await _load_and_migrate_account_secrets(session, acc, secret_key=secret_key)
    return rows


async def get_account(
    session: AsyncSession,
    user_id: str,
    account_id: str,
    *,
    secret_key: str | None = None,
) -> EmailAccount | None:
    acc = await session.get(EmailAccount, account_id)
    if acc is None or acc.user_id != user_id:
        return None
    if has_plaintext_secrets(acc.config_json):
        await _load_and_migrate_account_secrets(session, acc, secret_key=secret_key)
    return acc


async def delete_account(session: AsyncSession, user_id: str, account_id: str) -> bool:
    stmt = delete(EmailAccount).where(
        EmailAccount.user_id == user_id,
        EmailAccount.id == account_id,
    )
    res = await session.execute(stmt)
    return (res.rowcount or 0) > 0


def build_adapter_for_account(account: EmailAccount, *, secret_key: str | None = None) -> MailInboxAdapter:
    secrets, new_raw, mutated = read_and_migrate_config(
        account.config_json,
        user_id=account.user_id,
        account_id=account.id,
        secret_key=secret_key,
    )
    if mutated:
        account.config_json = new_raw
    if account.provider == "microsoft_graph":
        return MicrosoftGraphMailAdapter(
            access_token=secrets.get("access_token"),
            owner_email=account.email_address or account.username,
        )
    if account.provider == "imap":
        if not account.host or not (account.username or account.email_address) or not secrets.get("password"):
            raise ValueError("IMAP account requires host, username, and password")
        return IMAPAdapter(
            host=account.host,
            port=account.port,
            username=account.username or account.email_address or "",
            password=secrets["password"],
            use_ssl=account.use_ssl,
            owner_email=account.email_address or account.username,
        )
    raise ValueError(f"Unsupported email provider '{account.provider}' without registered custom adapter")


async def _ai_analyze_email_content(
    gateway: Any,
    *,
    subject: str,
    sender: str,
    received_at: datetime,
    content_text: str,
) -> dict[str, Any]:
    fallback = _heuristic_extract_commitments(content_text, subject=subject)
    if gateway is None or not content_text.strip():
        return fallback
    prompt = (
        "Summarize this email thread/message concisely and extract deadlines or commitments. "
        "Return ONLY valid JSON with keys: "
        '{"summary": str, "needs_reply": bool, "commitments": [str], '
        '"deadlines": [{"title": str, "due_at": "ISO-8601 or null", "priority": 1|2|3}]}.\n\n'
        f"From: {sender}\nDate: {received_at.isoformat()}\nSubject: {subject}\nBody:\n{content_text[:3500]}"
    )
    try:
        res = await gateway.chat(
            [{"role": "user", "content": prompt}],
            model="fast",
            priority=Priority.BACKGROUND,
        )
        raw_content = (res.content or "").strip()
        if not raw_content:
            return fallback
        parsed = json.loads(_strip_json_fences(raw_content))
        if isinstance(parsed, dict) and parsed.get("summary"):
            return {
                "summary": str(parsed["summary"]),
                "needs_reply": bool(parsed.get("needs_reply", fallback["needs_reply"])),
                "commitments": list(parsed.get("commitments") or []),
                "deadlines": list(parsed.get("deadlines") or []),
            }
        return {**fallback, "summary": raw_content[:600]}
    except Exception:
        return fallback


async def ingest_raw_messages(
    session: AsyncSession,
    user_id: str,
    messages: list[RawEmailMessage],
    *,
    account_id: str = "default",
    store_body: bool = False,
    gateway: Any = None,
    summarize: bool = True,
) -> list[EmailMessage]:
    stored: list[EmailMessage] = []
    ordered = sorted(messages, key=lambda m: _as_utc(m.received_at))
    for raw in ordered:
        thread_id = raw.thread_id or raw.in_reply_to or raw.message_id_header or raw.subject
        existing = (
            await session.scalars(
                select(EmailMessage).where(
                    EmailMessage.user_id == user_id,
                    EmailMessage.account_id == account_id,
                    EmailMessage.external_id == raw.external_id,
                )
            )
        ).first()

        ephemeral_text = (raw.body_text or "").strip()
        analysis: dict[str, Any] = {}
        if summarize and (ephemeral_text or raw.subject):
            analysis = await _ai_analyze_email_content(
                gateway,
                subject=raw.subject,
                sender=raw.sender,
                received_at=_as_utc(raw.received_at),
                content_text=ephemeral_text or raw.subject,
            )

        summary_text = analysis.get("summary") if analysis else None
        needs_reply = False if raw.direction == "outbound" else bool(analysis.get("needs_reply", True))
        # Privacy guard: never persist body_text unless opt-in store_body=True.
        persisted_body = raw.body_text if store_body else None

        if existing is None:
            rec = EmailMessage(
                user_id=user_id,
                account_id=account_id,
                external_id=raw.external_id,
                thread_id=thread_id,
                message_id_header=raw.message_id_header,
                in_reply_to=raw.in_reply_to,
                subject=raw.subject or "(no subject)",
                sender=raw.sender,
                recipients_json=json.dumps(raw.recipients),
                folder=raw.folder,
                direction=raw.direction,
                received_at=_as_utc(raw.received_at),
                summary=summary_text,
                body_text=persisted_body,
                needs_reply=needs_reply,
                extracted_json=json.dumps(
                    {"deadlines": analysis.get("deadlines", []), "commitments": analysis.get("commitments", [])}
                )
                if analysis
                else None,
            )
            session.add(rec)
            await session.flush()
            existing = rec
        else:
            if summary_text:
                existing.summary = summary_text
            if store_body and raw.body_text is not None:
                existing.body_text = raw.body_text
            if not store_body:
                existing.body_text = None
            await session.flush()

        # If this is an outbound reply in a thread, mark earlier inbound emails in that thread as replied.
        if raw.direction == "outbound":
            earlier = (
                await session.scalars(
                    select(EmailMessage).where(
                        EmailMessage.user_id == user_id,
                        EmailMessage.thread_id == thread_id,
                        EmailMessage.direction == "inbound",
                        EmailMessage.received_at <= _as_utc(raw.received_at),
                    )
                )
            ).all()
            for inb in earlier:
                inb.needs_reply = False
                inb.replied_at = _as_utc(raw.received_at)

        stored.append(existing)
    await session.flush()
    return stored


async def sync_inbox(
    session: AsyncSession,
    user_id: str,
    *,
    account_id: str | None = None,
    adapter: MailInboxAdapter | None = None,
    limit: int = 20,
    folder: str = "INBOX",
    since: datetime | None = None,
    store_body: bool | None = None,
    gateway: Any = None,
    summarize: bool = True,
    secret_key: str | None = None,
) -> dict[str, Any]:
    acc: EmailAccount | None = None
    if account_id:
        acc = await session.get(EmailAccount, account_id)
        if acc is None or acc.user_id != user_id:
            raise ValueError("Email account not found")
    elif adapter is None:
        acc = (
            await session.scalars(
                select(EmailAccount)
                .where(EmailAccount.user_id == user_id, EmailAccount.enabled.is_(True))
                .order_by(EmailAccount.created_at.desc())
            )
        ).first()

    if acc is not None and has_plaintext_secrets(acc.config_json):
        await _load_and_migrate_account_secrets(session, acc, secret_key=secret_key)

    if adapter is None:
        if acc is None:
            raise ValueError("No email account or adapter configured")
        adapter = build_adapter_for_account(acc, secret_key=secret_key)

    eff_store_body = bool(acc.store_body) if (store_body is None and acc is not None) else bool(store_body)
    eff_account_id = acc.id if acc is not None else (account_id or "default")
    fetched = await adapter.fetch_recent(limit=limit, folder=folder, since=since)
    saved = await ingest_raw_messages(
        session,
        user_id,
        fetched,
        account_id=eff_account_id,
        store_body=eff_store_body,
        gateway=gateway,
        summarize=summarize,
    )
    if acc is not None:
        acc.last_synced_at = datetime.now(timezone.utc)
        await session.flush()
    return {
        "account_id": eff_account_id,
        "fetched": len(fetched),
        "stored_body": eff_store_body,
        "messages": [m.to_dict() for m in saved],
    }


async def list_messages(
    session: AsyncSession,
    user_id: str,
    *,
    thread_id: str | None = None,
    limit: int = 20,
    needs_reply_only: bool = False,
) -> list[EmailMessage]:
    qy = select(EmailMessage).where(EmailMessage.user_id == user_id)
    if thread_id:
        qy = qy.where(EmailMessage.thread_id == thread_id)
    if needs_reply_only:
        qy = qy.where(EmailMessage.needs_reply.is_(True), EmailMessage.direction == "inbound")
    qy = qy.order_by(EmailMessage.received_at.desc()).limit(limit)
    return list((await session.scalars(qy)).all())


async def summarize_thread(
    session: AsyncSession,
    user_id: str,
    thread_id: str,
    *,
    gateway: Any = None,
    extra_text: str | None = None,
) -> dict[str, Any]:
    msgs = list(
        (
            await session.scalars(
                select(EmailMessage)
                .where(EmailMessage.user_id == user_id, EmailMessage.thread_id == thread_id)
                .order_by(EmailMessage.received_at.asc())
            )
        ).all()
    )
    if not msgs:
        raise ValueError("Email thread not found")

    chunks = []
    for m in msgs:
        body_or_summary = m.body_text or m.summary or ""
        chunks.append(f"[{m.direction}] From {m.sender} ({_as_utc(m.received_at).isoformat()}): {m.subject}\n{body_or_summary}")
    if extra_text:
        chunks.append(f"[additional context]\n{extra_text}")

    latest = msgs[-1]
    analysis = await _ai_analyze_email_content(
        gateway,
        subject=latest.subject,
        sender=latest.sender,
        received_at=_as_utc(latest.received_at),
        content_text="\n\n".join(chunks),
    )
    latest.summary = analysis["summary"]
    latest.extracted_json = json.dumps(
        {"deadlines": analysis.get("deadlines", []), "commitments": analysis.get("commitments", [])}
    )
    await session.flush()

    return {
        "thread_id": thread_id,
        "subject": latest.subject,
        "message_count": len(msgs),
        "summary": analysis["summary"],
        "deadlines": analysis.get("deadlines", []),
        "commitments": analysis.get("commitments", []),
        "needs_reply": analysis.get("needs_reply", False),
        "messages": [m.to_dict() for m in msgs],
    }


async def extract_commitments_and_tasks(
    session: AsyncSession,
    user_id: str,
    *,
    message_id: str | None = None,
    thread_id: str | None = None,
    gateway: Any = None,
    content_override: str | None = None,
    create_tasks: bool = True,
    create_watchers: bool = True,
) -> dict[str, Any]:
    msgs: list[EmailMessage] = []
    if message_id:
        m = await session.get(EmailMessage, message_id)
        if m is None or m.user_id != user_id:
            raise ValueError("Email message not found")
        msgs = [m]
    elif thread_id:
        msgs = list(
            (
                await session.scalars(
                    select(EmailMessage)
                    .where(EmailMessage.user_id == user_id, EmailMessage.thread_id == thread_id)
                    .order_by(EmailMessage.received_at.asc())
                )
            ).all()
        )
        if not msgs:
            raise ValueError("Email thread not found")
    else:
        raise ValueError("Either message_id or thread_id is required")

    target = msgs[-1]
    combined = content_override or "\n".join(
        f"{m.subject}\n{m.body_text or m.summary or ''}" for m in msgs
    )
    analysis = await _ai_analyze_email_content(
        gateway,
        subject=target.subject,
        sender=target.sender,
        received_at=_as_utc(target.received_at),
        content_text=combined,
    )

    deadlines = list(analysis.get("deadlines") or [])
    if not deadlines and analysis.get("commitments"):
        deadlines = [{"title": c, "due_at": None, "priority": 2} for c in analysis["commitments"]]

    created_tasks: list[dict[str, Any]] = []
    created_watches: list[dict[str, Any]] = []

    existing_tasks = await core_tasks.list_tasks(session, user_id, status="all", limit=200)
    existing_task_titles = {t.title.lower() for t in existing_tasks}
    existing_watches = list(
        (
            await session.scalars(
                select(WatchRule).where(WatchRule.user_id == user_id, WatchRule.status == "active")
            )
        ).all()
    )
    existing_watch_refs = {w.source_ref for w in existing_watches if w.source_ref}

    for idx, dl in enumerate(deadlines):
        title = str(dl.get("title") or f"Follow up: {target.subject}").strip()
        if not title:
            continue
        due_at_str = dl.get("due_at")
        priority = int(dl.get("priority") or 2)
        if create_tasks and title.lower() not in existing_task_titles:
            try:
                t = await core_tasks.create_task(
                    session,
                    user_id,
                    title=title,
                    notes=f"Extracted from email thread '{target.thread_id}' ({target.sender})",
                    priority=max(1, min(priority, 3)),
                    due_at=due_at_str,
                    source="email",
                )
                existing_task_titles.add(title.lower())
                created_tasks.append(t.to_dict())
            except ValueError:
                t = await core_tasks.create_task(
                    session,
                    user_id,
                    title=title,
                    notes=f"Extracted from email thread '{target.thread_id}' (due: {due_at_str})",
                    priority=max(1, min(priority, 3)),
                    due_at=None,
                    source="email",
                )
                existing_task_titles.add(title.lower())
                created_tasks.append(t.to_dict())

        ref = f"email:{target.id}:{idx}"
        if create_watchers and due_at_str and ref not in existing_watch_refs:
            try:
                parsed_due = core_tasks.parse_dt(str(due_at_str))
            except ValueError:
                parsed_due = None
            if parsed_due is not None:
                w = await create_watch(
                    session,
                    user_id,
                    title=title,
                    due_at=parsed_due,
                    kind="deadline",
                    description=f"Email commitment from {target.sender}",
                    lead_times_minutes=[1440, 60],
                    priority="high" if priority == 1 else "normal",
                    source_ref=ref,
                    payload={"thread_id": target.thread_id, "message_id": target.id},
                )
                existing_watch_refs.add(ref)
                created_watches.append(
                    {
                        "id": w.id,
                        "kind": w.kind,
                        "title": w.title,
                        "due_at": w.due_at.isoformat() if w.due_at else None,
                        "priority": w.priority,
                        "status": w.status,
                        "source_ref": w.source_ref,
                    }
                )

    target.summary = target.summary or analysis.get("summary")
    target.extracted_json = json.dumps({"deadlines": deadlines, "commitments": analysis.get("commitments", [])})
    await session.flush()

    return {
        "thread_id": target.thread_id,
        "summary": analysis.get("summary"),
        "commitments": analysis.get("commitments", []),
        "created_tasks": created_tasks,
        "created_watches": created_watches,
    }


async def detect_unanswered_followups(
    session: AsyncSession,
    user_id: str,
    *,
    days: int = 3,
    now: datetime | None = None,
    create_watchers: bool = True,
) -> list[dict[str, Any]]:
    now_utc = _as_utc(now)
    cutoff = now_utc - timedelta(days=max(0, int(days)))

    msgs = list(
        (
            await session.scalars(
                select(EmailMessage)
                .where(EmailMessage.user_id == user_id)
                .order_by(EmailMessage.received_at.asc())
            )
        ).all()
    )

    by_thread: dict[str, list[EmailMessage]] = {}
    for m in msgs:
        by_thread.setdefault(m.thread_id, []).append(m)

    existing_watches = {
        w.source_ref: w
        for w in (
            await session.scalars(
                select(WatchRule).where(
                    WatchRule.user_id == user_id,
                    WatchRule.kind == "follow_up",
                    WatchRule.status == "active",
                )
            )
        ).all()
        if w.source_ref
    }

    followups: list[dict[str, Any]] = []
    for thread_id, thread_msgs in by_thread.items():
        latest = thread_msgs[-1]
        latest_at = _as_utc(latest.received_at)
        if latest_at > cutoff:
            continue

        followup_type: str | None = None
        if latest.direction == "outbound":
            body_hint = f"{latest.subject} {latest.body_text or latest.summary or ''}".lower()
            is_unanswered_outbound = len(thread_msgs) == 1 or any(
                k in body_hint for k in ("?", "let me know", "waiting", "please", "thoughts", "follow up", "confirm")
            )
            if is_unanswered_outbound:
                followup_type = "awaiting_their_reply"
        elif latest.direction == "inbound" and latest.needs_reply and latest.replied_at is None:
            followup_type = "needs_your_reply"

        if followup_type is None:
            continue

        days_waiting = round((now_utc - latest_at).total_seconds() / 86400.0, 2)
        watch_id = latest.followup_watch_id
        source_ref = f"email_followup:{thread_id}"
        if create_watchers:
            if source_ref in existing_watches:
                watch_id = existing_watches[source_ref].id
            else:
                due_at = latest_at + timedelta(days=max(1, int(days)))
                watch = await create_watch(
                    session,
                    user_id,
                    title=f"Email follow-up ({days}d): {latest.subject}",
                    due_at=due_at,
                    kind="follow_up",
                    description=f"No reply after {days} days ({followup_type}) with {latest.sender}",
                    lead_times_minutes=[0],
                    priority="normal",
                    source_ref=source_ref,
                    payload={"thread_id": thread_id, "message_id": latest.id, "followup_type": followup_type},
                )
                watch_id = watch.id
                existing_watches[source_ref] = watch
            latest.followup_watch_id = watch_id

        followups.append(
            {
                "thread_id": thread_id,
                "message_id": latest.id,
                "subject": latest.subject,
                "sender": latest.sender,
                "direction": latest.direction,
                "followup_type": followup_type,
                "received_at": latest_at.isoformat(),
                "days_waiting": days_waiting,
                "watch_id": watch_id,
            }
        )

    await session.flush()
    followups.sort(key=lambda item: item["received_at"])
    return followups


async def draft_reply(
    session: AsyncSession,
    user_id: str,
    *,
    message_id: str | None = None,
    thread_id: str | None = None,
    recipient: str | None = None,
    subject: str | None = None,
    instructions: str | None = None,
    body: str | None = None,
    gateway: Any = None,
) -> dict[str, Any]:
    target: EmailMessage | None = None
    if message_id:
        m = await session.get(EmailMessage, message_id)
        if m is None or m.user_id != user_id:
            raise ValueError("Email message not found")
        target = m
    elif thread_id:
        target = (
            await session.scalars(
                select(EmailMessage)
                .where(EmailMessage.user_id == user_id, EmailMessage.thread_id == thread_id)
                .order_by(EmailMessage.received_at.desc())
            )
        ).first()
        if target is None:
            raise ValueError("Email thread not found")

    resolved_recipient = recipient or (target.sender if target else None)
    if target and not subject:
        base_subj = target.subject or "(no subject)"
        resolved_subject = base_subj if base_subj.lower().startswith("re:") else f"Re: {base_subj}"
    else:
        resolved_subject = subject or "(no subject)"

    if body and body.strip():
        draft_body = body.strip()
    elif gateway is not None:
        context = ""
        if target:
            context = f"Original sender: {target.sender}\nSubject: {target.subject}\nSummary: {target.summary or target.body_text or ''}\n"
        prompt = (
            "Write a concise, polite email reply draft (plain text only, no markdown headers).\n"
            f"{context}"
            f"Recipient: {resolved_recipient or 'recipient'}\n"
            f"Instructions: {instructions or 'Acknowledge receipt and respond clearly.'}"
        )
        res = await gateway.chat(
            [{"role": "user", "content": prompt}],
            model="fast",
            priority=Priority.BACKGROUND,
        )
        draft_body = (res.content or "").strip() or (instructions or "Thank you for your email.")
    else:
        draft_body = instructions.strip() if instructions and instructions.strip() else "Thank you for your message. Following up shortly."

    # Always persists into shared message_drafts; sending stays strictly APPROVAL via message_send.
    draft = await messaging.create_draft(
        session,
        user_id,
        body=draft_body,
        channel="email",
        recipient=resolved_recipient,
        subject=resolved_subject,
    )
    return {
        "draft": draft.to_dict(),
        "approval_required_via": "message_send",
        "thread_id": target.thread_id if target else thread_id,
    }
