"""VoiceEngine: configurable STT/TTS backend chain with gateway audio fallback."""

from __future__ import annotations

from typing import Any

from . import service
from .backends import (
    FasterWhisperSTTBackend,
    GatewayAudioSTTBackend,
    GatewayTTSBackend,
    PiperTTSBackend,
    STTBackend,
    SynthesisResult,
    TTSBackend,
)
from .models import VoiceTranscript


class VoiceEngine:
    def __init__(self, app: Any) -> None:
        self.app = app
        from .whisper_api import WhisperAPISTTBackend

        self.stt_backends: list[STTBackend] = [
            WhisperAPISTTBackend(getattr(app, "gateway", None)),  # free Groq Whisper (or OpenAI) with the user's own key first
            FasterWhisperSTTBackend(),  # only if installed locally
            GatewayAudioSTTBackend(getattr(app, "gateway", None)),  # only if an "stt"/"audio" route is configured
        ]
        self.tts_backends: list[TTSBackend] = [
            PiperTTSBackend(),
            GatewayTTSBackend(getattr(app, "gateway", None)),
        ]

    def set_stt_backends(self, backends: list[STTBackend]) -> None:
        self.stt_backends = list(backends)

    def set_tts_backends(self, backends: list[TTSBackend]) -> None:
        self.tts_backends = list(backends)

    async def transcribe_bytes(
        self,
        session: Any,
        user_id: str,
        audio_bytes: bytes,
        *,
        filename: str = "audio.wav",
        language: str | None = None,
        prompt: str | None = None,
        document_id: str | None = None,
    ) -> VoiceTranscript:
        return await service.transcribe_audio(
            session,
            user_id,
            audio_bytes,
            filename=filename,
            language=language,
            prompt=prompt,
            document_id=document_id,
            stt_backends=self.stt_backends,
            gateway=getattr(self.app, "gateway", None),
        )

    async def transcribe_document(
        self,
        session: Any,
        user_id: str,
        document_id: str,
        *,
        language: str | None = None,
        prompt: str | None = None,
    ) -> VoiceTranscript:
        return await service.transcribe_document(
            session,
            user_id,
            document_id,
            language=language,
            prompt=prompt,
            stt_backends=self.stt_backends,
            gateway=getattr(self.app, "gateway", None),
        )

    async def speak(
        self,
        text: str,
        *,
        voice: str | None = None,
        output_format: str = "wav",
    ) -> SynthesisResult:
        return await service.synthesize_speech(
            text,
            voice=voice,
            output_format=output_format,
            tts_backends=self.tts_backends,
            gateway=getattr(self.app, "gateway", None),
        )


def build(app: Any) -> VoiceEngine:
    return VoiceEngine(app)
