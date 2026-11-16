"""Natural voice: text-to-speech with Fish Audio S2.1 Pro on OpenRouter. Each person turns it on or off ("natural_voice" in
/v1/ai/preferences, off by default). When it is off, or fails, the phone reads replies with its own built-in voice.

Endpoint: POST https://openrouter.ai/api/v1/audio/speech  {"model", "input", "response_format": "mp3"} -> MP3 bytes
(the service does not offer WAV, so MP3 is always returned; the reply's content type says so)
Keys: the person's own OpenRouter keys first, then the server's keys only where the owner-only key rule allows.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

from .backends import BackendUnavailableError, SynthesisResult, VoiceBackendError

URL = os.environ.get("STEER_FISH_TTS_URL", "https://openrouter.ai/api/v1/audio/speech")
MODEL = os.environ.get("STEER_FISH_TTS_MODEL", "fish-audio/s2.1-pro-free:free")
MAX_CHARS = 4000


class FishAudioTTSBackend:
    name = "fish-audio"

    def __init__(self, app: Any, user_id: str, client: httpx.AsyncClient | None = None) -> None:
        self.app = app
        self.user_id = user_id
        self.client = client

    async def synthesize(self, text: str, *, voice: str | None = None, output_format: str = "mp3") -> SynthesisResult:
        text = (text or "").strip()
        if not text:
            raise VoiceBackendError("There is nothing to read aloud.")
        if len(text) > MAX_CHARS:
            raise VoiceBackendError(f"That text is too long to read aloud in one go (limit {MAX_CHARS} characters).")
        from steer.imagegen.service import provider_keys

        keys = await provider_keys(self.app, self.user_id, "openrouter")
        if not keys:
            raise BackendUnavailableError("Natural voice needs an OpenRouter key: add your own in My AI keys.")
        fmt = "mp3"  # the only format the service offers (tested live 2026-11-16)
        own_client = self.client is None
        client = self.client or httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=10.0))
        last = "natural voice is unavailable right now"
        try:
            for key in keys:
                try:
                    r = await client.post(URL, json={"model": MODEL, "input": text, "response_format": fmt},
                                          headers={"Authorization": f"Bearer {key}"})
                except httpx.HTTPError:
                    last = "couldn't reach the natural voice service"
                    continue
                ctype = r.headers.get("content-type", "")
                if r.status_code == 200 and ctype.startswith("audio/") and r.content:
                    return SynthesisResult(audio_bytes=r.content, media_type=ctype.split(";")[0] or "audio/mpeg",
                                           backend=self.name, voice=voice or "default", metadata={"model": MODEL})
                last = {401: "the OpenRouter key was rejected", 403: "the OpenRouter key was rejected",
                        402: "OpenRouter credits are used up", 404: "the natural voice model is no longer offered",
                        429: "too many voice requests right now"}.get(r.status_code, "the natural voice service had a problem")
        finally:
            if own_client:
                await client.aclose()
        raise BackendUnavailableError(f"Natural voice failed ({last}); the phone's own voice will be used.")
