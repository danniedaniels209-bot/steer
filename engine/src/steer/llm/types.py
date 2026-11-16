"""Shared types for the LLM gateway."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any


class Priority(str, Enum):
    """Interactive calls (the user is waiting) may use every token in a key's budget.
    Background calls (overnight work) must leave a reserve for interactive calls."""

    INTERACTIVE = "interactive"
    BACKGROUND = "background"


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: dict[str, Any]
    raw_arguments: str

    def to_message(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "type": "function",
            "function": {"name": self.name, "arguments": self.raw_arguments},
        }


@dataclass
class ChatResult:
    content: str | None
    tool_calls: list[ToolCall]
    finish_reason: str | None
    usage: dict[str, Any]
    provider: str
    model: str
    key_id: str
    latency_ms: int
    raw: dict[str, Any] = field(repr=False, default_factory=dict)

    def assistant_message(self) -> dict[str, Any]:
        msg: dict[str, Any] = {"role": "assistant", "content": self.content or ""}
        if self.tool_calls:
            msg["tool_calls"] = [tc.to_message() for tc in self.tool_calls]
        return msg


@dataclass
class EmbedResult:
    vectors: list[list[float]]
    provider: str
    model: str
    key_id: str
    usage: dict[str, Any] = field(default_factory=dict)


@dataclass
class Attempt:
    provider: str
    model: str
    key_id: str | None
    outcome: str
    status_code: int | None = None
    detail: str = ""


class LLMError(Exception):
    pass


class NoKeyAvailable(LLMError):
    """No key for a provider could be used within the wait limit."""


class AllProvidersFailed(LLMError):
    def __init__(self, attempts: list[Attempt]) -> None:
        self.attempts = attempts
        lines = "; ".join(
            f"{a.provider}/{a.model} key={a.key_id} -> {a.outcome}"
            + (f" ({a.status_code})" if a.status_code else "")
            + (f": {a.detail}" if a.detail else "")
            for a in attempts
        )
        self.code, self.user_message = classify_failure(attempts)
        super().__init__(f"All LLM targets failed: {lines or 'no targets configured'}")


# Error codes the app shows to the user. Order = which cause wins when attempts failed for different reasons.
ERROR_MESSAGES: dict[str, str] = {
    "no_internet": "No internet connection: STEER couldn't reach any AI provider. Check your connection and try again.",
    "usage_limit": "AI usage limit reached: your keys are out of credits or over their plan's quota. Add credits, add another key in Me › My AI keys, or try again later.",
    "rate_limited": "Rate limit reached: the AI provider is getting too many requests from your keys right now. STEER will retry; you can also try again in about a minute or add another key.",
    "keys_rejected": "Your AI key was rejected (invalid, expired or revoked). Check it in Me › My AI keys.",
    "model_unavailable": "The chosen model isn't available on your provider. Check the model ID in Me › AI preferences.",
    "provider_down": "The AI provider is having problems right now. Try again in a few minutes.",
    "no_keys": "You need your own AI key to use STEER. Add a free NVIDIA or OpenRouter key in Me › My AI keys (there's a step-by-step guide there).",
    "unknown": "STEER couldn't get an answer from the AI. Try again.",
}

_QUOTA_WORDS = ("quota", "credit", "insufficient", "billing", "exceeded your current", "payment required", "limit reached", "usage limit")


def classify_failure(attempts: list[Attempt]) -> tuple[str, str]:
    """Turn raw provider attempts into one user-facing error code and message."""
    if not attempts:
        return "no_keys", ERROR_MESSAGES["no_keys"]
    seen: set[str] = set()
    for a in attempts:
        detail = (a.detail or "").lower()
        if a.outcome == "network error":
            seen.add("no_internet")
        elif a.status_code == 402 or a.outcome == "key out of credits" or (a.status_code == 429 and any(w in detail for w in _QUOTA_WORDS)):
            seen.add("usage_limit")
        elif a.status_code == 429 or a.outcome in ("rate limited", "no key available"):
            seen.add("rate_limited")
        elif a.status_code in (401, 403) or a.outcome == "key rejected":
            seen.add("keys_rejected")
        elif a.status_code in (400, 404, 422) or a.outcome == "request rejected":
            seen.add("model_unavailable")
        elif (a.status_code or 0) >= 500 or a.outcome in ("server error", "provider error", "invalid JSON"):
            seen.add("provider_down")
        elif a.outcome in ("provider not configured",) or any(w in (a.outcome or "") + (a.detail or "") for w in ("own keys only", "your own keys")):
            seen.add("no_keys")
    # Every attempt was a network error -> genuinely offline. Mixed causes: the most actionable wins.
    if seen == {"no_internet"}:
        return "no_internet", ERROR_MESSAGES["no_internet"]
    for code in ("usage_limit", "rate_limited", "keys_rejected", "model_unavailable", "provider_down", "no_internet", "no_keys"):
        if code in seen:
            return code, ERROR_MESSAGES[code]
    return "unknown", ERROR_MESSAGES["unknown"]
