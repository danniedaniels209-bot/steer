from __future__ import annotations

from functools import wraps

from steer.agent.tools import ToolContext, ToolInputError, ToolRegistry

from .service import ConnectorError


def _wrap(fn):
    @wraps(fn)
    async def inner(args, ctx: ToolContext):
        try:
            return await fn(args, ctx.app.engines["connectors"])
        except ConnectorError as exc:
            raise ToolInputError(str(exc)) from exc
        except (KeyError, IndexError, TypeError) as exc:
            raise ToolInputError(f"unexpected response shape: {exc}") from exc

    return inner


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": required}, engine="connectors")

    @tool("fx_convert", "Convert money between currencies using central-bank rates (ISO codes like USD, EUR, NGN, KES, GBP). Optional date YYYY-MM-DD for historical rates.",
          {"amount": {"type": "number"}, "from_currency": {"type": "string"}, "to_currency": {"type": "string"}, "date": {"type": "string"}}, ["amount", "from_currency", "to_currency"])
    @_wrap
    async def fx_convert(a, c):
        return await c.fx_convert(float(a["amount"]), a["from_currency"], a["to_currency"], a.get("date"))

    @tool("weather_forecast", "Current weather and a daily forecast (up to 7 days) for a place name. Use for travel, outdoor work and planning.",
          {"place": {"type": "string"}, "days": {"type": "integer", "minimum": 1, "maximum": 7}}, ["place"])
    @_wrap
    async def weather_forecast(a, c):
        return await c.weather(a["place"], int(a.get("days", 3)))

    @tool("wikipedia_summary", "Short encyclopedia summary of a topic, person, place or concept.",
          {"topic": {"type": "string"}, "lang": {"type": "string", "pattern": "^[a-z]{2,3}(-[a-z]{2,8})?$", "description": "language code like en, fr, yo; default en"}}, ["topic"])
    @_wrap
    async def wikipedia_summary(a, c):
        return await c.wikipedia(a["topic"], a.get("lang", "en"))

    @tool("research_papers", "Search academic papers (title, authors, year, venue, citations, open-access PDF link when available).",
          {"query": {"type": "string"}, "limit": {"type": "integer", "minimum": 1, "maximum": 25}}, ["query"])
    @_wrap
    async def research_papers(a, c):
        return await c.papers(a["query"], int(a.get("limit", 5)))

    @tool("verify_doi", "Look up and verify a citation by DOI. Returns authoritative title, authors, year and journal.",
          {"doi": {"type": "string"}}, ["doi"])
    @_wrap
    async def verify_doi(a, c):
        return await c.doi(a["doi"])

    @tool("book_search", "Search books by title, author or subject (reading lists, textbooks, ISBN lookup).",
          {"query": {"type": "string"}, "limit": {"type": "integer", "minimum": 1, "maximum": 20}}, ["query"])
    @_wrap
    async def book_search(a, c):
        return await c.books(a["query"], int(a.get("limit", 5)))

    @tool("public_holidays", "Public holidays for a country (ISO 2-letter code) and year. Use when planning deadlines, travel or work schedules.",
          {"country_code": {"type": "string"}, "year": {"type": "integer"}}, ["country_code", "year"])
    @_wrap
    async def public_holidays(a, c):
        return await c.holidays(a["country_code"], int(a["year"]))

    @tool("country_info", "Facts about a country: capital, currency, languages, time zones, dial code, population.",
          {"name_or_code": {"type": "string"}}, ["name_or_code"])
    @_wrap
    async def country_info(a, c):
        return await c.country(a["name_or_code"])
