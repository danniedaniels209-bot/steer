"""Agent tools for the voice engine."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from .backends import BackendUnavailableError, VoiceBackendError


def register_tools(registry: ToolRegistry, app: Any) -> None:
    @registry.tool(
        "voice_transcribe",
        "Transcribe an uploaded audio document (by document_id) using local faster-whisper or gateway audio model fallback.",
        {
            "type": "object",
            "properties": {
                "document_id": {"type": "string"},
                "language": {"type": "string", "description": "Optional BCP-47 / ISO language code, e.g. en"},
                "prompt": {"type": "string", "description": "Optional context hint for speech recognition"},
            },
            "required": ["document_id"],
        },
        permission=Permission.AUTO,
        engine="voice",
    )
    async def voice_transcribe(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        eng = ctx.app.engines["voice"]
        try:
            rec = await eng.transcribe_document(
                ctx.session,
                ctx.user_id,
                args["document_id"],
                language=args.get("language"),
                prompt=args.get("prompt"),
            )
            return {"transcript": rec.to_dict()}
        except (ValueError, BackendUnavailableError, VoiceBackendError) as exc:
            raise ToolInputError(str(exc)) from exc
