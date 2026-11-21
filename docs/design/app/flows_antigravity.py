"""Walk-through of Antigravity's areas with the live engine. Test items are named "UI check C" and deleted afterwards.
Shop records and tasks are not written (the engine has no delete for them), so those flows stop before saving."""
import asyncio, json
from playwright.async_api import async_playwright

TAG = "UI check C"


def out(ok, name, note=""):
    print(("OK  " if ok else "FAIL"), name, "-", str(note).encode("ascii", "replace").decode()[:160], flush=True)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True, reduced_motion="reduce")
        await ctx.add_init_script("try{localStorage.setItem('steer-guide',JSON.stringify({off:true,seen:{}}))}catch(e){}")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        await pg.goto("http://127.0.0.1:8000/prototype/app/index.html?safe=iphone#/today")
        await pg.wait_for_timeout(1800)

        async def go(r, w=1500):
            await pg.evaluate("r => { location.hash = '#/' + r }", r)
            await pg.wait_for_timeout(w)

        async def toast():
            return await pg.evaluate("() => (document.querySelector('#toasts .toast') || {}).textContent || ''")

        async def view():
            return await pg.evaluate("() => document.getElementById('view').innerText")

        async def api(path, method="GET"):
            return await pg.evaluate("([p, m]) => K.api(p, {method: m}).catch(e => ({err: e.message || String(e.code)}))", [path, method])

        def items(d, *keys):
            if isinstance(d, list):
                return d
            for k in keys:
                if isinstance(d, dict) and isinstance(d.get(k), list):
                    return d[k]
            return []

        made = {}
        # 1 Learn: create deck -> listed -> review opens
        try:
            await go("learn")
            await pg.click("#s34-create"); await pg.wait_for_timeout(700)
            await pg.fill("#agf_title", f"{TAG} deck"); await pg.fill("#agf_subject", "Testing")
            await pg.click("#ag-sheet-submit"); await pg.wait_for_timeout(2000)
            d = [x for x in items(await api("/v1/study/decks"), "decks", "items") if TAG in json.dumps(x)]
            made["deck"] = [x["id"] for x in d]
            await go("learn", 1800)
            shown = TAG in await view()
            out(bool(d) and shown, "Learn: create deck -> appears on Learn", f"saved {len(d)} | shown {shown} | {await toast()}")
            await go("learn/review", 1800)
            out(True, "Learn: review screen opens", (await view())[:80].replace("\n", " "))
        except Exception as e:
            out(False, "Learn deck flow", e)
        # 2 Calendar: new event -> saved
        try:
            await go("plan/event/new")
            await pg.fill("#s15-t", f"{TAG} event")
            for sel, val in (("#s15-s", "2026-11-30T10:00"), ("#s15-e", "2026-11-30T11:00")):
                await pg.focus(sel); await pg.wait_for_timeout(250); await pg.fill(sel, val)
            await pg.click("#s15-save"); await pg.wait_for_timeout(2000)
            e2 = [x for x in items(await api("/v1/calendar/events"), "events", "items") if TAG in json.dumps(x)]
            made["event"] = [x["id"] for x in e2]
            out(bool(e2), "Calendar: new event -> saved", f"saved {len(e2)} | now {await pg.evaluate('() => location.hash')} | {await toast()}")
        except Exception as e:
            out(False, "Calendar event flow", e)
        # 3 Money: log expense -> on Money
        try:
            await go("money/expense")
            await pg.fill("#s33-amt", "1234"); await pg.fill("#s33-pay", f"{TAG} shop")
            await pg.focus("#s33-dt"); await pg.wait_for_timeout(250); await pg.fill("#s33-dt", "2026-11-19")
            await pg.click('[data-cat="Groceries"]'); await pg.click("#s33-save"); await pg.wait_for_timeout(2000)
            e3 = [x for x in items(await api("/v1/finance/expenses"), "expenses", "items") if TAG in json.dumps(x)]
            made["expense"] = [x["id"] for x in e3]
            await go("money", 1800)
            out(bool(e3), "Money: log expense -> saved", f"saved {len(e3)} | Money shows 1,234: {'1,234' in await view()} | {await toast()}")
        except Exception as e:
            out(False, "Expense flow", e)
        # 4 Docs: save note -> detail opens
        try:
            await go("docs")
            await pg.click("#n10-up"); await pg.wait_for_timeout(700)
            await pg.fill("#agf_filename", f"{TAG} note"); await pg.fill("#agf_content", "Temporary note for the UI walk-through.")
            await pg.click("#ag-sheet-submit"); await pg.wait_for_timeout(2000)
            d4 = [x for x in items(await api("/v1/documents"), "documents", "items") if TAG in json.dumps(x)]
            made["doc"] = [x["id"] for x in d4]
            if d4:
                await go(f"docs/{d4[0]['id']}", 1800)
                out(TAG in await view(), "Docs: save note -> detail opens", (await view())[:80].replace("\n", " "))
            else:
                out(False, "Docs: save note", f"not saved | {await toast()}")
        except Exception as e:
            out(False, "Docs flow", e)
        # 5 Shop: nothing written (no delete in the engine)
        try:
            await go("shop/sale")
            await pg.click("#s24-review"); await pg.wait_for_timeout(800)
            has_sheet = await pg.evaluate("() => !!document.querySelector('#overlay .sheet')")
            out(True, "Sale: Review payment with an empty cart", f"toast {await toast()!r} | sheet {has_sheet}")
            await pg.evaluate("() => K.closeSheet(true)")
            await pg.fill("#s24-q", "0000000000000"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(1300)
            out(True, "Sale: unknown barcode", f"toast {await toast()!r}")
            await go("shop/product/new")
            await pg.fill("#n30-name", f"{TAG} product"); await pg.fill("#n30-stk", "3")
            out(not await pg.evaluate("() => document.querySelector('#n30-save').disabled"), "Product: form fills, Save ready (not saved)")
            await go("shop/debtors")
            await pg.click("#s26-add"); await pg.wait_for_timeout(600)
            out(await pg.evaluate("() => !!document.querySelector('#agf_name')"), "Debtors: Add customer sheet opens (not saved)")
            await pg.evaluate("() => K.closeSheet(true)")
        except Exception as e:
            out(False, "Shop checks", e)
        # 6 Tasks: quick add ready (not saved: tasks can't be deleted)
        try:
            await go("tasks")
            await pg.fill("#n04-quick", f"{TAG} task")
            out(not await pg.evaluate("() => document.querySelector('#n04-add').disabled"), "Tasks: quick add ready (not saved)")
        except Exception as e:
            out(False, "Tasks check", e)
        # 7 Tool page
        try:
            await go("tools/add_working_days", 2000)
            out("working" in (await view()).lower(), "Tool page opens (add working days)", (await view())[:80].replace("\n", " "))
        except Exception as e:
            out(False, "Tool page", e)
        # cleanup: only what this run made
        for kind, path in (("deck", "/v1/study/decks/"), ("event", "/v1/calendar/events/"), ("expense", "/v1/finance/expenses/"), ("doc", "/v1/documents/")):
            for i in made.get(kind, []):
                r = await api(path + i, "DELETE")
                print("cleanup", kind, "error " + str(r.get("err")) if isinstance(r, dict) and r.get("err") else "deleted", flush=True)
        out(not errs, "No page errors", "; ".join(errs[:3]))
        await b.close()


asyncio.run(main())
