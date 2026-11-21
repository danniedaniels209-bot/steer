"""YouTube transcript extraction layer for STEER education and study tools.

Captions/transcript only: never downloads video or audio files.
Uses strict allow-list domain checking and youtube-transcript-api with graceful fallbacks.
Non-blocking async execution via asyncio.to_thread with timeout protection.
"""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any
from urllib.parse import parse_qs, urlparse

logger = logging.getLogger(__name__)

ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
}
MAX_TRANSCRIPT_CHARS = 100_000
DEFAULT_TIMEOUT_SECONDS = 20.0


def validate_youtube_url(url: str) -> tuple[str, str]:
    """Validate that URL uses http/https, matches the YouTube host allow-list, and contains no userinfo.

    Returns (clean_url, host).
    """
    if not url or not isinstance(url, str):
        raise ValueError("URL must be a non-empty string.")

    url = url.strip()
    parsed = urlparse(url)

    if parsed.scheme.lower() not in ("http", "https"):
        raise ValueError(f"Invalid URL scheme '{parsed.scheme}': only http and https are allowed.")

    if not parsed.netloc:
        raise ValueError(f"Invalid URL '{url}': missing host.")

    if "@" in parsed.netloc:
        raise ValueError("Userinfo/credentials are not permitted in YouTube URLs.")

    host = parsed.netloc.lower().split(":")[0]  # strip port if present

    if host not in ALLOWED_YOUTUBE_HOSTS:
        raise ValueError(
            f"Host '{host}' is not a permitted YouTube domain. "
            "Only official YouTube domains (youtube.com, www.youtube.com, m.youtube.com, music.youtube.com, youtu.be) are supported."
        )

    return url, host


def extract_video_id(url: str) -> str:
    """Validate URL and extract standard 11-char YouTube video ID."""
    clean_url, host = validate_youtube_url(url)
    parsed = urlparse(clean_url)

    video_id: str | None = None

    if host == "youtu.be":
        path = parsed.path.strip("/")
        if len(path) >= 11:
            video_id = path[:11]
    else:
        if parsed.path.startswith("/shorts/"):
            path = parsed.path.replace("/shorts/", "").strip("/")
            if len(path) >= 11:
                video_id = path[:11]
        elif parsed.path.startswith("/embed/"):
            path = parsed.path.replace("/embed/", "").strip("/")
            if len(path) >= 11:
                video_id = path[:11]
        else:
            query = parse_qs(parsed.query)
            v = query.get("v")
            if v and len(v[0]) == 11:
                video_id = v[0]

    if not video_id:
        match = re.search(r"(?:v=|\/)([0-9A-Za-z_-]{11})", clean_url)
        if match:
            video_id = match.group(1)

    if not video_id or len(video_id) != 11:
        raise ValueError(f"Could not extract a valid 11-character video ID from YouTube URL '{url}'.")

    return video_id


def fetch_youtube_transcript(
    url: str,
    *,
    languages: list[str] | None = None,
    preferred_language: str = "en",
) -> dict[str, Any]:
    """Synchronous worker that fetches public captions and formats snippets.

    Captions only. Never downloads audio or video.
    """
    video_id = extract_video_id(url)
    lang_list = languages or [preferred_language, "en", "en-US", "en-GB"]

    try:
        from youtube_transcript_api import (
            CouldNotRetrieveTranscript,
            NoTranscriptFound,
            TranscriptsDisabled,
            YouTubeTranscriptApi,
        )
    except ImportError as exc:
        raise RuntimeError(
            "youtube-transcript-api is not installed. Please install it to fetch YouTube transcripts."
        ) from exc

    try:
        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            transcript_data = YouTubeTranscriptApi.get_transcript(video_id, languages=lang_list)
        else:
            api_inst = YouTubeTranscriptApi()
            fetched = api_inst.fetch(video_id, languages=lang_list)
            transcript_data = fetched.to_raw_data() if hasattr(fetched, "to_raw_data") else list(fetched)
    except (TranscriptsDisabled, NoTranscriptFound, CouldNotRetrieveTranscript) as exc:
        raise ValueError(
            f"Captions are not available for YouTube video {video_id} ({type(exc).__name__}). "
            "You can paste the transcript text directly, or upload your own recording for Groq transcription."
        ) from exc
    except Exception as exc:
        logger.warning("YouTube transcript fetch error for %s: %s", video_id, exc)
        raise ValueError(
            f"Unable to retrieve captions for YouTube video {video_id}: {exc}. "
            "YouTube may be blocking cloud requests or this video lacks public captions. "
            "You can paste the transcript text directly, or upload your own recording for Groq transcription."
        ) from exc

    snippets: list[dict[str, Any]] = []
    text_parts: list[str] = []
    total_duration = 0.0

    for item in transcript_data:
        text = str(item.get("text", "")).strip()
        start = float(item.get("start", 0.0))
        duration = float(item.get("duration", 0.0))
        if text:
            snippets.append({"text": text, "start": round(start, 2), "duration": round(duration, 2)})
            text_parts.append(text)
            total_duration = max(total_duration, start + duration)

    joined_text = " ".join(text_parts)
    is_truncated = False
    if len(joined_text) > MAX_TRANSCRIPT_CHARS:
        joined_text = joined_text[:MAX_TRANSCRIPT_CHARS] + " ... [transcript truncated for length]"
        is_truncated = True

    return {
        "video_id": video_id,
        "video_url": f"https://www.youtube.com/watch?v={video_id}",
        "language": lang_list[0],
        "duration_seconds": round(total_duration, 1),
        "snippet_count": len(snippets),
        "transcript": snippets,
        "text": joined_text,
        "is_truncated": is_truncated,
        "source": "youtube_captions",
    }


async def get_youtube_transcript(
    url: str,
    *,
    languages: list[str] | None = None,
    preferred_language: str = "en",
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Asynchronous, non-blocking YouTube transcript fetcher.

    Executes synchronous HTTP operations in a worker thread and enforces timeout protection.
    """
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(
                fetch_youtube_transcript,
                url,
                languages=languages,
                preferred_language=preferred_language,
            ),
            timeout=timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        raise ValueError(
            f"Timed out after {timeout_seconds}s while waiting for YouTube transcript response. "
            "You can paste the transcript text directly, or upload your own recording for Groq transcription."
        ) from exc
