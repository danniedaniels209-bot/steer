"""Inspect delivery outcomes without retrying an uncertain external send."""
from pydantic import Field

from steer.agent.route_tools import register_api_tool
from . import api


def register_tools(registry, app):
    for name, endpoint, desc, fields, approval in [
        ("outbound_deliveries", api.list_deliveries, "List your real email/Telegram delivery queue and outcomes.",
         {"limit": (int, Field(default=50, ge=1, le=100))}, False),
        ("outbound_delivery", api.get_delivery, "Check a delivery's real pending/sent/failed/unknown outcome. Never automatically resend an unknown result.",
         {"delivery_id": (str, Field(min_length=1, max_length=64))}, False),
        ("outbound_cancel", api.cancel_delivery, "Cancel a still-pending delivery after approval. A started send cannot be undone.",
         {"delivery_id": (str, Field(min_length=1, max_length=64))}, True),
    ]:
        register_api_tool(registry, name=name, endpoint=endpoint, description=desc, engine="outbound", fields=fields, approval=approval)
