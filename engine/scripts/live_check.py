"""Opt-in real-provider smoke check. Never imported by pytest; never prints secrets.

Run from engine/: uv run python scripts/live_check.py
Missing credentials/routes count as failures, not skipped successes.
"""
from __future__ import annotations

import argparse
import asyncio
from dataclasses import replace
import json
from pathlib import Path
import tempfile
import time

from steer.app_context import AppContext
from steer.config import get_settings
from steer.llm import LLMGateway, Priority
from steer.llm.providers import load_gateway_config
from steer.plugins import load_engines


def model_overrides(values):
    result = {}
    for value in values:
        target, separator, model = value.partition("=")
        provider, colon, alias = target.partition(":")
        if not separator or not colon or alias not in {"smart", "fast", "embed"} or not model:
            raise ValueError("--model must be PROVIDER:smart|fast|embed=MODEL_ID")
        result[(provider, alias)] = model
    return result


def redact(text, config):
    for provider in config.providers.values():
        for key in provider.keys:
            if key.secret:
                text = text.replace(key.secret, "[REDACTED]")
    return text


class RecordingGateway:
    def __init__(self, gateway, rows):
        self.gateway, self.rows = gateway, rows

    async def chat(self, *args, **kwargs):
        result = await self.gateway.chat(*args, **kwargs)
        self.rows.append({"provider": result.provider, "model": result.model,
            "key_id": result.key_id, "latency_ms": result.latency_ms})
        return result


async def agent_check(gateway, settings, model, timeout):
    calls = []
    tracked = RecordingGateway(gateway, calls)
    with tempfile.TemporaryDirectory(prefix="steer-live-check-") as directory:
        temporary_settings = settings.model_copy(update={
            "database_url": "sqlite+aiosqlite:///" + str(Path(directory) / "smoke.db"),
        })
        app = AppContext.build(temporary_settings, gateway=tracked)
        try:
            await app.db.create_all()
            # Do not start scheduler, Telegram, connectors, or other background engines.
            load_engines(app, names=["tools"])
            quotation = app.registry.get("calc_quotation")
            app.registry.tools = {"calc_quotation": quotation}
            async with asyncio.timeout(timeout):
                result = await app.runtime.run(
                    "live-smoke-only", "Use calc_quotation exactly once to calculate a USD quote: "
                    "2 units of Consulting at 125 each, 10 percent discount, then 7.5 percent tax. "
                    "Call the tool; do not do arithmetic yourself. Report the returned total.",
                    model=model, tool_names=["calc_quotation"], max_steps=3,
                )
            calculations = [c for c in result.tool_calls if c["tool"] == "calc_quotation"]
            valid = result.status == "completed" and len(calculations) == 1 and not result.approvals
            if valid:
                calculation = calculations[0]["result"]
                valid = calculation.get("currency") == "USD" and calculation.get("total") == 241.88
            return {"route": "agent", "status": "PASS" if valid else "FAIL", "model": model,
                "agent_status": result.status, "quotation_tool_calls": len(calculations),
                "calls": calls, "error": result.error if result.error else (None if valid else "agent did not complete the expected quotation workflow")}
        finally:
            await app.db.dispose()


async def run(args):
    settings = get_settings()  # loads .env without printing it
    config = load_gateway_config(args.providers_file or settings.providers_file)
    overrides = model_overrides(args.model)
    config.providers = {name: replace(provider, timeout_s=min(provider.timeout_s, args.timeout))
        for name, provider in config.providers.items()}
    report = []
    gateway = LLMGateway(config)
    try:
        for provider_name in args.providers.split(","):
            provider_name = provider_name.strip()
            provider = config.providers.get(provider_name)
            for alias in ("smart", "fast", "embed"):
                configured = [t.model for t in config.routes.get(alias, []) if t.provider == provider_name]
                selected = overrides.get((provider_name, alias)) or (configured[0] if configured else None)
                row = {"provider": provider_name, "route": alias, "model": selected}
                if provider is None or not provider.keys:
                    row.update(status="FAIL", error="no keys configured; supply this provider's keys locally in .env/providers.json")
                elif selected is None:
                    row.update(status="FAIL", error="no model configured for this provider/route; add a route or pass --model")
                elif args.preflight:
                    row.update(status="READY", keys_configured=len(provider.keys))
                else:
                    started = time.perf_counter()
                    try:
                        async with asyncio.timeout(args.timeout):
                            if alias == "embed":
                                result = await gateway.embed(["STEER live smoke test"], model=f"{provider_name}:{selected}",
                                    priority=Priority.INTERACTIVE, max_wait_s=args.max_wait)
                                if len(result.vectors) != 1 or not result.vectors[0]:
                                    raise ValueError("empty embedding response")
                                row["dimensions"] = len(result.vectors[0])
                            else:
                                result = await gateway.chat([{"role": "user", "content": "Reply with the single word READY."}],
                                    model=f"{provider_name}:{selected}", priority=Priority.INTERACTIVE,
                                    max_wait_s=args.max_wait, max_tokens=32, temperature=0)
                                if not (result.content or "").strip():
                                    raise ValueError("empty chat response")
                            row.update(status="PASS", key_id=result.key_id,
                                latency_ms=round((time.perf_counter() - started) * 1000))
                    except Exception as exc:
                        row.update(status="FAIL", error=f"{type(exc).__name__}: {exc}",
                            latency_ms=round((time.perf_counter() - started) * 1000))
                report.append(row)
                print(redact(json.dumps(row), config), flush=True)

        if not args.preflight:
            try:
                if not any(provider.keys for provider in config.providers.values()):
                    raise ValueError("agent live check cannot run: no provider keys configured")
                agent = await agent_check(gateway, settings, args.agent_model, args.timeout)
            except Exception as exc:
                agent = {"route": "agent", "status": "FAIL", "error": f"{type(exc).__name__}: {exc}"}
            report.append(agent)
            print(redact(json.dumps(agent), config), flush=True)

        # Print pool usage by identifier only, never raw or partially masked key bytes.
        for provider_name, pool in gateway.pools.items():
            for key in pool.keys:
                print(redact(json.dumps({"provider": provider_name, "key_id": key.key_id,
                    "requests": key.requests, "successes": key.successes, "failures": key.failures,
                    "rate_limited": key.rate_limited}), config), flush=True)
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(redact(json.dumps(report, indent=2), config), encoding="utf-8")
        return 0 if report and all(row["status"] in {"PASS", "READY"} for row in report) else 1
    finally:
        await gateway.aclose()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--providers", default="nim,openrouter")
    parser.add_argument("--providers-file")
    parser.add_argument("--model", action="append", default=[], help="PROVIDER:ROUTE=MODEL_ID (repeatable)")
    parser.add_argument("--agent-model", default="smart")
    parser.add_argument("--timeout", type=float, default=60)
    parser.add_argument("--max-wait", type=float, default=10)
    parser.add_argument("--preflight", action="store_true", help="validate configuration without network calls")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.timeout <= 0 or args.max_wait < 0:
        parser.error("timeout must be positive and max-wait must be nonnegative")
    try:
        return asyncio.run(run(args))
    except (ValueError, OSError) as exc:
        # Configuration parse errors can quote their input; do not print raw contents.
        print(f"FAIL: configuration could not be loaded ({type(exc).__name__}); check local configuration.")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
