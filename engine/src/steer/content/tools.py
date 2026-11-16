from __future__ import annotations

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.db import utcnow

from . import service as s

PLATFORMS = sorted(set(s.LIMITS) | set(s.HASHTAG_LIMITS))


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=(), **kw):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="content", **kw)

    @tool("content_voice_get", "The user's saved writing voice (tone, audience, phrases to use/avoid, samples).", {})
    async def content_voice_get(a, ctx: ToolContext):
        v = await s.get_voice(ctx.session, ctx.user_id)
        return {"voice": v.to_dict() if v else None}

    @tool("content_voice_update", "Update the user's writing voice from what they told you, or add an approved sample of their writing.", {"tone": {"type": "string"}, "audience": {"type": "string"}, "language": {"type": "string"}, "use_phrases": {"type": "array", "items": {"type": "string"}}, "avoid_phrases": {"type": "array", "items": {"type": "string"}}, "add_sample": {"type": "string"}})
    async def content_voice_update(a, ctx: ToolContext):
        return {"voice": (await s.update_voice(ctx.session, ctx.user_id, a)).to_dict()}

    @tool(
        "content_draft",
        "Write content in the user's voice and save it as a draft: social posts, captions, video scripts, blog posts, newsletters, product listings, ads, bios. Platform limits are enforced. Never invent facts; missing details become [PLACEHOLDER].",
        {"kind": {"type": "string", "enum": sorted(s.KINDS)}, "platform": {"type": "string", "enum": PLATFORMS}, "brief": {"type": "string"}, "variants": {"type": "integer", "minimum": 1, "maximum": 3}},
        ["kind", "brief"],
    )
    async def content_draft(a, ctx: ToolContext):
        items = await s.draft(ctx.app, ctx.session, ctx.user_id, kind=a["kind"], platform=a.get("platform"), brief=a["brief"], mode=ctx.mode, variants=a.get("variants", 1))
        return {"drafts": [i.to_dict() for i in items]}

    @tool("content_repurpose", "Rewrite an existing content item for other platforms, keeping its facts.", {"item_id": {"type": "string"}, "platforms": {"type": "array", "items": {"type": "string", "enum": PLATFORMS}}}, ["item_id", "platforms"])
    async def content_repurpose(a, ctx: ToolContext):
        return {"drafts": [i.to_dict() for i in await s.repurpose(ctx.app, ctx.session, ctx.user_id, a["item_id"], a["platforms"], ctx.mode)]}

    @tool("content_split_thread", "Split long text into numbered parts that fit a per-post character limit (default 280 for X).", {"text": {"type": "string"}, "per_post": {"type": "integer"}}, ["text"])
    async def content_split_thread(a, ctx: ToolContext):
        parts = s.split_thread(a["text"], int(a.get("per_post", 280)))
        return {"parts": parts, "count": len(parts)}

    @tool("content_list", "List the user's content items (drafts, approved, scheduled, published).", {"status": {"type": "string"}, "platform": {"type": "string"}, "limit": {"type": "integer"}})
    async def content_list(a, ctx: ToolContext):
        return {"items": [i.to_dict() for i in await s.list_items(ctx.session, ctx.user_id, a.get("status"), a.get("platform"), int(a.get("limit", 20)))]}

    @tool("content_update", "Edit a content item's body, title or hashtags, or mark it approved or discarded.", {"item_id": {"type": "string"}, "body": {"type": "string"}, "title": {"type": "string"}, "hashtags": {"type": "array", "items": {"type": "string"}}, "status": {"type": "string", "enum": ["draft", "approved", "discarded"]}}, ["item_id"])
    async def content_update(a, ctx: ToolContext):
        data = {k: v for k, v in a.items() if k != "item_id"}
        return {"item": (await s.update_item(ctx.session, ctx.user_id, a["item_id"], data)).to_dict()}

    @tool(
        "content_plan_calendar",
        "Plan a posting calendar: rotating topics across weekdays and platforms for 1-12 weeks. Set save=true to create placeholder items you can fill later with content_draft.",
        {"start": {"type": "string", "description": "YYYY-MM-DD"}, "weeks": {"type": "integer"}, "posts_per_week": {"type": "integer"}, "weekdays": {"type": "array", "items": {"type": "string"}}, "topics": {"type": "array", "items": {"type": "string"}}, "platforms": {"type": "array", "items": {"type": "string"}}, "post_time": {"type": "string", "description": "HH:MM"}, "save": {"type": "boolean"}},
        ["start", "weeks", "posts_per_week", "topics"],
    )
    async def content_plan_calendar(a, ctx: ToolContext):
        slots = s.plan_calendar(a["start"], a["weeks"], a["posts_per_week"], a.get("weekdays"), a["topics"], a.get("platforms") or [], a.get("post_time", "09:00"))
        saved = await s.schedule_slots(ctx.session, ctx.user_id, slots) if a.get("save") else []
        return {"slots": slots, "saved_item_ids": [i.id for i in saved]}

    @tool("content_find_images", "Find free, openly licensed photos for a post (Openverse by default; Pexels/Unsplash if configured). Always keep the credit and licence.", {"query": {"type": "string"}, "limit": {"type": "integer"}}, ["query"])
    async def content_find_images(a, ctx: ToolContext):
        return await s.find_images(a["query"], int(a.get("limit", 6)))

    @tool(
        "content_publish",
        "Publish an approved content item. Always waits for the user's approval. Direct posting to social networks is not connected yet; this records it as published so the user can post it.",
        {"item_id": {"type": "string"}, "reason": {"type": "string"}},
        ["item_id"],
        permission=Permission.APPROVAL,
        summarize=lambda a: f"Publish content item {a.get('item_id')}",
    )
    async def content_publish(a, ctx: ToolContext):
        it = await s.get_item(ctx.session, ctx.user_id, a["item_id"])
        if it is None:
            raise ToolInputError("content item not found")
        if it.status == "discarded":
            raise ToolInputError("this item was discarded")
        it.status = "published"
        it.meta = {**(it.meta or {}), "published_at": utcnow().isoformat(), "channel": "manual"}
        return {"item": it.to_dict(), "note": "Marked as published. Copy the text into the app to post it; direct posting comes later."}
