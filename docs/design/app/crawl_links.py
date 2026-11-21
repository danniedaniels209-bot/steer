import asyncio, json, sys
from playwright.async_api import async_playwright
INIT = """
(() => { const o = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (t, f, x) { if (this && this.nodeType === 1 && /click|submit|pointer|touch|input|change/.test(t)) this.__h = 1; return o.call(this, t, f, x); };
  try { localStorage.setItem('steer-guide', JSON.stringify({off:true,seen:{}})); } catch (e) {} })();
"""
AUDIT = r"""
() => {
  const v = document.getElementById('view'), pats = K.routes.map(r => r.re);
  const ok = (p) => pats.some(re => re.test(p));
  const bad = [], dead = [];
  v.querySelectorAll('[data-go],a[href^="#/"]').forEach(e => { const p = e.dataset.go || e.getAttribute('href').slice(2); if (p && !ok(p.split('?')[0])) bad.push(p); });
  v.querySelectorAll('button, a, [role=button]').forEach(e => {
    if (e.closest('[hidden]') || !e.getBoundingClientRect().width) return;
    if (e.disabled || e.getAttribute('aria-disabled') === 'true') return;
    if (e.onclick || e.__h || e.dataset.go || (e.getAttribute('href') || '').length > 1 || e.type === 'submit' && e.closest('form')) return;
    if ([...e.attributes].some(a => a.name.startsWith('data-'))) return;            // delegated handlers key on data-*
    if (e.closest('[data-tc],[role=tablist],[role=group]') && !e.closest('form')) { if (e.parentElement.__h || e.parentElement.onclick) return; }
    let a = e.parentElement, deleg = false; while (a && a !== v) { if (a.onclick || a.__h) { deleg = true; break; } a = a.parentElement; } if (deleg) return;
    dead.push((e.innerText || e.getAttribute('aria-label') || e.className || '').trim().slice(0, 30));
  });
  return { bad: [...new Set(bad)], dead: [...new Set(dead)] };
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width":393,"height":852}, is_mobile=True, has_touch=True, reduced_motion="reduce")
        await ctx.add_init_script(INIT); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
        await pg.goto("http://127.0.0.1:8000/prototype/app/index.html?safe=iphone#/today"); await pg.wait_for_timeout(1500)
        routes = await pg.evaluate("K.routes.map(r=>[r.pattern, r.id||'', (r.render+'').length]).filter(r=>!r[0].includes(':') && r[0]!=='onboarding')")
        owners = await pg.evaluate("""(() => { const m = {}; return m; })()""")
        out = []
        for pat, sid, _ in routes:
            before = len(errs)
            await pg.evaluate(f"location.hash='#/{pat}'"); await pg.wait_for_timeout(1300)
            got = await pg.evaluate("document.querySelector('[data-screen]') && document.querySelector('[data-screen]').dataset.screen")
            r = await pg.evaluate(AUDIT)
            if r["bad"] or r["dead"] or len(errs) > before:
                out.append({"route": pat, "id": got, "brokenLinks": r["bad"], "deadButtons": r["dead"], "errors": errs[before:]})
        print(json.dumps({"checked": len(routes), "problems": out}, ensure_ascii=True, indent=0))
        await b.close()
asyncio.run(main())
