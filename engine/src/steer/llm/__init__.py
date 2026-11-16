"""STEER's AI gateway (NVIDIA NIM + OpenRouter, multiple keys, rotation, failover)."""

from .gateway import LLMGateway
from .providers import GatewayConfig, ProviderConfig, RouteTarget, load_gateway_config
from .userkeys import KNOWN_PROVIDERS, UserKey
from .types import (
    AllProvidersFailed,
    ChatResult,
    EmbedResult,
    LLMError,
    NoKeyAvailable,
    Priority,
    ToolCall,
)

__all__ = [
    "AllProvidersFailed",
    "ChatResult",
    "EmbedResult",
    "GatewayConfig",
    "KNOWN_PROVIDERS",
    "UserKey",
    "LLMError",
    "LLMGateway",
    "NoKeyAvailable",
    "Priority",
    "ProviderConfig",
    "RouteTarget",
    "ToolCall",
    "load_gateway_config",
]
