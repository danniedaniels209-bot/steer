"""Normalize signed provider events into bounded, encrypted, idempotent inbox rows."""
from datetime import datetime, timezone

from fastapi import HTTPException

from steer.db import utcnow
from steer.support.service import MAX_CUSTOMER_MSG

from .transports import digits

MAX_WEBHOOK = 256000


async def body_bytes(request):
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_WEBHOOK:
            raise HTTPException(413, "webhook body too large")
    return bytes(body)


def timestamp(value):
    try:
        result = datetime.fromtimestamp(int(value), timezone.utc)
        return min(result, utcnow())  # Future timestamps never extend the reply window.
    except (TypeError, ValueError, OverflowError, OSError):
        raise HTTPException(422, "invalid channel timestamp") from None


def incoming_text(text, media=False):
    clean = str(text or "").strip()
    if media:
        clean = "Human assistance requested: an attachment was received. " + clean
    if len(clean) > MAX_CUSTOMER_MSG:
        # Preserve the original bounded body in the encrypted inbox; human can inspect
        # its preview. Avoid silently answering only the beginning of a long question.
        clean = "Human assistance requested: message exceeds the support text limit. " + clean[:MAX_CUSTOMER_MSG - 80]
    return clean


def whatsapp_events(connection, data):
    if not isinstance(data, dict) or data.get("object") != "whatsapp_business_account":
        raise HTTPException(422, "invalid WhatsApp event")
    result = []
    entries = data.get("entry", [])
    if not isinstance(entries, list) or len(entries) > 100:
        raise HTTPException(422, "invalid WhatsApp batch")
    for entry in entries:
        if not isinstance(entry, dict) or not isinstance(entry.get("changes", []), list):
            raise HTTPException(422, "invalid WhatsApp entry")
        for change in entry.get("changes", []):
            if not isinstance(change, dict):
                raise HTTPException(422, "invalid WhatsApp change")
            value = change.get("value", {})
            if not isinstance(value, dict):
                continue
            metadata = value.get("metadata", {})
            if not isinstance(metadata, dict) or str(metadata.get("phone_number_id")) != connection.external_id:
                continue  # A signed batch can contain several numbers; this route is one tenant only.
            messages, statuses = value.get("messages", []), value.get("statuses", [])
            if not isinstance(messages, list) or not isinstance(statuses, list):
                raise HTTPException(422, "invalid WhatsApp message list")
            for message in messages:
                if not isinstance(message, dict):
                    raise HTTPException(422, "invalid WhatsApp message")
                event_id = str(message.get("id", ""))
                if not 1 <= len(event_id) <= 190:
                    raise HTTPException(422, "invalid WhatsApp message identifier")
                sender = digits(message.get("from", ""))
                kind = message.get("type")
                if not isinstance(kind, str):
                    raise HTTPException(422, "invalid WhatsApp message type")
                text_data = message.get("text", {}) if kind == "text" else message.get(kind, {})
                if not isinstance(text_data, dict):
                    text_data = {}
                raw_text = str(text_data.get("body" if kind == "text" else "caption", ""))[:4096]
                if not raw_text and kind in ("reaction", "unsupported", "system"):
                    continue
                context = message.get("context") or {}
                result.append(("m:" + event_id, {"type": "message", "sender": sender,
                    "text": incoming_text(raw_text, kind != "text"), "original_text": raw_text,
                    "media": kind != "text", "timestamp": timestamp(message.get("timestamp")).isoformat(),
                    "reply_to": str(context.get("id", ""))[:200] if isinstance(context, dict) else ""}))
            for status in statuses:
                if not isinstance(status, dict) or status.get("status") not in ("sent", "delivered", "read", "failed"):
                    continue
                mid = str(status.get("id", ""))
                result.append((f"s:{mid}:{status['status']}:{status.get('timestamp', '')}",
                    {"type": "status", "message_id": mid, "status": status["status"],
                     "recipient": str(status.get("recipient_id", ""))[:200]}))
            if len(result) > 100:
                raise HTTPException(422, "too many channel events")
    return result


def telegram_events(data):
    if not isinstance(data, dict) or type(data.get("update_id")) is not int or data["update_id"] < 0:
        raise HTTPException(422, "invalid Telegram update")
    message = data.get("message")
    if not isinstance(message, dict):
        return []  # Ignore edited/channel/group/business/payment updates.
    chat, sender = message.get("chat", {}), message.get("from", {})
    if not isinstance(chat, dict) or not isinstance(sender, dict) or chat.get("type") != "private" or sender.get("is_bot"):
        return []
    if str(chat.get("id")) != str(sender.get("id")) or not str(chat.get("id", "")).isdigit():
        return []
    raw_text = str(message.get("text") or message.get("caption") or "")[:4096]
    media = not bool(message.get("text"))
    reply = message.get("reply_to_message") or {}
    return [("t:" + str(data["update_id"]), {"type": "message", "sender": str(chat["id"]),
        "text": incoming_text(raw_text, media), "original_text": raw_text, "media": media,
        "timestamp": timestamp(message.get("date")).isoformat(),
        "name": str(sender.get("first_name") or "")[:120],
        "reply_to": str(reply.get("message_id", ""))[:200] if isinstance(reply, dict) else ""})]
