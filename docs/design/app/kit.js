/* STEER app kit: router, bottom bar, backgrounds, falling headlines, sheets, confirm, toasts, tool-call trail.
   Screens register with K.screen(route, {render, mount, bg, agent, nav, dark}). One file per area in screens/. */
(function () {
  "use strict";
  const K = (window.K = { routes: [], data: {} });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  K.esc = esc;
  K.reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  K.img = (name) => `../backgrounds/images/${name}-9x16.png`;

  /* ---------- icons ---------- */
  const P = {
    wheel: '<circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4"/>',
    today: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    chat: '<path d="M4 5.5h16v10.5H9.5L5 20v-4H4z"/>', bag: '<path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    me: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    back: '<path d="M15 5 8 12l7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', chev: '<path d="m9 6 6 6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    arrow: '<path d="M3 12h17M14 6l6 6-6 6"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    clip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.4 8.4a2 2 0 0 1-2.8-2.8L14.5 7"/>',
    spark: '<path d="M12 3.5 13.8 10.2 20.5 12l-6.7 1.8L12 20.5l-1.8-6.7L3.5 12l6.7-1.8L12 3.5Z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>', tasks: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V2.8h6V4M8.5 12.5l2.5 2.5 4.5-5"/>',
    book: '<path d="M3 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0v-14Z"/><path d="M12 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0"/>',
    coins: '<ellipse cx="9" cy="7" rx="5" ry="2.5"/><path d="M4 7v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7"/><ellipse cx="15" cy="14" rx="5" ry="2.5"/><path d="M10 14v3c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-3"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/>', cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3"/>',
    phone: '<path d="M7 3h3l1.2 4.1-2.1 1.5a14 14 0 0 0 6.3 6.3l1.5-2.1L21 14v3a4 4 0 0 1-4 4A14 14 0 0 1 3 7a4 4 0 0 1 4-4Z"/>', search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    shield: '<path d="M12 3 5 6v6c0 4.4 3 7.7 7 9 4-1.3 7-4.6 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7 14h10"/>',
    send: '<path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5L21 3Z"/>', doc: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.3"/>',
  };
  K.icon = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.spark}</svg>`;
  /* the STEER orb (glossy marbled sphere from the user's voice design) */
  K.orb = (cls = "", style = "") => `<span class="orb3d ${cls}" style="${style}" aria-hidden="true"><span class="swirl"><i class="b1"></i><i class="b2"></i><i class="b4"></i><i class="b5"></i></span><i class="b3"></i><span class="rim"></span></span>`;
  K.wheel = () => `<svg viewBox="0 0 24 24" aria-hidden="true">${P.wheel}</svg>`;

  /* ---------- falling headline ---------- */
  K.headline = (lines, cls = "xl") => `<h1 class="hl ${cls}" aria-label="${esc(lines.map(([t]) => t).join(" "))}">${lines.map(([t, c]) => `<span class="${c}" style="display:block" aria-hidden="true">${t.split(" ").map((w) => `<span class="wd">${[...w].map((ch) => `<span class="lt">${esc(ch)}</span>`).join("")}</span>`).join(" ")}</span>`).join("")}</h1>`;
  K.fall = (root) => {
    const ls = root.querySelectorAll(".lt");
    ls.forEach((t, i) => t.style.setProperty("--r", `${(i % 2 ? 1 : -1) * (4 + (i * 7) % 9)}deg`));
    ls.forEach((t, i) => setTimeout(() => t.classList.add("in"), K.reduced() ? 0 : 120 + i * 24));
    const n = ls.length;
    root.querySelectorAll(".sub").forEach((s) => setTimeout(() => s.classList.add("in"), K.reduced() ? 0 : 140 + n * 24 + 220));
    return n;
  };

  /* ---------- backgrounds ---------- */
  let front = "bgA";
  K.setBackground = (kind, name) => {
    const phone = document.getElementById("phone"), agent = document.getElementById("agentbg"), chat = document.getElementById("chatbg");
    agent.classList.toggle("on", kind === "agent"); chat.classList.toggle("on", kind === "chat");
    phone.classList.toggle("dark", kind === "agent" || kind === "chat");
    const cur = document.getElementById(front);
    if (kind !== "photo") { cur.classList.remove("on"); return; }
    const url = K.img(name);
    if (cur.dataset.url === url) { cur.classList.add("on"); return; }
    const nid = front === "bgA" ? "bgB" : "bgA", nx = document.getElementById(nid);
    nx.style.backgroundImage = `url(${url})`; nx.dataset.url = url; nx.style.transform = "";
    nx.classList.add("on"); cur.classList.remove("on"); front = nid;
  };
  K.parallax = (view) => {  // the photo stays fixed; only the mist thickens, so long content ends on calm mist
    const veil = document.getElementById("mistveil");
    view.onscroll = () => {
      const y = view.scrollTop, bg = document.getElementById(front);
      if (bg) bg.style.transform = "";  // the background stays fixed while content scrolls (user, 20 Nov)
      const a = Math.min(0.92, y / 420);
      veil.style.background = `linear-gradient(180deg,rgba(242,242,242,${a * 0.6}),rgba(242,242,242,${a}))`;
    };
  };

  /* ---------- router ---------- */
  K.screen = (pattern, def) => {
    const r = { pattern, ...def, re: new RegExp("^" + pattern.replace(/:[a-z]+/gi, "([^/]+)") + "$"), keys: (pattern.match(/:[a-z]+/gi) || []).map((k) => k.slice(1)) };
    const i = K.routes.findIndex((x) => x.pattern === pattern); i >= 0 ? (K.routes[i] = r) : K.routes.push(r);
  };
  K.go = (p) => (location.hash = "#/" + p);
  let depth = 0, cleanup = [];
  K.later = (fn, ms) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); };
  K.every = (fn, ms) => { const t = setInterval(fn, ms); cleanup.push(() => clearInterval(t)); };
  K.onLeave = (fn) => cleanup.push(fn);
  /* ---------- PREMIUM SET helpers + real data (19 Nov). No invented content: screens show what the engine returns. ---------- */
  K.goBtn = (label, sub = "", attrs = "", cls = "") => `<button class="go ${cls}" ${attrs}><span class="gl"><b>${K.esc(label)}</b>${sub ? `<small>${K.esc(sub)}</small>` : ""}</span><span class="gk">${K.icon("arrow")}</span></button>`;
  K.tile = ({ img, title, sub = "", go = "", cls = "" }) => `<a class="tile ${cls}" ${go ? `href="#/${go}"` : ""} style="background-image:url(${img})"><span class="tt"><b>${K.esc(title)}</b>${sub ? `<small>${K.esc(sub)}</small>` : ""}</span><span class="rbtn">${K.icon("arrow", "s")}</span></a>`;
  K.state = ({ icon = "spark", title, text = "", action = "", actionAttrs = "" }) => `<div class="state glass" role="status"><span class="si">${K.icon(icon)}</span><b>${K.esc(title)}</b>${text ? `<p>${K.esc(text)}</p>` : ""}${action ? K.goBtn(action, "", actionAttrs) : ""}</div>`;
  K.skeleton = (n = 3) => `<div class="state glass" aria-busy="true" style="align-items:stretch">${Array.from({ length: n }, (_, i) => `<div class="skel" style="width:${92 - i * 14}%"></div>`).join("")}</div>`;
  /* K.api: the engine's JSON, or a thrown {code, message}. code "offline" = this page isn't connected to STEER. */
  K.api = async (path, init = {}) => {
    await K.engine.ready;
    if (!K.engine.on() && !/^\/v1\/auth\/(login|register|password\/forgot|password\/reset|email\/request-verification|email\/verify)$/.test(path)) throw { code: "offline", message: "Not connected to STEER" };
    const isForm = init.body instanceof FormData;
    const body = init.body && !isForm && typeof init.body !== "string" ? JSON.stringify(init.body) : init.body;
    const r = await K.engine.fetch(path, { ...init, body, headers: { ...(body && !isForm ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}) } });
    if (r.status === 204) return null;
    const ct = r.headers.get("content-type") || "";
    const data = ct.includes("json") ? await r.json() : await r.text();
    if (!r.ok) { const d = data && data.detail; throw { code: r.status, message: (d && (d.message || (typeof d === "string" ? d : ""))) || `STEER said ${r.status}` }; }
    return data;
  };
  /* K.load: show a skeleton, fetch, then render the data, the empty state, or the honest error. */
  K.load = async (el, path, { render, empty, notFound, pick = (d) => d }) => {
    el.innerHTML = K.skeleton();
    try {
      const items = pick(await K.api(path));
      if (!document.body.contains(el)) return;
      el.innerHTML = (Array.isArray(items) ? items.length : items) ? render(items) : K.state(empty);
      return items;
    } catch (e) {
      if (!document.body.contains(el)) return;
      if (e && (e.code === 404 || e.code === 409) && notFound) { el.innerHTML = K.state(notFound); return; }
      el.innerHTML = e && e.code === "offline"
        ? K.state({ icon: "shield", title: "Not connected to STEER", text: "Open this page from the STEER engine to see your own data. Nothing here is made up." })
        : K.state({ icon: "close", title: "Couldn't load this", text: (e && e.message) || "Try again in a moment.", action: "Try again", actionAttrs: 'data-retry' });
      const retry = el.querySelector("[data-retry]"); if (retry) retry.onclick = () => K.load(el, path, { render, empty, notFound, pick });
    }
  };
  K.ago = (iso) => {
    if (!iso) return ""; const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z"), s = (Date.now() - t) / 1000;
    if (s < 60) return "Just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (t >= today) return t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (t >= today - 864e5) return "Yesterday";
    return t.toLocaleDateString([], { day: "numeric", month: "short" });
  };
  K.dayGroup = (iso) => { const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z"), d = new Date(); d.setHours(0, 0, 0, 0); return t >= d ? "Today" : t >= d - 864e5 ? "Yesterday" : "Earlier"; };
  K.money = (cents, cur = "NGN") => cents == null ? "" : new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "NGN", maximumFractionDigits: 0 }).format(cents / 100);

  /* Real "needs your OK" count on the STEER disc (no invented numbers). */
  K.setNeeds = (n) => {
    K.data.needs = n || 0;
    const b = document.getElementById("navbadge"), a = document.querySelector('#nav [data-tab="steer"]');
    if (b) { b.textContent = n ? String(n) : ""; b.hidden = !n; }
    if (a) a.setAttribute("aria-label", n ? `STEER, ${n} need your OK` : "STEER");
  };
  K.refreshNeeds = () => K.api("/v1/approvals?status=pending").then((rows) => K.setNeeds((rows || []).length)).catch(() => K.setNeeds(0));
  setTimeout(() => K.refreshNeeds(), 0);

  /* The real engine, when the prototype is served by it (development: http://127.0.0.1:8000/prototype/app/). */
  K.engine = (() => {
    let s = null;
    let auth = null;
    let signedOut = false;
    try { auth = JSON.parse(sessionStorage.getItem("steer-preview-auth") || "null"); signedOut = sessionStorage.getItem("steer-preview-signed-out") === "1"; } catch (e) {}
    const ready = (location.protocol.startsWith("http") ? fetch("/prototype-session").then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null)).then((v) => (s = v));
    return { ready, on: () => !!auth || (!!s && !signedOut),
      auth: () => auth,
      setAuth: (data) => { if (!data?.access_token) throw new Error("No access token returned"); auth = {token:data.access_token,refresh:data.refresh_token||"",user:data.user?.id||""}; signedOut=false; try {sessionStorage.setItem("steer-preview-auth",JSON.stringify(auth));sessionStorage.removeItem("steer-preview-signed-out");}catch(e){} },
      clearAuth: () => {auth=null;signedOut=true;try{sessionStorage.removeItem("steer-preview-auth");sessionStorage.setItem("steer-preview-signed-out","1");}catch(e){}},
      fetch: async (path, init = {}) => { const headers={...(init.headers||{})};if(auth){headers.Authorization=`Bearer ${auth.token}`;}else if(s&&!signedOut){headers.Authorization=`Bearer ${s.token}`;headers["X-User-Id"]=s.user;}let response=await fetch(path,{...init,headers});
        if(response.status===401&&auth?.refresh&&!path.startsWith("/v1/auth/")){const fresh=await fetch("/v1/auth/refresh",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({refresh_token:auth.refresh})}).catch(()=>null);if(fresh?.ok){const data=await fresh.json();auth={...auth,token:data.access_token,refresh:data.refresh_token||auth.refresh};try{sessionStorage.setItem("steer-preview-auth",JSON.stringify(auth));}catch(e){}response=await fetch(path,{...init,headers:{...headers,Authorization:`Bearer ${auth.token}`}});}else{auth=null;signedOut=true;try{sessionStorage.removeItem("steer-preview-auth");sessionStorage.setItem("steer-preview-signed-out","1");}catch(e){}}}
        return response;} };
  })();  // runs when the screen is left (stop mic, timers, listeners)
  function route() {
    cleanup.forEach((f) => f()); cleanup = [];
    K.closeSheet(true);
    const path = (location.hash || "#/today").slice(2);
    let hit, params = {};
    for (const r of K.routes) { const m = path.match(r.re); if (m) { hit = r; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); break; } }
    if (!hit) return K.go("today");
    const back = (history.state && history.state.d < depth);
    depth = history.state && history.state.d || depth + 1; try { history.replaceState({ d: depth }, ""); } catch (e) {}
    const v = document.getElementById("view");
    v.className = hit.nav === false ? "nonav" : "";
    v.onscroll = null;
    K.setBackground(hit.agent ? "agent" : hit.chat ? "chat" : hit.bg ? "photo" : "none", hit.bg);
    document.getElementById("mistveil").style.background = "";
    v.innerHTML = `<div class="route ${back ? "back" : ""} ${hit.agent || hit.chat ? "dark" : ""}" data-screen="${hit.id || hit.pattern}">${hit.render(params)}</div>`;
    v.scrollTop = 0;
    nav(hit.tab, hit.nav === false);
    if (hit.bg && hit.parallax !== false) K.parallax(v);
    hit.mount && hit.mount(v, params);
    K.fall(v);
    if (K.guide) K.guide.onRoute(hit);  // guide.js: one contextual tip per first visit
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); K.go(g.dataset.go); return; }
    if (e.target.closest("[data-back]")) { e.preventDefault(); history.length > 1 ? history.back() : K.go("today"); }
    if (e.target.closest("[data-menu]")) { if (K.guide) return K.guide.menu(); K.sheet(`<div class="sh"><h2>Menu</h2><button class="ib glass" data-close aria-label="Close">${K.icon("close")}</button></div><p style="margin-top:10px;color:var(--ink-3)">The menu design is coming from your images. It will hold secondary places like Activity, Drafts, Past chats and Help.</p>`); }
  });

  /* ---------- bottom bar ---------- */
  const TABS = [["today", "Today", "today"], ["chat", "Chat", "chat"], ["steer", "STEER", "wheel"], ["shop", "Shop", "bag"], ["me", "Me", "me"]];
  function nav(active, hide) {
    const n = document.getElementById("nav");
    if (!n.dataset.built) {
      n.innerHTML = TABS.map(([id, l, ic]) => id === "steer"
        ? `<a href="#/steer" class="steer" data-tab="steer" aria-label="STEER, ${K.data.needs || 0} need your OK"><span class="disc">${K.wheel()}<span class="badge" id="navbadge" ${K.data.needs ? "" : "hidden"}>${K.data.needs || ""}</span></span><span class="lbl">STEER</span></a>`
        : `<a href="#/${id}" data-tab="${id}">${K.icon(ic)}<span>${l}</span></a>`).join("");
      n.dataset.built = 1;
    }
    n.classList.toggle("hide", !!hide);
    n.querySelectorAll("a").forEach((a) => (a.dataset.tab === active ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  }

  /* ---------- sheets, confirm, toast ---------- */
  K.sheet = (html, label = "Sheet") => {
    if (K.guide) K.guide.hide();
    const root = document.getElementById("overlay");
    root.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grab"></div>${html}</div>`;
    requestAnimationFrame(() => root.querySelectorAll(".scrim,.sheet").forEach((x) => x.classList.add("on")));
    root.querySelector(".scrim").onclick = () => K.closeSheet();
    root.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => K.closeSheet()));
    return root.querySelector(".sheet");
  };
  K.closeSheet = (now) => {
    const root = document.getElementById("overlay"); if (!root || !root.firstChild) return;
    if (now) { root.innerHTML = ""; return; }
    root.querySelectorAll(".scrim,.sheet").forEach((x) => x.classList.remove("on")); setTimeout(() => (root.innerHTML = ""), 300);
  };
  K.toast = (msg, undo) => {
    const root = document.getElementById("toasts");
    root.innerHTML = `<div class="toast" role="status">${K.icon("check", "s")}<span>${esc(msg)}</span>${undo ? "<button>Undo</button>" : ""}</div>`;
    const t = root.firstChild; requestAnimationFrame(() => t.classList.add("on"));
    if (undo) t.querySelector("button").onclick = () => { t.classList.remove("on"); undo(); };
    clearTimeout(K._t); K._t = setTimeout(() => t.classList.remove("on"), 4500);
  };
  /* exact content first, deliberate confirm, honest result */
  K.confirm = ({ title, lines, confirm = "Confirm", note = "", onDone }) => {
    const s = K.sheet(`<div class="sh"><h2>${esc(title)}</h2><button class="ib glass" data-close aria-label="Cancel">${K.icon("close")}</button></div>
      ${note ? `<p style="margin-top:8px;color:var(--ink-3)">${esc(note)}</p>` : ""}
      <dl class="exact">${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <div style="display:flex;gap:10px;margin-top:20px"><button class="btn ghost" data-close>Cancel</button><button class="btn black" style="flex:1" id="cf"><span class="lb">${esc(confirm)}</span><span class="trail"></span></button></div>`, title);
    s.querySelector("#cf").onclick = (e) => {
      const b = e.currentTarget; if (b.classList.contains("busy")) return;
      b.classList.add("busy"); b.querySelector(".lb").textContent = "Working";
      setTimeout(() => { b.classList.remove("busy"); b.querySelector(".lb").innerHTML = K.icon("check", "s") + " Done"; setTimeout(() => { K.closeSheet(); onDone && onDone(); }, 400); }, K.reduced() ? 200 : 1100);
    };
  };

  /* ---------- tool-call trail (mirrors the engine's run.activity entries) ---------- */
  K.trailLine = (e) => {
    const st = { running: '<span class="spin"></span>Running', done: K.icon("check", "s") + " Done", failed: K.icon("close", "s") + " Failed", needs_approval: K.icon("shield", "s") + " Waiting for your OK", skipped: "Skipped" }[e.status];
    const cls = { done: "done", failed: "failed", needs_approval: "needs" }[e.status] || "";
    return `<button class="tc ${cls}" aria-expanded="false" data-tc='${esc(JSON.stringify(e))}'><span>${e.friendly ? esc(e.friendly) : `Called <code>${esc(e.tool)}</code>`}</span><span class="st">${st}${e.summary && e.status !== "needs_approval" && e.summary.trim().toLowerCase() !== "done" ? " · " + esc(e.summary) : ""}</span></button>`;
  };
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest(".tc"); if (!b) return;
    const open = b.getAttribute("aria-expanded") === "true";
    if (open) { b.nextElementSibling && b.nextElementSibling.classList.contains("tc-detail") && b.nextElementSibling.remove(); b.setAttribute("aria-expanded", "false"); return; }
    const e = JSON.parse(b.dataset.tc);
    b.insertAdjacentHTML("afterend", `<div class="tc-detail">tool: ${esc(e.tool)}\ninputs: ${esc(JSON.stringify(e.arguments || {}, null, 1))}\nresult: ${esc(e.summary || "-")}${e.duration_ms ? `\ntook: ${e.duration_ms} ms` : ""}</div>`);
    b.setAttribute("aria-expanded", "true");
  });

  /* ---------- count up ---------- */
  K.countUp = (el, to, pre = "") => {
    if (K.reduced()) { el.textContent = pre + to.toLocaleString(); return; }
    const t0 = performance.now(); const f = (t) => { const k = Math.min(1, (t - t0) / 650); el.textContent = pre + Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
  };

  /* ---------- preview helpers: ?safe=iphone|se|android simulates insets on real-size emulation ---------- */
  window.addEventListener("DOMContentLoaded", () => {
    const SAFE = { iphone: [59, 34], se: [20, 0], android: [32, 24], android3: [32, 48] }[new URLSearchParams(location.search).get("safe")];
    if (SAFE) { const ph = document.getElementById("phone"); ph.style.setProperty("--st", SAFE[0] + "px"); ph.style.setProperty("--sb", SAFE[1] + "px"); }
    route();
  });
})();
