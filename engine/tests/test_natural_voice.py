"""Natural voice (Fish Audio on OpenRouter): a per-person on/off switch, off by default, with the phone's voice as fallback."""

import json

import httpx
import pytest
import respx

from steer.voice import fish_tts

MP3 = b"\xff\xfb\x90\xc4" + b"\x00" * 64


@pytest.fixture(autouse=True)
def _keys(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEYS", "sk-or-bad,sk-or-good")


async def _set(client, on: bool):
    r = await client.put("/v1/ai/preferences", json={"natural_voice": on})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.asyncio
@respx.mock
async def test_off_by_default_and_phone_voice_is_used(client):
    route = respx.post(fish_tts.URL).mock(return_value=httpx.Response(200, content=MP3, headers={"content-type": "audio/mpeg"}))
    assert (await client.get("/v1/ai/preferences")).json()["natural_voice"] is False
    r = await client.post("/v1/voice/speak", json={"text": "Good morning."})
    assert not route.called  # never calls Fish Audio unless the person turned it on
    if r.status_code == 503:
        assert r.json()["detail"]["code"] == "use_phone_voice"


@pytest.mark.asyncio
@respx.mock
async def test_on_reads_aloud_with_fish_audio_and_fails_over_keys(client):
    seen = []

    def handler(request):
        seen.append((request.headers["authorization"], json.loads(request.content)))
        if request.headers["authorization"] == "Bearer sk-or-bad":
            return httpx.Response(401, json={"error": "bad key"})
        return httpx.Response(200, content=MP3, headers={"content-type": "audio/mpeg"})

    respx.post(fish_tts.URL).mock(side_effect=handler)
    assert (await _set(client, True))["natural_voice"] is True
    r = await client.post("/v1/voice/speak", json={"text": "You have two tasks today.", "output_format": "mp3"})
    assert r.status_code == 200 and r.content == MP3 and r.headers["x-voice-backend"] == "fish-audio"
    assert [a for a, _ in seen] == ["Bearer sk-or-bad", "Bearer sk-or-good"]
    assert seen[-1][1] == {"model": fish_tts.MODEL, "input": "You have two tasks today.", "response_format": "mp3"}

    assert (await _set(client, False))["natural_voice"] is False
    calls = len(seen)
    await client.post("/v1/voice/speak", json={"text": "Hello"})
    assert len(seen) == calls  # switched off: Fish Audio is not called again


@pytest.mark.asyncio
@respx.mock
async def test_failure_falls_back_to_the_phone_voice(client, monkeypatch):
    respx.post(fish_tts.URL).mock(return_value=httpx.Response(404, json={"error": "model not found"}))
    await _set(client, True)
    r = await client.post("/v1/voice/speak", json={"text": "Hello"})
    assert r.status_code in (200, 503), r.text
    if r.status_code == 503:
        d = r.json()["detail"]
        assert d["code"] == "use_phone_voice" and "no longer offered" in d["message"]

    monkeypatch.setenv("OPENROUTER_API_KEYS", "")
    r = await client.post("/v1/voice/speak", json={"text": "Hello"})
    if r.status_code == 503:
        assert "OpenRouter key" in r.json()["detail"]["message"]
    too_long = await client.post("/v1/voice/speak", json={"text": "a" * (fish_tts.MAX_CHARS + 1)})
    assert too_long.status_code == 400
