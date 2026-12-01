"""FLUX image generation on NVIDIA: request shape, key failover, errors, saving to Documents, using the image in a file."""

import base64
import io
import json

import httpx
import pytest
import respx
from PIL import Image

from steer.imagegen import service as svc
from steer.llm.userkeys import UserKey

URL = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-dev"


def png_b64() -> str:
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), (90, 40, 200)).save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


@pytest.fixture(autouse=True)
def _env(tmp_path, monkeypatch):
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path / "docs"))
    monkeypatch.setenv("STEER_FILES_DIR", str(tmp_path / "files"))
    # The server has shared keys; image work must never touch them.
    monkeypatch.setenv("NIM_API_KEYS", "nvapi-shared")
    monkeypatch.setenv("OPENROUTER_API_KEYS", "sk-or-shared")
    svc._recent.clear()


@pytest.fixture(autouse=True)
def _own_keys(fake_gateway):
    async def get(user_id):
        return [
            UserKey(provider="nim", secret="nvapi-bad", priority=10, id="k1"),
            UserKey(provider="nim", secret="nvapi-good", priority=20, id="k2"),
            UserKey(provider="openrouter", secret="sk-or-mine", priority=10, id="k3"),
        ]

    fake_gateway.user_keys = type("Cache", (), {"get": staticmethod(get)})()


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
async def test_errors_are_plain(client, fake_gateway):
    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": "", "finishReason": "CONTENT_FILTERED"}]}))
    r = await client.post("/v1/images/generate", json={"prompt": "something"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "content_filtered"

    respx.post(URL).mock(return_value=httpx.Response(429))
    r = await client.post("/v1/images/generate", json={"prompt": "a cat"})
    assert r.status_code == 429 and r.json()["detail"]["code"] == "rate_limited"

    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": base64.b64encode(b"<html>").decode()}]}))
    assert (await client.post("/v1/images/generate", json={"prompt": "a dog"})).status_code == 502  # not a real image

    assert (await client.post("/v1/images/generate", json={"prompt": "x", "size": "huge"})).status_code == 422
    # Any well-formed model ID is now allowed (the person can type one); only junk is refused before any request.
    assert (await client.post("/v1/images/generate", json={"prompt": "x", "model": "not a model"})).status_code == 422
    async def none(user_id):
        return []

    fake_gateway.user_keys = type("Cache", (), {"get": staticmethod(none)})()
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
    assert set(opts["providers"]) == {"nim", "openrouter"} and opts["providers"]["nim"]["key"] == "own"
    assert not any("recraft" in name for name in opts["models"])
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
async def test_document_still_made_when_no_image_key(client, fake_gateway):
    async def none(user_id):
        return []

    fake_gateway.user_keys = type("Cache", (), {"get": staticmethod(none)})()
    md = "# Notes\n\n![Cell](generate: an animal cell)\n\nText.\n"
    r = await client.post("/v1/files/document", json={"format": "pdf", "title": "Notes", "markdown": md})
    assert r.status_code == 201 and "your own" in r.json()["warnings"][0] and "My AI keys" in r.json()["warnings"][0]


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
async def test_any_openrouter_image_model_is_sent_as_typed(client):
    seen = []
    respx.post(OR_URL).mock(side_effect=lambda req: (seen.append((req.headers["authorization"], json.loads(req.content))), or_reply())[1])
    r = await client.post("/v1/images/generate", json={"prompt": "a lighthouse, flat illustration",
                                                       "model": "openrouter:google/gemini-2.5-flash-image", "size": "landscape"})
    assert r.status_code == 201, r.text
    auth, body = seen[0]
    assert auth == "Bearer sk-or-mine"  # the person's own key, never the server's shared one
    assert body["model"] == "google/gemini-2.5-flash-image" and body["modalities"] == ["image"]
    assert body["image_config"] == {"aspect_ratio": "16:9"} and body["messages"][0]["content"] == "a lighthouse, flat illustration"
    img = r.json()
    assert img["model"] == "google/gemini-2.5-flash-image" and (img["width"], img["height"]) == (48, 27)
    assert "OpenRouter" in img["licence"]
    doc = await client.get(f"/v1/documents/{img['document_id']}/content")
    assert doc.status_code == 200 and doc.content[:4] == bytes([0x89, 0x50, 0x4E, 0x47])  # WebP converted for PDFs/Word


@pytest.mark.asyncio
@respx.mock
async def test_openrouter_model_without_your_own_key_is_refused(client, fake_gateway):
    async def only_nim(user_id):
        return [UserKey(provider="nim", secret="nvapi-mine", id="k-nim")]

    fake_gateway.user_keys = type("Cache", (), {"get": staticmethod(only_nim)})()
    route = respx.post(OR_URL).mock(return_value=or_reply())
    r = await client.post("/v1/images/generate", json={"prompt": "a lighthouse", "model": "openrouter:google/gemini-2.5-flash-image"})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "no_keys"
    assert "your own OpenRouter key" in r.json()["detail"]["message"] and not route.called


@pytest.mark.asyncio
@respx.mock
async def test_a_safety_block_is_not_worked_around_with_another_service(client):
    respx.post(URL).mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": "", "finishReason": "CONTENT_FILTERED"}]}))
    or_route = respx.post(OR_URL).mock(return_value=or_reply())
    r = await client.post("/v1/images/generate", json={"prompt": "a plant cell"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "content_filtered"
    assert not or_route.called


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
