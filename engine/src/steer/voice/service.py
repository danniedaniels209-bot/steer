"""Voice service: transcribe uploaded audio/documents and synthesize speech with fallback."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.documents.service import get_document

from .backends import (
    BackendUnavailableError,
    FasterWhisperSTTBackend,
    GatewayAudioSTTBackend,
    GatewayTTSBackend,
    PiperTTSBackend,
    STTBackend,
    SynthesisResult,
    TTSBackend,
    VoiceBackendError,
)
from .models import VoiceTranscript


async def transcribe_audio(
    session: AsyncSession,
    user_id: str,
    audio_bytes: bytes,
    *,
    filename: str = "audio.wav",
    language: str | None = None,
    prompt: str | None = None,
    document_id: str | None = None,
    stt_backends: list[STTBackend] | None = None,
    gateway: Any = None,
) -> VoiceTranscript:
    backends: list[STTBackend] = (
        list(stt_backends)
        if stt_backends is not None
        else [
            FasterWhisperSTTBackend(),
            GatewayAudioSTTBackend(gateway),
        ]
    )

    first_error: Exception | None = None  # the main backend's reason (e.g. "no Groq key") is the useful one, not the last fallback's
    result = None
    for backend in backends:
        try:
            result = await backend.transcribe(
                audio_bytes,
                filename=filename,
                language=language,
                prompt=prompt,
            )
            break
        except BackendUnavailableError as exc:
            first_error = first_error or exc
            continue

    if result is None:
        raise BackendUnavailableError(str(first_error or "No STT backend available"))

    record = VoiceTranscript(
        user_id=user_id,
        document_id=document_id,
        filename=filename,
        backend=result.backend,
        language=result.language,
        duration_seconds=result.duration_seconds,
        size_bytes=len(audio_bytes),
        text=result.text,
        metadata_json=json.dumps({"segments": result.segments, **result.metadata}),
    )
    session.add(record)
    await session.flush()
    return record


async def transcribe_document(
    session: AsyncSession,
    user_id: str,
    document_id: str,
    *,
    language: str | None = None,
    prompt: str | None = None,
    stt_backends: list[STTBackend] | None = None,
    gateway: Any = None,
) -> VoiceTranscript:
    doc = await get_document(session, user_id, document_id)
    if doc is None:
        raise ValueError("Document not found")
    from steer import storage

    audio_bytes = await storage.read(doc.storage_path)
    if audio_bytes is None:
        raise ValueError("Stored document file is missing in storage")
    return await transcribe_audio(
        session,
        user_id,
        audio_bytes,
        filename=doc.filename,
        language=language,
        prompt=prompt,
        document_id=doc.id,
        stt_backends=stt_backends,
        gateway=gateway,
    )


async def synthesize_speech(
    text: str,
    *,
    voice: str | None = None,
    output_format: str = "wav",
    tts_backends: list[TTSBackend] | None = None,
    gateway: Any = None,
) -> SynthesisResult:
    backends: list[TTSBackend] = (
        list(tts_backends)
        if tts_backends is not None
        else [
            PiperTTSBackend(),
            GatewayTTSBackend(gateway),
        ]
    )

    last_error: Exception | None = None
    for backend in backends:
        try:
            return await backend.synthesize(text, voice=voice, output_format=output_format)
        except BackendUnavailableError as exc:
            last_error = exc
            continue
        except VoiceBackendError:
            raise

    raise BackendUnavailableError(str(last_error or "No TTS backend available"))


async def list_transcripts(
    session: AsyncSession,
    user_id: str,
    *,
    limit: int = 20,
) -> list[VoiceTranscript]:
    qy = (
        select(VoiceTranscript)
        .where(VoiceTranscript.user_id == user_id)
        .order_by(VoiceTranscript.created_at.desc())
        .limit(limit)
    )
    return list((await session.scalars(qy)).all())
