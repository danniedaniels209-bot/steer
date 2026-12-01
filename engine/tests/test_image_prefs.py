"""Image settings: the person's chosen service, model ID and key, and the fallback to the other service."""

import base64
import io
import json

import httpx
import pytest
import respx
from PIL import Image

from steer.imagegen import service as svc
from steer.llm.prefs import Prefs
from steer.llm.userkeys import UserKey

NIM_BASE = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/"
OR_URL = "https://openrouter.ai/api/v1/chat/completions"


def png_b64() -> str:
    buf = io.BytesIO()
    Image.new("RGB", (24, 24), (200, 90, 20)).save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def webp_url() -> str:
    buf = io.BytesIO()
    Image.new("RGB", (24, 16), (20, 160, 120)).save(buf, "WEBP")
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def or_reply():
    return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": "", "images": [
        {"type": "image_url", "image_url": {"url": webp_url()}}]}}]})


class StubPrefs:
    def __init__(self, prefs):
        self.prefs = prefs

    async def get(self, user_id):
        return self.prefs


def attach(app, **kwargs):
    """Give the fake gateway the saved image choice (the real one has a PrefsCache)."""
    app.gateway.prefs = StubPrefs(Prefs(models={}, **kwargs))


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
    """The person has their own key on both services (images only ever use these)."""
    async def get(user_id):
        return [
            UserKey(provider="nim", secret="nvapi-mine", priority=10, id="k-nim"),
            UserKey(provider="openrouter", secret="sk-or-mine", priority=10, id="k-or"),
        ]

    fake_gateway.user_keys = type("Cache", (), {"get": staticmethod(get)})()


async def test_preferences_round_trip_and_validation(client):
    before = (await client.get("/v1/ai/preferences")).json()
    assert before["image"] == {"provider": None, "models": {}, "keys": {}, "fallback": True}

    r = await client.put("/v1/ai/preferences", json={"image": {
        "provider": "openrouter",
        "models": {"openrouter": "acme/pretty-image:free"},
        "keys": {"openrouter": "key_123"},
        "fallback": False,
    }})
    assert r.status_code == 200, r.text
    assert r.json()["image"] == {"provider": "openrouter", "models": {"openrouter": "acme/pretty-image:free"},
                                 "keys": {"openrouter": "key_123"}, "fallback": False}
    assert (await client.get("/v1/ai/preferences")).json()["image"]["provider"] == "openrouter"

    # The flat fields work too (what the phone sends), and clearing removes the choice.
    r = await client.put("/v1/ai/preferences", json={"image_provider": None, "image_model_openrouter": "",
                                                     "image_fallback": True})
    assert r.status_code == 200, r.text
    assert r.json()["image"] == {"provider": None, "models": {}, "keys": {"openrouter": "key_123"}, "fallback": True}

    assert (await client.put("/v1/ai/preferences", json={"image_provider": "dall-e"})).status_code == 422
    assert (await client.put("/v1/ai/preferences", json={"image_model_nim": "bad model"})).status_code == 422


@respx.mock
async def test_saved_provider_and_typed_model_are_used(client, app):
    attach(app, image_provider="openrouter", image_models={"openrouter": "acme/pretty-image:free"})
    seen = []
    respx.post(OR_URL).mock(side_effect=lambda req: (seen.append(json.loads(req.content)), or_reply())[1])

    r = await client.post("/v1/images/generate", json={"prompt": "a calm sea"})
    assert r.status_code == 201, r.text
    assert seen[0]["model"] == "acme/pretty-image:free"
    assert r.json()["model"] == "acme/pretty-image:free"


@respx.mock
async def test_typed_nvidia_model_builds_the_expected_path(client, app):
    attach(app, image_provider="nim", image_models={"nim": "stabilityai/stable-diffusion-xl"})
    route = respx.post("https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-xl").mock(
        return_value=httpx.Response(200, json={"artifacts": [{"base64": png_b64()}]}))
    r = await client.post("/v1/images/generate", json={"prompt": "a market stall"})
    assert r.status_code == 201, r.text
    assert route.called and r.json()["model"] == "stabilityai/stable-diffusion-xl"
    assert r.json()["licence"]


