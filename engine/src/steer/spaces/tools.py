from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError

from steer.agent.tools import Permission, ToolInputError
from . import service


def register_tools(registry, app):
    def tool(name, description, properties, required=(), **kwargs):
        register = registry.tool(name, description, {"type": "object", "properties": properties,
            "required": list(required), "additionalProperties": False}, engine="spaces", **kwargs)

        def decorate(handler):
            async def encoded(args, ctx):
                return jsonable_encoder(await handler(args, ctx))
            return register(encoded)
        return decorate

    @tool("spaces_list", "List the teams/families this user belongs to.", {})
    async def list_spaces(args, ctx):
        return {"spaces": await service.listing(ctx.session, ctx.user_id)}

    @tool("spaces_items_list", "Read shared tasks, chores, groceries or bills in a space this user belongs to.",
        {"space_id": {"type": "string"}, "kind": {"type": "string", "enum": ["task", "chore", "grocery", "bill"]}}, ["space_id"])
    async def list_items(args, ctx):
        try:
            return await service.items(ctx.session, ctx.user_id, args["space_id"], kind=args.get("kind"))
        except HTTPException as exc:
            raise ToolInputError(str(exc.detail)) from None

    @tool("spaces_item_create", "Add a shared task/chore/grocery/bill after approval. A bill records an obligation; it does not move money.",
        {"space_id": {"type": "string"}, "item": service.ItemData.model_json_schema()}, ["space_id", "item"],
        permission=Permission.APPROVAL, summarize=lambda args: "Add a shared space item")
    async def create_item(args, ctx):
        try:
            data = service.ItemData.model_validate(args["item"])
            row = await service.create_item(ctx.session, ctx.user_id, args["space_id"], data)
            return service.item_dict(row)
        except HTTPException as exc:
            raise ToolInputError(str(exc.detail)) from None
        except (ValidationError, KeyError):
            raise ToolInputError("invalid shared item fields") from None

    @tool("spaces_item_update", "Edit selected shared item fields after approval. Get its current version first; stale edits are refused.",
        {"space_id": {"type": "string"}, "item_id": {"type": "string"}, "expected_version": {"type": "integer", "minimum": 1},
         "item": service.ItemPatch.model_json_schema()}, ["space_id", "item_id", "expected_version", "item"],
        permission=Permission.APPROVAL, summarize=lambda args: "Edit a shared space item")
    async def update_item(args, ctx):
        try:
            row = await service.update_item(ctx.session, ctx.user_id, args["space_id"], args["item_id"],
                service.ItemPatch.model_validate(args["item"]), args["expected_version"])
            return service.item_dict(row)
        except HTTPException as exc:
            raise ToolInputError(str(exc.detail)) from None
        except (ValidationError, KeyError):
            raise ToolInputError("invalid shared item fields") from None

    @tool("spaces_item_delete", "Delete a shared item after approval. Restricted to its creator or a space administrator.",
        {"space_id": {"type": "string"}, "item_id": {"type": "string"}, "expected_version": {"type": "integer", "minimum": 1}},
        ["space_id", "item_id", "expected_version"], permission=Permission.APPROVAL,
        summarize=lambda args: "Delete a shared space item")
    async def delete_item(args, ctx):
        try:
            return service.item_dict(await service.delete_item(ctx.session, ctx.user_id, args["space_id"],
                args["item_id"], args["expected_version"]))
        except HTTPException as exc:
            raise ToolInputError(str(exc.detail)) from None
