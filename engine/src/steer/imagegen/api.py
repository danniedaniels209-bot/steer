"""Image generation API (NVIDIA or OpenRouter, any image model the person chooses, always with their own key).

POST /v1/images/generate   {"prompt", "size": square|portrait|landscape|wide, "model"?: "provider:model-id" or a model ID, "steps"?}
GET  /v1/images             my generated images (each is also in Documents; download via the documents API)
GET  /v1/images/options     known models, sizes, the two providers (with suggested IDs), and this account's saved choice
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session

from . import service as svc

router = APIRouter(prefix="/v1/images", tags=["images"])


class GenIn(BaseModel):
    prompt: str = Field(max_length=svc.MAX_PROMPT)
    size: str = "square"
    model: str | None = None
    steps: int | None = None
    seed: int | None = None  # ignored: the image services no longer accept a seed
    cfg_scale: float | None = None


@router.get("/options")
async def options(app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    models = await svc.available_models(app, user)
    providers = await svc.provider_options(app, user)
    from steer.llm.prefs import get_prefs

    p = await get_prefs(s, user)
    return {"default_model": svc.DEFAULT_MODEL,
            "models": {k: {"licence": v["licence"], "default_steps": v["steps"]} for k, v in models.items()},
            "providers": providers,
            "preferences": {"provider": p.image_provider if p else None,
                            "models": dict(p.image_models or {}) if p else {},
                            "keys": dict(p.image_keys or {}) if p else {},
                            "fallback": True if p is None or p.image_fallback is None else bool(p.image_fallback)},
            "sizes": {k: {"width": w, "height": h} for k, (w, h) in svc.SIZES.items()}}


@router.post("/generate", status_code=201)
async def generate(body: GenIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await svc.generate(app, s, user, body.prompt, model=body.model, size=body.size, steps=body.steps, seed=body.seed, cfg_scale=body.cfg_scale)
    except svc.ImageGenError as exc:
        raise HTTPException(exc.status, {"code": exc.code, "message": str(exc)}) from exc
    await s.commit()
    return row.to_dict()


@router.get("")
async def mine(limit: int = 50, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [r.to_dict() for r in await svc.list_images(s, user, limit)]
