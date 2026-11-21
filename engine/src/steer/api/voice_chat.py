"""Voice chat with STEER: speak (or send text the phone already transcribed), STEER uses its tools, and replies in a short
spoken form.

POST /v1/agent/voice   multipart form:
    file      audio recording (optional; up to 25 MB)        OR   text   what the phone's own speech recognizer heard
    history   JSON list of earlier turns [{"role": "user"|"assistant", "content": "..."}] (optional)
    speak     "true" to also get audio back from the server (otherwise the phone speaks reply with its built-in voice)
    language  e.g. "en" (optional, helps transcription)

Reply: {"heard", "reply" (short, plain, for speaking), "full_reply", "run_id", "status", "needs_input",
        "approvals" (ids waiting), "activity" (the "Called ..." tool-call trail, display-safe), "audio": {"base64",
        "media_type"} | null, "speak_on_device": bool}

Everything the agent can do from typed chat it can do here: same tools, same approvals, same stop rules. Consequential
actions still wait in Approvals; the spoken reply says so.
"""

from __future__ import annotations

import base64
import json
import re
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from steer.app_context import AppContext
from steer.llm.types import ERROR_MESSAGES

from .deps import current_user, get_app, get_session

router = APIRouter(prefix="/v1/agent", tags=["agent"])

MAX_AUDIO = 25 * 1024 * 1024
MAX_SPOKEN = 600


def spoken(text: str) -> str:
    """Make a reply sound right when read aloud: no markdown, links or code."""
    t = re.sub(r"```.*?```", " ", text or "", flags=re.S)
    t = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"https?://\S+", "the link in the app", t)
    t = re.sub(r"[*_`#>|]+", " ", t)
    t = re.sub(r"^\s*[-•]\s+", "", t, flags=re.M)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > MAX_SPOKEN:
        cut = t[:MAX_SPOKEN]
        t = cut[: max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "), 200) + 1].strip() + " The rest is in the app."
    return t


def _history(raw: str | None) -> list[dict[str, Any]] | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except ValueError as exc:
        raise HTTPException(422, "history must be a JSON list of {role, content}") from exc
    if not isinstance(data, list):
        raise HTTPException(422, "history must be a JSON list of {role, content}")
    out = [{"role": m["role"], "content": str(m.get("content", ""))[:4000]} for m in data[-20:]
           if isinstance(m, dict) and m.get("role") in ("user", "assistant")]
    return out or None


@router.post("/voice")
async def voice_chat(file: UploadFile | None = File(None), text: str | None = Form(None), history: str | None = Form(None),
                     speak: bool = Form(False), language: str | None = Form(None),
                     app: AppContext = Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    heard = (text or "").strip()
    if file is not None:
        data = await file.read(MAX_AUDIO + 1)
        if len(data) > MAX_AUDIO:
            raise HTTPException(413, "That recording is too long. Keep voice messages under 25 MB.")
        voice = app.engines.get("voice")
        if voice is None:
            raise HTTPException(503, {"code": "voice_unavailable", "message": "Voice isn't available on this server."})
        from steer.voice.backends import BackendUnavailableError, VoiceBackendError

        try:
            rec = await voice.transcribe_bytes(s, user, data, filename=file.filename or "voice.m4a", language=language)
            await s.commit()
        except BackendUnavailableError as exc:
            raise HTTPException(503, {"code": "voice_unavailable",
                                      "message": "I can't understand recordings yet. Add a free Groq key in My AI keys, or use your phone's speech typing.",
                                      "detail": str(exc)[:200]}) from exc
        except VoiceBackendError as exc:
            raise HTTPException(422, {"code": "voice_unclear", "message": str(exc)[:300]}) from exc
        heard = (rec.text or "").strip()
    if not heard:
        raise HTTPException(422, {"code": "voice_unclear", "message": "I didn't catch that. Please try again."})
    if len(heard) > 4000:
        heard = heard[:4000]

    result = await app.runtime.run(user, heard, mode="interactive", history=_history(history), trigger="voice", voice=True)
    if result.error_code and result.error_code != "cancelled":
        full = ERROR_MESSAGES.get(result.error_code, ERROR_MESSAGES["unknown"])
    else:
        full = (result.output or "").strip() or "Done."
    reply = spoken(full)
    if result.approvals and "approv" not in reply.lower():
        reply += " It's waiting for your approval in the app."

    audio = None
    if speak and app.engines.get("voice") is not None:
        from steer.voice.backends import VoiceBackendError

        try:
            synth = await app.engines["voice"].speak(reply)
            audio = {"base64": base64.b64encode(synth.audio_bytes).decode(), "media_type": synth.media_type}
        except VoiceBackendError:
            audio = None  # no server voice: the phone reads the reply with its own built-in voice
    return {"heard": heard, "reply": reply, "full_reply": full, "run_id": result.run_id, "status": result.status,
            "needs_input": result.needs_input, "approvals": list(result.approvals or []),
            "images": list(result.images or []), "activity": [dict(e) for e in (result.activity or [])][-50:],
            "audio": audio,
            "speak_on_device": audio is None}
