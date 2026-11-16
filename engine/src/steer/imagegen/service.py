"""Text-to-image, saved into the user's Documents. Two services:

FLUX on NVIDIA (build.nvidia.com), the default
  POST https://ai.api.nvidia.com/v1/genai/black-forest-labs/<model>   (Bearer NVIDIA key, the same key as NIM chat)
  Body:  {"prompt", "mode": "base", "width", "height", "steps"}   (cfg_scale only when given; NVIDIA rejects "seed")
  Reply: image as base64 in artifacts[0].base64

Recraft V4.1 Flash on OpenRouter
  POST https://openrouter.ai/api/v1/chat/completions   (Bearer OpenRouter key)
  Body:  {"model", "messages": [{"role": "user", "content": prompt}], "modalities": ["image"], "image_config": {"aspect_ratio"}}
  Reply: choices[0].message.images[0].image_url.url = data:image/webp;base64,...  (saved as PNG)
  Free until STEER_RECRAFT_FREE_UNTIL (default 2026-11-28, inclusive, UTC). After that it is hidden and refused, except for
  people who added their OWN OpenRouter key (they pay OpenRouter themselves for the paid model).

Keys: the user's own keys first, then the server's keys only where the owner-only key rule allows (llm/keys_policy.py).
When no model is chosen and FLUX can't be used (no key, provider down, credits used up), Recraft is tried if available.
Every image stores its model and licence note. Bytes are always checked to really be an image before saving.
"""

from __future__ import annotations

import base64
import io
import os
import re
import time
from datetime import date, datetime, timezone
from typing import Any

import httpx
from sqlalchemy import DateTime, Integer, String, Text, select
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

BASE_URL = os.environ.get("STEER_IMAGE_BASE_URL", "https://ai.api.nvidia.com/v1/genai")
OPENROUTER_URL = os.environ.get("STEER_OPENROUTER_IMAGE_URL", "https://openrouter.ai/api/v1/chat/completions")
RECRAFT = "recraft-v4.1-flash"
MODELS: dict[str, dict[str, Any]] = {
    "flux.1-dev": {"service": "nvidia", "path": "black-forest-labs/flux.1-dev",
                   "licence": "FLUX.1-dev: non-commercial use only (Black Forest Labs licence; NVIDIA API trial terms)",
                   "steps": 30, "max_steps": 50},
    "flux.1-schnell": {"service": "nvidia", "path": "black-forest-labs/flux.1-schnell", "licence": "FLUX.1-schnell: Apache 2.0",
                       "steps": 4, "max_steps": 8},
    RECRAFT: {"service": "openrouter", "free_id": "recraft/recraft-v4.1-flash-v2:free", "paid_id": "recraft/recraft-v4.1-flash-v2",
              "licence": "Recraft V4.1 Flash via OpenRouter: Recraft and OpenRouter terms apply", "steps": 0, "max_steps": 0},
}
DEFAULT_MODEL = os.environ.get("STEER_IMAGE_MODEL", "flux.1-dev")
SIZES = {"square": (1024, 1024), "portrait": (768, 1344), "landscape": (1344, 768), "wide": (1216, 832)}
ASPECT = {"square": "1:1", "portrait": "9:16", "landscape": "16:9", "wide": "3:2"}
MAX_PROMPT = 2000
PER_HOUR = int(os.environ.get("STEER_IMAGES_PER_HOUR", "30"))
FALLBACK_CODES = {"no_keys", "provider_down", "no_internet", "keys_rejected", "usage_limit"}


def recraft_free_until() -> date:
    raw = os.environ.get("STEER_RECRAFT_FREE_UNTIL", "2026-11-28").strip()
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return date(2026, 11, 28)


def recraft_is_free(today: date | None = None) -> bool:
    return (today or datetime.now(timezone.utc).date()) <= recraft_free_until()


class ImageGenError(Exception):
    def __init__(self, message: str, code: str = "unknown", status: int = 502):
        super().__init__(message)
        self.code = code
        self.status = status


