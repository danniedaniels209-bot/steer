"""Free, key-less public APIs wrapped as small async functions. Each returns a plain dict.

Sources and terms (verified 2026-11-13 unless noted):
- Frankfurter: central-bank FX rates, free, no key.                https://www.frankfurter.app/docs/
- Open-Meteo: weather, free for non-commercial use (check before launch). https://open-meteo.com/en/docs
- Wikipedia REST: summaries, free, needs a User-Agent.             https://www.mediawiki.org/wiki/API:REST_API
- OpenAlex: papers, free key raises limits (OPENALEX_API_KEY).    https://developers.openalex.org/
- Crossref: DOI metadata, free, polite pool with mailto.          https://api.crossref.org/
- Open Library: books, free.                                       https://openlibrary.org/dev/docs/api/search
- Nager.Date: public holidays, free.                              https://date.nager.at/Api
- REST Countries: country facts, free.                            https://restcountries.com/
"""

from __future__ import annotations

import os
from typing import Any

import httpx

UA = "STEER-agent/0.1 (personal assistant; contact via app)"


class ConnectorError(Exception):
    pass


MAX_REPLY_BYTES = 2_000_000
LANG_RE = __import__("re").compile(r"^[a-z]{2,3}(-[a-z]{2,8})?$")


def _seg(value: str) -> str:
    """One URL path segment: nothing in it can change the path or query (no '/', '?', '#', '..')."""
    from urllib.parse import quote

    return quote(value, safe="")


