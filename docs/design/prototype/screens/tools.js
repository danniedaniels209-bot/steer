/* Tools hub + one generic tool page for EVERY registered tool (289), so every tool is reachable in 2 taps.
   Owners replace the generic page for their tools with richer screens via STEER.screen("tools/<name>", ...)
   registered BEFORE this file loads (first match wins). */
(function () {
  const S = window.STEER, U = S.ui, I = S.icon, esc = S.esc;
  const ORDER = ["Sell", "Talk", "Plan", "Learn", "Money", "Make", "Find", "Customer care", "Files and documents", "STEER itself"];

  S.screen("tools", () => {
    const tools = S.tools();
    return `<div class="top"><div class="title">Tools</div><span class="small num">${tools.length} tools</span></div>
      <div class="page">
        <label class="search" style="margin-top:12px">${I("search")}<input id="tq" placeholder="Search all tools" aria-label="Search all tools" autocomplete="off"></label>
        <div class="chips scroll" style="margin-top:14px" id="areas"><button class="chip on" data-a="">All</button>${ORDER.map((a) => `<button class="chip" data-a="${a}">${a}</button>`).join("")}</div>
        <div id="tlist"></div></div>`;
  }, {
    mount: (v) => {
      const list = v.querySelector("#tlist"), q = v.querySelector("#tq");
      let area = "";
      const draw = () => {
        const s = q.value.trim().toLowerCase();
        const groups = ORDER.filter((a) => !area || a === area).map((a) => [a, S.tools().filter((t) => t.area === a && (!s || (t.title + " " + t.name + " " + t.description).toLowerCase().includes(s)))]).filter(([, ts]) => ts.length);
        list.innerHTML = groups.length ? groups.map(([a, ts]) => `<div class="section" style="margin-top:24px">${U.sectionHead(a + " · " + ts.length)}<div class="rows">${ts.map((t) => U.row({ icon: S.AREA_ICON[a], title: t.title, sub: t.description, right: t.approval ? U.tag("Approval") : t.agentOnly ? '<span class="tag">STEER only</span>' : "", go: "tools/" + t.name })).join("")}</div></div>`).join("")
          : U.empty({ icon: "search", title: "No tool matches", sub: "Try another word, or ask STEER to do it for you.", action: "Ask STEER", go: "steer" });
      };
      q.oninput = draw;
      v.querySelectorAll("#areas .chip").forEach((c) => (c.onclick = () => { v.querySelectorAll("#areas .chip").forEach((x) => x.classList.remove("on")); c.classList.add("on"); area = c.dataset.a; draw(); }));
      draw();
    },
  });

  const field = (p) => {
    const lab = p.name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) + (p.required ? "" : " (optional)");
    const hint = p.description ? `<span class="small" style="display:block;margin-top:6px">${esc(p.description)}</span>` : "";
    if (p.enum) return `<div class="field"><span class="label">${esc(lab)}</span><div class="chips">${p.enum.map((e, i) => `<button class="chip ${i === 0 ? "on" : ""}" data-enum="${esc(p.name)}">${esc(String(e))}</button>`).join("")}</div>${hint}</div>`;
    if (p.type === "boolean") return `<label class="row" style="margin-top:16px;border:1px solid var(--line);border-radius:16px"><span class="rt"><b>${esc(lab)}</b>${p.description ? `<span>${esc(p.description)}</span>` : ""}</span><input type="checkbox"></label>`;
    if (p.type === "array" || p.type === "object") return `<label class="field"><span class="label">${esc(lab)}</span><textarea class="input" placeholder="One per line"></textarea>${hint}</label>`;
    return `<label class="field"><span class="label">${esc(lab)}</span><input class="input ${p.type === "integer" || p.type === "number" ? "num" : ""}" ${p.type === "integer" || p.type === "number" ? 'inputmode="decimal"' : ""}>${hint}</label>`;
  };

  S.screen("tools/:name", ({ name }) => {
    const t = S.tool(name);
    if (!t) return U.top({ title: "Tool" }) + `<div class="page">${U.empty({ title: "Tool not found", sub: name, action: "All tools", go: "tools" })}</div>`;
    const head = U.top({ title: "", right: `<button class="iconbtn" aria-label="Pin to Home" data-std="Pin">${I("pin")}</button>` }) +
      `<div class="page"><span class="label">${esc(t.area)}</span><div class="title" style="margin-top:6px">${esc(t.title)}</div><p class="body muted" style="margin-top:6px">${esc(t.description)}.</p>
       <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">${t.approval ? U.tag("Approval") + '<span class="small">You confirm before it runs</span>' : ""}${t.agentOnly ? '<span class="tag">Used by STEER</span>' : ""}</div>`;
    if (t.agentOnly) return head + `<div class="card flat" style="margin-top:24px"><b>STEER uses this while it works for you</b><p class="small" style="margin-top:6px">You'll see it in chat: questions, to-do lists, skills and helpers. Start a chat to use it.</p></div></div><div class="actionbar"><button class="btn primary" data-go="steer">Open STEER</button></div>`;
    const req = t.params.filter((p) => p.required), opt = t.params.filter((p) => !p.required);
    return head + `<div class="stg">${req.map(field).join("")}</div>
      ${opt.length ? `<details style="margin-top:20px"><summary class="link" style="cursor:pointer;list-style:none">${I("sliders", "s")} More options (${opt.length})</summary>${opt.map(field).join("")}</details>` : ""}
      ${!t.params.length ? '<p class="small" style="margin-top:20px">Nothing to fill in.</p>' : ""}
      <div class="section">${U.sectionHead("Actions")}${U.stdActions()}</div></div>
      <div class="actionbar"><button class="btn secondary" data-go="steer/chat" aria-label="Ask STEER to do this">${I("spark", "s")}</button>
        <button class="btn primary" id="runbtn"><span class="lbl">${t.approval ? "Review and run" : "Run"}</span><span class="bar"></span></button></div>`;
  }, {
    tab: "tools",
    mount: (v, { name }) => {
      const t = S.tool(name); if (!t || t.agentOnly) return;
      v.querySelectorAll("[data-enum]").forEach((c) => (c.onclick = () => { c.parentElement.querySelectorAll(".chip").forEach((x) => x.classList.remove("on")); c.classList.add("on"); }));
      v.querySelector("#runbtn").onclick = (e) => {
        if (!t.approval) return U.run(e.currentTarget, { after: () => U.toast(t.title + ": done") });
        const vals = [...v.querySelectorAll(".field")].map((f) => [f.querySelector(".label").textContent, (f.querySelector("input,textarea") || {}).value || (f.querySelector(".chip.on") || {}).textContent || "—"]);
        U.confirm({ title: t.title + "?", note: "Check every detail. This leaves STEER or can't be undone.", lines: vals.length ? vals : [["Tool", t.title]], action: "Confirm and run", doneWord: "Done", onDone: () => U.toast(t.title + ": done") });
      };
    },
  });
})();
