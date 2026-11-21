"""Voice chat end to end: speech -> STEER with its tools -> short spoken reply; free Groq Whisper; honest failures."""

import json

import httpx
import pytest
import respx

from steer.api.voice_chat import spoken
from steer.voice.backends import BackendUnavailableError, GatewayAudioSTTBackend
from tests.conftest import reply, tool_call

GROQ = "https://api.groq.com/openai/v1/audio/transcriptions"


@pytest.fixture(autouse=True)
def _keys(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEYS", "gsk-shared")


@pytest.mark.asyncio
@respx.mock
async def test_speak_and_steer_uses_its_tools(client, fake_gateway):
    seen = {}

    def groq(request):
        seen["auth"] = request.headers["authorization"]
        seen["body"] = request.content
        return httpx.Response(200, json={"text": "Add buy printer ink to my tasks", "language": "en", "duration": 2.1,
                                         "segments": [{"start": 0, "end": 2.1, "text": "Add buy printer ink to my tasks"}]})

    respx.post(GROQ).mock(side_effect=groq)
    fake_gateway.script = [reply(tool_calls=[tool_call("tasks_add", {"title": "Buy printer ink"})]),
                           reply("**Done!** I've added *Buy printer ink* to your tasks.")]
    r = await client.post("/v1/agent/voice", files={"file": ("voice.m4a", b"\x00\x01fake-audio", "audio/mp4")})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["heard"] == "Add buy printer ink to my tasks"
    assert out["reply"] == "Done! I've added Buy printer ink to your tasks."  # markdown removed for speaking
    assert out["speak_on_device"] is True and out["audio"] is None  # no server voice: the phone speaks it
    assert seen["auth"] == "Bearer gsk-shared" and b"whisper-large-v3-turbo" in seen["body"]
    tasks = (await client.get("/v1/tasks")).json()
    assert any(t["title"] == "Buy printer ink" for t in tasks)  # the tool really ran
    assert [(e["tool"], e["status"]) for e in out["activity"]] == [("tasks_add", "done")]  # the voice screen prints the trail
    system = fake_gateway.calls[0]["messages"][0]["content"]
    assert "TALKING to you" in system and "one to three short spoken sentences" in system


@pytest.mark.asyncio
async def test_text_from_the_phones_own_speech_recognizer(client, fake_gateway):
    fake_gateway.script = [reply("You have two tasks today.")]
    r = await client.post("/v1/agent/voice", data={"text": "What do I have today?",
                                                   "history": json.dumps([{"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello"}])})
    assert r.status_code == 200 and r.json()["reply"] == "You have two tasks today."
    sent = fake_gateway.calls[0]["messages"]
    assert [m["role"] for m in sent[1:]] == ["user", "assistant", "user"]


@pytest.mark.asyncio
async def test_approvals_are_said_out_loud(client, fake_gateway, fake_outbound):
    r = await client.post("/v1/messages/draft", json={"recipient": "Amara", "channel": "email", "body": "Banners are ready."})
    draft_id = r.json()["result"]["draft"]["id"]
    fake_gateway.script = [reply(tool_calls=[tool_call("message_send", {"draft_id": draft_id, "reason": "user asked"})]),
                           reply("I've drafted the message to Amara.")]
    out = (await client.post("/v1/agent/voice", data={"text": "Send Amara the banner message"})).json()
    assert out["approvals"] and "approval" in out["reply"].lower()
    assert out["activity"][-1]["tool"] == "message_send" and out["activity"][-1]["status"] == "needs_approval"


@pytest.mark.asyncio
async def test_no_speech_key_gives_a_plain_message(client, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEYS", "")
    r = await client.post("/v1/agent/voice", files={"file": ("voice.m4a", b"audio", "audio/mp4")})
    assert r.status_code == 503 and r.json()["detail"]["code"] == "voice_unavailable"
    assert "Groq" in r.json()["detail"]["message"]
    assert "Groq key" in r.json()["detail"]["detail"]  # the real reason, not the last fallback's "no audio route"
    assert (await client.post("/v1/agent/voice", data={"text": "   "})).status_code == 422


@pytest.mark.asyncio
async def test_audio_is_never_sent_to_a_text_only_model():
    class GW:
        def resolve(self, alias):
            if alias in ("stt", "audio"):
                raise KeyError(alias)  # only text routes exist (fast/smart)

        async def chat(self, *a, **k):
            raise AssertionError("audio must not reach a text model")

    with pytest.raises(BackendUnavailableError):
        await GatewayAudioSTTBackend(GW()).transcribe(b"audio", filename="a.wav")


def test_spoken_cleanup():
    assert spoken("# Plan\n- **Buy** ink\n- See [the doc](https://x.y/z)\n```code```") == "Plan Buy ink See the doc"
    long = "Sentence one is here. " * 60
    s = spoken(long)
    assert len(s) < 700 and s.endswith("The rest is in the app.")
