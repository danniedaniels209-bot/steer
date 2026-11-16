"""Contacts service: CRUD, memory links, birthday & cadence watchers, CSV/vCard import, and interaction log."""

from __future__ import annotations

import calendar
import csv
import io
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.memory.service import recall_memories, remember_memory
from steer.watchers.models import WatchRule
from steer.watchers.service import create_watch

from .models import Contact, ContactInteraction


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _parse_iso(val: str | None) -> datetime | None:
    if not val:
        return None
    dt = datetime.fromisoformat(val.strip().replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _normalize_birthday(raw: str | None) -> str | None:
    if not raw:
        return None
    s = raw.strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
        return s
    if re.match(r"^--\d{2}-?\d{2}$", s):
        digits = s.replace("-", "")
        return f"--{digits[:2]}-{digits[2:4]}"
    if re.match(r"^\d{8}$", s):
        return f"{s[:4]}-{s[4:6]}-{s[6:8]}"
    if re.match(r"^\d{2}-\d{2}$", s):
        return f"--{s}"
    return s


def _next_birthday_datetime(birthday_str: str, *, now: datetime | None = None) -> datetime | None:
    norm = _normalize_birthday(birthday_str)
    if not norm:
        return None
    now_utc = _as_utc(now) or datetime.now(timezone.utc)
    try:
        if norm.startswith("--"):
            mm, dd = norm[2:].split("-", 1)
            month, day = int(mm), int(dd)
        else:
            parts = norm.split("-")
            month, day = int(parts[1]), int(parts[2])
    except (ValueError, IndexError):
        return None

    for yr in (now_utc.year, now_utc.year + 1):
        max_day = calendar.monthrange(yr, month)[1]
        safe_day = min(day, max_day)
        candidate = datetime(yr, month, safe_day, 9, 0, tzinfo=timezone.utc)
        if candidate >= now_utc:
            return candidate
    return None


async def _upsert_watch_for_source_ref(
    session: AsyncSession,
    user_id: str,
    *,
    source_ref: str,
    title: str,
    due_at: datetime,
    description: str,
    lead_times_minutes: list[int],
    repeat_interval_days: int | None,
    payload: dict[str, Any],
) -> WatchRule:
    existing = (
        await session.scalars(
            select(WatchRule).where(
                WatchRule.user_id == user_id,
                WatchRule.source_ref == source_ref,
                WatchRule.status == "active",
            )
        )
    ).first()
    if existing is None:
        return await create_watch(
            session,
            user_id,
            title=title,
            due_at=due_at,
            kind="follow_up",
            description=description,
            lead_times_minutes=lead_times_minutes,
            priority="normal",
            repeat_interval_days=repeat_interval_days,
            source_ref=source_ref,
            payload=payload,
        )
    existing.title = title
    existing.due_at = due_at
    existing.description = description
    existing.repeat_interval_days = repeat_interval_days
    existing.fired_lead_times = []
    existing.overdue_notified = False
    existing.updated_at = datetime.now(timezone.utc)
    await session.flush()
    return existing


async def _sync_contact_watchers(
    session: AsyncSession,
    contact: Contact,
    *,
    now: datetime | None = None,
) -> None:
    if contact.birthday:
        bday_dt = _next_birthday_datetime(contact.birthday, now=now)
        if bday_dt is not None:
            w = await _upsert_watch_for_source_ref(
                session,
                contact.user_id,
                source_ref=f"contact_birthday:{contact.id}",
                title=f"Birthday: {contact.name}",
                due_at=bday_dt,
                description=f"Annual birthday reminder for {contact.name} ({contact.birthday})",
                lead_times_minutes=[1440, 60],
                repeat_interval_days=365,
                payload={"contact_id": contact.id, "type": "birthday"},
            )
            contact.birthday_watch_id = w.id

    if contact.cadence_weeks and contact.cadence_weeks > 0:
        anchor = _as_utc(contact.last_contact_at) or _as_utc(contact.created_at) or (_as_utc(now) or datetime.now(timezone.utc))
        due_dt = anchor + timedelta(weeks=int(contact.cadence_weeks))
        w = await _upsert_watch_for_source_ref(
            session,
            contact.user_id,
            source_ref=f"contact_cadence:{contact.id}",
            title=f"Reconnect with {contact.name} (haven't spoken in {contact.cadence_weeks}w)",
            due_at=due_dt,
            description=f"Contact cadence watch for {contact.name} every {contact.cadence_weeks} week(s)",
            lead_times_minutes=[0],
            repeat_interval_days=int(contact.cadence_weeks) * 7,
            payload={"contact_id": contact.id, "cadence_weeks": int(contact.cadence_weeks)},
        )
        contact.checkin_watch_id = w.id


async def add_or_update_contact(
    session: AsyncSession,
    user_id: str,
    name: str,
    *,
    roles: list[str] | None = None,
    channels: dict[str, Any] | None = None,
    email: str | None = None,
    phone: str | None = None,
    birthday: str | None = None,
    cadence_weeks: int | None = None,
    last_contact_at: datetime | str | None = None,
    notes: str | None = None,
    gateway: Any = None,
    remember_note: bool = True,
    now: datetime | None = None,
) -> Contact:
    clean_name = name.strip()
    if not clean_name:
        raise ValueError("Contact name cannot be empty")

    chan_dict: dict[str, Any] = dict(channels or {})
    if email and "email" not in chan_dict:
        chan_dict["email"] = email.strip()
    if phone and "phone" not in chan_dict:
        chan_dict["phone"] = phone.strip()

    eff_email = (email or chan_dict.get("email") or "").strip().lower() or None
    eff_phone = (phone or chan_dict.get("phone") or "").strip() or None
    eff_roles = sorted({r.strip() for r in (roles or []) if str(r).strip()})
    eff_bday = _normalize_birthday(birthday)
    eff_last = _parse_iso(last_contact_at) if isinstance(last_contact_at, str) else _as_utc(last_contact_at)

    # Match existing contact by primary email first, then exact case-insensitive name
    existing: Contact | None = None
    all_user_contacts = list((await session.scalars(select(Contact).where(Contact.user_id == user_id))).all())
    for c in all_user_contacts:
        if eff_email and c.primary_email and c.primary_email.lower() == eff_email:
            existing = c
            break
        if c.name.lower() == clean_name.lower():
            existing = c
            break

    now_utc = _as_utc(now) or datetime.now(timezone.utc)
    if existing is None:
        contact = Contact(
            user_id=user_id,
            name=clean_name,
            roles_json=json.dumps(eff_roles),
            channels_json=json.dumps(chan_dict),
            primary_email=eff_email,
            primary_phone=eff_phone,
            birthday=eff_bday,
            cadence_weeks=int(cadence_weeks) if cadence_weeks else None,
            last_contact_at=eff_last,
            notes=notes.strip() if notes else None,
            created_at=now_utc,
            updated_at=now_utc,
        )
        session.add(contact)
        await session.flush()
    else:
        contact = existing
        contact.name = clean_name
        merged_roles = sorted(set(contact.roles()) | set(eff_roles))
        merged_channels = {**contact.channels(), **chan_dict}
        contact.roles_json = json.dumps(merged_roles)
        contact.channels_json = json.dumps(merged_channels)
        if eff_email:
            contact.primary_email = eff_email
        if eff_phone:
            contact.primary_phone = eff_phone
        if eff_bday:
            contact.birthday = eff_bday
        if cadence_weeks is not None:
            contact.cadence_weeks = int(cadence_weeks)
        if eff_last and (contact.last_contact_at is None or eff_last > _as_utc(contact.last_contact_at)):
            contact.last_contact_at = eff_last
        if notes:
            contact.notes = f"{contact.notes}\n{notes.strip()}".strip() if contact.notes else notes.strip()
        contact.updated_at = now_utc

    if remember_note and (notes or eff_roles or eff_bday):
        pieces = [f"Contact {contact.name}"]
        if contact.roles():
            pieces.append(f"roles: {', '.join(contact.roles())}")
        if eff_email:
            pieces.append(f"email: {eff_email}")
        if contact.birthday:
            pieces.append(f"birthday: {contact.birthday}")
        if notes:
            pieces.append(notes.strip())
        mem = await remember_memory(
            session,
            user_id,
            "; ".join(pieces),
            category="person",
            summary=contact.name,
            tags=["contact", *[r.lower() for r in contact.roles()[:4]]],
            gateway=gateway,
        )
        mids = contact.memory_ids()
        if mem.id not in mids:
            mids.append(mem.id)
            contact.memory_ids_json = json.dumps(mids)

    await _sync_contact_watchers(session, contact, now=now_utc)
    await session.flush()
    return contact


async def get_contact(session: AsyncSession, user_id: str, contact_id: str) -> Contact | None:
    c = await session.get(Contact, contact_id)
    if c is None or c.user_id != user_id:
        return None
    return c


async def find_contacts(
    session: AsyncSession,
    user_id: str,
    *,
    query: str | None = None,
    role: str | None = None,
    limit: int = 25,
    gateway: Any = None,
) -> dict[str, Any]:
    rows = list(
        (
            await session.scalars(
                select(Contact).where(Contact.user_id == user_id).order_by(Contact.name.asc())
            )
        ).all()
    )
    matched: list[Contact] = []
    q_low = (query or "").strip().lower()
    role_low = (role or "").strip().lower()

    for c in rows:
        if role_low and not any(role_low in r.lower() for r in c.roles()):
            continue
        if q_low:
            haystack = " ".join(
                [
                    c.name,
                    c.primary_email or "",
                    c.primary_phone or "",
                    c.notes or "",
                    " ".join(c.roles()),
                    json.dumps(c.channels()),
                ]
            ).lower()
            if q_low not in haystack:
                continue
        matched.append(c)
        if len(matched) >= limit:
            break

    related_memories: list[dict[str, Any]] = []
    if q_low:
        mem_hits = await recall_memories(
            session,
            user_id,
            query,
            category="person",
            limit=5,
            gateway=gateway,
        )
        related_memories = [
            {"id": h.item.id, "content": h.item.content, "score": h.score}
            for h in mem_hits
        ]

    return {
        "contacts": [c.to_dict() for c in matched],
        "count": len(matched),
        "related_memories": related_memories,
    }


async def log_interaction(
    session: AsyncSession,
    user_id: str,
    contact_id_or_name: str,
    summary: str,
    *,
    channel: str = "note",
    occurred_at: datetime | str | None = None,
    gateway: Any = None,
    remember: bool = True,
) -> dict[str, Any]:
    target = await get_contact(session, user_id, contact_id_or_name)
    if target is None:
        all_c = list((await session.scalars(select(Contact).where(Contact.user_id == user_id))).all())
        key = contact_id_or_name.strip().lower()
        target = next((c for c in all_c if c.name.lower() == key or (c.primary_email and c.primary_email.lower() == key)), None)
    if target is None:
        raise ValueError(f"Contact '{contact_id_or_name}' not found")

    occ_dt = _parse_iso(occurred_at) if isinstance(occurred_at, str) else (_as_utc(occurred_at) or datetime.now(timezone.utc))

    mem_id: str | None = None
    if remember and summary.strip():
        mem = await remember_memory(
            session,
            user_id,
            f"{target.name} ({channel}, {occ_dt.date().isoformat()}): {summary.strip()}",
            category="person",
            summary=f"Interaction with {target.name}",
            tags=["contact", channel.lower()],
            gateway=gateway,
        )
        mem_id = mem.id
        mids = target.memory_ids()
        if mem.id not in mids:
            mids.append(mem.id)
            target.memory_ids_json = json.dumps(mids)

    inter = ContactInteraction(
        user_id=user_id,
        contact_id=target.id,
        channel=channel,
        summary=summary.strip(),
        occurred_at=occ_dt,
        memory_id=mem_id,
    )
    session.add(inter)
    if target.last_contact_at is None or occ_dt > _as_utc(target.last_contact_at):
        target.last_contact_at = occ_dt
    target.updated_at = datetime.now(timezone.utc)
    await session.flush()

    await _sync_contact_watchers(session, target, now=occ_dt)
    await session.flush()
    return {"contact": target.to_dict(), "interaction": inter.to_dict()}


async def find_stale_contacts(
    session: AsyncSession,
    user_id: str,
    *,
    weeks: int | None = None,
    now: datetime | None = None,
    create_watchers: bool = True,
) -> list[dict[str, Any]]:
    now_utc = _as_utc(now) or datetime.now(timezone.utc)
    rows = list((await session.scalars(select(Contact).where(Contact.user_id == user_id))).all())
    stale: list[dict[str, Any]] = []
    for c in rows:
        threshold_weeks = weeks if weeks is not None else c.cadence_weeks
        if not threshold_weeks or threshold_weeks <= 0:
            continue
        anchor = _as_utc(c.last_contact_at) or _as_utc(c.created_at) or now_utc
        elapsed_days = (now_utc - anchor).total_seconds() / 86400.0
        if elapsed_days >= threshold_weeks * 7:
            watch_id = c.checkin_watch_id
            if create_watchers and watch_id is None:
                w = await _upsert_watch_for_source_ref(
                    session,
                    user_id,
                    source_ref=f"contact_cadence:{c.id}",
                    title=f"Reconnect with {c.name} (haven't spoken in {threshold_weeks}w)",
                    due_at=anchor + timedelta(weeks=int(threshold_weeks)),
                    description=f"No recorded contact with {c.name} for {int(elapsed_days // 7)} weeks",
                    lead_times_minutes=[0],
                    repeat_interval_days=int(threshold_weeks) * 7,
                    payload={"contact_id": c.id, "cadence_weeks": int(threshold_weeks)},
                )
                watch_id = w.id
                c.checkin_watch_id = watch_id
            stale.append(
                {
                    "contact": c.to_dict(),
                    "weeks_since_contact": round(elapsed_days / 7.0, 1),
                    "threshold_weeks": int(threshold_weeks),
                    "watch_id": watch_id,
                }
            )
    await session.flush()
    return stale


async def import_contacts_csv(
    session: AsyncSession,
    user_id: str,
    csv_text: str,
    *,
    gateway: Any = None,
) -> list[Contact]:
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    imported: list[Contact] = []
    for raw_row in reader:
        row = {str(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
        name = row.get("name") or row.get("full_name") or f"{row.get('first_name', '')} {row.get('last_name', '')}".strip()
        if not name:
            continue
        roles_raw = row.get("roles") or row.get("role") or row.get("tags") or ""
        roles = [r.strip() for r in re.split(r"[,;|]", roles_raw) if r.strip()]
        channels: dict[str, Any] = {}
        if row.get("email"):
            channels["email"] = row["email"]
        if row.get("phone"):
            channels["phone"] = row["phone"]
        if row.get("telegram"):
            channels["telegram"] = row["telegram"]
        cadence = int(row["cadence_weeks"]) if row.get("cadence_weeks", "").isdigit() else None
        c = await add_or_update_contact(
            session,
            user_id,
            name,
            roles=roles,
            channels=channels,
            email=row.get("email") or None,
            phone=row.get("phone") or None,
            birthday=row.get("birthday") or None,
            cadence_weeks=cadence,
            last_contact_at=row.get("last_contact") or None,
            notes=row.get("notes") or None,
            gateway=gateway,
        )
        imported.append(c)
    return imported


async def import_contacts_vcard(
    session: AsyncSession,
    user_id: str,
    vcf_text: str,
    *,
    gateway: Any = None,
) -> list[Contact]:
    # Unfold RFC 6350/2426 folded lines (CRLF + space/tab)
    unfolded = re.sub(r"\r?\n[ \t]", "", vcf_text)
    blocks = re.findall(r"BEGIN:VCARD\s*(.*?)\s*END:VCARD", unfolded, flags=re.IGNORECASE | re.DOTALL)
    imported: list[Contact] = []
    for block in blocks:
        name: str | None = None
        email: str | None = None
        phone: str | None = None
        birthday: str | None = None
        notes: str | None = None
        roles: list[str] = []
        channels: dict[str, Any] = {}

        for raw_line in block.splitlines():
            line = raw_line.strip()
            if not line or ":" not in line:
                continue
            prop_part, _, val = line.partition(":")
            prop_name = prop_part.split(";")[0].upper()
            val = val.replace("\\n", "\n").strip()
            if prop_name == "FN" and val:
                name = val
            elif prop_name == "N" and not name:
                parts = [p.strip() for p in val.split(";") if p.strip()]
                if len(parts) >= 2:
                    name = f"{parts[1]} {parts[0]}".strip()
                elif parts:
                    name = parts[0]
            elif prop_name == "EMAIL" and val:
                email = email or val
                channels.setdefault("email", val)
            elif prop_name == "TEL" and val:
                phone = phone or val
                channels.setdefault("phone", val)
            elif prop_name == "BDAY" and val:
                birthday = val
            elif prop_name in ("ROLE", "TITLE", "CATEGORIES") and val:
                roles.extend([x.strip() for x in re.split(r"[,;]", val) if x.strip()])
            elif prop_name == "NOTE" and val:
                notes = f"{notes}\n{val}".strip() if notes else val

        if not name:
            continue
        c = await add_or_update_contact(
            session,
            user_id,
            name,
            roles=roles,
            channels=channels,
            email=email,
            phone=phone,
            birthday=birthday,
            notes=notes,
            gateway=gateway,
        )
        imported.append(c)
    return imported
