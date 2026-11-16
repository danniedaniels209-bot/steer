"""Speech-to-text with hosted Whisper (free Groq tier, or OpenAI), using the person's own key first.

Endpoint (OpenAI-compatible): POST <base>/audio/transcriptions, multipart: file, model, response_format, language?, prompt?
  groq:   https://api.groq.com/openai/v1   model whisper-large-v3-turbo   (free plan: 25 MB per file)
  openai: https://api.openai.com/v1        model whisper-1
Keys: the signed-in user's own groq/openai keys (My AI keys, in their chosen order), then the server's GROQ_API_KEYS,
unless the user turned on "use only my keys".
"""

from __future__ import annotations

import os
from typing import Any

import httpx

from steer.llm.context import current_user_id

from .backends import BackendUnavailableError, TranscriptionResult, VoiceBackendError

PROVIDERS = {
    "groq": {"base": "https://api.groq.com/openai/v1", "model": os.environ.get("STEER_GROQ_STT_MODEL", "whisper-large-v3-turbo")},
    "openai": {"base": "https://api.openai.com/v1", "model": os.environ.get("STEER_OPENAI_STT_MODEL", "whisper-1")},
}
MAX_BYTES = 25 * 1024 * 1024
MIME = {"wav": "audio/wav", "mp3": "audio/mpeg", "m4a": "audio/mp4", "ogg": "audio/ogg", "flac": "audio/flac",
        "webm": "audio/webm", "opus": "audio/ogg", "mp4": "audio/mp4"}


class WhisperAPISTTBackend:
    name = "whisper-api"

    def __init__(self, gateway: Any = None, client: httpx.AsyncClient | None = None) -> None:
        self.gateway = gateway
        self.client = client

    async def _keys(self) -> list[tuple[str, str]]:
        uid = current_user_id()
        own: list[tuple[str, str]] = []
        own_only = False
        gw = self.gateway
        if uid and gw is not None:
            try:
                uks = await gw.user_keys.get(uid)
                own = [(k.provider, k.secret) for k in sorted(uks, key=lambda k: getattr(k, "priority", 100))
                       if k.provider in PROVIDERS and getattr(k, "enabled", True)]
            except AttributeError:
                own = []
            try:
                prefs = await gw.prefs.get(uid)
                own_only = bool(prefs and prefs.own_keys_only)
            except AttributeError:
                own_only = False
            except Exception:  # noqa: BLE001 - settings unreadable: fail closed to own keys
                own_only = True
        from steer.llm.keys_policy import may_use_shared

        if not may_use_shared(uid):
            own_only = True  # the server's Groq keys belong to the owner; others add their own free Groq key
        shared = [] if own_only else [("groq", k.strip()) for k in os.environ.get("GROQ_API_KEYS", "").split(",") if k.strip()]
        return own + shared

    async def transcribe(self, audio_bytes: bytes, *, filename: str = "audio.wav", language: str | None = None,
                         prompt: str | None = None) -> TranscriptionResult:
        if not audio_bytes:
            raise VoiceBackendError("The recording is empty.")
        if len(audio_bytes) > MAX_BYTES:
            raise VoiceBackendError("That recording is longer than 25 MB. Record a shorter clip or split it.")
        keys = await self._keys()
        if not keys:
            raise BackendUnavailableError("No speech-to-text key: add your own free Groq key in My AI keys.")
        ext = (filename.rsplit(".", 1)[-1] if "." in filename else "wav").lower()
        mime = MIME.get(ext, "application/octet-stream")
        own_client = self.client is None
        client = self.client or httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0))
        last = "speech-to-text failed"
        try:
            for provider, secret in keys:
                spec = PROVIDERS[provider]
                data = {"model": spec["model"], "response_format": "verbose_json" if provider == "groq" else "json"}
                if language:
                    data["language"] = language[:8]
                if prompt:
                    data["prompt"] = prompt[:500]
                try:
                    r = await client.post(f"{spec['base']}/audio/transcriptions", headers={"Authorization": f"Bearer {secret}"},
                                          data=data, files={"file": (f"audio.{ext}", audio_bytes, mime)})
                except httpx.HTTPError:
                    last = "couldn't reach the speech service"
                    continue
                if r.status_code == 200:
                    try:
                        body = r.json()
                    except ValueError:
                        last = "the speech service sent an unreadable reply"
                        continue
                    text = str(body.get("text") or "").strip()
                    if not text:
                        raise VoiceBackendError("I couldn't hear any speech in that recording.")
                    segs = [{"start": s.get("start"), "end": s.get("end"), "text": s.get("text")}
                            for s in (body.get("segments") or [])[:500] if isinstance(s, dict)]
                    return TranscriptionResult(text=text, backend=f"{self.name}:{provider}", language=body.get("language"),
                                               duration_seconds=body.get("duration"), segments=segs,
                                               metadata={"model": spec["model"]})
                if r.status_code == 413:
                    raise VoiceBackendError("That recording is too large for the speech service.")
                last = {401: "speech key rejected", 403: "speech key rejected", 429: "speech service busy or free limit reached"}.get(
                    r.status_code, f"speech service error {r.status_code}")
        finally:
            if own_client:
                await client.aclose()
        raise BackendUnavailableError(last)
