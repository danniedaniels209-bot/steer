"""Fixed-origin HTTP transports. No provider response bodies or credentials in errors/logs."""
import hashlib
import hmac
import logging
import re
from dataclasses import dataclass
from datetime import timedelta
from typing import Protocol

import httpx

from steer.auth.service import aware
from steer.db import utcnow


class TelegramURLFilter(logging.Filter):
    def filter(self, record):
        record.msg = re.sub(r"(api\.telegram\.org/bot)[^/\s\"']+", r"\1[redacted]", record.getMessage())
        record.msg = re.sub(r"(https?://[^?\s\"']+)\?[^\s\"']+", r"\1?[redacted]", record.msg)
        record.args = ()
        return True


class AccessQueryFilter(logging.Filter):
    def filter(self, record):
        if isinstance(record.args, tuple) and len(record.args) == 5 and isinstance(record.args[2], str):
            args = list(record.args)
            args[2] = args[2].partition("?")[0]
            record.args = tuple(args)
        return True


def install_log_filter():
    logger = logging.getLogger("httpx")
    if not any(isinstance(item, TelegramURLFilter) for item in logger.filters):
        logger.addFilter(TelegramURLFilter())
    access = logging.getLogger("uvicorn.access")
    if not any(isinstance(item, AccessQueryFilter) for item in access.filters):
        access.addFilter(AccessQueryFilter())


class ChannelFailure(Exception):
    def __init__(self, code, *, retry=False, uncertain=False):
        self.code, self.retry, self.uncertain = code, retry, uncertain
        super().__init__(code)


@dataclass(frozen=True)
class SendResult:
    message_id: str


class SMSAdapter(Protocol):
    """Install a provider adapter explicitly; no default sends or paid SMS integration."""
    async def send(self, *, workspace_id: str, recipient: str, text: str, idempotency_key: str) -> SendResult: ...


def digits(value):
    clean = str(value).removeprefix("+")
    if not re.fullmatch(r"[1-9][0-9]{7,14}", clean):
        raise ChannelFailure("invalid_recipient")
    return clean


def verify_meta_signature(secret, raw, signature):
    expected = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return isinstance(signature, str) and hmac.compare_digest(expected.encode(), signature.encode())


def window_open(last_inbound, now=None):
    now = now or utcnow()
    return last_inbound is not None and timedelta(0) <= now - aware(last_inbound) < timedelta(hours=24)


class Transports:
    def __init__(self, client=None):
        self.client = client
        self.owns_client = client is None
        install_log_filter()

    def http(self):
        if self.client is None:
            self.client = httpx.AsyncClient(timeout=15, follow_redirects=False)
        return self.client

    async def close(self):
        if self.client and self.owns_client:
            await self.client.aclose()

    async def request(self, method, url, **kwargs):
        try:
            response = await self.http().request(method, url, **kwargs)
        except (httpx.TimeoutException, httpx.NetworkError):
            raise ChannelFailure("transport_uncertain", uncertain=True) from None
        except httpx.HTTPError:
            raise ChannelFailure("transport_failed", uncertain=True) from None
        if not 200 <= response.status_code < 300:
            raise ChannelFailure("provider_rejected", retry=response.status_code == 429)
        if len(response.content) > 256000:
            raise ChannelFailure("provider_reply_invalid", uncertain=True)
        try:
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError
            return data
        except ValueError:
            raise ChannelFailure("provider_reply_invalid", uncertain=True) from None

    def whatsapp_url(self, external_id, version):
        if not re.fullmatch(r"[0-9]{5,30}", external_id) or not re.fullmatch(r"v[0-9]{1,3}\.0", version):
            raise ChannelFailure("invalid_configuration")
        return f"https://graph.facebook.com/{version}/{external_id}"

    async def verify_whatsapp(self, external_id, secret, version):
        data = await self.request("GET", self.whatsapp_url(external_id, version),
            headers={"Authorization": "Bearer " + secret}, params={"fields": "id"})
        if str(data.get("id")) != external_id:
            raise ChannelFailure("wrong_business_number")

    async def send_whatsapp(self, connection, credentials, recipient, text, *, last_inbound=None, purpose="customer"):
        if not text or len(text) > 4096:
            raise ChannelFailure("message_too_long")
        body = {"messaging_product": "whatsapp", "recipient_type": "individual", "to": digits(recipient)}
        if window_open(last_inbound):
            body.update(type="text", text={"body": text, "preview_url": False})
        else:
            template = connection.settings.get("owner_template") if purpose == "owner" else None
            if not template:
                raise ChannelFailure("template_required")
            body.update(type="template", template={"name": template,
                "language": {"code": connection.settings.get("template_language", "en_US")},
                "components": [{"type": "body", "parameters": [{"type": "text", "text": text[:900]}]}]})
        data = await self.request("POST", self.whatsapp_url(connection.external_id, connection.settings["api_version"]) + "/messages",
            headers={"Authorization": "Bearer " + credentials["access_token"]}, json=body)
        try:
            message_id = data["messages"][0]["id"]
            if not isinstance(message_id, str) or not 1 <= len(message_id) <= 200:
                raise ValueError
        except (KeyError, IndexError, TypeError, ValueError):
            raise ChannelFailure("provider_reply_invalid", uncertain=True) from None
        return SendResult(message_id)

    def telegram_url(self, token, method):
        if not re.fullmatch(r"[0-9]{5,20}:[A-Za-z0-9_-]{20,100}", token):
            raise ChannelFailure("invalid_bot_token")
        return f"https://api.telegram.org/bot{token}/{method}"

    async def verify_telegram(self, token):
        data = await self.request("GET", self.telegram_url(token, "getMe"))
        if data.get("ok") is not True or not isinstance(data.get("result"), dict) or not data["result"].get("is_bot"):
            raise ChannelFailure("invalid_bot_token")
        bot_id = str(data["result"].get("id", ""))
        if not bot_id.isdigit():
            raise ChannelFailure("provider_reply_invalid")
        return bot_id

    async def send_telegram(self, credentials, recipient, text):
        if not re.fullmatch(r"[1-9][0-9]{2,19}", recipient) or not text or len(text) > 4096:
            raise ChannelFailure("invalid_recipient_or_text")
        data = await self.request("POST", self.telegram_url(credentials["bot_token"], "sendMessage"),
            json={"chat_id": recipient, "text": text, "link_preview_options": {"is_disabled": True}})
        if data.get("ok") is not True:
            raise ChannelFailure("provider_rejected")
        try:
            return SendResult(str(int(data["result"]["message_id"])))
        except (ValueError, TypeError, KeyError):
            raise ChannelFailure("provider_reply_invalid", uncertain=True) from None
