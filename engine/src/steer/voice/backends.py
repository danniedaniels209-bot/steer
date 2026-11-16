"""STT and TTS backend interfaces, local faster-whisper/Piper backends, and gateway fallback."""

from __future__ import annotations

import asyncio
import base64
import io
import os
import shutil
import tempfile
import wave
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Protocol

from steer.llm.types import Priority


class VoiceBackendError(RuntimeError):
    """Base error for speech-to-text and text-to-speech backends."""


class BackendUnavailableError(VoiceBackendError):
    """Raised when a configured STT or TTS backend cannot be used in this environment."""


@dataclass
class TranscriptionResult:
    text: str
    backend: str
    language: str | None = None
    duration_seconds: float | None = None
    segments: list[dict[str, Any]] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class SynthesisResult:
    audio_bytes: bytes
    media_type: str = "audio/wav"
    backend: str = "unknown"
    voice: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class STTBackend(Protocol):
    name: str

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "audio.wav",
        language: str | None = None,
        prompt: str | None = None,
    ) -> TranscriptionResult: ...


class TTSBackend(Protocol):
    name: str

    async def synthesize(
        self,
        text: str,
        *,
        voice: str | None = None,
        output_format: str = "wav",
    ) -> SynthesisResult: ...


def _audio_format_from_filename(filename: str) -> str:
    ext = Path(filename or "audio.wav").suffix.lstrip(".").lower()
    if ext in {"wav", "mp3", "m4a", "ogg", "flac", "webm", "opus"}:
        return ext
    return "wav"


class FasterWhisperSTTBackend:
    """Local STT backend wrapping optional `faster-whisper`."""

    name = "faster-whisper"

    def __init__(
        self,
        *,
        model_size: str = "base",
        device: str = "cpu",
        compute_type: str = "int8",
        model_factory: Callable[[str, str, str], Any] | None = None,
    ) -> None:
        self.model_size = model_size
        self.device = device
        self.compute_type = compute_type
        self._model_factory = model_factory
        self._model: Any = None

    def _get_model(self) -> Any:
        if self._model is not None:
            return self._model
        if self._model_factory is not None:
            self._model = self._model_factory(self.model_size, self.device, self.compute_type)
            return self._model
        try:
            from faster_whisper import WhisperModel  # type: ignore[import-not-found]
        except ImportError as exc:
            raise BackendUnavailableError("faster-whisper is not installed") from exc
        self._model = WhisperModel(self.model_size, device=self.device, compute_type=self.compute_type)
        return self._model

    def _transcribe_sync(
        self,
        audio_bytes: bytes,
        *,
        filename: str,
        language: str | None,
        prompt: str | None,
    ) -> TranscriptionResult:
        model = self._get_model()
        suffix = Path(filename or "audio.wav").suffix or ".wav"
        fd, tmp_path = tempfile.mkstemp(prefix="steer_stt_", suffix=suffix)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(audio_bytes)
            kwargs: dict[str, Any] = {}
            if language:
                kwargs["language"] = language
            if prompt:
                kwargs["initial_prompt"] = prompt
            segments_iter, info = model.transcribe(tmp_path, **kwargs)
            segments = []
            parts = []
            for seg in segments_iter:
                seg_text = str(getattr(seg, "text", "") or "").strip()
                if seg_text:
                    parts.append(seg_text)
                segments.append(
                    {
                        "start": float(getattr(seg, "start", 0.0)),
                        "end": float(getattr(seg, "end", 0.0)),
                        "text": seg_text,
                    }
                )
            return TranscriptionResult(
                text=" ".join(parts).strip(),
                backend=self.name,
                language=getattr(info, "language", language),
                duration_seconds=getattr(info, "duration", None),
                segments=segments,
                metadata={"model_size": self.model_size},
            )
        finally:
            try:
                Path(tmp_path).unlink(missing_ok=True)
            except OSError:
                pass

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "audio.wav",
        language: str | None = None,
        prompt: str | None = None,
    ) -> TranscriptionResult:
        if not audio_bytes:
            raise VoiceBackendError("Audio payload is empty")
        return await asyncio.to_thread(
            self._transcribe_sync,
            audio_bytes,
            filename=filename,
            language=language,
            prompt=prompt,
        )


