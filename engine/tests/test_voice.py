"""Tests for Engine 11: steer.voice."""

from __future__ import annotations

import base64
import io
import struct
import types
import wave

from steer.documents.service import ingest_document
from steer.voice.backends import (
    BackendUnavailableError,
    FasterWhisperSTTBackend,
    GatewayAudioSTTBackend,
    GatewayTTSBackend,
    PiperTTSBackend,
)
from tests.conftest import USER, reply, tool_call


def _make_tiny_wav(duration_frames: int = 800, sample_rate: int = 8000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * duration_frames)
    return buf.getvalue()


async def test_local_faster_whisper_and_piper_backends(app):
    # Fake faster-whisper WhisperModel interface
    class _FakeSeg:
        def __init__(self, start, end, text):
            self.start = start
            self.end = end
            self.text = text

    class _WorkingModel:
        def transcribe(self, path: str, **kwargs):
            info = types.SimpleNamespace(language=kwargs.get("language") or "en", duration=1.5)
            return [_FakeSeg(0.0, 1.5, "Hello from local whisper")], info

    stt = FasterWhisperSTTBackend(model_factory=lambda *a: _WorkingModel())
    res = await stt.transcribe(_make_tiny_wav(), filename="note.wav", language="en")
    assert res.backend == "faster-whisper"
    assert res.text == "Hello from local whisper"
    assert res.duration_seconds == 1.5

    # Fake PiperVoice Python interface
    class _FakePiperVoice:
        def synthesize(self, text: str, wav_file: wave.Wave_write):
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(16000)
            wav_file.writeframes(struct.pack("<10h", *([100] * 10)))

    tts = PiperTTSBackend(voice_factory=lambda voice: _FakePiperVoice())
    audio = await tts.synthesize("Good morning", voice="en_US-lessac")
    assert audio.backend == "piper"
    assert audio.media_type == "audio/wav"
    assert audio.audio_bytes[:4] == b"RIFF"


async def test_gateway_stt_fallback_multipart_speak_and_tool(app, client, fake_gateway, tmp_path, monkeypatch):
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path))

    # Local faster-whisper missing -> automatically falls back to GatewayAudioSTTBackend
    class _MissingWhisper:
        name = "faster-whisper"

        async def transcribe(self, *args, **kwargs):
            raise BackendUnavailableError("faster-whisper not installed")

    # An audio-capable route must be named on purpose ("stt"); the fallback never guesses a text model (Claude, voice review).
    app.engines["voice"].set_stt_backends([_MissingWhisper(), GatewayAudioSTTBackend(app.gateway, model="stt")])

    wav_bytes = _make_tiny_wav()

    # 1) Multipart POST /v1/voice/transcribe falls back to gateway audio model
    fake_gateway.script = [reply("Buy milk and submit expenses.")]
    resp = await client.post(
        "/v1/voice/transcribe",
        files={"file": ("memo.wav", wav_bytes, "audio/wav")},
        data={"language": "en", "prompt": "shopping list"},
    )
    assert resp.status_code == 200
    body = resp.json()["transcript"]
    assert body["text"] == "Buy milk and submit expenses."
    assert body["backend"].startswith("gateway-audio:")

    # Verify multimodal input_audio block reached gateway
    last_call = fake_gateway.calls[-1]
    content = last_call["messages"][0]["content"]
    assert any(part.get("type") == "input_audio" for part in content)

    # 2) Agent tool `voice_transcribe` on an uploaded document
    async with app.db.session_factory() as s:
        doc = await ingest_document(
            s,
            USER,
            "voice_note.wav",
            wav_bytes,
            mime_type="audio/wav",
        )
        await s.commit()

    fake_gateway.script = [
        reply(tool_calls=[tool_call("voice_transcribe", {"document_id": doc.id, "language": "en"}, "vt1")]),
        reply("Gateway transcribed voice note text"),
        reply("Your voice note says: Gateway transcribed voice note text."),
    ]
    # Note: runtime pops once for planner tool call -> tool runs -> tool calls gateway fallback -> planner final reply
    # Reorder script precisely:
    # Step 1 planner calls gateway -> reply(tool_call)
    # Step 2 tool calls gateway fallback -> reply(transcript)
    # Step 3 planner calls gateway -> reply(final output)
    run_res = await app.runtime.run(USER, f"Transcribe document {doc.id}", mode="interactive")
    assert run_res.status == "completed"
    assert run_res.tool_calls and "transcript" in str(run_res.tool_calls)
    assert "voice note" in run_res.output.lower()

    r_list = await client.get("/v1/voice/transcripts")
    assert r_list.status_code == 200
    assert r_list.json()["count"] == 2

    # 3) POST /v1/voice/speak with Piper factory or TTS backend
    class _FakePiperVoice:
        def synthesize(self, text: str, wav_file: wave.Wave_write):
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(16000)
            wav_file.writeframes(b"\x01\x02" * 20)

    app.engines["voice"].set_tts_backends([PiperTTSBackend(voice_factory=lambda v: _FakePiperVoice())])
    r_speak = await client.post("/v1/voice/speak", json={"text": "Reminder in five minutes"})
    assert r_speak.status_code == 200
    assert r_speak.headers["content-type"] == "audio/wav"
    assert r_speak.headers["x-voice-backend"] == "piper"
    assert r_speak.content[:4] == b"RIFF"

    # Gateway TTS fallback parses base64 audio payload cleanly
    raw_wav_b64 = base64.b64encode(wav_bytes).decode("ascii")
    res_gw_tts = await GatewayTTSBackend(
        _FakeRawAudioGateway(raw_wav_b64), model="audio"
    ).synthesize("Hello")
    assert res_gw_tts.audio_bytes[:4] == b"RIFF"


