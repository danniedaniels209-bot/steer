/* STEER prototype shell: router, icons, shared components, mock data. Every agent's screens/*.js uses only this. */
(function () {
  const S = (window.STEER = { routes: [], data: {}, ui: {} });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  S.esc = esc;

  /* ---------- versions (themes) ---------- */
  S.THEMES = [
    ["ember", "Ember", "The orange agent. Black with orange light.", "radial-gradient(circle at 35% 30%,#FFB070,#FF6B1A 50%,#3A1203)"],
    ["sky", "Sky", "White to blue gradient with black.", "linear-gradient(135deg,#FFFFFF,#9DB5FF 60%,#0B0C0E)"],
    ["aurora", "Aurora", "Deep navy with electric blue light.", "radial-gradient(circle at 35% 30%,#B8CCFF,#3D66F0 50%,#070B16)"],
    ["midnight", "Midnight", "Soft grey-white with navy cards.", "linear-gradient(135deg,#F2F4F8,#1C3470 70%)"],
    ["mint", "Mint", "White with deep green.", "linear-gradient(135deg,#E3F4EA,#1E5A42 70%)"],
  ];
  S.setTheme = (name) => {
    if (!S.THEMES.some((t) => t[0] === name)) name = "ember";
    document.querySelector(".screen").dataset.theme = name;
    try { localStorage.setItem("steer-theme", name); } catch (e) {}
    document.querySelectorAll("[data-theme-pick]").forEach((b) => b.classList.toggle("on", b.dataset.themePick === name));
    S.theme = name;
  };

  /* ---------- icons (one line set, 24 grid) ---------- */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    bag: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    back: '<path d="M15 5 8 12l7 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    clip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.4 8.4a2 2 0 0 1-2.8-2.8L14.5 7"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    q: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><path d="M12 16.8v.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
    msg: '<path d="M4 5h16v11H9l-5 4V5Z"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5Z"/>',
    people: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3.5 5.5"/>',
    file: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v5h5"/>',
    share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
    save: '<path d="M5 3h11l3 3v15H5V3Z"/><path d="M8 3v5h7M8 21v-7h8v7"/>',
    near: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    export: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M12 11v6M9 14l3 3 3-3"/>',
    pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    remind: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M5 4 2.5 6.5M19 4l2.5 2.5"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    key: '<circle cx="8" cy="15" r="4.5"/><path d="m11.5 11.5 8.5-8.5M17 6l2.5 2.5M15 8l2 2"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a4.8 4.8 0 0 1 6.4 0"/><circle cx="12" cy="19" r="1"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    support: '<circle cx="12" cy="12" r="8.5"/><path d="M4 12h3M17 12h3M12 4v3M12 17v3"/><circle cx="12" cy="12" r="4"/>',
    img: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5.5-5 4 3.5L16 14l4.5 4"/>',
  };
  S.icon = (n, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.spark}</svg>`;
  S.AREA_ICON = { Sell: "bag", Talk: "msg", Plan: "cal", Learn: "book", Find: "search", Make: "pen", Money: "wallet", "Customer care": "support", "Files and documents": "file", "STEER itself": "spark" };

  /* ---------- router ---------- */
  S.screen = (pattern, render, opts = {}) => { const r = { pattern, render, opts, re: new RegExp("^" + pattern.replace(/:[a-z]+/gi, "([^/]+)") + "$"), keys: (pattern.match(/:[a-z]+/gi) || []).map((k) => k.slice(1)) }; const i = S.routes.findIndex((x) => x.pattern === pattern); i >= 0 ? (S.routes[i] = r) : S.routes.push(r); };
  S.go = (path) => { location.hash = "#/" + path.replace(/^#?\//, ""); };
  S.back = () => (history.length > 1 ? history.back() : S.go("home"));
  const TABS = [["home", "Home", "home"], ["tools", "Tools", "grid"], ["steer", "STEER", "orb"], ["shop", "Shop", "bag"], ["settings", "Settings", "gear"]];

  function renderTabbar(active, hidden) {
    const bar = document.getElementById("tabbar");
    bar.classList.toggle("hidden", !!hidden);
    if (!bar.dataset.built) {
      bar.innerHTML = '<div class="tab-pill" id="tabpill"></div>' + TABS.map(([id, label, ic]) => `<button class="tab" data-tab="${id}" aria-label="${label}">${ic === "orb" ? '<span class="orb"></span>' : S.icon(ic)}<span>${label}</span></button>`).join("");
      bar.addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) S.go(b.dataset.tab); });
      bar.dataset.built = "1";
    }
    bar.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === active));
    const on = bar.querySelector(".tab.on"), pill = document.getElementById("tabpill");
    if (on) { pill.style.opacity = 1; pill.style.left = on.offsetLeft + "px"; pill.style.width = on.offsetWidth + "px"; } else pill.style.opacity = 0;
  }

  function route() {
    const path = (location.hash || "#/home").replace(/^#\//, "");
    let hit = null, params = {};
    for (const r of S.routes) { const m = path.match(r.re); if (m) { hit = r; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); break; } }
    if (!hit) hit = S.routes.find((r) => r.pattern === "missing");
    const view = document.getElementById("view");
    const out = hit.render(params) || "";
    view.className = (hit.opts.tabbar === false ? "no-tabbar" : "") + (hit.opts.agent ? " agentbg" : "");
    view.innerHTML = (hit.opts.status === false ? "" : statusBar()) + `<div class="view-enter">${out}</div>`;
    view.scrollTop = 0;
    renderTabbar(hit.opts.tab || path.split("/")[0], hit.opts.tabbar === false);
    S.closeSheet(true);
    if (hit.opts.mount) hit.opts.mount(view, params);
    view.querySelectorAll("[data-count]").forEach((el) => S.ui.countUp(el));
    requestAnimationFrame(() => view.querySelectorAll(".meter i[data-w]").forEach((el) => (el.style.width = el.dataset.w)));
  }
  const statusBar = () => `<div class="status"><span class="num">9:41</span><span class="dots">${S.icon("wifi", "s")}<i></i></span></div>`;
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-go]");
    if (a) { e.preventDefault(); S.go(a.dataset.go); return; }
    if (e.target.closest("[data-back]")) { e.preventDefault(); S.back(); }
  });

  /* ---------- components ---------- */
  const U = S.ui;
  U.top = ({ title = "", back = true, right = "" } = {}) => `<div class="top">${back ? `<button class="iconbtn" data-back aria-label="Back">${S.icon("back")}</button>` : '<span style="width:44px"></span>'}<div class="t">${esc(title)}</div>${right || '<span style="width:44px"></span>'}</div>`;
  U.sectionHead = (label, link = "", go = "") => `<div class="section-head"><span class="label">${esc(label)}</span>${link ? `<a class="link" href="#/${go}" data-go="${go}">${esc(link)}</a>` : ""}</div>`;
  U.row = ({ icon, title, sub = "", right = "", go = "", attrs = "" }) => `<button class="row" ${go ? `data-go="${go}"` : ""} ${attrs}>${icon ? `<span class="ri">${S.icon(icon)}</span>` : ""}<span class="rt"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</span><span class="rr">${right}${go ? S.icon("chev", "s") : ""}</span></button>`;
  U.empty = ({ icon = "spark", title, sub, action, go }) => `<div class="empty"><div class="ring2">${S.icon(icon)}</div><div class="h">${esc(title)}</div><p class="small" style="margin-top:6px">${esc(sub)}</p>${action ? `<button class="btn secondary" style="margin-top:18px" data-go="${go}">${esc(action)}</button>` : ""}</div>`;
  U.tag = (word, kind = "") => {
    const ic = { Done: "check", Waiting: "clock", "Needs you": "", "Not confirmed": "q", Approval: "lock" }[word];
    return `<span class="tag ${kind}">${word === "Needs you" ? '<span class="dot"></span>' : ic ? S.icon(ic, "s") : ""}${esc(word)}</span>`;
  };
  U.stdActions = (exclude = []) => {
    const A = [["save", "Save"], ["share", "Share"], ["near", "Nearby"], ["export", "Export"], ["spark", "Ask STEER"], ["remind", "Remind"], ["pin", "Pin"], ["copy", "Duplicate"], ["trash", "Delete"], ["undo", "Undo"]];
    return `<div class="stdacts">${A.filter(([, l]) => !exclude.includes(l)).map(([i, l]) => `<button class="sa" data-std="${l}">${S.icon(i)}<span>${l}</span></button>`).join("")}</div>`;
  };
  U.countUp = (el) => {
    const to = parseFloat(el.dataset.count), pre = el.dataset.pre || "", dec = +(el.dataset.dec || 0);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = pre + to.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec }); return; }
    const t0 = performance.now(), d = 650;
    const f = (t) => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = pre + (to * e).toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec }); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };

  /* sheets */
  U.sheet = (html) => {
    const root = document.getElementById("sheet-root");
    root.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
    requestAnimationFrame(() => root.querySelectorAll(".scrim,.sheet").forEach((n) => n.classList.add("on")));
    root.querySelector(".scrim").onclick = () => S.closeSheet();
    root.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => S.closeSheet()));
    return root.querySelector(".sheet");
  };
  S.closeSheet = (now) => {
    const root = document.getElementById("sheet-root");
    if (!root.firstChild) return;
    if (now) { root.innerHTML = ""; return; }
    root.querySelectorAll(".scrim,.sheet").forEach((n) => n.classList.remove("on"));
    setTimeout(() => (root.innerHTML = ""), 260);
  };

  /* confirm sheet: exact content, deliberate confirm. lines = [[label, value], ...] */
  U.confirm = ({ title, lines, action = "Confirm", note = "", onDone, outcome = "done", doneWord = "Done" }) => {
    const sh = U.sheet(`<div class="title">${esc(title)}</div>${note ? `<p class="small" style="margin-top:6px">${esc(note)}</p>` : ""}
      <dl class="exact">${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <div style="display:flex;gap:10px;margin-top:20px"><button class="btn secondary" data-close style="flex:0 0 auto">Edit</button>
      <button class="btn primary" style="flex:1" id="cf-go"><span class="lbl">${esc(action)}</span><span class="bar"></span></button></div>`);
    sh.querySelector("#cf-go").onclick = (e) => U.run(e.currentTarget, { outcome, doneWord, after: () => { S.closeSheet(); onDone && onDone(); } });
  };

  /* progress → check morph (or honest "not confirmed") */
  U.run = (btn, { outcome = "done", doneWord = "Done", after } = {}) => {
    if (btn.classList.contains("busy")) return;
    const lbl = btn.querySelector(".lbl") || btn;
    btn.classList.add("busy"); lbl.textContent = "Working";
    setTimeout(() => {
      btn.classList.remove("busy");
      if (outcome === "unknown") { btn.classList.add("unknown"); lbl.innerHTML = S.icon("q", "s") + " Not confirmed. Check status"; return; }
      btn.classList.add("done"); lbl.innerHTML = S.icon("check", "s") + " " + esc(doneWord);
      setTimeout(() => after && after(), 650);
    }, 1150);
  };

  U.toast = (msg, undo) => {
    const root = document.getElementById("toast-root");
    root.innerHTML = `<div class="toast" role="status">${S.icon("check", "s")}<span>${esc(msg)}</span>${undo ? "<button>Undo</button>" : ""}</div>`;
    const t = root.firstChild; requestAnimationFrame(() => t.classList.add("on"));
    if (undo) t.querySelector("button").onclick = () => { undo(); t.classList.remove("on"); };
    clearTimeout(U._tt); U._tt = setTimeout(() => t.classList.remove("on"), 4200);
  };

  /* standard actions do something visible everywhere */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-std]"); if (!b) return;
    const a = b.dataset.std;
    if (a === "Delete") return U.confirm({ title: "Delete this?", lines: [["What", "This item and its history"], ["Can it be undone", "Yes, for 10 seconds"]], action: "Delete", doneWord: "Deleted", onDone: () => U.toast("Deleted", () => U.toast("Restored")) });
    if (a === "Ask STEER") return S.go("steer/chat");
    if (a === "Remind") return U.sheet(`<div class="title">Remind me</div><div class="chips" style="margin-top:16px">${["In 1 hour", "This evening", "Tomorrow 9:00", "Pick a time"].map((c, i) => `<button class="chip ${i === 2 ? "on" : ""}">${c}</button>`).join("")}</div><button class="btn primary block" style="margin-top:24px" data-close onclick="STEER.ui.toast('Reminder set for tomorrow 9:00')">Set reminder</button>`);
    if (a === "Nearby") return S.go("nearby");
    U.toast({ Save: "Saved as a draft", Share: "Share sheet opened", Nearby: "Looking for phones nearby", Export: "Exported as PDF", Pin: "Pinned to Home", Duplicate: "Copy created", Undo: "Last change undone" }[a] || a);
  });

  /* ---------- mock data (prototype only) ---------- */
  S.data = {
    name: "Tola",
    pinned: ["shop_sale_record", "finance_add_expense", "tasks_add", "ocr_scan", "edu_goal_create", "people_call_start", "email_fetch_recent", "web_search"],
    approvals: [
      { id: "a1", tool: "Send email", to: "Kemi Stores <orders@kemistores.ng>", body: "Hello Kemi,\nPlease send 20 cartons of Peak milk and 10 bags of rice by Friday. Payment on delivery as usual.\nThanks, Tola", why: "You asked STEER to restock low items", when: "2 min ago", kind: "Email" },
      { id: "a2", tool: "Record debt payment", to: "Mr. Okafor", body: "Payment of ₦12,500 against his balance of ₦30,000. New balance ₦17,500.", why: "From the receipt you scanned", when: "15 min ago", kind: "Shop" },
    ],
    blocks: [
      { t: "08:00", title: "Open the shop", sub: "Reminder 10 min before", st: "done" },
      { t: "10:30", title: "Supplier call with Kemi", sub: "Important · alarm", st: "now" },
      { t: "13:00", title: "Lunch break", sub: "Flexible", st: "" },
      { t: "16:00", title: "Study: Chapter 4 statistics", sub: "Learning goal · 45 min", st: "" },
      { t: "19:30", title: "Close the till and count", sub: "Reminder 15 min before", st: "" },
    ],
    messages: [
      { who: "Amaka", text: "Can you bring the receipts tomorrow?", when: "9:12" },
      { who: "Shop group", text: "Tunde: delivery arrived, 2 cartons short", when: "8:40" },
    ],
    plan: [
      { s: "Check stock levels", st: "ok" },
      { s: "Find items below reorder level", st: "ok" },
      { s: "Draft the order email to Kemi Stores", st: "prog" },
      { s: "Ask you to approve before sending", st: "" },
    ],
  };
  S.tools = () => window.STEER_TOOLS || [];
  S.tool = (name) => S.tools().find((t) => t.name === name);

  window.addEventListener("DOMContentLoaded", () => {
    const vp = document.getElementById("versions");
    if (vp) vp.innerHTML = "<h1>Versions</h1>" + S.THEMES.map(([id, l, d, sw]) => `<button data-theme-pick="${id}" title="${d}"><i style="background:${sw}"></i>${l}</button>`).join("") + "<p>Same screens, five colour versions. Pick one to compare.</p>";
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-theme-pick]"); if (b) S.setTheme(b.dataset.themePick); });
    let start = new URLSearchParams(location.search).get("theme");
    try { start = start || localStorage.getItem("steer-theme"); } catch (e) {}
    S.setTheme(start || "ember");
    S.screen("missing", () => U.top({ title: "Not found" }) + `<div class="page">${U.empty({ title: "This page doesn't exist yet", sub: "It's planned in the master flow and will be built by its owner.", action: "Go Home", go: "home" })}</div>`);
    route();
  });
})();
