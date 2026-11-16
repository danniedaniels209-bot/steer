"""Read-only channel metadata with the same workspace management checks as settings."""
from pydantic import Field

from steer.agent.route_tools import register_api_tool
from . import api


def register_tools(registry, app):
    fields = {"workspace_id": (str, Field(min_length=1, max_length=64))}
    register_api_tool(registry, name="support_channel_status", endpoint=api.listing, engine="support_channels",
        description="Read a managed support workspace's WhatsApp/Telegram channel status, without credentials. Connecting channels stays user-only.", fields=fields)
    register_api_tool(registry, name="support_channel_deliveries", endpoint=api.delivery_status, engine="support_channels",
        description="Read delivery status for a managed support workspace's channels.",
        fields={**fields, "limit": (int, Field(default=50, ge=1, le=100))})
