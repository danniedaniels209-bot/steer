"""Agent tools: what the agent can do, and whether it may do it without asking.

AUTO tools run immediately, including overnight. APPROVAL tools never run directly: the agent's
request goes into the user's approval queue, and the tool runs only after the user approves it.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from enum import Enum
from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from steer.app_context import AppContext


class Permission(str, Enum):
    AUTO = "auto"
    APPROVAL = "approval"


@dataclass
class ToolContext:
    user_id: str
    session: AsyncSession
    run_id: str | None
    mode: str  # "interactive" | "background" | "approval" | "direct" (the user ran the tool themselves)
    app: "AppContext | None" = None


Handler = Callable[[dict[str, Any], ToolContext], Awaitable[dict[str, Any]]]


class ToolInputError(ValueError):
    """Raised by a handler when the arguments are invalid. The message is shown to the agent."""


@dataclass
class Tool:
    name: str
    description: str
    parameters: dict[str, Any]
    handler: Handler
    permission: Permission = Permission.AUTO
    engine: str = "core"
    # One-line summary for the approval queue, built from the arguments.
    summarize: Callable[[dict[str, Any]], str] | None = None

    def openai_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {"name": self.name, "description": self.description, "parameters": self.parameters},
        }

    def describe_call(self, args: dict[str, Any]) -> str:
        if self.summarize:
            try:
                return self.summarize(args)
            except Exception:  # noqa: BLE001 - a summary must never break the agent
                pass
        return f"{self.name}({', '.join(f'{k}={v!r}' for k, v in list(args.items())[:4])})"

    def validate(self, args: dict[str, Any]) -> None:
        missing = [k for k in self.parameters.get("required", []) if k not in args]
        if missing:
            raise ToolInputError(f"missing required argument(s): {', '.join(missing)}")


@dataclass
class ToolRegistry:
    tools: dict[str, Tool] = field(default_factory=dict)

    def register(self, tool: Tool) -> Tool:
        if tool.name in self.tools:
            raise ValueError(f"tool '{tool.name}' is already registered")
        self.tools[tool.name] = tool
        return tool

    def tool(
        self,
        name: str,
        description: str,
        parameters: dict[str, Any] | None = None,
        permission: Permission = Permission.AUTO,
        engine: str = "core",
        summarize: Callable[[dict[str, Any]], str] | None = None,
    ):
        """Decorator form: @registry.tool("name", "description", {...json schema...})."""

        def deco(fn: Handler) -> Handler:
            self.register(
                Tool(
                    name=name,
                    description=description,
                    parameters=parameters or {"type": "object", "properties": {}},
                    handler=fn,
                    permission=permission,
                    engine=engine,
                    summarize=summarize,
                )
            )
            return fn

        return deco

    def get(self, name: str) -> Tool | None:
        return self.tools.get(name)

    def names(self) -> list[str]:
        return sorted(self.tools)

    def openai_tools(self, names: list[str] | None = None) -> list[dict[str, Any]]:
        selected = self.tools.values() if names is None else [self.tools[n] for n in names if n in self.tools]
        return [t.openai_schema() for t in selected]
