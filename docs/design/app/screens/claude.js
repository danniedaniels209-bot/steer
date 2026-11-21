/* Claude's screens, rebuilt on 19 Nov to match the user's final images (docs/design/screens-final): Today, Briefing,
   Briefing history, Alerts, STEER AI, Chat with STEER, Dictate, Voice, Past chats and jobs, Job detail, Decisions,
   Edit before approving, Autonomy rules, Activity, Message composer, Questions, Drafts, Captures, Code studio, Code project. */
(function () {
  "use strict";
  const K = window.K, I = K.icon, esc = K.esc;
  const css = document.createElement("style");
  css.textContent = `
  /* Today */
  .today-head{display:grid;grid-template-columns:48px 1fr 48px;align-items:center;gap:6px;padding:4px calc(var(--gut) - 6px) 0;min-height:56px}
  .today-head .greet{text-align:center;font:600 17px var(--body)}
  .week{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:8px;border-radius:24px;position:relative}
  .day{display:flex;flex-direction:column;align-items:center;gap:2px;min-height:58px;justify-content:center;border-radius:16px;font:600 15px var(--body);position:relative}
  .day small{font:600 11px var(--body);letter-spacing:.06em;color:var(--ink-3)}
  .day.today{background:var(--ink);color:#fff;box-shadow:0 8px 22px rgba(255,91,18,.35)}
  .day.today small{color:rgba(255,255,255,.75)}
  .day i{position:absolute;bottom:7px;width:5px;height:5px;border-radius:50%;background:var(--ink-3)}
  .day.today i{background:#fff}
  .day u{position:absolute;bottom:6px;width:16px;height:3px;border-radius:2px;background:var(--orange);text-decoration:none}
  .dayline{position:absolute;left:14px;bottom:-1px;height:2px;border-radius:2px;width:0;background:linear-gradient(90deg,rgba(255,91,18,0),var(--orange) 35%,#FFE3C8);transition:width .9s var(--ease);box-shadow:0 0 10px rgba(255,91,18,.7)}
  .glance{display:grid;grid-template-columns:repeat(3,1fr);margin-top:14px;border-radius:22px;overflow:hidden}
  .glance>div{padding:14px 12px}.glance>div+div{border-left:1px solid rgba(255,255,255,.12)}
  .glance b{display:block;font:650 24px var(--head);margin-top:4px}
  .quick{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
  .qa{display:flex;flex-direction:column;align-items:center;gap:7px;font:600 12.5px var(--body);text-align:center;min-height:48px}
  .qa .c{width:58px;height:58px;border-radius:20px;display:grid;place-items:center;transition:transform 90ms var(--ease)}
  .qa:first-child .c{background:var(--ink);color:#fff;border-color:var(--ink)}
  .qa:active .c{transform:scale(.92)}
  .prep{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .pcard{border-radius:22px;overflow:hidden;text-align:left;display:block}
  .pcard .ph{height:104px;background-size:cover;background-position:center 75%}
  .pcard .pb{padding:12px 14px 14px}.pcard b{display:block;font:650 16px var(--head);letter-spacing:-.01em}.pcard span{font-size:13.5px;color:var(--ink-3)}
  .upnext{display:flex;align-items:center;gap:14px;border-radius:22px;padding:14px 16px;margin-top:12px}
  .upnext .bar{width:1px;align-self:stretch;background:rgba(0,0,0,.15)}
  .ask{display:flex;align-items:center;gap:10px;min-height:56px;border-radius:999px;padding:0 8px 0 20px;margin-top:14px;font:500 16px var(--body);color:var(--ink-3);width:100%;text-align:left}
  .ask .mic{margin-left:auto;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--ink);color:#fff}
  /* Today at dusk: the photo is dark, so the text turns light */
  .dusk .today-head .greet,.dusk .hl .k{color:#fff}.dusk .hl .g{color:rgba(255,255,255,.62)}.dusk .sub{color:rgba(255,255,255,.8)}
  .dusk .ib.glass,.dusk .week.glass{background:rgba(20,20,20,.35);border-color:rgba(255,255,255,.28);color:#fff}
  .dusk .day small{color:rgba(255,255,255,.7)}.dusk .day.today{background:#fff;color:#111}.dusk .day.today small{color:#555}.dusk .day.today i{background:#111}
  /* STEER AI page */
  .ai-head{display:flex;align-items:center;gap:10px;padding:6px var(--gut) 0;min-height:60px;color:#fff}
  .ai-head .brand{flex:1}
  .ai-spacer{height:clamp(60px,18vh,170px)}
  .pcards{display:flex;gap:12px;overflow-x:auto;scrollbar-width:none;margin:22px calc(-1*var(--gut)) 0;padding:0 var(--gut) 4px;scroll-snap-type:x mandatory}
  .pcards::-webkit-scrollbar{display:none}
  .pc{flex:none;width:156px;min-height:118px;border-radius:22px;padding:16px;text-align:left;display:flex;flex-direction:column;justify-content:space-between;scroll-snap-align:start;color:#fff;
      background:rgba(40,8,0,.38);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(14px);transition:transform 90ms var(--ease);animation:pcIn .5s var(--ease) both}
  .pc:active{transform:scale(.96)}.pc b{font:500 16px/21px var(--body)}.pc .sp{color:#FFB070}
  @keyframes pcIn{from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}}
  .composer{margin-top:16px;border-radius:30px;padding:14px;min-height:190px;display:flex;flex-direction:column;background:rgba(30,6,0,.55);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(18px);color:#fff}
  .composer textarea{flex:1;border:0;outline:0;background:none;resize:none;color:#fff;font:400 17px/1.4 var(--body);min-height:90px;padding:4px 6px}
  .composer textarea::placeholder{color:rgba(255,255,255,.6)}
  .crow{display:flex;align-items:center;gap:10px}
  .crow .round{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14)}
  .crow .model{min-height:48px;padding:0 16px;border-radius:999px;display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);font:500 16px var(--body)}
  .bigmic{margin-left:auto;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 35% 30%,#FFB070,#FF5B12 55%,#C2410C);box-shadow:0 0 0 7px rgba(255,91,18,.16),0 10px 30px rgba(255,91,18,.55);animation:micGlow 2.8s ease-in-out infinite}
  @keyframes micGlow{50%{box-shadow:0 0 0 11px rgba(255,91,18,.10),0 10px 34px rgba(255,91,18,.7)}}
  .cmds{border-radius:20px;margin-top:10px;overflow:hidden;background:rgba(20,4,0,.75);border:1px solid rgba(255,255,255,.12)}
  .cmds button{display:block;width:100%;text-align:left;padding:12px 16px;min-height:48px;color:#fff}.cmds button span{display:block;font-size:13px;color:rgba(255,255,255,.7)}
  /* Chat */
  .closechat{display:flex;justify-content:center;padding-top:10px}
  .closechat button{min-height:44px;padding:0 18px;border-radius:999px;display:inline-flex;align-items:center;gap:8px;color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);backdrop-filter:blur(10px);font:500 15px var(--body)}
  .thread{display:flex;flex-direction:column;gap:14px;padding:22px var(--gut) 140px}
  .bu{align-self:flex-end;max-width:82%;border-radius:22px 22px 6px 22px;padding:13px 17px;font:500 16px/1.4 var(--body);color:#fff;background:linear-gradient(135deg,#FF8A3D,#E24A0A);box-shadow:0 8px 24px rgba(255,91,18,.3);animation:liftIn .35s var(--ease) both}
  .bs{display:flex;gap:10px;align-items:flex-start;max-width:92%;animation:liftIn .35s var(--ease) both}
  .bs .orb{width:32px;height:32px;margin-top:4px}
  .bs p{border-radius:20px 20px 20px 6px;padding:13px 17px;font:400 16px/1.45 var(--body);color:#fff;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09)}
  @keyframes liftIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  .working{margin-left:42px;font:italic 400 15px var(--body);color:rgba(255,255,255,.62);display:flex;align-items:center;gap:10px}
  .working .ln{width:70px;height:2px;border-radius:2px;background:rgba(255,91,18,.25);position:relative;overflow:hidden}
  .working .ln::after{content:"";position:absolute;inset:0 60% 0 0;background:var(--orange);animation:wk 1.2s var(--ease) infinite}
  @keyframes wk{from{transform:translateX(-100%)}to{transform:translateX(260%)}}
  .qcard,.acard{margin-left:42px;border-radius:20px;padding:16px;color:#fff;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);animation:liftIn .35s var(--ease) both}
  .qcard .opts{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .qcard .opts button{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.3);color:#fff}
  .acard dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin-top:10px;font-size:15px}.acard dt{color:rgba(255,255,255,.62)}
  .chatbar{position:absolute;left:var(--gut);right:var(--gut);bottom:calc(var(--sb) + 10px);z-index:20;display:flex;align-items:center;gap:8px;min-height:58px;border-radius:999px;padding:0 8px 0 14px;background:rgba(20,10,8,.7);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(16px);color:#fff}
  .chatbar input{flex:1;min-width:0;border:0;outline:0;background:none;color:#fff;font:400 17px var(--body);min-height:48px}
  .chatbar input::placeholder{color:rgba(255,255,255,.55)}
  /* Voice */
  .voice{min-height:calc(100dvh - var(--st) - var(--sb));display:flex;flex-direction:column;align-items:center;padding:10px var(--gut) 24px;color:#fff}
  .vorb{width:min(62vw,230px);aspect-ratio:1;margin-top:clamp(30px,8vh,80px)}
  .vstate{margin-top:26px;font:500 15px var(--body);color:rgba(255,255,255,.7);display:flex;gap:8px;align-items:center}
  .vtext{margin-top:22px;text-align:center;font:500 28px/1.25 var(--head);letter-spacing:-.02em;min-height:110px}
  .vtext .old{color:rgba(255,255,255,.55)}
  .vctl{margin-top:auto;display:flex;align-items:flex-end;gap:38px}
  .vctl div{display:flex;flex-direction:column;align-items:center;gap:8px;font:500 13px var(--body);color:rgba(255,255,255,.75)}
  .vctl .round{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(255,255,255,.2)}
  .vctl .bigmic{width:86px;height:86px;margin:0}
  /* Approvals */
  .tabs2{display:inline-flex;gap:4px;padding:4px;border-radius:999px;margin-top:18px}
  .tabs2 button{min-height:44px;padding:0 18px;border-radius:999px;font:600 16px var(--body)}
  .tabs2 button[aria-selected="true"]{background:var(--ink);color:#fff}
  .ap{border-radius:22px;padding:16px;margin-top:12px;text-align:left;width:100%;display:block}
  .ap .h{display:flex;gap:14px;align-items:center}
  .ap .ic{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:rgba(255,255,255,.85);flex:none;box-shadow:-10px 0 18px -10px rgba(255,91,18,.8)}
  .ap .h b{font:650 18px var(--head);letter-spacing:-.01em;display:block}.ap .h span{font-size:14.5px;color:var(--ink-3)}
  .ap .quote{font:400 16px/1.5 var(--body);margin-top:12px;padding-top:12px;border-top:1px solid rgba(0,0,0,.08)}
  .ap .acts{display:flex;gap:10px;align-items:center;margin-top:12px}
  .ap .tag{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,.7);font:500 13.5px var(--body)}
  .ap{background:rgba(250,250,250,.82)!important;backdrop-filter:blur(20px)}
  .ap[aria-expanded="true"]{background:rgba(255,255,255,.9)!important}
  .control{display:flex;align-items:center;gap:14px;margin-top:14px;border-radius:22px;padding:16px;color:#fff;background:linear-gradient(100deg,rgba(255,91,18,.55),rgba(20,20,20,.88) 30%),url(${K.img("approvals")}) center/cover}
  .control b{font:650 18px var(--head)}.control span{font-size:14px;color:rgba(255,255,255,.8)}
  .selected{margin-top:14px;border-radius:18px;padding:12px 16px}.selected small{color:var(--ink-3)}.selected b{display:block;font:650 17px var(--head)}
  .apbar{display:flex;gap:10px;margin-top:12px}
  .apbar .black{flex:1}
  `;
  document.head.appendChild(css);

  /* ====================================================================================================
     19 Nov: screens rebuilt to match the user's FINAL images (docs/design/screens-final). The images show the empty
     state; real records from the engine fill the same rows. No sample data, no names, Naira only.
     ==================================================================================================== */
  const X = {
    scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    sound: '<path d="M4 10v4h4l5 4V6L8 10H4Z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
    dots: '<circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    hour: '<path d="M7 3.5h10M7 20.5h10"/><path d="M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5"/>',
    cloud: '<path d="M7 18.5h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 10a4.3 4.3 0 0 0 1 8.5Z"/>',
    wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17M15.5 14.5h2"/>',
    bellx: '<path d="M6 16v-5a6 6 0 0 1 9.4-4.9M18 11v5l1.5 2h-15"/><path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16"/>',
    refresh: '<path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    todo: '<path d="M10.5 6H20M10.5 12H20M10.5 18H20"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M4 18h2.5"/>',
    file: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v5h5"/>', code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4V8Z"/><circle cx="12" cy="13.5" r="3.5"/>',
    wave: '<path d="M4 10v4M7 7v10M10 9v6M13 4v16M16 8v8M19 10v4"/>', trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
    play: '<path d="M7 4.5v15l12-7.5L7 4.5Z"/>', save: '<path d="M5 4h11l3 3v13H5V4Z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
    folder: '<path d="M3.5 7a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>', history: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4.5l3 2"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>', ring: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
    user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', bag2: '<path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>', cursor: '<path d="M9 4h6M9 20h6M12 4v16M4 9v6h4M20 9v6h-4"/>',
  };
  const ic = (n, c = "") => (X[n] ? `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${X[n]}</svg>` : I(n, c));
  const mk = () => `<span class="mk">${K.wheel()}STEER</span>`;
  /* top bar on sub-screens, as in the images: round back (or close), small STEER mark, round menu */
  const stTop = (close = false, back = "") => `<div class="stop"><button class="ib glass" ${back ? `data-go="${back}"` : "data-back"} aria-label="${close ? "Close" : "Back"}">${I(close ? "close" : "back")}</button>${mk()}<span class="sp"></span><button class="ib glass" data-menu aria-label="Menu">${I("menu")}</button></div>`;
  /* titled top bar (Briefing, Questions, Drafts, Captures...) */
  const tTop = (title, right = "", back = "") => `<div class="ttop"><button class="ib glass" ${back ? `data-go="${back}"` : "data-back"} aria-label="Back">${I("back")}</button><h1>${esc(title)}</h1>${right}</div>`;
  const gRow = ({ icon, title, sub = "", val = "", go = "", attrs = "", chev = true, cls = "" }) =>
    `<${go || attrs ? "button" : "div"} class="gr ${cls}" ${go ? `data-go="${go}"` : ""} ${attrs}><span class="gi">${ic(icon)}</span><span class="gt"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</span>${val !== "" ? `<span class="gv">${val}</span>` : ""}${chev && (go || attrs) ? ic("chev", "s") : ""}</${go || attrs ? "button" : "div"}>`;
  const gCard = (head, body, cls = "", i = 1) => `<div class="gc glass solid lift ${cls}" style="--i:${i}">${head ? `<p class="gh">${esc(head)}</p>` : ""}${body}</div>`;
  const offline = (what) => K.state({ icon: "shield", title: "Not connected to STEER", text: `Open this page from the STEER engine to see your ${what}. Nothing here is made up.` });
  /* light mist behind the headline on darker photos, kept while scrolling (the images show a light top) */
  const mistTop = (v) => { const veil = document.getElementById("mistveil"), top = "linear-gradient(180deg,rgba(242,242,242,.86) 0%,rgba(242,242,242,.55) 32%,rgba(242,242,242,0) 58%)";
    veil.style.background = top; const base = v.onscroll; v.onscroll = () => { base && base(); veil.style.background = top + "," + (veil.style.background || "none"); }; };
  const naira = (cents) => (cents == null ? "₦0" : "₦" + Math.round(cents / 100).toLocaleString());

  const css3 = document.createElement("style");
  css3.textContent = `
  .route:has(> .fx){display:flex;flex-direction:column}
  .fx{flex:1;display:flex;flex-direction:column}.fx>.page{flex:1;display:flex;flex-direction:column}
  .dock{margin-top:auto;padding-top:22px}
  .stop{display:flex;align-items:center;gap:10px;min-height:60px;padding:4px calc(var(--gut) - 6px) 0}
  .stop .sp{flex:1}
  .mk{display:inline-flex;align-items:center;gap:7px;font:700 16px var(--head);letter-spacing:.02em}
  .mk svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round}
  .ttop{display:flex;align-items:center;gap:14px;min-height:60px;padding:4px calc(var(--gut) - 6px) 0}
  .ttop h1{flex:1;font:650 21px var(--head);letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .gc{border-radius:22px;padding:14px 14px 8px;margin-top:12px}
  .gc>.gh{font:650 15px var(--body);margin:0 2px 4px}
  .gr{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:8px 2px;text-align:left;color:inherit}
  .gr+.gr{border-top:1px solid rgba(0,0,0,.07)}
  .gr .gi{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.78);flex:none}
  .gr .gt{flex:1;min-width:0}.gr .gt b{display:block;font:650 16px/1.25 var(--body)}
  .gr .gt span{display:block;font-size:13.5px;line-height:1.35;color:var(--ink-3);margin-top:1px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .gr .gv{font:600 14px var(--body);color:var(--ink-3);white-space:nowrap}
  .gr.sel{background:rgba(255,255,255,.55);border-radius:14px}
  .gchips{display:flex;flex-wrap:wrap;gap:8px;padding:2px 0 6px}
  .gchip{min-height:44px;padding:0 15px;border-radius:999px;font:600 14px var(--body);background:rgba(255,255,255,.78);border:1px solid rgba(0,0,0,.08);transition:transform 90ms var(--ease),background .2s,color .2s;display:inline-flex;align-items:center;gap:8px}
  .gchip:active{transform:scale(.97)}
  .gchip[aria-pressed="true"],.gchip[aria-selected="true"]{background:var(--ink);color:#fff;border-color:var(--ink)}
  .gchip[disabled]{opacity:.45;pointer-events:none}
  .hsub{font:600 clamp(24px,7vw,30px)/1.1 var(--head);letter-spacing:-.02em;color:var(--grey);margin-top:6px}
  .eyebrow{font:700 13px var(--body);letter-spacing:.1em}
  .hl.inl>span{display:inline!important}.hl.inl>span+span::before{content:' '}
  .hl .g2{color:rgba(255,255,255,.62)}
  /* Today */
  .td-head{display:flex;align-items:flex-end;gap:10px;padding-top:12px}.td-head>div{flex:1;min-width:0}
  .td-head .hl{margin-top:4px;font-size:clamp(30px,8.6vw,36px)}
  .td-feat{display:grid;grid-template-columns:1.55fr 1fr;gap:10px;margin-top:16px}
  .wcard{display:flex;align-items:center;gap:12px;border-radius:22px;padding:14px 12px;min-height:92px;color:#fff;text-align:left;
    background:radial-gradient(130% 120% at 105% 50%,#FF7A2A 0%,#E2500C 26%,rgba(30,12,6,.96) 62%),#121212;box-shadow:0 14px 30px rgba(0,0,0,.22)}
  .wcard .rg{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;flex:none;border:1.5px solid rgba(255,140,60,.75);box-shadow:0 0 18px rgba(255,91,18,.45);color:#FFB070}
  .wcard b{display:block;font:650 17px/1.2 var(--head)}.wcard span{font-size:14px;color:rgba(255,255,255,.75)}
  .scard{border-radius:22px;padding:12px 14px;text-align:left;display:flex;flex-direction:column;justify-content:space-between;min-height:92px}
  .scard b{display:block;font:650 16px var(--head);margin-top:10px}.scard span{font-size:13.5px;color:var(--ink-3)}
  .ready{display:flex;align-items:center;gap:14px;min-height:48px;border-radius:999px;padding:0 18px 0 12px;margin-top:10px;font:600 15px var(--body)}
  .ready i{width:46px;height:10px;border-radius:6px;background:linear-gradient(90deg,rgba(255,91,18,.1),var(--orange) 55%,#FFE3C8);box-shadow:0 0 12px rgba(255,91,18,.7);flex:none}
  .ready.setup{width:100%;text-align:left}.ready.setup span{flex:1}
  .ready.off i{background:rgba(0,0,0,.18);box-shadow:none}
  .pins{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:0}
  [data-screen="S11"] .sec{margin-top:10px;min-height:44px}
  [data-screen="S11"] .dock{position:sticky;bottom:0;z-index:5;padding-top:14px}
  .pin{display:flex;flex-direction:column;align-items:center;gap:8px;font:600 14px var(--body);min-height:48px;color:var(--ink);text-decoration:none}
  .pin .c{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;transition:transform 90ms var(--ease)}
  .pin:active .c{transform:scale(.92)}
  .bcard{display:flex;align-items:center;gap:14px;border-radius:22px;padding:12px 14px;margin-top:12px;width:100%;text-align:left;position:relative;overflow:hidden}
  .bcard::after{content:"";position:absolute;left:-10%;right:-10%;bottom:-18px;height:40px;background:radial-gradient(60% 50% at 40% 50%,rgba(255,91,18,.28),transparent 70%);pointer-events:none}
  .bcard .tx{flex:1;min-width:0}.bcard b{display:block;font:650 17px var(--head)}.bcard span{font-size:14px;color:var(--ink-3)}
  .bcard .rbtn2{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.85);flex:none}
  .ulink{display:inline-flex;align-items:center;min-height:44px;font:600 16px var(--body);color:var(--ink);text-decoration:underline;text-underline-offset:3px}
  .askpill{display:flex;align-items:center;gap:12px;min-height:58px;border-radius:999px;padding:0 8px 0 10px;width:100%;color:#fff;background:rgba(14,14,14,.82);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(14px)}
  .askpill .pl{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;flex:none}
  .askpill .bar{width:1px;height:26px;background:rgba(255,255,255,.25)}
  .askpill .tx{flex:1;text-align:left;font:500 16px var(--body);color:rgba(255,255,255,.72)}
  /* Briefing */
  .brief-hero{border-radius:24px;padding:18px 18px 34px;margin-top:22px;position:relative;overflow:hidden}
  .brief-hero b{display:block;font:650 21px var(--head)}.brief-hero p{font-size:14.5px;line-height:1.45;color:var(--ink-3);margin-top:6px}
  .brief-hero::after{content:"";position:absolute;left:0;right:0;bottom:6px;height:22px;background:linear-gradient(90deg,transparent 0%,rgba(255,91,18,.0) 10%,var(--orange) 45%,#FFE3C8 60%,rgba(255,91,18,0) 90%);filter:blur(6px);opacity:.85}
  .regen{display:flex;align-items:center;gap:14px;min-height:60px;border-radius:999px;padding:0 8px 0 20px;width:100%;margin-top:16px;font:650 16px var(--body)}
  .regen .tx{flex:1;text-align:left}.regen .gk{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 35% 30%,#FFB070,#FF5B12 58%,#C2410C)}
  /* Alerts */
  .al-top{display:flex;align-items:center;gap:10px;min-height:66px;padding:6px var(--gut) 0}
  .al-top h1{flex:1;font:650 34px var(--head);letter-spacing:-.03em}
  .held2{display:flex;align-items:center;gap:12px;border-radius:22px;padding:12px 10px 12px 16px;margin-top:14px}
  .held2 .bar{width:1px;height:28px;background:rgba(0,0,0,.15)}.held2 b{flex:1;font:600 15.5px var(--body)}
  .held2 .pill{min-height:44px;padding:0 16px}
  .grp{display:flex;align-items:center;gap:12px;margin:22px 2px 10px;font:700 14px var(--body);letter-spacing:.08em;text-transform:uppercase}
  .grp::after{content:"";flex:1;height:1px;background:rgba(0,0,0,.14)}
  .acard2{display:flex;align-items:center;gap:14px;border-radius:22px;padding:14px;width:100%;text-align:left;margin-bottom:10px}
  .acard2 .ai{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:rgba(255,255,255,.85);flex:none;box-shadow:0 4px 10px rgba(0,0,0,.06)}
  .acard2 .bar{width:1px;align-self:stretch;background:rgba(0,0,0,.12)}
  .acard2 .tx{flex:1;min-width:0}.acard2 b{display:block;font:650 16px var(--body)}.acard2 span{display:block;font-size:13.5px;color:var(--ink-3);margin-top:2px}.acard2 small{display:block;font-size:12.5px;color:var(--ink-3);margin-top:6px}
  .acard2.hot{color:#fff;background:radial-gradient(120% 140% at 110% 60%,#FF7A2A 0%,#D9480A 28%,rgba(24,12,8,.97) 64%),#141414!important;border-color:rgba(255,255,255,.12)!important}
  .acard2.hot .ai{background:rgba(255,255,255,.1);color:#fff;box-shadow:none;border:1px solid rgba(255,255,255,.2)}
  .acard2.hot span,.acard2.hot small{color:rgba(255,255,255,.78)}.acard2.hot .bar{background:rgba(255,255,255,.2)}
  .acard2.unread b::after{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--orange);margin-left:8px;vertical-align:middle}
  /* STEER AI (orange-to-black) */
  .ai2-head{display:flex;align-items:center;gap:12px;padding:8px var(--gut) 0;min-height:64px;color:#fff}
  .ai2-head b{flex:1;font:700 26px var(--head);letter-spacing:.01em}
  .ai2-head .hist{min-height:44px;padding:0 18px;border-radius:999px;color:#fff;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.28);font:500 16px var(--body)}
  .pc3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:22px}
  .pc3 button{min-height:104px;border-radius:20px;padding:14px 12px;text-align:left;display:flex;flex-direction:column;justify-content:space-between;color:#fff;
    background:rgba(40,8,0,.34);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(14px);font:500 15.5px/1.25 var(--body);animation:pcIn .5s var(--ease) both}
  .pc3 .sp{color:#FFB070}
  .readyorb{display:flex;flex-direction:column;align-items:center;gap:14px;margin:auto 0;padding:30px 0;color:#fff;font:500 17px var(--body)}
  .comp2{display:flex;align-items:center;gap:10px;min-height:66px;border-radius:999px;padding:0 8px 0 8px;color:#fff;background:rgba(30,6,0,.55);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(18px)}
  .comp2 .round{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);flex:none}
  .comp2 .bar{width:1px;height:26px;background:rgba(255,255,255,.22)}
  .comp2 input{flex:1;min-width:0;border:0;outline:0;background:none;color:#fff;font:400 16.5px var(--body);min-height:48px}
  .comp2 input::placeholder{color:rgba(255,255,255,.62)}
  .comp2 .model{min-height:44px;padding:0 14px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.12);font:500 15px var(--body);flex:none}
  .comp2 .bigmic{width:52px;height:52px;margin:0}
  /* Dictate */
  .dwave{display:flex;justify-content:center;align-items:center;gap:6px;height:90px;margin-top:26px}
  .dwave i{width:5px;border-radius:3px;background:var(--ink);height:calc(14px + 46px * var(--h,.3));transition:height .12s}
  .dwave i.o{background:var(--orange);box-shadow:0 0 12px rgba(255,91,18,.6)}
  /* Past chats and jobs (dark) */
  .dk-top{display:flex;align-items:center;gap:12px;min-height:60px;padding:4px calc(var(--gut) - 6px) 0;color:#fff}
  .srch{display:flex;align-items:center;gap:12px;min-height:54px;border-radius:999px;padding:0 18px;margin-top:16px;color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18)}
  .srch input{flex:1;min-width:0;border:0;outline:0;background:none;color:#fff;font:400 17px var(--body);min-height:48px}.srch input::placeholder{color:rgba(255,255,255,.7)}
  .dchips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:14px calc(-1*var(--gut)) 0;padding:2px var(--gut)}
  .dchips::-webkit-scrollbar{display:none}
  .dchips button{flex:none;min-height:44px;padding:0 14px;border-radius:999px;color:#fff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);font:500 15.5px var(--body)}
  .dchips button[aria-pressed="true"]{background:linear-gradient(180deg,#FF8A3D,#F2600F);border-color:transparent}
  .job{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border-radius:20px;padding:16px;margin-top:12px;color:#fff;background:rgba(20,6,2,.55);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(12px)}
  .job .tx{flex:1;min-width:0}.job b{display:block;font:650 18px/1.3 var(--head);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .job .st{display:inline-flex;align-items:center;gap:8px;margin-top:6px;font:500 15.5px var(--body);color:rgba(255,255,255,.85)}
  .job .st .i{color:#FFB070}.job .when{font:500 14.5px var(--body);color:rgba(255,255,255,.75);white-space:nowrap}
  .job .res{min-height:40px;padding:0 16px;border-radius:999px;border:1.5px solid #FF8A3D;color:#fff;font:600 15px var(--body)}
  `;
  document.head.appendChild(css3);

  /* ---------- #/onboarding: the approved onboarding (kept as it is) ---------- */
  K.screen("onboarding", { id: "ONBOARDING", tab: "today", nav: false, render: () => K.skeleton(2), mount: () => { location.href = "../onboarding/index.html"; } });

  /* ======================= S11 TODAY =======================  matches screens-final/S11-Today.jpg */
  K.screen("today", {
    id: "S11", tab: "today", bg: "trips-cinematic-sedan",
    tips: [{ at: "#wcard", title: "Your decisions", text: "When STEER needs your OK, it shows here. Nothing leaves without it." }, { at: ".askpill .tx", title: "Find anything", text: "Search for a tool, or just say what you need." }, { at: ".pins", title: "Your shortcuts", text: "The places you use most, one tap away." }],
    render: () => {
      const h = new Date().getHours(), greet = h < 12 ? ["Good", "morning."] : h < 17 ? ["Good", "afternoon."] : ["Good", "evening."];
      return `<div class="fx"><div class="page">
        <div class="td-head"><div><p class="eyebrow">TODAY</p>${K.headline([[greet[0], "k"], [greet[1], "g"]], "l").replace('class="hl l"', 'class="hl l inl"')}</div>
          <button class="ib glass" data-go="scans" aria-label="Scan a document">${ic("scan")}</button><button class="ib glass" data-go="me" aria-label="Me">${ic("user")}</button></div>
        <div class="td-feat lift" style="--i:1"><button class="wcard" id="wcard" data-go="approvals"><span class="rg">${I("check", "l")}</span><span><b id="w-t">Nothing waiting</b><span id="w-s">You're all clear.</span></span></button>
          <button class="scard glass solid" data-go="dayplan">${ic("today")}<span><b>Start here</b><span>Plan your day</span></span></button></div>
        <div class="ready glass solid lift" id="ready" style="--i:2"><i></i><span id="ready-t">Checking STEER…</span></div>
        <div class="sec"><h2>Pinned</h2><button class="link" id="editpins" style="text-decoration:underline">Edit</button></div>
        <div class="pins lift" style="--i:3">${[["tasks", "Tasks", "tasks"], ["cal", "Calendar", "plan/calendar"], ["wallet", "Money", "money"], ["book", "Learn", "learn"]]
          .map(([i, l, r]) => `<a class="pin" href="#/${r}"><span class="c glass solid">${ic(i)}</span>${l}</a>`).join("")}</div>
        <button class="bcard glass solid lift" style="--i:4" data-go="briefing"><span class="gi">${I("spark", "l")}</span><span class="tx"><b>Today's briefing</b><span id="b-s">Make your first briefing</span></span><span class="rbtn2">${I("arrow", "s")}</span></button>
        <button class="bcard glass solid lift" style="--i:5;margin-top:10px" data-go="tasks"><span class="gi">${I("cal", "l")}</span><span class="tx"><b>Next up</b><span id="n-s">Nothing scheduled</span></span></button>
        <div><a class="ulink" href="#/tools">All tools</a></div>
        <div class="dock"><div class="askpill"><button class="pl" data-go="tools" aria-label="All tools">${ic("plus")}</button><span class="bar"></span><button class="tx" data-go="steer">Find a tool or ask STEER</button><button class="pl" data-go="steer/voice" aria-label="Talk to STEER">${I("mic")}</button></div></div>
      </div></div>`;
    },
    mount: (v) => {
      v.querySelector("#editpins").onclick = () => K.toast("Choosing your own pins isn't available yet");
      const ready = v.querySelector("#ready"), rt = v.querySelector("#ready-t");
      K.engine.ready.then(() => { if (!K.engine.on()) { ready.classList.add("off"); rt.textContent = "Not connected to STEER"; return; }
        K.api("/v1/agent/runs?limit=20").then((runs) => { const n = runs.filter((r) => r.status === "running").length; rt.textContent = n ? `STEER is working on ${n} ${n === 1 ? "thing" : "things"}` : "STEER is ready"; }).catch(() => (rt.textContent = "STEER is ready")); });
      K.api("/v1/approvals?status=pending").then((a) => { K.setNeeds(a.length); if (!a.length) return;
        v.querySelector("#w-t").textContent = `${a.length} ${a.length === 1 ? "needs" : "need"} your OK`; v.querySelector("#w-s").textContent = "Nothing leaves until you say so."; }).catch(() => {});
      K.api("/v1/briefing/latest").then((b) => { v.querySelector("#b-s").textContent = b.title || "Read today's briefing"; }).catch(() => {});
      K.api("/v1/tasks").then((t) => { const n = t.filter((x) => x.due_at).sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
        if (n) v.querySelector("#n-s").textContent = `${n.title} · ${new Date(n.due_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}`; }).catch(() => {});
      /* the approved onboarding stays part of the app: offer it until the engine says it's finished */
      K.api("/v1/onboarding").then((o) => { if (!o || o.status === "completed") return;
        const r = v.querySelector("#ready"); r.outerHTML = `<button class="ready glass solid lift setup" data-go="onboarding" style="--i:2"><i></i><span>Finish setting up STEER</span>${I("arrow", "s")}</button>`; }).catch(() => {});
    },
  });

  /* ======================= S13 BRIEFING =======================  matches screens-final/S13-Briefing.jpg */
  K.screen("briefing", {
    id: "S13", tab: "today", bg: "plan-skylight-horizon",
    tips: [{ at: "#say", title: "Listen instead", text: "STEER can read your briefing aloud." }, { at: "#regen", title: "Fresh briefing", text: "Made again from your latest tasks, money and alerts." }],
    render: () => `<div class="fx">${tTop("Briefing", `<button class="ib glass" id="say" aria-label="Read aloud">${ic("sound")}</button><button class="ib glass" id="bmore" aria-label="More">${ic("dots")}</button>`, "today")}
      <div class="page"><a class="ulink" href="#/briefing/history" style="font-size:15px;min-height:40px">History</a>
        ${K.headline([["A clear view.", "k"], ["Before you move.", "g"]], "l")}
        <div class="brief-hero glass solid lift" style="--i:1"><b id="bt">Your day is open</b><p id="bs">Add plans, tasks or events when you're ready.</p></div>
        <div class="gc glass solid lift" style="--i:2" id="brows"></div>
        <div class="dock"><button class="regen glass solid" id="regen">${ic("refresh")}<span class="tx">Regenerate briefing</span><span class="gk">${I("arrow", "s")}</span></button></div>
      </div></div>`,
    mount: (v) => {
      const rows = v.querySelector("#brows"); let summary = "";
      const draw = (snap = {}) => {
        const x = snap.extra_sections || {}, cal = x.calendar || x.events, fin = x.finance || x.money, w = x.weather;
        const n = (a) => (Array.isArray(a) ? a.length : a && typeof a === "object" && Array.isArray(a.items) ? a.items.length : null);
        const val = (k) => (k == null ? "–" : String(k));
        rows.innerHTML = [
          ["cal", "Events", val(n(cal)), "plan/calendar"], ["tasks", "Tasks", val(n(snap.tasks_due)), "tasks"],
          ["wallet", "Money", fin && fin.spent_cents != null ? naira(fin.spent_cents) : "₦0", "money"],
          ["hour", "Waiting", val(n(snap.pending_approvals)), "approvals"], ["cloud", "Weather", w && (w.summary || w.text) ? esc(String(w.summary || w.text)).slice(0, 18) : "–", "find"],
        ].map(([i, t, val2, go]) => gRow({ icon: i, title: t, val: val2, go })).join("");
      };
      const load = () => K.api("/v1/briefing/latest").then((b) => { summary = b.summary || ""; v.querySelector("#bt").textContent = b.title || "Today's briefing";
          v.querySelector("#bs").textContent = summary || "Nothing needs you right now."; draw(b.snapshot || {}); })
        .catch((e) => { draw(); if (e.code === "offline") { v.querySelector("#bt").textContent = "Not connected to STEER"; v.querySelector("#bs").textContent = "Open this page from the STEER engine to see your briefing."; } });
      load();
      v.querySelector("#regen").onclick = (ev) => { const b = ev.currentTarget; b.disabled = true; b.querySelector(".tx").textContent = "Making your briefing…";
        K.api("/v1/briefing/generate", { method: "POST", body: { kind: "morning", notify: false } }).then(() => { K.toast("Briefing updated"); load(); })
          .catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message)).finally(() => { b.disabled = false; b.querySelector(".tx").textContent = "Regenerate briefing"; }); };
      v.querySelector("#say").onclick = () => { if (!summary || !("speechSynthesis" in window)) return K.toast(summary ? "Reading aloud isn't available here" : "No briefing to read yet");
        speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(summary)); };
      K.onLeave(() => { if ("speechSynthesis" in window) speechSynthesis.cancel(); });
      v.querySelector("#bmore").onclick = () => K.sheet(`<div class="sh"><h2>Briefing</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <div class="gc glass solid" style="margin-top:14px">${gRow({ icon: "history", title: "Past briefings", sub: "Every briefing STEER made", go: "briefing/history" })}${gRow({ icon: "cal", title: "When it arrives", sub: "Set the time in Routines", go: "me/routines" })}</div>`, "Briefing");
    },
  });

  /* ======================= N07 BRIEFING HISTORY =======================  matches screens-final/N07-Briefing-history.jpg */
  K.screen("briefing/history", {
    id: "N07", tab: "today", nav: false, bg: "plan-skylight-horizon",
    render: () => `${tTop("Briefing history", "", "briefing")}<div class="page" style="padding-top:18px">${K.headline([["Past days.", "k"], ["Still within reach.", "g"]], "l")}<div id="bh"></div></div>`,
    mount: (v) => {
      const box = v.querySelector("#bh");
      K.load(box, "/v1/briefing/history?limit=60", { empty: { icon: "doc", title: "No briefings yet", text: "Each briefing STEER makes is kept here." },
        render: (d) => gCard("", d.map((b, k) => gRow({ icon: "doc", title: K.dayGroup(b.created_at) === "Earlier" ? new Date(b.created_at + (/Z|[+-]\d\d:?\d\d$/.test(b.created_at) ? "" : "Z")).toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" }) : K.dayGroup(b.created_at), sub: b.title || "Briefing summary", attrs: `data-b="${k}"` })).join(""), "", 1) })
        .then((d) => box.querySelectorAll("[data-b]").forEach((r) => (r.onclick = () => { const b = d[+r.dataset.b];
          K.sheet(`<div class="sh"><h2>${esc(b.title || "Briefing")}</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div><p class="sub in" style="white-space:pre-wrap">${esc(b.summary || "")}</p>`, "Briefing"); })));
    },
  });

  /* ======================= S14 ALERTS =======================  matches screens-final/S14-Alerts.jpg */
  const catIcon = (c) => /approv|decision/.test(c || "") ? "check" : /message|chat|email|sent/.test(c || "") ? "send" : /money|finance|bill|sale/.test(c || "") ? "wallet" : /learn|study/.test(c || "") ? "book" : /calendar|remind|event/.test(c || "") ? "cal" : /plan|task|brief/.test(c || "") ? "doc" : "bell";
  const alertRoute = (a) => { const u = a.action_url || ""; return u.startsWith("#/") ? u.slice(2) : u.startsWith("/") && !u.startsWith("/v1") ? u.slice(1) : /approv/.test(a.category || "") ? "approvals" : ""; };
  K.screen("alerts", {
    id: "S14", tab: "today", bg: "notifications",
    tips: [{ at: "#allread", title: "Clear the dots", text: "Marks every alert as read. Nothing is deleted." }],
    render: () => `<div class="al-top"><h1>Alerts</h1><button class="pill glass" id="allread" style="min-height:44px">Mark all read</button><button class="ib glass" data-go="me/notifications" aria-label="Alert settings">${ic("gear")}</button></div>
      <div class="page"><div id="held"></div><div id="alist"></div></div>`,
    mount: (v) => {
      const list = v.querySelector("#alist"), held = v.querySelector("#held");
      const card = (a) => { const hot = /approv/.test(a.category || ""), to = alertRoute(a), t = new Date(a.created_at + (/Z|[+-]\d\d:?\d\d$/.test(a.created_at) ? "" : "Z"));
        const when = K.dayGroup(a.created_at) === "Today" ? t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : `${K.dayGroup(a.created_at) === "Yesterday" ? "Yesterday" : t.toLocaleDateString([], { day: "numeric", month: "short" })}, ${t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
        return `<button class="acard2 glass solid lift ${hot ? "hot" : ""} ${a.is_read ? "" : "unread"}" data-al="${a.id}" data-to="${esc(to)}"><span class="ai">${ic(catIcon(a.category))}</span><span class="bar"></span><span class="tx"><b>${esc(a.title)}</b>${a.body ? `<span>${esc(a.body)}</span>` : ""}<small>${when}</small></span>${to ? I("arrow", "s") : ""}</button>`; };
      const load = () => K.load(list, "/v1/notifications?limit=100", { empty: { icon: "bell", title: "You're all caught up", text: "New alerts from STEER show up here." },
        render: (d) => { const today = d.filter((a) => K.dayGroup(a.created_at) === "Today"), earlier = d.filter((a) => K.dayGroup(a.created_at) !== "Today");
          return (today.length ? `<p class="grp">Today</p>${today.map(card).join("")}` : "") + (earlier.length ? `<p class="grp">Earlier</p>${earlier.map(card).join("")}` : ""); } })
        .then(() => list.querySelectorAll("[data-al]").forEach((b) => (b.onclick = () => { b.classList.remove("unread");
          K.api(`/v1/notifications/${b.dataset.al}/read`, { method: "POST" }).catch(() => {}); if (b.dataset.to) K.go(b.dataset.to); })));
      load();
      K.api("/v1/notifications?status=held&limit=200").then((h) => { if (!h.length) return;
        held.innerHTML = `<div class="held2 glass solid lift">${ic("bellx", "l")}<span class="bar"></span><b>${h.length} held during quiet hours</b><button class="pill black" id="flush">Show now ${I("arrow", "s")}</button></div>`;
        held.querySelector("#flush").onclick = () => K.api("/v1/notifications/flush", { method: "POST" }).then(() => { held.innerHTML = ""; load(); }).catch((e) => K.toast(e.message)); }).catch(() => {});
      v.querySelector("#allread").onclick = () => K.api("/v1/notifications/read-all", { method: "POST" }).then(() => { K.toast("All marked read"); load(); }).catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message));
    },
  });

  /* ======================= S16 STEER AI PAGE =======================  matches screens-final/S16-Chat-with-STEER.jpg */
  const CMDS = [["/code", "Build a game, learning tool or app (HTML, CSS, JS)"], ["/model", "Choose the model for this chat"], ["/skill", "Use one of your skills"], ["/skill-creator", "Teach STEER a new skill"], ["/tools", "See every tool"], ["/voice", "Talk instead"], ["/dictate", "Speak, then edit the words"], ["/new", "New chat"], ["/help", "What STEER can do"]];
  K.screen("steer", {
    id: "S16", tab: "steer", agent: true,
    tips: [{ at: ".pc3", title: "Start with one tap", text: "Pick a starter, or type anything below." }, { at: "#mic", title: "Talk instead", text: "Tap the mic to speak. Type a / for shortcuts like /code." }, { at: "#model", title: "Smart or fast", text: "Choose the model for this chat." }],
    render: () => `<div class="fx"><div class="ai2-head">${K.orb("small", "width:44px;height:44px")}<b>STEER</b><button class="hist" data-go="steer/history">History</button></div>
      <div class="page dark">
        <div style="margin-top:clamp(18px,4vh,40px)">${K.headline([["What shall we", "w"], ["get done today?", "g2"]], "xl")}</div>
        <div class="pc3">${["Plan my day", "Summarise my notes", "Prepare tomorrow"].map((t, i) => `<button style="animation-delay:${300 + i * 90}ms" data-prompt="${t}">${I("spark", "sp")}<span>${t}</span></button>`).join("")}</div>
        <div class="readyorb">${K.orb("", "width:74px;height:74px")}<span id="rdy">Ready when you are.</span></div>
        <div id="cmds"></div>
        <form class="comp2" id="cf2"><button type="button" class="round" id="attach" aria-label="Add">${ic("plus")}</button><span class="bar"></span><label class="sr" for="ask">Message STEER</label>
          <input id="ask" autocomplete="off" placeholder="Ask STEER anything"><button type="button" class="model" id="model">Smart ${I("down", "s")}</button><button class="bigmic" id="mic" aria-label="Talk to STEER">${I("mic")}</button></form>
        <div style="height:12px"></div>
      </div></div>`,
    mount: (v) => {
      const ask = v.querySelector("#ask"), mic = v.querySelector("#mic"), cmds = v.querySelector("#cmds");
      ask.oninput = () => {
        const t = ask.value, has = !!t.trim();
        mic.innerHTML = I(has ? "up" : "mic"); mic.setAttribute("aria-label", has ? "Send" : "Talk to STEER");
        cmds.innerHTML = t.startsWith("/") ? `<div class="cmds">${CMDS.filter(([c]) => c.startsWith(t.split(" ")[0])).map(([c, d]) => `<button type="button" data-cmd="${c}"><b>${c}</b><span>${d}</span></button>`).join("")}</div>` : "";
        cmds.querySelectorAll("[data-cmd]").forEach((b) => (b.onclick = () => { if (b.dataset.cmd === "/dictate") return K.go("steer/dictate"); if (b.dataset.cmd === "/voice") return K.go("steer/voice"); ask.value = b.dataset.cmd + " "; ask.focus(); ask.oninput(); }));
      };
      if (K.prefill) { ask.value = K.prefill; K.prefill = ""; K.later(() => { ask.focus(); ask.oninput(); }, 50); }
      v.querySelector("#cf2").onsubmit = (e) => { e.preventDefault(); if (ask.value.trim()) { K.chatSend = ask.value.trim(); K.go("steer/chat"); } else K.go("steer/voice"); };
      v.querySelectorAll("[data-prompt]").forEach((b) => (b.onclick = () => { K.chatSend = b.dataset.prompt; K.go("steer/chat"); }));
      v.querySelector("#attach").onclick = () => K.sheet(`<div class="sh"><h2>Add to your message</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <div class="gc glass solid" style="margin-top:14px">${gRow({ icon: "camera", title: "Scan a document", sub: "Receipt, bill or any page", go: "scans" })}${gRow({ icon: "cursor", title: "Dictate", sub: "Speak, then edit the words", go: "steer/dictate" })}${gRow({ icon: "grid", title: "All tools", sub: "Run any tool yourself", go: "tools" })}</div>`, "Add");
      v.querySelector("#model").onclick = () => K.sheet(`<div class="sh"><h2>Model for this chat</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <div class="rows glass" style="margin-top:14px">${[["Smart", "Best answers"], ["Fast", "Quicker, shorter answers"]].map(([a, b], i) => `<button class="row" data-close><span class="th">${I(i ? "spark" : "check")}</span><span class="tx"><b>${a}</b><span>${b}</span></span></button>`).join("")}<a class="row" href="#/me/ai"><span class="th">${I("chev")}</span><span class="tx"><b>Choose any model</b><span>In My AI</span></span></a></div>`, "Model");
      K.engine.ready.then(() => { if (!K.engine.on()) v.querySelector("#rdy").textContent = "Not connected to STEER yet."; });
    },
  });

  /* ======================= S17 DICTATE =======================  matches screens-final/S17-Dictate.jpg
     Speech typing in the browser when it has it (Chrome); otherwise records and sends the audio to POST /v1/voice/transcribe. */
  K.screen("steer/dictate", {
    id: "S17", tab: "steer", bg: "horizon-motion-field",
    tips: [{ at: "#dtx", title: "Fix it before it goes", text: "Edit the words here, then tap Done to use them." }],
    render: () => `<div class="fx">${stTop(true, "steer")}<div class="page">
      ${K.headline([["Dictate", "k"], ["your words.", "g"]], "xl")}
      <div class="dwave" id="dw" aria-hidden="true">${[.3, .5, .7, .45, .9, .55, .35, .6, .4].map((h, k) => `<i class="${k === 4 ? "o" : ""}" style="--h:${h}"></i>`).join("")}</div>
      ${gCard("", gRow({ icon: "mic", title: "Listening…", sub: "Your words appear here." }).replace('class="gr', 'id="dst" class="gr'), "", 1)}
      <div class="gc glass solid lift" style="--i:2"><div class="gr"><span class="gi">${ic("cursor")}</span><span class="gt"><b>Transcript</b><label class="sr" for="dtx">Transcript</label>
        <textarea id="dtx" rows="3" placeholder="Start speaking to add text." style="display:block;width:100%;border:0;outline:0;background:none;resize:none;font:400 15px/1.45 var(--body);color:var(--ink);margin-top:2px"></textarea></span></div></div>
      ${gCard("", `<div class="gchips"><button class="gchip" data-go="steer">Cancel</button></div>`, "", 3)}
      <div class="dock">${K.goBtn("Done", "", 'id="ddone"')}</div></div></div>`,
    mount: (v) => {
      const tx = v.querySelector("#dtx"), st = v.querySelector("#dst"), bars = [...v.querySelectorAll("#dw i")];
      const say = (t, s) => { st.querySelector("b").textContent = t; st.querySelector(".gt span").textContent = s; };
      let alive = true, rec = null, stream = null, ctx = null; K.onLeave(() => { alive = false; try { rec && rec.stop(); } catch (e) {} if (stream) stream.getTracks().forEach((x) => x.stop()); if (ctx) ctx.close(); });
      v.querySelector("#ddone").onclick = () => { K.prefill = tx.value.trim(); K.go("steer"); };
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      const meter = (s) => { ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 512; const buf = new Float32Array(an.fftSize); ctx.createMediaStreamSource(s).connect(an);
        const f = () => { if (!alive) return; an.getFloatTimeDomainData(buf); let x = 0; for (const b of buf) x += b * b; const lv = Math.min(1, Math.sqrt(x / buf.length) * 9);
          bars.forEach((b, k) => b.style.setProperty("--h", (0.2 + lv * (0.4 + 0.6 * Math.abs(Math.sin(performance.now() / 160 + k)))).toFixed(2))); requestAnimationFrame(f); }; f(); };
      if (SR) {
        rec = new SR(); rec.continuous = true; rec.interimResults = true; let base = "";
        rec.onresult = (e) => { let fin = "", tmp = ""; for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (tmp += e.results[i][0].transcript)); base += fin; tx.value = (base + tmp).trim(); };
        rec.onerror = (e) => say("Microphone is off", e.error === "not-allowed" ? "Allow the microphone to dictate, or type instead." : "Speech typing stopped. Type instead, or try again.");
        rec.onend = () => { if (alive) say("Paused", "Tap Done to use the text, or keep editing."); };
        try { rec.start(); navigator.mediaDevices && navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => { stream = s; meter(s); }).catch(() => {}); } catch (e) { say("Couldn't start", "Type instead."); }
      } else if (navigator.mediaDevices && window.MediaRecorder) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => { stream = s; meter(s); const chunks = []; rec = new MediaRecorder(s); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
          rec.onstop = () => { if (!chunks.length) return; const form = new FormData(); form.append("file", new Blob(chunks, { type: rec.mimeType || "audio/webm" }), "dictation.webm"); say("Writing it down…", "STEER is turning your words into text.");
            K.api("/v1/voice/transcribe", { method: "POST", body: form }).then((r) => { tx.value = ((tx.value ? tx.value + " " : "") + ((r.transcript && r.transcript.text) || "")).trim(); say("Done", "Edit the text if you need to."); })
              .catch((e) => say(e.code === "offline" ? "Not connected to STEER" : "Couldn't write it down", e.code === "offline" ? "Open this page from the STEER engine to dictate." : e.message)); };
          rec.start(); say("Listening…", "Tap Done when you've finished speaking.");
          v.querySelector("#ddone").onclick = () => { if (rec.state === "recording") { rec.stop(); v.querySelector("#ddone b").textContent = "Use this text"; v.querySelector("#ddone").onclick = () => { K.prefill = tx.value.trim(); K.go("steer"); }; } };
        }).catch(() => say("Microphone is off", "Allow the microphone to dictate, or type instead."));
      } else say("Dictation isn't available here", "Type your words instead.");
    },
  });

  /* ======================= N08 PAST CHATS AND JOBS (orange-to-black) =======================  matches screens-final/N08-Past-chats-and-jobs.jpg */
  const RUN = { running: ["refresh", "Running", "running"], completed: ["ring", "Done", "done"], finished: ["ring", "Done", "done"], needs_input: ["hour", "Waiting", "waiting"], needs_approval: ["hour", "Waiting", "waiting"], answered: ["ring", "Done", "done"], failed: ["alert", "Failed", "failed"], cancelled: ["close", "Stopped", "failed"] };
  const runState = (r) => RUN[r.status] || ["spark", humanize(r.status), "done"];
  function humanize(t) { return (t || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()); }
  K.screen("steer/history", {
    id: "N08", tab: "steer", agent: true, nav: false,
    tips: [{ at: ".dchips", title: "Filter by state", text: "Waiting jobs need you. Tap Resume to carry on." }],
    render: () => `<div class="dk-top"><button class="ib oglass" data-go="steer" aria-label="Back">${I("back")}</button></div>
      <div class="page dark">${K.headline([["Past chats and jobs", "w"]], "l")}
        <label class="srch"><span class="sr">Search chats</span>${ic("search")}<input id="q" placeholder="Search chats" autocomplete="off"></label>
        <div class="dchips" role="group" aria-label="Filter">${[["all", "All"], ["running", "Running"], ["waiting", "Waiting"], ["done", "Done"], ["failed", "Failed"]].map(([k, l], i) => `<button aria-pressed="${!i}" data-f="${k}">${l}</button>`).join("")}</div>
        <div id="jobs"></div><div style="height:24px"></div></div>`,
    mount: (v) => {
      const box = v.querySelector("#jobs"); let rows = [], f = "all";
      const draw = () => { const q = v.querySelector("#q").value.trim().toLowerCase();
        const list = rows.filter((r) => (f === "all" || runState(r)[2] === f) && (!q || (r.goal || "").toLowerCase().includes(q)));
        box.innerHTML = list.length ? list.map((r, k) => { const [i, w, c] = runState(r);
          return `<div class="job lift" style="--i:${Math.min(k, 8)}" role="button" tabindex="0" data-run="${r.id}"><span class="tx"><b>${esc(r.goal || "Chat")}</b><span class="st">${ic(i, "s")} ${w}</span></span>
            <span style="display:flex;flex-direction:column;align-items:flex-end;gap:8px"><span class="when">${K.ago(r.created_at)}</span>${c === "waiting" ? `<button class="res" data-res="${r.id}">Resume</button>` : ""}</span>${I("chev", "s")}</div>`; }).join("")
          : `<div class="state dglass" style="margin-top:16px;color:#fff"><span class="si">${ic("history")}</span><b>${rows.length ? "Nothing matches" : "No chats yet"}</b><p style="color:rgba(255,255,255,.75)">${rows.length ? "Try another filter or word." : "Everything you ask STEER, and the jobs it runs for you, is kept here."}</p></div>`;
        box.querySelectorAll("[data-run]").forEach((b) => (b.onclick = (e) => { if (e.target.closest("[data-res]")) return; K.go(`steer/job/${b.dataset.run}`); }));
        box.querySelectorAll("[data-res]").forEach((b) => (b.onclick = () => K.go(`steer/job/${b.dataset.res}`))); };
      K.api("/v1/agent/runs?limit=200").then((d) => { rows = d.filter((r) => !r.parent_run_id); draw(); })
        .catch((e) => { box.innerHTML = `<div class="dglass state" style="color:#fff;margin-top:16px"><span class="si">${I("shield")}</span><b>${e.code === "offline" ? "Not connected to STEER" : "Couldn't load your chats"}</b><p style="color:rgba(255,255,255,.75)">${e.code === "offline" ? "Open this page from the STEER engine to see your own chats." : esc(e.message)}</p></div>`; });
      box.innerHTML = K.skeleton(3);
      v.querySelector("#q").oninput = draw;
      v.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { f = b.dataset.f; v.querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); }));
    },
  });

  /* ======================= N09 JOB DETAIL =======================  matches screens-final/N09-Job-detail.jpg (light, as approved) */
  K.screen("steer/job/:id", {
    id: "N09", tab: "steer", bg: "approvals",
    tips: [{ at: "[data-s=\"trail\"]", title: "See every step", text: "The tool-call trail shows exactly what STEER did." }],
    render: () => `<div class="fx">${stTop(false, "steer/history")}<div class="page">${K.headline([["Job", "k"], ["details.", "g"]], "xl")}<div id="jb">${K.skeleton(4)}</div>
      <div class="dock">${K.goBtn("Resume in chat", "", 'id="resume" disabled')}</div></div></div>`,
    mount: (v, { id }) => {
      mistTop(v);
      const jb = v.querySelector("#jb");
      const load = () => K.api(`/v1/agent/runs/${id}`).then((r) => {
        const [, w] = runState(r), plan = r.plan || [], act = r.activity || [], waits = act.filter((e) => e.status === "needs_approval").length;
        jb.innerHTML = gCard("", gRow({ icon: "spark", title: r.goal || "Chat", sub: `${r.trigger && r.trigger !== "chat" ? `Started by ${humanize(r.trigger).toLowerCase()}` : "Requested by you"} · ${w} · ${K.ago(r.created_at)}` }), "", 1)
          + gCard("Run details", [gRow({ icon: "todo", title: "To-do list", sub: plan.length ? `${plan.length} ${plan.length === 1 ? "step" : "steps"}` : "No plan for this run", attrs: 'data-s="plan"' }),
            gRow({ icon: "list", title: "Tool-call trail", sub: act.length ? `${act.length} ${act.length === 1 ? "call" : "calls"}` : "No calls recorded", attrs: 'data-s="trail"' }),
            gRow({ icon: "shield", title: "Approvals", sub: waits ? `${waits} waiting for your OK` : "Nothing waiting", go: "approvals" }),
            gRow({ icon: "file", title: "Outputs", sub: r.output ? r.output.slice(0, 80) : r.error ? "Didn't finish" : "No outputs yet", attrs: 'data-s="out"' })].join(""), "", 2)
          + gCard("", `<div class="gchips"><button class="gchip" id="stopj" ${r.status === "running" ? "" : "disabled"}>Stop job</button><button class="gchip" id="chk">Check status</button></div>`, "", 3);
        const sheet = (title, body) => K.sheet(`<div class="sh"><h2>${title}</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>${body}`, title);
        jb.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => {
          if (b.dataset.s === "plan") sheet("To-do list", plan.length ? `<div class="gc glass solid" style="margin-top:14px">${plan.map((p) => gRow({ icon: /done|complete/.test(p.status || "") ? "check" : "todo", title: p.title || p.step || String(p), sub: humanize(p.status || "") })).join("")}</div>` : `<p class="sub in">STEER didn't need a plan for this one.</p>`);
          if (b.dataset.s === "trail") sheet("What STEER did", `<div class="trail-list" style="margin:14px 0 0">${act.map((e) => K.trailLine(e)).join("") || `<p class="sub in">No tool calls on this run.</p>`}</div>`);
          if (b.dataset.s === "out") sheet("Outputs", `<p class="sub in" style="white-space:pre-wrap">${esc(r.output || r.error || "Nothing yet.")}</p>`); }));
        jb.querySelector("#stopj").onclick = () => K.api(`/v1/agent/runs/${id}/cancel`, { method: "POST" }).then(() => { K.toast("Stopped"); load(); }).catch((e) => K.toast(e.message));
        jb.querySelector("#chk").onclick = () => { load(); K.toast("Status updated"); };
        const res = v.querySelector("#resume"); res.disabled = false;
        res.onclick = () => { K.chat.history = [{ role: "user", content: r.goal || "" }, ...(r.output ? [{ role: "assistant", content: r.output }] : [])];
          K.chat.thread = `<div class="bu">${esc(r.goal || "")}</div>${r.output ? `<div class="bs">${K.orb("small", "width:32px;height:32px;margin-top:4px")}<p>${esc(r.output)}</p></div>` : ""}`; K.go("steer/chat"); };
      }).catch((e) => { jb.innerHTML = e.code === "offline" ? offline("jobs") : K.state({ icon: "close", title: "Couldn't open this job", text: e.message }); });
      load();
    },
  });

  /* ======================= CHAT WITH STEER (S16 chat) =======================
     Arrangement: the user's futuristic AI chat (Close chat pill on top, your bubbles right in orange, STEER's left with
     the orb, "STEER is working…", pill composer at the bottom). Live: POST /v1/agent/run/stream, every tool call printed
     as it happens ("Called …", running → done), approvals shown as a card that opens Approvals. */
  K.chat = K.chat || { history: [], thread: "" };
  const readStream = async (goal, onEvent) => {
    await K.engine.ready;
    if (!K.engine.on()) throw { code: "offline", message: "Not connected to STEER" };
    const r = await K.engine.fetch("/v1/agent/run/stream", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal, history: K.chat.history.slice(-20) }) });
    if (!r.ok || !r.body) throw { code: r.status, message: `STEER said ${r.status}` };
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut; while ((cut = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, cut); buf = buf.slice(cut + 2);
        const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (data) { try { onEvent(JSON.parse(data)); } catch (e) { /* keep-alive or partial */ } }
      }
    }
  };
  K.screen("steer/chat", {
    id: "S16-chat", tab: "steer", chat: true, nav: false,
    render: () => `
      <div class="closechat"><button data-go="steer">${I("close", "s")} Close chat</button></div>
      <div class="thread" id="th">${K.chat.thread}</div>
      <form class="chatbar" id="cb"><button type="button" class="ib" id="cbadd" aria-label="Attach" style="color:#fff">${I("clip")}</button><label class="sr" for="rep">Message STEER</label>
        <input id="rep" autocomplete="off" placeholder="Ask STEER anything"><button class="ib" id="cbgo" aria-label="Talk" style="color:#fff">${I("mic")}</button></form>`,
    mount: (v) => {
      const th = v.querySelector("#th"), rep = v.querySelector("#rep"), go = v.querySelector("#cbgo");
      v.querySelector("#cbadd").onclick = () => K.sheet(`<div class="sh"><h2>Add to your message</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <div class="gc glass solid" style="margin-top:14px">${gRow({ icon: "camera", title: "Scan a document", sub: "Receipt, bill or any page", go: "scans" })}${gRow({ icon: "cursor", title: "Dictate", sub: "Speak, then edit the words", go: "steer/dictate" })}${gRow({ icon: "doc", title: "Your documents", sub: "Pick a file to talk about", go: "docs" })}</div>`, "Add");
      const save = () => { K.chat.thread = th.innerHTML; };
      const scroll = () => { const view = document.getElementById("view"); view.scrollTop = view.scrollHeight; };
      rep.oninput = () => { const has = !!rep.value.trim(); go.innerHTML = I(has ? "up" : "mic"); go.setAttribute("aria-label", has ? "Send" : "Talk"); };
      let busy = false;
      const send = async (text) => {
        if (busy || !text.trim()) return; busy = true;
        th.insertAdjacentHTML("beforeend", `<div class="bu">${esc(text)}</div><div class="trail-list"></div><div class="working"><span class="ln"></span>STEER is working…</div>`);
        const list = th.querySelectorAll(".trail-list"), trail = list[list.length - 1], work = th.querySelector(".working:last-of-type");
        scroll();
        try {
          await readStream(text, (ev) => {
            if (ev.type === "tool_call.started" || ev.type === "tool_call.finished") {
              const c = ev.call || {}, key = String(c.i ?? c.tool);
              let row = trail.querySelector(`[data-i="${key}"]`);
              if (!row) { trail.insertAdjacentHTML("beforeend", `<div data-i="${esc(key)}"></div>`); row = trail.lastElementChild; }
              row.innerHTML = K.trailLine(c);
              scroll();
            } else if (ev.type === "result") {
              const res = ev.result || {}; work.remove();
              const out = (res.output || "").trim();
              K.chat.history.push({ role: "user", content: text }, { role: "assistant", content: out });
              th.insertAdjacentHTML("beforeend", `<div class="bs">${K.orb("small", "width:32px;height:32px;margin-top:4px")}<p>${esc(out || "Done.")}</p></div>`);
              if ((res.approvals || []).length) th.insertAdjacentHTML("beforeend", `<div class="acard"><span class="label">Waiting for your OK</span>
                <p style="margin-top:6px">${res.approvals.length === 1 ? "One action is" : `${res.approvals.length} actions are`} waiting. Nothing leaves STEER until you approve.</p>
                <div style="margin-top:14px">${K.goBtn("Review", "See exactly what will be sent", 'data-go="approvals"', "light")}</div></div>`);
              K.refreshNeeds(); scroll();
            } else if (ev.type === "error") { throw { message: ev.error }; }
          });
        } catch (e) {
          if (work && work.isConnected) work.remove();
          th.insertAdjacentHTML("beforeend", `<div class="bs">${K.orb("small", "width:32px;height:32px;margin-top:4px")}<p>${esc(e.code === "offline" ? "I'm not connected here. Open this page from the STEER engine to talk to me." : (e.message || "Something went wrong. Try again."))}</p></div>`);
        }
        busy = false; save(); scroll();
      };
      v.querySelector("#cb").onsubmit = (e) => { e.preventDefault(); const t = rep.value; if (!t.trim()) return K.go("steer/voice"); rep.value = ""; rep.oninput(); send(t); };
      if (K.chatSend) { const t = K.chatSend; K.chatSend = ""; send(t); }
      else if (!th.innerHTML.trim()) th.innerHTML = `<div class="bs">${K.orb("small", "width:32px;height:32px;margin-top:4px")}<p>What would you like to get done?</p></div>`;
      scroll();
    },
  });

  /* ======================= VOICE ======================= */
  const SAID = [];  // no invented words: only what STEER really heard is shown
  const VOICE_HISTORY = [];  // the spoken conversation, so follow-ups like "yes, send it" make sense
  K.screen("steer/voice", {
    id: "S99", tab: "steer", chat: true, nav: false,
    render: () => `<div class="voice">
      <div class="closechat"><button data-go="steer">${I("close", "s")} Close voice</button></div>
      <div class="vwrap">${K.orb("vorb listening")}</div>
      <div class="vstate" id="vs" aria-live="polite">${K.wheel().replace("<svg", '<svg width="18" height="18" stroke="currentColor" fill="none"')} STEER is listening…</div>
      <p class="vtext" id="vt" aria-live="polite"></p>
      <p class="vnote" id="vnote" hidden>Microphone not available here, so this is a sample.</p>
      <div class="vout" id="vout" aria-live="polite"></div>
      <div class="vctl"><div><button class="round" data-go="steer" aria-label="Type instead">${I("keyboard")}</button>Type</div>
        <div><button class="bigmic" id="stop" aria-label="End voice">${I("mic", "l")}</button>End</div>
        <div><button class="round" id="vsend" aria-label="Send now">${I("send")}</button>Send</div></div></div>`,
    mount: (v) => {
      /* Talk to STEER. The orb moves with the user's real voice (mic level -> size, glow, swirl, ripples).
         Connected to the engine: record -> stop after a pause -> POST /v1/agent/voice -> show what it heard, the
         "Called ..." trail and the reply -> read the reply aloud -> listen again. Not connected: a sample plays. */
      const vt = v.querySelector("#vt"), vo = v.querySelector(".vorb"), sw = vo.querySelector(".swirl"), vs = v.querySelector("#vs"), mic = v.querySelector("#stop");
      const out = v.querySelector("#vout"), note = v.querySelector("#vnote"), phone = document.getElementById("phone"), still = K.reduced();
      const LISTEN = vs.innerHTML;
      let lvl = 0, ang = 0, words = 0, lastWord = 0, lastRipple = 0, spoke = false, quietAt = 0, speechAt = 0, alive = true;
      let phase = "listening", micLive = false, stream = null, ctx = null, an = null, buf = null, floor = 0.008, rec = null, chunks = [], player = null;
      phone.classList.add("voice-on");
      K.onLeave(() => {
        alive = false; phone.classList.remove("voice-on");
        try { if (rec && rec.state !== "inactive") rec.stop(); } catch (e) { /* already stopped */ }
        if (stream) stream.getTracks().forEach((x) => x.stop());
        if (ctx) ctx.close();
        if ("speechSynthesis" in window) speechSynthesis.cancel();
        if (player) player.pause();
      });

      let shown = "";
      const status = (txt, listening) => {  // only touch the page when the status actually changes
        vo.classList.toggle("listening", !!listening);
        const key = txt === null ? "\u0000listen" : txt; if (key === shown) return; shown = key;
        if (txt === null) vs.innerHTML = LISTEN; else vs.textContent = txt;
      };
      const addWord = () => { if (words >= SAID.length) return; vt.insertAdjacentHTML("beforeend", (words ? " " : "") + `<span class="new">${SAID[words++]}</span>`); const sp = vt.querySelectorAll("span"); sp.forEach((x, k) => x.classList.toggle("new", k >= sp.length - 3)); };
      const ripple = () => { const r = document.createElement("span"); r.className = "vripple"; vo.parentNode.appendChild(r); r.addEventListener("animationend", () => r.remove()); };
      const connected = () => micLive && K.engine.on();

      /* ---- the conversation with the engine ---- */
      const startRecording = () => {
        if (!connected()) return;
        chunks = [];
        const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
        try {
          rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
          rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
          rec.start(250);
        } catch (e) {  // the orb still follows the voice; only sending is unavailable
          rec = null; note.hidden = false; note.textContent = "This browser can't record audio for STEER. Try Chrome, or tap Type.";
        }
      };
      let listenAt = 0;
      const listen = () => { phase = "listening"; spoke = false; lvl = 0; listenAt = performance.now(); status(null, true); startRecording(); };
      const speak = (text, audio) => new Promise((done) => {
        phase = "speaking"; status("STEER is speaking…");
        let guard = 0;
        const finish = () => { clearTimeout(guard); done(); };
        guard = setTimeout(finish, Math.min(30000, 1500 + text.split(" ").length * 420));  // never get stuck if the browser has no voice
        if (audio && audio.base64) { player = new Audio(`data:${audio.media_type};base64,${audio.base64}`); player.onended = finish; player.play().catch(finish); return; }
        if (!("speechSynthesis" in window)) return;
        const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.onend = finish; u.onerror = finish;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      });
      const send = async () => {
        phase = "sending"; status("Working on it…");
        const recorded = await new Promise((r) => {
          if (!rec || rec.state === "inactive") return r(null);
          rec.onstop = () => r(new Blob(chunks, { type: rec.mimeType || "audio/webm" })); rec.stop();
        });
        if (!alive) return;
        if (!recorded || recorded.size < 2000) { listen(); return; }
        const form = new FormData();
        form.append("file", recorded, (recorded.type || "").includes("mp4") ? "voice.m4a" : "voice.webm");
        form.append("history", JSON.stringify(VOICE_HISTORY.slice(-20)));
        form.append("speak", "false");
        let res;
        try {
          const r = await K.engine.fetch("/v1/agent/voice", { method: "POST", body: form });
          res = await r.json(); if (!r.ok) throw res;
        } catch (err) {
          if (!alive) return;
          const d = (err && err.detail) || {};
          note.hidden = false; note.textContent = d.message || (typeof d === "string" && d) || "STEER couldn't be reached. Is the engine running?";
          listen(); return;
        }
        if (!alive) return;
        note.hidden = true;
        v.querySelector(".voice").classList.add("talked");  // make room for the answer
        vt.innerHTML = `<span>${esc(res.heard)}</span>`;
        VOICE_HISTORY.push({ role: "user", content: res.heard }, { role: "assistant", content: res.full_reply || res.reply });
        out.innerHTML = `<div class="trail-list">${(res.activity || []).map((e) => K.trailLine(e)).join("")}</div>
          <p class="vreply">${esc(res.reply)}</p>
          ${(res.approvals || []).length ? `<button class="pill vappr" data-go="approvals">${I("shield", "s")} Waiting for your OK · Review</button>` : ""}`;
        await speak(res.reply, res.audio);
        if (alive) listen();
      };

      /* ---- level meter: drives the orb ---- */
      const readLevel = (t) => {
        if (phase === "speaking") return .3 + .5 * Math.abs(Math.sin(t / 140) * Math.sin(t / 330));  // STEER's own voice
        if (phase === "sending") return .1 + .08 * Math.sin(t / 260);                                   // thinking pulse
        if (micLive) {
          an.getFloatTimeDomainData(buf); let s = 0; for (let k = 0; k < buf.length; k++) s += buf[k] * buf[k];
          const rms = Math.sqrt(s / buf.length);
          floor = rms < floor ? floor * .9 + rms * .1 : floor * .999 + rms * .001;                      // follows the room's background noise
          return Math.min(1, Math.max(0, (rms - floor * 1.6) / 0.09));
        }
        return words < SAID.length ? .35 + .65 * Math.abs(Math.sin(t / 170) * Math.sin(t / 410)) : 0;  // sample voice
      };
      const frame = (t) => {
        if (!alive) return;
        const target = readLevel(t);
        lvl += (target - lvl) * (target > lvl ? .45 : .09);  // quick attack, slow release, like a voice meter
        if (phase === "listening" && t - listenAt > 500) {  // short grace so STEER's own voice tail isn't taken as you
          if (lvl > .14) {
            if (!spoke) { speechAt = t; if (connected()) { vt.textContent = ""; out.innerHTML = ""; v.querySelector(".voice").classList.remove("talked"); } }
            spoke = true; quietAt = t; status(null, true);
            if (!connected() && t - lastWord > 300) { lastWord = t; addWord(); }
          } else if (spoke && t - quietAt > 1400) {
            if (connected()) { if (quietAt - speechAt > 250) send(); else spoke = false; }  // ignore clicks and coughs
            else { phase = "heard"; vt.querySelectorAll("span").forEach((x) => x.classList.remove("new")); status("Not connected to STEER, so nothing was sent"); }
          }
        }
        vo.style.setProperty("--lv", lvl.toFixed(3)); mic.style.setProperty("--lv", lvl.toFixed(3));
        if (!still) {
          ang += .15 + lvl * 3.2;
          sw.style.transform = `rotate(${ang}deg) scale(${1 + lvl * .06})`;
          vo.style.transform = `scale(${1 + lvl * .13})`;
          if (lvl > .45 && t - lastRipple > 380) { lastRipple = t; ripple(); }
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);

      const startMic = async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          if (!alive) { stream.getTracks().forEach((x) => x.stop()); return; }
          ctx = new (window.AudioContext || window.webkitAudioContext)(); await ctx.resume();
          an = ctx.createAnalyser(); an.fftSize = 1024; buf = new Float32Array(an.fftSize);
          ctx.createMediaStreamSource(stream).connect(an); micLive = true; note.hidden = true;
          await K.engine.ready;
          if (!alive) return;
          if (K.engine.on()) { words = SAID.length; vt.textContent = ""; listen(); }
          else { note.hidden = false; note.textContent = "Not connected to STEER, so the words are a sample. Open this page from the engine to talk for real."; }
        } catch (e) {
          note.hidden = false;
          note.innerHTML = `Microphone is off, so this is a sample. <button id="allow">Allow microphone</button>`;
          note.querySelector("#allow").onclick = () => { words = 0; vt.textContent = ""; spoke = false; phase = "listening"; status(null, true); startMic(); };
        }
      };
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) startMic(); else note.hidden = false;
      mic.onclick = () => K.go("steer");
      v.querySelector("#vsend").onclick = () => {
        if (connected() && phase === "listening" && spoke) send();
        else if (!connected()) K.go("steer/chat");
      };
    },
  });

  /* =========== Activity, Alerts, Scans, Code studio, Code project — real data, STEER theme, premium set =========== */
  const css2 = document.createElement("style");
  css2.textContent = `
  .tl{position:relative;margin-top:14px;padding-left:24px}
  .tl::before{content:"";position:absolute;left:7px;top:10px;bottom:10px;width:2px;border-radius:2px;background:linear-gradient(var(--orange),rgba(255,91,18,.06))}
  .tl h3{font:650 12px var(--body);letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.66);margin:18px 0 8px}
  .ev{position:relative;display:flex;gap:12px;align-items:flex-start;border-radius:20px;padding:14px 16px;margin-bottom:8px;color:#fff;width:100%;text-align:left;
    background:rgba(16,16,16,.6);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
  .ev::before{content:"";position:absolute;left:-22px;top:20px;width:10px;height:10px;border-radius:50%;background:#0b0b0b;border:2px solid rgba(255,255,255,.7)}
  .ev.wait::before{border-color:var(--orange);box-shadow:0 0 10px rgba(255,91,18,.8)}
  .ev .tx{flex:1;min-width:0}.ev b{display:block;font:600 15.5px/1.4 var(--body)}.ev small{display:block;font-size:13px;color:rgba(255,255,255,.62);margin-top:3px}
  .ev .st{display:inline-flex;align-items:center;gap:6px;font:600 13px var(--body);margin-top:7px;color:#fff}
  .ev.wait .st{color:#FFB070}
  .dark .stat3{background:rgba(16,16,16,.55);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(14px);color:#fff}
  .dark .stat3 small,.dark .stat3 em{color:rgba(255,255,255,.66)}.dark .stat3>div+div{border-color:rgba(255,255,255,.12)}
  .held{display:flex;align-items:center;gap:12px;border-radius:22px;padding:14px 14px 14px 16px;margin-top:16px}
  .held .tx{flex:1}.held b{font:650 16px var(--head)}.held span.s{display:block;font-size:13.5px;color:var(--ink-3)}
  .al{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;min-height:72px;width:100%;text-align:left}
  .al+.al{border-top:1px solid rgba(0,0,0,.07)}
  .al .th{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.92);flex:none;box-shadow:0 4px 10px rgba(0,0,0,.06)}
  .al .tx{flex:1;min-width:0}.al b{display:block;font:600 15.5px/1.35 var(--body)}.al small{display:block;font-size:13px;color:var(--ink-3);margin-top:3px}
  .al.unread .th{box-shadow:inset 0 0 0 2px var(--orange)}
  .al.unread b::after{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--orange);margin-left:8px;vertical-align:middle}
  .seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:999px;margin-top:18px}
  .seg button{min-height:44px;border-radius:999px;font:600 15px var(--body)}.seg button[aria-selected="true"]{background:var(--ink);color:#fff}
  .scan{display:flex;gap:14px;align-items:center;padding:12px 14px;width:100%;text-align:left}
  .scan+.scan{border-top:1px solid rgba(0,0,0,.07)}
  .scan .pg{width:50px;height:62px;border-radius:10px;flex:none;background:#fff;box-shadow:0 4px 12px rgba(0,0,0,.12);display:grid;place-items:center;color:var(--ink-3)}
  .scan .tx{flex:1;min-width:0}.scan b{display:block;font:600 15.5px var(--body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.scan small{display:block;font-size:13px;color:var(--ink-3);margin-top:3px}
  .scan .amt{font:650 15px var(--head)}
  .vn{padding:6px 16px 14px}.vn+.vn{border-top:1px solid rgba(0,0,0,.07)}
  .vn button.h{display:flex;gap:12px;align-items:center;width:100%;text-align:left;min-height:56px}
  .vn .wave{display:flex;gap:2px;align-items:center;height:28px;flex:none}.vn .wave i{width:3px;border-radius:2px;background:var(--ink)}
  .vn p{font:400 15px/1.5 var(--body);margin-top:6px}.vn .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
  .build{border-radius:28px;padding:18px;margin-top:20px}
  .build label{font:650 12px var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)}
  .build textarea{display:block;width:100%;min-height:72px;margin-top:8px;border:0;outline:0;resize:none;background:none;font:400 17px/1.4 var(--body);color:var(--ink)}
  .build textarea::placeholder{color:var(--ink-3)}
  .ideas{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 14px}
  .ideas button{min-height:40px;padding:0 14px;border-radius:999px;font:500 14px var(--body);background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.1)}
  .ptile{position:relative;display:block;border-radius:24px;overflow:hidden;min-height:168px;color:#fff;text-align:left;
    background:radial-gradient(circle at 25% 20%,rgba(255,91,18,.5),rgba(255,91,18,0) 55%),linear-gradient(160deg,#1c1c1c,#060606);box-shadow:0 12px 28px rgba(0,0,0,.2)}
  .ptile .code{position:absolute;top:18px;left:16px;font:700 30px ui-monospace,Consolas,monospace;color:rgba(255,255,255,.88)}
  .ptile .tag{position:absolute;top:14px;right:52px;font:650 11px var(--body);letter-spacing:.06em;text-transform:uppercase;padding:5px 9px;border-radius:999px;background:rgba(255,255,255,.14)}
  .ptile .more{position:absolute;top:6px;right:6px;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff}
  .ptile .tt{position:absolute;left:16px;right:64px;bottom:14px}.ptile b{display:block;font:650 16px/1.25 var(--head)}.ptile small{display:block;font-size:12.5px;color:rgba(255,255,255,.66);margin-top:3px}
  .ptile .rbtn{position:absolute;right:12px;bottom:12px}
  .playwrap{margin-top:12px;border-radius:26px;overflow:hidden;background:#000;border:1px solid rgba(255,255,255,.14);box-shadow:0 18px 40px rgba(0,0,0,.4)}
  .playwrap iframe{display:block;width:100%;height:clamp(240px,38vh,360px);border:0;background:#0d0d0d}
  .playbar{display:flex;align-items:center;gap:8px;padding:8px 10px 8px 14px;color:rgba(255,255,255,.78);font:500 13px var(--body);background:rgba(255,255,255,.05)}
  .playbar .sp{flex:1}.playbar button{min-height:40px;padding:0 14px;border-radius:999px;color:#fff;border:1px solid rgba(255,255,255,.22)}
  .files{display:flex;gap:6px;margin-top:14px;overflow-x:auto}
  .files button{flex:none;min-height:40px;padding:0 14px;border-radius:12px;font:500 14px ui-monospace,Consolas,monospace;color:#fff;border:1px solid rgba(255,255,255,.18)}
  .files button[aria-selected="true"]{background:#fff;color:#111}
  .editor{display:grid;grid-template-columns:auto 1fr;margin-top:8px;border-radius:18px;overflow:hidden;background:#0a0a0a;border:1px solid rgba(255,255,255,.12)}
  .editor pre{margin:0;padding:12px 8px;text-align:right;color:rgba(255,255,255,.32);font:13px/1.55 ui-monospace,Consolas,monospace;user-select:none;background:rgba(255,255,255,.04);overflow:hidden}
  .editor textarea{min-height:240px;padding:12px;border:0;outline:0;resize:vertical;background:none;color:#f2f2f2;font:13px/1.55 ui-monospace,Consolas,monospace;white-space:pre;overflow:auto;tab-size:2}
  .check{margin-top:10px;font:500 14px var(--body);color:#FFB070}.check.ok{color:#fff}
  .askbar{display:flex;gap:8px;align-items:center;margin-top:12px;min-height:58px;border-radius:999px;padding:0 6px 0 18px;color:#fff;background:rgba(20,10,8,.72);border:1px solid rgba(255,255,255,.16)}
  .askbar input{flex:1;min-width:0;border:0;outline:0;background:none;color:#fff;font:400 16px var(--body);min-height:48px}
  .askbar input::placeholder{color:rgba(255,255,255,.55)}
  .askbar button{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 35% 30%,#FFB070,#FF5B12 58%,#C2410C)}
  .ver{display:flex;align-items:center;gap:10px;margin-top:12px;color:rgba(255,255,255,.75);font:500 14px var(--body)}
  .ver .sp{flex:1}.ver button{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.28);color:#fff;display:inline-flex;gap:6px;align-items:center}
  .ver button[disabled]{opacity:.4}
  `;
  document.head.appendChild(css2);
  const darkTop = (title, back, right = "") => `<div class="top" style="color:#fff"><button class="ib dglass" data-go="${back}" aria-label="Back">${I("back")}</button><div class="ttl" style="color:#fff">${title}</div>${right || '<span style="width:48px"></span>'}</div>`;
  const notConnected = (what) => K.state({ icon: "shield", title: "Not connected to STEER", text: `Open this page from the STEER engine to see your ${what}. Nothing here is made up.` });
  const download = (text, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/html" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

  /* ---------- part 2 of the 19 Nov rebuild ---------- */
  const css4 = document.createElement("style");
  css4.textContent = `
  .bcard .gi{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;flex:none}
  /* Decisions */
  .dtabs{display:flex;gap:26px;margin-top:20px;border-bottom:1px solid rgba(0,0,0,.08)}
  .dtabs button{min-height:48px;font:600 17px var(--body);color:var(--ink-3);position:relative}
  .dtabs button[aria-selected="true"]{color:var(--ink)}
  .dtabs button[aria-selected="true"]::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:3px;border-radius:2px;background:var(--orange)}
  .dc{border-radius:24px;padding:18px 16px;margin-top:14px}
  .dc .hd{display:flex;align-items:center;gap:14px}.dc .hd .tx{flex:1;min-width:0}
  .dc .hd b{display:block;font:650 20px/1.2 var(--head);letter-spacing:-.01em}.dc .hd span{font-size:15px;color:var(--ink-3)}
  .dc .ico{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:rgba(255,255,255,.88);flex:none;box-shadow:-12px 0 18px -10px rgba(255,91,18,.9)}
  .dc .q{font:400 17px/1.45 var(--body);margin-top:12px}
  .dc .quote{font:400 17px/1.5 var(--body);margin-top:14px;padding-top:14px;border-top:1px solid rgba(0,0,0,.08)}
  .dc .tag{display:inline-flex;align-items:center;gap:8px;min-height:34px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.75);font:500 14px var(--body);margin-top:10px}
  .dc .warn{display:flex;align-items:center;gap:8px;margin-top:14px;font:500 14.5px var(--body);color:var(--ink-3)}
  .dc .opts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
  .dc .opt{min-height:52px;border-radius:16px;display:flex;align-items:center;gap:12px;padding:0 14px;background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.1);font:600 16px var(--body);text-align:left}
  .dc .acts{display:flex;gap:8px;margin-top:16px;align-items:center}
  .dc .acts .gchip{min-height:52px;padding:0 22px;font-size:16px}
  .dc .acts .go{flex:1;min-height:52px;padding:4px 4px 4px 18px}.dc .acts .go .gk{width:42px;height:42px}
  .happen{border-radius:22px;padding:18px;margin-top:16px;color:#fff;background:radial-gradient(120% 140% at 105% 40%,#FF7A2A 0%,#D9480A 28%,rgba(24,12,8,.97) 66%),#141414}
  .happen b{display:block;font:650 20px var(--head)}.happen p{font-size:15px;line-height:1.5;color:rgba(255,255,255,.85);margin-top:6px}
  .fld{margin-top:14px}.fld>span{display:block;font:650 15px var(--body);margin-bottom:6px}
  .fin{display:flex;align-items:center;gap:12px;min-height:50px;border-radius:14px;padding:0 14px;background:rgba(255,255,255,.82);border:1px solid rgba(0,0,0,.08)}
  .fin input,.fin textarea{flex:1;min-width:0;border:0;outline:0;background:none;font:400 16px var(--body);color:var(--ink);min-height:46px}
  .fin textarea{padding:12px 0;resize:none;min-height:110px;line-height:1.45}
  .fin.ta{align-items:flex-start}
  .txtlink{display:block;margin:12px auto 0;min-height:44px;font:600 16px var(--body);text-align:center}
  /* Autonomy */
  .preset{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:999px;margin-top:18px}
  .preset button{min-height:46px;border-radius:999px;font:600 16px var(--body)}
  .preset button[aria-pressed="true"]{color:#fff;background:linear-gradient(180deg,#FF8A3D,#F2600F);box-shadow:0 6px 16px rgba(255,91,18,.35)}
  .arow{border-radius:20px;padding:12px;margin-top:10px}
  .arow .top2{display:flex;gap:12px;align-items:flex-start}
  .arow .top2 b{display:block;font:650 16px var(--body)}.arow .top2 span{display:block;font-size:13px;line-height:1.35;color:var(--ink-3)}
  .lv{display:grid;grid-template-columns:repeat(5,1fr);gap:2px;padding:3px;border-radius:999px;margin-top:10px;background:rgba(255,255,255,.7);border:1px solid rgba(0,0,0,.06)}
  .lv button{min-height:40px;border-radius:999px;font:600 12.5px var(--body);color:var(--ink-2)}
  .lv button[aria-pressed="true"]{background:var(--ink);color:#fff}
  .savebar{display:flex;align-items:center;gap:16px}.savebar .go{flex:1}
  /* Composer */
  .chan{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:999px;margin-top:12px;background:rgba(255,255,255,.6);border:1px solid rgba(0,0,0,.06)}
  .chan button{min-height:46px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:10px;font:600 16px var(--body)}
  .chan button[aria-pressed="true"]{background:var(--ink);color:#fff}
  .savedpill{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;border-radius:999px;font:600 14px var(--body)}
  .aitag{font:700 11px var(--body);padding:3px 8px;border-radius:999px;background:rgba(255,91,18,.16);color:var(--orange-ink)}
  /* Questions */
  .qc{border-radius:24px;padding:18px;margin-top:22px}
  .qc .lbl{font:650 15px var(--body)}.qc h2{font:650 24px/1.2 var(--head);letter-spacing:-.02em;margin-top:8px}.qc p{font-size:15px;color:var(--ink-3);margin-top:6px}
  .qc .opts3{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px;margin-top:16px}
  .qc .opts3 button{min-height:52px;border-radius:16px;background:rgba(255,255,255,.78);border:1px solid rgba(0,0,0,.1);font:600 16px var(--body);padding:0 10px}
  .qc .opts3 button[aria-pressed="true"]{background:var(--ink);color:#fff}
  /* Drafts */
  .dr{display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:14px 4px;min-height:84px}
  .dr+.dr{border-top:1px solid rgba(0,0,0,.07)}
  .dr .av{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:rgba(255,255,255,.88);flex:none}
  .dr .tx{flex:1;min-width:0}.dr b{display:block;font:650 17px var(--body)}.dr span.s{display:block;font-size:14.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .dr .ch{display:inline-block;margin-top:6px;min-height:26px;line-height:26px;padding:0 10px;border-radius:999px;background:rgba(255,255,255,.85);font:600 13px var(--body)}
  .dr .when{font-size:14.5px;color:var(--ink-3)}
  /* Captures */
  .bigscan{display:flex;align-items:center;gap:14px;width:100%;min-height:76px;border-radius:999px;padding:0 10px 0 26px;margin-top:16px;color:#fff;background:#0A0A0A;box-shadow:0 14px 30px rgba(0,0,0,.25);font:650 22px var(--head)}
  .bigscan .tx{flex:1;text-align:left;display:flex;align-items:center;gap:12px}
  .bigscan .cam{width:60px;height:60px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#FFB070,#FF5B12 58%,#C2410C);box-shadow:0 0 18px rgba(255,91,18,.6)}
  .cap{display:flex;align-items:center;gap:16px;width:100%;text-align:left;padding:12px 4px}
  .cap+.cap{border-top:1px solid rgba(0,0,0,.07)}
  .cap .thumb{width:96px;height:80px;border-radius:14px;flex:none;display:grid;place-items:center;background:linear-gradient(135deg,#3a3a3a,#111);color:#fff;overflow:hidden}
  .cap .thumb.v{background:rgba(255,255,255,.85);color:var(--ink)}
  .cap .tx{flex:1;min-width:0}.cap b{display:block;font:650 18px var(--head);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cap span{display:block;font-size:15px;color:var(--ink-3);margin-top:2px}
  .askrow{display:flex;align-items:center;gap:14px;width:100%;min-height:68px;border-radius:999px;padding:0 18px 0 10px;margin-top:14px;font:650 19px var(--head)}
  .askrow .tx{flex:1;text-align:left}
  /* Code project (dark editor) */
  .cp-head{display:flex;align-items:center;gap:12px;min-height:54px;padding:6px var(--gut) 0;color:#fff;border-bottom:1px solid rgba(255,255,255,.08)}
  .cp-head b{font:800 22px var(--head);color:var(--orange);letter-spacing:.02em}.cp-head span{font:500 15px var(--body);color:rgba(255,255,255,.7);padding-left:12px;border-left:1px solid rgba(255,255,255,.2)}
  .cp-title{display:flex;align-items:flex-start;gap:8px;margin-top:16px;color:#fff}
  .cp-title .tx{flex:1;min-width:0}.cp-title b{font:650 19px var(--head)}.cp-title small{display:block;font-size:12.5px;color:rgba(255,255,255,.6);margin-top:4px}
  .cp-title .stt{display:inline-flex;align-items:center;gap:5px;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(255,91,18,.16);color:#FFB070;font:600 11px var(--body);vertical-align:middle}
  .cpb{min-height:40px;padding:0 12px;border-radius:12px;display:inline-flex;align-items:center;gap:6px;color:#fff;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);font:600 13.5px var(--body)}
  .cpb.or{background:linear-gradient(180deg,#FF8A3D,#F2600F);border-color:transparent}
  .cpseg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;margin-top:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}
  .cpseg button{min-height:42px;border-radius:10px;color:rgba(255,255,255,.75);font:600 14px var(--body)}
  .cpseg button[aria-selected="true"]{color:#fff;background:rgba(255,91,18,.28);box-shadow:inset 0 0 0 1.5px var(--orange)}
  .cpgrid{display:grid;grid-template-columns:minmax(110px,34%) 1fr;gap:8px;margin-top:10px}
  .tree{border-radius:14px;padding:10px 8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);color:#fff;font:500 13px var(--body)}
  .tree p{font:650 13px var(--body);margin:0 4px 8px}
  .tree button{display:flex;align-items:center;gap:6px;width:100%;min-height:36px;padding:0 6px;border-radius:8px;color:rgba(255,255,255,.85);font:500 12.5px ui-monospace,Consolas,monospace;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tree button[aria-selected="true"]{background:rgba(255,91,18,.22);color:#fff}
  .cpgrid .editor{margin-top:0}
  .phone.code-on .chatbg{background:linear-gradient(180deg,#141414,#0b0b0b);box-shadow:inset 0 1px 0 rgba(255,91,18,.25)}
  .phone.code-on .playwrap iframe{background:#fff}
  .console{border-radius:14px;padding:12px 14px;margin-top:10px;color:#fff;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1)}
  .console p{font:650 13px var(--body)}.console .check{margin-top:8px}
  `;
  document.head.appendChild(css4);
  const humanTool = (t) => (t || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  const toolIcon = (t) => /mail|email|message|send/.test(t) ? "mail" : /calendar|event|invite/.test(t) ? "cal" : /pay|money|finance|expense/.test(t) ? "wallet" : /delete|remove/.test(t) ? "trash" : "shield";
  const scalarArgs = (args) => Object.entries(args || {}).filter(([, x]) => x !== null && x !== "" && typeof x !== "object");

  /* ======================= S19 DECISIONS + S20 EDIT BEFORE APPROVING =======================
     matches screens-final/S19-Decisions.jpg and S20-Edit-before-approving.jpg. Real: GET /v1/questions, GET /v1/approvals,
     POST approve (with the user's edited arguments) / reject, POST /v1/questions/{id}/answer. */
  const editSheet = (a, done) => {
    const args = a.arguments || {}, textKeys = Object.keys(args).filter((k) => typeof args[k] === "string");
    const LABEL = { recipient: "To", to: "To", subject: "Subject", body: "Message", text: "Message", message: "Message", date: "Date", when: "Date", start: "Date" };
    const s = K.sheet(`<div class="sh"><h2>Edit before approving</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
      ${textKeys.length ? textKeys.map((k) => { const long = /body|text|message|note|description/.test(k) || String(args[k]).length > 60;
        return `<label class="fld"><span>${esc(LABEL[k] || humanTool(k))}</span><span class="fin ${long ? "ta" : ""}">${long ? `<textarea data-k="${esc(k)}" rows="4">${esc(args[k])}</textarea>` : `<input data-k="${esc(k)}" value="${esc(args[k])}">`}</span></label>`; }).join("")
        : `<p class="sub in">There's nothing to edit on this one. You can still approve or reject it.</p>`}
      <div class="happen"><b>What will happen</b><p>${esc(a.summary || humanTool(a.tool_name))}<br>Can it be undone? <b style="display:inline;font:inherit;font-weight:700">${/send|pay|publish|delete|order/.test(a.tool_name || "") ? "No" : "Check before approving"}</b></p></div>
      <div style="margin-top:16px">${K.goBtn("Save and approve", "", 'id="sap"')}</div><button class="txtlink" data-close>Cancel</button>`, "Edit before approving");
    s.querySelector("#sap").onclick = () => { const edits = {}; s.querySelectorAll("[data-k]").forEach((x) => { if (x.value !== args[x.dataset.k]) edits[x.dataset.k] = x.value; });
      K.api(`/v1/approvals/${a.id}/approve`, { method: "POST", body: Object.keys(edits).length ? { arguments: edits } : {} })
        .then((r) => { K.closeSheet(); K.toast(r.status === "executed" ? "Approved and done" : `Status: ${humanTool(r.status)}`); done(); })
        .catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message)); };
  };
  K.screen("approvals", {
    id: "S19", tab: "steer", bg: "approvals",
    tips: [{ at: ".dtabs", title: "Nothing leaves without you", text: "Waiting items stay here until you approve, edit or reject them." }],
    render: () => `<div class="top"><button class="ib glass" data-back aria-label="Back">${I("back")}</button><div class="ttl">Decisions</div><button class="ib glass" data-menu aria-label="Menu">${I("menu")}</button></div>
      <div class="page" style="padding-top:14px">${K.headline([["Your call.", "k"]], "xl")}<p class="sub">Nothing leaves without your OK.</p>
        <div class="dtabs" role="tablist"><button role="tab" aria-selected="true" data-st="pending">Waiting</button><button role="tab" aria-selected="false" data-st="recent">Recent</button></div>
        <div id="qs"></div><div id="aps"></div></div>`,
    mount: (v) => {
      mistTop(v);
      const box = v.querySelector("#aps"), qs = v.querySelector("#qs");
      const qcard = (q) => `<div class="dc glass solid lift"><div class="hd"><span class="tx"><b>STEER needs an answer</b></span>${I("up", "s")}</div><p class="q">${esc(q.question)}</p>
        ${(q.options || []).length ? `<div class="opts">${q.options.slice(0, 4).map((o) => `<button class="opt" data-qa="${q.id}" data-v="${esc(o)}">${ic(/today|tomorrow|date|day/i.test(o) ? "cal" : "check")}${esc(o)}</button>`).join("")}</div>` : `<div class="acts">${K.goBtn("Answer", "", `data-go="questions"`)}</div>`}</div>`;
      const acard = (a, k) => { const args = a.arguments || {}, to = args.recipient || args.to || args.email || "", body = args.body || args.text || args.message || "", out = /send|pay|publish|order|post/.test(a.tool_name || "");
        return `<div class="dc glass solid lift" style="--i:${k}"><div class="hd"><span class="ico">${I(toolIcon(a.tool_name), "l")}</span><span class="tx"><b>${esc(a.summary || humanTool(a.tool_name))}</b><span>${to ? `To: ${esc(to)}` : `${esc(humanTool(a.tool_name))} · ${K.ago(a.created_at)}`}</span></span></div>
          ${body ? `<p class="quote">“${esc(String(body).slice(0, 280))}”</p>` : a.reason ? `<p class="quote">${esc(a.reason)}</p>` : ""}
          ${args.draft_id ? `<span class="tag">${I("doc", "s")} Prepared from your draft</span>` : ""}
          ${a.status === "pending" ? `${out ? `<p class="warn">${ic("alert", "s")} Leaves STEER · Can't be unsent</p>` : ""}
          <div class="acts"><button class="gchip" data-ed="${a.id}">Edit</button><button class="gchip" data-rej="${a.id}">Reject</button>${K.goBtn(out ? "Review and send" : "Review and approve", "", `data-ok="${a.id}"`)}</div>`
          : `<span class="tag">${I(a.status === "executed" ? "check" : "close", "s")} ${esc(humanTool(a.status))}</span>`}</div>`; };
      let rows = [];
      const wire = (which) => {
        box.querySelectorAll("[data-rej]").forEach((b) => (b.onclick = () => K.api(`/v1/approvals/${b.dataset.rej}/reject`, { method: "POST", body: {} }).then(() => { K.toast("Rejected. Nothing was sent"); load(which); K.refreshNeeds(); }).catch((e) => K.toast(e.message))));
        box.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => editSheet(rows.find((x) => x.id === b.dataset.ed), () => { load(which); K.refreshNeeds(); })));
        box.querySelectorAll("[data-ok]").forEach((b) => (b.onclick = () => { const a = rows.find((x) => x.id === b.dataset.ok);
          K.confirm({ title: `${a.summary || humanTool(a.tool_name)}?`, note: "This is exactly what STEER will do.", lines: [["Action", humanTool(a.tool_name)], ...scalarArgs(a.arguments).map(([k, x]) => [humanTool(k), String(x)])],
            confirm: "Approve", onDone: () => K.api(`/v1/approvals/${a.id}/approve`, { method: "POST", body: {} }).then((r) => { K.toast(r.status === "executed" ? "Done" : `Status: ${humanTool(r.status)}`); load(which); K.refreshNeeds(); }).catch((e) => K.toast(e.message)) }); }));
      };
      const load = (which) => {
        K.load(box, `/v1/approvals?status=${which === "recent" ? "" : "pending"}`, { pick: (d) => (which === "recent" ? d.filter((a) => a.status !== "pending") : d),
          empty: which === "recent" ? { icon: "check", title: "No decisions yet", text: "Things you approve or reject show up here." } : { icon: "check", title: "Nothing waiting", text: "When STEER needs your OK, it shows up here first." },
          render: (d) => { rows = d; return d.map(acard).join(""); } }).then(() => wire(which));
        if (which === "recent") { qs.innerHTML = ""; return; }
        K.api("/v1/questions?status=pending&limit=3").then((d) => { qs.innerHTML = (d.questions || []).slice(0, 1).map(qcard).join("");
          qs.querySelectorAll("[data-qa]").forEach((b) => (b.onclick = () => K.api(`/v1/questions/${b.dataset.qa}/answer`, { method: "POST", body: { answer: b.dataset.v } }).then(() => { K.toast("Answered. STEER carries on"); load("pending"); }).catch((e) => K.toast(e.message)))); }).catch(() => (qs.innerHTML = ""));
      };
      load("pending");
      v.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { v.querySelectorAll("[data-st]").forEach((x) => x.setAttribute("aria-selected", String(x === b))); load(b.dataset.st); }));
    },
  });
  K.screen("approvals/:id", { id: "S20", tab: "steer", bg: "approvals", render: () => K.skeleton(3),
    mount: (v, { id }) => K.api("/v1/approvals?status=pending").then((d) => { const a = d.find((x) => x.id === id); K.go("approvals"); if (a) setTimeout(() => editSheet(a, () => K.go("approvals")), 400); }).catch(() => K.go("approvals")) });

  /* ======================= S22 AUTONOMY RULES =======================  matches screens-final/S22-Autonomy-rules.jpg
     Same decision as the onboarding's "How far should STEER go?" step. Real: GET/PUT /v1/autonomy, POST /reset. */
  const AREA_ICON = { email: "mail", messages: "chat", money: "wallet", shop: "bag2", calendar: "cal", tasks: "tasks", content: "pen", study: "book", documents: "folder", travel: "send", contacts: "user", habits: "check", spaces: "grid" };
  const LV = [["off", "Off"], ["suggest", "Suggest"], ["draft", "Draft"], ["approve", "Ask first"], ["act", "Act"]];
  const PRESET = { careful: () => "suggest", balanced: (a) => a._default || "draft", handsoff: () => "act" };
  K.screen("autonomy", {
    id: "S22", tab: "me", nav: false, bg: "onboarding-autonomy",
    tips: [{ at: ".preset", title: "One tap for everything", text: "Pick a preset, then fine-tune any area below." }],
    render: () => `<div class="fx"><div class="stop"><button class="ib glass" data-back aria-label="Back">${I("back")}</button></div><div class="page">
      <h1 class="hl m" style="font-size:30px">How far should STEER go?</h1>
      <p class="sub in" style="margin-top:8px">Choose how much autonomy STEER has in different areas, from suggestions to taking action for you.</p>
      <div class="preset glass solid" role="group" aria-label="Preset"><button data-p="careful">Careful</button><button data-p="balanced">Balanced</button><button data-p="handsoff">Hands-off</button></div>
      <div id="areas">${K.skeleton(4)}</div>
      <p class="sub in" style="font-size:13.5px;margin-top:14px">Sending, paying, publishing and deleting always ask you first, whatever you choose.</p><div class="dock savebar"><button class="ulink" id="reset">Reset</button>${K.goBtn("Save changes", "", 'id="saveA" disabled')}</div></div></div>`,
    mount: (v) => {
      const box = v.querySelector("#areas"), save = v.querySelector("#saveA"); let areas = [], cur = {};
      const DEF = { email: "draft", messages: "draft", money: "draft", shop: "approve", calendar: "draft", tasks: "approve", content: "draft", study: "approve", documents: "approve", travel: "approve", contacts: "approve", habits: "approve", spaces: "draft" };
      const presetOf = () => { const vals = areas.map((a) => cur[a.area]); return vals.every((x) => x === "suggest") ? "careful" : vals.every((x) => x === "act") ? "handsoff" : areas.every((a) => cur[a.area] === (DEF[a.area] || "draft")) ? "balanced" : ""; };
      const draw = () => { box.innerHTML = areas.map((a, k) => `<div class="arow glass solid lift" style="--i:${Math.min(k, 8)}"><div class="top2"><span class="gi" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.8);flex:none">${ic(AREA_ICON[a.area] || "spark")}</span><span><b>${esc(humanTool(a.area))}</b><span>${esc(a.description)}</span></span></div>
          <div class="lv" role="group" aria-label="${esc(humanTool(a.area))}">${LV.map(([k2, l]) => `<button aria-pressed="${cur[a.area] === k2}" data-a="${a.area}" data-l="${k2}">${l}</button>`).join("")}</div></div>`).join("");
        box.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => { cur[b.dataset.a] = b.dataset.l; save.disabled = false; draw(); }));
        const p = presetOf(); v.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === p))); };
      const take = (d) => { areas = d.areas; cur = Object.fromEntries(areas.map((a) => [a.area, a.level])); draw(); };
      K.api("/v1/autonomy").then(take).catch((e) => { box.innerHTML = e.code === "offline" ? offline("autonomy settings") : K.state({ icon: "close", title: "Couldn't load", text: e.message }); });
      v.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { if (!areas.length) return; areas.forEach((a) => (cur[a.area] = PRESET[b.dataset.p]({ _default: DEF[a.area] }))); save.disabled = false; draw(); }));
      save.onclick = () => K.api("/v1/autonomy", { method: "PUT", body: cur }).then((d) => { take(d); save.disabled = true; K.toast("Saved"); }).catch((e) => K.toast(e.message));
      v.querySelector("#reset").onclick = () => K.confirm({ title: "Reset to the defaults?", lines: [["What changes", "Every area goes back to STEER's default"]], confirm: "Reset",
        onDone: () => K.api("/v1/autonomy/reset", { method: "POST" }).then((d) => { take(d); save.disabled = true; K.toast("Back to the defaults"); }).catch((e) => K.toast(e.message)) });
    },
  });
  K.screen("me/autonomy", { id: "S22-alias", tab: "me", render: () => "", mount: () => K.go("autonomy") });

  /* ======================= S30 ACTIVITY =======================  matches screens-final/S30-Activity.jpg */
  const KIND = {
    run_started: ["spark", "You asked"], tool_executed: ["check", "Done"], approval_requested: ["shield", "Waiting for your OK"], approval_executed: ["check", "Approved and done"],
    tool_failed: ["alert", "Failed"], tool_blocked: ["alert", "Stopped by your rules"], question_asked: ["help", "Needs your answer"],
    run_completed: ["check", "Finished"], run_finished: ["check", "Finished"], run_failed: ["alert", "Didn't finish"], run_cancelled: ["close", "Stopped"],
  };
  const FILTERS = { all: () => true, wait: (r) => /approval_requested|question_asked/.test(r.kind), done: (r) => /tool_executed|approval_executed|run_completed|run_finished/.test(r.kind), failed: (r) => /tool_failed|tool_blocked|run_failed/.test(r.kind) };
  K.screen("activity", {
    id: "S30", tab: "today", bg: "horizon-motion-field",
    tips: [{ at: "[data-f=\"wait\"]", title: "What needs you", text: "Shows only the things waiting for your answer or OK." }],
    render: () => `<div class="fx">${stTop()}<div class="page">${K.headline([["Activity", "k"], ["and updates.", "g"]], "xl")}
      ${gCard("", `<div class="gchips" role="group" aria-label="Filter">${[["all", "All"], ["wait", "Needs you"], ["done", "Done"], ["failed", "Failed"]].map(([k, l], i) => `<button class="gchip" aria-pressed="${!i}" data-f="${k}">${l}</button>`).join("")}</div>`, "", 1)}
      <div class="gc glass solid lift" style="--i:2" id="night">${gRow({ icon: "moon", title: "While you slept", sub: "Checking…" })}</div>
      <div id="alist"></div>
      <div class="gc glass solid lift" style="--i:4" id="undoc">${gRow({ icon: "undo", title: "Undo", sub: "Undo a change STEER made", attrs: 'id="undo"' })}</div>
      <div class="dock">${K.goBtn("View details", "", 'id="vd" disabled')}</div></div></div>`,
    mount: (v) => {
      const list = v.querySelector("#alist"); let rows = [], f = "all";
      const sheetRun = (id) => K.api(`/v1/agent/runs/${id}`).then((run) => K.sheet(`<div class="sh"><h2>What STEER did</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <p class="sub in">${esc(run.goal || "")}</p><div class="trail-list" style="margin:14px 0 0">${(run.activity || []).map((e) => K.trailLine(e)).join("") || `<p class="sub in">No tool calls on this run.</p>`}</div>`, "Run")).catch((e) => K.toast(e.message));
      const draw = () => { const l = rows.filter(FILTERS[f]).slice(0, 40);
        list.innerHTML = l.length ? gCard("Activity", l.map((r) => { const [i, w] = KIND[r.kind] || ["spark", humanTool(r.kind)];
          return gRow({ icon: i, title: r.summary, sub: `${K.ago(r.created_at)} · ${w}`, ...(r.kind === "approval_requested" ? { go: "approvals" } : r.run_id ? { attrs: `data-run="${r.run_id}"` } : {}) }); }).join(""), "", 3)
          : gCard("Activity", gRow({ icon: "history", title: rows.length ? "Nothing for this filter" : "Nothing yet", sub: rows.length ? "Try another filter." : "When STEER does something for you, it shows up here." }), "", 3);
        list.querySelectorAll("[data-run]").forEach((b) => (b.onclick = () => sheetRun(b.dataset.run))); };
      K.api("/v1/activity?limit=200").then((d) => { rows = d; draw();
        const since = new Date(); since.setHours(0, 0, 0, 0); const night = d.filter((r) => { const t = new Date(r.created_at + (/Z|[+-]\d\d:?\d\d$/.test(r.created_at) ? "" : "Z")); return t >= since && t.getHours() < 7; });
        v.querySelector("#night").innerHTML = gRow({ icon: "moon", title: "While you slept", sub: night.length ? `${night.length} ${night.length === 1 ? "thing" : "things"} done overnight` : "Nothing to review", ...(night.length ? { go: "me/night" } : {}) });
        const last = d.find((r) => r.run_id); const vd = v.querySelector("#vd"); if (last) { vd.disabled = false; vd.onclick = () => sheetRun(last.run_id); } })
        .catch((e) => { list.innerHTML = e.code === "offline" ? offline("activity") : K.state({ icon: "close", title: "Couldn't load activity", text: e.message }); v.querySelector("#night").innerHTML = gRow({ icon: "moon", title: "While you slept", sub: "Not available" }); });
      list.innerHTML = K.skeleton(3);
      v.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { f = b.dataset.f; v.querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); }));
      v.querySelector("#undo").onclick = () => K.sheet(`<div class="sh"><h2>Undo</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <p class="sub in">Undo works on the item itself: open a task, note, project or document STEER changed and use Undo there. Messages that were sent can't be unsent.</p>`, "Undo");
    },
  });

  /* ======================= S71 MESSAGE COMPOSER =======================  matches screens-final/S71-Message-composer.jpg
     Saves a real draft (message_draft), then exact-content confirm, then message_send (the user's tap is the approval). */
  K.screen("compose", {
    id: "S71", tab: "chat", nav: false, bg: "email",
    tips: [{ at: "#aidraft", title: "Let STEER write it", text: "STEER drafts it. You still review it before it is sent." }],
    render: () => `<div class="fx">${tTop("New message", `<span class="savedpill glass" id="saved" hidden>${I("check", "s")} Saved</span>`)}<div class="page">
      <div class="gc glass solid lift" style="--i:1;padding:16px">
        <label class="fld" style="margin-top:0"><span>To</span><span class="fin">${ic("user")}<input id="to" placeholder="Add recipients" autocomplete="off"></span></label>
        <div class="chan" role="group" aria-label="Send by"><button aria-pressed="true" data-ch="email">${I("mail")} Email</button><button aria-pressed="false" data-ch="telegram">${I("send")} Telegram</button></div>
        <label class="fld" id="subjf"><span>Subject</span><span class="fin"><input id="subj" placeholder="Add a subject"></span></label>
        <label class="fld"><span>Body</span><span class="fin ta"><textarea id="body" rows="5" placeholder="Write your message"></textarea></span></label>
        <div class="gchips" style="margin-top:12px;display:grid;grid-template-columns:1.4fr 1fr"><button class="gchip" id="aidraft">${I("spark", "s")} Draft with STEER <span class="aitag">uses AI</span></button><button class="gchip" id="attach">${I("clip", "s")} Attach</button></div>
        <div style="margin-top:10px">${K.goBtn("Review and send", "", 'id="send"')}</div></div></div></div>`,
    mount: (v) => {
      mistTop(v);
      const to = v.querySelector("#to"), subj = v.querySelector("#subj"), body = v.querySelector("#body"); let ch = "email", draftId = null;
      if (K.draft) { const d = K.draft; K.draft = null; draftId = d.id; to.value = d.recipient || ""; subj.value = d.subject || ""; body.value = d.body || ""; ch = d.channel === "telegram" ? "telegram" : "email"; }
      const setCh = (c) => { ch = c; v.querySelectorAll("[data-ch]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ch === c))); v.querySelector("#subjf").hidden = c !== "email"; };
      setCh(ch); v.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => setCh(b.dataset.ch)));
      v.querySelector("#attach").onclick = () => K.toast("Attachments aren't available in messages yet");
      v.querySelector("#aidraft").onclick = () => { K.prefill = `Draft a ${ch} message${to.value ? ` to ${to.value}` : ""}${subj.value ? ` about "${subj.value}"` : ""}. ${body.value ? `My notes: ${body.value}` : ""}`.trim(); K.go("steer"); };
      const saveDraft = () => K.api("/v1/tools/message_draft/run", { method: "POST", body: { arguments: { channel: ch, body: body.value, ...(to.value ? { recipient: to.value } : {}), ...(ch === "email" && subj.value ? { subject: subj.value } : {}) } } })
        .then((r) => { const d = (r.result || r.output || r).draft || r.draft; draftId = d && d.id; v.querySelector("#saved").hidden = false; return draftId; });
      v.querySelector("#send").onclick = () => {
        if (!to.value.trim()) { to.focus(); return K.toast("Add who it goes to"); } if (!body.value.trim()) { body.focus(); return K.toast("Write the message first"); }
        saveDraft().then((id) => { if (!id) throw { message: "The draft wasn't saved, so nothing was sent." };
          K.confirm({ title: "Send this message?", note: "This is exactly what will be sent. It can't be unsent.", lines: [["To", to.value], ["By", ch === "email" ? "Email" : "Telegram"], ...(ch === "email" && subj.value ? [["Subject", subj.value]] : []), ["Message", body.value]], confirm: "Send",
            onDone: () => K.api("/v1/tools/message_send/run", { method: "POST", body: { arguments: { draft_id: id }, confirm: true } }).then((r) => { const st = (r.result || r).status || "queued"; K.toast(st === "sent" ? "Sent" : `Message ${humanTool(st).toLowerCase()}`); K.go("drafts"); }).catch((e) => K.toast(e.message)) }); })
          .catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message));
      };
    },
  });

  /* ======================= S78 QUESTIONS =======================  matches screens-final/S78-Questions.jpg */
  K.screen("questions", {
    id: "S78", tab: "steer", nav: false, bg: "approvals",
    tips: [{ at: ".qc", title: "Answer in your words", text: "Pick an option or type your own. STEER carries on from there." }],
    render: () => `<div class="fx">${tTop("Questions")}<div class="page">${K.headline([["A few things", "k"], ["need your answer.", "g"]], "l")}<p class="sub">Answer now or leave them for later.</p><div id="qb">${K.skeleton(3)}</div><div class="dock" id="qd"></div></div></div>`,
    mount: (v) => {
      mistTop(v);
      const qb = v.querySelector("#qb"), qd = v.querySelector("#qd"); let list = [], i = 0, pick = "";
      const draw = () => { const q = list[i];
        if (!q) { qb.innerHTML = K.state({ icon: "check", title: "Nothing to answer", text: "When STEER needs something from you to carry on, it asks here." }); qd.innerHTML = ""; return; }
        pick = ""; qb.innerHTML = `<div class="qc glass solid lift"><p class="lbl">STEER is waiting${list.length > 1 ? ` · ${i + 1} of ${list.length}` : ""}</p><h2>${esc(q.question)}</h2>${q.context ? `<p>${esc(q.context)}</p>` : ""}
          ${(q.options || []).length ? `<div class="opts3">${q.options.map((o) => `<button aria-pressed="false" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
          <label class="fin" style="margin-top:12px"><span class="sr">Your own answer</span><input id="own" placeholder="Type your own answer"></label></div>`;
        qd.innerHTML = `${K.goBtn("Answer", "", 'id="ans"')}<button class="txtlink" id="later" style="text-decoration:underline">Not now</button>`;
        qb.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => { pick = b.dataset.o; qb.querySelectorAll("[data-o]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
        qd.querySelector("#ans").onclick = () => { const a = qb.querySelector("#own").value.trim() || pick; if (!a) return K.toast("Choose or type an answer");
          K.api(`/v1/questions/${q.id}/answer`, { method: "POST", body: { answer: a } }).then(() => { K.toast("Answered. STEER carries on"); list.splice(i, 1); if (i >= list.length) i = 0; draw(); }).catch((e) => K.toast(e.message)); };
        qd.querySelector("#later").onclick = () => { i = (i + 1) % list.length; if (list.length === 1) K.go("today"); else draw(); }; };
      K.api("/v1/questions?status=pending&limit=50").then((d) => { list = d.questions || []; draw(); }).catch((e) => { qb.innerHTML = e.code === "offline" ? offline("questions") : K.state({ icon: "close", title: "Couldn't load", text: e.message }); });
    },
  });

  /* ======================= S79 DRAFTS =======================  matches screens-final/S79-Drafts.jpg */
  K.screen("drafts", {
    id: "S79", tab: "chat", nav: false, bg: "approvals",
    tips: [{ at: ".dr", title: "Finish a draft", text: "Tap a draft to edit it, then review and send." }],
    render: () => `${tTop("Drafts")}<div class="page" style="padding-top:18px">${K.headline([["Saved for later.", "k"], ["Ready when you are.", "g"]], "l")}<div id="dl"></div>
      <div style="margin-top:16px">${K.goBtn("New message", "", 'data-go="compose"', "light")}</div></div>`,
    mount: (v) => {
      mistTop(v);
      const box = v.querySelector("#dl");
      K.load(box, "/v1/drafts", { empty: { icon: "doc", title: "No drafts", text: "Messages you or STEER save for later show up here." },
        render: (d) => gCard("", d.map((x, k) => `<button class="dr" data-d="${k}"><span class="av">${ic("user")}</span><span class="tx"><b>${esc(x.recipient || "No recipient yet")}</b><span class="s">${esc(x.subject || (x.body || "").split("\n")[0] || "Untitled draft")}</span><span class="ch">${esc(humanTool(x.channel))}</span></span><span class="when">${K.ago(x.created_at)}</span>${I("chev", "s")}</button>`).join(""), "", 1) })
        .then((d) => box.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { K.draft = d[+b.dataset.d]; K.go("compose"); })));
    },
  });

  /* ======================= S82 CAPTURES (scans and voice notes) =======================  matches screens-final/S82-Scans-and-voice-notes.jpg
     Real: GET /v1/ocr/scans, POST /v1/ocr/scan (camera or file), GET /v1/voice/transcripts. */
  K.screen("scans", {
    id: "S82", tab: "today", nav: false, bg: "scans",
    tips: [{ at: "#scan", title: "Point at any page", text: "Receipts become expenses. Notes become text you can use." }],
    render: () => `${tTop("Captures")}<div class="page" style="padding-top:22px">${K.headline([["Turn it into", "k"], ["something useful.", "g"]], "l")}
      <div class="seg glass" role="tablist" style="margin-top:20px"><button role="tab" aria-selected="true" data-seg="s">Scans</button><button role="tab" aria-selected="false" data-seg="v">Voice notes</button></div>
      <button class="bigscan" id="scan"><span class="tx">${ic("plus")} <span id="scanl">Scan document</span></span><span class="cam">${ic("camera", "l")}</span></button>
      <div id="segbody"></div>
      <button class="askrow glass solid" id="askst">${K.orb("small", "width:44px;height:44px")}<span class="tx">Ask STEER</span>${I("chev")}</button>
      <input type="file" id="cam" accept="image/*" capture="environment" hidden><input type="file" id="aud" accept="audio/*" hidden></div>`,
    mount: (v) => {
      mistTop(v);
      const body = v.querySelector("#segbody"), cam = v.querySelector("#cam"), aud = v.querySelector("#aud"); let seg = "s";
      const ask = (prompt) => { K.prefill = prompt; K.go("steer"); };
      const copy = (t) => { if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => K.toast("Copied")).catch(() => K.toast("Couldn't copy")); };
      const pick = (title, text, acts) => { const s = K.sheet(`<div class="sh"><h2>${esc(title)}</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        ${text ? `<p class="sub in" style="max-height:30vh;overflow:auto;white-space:pre-wrap">${esc(text.slice(0, 1200))}</p>` : ""}<div class="gc glass solid" style="margin-top:14px">${acts.map(([i, a, b], k) => gRow({ icon: i, title: a, sub: b, attrs: `data-k="${k}"` })).join("")}</div>`, title);
        s.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { K.closeSheet(); acts[+b.dataset.k][3](); })); };
      const draw = () => {
        v.querySelector("#scanl").textContent = seg === "s" ? "Scan document" : "Add a voice note";
        if (seg === "s") return K.load(body, "/v1/ocr/scans?limit=50", { pick: (d) => d.scans,
          empty: { icon: "doc", title: "No scans yet", text: "Scan a receipt, bill or page. STEER reads it and offers what to do next." },
          render: (d) => gCard("", d.map((s, k) => `<button class="cap" data-s="${k}"><span class="thumb">${ic("file", "l")}</span><span class="tx"><b>${esc(s.merchant || s.filename || "Untitled scan")}</b><span>${s.total_cents != null ? naira(s.total_cents) + " · " : ""}${K.ago(s.created_at)}</span></span>${I("chev")}</button>`).join(""), "", 1) })
          .then((d) => body.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { const s = d[+b.dataset.s];
            pick(s.merchant || s.filename || "Scan", s.raw_text || "", [
              ["wallet", s.expense_id ? "Logged in Money" : "Log as an expense", s.expense_id ? "Open it in Money" : "Add it to your spending", () => K.go(s.expense_id ? "money" : "money/expense")],
              ["spark", "Ask STEER about it", "Summarise, check or act on it", () => ask(`About my scan "${s.merchant || s.filename}": `)],
              ["doc", "Copy the text", "Everything STEER read", () => copy(s.raw_text || "")]]); })));
        return K.load(body, "/v1/voice/transcripts?limit=50", { pick: (d) => d.transcripts,
          empty: { icon: "mic", title: "No voice notes yet", text: "Recordings you send to STEER are written down and kept here." },
          render: (d) => gCard("", d.map((n, k) => `<button class="cap" data-n="${k}"><span class="thumb v">${ic("wave", "l")}</span><span class="tx"><b>${esc(n.filename || "Voice note")}</b><span>${n.text ? "Transcript ready" : "No words found"} · ${K.ago(n.created_at)}</span></span>${I("chev")}</button>`).join(""), "", 1) })
          .then((d) => body.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { const n = d[+b.dataset.n];
            pick(n.filename || "Voice note", n.text || "", [["book", "Make flashcards", "Study from it", () => ask(`Make flashcards from this voice note: ${n.text}`)],
              ["spark", "Ask STEER about it", "Summarise or act on it", () => ask(`About this voice note: ${n.text}\n\n`)], ["doc", "Copy the text", "The full transcript", () => copy(n.text || "")]]); })));
      };
      draw();
      v.querySelectorAll("[data-seg]").forEach((b) => (b.onclick = () => { seg = b.dataset.seg; v.querySelectorAll("[data-seg]").forEach((x) => x.setAttribute("aria-selected", String(x === b))); draw(); }));
      v.querySelector("#scan").onclick = () => (seg === "s" ? cam : aud).click();
      v.querySelector("#askst").onclick = () => ask(seg === "s" ? "About my latest scan: " : "About my latest voice note: ");
      cam.onchange = () => { const f = cam.files && cam.files[0]; if (!f) return; const form = new FormData(); form.append("file", f, f.name); form.append("scan_kind", "receipt"); K.toast("Reading it…");
        K.api("/v1/ocr/scan", { method: "POST", body: form }).then(() => { K.toast("Scanned"); draw(); }).catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message)); cam.value = ""; };
      aud.onchange = () => { const f = aud.files && aud.files[0]; if (!f) return; const form = new FormData(); form.append("file", f, f.name); K.toast("Writing it down…");
        K.api("/v1/voice/transcribe", { method: "POST", body: form }).then(() => { K.toast("Voice note added"); draw(); }).catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message)); aud.value = ""; };
    },
  });

  /* ======================= S101 CODE STUDIO =======================  matches screens-final/S101-Code-studio.jpg */
  const KIND_LABEL = { game: "Game", learning: "Learning", tool: "Tool", app: "App" };
  const BLANK = { "index.html": "<!doctype html>\n<html>\n<head>\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<link rel=\"stylesheet\" href=\"style.css\">\n</head>\n<body>\n\n<script src=\"script.js\"></script>\n</body>\n</html>\n", "style.css": "", "script.js": "" };
  K.screen("code", {
    id: "S101", tab: "today", bg: "code-studio",
    tips: [{ at: ".fin", title: "Say what to build", text: "A game, a quiz or a tool. STEER writes it and you play it here." }],
    render: () => `<div class="fx">${stTop(false, "today")}<div class="page">${K.headline([["Code studio", "k"]], "xl")}<p class="hsub">What should STEER build?</p>
      <label class="fin glass solid lift" style="--i:1;margin-top:18px;border-radius:999px;padding:0 18px">${ic("code")}<span class="sr">What should STEER build?</span><input id="what" placeholder="Describe what you want to build" autocomplete="off"></label>
      ${gCard("", `<div class="gchips">${["A game", "A quiz for my class", "A calculator"].map((x, k) => `<button class="gchip" aria-pressed="false" data-idea="${x}">${x}</button>`).join("")}</div>`, "", 2)}
      <div class="gc glass solid lift" style="--i:3"><p class="gh">Projects</p><div id="projs"></div></div>
      ${gCard("Project actions", `<div class="gchips"><button class="gchip" data-pa="open" disabled>Open</button><button class="gchip" data-pa="dup" disabled>Duplicate</button><button class="gchip" data-pa="exp" disabled>Export</button><button class="gchip" data-pa="del" disabled>Delete</button></div>`, "", 4)}
      ${gCard("", `<div class="gchips"><button class="gchip" data-go="steer">Ask STEER</button><button class="gchip" id="scratch">Start from scratch</button></div>`, "", 5)}
      <div class="dock">${K.goBtn("Build with STEER", "", 'id="build"')}</div></div></div>`,
    mount: (v) => {
      const what = v.querySelector("#what"), box = v.querySelector("#projs"); let projects = [], sel = null;
      v.querySelectorAll("[data-idea]").forEach((b) => (b.onclick = () => { v.querySelectorAll("[data-idea]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); what.value = `${b.dataset.idea} that `; what.focus(); }));
      v.querySelector("#build").onclick = () => { if (!what.value.trim()) { what.focus(); return K.toast("Say what to build first"); } K.prefill = "/code " + what.value.trim(); K.go("steer"); };
      v.querySelector("#scratch").onclick = () => K.api("/v1/webcode/projects", { method: "POST", body: { title: "Untitled project", kind: "app", files: BLANK } })
        .then((p) => K.go(`code/${p.id}`)).catch((e) => K.toast(e.code === "offline" ? "Not connected to STEER" : e.message));
      const select = (id) => { sel = projects.find((p) => p.id === id) || null; box.querySelectorAll("[data-p]").forEach((r) => r.classList.toggle("sel", r.dataset.p === id)); v.querySelectorAll("[data-pa]").forEach((b) => (b.disabled = !sel)); };
      const load = () => K.load(box, "/v1/webcode/projects", { pick: (d) => d.projects,
        empty: { icon: "grid", title: "Nothing built yet", text: "Describe a game, a quiz or a tool above and STEER builds it." },
        render: (d) => { projects = d; return d.map((p) => gRow({ icon: "code", title: p.title, sub: `${KIND_LABEL[p.kind] || "App"} · Version ${p.version} · ${K.ago(p.updated_at)} · ${p.created_by === "agent" || p.created_by === "steer" ? "Made by STEER" : "Made by you"}`, attrs: `data-p="${p.id}"` })).join(""); } })
        .then(() => box.querySelectorAll("[data-p]").forEach((r) => { r.onclick = () => (sel && sel.id === r.dataset.p ? K.go(`code/${r.dataset.p}`) : select(r.dataset.p)); r.ondblclick = () => K.go(`code/${r.dataset.p}`); }));
      load();
      v.querySelectorAll("[data-pa]").forEach((b) => (b.onclick = () => { if (!sel) return; const p = sel;
        if (b.dataset.pa === "open") K.go(`code/${p.id}`);
        if (b.dataset.pa === "exp") K.api(`/v1/webcode/projects/${p.id}/export`).then((html) => download(html, `${p.title}.html`)).catch((e) => K.toast(e.message));
        if (b.dataset.pa === "dup") K.api(`/v1/webcode/projects/${p.id}`).then((full) => K.api("/v1/webcode/projects", { method: "POST", body: { title: `${p.title} copy`.slice(0, 80), kind: p.kind, description: full.description || "", files: full.files } }))
          .then(() => { K.toast("Copy made"); load(); }).catch((e) => K.toast(e.message));
        if (b.dataset.pa === "del") K.confirm({ title: `Delete ${p.title}?`, note: "Its saved versions go too.", lines: [["Project", p.title], ["Can it be undone", "No"]], confirm: "Delete",
          onDone: () => K.api(`/v1/webcode/projects/${p.id}`, { method: "DELETE" }).then(() => { K.toast("Deleted"); sel = null; load(); }).catch((e) => K.toast(e.message)) }); }));
    },
  });

  /* ======================= S102 CODE PROJECT (dark editor) =======================  matches screens-final/S102-Code-project-dark.jpg
     Real: GET project + bundle, PATCH files (the engine checks them), POST undo, GET export. The preview is sandboxed. */
  K.screen("code/:id", {
    id: "S102", tab: "today", nav: false, chat: true,
    render: () => `<div class="cp-head"><button class="ib dglass" data-go="code" aria-label="Back">${I("back")}</button><b>STEER</b><span>Code project</span></div><div class="page dark" id="pbody">${K.skeleton(4)}</div>`,
    mount: (v, { id }) => {
      const phone = document.getElementById("phone"); phone.classList.add("code-on"); K.onLeave(() => phone.classList.remove("code-on"));  // plain dark charcoal, as in the image
      const pb = v.querySelector("#pbody");
      K.api(`/v1/webcode/projects/${id}`).then((p) => {
        const files = { ...p.files }; let cur = Object.keys(files).find((f) => f.endsWith(".js")) || Object.keys(files)[0];
        pb.innerHTML = `<div class="cp-title"><span class="tx"><b>${esc(p.title)}</b><span class="stt" id="stt">${I("check", "s")} Ready</span><small>${esc(p.description || `${KIND_LABEL[p.kind] || "App"} · runs sealed off from the internet`)}</small></span></div>
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="cpb or" id="run">${ic("play", "s")} Run</button><button class="cpb" id="save">${ic("save", "s")} Save</button><button class="cpb" id="exp">${ic("share", "s")} Share</button><button class="cpb" id="full" aria-label="Full screen">${I("grid", "s")}</button></div>
          <div class="cpseg" role="tablist"><button role="tab" aria-selected="true" data-tab="p">Preview</button><button role="tab" aria-selected="false" data-tab="c">Code</button></div>
          <div id="tp" class="playwrap" style="margin-top:10px"><iframe id="play" title="${esc(p.title)}, running sealed off" sandbox="allow-scripts"></iframe><div class="playbar">${I("shield", "s")}<span class="sp">Sealed: no internet, no accounts</span></div></div>
          <div id="tc" hidden><div class="cpgrid"><div class="tree"><p>Files</p>${Object.keys(files).sort().map((f) => `<button role="tab" aria-selected="${f === cur}" data-file="${esc(f)}">${ic("file", "s")}${esc(f)}</button>`).join("")}</div>
            <div class="editor"><pre id="ln" aria-hidden="true"></pre><label class="sr" for="code">Code of the selected file</label><textarea id="code" spellcheck="false" autocapitalize="off"></textarea></div></div></div>
          <div class="console"><p>Console</p><p class="check" id="chk" aria-live="polite">Not run yet.</p></div>
          <form class="askbar" id="ask"><label class="sr" for="chg">Ask STEER to change it</label><input id="chg" autocomplete="off" placeholder="Ask STEER to change it"><button aria-label="Send">${I("up")}</button></form>
          <div class="ver"><button id="undo" ${p.can_undo ? "" : "disabled"}>${I("undo", "s")} Undo</button><span class="sp"></span><span id="vlabel">v${p.version}</span><button id="pmore" aria-label="More">${ic("dots", "s")}</button></div><div style="height:16px"></div>`;
        const play = pb.querySelector("#play"), code = pb.querySelector("#code"), ln = pb.querySelector("#ln"), chk = pb.querySelector("#chk"), stt = pb.querySelector("#stt");
        const run = (msg) => { stt.innerHTML = `<span class="spin" style="width:10px;height:10px;border-width:2px"></span> Running`;
          K.api(`/v1/webcode/projects/${id}/bundle`).then((b) => { play.srcdoc = b.html; chk.className = "check ok"; chk.textContent = typeof msg === "string" ? msg : "Project ran successfully."; stt.innerHTML = `${I("check", "s")} Running`; })
            .catch((e) => { chk.className = "check"; chk.textContent = e.message; stt.textContent = "Didn't run"; }); };
        const lines = () => { ln.textContent = code.value.split("\n").map((_, i) => i + 1).join("\n"); };
        const show = (f) => { files[cur] = code.value; cur = f; code.value = files[f] || ""; lines(); pb.querySelectorAll("[data-file]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.file === f))); };
        const apply = (np, msg) => { Object.keys(files).forEach((k) => delete files[k]); Object.assign(files, np.files); code.value = files[cur] || ""; lines();
          pb.querySelector("#vlabel").textContent = `v${np.version}`; pb.querySelector("#undo").disabled = !np.can_undo; run(msg); };
        code.value = files[cur] || ""; lines(); run();
        code.oninput = lines; code.onscroll = () => (ln.scrollTop = code.scrollTop);
        pb.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { pb.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b))); pb.querySelector("#tp").hidden = b.dataset.tab !== "p"; pb.querySelector("#tc").hidden = b.dataset.tab !== "c"; }));
        pb.querySelectorAll("[data-file]").forEach((b) => (b.onclick = () => show(b.dataset.file)));
        pb.querySelector("#run").onclick = () => run();
        pb.querySelector("#save").onclick = () => { files[cur] = code.value;
          K.api(`/v1/webcode/projects/${id}`, { method: "PATCH", body: { files: { [cur]: code.value } } })
            .then((np) => apply(np, "Saved. Checks passed. Running the new version."))
            .catch((e) => { chk.className = "check"; chk.textContent = `Not saved: ${e.message} Your edit is kept.`; }); };
        pb.querySelector("#undo").onclick = () => K.api(`/v1/webcode/projects/${id}/undo`, { method: "POST" }).then((np) => { apply(np); K.toast(`Back to version ${np.version}`); }).catch((e) => K.toast(e.message));
        pb.querySelector("#exp").onclick = () => K.api(`/v1/webcode/projects/${id}/export`).then((html) => download(html, `${p.title}.html`)).catch((e) => K.toast(e.message));
        pb.querySelector("#full").onclick = () => { if (play.requestFullscreen) play.requestFullscreen().catch(() => K.toast("Full screen isn't available here")); };
        pb.querySelector("#pmore").onclick = () => { const s = K.sheet(`<div class="sh"><h2>${esc(p.title)}</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
            <div class="gc glass solid" style="margin-top:14px">${gRow({ icon: "grid", title: "Duplicate", sub: "Make a copy to change", attrs: 'data-a="dup"' })}${gRow({ icon: "trash", title: "Delete", sub: "Removes it and its saved versions", attrs: 'data-a="del"' })}</div>`, p.title);
          s.querySelectorAll("[data-a]").forEach((x) => x.addEventListener("click", () => { K.closeSheet();
            if (x.dataset.a === "dup") K.api("/v1/webcode/projects", { method: "POST", body: { title: `${p.title} copy`.slice(0, 80), kind: p.kind, description: p.description || "", files } }).then((np) => { K.toast("Copy made"); K.go(`code/${np.id}`); }).catch((e) => K.toast(e.message));
            if (x.dataset.a === "del") setTimeout(() => K.confirm({ title: `Delete ${p.title}?`, note: "Its saved versions go too.", lines: [["Project", p.title], ["Can it be undone", "No"]], confirm: "Delete",
              onDone: () => K.api(`/v1/webcode/projects/${id}`, { method: "DELETE" }).then(() => { K.toast("Deleted"); K.go("code"); }).catch((e) => K.toast(e.message)) }), 250); })); };
        pb.querySelector("#ask").onsubmit = (e) => { e.preventDefault(); const t = pb.querySelector("#chg").value.trim(); if (!t) return pb.querySelector("#chg").focus();
          K.prefill = `/code Change the project "${p.title}" (id ${id}): ${t}`; K.go("steer"); };
      }).catch((e) => { pb.innerHTML = e.code === "offline" ? notConnected("projects") : K.state({ icon: "close", title: "Couldn't open this project", text: e.message }); });
    },
  });

})();