@respx.mock
async def test_other_service_is_used_when_the_first_fails(client, app):
    attach(app, image_provider="nim", image_models={"openrouter": "acme/backup-image:free"}, image_fallback=True)
    respx.post(NIM_BASE + "flux.1-dev").mock(return_value=httpx.Response(503))
    seen = []
    respx.post(OR_URL).mock(side_effect=lambda req: (seen.append(json.loads(req.content)), or_reply())[1])

    r = await client.post("/v1/images/generate", json={"prompt": "a market stall"})
    assert r.status_code == 201, r.text
    assert seen[0]["model"] == "acme/backup-image:free" and r.json()["model"] == "acme/backup-image:free"


@respx.mock
async def test_fallback_can_be_switched_off(client, app):
    attach(app, image_provider="nim", image_models={"openrouter": "acme/backup-image:free"}, image_fallback=False)
    respx.post(NIM_BASE + "flux.1-dev").mock(return_value=httpx.Response(503))
    or_route = respx.post(OR_URL).mock(return_value=or_reply())

    r = await client.post("/v1/images/generate", json={"prompt": "a market stall"})
    assert r.status_code == 502 and r.json()["detail"]["code"] == "provider_down"
    assert not or_route.called


@respx.mock
async def test_an_explicit_model_is_honoured_exactly(client):
    route = respx.post(NIM_BASE + "flux.1-schnell").mock(
        return_value=httpx.Response(200, json={"artifacts": [{"base64": png_b64()}]}))
    r = await client.post("/v1/images/generate", json={"prompt": "a lamp", "model": "nim:flux.1-schnell"})
    assert r.status_code == 201, r.text and route.called
    assert r.json()["model"] == "flux.1-schnell"

    assert (await client.post("/v1/images/generate", json={"prompt": "x", "model": "bad model"})).status_code == 422


async def test_the_chosen_key_leads_and_the_rest_stay_as_fallbacks(app):
    async def keys(user_id):
        return [
            UserKey(provider="nim", secret="nvapi-first", priority=10, id="key-a"),
            UserKey(provider="nim", secret="nvapi-chosen", priority=90, id="key-b"),
            UserKey(provider="openrouter", secret="sk-or-other", priority=1, id="key-c"),
        ]

    app.gateway.user_keys = type("Cache", (), {"get": staticmethod(keys)})()
    assert await svc._keys(app, "u1", "nim", own_only=True, preferred_id="key-b") == ["nvapi-chosen", "nvapi-first"]
    assert await svc._keys(app, "u1", "nim", own_only=True) == ["nvapi-first", "nvapi-chosen"]


@respx.mock
async def test_images_never_use_the_server_shared_keys(client, app):
    async def none(user_id):
        return []

    app.gateway.user_keys = type("Cache", (), {"get": staticmethod(none)})()
    route = respx.post(NIM_BASE + "flux.1-dev").mock(return_value=httpx.Response(200, json={"artifacts": [{"base64": png_b64()}]}))
    r = await client.post("/v1/images/generate", json={"prompt": "a calm sea"})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "no_keys"
    assert "your own" in r.json()["detail"]["message"] and not route.called


@respx.mock
async def test_openrouter_without_a_chosen_model_asks_for_one(client, app):
    attach(app, image_provider="openrouter")
    route = respx.post(OR_URL).mock(return_value=or_reply())
    r = await client.post("/v1/images/generate", json={"prompt": "a calm sea"})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "not_available"
    assert "model" in r.json()["detail"]["message"].lower() and not route.called


def test_model_ids_split_without_mistaking_openrouter_colons():
    assert svc.split_model("nim:flux.1-dev") == ("nim", "flux.1-dev")
    assert svc.split_model("openrouter:acme/art:free") == ("openrouter", "acme/art:free")
    assert svc.split_model("acme/art:free") == (None, "acme/art:free")
    assert svc.split_model(None) == (None, None)

    assert svc.model_spec("nim", "flux.1-dev")["path"] == "black-forest-labs/flux.1-dev"
    assert svc.model_spec("nim", "vendor/model-x")["path"] == "vendor/model-x"
    assert svc.model_spec("openrouter", "acme/art:free")["id"] == "acme/art:free"
    assert "NVIDIA" in svc.model_spec("nim", "vendor/model-x")["licence"]
