"""Escalation relay: handed-over problems go to the owner/admin's own chat (WhatsApp, Telegram or the STEER app),
the admin answers there, and STEER relays the answer to the customer and reports back.

Flow
1. escalate(): on handoff, send the admin a summary with a short code like #K7M4.
2. forward_customer_message(): while the escalation is active, new customer messages are forwarded to the admin.
3. handle_owner_message(): an adapter (WhatsApp/Telegram) passes every message the admin sends. If it is a reply to an
   escalation message, or contains its #code, it is treated as the answer: commands ("done", "ai") or a reply that is
   relayed to the customer (reworded politely unless relay_mode is "exact"), then STEER confirms back to the admin.

Security
- Only messages from the configured target (exact phone/chat id) can answer. Anything else is ignored.
- Rewording uses a tools-free AI call that must keep every fact; on any failure the admin's exact text is sent.
"""

from __future__ import annotations

import re
import secrets
from typing import Any, Awaitable, Callable

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.llm.context import user_scope
from steer.llm.types import Priority

from .models import KnowledgeItem, SupportCustomer, SupportEscalation, SupportMessage, SupportTicket, SupportWorkspace

OwnerSend = Callable[[str, str], Awaitable[str | None]]  # (target, text) -> sent message id
CODE_RE = re.compile(r"#([A-Z0-9]{4})\b", re.I)
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
DONE_WORDS = {"done", "close", "closed", "resolved", "solved"}
AI_WORDS = {"ai", "back to ai", "hand back", "let ai handle"}
CHANNELS = {"whatsapp", "telegram", "app"}

REWORD_PROMPT = """Rewrite the business owner's reply so it can be sent to a customer of "{name}". Tone: {tone}.
Rules: keep EVERY fact, number, date, price, promise and condition exactly. Do not add new information, offers or
apologies beyond a short polite opening. Do not mention STEER, the owner's instructions or that this was reworded.
Address the customer as {customer}. Reply with the message text only."""


def normalize_target(channel: str, target: str | None) -> str:
    t = str(target or "").strip()
    if channel == "whatsapp":
        digits = re.sub(r"\D", "", t)
        return digits
    return t


def settings(ws: SupportWorkspace) -> dict[str, Any]:
    e = dict(ws.escalation or {})
    e.setdefault("channel", "app")
    e.setdefault("target", "")
    e.setdefault("relay_mode", "rephrase")
    e.setdefault("forward_customer_replies", True)
    e.setdefault("learn_answers", True)
    return e


def validate_settings(data: dict[str, Any]) -> dict[str, Any]:
    from .service import SupportError

    channel = str(data.get("channel", "app"))
    if channel not in CHANNELS:
        raise SupportError("escalation channel must be whatsapp, telegram or app", 422)
    target = normalize_target(channel, data.get("target"))
    if channel == "whatsapp" and not (8 <= len(target) <= 15):
        raise SupportError("escalation target must be the admin's WhatsApp number with country code", 422)
    if channel == "telegram" and not re.fullmatch(r"-?\d{3,20}", target):
        raise SupportError("escalation target must be the admin's Telegram chat id", 422)
    mode = str(data.get("relay_mode", "rephrase"))
    if mode not in ("rephrase", "exact"):
        raise SupportError("relay_mode must be rephrase or exact", 422)
    return {"channel": channel, "target": target if channel != "app" else "", "relay_mode": mode,
            "forward_customer_replies": bool(data.get("forward_customer_replies", True)), "learn_answers": bool(data.get("learn_answers", True))}


async def telegram_target_owner(s: AsyncSession, target: str) -> str | None:
    """The STEER account that linked this Telegram chat to itself (None if nobody did)."""
    from steer.telegram.models import TelegramLink

    link = await s.scalar(select(TelegramLink).where(TelegramLink.chat_id == str(target), TelegramLink.active.is_(True)))
    return link.user_id if link else None


async def verify_target(s: AsyncSession, actor: str, cfg: dict[str, Any]) -> None:
    """An escalation can only go to the person's OWN linked Telegram: never a stranger's chat or a group."""
    from .service import SupportError

    if cfg.get("channel") == "telegram":
        if str(cfg.get("target", "")).startswith("-"):
            raise SupportError("escalation must go to your own Telegram chat, not a group", 422)
        if await telegram_target_owner(s, cfg["target"]) != actor:
            raise SupportError("link your own Telegram in STEER first; escalations can only go to your own chat", 422)


async def _target_still_allowed(s: AsyncSession, ws: SupportWorkspace, cfg: dict[str, Any]) -> bool:
    """At send time: the Telegram target must still belong to an owner/admin of this business."""
    if cfg.get("channel") != "telegram":
        return True
    owner = await telegram_target_owner(s, cfg.get("target", ""))
    if owner is None:
        return False
    from .models import SupportMember

    member = await s.scalar(select(SupportMember).where(SupportMember.workspace_id == ws.id, SupportMember.user_id == owner))
    return member is not None and member.role in ("owner", "admin")


