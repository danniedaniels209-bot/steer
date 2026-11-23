from __future__ import annotations

from steer.agent.tools import ToolContext, ToolInputError, ToolRegistry

from . import service as svc


def register_tools(registry: ToolRegistry, app) -> None:
    @registry.tool(
        "image_generate",
        "Create a new image from a description (FLUX on NVIDIA by default; recraft-v4.1-flash on OpenRouter gives clean flat diagrams and icons while available): illustrations for notes and worksheets, diagrams-style art, "
        "posters, social posts, product mock-ups. Write a clear, visual description (subject, style, colours, composition). "
        "Only use this when the person asked for an image, picture, illustration, logo, poster or similar. "
        "Text inside images is often misspelled, so avoid asking for words. The image is saved to Documents; put it in a PDF/Word "
        "file with ![caption](document:<id>), or create images directly inside a document with ![caption](generate: <description>).",
        {"type": "object", "properties": {
            "prompt": {"type": "string"},
            "size": {"type": "string", "enum": list(svc.SIZES)},
            "model": {"type": "string", "enum": list(svc.MODELS)}},
         "required": ["prompt"]},
        engine="imagegen",
    )
    async def image_generate(args, ctx: ToolContext):
        from steer.agent.request_intent import asked_for_images

        if not asked_for_images():
            raise ToolInputError("The person did not ask for an image. Do not create one; continue without it.")
        try:
            row = await svc.generate(ctx.app, ctx.session, ctx.user_id, args["prompt"], model=args.get("model"),
                                     size=args.get("size", "square"))
        except svc.ImageGenError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"image": row.to_dict(), "note": "Tell the user the image is ready, saved to Documents, and give its download link."}

    @registry.tool(
        "images_list",
        "List the images STEER has generated for the user, newest first (each is also saved in Documents).",
        {"type": "object", "properties": {"limit": {"type": "integer", "minimum": 1, "maximum": 200}}},
        engine="imagegen",
    )
    async def images_list(args, ctx: ToolContext):
        rows = await svc.list_images(ctx.session, ctx.user_id, int(args.get("limit", 20)))
        return {"images": [r.to_dict() for r in rows]}

    @registry.tool(
        "images_options",
        "Check which image generation models and sizes this user can use right now, along with licences.",
        {"type": "object", "properties": {}},
        engine="imagegen",
    )
    async def images_options(args, ctx: ToolContext):
        models = await svc.available_models(ctx.app, ctx.user_id)
        return {
            "default_model": svc.DEFAULT_MODEL,
            "models": {
                k: {
                    "licence": v["licence"],
                    "default_steps": v["steps"],
                    **({"access": v["access"], "free_until": v["free_until"]} if "access" in v else {}),
                }
                for k, v in models.items()
            },
            "sizes": {k: {"width": w, "height": h} for k, (w, h) in svc.SIZES.items()},
        }
