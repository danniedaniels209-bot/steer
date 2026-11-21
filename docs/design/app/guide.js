/* STEER guide: light navigation help, not a manual (19 Nov).
   Research-based rules (NN/g, Shopify, Appcues, Pendo, ARIA tooltip/coach-mark patterns):
   - No up-front tutorial. Help shows in context, the first time a screen is opened, pointing at the real control.
   - ONE tip at a time, short (a title and one line), easy to dismiss, never shown again once dismissed.
   - Tips look different from the app's controls (dark bubble, orange edge, small orb), so nobody mistakes them for buttons.
   - Non-blocking: no scrim, the screen still works; a tap on the highlighted control dismisses the tip.
   - Tap-based (no hover), announced to screen readers (non-modal dialog, focus on "Got it"), reduced motion respected.
   - The menu button on any screen opens "Where to?": find any place by name, see where you are, replay tips or the intro.
   Screens add tips with  K.screen(route, { ..., tips: [{ at: "css selector", title: "Short", text: "One line." }] }).
   Shared tips (bottom bar, menu) live here. Seen tips are remembered in this browser only. */
(function () {
  "use strict";
  const K = window.K; if (!K) return;
  const esc = K.esc, I = K.icon;
  const KEY = "steer-guide";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { off: false, seen: {} }; } catch (e) { return { off: false, seen: {} }; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode: tips just show again next time */ } };
  let state = load();

  const css = document.createElement("style");
  css.textContent = `
  .gtip{position:absolute;z-index:65;width:min(300px,calc(100% - 32px));border-radius:20px;padding:14px 14px 12px 16px;color:#fff;
    background:linear-gradient(160deg,rgba(28,14,8,.97),rgba(10,10,10,.97));border:1px solid rgba(255,140,60,.55);
    box-shadow:0 0 0 1px rgba(0,0,0,.2),0 14px 34px rgba(0,0,0,.35),0 0 22px rgba(255,91,18,.25);
    opacity:0;transform:translateY(6px) scale(.98);transition:opacity .25s var(--ease),transform .35s var(--bounce)}
  .gtip.on{opacity:1;transform:none}
  .gtip .gtop{display:flex;align-items:center;gap:10px}
  .gtip .gtop b{flex:1;font:650 16px/1.25 var(--head);letter-spacing:-.01em}
  .gtip .gtop .orb3d{width:22px;height:22px}
  .gtip p{font:400 14.5px/1.45 var(--body);color:rgba(255,255,255,.82);margin-top:6px}
  .gtip .gact{display:flex;align-items:center;gap:8px;margin-top:12px}
  .gtip .gact .sp{flex:1;font:500 12.5px var(--body);color:rgba(255,255,255,.55)}
  .gtip .gact button{min-height:44px;padding:0 14px;border-radius:999px;font:600 14px var(--body);color:#fff}
  .gtip .gact .ok{background:linear-gradient(180deg,#FF8A3D,#F2600F);padding:0 18px}
  .gtip .gact .off{color:rgba(255,255,255,.75);text-decoration:underline;text-underline-offset:3px}
  .gtip .arr{position:absolute;width:14px;height:14px;background:inherit;border:inherit;transform:rotate(45deg);left:var(--ax,50%);margin-left:-7px}
  .gtip.below .arr{top:-8px;border-right:0;border-bottom:0;background:rgba(28,14,8,.97)}
  .gtip.above .arr{bottom:-8px;border-left:0;border-top:0;background:rgba(10,10,10,.97)}
  .gring{position:absolute;z-index:64;pointer-events:none;border-radius:999px;box-shadow:0 0 0 2px var(--orange),0 0 0 7px rgba(255,91,18,.22),0 0 24px rgba(255,91,18,.55);animation:gpulse 1.8s ease-in-out infinite}
  @keyframes gpulse{50%{box-shadow:0 0 0 2px var(--orange),0 0 0 11px rgba(255,91,18,.1),0 0 28px rgba(255,91,18,.45)}}
  @media (prefers-reduced-motion:reduce){.gring{animation:none}.gtip{transition:opacity .12s}}
  /* "Where to?" menu */
  .wt-here{display:flex;align-items:center;gap:10px;margin-top:10px;font:500 14px var(--body);color:var(--ink-3)}
  .wt-here b{color:var(--ink);font-weight:650}
  .wt-find{display:flex;align-items:center;gap:10px;min-height:52px;border-radius:999px;padding:0 16px;margin-top:14px;background:#fff;border:1px solid rgba(0,0,0,.1)}
  .wt-find input{flex:1;min-width:0;border:0;outline:0;background:none;font:400 16px var(--body)}
  .wt-area{font:700 12px var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin:18px 4px 6px}
  .wt-list{border-radius:20px;overflow:hidden;background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.06)}
  .wt-go{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 14px;text-align:left;color:var(--ink);text-decoration:none}
  .wt-go+.wt-go{border-top:1px solid rgba(0,0,0,.06)}
  .wt-go .gi{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(0,0,0,.05);flex:none}
  .wt-go .tx{flex:1;min-width:0}.wt-go .tx b{display:block;font:600 15.5px var(--body)}.wt-go .tx span{display:block;font-size:13px;color:var(--ink-3)}
  .wt-go[aria-current="page"] .gi{background:var(--ink);color:#fff}
  .wt-none{padding:16px;font-size:14.5px;color:var(--ink-3)}
  `;
  document.head.appendChild(css);

  /* ---------- the map of places (shown only if the route exists in this build) ---------- */
  const PLACES = [
    ["Today", [["today", "Today", "Your day at a glance", "today"], ["briefing", "Briefing", "What matters before you move", "spark"], ["alerts", "Alerts", "Everything STEER told you", "bell"],
      ["activity", "Activity", "Everything STEER did", "check"], ["tasks", "Tasks", "Your to-do list", "tasks"], ["dayplan", "Day plan", "Plan today hour by hour", "cal"], ["plan/calendar", "Calendar", "Events and reminders", "cal"]]],
    ["STEER", [["steer", "STEER AI", "Ask for anything", "wheel"], ["steer/voice", "Talk to STEER", "Speak instead of typing", "mic"], ["approvals", "Decisions", "Things waiting for your OK", "shield"],
      ["questions", "Questions", "What STEER needs from you", "spark"], ["steer/history", "Past chats and jobs", "Pick up where you left off", "chat"], ["autonomy", "How far STEER goes", "Off, suggest, draft, ask first or act", "shield"]]],
    ["Chat", [["chat", "Chats", "Messages with people", "chat"], ["compose", "New message", "Email or Telegram", "send"], ["drafts", "Drafts", "Saved for later", "doc"], ["email", "Email", "Your inbox", "mail"],
      ["contacts", "Contacts", "People you know", "me"], ["spaces", "Spaces", "Shared places for groups", "grid"], ["calls", "Calls", "Voice and video", "chat"]]],
    ["Shop", [["shop", "Shop", "Your shop at a glance", "bag"], ["shop/sale", "New sale", "Sell at the counter", "bag"], ["shop/stock", "Stock", "Products and movements", "grid"],
      ["shop/debtors", "Customer credit", "Who owes you", "coins"], ["shop/reports", "Shop reports", "Sales, costs and profit", "coins"], ["shop/tools", "Shop tools", "Everything else for the shop", "grid"]]],
    ["Learn and money", [["learn", "Learn", "Study decks and plans", "book"], ["learn/review", "Review cards", "Today's flashcards", "book"], ["money", "Money", "This month's money", "coins"],
      ["money/expense", "Log a transaction", "Expense or income", "coins"], ["calculators", "Calculators", "Loans, splits, decisions", "grid"]]],
    ["Make and find", [["make", "Make", "Posts, images and templates", "pen"], ["docs", "Documents", "Your files", "doc"], ["scans", "Captures", "Scans and voice notes", "doc"],
      ["code", "Code studio", "Games and tools STEER builds", "grid"], ["find", "Find", "Look things up", "spark"], ["tools", "All tools", "Run any tool yourself", "grid"]]],
    ["Me", [["me", "Me", "Profile and settings", "me"], ["me/ai", "My AI", "Models and keys", "spark"], ["me/notifications", "Notifications", "What reaches you, and when", "bell"],
      ["me/quiet-hours", "Quiet hours", "When STEER stays quiet", "bell"], ["me/security", "Security", "Password, lock and devices", "shield"], ["care", "Customer care", "Your business inbox", "chat"]]],
  ];
  const exists = (r) => K.routes.some((x) => x.pattern === r);
  const title = (hit) => { for (const [, list] of PLACES) for (const p of list) if (p[0] === hit.pattern) return p[1]; return null; };

  /* ---------- tips ---------- */
  const SHARED = [
    { key: "nav-steer", at: "#nav .steer", title: "Ask STEER anything", text: "Tap here to ask for anything. When something needs your OK, a number shows here first." },
    { key: "menu", at: "[data-menu]", title: "Lost? Jump anywhere", text: "The menu finds any place by name and can show these tips again." },
  ];
  let cur = null;
  const hide = (mark) => { if (!cur) return; const c = cur; cur = null; if (c.off) c.off(); if (mark) { state.seen[c.key] = 1; save(state); }
    c.tip.classList.remove("on"); c.ring.remove(); c.view.removeEventListener("scroll", c.place); setTimeout(() => c.tip.remove(), 250); };
  const visible = (el, phone) => { const r = el.getBoundingClientRect(), p = phone.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= p.top + 40 && r.bottom <= p.bottom - 20; };
  const show = (t) => {
    const phone = document.getElementById("phone"), view = document.getElementById("view"), el = document.querySelector(t.at);
    if (!el || !visible(el, phone)) return false;
    const tip = document.createElement("div"), ring = document.createElement("div"), id = "gt" + Math.random().toString(36).slice(2, 7);
    tip.className = "gtip"; tip.setAttribute("role", "dialog"); tip.setAttribute("aria-modal", "false"); tip.setAttribute("aria-labelledby", id);
    tip.innerHTML = `<span class="arr"></span><div class="gtop">${K.orb("small")}<b id="${id}">${esc(t.title)}</b></div><p>${esc(t.text)}</p>
      <div class="gact"><button class="off">Turn off tips</button><span class="sp"></span><button class="ok">Got it</button></div>`;
    ring.className = "gring"; phone.append(ring, tip);
    const place = () => {
      if (!el.isConnected || !visible(el, phone)) { ring.style.opacity = tip.style.opacity = "0"; return; }
      ring.style.opacity = tip.style.opacity = "";
      const p = phone.getBoundingClientRect(), r = el.getBoundingClientRect(), x = r.left - p.left, y = r.top - p.top;
      const round = Math.min(r.width, r.height) / 2 > 18 ? 999 : 14;
      Object.assign(ring.style, { left: x - 4 + "px", top: y - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px", borderRadius: round + "px" });
      const tw = tip.offsetWidth, th = tip.offsetHeight, below = y + r.height / 2 < p.height / 2;
      const left = Math.max(16, Math.min(p.width - tw - 16, x + r.width / 2 - tw / 2));
      tip.classList.toggle("below", below); tip.classList.toggle("above", !below);
      tip.style.left = left + "px"; tip.style.top = (below ? y + r.height + 14 : y - th - 14) + "px";
      tip.style.setProperty("--ax", Math.max(18, Math.min(tw - 18, x + r.width / 2 - left)) + "px");
    };
    place(); requestAnimationFrame(() => tip.classList.add("on"));
    view.addEventListener("scroll", place, { passive: true });
    cur = { key: t.key, tip, ring, view, place };
    tip.querySelector(".ok").onclick = () => hide(true);
    tip.querySelector(".off").onclick = () => { state.off = true; save(state); hide(true); K.toast("Tips are off. Turn them on again from the menu"); };
    el.addEventListener("click", () => cur && cur.key === t.key && hide(true), { once: true });  // using the control counts as "got it"
    /* starting to use the screen anywhere else (typing, or a tap outside the tip) also clears it, so it never covers what you're doing */
    const away = (e) => { if (!cur || cur.key !== t.key || tip.contains(e.target)) return; hide(true); };
    ["focusin", "input"].forEach((ev) => el.addEventListener(ev, away, { once: true }));
    document.addEventListener("pointerdown", away, { capture: true });
    cur.off = () => document.removeEventListener("pointerdown", away, { capture: true });
    tip.querySelector(".ok").focus({ preventScroll: true });
    return true;
  };
  /* one tip per visit: the screen's own first unseen tip, otherwise a shared one */
  const next = (hit) => {
    if (state.off || cur || document.querySelector("#overlay .sheet")) return;
    const own = (hit.tips || []).map((t, i) => ({ ...t, key: t.key || `${hit.id || hit.pattern}:${i}` }));
    for (const t of [...own, ...SHARED]) if (!state.seen[t.key] && show(t)) return;
  };
  let timer = 0;
  K.guide = {
    hide: () => hide(false),
    onRoute: (hit) => { hide(false); clearTimeout(timer); K.current = hit; timer = setTimeout(() => next(hit), K.reduced() ? 400 : 1500); },
    replay: (hit) => { (hit.tips || []).forEach((t, i) => delete state.seen[t.key || `${hit.id || hit.pattern}:${i}`]); state.off = false; save(state); setTimeout(() => next(hit), 450); },
    reset: () => { state = { off: false, seen: {} }; save(state); },
    /* "Where to?": the navigation guide behind every menu button */
    menu: () => {
      hide(false);
      const hit = K.current || {}, here = title(hit) || (document.querySelector(".route .ttl, .route .ttop h1") || {}).textContent || "This screen";
      const groups = PLACES.map(([area, list]) => [area, list.filter((p) => exists(p[0]))]).filter(([, l]) => l.length);
      const draw = (q) => { q = (q || "").trim().toLowerCase();
        const html = groups.map(([area, list]) => { const l = list.filter((p) => !q || (p[1] + " " + p[2] + " " + area).toLowerCase().includes(q));
          return l.length ? `<p class="wt-area">${esc(area)}</p><div class="wt-list">${l.map((p) => `<a class="wt-go" href="#/${p[0]}" ${p[0] === hit.pattern ? 'aria-current="page"' : ""}><span class="gi">${p[3] === "wheel" ? K.wheel().replace("<svg", '<svg class="i" stroke="currentColor" fill="none" stroke-width="2"') : I(p[3])}</span><span class="tx"><b>${esc(p[1])}</b><span>${esc(p[2])}</span></span>${I("chev", "s")}</a>`).join("")}</div>` : ""; }).join("");
        return html || `<p class="wt-none">Nothing called "${esc(q)}". Try another word, or ask STEER.</p>`; };
      const s = K.sheet(`<div class="sh"><h2>Where to?</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <p class="wt-here">${I("spark", "s")} You are on <b>${esc(here)}</b></p>
        <label class="wt-find"><span class="sr">Find a place</span><svg class="i s" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input id="wtq" placeholder="Find a place, e.g. stock, drafts" autocomplete="off"></label>
        <div id="wtl">${draw("")}</div>
        <p class="wt-area">Help</p><div class="wt-list">
          ${(hit.tips || []).length ? `<button class="wt-go" id="wt-tips"><span class="gi">${I("spark")}</span><span class="tx"><b>Tips for this screen</b><span>Show them again</span></span></button>` : ""}
          <button class="wt-go" id="wt-all"><span class="gi">${I("undo")}</span><span class="tx"><b>${state.off ? "Turn tips on" : "Show all tips again"}</b><span>One short tip per screen, the first time you open it</span></span></button>
          ${exists("onboarding") ? `<a class="wt-go" href="#/onboarding"><span class="gi">${K.wheel().replace("<svg", '<svg class="i" stroke="currentColor" fill="none" stroke-width="2"')}</span><span class="tx"><b>Replay the intro</b><span>Your name, what matters most, how far STEER goes</span></span></a>` : ""}
          <a class="wt-go" href="#/steer"><span class="gi">${I("chat")}</span><span class="tx"><b>Still stuck? Ask STEER</b><span>"How do I…" works too</span></span></a></div>`, "Where to?");
      const q = s.querySelector("#wtq"); q.oninput = () => (s.querySelector("#wtl").innerHTML = draw(q.value));
      s.querySelectorAll("a.wt-go").forEach((a) => a.addEventListener("click", () => K.closeSheet(true)));
      const t1 = s.querySelector("#wt-tips"); if (t1) t1.onclick = () => { K.closeSheet(); K.guide.replay(hit); };
      s.querySelector("#wt-all").onclick = () => { K.guide.reset(); K.closeSheet(); K.toast("Tips are on"); setTimeout(() => next(hit), 450); };
    },
  };
})();