class GeneratedImage(Base):
    __tablename__ = "generated_images"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    document_id: Mapped[str] = mapped_column(String(64), index=True)
    model: Mapped[str] = mapped_column(String(64))
    prompt: Mapped[str] = mapped_column(Text)
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    seed: Mapped[int] = mapped_column(Integer, default=0)  # kept for old rows; services no longer accept a seed
    licence: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self) -> dict:
        return {"id": self.id, "document_id": self.document_id, "model": self.model, "prompt": self.prompt, "width": self.width,
                "height": self.height, "licence": self.licence,
                "download": f"/v1/documents/{self.document_id}/content",
                "created_at": self.created_at.isoformat() if self.created_at else None,
                "use_in_files": f"![{self.prompt[:60]}](document:{self.document_id})"}


_recent: dict[str, list[float]] = {}


def _rate(user_id: str) -> None:
    now = time.monotonic()
    if len(_recent) > 10000:  # forget idle users
        for k in [k for k, v in _recent.items() if not v or now - v[-1] >= 3600]:
            _recent.pop(k, None)
    hits = [t for t in _recent.get(user_id, []) if now - t < 3600]
    if len(hits) >= PER_HOUR:
        raise ImageGenError(f"You've made {PER_HOUR} images this hour. Try again later.", "rate_limited", 429)
    hits.append(now)
    _recent[user_id] = hits


async def _own_keys(app, user_id: str, provider: str) -> list[str]:
    try:
        uks = await app.gateway.user_keys.get(user_id)
    except AttributeError:
        return []
    return [k.secret for k in sorted(uks, key=lambda k: getattr(k, "priority", 100))
            if k.provider == provider and getattr(k, "enabled", True)]


async def _keys(app, user_id: str, provider: str = "nim", *, own_only: bool = False) -> list[str]:
    """User's own keys for the provider (by their chosen order), then the server's keys if the rules allow it."""
    gw = app.gateway
    own = await _own_keys(app, user_id, provider)
    try:
        prefs = await gw.prefs.get(user_id)
        own_only = own_only or bool(prefs and prefs.own_keys_only)
    except AttributeError:
        pass
    except Exception:  # noqa: BLE001 - settings unreadable: fail closed to the user's own keys
        own_only = True
    from steer.llm.keys_policy import may_use_shared

    if not may_use_shared(user_id):
        own_only = True  # the server's keys belong to the owner; others use their own keys
    shared: list[str] = []
    if not own_only:
        try:
            cfg = gw.config.providers.get(provider)
            shared = [k.secret for k in cfg.keys] if cfg else []
        except AttributeError:
            shared = []
        if not shared:
            env = {"nim": "NIM_API_KEYS", "openrouter": "OPENROUTER_API_KEYS"}[provider]
            shared = [k.strip() for k in os.environ.get(env, "").split(",") if k.strip()]
    return own + [k for k in shared if k not in own]


provider_keys = _keys  # shared with voice (natural voice uses the same OpenRouter key rules)


async def recraft_access(app, user_id: str, today: date | None = None) -> str | None:
    """'free' while Recraft is free; 'paid' after that only for users with their own OpenRouter key; else None."""
    if recraft_is_free(today):
        return "free"
    return "paid" if await _own_keys(app, user_id, "openrouter") else None


async def available_models(app, user_id: str, today: date | None = None) -> dict[str, dict[str, Any]]:
    out = {k: v for k, v in MODELS.items() if v["service"] == "nvidia"}
    access = await recraft_access(app, user_id, today)
    if access:
        out[RECRAFT] = {**MODELS[RECRAFT], "access": access, "free_until": recraft_free_until().isoformat()}
    return out


