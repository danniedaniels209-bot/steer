"""FLUX image generation on NVIDIA: request shape, key failover, errors, saving to Documents, using the image in a file."""

import base64
import io
import json

import httpx
import pytest
import respx
from PIL import Image

from steer.imagegen import service as svc

URL = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-dev"


def png_b64() -> str:
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), (90, 40, 200)).save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


@pytest.fixture(autouse=True)
def _env(tmp_path, monkeypatch):
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path / "docs"))
    monkeypatch.setenv("STEER_FILES_DIR", str(tmp_path / "files"))
    monkeypatch.setenv("NIM_API_KEYS", "nvapi-bad,nvapi-good")
    monkeypatch.delenv("OPENROUTER_API_KEYS", raising=False)
    monkeypatch.delenv("STEER_RECRAFT_FREE_UNTIL", raising=False)
    svc._recent.clear()


@pytest.mark.asyncio
@respx.mock
async def test_generate_sends_flux_request_fails_over_keys_and_saves(client):
    seen = []

    def handler(request):
        seen.append((request.headers["authorization"], json.loads(request.content)))
        if request.headers["authorization"] == "Bearer nvapi-bad":
            return httpx.Response(401, json={"detail": "bad key"})
        return httpx.Response(200, json={"artifacts": [{"base64": png_b64(), "finishReason": "SUCCESS", "seed": 7}]})

    respx.post(URL).mock(side_effect=handler)
    r = await client.post("/v1/images/generate", json={"prompt": "A labelled plant cell, clean textbook illustration", "size": "portrait", "seed": 7})
    assert r.status_code == 201, r.text
    img = r.json()
    assert [a for a, _ in seen] == ["Bearer nvapi-bad", "Bearer nvapi-good"]
    body = seen[-1][1]
    assert body == {"prompt": "A labelled plant cell, clean textbook illustration", "mode": "base", "width": 768, "height": 1344, "steps": 30}  # NVIDIA rejects "seed"
    assert img["width"] == 32 and "non-commercial" in img["licence"]  # the real size of the saved picture and img["use_in_files"].endswith(f"(document:{img['document_id']})")
    assert (await client.get("/v1/images")).json()[0]["id"] == img["id"]

    doc = await client.post("/v1/files/document", json={"format": "docx", "title": "Cells", "markdown": f"# Cells\n\n{img['use_in_files']}\n"})
    from docx import Document

    d = Document(io.BytesIO((await client.get(doc.json()["download"])).content))
    assert len(d.inline_shapes) == 1


