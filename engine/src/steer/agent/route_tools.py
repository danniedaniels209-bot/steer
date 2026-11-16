"""Validated tool adapters for existing authenticated feature handlers.

These call the same handlers as the manual APIs, including their ACLs, rate
limits, commits and realtime events. No HTTP request, token or loopback server
is needed. Only explicitly registered handlers/inputs can be invoked.
"""
from inspect import signature

from fastapi import HTTPException, Response
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, ConfigDict, ValidationError, create_model

from steer.auth.service import ensure_not_suspended

from .tools import Permission, ToolInputError


def register_api_tool(registry, *, name, description, engine, endpoint,
                      fields=None, body: type[BaseModel] | None = None,
                      approval=False, constants=None, covers=None):
    fields = dict(fields or {})
    body_fields = set(body.model_fields) if body else set()
    if body:
        for key, field in body.model_fields.items():
            if key in fields:
                raise ValueError(f"duplicate tool input: {key}")
            fields[key] = (field.annotation, field)
    inputs = create_model(name + "Input", __config__=ConfigDict(extra="forbid", strict=True), **fields)
    constants = dict(constants or {})
    names = set(signature(endpoint).parameters)
    supplied = set(fields) - body_fields | set(constants) | {"app", "user", "actor", "s", "session", "response"}
    if body:
        supplied.add("body")
    if names - supplied:
        raise ValueError(f"unbound parameters for {name}: {sorted(names - supplied)}")

    @registry.tool(name, description, inputs.model_json_schema(), engine=engine,
                   permission=Permission.APPROVAL if approval else Permission.AUTO)
    async def handler(args, ctx):
        await ensure_not_suspended(ctx.session, ctx.user_id)
        if approval and ctx.mode not in ("approval", "direct"):
            raise ToolInputError("this action requires the user's approval")
        try:
            values = inputs.model_validate(args).model_dump()
            kwargs = {key: value for key, value in values.items() if key not in body_fields}
            if body:
                kwargs["body"] = body.model_validate({key: values[key] for key in body_fields})
        except ValidationError as exc:
            # Do not echo rejected input (which may contain private message text).
            problems = "; ".join(".".join(map(str, e["loc"])) + ": " + e["type"] for e in exc.errors())
            raise ToolInputError("invalid tool inputs: " + problems) from None
        kwargs.update(constants)
        bound = {"app": ctx.app, "user": ctx.user_id, "actor": ctx.user_id,
                 "s": ctx.session, "session": ctx.session, "response": Response()}
        kwargs.update({key: value for key, value in bound.items() if key in names})
        try:
            result = await endpoint(**kwargs)
        except HTTPException as exc:
            raise ToolInputError(f"{exc.status_code}: {exc.detail}") from None
        if isinstance(result, Response):
            return {"ok": True}
        # Unlike HTTP response rendering, the approval/activity JSON columns do
        # not implicitly encode datetimes returned by feature handlers.
        return jsonable_encoder(result if isinstance(result, dict) else {"items": result})

    # Auditable link to the actual manual feature handlers, used by coverage tests.
    handler.feature_endpoints = tuple(covers or (endpoint,))
    handler.input_model = inputs
    return handler
