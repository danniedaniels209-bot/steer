import sys, asyncio
from pathlib import Path
from playwright.async_api import async_playwright
OUT = Path(sys.argv[1])
ROUTES = [("N01","forgot-password"),("N02","set-new-password"),("S3","create-account"),("S4","server"),("N03","email-verification"),
          ("S97","nearby"),("S98","nearby/share"),("S48","steer-id"),("S51","chat/not-a-real-id"),("S92","me/admin"),("N12","me/profile"),("S53","call/not-a-real-id")]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width":393,"height":852}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion="reduce")
        await ctx.add_init_script("try{localStorage.setItem('steer-guide',JSON.stringify({off:true,seen:{}}))}catch(e){}")
        pg = await ctx.new_page(); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8000/prototype/app/index.html?safe=iphone#/today"); await pg.wait_for_timeout(1500)
        for sid, r in ROUTES:
            await pg.evaluate(f"location.hash='#/{r}'"); await pg.wait_for_timeout(2600)
            txt = " | ".join(x for x in (await pg.evaluate("document.getElementById('view').innerText")).split(chr(10)) if x.strip())[:170]
            side = await pg.evaluate("(()=>{const v=document.getElementById('view');return v.scrollWidth-v.clientWidth})()")
            await pg.screenshot(path=str(OUT/f"{sid}.png"))
            print(sid, r, "sideways", side, "|", txt.encode("ascii","replace").decode())
        print("page errors:", errs)
        await b.close()
asyncio.run(main())