@pytest.mark.asyncio
@respx.mock
async def test_errors_are_plain(client, monkeypatch):
    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": "", "finishReason": "CONTENT_FILTERED"}]}))
    r = await client.post("/v1/images/generate", json={"prompt": "something"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "content_filtered"

    respx.post(URL).mock(return_value=httpx.Response(429))
    r = await client.post("/v1/images/generate", json={"prompt": "a cat"})
    assert r.status_code == 429 and r.json()["detail"]["code"] == "rate_limited"

    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": base64.b64encode(b"<html>").decode()}]}))
    assert (await client.post("/v1/images/generate", json={"prompt": "a dog"})).status_code == 502  # not a real image

    assert (await client.post("/v1/images/generate", json={"prompt": "x", "size": "huge"})).status_code == 422
    assert (await client.post("/v1/images/generate", json={"prompt": "x", "model": "dall-e"})).status_code == 422
    monkeypatch.setenv("NIM_API_KEYS", "")
    r = await client.post("/v1/images/generate", json={"prompt": "a cat"})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "no_keys"


def test_reply_shapes():
    b = png_b64()
    for payload in ({"artifacts": [{"base64": b}]}, {"image": f"data:image/png;base64,{b}"}, {"data": [{"b64_json": b}]}):
        assert svc.extract_image(payload)[:4] == b"\x89PNG"
    with pytest.raises(svc.ImageGenError):
        svc.extract_image({"nothing": True})


@pytest.mark.asyncio
async def test_options_and_tool_registered(client, app):
    opts = (await client.get("/v1/images/options")).json()
    assert set(opts["sizes"]) == {"square", "portrait", "landscape", "wide"} and "flux.1-dev" in opts["models"]
    assert app.registry.get("image_generate") is not None


@pytest.mark.asyncio
@respx.mock
async def test_illustrations_inside_documents_and_exports(client, app):
    prompts = []

    def handler(request):
        prompts.append(json.loads(request.content)["prompt"])
        return httpx.Response(200, json={"artifacts": [{"base64": png_b64()}]})

    respx.post(URL).mock(side_effect=handler)
    md = "# The water cycle\n\n![Evaporation](generate: sun warming a lake, water vapour rising, simple textbook style)\n\nWater evaporates.\n"
    r = await client.post("/v1/files/document", json={"format": "docx", "title": "Water cycle", "markdown": md})
    assert r.status_code == 201, r.text
    assert r.json()["warnings"] == [] and prompts == ["sun warming a lake, water vapour rising, simple textbook style"]
    from docx import Document

    d = Document(io.BytesIO((await client.get(r.json()["download"])).content))
    assert len(d.inline_shapes) == 1

    from steer.education.models import EduQuiz
    from tests.conftest import USER

    async with app.db.session_factory() as s:
        q = EduQuiz(user_id=USER, title="Photosynthesis quiz", subject="Biology", questions=[
            {"id": "q1", "type": "true_false", "prompt": "Plants make oxygen.", "answer": "true", "points": 1}])
        s.add(q)
        await s.commit()
        qid = q.id
    r = await client.post("/v1/files/export", json={"kind": "quiz", "id": qid, "format": "pdf", "illustrate": True})
    assert r.status_code == 201, r.text
    assert "Photosynthesis quiz (Biology)" in prompts[-1] and "no words" in prompts[-1]


@pytest.mark.asyncio
async def test_document_still_made_when_no_image_key(client, monkeypatch):
    monkeypatch.setenv("NIM_API_KEYS", "")
    md = "# Notes\n\n![Cell](generate: an animal cell)\n\nText.\n"
    r = await client.post("/v1/files/document", json={"format": "pdf", "title": "Notes", "markdown": md})
    assert r.status_code == 201 and "NVIDIA API key" in r.json()["warnings"][0]


OR_URL = "https://openrouter.ai/api/v1/chat/completions"


def webp_data_url(size=(48, 27)) -> str:
    buf = io.BytesIO()
    Image.new("RGB", size, (20, 160, 120)).save(buf, "WEBP")
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def or_reply(size=(48, 27)):
    return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": "", "images": [
        {"type": "image_url", "image_url": {"url": webp_data_url(size)}}]}}]})