class Connectors:
    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        if client is None:
            from steer.search.safe_net import safe_transport

            client = httpx.AsyncClient(headers={"User-Agent": UA}, timeout=20, follow_redirects=True, transport=safe_transport())
        self.client = client

    async def _get(self, url: str, **params) -> Any:
        import json as _json

        try:
            async with self.client.stream("GET", url, params={k: v for k, v in params.items() if v is not None}) as r:
                chunks, size = [], 0
                async for chunk in r.aiter_bytes():
                    size += len(chunk)
                    if size > MAX_REPLY_BYTES:
                        raise ConnectorError("the service sent too much data")
                    chunks.append(chunk)
                body = b"".join(chunks)
                status = r.status_code
        except httpx.HTTPError as exc:
            raise ConnectorError(f"request failed: {type(exc).__name__}") from exc
        if status >= 400:
            raise ConnectorError(f"HTTP {status} from {url.split('/')[2]}")
        try:
            return _json.loads(body)
        except ValueError as exc:
            raise ConnectorError("response was not JSON") from exc

    # ---- money ----
    async def fx_convert(self, amount: float, from_currency: str, to_currency: str, date: str | None = None) -> dict:
        base = from_currency.upper()
        quote = to_currency.upper()
        if base == quote:
            return {"amount": amount, "from": base, "to": quote, "rate": 1.0, "result": amount, "date": date}
        path = date or "latest"
        data = await self._get(f"https://api.frankfurter.app/{path}", amount=amount, **{"from": base, "to": quote})
        rate = data["rates"][quote]
        return {"amount": amount, "from": base, "to": quote, "rate": rate / amount if amount else None, "result": rate, "date": data.get("date"), "source": "frankfurter.app (ECB)"}

    async def fx_rates(self, base: str = "USD", symbols: list[str] | None = None) -> dict:
        data = await self._get("https://api.frankfurter.app/latest", base=base.upper(), symbols=",".join(s.upper() for s in symbols) if symbols else None)
        return {"base": data["base"], "date": data["date"], "rates": data["rates"], "source": "frankfurter.app (ECB)"}

    # ---- weather ----
    async def geocode(self, place: str) -> dict:
        data = await self._get("https://geocoding-api.open-meteo.com/v1/search", name=place, count=1, language="en", format="json")
        hits = data.get("results") or []
        if not hits:
            raise ConnectorError(f"place not found: {place}")
        h = hits[0]
        return {"name": h["name"], "country": h.get("country"), "admin": h.get("admin1"), "lat": h["latitude"], "lon": h["longitude"], "timezone": h.get("timezone")}

    async def weather(self, place: str, days: int = 3) -> dict:
        loc = await self.geocode(place)
        data = await self._get(
            "https://api.open-meteo.com/v1/forecast",
            latitude=loc["lat"], longitude=loc["lon"], timezone="auto", forecast_days=min(max(days, 1), 7),
            current="temperature_2m,precipitation,weather_code,wind_speed_10m",
            daily="weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
        )
        daily = data.get("daily", {})
        out_days = []
        for i, d in enumerate(daily.get("time", [])):
            out_days.append({
                "date": d,
                "summary": WMO.get(daily["weather_code"][i], "unknown"),
                "temp_max_c": daily["temperature_2m_max"][i],
                "temp_min_c": daily["temperature_2m_min"][i],
                "rain_mm": daily["precipitation_sum"][i],
                "rain_chance_pct": daily.get("precipitation_probability_max", [None] * 99)[i],
                "wind_max_kmh": daily["wind_speed_10m_max"][i],
            })
        cur = data.get("current", {})
        return {
            "location": loc,
            "now": {"temp_c": cur.get("temperature_2m"), "summary": WMO.get(cur.get("weather_code"), "unknown"), "wind_kmh": cur.get("wind_speed_10m"), "precipitation_mm": cur.get("precipitation")},
            "days": out_days,
            "source": "open-meteo.com (non-commercial licence; verify before commercial launch)",
        }

    # ---- knowledge ----
    async def wikipedia(self, topic: str, lang: str = "en") -> dict:
        lang = (lang or "en").strip().lower()
        if not LANG_RE.match(lang):
            raise ConnectorError("language must be a code like en, fr, yo or pt-br")
        title = topic.strip().replace(" ", "_")[:250]
        if not title:
            raise ConnectorError("give a topic")
        data = await self._get(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{_seg(title)}")
        return {"title": data.get("title"), "summary": data.get("extract"), "url": (data.get("content_urls") or {}).get("desktop", {}).get("page"), "type": data.get("type"), "source": "wikipedia (CC BY-SA)"}

    # ---- research ----
    async def papers(self, query: str, limit: int = 5) -> dict:
        params: dict[str, Any] = {"search": query, "per-page": min(max(limit, 1), 25), "select": "id,doi,title,publication_year,cited_by_count,authorships,primary_location,open_access"}
        if key := os.environ.get("OPENALEX_API_KEY"):
            params["api_key"] = key
        data = await self._get("https://api.openalex.org/works", **params)
        items = []
        for w in data.get("results", []):
            items.append({
                "title": w.get("title"),
                "year": w.get("publication_year"),
                "doi": w.get("doi"),
                "authors": [a.get("author", {}).get("display_name") for a in (w.get("authorships") or [])[:5]],
                "venue": ((w.get("primary_location") or {}).get("source") or {}).get("display_name"),
                "cited_by": w.get("cited_by_count"),
                "open_access_pdf": (w.get("open_access") or {}).get("oa_url"),
            })
        return {"query": query, "papers": items, "source": "openalex.org"}

    async def doi(self, doi: str) -> dict:
        doi = doi.strip().removeprefix("https://doi.org/").removeprefix("doi:")
        if not doi or len(doi) > 300:
            raise ConnectorError("give a DOI like 10.1000/xyz123")
        data = await self._get(f"https://api.crossref.org/works/{_seg(doi)}", mailto=os.environ.get("CROSSREF_MAILTO"))
        m = data.get("message", {})
        issued = (m.get("issued") or {}).get("date-parts", [[None]])[0]
        return {
            "doi": m.get("DOI"),
            "title": (m.get("title") or [None])[0],
            "authors": [f"{a.get('given', '')} {a.get('family', '')}".strip() for a in m.get("author", [])][:10],
            "year": issued[0] if issued else None,
            "journal": (m.get("container-title") or [None])[0],
            "publisher": m.get("publisher"),
            "url": m.get("URL"),
            "type": m.get("type"),
            "source": "crossref.org",
        }

    async def books(self, query: str, limit: int = 5) -> dict:
        data = await self._get("https://openlibrary.org/search.json", q=query, limit=min(max(limit, 1), 20), fields="title,author_name,first_publish_year,isbn,key,number_of_pages_median,subject")
        books = []
        for d in data.get("docs", []):
            books.append({
                "title": d.get("title"),
                "authors": d.get("author_name", [])[:3],
                "first_published": d.get("first_publish_year"),
                "isbn": (d.get("isbn") or [None])[0],
                "pages": d.get("number_of_pages_median"),
                "subjects": (d.get("subject") or [])[:5],
                "url": f"https://openlibrary.org{d['key']}" if d.get("key") else None,
            })
        return {"query": query, "books": books, "total": data.get("numFound"), "source": "openlibrary.org"}

    # ---- calendar helpers ----
    async def holidays(self, country_code: str, year: int) -> dict:
        data = await self._get(f"https://date.nager.at/api/v3/PublicHolidays/{year}/{country_code.upper()}")
        return {"country": country_code.upper(), "year": year, "holidays": [{"date": h["date"], "name": h["name"], "local_name": h.get("localName")} for h in data], "source": "date.nager.at"}

    async def country(self, name_or_code: str) -> dict:
        q = name_or_code.strip()
        url = f"https://restcountries.com/v3.1/alpha/{q}" if len(q) in (2, 3) else f"https://restcountries.com/v3.1/name/{q}"
        data = await self._get(url, fields="name,cca2,capital,region,currencies,languages,timezones,population,idd")
        c = data[0] if isinstance(data, list) else data
        return {
            "name": c["name"]["common"],
            "code": c.get("cca2"),
            "capital": (c.get("capital") or [None])[0],
            "region": c.get("region"),
            "currencies": {k: v.get("name") for k, v in (c.get("currencies") or {}).items()},
            "languages": list((c.get("languages") or {}).values()),
            "timezones": c.get("timezones"),
            "population": c.get("population"),
            "dial_code": "".join([(c.get("idd") or {}).get("root", ""), ((c.get("idd") or {}).get("suffixes") or [""])[0]]),
            "source": "restcountries.com",
        }

    async def aclose(self) -> None:
        await self.client.aclose()


WMO = {
    0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "icy fog",
    51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 56: "freezing drizzle", 57: "heavy freezing drizzle",
    61: "light rain", 63: "rain", 65: "heavy rain", 66: "freezing rain", 67: "heavy freezing rain",
    71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains", 80: "light showers", 81: "showers",
    82: "violent showers", 85: "snow showers", 86: "heavy snow showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "severe thunderstorm with hail",
}