async def _new_code(s: AsyncSession, ws_id: str, target: str | None = None) -> str:
    """Unique among active escalations of this workspace AND of this admin (one phone can serve several businesses)."""
    scope = SupportEscalation.workspace_id == ws_id
    if target:
        scope = or_(scope, SupportEscalation.target == target)
    for _ in range(20):
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
        clash = await s.scalar(select(SupportEscalation).where(scope, SupportEscalation.code == code, SupportEscalation.status == "active"))
        if clash is None:
            return code
    return secrets.token_hex(2).upper()


async def _send(engine, s: AsyncSession, ws: SupportWorkspace, esc: SupportEscalation | None, text: str) -> bool:
    """Send text to the admin on the configured channel. 'app' (or a missing adapter) falls back to a notification."""
    cfg = settings(ws)
    sender: OwnerSend | None = engine.owner_channels.get(cfg["channel"]) if engine else None
    if cfg["channel"] != "app" and sender is not None and cfg["target"] and await _target_still_allowed(s, ws, cfg):
        try:
            if getattr(engine, "owner_channel_scoped", {}).get(cfg["channel"]):
                mid = await sender(cfg["target"], text, workspace_id=ws.id, session=s)  # this business's number; caller's transaction
            else:
                mid = await sender(cfg["target"], text)
            if esc is not None and mid:
                esc.sent_message_ids = list(esc.sent_message_ids or []) + [str(mid)]
            return True
        except Exception:  # noqa: BLE001 - fall back to an in-app notification
            pass
    try:
        from steer.notifications.service import send_notification

        await send_notification(s, ws.owner_user_id, f"{ws.name}: customer care", text[:1500], category="support", priority="high",
                                source_engine="support", payload={"escalation_id": esc.id if esc else None, "ticket_id": esc.ticket_id if esc else None})
        return cfg["channel"] == "app"
    except Exception:  # noqa: BLE001
        return False


async def _customer_label(s: AsyncSession, ticket: SupportTicket) -> str:
    c = await s.get(SupportCustomer, ticket.customer_id)
    channel = {"web": "website chat", "whatsapp": "WhatsApp", "telegram": "Telegram", "email": "email", "sms": "SMS"}.get(ticket.channel, ticket.channel)
    who = (c.name or c.email or c.phone) if c else None
    return f"{who or 'A customer'} ({channel})"


async def active_for_ticket(s: AsyncSession, ticket_id: str) -> SupportEscalation | None:
    return await s.scalar(select(SupportEscalation).where(SupportEscalation.ticket_id == ticket_id, SupportEscalation.status == "active"))


async def escalate(engine, s: AsyncSession, ws: SupportWorkspace, ticket: SupportTicket, reason: str) -> SupportEscalation:
    esc = await active_for_ticket(s, ticket.id)
    cfg = settings(ws)
    if esc is None:
        esc = SupportEscalation(workspace_id=ws.id, ticket_id=ticket.id, code=await _new_code(s, ws.id, cfg["target"]), channel=cfg["channel"], target=cfg["target"], reason=reason, sent_message_ids=[])
        s.add(esc)
        await s.flush()
    recent = [m for m in await _recent_customer(s, ticket.id, 4)]
    lines = "\n".join(f"• {m.body[:200]}" for m in recent) or "• (no message text)"
    text = (
        f"{ws.name}: a customer needs you [#{esc.code}]\n"
        f"From: {await _customer_label(s, ticket)}\n"
        f"Reason: {reason}\n"
        f"Last messages:\n{lines}\n\n"
        f"Reply to this message (or start with #{esc.code}) and STEER will pass your answer to the customer. "
        f"Reply \"done\" to close it, or \"ai\" to hand it back to the assistant."
    )
    await _send(engine, s, ws, esc, text)
    await s.flush()
    return esc


async def _recent_customer(s: AsyncSession, ticket_id: str, n: int) -> list[SupportMessage]:
    rows = list((await s.scalars(select(SupportMessage).where(SupportMessage.ticket_id == ticket_id, SupportMessage.sender == "customer").order_by(SupportMessage.created_at.desc()).limit(n))).all())
    return list(reversed(rows))


async def forward_customer_message(engine, s: AsyncSession, ws: SupportWorkspace, ticket: SupportTicket, text: str) -> bool:
    esc = await active_for_ticket(s, ticket.id)
    if esc is None or not settings(ws)["forward_customer_replies"]:
        return False
    who = (await _customer_label(s, ticket)).split(" (")[0]
    return await _send(engine, s, ws, esc, f"[#{esc.code}] {who}: {text[:1500]}")


