"""STEER adds pictures only when the person asked, and every slow step has a plain-words progress label."""

from __future__ import annotations

import pytest

from steer.agent.request_intent import asked_for_images, request_scope
from steer.agent.tools import ToolContext, ToolInputError
from steer.agent.trail import progress_label


def test_image_requests_are_recognised():
    with request_scope("Make me a PDF study guide on photosynthesis"):
        assert not asked_for_images()
    with request_scope("Make me a PDF study guide on photosynthesis with pictures"):
        assert asked_for_images()
    with request_scope("ok do it", [{"role": "user", "content": "I want a poster for my shop"}]):
        assert asked_for_images()  # asked a moment ago in the same chat
    assert asked_for_images()  # outside an AI run the person chose the action themselves


@pytest.mark.asyncio
async def test_document_drops_pictures_nobody_asked_for(app, monkeypatch):
    captured = {}

    async def fake_create(session, user_id, fmt, title, markdown="", **kw):
        captured["markdown"] = markdown

        class Row:
            warnings: list = []

            def to_dict(self):
                return {"id": "f1", "format": fmt, "title": title}
        return Row()

    import steer.files.service as svc
    monkeypatch.setattr(svc, "create_document", fake_create)
    tool = app.registry.get("files_create_document")
    md = "# Notes\nSome text\n![A leaf](generate: a green leaf)\n![Chart](document:abc123)\nMore text"
    async with app.db.session_factory() as s:
        ctx = ToolContext(user_id="u1", session=s, run_id=None, mode="interactive", app=app)
        with request_scope("make a pdf of my notes"):
            out = await tool.handler({"format": "pdf", "title": "Notes", "markdown": md}, ctx)
        assert "generate:" not in captured["markdown"] and "document:" not in captured["markdown"]
        assert "More text" in captured["markdown"] and "did not ask for images" in out["note"]
        with request_scope("make a pdf of my notes with an illustration"):
            await tool.handler({"format": "pdf", "title": "Notes", "markdown": md}, ctx)
        assert "generate:" in captured["markdown"]


@pytest.mark.asyncio
async def test_no_image_is_generated_unless_asked(app):
    tool = app.registry.get("image_generate")
    async with app.db.session_factory() as s:
        ctx = ToolContext(user_id="u1", session=s, run_id=None, mode="interactive", app=app)
        with request_scope("summarise my week"), pytest.raises(ToolInputError, match="did not ask for an image"):
            await tool.handler({"prompt": "a sunset"}, ctx)


def test_slow_steps_say_what_is_happening():
    assert progress_label("files_create_document", {"format": "pdf", "markdown": "x ![a](generate: b) ![c](generate: d)"}) == (
        "Creating your PDF with 2 new images", "Created your PDF")
    assert progress_label("files_create_document", {"format": "docx", "markdown": "x"})[0] == "Creating your Word document"
    assert progress_label("files_create_spreadsheet", {})[0] == "Creating your spreadsheet"
    assert progress_label("image_generate", {"size": "portrait"})[0] == "Creating a tall image"
    assert progress_label("web_image_search", {})[0] == "Searching the web for images"
    assert progress_label("web_download", {})[0] == "Downloading from the web"
    assert progress_label("tasks_list", {}) is None
