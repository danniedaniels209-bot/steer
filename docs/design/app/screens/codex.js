/* Codex screens: access, people, communication, customer care and Me.
   This is an interactive preview. External sends and account changes show an exact review, then a local receipt. */
(function () {
  "use strict";
  const K = window.K, I = K.icon, E = K.esc;
  const css = document.createElement("style");
  css.textContent = `
    .cx-head{padding:16px var(--gut) 0}.cx-head .hl{max-width:330px}.cx-lead{font-size:15px;line-height:1.5;color:var(--ink-3);margin-top:14px;max-width:340px}
    .cx-stack{display:grid;gap:11px;margin-top:18px}.cx-card{padding:18px;border-radius:23px;background:rgba(255,255,255,.76);border:1px solid rgba(255,255,255,.92);box-shadow:0 10px 28px rgba(0,0,0,.06)}
    .cx-card h2{font:650 20px/1.1 var(--head);margin:0 0 7px}.cx-card p{font:400 14px/1.45 var(--body);color:var(--ink-3)}
    .cx-eyebrow{font:700 11px var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3);margin:23px 0 9px}
    .cx-list{border-radius:22px;overflow:hidden;background:rgba(255,255,255,.72);border:1px solid rgba(255,255,255,.9)}
    .cx-row{display:flex;align-items:center;gap:12px;text-decoration:none;color:var(--ink);padding:12px 14px;min-height:72px;border-top:1px solid rgba(0,0,0,.075)}.cx-row:first-child{border-top:0}
    .cx-avatar{width:46px;height:46px;flex:none;border-radius:15px;background:linear-gradient(140deg,#fff,#bbb);display:grid;place-items:center;font:700 18px var(--head);color:#292929}
    .cx-copy{min-width:0;flex:1}.cx-copy b{display:block;font:650 15px var(--body)}.cx-copy small{display:block;font:400 13px/1.35 var(--body);color:var(--ink-3);margin-top:3px}.cx-meta{font:600 12px var(--body);color:var(--ink-3);text-align:right}
    .cx-search,.cx-input{display:block;width:100%;min-height:52px;border-radius:16px;border:1px solid rgba(0,0,0,.14);background:rgba(255,255,255,.8);padding:13px 15px;outline:none}.cx-search:focus,.cx-input:focus{border-color:var(--orange)}
    .cx-field{display:grid;gap:7px;margin-top:15px;font:650 13px var(--body)}.cx-field textarea{min-height:94px;resize:vertical}
    .cx-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:17px}.cx-actions>*{flex:1;white-space:nowrap}
    .cx-tabs{display:flex;gap:8px;overflow:auto;margin-top:17px;padding-bottom:2px}.cx-tabs button{min-height:48px;border-radius:22px;padding:0 15px;white-space:nowrap;background:rgba(255,255,255,.72);border:1px solid rgba(255,255,255,.9);font-weight:600}.cx-tabs button[aria-pressed=true]{background:var(--ink);color:#fff}
    .cx-stat{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:18px}.cx-stat div{padding:14px 9px;border-radius:16px;background:rgba(255,255,255,.8);text-align:center}.cx-stat strong{display:block;font:700 24px var(--head)}.cx-stat span{font:500 11px var(--body);color:var(--ink-3)}
    .cx-convo{display:grid;gap:12px;margin-top:16px}.cx-bubble{max-width:86%;padding:14px 16px;border-radius:20px;background:#fff;font:400 14px/1.45 var(--body);box-shadow:0 6px 18px rgba(0,0,0,.05)}.cx-bubble.mine{justify-self:end;background:#111;color:#fff}.cx-bubble small{display:block;font-size:11px;opacity:.65;margin-top:6px}
    .cx-compose{display:flex;gap:8px;align-items:flex-end;margin-top:20px}.cx-compose textarea{flex:1;min-height:52px;max-height:120px;resize:vertical}.cx-compose .ib{background:var(--ink);color:#fff}
    #view:has(.cx-thread){overflow:hidden}.route:has(.cx-thread){height:100%;min-height:0}.cx-thread{height:100%;display:flex;flex-direction:column;overflow:hidden}.cx-thread .cx-convo{flex:1;overflow:auto;margin:0;padding:18px var(--gut);display:flex;flex-direction:column;align-items:flex-start}.cx-thread .cx-bubble.mine{align-self:flex-end}.cx-thread .cx-compose{flex:none;margin:0;padding:8px var(--gut) 12px;background:var(--mist)}.cx-thread .cx-compose textarea{min-width:0}
    .cx-launch-logo{width:56px;height:56px;display:block}.cx-launch-logo svg{width:56px;height:56px;stroke:var(--ink);fill:none;stroke-width:2.2;stroke-linecap:round}.cx-launch-copy{margin-top:10vh;padding:18px 0;border-radius:22px;background:linear-gradient(180deg,rgba(242,242,242,.85),rgba(242,242,242,.38))}
    .cx-splash{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:20vh}.cx-splash svg{width:72px;height:72px;stroke:var(--ink);fill:none;stroke-width:1.9}.cx-splash strong{font:700 48px var(--head);letter-spacing:-.06em;margin-top:13px}.cx-splash span{font:500 16px var(--body);color:var(--ink-3);margin-top:7px}
    .cx-access{padding:16px var(--gut) 0}.cx-access-brand{display:flex;align-items:center;gap:10px;font:700 22px var(--head)}.cx-access-brand svg{width:30px;height:30px;stroke:var(--ink);fill:none;stroke-width:2}.cx-access .hl{margin-top:28px}.cx-access .cx-lead{font-size:16px}.cx-auth-fields{display:grid;gap:12px;padding:14px;margin-top:18px;border-radius:24px}.cx-auth-fields .cx-input{border-radius:999px;min-height:56px;background:rgba(255,255,255,.45)}.cx-auth-fields .cx-field{margin:0}.cx-auth-fields .cx-field>span{position:absolute;clip:rect(0,0,0,0)}.cx-access .go{margin-top:20px}.cx-access .cx-foot{text-align:center;margin-top:14px;color:var(--ink-3)}.cx-access .cx-foot a{color:var(--ink);font-weight:700}.cx-access .cx-forgot{display:block;margin:14px 4px 0;color:var(--ink);font-weight:600;text-decoration:underline;min-height:44px}
    .cx-access.cx-tall{min-height:calc(100% - 12px);display:flex;flex-direction:column}.cx-access .cx-access-top{display:flex;align-items:center;gap:12px;min-height:58px}.cx-access .cx-access-top .cx-access-brand{flex:1}.cx-access .cx-access-top .ib{flex:none}.cx-access .cx-back-text{min-height:44px;padding:0 8px;font-weight:650}.cx-access .cx-standalone{margin-top:24px}.cx-access .cx-secondary{text-align:center;margin-top:12px;min-height:44px;display:grid;place-items:center;color:var(--ink);font-weight:650;text-decoration:underline}.cx-access .cx-choice-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:18px}.cx-access .cx-choice-grid button{min-height:55px;border:1px solid rgba(255,255,255,.8);border-radius:15px;background:rgba(255,255,255,.65);font-weight:650;text-align:left;padding:10px}.cx-access .cx-choice-grid button[aria-pressed=true]{background:var(--ink);color:#fff}.cx-access .cx-code{letter-spacing:.25em;text-align:center;font-size:22px}.cx-access .cx-status{margin-top:13px;font-size:14px;color:var(--ink-3)}.cx-access .cx-inline{display:flex;gap:9px;align-items:end}.cx-access .cx-inline .cx-field{flex:1}.cx-access .cx-inline button{min-height:52px;padding:0 15px;border-radius:99px;border:1px solid var(--ink);font-weight:650}.cx-access .cx-bottom{margin-top:auto;padding-bottom:18px}.cx-access .cx-link-pair{display:grid;justify-content:center;gap:8px;text-align:center;margin-top:12px}.cx-access .cx-link-pair a{min-height:40px;text-decoration:underline;color:var(--ink);font-weight:650}
    .cx-access .cx-choice-grid button{display:flex;align-items:center;gap:7px}.cx-access .cx-choice-grid button svg{width:20px;height:20px}.cx-access .cx-choice-grid button span{flex:1}.cx-access .cx-choice-grid button small{display:none;padding:3px 6px;border-radius:99px;background:var(--orange);color:#fff;font-size:10px}.cx-access .cx-choice-grid button[aria-pressed=true] small{display:block}
    .cx-access .cx-foot a{display:inline-flex;align-items:center;min-height:44px}.cx-access .cx-link-pair a{min-height:44px}.cx-password-rules{list-style:none;padding:0;margin:2px 0 0;display:grid;gap:5px;color:var(--ink-3);font:500 12px/1.35 var(--body)}.cx-password-rules li:before{content:'○';display:inline-block;width:18px}.cx-password-rules li.met{color:var(--ink)}.cx-password-rules li.met:before{content:'✓';font-weight:800}
    .cx-access:has([data-cx-form="sign-in"]){min-height:calc(100dvh - var(--st) - var(--sb));display:flex;flex-direction:column}.cx-access:has([data-cx-form="sign-in"]) .cx-auth{display:contents}.cx-access:has([data-cx-form="sign-in"]) .cx-foot{color:#fff;text-shadow:0 1px 5px #222,0 2px 10px #111}.cx-access:has([data-cx-form="sign-in"]) .cx-foot a{color:#fff}.cx-access .cx-server-foot{margin-top:auto!important;padding-bottom:18px;font-size:12px}.cx-password-wrap{position:relative}.cx-password-wrap .cx-input{padding-right:58px}.cx-password-toggle{position:absolute;right:4px;bottom:4px;min-width:48px;min-height:48px;display:grid;place-items:center;border-radius:50%;color:var(--ink)}.cx-password-toggle svg{width:20px;height:20px}
    .cx-phone-row{display:flex;align-items:center;gap:11px;min-height:50px;padding:8px 12px;margin-top:12px;border-radius:16px;background:rgba(255,255,255,.7);border:1px solid rgba(255,255,255,.9);font-size:12px}.cx-phone-row svg{width:22px;height:22px}.cx-phone-row span{flex:1}.cx-phone-row b{display:block;font-size:13px}.cx-phone-row button{min-height:44px;text-decoration:underline;font-weight:650}.cx-access:has([data-cx-choice]) .cx-bottom{margin-top:auto}
    .cx-final{padding:0 var(--gut);min-height:calc(100% - 20px);display:flex;flex-direction:column}.cx-final .hl{margin:8px 0 20px}.cx-final-top{display:flex;align-items:center;gap:8px;min-height:56px}.cx-final-top .brand{flex:1}.cx-final-group{padding:10px;border-radius:20px;margin:8px 0}.cx-final-tabs{display:flex;gap:8px}.cx-final-tabs button{min-height:48px;padding:0 18px;border-radius:16px;background:rgba(255,255,255,.58);font-weight:650}.cx-final-tabs button[aria-selected=true]{background:var(--ink);color:#fff}.cx-final-quick{display:grid;grid-template-columns:1fr 1fr;gap:8px}.cx-final-quick a{min-height:56px;display:flex;align-items:center;gap:8px;padding:0 12px;color:var(--ink);text-decoration:none;background:rgba(255,255,255,.55);border:1px solid var(--glass-line);border-radius:16px;font-weight:600}.cx-final-quick svg{width:19px;height:19px}.cx-final-section{margin-top:11px}.cx-final-section h2{font:700 17px var(--head);margin-bottom:7px}.cx-final .go{margin-top:auto;margin-bottom:12px}.cx-final .state{min-height:96px;padding:14px}
    .cx-final{min-height:calc(100dvh - var(--st) - var(--sb) - 104px)}.cx-final .hl{margin:2px 0 9px}.cx-final-top{min-height:48px}.cx-final-group{padding:6px;margin:5px 0}.cx-final-quick{gap:5px}.cx-final-quick a{min-height:45px;padding:0 9px;font-size:13px}.cx-final-section{margin-top:5px}.cx-final-section h2{font-size:14px;margin-bottom:3px}.cx-final .state{display:flex;flex-direction:row;align-items:center;gap:8px;min-height:65px;padding:8px 11px;margin-top:0;text-align:left;border-radius:17px}.cx-final .state .si{width:36px;height:36px;flex:none}.cx-final .state .si svg{width:18px}.cx-final .state b{font-size:13px;white-space:nowrap}.cx-final .state p{font-size:11px;line-height:1.2}.cx-final .go{min-height:56px;margin:5px 0 7px}
    .cx-final .state:not([aria-busy]){display:grid;grid-template-columns:36px 1fr;grid-template-rows:auto auto;column-gap:8px;row-gap:1px}.cx-final .state:not([aria-busy]) .si{grid-column:1;grid-row:1 / span 2}.cx-final .state:not([aria-busy]) b{grid-column:2;grid-row:1}.cx-final .state:not([aria-busy]) p{grid-column:2;grid-row:2}
    .cx-rule{height:1px;background:rgba(0,0,0,.1);margin:18px 0}.cx-note{font:400 12px/1.45 var(--body);color:var(--ink-3);margin-top:12px}
    .cx-toggle{width:50px;height:30px;border-radius:99px;background:#9a9a9a;position:relative;flex:none}.cx-toggle[aria-pressed=true]{background:var(--ink)}.cx-toggle:before{content:'';position:absolute;width:22px;height:22px;top:4px;left:4px;border-radius:50%;background:#fff;transition:transform .2s}.cx-toggle[aria-pressed=true]:before{transform:translateX(20px);background:var(--orange)}
    .cx-spacer{height:110px}.cx-kv{display:grid;grid-template-columns:105px 1fr;gap:8px 12px;font-size:14px;line-height:1.4}.cx-kv dt{color:var(--ink-3)}
    @media(max-width:360px){.cx-actions>*{min-width:100%}.cx-stat strong{font-size:20px}}
  `;
  document.head.appendChild(css);
  const header = (title, back = "today", right = "") => `<div class="top">${back === null ? `<button class="ib glass" data-menu aria-label="Menu">${I("menu")}</button>` : `<button class="ib glass" data-go="${E(back)}" aria-label="Back">${I("back")}</button>`}<div class="ttl">${E(title)}</div>${right || '<span style="width:48px"></span>'}</div>`;
  const title = (a, b, size = "l") => `<div class="cx-head">${K.headline([[a, "k"], [b, "g"]], size)}</div>`;
  const card = (head, body, extra = "") => `<div class="cx-card"><h2>${E(head)}</h2><p>${E(body)}</p>${extra}</div>`;
  const row = (name, detail, go, icon = "chev", meta = "") => `<a class="cx-row" href="#/${E(go)}" data-go="${E(go)}"><span class="cx-avatar">${I(icon)}</span><span class="cx-copy"><b>${E(name)}</b><small>${E(detail)}</small></span><span class="cx-meta">${E(meta)}</span>${I("chev", "s")}</a>`;
  const person = (name, detail, go, meta = "") => `<a class="cx-row" href="#/${E(go)}" data-go="${E(go)}"><span class="cx-avatar">${E(name.split(" ").map(x => x[0]).slice(0,2).join(""))}</span><span class="cx-copy"><b>${E(name)}</b><small>${E(detail)}</small></span><span class="cx-meta">${E(meta)}</span></a>`;
  const list = (...items) => `<div class="cx-list">${items.join("")}</div>`;
  const btn = (label, go, style = "black") => `<button class="btn ${style}" data-go="${E(go)}">${E(label)}${I("arrow", "s")}</button>`;
  const act = (label, action, style = "black") => `<button class="btn ${style}" data-cx="${E(action)}">${E(label)}</button>`;
  const field = (label, placeholder, value = "", type = "text") => `<label class="cx-field">${E(label)}<input class="cx-input" type="${E(type)}" placeholder="${E(placeholder)}" value="${E(value)}"></label>`;
  const shell = (name, a, b, lead, body, back = "today") => `${header(name, back)}${title(a,b)}<div class="page"><p class="cx-lead">${E(lead)}</p>${body}<div class="cx-spacer"></div></div>`;
  const screen = (route, id, tab, bg, render, nav = true) => K.screen(route, {id,tab,bg,nav,render: (p) => {
    const state = new URLSearchParams(location.search).get("state");
    const states = {
      loading: ["Loading", "your work.", "The latest information is on its way."],
      empty: ["Nothing", "here yet.", "This space will show items after you add or connect them."],
      offline: ["You are", "offline.", "Saved information remains available. New sends wait for a connection."],
      error: ["Something", "went wrong.", "The request did not finish. Your work is still here."]
    };
    if (!states[state]) return render(p);
    const [a,b,lead] = states[state];
    return shell("Status",a,b,lead,`${card(id+" · "+state.toUpperCase(),state==="loading"?"Please wait.":state==="offline"?"Check your connection and try again.":state==="error"?"Try again or return to the previous page.":"Create or connect an item to get started.",`<div class="cx-actions">${act("Try again","retry")}${btn("Back","today","ghost")}</div>`)}`,"today");
  }});
  const lnk = (items) => `<div class="cx-stack">${items.map(([n,d,g,i]) => row(n,d,g,i)).join("")}</div>`;

  // matches screens-final/S1-Launch.jpg
  K.screen("launch", {id:"S1",nav:false,bg:"launch-kinetic",render:()=>`<div class="cx-splash" role="status">${K.wheel()}<strong>STEER</strong><span>Getting things ready</span></div>`,mount:()=>K.later(()=>K.go("sign-in"),2600)});
  // matches screens-final/S2-Sign-in.jpg
  screen("sign-in", "S2", "", "sign-in", () => `<div class="cx-access"><div class="cx-access-brand">${K.wheel()} STEER</div>${K.headline([["Welcome back.","k"],["Take the wheel.","g"]],"xl")}<p class="cx-lead">Sign in to continue.</p><form class="cx-auth" data-cx-form="sign-in"><div class="cx-auth-fields glass">${field("Email","Email","","email")}<div class="cx-password-wrap">${field("Password","Password","","password")}<button type="button" class="cx-password-toggle" data-cx="toggle-password" aria-label="Show password" aria-pressed="false">${I("eye")}</button></div></div><a class="cx-forgot" href="#/forgot-password">Forgot password?</a>${K.goBtn("Sign in","",'type="submit"')}<p class="cx-foot">New to STEER? <a href="#/create-account">Create account</a></p></form><p class="cx-foot cx-server-foot">Server: Default · <a href="#/server">Change</a></p></div>`, false);
  // matches screens-final/S3-Create-account.jpg
  screen("create-account", "S3", "", "create-account", () => `<div class="cx-access">${header("STEER","sign-in")}${K.headline([["Start with less.","k"],["Get more done.","g"]],"xl")}<p class="cx-lead">Create your STEER account.</p><form class="cx-auth" data-cx-form="create-account"><div class="cx-auth-fields glass">${field("Your name","Your name")}${field("Email","Email","","email")}<div class="cx-password-wrap"><label class="cx-field">Password<input class="cx-input" type="password" placeholder="Password" minlength="12" autocomplete="new-password" data-cx-password aria-describedby="create-password-rules" required></label><button type="button" class="cx-password-toggle" data-cx="toggle-password" aria-label="Show password" aria-pressed="false">${I("eye")}</button></div><ul class="cx-password-rules" id="create-password-rules" aria-label="Password requirements"><li data-rule="length">12 or more characters</li><li data-rule="number">One number</li><li data-rule="symbol">One symbol</li></ul>${K.goBtn("Create account","",'type="submit"')}<p class="cx-foot">Already have an account? <a href="#/sign-in">Sign in</a></p></div></form></div>`, false);
  const accessTop=(back="sign-in",brand=true)=>`<div class="cx-access-top"><button class="ib glass" data-go="${E(back)}" aria-label="Back">${I("back")}</button>${brand?`<div class="cx-access-brand">${K.wheel()} STEER</div>`:""}</div>`;
  // matches screens-final/S4-Server.jpg
  screen("server","S4","","sign-in",()=>`<div class="cx-access cx-tall">${accessTop()}${K.headline([["Choose your","k"],["STEER server.","g"]],"xl")}<p class="cx-lead">Use the default, or connect to your own.</p><form data-cx-form="server"><div class="cx-auth-fields glass"><div class="cx-inline">${field("Server address","https://") }<button type="button" data-cx="test-server">Test</button></div><p class="cx-status" data-server-status>Ready to test</p></div>${K.goBtn("Save server","",'type="submit"')}<button type="button" class="cx-secondary" data-cx="reset-server">Reset to default</button></form></div>`,false);
  // matches screens-final/N01-Forgot-password.jpg
  screen("forgot-password","N01","","sign-in",()=>`<div class="cx-access cx-tall">${accessTop("sign-in",false)}${K.headline([["Reset access.","k"],["Keep moving.","g"]],"xl")}<p class="cx-lead">Enter your email and we'll send a reset link.</p><form data-cx-form="forgot-password"><div class="cx-auth-fields glass">${field("Email","Email address","","email")}</div><div class="cx-standalone">${K.goBtn("Send reset link","",'type="submit"')}</div></form><div class="cx-link-pair"><a href="#/set-new-password">I have a code</a><a href="#/sign-in">Back to sign in</a></div></div>`,false);
  // matches screens-final/N02-Set-new-password.jpg
  screen("set-new-password","N02","","launch",()=>`<div class="cx-access cx-tall">${accessTop("forgot-password")}${K.headline([["Choose a new","k"],["password.","g"]],"xl")}<p class="cx-lead">You'll be signed out on your other phones.</p><form data-cx-form="set-new-password"><div class="cx-auth-fields glass">${field("Reset code","Reset code")}${field("New password","New password","","password")}<p class="cx-note">Use at least 12 characters, one number and one symbol.</p>${field("Confirm password","Confirm password","","password")}<p class="cx-note">Passwords must match.</p></div>${K.goBtn("Set password","",'type="submit"')}</form></div>`,false);
  // matches screens-final/N03-Email-verification.jpg
  screen("email-verification","N03","","email-setup",()=>`<div class="cx-access cx-tall">${accessTop("first-open")}${K.headline([["Verify your","k"],["email.","g"]],"xl")}<p class="cx-lead">Confirm this address to keep your account secure.</p><div class="cx-auth-fields glass"><div class="cx-inline"><div><strong data-verification-state>Not yet verified</strong><p class="cx-note">Email address</p></div><button type="button" data-cx="refresh-verification">Refresh</button></div></div><form data-cx-form="email-verification"><div class="cx-auth-fields glass">${field("Verification code","Enter the code from your email")}</div>${K.goBtn("Verify email","",'type="submit"')}</form><button class="cx-secondary glass" data-cx="resend-verification">Send another link</button></div>`,false);
  const focusOption=(label,icon)=>`<button aria-pressed="false" data-cx-choice>${I(icon)}<span>${E(label)}</span><small>Main</small></button>`;
  // matches screens-final/S5-First-open.jpg
  screen("first-open","S5","","onboarding-priorities",()=>`<div class="cx-access cx-tall"><div class="cx-access-top"><div class="cx-access-brand">${K.wheel()} STEER</div><button class="cx-back-text" data-go="sign-in">Back</button></div>${K.headline([["Make STEER","k"],["yours.","g"]],"xl")}<p class="cx-lead">Choose what you want help with.</p><div class="cx-auth-fields glass">${field("Your first name","Your name")}</div><div class="cx-choice-grid" role="group" aria-label="What matters most">${focusOption("Run my shop","bag")}${focusOption("Study","book")}${focusOption("Teach","book")}${focusOption("Money and bills","coins")}${focusOption("Plan my day","cal")}${focusOption("Customer care","chat")}${focusOption("Create content","pen")}${focusOption("Family and friends","me")}</div><div class="cx-phone-row glass">${I("pin")}<span>Found on your phone<b>${E((Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC").split("/").pop().replaceAll("_"," "))} time · Naira</b></span><button data-cx="phone-location">Change</button></div><div class="cx-bottom">${K.goBtn("Start using STEER","",'data-go="onboarding"')}</div></div>`,false);

  // matches screens-final/S50-Messages.jpg — healthcare quick access, messages and requests.
  K.screen("chat", {id:"S50",tab:"chat",bg:"messages",render:()=>`<div class="cx-final"><div class="cx-final-top"><button class="ib glass" data-go="today" aria-label="Back">${I("back")}</button><div class="brand">${K.wheel()}<b>STEER</b></div><button class="ib glass" data-menu aria-label="More options">${I("menu")}</button></div>${K.headline([["Chat","k"],["and requests.","g"]],"xl")}<div class="cx-final-group glass cx-final-tabs" role="tablist"><button role="tab" aria-selected="true" data-cx-tab="chats">Chats</button><button role="tab" aria-selected="false" data-cx-tab="requests">Requests</button></div><div class="cx-final-group glass cx-final-quick"><a href="#/connections">${I("chat")}Connections</a><a href="#/spaces">${I("grid")}Spaces</a><a href="#/nearby">${I("spark")}Nearby</a><a href="#/spaces">${I("me")}New group</a></div><section class="cx-final-section" id="cx-chats"><h2>Chats</h2><div data-live-chats>${K.skeleton(2)}</div></section><section class="cx-final-section" id="cx-requests"><h2>Requests</h2><div data-live-requests>${K.skeleton(1)}</div></section><div class="cx-final-group glass"><a class="link" href="#/steer/chat">Open STEER chat</a></div>${K.goBtn("New message","",'data-go="connections"')}</div>`,mount:v=>{
    const display=r=>r.title||r.members?.map(m=>m.display_name||m.handle).filter(Boolean).join(", ")||"Conversation";
    const render=items=>list(...items.map(r=>{const unread=Math.max(0,Number(r.last_seq||0)-Number(r.read_seq||0));return row(display(r),unread?`${unread} unread`:"No unread messages","chat/"+encodeURIComponent(r.id),"chat");}));
    K.load(v.querySelector("[data-live-chats]"),"/v1/people/conversations",{render,empty:{icon:"chat",title:"No chats yet",text:"Your conversations appear here."}});
    K.load(v.querySelector("[data-live-requests]"),"/v1/people/conversations?requested=true",{render,empty:{icon:"chat",title:"No requests",text:"Incoming requests appear here."}});
  }});
  /* Non-master detail routes stay navigable without invented records. Area modules below replace their master routes. */
  const fallbackRoutes = [
    "contacts","contacts/:id","steer-id","connections","connections/:id","chat/:id","chat/:id/info",
    "spaces","spaces/:id","spaces/:id/members","calls","calls/:id","nearby","nearby/help","nearby/share",
    "email","email/:id","email/setup","email/setup/:id","care","care/ticket/:id","care/business",
    "care/setup","care/staff","care/channels","care/channels/:id","care/knowledge","care/knowledge/:id","care/insights",
    "me","me/profile","me/appearance","me/appearance/text","me/appearance/motion","me/appearance/contrast",
    "me/security","me/security/password","me/security/lock","me/devices","me/devices/:id","me/ai",
    "me/ai/keys","me/ai/models","me/ai/search","me/ai/voice","me/services","me/services/telegram",
    "me/services/calendar","me/services/forwarding","me/memory","me/memory/:id","me/notifications",
    "me/quiet-hours","me/notifications/jobs","me/notifications/people","me/routines","me/routines/:id",
    "me/night","me/sync","me/admin","me/admin/users","me/admin/audit","me/admin/system",
    "me/privacy","documents","tasks"
  ];
  fallbackRoutes.forEach(route=>K.screen(route,{id:route,tab:route.startsWith("me")||route.startsWith("care")?"me":route==="tasks"?"today":"chat",
    bg:route.startsWith("me")?"me-settings":route.startsWith("care")?"customer-care":route.startsWith("email")?"email":"messages",
    render:()=>`<div class="cx-final">${header("STEER",route.startsWith("me")?"me":"chat")}${K.headline([["Not available","k"],["yet.","g"]],"xl")}${K.state({icon:"shield",title:"This view is not available yet",text:"Open a connected screen to continue. No sample information is shown."})}<div class="cx-final-group glass"><a class="link" href="#/${route.startsWith("me")?"me":"chat"}">Back to ${route.startsWith("me")?"settings":"Chat"}</a></div></div>`}));

  const sheet = (head, body, buttons = "") => K.sheet(`<div class="sh"><h2>${E(head)}</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div><p style="margin-top:12px;line-height:1.5;color:var(--ink-3)">${E(body)}</p>${buttons}`,head);
  document.addEventListener("submit", async e => {
    const form=e.target.closest("[data-cx-form]"); if(!form) return; e.preventDefault();
    const values=[...form.querySelectorAll("input")].map(x=>x.value.trim());
    const kind=form.dataset.cxForm, button=form.querySelector('button[type="submit"]');
    if (kind==="server") {if(!values[0]){K.toast("Default server selected");K.go("sign-in");}else K.toast("Custom server switching is not available yet");return;}
    if (!form.reportValidity() || values.some(v=>!v)) return K.toast("Complete every field");
    if (kind==="create-account" && (values[2].length<12 || !/\d/.test(values[2]) || !/[^A-Za-z0-9\s]/.test(values[2]))) return K.toast("Use 12+ characters, one number and one symbol");
    if (kind==="set-new-password" && values[1].length<12) return K.toast("Password needs at least 12 characters");
    if (kind==="set-new-password" && values[1]!==values[2]) return K.toast("Passwords must match");
    button.disabled=true;
    try {
      const requests={
        "sign-in":["/v1/auth/login",{email:values[0],password:values[1]}],
        "create-account":["/v1/auth/register",{display_name:values[0],email:values[1],password:values[2],locale:"en",timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"}],
        "forgot-password":["/v1/auth/password/forgot",{email:values[0]}],
        "set-new-password":["/v1/auth/password/reset",{token:values[0],password:values[1],confirm_password:values[2]}],
        "email-verification":["/v1/auth/email/verify",{token:values[0]}],
        "resend-verification":["/v1/auth/email/request-verification",{email:values[0]}]
      };
      const [path,body]=requests[kind];
      const result=await K.api(path,{method:"POST",body});
      if(kind==="sign-in"||kind==="create-account") K.engine.setAuth(result);
      const next={"sign-in":"today","create-account":"onboarding","set-new-password":"sign-in","email-verification":"first-open"}[kind];
      K.toast(kind==="forgot-password"?"If that address has an account, a reset link is on its way":kind==="resend-verification"?"If that address has an account, a verification link is on its way":kind==="email-verification"?"Email verified":kind==="set-new-password"?"Password updated":kind==="create-account"?"Account created":"Signed in");
      if(kind==="resend-verification") K.closeSheet();
      if(next) K.go(next);
    } catch(err) { K.toast(err?.message||"Could not complete this request"); }
    finally { button.disabled=false; }
  });
  document.addEventListener("input", e => { if(e.target.matches("[data-cx-password]")){const value=e.target.value,rules={length:value.length>=12,number:/\d/.test(value),symbol:/[^A-Za-z0-9\s]/.test(value)};for(const [name,met] of Object.entries(rules))e.target.closest("form")?.querySelector(`[data-rule="${name}"]`)?.classList.toggle("met",met);}if(!e.target.matches("[data-cx-search]")) return; const q=e.target.value.toLowerCase(); document.querySelectorAll("[data-cx-results] .cx-row").forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q)); });
  document.addEventListener("click", e => {
    const choice=e.target.closest("[data-cx-choice]"); if(choice){choice.closest(".cx-choice-grid").querySelectorAll("[data-cx-choice]").forEach(x=>x.setAttribute("aria-pressed",String(x===choice)));return;}
    const b=e.target.closest("[data-cx]"); if(!b) return; e.preventDefault();
    const a=b.dataset.cx, v=b.closest(".route");
    const input=(selector)=>v?.querySelector(selector)?.value?.trim()||"";
    const note=()=>K.toast("Preview only. No external action was sent.");
    if(a==="toggle-password") {const input=b.closest(".cx-password-wrap")?.querySelector("input");if(!input)return;const show=input.type==="password";input.type=show?"text":"password";b.setAttribute("aria-pressed",String(show));b.setAttribute("aria-label",show?"Hide password":"Show password");return;}
    if(a==="phone-location") return K.toast("Time zone follows your phone. Currency is Naira in this preview.");
    if(a==="reset-server") {const input=v?.querySelector('input');if(input) input.value="";const status=v?.querySelector("[data-server-status]");if(status)status.textContent="Using the default server";return K.toast("Default server selected");}
    if(a==="test-server") return K.toast("Custom server switching is not available yet");
    if(a==="refresh-verification") return K.api("/v1/auth/email/status").then(r=>{const x=v?.querySelector("[data-verification-state]");if(x)x.textContent=r.verified?"Verified":"Not yet verified";}).catch(err=>K.toast(err?.message||"Could not check verification"));
    if(a==="resend-verification") return sheet("Send another link","Enter the email address for this account.",`<form data-cx-form="resend-verification">${field("Email","Email address","","email")}${K.goBtn("Send link","",'type="submit"')}</form>`);
    K.toast("Not available yet");
  });
})();