class _FakeRawAudioGateway:
    def __init__(self, b64_wav: str) -> None:
        self.b64_wav = b64_wav

    def resolve(self, alias: str):
        return [alias]

    async def chat(self, *args, **kwargs):
        return types.SimpleNamespace(
            content="",
            model="fake-audio",
            provider="openrouter",
            raw={"choices": [{"message": {"audio": {"data": self.b64_wav}}}]},
        )


async def test_voice_g4_upload_limit_and_r2_storage_document_read(app, client, monkeypatch):
    import steer.voice.api as voice_api
    from steer import storage
    from steer.documents.service import ingest_document
    from tests.test_storage import FakeS3

    monkeypatch.setattr(voice_api, "MAX_AUDIO_BYTES", 16)
    oversize = await client.post(
        "/v1/voice/transcribe",
        files={"file": ("big.wav", b"A" * 32, "audio/wav")},
    )
    assert oversize.status_code == 413

    # Document read must work seamlessly from R2 object storage ("store://...") without local disk file
    fake_s3 = FakeS3()
    prev_backend = storage.backend()
    storage.set_backend(storage.R2Backend("acct", "ak", "sk", "steer-files", client=fake_s3))
    try:
        wav_bytes = _make_tiny_wav()

        class _Seg:
            start = 0.0
            end = 1.0
            text = "R2 voice note"

        class _R2Model:
            def transcribe(self, path: str, **kwargs):
                return [_Seg()], types.SimpleNamespace(language="en", duration=1.0)

        app.engines["voice"].set_stt_backends([FasterWhisperSTTBackend(model_factory=lambda *a: _R2Model())])
        async with app.db.session_factory() as s:
            doc = await ingest_document(s, USER, "r2_note.wav", wav_bytes, mime_type="audio/wav")
            await s.commit()
        assert doc.storage_path.startswith("store://documents/")
        assert len(fake_s3.objects) == 1

        res = await client.post("/v1/voice/transcribe", data={"document_id": doc.id})
        assert res.status_code == 200
        assert res.json()["transcript"]["text"] == "R2 voice note"
    finally:
        storage.set_backend(prev_backend)
