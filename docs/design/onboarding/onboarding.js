/* STEER onboarding: Welcome -> Name -> What matters most -> How far should STEER go -> finish.
   Positions are taken from the user's mockups on the 852 x 1846 artboard. */
(function () {
  "use strict";
  const pct = (x, y, w, h) => `left:${(x / 852 * 100).toFixed(2)}%;top:${(y / 1846 * 100).toFixed(2)}%;width:${(w / 852 * 100).toFixed(2)}%;height:${(h / 1846 * 100).toFixed(2)}%`;
  const fs = (px) => `font-size:calc(100cqw * ${px} / 852)`;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ICON = {
    book: '<path d="M3 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0v-14Z"/><path d="M12 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0"/>',
    laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="1.5"/><path d="M2.5 18.5h19l-1.5-3h-16l-1.5 3Z"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M15.5 12.5h5.5v-3h-5.5a1.5 1.5 0 0 0 0 3Z"/><path d="M6 6V5a2 2 0 0 1 2-2h8"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V20H4v-9.5Z"/><path d="M10 20v-5.5h4V20"/>',
  };

  /* --- options exactly as in the mockups --- */
  const PRIOS = [["study", "Study and learning", "book", 553], ["work", "Work and projects", "laptop", 697], ["money", "Money and errands", "wallet", 845], ["daily", "Daily life", "home", 993]];
  const AUTOS = [["suggest", "Suggest only", "Show ideas and wait.", 616], ["prepare", "Prepare things for me", "Make plans and drafts, then show me.", 794], ["ahead", "Work ahead when safe", "Handle reminders and routine preparation.", 969]];
  const state = { prios: new Set(["study"]), auto: "prepare", name: "" };

  const prio = document.getElementById("prio");
  prio.innerHTML = PRIOS.map(([id, label, ic, y]) => `<button class="opt glass" data-prio="${id}" aria-pressed="${state.prios.has(id)}" style="${pct(60, y, 732, 124)}">
      <span class="ic" style="left:7.4%"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg></span>
      <span class="tx" style="left:22.3%;${fs(39)}">${label}</span></button>`).join("");
  prio.querySelectorAll("[data-prio]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.prio, on = !state.prios.has(id);
    on ? state.prios.add(id) : state.prios.delete(id);
    b.setAttribute("aria-pressed", on);
  }));

  const auto = document.getElementById("auto");
  auto.innerHTML = AUTOS.map(([id, t, d, y]) => `<button class="card glass" role="radio" data-auto="${id}" aria-checked="${state.auto === id}" tabindex="${state.auto === id ? 0 : -1}" style="${pct(73, y, 707, 146)}">
      <span class="glow"></span>
      <span class="t" style="left:6.9%;top:19%;${fs(42)}">${t}</span>
      <span class="d" style="left:6.9%;top:56%;${fs(27)}">${d}</span>
      <span class="radio" style="left:88.4%;width:calc(100cqw * 40 / 852);height:calc(100cqw * 40 / 852)"></span></button>`).join("");
  const pick = (id, focus) => {
    state.auto = id;
    auto.querySelectorAll("[data-auto]").forEach((c) => { const on = c.dataset.auto === id; c.setAttribute("aria-checked", on); c.tabIndex = on ? 0 : -1; if (on && focus) c.focus(); });
  };
  auto.querySelectorAll("[data-auto]").forEach((c) => c.addEventListener("click", () => pick(c.dataset.auto)));
  auto.addEventListener("keydown", (e) => {
    const i = AUTOS.findIndex((a) => a[0] === state.auto);
    if (["ArrowDown", "ArrowRight"].includes(e.key)) { e.preventDefault(); pick(AUTOS[(i + 1) % 3][0], true); }
    if (["ArrowUp", "ArrowLeft"].includes(e.key)) { e.preventDefault(); pick(AUTOS[(i + 2) % 3][0], true); }
  });


  /* --- step 2: What should STEER call you? --- */
  const esc = (t) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const head = document.getElementById("h-name"), input = document.getElementById("name-input"), typed = document.getElementById("typed");
  const sweep = document.getElementById("sweep"), nameGo = document.getElementById("name-go");
  function headline(l1, l2) {  // same fall as every other headline
    const word = (w) => `<span class="wd fall">${[...w].map((ch) => `<span class="lt">${esc(ch)}</span>`).join("")}</span>`;
    head.innerHTML = `<span class="l1">${l1.split(" ").map(word).join(" ")}</span><br><span class="l2">${l2.split(" ").map(word).join(" ")}</span>`;
    head.setAttribute("aria-label", `${l1} ${l2}`);
    fall(head);
  }
  function leaveHeadline(then) {
    head.querySelectorAll(".wd").forEach((w, i) => setTimeout(() => w.classList.add("leave"), reduced() ? 0 : 40 * i));
    setTimeout(then, reduced() ? 0 : 360);
  }
  let shown = "";
  function renderName() {
    const v = input.value, grew = v.length > shown.length && v.startsWith(shown);
    typed.innerHTML = v
      ? [...v].map((ch, i) => `<span class="ch${grew && i >= shown.length ? " new" : ""}">${esc(ch)}</span>`).join("") + '<span class="cur"></span>'
      : '<span class="cur"></span><span class="ph">Your name</span>';
    if (grew && !reduced()) {  // a light streak runs under the new letter
      const last = typed.querySelector(".ch:last-of-type");
      sweep.style.width = (last ? last.offsetLeft + last.offsetWidth : 0) + "px";
      sweep.classList.remove("run"); void sweep.offsetWidth; sweep.classList.add("run");
    }
    shown = v;
    const ok = !!v.trim();
    nameGo.setAttribute("aria-disabled", String(!ok));
    state.name = v.trim();
  }
  input.addEventListener("input", renderName);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); nameGo.click(); } });
  nameGo.addEventListener("click", () => {
    if (!input.value.trim()) { input.focus(); return; }
    advance(nameGo, () => {
      input.blur();
      ["name-sub", "name-hint"].forEach((id) => (document.getElementById(id).style.opacity = 0));
      leaveHeadline(() => {
        headline("Nice to meet you,", state.name + ".");
        setTimeout(() => show("priorities"), reduced() ? 600 : 1500);
      });
    });
  });
  document.getElementById("name-skip").addEventListener("click", () => { state.name = ""; show("priorities"); });
  function enterName() {  // run each time the step opens
    ["name-sub", "name-hint"].forEach((id) => (document.getElementById(id).style.opacity = 1));
    nameGo.classList.remove("go");
    headline("What should", "STEER call you?");
    const demo = new URLSearchParams(location.search).get("name");  // preview only: ?name=YourName
    if (demo && !input.value) input.value = demo.slice(0, 30);
    renderName();
    setTimeout(() => input.focus({ preventScroll: true }), reduced() ? 50 : 700);
  }


  /* --- intro glitch over the printed headlines (regions on the 852 x 1846 artboard) --- */
  const GL = { welcome: [140, 205, 580, 535], priorities: [50, 225, 740, 280], autonomy: [100, 235, 690, 330] };
  Object.entries(GL).forEach(([id, [x, y, w, h]]) => {
    const g = document.createElement("div");
    g.className = "gl"; g.setAttribute("aria-hidden", "true");
    g.style.cssText = `left:${x / 852 * 100}%;top:${y / 1846 * 100}%;width:${w / 852 * 100}%;height:${h / 1846 * 100}%;` +
      `background-image:url(assets/${id}.png);background-size:${852 / w * 100}% ${1846 / h * 100}%;` +
      `background-position:${x / (852 - w) * 100}% ${y / (1846 - h) * 100}%`;
    g.innerHTML = '<span class="cover"></span><span class="lay a"></span><span class="lay b"></span>';
    document.getElementById(id).appendChild(g);
  });
  function glitch(id) {
    const g = document.querySelector(`#${id} .gl`);
    if (!g || reduced()) return;
    g.classList.remove("play", "done"); void g.offsetWidth;
    g.classList.add("play");
    setTimeout(() => { g.classList.add("done"); setTimeout(() => g.classList.remove("play"), 220); }, 820);
  }


  /* --- printed headlines are covered by matching sky and re-set as live text that falls into place ---
     erase = [x, y, w, h] to cover, then [sx, sy, sw, sh] = empty sky in the same image used as the patch */
  const HEADS = {
    welcome: { lines: [["Less to", "k"], ["remember.", "k"], ["More gets", "g"], ["done.", "g"]], align: "center", x: 60, y: 214, w: 732, size: 110, lh: 0.9,
      sub: "STEER plans ahead, prepares<br>useful work and keeps you in control.", subY: 642 },
    priorities: { lines: [["What matters", "k"], ["most right now?", "g"]], align: "left", x: 60, y: 230, w: 780, size: 101, lh: 0.94,
      sub: "Choose any that fit. You can change this later.", subY: 452 },
    autonomy: { lines: [["How far should", "k"], ["STEER go?", "g"]], align: "center", x: 40, y: 246, w: 772, size: 103, lh: 0.94,
      sub: "It can prepare work freely. Important<br>actions always wait for your approval.", subY: 478 },
  };
  const P = (v, of) => (v / of * 100).toFixed(3) + "%";
  Object.entries(HEADS).forEach(([id, h]) => {
    const sec = document.getElementById(id);
    const hl = document.createElement("div");
    hl.className = "hl"; hl.setAttribute("aria-hidden", "true");
    hl.style.cssText = `left:${P(h.x, 852)};top:${P(h.y, 1846)};width:${P(h.w, 852)};text-align:${h.align};font-size:calc(100cqw * ${h.size} / 852);line-height:${h.lh}`;
    hl.innerHTML = h.lines.map(([t, c]) => `<span class="ln ${c}">${t.split(" ").map((wd) => `<span style="display:inline-block">${[...wd].map((ch) => `<span class="lt">${ch}</span>`).join("")}</span>`).join(" ")}</span>`).join("");
    sec.appendChild(hl);
    const sb = document.createElement("p");
    sb.className = "hsub"; sb.setAttribute("aria-hidden", "true");
    sb.style.cssText = `left:${P(h.x, 852)};top:${P(h.subY, 1846)};width:${P(h.w, 852)};text-align:${h.align};font-size:calc(100cqw * 30 / 852)`;
    sb.innerHTML = h.sub;
    sec.appendChild(sb);
  });
  function fall(root) {  // letters drop in one after another, each with its own small tilt
    const letters = root.querySelectorAll(".lt");
    letters.forEach((t, i) => {
      t.classList.remove("in");
      t.style.setProperty("--r", `${(i % 2 ? 1 : -1) * (4 + (i * 7) % 9)}deg`);
    });
    void root.offsetWidth;
    letters.forEach((t, i) => setTimeout(() => t.classList.add("in"), reduced() ? 0 : 140 + i * 26));
    return letters.length;
  }
  function introText(id) {
    const sec = document.getElementById(id), hl = sec.querySelector(".hl"), sb = sec.querySelector(".hsub");
    if (!hl) return;
    if (sb) sb.classList.remove("in");
    const n = fall(hl);
    if (sb) setTimeout(() => sb.classList.add("in"), reduced() ? 0 : 140 + n * 26 + 250);
    const wm = sec.querySelector(".wordmark");  // the giant word lands last, heavier and slower
    if (wm) {
      if (!wm.dataset.split) { wm.innerHTML = [...wm.textContent].map((ch) => `<span class="lt">${ch}</span>`).join(""); wm.dataset.split = "1"; }
      wm.querySelectorAll(".lt").forEach((t, i) => { t.classList.remove("in"); t.style.setProperty("--r", `${i % 2 ? 6 : -6}deg`); });
      void wm.offsetWidth;
      wm.querySelectorAll(".lt").forEach((t, i) => setTimeout(() => t.classList.add("in"), reduced() ? 0 : 140 + n * 26 + 380 + i * 70));
    }
  }

  /* --- moving between steps --- */
  let current = null;
  const streak = document.getElementById("streak");
  function show(id, { back = false } = {}) {
    const next = document.getElementById(id);
    if (!next || next === current) return;
    if (current) {
      const prev = current;
      prev.classList.remove("on");
      prev.style.transform = back ? "translateX(6%)" : "translateX(-6%)";
      setTimeout(() => (prev.style.transform = ""), 450);
      if (!reduced()) { streak.classList.remove("run"); void streak.offsetWidth; streak.classList.add("run"); }
    }
    if (!current) {  // the very first screen appears at once, no entrance animation
      next.style.transition = "none"; next.classList.add("on"); void next.offsetWidth; next.style.transition = "";
    } else {
      next.style.transform = back ? "translateX(-6%)" : "translateX(6%)";
      requestAnimationFrame(() => { next.classList.add("on"); next.style.transform = ""; });
    }
    current = next;
    next.querySelectorAll(".cta").forEach((c) => c.classList.remove("go"));
    const BG = { welcome: "welcome-9x16.png", name: "name-9x16.png", priorities: "priorities-9x16.png", autonomy: "autonomy-9x16.png", done: "done-9x16.png" };
    setBackground(`assets/${BG[id]}`);
    document.getElementById("pveil").classList.toggle("on", id === "done");
    if (HEADS[id]) introText(id);
    next.dataset.seen = "1";
    if (id === "name") enterName();
    else setTimeout(() => { const h = next.querySelector("h1, h2"); if (h) h.focus({ preventScroll: true }); }, 460);  // screen readers hear the new step
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
  }
  /* full-bleed background: two layers crossfade so the photo changes smoothly behind the sliding content */
  let bgFront = "bgA";
  function setBackground(url) {
    const cur = document.getElementById(bgFront);
    if (cur.dataset.url === url) { cur.classList.add("on"); return; }
    const nextId = bgFront === "bgA" ? "bgB" : "bgA", nx = document.getElementById(nextId);
    nx.style.backgroundImage = `url(${url})`; nx.dataset.url = url;
    nx.classList.add("on"); cur.classList.remove("on"); bgFront = nextId;
  }
  /* the knob slides toward the arrow, then the page moves on */
  function advance(btn, then) {
    if (btn.classList.contains("go")) return;
    btn.classList.add("go");
    setTimeout(then, reduced() ? 0 : 300);
  }
  document.addEventListener("click", (e) => {
    const n = e.target.closest("[data-next]");
    if (n) return advance(n, () => show(n.dataset.next));
    const b = e.target.closest("[data-back]");
    if (b) return show(b.dataset.back, { back: true });
    const f = e.target.closest("[data-finish]");
    if (f) return advance(f, finish);
    if (e.target.closest("[data-skip]")) { state.prios.clear(); state.auto = "prepare"; state.name = ""; return finish(true); }
    if (e.target.closest("[data-restart]")) { input.value = ""; shown = ""; state.name = ""; state.prios = new Set(["study"]); pick("prepare"); prio.querySelectorAll("[data-prio]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.prio === "study")); return show("welcome", { back: true }); }
  });

  function finish(skipped) {
    const names = PRIOS.filter((p) => state.prios.has(p[0])).map((p) => p[1]);
    const a = AUTOS.find((x) => x[0] === state.auto);
    document.getElementById("summary").innerHTML =
      (state.name ? `<dt>Name</dt><dd>${esc(state.name)}</dd>` : "") + `<dt>First on Today</dt><dd>${names.length ? names.join(", ") : "Everything equally (you skipped)"}</dd><dt>STEER may</dt><dd>${a[1]}</dd>`;
    document.querySelector("#h-done .setname").textContent = state.name ? `You're set, ${state.name}.` : "You're set.";
    // In the app: POST /v1/onboarding/answer (name, areas), PUT /v1/autonomy (preset), POST /v1/onboarding/finish.
    try { localStorage.setItem("steer-onboarding", JSON.stringify({ name: state.name, priorities: [...state.prios], autonomy: state.auto, skipped: !!skipped })); } catch (e) {}
    saveToSteer(skipped);  // 19 Nov: the answers reach the engine; the look is unchanged
    show("done");
  }


  /* When this page is opened from the STEER engine (development: http://127.0.0.1:8000/prototype/onboarding/), save the
     answers to the user's account so Today stops offering "Finish setting up STEER". Opened as a file: nothing is sent. */
  async function saveToSteer(skipped) {
    if (!location.protocol.startsWith("http")) return;
    let ses = null;
    try { const r = await fetch("/prototype-session"); ses = r.ok ? await r.json() : null; } catch (e) { return; }
    if (!ses) return;
    const call = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ses.token}`, "X-User-Id": ses.user }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const GOAL = { study: "study", work: "clients and email", money: "money", daily: "habits and routines" };
    const AUTO = { suggest: "careful", prepare: "careful", ahead: "balanced" };  // the safe reading of each choice; hands-off is never set from here
    let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* unknown */ }
    if (state.name) await call("/v1/onboarding/answer", { question_id: "name", answer: state.name });
    if (!skipped && state.prios.size) await call("/v1/onboarding/answer", { question_id: "goals", answer: [...state.prios].map((p) => GOAL[p]).filter(Boolean) });
    if (!skipped) await call("/v1/onboarding/answer", { question_id: "autonomy", answer: AUTO[state.auto] || "careful" });
    if (tz) await call("/v1/onboarding/answer", { question_id: "timezone", answer: tz });
    await call("/v1/onboarding/answer", { question_id: "currency", answer: "NGN" });  // Naira only
    await call("/v1/onboarding/finish");
  }

  /* preview only: ?safe=iphone|se|android simulates a real phone's status bar and home/gesture bar insets */
  const SAFE = { iphone: [59, 34], se: [20, 0], android: [32, 24] }[new URLSearchParams(location.search).get("safe")];
  if (SAFE) { const ph = document.getElementById("phone"); ph.style.paddingTop = SAFE[0] + "px"; ph.style.paddingBottom = SAFE[1] + "px";
    if (new URLSearchParams(location.search).get("strip") !== "0") ph.insertAdjacentHTML("beforeend", `<i style="position:absolute;left:0;right:0;top:0;height:${SAFE[0]}px;background:rgba(255,0,0,.18);z-index:20;pointer-events:none"></i><i style="position:absolute;left:0;right:0;bottom:0;height:${SAFE[1]}px;background:rgba(255,0,0,.18);z-index:20;pointer-events:none"></i>`); }
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (["welcome", "name", "priorities", "autonomy"].includes(h)) show(h); });
  const start = (location.hash || "#welcome").slice(1);
  show(["welcome", "name", "priorities", "autonomy", "done"].includes(start) ? start : "welcome");
})();
