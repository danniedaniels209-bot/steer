from __future__ import annotations

from .service import SearchService


def build(app) -> SearchService:
    from .userkeys import SearchKeyStore

    svc = SearchService()
    svc.keys = SearchKeyStore(app.db.session_factory, getattr(app.settings, "secret_key", ""))
    from .web import WebTools

    svc.web = WebTools(svc.scraper, svc.client)

    async def stop():
        await svc.aclose()

    svc.stop = stop  # type: ignore[attr-defined]
    return svc