async def _reword(app, ws: SupportWorkspace, customer_name: str, text: str) -> str:
    try:
        with user_scope(ws.owner_user_id):
            res = await app.gateway.chat(
                [{"role": "system", "content": REWORD_PROMPT.format(name=ws.name, tone=ws.tone, customer=customer_name or "the customer")},
                 {"role": "user", "content": "<owner_reply>" + text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;") + "</owner_reply>"}],
                model="fast", priority=Priority.INTERACTIVE, temperature=0.2,
            )
        out = (res.content or "").strip()
        # Safety net: every number in the owner's text must survive the rewording, else send the exact text.
        if not out or any(n not in out for n in re.findall(r"\d[\d,.:/-]*", text)):
            return text
        return out[:1500]
    except Exception:  # noqa: BLE001
        return text


AMBIGUOUS = "Several businesses have a conversation with that code. Please reply directly to the message you are answering."


async def handle_owner_message(app, engine, s: AsyncSession, channel: str, sender: str, text: str, reply_to: str | None = None,
                               workspace_id: str | None = None) -> dict[str, Any] | None:
    """Called by channel adapters for EVERY message the admin sends on that channel.
    workspace_id: pass it when the adapter knows which business the message came in on (e.g. that business's own
    WhatsApp number or bot); matching is then limited to that business.
    Returns None when it is not about an escalation (the adapter should then treat it normally), else a result dict.
    {"status": "ambiguous", "message": ...} means a #CODE matched several businesses: show the message to the admin."""
    sender_n = normalize_target(channel, sender)
    text = (text or "").strip()
    if not sender_n or not text:
        return None
    q = select(SupportEscalation).where(SupportEscalation.channel == channel, SupportEscalation.status == "active")
    if workspace_id:
        q = q.where(SupportEscalation.workspace_id == workspace_id)
    # Only escalations sent to THIS admin are candidates; everyone else is silently ignored.
    rows = [e for e in (await s.scalars(q)).all() if normalize_target(channel, e.target) == sender_n]
    esc = None
    if reply_to:
        esc = next((e for e in rows if str(reply_to) in (e.sent_message_ids or [])), None)
    if esc is None:
        m = CODE_RE.search(text)
        if m:
            hits = [e for e in rows if e.code == m.group(1).upper()]
            if len(hits) > 1:
                return {"status": "ambiguous", "message": AMBIGUOUS}
            esc = hits[0] if hits else None
    if esc is None:
        return None
    ws = await s.get(SupportWorkspace, esc.workspace_id)
    ticket = await s.get(SupportTicket, esc.ticket_id)
    if ws is None or ticket is None:
        return None
    body = CODE_RE.sub("", text).strip(" :-\n")
    cmd = body.lower().strip(" .!")

    if cmd in DONE_WORDS:
        ticket.status, ticket.resolved_at, ticket.updated_at = "resolved", utcnow(), utcnow()
        esc.status = "closed"
        await _send(engine, s, ws, None, f"[#{esc.code}] Closed. Thanks!")
        await s.flush()
        return {"action": "closed", "ticket_id": ticket.id}
    if cmd in AI_WORDS:
        ticket.ai_active, ticket.unsure_count, ticket.handoff_reason, ticket.status = True, 0, None, "open"
        esc.status = "closed"
        await _send(engine, s, ws, None, f"[#{esc.code}] The assistant is handling this customer again.")
        await s.flush()
        return {"action": "back_to_ai", "ticket_id": ticket.id}
    if not body:
        return {"action": "ignored_empty", "ticket_id": ticket.id}

    cfg = settings(ws)
    customer = await s.get(SupportCustomer, ticket.customer_id)
    first_name = ((customer.name or "").split(" ")[0] if customer else "") or ""
    final = body if cfg["relay_mode"] == "exact" else await _reword(app, ws, first_name, body)
    from .service import staff_reply

    msg = await staff_reply(s, ws, ticket, ws.owner_user_id, final)
    msg.meta = {**(msg.meta or {}), "via": channel, "escalation": "#" + esc.code, **({"original": body} if final != body else {})}
    delivered = await engine.deliver(ws, ticket, msg) if engine else False
    esc.answers += 1
    esc.last_answer_at = utcnow()
    who = first_name or "the customer"
    await _send(engine, s, ws, None, f"[#{esc.code}] Sent to {who}: \"{final}\"" + ("" if delivered else " (delivery failed, they will see it when they reopen the chat)"))

    suggested = None
    if cfg["learn_answers"]:
        last_q = await _recent_customer(s, ticket.id, 1)
        if last_q:
            item = KnowledgeItem(workspace_id=ws.id, kind="faq", title=last_q[-1].body[:200], content=final, tags=["suggested", "from-admin"], active=False)
            s.add(item)
            await s.flush()
            suggested = item.id
    await s.flush()
    return {"action": "relayed", "ticket_id": ticket.id, "message_id": msg.id, "delivered": delivered, "reworded": final != body, "suggested_knowledge_id": suggested}
