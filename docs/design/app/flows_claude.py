import asyncio, json
from playwright.async_api import async_playwright
R = []
def rep(name, ok, note=""): R.append((name, "OK" if ok else "FAIL", note)); print(("OK  " if ok else "FAIL"), name, "-", note.encode("ascii","replace").decode(), flush=True)
async def go(pg, route, wait=1400): await pg.evaluate(f"location.hash='#/{route}'"); await pg.wait_for_timeout(wait)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width":393,"height":852}, is_mobile=True, has_touch=True, reduced_motion="reduce")
        await ctx.add_init_script("try{localStorage.setItem('steer-guide',JSON.stringify({off:true,seen:{}}))}catch(e){}")
        pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:150]))
        await pg.goto("http://127.0.0.1:8000/prototype/app/index.html?safe=iphone#/today"); await pg.wait_for_timeout(1800)
        # 1 STEER page -> chat with a real run
        await go(pg, "steer"); await pg.fill("#ask", "UI check: reply with the single word ready"); await pg.click("#mic")
        await pg.wait_for_timeout(1000); ok = await pg.evaluate("location.hash") == "#/steer/chat"
        try: await pg.wait_for_selector(".bs p >> nth=-1", timeout=90000); await pg.wait_for_function("!document.querySelector('.working')", timeout=90000)
        except Exception as e: pass
        reply = await pg.evaluate("[...document.querySelectorAll('.bs p')].map(x=>x.textContent).pop()||''")
        rep("STEER page -> chat run", ok and bool(reply.strip()), reply[:80])
        # 2 past chats -> job detail -> trail sheet -> resume in chat
        await go(pg, "steer/history", 1800); n = await pg.evaluate("document.querySelectorAll('[data-run]').length")
        if n:
            await pg.click("[data-run] >> nth=0"); await pg.wait_for_timeout(1500)
            on = await pg.evaluate("location.hash.startsWith('#/steer/job/')")
            await pg.click('[data-s="trail"]'); await pg.wait_for_timeout(600); sheet = await pg.evaluate("!!document.querySelector('#overlay .sheet')")
            await pg.evaluate("K.closeSheet(true)"); await pg.click("#resume"); await pg.wait_for_timeout(900)
            back = await pg.evaluate("location.hash") == "#/steer/chat"
            rep("Past chats -> job -> trail -> resume", on and sheet and back, f"{n} runs listed")
        else: rep("Past chats list", False, "no runs listed")
        # 3 dictate typed -> Done -> prefilled on STEER page
        await go(pg, "steer/dictate"); await pg.fill("#dtx", "UI check words"); await pg.click("#ddone"); await pg.wait_for_timeout(1200)
        rep("Dictate -> Done -> STEER composer", (await pg.input_value("#ask")) == "UI check words")
        # 4 autonomy change -> save -> persisted -> revert
        await go(pg, "autonomy", 1800); orig = await pg.evaluate("K.api('/v1/autonomy').then(d=>d.areas.find(a=>a.area==='habits').level)")
        target = "suggest" if orig != "suggest" else "draft"
        await pg.click(f'[data-a="habits"][data-l="{target}"]'); await pg.click("#saveA"); await pg.wait_for_timeout(1200)
        now = await pg.evaluate("K.api('/v1/autonomy').then(d=>d.areas.find(a=>a.area==='habits').level)")
        await pg.evaluate(f"K.api('/v1/autonomy',{{method:'PUT',body:{{habits:'{orig}'}}}})")
        back = await pg.evaluate("K.api('/v1/autonomy').then(d=>d.areas.find(a=>a.area==='habits').level)")
        rep("Autonomy change -> save -> persisted (then restored)", now == target and back == orig, f"{orig} -> {now} -> {back}")
        # 5 code studio: scratch -> edit+save -> undo -> delete
        await go(pg, "code", 1500); await pg.click("#scratch"); await pg.wait_for_timeout(2500)
        h = await pg.evaluate("location.hash"); pid = h.split("/")[-1]
        await pg.click('[data-tab="c"]'); await pg.click('[data-file="script.js"]'); await pg.fill("#code", "document.body.append('UI check')"); await pg.click("#save"); await pg.wait_for_timeout(2000)
        chk = await pg.evaluate("document.querySelector('#chk').textContent"); v2 = await pg.evaluate("document.querySelector('#vlabel').textContent")
        await pg.click("#undo"); await pg.wait_for_timeout(1500); v3 = await pg.evaluate("document.querySelector('#vlabel').textContent")
        await pg.evaluate(f"K.api('/v1/webcode/projects/{pid}',{{method:'DELETE'}})"); left = await pg.evaluate("K.api('/v1/webcode/projects').then(d=>d.projects.length)")
        rep("Code: new -> edit -> save -> undo -> delete", h.startswith("#/code/") and "Saved" in chk and v2 != v3 and left == 0, f"{chk} | {v2} -> {v3} | left {left}")
        # 6 decisions / questions / drafts load real state
        await go(pg, "approvals", 1500); a = await pg.evaluate("document.getElementById('aps').innerText.slice(0,60)")
        await go(pg, "questions", 1500); q = await pg.evaluate("document.getElementById('qb').innerText.slice(0,60)")
        await go(pg, "drafts", 1500); d = await pg.evaluate("document.getElementById('dl').innerText.slice(0,60)")
        rep("Decisions / Questions / Drafts load", all(x.strip() for x in (a, q, d)), f"{a!r} | {q!r} | {d!r}")
        # 7 composer validation stops before anything is saved
        await go(pg, "compose"); await pg.click("#send"); await pg.wait_for_timeout(500)
        t = await pg.evaluate("(document.querySelector('#toasts .toast')||{}).textContent||''")
        rep("Composer: empty send is stopped", "Add who it goes to" in t, t.strip())
        # 8 briefing + alerts + activity + scans + today load
        for r, sel in [("briefing", "#brows"), ("alerts", "#alist"), ("activity", "#alist"), ("scans", "#segbody"), ("today", ".ready")]:
            await go(pg, r, 1600); txt = await pg.evaluate(f"(document.querySelector('{sel}')||{{}}).innerText||''")
            rep(f"{r} loads", bool(txt.strip()), txt.strip().replace(chr(10), ' ')[:60])
        rep("No page errors during flows", not errs, "; ".join(errs[:3]))
        await b.close()
asyncio.run(main())