def extract_image(payload: Any) -> bytes:
    """Find the image in the reply: artifacts[0].base64 (NVIDIA), choices[0].message.images (OpenRouter), image, data[0].b64_json."""
    if not isinstance(payload, dict):
        raise ImageGenError("unexpected reply from the image service")
    arts = payload.get("artifacts")
    choices = payload.get("choices")
    if isinstance(arts, list) and arts:
        a = arts[0] or {}
        reason = str(a.get("finishReason") or a.get("finish_reason") or "").upper()
        if "FILTER" in reason or "CONTENT" in reason:
            raise ImageGenError("The image service's safety filter blocked this prompt. Try wording it differently.", "content_filtered", 422)
        b64 = a.get("base64") or a.get("b64_json")
    elif isinstance(choices, list) and choices:
        msg = (choices[0] or {}).get("message") or {}
        images = msg.get("images") or []
        b64 = ((images[0] or {}).get("image_url") or {}).get("url") if images else None
        if not b64 and (msg.get("refusal") or "content_filter" in str((choices[0] or {}).get("finish_reason") or "")):
            raise ImageGenError("The image service's safety filter blocked this prompt. Try wording it differently.", "content_filtered", 422)
    else:
        b64 = payload.get("image") or ((payload.get("data") or [{}])[0] or {}).get("b64_json")
    if not isinstance(b64, str) or not b64:
        raise ImageGenError("the image service replied without an image")
    b64 = re.sub(r"^data:image/[a-z+.-]+;base64,", "", b64)
    try:
        data = base64.b64decode(b64, validate=False)
    except ValueError as exc:
        raise ImageGenError("the image service sent a damaged image") from exc
    from PIL import Image

    try:
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
    except Exception as exc:  # noqa: BLE001
        raise ImageGenError("the image service sent something that isn't an image") from exc
    return data


def _as_png_or_jpeg(data: bytes) -> tuple[bytes, str, str, int, int]:
    """Documents and exports handle PNG/JPEG; anything else (e.g. WebP) is converted to PNG."""
    from PIL import Image

    with Image.open(io.BytesIO(data)) as im:
        w, h = im.size
        if data[:8] == b"\x89PNG\r\n\x1a\n":
            return data, ".png", "image/png", w, h
        if data[:3] == b"\xff\xd8\xff":
            return data, ".jpg", "image/jpeg", w, h
        buf = io.BytesIO()
        im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB").save(buf, "PNG")
        return buf.getvalue(), ".png", "image/png", w, h


def _http_error(status: int, service: str) -> ImageGenError:
    name = "NVIDIA" if service == "nvidia" else "OpenRouter"
    if status in (401, 403):
        return ImageGenError(f"Your {name} key was rejected. Check it in My AI keys.", "keys_rejected", 401)
    if status == 402:
        return ImageGenError(f"Your {name} credits are used up.", "usage_limit", 402)
    if status == 429:
        return ImageGenError("Too many image requests right now. Wait a moment and try again.", "rate_limited", 429)
    return ImageGenError("The image service is having problems right now. Try again later.", "provider_down", 502)


async def _post_with_keys(client: httpx.AsyncClient, url: str, body: dict, keys: list[str], service: str) -> bytes:
    last: ImageGenError | None = None
    for key in keys:
        try:
            r = await client.post(url, json=body, headers={"Authorization": f"Bearer {key}", "Accept": "application/json"}, timeout=120)
        except httpx.TimeoutException:
            last = ImageGenError("The image service took too long. Try again.", "provider_down", 504)
            continue
        except httpx.HTTPError:
            last = ImageGenError("Couldn't reach the image service. Check the internet connection.", "no_internet", 503)
            continue
        if r.status_code == 200:
            try:
                payload = r.json()
            except ValueError:
                last = ImageGenError("The image service sent an unreadable reply. Try again.", "provider_down", 502)
                continue
            try:
                return extract_image(payload)
            except ImageGenError as exc:
                if exc.code == "content_filtered":
                    raise
                last = exc  # an empty or broken reply from one key: try the next key
                continue
        if r.status_code in (400, 422):
            raise ImageGenError("The image service didn't accept that request. Try a simpler description.", "invalid", 422)
        last = _http_error(r.status_code, service)
    raise last or ImageGenError("No working key for the image service.", "no_keys", 400)


