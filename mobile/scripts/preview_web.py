"""Screenshot the phone app's web build (served from the export folder, SPA fallback) at 393x852."""
import asyncio, mimetypes, sys
from pathlib import Path
from playwright.async_api import async_playwright
DIST = Path(sys.argv[1]); OUT = Path(sys.argv[2]); ROUTES = sys.argv[3].split(",")
mimetypes.add_type("application/javascript", ".js"); mimetypes.add_type("application/wasm", ".wasm")
async def serve(route):
    path = route.request.url.split("://", 1)[1].split("/", 1)[1].split("?")[0]
    f = DIST / path
    if not path or not f.is_file(): f = DIST / "index.html"
    await route.fulfill(path=str(f), content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
        await ctx.route("http://steer.local/**", serve)
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("console", lambda m: m.type == "error" and errs.append("console: " + m.text[:200]))
        for r in ROUTES:
            await pg.goto("http://steer.local/" + r.lstrip("/")); await pg.wait_for_timeout(3500)
            name = (r.strip("/") or "index").replace("/", "_")
            await pg.screenshot(path=str(OUT / f"{name}.png")); print("shot", r)
        print("errors:", errs[:6])
        await b.close()
asyncio.run(main())
