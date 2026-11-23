"""What the person actually asked for in the current AI run, so tools can respect it on the server.

Rule: STEER only creates or attaches images when the person asked for images (or for something that is an image by
nature, like a poster or a logo). The AI is told this, and these helpers make the tools enforce it, so a model that
ignores the instruction still cannot add pictures nobody asked for.

Outside an AI run (the person pressed a button, or approved an action) there is no request text: the person chose
the action themselves, so images are allowed.
"""

from __future__ import annotations

import re
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any, Iterator

_request: ContextVar[str | None] = ContextVar("steer_request_text", default=None)

# words that mean "I want a picture" (English; the app's language is English)
_IMAGE_WORDS = re.compile(
    r"\b(image|images|imagery|picture|pictures|pic|pics|photo|photos|photograph|illustrat\w*|drawing|drawings|draw|"
    r"diagram|diagrams|logo|logos|icon|icons|poster|posters|flyer|flyers|banner|banners|graphic|graphics|artwork|"
    r"art|visual|visuals|cover|thumbnail|thumbnails|sticker|stickers|wallpaper|meme|memes|infographic|clipart|clip art|"
    r"mock-?up|mockup|sketch|cartoon|render)\b",
    re.IGNORECASE,
)


@contextmanager
def request_scope(goal: str, history: list[dict[str, Any]] | None = None) -> Iterator[None]:
    """Remember the person's own words for this run: the new message plus their last few messages."""
    said = [str(m.get("content") or "") for m in (history or []) if m.get("role") == "user"][-3:]
    token = _request.set("\n".join([*said, goal or ""]))
    try:
        yield
    finally:
        _request.reset(token)


def request_text() -> str | None:
    return _request.get()


def asked_for_images() -> bool:
    text = _request.get()
    if text is None:
        return True  # not an AI run: the person chose this action themselves
    return bool(_IMAGE_WORDS.search(text))


NOT_ASKED = ("Images were left out because the person did not ask for images. Only add pictures when they ask "
             "(for example 'with pictures', 'add an image', 'make a poster').")