class PiperTTSBackend:
    """Local TTS backend wrapping optional `piper-tts` Python API or CLI binary."""

    name = "piper"

    def __init__(
        self,
        *,
        model_path: str | None = None,
        piper_bin: str | None = None,
        voice_factory: Callable[[str | None], Any] | None = None,
    ) -> None:
        self.model_path = model_path or os.environ.get("PIPER_MODEL_PATH", "")
        self.piper_bin = piper_bin or shutil.which("piper")
        self._voice_factory = voice_factory
        self._voice_cache: dict[str, Any] = {}

    def _get_python_voice(self, voice: str | None) -> Any | None:
        key = voice or self.model_path or "default"
        if key in self._voice_cache:
            return self._voice_cache[key]
        if self._voice_factory is not None:
            v = self._voice_factory(voice or self.model_path or None)
            self._voice_cache[key] = v
            return v
        model = voice or self.model_path
        if not model or not Path(model).exists():
            return None
        try:
            from piper import PiperVoice  # type: ignore[import-not-found]
        except ImportError:
            return None
        v = PiperVoice.load(model)
        self._voice_cache[key] = v
        return v

    def _synthesize_python_sync(self, voice_obj: Any, text: str, voice_name: str | None) -> SynthesisResult:
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wav_file:
            voice_obj.synthesize(text, wav_file)
        return SynthesisResult(
            audio_bytes=buf.getvalue(),
            media_type="audio/wav",
            backend=self.name,
            voice=voice_name or (self.model_path or "default"),
        )

    async def synthesize(
        self,
        text: str,
        *,
        voice: str | None = None,
        output_format: str = "wav",
    ) -> SynthesisResult:
        if not text.strip():
            raise VoiceBackendError("Text to synthesize cannot be empty")

        py_voice = self._get_python_voice(voice)
        if py_voice is not None:
            return await asyncio.to_thread(self._synthesize_python_sync, py_voice, text, voice)

        model = voice or self.model_path
        if self.piper_bin and model and Path(model).exists():
            fd, out_path = tempfile.mkstemp(prefix="steer_piper_", suffix=".wav")
            os.close(fd)
            try:
                proc = await asyncio.create_subprocess_exec(
                    self.piper_bin,
                    "--model",
                    model,
                    "--output_file",
                    out_path,
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                _, stderr = await proc.communicate(text.encode("utf-8"))
                if proc.returncode != 0:
                    raise VoiceBackendError(f"Piper failed: {stderr.decode('utf-8', errors='replace')[:200]}")
                return SynthesisResult(
                    audio_bytes=Path(out_path).read_bytes(),
                    media_type="audio/wav",
                    backend=self.name,
                    voice=model,
                )
            finally:
                Path(out_path).unlink(missing_ok=True)

        raise BackendUnavailableError("Piper local TTS is not installed or no voice model is configured")


class GatewayAudioSTTBackend:
    """STT fallback using OpenRouter/NIM multimodal audio models via app.gateway."""

    name = "gateway-audio"

    def __init__(self, gateway: Any, *, model: str | None = None) -> None:
        self.gateway = gateway
        self.model = model

    def _pick_model(self) -> str:
        if self.model:
            return self.model
        # Only routes configured on purpose for audio. Never "fast"/"smart": text models can't hear and may invent a transcript.
        for candidate in ("stt", "audio"):
            try:
                if hasattr(self.gateway, "resolve"):
                    self.gateway.resolve(candidate)
                    return candidate
            except Exception:
                continue
        raise BackendUnavailableError("No audio-capable model route configured")

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "audio.wav",
        language: str | None = None,
        prompt: str | None = None,
    ) -> TranscriptionResult:
        if self.gateway is None:
            raise BackendUnavailableError("LLM gateway is not available for audio fallback")
        if not audio_bytes:
            raise VoiceBackendError("Audio payload is empty")

        fmt = _audio_format_from_filename(filename)
        b64 = base64.b64encode(audio_bytes).decode("ascii")
        instruction = "Transcribe the speech in this audio accurately. Return only the transcript text."
        if language:
            instruction += f" Expected language: {language}."
        if prompt:
            instruction += f" Context hint: {prompt}"

        model_alias = self._pick_model()  # raises BackendUnavailableError when there is no audio route
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": instruction},
                    {"type": "input_audio", "input_audio": {"data": b64, "format": fmt}},
                ],
            }
        ]
        try:
            res = await self.gateway.chat(
                messages,
                model=model_alias,
                priority=Priority.INTERACTIVE,
            )
        except Exception as exc:
            raise BackendUnavailableError(f"Gateway audio fallback failed: {exc}") from exc

        text = (res.content or "").strip()
        if not text:
            raise VoiceBackendError("Gateway audio fallback returned empty transcript")
        return TranscriptionResult(
            text=text,
            backend=f"{self.name}:{getattr(res, 'provider', 'gateway')}",
            language=language,
            metadata={"model": getattr(res, "model", model_alias)},
        )


class GatewayTTSBackend:
    """Optional TTS fallback via app.gateway when an audio-output model is configured."""

    name = "gateway-tts"

    def __init__(self, gateway: Any, *, model: str | None = None) -> None:
        self.gateway = gateway
        self.model = model

    async def synthesize(
        self,
        text: str,
        *,
        voice: str | None = None,
        output_format: str = "wav",
    ) -> SynthesisResult:
        if self.gateway is None:
            raise BackendUnavailableError("LLM gateway is not available")
        chosen = self.model
        if chosen is None and hasattr(self.gateway, "resolve"):
            for candidate in ("tts", "audio"):
                try:
                    self.gateway.resolve(candidate)
                    chosen = candidate
                    break
                except Exception:
                    continue
        if chosen is None:
            raise BackendUnavailableError("No gateway TTS/audio route configured")

        try:
            res = await self.gateway.chat(
                [{"role": "user", "content": text}],
                model=chosen,
                priority=Priority.INTERACTIVE,
                modalities=["audio"],
                audio={"voice": voice or "alloy", "format": output_format},
            )
        except Exception as exc:
            raise BackendUnavailableError(f"Gateway TTS failed: {exc}") from exc

        raw = getattr(res, "raw", {}) or {}
        choices = raw.get("choices") or []
        audio_obj = ((choices[0].get("message") or {}).get("audio") or {}) if choices else {}
        audio_b64 = audio_obj.get("data")
        if not audio_b64:
            raise BackendUnavailableError("Gateway response did not include audio payload")
        audio_bytes = base64.b64decode(audio_b64)
        media = "audio/mpeg" if output_format == "mp3" else "audio/wav"
        return SynthesisResult(
            audio_bytes=audio_bytes,
            media_type=media,
            backend=self.name,
            voice=voice or "alloy",
            metadata={"model": getattr(res, "model", chosen)},
        )
