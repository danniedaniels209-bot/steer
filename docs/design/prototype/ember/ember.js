/* STEER — Version A "Ember / Agent cinema". Self-contained router + screens. Reads ../data/tools.js and ../assets/dark/. */
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IMG = (n) => `../assets/dark/${n}.png`;
  const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".screen").classList.contains("calm");
  const naira = (n) => "₦" + Math.round(n).toLocaleString("en-NG");

  /* ---------- icons ---------- */
  const P = {
    home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
    bag: '<path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/><circle cx="12" cy="12" r="7"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    back: '<path d="M15 5 8 12l7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', chev: '<path d="m9 6 6 6-6 6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    clip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.4 8.4a2 2 0 0 1-2.8-2.8L14.5 7"/>',
    spark: '<path d="M12 3.5 13.8 10.2 20.5 12l-6.7 1.8L12 20.5l-1.8-6.7L3.5 12l6.7-1.8L12 3.5Z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
    msg: '<path d="M4 5h16v11H9l-5 4V5Z"/>', cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    list: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    people: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3.5 5.5"/>',
    file: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v5h5"/>', share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
    save: '<path d="M5 3h11l3 3v15H5V3Z"/><path d="M8 3v5h7M8 21v-7h8v7"/>',
    near: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    export: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M12 11v6M9 14l3 3 3-3"/>', pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8"/>',
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    remind: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M5 4 2.5 6.5M19 4l2.5 2.5"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    key: '<circle cx="8" cy="15" r="4.5"/><path d="m11.5 11.5 8.5-8.5M17 6l2.5 2.5M15 8l2 2"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a4.8 4.8 0 0 1 6.4 0"/><circle cx="12" cy="19" r="1"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>', sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    support: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M4 12h4M16 12h4"/>', target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    play: '<path d="M8 5.5v13l10-6.5-10-6.5Z"/>', keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7 14h10"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    text: '<path d="M5 6h14M12 6v13M8.5 19h7"/>', motion: '<path d="M4 12h3l2-6 4 12 2-6h5"/>', cloudoff: '<path d="M7 18h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.2 9.3 4.4 4.4 0 0 0 7 18Z"/><path d="M4 4l16 16"/>',
  };
  const ic = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.spark}</svg>`;
  const AREA_IC = { Sell: "bag", Talk: "msg", Plan: "cal", Learn: "book", Find: "search", Make: "pen", Money: "wallet", "Customer care": "support", "Files and documents": "file", "STEER itself": "spark" };
  const ORDER = ["Sell", "Talk", "Plan", "Learn", "Money", "Make", "Find", "Customer care", "Files and documents", "STEER itself"];

  /* status language: shape + word (PREMIUM-DESIGN-SYSTEM §6) */
  const SHAPE = {
    Draft: '<path d="M5 19V5h9"/><path d="M5 19h14V10"/>', Ready: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12.5 3 3 5-6"/>',
    "Needs you": '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>', Sending: '<path d="M3 12h12M11 7l5 5-5 5"/><path d="M20 5v14"/>',
    Working: '<path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/>', Waiting: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    Done: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="m8 12.5 3 3 5-6" stroke="var(--canvas)"/>', Failed: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>',
    "Not confirmed": '<path d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z"/><path d="M10 9.8a2.2 2.2 0 1 1 3 2c-.6.3-1 .7-1 1.4M12 16v.1"/>', Offline: P.cloudoff,
  };
  const tag = (w, cls = "") => `<span class="st-tag ${cls}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPE[w] || SHAPE.Ready}</svg>${esc(w)}</span>`;

  /* ---------- data (prototype) ---------- */
  const TOOLS = window.STEER_TOOLS || [];
  const dupTitles = TOOLS.reduce((m, t) => ((m[t.title] = (m[t.title] || 0) + 1), m), {});
  const tTitle = (t) => (dupTitles[t.title] > 1 ? `${t.title} (${t.engine.replace(/_/g, " ")})` : t.title);
  const tool = (n) => TOOLS.find((t) => t.name === n);
  const D = {
    pinned: ["shop_sale_record", "finance_add_expense", "tasks_add", "ocr_scan", "edu_goal_create", "people_call_start", "email_fetch_recent", "web_search"],
    products: [
      { id: "rice", name: "Rice, 50 kg bag", img: "product-rice", price: 64500, stock: 4, re: 6, cost: 58000, cat: "Food", packs: [["50 kg bag", 64500], ["25 kg bag", 33000], ["Paint cup", 1400]] },
      { id: "milk", name: "Evaporated milk", img: "product-evaporated-milk", price: 9800, stock: 6, re: 10, cost: 8600, cat: "Food", packs: [["Carton of 24", 9800], ["Single tin", 450]] },
      { id: "noodles", name: "Instant noodles", img: "product-instant-noodles", price: 7200, stock: 1, re: 5, cost: 6300, cat: "Food", packs: [["Carton of 40", 7200], ["Single pack", 200]] },
      { id: "drinks", name: "Soft drinks", img: "product-soft-drinks", price: 4800, stock: 18, re: 8, cost: 4100, cat: "Drinks", packs: [["Crate of 12", 4800], ["Single bottle", 450]] },
      { id: "oil", name: "Vegetable oil, 1 L", img: "product-cooking-oil", price: 3200, stock: 22, re: 10, cost: 2700, cat: "Food", packs: [["1 litre", 3200], ["5 litres", 15000]] },
      { id: "soap", name: "Bar soap", img: "product-soap", price: 850, stock: 40, re: 15, cost: 650, cat: "Household", packs: [["Single bar", 850], ["Pack of 6", 4800]] },
      { id: "sugar", name: "Sugar, 1 kg", img: "product-sugar", price: 2100, stock: 14, re: 8, cost: 1800, cat: "Food", packs: [["1 kg", 2100], ["500 g", 1100]] },
      { id: "bread", name: "Sliced bread", img: "product-bread", price: 1500, stock: 9, re: 6, cost: 1200, cat: "Food", packs: [["Loaf", 1500]] },
    ],
    approvals: [
      { id: "a1", kind: "Email", action: "Send order email", to: "Kemi Stores · orders@kemistores.ng", img: "product-evaporated-milk", body: "Hello Kemi,\nPlease send 20 cartons of evaporated milk and 10 bags of rice by Friday. Payment on delivery as usual.\nThanks, Tola", when: "Now, when you confirm", undo: "No. Email can't be unsent", src: "You asked STEER to restock low items · 10:02", external: true },
      { id: "a2", kind: "Shop", action: "Record debt payment", to: "Mr. Okafor", img: "person-middle-aged-man", body: "₦12,500 paid against a balance of ₦30,000.\nNew balance: ₦17,500.", when: "Recorded at 09:20 today", undo: "Yes, for 10 minutes", src: "From the receipt you scanned · 09:24", external: false },
    ],
    blocks: [
      { t: "08:00", title: "Open the shop", sub: "Reminder 10 min before", st: "done" },
      { t: "10:30", title: "Supplier call with Mr. Bayo", sub: "Important · alarm on", st: "now" },
      { t: "13:00", title: "Lunch break", sub: "Flexible", st: "" },
      { t: "16:00", title: "Statistics: chapter 4", sub: "Learning goal · 45 min", st: "" },
      { t: "19:30", title: "Close the till and count", sub: "Reminder 15 min before", st: "" },
    ],
    plan: [["Check stock levels", "done"], ["Find items below reorder level", "done"], ["Draft the order email", "now"], ["Ask you before sending", ""]],
    cart: { rice: 1, drinks: 2 },
  };

  /* ---------- router ---------- */
  const routes = [];
  const screen = (pattern, o) => routes.push({ ...o, re: new RegExp("^" + pattern.replace(/:[a-z]+/gi, "([^/]+)") + "$"), keys: (pattern.match(/:[a-z]+/gi) || []).map((k) => k.slice(1)) });
  const go = (p) => (location.hash = "#/" + p);
  let cleanup = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); };
  const every = (fn, ms) => { const t = setInterval(fn, ms); cleanup.push(() => clearInterval(t)); };
  const frame = (fn) => { let on = true, id; const loop = (t) => { if (!on) return; fn(t); id = requestAnimationFrame(loop); }; id = requestAnimationFrame(loop); cleanup.push(() => { on = false; cancelAnimationFrame(id); }); };

  const TABS = [["home", "Home", "home"], ["tools", "Tools", "grid"], ["steer", "STEER", "orb"], ["shop", "Shop", "bag"], ["settings", "Settings", "gear"]];
  function nav(active, hide) {
    const n = document.getElementById("nav");
    if (!n.dataset.built) {
      n.innerHTML = '<span class="lozenge" id="loz"></span>' + TABS.map(([id, l, i]) => `<a href="#/${id}" data-tab="${id}">${i === "orb" ? '<span class="orb navorb breath"></span>' : ic(i)}<span>${l}</span><span class="pip"></span></a>`).join("");
      n.dataset.built = 1;
    }
    n.classList.toggle("hide", !!hide);
    n.querySelectorAll("a").forEach((a) => (a.dataset.tab === active ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    const a = n.querySelector('a[aria-current="page"]'), l = document.getElementById("loz");
    if (a) { l.style.opacity = 1; l.style.left = a.offsetLeft + "px"; l.style.width = a.offsetWidth + "px"; } else l.style.opacity = 0;
  }
  const statusbar = () => `<div class="statusbar"><span class="num">9:41</span><span class="si">${ic("wifi", "s")}<span class="batt"></span></span></div>`;

  function route() {
    cleanup.forEach((f) => f()); cleanup = [];
    closeSheet(true);
    const path = (location.hash || "#/welcome").slice(2);
    let hit, params = {};
    for (const r of routes) { const m = path.match(r.re); if (m) { hit = r; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); break; } }
    if (!hit) { go("home"); return; }
    const v = document.getElementById("view");
    v.className = (hit.dark ? "dark " : "") + (hit.full ? "full " : "") + (hit.photo ? "photo" : "");
    v.innerHTML = statusbar() + `<div class="route" data-screen="${hit.id}">${hit.render(params)}</div>`;
    v.scrollTop = 0;
    nav(hit.tab, hit.full);
    hit.mount && hit.mount(v, params);
    v.querySelectorAll("[data-count]").forEach(countUp);
    requestAnimationFrame(() => v.querySelectorAll("[data-w]").forEach((e) => (e.style.width = e.dataset.w)));
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); go(g.dataset.go); return; }
    if (e.target.closest("[data-back]")) { e.preventDefault(); history.length > 1 ? history.back() : go("home"); }
  });

  /* ---------- shared pieces ---------- */
  const bar = ({ title = "", back = true, right = "" } = {}) => `<div class="bar">${back ? `<button class="ib" data-back aria-label="Back">${ic("back")}</button>` : ""}<div class="grow bt">${esc(title)}</div>${right || (back ? '<span style="width:48px"></span>' : "")}</div>`;
  const row = ({ th = "", img = "", round = false, title, sub = "", rv = "", goTo = "", attrs = "" }) => `<button class="r" ${goTo ? `data-go="${goTo}"` : ""} ${attrs}>${img ? `<span class="th ${round ? "round" : ""}"><img src="${IMG(img)}" alt=""></span>` : th ? `<span class="th">${ic(th)}</span>` : ""}<span class="tx"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</span><span class="rv">${rv}${goTo ? ic("chev", "s") : ""}</span></button>`;
  const sechead = (t, link = "", to = "") => `<div class="sec-head"><h2 class="section">${esc(t)}</h2>${link ? `<a class="link" href="#/${to}">${esc(link)}${ic("chev", "s")}</a>` : ""}</div>`;

  function countUp(el) {
    const to = +el.dataset.count, pre = el.dataset.pre || "", fmt = (n) => pre + Math.round(n).toLocaleString("en-NG");
    if (RM()) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), d = 560;
    const f = (t) => { const k = Math.min(1, (t - t0) / d); el.textContent = fmt(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  function sheet(html, { label = "Sheet" } = {}) {
    const root = document.getElementById("overlay");
    root.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grab"></div>${html}</div>`;
    requestAnimationFrame(() => root.querySelectorAll(".scrim,.sheet").forEach((n) => n.classList.add("on")));
    root.querySelector(".scrim").onclick = () => closeSheet();
    root.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => closeSheet()));
    const s = root.querySelector(".sheet"); setTimeout(() => (s.querySelector("button,input") || s).focus(), 280);
    return s;
  }
  function closeSheet(now) {
    const root = document.getElementById("overlay"); if (!root.firstChild) return;
    if (now) { root.innerHTML = ""; return; }
    root.querySelectorAll(".scrim,.sheet").forEach((n) => n.classList.remove("on")); setTimeout(() => (root.innerHTML = ""), 260);
  }
  const sheetHead = (t) => `<div class="sh"><h2 class="title" style="font-size:24px;line-height:30px">${esc(t)}</h2><button class="ib" data-close aria-label="Close">${ic("close")}</button></div>`;
  function toast(msg, undo) {
    const root = document.getElementById("toasts");
    root.innerHTML = `<div class="toast" role="status">${ic("check", "s")}<span>${esc(msg)}</span>${undo ? "<button>Undo</button>" : ""}</div>`;
    const t = root.firstChild; requestAnimationFrame(() => t.classList.add("on"));
    if (undo) t.querySelector("button").onclick = () => { t.classList.remove("on"); undo(); };
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 4500);
  }
  /* progress line travels toward the result, then resolves */
  function run(btn, { word = "Done", unknown = false, then } = {}) {
    if (btn.classList.contains("busy")) return;
    const lbl = btn.querySelector(".lb") || btn; btn.classList.add("busy"); lbl.textContent = "Working"; btn.setAttribute("aria-busy", "true");
    setTimeout(() => {
      btn.classList.remove("busy"); btn.removeAttribute("aria-busy");
      if (unknown) { btn.classList.add("unknown"); lbl.innerHTML = "Not confirmed · Check status"; then && then("unknown"); return; }
      lbl.innerHTML = ic("check", "s") + " " + esc(word); setTimeout(() => then && then("done"), 380);
    }, RM() ? 300 : 1100);
  }
  function confirmSheet({ title, lines, confirm = "Confirm", note = "", unknownDemo = false, onResult }) {
    const s = sheet(`${sheetHead(title)}${note ? `<p class="small mt8">${esc(note)}</p>` : ""}<dl class="exact">${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <div class="mt24" style="display:flex;gap:10px"><button class="btn sec" data-close>Cancel</button><button class="btn pri" style="flex:1" id="cfm"><span class="lb">${esc(confirm)}</span><span class="trail"></span></button></div>
      ${unknownDemo ? '<button class="link mt8" id="unk">Preview: the result can\'t be confirmed</button>' : ""}`, { label: title });
    s.querySelector("#cfm").onclick = (e) => run(e.currentTarget, { word: "Confirmed", then: () => { closeSheet(); onResult && onResult("done"); } });
    const u = s.querySelector("#unk"); if (u) u.onclick = () => run(s.querySelector("#cfm"), { unknown: true, then: () => setTimeout(() => { closeSheet(); onResult && onResult("unknown"); }, 900) });
  }
  const receipt = ({ title, sub, undo = "", unknown = false }) => unknown
    ? `<div class="receipt"><div style="display:flex;gap:14px;align-items:center">${tag("Not confirmed")}</div><h2 class="section mt12">${esc(title)}</h2><p class="small mt8">${esc(sub)} We didn't get a reply, so STEER won't try again by itself.</p><div class="mt16" style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ink" onclick="this.querySelector('span').textContent='Checking…'"><span>Check status</span></button><button class="btn sec" data-go="home">Home</button></div></div>`
    : `<div class="receipt"><div style="display:flex;gap:14px;align-items:center"><span class="ok">${ic("check")}</span><div><b class="heading">${esc(title)}</b><div class="small num">${esc(sub)}</div></div></div>${undo ? `<p class="small mt12">${esc(undo)}</p><button class="btn sec mt12" id="rundo">${ic("undo", "s")} Undo</button>` : ""}<button class="btn ink full mt12" data-go="home">Done</button></div>`;
  const nowTime = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  /* standard action row: Save draft · Share · Send nearby · Export · Ask STEER · Remind · Pin · More */
  const STD = [["save", "Save draft"], ["share", "Share"], ["near", "Send nearby"], ["export", "Export"], ["spark", "Ask STEER"], ["remind", "Remind"], ["pin", "Pin"], ["more", "More"]];
  const stdRow = () => `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">${STD.map(([i, l]) => `<button class="qa" data-std="${l}" style="padding:6px 0"><span class="c" style="width:52px;height:52px">${ic(i)}</span><span>${l}</span></button>`).join("")}</div>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-std]"); if (!b) return;
    const a = b.dataset.std;
    if (a === "Ask STEER") return go("steer/chat");
    if (a === "Remind") return sheet(`${sheetHead("Remind me")}<div class="chips mt16" role="group" aria-label="When">${["In 1 hour", "This evening", "Tomorrow, 09:00", "Pick a time"].map((c, i) => `<button class="chip" aria-pressed="${i === 2}">${c}</button>`).join("")}</div><button class="btn pri full mt24" data-close id="rem">Set reminder</button>`, { label: "Remind me" }).querySelector("#rem").addEventListener("click", () => toast("Reminder set for tomorrow, 09:00"));
    if (a === "Send nearby") return sheet(`${sheetHead("Send nearby")}<p class="small mt8">Phones with STEER on the same Wi-Fi or hotspot. Nothing goes through the internet.</p><div class="list mt16">${row({ img: "person-shopkeeper-woman", round: true, title: "Amaka's phone", sub: "amaka.k · same Wi-Fi", rv: '<span class="link">Send</span>', attrs: "data-close" })}</div>`, { label: "Send nearby" });
    if (a === "More") { const s = sheet(`${sheetHead("More")}<div class="list mt16">${row({ th: "copy", title: "Duplicate", sub: "Make an editable copy", attrs: 'data-close data-t="Copy created"' })}${row({ th: "undo", title: "Undo last change", attrs: 'data-close data-t="Last change undone"' })}${row({ th: "trash", title: "Delete", sub: "Asks you to confirm", attrs: 'id="del"' })}</div>`, { label: "More actions" });
      s.querySelectorAll("[data-t]").forEach((x) => x.addEventListener("click", () => toast(x.dataset.t)));
      s.querySelector("#del").onclick = () => confirmSheet({ title: "Delete this?", lines: [["What", "This item and its history"], ["Can it be undone", "Yes, for 10 seconds"]], confirm: "Delete", onResult: () => toast("Deleted", () => toast("Restored")) });
      return; }
    toast({ "Save draft": "Saved as a draft", Share: "Opening share options", Export: "Exported as PDF", Pin: "Pinned to Home" }[a]);
  });

  /* ======================= SCREENS ======================= */

  /* 1. First open (S5) — dark, immersive */
  const PURPOSES = [["Run my shop", "shop-interior"], ["Study", "learning-student-studying"], ["Teach", "person-teacher"], ["Learn a skill", "learning-textbook-notebook"]];
  screen("welcome", { id: "S5", dark: true, full: true, render: () => `<div class="atmos grain" style="--ly:-6%"></div><div class="agent pad" style="padding-bottom:24px">
      <span class="orb breath" style="width:56px;height:56px;margin-top:20px"></span>
      <h1 class="display-xl mt24">What will you use STEER for?</h1>
      <p class="body mt12" style="color:var(--on-night-2)">Pick any. Home and Tools put these first. You can change this in Settings.</p>
      <div class="pickgrid mt24 stg">${PURPOSES.map(([l, im]) => `<button class="pick" aria-pressed="false"><img src="${IMG(im)}" alt=""><span class="pk">${esc(l)}</span><span class="tick">${ic("check", "s")}<span class="sr">Selected</span></span></button>`).join("")}</div>
      <div class="chips mt16" role="group" aria-label="More uses">${["Plan my day", "Money", "Customer care", "Talk to people", "Make content"].map((c) => `<button class="chip" aria-pressed="false">${c}</button>`).join("")}</div>
      <div style="flex:1;min-height:24px"></div>
      <p class="small" style="display:flex;gap:8px;align-items:center;margin-bottom:14px">${ic("lock", "s")} Private by design · Tools work offline</p>
      <button class="btn pri full" data-go="home" id="cont"><span>Continue</span>${ic("arrow", "s")}</button>
      <button class="link" style="align-self:center;margin-top:6px" data-go="home">Skip for now</button></div>`,
    mount: (v) => v.querySelectorAll(".pick,.chip").forEach((b) => (b.onclick = () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"))) });

  /* 2. Home (S11) — ivory, healthcare hierarchy, one orange focal hero */
  screen("home", { id: "S11", tab: "home", render: () => `
    <div class="bar" style="padding-top:8px"><span class="th" style="width:48px;height:48px;border-radius:50%;overflow:hidden;flex:none"><img src="${IMG("person-shopkeeper-woman")}" alt="Tola"></span>
      <div class="grow"><div class="small">Good evening</div><div class="heading">Tola</div></div>
      <button class="ib" data-go="approvals" aria-label="Needs you, 2 items">${ic("bell")}<span class="badge"></span></button></div>
    <div class="pad">
      <label class="search mt16">${ic("search")}<input id="find" placeholder="Find a tool or ask STEER" aria-label="Find a tool or ask STEER" autocomplete="off"></label>
      <div id="found"></div>
      <div id="hb" class="stg">
        <div class="hero mt24"><span class="flare"></span><img class="pic" src="${IMG("person-middle-aged-man")}" alt="">
          <div class="lbl">Next up · in 25 min</div><h2 class="section mt12" style="max-width:62%">Supplier call with Mr. Bayo</h2>
          <div class="sub">10:30 · Important · alarm on</div><a class="go" href="#/dayplan">Open day plan <span class="c">${ic("arrow", "s")}</span></a></div>
        <div class="metrics"><div><span class="label">Sales today</span><b class="num" data-count="48200" data-pre="₦">₦0</b></div><div><span class="label">Tasks left</span><b class="num" data-count="3">0</b></div><div><span class="label">Needs you</span><b class="num" data-count="2">0</b></div></div>
        <div>${sechead("Pinned tools", "Edit", "home")}<div class="quick">${D.pinned.map((n) => { const t = tool(n) || { title: n, area: "" }; return `<a class="qa" href="#/tools/${n}"><span class="c">${ic(AREA_IC[t.area])}</span><span>${esc(t.title)}</span></a>`; }).join("")}</div></div>
        <div>${sechead("Needs you", "See all", "approvals")}<div class="list">${D.approvals.map((a) => row({ img: a.img, round: a.kind !== "Email", title: a.action, sub: a.to.split(" · ")[0], rv: tag("Needs you", "approvals"), goTo: "approvals/" + a.id })).join("")}</div></div>
        <div>${sechead("Today", "Day plan", "dayplan")}<div class="list">${D.blocks.slice(1, 4).map((b) => row({ th: "clock", title: b.title, sub: b.t + " · " + b.sub, goTo: "dayplan" })).join("")}</div></div>
        <div>${sechead("Keep learning")}<a class="card" href="#/learn/goal" style="display:flex;gap:14px;align-items:center;text-decoration:none;color:inherit;padding:12px"><img src="${IMG("learning-textbook-notebook")}" alt="" style="width:72px;height:72px;border-radius:16px;object-fit:cover"><span style="flex:1"><b class="heading">Statistics exam</b><span class="small" style="display:block">4 days left · chapter 4 today</span><span class="meter mt8" style="display:block"><i data-w="62%"></i></span></span>${ic("chev", "s")}</a></div>
      </div></div>`,
    mount: (v) => {
      const f = v.querySelector("#find"), out = v.querySelector("#found"), hb = v.querySelector("#hb");
      f.oninput = () => { const q = f.value.trim().toLowerCase(); if (!q) { out.innerHTML = ""; hb.hidden = false; return; } hb.hidden = true;
        const hits = TOOLS.filter((t) => !t.agentOnly && (t.title + " " + t.name + " " + t.description).toLowerCase().includes(q)).slice(0, 6);
        out.innerHTML = `<div class="list mt16 stg">${hits.map((t) => row({ th: AREA_IC[t.area], title: tTitle(t), sub: t.area, goTo: "tools/" + t.name })).join("")}${row({ th: "spark", title: `Ask STEER: “${f.value.trim()}”`, sub: "Uses AI", goTo: "steer/chat" })}</div>${hits.length ? "" : '<p class="small mt12">No tool has that name. STEER can still help.</p>'}`; };
    } });

  /* 3. STEER start (S16) — edge-to-edge atmosphere, question in the lower-middle third */
  const STEPS = [["box", "Restock low items", "3 items below reorder level"], ["cal", "Plan my day", "5 blocks, 1 alarm"], ["msg", "Summarise my email", "12 unread since morning"], ["book", "Quiz me on chapter 4", "10 questions"], ["phone", "Call Mr. Bayo", "Nearby or internet"]];
  const CMDS = [["/model", "Choose the model for this chat"], ["/skill", "Use one of your saved skills"], ["/skill-creator", "Teach STEER a new skill (you approve it)"], ["/tools", "List the tools STEER can use"], ["/voice", "Talk instead of typing"], ["/new", "Start a new chat"], ["/help", "What STEER can do"]];
  screen("steer", { id: "S16", tab: "steer", dark: true, render: () => `<div class="atmos grain" id="atm"></div><div class="agent">
      <div class="bar"><span class="orb breath" style="width:40px;height:40px;margin-left:4px"></span><div class="grow"><div class="heading">STEER</div><div class="small">Ready · tools work offline</div></div>
        <button class="ib" id="hist" aria-label="Past chats">${ic("history")}</button></div>
      <div style="flex:1;min-height:150px"></div>
      <div class="pad"><p class="small">Good evening, Tola</p><h1 class="display-xl mt8">What are we doing today?</h1></div>
      <div class="pad mt24"><div class="peek stg">${STEPS.map(([i, t, s]) => `<button class="nstep glass" data-go="steer/chat"><span class="mk">${ic(i, "s")}</span><span><b>${t}</b><br><span>${s}</span></span></button>`).join("")}</div></div>
      <div class="pad" style="padding-bottom:8px"><div id="cmds"></div>
        <div class="composer glass mt12"><label class="sr" for="ask">Message STEER</label><textarea id="ask" rows="2" placeholder="Ask STEER, or type / for commands"></textarea>
          <div class="row"><button class="ib" aria-label="Attach a file or photo">${ic("clip")}</button><button class="ctx" id="model"><span class="dotlive"></span>Smart model</button><span style="flex:1"></span><button class="mic" id="mic" aria-label="Talk to STEER">${ic("mic")}</button></div></div></div></div>`,
    mount: (v) => {
      const ask = v.querySelector("#ask"), mic = v.querySelector("#mic"), cmds = v.querySelector("#cmds"), atm = v.querySelector("#atm");
      if (!RM()) frame((t) => atm.style.setProperty("--lx", 50 + Math.sin(t / 2600) * 14 + "%"));
      ask.oninput = () => { const t = ask.value, has = !!t.trim(); mic.innerHTML = ic(has ? "up" : "mic"); mic.setAttribute("aria-label", has ? "Send" : "Talk to STEER");
        cmds.innerHTML = t.startsWith("/") ? `<div class="panel stg" style="padding:6px">${CMDS.filter(([c]) => c.startsWith(t.split(" ")[0])).map(([c, d]) => `<button class="r" style="color:var(--on-night)" data-cmd="${c}"><span class="tx"><b>${c}</b><span style="color:var(--on-night-2)">${d}</span></span></button>`).join("")}</div>` : "";
        cmds.querySelectorAll("[data-cmd]").forEach((b) => (b.onclick = () => { ask.value = b.dataset.cmd + " "; ask.focus(); ask.oninput(); })); };
      mic.onclick = () => go(ask.value.trim() ? "steer/chat" : "steer/voice");
      v.querySelector("#model").onclick = () => sheet(`${sheetHead("Model for this chat")}<div class="list mt16">${[["Smart", "Best answers · free tier"], ["Fast", "Quicker, shorter answers"], ["Your OpenRouter key", "nemotron-3.5-super · billed to you"]].map(([a, b], i) => row({ th: i ? "spark" : "check", title: a, sub: b, attrs: "data-close" })).join("")}</div><label class="r card mt12" style="border-radius:18px"><span class="tx"><b>Keep as my default</b><span>Used for new chats</span></span><input type="checkbox" class="sw"></label>`, { label: "Model" });
      v.querySelector("#hist").onclick = () => sheet(`${sheetHead("Past chats")}<div class="list mt16">${[["Restock", "Today, 10:02"], ["Chapter 4 quiz", "Yesterday"], ["Plan the week", "Monday"], ["Price for 50 shirts", "Sunday"]].map(([a, b]) => row({ th: "msg", title: a, sub: b, goTo: "steer/chat" })).join("")}</div>`, { label: "Past chats" });
    } });

  /* 4. Voice (S99) — signature: full-screen stage, light follows the object */
  const SAID = "Restock the items that are running low and order from Kemi Stores".split(" ");
  screen("steer/voice", { id: "S99", tab: "steer", dark: true, full: true, render: () => `<div class="atmos" id="vatm" style="--ly:34%"></div><div class="agent" style="align-items:center;padding:0 24px 28px">
      <div style="display:flex;width:100%;align-items:center;justify-content:space-between;min-height:56px"><button class="chip" data-go="steer">${ic("close", "s")} Close</button><span class="bebas num" id="tmr" style="font-size:30px;color:var(--on-night-2)" aria-label="Time listening">00:00</span></div>
      <div class="orb-stage mt24" style="width:280px;height:280px"><span class="glow" id="vg" style="width:340px;height:340px"></span><span class="ring" id="r1" style="width:250px;height:250px"></span><span class="ring" id="r2" style="width:280px;height:280px;opacity:.5"></span><span class="orb" id="vo" style="width:190px;height:190px"></span></div>
      <p class="small mt16" id="vs" style="display:flex;align-items:center;gap:8px" aria-live="polite"><span class="ctx" style="min-height:32px;padding:0 12px;border:0;background:rgba(255,255,255,.08)"><span class="dotlive"></span>Listening</span></p>
      <p class="display mt16" id="words" style="text-align:center;min-height:120px;font-size:30px;line-height:38px" aria-live="polite"></p>
      <div style="flex:1"></div>
      <div style="display:flex;align-items:flex-start;justify-content:center;gap:34px;width:100%">
        <div style="text-align:center"><button class="ib" style="width:56px;height:56px" data-go="steer" aria-label="Type instead">${ic("keyboard")}</button><div class="small mt8">Type</div></div>
        <div style="text-align:center"><button class="mic big" id="vstop" aria-label="Stop listening">${ic("stop", "l")}</button><div class="small mt8" id="vstopl">Stop</div></div>
        <div style="text-align:center"><button class="ib" style="width:56px;height:56px" data-go="steer/chat" aria-label="Send to STEER">${ic("up")}</button><div class="small mt8">Send</div></div></div></div>`,
    mount: (v) => {
      const o = v.querySelector("#vo"), g = v.querySelector("#vg"), r1 = v.querySelector("#r1"), atm = v.querySelector("#vatm"), w = v.querySelector("#words"), tm = v.querySelector("#tmr");
      let listening = true, lvl = 0, i = 0, secs = 0;
      every(() => { if (listening) { secs++; tm.textContent = "00:" + String(secs).padStart(2, "0"); } }, 1000);
      every(() => {
        if (i >= SAID.length) { if (listening) { listening = false; v.querySelector("#vs").innerHTML = `<span class="ctx" style="min-height:32px;padding:0 12px;border:0;background:rgba(255,255,255,.08)">${ic("check", "s")} Heard you · tap Send or keep talking</span>`; v.querySelector("#vstopl").textContent = "Talk"; } return; }
        const spans = w.querySelectorAll("span"); spans.forEach((s) => (s.style.color = ""));
        w.insertAdjacentHTML("beforeend", (i ? " " : "") + `<span class="lift" style="color:var(--on-night-3)">${SAID[i++]}</span>`);
      }, 300);
      if (!RM()) frame((t) => { const target = listening ? 0.35 + 0.65 * Math.abs(Math.sin(t / 170) * Math.sin(t / 410 + 1)) : 0.06; lvl += (target - lvl) * 0.12;
        const s = 1 + lvl * 0.09; o.style.transform = `scale(${s.toFixed(3)})`; g.style.transform = `scale(${(0.9 + lvl * 0.3).toFixed(3)})`; g.style.opacity = (0.55 + lvl * 0.45).toFixed(2); r1.style.transform = `scale(${(1 + lvl * 0.06).toFixed(3)})`;
        atm.style.setProperty("--ly", 30 + lvl * 8 + "%"); });
      v.querySelector("#vstop").onclick = () => (listening || i < SAID.length ? go("steer/chat") : go("steer/voice"));
    } });

  /* 5. Chat (S16 thread) — dark thread panel, orange user bubbles, visible working states */
  const todoHtml = (p) => p.map(([s, st]) => `<div class="it ${st}"><span class="st">${st === "done" ? ic("check", "s") : ""}</span><span class="tx body">${esc(s)}</span>${st === "now" ? '<span class="sr">In progress</span>' : st === "done" ? '<span class="sr">Done</span>' : ""}</div>`).join("");
  screen("steer/chat", { id: "S16-chat", tab: "steer", dark: true, full: true, render: () => `<div class="atmos low"></div><div class="agent">
      <div class="bar"><button class="ib" data-go="steer" aria-label="Back to STEER">${ic("back")}</button><div class="grow bt">Restock</div><button class="ib" id="todo" aria-label="STEER's to-do list">${ic("list")}</button></div>
      <div class="thread" id="th">
        <div class="u lift">Restock the items that are running low</div>
        <div class="s lift" style="animation-delay:.12s"><span class="orb"></span><p>I checked your stock. Three items are below their reorder level: rice (4 bags), evaporated milk (6 cartons) and instant noodles (1 carton).</p></div>
        <div class="panel lift todo" style="animation-delay:.22s;margin-left:40px"><div style="display:flex;justify-content:space-between;align-items:center;min-height:48px"><span class="label">STEER's to-do</span><button class="link" id="todo2">Edit</button></div><div id="plan">${todoHtml(D.plan)}</div></div>
        <div class="working lift" id="work" style="animation-delay:.3s;margin-left:40px"><span class="spin"></span><span style="flex:1">Drafting the order email</span><button class="chip" id="stop" style="min-height:44px">${ic("stop", "s")} Stop</button></div>
      </div>
      <div style="flex:1"></div>
      <div class="pad" style="position:sticky;bottom:0;padding-bottom:16px;padding-top:8px"><div class="composer glass" style="display:flex;align-items:flex-end;gap:8px;padding:8px"><button class="ib" aria-label="Attach">${ic("clip")}</button><label class="sr" for="rep">Reply to STEER</label><textarea id="rep" rows="1" placeholder="Reply to STEER" style="min-height:48px"></textarea><button class="mic" data-go="steer/voice" aria-label="Talk">${ic("mic")}</button></div></div></div>`,
    mount: (v) => {
      const plan = D.plan.map((x) => [...x]), th = v.querySelector("#th"), work = v.querySelector("#work"), view = document.getElementById("view");
      const openTodo = () => { const s = sheet(`${sheetHead("STEER's to-do")}<p class="small mt8">Edit, reorder or remove steps. STEER follows this list and asks before anything leaves the app.</p><div class="list mt16">${plan.map(([t, st]) => `<div class="r"><span class="th">${st === "done" ? ic("check") : ic("clock")}</span><input class="input" style="border:0;min-height:44px;padding:0" value="${esc(t)}" aria-label="Step"><span class="sr">${st || "Next"}</span></div>`).join("")}</div><button class="btn sec full mt12">${ic("plus", "s")} Add a step</button><button class="btn pri full mt12" data-close id="sv">Save changes</button>`, { label: "STEER's to-do" }); s.querySelector("#sv").addEventListener("click", () => toast("To-do list updated")); };
      v.querySelector("#todo").onclick = openTodo; v.querySelector("#todo2").onclick = openTodo;
      v.querySelector("#stop").onclick = () => { work.innerHTML = `${tag("Waiting")}<span style="flex:1">Stopped. Nothing was sent.</span><button class="chip" id="res" style="min-height:44px">Resume</button>`; work.querySelector("#res").onclick = () => go("steer/chat"); cleanup.forEach((f) => f()); cleanup = []; };
      later(() => {
        plan[2][1] = "done"; plan[3][1] = "now"; v.querySelector("#plan").innerHTML = todoHtml(plan);
        work.remove();
        th.insertAdjacentHTML("beforeend", `<div class="panel lift" style="margin-left:40px" id="q"><span class="label">STEER is asking</span><p class="heading mt8">Rice is cheaper at Bayo Foods this week (₦61,000 instead of ₦64,500). Who should I order rice from?</p><div class="chips mt16" role="group" aria-label="Answer">${["Kemi Stores", "Bayo Foods", "Skip rice for now"].map((c) => `<button class="chip wrap">${c}</button>`).join("")}</div></div>`);
        th.querySelectorAll("#q .chip").forEach((c) => (c.onclick = () => {
          const ans = c.textContent; th.querySelector("#q").remove();
          th.insertAdjacentHTML("beforeend", `<div class="u lift">${esc(ans)}</div><div class="s lift" style="animation-delay:.14s"><span class="orb"></span><p>Done. The order email to Kemi Stores is ready. Nothing is sent until you approve it.</p></div>
            <div class="panel lift" style="animation-delay:.26s;margin-left:40px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="label">Ready for you</span>${tag("Needs you", "approvals")}</div>
            <dl class="mt12" style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:15px;line-height:22px"><dt style="color:var(--on-night-3)">Action</dt><dd>Send email</dd><dt style="color:var(--on-night-3)">To</dt><dd>Kemi Stores</dd><dt style="color:var(--on-night-3)">Order</dt><dd>20 cartons of milk, 10 bags of rice</dd><dt style="color:var(--on-night-3)">Undo</dt><dd>Not possible once sent</dd></dl>
            <div class="mt16" style="display:flex;gap:10px"><button class="btn sec" id="nn">Not now</button><button class="btn pri" style="flex:1" data-go="approvals/a1">Review and send</button></div></div>`);
          th.querySelector("#nn").onclick = () => toast("Kept in Needs you");
          view.scrollTo({ top: view.scrollHeight, behavior: RM() ? "auto" : "smooth" });
        }));
        view.scrollTo({ top: view.scrollHeight, behavior: RM() ? "auto" : "smooth" });
      }, 2600);
    } });

  /* 6. Needs you (S19) */
  screen("approvals", { id: "S19", tab: "home", render: () => `${bar({ title: "Needs you" })}<div class="pad">
      <p class="body mt8" style="color:var(--text-2)">STEER waits for you before anything leaves the app, costs money or can't be undone. Each item is reviewed on its own.</p>
      <div class="list mt24 stg">${D.approvals.map((a) => row({ img: a.img, round: a.kind !== "Email", title: a.action, sub: a.to.split(" · ")[0] + " · " + a.kind, rv: tag("Needs you", "approvals"), goTo: "approvals/" + a.id })).join("")}</div>
      ${sechead("Earlier today")}<div class="list">${row({ th: "msg", title: "Reply to Amaka", sub: "Sent 08:12", rv: tag("Done") })}${row({ th: "wallet", title: "Pay electricity bill", sub: "Bank didn't reply", rv: tag("Not confirmed"), goTo: "approvals/a1?unknown" })}</div></div>` });

  /* 7. Approval detail + final confirm (S19-detail / S20) */
  screen("approvals/:id", { id: "S19-detail", tab: "home", render: ({ id }) => { const a = D.approvals.find((x) => x.id === id.split("?")[0]) || D.approvals[0]; return `${bar({ title: "Review" })}<div class="pad" id="ap">
      <span class="label">${esc(a.kind)} · asked by STEER</span><h1 class="title mt8">${esc(a.action)}</h1>
      <dl class="exact"><dt>Action</dt><dd>${esc(a.action)}</dd><dt>${a.kind === "Email" ? "To" : "Customer"}</dt><dd>${esc(a.to)}</dd><dt>${a.kind === "Email" ? "Exact message" : "What changes"}</dt><dd>${esc(a.body)}</dd><dt>When</dt><dd>${esc(a.when)}</dd><dt>Can it be undone</dt><dd>${esc(a.undo)}</dd></dl>
      <div class="card mt12" style="display:flex;gap:14px;align-items:center;padding:12px"><img src="${IMG(a.img)}" alt="" style="width:56px;height:56px;border-radius:14px;object-fit:cover"><div><b class="heading">Why STEER asked</b><div class="small">${esc(a.src)}</div></div></div>
      <div class="list mt12">${row({ th: "pen", title: "Edit before approving", sub: "Change the text or recipient", goTo: "steer/chat" })}</div></div>
      <div class="dock" id="apd"><button class="btn sec" id="rej">Reject</button><button class="btn pri" id="ok"><span class="lb">${a.external ? "Approve and send" : "Approve"}</span><span class="trail"></span></button></div>`; },
    mount: (v, { id }) => {
      const a = D.approvals.find((x) => x.id === id.split("?")[0]) || D.approvals[0];
      const done = (res) => { v.querySelector("#apd").remove(); v.querySelector("#ap").innerHTML = receipt(res === "unknown" ? { title: a.action, sub: `Sent ${nowTime()} to ${a.to.split(" · ")[0]}.`, unknown: true } : { title: a.external ? "Email sent" : "Payment recorded", sub: `${nowTime()} today · ${a.to.split(" · ")[0]}`, undo: a.external ? "" : "You can undo this for 10 minutes." });
        const u = v.querySelector("#rundo"); if (u) u.onclick = () => { toast("Payment removed. Balance back to ₦30,000"); go("approvals"); }; };
      if (id.includes("unknown")) return done("unknown");
      v.querySelector("#rej").onclick = () => { toast("Rejected. STEER won't do this", () => toast("Back in Needs you")); go("approvals"); };
      v.querySelector("#ok").onclick = (e) => a.external
        ? confirmSheet({ title: "Send this email?", note: "Email leaves STEER and can't be unsent.", lines: [["To", a.to], ["Message", a.body]], confirm: "Send now", unknownDemo: true, onResult: done })
        : run(e.currentTarget, { word: "Approved", then: () => done("done") });
    } });

  /* 8. Tools hub (S63) — all 289, search, area filter */
  screen("tools", { id: "S63", tab: "tools", render: () => `<div class="bar"><div class="grow"><h1 class="title" style="padding-left:4px">Tools</h1></div><span class="bebas num" style="font-size:34px;color:var(--text-2);padding-right:6px" aria-label="${TOOLS.length} tools">${TOOLS.length}</span></div>
      <div class="pad"><label class="search mt8">${ic("search")}<input id="tq" placeholder="Search all ${TOOLS.length} tools" aria-label="Search all tools" autocomplete="off"></label>
      <div class="chips scroll mt16" role="group" aria-label="Filter by area"><button class="chip" aria-pressed="true" data-a="">All</button>${ORDER.map((a) => `<button class="chip" aria-pressed="false" data-a="${a}">${a} <span class="num" style="opacity:.75">${TOOLS.filter((t) => t.area === a).length}</span></button>`).join("")}</div>
      <div id="pinsec">${sechead("Workspaces")}<div class="ptiles">${[["Shop", "shop", "shop-interior", "Sales, stock, debtors"], ["Learn", "learn", "learning-student-studying", "Goal, lessons, sources"]].map(([t, to, im, sub]) => `<a class="pt" href="#/${to}"><img src="${IMG(im)}" alt="" style="aspect-ratio:4/3"><span class="pb"><b>${t}</b><span>${sub}</span></span></a>`).join("")}</div><div class="list mt12">${row({ th: "cal", title: "Day plan", sub: "Today: 5 blocks, 1 alarm", goTo: "dayplan" })}</div>${sechead("Pinned")}<div class="quick">${D.pinned.map((n) => { const t = tool(n) || { title: n }; return `<a class="qa" href="#/tools/${n}"><span class="c">${ic(AREA_IC[t.area])}</span><span>${esc(t.title)}</span></a>`; }).join("")}</div></div>
      <div id="tl"></div></div>`,
    mount: (v, p) => {
      const q = v.querySelector("#tq"), out = v.querySelector("#tl"), pins = v.querySelector("#pinsec"); let area = "";
      const draw = () => { const s = q.value.trim().toLowerCase(); pins.hidden = !!(s || area);
        const groups = ORDER.filter((a) => !area || a === area).map((a) => [a, TOOLS.filter((t) => t.area === a && (!s || (t.title + " " + t.name + " " + t.description).toLowerCase().includes(s)))]).filter(([, l]) => l.length);
        out.innerHTML = groups.length ? groups.map(([a, l]) => `${sechead(a + " · " + l.length)}<div class="list">${l.map((t) => row({ th: AREA_IC[a], title: tTitle(t), sub: t.description, rv: t.approval ? tag("Needs you", "approvals").replace("Needs you", "Asks first") : t.agentOnly ? tag("Ready").replace(">Ready<", ">STEER only<") : "", goTo: "tools/" + t.name })).join("")}</div>`).join("")
          : `<div class="statep mt24"><span class="sym">${ic("search", "l")}</span><b class="heading">No tool matches “${esc(q.value)}”</b><p class="small mt8">Try another word, or ask STEER to do it for you.</p><button class="btn pri mt16" data-go="steer/chat">Ask STEER</button></div>`; };
      q.oninput = draw;
      v.querySelectorAll("[data-a]").forEach((c) => (c.onclick = () => { v.querySelectorAll("[data-a]").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true"); area = c.dataset.a; draw(); }));
      draw();
    } });

  /* 9. Generic tool page (S63-tool) */
  const fieldHtml = (p) => {
    const lab = p.name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) + (p.required ? "" : " (optional)");
    const hint = p.description ? `<span class="hint">${esc(p.description)}</span>` : "";
    if (p.enum) return `<div class="field"><span class="label">${esc(lab)}</span><div class="chips" role="group" aria-label="${esc(lab)}">${p.enum.map((e, i) => `<button class="chip" aria-pressed="${i === 0}" data-en>${esc(String(e))}</button>`).join("")}</div>${hint}</div>`;
    if (p.type === "boolean") return `<label class="r card mt16" style="border-radius:18px"><span class="tx"><b>${esc(lab)}</b>${p.description ? `<span>${esc(p.description)}</span>` : ""}</span><input type="checkbox" class="sw"></label>`;
    if (p.type === "array" || p.type === "object") return `<label class="field"><span class="label">${esc(lab)}</span><textarea class="input" placeholder="One per line"></textarea>${hint}</label>`;
    const n = p.type === "integer" || p.type === "number";
    return `<label class="field"><span class="label">${esc(lab)}</span><input class="input ${n ? "num" : ""}" ${n ? 'inputmode="decimal"' : ""}>${hint}</label>`;
  };
  screen("tools/:name", { id: "S63-tool", tab: "tools", render: ({ name }) => {
    const t = tool(name);
    if (!t) return `${bar({ title: "Tool" })}<div class="pad"><div class="statep mt24"><span class="sym">${ic("search", "l")}</span><b class="heading">This tool doesn't exist</b><button class="btn pri mt16" data-go="tools">All tools</button></div></div>`;
    const head = `${bar({ title: t.area, right: `<button class="ib" data-std="Pin" aria-label="Pin to Home">${ic("pin")}</button>` })}<div class="pad"><h1 class="title">${esc(tTitle(t))}</h1><p class="body mt8" style="color:var(--text-2)">${esc(t.description)}.</p><div class="mt12" style="display:flex;gap:8px;flex-wrap:wrap">${t.approval ? tag("Needs you", "approvals").replace("Needs you", "Asks you first") : tag("Ready")}</div>`;
    if (t.agentOnly) return head + `<div class="card mt24"><b class="heading">STEER uses this while it works for you</b><p class="small mt8">You see it in chat as questions, to-do lists, skills and helpers.</p></div></div><div class="dock"><button class="btn pri" data-go="steer">Open STEER</button></div>`;
    const ordered = [...t.params.filter((p) => p.required), ...t.params.filter((p) => !p.required)];
    const first = ordered.slice(0, 5), rest = ordered.slice(5);
    const groups = []; for (let i = 0; i < rest.length; i += 5) groups.push(rest.slice(i, i + 5));
    return head + `<div class="stg">${first.map(fieldHtml).join("") || '<p class="small mt24">Nothing to fill in.</p>'}</div>
      ${rest.length ? `<details class="mt24"><summary class="link" style="cursor:pointer">${ic("sliders", "s")} More options (${rest.length})</summary>${groups.map((g, i) => `<div class="mt16"><span class="label">${groups.length > 1 ? "Group " + (i + 1) : "Options"}</span>${g.map(fieldHtml).join("")}</div>`).join("")}</details>` : ""}
      ${sechead("Actions")}${stdRow()}</div>
      <div class="dock"><button class="btn sec" data-go="steer/chat" aria-label="Ask STEER to do this">${ic("spark", "s")}</button><button class="btn pri" id="go"><span class="lb">${t.approval ? "Review and run" : "Run"}</span><span class="trail"></span></button></div>`;
  }, mount: (v, { name }) => {
    const t = tool(name); if (!t || t.agentOnly) return;
    v.querySelectorAll("[data-en]").forEach((c) => (c.onclick = () => { c.parentElement.querySelectorAll("[data-en]").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true"); }));
    v.querySelector("#go").onclick = (e) => {
      const done = (res) => { const d = v.querySelector(".dock"); d.insertAdjacentHTML("beforebegin", `<div class="pad mt24">${receipt(res === "unknown" ? { title: tTitle(t), sub: `Started ${nowTime()}.`, unknown: true } : { title: tTitle(t) + " · done", sub: `${nowTime()} today`, undo: t.approval ? "" : "Saved to your records. You can undo for 10 minutes." })}</div>`); d.remove(); const u = v.querySelector("#rundo"); if (u) u.onclick = () => toast("Undone"); };
      if (!t.approval) return run(e.currentTarget, { then: () => done("done") });
      const vals = [...v.querySelectorAll(".field")].slice(0, 5).map((f) => [f.querySelector(".label").textContent, (f.querySelector("input,textarea") || {}).value || (f.querySelector('[aria-pressed="true"]') || {}).textContent || "Not filled in"]);
      confirmSheet({ title: tTitle(t) + "?", note: "Check every detail. This leaves STEER or can't be undone.", lines: vals.length ? vals : [["Tool", tTitle(t)]], confirm: "Confirm and run", unknownDemo: true, onResult: done });
    };
  } });

  /* 10. Shop home (S23) — one focal hero with Bebas total, dark product photography */
  const cartCount = () => Object.values(D.cart).reduce((a, b) => a + b, 0);
  screen("shop", { id: "S23", tab: "shop", render: () => `<div class="bar"><div class="grow"><h1 class="title" style="padding-left:4px">Shop</h1></div><button class="ib" data-go="tools/shop_product_lookup" aria-label="Find a product">${ic("search")}</button><button class="ib" data-go="tools/shop_receipt_stock_in" aria-label="Scan a supplier receipt">${ic("scan")}</button></div>
    <div class="pad stg">
      <div class="hero mt8" style="min-height:200px"><span class="flare"></span><img class="pic" src="${IMG("shop-interior")}" alt="" style="width:170px;height:100%;top:0">
        <div class="lbl">Sales today · shift open</div><div class="big bebas num" data-count="48200" data-pre="₦">₦0</div><div class="sub">14 sales · ₦6,300 more than yesterday</div>
        <a class="go" href="#/tools/shop_today_summary">Today's summary <span class="c">${ic("arrow", "s")}</span></a></div>
      <div><div class="chips scroll mt24" role="group" aria-label="Category">${["All", "Food", "Drinks", "Household"].map((c, i) => `<button class="chip" aria-pressed="${!i}" data-cat="${c}">${c}</button>`).join("")}</div>
        <div class="ptiles mt16" id="pt"></div></div>
      <div>${sechead("Running low", "Reorder", "tools/shop_reorder_plan_preview")}<div class="list">${D.products.filter((p) => p.stock < p.re).map((p) => row({ img: p.img, title: p.name, sub: `${p.stock} left · reorder at ${p.re}`, rv: tag("Waiting").replace(">Waiting<", ">Low<"), goTo: "shop/product/" + p.id })).join("")}</div></div>
      <div>${sechead("Shop tools")}<div class="list">${row({ th: "people", title: "Debtors", sub: "₦86,000 owed by 5 customers", goTo: "tools/shop_debtors_list" })}${row({ th: "chart", title: "Sales report", sub: "This week", goTo: "tools/shop_sales_report" })}${row({ th: "grid", title: "All 64 shop tools", sub: "Stock, suppliers, orders, labels, shifts", goTo: "tools" })}</div></div>
    </div>
    <div class="dock"><button class="btn pri" data-go="shop/sale"><span>New sale</span><span class="num" id="cc" style="background:rgba(255,255,255,.2);border-radius:999px;padding:2px 10px">${cartCount()} in cart</span></button></div>`,
    mount: (v) => {
      const pt = v.querySelector("#pt");
      const draw = (cat) => { pt.innerHTML = D.products.filter((p) => cat === "All" || p.cat === cat).map((p) => `<div class="pt lift"><a href="#/shop/product/${p.id}" aria-label="${esc(p.name)}"><img src="${IMG(p.img)}" alt=""><span class="pb"><b>${esc(p.name)}</b><span class="num">${naira(p.price)}</span></span></a><button class="add" data-add="${p.id}" aria-label="Add ${esc(p.name)} to sale">${ic("plus")}</button></div>`).join("");
        pt.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => { D.cart[b.dataset.add] = (D.cart[b.dataset.add] || 0) + 1; v.querySelector("#cc").textContent = cartCount() + " in cart"; b.innerHTML = ic("check"); setTimeout(() => (b.innerHTML = ic("plus")), 900); toast("Added to sale", () => { D.cart[b.dataset.add]--; v.querySelector("#cc").textContent = cartCount() + " in cart"; }); })); };
      v.querySelectorAll("[data-cat]").forEach((c) => (c.onclick = () => { v.querySelectorAll("[data-cat]").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true"); draw(c.dataset.cat); }));
      draw("All");
    } });

  /* 11. New sale (S24) */
  screen("shop/sale", { id: "S24", tab: "shop", render: () => `${bar({ title: "New sale", right: `<button class="ib" data-go="tools/shop_cart_hold" aria-label="Hold this sale">${ic("clock")}</button>` })}
    <div class="pad"><span class="label">Tap to add</span><div class="peek mt8" style="padding-bottom:4px">${D.products.map((p) => `<button class="pt" data-q="${p.id}" style="width:104px;flex:none" aria-label="Add ${esc(p.name)}"><img src="${IMG(p.img)}" alt=""><span class="pb" style="padding:22px 8px 8px"><b style="font-size:13px;line-height:16px">${esc(p.name.split(",")[0])}</b></span></button>`).join("")}</div>
      <div class="list mt16" id="lines"></div>
      <div class="card mt16" style="display:flex;align-items:flex-end;justify-content:space-between"><span><span class="label">Total</span><div class="bebas num" id="tot" style="font-size:52px;line-height:52px;margin-top:6px">₦0</div></span><span class="small num" id="cnt"></span></div>
      <div class="field"><span class="label">Payment</span><div class="chips" role="group" aria-label="Payment" id="tender">${["Cash", "Transfer", "On credit"].map((c, i) => `<button class="chip" aria-pressed="${!i}">${c}</button>`).join("")}</div></div>
      <div id="cred"></div></div>
    <div class="dock"><button class="btn pri full" id="charge"><span class="lb">Charge</span><span class="trail"></span></button></div>`,
    mount: (v) => {
      const lines = v.querySelector("#lines"), tot = v.querySelector("#tot"); let last = 0;
      const total = () => Object.entries(D.cart).reduce((s, [id, q]) => s + (D.products.find((p) => p.id === id).price * q), 0);
      const draw = () => {
        const items = Object.entries(D.cart).filter(([, q]) => q > 0);
        lines.innerHTML = items.length ? items.map(([id, q]) => { const p = D.products.find((x) => x.id === id); return `<div class="r"><span class="th"><img src="${IMG(p.img)}" alt=""></span><span class="tx"><b>${esc(p.name)}</b><span class="num">${naira(p.price)} each</span></span><span class="stepper"><button data-d="${id}" aria-label="One less ${esc(p.name)}">${ic("minus", "s")}</button><output class="num" aria-label="Quantity">${q}</output><button data-i="${id}" aria-label="One more ${esc(p.name)}">${ic("plus", "s")}</button></span></div>`; }).join("")
          : `<div class="statep" style="min-height:160px"><b class="heading">No items yet</b><p class="small mt8">Tap a product above, or scan a barcode.</p></div>`;
        const t = total(); v.querySelector("#cnt").textContent = items.reduce((a, [, q]) => a + q, 0) + " items";
        if (RM()) tot.textContent = naira(t); else { const from = last, t0 = performance.now(); const f = (n) => { const k = Math.min(1, (n - t0) / 380); tot.textContent = naira(from + (t - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
        last = t; v.querySelector("#charge .lb").textContent = t ? "Charge " + naira(t) : "Add items to charge";
        lines.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { D.cart[b.dataset.i]++; draw(); }));
        lines.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { D.cart[b.dataset.d]--; draw(); }));
      };
      v.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { D.cart[b.dataset.q] = (D.cart[b.dataset.q] || 0) + 1; draw(); }));
      v.querySelectorAll("#tender .chip").forEach((c) => (c.onclick = () => { v.querySelectorAll("#tender .chip").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true");
        v.querySelector("#cred").innerHTML = c.textContent === "On credit" ? `<label class="field"><span class="label">Customer</span><input class="input" value="Mr. Okafor"><span class="hint">Balance after this sale is shown before you confirm.</span></label>` : ""; }));
      v.querySelector("#charge").onclick = () => {
        const t = total(); if (!t) return;
        const tender = v.querySelector('#tender [aria-pressed="true"]').textContent;
        const items = Object.entries(D.cart).filter(([, q]) => q > 0).map(([id, q]) => `${q} × ${D.products.find((p) => p.id === id).name}`).join("\n");
        confirmSheet({ title: "Record this sale?", lines: [["Items", items], ["Total", naira(t)], ["Payment", tender + (tender === "On credit" ? " · Mr. Okafor, new balance ₦" + (30000 + t).toLocaleString("en-NG") : "")]], confirm: "Record sale",
          onResult: () => { v.querySelector(".dock").remove(); v.querySelector(".pad").innerHTML = `<div class="mt16">${receipt({ title: "Sale recorded · " + naira(t), sub: `${nowTime()} today · ${tender}`, undo: "You can void this sale for 10 minutes." })}</div><div class="list mt12">${row({ th: "share", title: "Share receipt", sub: "WhatsApp, email or print", goTo: "tools/shop_sale_receipt_get" })}</div>`; const u = v.querySelector("#rundo"); if (u) u.onclick = () => toast("Sale voided"); D.cart = {}; } });
      };
      draw();
    } });

  /* 12. Product detail (N30) */
  screen("shop/product/:id", { id: "N30", tab: "shop", photo: true, render: ({ id }) => { const p = D.products.find((x) => x.id === id) || D.products[0]; return `
    <div class="photo-top"><img src="${IMG(p.img)}" alt="${esc(p.name)}"><div class="bar"><button class="ib" data-back aria-label="Back">${ic("back")}</button><span class="grow"></span><button class="ib" data-std="Share" aria-label="Share">${ic("share")}</button></div></div>
    <div class="pad" style="position:relative;margin-top:-28px;background:var(--canvas);border-radius:28px 28px 0 0;padding-top:24px">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><span class="label">${esc(p.cat)}</span><h1 class="title mt8">${esc(p.name)}</h1></div>${p.stock < p.re ? tag("Waiting").replace(">Waiting<", `>Low · ${p.stock} left<`) : tag("Ready").replace(">Ready<", `>${p.stock} in stock<`)}</div>
      <div class="bebas num mt16" id="price" style="font-size:52px;line-height:52px;transition:opacity .16s">${naira(p.price)}</div>
      <div class="field"><span class="label">Sell as</span><div class="chips" role="group" aria-label="Pack size">${p.packs.map(([l, pr], i) => `<button class="chip" aria-pressed="${!i}" data-pr="${pr}">${esc(l)}</button>`).join("")}</div></div>
      <div class="metrics mt24"><div><span class="label">Cost</span><b class="num">${naira(p.cost)}</b></div><div><span class="label">Margin</span><b class="num">${Math.round((1 - p.cost / p.price) * 100)}%</b></div><div><span class="label">Sold / wk</span><b class="num">23</b></div></div>
      ${sechead("Manage")}<div class="list">${row({ th: "box", title: "Adjust stock", sub: "Count, damage or move", goTo: "tools/shop_stock_move" })}${row({ th: "pen", title: "Edit price", sub: "Changes apply to new sales", goTo: "tools/shop_price_change" })}${row({ th: "file", title: "Draft a reorder", sub: "STEER drafts, you approve", goTo: "tools/shop_reorder_drafts_create" })}</div>
      <div style="height:16px"></div></div>
    <div class="dock"><button class="btn sec" data-go="tools/shop_reorder_drafts_create" aria-label="Reorder">${ic("file", "s")}</button><button class="btn pri" id="add"><span class="lb">Add to sale</span><span class="trail"></span></button></div>`; },
    mount: (v, { id }) => {
      const pr = v.querySelector("#price");
      v.querySelectorAll("[data-pr]").forEach((c) => (c.onclick = () => { v.querySelectorAll("[data-pr]").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true"); pr.style.opacity = 0; setTimeout(() => { pr.textContent = naira(+c.dataset.pr); pr.style.opacity = 1; }, 160); }));
      v.querySelector("#add").onclick = (e) => run(e.currentTarget, { word: "Added", then: () => { D.cart[id] = (D.cart[id] || 0) + 1; toast("Added to sale", () => D.cart[id]--); } });
    } });

  /* 13. Learn home (S34) */
  screen("learn", { id: "S34", tab: "tools", render: () => `${bar({ title: "Learn" })}<div class="pad stg">
      <div class="hero mt8" style="display:flex;gap:16px;align-items:center"><span class="flare"></span><img class="pic" src="${IMG("person-student-glasses")}" alt="" style="opacity:.35;width:120px"><div style="flex:1"><div class="lbl">Learning goal</div><h2 class="section mt8">Pass the statistics exam</h2><div class="sub">4 days left · today: chapter 4, 45 min</div><a class="go" href="#/learn/goal">Open goal <span class="c">${ic("arrow", "s")}</span></a></div>
        <div style="position:relative;width:92px;height:92px;flex:none"><svg class="pring" width="92" height="92" viewBox="0 0 92 92" aria-hidden="true"><circle class="bg" cx="46" cy="46" r="38"/><circle class="fg" id="pr" cx="46" cy="46" r="38" stroke-dasharray="238.8" stroke-dashoffset="238.8"/></svg><span class="bebas num" style="position:absolute;inset:0;display:grid;place-items:center;font-size:30px">62%</span></div></div>
      <div>${sechead("Today")}<div class="list">${row({ img: "learning-textbook-notebook", title: "Chapter 4: probability", sub: "Read 12 pages · 25 min", goTo: "learn/goal" })}${row({ th: "book", title: "12 flashcards due", sub: "Spaced review · 6 min", goTo: "tools/study_due_cards" })}${row({ th: "target", title: "Practice quiz", sub: "10 questions · 15 min", goTo: "tools/study_generate_quiz" })}</div></div>
      <div>${sechead("Your sources")}<div class="ptiles"><a class="pt" href="#/tools/documents_search"><img src="${IMG("learning-textbook-notebook")}" alt=""><span class="pb"><b>Statistics textbook</b><span>PDF · 214 pages</span></span></a><a class="pt" href="#/tools/edu_youtube_transcript"><img src="${IMG("learning-student-studying")}" alt=""><span class="pb"><b>Lecture video</b><span>YouTube · transcript ready</span></span></a></div></div>
      <div>${sechead("Learning tools", "All 35", "tools")}<div class="list">${row({ th: "spark", title: "Homework helper", sub: "Step-by-step, shows the working", goTo: "tools/edu_homework_helper" })}${row({ th: "play", title: "YouTube transcript", sub: "Paste a link, STEER reads it", goTo: "tools/edu_youtube_transcript" })}${row({ th: "pen", title: "Essay coach", sub: "Feedback on your draft", goTo: "tools/edu_essay_coach" })}</div></div></div>`,
    mount: (v) => requestAnimationFrame(() => { const c = v.querySelector("#pr"); if (c) c.style.strokeDashoffset = 238.8 * (1 - 0.62); }) });

  /* 14. Learning goal (S36B) */
  const GSTEPS = [["Chapter 1–2 review", "done", "Mon"], ["Chapter 3 practice set", "done", "Tue"], ["Chapter 4: probability", "now", "Today"], ["Mock exam (timed)", "", "Thu"], ["Weak topics + rest", "", "Fri"]];
  screen("learn/goal", { id: "S36B", tab: "tools", render: () => `${bar({ title: "Learning goal", right: `<button class="ib" data-std="Remind" aria-label="Remind me">${ic("remind")}</button>` })}<div class="pad">
      <span class="label">Goal · exam on Saturday</span><h1 class="title mt8">Pass the statistics exam</h1>
      <div class="card mt16" style="display:flex;align-items:center;gap:18px"><div><div class="bebas num" style="font-size:64px;line-height:58px">4</div><div class="label">Days left</div></div><div style="flex:1"><div style="display:flex;justify-content:space-between" class="small"><span>Progress</span><span class="num">62%</span></div><div class="meter mt8"><i data-w="62%"></i></div><p class="small mt8">On track. 2 of 5 steps done.</p></div></div>
      ${sechead("Plan")}<div class="list stg">${GSTEPS.map(([t, st, d]) => row({ th: st === "done" ? "check" : st === "now" ? "play" : "clock", title: t, sub: d + (st === "now" ? " · 45 min" : ""), rv: tag(st === "done" ? "Done" : st === "now" ? "Working" : "Waiting").replace(">Working<", ">Today<").replace(">Waiting<", ">Next<") })).join("")}</div>
      ${sechead("Materials")}<div class="list">${row({ img: "learning-textbook-notebook", title: "Statistics textbook", sub: "PDF · chapters 1–6", goTo: "tools/documents_search" })}${row({ th: "play", title: "Probability lecture", sub: "YouTube · transcript ready", goTo: "tools/edu_youtube_transcript" })}${row({ th: "file", title: "Past papers 2021–2024", sub: "4 papers", goTo: "tools/edu_past_paper" })}${row({ th: "plus", title: "Add a book, PDF, site or video", goTo: "tools/edu_course_track" })}</div>
      <div style="height:8px"></div></div>
    <div class="dock"><button class="btn sec" data-go="steer/chat">${ic("spark", "s")} Replan</button><button class="btn pri" id="start"><span class="lb">Start today's lesson</span><span class="trail"></span></button></div>`,
    mount: (v) => (v.querySelector("#start").onclick = (e) => run(e.currentTarget, { word: "Lesson started", then: () => toast("45 min lesson started. STEER will check in at the end") })) });

  /* 15. Settings root (S80) */
  const SET = [
    ["STEER", [["spark", "AI models and keys", "Smart · Fast · your own keys, with guides"], ["mic", "Voice", "Natural voice on · phone voice when offline"], ["list", "Skills", "3 saved skills"], ["lock", "What STEER may do alone", "Asks first for anything that leaves the app"]]],
    ["Connections", [["msg", "Email and Telegram", "Gmail connected"], ["cal", "Calendar", "Not set up"], ["wifi", "Nearby and calls", "Wi-Fi and hotspot calls on"]]],
    ["This phone", [["bell", "Notifications and quiet hours", "Quiet 22:00 to 07:00"], ["key", "Privacy and app lock", "Fingerprint lock on"], ["file", "Storage and sync", "Synced 2 min ago"]]],
  ];
  screen("settings", { id: "S27", tab: "settings", render: () => `<div class="bar"><div class="grow"><h1 class="title" style="padding-left:4px">Settings</h1></div></div><div class="pad stg">
      <div class="card mt8" style="display:flex;gap:14px;align-items:center"><img src="${IMG("person-shopkeeper-woman")}" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover"><div style="flex:1"><b class="heading">Tola Adeyemi</b><div class="small">STEER ID tola.a · Shop owner, student</div></div><button class="ib" data-go="welcome" aria-label="Change what you use STEER for">${ic("sliders")}</button></div>
      <div>${sechead("Look and feel")}<div class="list">${row({ th: "eye", title: "Appearance", sub: "Text size, motion, contrast", goTo: "settings/appearance" })}</div></div>
      ${SET.map(([g, rs]) => `<div>${sechead(g)}<div class="list">${rs.map(([i, t, s]) => row({ th: i, title: t, sub: s, goTo: "settings/x/" + encodeURIComponent(t) })).join("")}</div></div>`).join("")}
      <div>${sechead("Prototype")}<div class="list">${row({ th: "grid", title: "Screen states", sub: "Loading, empty, offline, error, no permission", goTo: "states" })}</div></div></div>` });
  screen("settings/x/:t", { id: "S27-detail", tab: "settings", render: ({ t }) => `${bar({ title: t })}<div class="pad"><div class="list mt8">${[["On", true], ["Ask me first", true], ["Use mobile data", false]].map(([l, on]) => `<label class="r"><span class="tx"><b>${esc(l)}</b></span><input type="checkbox" class="sw" ${on ? "checked" : ""}></label>`).join("")}</div><p class="small mt16">Full design for this page follows in the chosen version (master flow file 20).</p></div>` });

  /* 16. Appearance (S81) */
  screen("settings/appearance", { id: "S27-appearance", tab: "settings", render: () => { const sc = document.querySelector(".screen"); return `${bar({ title: "Appearance" })}<div class="pad">
      <div class="card mt8" style="background:var(--night);color:var(--on-night);border:0;overflow:hidden;position:relative"><div class="atmos" style="opacity:.8"></div><div style="position:relative"><span class="orb breath" style="width:40px;height:40px"></span><p class="heading mt12">Preview</p><p class="small" style="color:var(--on-night-2)">STEER's screens stay dark and warm. Everyday screens use ivory.</p></div></div>
      <div class="field"><span class="label">Text size</span><div class="chips" role="group" aria-label="Text size" id="ts">${[["", "Default"], ["large", "Large"], ["xl", "Extra large"]].map(([k, l]) => `<button class="chip" data-ts="${k}" aria-pressed="${(sc.dataset.text || "") === k}">${l}</button>`).join("")}</div></div>
      <div class="list mt24"><label class="r"><span class="th">${ic("motion")}</span><span class="tx"><b>Calm motion</b><span>Fades only; no moving light or loops</span></span><input type="checkbox" class="sw" id="calm" ${sc.classList.contains("calm") ? "checked" : ""}></label>
        <label class="r"><span class="th">${ic("eye")}</span><span class="tx"><b>Stronger outlines</b><span>Darker borders on cards and rows</span></span><input type="checkbox" class="sw" id="hc" ${sc.classList.contains("hc") ? "checked" : ""}></label></div>
      <p class="small mt16">These settings stay on this phone.</p></div>`; },
    mount: (v) => { const sc = document.querySelector(".screen");
      v.querySelectorAll("[data-ts]").forEach((c) => (c.onclick = () => { v.querySelectorAll("[data-ts]").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true"); sc.dataset.text = c.dataset.ts; save(); }));
      v.querySelector("#calm").onchange = (e) => { sc.classList.toggle("calm", e.target.checked); save(); };
      v.querySelector("#hc").onchange = (e) => { sc.classList.toggle("hc", e.target.checked); save(); }; } });

  /* 17. Day plan (N39) */
  screen("dayplan", { id: "N39", tab: "home", render: () => `${bar({ title: "Today", right: `<button class="ib" data-go="steer/chat" aria-label="Ask STEER to suggest a plan">${ic("spark")}</button>` })}<div class="pad">
      <div class="card mt8"><span class="label">Today's goal</span><p class="heading mt8">Restock the shop and finish chapter 4</p><div style="display:flex;align-items:center;gap:12px" class="mt12"><div class="meter" style="flex:1"><i data-w="20%"></i></div><span class="small num">1 of 5 done</span></div></div>
      <div class="tl mt24 stg">${D.blocks.map((b, i) => `<button class="blk ${b.st}" data-b="${i}"><span class="tm">${b.t}</span><span class="nd"></span><span class="card" style="display:block;padding:14px 16px"><span style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b class="heading" style="${b.st === "done" ? "color:var(--text-2)" : ""}">${esc(b.title)}</b>${b.st === "done" ? tag("Done") : b.st === "now" ? tag("Working").replace(">Working<", ">Now<") : ""}</span><span class="small" style="display:block;margin-top:2px">${esc(b.sub)}</span></span></button>`).join("")}</div></div>
    <div class="dock"><button class="btn sec" id="copy" aria-label="Copy yesterday's plan">${ic("copy", "s")}</button><button class="btn pri" id="add">${ic("plus", "s")} Add a block</button></div>`,
    mount: (v) => {
      const edit = (b) => { const s = sheet(`${sheetHead(b ? b.title : "New block")}<label class="field"><span class="label">Title</span><input class="input" value="${esc(b ? b.title : "")}"></label><label class="field"><span class="label">Start</span><input class="input num" value="${b ? b.t : "15:00"}" inputmode="numeric"></label>
        <div class="field"><span class="label">Remind me before</span><div class="chips">${["At start", "5 min", "10 min", "15 min", "30 min"].map((c, i) => `<button class="chip" aria-pressed="${i === 2}" onclick="this.setAttribute('aria-pressed',this.getAttribute('aria-pressed')!=='true')">${c}</button>`).join("")}</div><span class="hint">Up to 3 reminders.</span></div>
        <label class="r card mt16" style="border-radius:18px"><span class="tx"><b>Important</b><span>Rings an alarm where your phone allows it</span></span><input type="checkbox" class="sw" ${b && b.sub.includes("alarm") ? "checked" : ""}></label>
        <button class="btn pri full mt24" data-close id="sv">Save block</button>`, { label: "Edit block" }); s.querySelector("#sv").addEventListener("click", () => toast("Plan saved · reminder set")); };
      v.querySelectorAll("[data-b]").forEach((n) => (n.onclick = () => edit(D.blocks[+n.dataset.b])));
      v.querySelector("#add").onclick = () => edit(null);
      v.querySelector("#copy").onclick = () => toast("Yesterday's 4 blocks copied", () => toast("Removed"));
    } });

  /* Global states (G01–G05) for comparison */
  const STATES = { Loading: ["", "Loading your sales", ""], Empty: ["box", "No sales yet today", "Record your first sale and it shows here.", "New sale", "shop/sale"], Offline: ["cloudoff", "You're offline", "Sales, stock and notes still work. They sync when you're back online.", "Keep working", "shop"], Error: ["close", "Couldn't load sales", "Something went wrong on our side. Your data is safe.", "Try again", "states"], "No permission": ["lock", "STEER needs the camera", "To scan receipts and barcodes. Photos stay on your phone unless you share them.", "Allow camera", "states"] };
  screen("states", { id: "G01-G05", tab: "settings", render: () => `${bar({ title: "Screen states" })}<div class="pad"><div class="chips scroll mt8" role="group" aria-label="State">${Object.keys(STATES).map((k, i) => `<button class="chip" aria-pressed="${!i}" data-s="${k}">${k}</button>`).join("")}</div><div id="sp" class="mt16"></div></div>`,
    mount: (v) => { const sp = v.querySelector("#sp");
      const draw = (k) => { const [i, t, s, a, to] = STATES[k];
        sp.innerHTML = k === "Loading" ? `<div class="statep" aria-busy="true" aria-label="Loading"><div style="width:100%"><div class="sk" style="height:120px"></div><div class="sk mt12" style="height:20px;width:60%"></div><div class="sk mt8" style="height:20px;width:80%"></div><div class="sk mt12" style="height:64px"></div></div></div>`
          : `<div class="statep lift"><span class="sym">${k === "Offline" ? tag("Offline") : ic(i, "l")}</span><b class="heading">${t}</b><p class="small mt8" style="max-width:280px">${s}</p><button class="btn pri mt16" data-go="${to}">${a}</button></div>`; };
      v.querySelectorAll("[data-s]").forEach((c) => (c.onclick = () => { v.querySelectorAll("[data-s]").forEach((x) => x.setAttribute("aria-pressed", "false")); c.setAttribute("aria-pressed", "true"); draw(c.dataset.s); })); draw("Loading"); } });

  /* ---------- start ---------- */
  function save() { try { const sc = document.querySelector(".screen"); localStorage.setItem("ember-prefs", JSON.stringify({ text: sc.dataset.text || "", calm: sc.classList.contains("calm"), hc: sc.classList.contains("hc") })); } catch (e) {} }
  window.addEventListener("DOMContentLoaded", () => {
    try { const p = JSON.parse(localStorage.getItem("ember-prefs") || "{}"), sc = document.querySelector(".screen"); if (p.text) sc.dataset.text = p.text; sc.classList.toggle("calm", !!p.calm); sc.classList.toggle("hc", !!p.hc); } catch (e) {}
    route();
  });
})();
