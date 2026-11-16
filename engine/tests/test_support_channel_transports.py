import hashlib
import hmac
import json
import logging
from datetime import timedelta
from types import SimpleNamespace

import httpx
import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException

from steer.db import utcnow
from steer.support_channels.credentials import ChannelCipher
from steer.support_channels.transports import ChannelFailure, Transports, verify_meta_signature, window_open


async def test_whatsapp_window_signature_and_approved_owner_template():
    now = utcnow()
    assert window_open(now - timedelta(hours=23), now)
    assert not window_open(now - timedelta(hours=24), now)
    assert not window_open(now + timedelta(seconds=1), now)
    raw = b'{"test": true}'
    signature = "sha256=" + hmac.new(b"secret", raw, hashlib.sha256).hexdigest()
    assert verify_meta_signature("secret", raw, signature)
    assert not verify_meta_signature("secret", raw.replace(b" ", b""), signature)
    assert not verify_meta_signature("wrong", raw, signature)
    connection = SimpleNamespace(external_id="1234567890", settings={"api_version": "v27.0", "owner_template": "customer_escalation"})
    calls = []

    def handle(request):
        assert request.url.host == "graph.facebook.com" and request.url.path == "/v27.0/1234567890/messages"
        assert request.headers["authorization"] == "Bearer private-token"
        calls.append(json.loads(request.content))
        return httpx.Response(200, json={"messages": [{"id": "wamid.test"}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        transport = Transports(client)
        result = await transport.send_whatsapp(connection, {"access_token": "private-token"}, "+2348012345678", "Hello", last_inbound=now)
        assert result.message_id == "wamid.test" and calls[-1]["type"] == "text"
        with pytest.raises(ChannelFailure) as error:
            await transport.send_whatsapp(connection, {"access_token": "private-token"}, "2348012345678", "Hello")
        assert error.value.code == "template_required" and len(calls) == 1
        await transport.send_whatsapp(connection, {"access_token": "private-token"}, "2348012345678", "Request #ABCD " + "x" * 1200, purpose="owner")
        assert calls[-1]["type"] == "template"
        parameter = calls[-1]["template"]["components"][0]["parameters"][0]["text"]
        assert "#ABCD" in parameter and len(parameter) == 900


async def test_fixed_provider_origins_redirects_and_sanitized_failures():
    connection = SimpleNamespace(external_id="1234567890", settings={"api_version": "v27.0"})
    requests = []

    def handle(request):
        requests.append(request)
        return httpx.Response(302, headers={"location": "http://127.0.0.1/secret"}, text="private-token")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        transport = Transports(client)
        with pytest.raises(ChannelFailure) as error:
            await transport.send_whatsapp(connection, {"access_token": "private-token"}, "2348012345678", "Hi", last_inbound=utcnow())
        assert error.value.code == "provider_rejected" and "private-token" not in str(error.value)
        assert len(requests) == 1
        with pytest.raises(ChannelFailure):
            transport.whatsapp_url("12345/../../internal", "v27.0")


async def test_telegram_private_chat_plain_text_and_token_log_redaction(caplog):
    token = "123456789:" + "A" * 32
    calls = []

    def handle(request):
        assert request.url.host == "api.telegram.org"
        if request.url.path.endswith("getMe"):
            return httpx.Response(200, json={"ok": True, "result": {"id": 123456789, "is_bot": True}})
        calls.append(json.loads(request.content))
        return httpx.Response(200, json={"ok": True, "result": {"message_id": 17}})

    caplog.set_level(logging.INFO, logger="httpx")
    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        transport = Transports(client)
        assert await transport.verify_telegram(token) == "123456789"
        result = await transport.send_telegram({"bot_token": token}, "123456", "<script>plain text</script>")
        assert result.message_id == "17"
        assert "parse_mode" not in calls[0] and calls[0]["text"].startswith("<script>")
        with pytest.raises(ChannelFailure):
            await transport.send_telegram({"bot_token": token}, "-100123456", "Group must fail")
    assert token not in caplog.text and "[redacted]" in caplog.text


async def test_uncertain_sends_are_distinct_from_retryable_provider_rejections():
    def handle(request):
        raise httpx.ReadTimeout("private url/token", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        with pytest.raises(ChannelFailure) as error:
            await Transports(client).request("POST", "https://graph.facebook.com/v27.0/12345/messages")
        assert error.value.uncertain and not error.value.retry
        assert "private" not in str(error.value)


def test_channel_cipher_tenant_binding_and_missing_configuration():
    cipher = ChannelCipher(Fernet.generate_key().decode())
    encrypted = cipher.seal("business:one", {"access_token": "private-business-token"})
    assert "private-business-token" not in encrypted
    assert cipher.open("business:one", encrypted)["access_token"] == "private-business-token"
    with pytest.raises(HTTPException):
        cipher.open("business:two", encrypted)
    with pytest.raises(HTTPException):
        ChannelCipher(Fernet.generate_key().decode()).open("business:one", encrypted)
    with pytest.raises(HTTPException) as error:
        ChannelCipher("").seal("business:one", {})
    assert error.value.status_code == 503