async def _make(app, user_id: str, model: str, prompt: str, size: str, steps: int | None, cfg_scale: float | None,
                client: httpx.AsyncClient) -> bytes:
    spec = MODELS[model]
    if spec["service"] == "nvidia":
        keys = await _keys(app, user_id, "nim")
        if not keys:
            raise ImageGenError("Add your own free NVIDIA API key in My AI keys to make images.", "no_keys", 400)
        width, height = SIZES[size]
        body: dict[str, Any] = {"prompt": prompt, "mode": "base", "width": width, "height": height,
                                "steps": max(1, min(int(steps or spec["steps"]), spec["max_steps"]))}
        if cfg_scale is not None:
            body["cfg_scale"] = max(1.0, min(float(cfg_scale), 9.0))
        return await _post_with_keys(client, f"{BASE_URL.rstrip('/')}/{spec['path']}", body, keys, "nvidia")
    access = await recraft_access(app, user_id)
    if access is None:
        raise ImageGenError(f"Recraft was free until {recraft_free_until():%d %B %Y}. Add your own OpenRouter key in My AI keys "
                            "to keep using it (OpenRouter charges your account).", "not_available", 403)
    keys = await _keys(app, user_id, "openrouter", own_only=(access == "paid"))
    if not keys:
        raise ImageGenError("Add your own free OpenRouter key in My AI keys to make images with Recraft.", "no_keys", 400)
    body = {"model": spec["free_id"] if access == "free" else spec["paid_id"], "modalities": ["image"],
            "messages": [{"role": "user", "content": prompt}], "image_config": {"aspect_ratio": ASPECT[size]}}
    return await _post_with_keys(client, OPENROUTER_URL, body, keys, "openrouter")


async def generate(app, s, user_id: str, prompt: str, *, model: str | None = None, size: str = "square", steps: int | None = None,
                   seed: int | None = None, cfg_scale: float | None = None, client: httpx.AsyncClient | None = None) -> GeneratedImage:
    """seed is accepted for old callers and ignored (the services no longer take one)."""
    prompt = (prompt or "").strip()
    if not prompt:
        raise ImageGenError("Describe the image you want.", "invalid", 422)
    if len(prompt) > MAX_PROMPT:
        raise ImageGenError(f"Keep the description under {MAX_PROMPT} characters.", "invalid", 422)
    chosen = model
    if chosen is not None and chosen not in MODELS:
        raise ImageGenError(f"model must be one of: {', '.join(MODELS)}", "invalid", 422)
    if size not in SIZES:
        raise ImageGenError(f"size must be one of: {', '.join(SIZES)}", "invalid", 422)
    candidates = [chosen] if chosen else [DEFAULT_MODEL if DEFAULT_MODEL in MODELS else "flux.1-dev"]
    if not chosen and candidates[0] != RECRAFT:
        candidates.append(RECRAFT)  # fallback when FLUX can't be used
    _rate(user_id)
    own_client = client is None
    client = client or httpx.AsyncClient(timeout=120)
    first_error: ImageGenError | None = None
    try:
        for i, m in enumerate(candidates):
            try:
                data = await _make(app, user_id, m, prompt, size, steps, cfg_scale, client)
                used = m
                break
            except ImageGenError as exc:
                if i == 0 and exc.code in FALLBACK_CODES and len(candidates) > 1:
                    first_error = exc
                    continue
                if first_error is not None:
                    raise first_error from exc  # the fallback failed too: report the original problem
                raise
        else:
            raise first_error or ImageGenError("No image service is available.", "no_keys", 400)
    finally:
        if own_client:
            await client.aclose()

    from steer.documents.service import ingest_document

    data, ext, mime, width, height = _as_png_or_jpeg(data)
    name = re.sub(r"[^A-Za-z0-9 _-]+", "", prompt)[:50].strip().replace(" ", "_") or "image"
    doc = await ingest_document(s, user_id, f"{name}{ext}", data, mime_type=mime)
    row = GeneratedImage(user_id=user_id, document_id=doc.id, model=used, prompt=prompt, width=width, height=height, seed=0,
                         licence=MODELS[used]["licence"])
    s.add(row)
    await s.flush()
    return row


async def list_images(s, user_id: str, limit: int = 50) -> list[GeneratedImage]:
    q = select(GeneratedImage).where(GeneratedImage.user_id == user_id).order_by(GeneratedImage.created_at.desc()).limit(max(1, min(limit, 200)))
    return list((await s.scalars(q)).all())
