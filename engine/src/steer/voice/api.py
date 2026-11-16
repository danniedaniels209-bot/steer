"""FastAPI router for /v1/voice."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service
from .backends import BackendUnavailableError, VoiceBackendError

router = APIRouter(prefix="/v1/voice", tags=["voice"])

MAX_AUDIO_BYTES = 25 * 1024 * 1024
_UPLOAD_CHUNK_SIZE = 1024 * 1024


async def _read_bounded_upload(file: UploadFile, max_bytes: int | None = None) -> bytes:
    limit = MAX_AUDIO_BYTES if max_bytes is None else max_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(_UPLOAD_CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(
                status_code=413,
                detail=f"Audio upload exceeds maximum allowed size of {limit} bytes.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


class SpeakIn(BaseModel):
    text: str = Field(..., min_length=1)
    voice: str | None = None
    output_format: str = "wav"


@router.post("/transcribe")
async def transcribe_route(
    file: UploadFile | None = File(None),
    document_id: str | None = Form(None),
    language: str | None = Form(None),
    prompt: str | None = Form(None),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    eng = app.engines["voice"]
    try:
        if file is not None:
            data = await _read_bounded_upload(file)
            rec = await eng.transcribe_bytes(
                s,
                user,
                data,
                filename=file.filename or "audio.wav",
                language=language,
                prompt=prompt,
            )
            await s.commit()
            return {"transcript": rec.to_dict()}
        if document_id:
            rec = await eng.transcribe_document(
                s,
                user,
                document_id,
                language=language,
                prompt=prompt,
            )
            await s.commit()
            return {"transcript": rec.to_dict()}
        raise HTTPException(status_code=400, detail="Either multipart audio 'file' or 'document_id' is required")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except BackendUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except VoiceBackendError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


async def _natural_voice_on(app: AppContext, user: str) -> bool:
    from steer.llm.prefs import get_prefs

    try:
        async with app.db.session_factory() as s:
            p = await get_prefs(s, user)
    except Exception:  # noqa: BLE001 - settings unreadable: use the phone's own voice
        return False
    return bool(p and p.natural_voice)


@router.post("/speak")
async def speak_route(
    body: SpeakIn,
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> Response:
    """Natural voice on (Fish Audio): tried first. Off, or failed: the server's other voices if any are set up; otherwise
    503 {"code": "use_phone_voice"} and the phone reads the text with its own built-in voice."""
    eng = app.engines["voice"]
    natural_error: str | None = None
    if await _natural_voice_on(app, user):
        from .fish_tts import FishAudioTTSBackend

        try:
            res = await FishAudioTTSBackend(app, user).synthesize(body.text, voice=body.voice, output_format=body.output_format)
            return Response(content=res.audio_bytes, media_type=res.media_type, headers={"X-Voice-Backend": res.backend})
        except BackendUnavailableError as exc:  # (a VoiceBackendError subclass: must come first)
            natural_error = str(exc)
        except VoiceBackendError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        res = await eng.speak(
            body.text,
            voice=body.voice,
            output_format=body.output_format,
        )
    except BackendUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"code": "use_phone_voice", "message": natural_error or str(exc)}) from exc
    except VoiceBackendError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return Response(
        content=res.audio_bytes,
        media_type=res.media_type,
        headers={"X-Voice-Backend": res.backend},
    )


@router.get("/transcripts")
async def list_transcripts_route(
    limit: int = Query(20, ge=1, le=100),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = await service.list_transcripts(s, user, limit=limit)
    return {"transcripts": [r.to_dict() for r in rows], "count": len(rows)}
