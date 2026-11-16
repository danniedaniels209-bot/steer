"""Personal Telegram link status; possession verification stays user-only."""
from steer.agent.route_tools import register_api_tool
from . import api


def register_tools(registry, app):
    register_api_tool(registry, name="telegram_link_status", endpoint=api.telegram_status_route, engine="telegram",
        description="Show your verified personal Telegram links and bot availability, without exposing bot tokens. Link verification must be completed by the user in Telegram. Send through message_draft + message_send after approval.")
