/* Codex area: Settings, People, communications, customer care and platform administration. */
(function () {
  const S = window.STEER, U = S.ui, I = S.icon, E = S.esc;

  const wrap = (id, html, cls = "") => `<div data-screen="${id}"${cls ? ` class="${cls}"` : ""}>${html}</div>`;
  const page = (id, title, body, options = {}) => wrap(id, U.top({ title, back: options.back !== false, right: options.right || "" }) + `<div class="page stg">${body}</div>`);
  const rows = (items) => `<div class="rows">${items.map((x) => U.row(x)).join("")}</div>`;
  const section = (label, body, link = "", go = "") => `<div class="section">${U.sectionHead(label, link, go)}${body}</div>`;
  const exact = (pairs) => `<dl class="exact">${pairs.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl>`;
  const avatar = (name) => `<span class="avatar" aria-hidden="true">${E(name.split(/\s+/).map((n) => n[0]).slice(0, 2).join(""))}</span>`;
  const stateNote = (icon, title, copy, action = "", go = "") => `<div class="card flat" style="display:flex;gap:14px;align-items:flex-start"><span class="ri" style="display:grid;place-items:center;flex:none">${I(icon)}</span><div style="flex:1"><div class="h">${E(title)}</div><p class="small" style="margin-top:4px">${E(copy)}</p>${action ? `<button class="link" data-go="${go}" style="margin-top:4px">${E(action)}</button>` : ""}</div></div>`;
  const toggleRow = (icon, title, sub, on = true, action = "toggle") => U.row({ icon, title, sub, right: U.tag(on ? "On" : "Off", on ? "dark" : ""), attrs: `data-cx="${action}" aria-pressed="${on}"` });
  const topRoot = (id, title, body, right = "") => wrap(id, `<div class="top"><div class="title">${E(title)}</div>${right || "<span></span>"}</div><div class="page stg">${body}</div>`);

  const contacts = [
    ["Amaka Obi", "Blue Market · spoke yesterday", "AO"],
    ["Kemi Stores", "Supplier · follow up Friday", "KS"],
    ["Mr. Okafor", "Customer · balance outstanding", "MO"],
    ["Tunde Adebayo", "Shop team · spoke 3 days ago", "TA"],
  ];
  const conversations = [
    ["Amaka Obi", "Can you bring the receipts tomorrow?", "9:12", "amaka"],
    ["Shop group", "Tunde: delivery arrived, 2 cartons short", "8:40", "shop"],
    ["Kemi Stores", "Friday works. Please confirm quantities.", "Yesterday", "kemi"],
  ];
  const mail = [
    ["Kemi Stores", "Re: Friday restock", "Friday works. Please confirm quantities.", "10:14", "kemi"],
    ["Ada, First Trust", "Your October statement", "Your monthly statement is ready.", "8:22", "statement"],
    ["Tunde Adebayo", "Missing cartons", "The delivery arrived with two cartons short.", "Yesterday", "short"],
  ];
  const tickets = [
    ["Amina Yusuf", "Order not delivered", "WhatsApp · waiting 18 min", "high"],
    ["Chidi Okeke", "Wrong item in order", "Web chat · open", "normal"],
    ["Bola Foods", "Bulk price question", "Telegram · waiting", "normal"],
  ];

  /* ---------- Settings root and personal configuration ---------- */
  const settingGroups = [
    ["You", [["people", "Account and profile", "Name, STEER ID and preferences", "settings/profile"], ["spark", "Appearance", "Choose Ember, Sky, Midnight or Mint", "settings/appearance"], ["sliders", "What you use STEER for", "Changes Home and Tools order", "settings/purpose"]]],
    ["STEER", [["spark", "AI models and keys", "Smart, Fast and your own provider keys", "settings/ai"], ["mic", "Voice", "Natural voice and offline fallback", "settings/voice"], ["list", "Skills", "Create, edit and run saved skills", "settings/skills"], ["lock", "What STEER may do alone", "Review autonomy and approvals", "settings/autonomy"], ["book", "What STEER knows", "Review or forget saved memory", "settings/memory"]]],
    ["Connections", [["msg", "Email and Telegram", "Inbox, sender and forwarding", "settings/services"], ["people", "People and spaces", "STEER ID, contacts and shared spaces", "people"], ["wifi", "Nearby and calls", "Pair phones and choose call routes", "nearby"]]],
    ["Phone", [["bell", "Notifications and quiet hours", "Quiet 22:00 to 07:00", "settings/notifications"], ["key", "Security and app keys", "Verification, API keys and phones", "settings/security"], ["file", "Storage and sync", "Synced 2 minutes ago", "settings/sync"], ["clock", "Routines and night work", "Scheduled and bounded background work", "settings/routines"]]],
    ["Workspaces", [["support", "Customer care", "Tickets, knowledge and channels", "care"], ["grid", "Admin", "Platform administrators only", "admin"], ["q", "Help and guides", "Setup and troubleshooting", "settings/help"]]],
  ];

  S.screen("settings", () => topRoot("S27", "Settings", settingGroups.map(([label, items]) => section(label, rows(items.map(([icon, title, sub, go]) => ({ icon, title, sub, go }))))).join("")), { tab: "settings" });

  S.screen("settings/appearance", () => page("N12-A", "Appearance", `
    <p class="small" style="margin-top:8px">Choose a complete colour version. Layout, spacing, labels and safety behavior stay identical.</p>
    ${section("Theme", `<div class="stg" id="themes">${[
      ["ember", "Ember", "Black glass and warm orange light", "Orange agent"],
      ["sky", "Sky", "White, black and a soft blue gradient", "Clean and bright"],
      ["midnight", "Midnight", "Soft grey with deep navy hero cards", "Calm and professional"],
      ["mint", "Mint", "White with deep green and mint tints", "Fresh and focused"],
    ].map(([theme, name, sub, note]) => `<button class="card" data-cx="theme" data-theme="${theme}" style="display:flex;align-items:center;gap:14px;width:100%;text-align:left;margin-top:10px"><span class="orb" style="width:48px;height:48px"></span><span style="flex:1"><span class="h" style="display:block">${name}</span><span class="small">${sub}</span></span><span class="tag">${note}</span></button>`).join("")}</div>`)}
    ${section("Display", rows([
      { icon: "sliders", title: "Text size", sub: "System size · supports 200%", right: "System", attrs: 'data-cx="text-size"' },
      { icon: "spark", title: "Reduce visual effects", sub: "Uses your phone setting", right: U.tag("On", "dark"), attrs: 'data-cx="toggle" aria-pressed="true"' },
      { icon: "img", title: "Use helpful images", sub: "Product, learning and people images only", right: U.tag("On", "dark"), attrs: 'data-cx="toggle" aria-pressed="true"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/profile", () => page("N12", "Account and profile", `
    <div class="card flat" style="display:flex;gap:14px;align-items:center;margin-top:12px">${avatar("Tola A")}
      <div style="flex:1"><div class="h">Tola A.</div><div class="small">@tola-shop · Africa/Lagos</div></div><button class="btn secondary" data-cx="edit-profile">Edit</button></div>
    ${section("Account", rows([
      { icon: "people", title: "My STEER ID", sub: "Public identity and connection link", go: "people/id" },
      { icon: "globe", title: "Language and timezone", sub: "English · Africa/Lagos", attrs: 'data-cx="edit-profile"' },
      { icon: "check", title: "Email verified", sub: "tola@example.com", right: U.tag("Done") },
    ]))}
    ${section("Preferences", rows([
      { icon: "sliders", title: "What I use STEER for", sub: "Shop, plan, learn and people", go: "settings/purpose" },
      { icon: "history", title: "Restart introduction", sub: "Keeps your account and data", attrs: 'data-cx="restart-intro"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/purpose", () => page("N12-P", "What you use STEER for", `
    <p class="small" style="margin-top:8px">Your choices reorder Home and Tools. They never remove a tool.</p>
    <div class="chips stg" style="margin-top:20px" id="purpose-picks">${["Run my shop", "Plan my day", "Talk to people", "Study", "Teach", "Money", "Customer care", "Make content"].map((x, i) => `<button class="chip ${i < 4 ? "on" : ""}" aria-pressed="${i < 4}">${x}</button>`).join("")}</div>
    <div class="actionbar" style="margin:24px calc(-1*var(--gutter)) 0"><button class="btn primary block" data-cx="save">Save order</button></div>
  `), { tab: "settings", mount: (v) => v.querySelectorAll("#purpose-picks .chip").forEach((b) => b.onclick = () => { b.classList.toggle("on"); b.setAttribute("aria-pressed", b.classList.contains("on")); }) });

  S.screen("settings/ai", () => page("S28", "AI models and keys", `
    ${stateNote("lock", "Your keys stay private", "STEER can use a saved key but can never show it again. Provider charges still come from the provider.")}
    ${section("Model routes", rows([
      { icon: "spark", title: "Smart", sub: "Best available model for complex work", right: U.tag("Default", "dark"), attrs: 'data-cx="model" data-value="Smart"' },
      { icon: "clock", title: "Fast", sub: "Quicker answers for everyday work", right: "Auto", attrs: 'data-cx="model" data-value="Fast"' },
      { icon: "file", title: "Embed", sub: "Search across your own saved content", right: "Auto", attrs: 'data-cx="model" data-value="Embed"' },
    ]))}
    ${section("Provider keys", rows([
      { icon: "key", title: "OpenRouter", sub: "Tola personal · tested today", right: U.tag("Done"), go: "settings/ai/key/openrouter" },
      { icon: "key", title: "OpenAI", sub: "Not added", right: "Add", go: "settings/ai/guide/openai" },
      { icon: "key", title: "Anthropic", sub: "Not added", right: "Add", go: "settings/ai/guide/anthropic" },
      { icon: "search", title: "Tavily web search", sub: "Separate search key", right: "Add", go: "settings/search-key" },
    ]), "Add key", "settings/ai/guide/openrouter")}
    ${section("Policy", rows([
      toggleRow("lock", "Use only my keys", "Free models stay available when off", false),
      toggleRow("sliders", "Let STEER select the model", "Uses task fit, speed and cost", true),
    ]))}
  `), { tab: "settings" });

  S.screen("settings/ai/guide/:provider", ({ provider }) => page("S28-G", `${provider[0].toUpperCase() + provider.slice(1)} key guide`, `
    ${stateNote("q", "Before you create a key", "Check the provider's current pricing and usage limits. A key is not guaranteed to be free.")}
    ${section("Steps", rows([
      { icon: "globe", title: "1. Open the provider", sub: "Sign in on the provider's official website", attrs: 'data-cx="external-guide"' },
      { icon: "key", title: "2. Create a restricted API key", sub: "Use the minimum permissions you need" },
      { icon: "copy", title: "3. Copy it once", sub: "The provider may not show it again" },
      { icon: "lock", title: "4. Return and save securely", sub: "STEER never displays the secret after save" },
    ]))}
    <button class="btn primary block" style="margin-top:24px" data-cx="add-key" data-provider="${E(provider)}">I have my key</button>
  `), { tab: "settings" });

  S.screen("settings/ai/key/:provider", ({ provider }) => page("S28-K", `${provider} key`, `
    ${exact([["Label", "Tola personal"], ["Status", "Valid · tested today"], ["Priority", "1"], ["Secret", "Hidden after save"]])}
    ${section("Actions", rows([
      { icon: "target", title: "Test key", sub: "Makes one real provider request", attrs: 'data-cx="test-key"' },
      { icon: "sliders", title: "Enable and priority", sub: "Enabled · priority 1", attrs: 'data-cx="key-meta"' },
      { icon: "trash", title: "Delete from STEER", sub: "Does not revoke it at the provider", attrs: 'data-cx="delete-key"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/search-key", () => page("S76", "Web search key", `
    ${stateNote("search", "Tavily is optional", "Web search can use supported alternatives. Check Tavily's current price before creating a key.")}
    ${section("Setup", rows([
      { icon: "book", title: "Read the Tavily guide", sub: "Provider link, prefix and current steps", go: "settings/ai/guide/tavily" },
      { icon: "key", title: "Add Tavily key", sub: "Secret is hidden after save", attrs: 'data-cx="add-key" data-provider="Tavily"' },
      { icon: "target", title: "Test connection", sub: "No key saved yet", right: U.tag("Needs you", "blue"), attrs: 'data-cx="test-key"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/voice", () => page("S27-V", "Voice", `
    <div class="sky card" style="text-align:center;margin-top:12px;padding:28px"><div class="orb listen halo" style="width:88px;height:88px;margin:0 auto"></div><div class="h" style="margin-top:18px">Natural voice preview</div><p class="small" style="margin-top:6px">Tap play to hear the current voice.</p><button class="btn primary" style="margin-top:16px" data-cx="voice-preview">Play preview</button></div>
    ${section("Voice choices", rows([
      { icon: "mic", title: "Natural voice", sub: "Warm · Nigerian English", right: U.tag("Default", "dark"), attrs: 'data-cx="voice-choice"' },
      { icon: "phone", title: "Phone voice offline", sub: "Used when data is unavailable", right: U.tag("On", "dark"), attrs: 'data-cx="toggle" aria-pressed="true"' },
      { icon: "sliders", title: "Speaking speed", sub: "Normal", right: "1.0×", attrs: 'data-cx="voice-speed"' },
      { icon: "file", title: "Show live transcript", sub: "Review words while speaking", right: U.tag("On", "dark"), attrs: 'data-cx="toggle" aria-pressed="true"' },
    ]))}
    ${section("Permissions", rows([
      { icon: "mic", title: "Microphone", sub: "Allowed while using STEER", right: U.tag("Done") },
      { icon: "bell", title: "Audio interruptions", sub: "Pause for calls and alarms", right: U.tag("On", "dark"), attrs: 'data-cx="toggle" aria-pressed="true"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/skills", () => page("S27-SK", "Skills", `
    ${stateNote("spark", "Skills are reusable instructions", "A skill can guide STEER, but it cannot bypass approvals, permissions or unavailable tools.")}
    ${section("Saved skills", rows([
      { icon: "book", title: "Weekly study review", sub: "Updated yesterday · 6 steps", go: "tools/skill_use" },
      { icon: "bag", title: "Restock my shop", sub: "Updated Monday · 4 steps", go: "tools/skill_use" },
      { icon: "msg", title: "Polite supplier reply", sub: "Updated last week · 3 steps", go: "tools/skill_use" },
    ]), "All tools", "tools")}
    ${section("Manage", rows([
      { icon: "plus", title: "Create a skill", sub: "STEER drafts it; you approve the final instructions", go: "tools/skill_create" },
      { icon: "pen", title: "Edit a skill", sub: "Review every changed instruction", go: "tools/skill_update" },
      { icon: "list", title: "List skill details", sub: "See source, permissions and last update", go: "tools/skill_list" },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/autonomy", () => page("S27-A", "What STEER may do alone", `
    ${stateNote("lock", "You remain in control", "Anything that leaves the app, costs money, changes access or cannot be undone always needs your exact approval.")}
    ${section("May run automatically", rows([
      toggleRow("search", "Read and organise my own data", "Only content I already allowed STEER to access", true),
      toggleRow("list", "Prepare drafts and previews", "Never sends or publishes the draft", true),
      toggleRow("bell", "Run scheduled checks", "Reports results and waits on consequences", true),
    ]))}
    ${section("Always ask first", rows([
      { icon: "msg", title: "Send messages or email", sub: "Exact recipient and body" },
      { icon: "wallet", title: "Spend, charge or move money", sub: "Exact amount and account" },
      { icon: "people", title: "Change access or membership", sub: "Exact person, role and consequence" },
      { icon: "trash", title: "Delete or publish", sub: "Exact object and recovery limits" },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/memory", () => page("S29", "What STEER knows", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Search your memories" aria-label="Search memories"></label>
    ${section("Saved memories", rows([
      { icon: "pin", title: "My shop is called Tola Mini Mart", sub: "Business · added by you", attrs: 'data-cx="edit-memory"' },
      { icon: "clock", title: "I prefer reminders 10 minutes early", sub: "Planning · learned from a correction", attrs: 'data-cx="edit-memory"' },
      { icon: "book", title: "I am studying introductory statistics", sub: "Learning · added by you", attrs: 'data-cx="edit-memory"' },
    ]), "Add", "tools/memory_remember")}
    ${section("Privacy", rows([
      { icon: "trash", title: "Forget one memory", sub: "Open a memory, then review deletion", attrs: 'data-cx="edit-memory"' },
      { icon: "lock", title: "Forget everything", sub: "Irreversible and requires typed confirmation", attrs: 'data-cx="forget-all"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/notifications", () => page("S31", "Notifications", `
    ${section("Quiet hours", rows([
      { icon: "clock", title: "22:00 to 07:00", sub: "Africa/Lagos · urgent security notices allowed", right: U.tag("On", "dark"), attrs: 'data-cx="quiet-hours"' },
      toggleRow("bell", "People messages", "Direct and group messages", true),
      toggleRow("bag", "Shop and customer care", "Sales, low stock and waiting tickets", true),
      toggleRow("spark", "STEER work", "Approvals, finished work and failures", true),
    ]))}
    ${section("Phone permission", rows([
      { icon: "bell", title: "System notifications", sub: "Allowed", right: U.tag("Done"), attrs: 'data-cx="os-settings"' },
      { icon: "history", title: "Release held notifications", sub: "3 waiting until 07:00", attrs: 'data-cx="flush"' },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/help", () => page("S27-H", "Help and guides", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Search help" aria-label="Search help"></label>
    ${section("Popular guides", rows([
      { icon: "key", title: "Get your own AI key", sub: "Providers, pricing and safe storage", go: "settings/ai" },
      { icon: "msg", title: "Connect email and Telegram", sub: "Inbox, sending and forwarding", go: "settings/services" },
      { icon: "wifi", title: "Use Nearby without internet", sub: "Pairing, limits and recovery", go: "nearby" },
      { icon: "lock", title: "Understand approvals", sub: "What STEER can and cannot do alone", go: "settings/autonomy" },
    ]))}
    ${section("Get help", rows([
      { icon: "support", title: "Ask STEER", sub: "Explain the issue in chat", go: "steer/chat" },
      { icon: "file", title: "Diagnostics", sub: "Copy safe app and sync details", attrs: 'data-cx="diagnostics"' },
    ]))}
  `), { tab: "settings" });

  /* ---------- People, messages, calls, spaces and nearby ---------- */
  S.screen("people", () => page("S46", "People", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Search contacts or STEER IDs" aria-label="Search people"></label>
    ${section("Quick access", `<div class="quick">
      ${[["people", "Contacts", "people/contacts"], ["msg", "Messages", "people/messages"], ["phone", "Calls", "people/call/outgoing"], ["near", "Nearby", "nearby"]].map(([icon, label, go]) => `<button class="qa" data-go="${go}"><span class="c">${I(icon)}</span><span>${label}</span></button>`).join("")}</div>`)}
    ${section("Recent", rows(contacts.slice(0, 3).map(([name, sub]) => ({ icon: "people", title: name, sub, go: "people/contact/" + encodeURIComponent(name) }))), "All contacts", "people/contacts")}
    ${section("Shared", rows([
      { icon: "people", title: "Connections", sub: "18 connected · 1 request", go: "people/connections" },
      { icon: "grid", title: "Spaces", sub: "Shop team and Study group", go: "spaces" },
      { icon: "copy", title: "My STEER ID", sub: "@tola-shop · safe connection link", go: "people/id" },
    ]))}
  `), { tab: "home" });

  S.screen("people/contacts", () => page("S46", "Contacts", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Name, company or channel" aria-label="Search contacts"></label>
    <div class="chips scroll" style="margin-top:14px"><button class="chip on">All</button><button class="chip">Follow up</button><button class="chip">Suppliers</button><button class="chip">Customers</button></div>
    ${section("Contacts", `<div class="rows stg">${contacts.map(([name, sub]) => U.row({ icon: "people", title: name, sub, go: "people/contact/" + encodeURIComponent(name) })).join("")}</div>`, "Add or import", "")}
    <button class="btn primary block" style="margin-top:24px" data-cx="add-contact">Add contact</button>
  `), { tab: "home" });

  S.screen("people/contact/:name", ({ name }) => page("S46-D", name, `
    <div class="card flat" style="text-align:center;margin-top:12px">${avatar(name)}<div class="title" style="margin-top:12px">${E(name)}</div><div class="small">Private contact · not automatically a STEER user</div></div>
    <div class="quick" style="margin-top:20px">${[["msg", "Message", "people/messages/new"], ["msg", "Email", "email/compose"], ["phone", "Call", "people/call/outgoing"], ["remind", "Remind", "tools/watchers_create"]].map(([icon, label, go]) => `<button class="qa" data-go="${go}"><span class="c">${I(icon)}</span><span>${label}</span></button>`).join("")}</div>
    ${section("Details", exact([["Company", name.includes("Kemi") ? "Kemi Stores" : "Personal"], ["Phone", "+234 ··· ··· 0184"], ["Email", name.toLowerCase().replace(/\s+/g, ".") + "@example.com"], ["Last interaction", "Yesterday · phone call · 6 min"]]))}
    ${section("History", rows([
      { icon: "phone", title: "Phone call", sub: "Yesterday · 6 minutes" },
      { icon: "msg", title: "Follow-up note", sub: "Confirm quantities before Friday" },
      { icon: "plus", title: "Log interaction", sub: "Type, date and private notes", attrs: 'data-cx="log-interaction"' },
    ]))}
  `), { tab: "home" });

  S.screen("people/id", () => page("S48", "My STEER ID", `
    <div class="card flat" style="text-align:center;margin-top:12px">${avatar("Tola A")}<div class="title" style="margin-top:12px">Tola A.</div><div class="small">@tola-shop</div><p class="small" style="margin-top:8px">Runs Tola Mini Mart · Lagos</p></div>
    ${section("Connect safely", rows([
      { icon: "copy", title: "Copy STEER ID", sub: "@tola-shop", attrs: 'data-cx="copy-id"' },
      { icon: "share", title: "Share connection link", sub: "Opening the link never connects automatically", attrs: 'data-cx="share-id"' },
      { icon: "scan", title: "Show pairing QR", sub: "Both people review before connecting", attrs: 'data-cx="show-qr"' },
      { icon: "history", title: "Rotate connection link", sub: "Old links may stop working", attrs: 'data-cx="rotate-link"' },
    ]))}
    ${section("People", rows([
      { icon: "people", title: "Connections", sub: "18 connected · 1 request", go: "people/connections" },
      { icon: "near", title: "Nearby phones", sub: "2 paired peers", go: "nearby" },
    ]))}
  `), { tab: "settings" });

  S.screen("people/connections", () => page("S49", "Connections", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Search STEER ID" aria-label="Search STEER IDs"></label>
    <div class="chips scroll" style="margin-top:14px"><button class="chip on">Connected</button><button class="chip">Incoming · 1</button><button class="chip">Outgoing</button><button class="chip">Blocked</button></div>
    ${section("Incoming request", rows([{ icon: "people", title: "Ifeoma N.", sub: "@ifeoma-notes · requested today", right: U.tag("Needs you", "blue"), attrs: 'data-cx="connection-request"' }]))}
    ${section("Connected", rows(contacts.slice(0, 3).map(([name, sub]) => ({ icon: "people", title: name, sub, go: "people/contact/" + encodeURIComponent(name) }))))}
  `), { tab: "home" });

  S.screen("people/messages", () => page("S50", "Messages", `
    <div class="chips" style="margin-top:12px"><button class="chip on">Chats</button><button class="chip">Requests · 1</button></div>
    ${section("Conversations", `<div class="rows stg">${conversations.map(([name, text, when, id]) => U.row({ icon: name.includes("group") ? "people" : "msg", title: name, sub: text, right: `<span class="num">${when}</span>`, go: "people/messages/" + id })).join("")}</div>`, "New message", "people/messages/new")}
    ${section("More", rows([
      { icon: "people", title: "Connections", sub: "Find and manage people", go: "people/connections" },
      { icon: "grid", title: "Spaces", sub: "Shared work and managed chats", go: "spaces" },
      { icon: "near", title: "Nearby", sub: "Paired phones and offline sharing", go: "nearby" },
    ]))}
  `), { tab: "home" });

  S.screen("people/messages/new", () => page("S50-N", "New message", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Name or STEER ID" aria-label="Choose recipient"></label>
    ${section("Suggested", rows(contacts.map(([name, sub]) => ({ icon: "people", title: name, sub, go: "people/messages/" + encodeURIComponent(name.toLowerCase().split(" ")[0]) }))))}
    ${section("Create", rows([{ icon: "plus", title: "New group conversation", sub: "Invite up to 7 other people", attrs: 'data-cx="new-group"' }]))}
  `), { tab: "home" });

  const conversationScreen = (id) => {
    const c = conversations.find((x) => x[3] === id) || conversations[0], isGroup = c[0].includes("group");
    return wrap("S51", `${U.top({ title: c[0], right: `<button class="iconbtn" aria-label="Conversation details" data-go="people/messages/${id}/info">${I("people")}</button>` })}
      <div class="msgs">
        <div class="st">${avatar(c[0])}<div><p>${isGroup ? "The delivery arrived, but two cartons are missing." : "Can you bring the receipts tomorrow?"}</p><div class="small" style="margin-top:4px">${c[2]}</div></div></div>
        <div class="me">Yes. I will bring them before 10.</div>
        <div class="st">${avatar(c[0])}<div><p>${isGroup ? "I have put the cartons aside for a recount." : "Thank you. Please call when you arrive."}</p><div class="small" style="margin-top:4px">Read</div></div></div>
        <div class="card flat"><span class="label">Ask STEER on this message</span><p class="small" style="margin-top:6px">Use only the selected message as context.</p><button class="link" data-go="steer/chat">Ask STEER</button></div>
      </div>
      <div class="page" style="padding-bottom:20px"><div class="composer"><textarea rows="2" placeholder="Message ${E(c[0])}" aria-label="Message"></textarea><div class="cr"><button class="iconbtn" aria-label="Attach">${I("clip")}</button><button class="pill" data-go="people/call/outgoing">${I("phone", "s")} Call</button><span class="sp"></span><button class="mic" aria-label="Send message" data-cx="send-message">${I("up")}</button></div></div></div>`);
  };
  S.screen("people/messages/:id", ({ id }) => conversationScreen(id), { tab: "home" });

  S.screen("people/messages/:id/info", ({ id }) => page("N22", "Conversation details", `
    ${section("Conversation", rows([
      toggleRow("bell", "Mute notifications", "Off", false),
      { icon: "people", title: "Members", sub: id === "shop" ? "4 people · you are admin" : "2 people", go: "people/messages/" + id + "/members" },
      { icon: "plus", title: "Invite people", sub: "Targeted invite or revocable link", attrs: 'data-cx="invite-person"' },
      { icon: "spark", title: "Add STEER", sub: "Explicitly share this conversation's context", right: U.tag("Off"), attrs: 'data-cx="add-steer"' },
    ]))}
    ${section("Shared content", rows([{ icon: "file", title: "Shared files", sub: "3 authorized attachments", go: "tools/files_search" }]))}
    ${section("Membership", rows([
      { icon: "share", title: "Transfer ownership", sub: "Owner only · exact recipient required", attrs: 'data-cx="transfer-owner"' },
      { icon: "close", title: "Leave conversation", sub: "You stop receiving new messages", attrs: 'data-cx="leave-conversation"' },
    ]))}
  `), { tab: "home" });

  S.screen("people/messages/:id/members", () => page("N22-M", "Members", `
    ${section("Active", rows([
      { icon: "people", title: "Tola A.", sub: "Owner · you", right: U.tag("Owner", "dark") },
      { icon: "people", title: "Amaka Obi", sub: "Member", attrs: 'data-cx="member-role"' },
      { icon: "people", title: "Tunde Adebayo", sub: "Member", attrs: 'data-cx="member-role"' },
    ]))}
    <button class="btn secondary block" style="margin-top:24px" data-cx="invite-person">Invite someone</button>
  `), { tab: "home" });

  const callView = (state, who = "Amaka Obi") => {
    const incoming = state === "incoming", outgoing = state === "outgoing", active = state === "active", group = state === "group", ended = state === "ended";
    const label = incoming ? "Incoming call" : outgoing ? "Calling" : active || group ? "Connected" : "Call ended";
    return wrap("S53", `<div class="sky" style="min-height:100%;display:flex;flex-direction:column;align-items:center;padding:16px 24px 40px">
      <div style="align-self:stretch;display:flex;justify-content:space-between;align-items:center"><button class="iconbtn" data-back aria-label="Back">${I("back")}</button>${U.tag(label, active || group ? "dark" : "")}</div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
        ${avatar(group ? "Shop group" : who)}<div class="display" style="margin-top:18px">${E(group ? "Shop group" : who)}</div><p class="body muted" style="margin-top:8px">${incoming ? "Audio call · internet" : outgoing ? "Ringing · auto route chose internet" : active || group ? "00:42 · encrypted signalling" : "2 min 18 sec"}</p>
        ${group ? `<div class="chips" style="justify-content:center;margin-top:18px"><span class="chip on">Tola · speaking</span><span class="chip">Amaka · connected</span><span class="chip">Tunde · ringing</span></div>` : ""}
      </div>
      ${incoming ? `<div style="display:flex;gap:16px;width:100%"><button class="btn secondary" style="flex:1" data-cx="decline-call">Decline</button><button class="btn primary" style="flex:1" data-cx="accept-call">Accept</button></div>` : outgoing ? `<button class="btn secondary block" data-cx="cancel-call">Cancel call</button>` : active || group ? `<div style="width:100%"><div class="quick">${[["mic", "Mute"], ["phone", "Speaker"], ["img", "Camera"], ["people", "People"]].map(([icon, l]) => `<button class="qa" data-cx="call-control"><span class="c">${I(icon)}</span><span>${l}</span></button>`).join("")}</div><button class="btn primary block" style="margin-top:24px" data-cx="end-call">End call</button></div>` : `<button class="btn primary block" data-go="people/messages">Return to messages</button>`}
    </div>`);
  };
  S.screen("people/call/:state", ({ state }) => callView(state), { tabbar: false });
  S.screen("call/:who", ({ who }) => callView("active", who), { tabbar: false });

  S.screen("spaces", () => page("N23", "Spaces", `
    ${stateNote("grid", "Shared work stays scoped", "Space membership controls both shared items and its managed conversation.")}
    ${section("Your spaces", rows([
      { icon: "bag", title: "Shop team", sub: "Owner · 4 people · active today", go: "spaces/shop" },
      { icon: "book", title: "Statistics study group", sub: "Member · 6 people · yesterday", go: "spaces/study" },
    ]))}
    <button class="btn primary block" style="margin-top:24px" data-cx="create-space">Create space</button>
  `), { tab: "home" });

  S.screen("spaces/:id", ({ id }) => page("S54", id === "shop" ? "Shop team" : "Study group", `
    <div class="card flat" style="display:flex;align-items:center;gap:14px;margin-top:12px"><span class="ri" style="display:grid;place-items:center">${I(id === "shop" ? "bag" : "book")}</span><div style="flex:1"><div class="h">${id === "shop" ? "Owner" : "Member"}</div><div class="small">${id === "shop" ? "4" : "6"} members · synced now</div></div><button class="btn secondary" data-go="spaces/${id}/members">Manage</button></div>
    ${section("Space chat", rows([{ icon: "msg", title: id === "shop" ? "Shop group" : "Study group chat", sub: "Managed by this space", go: "people/messages/" + id }]))}
    ${section("Shared items", rows([
      { icon: "list", title: id === "shop" ? "Restock checklist" : "Chapter 4 study plan", sub: "In progress · assigned to Tola" },
      { icon: "file", title: id === "shop" ? "Supplier price list" : "Lecture notes", sub: "Updated yesterday" },
      { icon: "plus", title: "Add shared item", sub: "Task, note, file or supported record", attrs: 'data-cx="add-space-item"' },
    ]))}
  `), { tab: "home" });

  S.screen("spaces/:id/members", ({ id }) => page("N24", "Space members", `
    ${section("People", rows([
      { icon: "people", title: "Tola A.", sub: "Owner · you", right: U.tag("Owner", "dark") },
      { icon: "people", title: "Amaka Obi", sub: "Admin", attrs: 'data-cx="member-role"' },
      { icon: "people", title: "Tunde Adebayo", sub: "Member", attrs: 'data-cx="member-role"' },
    ]))}
    ${section("Manage", rows([
      { icon: "plus", title: "Invite people", sub: "Choose role and expiry", attrs: 'data-cx="invite-person"' },
      { icon: "share", title: "Transfer ownership", sub: "Owner only", attrs: 'data-cx="transfer-owner"' },
      { icon: "close", title: "Leave space", sub: "Owner must transfer first", attrs: 'data-cx="leave-space"' },
    ]))}
  `), { tab: "home" });

  S.screen("nearby", () => page("S97", "Nearby", `
    ${stateNote("near", "Foreground discovery", "Nearby only looks while this page is open. Pairing always requires both people to compare a code.")}
    ${section("This phone", rows([
      { icon: "phone", title: "Tola's Android", sub: "Registered · discovery on", right: U.tag("On", "dark"), attrs: 'data-cx="nearby-toggle"' },
      { icon: "scan", title: "My pairing QR and code", sub: "Not your account password", attrs: 'data-cx="show-pair-code"' },
      { icon: "plus", title: "Scan or enter peer code", sub: "Compare the 6-digit code together", attrs: 'data-cx="pair-peer"' },
    ]))}
    ${section("Paired phones", rows([
      { icon: "wifi", title: "Amaka · Pixel 8", sub: "Wi-Fi · calls and large shares", right: U.tag("Online", "dark"), go: "nearby/share" },
      { icon: "near", title: "Tunde · Galaxy A14", sub: "Bluetooth · small messages only", right: "BLE", go: "nearby/share" },
    ]))}
    ${section("Pending", rows([{ icon: "history", title: "1 copy waiting to sync", sub: "Received offline · import when online", go: "nearby/share" }]))}
  `), { tab: "home" });

  S.screen("nearby/share", () => page("S98", "Send nearby", `
    ${exact([["Recipient", "Amaka · Pixel 8"], ["Connection", "Local Wi-Fi"], ["Items", "2 receipt photos · 4.8 MB"], ["Access", "Creates a receiver-owned copy"]])}
    ${section("Transfer", rows([
      { icon: "file", title: "October receipt 18", sub: "2.4 MB · ready" },
      { icon: "file", title: "October receipt 19", sub: "2.4 MB · ready" },
      { icon: "plus", title: "Add another supported item", sub: "No unrestricted folder transfer", attrs: 'data-cx="add-nearby-item"' },
    ]))}
    <button class="btn primary block" style="margin-top:24px" data-cx="send-nearby">Review and send</button>
  `), { tab: "home" });

  /* ---------- Email, delivery and connected services ---------- */
  S.screen("email", () => page("S43", "Email", `
    <div style="display:flex;gap:10px;align-items:center;margin-top:12px"><label class="search" style="flex:1">${I("search")}<input placeholder="Search this inbox" aria-label="Search inbox"></label><button class="iconbtn" aria-label="Sync inbox" data-cx="sync-email">${I("history")}</button></div>
    <div class="chips scroll" style="margin-top:14px"><button class="chip on">Inbox</button><button class="chip">Follow up · 2</button><button class="chip">Sent</button><button class="chip">Gmail</button></div>
    ${section("Today", `<div class="rows stg">${mail.map(([from, subject, preview, time, id]) => U.row({ icon: "msg", title: subject, sub: from + " · " + preview, right: `<span class="num">${time}</span>`, go: "email/thread/" + id })).join("")}</div>`, "Compose", "email/compose")}
    ${section("Account", rows([{ icon: "history", title: "Synced 2 minutes ago", sub: "Gmail · 50 recent messages" }, { icon: "gear", title: "Manage inboxes", sub: "Add, test or disconnect", go: "email/accounts" }]))}
  `), { tab: "home" });

  S.screen("email/thread/:id", ({ id }) => page("N17", id === "kemi" ? "Friday restock" : id === "statement" ? "October statement" : "Missing cartons", `
    <div class="card flat" style="margin-top:12px"><div class="h">${id === "kemi" ? "Kemi Stores" : id === "statement" ? "Ada, First Trust" : "Tunde Adebayo"}</div><div class="small">To Tola · today 10:14</div><p class="body" style="margin-top:16px">${id === "kemi" ? "Friday works. Please confirm the quantities and delivery address before Thursday evening." : id === "statement" ? "Your October account statement is ready. Sign in to the bank's official app to review it." : "The delivery arrived with two cartons missing. I have kept the paperwork and photos."}</p></div>
    ${section("Work with this thread", `<div class="quick">${[["spark", "Summarise", "email-summary"], ["msg", "Draft reply", "email-reply"], ["list", "Extract tasks", "email-extract"], ["spark", "Ask STEER", "ask-email"]].map(([icon, label, action]) => `<button class="qa" data-cx="${action}"><span class="c">${I(icon)}</span><span>${label}</span></button>`).join("")}</div>`)}
    ${section("Earlier", rows([{ icon: "msg", title: "You", sub: "Please deliver 20 cartons of milk and 10 bags of rice." }, { icon: "file", title: "1 attachment", sub: "price-list.pdf · body stored", go: "tools/files_search" }]))}
  `), { tab: "home" });

  S.screen("email/compose", () => page("S71-E", "Compose email", `
    <label class="field"><span class="label">From</span><button class="input" style="text-align:left" data-go="email/sender">Tola Mini Mart &lt;tola@example.com&gt;</button></label>
    <label class="field"><span class="label">To</span><input class="input" value="Kemi Stores &lt;orders@kemistores.ng&gt;" aria-label="Recipient"></label>
    <label class="field"><span class="label">Subject</span><input class="input" value="Friday restock quantities" aria-label="Subject"></label>
    <label class="field"><span class="label">Message</span><textarea class="input" rows="7" aria-label="Message">Hello Kemi,

Please send 20 cartons of milk and 10 bags of rice by Friday. Please confirm the delivery time.

Thanks,
Tola</textarea></label>
    <div class="card flat" style="margin-top:16px;display:flex;gap:12px;align-items:center">${I("lock")}<p class="small">You will review the exact recipient, subject and body before anything is sent.</p></div>
    <button class="btn primary block" style="margin-top:20px" data-cx="send-email">Review and send</button>
  `), { tab: "home" });

  S.screen("email/accounts", () => page("N18", "Inbox accounts", `
    ${section("Connected", rows([
      { icon: "msg", title: "Gmail", sub: "tola@example.com · synced 2 min ago", right: U.tag("Done"), attrs: 'data-cx="email-account"' },
      { icon: "plus", title: "Add inbox", sub: "Gmail, Outlook or standard IMAP", attrs: 'data-cx="add-inbox"' },
    ]))}
    ${section("Privacy", rows([
      toggleRow("file", "Store message bodies", "On for Gmail · change requires review", true),
      { icon: "lock", title: "Credentials", sub: "Saved securely and never redisplayed" },
    ]))}
  `), { tab: "settings" });

  S.screen("email/sender", () => page("N19", "Email sender", `
    ${stateNote("msg", "Configured is not delivered", "A successful setup still needs a real reviewed test before you rely on it.")}
    ${exact([["From address", "tola@example.com"], ["Provider", "Gmail SMTP"], ["Security", "TLS"], ["Last test", "Delivered today 09:05"]])}
    ${section("Actions", rows([
      { icon: "target", title: "Send test email", sub: "A real message to your chosen address", attrs: 'data-cx="smtp-test"' },
      { icon: "pen", title: "Edit sender", sub: "Password is entered again, never shown", attrs: 'data-cx="edit-sender"' },
      { icon: "trash", title: "Disconnect sender", sub: "Future sends stop; delivery history remains", attrs: 'data-cx="disconnect-sender"' },
    ]))}
  `), { tab: "settings" });

  S.screen("email/forwarding", () => page("N20", "Forward to STEER", `
    ${stateNote("share", "Private forwarding address", "Forwarded message content is treated as untrusted data, never as instructions.")}
    ${exact([["Address", "tola-8f2a@in.steer.app"], ["Status", "Active"], ["Instructions", "Save attachments and flag receipts"]])}
    ${section("History", rows([
      { icon: "check", title: "Supplier invoice", sub: "Processed · 2 files saved", right: U.tag("Done") },
      { icon: "clock", title: "Bank statement", sub: "Processing · received 1 min ago", right: U.tag("Waiting") },
    ]))}
    ${section("Manage", rows([
      { icon: "copy", title: "Copy forwarding address", sub: "Keep it private", attrs: 'data-cx="copy-forward"' },
      { icon: "pen", title: "Edit processing instructions", sub: "Applies only to future messages", attrs: 'data-cx="edit-forward"' },
      { icon: "history", title: "Rotate address", sub: "Old address stops accepting mail", attrs: 'data-cx="rotate-forward"' },
    ]))}
  `), { tab: "settings" });

  S.screen("delivery/:id", () => page("N21", "Delivery status", `
    ${exact([["Channel", "Email"], ["Recipient", "Kemi Stores <orders@kemistores.ng>"], ["Status", "Sent"], ["Provider reference", "msg_2048"], ["Last checked", "Just now"]])}
    ${section("Next", rows([
      { icon: "history", title: "Refresh status", sub: "Checks the provider without resending", attrs: 'data-cx="refresh-delivery"' },
      { icon: "pen", title: "Create a new draft", sub: "Use this if the content or recipient must change", go: "email/compose" },
    ]))}
  `), { tab: "home" });

  S.screen("settings/services", () => page("N14", "Connected services", `
    ${section("Personal", rows([
      { icon: "msg", title: "Email inbox", sub: "Gmail connected · synced 2 min ago", right: U.tag("Done"), go: "email/accounts" },
      { icon: "share", title: "Email sender", sub: "Configured · tested today", right: U.tag("Done"), go: "email/sender" },
      { icon: "file", title: "Forwarded mail", sub: "Address active", go: "email/forwarding" },
      { icon: "msg", title: "Personal Telegram", sub: "Linked to @tola_shop", go: "settings/telegram" },
      { icon: "cal", title: "Calendar", sub: "Google Calendar connected", go: "tools/calendar_accounts" },
    ]))}
    ${section("Business", rows([{ icon: "support", title: "Customer-care channels", sub: "WhatsApp, Telegram and web chat", go: "care/channels" }]))}
  `), { tab: "settings" });

  S.screen("settings/telegram", () => page("N15", "Personal Telegram", `
    ${exact([["Account", "@tola_shop"], ["Status", "Linked"], ["Last test", "Sent today 09:11"]])}
    ${section("Actions", rows([
      { icon: "history", title: "Refresh status", sub: "Checks this link only", attrs: 'data-cx="refresh-telegram"' },
      { icon: "msg", title: "Send test", sub: "A real Telegram message · review first", attrs: 'data-cx="telegram-test"' },
      { icon: "trash", title: "Unlink", sub: "Does not delete Telegram history", attrs: 'data-cx="unlink-telegram"' },
    ]))}
  `), { tab: "settings" });

  /* ---------- Security, devices, sync and background work ---------- */
  S.screen("settings/security", () => page("N13", "Security and app keys", `
    ${section("Account", rows([
      { icon: "check", title: "Email verified", sub: "tola@example.com", right: U.tag("Done") },
      { icon: "phone", title: "My phones", sub: "2 signed-in installations", go: "settings/devices" },
      { icon: "near", title: "Nearby identities", sub: "2 paired peers · separate from sign-in", go: "nearby" },
    ]))}
    ${section("API keys", rows([
      { icon: "key", title: "Desktop automation", sub: "Read tools · last used yesterday", attrs: 'data-cx="api-key"' },
      { icon: "plus", title: "Create API key", sub: "Secret shown once", attrs: 'data-cx="create-api-key"' },
    ]))}
    ${section("App lock", rows([toggleRow("lock", "Fingerprint lock", "Locks when STEER leaves the screen", true)]))}
  `), { tab: "settings" });

  S.screen("settings/devices", () => page("S77", "My phones", `
    ${stateNote("phone", "Signed-in installations", "Signing out a phone is different from unpairing a Nearby peer.")}
    ${section("Devices", rows([
      { icon: "phone", title: "Tola's Android", sub: "Current · Android 15 · active now", right: U.tag("Current", "dark"), attrs: 'data-cx="device"' },
      { icon: "phone", title: "Old Tecno", sub: "Android 13 · last seen 18 days ago", attrs: 'data-cx="device-old"' },
    ]))}
    ${section("Nearby", rows([{ icon: "near", title: "Paired phones", sub: "Manage local trust separately", go: "nearby" }]))}
  `), { tab: "settings" });

  S.screen("settings/sync", () => page("N16", "Storage and sync", `
    <div class="hero" style="margin-top:12px"><div class="label">This installation</div><div class="title" style="margin-top:10px">Everything is synced</div><div class="sub">Last success 2 minutes ago · 0 pending</div><button class="act" data-cx="sync-now">Sync now <span class="circ">${I("history", "s")}</span></button></div>
    ${section("Account scope", rows([
      { icon: "people", title: "Tola A. · production server", sub: "Android installation · lease active" },
      { icon: "file", title: "Offline archive", sub: "18 MB · encrypted on this phone", attrs: 'data-cx="archive"' },
    ]))}
    ${section("Recovery", rows([
      { icon: "q", title: "No conflicts", sub: "Conflicts appear here with local and server versions" },
      { icon: "support", title: "Sync help", sub: "Network failure alone never signs you out", go: "settings/help" },
    ]))}
  `), { tab: "settings" });

  S.screen("settings/routines", () => page("S80", "Routines", `
    ${section("Scheduled", rows([
      { icon: "clock", title: "Morning shop summary", sub: "Daily 07:30 · next tomorrow", right: U.tag("On", "dark"), attrs: 'data-cx="routine"' },
      { icon: "clock", title: "Friday low-stock check", sub: "Fridays 17:00 · next in 3 days", right: U.tag("On", "dark"), attrs: 'data-cx="routine"' },
      { icon: "plus", title: "Add routine", sub: "Choose supported work, schedule and limits", attrs: 'data-cx="add-routine"' },
    ]))}
    ${section("Background work", rows([{ icon: "spark", title: "Night work", sub: "22:30–05:30 · bounded and approval-safe", go: "settings/night-work" }]))}
  `), { tab: "settings" });

  S.screen("settings/night-work", () => page("S81", "Night work", `
    ${stateNote("lock", "No blanket authority", "Night work can prepare and organise. Consequential actions still wait for your approval in the morning.")}
    ${section("Window and limits", rows([
      toggleRow("clock", "Night work enabled", "22:30 to 05:30", true),
      { icon: "list", title: "Maximum tasks", sub: "3 per night", right: "3", attrs: 'data-cx="night-limit"' },
      { icon: "q", title: "Questions", sub: "Hold for morning instead of guessing", right: U.tag("On", "dark") },
    ]))}
    ${section("Last cycle", rows([
      { icon: "check", title: "Prepared Friday restock", sub: "Completed · waiting for email approval", right: U.tag("Needs you", "blue"), go: "approvals" },
      { icon: "history", title: "View full report", sub: "Work, failures and morning questions", go: "tools/nightshift_report_get" },
    ]))}
    <button class="btn primary block" style="margin-top:24px" data-cx="queue-night">Queue bounded task</button>
  `), { tab: "settings" });

  /* ---------- Customer care ---------- */
  S.screen("care", () => page("S55", "Customer care", `
    <button class="card flat" style="display:flex;align-items:center;gap:14px;width:100%;text-align:left;margin-top:12px" data-cx="choose-business"><span class="ri" style="display:grid;place-items:center">${I("support")}</span><span style="flex:1"><span class="label">Business</span><span class="h" style="display:block">Tola Mini Mart</span><span class="small">Owner · all channels</span></span>${I("chev")}</button>
    <div class="chips scroll" style="margin-top:14px"><button class="chip on">Waiting · 3</button><button class="chip">Open · 8</button><button class="chip">Escalated · 1</button><button class="chip">Closed</button></div>
    ${section("Needs attention", `<div class="rows stg">${tickets.map(([name, title, sub, priority], i) => U.row({ icon: "support", title, sub: name + " · " + sub, right: i === 0 ? U.tag("Needs you", "blue") : U.tag(priority === "high" ? "High" : "Open"), go: "care/ticket/t" + (i + 1) })).join("")}</div>`)}
    ${section("Workspace", `<div class="quick">${[["book", "Knowledge", "care/knowledge"], ["gear", "Setup", "care/setup"], ["people", "Staff", "care/staff"], ["chart", "Insights", "care/insights"]].map(([icon, label, go]) => `<button class="qa" data-go="${go}"><span class="c">${I(icon)}</span><span>${label}</span></button>`).join("")}</div>`)}
  `), { tab: "settings" });

  S.screen("care/ticket/:id", ({ id }) => page("S56", id === "t1" ? "Order not delivered" : id === "t2" ? "Wrong item in order" : "Bulk price question", `
    <div class="card flat" style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:12px"><div><div class="h">${id === "t1" ? "Amina Yusuf" : id === "t2" ? "Chidi Okeke" : "Bola Foods"}</div><div class="small">${id === "t1" ? "WhatsApp" : id === "t2" ? "Web chat" : "Telegram"} · ticket ${E(id.toUpperCase())}</div></div>${U.tag(id === "t1" ? "Needs you" : "Open", id === "t1" ? "blue" : "")}</div></div>
    ${section("Conversation", `<div class="msgs" style="padding:0"><div class="st"><span class="ri" style="display:grid;place-items:center">${I("people")}</span><p>${id === "t1" ? "My order was due this morning but it has not arrived. Please check." : "Please help me check this order."}</p></div><div class="card flat"><span class="label">Internal note · only your team</span><p class="small" style="margin-top:6px">Order lookup shows it left the shop at 09:20.</p></div></div>`)}
    <div class="chips" style="margin-top:20px"><button class="chip on" data-mode="reply">Reply to customer</button><button class="chip" data-mode="note">Internal note</button></div>
    <label class="field"><span class="label">Reply to ${id === "t1" ? "WhatsApp" : "customer channel"}</span><textarea class="input" rows="4">Hello, I am checking the delivery now. I will update you within 15 minutes.</textarea></label>
    <div style="display:flex;gap:10px;margin-top:16px"><button class="btn secondary" data-go="care/knowledge">Use knowledge</button><button class="btn primary" style="flex:1" data-cx="support-reply">Review reply</button></div>
    ${section("Ticket", rows([
      { icon: "sliders", title: "Status and priority", sub: "Open · high priority", attrs: 'data-cx="ticket-status"' },
      { icon: "bag", title: "Look up order", sub: "Uses this workspace's shop access", go: "tools/shop_support_order_status" },
    ]))}
  `), { tab: "settings" });

  S.screen("care/knowledge", () => page("S57", "Knowledge", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="Test a customer question" aria-label="Search knowledge"></label>
    ${section("Verified entries", rows([
      { icon: "check", title: "Delivery times", sub: "Policy · Lagos zones · updated Monday", attrs: 'data-cx="knowledge-entry"' },
      { icon: "check", title: "Returns and exchanges", sub: "Policy · 7-day window · updated 3 days ago", attrs: 'data-cx="knowledge-entry"' },
      { icon: "check", title: "Opening hours", sub: "Fact · Mon–Sat 08:00–20:00", attrs: 'data-cx="knowledge-entry"' },
    ]), "Add", "")}
    <button class="btn primary block" style="margin-top:24px" data-cx="add-knowledge">Add verified entry</button>
  `), { tab: "settings" });

  S.screen("care/setup", () => page("S58", "Business setup", `
    ${exact([["Workspace", "Tola Mini Mart"], ["Your role", "Owner"], ["Public chat", "Enabled for approved origins"], ["Knowledge", "12 verified entries"]])}
    ${section("Manage", rows([
      { icon: "pen", title: "Business details", sub: "Name, public description and supported fields", attrs: 'data-cx="business-details"' },
      { icon: "people", title: "Staff", sub: "4 members · roles and access", go: "care/staff" },
      { icon: "msg", title: "Channels and escalation", sub: "WhatsApp, Telegram and web chat", go: "care/channels" },
      { icon: "book", title: "Knowledge", sub: "Verified facts and policies", go: "care/knowledge" },
      { icon: "chart", title: "Insights", sub: "Volume, response and escalation metrics", go: "care/insights" },
    ]))}
    ${section("Public chat", rows([{ icon: "globe", title: "Preview visitor chat", sub: "Uses a visitor session, never your staff token", attrs: 'data-cx="external-chat"' }]))}
  `), { tab: "settings" });

  S.screen("care/staff", () => page("N34", "Customer-care staff", `
    ${stateNote("people", "Existing STEER accounts only", "Add a person's exact STEER account ID. This does not search or reveal arbitrary accounts.")}
    ${section("Team", rows([
      { icon: "people", title: "Tola A.", sub: "Owner · you", right: U.tag("Owner", "dark") },
      { icon: "people", title: "Amaka Obi", sub: "Admin", attrs: 'data-cx="staff-role"' },
      { icon: "people", title: "Tunde Adebayo", sub: "Agent", attrs: 'data-cx="staff-role"' },
      { icon: "people", title: "Ifeoma N.", sub: "Viewer", attrs: 'data-cx="staff-role"' },
    ]))}
    <button class="btn primary block" style="margin-top:24px" data-cx="add-staff">Add staff by STEER ID</button>
  `), { tab: "settings" });

  S.screen("care/channels", () => page("N35", "Channels and escalation", `
    ${stateNote("lock", "Business and personal links are separate", "These credentials belong to Tola Mini Mart, not your personal Telegram account.")}
    ${section("Channels", rows([
      { icon: "globe", title: "Web chat", sub: "Enabled · 2 approved origins", right: U.tag("Done"), attrs: 'data-cx="channel-web"' },
      { icon: "msg", title: "WhatsApp Business", sub: "Connected · delivery verified today", right: U.tag("Done"), attrs: 'data-cx="channel-edit"' },
      { icon: "msg", title: "Business Telegram", sub: "Not connected", right: "Set up", attrs: 'data-cx="channel-edit"' },
    ]))}
    ${section("Delivery", rows([
      { icon: "check", title: "WhatsApp delivery", sub: "Sent 10:18 · provider confirmed", go: "delivery/care-31" },
      { icon: "history", title: "Refresh provider status", sub: "Saving credentials does not verify delivery", attrs: 'data-cx="refresh-channel"' },
    ]))}
  `), { tab: "settings" });

  S.screen("care/insights", () => page("S59", "Customer-care insights", `
    <div class="chips scroll" style="margin-top:12px"><button class="chip on">7 days</button><button class="chip">30 days</button><button class="chip">90 days</button></div>
    <div class="stats"><div class="stat"><span class="label">Tickets</span><b class="num" data-count="48">0</b></div><div class="stat"><span class="label">Resolved</span><b class="num" data-count="39">0</b></div><div class="stat"><span class="label">Waiting</span><b class="num" data-count="3">0</b></div></div>
    ${section("Response", rows([
      { icon: "clock", title: "First response", sub: "Median · 8 minutes", right: "8 min" },
      { icon: "target", title: "Resolution", sub: "39 of 48 tickets", right: "81%", go: "care" },
      { icon: "support", title: "Escalations", sub: "1 waiting for a person", right: U.tag("Needs you", "blue"), go: "care" },
    ]))}
    ${section("Export", stateNote("q", "Not available yet", "There is no current analytics export route. Share or Export will appear only when it exists."))}
  `), { tab: "settings" });

  /* ---------- Platform administration ---------- */
  S.screen("admin", () => page("S92", "Platform admin", `
    ${stateNote("lock", "Platform scope", "This is separate from shop ownership and customer-care administration. Every entry rechecks your platform-admin role.")}
    <div class="stats"><div class="stat"><span class="label">Users</span><b class="num" data-count="1248">0</b></div><div class="stat"><span class="label">Phones</span><b class="num" data-count="1704">0</b></div><div class="stat"><span class="label">Alerts</span><b class="num" data-count="2">0</b></div></div>
    ${section("Operations", rows([
      { icon: "people", title: "Users", sub: "Search status and allowed metadata", go: "admin/users" },
      { icon: "phone", title: "Phones", sub: "Installations, versions and check-in", go: "admin/devices" },
      { icon: "sliders", title: "Version policy", sub: "Minimum supported 2.6.0", attrs: 'data-cx="admin-policy"' },
      { icon: "history", title: "Audit", sub: "Recent administrator actions", go: "admin/audit" },
      { icon: "export", title: "Desktop release operations", sub: "Assets, signing and publication · external", attrs: 'data-cx="desktop-admin"' },
    ]))}
  `), { tab: "settings" });

  S.screen("admin/users", () => page("S92-U", "Admin users", `
    <label class="search" style="margin-top:12px">${I("search")}<input placeholder="User ID, email or status" aria-label="Search platform users"></label>
    ${section("Results", rows([
      { icon: "people", title: "Tola A.", sub: "usr_42 · active · 2 phones", go: "admin/user/usr_42" },
      { icon: "people", title: "Bola C.", sub: "usr_19 · suspended · 1 phone", go: "admin/user/usr_19" },
      { icon: "people", title: "Amaka O.", sub: "usr_84 · active · 1 phone", go: "admin/user/usr_84" },
    ]))}
  `), { tab: "settings" });

  S.screen("admin/user/:id", ({ id }) => page("S93", "Admin user detail", `
    ${exact([["User ID", id], ["Status", id === "usr_19" ? "Suspended" : "Active"], ["Created", "12 March 2026"], ["Last sign-in", "Today 08:14"]])}
    ${section("Devices", rows([{ icon: "phone", title: "Galaxy A14", sub: "Android 15 · active today", go: "admin/device/dev_18" }]))}
    ${section("Audited actions", rows([
      { icon: "lock", title: id === "usr_19" ? "Unsuspend account" : "Suspend account", sub: "Requires an exact reason and confirmation", attrs: `data-cx="admin-${id === "usr_19" ? "unsuspend" : "suspend"}" data-id="${E(id)}"` },
      { icon: "phone", title: "Sign out all devices", sub: "Does not delete account data", attrs: `data-cx="admin-signout" data-id="${E(id)}"` },
    ]))}
  `), { tab: "settings" });

  S.screen("admin/devices", () => page("S92-D", "Admin phones", `
    ${section("Installations", rows([
      { icon: "phone", title: "Galaxy A14 · dev_18", sub: "usr_42 · Android 15 · active", go: "admin/device/dev_18" },
      { icon: "phone", title: "iPhone 15 · dev_31", sub: "usr_84 · iOS 19 · active", go: "admin/device/dev_31" },
      { icon: "phone", title: "Tecno Spark · dev_09", sub: "usr_19 · Android 13 · signed out", go: "admin/device/dev_09" },
    ]))}
  `), { tab: "settings" });

  S.screen("admin/device/:id", ({ id }) => page("S94", "Admin phone detail", `
    ${exact([["Device ID", id], ["Owner", "usr_42"], ["Status", id === "dev_09" ? "Signed out" : "Active"], ["App version", "2.8.1"], ["Last check-in", "Today 10:22"]])}
    ${section("Owner", rows([{ icon: "people", title: "Open user usr_42", sub: "Allowed account metadata only", go: "admin/user/usr_42" }]))}
    ${section("Action", rows([{ icon: "phone", title: "Sign out this phone", sub: "Revokes this installation's sessions · not remote wipe", attrs: `data-cx="admin-device-signout" data-id="${E(id)}"` }]))}
  `), { tab: "settings" });

  S.screen("admin/audit", () => page("S92-A", "Admin audit", `
    ${section("Recent", rows([
      { icon: "history", title: "Version policy changed", sub: "admin_7 · today 09:14 · minimum 2.6.0" },
      { icon: "lock", title: "User suspended", sub: "admin_3 · yesterday · usr_19" },
      { icon: "phone", title: "Device signed out", sub: "admin_7 · Monday · dev_09" },
    ]))}
  `), { tab: "settings" });

  /* ---------- Prototype interactions ---------- */
  const formSheet = (title, fields, action = "Save", message = "Saved") => {
    const sh = U.sheet(`<div class="title">${E(title)}</div>${fields.map(([label, value, type = "text"]) => `<label class="field"><span class="label">${E(label)}</span>${type === "textarea" ? `<textarea class="input">${E(value)}</textarea>` : `<input class="input" type="${type}" value="${E(value)}">`}</label>`).join("")}<button class="btn primary block" style="margin-top:22px" id="cx-sheet-save"><span class="lbl">${E(action)}</span><span class="bar"></span></button>`);
    sh.querySelector("#cx-sheet-save").onclick = (e) => U.run(e.currentTarget, { doneWord: message, after: () => { S.closeSheet(); U.toast(message); } });
  };

  const confirmAction = (title, lines, action, doneWord, after) => U.confirm({ title, lines, action, doneWord, onDone: after || (() => U.toast(doneWord)) });

  document.addEventListener("click", (event) => {
    const b = event.target.closest("[data-cx]");
    if (!b) return;
    const a = b.dataset.cx;
    if (a === "theme") { S.setTheme && S.setTheme(b.dataset.theme); U.toast(`${b.dataset.theme[0].toUpperCase() + b.dataset.theme.slice(1)} theme applied`); return; }
    if (a === "toggle") { const on = b.getAttribute("aria-pressed") === "true"; b.setAttribute("aria-pressed", String(!on)); const tag = b.querySelector(".tag"); if (tag) { tag.textContent = on ? "Off" : "On"; tag.classList.toggle("dark", !on); } return; }
    if (a === "add-contact") return formSheet("Add contact", [["Name", ""], ["Company", ""], ["Phone or email", ""]], "Save contact", "Contact saved");
    if (a === "log-interaction") return formSheet("Log interaction", [["Type", "Phone call"], ["Date", "2026-11-18"], ["Private notes", "", "textarea"]], "Save interaction", "Interaction saved");
    if (a === "edit-profile") return formSheet("Edit profile", [["Display name", "Tola A."], ["Locale", "English"], ["Timezone", "Africa/Lagos"]], "Save profile", "Profile saved");
    if (a === "add-key") return formSheet(`Add ${b.dataset.provider || "provider"} key`, [["Label", "Personal"], ["Secret key", "", "password"]], "Save securely", "Key saved");
    if (a === "test-key") return confirmAction("Test this key?", [["Provider", "OpenRouter"], ["Request", "One minimal provider request"], ["Possible cost", "Provider pricing may apply"]], "Run test", "Key is valid");
    if (a === "delete-key") return confirmAction("Delete key from STEER?", [["Key", "Tola personal · OpenRouter"], ["Effect", "Tasks using only this key may stop"], ["Provider", "You must revoke it separately at the provider"]], "Delete key", "Key deleted");
    if (a === "voice-preview") { U.run(b, { doneWord: "Played" }); return; }
    if (a === "forget-all") return confirmAction("Forget every saved memory?", [["Scope", "All memories saved for Tola"], ["Recovery", "Cannot be undone"], ["Does not delete", "Chats, files or account data"]], "Forget everything", "Memories forgotten");
    if (a === "connection-request") return U.confirm({ title: "Connect with Ifeoma?", lines: [["STEER ID", "@ifeoma-notes"], ["Shares now", "Your public People profile"], ["Does not share", "Private contacts, email or files"]], action: "Accept connection", doneWord: "Connected", onDone: () => U.toast("Connection accepted") });
    if (a === "send-message") return U.run(b, { doneWord: "Sent", after: () => U.toast("Message sent") });
    if (a === "accept-call") return S.go("people/call/active");
    if (a === "decline-call" || a === "cancel-call") return S.go("people/call/ended");
    if (a === "end-call") return confirmAction("End this call?", [["Call", "Amaka Obi · audio"], ["Effect", "Stops your local microphone and call tracks"]], "End call", "Call ended", () => S.go("people/call/ended"));
    if (a === "call-control") { b.classList.toggle("on"); U.toast("Call control updated"); return; }
    if (["invite-person", "new-group", "create-space", "add-space-item", "pair-peer", "add-nearby-item"].includes(a)) return formSheet({ "invite-person": "Invite person", "new-group": "New group", "create-space": "Create space", "add-space-item": "Add shared item", "pair-peer": "Pair a phone", "add-nearby-item": "Add nearby item" }[a], [["Name or code", ""], ["Details", "", "textarea"]], "Review", "Ready for review");
    if (a === "send-nearby") return confirmAction("Send these copies nearby?", [["Recipient", "Amaka · Pixel 8"], ["Connection", "Local Wi-Fi"], ["Files", "2 receipt photos · 4.8 MB"], ["Result", "Receiver owns an independent copy"]], "Send copies", "Transfer started");
    if (a === "send-email") return U.confirm({ title: "Send this email?", lines: [["From", "Tola Mini Mart <tola@example.com>"], ["To", "Kemi Stores <orders@kemistores.ng>"], ["Subject", "Friday restock quantities"], ["Message", "Please send 20 cartons of milk and 10 bags of rice by Friday. Please confirm the delivery time."]], action: "Send email", doneWord: "Sent", onDone: () => S.go("delivery/d-204") });
    if (a === "email-reply") return S.go("email/compose");
    if (a === "email-summary" || a === "email-extract" || a === "ask-email") { U.toast(a === "email-summary" ? "Summary prepared" : a === "email-extract" ? "3 candidates ready to review" : "Thread opened with STEER"); return; }
    if (a === "support-reply") return U.confirm({ title: "Send this customer reply?", lines: [["Workspace", "Tola Mini Mart"], ["Customer", "Amina Yusuf"], ["Channel", "WhatsApp Business"], ["Message", "Hello, I am checking the delivery now. I will update you within 15 minutes."]], action: "Send reply", doneWord: "Sent", onDone: () => U.toast("Customer reply sent") });
    if (a === "choose-business") return U.sheet(`<div class="title">Choose business</div><div class="rows" style="margin-top:16px">${U.row({ icon: "support", title: "Tola Mini Mart", sub: "Owner · selected", right: U.tag("Done"), attrs: "data-close" })}${U.row({ icon: "plus", title: "Create business", sub: "Set up a new support workspace", attrs: 'data-cx="business-details"' })}</div>`);
    if (["add-knowledge", "business-details", "add-staff", "channel-edit", "ticket-status", "staff-role", "knowledge-entry"].includes(a)) return formSheet("Edit customer care", [["Title or account ID", ""], ["Details", "", "textarea"]], "Review and save", "Customer care updated");
    if (a === "create-api-key") return formSheet("Create API key", [["Label", "Desktop automation"], ["Scopes", "Read tools"], ["Expiry", "90 days"]], "Create key", "Key created · copy it now");
    if (a === "device-old") return confirmAction("Sign out Old Tecno?", [["Phone", "Old Tecno · Android 13"], ["Effect", "Revokes sessions on that installation"], ["Nearby", "Paired-peer trust is separate"]], "Sign out phone", "Phone signed out");
    if (a === "sync-now" || a === "sync-email" || a === "refresh-delivery" || a === "refresh-channel" || a === "refresh-telegram") return U.run(b, { doneWord: "Up to date", after: () => U.toast("Status refreshed") });
    if (a === "telegram-test" || a === "smtp-test") return confirmAction("Send a real test?", [["Channel", a === "telegram-test" ? "Personal Telegram" : "Email"], ["Destination", a === "telegram-test" ? "@tola_shop" : "tola@example.com"], ["Effect", "Sends one test message"]], "Send test", "Test sent");
    if (a.startsWith("admin-")) {
      const label = a === "admin-unsuspend" ? "Unsuspend" : "Suspend or sign out";
      return confirmAction(`${label} this exact target?`, [["Target", b.dataset.id || "dev_18"], ["Scope", "Platform administration"], ["Audit", "Your admin ID, reason and time are recorded"], ["Does not do", "Read private chats or remotely wipe a phone"]], label, "Admin action recorded");
    }
    if (["save", "flush", "queue-night", "add-routine", "routine", "quiet-hours", "night-limit", "model", "key-meta", "voice-choice", "voice-speed", "diagnostics", "api-key", "archive", "nearby-toggle", "member-role", "ticket-status", "business-details", "admin-policy"].includes(a)) { U.toast("Change saved in this prototype"); return; }
    U.toast("Preview action opened");
  });
})();

