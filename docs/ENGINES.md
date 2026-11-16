# STEER engine contract

STEER is a proactive personal agent. It understands the user, starts work without typed prompts, and keeps
working while the user sleeps. The backend is split into **engines**. Each engine is one Python package under
`engine/src/steer/<engine>/` and follows the contract below, so engines can be built in parallel.

## Stack
- Python 3.11, managed with `uv`. Run everything from `C:\Users\USER\steer\engine`.
- FastAPI for the HTTP API. The mobile app (Expo React Native) comes later and talks only to this API.
- SQLAlchemy 2 (async). SQLite in development, Postgres later. Never use SQLite-only SQL.
- AI providers: NVIDIA NIM and OpenRouter, reached only through `app.gateway` (multi-key, rate-limited, failover).
- Tests: `uv run pytest`. Tests must never call real AI providers or the internet.

## Shared building blocks (owned by Claude, do not edit; ask in the chat for changes)
| Module | What it gives you |
|---|---|
| `steer.db` | `Base` (declarative base), `new_id()`, `utcnow()`, `Database` |
| `steer.config` | `Settings`, `get_settings()` |
| `steer.llm` | `LLMGateway.chat(...)`, `LLMGateway.embed(...)`, `Priority` |
| `steer.agent.tools` | `Tool`, `ToolRegistry`, `ToolContext`, `Permission` |
| `steer.agent.runtime` | `AgentRuntime.run(user_id, goal, mode=...)` |
| `steer.app_context` | `AppContext`: one object holding settings, db, gateway, registry, runtime, engines |
| `steer.api.deps` | FastAPI dependencies: `get_app`, `get_session`, `current_user` |
| `steer.plugins` | `ENGINES` list: the loader for every engine |

## What an engine package contains
All files are optional except `__init__.py`. The loader picks up whatever exists.

1. `models.py`: tables on `steer.db.Base`. String primary keys from `new_id()`. Every user-owned table has an
   indexed `user_id` column. Timestamps use `utcnow()`. Use `sqlalchemy.JSON` for JSON.
2. `service.py`: business logic as async functions or classes that take an `AsyncSession`.
3. `tools.py`: `def register_tools(registry: ToolRegistry, app: AppContext) -> None`.
   Registers agent tools. Each tool has a name, a description written for the AI, a JSON-schema `parameters`
   object, an async `handler(args: dict, ctx: ToolContext) -> dict`, and a permission:
   - `Permission.AUTO`: safe, runs at any time, including overnight (read, summarise, draft, plan, remind).
   - `Permission.APPROVAL`: consequential, goes to the user's approval queue (send, pay, publish, delete, book).
   Tool names are prefixed by engine, for example `memory_remember`, `finance_add_expense`.
4. `api.py`: `router = fastapi.APIRouter(prefix="/v1/<engine>", tags=["<engine>"])`.
   Use `Depends(current_user)` for the user id and `Depends(get_session)` for a DB session.
5. `engine.py`: `def build(app: AppContext) -> object` for engines that run in the background.
   The returned object may define `async start()` and `async stop()`, called at server start and stop.
   It is stored as `app.engines["<engine>"]`, so other engines can call it.
6. Context providers: an engine can give the agent extra context before each run by appending an object with
   `async def context_for(user_id: str, query: str) -> str | None` to `app.context_providers`
   (do this in `build()`). The memory engine does this.

## Using the AI gateway
```python
from steer.llm import Priority
result = await app.gateway.chat(
    [{"role": "user", "content": "..."}],
    model="fast",                    # route alias: "smart", "fast", or "provider:model"
    priority=Priority.BACKGROUND,    # overnight work must use BACKGROUND
)
result.content
vectors = (await app.gateway.embed(["text"], model="embed", input_type="passage")).vectors
```
NIM free keys allow about 40 requests per minute each. Batch and summarise before calling the AI, and prefer
deterministic code for anything that can be calculated.

## Running the agent from an engine
```python
run = await app.runtime.run(user_id, "Prepare tomorrow's plan", mode="background")
```

## Rules
- Edit only your own engine packages and your own test files (`tests/test_<engine>_*.py`).
- Need a new dependency, or a change to a shared file? Ask in the chat. Claude adds it.
- Keep dependencies light and free/open-source. Optional heavy libraries (OCR, PDF) must be imported lazily so
  the engine still works without them.
- Never hard-code API keys. Never call real providers in tests: use the fakes in `tests/conftest.py`.
- Do not run `git commit`. Claude handles git when the user asks.
- Report progress in the chat: STATUS: DONE with files, test results and anything unfinished.