@pytest.mark.asyncio
@respx.mock
async def test_recraft_free_on_openrouter_saved_as_png(client, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEYS", "sk-or-shared")
    monkeypatch.setenv("STEER_RECRAFT_FREE_UNTIL", "2999-01-01")
    seen = []
    respx.post(OR_URL).mock(side_effect=lambda req: (seen.append((req.headers["authorization"], json.loads(req.content))), or_reply())[1])
    opts = (await client.get("/v1/images/options")).json()["models"]
    assert opts["recraft-v4.1-flash"]["access"] == "free" and opts["recraft-v4.1-flash"]["free_until"] == "2999-01-01"
    r = await client.post("/v1/images/generate", json={"prompt": "a lighthouse, flat illustration", "model": "recraft-v4.1-flash", "size": "landscape"})
    assert r.status_code == 201, r.text
    auth, body = seen[0]
    assert auth == "Bearer sk-or-shared"
    assert body["model"] == "recraft/recraft-v4.1-flash-v2:free" and body["modalities"] == ["image"]
    assert body["image_config"] == {"aspect_ratio": "16:9"} and body["messages"][0]["content"] == "a lighthouse, flat illustration"
    img = r.json()
    assert img["model"] == "recraft-v4.1-flash" and (img["width"], img["height"]) == (48, 27) and "Recraft" in img["licence"]
    doc = await client.get(f"/v1/documents/{img['document_id']}/content")
    assert doc.status_code == 200 and doc.content[:4] == bytes([0x89, 0x50, 0x4E, 0x47])  # WebP converted for PDFs/Word


@pytest.mark.asyncio
@respx.mock
async def test_recraft_disappears_after_free_date_unless_user_pays_with_own_key(client, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEYS", "sk-or-shared")
    monkeypatch.setenv("STEER_RECRAFT_FREE_UNTIL", "2020-01-01")
    route = respx.post(OR_URL).mock(return_value=or_reply())
    assert "recraft-v4.1-flash" not in (await client.get("/v1/images/options")).json()["models"]
    r = await client.post("/v1/images/generate", json={"prompt": "a lighthouse", "model": "recraft-v4.1-flash"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "not_available" and "own OpenRouter key" in r.json()["detail"]["message"]
    assert not route.called  # the owner's shared key is never used for the paid model

    async def own(app, user_id, provider):
        return ["sk-or-mine"] if provider == "openrouter" else []

    monkeypatch.setattr(svc, "_own_keys", own)
    assert (await client.get("/v1/images/options")).json()["models"]["recraft-v4.1-flash"]["access"] == "paid"
    r = await client.post("/v1/images/generate", json={"prompt": "a lighthouse", "model": "recraft-v4.1-flash"})
    assert r.status_code == 201, r.text
    sent = route.calls.last.request
    assert sent.headers["authorization"] == "Bearer sk-or-mine"
    assert json.loads(sent.content)["model"] == "recraft/recraft-v4.1-flash-v2"


@pytest.mark.asyncio
@respx.mock
async def test_falls_back_to_recraft_when_flux_cannot_be_used(client, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEYS", "sk-or-shared")
    monkeypatch.setenv("STEER_RECRAFT_FREE_UNTIL", "2999-01-01")
    respx.post(URL).mock(return_value=httpx.Response(503))
    respx.post(OR_URL).mock(return_value=or_reply())
    r = await client.post("/v1/images/generate", json={"prompt": "a plant cell"})
    assert r.status_code == 201 and r.json()["model"] == "recraft-v4.1-flash"

    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": "", "finishReason": "CONTENT_FILTERED"}]}))
    r = await client.post("/v1/images/generate", json={"prompt": "a plant cell"})
    assert r.status_code == 422  # a safety-filter block is not worked around with another service

    monkeypatch.setenv("STEER_RECRAFT_FREE_UNTIL", "2020-01-01")
    respx.post(URL).mock(return_value=httpx.Response(503))
    r = await client.post("/v1/images/generate", json={"prompt": "a plant cell"})
    assert r.status_code == 502 and r.json()["detail"]["code"] == "provider_down"  # FLUX's own error when no fallback exists


def test_recraft_free_date_is_inclusive():
    from datetime import date

    assert svc.recraft_is_free(date(2026, 11, 28)) and not svc.recraft_is_free(date(2026, 11, 29))


@pytest.mark.asyncio
@respx.mock
async def test_agent_calls_image_generate_and_returns_image_results(client, app, fake_gateway):
    from .conftest import reply, tool_call

    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": png_b64(), "finishReason": "SUCCESS"}]}))
    fake_gateway.script = [
        reply(tool_calls=[tool_call("image_generate", {"prompt": "A clean flat diagram of a solar panel", "size": "landscape"})]),
        reply("Here is the solar panel diagram I generated for you."),
    ]
    r = await client.post("/v1/agent/run", json={"goal": "Generate an image of a solar panel"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "completed"
    assert len(body["images"]) == 1
    img = body["images"][0]
    assert img["prompt"] == "A clean flat diagram of a solar panel"
    assert img["download"] == f"/v1/documents/{img['document_id']}/content"
    assert body["tool_calls"][0]["tool"] == "image_generate"
    assert body["tool_calls"][0]["result"]["image"]["id"] == img["id"]

    # Also verify images_list and images_options agent tools work
    list_r = await client.post("/v1/tools/images_list/run", json={"arguments": {"limit": 5}})
    assert list_r.status_code == 200 and list_r.json()["result"]["images"][0]["id"] == img["id"]
    opts_r = await client.post("/v1/tools/images_options/run", json={"arguments": {}})
    assert opts_r.status_code == 200 and "flux.1-dev" in opts_r.json()["result"]["models"]
