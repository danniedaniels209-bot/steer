/* Claude's area: first open, Home, STEER (start, voice, chat), Needs you, Day plan, calls, notifications, nearby. */
(function () {
  const S = window.STEER, U = S.ui, I = S.icon, esc = S.esc, D = S.data;

  /* ---------- first open ---------- */
  S.screen("welcome", () => `<div class="agent" style="padding:40px 24px 32px">
      <div class="orb breathe halo" style="width:72px;height:72px;margin-top:24px"></div>
      <div class="display" style="margin-top:28px">What will you use STEER for?</div>
      <p class="body muted" style="margin-top:10px">Pick any. Your Home and Tools will put these first. You can change it later in Settings.</p>
      <div class="chips stg" style="margin-top:24px" id="pick">${["Run my shop", "Study", "Teach", "Plan my day", "Money", "Customer care", "Make content", "Talk to people"].map((c) => `<button class="chip" aria-pressed="false">${c}</button>`).join("")}</div>
      <div style="flex:1"></div>
      <p class="small" style="display:flex;gap:8px;align-items:center;margin-bottom:14px">${I("lock", "s")} Private by design · Tools work offline</p>
      <button class="btn primary block arrow" data-go="home"><span>Continue</span><span class="circ">${I("arrow", "s")}</span></button>
    </div>`, { tabbar: false, agent: true, mount: (v) => v.querySelectorAll("#pick .chip").forEach((c, i) => { c.style.animationDelay = i * 40 + "ms"; c.onclick = () => { c.classList.toggle("on"); c.setAttribute("aria-pressed", c.classList.contains("on")); }; }) });

  /* ---------- Home ---------- */
  const pinnedCircles = () => D.pinned.map((n) => { const t = S.tool(n) || { title: n, area: "" }; return `<button class="qa" data-go="tools/${n}"><span class="c">${I(S.AREA_ICON[t.area] || "spark")}</span><span>${esc(t.title)}</span></button>`; }).join("");
  S.screen("home", () => `
    <div class="top"><div class="greet"><div class="avatar">T</div><div><div class="small">Good evening</div><div class="h">${esc(D.name)}</div></div></div>
      <div style="display:flex;gap:8px"><button class="iconbtn" aria-label="Notifications" data-go="notifications" style="position:relative">${I("bell")}<span class="dot" style="position:absolute;top:10px;right:11px"></span></button></div></div>
    <div class="page">
      <label class="search" style="margin-top:16px">${I("search")}<input id="finder" placeholder="Find a tool or ask STEER" aria-label="Find a tool or ask STEER" autocomplete="off"></label>
      <div id="finds"></div>
      <div id="homebody" class="stg">
      <div class="hero" style="margin-top:20px"><div class="glow"></div>
        <div class="label">Next up · in 25 min</div>
        <div class="title" style="color:#fff;margin-top:10px">Supplier call with Kemi</div>
        <div class="sub">10:30 · Important, alarm on</div>
        <button class="act" data-go="dayplan">Open day plan <span class="circ">${I("arrow", "s")}</span></button></div>
      <div class="stats">
        <div class="stat"><span class="label">Sales today</span><b class="num" data-count="48200" data-pre="₦">₦0</b></div>
        <div class="stat"><span class="label">Tasks left</span><b class="num" data-count="3">0</b></div>
        <div class="stat"><span class="label">Needs you</span><b class="num" data-count="${D.approvals.length}">0</b></div></div>
      <div class="section">${U.sectionHead("Pinned tools", "Edit", "tools")}<div class="quick">${pinnedCircles()}</div></div>
      <div class="section">${U.sectionHead("Needs you", "See all", "approvals")}<div class="rows">${D.approvals.map((a) => U.row({ icon: a.kind === "Email" ? "msg" : "bag", title: a.tool + " · " + a.to.split(" <")[0], sub: a.why, right: U.tag("Needs you", "blue"), go: "approvals/" + a.id })).join("")}</div></div>
      <div class="section">${U.sectionHead("Today", "Day plan", "dayplan")}<div class="rows">${D.blocks.slice(1, 4).map((b) => U.row({ icon: "clock", title: b.title, sub: b.t + " · " + b.sub, go: "dayplan" })).join("")}</div></div>
      <div class="section">${U.sectionHead("Messages", "Open", "tools/people_conversations")}<div class="rows">${D.messages.map((m) => U.row({ icon: "people", title: m.who, sub: m.text, right: `<span class="num">${m.when}</span>`, go: "tools/people_messages" })).join("")}</div></div>
      <div class="section"><div class="section-head"><span class="label">Suggested</span><span class="small">Because you run a shop</span></div>
        <div class="card flat" style="display:flex;gap:14px;align-items:center"><span class="ri" style="width:40px;height:40px;border-radius:12px;background:var(--card);display:grid;place-items:center">${I("box")}</span><div style="flex:1"><b>3 items are running low</b><div class="small">Rice, Peak milk, Indomie</div></div><button class="btn secondary" style="height:44px" data-go="steer/chat">Restock</button></div></div>
      </div>
    </div>`, {
    mount: (v) => {
      [...v.querySelectorAll("#homebody>*")].forEach((n, i) => (n.style.animationDelay = i * 40 + "ms"));
      const f = v.querySelector("#finder"), out = v.querySelector("#finds"), body = v.querySelector("#homebody");
      f.oninput = () => {
        const q = f.value.trim().toLowerCase();
        if (!q) { out.innerHTML = ""; body.style.display = ""; return; }
        const hits = S.tools().filter((t) => (t.title + " " + t.name + " " + t.description).toLowerCase().includes(q)).slice(0, 6);
        body.style.display = "none";
        out.innerHTML = `<div class="section" style="margin-top:20px">${U.sectionHead(hits.length ? "Tools" : "No tool with that name")}<div class="rows stg">${hits.map((t) => U.row({ icon: S.AREA_ICON[t.area], title: t.title, sub: t.area + " · " + t.description, go: "tools/" + t.name })).join("")}</div>
          <div class="rows" style="margin-top:12px">${U.row({ icon: "spark", title: "Ask STEER: “" + f.value.trim() + "”", sub: "Uses AI", go: "steer/chat" })}</div></div>`;
      };
    },
  });

  /* ---------- STEER start (orange agent layout, sky gradient) ---------- */
  const COMMANDS = [["/model", "Choose the model for this chat"], ["/skill", "Use one of your saved skills"], ["/skill-creator", "Teach STEER a new skill (you approve it)"], ["/tools", "List the tools STEER can use"], ["/voice", "Talk instead of typing"], ["/new", "Start a new chat"], ["/help", "What STEER can do"]];
  S.screen("steer", () => `<div class="agent">
      <div class="top"><div class="greet"><div class="orb breathe spin" style="width:42px;height:42px"></div><div><div class="h">STEER</div><div class="small">Ready · Smart model</div></div></div>
        <button class="iconbtn" aria-label="Past chats" data-go="steer/history">${I("history")}</button></div>
      <div class="page" style="flex:1;display:flex;flex-direction:column">
        <div class="display" style="margin-top:56px;font-size:36px;line-height:40px">What are we doing today?</div>
        <div class="steps stg" style="margin-top:28px">${[["Restock low items", "box"], ["Plan my day", "cal"], ["Summarise my emails", "msg"], ["Quiz me on chapter 4", "book"], ["Call Amaka", "phone"]].map(([t, i], k) => `<button class="step" style="animation-delay:${k * 40}ms" data-go="steer/chat"><span class="spark">${I(i, "s")}</span><b>${t}</b></button>`).join("")}</div>
        <div style="flex:1;min-height:24px"></div>
        <div id="cmds"></div>
        <div class="composer"><textarea id="ask" rows="2" placeholder="Ask STEER, or type / for commands" aria-label="Message STEER"></textarea>
          <div class="cr"><button class="iconbtn" aria-label="Attach">${I("clip")}</button><button class="pill" id="model">Smart ${I("chev", "s")}</button><span class="sp"></span><button class="mic" id="micbtn" aria-label="Talk to STEER">${I("mic")}</button></div></div>
      </div></div>`, {
    agent: true,
    mount: (v) => {
      const ask = v.querySelector("#ask"), mic = v.querySelector("#micbtn"), cmds = v.querySelector("#cmds");
      ask.oninput = () => {
        const t = ask.value;
        mic.innerHTML = t.trim() ? I("up") : I("mic"); mic.setAttribute("aria-label", t.trim() ? "Send" : "Talk to STEER");
        cmds.innerHTML = t.startsWith("/") ? `<div class="rows stg" style="margin-bottom:10px">${COMMANDS.filter(([c]) => c.startsWith(t.split(" ")[0])).map(([c, d]) => U.row({ title: c, sub: d, attrs: `data-cmd="${c}"` })).join("")}</div>` : "";
        cmds.querySelectorAll("[data-cmd]").forEach((b) => (b.onclick = () => { ask.value = b.dataset.cmd + " "; ask.focus(); ask.oninput(); }));
      };
      mic.onclick = () => S.go(ask.value.trim() ? "steer/chat" : "steer/voice");
      v.querySelector("#model").onclick = () => U.sheet(`<div class="title">Model for this chat</div><div class="rows" style="margin-top:16px">${[["Smart", "Best answers · free tier"], ["Fast", "Quicker, shorter answers"], ["My OpenRouter key", "nemotron-3.5-super · your key"]].map(([a, b], i) => U.row({ icon: i ? "" : "check", title: a, sub: b, attrs: "data-close" })).join("")}</div><label class="row" style="margin-top:12px;border:1px solid var(--line);border-radius:16px"><span class="rt"><b>Keep as my default</b></span><input type="checkbox"></label>`);
    },
  });

  /* ---------- voice ---------- */
  S.screen("steer/voice", () => `<div class="agent" style="align-items:center;padding:8px 24px 40px">
      <button class="chip" data-go="steer" style="margin-top:6px">${I("close", "s")} Close</button>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%">
        <div class="orb listen halo spin" id="vorb" style="width:190px;height:190px"></div>
        <div class="small" style="margin-top:28px" id="vstate">STEER is listening</div>
        <div class="title" id="words" style="margin-top:14px;text-align:center;min-height:84px;font-size:24px;line-height:32px"></div>
      </div>
      <div style="display:flex;align-items:center;gap:36px">
        <button class="iconbtn" aria-label="Type instead" data-go="steer">${I("pen")}</button>
        <button class="mic" style="width:76px;height:76px;box-shadow:0 0 0 10px var(--accent-soft)" aria-label="Stop listening" id="vstop">${I("mic")}</button>
        <button class="iconbtn" aria-label="Send" data-go="steer/chat">${I("up")}</button></div>
    </div>`, {
    tabbar: false, tab: "steer", agent: true,
    mount: (v) => {
      const words = "Restock the items that are running low and order from Kemi".split(" "), out = v.querySelector("#words");
      let i = 0; const tick = setInterval(() => { if (!document.body.contains(out)) return clearInterval(tick); if (i >= words.length) { clearInterval(tick); v.querySelector("#vorb").className = "orb breathe halo"; v.querySelector("#vstate").textContent = "Tap send, or keep talking"; return; } out.innerHTML += (i ? " " : "") + `<span style="animation:rise 220ms var(--ease) both">${words[i++]}</span>`; }, 260);
      v.querySelector("#vstop").onclick = () => S.go("steer/chat");
    },
  });

  /* ---------- chat with plan (to-do), question and approval ---------- */
  const planHtml = (p) => p.map((x) => `<div class="pi ${x.st}"><span class="ring ${x.st}">${x.st === "ok" ? I("check", "s") : ""}</span><span class="txt body">${esc(x.s)}</span></div>`).join("");
  S.screen("steer/chat", () => `<div class="agent">
    <div class="top"><button class="iconbtn" data-back aria-label="Back">${I("back")}</button><div class="t">Restock</div><button class="iconbtn" aria-label="To-do list" id="todo">${I("list")}</button></div>
    <div class="msgs stg" id="msgs">
      <div class="me">Restock the items that are running low</div>
      <div class="st"><span class="orb"></span><p>I checked your stock. Three items are below their reorder level: rice (4 bags), Peak milk (6 cartons) and Indomie (1 carton).</p></div>
      <div class="card" style="margin-left:34px"><div class="section-head" style="margin:0 0 4px"><span class="label">STEER's to-do</span><button class="link" id="todo2">View to-do list</button></div><div class="plan" id="plan">${planHtml(D.plan)}</div></div>
      <div class="working" id="work" style="margin-left:34px"><span class="thinkline"></span><span>STEER is working</span></div>
    </div>
    <div style="position:sticky;bottom:0;padding:10px 16px 16px;background:linear-gradient(180deg,transparent,rgba(0,0,0,.0) 0%)">
      <div class="composer" style="padding:8px 8px 8px 12px;display:flex;align-items:flex-end;gap:8px"><button class="iconbtn ghost" aria-label="Attach">${I("clip")}</button><textarea rows="1" placeholder="Reply to STEER" style="min-height:44px;padding-top:10px" aria-label="Reply"></textarea><button class="mic" aria-label="Talk" data-go="steer/voice">${I("mic")}</button></div></div></div>`, {
    tabbar: false, tab: "steer", agent: true,
    mount: (v) => {
      [...v.querySelectorAll("#msgs>*")].forEach((n, i) => (n.style.animationDelay = i * 60 + "ms"));
      const openTodo = () => U.sheet(`<div class="title">STEER's to-do</div><p class="small" style="margin-top:6px">You can edit, reorder or remove steps. STEER follows the list.</p><div class="plan" style="margin-top:12px">${D.plan.map((x) => `<div class="pi ${x.st}" style="border-bottom:1px solid var(--line)"><span class="ring ${x.st}">${x.st === "ok" ? I("check", "s") : ""}</span><input class="input" style="border:0;padding:0;min-height:24px" value="${esc(x.s)}" aria-label="Step"></div>`).join("")}</div><button class="btn secondary block" style="margin-top:16px">${I("plus", "s")} Add a step</button><button class="btn primary block" style="margin-top:10px" data-close onclick="STEER.ui.toast('To-do list updated')">Save changes</button>`);
      v.querySelector("#todo").onclick = openTodo; v.querySelector("#todo2").onclick = openTodo;
      const msgs = v.querySelector("#msgs"), work = v.querySelector("#work"), plan = v.querySelector("#plan");
      const steps = D.plan.map((x) => ({ ...x }));
      setTimeout(() => {
        if (!document.body.contains(plan)) return;
        steps[2].st = "ok"; steps[3].st = "prog"; plan.innerHTML = planHtml(steps);
        work.insertAdjacentHTML("beforebegin", `<div class="card" style="margin-left:34px;animation:rise 260ms var(--ease) both"><span class="label">STEER is asking</span><div class="h" style="margin-top:8px">Rice is cheaper at Bayo Foods this week (₦61,000 vs ₦64,500). Who should I order rice from?</div><div class="chips" style="margin-top:14px" id="ans"><button class="chip">Kemi Stores</button><button class="chip">Bayo Foods</button><button class="chip">Skip rice</button></div></div>`);
        work.style.display = "none";
        msgs.querySelectorAll("#ans .chip").forEach((c) => (c.onclick = () => {
          c.closest(".card").remove();
          msgs.insertAdjacentHTML("beforeend", `<div class="me" style="animation:rise 220ms var(--ease) both">${esc(c.textContent)}</div><div class="st" style="animation:rise 260ms 120ms var(--ease) both"><span class="orb"></span><p>Done. The order email to Kemi Stores is ready. Nothing is sent until you approve it.</p></div>
            <div class="card" style="margin-left:34px;animation:rise 260ms 220ms var(--ease) both"><div style="display:flex;justify-content:space-between;align-items:center"><span class="label">Ready for you</span>${U.tag("Needs you", "blue")}</div><div class="h" style="margin-top:8px">Email to Kemi Stores</div><p class="small" style="margin-top:4px">20 cartons of Peak milk, 10 bags of rice. Payment on delivery.</p><button class="btn primary block" style="margin-top:14px" data-go="approvals/a1">Review before sending</button></div>`);
          document.getElementById("view").scrollTop = 1e6;
        }));
      }, 2400);
    },
  });

  S.screen("steer/history", () => U.top({ title: "Past chats" }) + `<div class="page stg"><div class="rows" style="margin-top:12px">${[["Restock", "Today, 10:02"], ["Chapter 4 quiz", "Yesterday"], ["Plan the week", "Mon"], ["Price for 50 shirts", "Sun"]].map(([t, w]) => U.row({ icon: "msg", title: t, sub: w, go: "steer/chat" })).join("")}</div></div>`, { tab: "steer" });

  /* ---------- Needs you (approvals) ---------- */
  S.screen("approvals", () => U.top({ title: "Needs you" }) + `<div class="page"><p class="small" style="margin-top:8px">STEER waits for you before anything leaves the app, costs money or can't be undone.</p><div class="rows stg" style="margin-top:16px">${D.approvals.map((a) => U.row({ icon: a.kind === "Email" ? "msg" : "bag", title: a.tool, sub: a.to.split(" <")[0] + " · " + a.when, right: U.tag("Needs you", "blue"), go: "approvals/" + a.id })).join("")}</div></div>`, { tab: "home" });

  S.screen("approvals/:id", ({ id }) => {
    const a = D.approvals.find((x) => x.id === id) || D.approvals[0];
    return U.top({ title: "Needs you" }) + `<div class="page">
      <span class="label">${esc(a.kind)} · asked ${esc(a.when)}</span><div class="title" style="margin-top:6px">${esc(a.tool)}</div>
      <dl class="exact"><dt>${a.kind === "Email" ? "To" : "Customer"}</dt><dd>${esc(a.to)}</dd><dt>${a.kind === "Email" ? "Message" : "What changes"}</dt><dd>${esc(a.body)}</dd></dl>
      <div class="card flat" style="margin-top:12px;display:flex;gap:12px"><span>${I("spark")}</span><div><b>Why STEER asked</b><div class="small">${esc(a.why)}</div></div></div>
      <div style="margin-top:12px">${U.row({ icon: "pen", title: "Edit before approving", sub: "Change the text or recipient", go: "steer/chat" })}</div></div>
      <div class="actionbar" style="margin-top:24px"><button class="btn secondary" id="reject">Reject</button>
      <button class="btn primary" id="ok"><span class="lbl">${a.kind === "Email" ? "Approve and send" : "Approve"}</span><span class="bar"></span></button></div>`;
  }, {
    tab: "home",
    mount: (v, { id }) => {
      const a = D.approvals.find((x) => x.id === id) || D.approvals[0];
      v.querySelector("#reject").onclick = () => { U.toast("Rejected. STEER won't do this", () => U.toast("Back in Needs you")); setTimeout(() => S.go("approvals"), 400); };
      v.querySelector("#ok").onclick = (e) => a.kind === "Email"
        ? U.confirm({ title: "Send this email?", note: "Email leaves STEER and can't be unsent.", lines: [["To", a.to], ["Message", a.body]], action: "Send now", doneWord: "Sent", onDone: () => { U.toast("Email sent to Kemi Stores"); S.go("home"); } })
        : U.run(e.currentTarget, { doneWord: "Approved", after: () => U.toast("Payment recorded", () => U.toast("Payment removed")) });
    },
  });

  /* ---------- Day plan ---------- */
  S.screen("dayplan", () => U.top({ title: "Today", right: `<button class="iconbtn" aria-label="Ask STEER to suggest a plan" data-go="steer/chat">${I("spark")}</button>` }) + `<div class="page">
      <div class="card flat" style="margin-top:8px"><span class="label">Today's goal</span><div class="h" style="margin-top:6px">Restock the shop and finish chapter 4</div>
        <div style="display:flex;align-items:center;gap:12px;margin-top:14px"><div class="meter" style="flex:1"><i data-w="20%"></i></div><span class="small num">1 of 5 done</span></div></div>
      <div class="tl stg" style="margin-top:24px">${D.blocks.map((b, i) => `<button class="blk ${b.st}" style="display:block;width:100%;text-align:left;animation-delay:${i * 40}ms" data-blk="${i}"><span class="tm">${b.t}</span><span class="nd"></span>
        <div class="card" style="${b.st === "now" ? "border-color:var(--ink)" : ""}"><div style="display:flex;justify-content:space-between;gap:8px"><b class="${b.st === "done" ? "muted" : ""}">${esc(b.title)}</b>${b.st === "done" ? U.tag("Done") : b.st === "now" ? U.tag("Now", "dark") : ""}</div><div class="small" style="margin-top:4px">${esc(b.sub)}</div></div></button>`).join("")}</div></div>
      <div class="actionbar"><button class="btn secondary" aria-label="Copy yesterday's plan">${I("copy", "s")}</button><button class="btn primary" id="addb">${I("plus", "s")} Add a block</button></div>`, {
    tab: "home",
    mount: (v) => {
      const edit = (b) => U.sheet(`<div class="title">${esc(b ? b.title : "New block")}</div>
        <label class="field"><span class="label">Title</span><input class="input" value="${esc(b ? b.title : "")}"></label>
        <label class="field"><span class="label">Start</span><input class="input num" value="${b ? b.t : "15:00"}"></label>
        <div class="field"><span class="label">Remind me before</span><div class="chips">${["At start", "5 min", "10 min", "15 min", "30 min"].map((c, i) => `<button class="chip ${i === 2 ? "on" : ""}" onclick="this.classList.toggle('on')">${c}</button>`).join("")}</div></div>
        <label class="row" style="margin-top:16px;border:1px solid var(--line);border-radius:16px"><span class="rt"><b>Important</b><span>Rings an alarm where your phone allows it</span></span><input type="checkbox" ${b && b.sub.includes("alarm") ? "checked" : ""}></label>
        <button class="btn primary block" style="margin-top:20px" data-close onclick="STEER.ui.toast('Plan saved · reminder set')">Save</button>`);
      v.querySelectorAll("[data-blk]").forEach((n) => (n.onclick = () => edit(D.blocks[+n.dataset.blk])));
      v.querySelector("#addb").onclick = () => edit(null);
    },
  });

  /* ---------- calls (S53 states) ---------- */
  S.screen("call/:who", ({ who }) => `<div class="agent" style="align-items:center;padding:24px 24px 48px">
      <span class="tag blue" style="margin-top:12px">${I("wifi", "s")} Nearby Wi-Fi · no data used</span>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center">
        <div class="avatar" style="width:112px;height:112px;font-size:40px;box-shadow:0 0 0 12px var(--accent-soft),0 0 60px 20px var(--orb-glow)">${esc(who[0])}</div>
        <div class="title" style="margin-top:24px">${esc(who)}</div><div class="small" id="cstate" style="margin-top:6px">Calling… waiting for ${esc(who)} to accept</div></div>
      <div style="display:flex;gap:28px;align-items:center">
        <button class="iconbtn" style="width:56px;height:56px" aria-label="Mute">${I("mic")}</button>
        <button class="mic" style="width:72px;height:72px" aria-label="End call" data-go="home">${I("close")}</button>
        <button class="iconbtn" style="width:56px;height:56px" aria-label="Add a person">${I("plus")}</button></div>
      <div class="small" style="margin-top:12px">End</div></div>`, {
    tabbar: false, agent: true,
    mount: (v, { who }) => setTimeout(() => { const s = v.querySelector("#cstate"); if (s) { s.innerHTML = `<span class="num" id="ct">00:00</span> · Connected`; let n = 0; const t = setInterval(() => { const c = document.getElementById("ct"); if (!c) return clearInterval(t); n++; c.textContent = String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0"); }, 1000); } }, 2200),
  });

  /* ---------- notifications ---------- */
  S.screen("notifications", () => U.top({ title: "Notifications" }) + `<div class="page stg">
      <div class="section" style="margin-top:12px">${U.sectionHead("Today")}<div class="rows">
        ${U.row({ icon: "lock", title: "2 things need you", sub: "Email to Kemi Stores, debt payment", go: "approvals" })}
        ${U.row({ icon: "phone", title: "Missed call from Amaka", sub: "9:02 · Nearby", go: "call/Amaka" })}
        ${U.row({ icon: "box", title: "Indomie is almost out", sub: "1 carton left", go: "tools/shop_reorder_plan_preview" })}</div></div>
      <div class="section">${U.sectionHead("Earlier")}<div class="rows">${U.row({ icon: "book", title: "Learning goal: 4 days to exam", sub: "Today: chapter 4, 45 min", go: "tools/edu_goal_progress" })}</div></div></div>`, { tab: "home" });

  /* ---------- send nearby ---------- */
  S.screen("nearby", () => U.top({ title: "Send nearby" }) + `<div class="page" style="text-align:center">
      <div style="position:relative;width:220px;height:220px;margin:32px auto 0">${[0, 1, 2].map((i) => `<span style="position:absolute;inset:${i * 30}px;border-radius:50%;border:1px solid var(--line-strong);opacity:${1 - i * .25}"></span>`).join("")}<div class="orb breathe" style="position:absolute;inset:80px"></div></div>
      <div class="h" style="margin-top:24px">Looking for STEER phones near you</div><p class="small" style="margin-top:6px">Same Wi-Fi or hotspot. Nothing goes through the internet.</p>
      <div class="rows stg" style="margin-top:24px;text-align:left">${U.row({ icon: "people", title: "Amaka's phone", sub: "STEER ID amaka.k · same Wi-Fi", right: '<span class="link">Send</span>' })}</div></div>`, { tab: "home" });
})();
