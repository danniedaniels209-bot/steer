/* ==========================================================================
   STEER Prototype — Version C: MINT (Visual Utility Marketplace)
   Owner: Antigravity | Standalone Router, Components, State Inspector & 17 Screens
   ========================================================================== */
(function () {
  "use strict";

  const M = (window.STEER = {
    version: "mint",
    routes: [],
    stateMode: new URLSearchParams(location.search).get("state") || "normal",
    textScale: "100",
    motionMode: "standard",
    cart: [
      { id: "rice", qty: 1 },
      { id: "milk", qty: 2 },
    ],
    selectedPurposes: ["Run my shop", "Study & exams", "Plan my day"],
    activeGoalStep: 2,
    chatMessages: [
      {
        role: "user",
        when: "10:02",
        text: "Restock the items that are running low and prepare Kemi's order",
      },
      {
        role: "steer",
        when: "10:02 · Checked inventory & supplier prices",
        text: "I checked your shop stock. Two items are below their reorder threshold: 50kg Rice (4 bags left, reorder at 6) and Peak Evaporated Milk (6 cartons left, reorder at 10).",
      },
    ],
    todoSteps: [
      { id: "t1", text: "Check stock levels across 8 catalog items", status: "Done" },
      { id: "t2", text: "Compare supplier unit prices (Kemi vs Bayo)", status: "Done" },
      { id: "t3", text: "Ask Tola which rice supplier to use", status: "Working" },
      { id: "t4", text: "Prepare purchase order email for approval", status: "Waiting" },
    ],
    questionAnswered: null,
  });

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  M.esc = esc;

  /* ---------- Consistent 1.85px Rounded Line Icon Set ---------- */
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    bag: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    back: '<path d="M15 5 8 12l7 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16 9.5"/>',
    ready: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.5 12.5 2.3 2.3L15.5 10"/>',
    dotring: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    sendline: '<path d="M3 12h13"/><path d="m12 7 5 5-5 5"/><circle cx="20" cy="12" r="1.5" fill="currentColor"/>',
    progring: '<path d="M12 3a9 9 0 1 1-6.36 2.64" stroke-dasharray="4 2"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
    cross: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    diamondq: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z"/><path d="M10.2 9.8a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.3v.3"/><circle cx="12" cy="16.2" r=".6" fill="currentColor"/>',
    draft: '<path d="M6 4h8l4 4v12H6V4Z"/><path d="M14 4v4h4"/>',
    offline: '<path d="M3 3l18 18"/><path d="M8.5 8.5A8 8 0 0 1 19 13h1a3 3 0 0 1 1.5 5.6"/><path d="M5 12.5A4 4 0 0 0 6 20h10"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    clip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.4 8.4a2 2 0 0 1-2.8-2.8L14.5 7"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
    msg: '<path d="M4 5h16v11H9l-5 4V5Z"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    file: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v5h5"/>',
    support: '<circle cx="12" cy="12" r="8.5"/><path d="M4 12h3M17 12h3M12 4v3M12 17v3"/><circle cx="12" cy="12" r="4"/>',
    save: '<path d="M5 3h11l3 3v15H5V3Z"/><path d="M8 3v5h7M8 21v-7h8v7"/>',
    share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
    near: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4"/>',
    export: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M12 11v6M9 14l3 3 3-3"/>',
    remind: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5"/>',
    pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8"/>',
    more: '<circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  };

  M.icon = (name, cls = "") =>
    `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.spark}</svg>`;

  M.AREA_ICON = {
    Sell: "bag",
    Talk: "msg",
    Plan: "cal",
    Learn: "book",
    Find: "search",
    Make: "pen",
    Money: "wallet",
    "Customer care": "support",
    "Files and documents": "file",
    "STEER itself": "spark",
  };

  /* ---------- Status Language (PREMIUM-DESIGN-SYSTEM.md §6: Shape + Word) ---------- */
  M.statusBadge = (status, customText = "", variant = "") => {
    const map = {
      Draft: ["draft", "Draft", ""],
      Ready: ["ready", "Ready", ""],
      "Needs you": ["dotring", "Needs you", "accent"],
      Sending: ["sendline", "Sending", "accent"],
      Working: ["progring", customText || "Working", "accent"],
      Waiting: ["clock", customText || "Waiting", ""],
      Done: ["check", customText || "Done", "solid"],
      Failed: ["cross", customText || "Failed", ""],
      Unknown: ["diamondq", customText || "Not confirmed · Check status", ""],
      Offline: ["offline", customText || "Offline · Local tools ready", ""],
    };
    const [ic, label, defVar] = map[status] || ["ready", customText || status, ""];
    return `<span class="status-badge ${variant || defVar}">${M.icon(ic, "sm")}<span>${esc(label)}</span></span>`;
  };

  /* ---------- Catalog & Mock Data (Using ../assets/light/*.png) ---------- */
  M.PRODUCTS = [
    {
      id: "rice",
      title: "Royal Stallion Parboiled Rice",
      category: "Grains & staples",
      unit: "50 kg bag",
      price: 64500,
      cost: 55000,
      stock: 4,
      reorderAt: 6,
      batch: "B-204 · Exp Nov 2027",
      photo: "../assets/light/product-rice.png",
      variants: [
        ["50 kg Bag", 64500, "SKU-R50"],
        ["25 kg Half-bag", 33000, "SKU-R25"],
        ["5 kg Measure", 72000 / 10, "SKU-R05"],
      ],
    },
    {
      id: "milk",
      title: "Evaporated Milk Tins (Carton)",
      category: "Dairy & drinks",
      unit: "Carton of 24 tins",
      price: 17000,
      cost: 14600,
      stock: 6,
      reorderAt: 10,
      batch: "B-118 · Exp Aug 2027",
      photo: "../assets/light/product-evaporated-milk.png",
      variants: [
        ["Carton (24 tins)", 17000, "SKU-M24"],
        ["Half carton (12)", 8700, "SKU-M12"],
        ["Single tin", 750, "SKU-M01"],
      ],
    },
    {
      id: "noodles",
      title: "Golden Instant Noodles",
      category: "Packaged food",
      unit: "Carton of 40 packs",
      price: 8400,
      cost: 7100,
      stock: 18,
      reorderAt: 5,
      batch: "B-309 · Exp Sep 2027",
      photo: "../assets/light/product-instant-noodles.png",
      variants: [
        ["Carton (40 packs)", 8400, "SKU-N40"],
        [" pack bundle (10)", 2200, "SKU-N10"],
      ],
    },
    {
      id: "drinks",
      title: "Sparkling Malt & Citrus Crate",
      category: "Dairy & drinks",
      unit: "Crate of 12 bottles",
      price: 6600,
      cost: 5400,
      stock: 14,
      reorderAt: 6,
      batch: "B-412 · Exp Jul 2027",
      photo: "../assets/light/product-soft-drinks.png",
      variants: [
        ["Full crate (12)", 6600, "SKU-D12"],
        ["Six-pack", 3400, "SKU-D06"],
      ],
    },
    {
      id: "oil",
      title: "Pure Golden Vegetable Oil",
      category: "Grains & staples",
      unit: "5 litre keg",
      price: 11500,
      cost: 9800,
      stock: 11,
      reorderAt: 4,
      batch: "B-501 · Exp Dec 2027",
      photo: "../assets/light/product-cooking-oil.png",
      variants: [
        ["5 Litre keg", 11500, "SKU-O05"],
        ["2 Litre bottle", 4900, "SKU-O02"],
      ],
    },
    {
      id: "soap",
      title: "Natural Shea & Antiseptic Soap",
      category: "Household",
      unit: "Pack of 6 bars",
      price: 3900,
      cost: 3100,
      stock: 22,
      reorderAt: 8,
      batch: "B-615 · Exp Jan 2028",
      photo: "../assets/light/product-soap.png",
      variants: [
        ["Pack of 6 bars", 3900, "SKU-S06"],
        ["Dozen box (12)", 7500, "SKU-S12"],
      ],
    },
    {
      id: "sugar",
      title: "Refined Granulated Cane Sugar",
      category: "Grains & staples",
      unit: "10 kg sack",
      price: 14200,
      cost: 12100,
      stock: 9,
      reorderAt: 4,
      batch: "B-702 · Exp Mar 2028",
      photo: "../assets/light/product-sugar.png",
      variants: [
        ["10 kg Sack", 14200, "SKU-SG10"],
        ["2 kg Pack", 3000, "SKU-SG02"],
      ],
    },
    {
      id: "bread",
      title: "Fresh Bakery Sliced Family Loaf",
      category: "Packaged food",
      unit: "Large 800g loaf",
      price: 1600,
      cost: 1250,
      stock: 15,
      reorderAt: 5,
      batch: "Daily bake · Fresh",
      photo: "../assets/light/product-bread.png",
      variants: [
        ["Large 800g Loaf", 1600, "SKU-B800"],
        ["Medium 500g Loaf", 1100, "SKU-B500"],
      ],
    },
  ];

  M.APPROVALS = [
    {
      id: "a1",
      action: "Send purchase order email",
      recipient: "Kemi Wholesale Stores <orders@kemistores.ng>",
      object: "20 cartons Evaporated Milk (₦340,000) + 10 bags 50kg Rice (₦645,000) · Total ₦985,000",
      body: "Hello Kemi,\nPlease deliver 20 cartons of Evaporated Milk and 10 bags of 50kg Parboiled Rice by Friday morning. Payment on delivery after stock check.\nThank you,\nTola",
      timing: "Sends immediately via connected Gmail",
      reversibility: "External email — cannot be unsent once delivered",
      reason: "Triggered because Rice (4 left) and Evaporated Milk (6 left) dropped below your reorder rules.",
      source: "STEER Inventory Restock Job · 2 min ago",
      photo: "../assets/light/person-shopkeeper-woman.png",
      external: true,
    },
    {
      id: "a2",
      action: "Record debtor part-payment & update ledger",
      recipient: "Mr. Chidi Okafor (Customer account #C-14)",
      object: "Credit payment of ₦12,500 · Balance drops from ₦30,000 to ₦17,500",
      body: "Apply ₦12,500 bank transfer receipt to Mr. Okafor's open shop tab and send a WhatsApp/SMS receipt summary.",
      timing: "Updates local shop ledger now",
      reversibility: "Reversible in Debtor Ledger within 24 hours",
      reason: "Matched from the bank transfer receipt you scanned at 09:25.",
      source: "OCR Receipt Scanner (`ocr_scan`) · 15 min ago",
      photo: "../assets/light/person-middle-aged-man.png",
      external: false,
    },
  ];

  M.DAY_BLOCKS = [
    { id: "b1", time: "08:00", dur: "45 min", title: "Open shop & verify cash float", sub: "Fixed routine · Reminder 10 min before", status: "Done", kind: "Shop" },
    { id: "b2", time: "10:30", dur: "30 min", title: "Supplier call with Kemi Wholesale", sub: "Confirm Friday rice & milk delivery · Alarm enabled", status: "Working", kind: "Call", photo: "../assets/light/person-shopkeeper-woman.png" },
    { id: "b3", time: "13:00", dur: "40 min", title: "Reconcile morning POS transfers", sub: "Movable task · Money & debtors", status: "Ready", kind: "Money" },
    { id: "b4", time: "16:00", dur: "45 min", title: "Study: Chapter 4 Hypothesis Testing", sub: "BUS 204 Learning Goal · 18 flashcards due", status: "Ready", kind: "Learn", photo: "../assets/light/learning-textbook-notebook.png" },
    { id: "b5", time: "19:30", dur: "30 min", title: "Close counter & count shift cash", sub: "Fixed routine · Shift summary report", status: "Waiting", kind: "Shop" },
  ];

  M.PINNED_TOOLS = [
    ["shop_sale_record", "New sale", "bag", "shop/sale"],
    ["finance_add_expense", "Add expense", "wallet", "tools/finance_add_expense"],
    ["tasks_add", "Day plan", "cal", "dayplan"],
    ["ocr_scan", "Scan receipt", "scan", "tools/ocr_scan"],
    ["edu_goal_create", "Study goal", "book", "learn/goal"],
    ["people_call_start", "Call contact", "phone", "tools/people_call_start"],
    ["email_fetch_recent", "Check email", "msg", "tools/email_fetch_recent"],
    ["web_search", "Web search", "search", "tools/web_search"],
  ];

  M.tools = () => window.STEER_TOOLS || [];
  M.tool = (name) => M.tools().find((t) => t.name === name);

  /* Compute duplicate tool titles so rows append engine name for clear scanning */
  const titleCounts = {};
  M.tools().forEach((t) => {
    titleCounts[t.title] = (titleCounts[t.title] || 0) + 1;
  });
  M.displayToolTitle = (t) => {
    if (!t) return "";
    if (titleCounts[t.title] > 1 && t.engine) {
      const eng = t.engine.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
      return `${t.title} (${eng})`;
    }
    return t.title;
  };

  /* ---------- UI Helpers ---------- */
  M.topbar = ({ title, sub = "", back = true, rightHtml = "" }) => `
    <header class="mint-topbar">
      <div class="topbar-left">
        ${back ? `<button class="ctrl-btn" data-back aria-label="Go back">${M.icon("back")}<span>Back</span></button>` : ""}
      </div>
      <div class="topbar-title-wrap">
        <h1 class="topbar-title">${esc(title)}</h1>
        ${sub ? `<div class="topbar-sub">${esc(sub)}</div>` : ""}
      </div>
      <div class="topbar-right">
        ${rightHtml}
      </div>
    </header>
  `;

  M.stdActionsHtml = () => {
    const items = [
      ["save", "Save draft"],
      ["share", "Share"],
      ["near", "Send nearby"],
      ["export", "Export"],
      ["spark", "Ask STEER"],
      ["remind", "Remind"],
      ["pin", "Pin"],
      ["more", "More"],
    ];
    return `
      <div class="std-action-grid" role="group" aria-label="Standard item actions">
        ${items
          .map(
            ([ic, label]) =>
              `<button class="std-act-btn" data-std-act="${esc(label)}">${M.icon(ic)}<span>${esc(label)}</span></button>`
          )
          .join("")}
      </div>
    `;
  };

  /* Global state panel (Loading, Empty, Offline, Error, No permission) */
  M.globalStateBanner = (screenTitle) => {
    const st = M.stateMode;
    if (st === "normal") return "";
    if (st === "loading") {
      return `
        <section class="mint-card" style="margin:16px var(--gutter)" aria-label="Loading state">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            ${M.statusBadge("Working", "Loading " + screenTitle)}
            <button class="ctrl-btn" data-set-state="normal">Show normal view</button>
          </div>
          <div class="skeleton-block"></div>
          <div class="skeleton-block" style="height:56px"></div>
        </section>
      `;
    }
    if (st === "empty") {
      return `
        <section class="mint-card" style="margin:16px var(--gutter);text-align:center" aria-label="Empty state">
          <div style="margin-bottom:10px">${M.statusBadge("Ready", "Nothing here yet")}</div>
          <h2 class="t-heading">No items in ${esc(screenTitle)} yet</h2>
          <p class="t-small" style="margin-top:6px">Add your first item or ask STEER to import existing records.</p>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap">
            <button class="mint-btn primary" data-set-state="normal">Load sample data</button>
            <button class="mint-btn secondary" data-go="steer">Ask STEER</button>
          </div>
        </section>
      `;
    }
    if (st === "offline") {
      return `
        <section class="mint-card tinted" style="margin:16px var(--gutter)" aria-label="Offline state">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            ${M.statusBadge("Offline", "Offline · On-device mode")}
            <button class="ctrl-btn" data-set-state="normal">Reconnect</button>
          </div>
          <p class="t-body" style="margin-top:10px">Shop POS, stock lookups, flashcards and day plan work offline on this phone. External emails and supplier sync wait in queue until connection returns.</p>
        </section>
      `;
    }
    if (st === "error") {
      return `
        <section class="mint-card" style="margin:16px var(--gutter)" aria-label="Error state">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            ${M.statusBadge("Failed", "Sync failed · Server unreachable")}
            <button class="mint-btn primary" data-set-state="normal">Try again</button>
          </div>
          <p class="t-body" style="margin-top:10px">We couldn't refresh ${esc(screenTitle)} right now. Your local draft and cart items are safely saved on this device.</p>
        </section>
      `;
    }
    if (st === "permission") {
      return `
        <section class="mint-card" style="margin:16px var(--gutter)" aria-label="Permission needed state">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            ${M.statusBadge("Needs you", "Permission required")}
            <button class="mint-btn primary" data-set-state="normal">Allow access</button>
          </div>
          <p class="t-body" style="margin-top:10px">STEER needs camera or microphone access only while you scan a receipt or speak a voice note. Nothing is recorded in the background.</p>
        </section>
      `;
    }
    return "";
  };

  /* Sheets & Final Confirmation */
  M.openSheet = (innerHtml) => {
    const root = document.getElementById("mint-sheet-root");
    root.innerHTML = `
      <div class="sheet-scrim" data-close-sheet aria-hidden="true"></div>
      <section class="mint-sheet" role="dialog" aria-modal="true">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div style="display:flex;justify-content:flex-end;margin-bottom:8px">
          <button class="ctrl-btn" data-close-sheet aria-label="Close sheet">${M.icon("close", "sm")}<span>Close</span></button>
        </div>
        ${innerHtml}
      </section>
    `;
    return root.querySelector(".mint-sheet");
  };

  M.closeSheet = () => {
    const root = document.getElementById("mint-sheet-root");
    if (root) root.innerHTML = "";
  };

  M.confirmAction = ({ title, consequence, specLines, confirmLabel = "Confirm", outcome = "done", onConfirmed }) => {
    const sh = M.openSheet(`
      <div class="t-label">Final confirmation</div>
      <h2 class="t-title" style="margin-top:4px">${esc(title)}</h2>
      <p class="t-body" style="margin-top:8px">${esc(consequence)}</p>
      <dl class="exact-spec">
        ${specLines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}
      </dl>
      <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap">
        <button class="mint-btn secondary" data-close-sheet style="flex:1">Cancel</button>
        <button class="mint-btn primary" id="mint-final-confirm" style="flex:2">
          <span class="btn-text">${esc(confirmLabel)}</span>
          <span class="progress-bar"></span>
        </button>
      </div>
    `);
    const btn = sh.querySelector("#mint-final-confirm");
    btn.onclick = () => {
      if (btn.classList.contains("running")) return;
      btn.classList.add("running");
      btn.querySelector(".btn-text").textContent = "Working...";
      setTimeout(() => {
        btn.classList.remove("running");
        if (outcome === "unknown") {
          btn.className = "mint-btn secondary";
          btn.innerHTML = M.statusBadge("Unknown", "Not confirmed · Check status");
          return;
        }
        btn.innerHTML = `${M.icon("check", "sm")}<span>Done · Receipt saved</span>`;
        setTimeout(() => {
          M.closeSheet();
          if (onConfirmed) onConfirmed();
        }, 280);
      }, 280);
    };
  };

  M.toast = (message, undoCallback) => {
    const root = document.getElementById("mint-toast-root");
    if (!root) return;
    root.innerHTML = `
      <div class="mint-toast" role="status">
        <span style="display:inline-flex;align-items:center;gap:8px">${M.icon("check", "sm")}<span>${esc(message)}</span></span>
        ${undoCallback ? `<button type="button" id="mint-toast-undo">Undo</button>` : ""}
      </div>
    `;
    if (undoCallback) {
      root.querySelector("#mint-toast-undo").onclick = () => {
        undoCallback();
        root.innerHTML = "";
      };
    }
    clearTimeout(M._toastTimer);
    M._toastTimer = setTimeout(() => {
      root.innerHTML = "";
    }, 4000);
  };

  M.countUpAll = (container) => {
    const reduced =
      M.motionMode === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.querySelectorAll("[data-count]").forEach((el) => {
      const target = parseFloat(el.dataset.count || "0");
      const prefix = el.dataset.pre || "";
      const suffix = el.dataset.suf || "";
      if (reduced) {
        el.textContent = prefix + target.toLocaleString() + suffix;
        return;
      }
      const start = performance.now();
      const dur = 440;
      const step = (now) => {
        const p = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = prefix + Math.round(target * eased).toLocaleString() + suffix;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };

  /* ---------- Router ---------- */
  M.screen = (pattern, render, opts = {}) => {
    const keys = (pattern.match(/:[a-z]+/gi) || []).map((k) => k.slice(1));
    const re = new RegExp("^" + pattern.replace(/:[a-z]+/gi, "([^/]+)") + "$");
    const entry = { pattern, render, opts, keys, re };
    const idx = M.routes.findIndex((r) => r.pattern === pattern);
    if (idx >= 0) M.routes[idx] = entry;
    else M.routes.push(entry);
  };

  M.go = (path) => {
    location.hash = "#/" + String(path || "home").replace(/^#?\//, "");
  };

  M.back = () => {
    if (history.length > 1) history.back();
    else M.go("home");
  };

  const TABS = [
    ["home", "Home", "home"],
    ["tools", "Tools", "grid"],
    ["steer", "STEER", "spark"],
    ["shop", "Shop", "bag"],
    ["settings", "Settings", "gear"],
  ];

  function renderTabbar(activeTab, hidden) {
    const bar = document.getElementById("mint-tabbar");
    if (!bar) return;
    bar.classList.toggle("hidden", Boolean(hidden));
    bar.innerHTML = TABS.map(
      ([id, label, ic]) => `
        <button class="mint-tab ${activeTab === id ? "on" : ""}" data-go="${id}" aria-label="${label}" aria-current="${activeTab === id ? "page" : "false"}">
          ${M.icon(ic)}
          <span>${esc(label)}</span>
        </button>
      `
    ).join("");
  }

  function renderRail() {
    const jump = document.getElementById("rail-jump");
    const states = document.getElementById("rail-states");
    const curPath = (location.hash || "#/home").replace(/^#\//, "");
    if (jump) {
      const links = [
        ["welcome", "1. First open (S5)"],
        ["home", "2. Home (S11)"],
        ["steer", "3. STEER start (S16)"],
        ["steer/voice", "4. Voice (S99)"],
        ["steer/chat", "5. Chat (S16)"],
        ["approvals", "6. Needs you (S19)"],
        ["approvals/a1", "7. Approval (S19/S20)"],
        ["tools", "8. Tools hub (S63)"],
        ["tools/shop_sale_record", "9. Tool page (S63)"],
        ["shop", "10. Shop home (S23)"],
        ["shop/sale", "11. New sale (S24)"],
        ["shop/product/rice", "12. Product detail (N30)"],
        ["learn", "13. Learn home (S34)"],
        ["learn/goal", "14. Learning goal (S36B)"],
        ["settings", "15. Settings (S27)"],
        ["settings/appearance", "16. Appearance (S27)"],
        ["dayplan", "17. Day plan (N39)"],
      ];
      jump.innerHTML = links
        .map(
          ([p, label]) =>
            `<button class="rail-btn ${curPath === p ? "on" : ""}" data-go="${p}">${esc(label)}</button>`
        )
        .join("");
    }
    if (states) {
      const stList = [
        ["normal", "Normal"],
        ["loading", "Loading"],
        ["empty", "Empty"],
        ["offline", "Offline"],
        ["error", "Error"],
        ["permission", "No permission"],
      ];
      states.innerHTML = stList
        .map(
          ([id, label]) =>
            `<button class="rail-btn ${M.stateMode === id ? "on" : ""}" data-set-state="${id}">${esc(label)}</button>`
        )
        .join("");
    }
  }

  function dispatchRoute() {
    const raw = (location.hash || "#/home").replace(/^#\//, "");
    let matched = null;
    const params = {};
    for (const r of M.routes) {
      const m = raw.match(r.re);
      if (m) {
        matched = r;
        r.keys.forEach((k, i) => {
          params[k] = decodeURIComponent(m[i + 1]);
        });
        break;
      }
    }
    if (!matched) {
      matched = M.routes.find((r) => r.pattern === "home") || M.routes[0];
    }
    const view = document.getElementById("mint-view");
    const hideTabbar = matched.opts.tabbar === false;
    view.className = "mint-view" + (hideTabbar ? " no-tabbar" : "");
    const html = matched.render(params) || "";
    view.innerHTML = `<div class="route-stage">${M.globalStateBanner(matched.opts.title || raw)}${html}</div>`;
    view.scrollTop = 0;
    const activeTab = matched.opts.tab || raw.split("/")[0] || "home";
    renderTabbar(activeTab, hideTabbar);
    M.closeSheet();
    if (matched.opts.mount) matched.opts.mount(view, params);
    M.countUpAll(view);
    renderRail();
  }

  /* ========================================================================
     17 COMPARISON DESTINATIONS (Version C — Mint)
     ======================================================================== */

  /* 1. First open / purpose selection (S5) */
  M.screen(
    "welcome",
    () => {
      const choices = [
        ["Run my shop", "Stock, POS counter, debtors & receipts", "../assets/light/shop-interior.png"],
        ["Study & exams", "Flashcards, YouTube notes & step coach", "../assets/light/learning-textbook-notebook.png"],
        ["Plan my day", "Unified timeline, tasks & alarms", ""],
        ["Track money", "Expenses, budgets & calculators", ""],
        ["Customer care", "Order inquiries & support tickets", ""],
        ["Write & create", "Templates, invoices & studio images", ""],
      ];
      return `
        <article data-screen="S5" class="page-pad" style="padding-top:16px;padding-bottom:24px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            ${M.statusBadge("Ready", "On-device tools ready · Private by design")}
            <span class="t-small num">Step 1 of 1</span>
          </div>
          <h1 class="t-display" style="margin-top:16px">How should STEER help you first?</h1>
          <p class="t-body" style="margin-top:8px;color:var(--text-2)">Pick one or more areas. STEER arranges your Home shortcuts and pinned tools to match. You can change this anytime in Settings.</p>

          <div class="product-grid" style="margin-top:20px">
            ${choices
              .map(([title, sub, img]) => {
                const selected = M.selectedPurposes.includes(title);
                return `
                  <button type="button" class="mint-card ${selected ? "active-step" : ""}" data-purpose="${esc(title)}" aria-pressed="${selected}" style="text-align:left;display:flex;flex-direction:column;justify-content:space-between;gap:12px;min-height:148px;padding:16px">
                    ${
                      img
                        ? `<div class="product-photo-box" style="aspect-ratio:16/9"><img src="${img}" alt="${esc(title)}"></div>`
                        : ""
                    }
                    <div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                        <span class="t-heading">${esc(title)}</span>
                        ${selected ? M.statusBadge("Done", "Selected") : M.statusBadge("Draft", "Select")}
                      </div>
                      <p class="t-small" style="margin-top:4px">${esc(sub)}</p>
                    </div>
                  </button>
                `;
              })
              .join("")}
          </div>

          <div style="display:flex;gap:10px;margin-top:24px;flex-wrap:wrap">
            <button class="mint-btn secondary" data-go="home" style="flex:1">Skip for now</button>
            <button class="mint-btn primary" data-go="home" style="flex:2">Continue to Home ${M.icon("arrow", "sm")}</button>
          </div>
        </article>
      `;
    },
    {
      tabbar: false,
      title: "First open",
      mount: (v) => {
        v.querySelectorAll("[data-purpose]").forEach((btn) => {
          btn.onclick = () => {
            const p = btn.dataset.purpose;
            if (M.selectedPurposes.includes(p)) {
              M.selectedPurposes = M.selectedPurposes.filter((x) => x !== p);
            } else {
              M.selectedPurposes.push(p);
            }
            dispatchRoute();
          };
        });
      },
    }
  );

  /* 2. Home (S11 — Compact question + 1 image-backed Continue card + horizontal Pinned Tools rail) */
  M.screen(
    "home",
    () => `
      <article data-screen="S11">
        <header class="mint-topbar">
          <div class="topbar-left">
            <img class="avatar-photo" src="../assets/light/person-shopkeeper-woman.png" alt="Tola">
            <div>
              <div class="t-small">Good morning, Tola</div>
              <div class="t-heading">Tola's Shop &amp; Study</div>
            </div>
          </div>
          <div class="topbar-right">
            <button class="ctrl-btn" data-go="approvals" aria-label="2 items need you">
              ${M.icon("bell", "sm")}<span>2 Need you</span>
            </button>
          </div>
        </header>

        <div class="page-pad" style="padding-top:16px">
          <!-- Study-Buddy style compact question + prompt starter chips -->
          <div>
            <span class="t-label">STEER Quick Prompt</span>
            <h2 class="t-title" style="margin-top:4px">What are we tackling this morning?</h2>
            <div class="chip-rail" style="margin-top:12px">
              <button class="mint-chip soft" data-go="steer/chat">${M.icon("spark", "sm")}<span>Restock low items</span></button>
              <button class="mint-chip" data-go="shop/sale">${M.icon("bag", "sm")}<span>Open POS counter</span></button>
              <button class="mint-chip" data-go="learn/goal">${M.icon("book", "sm")}<span>Chapter 4 quiz</span></button>
              <button class="mint-chip" data-go="dayplan">${M.icon("cal", "sm")}<span>Today's timeline</span></button>
            </div>
          </div>

          <!-- Single image-backed Continue hero card -->
          <section class="mint-hero" style="margin-top:20px" aria-label="Next priority">
            <div class="mint-hero-grid">
              <div>
                <div class="hero-kicker">Continue · Next at 10:30</div>
                <h3 class="hero-headline">Supplier call with Kemi</h3>
                <p class="hero-support">Rice (4 bags) &amp; Milk (6 cartons) are low. Order draft is ready for your review.</p>
                <button class="hero-cta" data-go="dayplan">
                  <span>Open day plan</span>
                  ${M.icon("arrow", "sm")}
                </button>
              </div>
              <div>
                <img class="hero-thumb" src="../assets/light/shop-interior.png" alt="Tola's provisions shop">
              </div>
            </div>
          </section>

          <!-- 3-col KPI utility strip -->
          <div class="kpi-strip">
            <div class="kpi-box">
              <span class="t-label">Sales today</span>
              <strong class="kpi-val num" data-count="48200" data-pre="₦">₦48,200</strong>
            </div>
            <div class="kpi-box">
              <span class="t-label">Needs you</span>
              <strong class="kpi-val num" data-count="${M.APPROVALS.length}">${M.APPROVALS.length}</strong>
            </div>
            <div class="kpi-box">
              <span class="t-label">Study goal</span>
              <strong class="kpi-val num" data-count="68" data-suf="%">68%</strong>
            </div>
          </div>

          <!-- Horizontally scrollable 8 Pinned Tools rail (1-tap requirement) -->
          <section class="mint-section">
            <div class="sec-header">
              <h2 class="t-section">Pinned tools (1 tap)</h2>
              <a class="sec-link" href="#/tools" data-go="tools"><span>All 289 tools</span>${M.icon("chev", "sm")}</a>
            </div>
            <div class="pinned-rail" role="list">
              ${M.PINNED_TOOLS.map(
                ([, label, ic, target]) => `
                  <button class="pinned-tile" data-go="${target}" role="listitem">
                    <span class="pt-icon">${M.icon(ic)}</span>
                    <span class="pt-title">${esc(label)}</span>
                  </button>
                `
              ).join("")}
            </div>
          </section>

          <!-- Needs You approvals section -->
          <section class="mint-section">
            <div class="sec-header">
              <h2 class="t-section">Needs your approval</h2>
              <a class="sec-link" href="#/approvals" data-go="approvals"><span>Review all (${M.APPROVALS.length})</span>${M.icon("chev", "sm")}</a>
            </div>
            <div class="row-group">
              ${M.APPROVALS.map(
                (a) => `
                  <button class="mint-row" data-go="approvals/${a.id}">
                    <span class="row-media"><img src="${a.photo}" alt="${esc(a.recipient)}"></span>
                    <span class="row-body">
                      <strong class="row-title">${esc(a.action)}</strong>
                      <span class="row-sub">${esc(a.recipient)} · ${esc(a.object)}</span>
                    </span>
                    <span class="row-trail">${M.statusBadge("Needs you")}${M.icon("chev", "sm")}</span>
                  </button>
                `
              ).join("")}
            </div>
          </section>

          <!-- Photo-first Utility Workspaces (Shop + Learn) -->
          <section class="mint-section">
            <div class="sec-header">
              <h2 class="t-section">Active workspaces</h2>
              <a class="sec-link" href="#/welcome" data-go="welcome"><span>Customize</span>${M.icon("chev", "sm")}</a>
            </div>
            <div class="product-grid">
              <div class="product-tile">
                <button class="product-tile-main" data-go="shop">
                  <div class="product-photo-box"><img src="../assets/light/product-rice.png" alt="Shop inventory"></div>
                  <span class="t-label">Shop Marketplace</span>
                  <strong class="t-heading">8 products · 2 low stock</strong>
                  <span class="t-small">Open POS counter or restock</span>
                </button>
                <div class="product-foot">
                  <button class="mint-btn secondary block" data-go="shop/sale">New sale</button>
                </div>
              </div>
              <div class="product-tile">
                <button class="product-tile-main" data-go="learn">
                  <div class="product-photo-box"><img src="../assets/light/learning-student-studying.png" alt="Study workspace"></div>
                  <span class="t-label">Study Buddy</span>
                  <strong class="t-heading">BUS 204 Statistics</strong>
                  <span class="t-small">Exam in 4 days · 18 cards due</span>
                </button>
                <div class="product-foot">
                  <button class="mint-btn secondary block" data-go="learn/goal">Resume step 3</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </article>
    `,
    { tab: "home", title: "Home" }
  );

  /* 3. STEER Start (S16 — Embedded helpful workspace rather than dark stage) */
  M.screen(
    "steer",
    () => `
      <article data-screen="S16">
        ${M.topbar({
          title: "STEER Workspace",
          sub: "Works with your shop, study notes & schedule",
          back: false,
          rightHtml: `
            <button class="ctrl-btn" data-go="steer/voice">${M.icon("mic", "sm")}<span>Voice</span></button>
            <button class="ctrl-btn" data-go="steer/chat">${M.icon("history", "sm")}<span>Thread</span></button>
          `,
        })}
        <div class="page-pad" style="padding-top:16px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            ${M.statusBadge("Ready", "Smart model · Asks before consequential actions")}
          </div>

          <h2 class="t-display" style="margin-top:14px">What can I help you work through today?</h2>

          <!-- Mela-style 3 inline workspace mode pills -->
          <div class="mela-tool-strip">
            <button class="mela-pill on" data-go="steer/chat">${M.icon("spark", "sm")}<span>Ask &amp; Plan</span></button>
            <button class="mela-pill" data-go="steer/voice">${M.icon("mic", "sm")}<span>Voice Coach</span></button>
            <button class="mela-pill" data-go="approvals">${M.icon("dotring", "sm")}<span>Approvals (2)</span></button>
          </div>

          <!-- Study-Buddy style Prompt Starter Cards with images -->
          <section class="mint-section" style="margin-top:24px">
            <div class="sec-header">
              <span class="t-label">Suggested next steps</span>
            </div>
            <div class="row-group">
              <button class="mint-row" data-go="steer/chat">
                <span class="row-media"><img src="../assets/light/product-rice.png" alt="Rice restock"></span>
                <span class="row-body">
                  <strong class="row-title">Restock low shop items &amp; compare suppliers</strong>
                  <span class="row-sub">Checks Rice &amp; Milk stock, compares Kemi vs Bayo prices</span>
                </span>
                <span class="row-trail">${M.icon("arrow", "sm")}</span>
              </button>
              <button class="mint-row" data-go="learn/goal">
                <span class="row-media"><img src="../assets/light/learning-textbook-notebook.png" alt="Statistics study"></span>
                <span class="row-body">
                  <strong class="row-title">Quiz me on Chapter 4 Hypothesis Testing</strong>
                  <span class="row-sub">5 practice problems from your BUS 204 notes</span>
                </span>
                <span class="row-trail">${M.icon("arrow", "sm")}</span>
              </button>
              <button class="mint-row" data-go="dayplan">
                <span class="row-media"><img src="../assets/light/person-shopkeeper-woman.png" alt="Day plan"></span>
                <span class="row-body">
                  <strong class="row-title">Balance today's shop shift and 45-min study block</strong>
                  <span class="row-sub">Updates your unified Day Plan timeline</span>
                </span>
                <span class="row-trail">${M.icon("arrow", "sm")}</span>
              </button>
            </div>
          </section>

          <!-- Slash commands quick chips -->
          <section class="mint-section" style="margin-top:20px">
            <span class="t-label">Commands</span>
            <div class="chip-rail" style="margin-top:8px">
              ${[
                ["/restock", "Draft supplier order"],
                ["/quiz", "Start study quiz"],
                ["/tools", "Browse 289 tools"],
                ["/voice", "Switch to voice"],
              ]
                .map(
                  ([cmd, desc]) =>
                    `<button class="mint-chip" data-fill-cmd="${esc(cmd + " ")}"><span>${esc(cmd)} · ${esc(desc)}</span></button>`
                )
                .join("")}
            </div>
          </section>

          <!-- Embedded Mint Composer -->
          <section class="mint-section" style="margin-top:20px">
            <div class="mint-composer">
              <label for="steer-start-input" class="t-label">Your request</label>
              <textarea id="steer-start-input" rows="2" placeholder="Ask STEER anything, or type / for commands..."></textarea>
              <div class="composer-bar">
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button class="ctrl-btn" type="button" data-open-attach>${M.icon("clip", "sm")}<span>Attach</span></button>
                  <button class="ctrl-btn" type="button" data-open-model>${M.icon("spark", "sm")}<span>Mode: Smart</span></button>
                </div>
                <div style="display:flex;gap:8px">
                  <button class="ctrl-btn" type="button" data-go="steer/voice" aria-label="Speak to STEER">${M.icon("mic", "sm")}<span>Voice</span></button>
                  <button class="mint-btn primary" type="button" id="steer-start-send">${M.icon("up", "sm")}<span>Send</span></button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </article>
    `,
    {
      tab: "steer",
      title: "STEER start",
      mount: (v) => {
        const inp = v.querySelector("#steer-start-input");
        v.querySelectorAll("[data-fill-cmd]").forEach((b) => {
          b.onclick = () => {
            inp.value = b.dataset.fillCmd;
            inp.focus();
          };
        });
        v.querySelector("#steer-start-send").onclick = () => {
          if (inp.value.trim()) {
            M.chatMessages.push({ role: "user", when: "Just now", text: inp.value.trim() });
          }
          M.go("steer/chat");
        };
        v.querySelector("[data-open-model]").onclick = () => {
          M.openSheet(`
            <h2 class="t-title">Choose STEER mode</h2>
            <div class="row-group" style="margin-top:14px">
              <button class="mint-row" data-close-sheet>
                <span class="row-body"><strong class="row-title">Smart (Default)</strong><span class="row-sub">Best for multi-step shop &amp; study planning</span></span>
                <span class="row-trail">${M.statusBadge("Done", "Active")}</span>
              </button>
              <button class="mint-row" data-close-sheet>
                <span class="row-body"><strong class="row-title">Fast</strong><span class="row-sub">Quick lookups, unit conversions &amp; short replies</span></span>
                <span class="row-trail">${M.statusBadge("Ready", "Select")}</span>
              </button>
            </div>
          `);
        };
        v.querySelector("[data-open-attach]").onclick = () => {
          M.openSheet(`
            <h2 class="t-title">Attach context</h2>
            <div class="row-group" style="margin-top:14px">
              <button class="mint-row" data-go="tools/ocr_scan">
                <span class="row-media">${M.icon("scan")}</span>
                <span class="row-body"><strong class="row-title">Scan receipt or invoice</strong><span class="row-sub">Extract items and prices with OCR</span></span>
              </button>
              <button class="mint-row" data-go="learn">
                <span class="row-media"><img src="../assets/light/learning-textbook-notebook.png" alt="Study notes"></span>
                <span class="row-body"><strong class="row-title">Attach study notebook</strong><span class="row-sub">BUS 204 Chapter 4 notes</span></span>
              </button>
            </div>
          `);
        };
      },
    }
  );

  /* 4. Voice (S99 / S17 — Bright Study-Buddy / Voice Guide with live editable transcript) */
  M.screen(
    "steer/voice",
    () => `
      <article data-screen="S99">
        ${M.topbar({
          title: "STEER Voice",
          sub: "Live speech & transcript editor",
          back: true,
          rightHtml: `<button class="ctrl-btn" data-go="steer">${M.icon("close", "sm")}<span>Close</span></button>`,
        })}
        <div class="page-pad" style="padding-top:16px;text-align:center">
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap">
            ${M.statusBadge("Working", "Listening · Speak naturally")}
            <span class="status-badge num" id="voice-timer">00:08</span>
          </div>

          <div class="voice-ring-stage speaking" id="voice-ring">
            ${M.icon("mic")}
            <span class="t-small" style="color:#FFFFFF;font-weight:700">Live Voice</span>
          </div>

          <div class="mint-card" style="text-align:left;margin-top:16px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span class="t-label">Live transcript (Tap any word to edit)</span>
              <span class="t-small">English (NG)</span>
            </div>
            <p class="t-title" id="voice-words" style="margin-top:10px">
              Restock the items that are running low and prepare Kemi's order for Friday morning.
            </p>
          </div>

          <!-- 4-button labelled voice toolbar (Voice Guide reference pattern, >=48px targets) -->
          <div class="mela-tool-strip" style="margin-top:16px">
            <button class="mela-pill" id="voice-edit-btn">${M.icon("pen", "sm")}<span>Edit text</span></button>
            <button class="mela-pill" id="voice-pause-btn">${M.icon("clock", "sm")}<span>Pause</span></button>
            <button class="mela-pill" data-go="steer">${M.icon("close", "sm")}<span>Cancel</span></button>
            <button class="mint-btn primary" data-go="steer/chat">${M.icon("up", "sm")}<span>Send to chat</span></button>
          </div>
        </div>
      </article>
    `,
    {
      tabbar: false,
      tab: "steer",
      title: "Voice",
      mount: (v) => {
        const pauseBtn = v.querySelector("#voice-pause-btn");
        const ring = v.querySelector("#voice-ring");
        pauseBtn.onclick = () => {
          ring.classList.toggle("speaking");
          const paused = !ring.classList.contains("speaking");
          pauseBtn.innerHTML = `${M.icon("clock", "sm")}<span>${paused ? "Resume" : "Pause"}</span>`;
        };
        v.querySelector("#voice-edit-btn").onclick = () => {
          const wordsEl = v.querySelector("#voice-words");
          M.openSheet(`
            <h2 class="t-title">Edit spoken transcript</h2>
            <label class="field-group">
              <span class="t-label">Transcript text</span>
              <textarea class="field-input" id="edit-transcript-val">${esc(wordsEl.textContent.trim())}</textarea>
            </label>
            <button class="mint-btn primary block" style="margin-top:16px" id="save-transcript-btn">Update transcript</button>
          `);
          document.getElementById("save-transcript-btn").onclick = () => {
            wordsEl.textContent = document.getElementById("edit-transcript-val").value;
            M.closeSheet();
            M.toast("Transcript updated");
          };
        };
      },
    }
  );

  /* 5. Chat with STEER's to-do list, inline question card, and approval card (S16-chat) */
  M.screen(
    "steer/chat",
    () => `
      <article data-screen="S16-chat">
        ${M.topbar({
          title: "Restock & Supplier Order",
          sub: "STEER Chat · Verified provenance",
          back: true,
          rightHtml: `<button class="ctrl-btn" id="open-todo-sheet">${M.icon("ready", "sm")}<span>To-do (4)</span></button>`,
        })}
        <div class="page-pad" style="padding-top:16px">
          <div class="chat-stream" id="chat-stream">
            ${M.chatMessages
              .map((m) =>
                m.role === "user"
                  ? `<div class="msg-user"><div class="msg-meta">You · ${esc(m.when)}</div><div class="t-body">${esc(m.text)}</div></div>`
                  : `<div class="msg-steer"><div class="msg-meta">${M.icon("spark", "sm")}<span>STEER · ${esc(m.when)}</span></div><p class="t-body">${esc(m.text)}</p></div>`
              )
              .join("")}

            <!-- Separate Agent Work / To-Do Block (Linear + Study Buddy pattern) -->
            <section class="mint-card" aria-label="STEER to-do list">
              <div class="sec-header" style="margin-bottom:8px">
                <div>
                  <span class="t-label">Agent work plan</span>
                  <h3 class="t-heading">STEER's to-do list</h3>
                </div>
                <div style="display:flex;gap:6px">
                  <button class="ctrl-btn" id="stop-agent-btn">${M.icon("close", "sm")}<span>Stop</span></button>
                  <button class="ctrl-btn" id="edit-todo-btn">${M.icon("pen", "sm")}<span>Edit</span></button>
                </div>
              </div>
              <div class="row-group" style="margin-top:8px">
                ${M.todoSteps
                  .map(
                    (s) => `
                      <div class="mint-row" style="min-height:60px">
                        <span class="row-body"><strong class="row-title">${esc(s.text)}</strong></span>
                        <span class="row-trail">${M.statusBadge(s.status)}</span>
                      </div>
                    `
                  )
                  .join("")}
              </div>
            </section>

            <!-- Inline Decision / Question Card -->
            <section class="mint-card tinted" aria-label="STEER question">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                ${M.statusBadge("Needs you", "Decision needed")}
                <span class="t-small">Supplier choice</span>
              </div>
              <h3 class="t-heading" style="margin-top:10px">50kg Rice is ₦61,000 at Bayo Foods vs ₦64,500 at Kemi Stores. Who should I prepare the order for?</h3>
              <p class="t-small" style="margin-top:4px">Kemi delivers Milk + Rice together on credit; Bayo requires cash on pickup.</p>
              <div class="chip-wrap" style="margin-top:12px">
                ${[
                  "Order all from Kemi Stores (1 delivery)",
                  "Split: Rice from Bayo, Milk from Kemi",
                  "Order Milk only for now",
                ]
                  .map(
                    (opt) => `
                      <button class="mint-chip ${M.questionAnswered === opt ? "on" : ""}" data-answer-chip="${esc(opt)}">
                        ${M.questionAnswered === opt ? M.icon("check", "sm") : ""}
                        <span>${esc(opt)}</span>
                      </button>
                    `
                  )
                  .join("")}
              </div>
            </section>

            <!-- Inline Consequential Approval Card -->
            <section class="mint-card active-step" aria-label="Approval required">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                ${M.statusBadge("Needs you", "Approval required before sending")}
                <span class="t-small">External email</span>
              </div>
              <div style="display:flex;gap:12px;align-items:center;margin-top:12px">
                <img class="avatar-photo" src="../assets/light/person-shopkeeper-woman.png" alt="Kemi">
                <div>
                  <h3 class="t-heading">Send purchase order email to Kemi Stores</h3>
                  <p class="t-small">orders@kemistores.ng · 20 cartons Milk + 10 bags Rice (₦985,000)</p>
                </div>
              </div>
              <dl class="exact-spec">
                <dt>Exact message preview</dt>
                <dd>${esc(M.APPROVALS[0].body)}</dd>
                <dt>Why STEER prepared this</dt>
                <dd>${esc(M.APPROVALS[0].reason)}</dd>
              </dl>
              <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
                <button class="mint-btn secondary" data-go="approvals/a1" style="flex:1">Inspect &amp; edit</button>
                <button class="mint-btn primary" data-go="approvals/a1" style="flex:2">Review &amp; confirm ${M.icon("arrow", "sm")}</button>
              </div>
            </section>
          </div>

          <!-- Composer -->
          <div class="mint-composer" style="margin-top:20px">
            <label for="chat-reply-input" class="t-label">Reply to STEER</label>
            <textarea id="chat-reply-input" rows="2" placeholder="Add an instruction or ask a follow-up..."></textarea>
            <div class="composer-bar">
              <div style="display:flex;gap:8px">
                <button class="ctrl-btn" data-go="steer/voice">${M.icon("mic", "sm")}<span>Voice</span></button>
                <button class="ctrl-btn" id="test-unknown-send">${M.icon("diamondq", "sm")}<span>Test unknown state</span></button>
              </div>
              <button class="mint-btn primary" id="chat-reply-send">${M.icon("up", "sm")}<span>Send</span></button>
            </div>
          </div>
        </div>
      </article>
    `,
    {
      tabbar: false,
      tab: "steer",
      title: "STEER Chat",
      mount: (v) => {
        v.querySelectorAll("[data-answer-chip]").forEach((btn) => {
          btn.onclick = () => {
            M.questionAnswered = btn.dataset.answerChip;
            M.todoSteps[2].status = "Done";
            M.todoSteps[3].status = "Done";
            M.toast("Decision recorded in thread");
            dispatchRoute();
          };
        });
        v.querySelector("#stop-agent-btn").onclick = () => {
          M.todoSteps.forEach((s) => {
            if (s.status === "Working") s.status = "Waiting";
          });
          M.toast("STEER paused");
          dispatchRoute();
        };
        const openTodoEditor = () => {
          M.openSheet(`
            <h2 class="t-title">Edit STEER's to-do list</h2>
            <p class="t-small" style="margin-top:4px">Add, edit or remove steps. Consequential steps still require your approval.</p>
            <div style="margin-top:12px">
              ${M.todoSteps
                .map(
                  (s, idx) => `
                    <label class="field-group">
                      <span class="t-label">Step ${idx + 1} (${esc(s.status)})</span>
                      <input class="field-input" data-todo-idx="${idx}" value="${esc(s.text)}">
                    </label>
                  `
                )
                .join("")}
            </div>
            <button class="mint-btn primary block" style="margin-top:16px" id="save-todo-sheet">Save to-do plan</button>
          `);
          document.getElementById("save-todo-sheet").onclick = () => {
            document.querySelectorAll("[data-todo-idx]").forEach((inp) => {
              M.todoSteps[Number(inp.dataset.todoIdx)].text = inp.value;
            });
            M.closeSheet();
            M.toast("To-do list updated");
            dispatchRoute();
          };
        };
        v.querySelector("#open-todo-sheet").onclick = openTodoEditor;
        v.querySelector("#edit-todo-btn").onclick = openTodoEditor;

        v.querySelector("#chat-reply-send").onclick = () => {
          const inp = v.querySelector("#chat-reply-input");
          const val = inp.value.trim() || "Also include 5 cartons of Golden Instant Noodles.";
          M.chatMessages.push({ role: "user", when: "Just now", text: val });
          M.chatMessages.push({
            role: "steer",
            when: "Just now · Updated draft",
            text: "Updated the draft order for Kemi Stores. You can review the exact lines in Needs You before sending.",
          });
          dispatchRoute();
        };

        v.querySelector("#test-unknown-send").onclick = () => {
          M.chatMessages.push({
            role: "steer",
            when: "Network interrupted · Status unknown",
            text: "Connection dropped while checking Bayo Foods live catalog. Outcome is not confirmed — tap Check status rather than re-sending.",
          });
          dispatchRoute();
          M.toast("Simulated honest Unknown state (Not confirmed · Check status)");
        };
      },
    }
  );

  /* 6. Needs you (S19 — Per-item approvals, never Approve all) */
  M.screen(
    "approvals",
    () => `
      <article data-screen="S19">
        ${M.topbar({
          title: "Needs you",
          sub: "Consequential actions waiting for your review",
          back: true,
        })}
        <div class="page-pad" style="padding-top:16px">
          <div class="mint-card tinted">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              ${M.statusBadge("Needs you", `${M.APPROVALS.length} items waiting`)}
              <span class="t-small">Reviewed individually</span>
            </div>
            <p class="t-body" style="margin-top:8px">STEER never sends external messages, records money changes, or alters live stock without showing you the exact content first. Every item is confirmed separately.</p>
          </div>

          <section class="mint-section" style="margin-top:20px">
            <div class="sec-header">
              <span class="t-label">Pending decisions</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:14px">
              ${M.APPROVALS.map(
                (a) => `
                  <div class="mint-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                      ${M.statusBadge("Needs you")}
                      <span class="t-small">${esc(a.source)}</span>
                    </div>
                    <div style="display:flex;gap:12px;align-items:center;margin-top:12px">
                      <img class="avatar-photo" src="${a.photo}" alt="${esc(a.recipient)}">
                      <div>
                        <h2 class="t-heading">${esc(a.action)}</h2>
                        <p class="t-small">${esc(a.recipient)}</p>
                      </div>
                    </div>
                    <p class="t-body-strong" style="margin-top:10px">${esc(a.object)}</p>
                    <p class="t-small" style="margin-top:4px">${esc(a.reason)}</p>
                    <div style="display:flex;gap:10px;margin-top:16px">
                      <button class="mint-btn primary block" data-go="approvals/${a.id}">
                        <span>Inspect exact details</span>
                        ${M.icon("arrow", "sm")}
                      </button>
                    </div>
                  </div>
                `
              ).join("")}
            </div>
          </section>
        </div>
      </article>
    `,
    { tab: "home", title: "Needs you" }
  );

  /* 7. Approval detail + final confirmation (S19-detail & S20 edit sheet) */
  M.screen(
    "approvals/:id",
    ({ id }) => {
      const a = M.APPROVALS.find((x) => x.id === id) || M.APPROVALS[0];
      return `
        <article data-screen="S19-detail">
          ${M.topbar({
            title: "Review & Confirm",
            sub: a.action,
            back: true,
          })}
          <div class="page-pad" style="padding-top:16px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              ${M.statusBadge("Needs you", "Awaiting your confirmation")}
              <span class="t-small">${esc(a.source)}</span>
            </div>

            <div style="display:flex;gap:14px;align-items:center;margin-top:14px">
              <img class="avatar-photo" src="${a.photo}" alt="${esc(a.recipient)}" style="width:56px;height:56px">
              <div>
                <h2 class="t-title">${esc(a.action)}</h2>
                <p class="t-small">${esc(a.recipient)}</p>
              </div>
            </div>

            <!-- Exact specification dl (all values >= 16px) -->
            <dl class="exact-spec">
              <dt>Action</dt>
              <dd>${esc(a.action)}</dd>
              <dt>Recipient / Destination</dt>
              <dd id="ap-recipient">${esc(a.recipient)}</dd>
              <dt>Exact amount &amp; items</dt>
              <dd id="ap-object">${esc(a.object)}</dd>
              <dt>Exact text / payload</dt>
              <dd id="ap-body">${esc(a.body)}</dd>
              <dt>Timing &amp; Reversibility</dt>
              <dd>${esc(a.timing)} · ${esc(a.reversibility)}</dd>
              <dt>Why STEER proposed this</dt>
              <dd>${esc(a.reason)}</dd>
            </dl>

            <!-- Mela-style inline action tools -->
            <div class="mela-tool-strip">
              <button class="mela-pill" id="ap-edit-btn">${M.icon("pen", "sm")}<span>Edit details (S20)</span></button>
              <button class="mela-pill" data-go="steer/chat">${M.icon("msg", "sm")}<span>Ask STEER</span></button>
              <button class="mela-pill" id="ap-unknown-btn">${M.icon("diamondq", "sm")}<span>Test Unknown</span></button>
            </div>

            <div id="ap-receipt-slot" style="margin-top:16px"></div>

            <div class="sticky-footer" style="padding-left:0;padding-right:0">
              <button class="mint-btn secondary" id="ap-reject-btn" style="flex:1">Reject</button>
              <button class="mint-btn primary" id="ap-approve-btn" style="flex:2">
                <span>${a.external ? "Review final send" : "Approve & record"}</span>
                ${M.icon("arrow", "sm")}
              </button>
            </div>
          </div>
        </article>
      `;
    },
    {
      tab: "home",
      title: "Approval detail",
      mount: (v, { id }) => {
        const a = M.APPROVALS.find((x) => x.id === id) || M.APPROVALS[0];
        v.querySelector("#ap-edit-btn").onclick = () => {
          M.openSheet(`
            <div class="t-label">S20 · Edit before approving</div>
            <h2 class="t-title" style="margin-top:4px">Modify exact details</h2>
            <label class="field-group">
              <span class="t-label">Recipient</span>
              <input class="field-input" id="ed-rec" value="${esc(a.recipient)}">
            </label>
            <label class="field-group">
              <span class="t-label">Items / Amount summary</span>
              <input class="field-input" id="ed-obj" value="${esc(a.object)}">
            </label>
            <label class="field-group">
              <span class="t-label">Message / Payload</span>
              <textarea class="field-input" id="ed-body">${esc(a.body)}</textarea>
            </label>
            <button class="mint-btn primary block" style="margin-top:16px" id="save-ap-edit">Save changes</button>
          `);
          document.getElementById("save-ap-edit").onclick = () => {
            a.recipient = document.getElementById("ed-rec").value;
            a.object = document.getElementById("ed-obj").value;
            a.body = document.getElementById("ed-body").value;
            M.closeSheet();
            M.toast("Approval payload updated");
            dispatchRoute();
          };
        };

        v.querySelector("#ap-reject-btn").onclick = () => {
          M.toast("Action rejected — nothing was sent", () => M.toast("Restored to Needs you"));
          setTimeout(() => M.go("approvals"), 260);
        };

        const runConfirm = (outcomeMode) => {
          M.confirmAction({
            title: a.action + "?",
            consequence: a.reversibility,
            specLines: [
              ["Recipient", a.recipient],
              ["Summary", a.object],
              ["Exact content", a.body],
            ],
            confirmLabel: a.external ? "Confirm & send now" : "Confirm & record",
            outcome: outcomeMode,
            onConfirmed: () => {
              const slot = v.querySelector("#ap-receipt-slot");
              slot.innerHTML = `
                <div class="mint-card active-step">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                    ${M.statusBadge("Done", "Completed · 09:42:18")}
                    <span class="t-small num">Receipt #RCP-804</span>
                  </div>
                  <p class="t-body-strong" style="margin-top:8px">${esc(a.action)} completed.</p>
                  <p class="t-small" style="margin-top:4px">${esc(a.recipient)}</p>
                </div>
              `;
              M.toast("Confirmed and receipt recorded", !a.external ? () => M.toast("Action undone") : null);
            },
          });
        };

        v.querySelector("#ap-approve-btn").onclick = () => runConfirm("done");
        v.querySelector("#ap-unknown-btn").onclick = () => runConfirm("unknown");
      },
    }
  );

  /* 8. Tools hub with search and all 289 tools (S63) */
  const AREA_ORDER = [
    "Sell",
    "Talk",
    "Plan",
    "Learn",
    "Money",
    "Make",
    "Find",
    "Customer care",
    "Files and documents",
    "STEER itself",
  ];

  M.screen(
    "tools",
    () => {
      const all = M.tools();
      return `
        <article data-screen="S63">
          ${M.topbar({
            title: "All Tools",
            sub: `${all.length} tools · Every tool in 1–2 taps`,
            back: false,
            rightHtml: `<button class="ctrl-btn" data-go="steer">${M.icon("spark", "sm")}<span>Ask STEER</span></button>`,
          })}
          <div class="page-pad" style="padding-top:14px">
            <label class="search-bar" for="mint-tool-search">
              ${M.icon("search")}
              <input id="mint-tool-search" type="search" placeholder="Search all ${all.length} tools by name, job or area..." autocomplete="off">
            </label>

            <div class="chip-rail" style="margin-top:12px" id="mint-area-chips" role="tablist" aria-label="Filter tools by area">
              <button class="mint-chip on" data-area="" role="tab" aria-selected="true">${M.icon("check", "sm")}<span>All (${all.length})</span></button>
              ${AREA_ORDER.map((area) => {
                const count = all.filter((t) => t.area === area).length;
                return `<button class="mint-chip" data-area="${esc(area)}" role="tab" aria-selected="false"><span>${esc(area)} (${count})</span></button>`;
              }).join("")}
            </div>

            <div id="mint-tools-results" style="margin-top:20px"></div>
          </div>
        </article>
      `;
    },
    {
      tab: "tools",
      title: "Tools hub",
      mount: (v) => {
        const searchInp = v.querySelector("#mint-tool-search");
        const resultsEl = v.querySelector("#mint-tools-results");
        let activeArea = "";

        const renderList = () => {
          const q = searchInp.value.trim().toLowerCase();
          const areas = AREA_ORDER.filter((a) => !activeArea || a === activeArea);
          const groups = areas
            .map((a) => [
              a,
              M.tools().filter(
                (t) =>
                  t.area === a &&
                  (!q ||
                    (t.title + " " + t.name + " " + t.engine + " " + t.description)
                      .toLowerCase()
                      .includes(q))
              ),
            ])
            .filter(([, list]) => list.length > 0);

          if (!groups.length) {
            resultsEl.innerHTML = `
              <div class="mint-card" style="text-align:center">
                <h2 class="t-heading">No tool matches “${esc(searchInp.value)}”</h2>
                <p class="t-small" style="margin-top:6px">Try another keyword or ask STEER to run the workflow for you.</p>
                <button class="mint-btn primary" style="margin-top:14px" data-go="steer/chat">Ask STEER</button>
              </div>
            `;
            return;
          }

          resultsEl.innerHTML = groups
            .map(
              ([area, list]) => `
                <section class="mint-section" style="margin-top:20px">
                  <div class="sec-header">
                    <h2 class="t-section">${esc(area)} · ${list.length}</h2>
                  </div>
                  <div class="row-group">
                    ${list
                      .map(
                        (t) => `
                          <button class="mint-row" data-go="tools/${t.name}">
                            <span class="row-media">${M.icon(M.AREA_ICON[area] || "spark")}</span>
                            <span class="row-body">
                              <strong class="row-title">${esc(M.displayToolTitle(t))}</strong>
                              <span class="row-sub">${esc(t.description)}</span>
                            </span>
                            <span class="row-trail">
                              ${
                                t.approval
                                  ? M.statusBadge("Needs you", "Approval")
                                  : t.agentOnly
                                  ? M.statusBadge("Ready", "STEER")
                                  : ""
                              }
                              ${M.icon("chev", "sm")}
                            </span>
                          </button>
                        `
                      )
                      .join("")}
                  </div>
                </section>
              `
            )
            .join("");
        };

        searchInp.oninput = renderList;
        v.querySelectorAll("[data-area]").forEach((chip) => {
          chip.onclick = () => {
            activeArea = chip.dataset.area;
            v.querySelectorAll("[data-area]").forEach((c) => {
              const on = c.dataset.area === activeArea;
              c.classList.toggle("on", on);
              c.setAttribute("aria-selected", String(on));
              c.innerHTML = `${on ? M.icon("check", "sm") : ""}<span>${esc(c.textContent.trim())}</span>`;
            });
            renderList();
          };
        });
        renderList();
      },
    }
  );

  /* 9. Generic tool page (S63-tool — Caps visible fields at 5, groups extra options, standard actions) */
  const renderToolField = (p) => {
    const label =
      p.name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) +
      (p.required ? " (required)" : " (optional)");
    const hint = p.description
      ? `<span class="t-small" style="display:block;margin-top:4px">${esc(p.description)}</span>`
      : "";
    if (p.enum && p.enum.length) {
      return `
        <div class="field-group">
          <span class="t-label">${esc(label)}</span>
          <div class="chip-wrap" style="margin-top:8px">
            ${p.enum
              .map(
                (val, i) => `
                  <button type="button" class="mint-chip ${i === 0 ? "on" : ""}" data-enum-pick="${esc(p.name)}">
                    ${i === 0 ? M.icon("check", "sm") : ""}<span>${esc(String(val))}</span>
                  </button>
                `
              )
              .join("")}
          </div>
          ${hint}
        </div>
      `;
    }
    if (p.type === "boolean") {
      return `
        <div class="field-group">
          <button type="button" class="mint-row" data-bool-toggle="${esc(p.name)}" aria-pressed="false" style="border:1.5px solid var(--line-control);border-radius:14px">
            <span class="row-body">
              <strong class="row-title">${esc(label)}</strong>
              ${p.description ? `<span class="row-sub">${esc(p.description)}</span>` : ""}
            </span>
            <span class="row-trail">${M.statusBadge("Draft", "Off")}</span>
          </button>
        </div>
      `;
    }
    return `
      <label class="field-group">
        <span class="t-label">${esc(label)}</span>
        <input class="field-input ${p.type === "integer" || p.type === "number" ? "num" : ""}" data-param-input="${esc(p.name)}" placeholder="Enter ${esc(p.name.replace(/_/g, " "))}...">
        ${hint}
      </label>
    `;
  };

  M.screen(
    "tools/:name",
    ({ name }) => {
      const t = M.tool(name) || {
        name,
        title: name.replace(/_/g, " "),
        engine: "tools",
        area: "Sell",
        description: "Run this STEER tool directly with structured parameters",
        approval: false,
        agentOnly: false,
        params: [],
      };
      const primaryParams = (t.params || []).slice(0, 5);
      const extraParams = (t.params || []).slice(5);
      const workspaceShortcut =
        t.area === "Sell"
          ? ["shop/sale", "Open visual POS & Shop workspace"]
          : t.area === "Learn"
          ? ["learn/goal", "Open visual Study & Learning Goal workspace"]
          : null;

      return `
        <article data-screen="S63-tool">
          ${M.topbar({
            title: M.displayToolTitle(t),
            sub: `${t.area} · Engine: ${t.engine}`,
            back: true,
            rightHtml: `<button class="ctrl-btn" data-std-act="Pin">${M.icon("pin", "sm")}<span>Pin</span></button>`,
          })}
          <div class="page-pad" style="padding-top:16px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              ${
                t.approval
                  ? M.statusBadge("Needs you", "Requires confirmation before running")
                  : t.agentOnly
                  ? M.statusBadge("Ready", "Used automatically by STEER in chat")
                  : M.statusBadge("Ready", "Ready to run")
              }
              <span class="t-small"><code>${esc(t.name)}</code></span>
            </div>

            <p class="t-body" style="margin-top:10px">${esc(t.description)}.</p>

            ${
              workspaceShortcut
                ? `
                  <div class="mint-card tinted" style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                    <div>
                      <span class="t-label">Dedicated visual workspace</span>
                      <div class="t-heading">${esc(workspaceShortcut[1])}</div>
                    </div>
                    <button class="mint-btn secondary" data-go="${workspaceShortcut[0]}">Open ${M.icon("arrow", "sm")}</button>
                  </div>
                `
                : ""
            }

            ${
              t.agentOnly
                ? `
                  <div class="mint-card" style="margin-top:18px">
                    <h2 class="t-heading">Managed by STEER in conversation</h2>
                    <p class="t-body" style="margin-top:6px">STEER invokes this primitive automatically while coordinating multi-step tasks, questions and to-do lists in chat.</p>
                    <button class="mint-btn primary" style="margin-top:14px" data-go="steer/chat">Open STEER Chat</button>
                  </div>
                `
                : `
                  <section class="mint-section" style="margin-top:20px">
                    <div class="sec-header">
                      <h2 class="t-section">Primary fields (${primaryParams.length})</h2>
                    </div>
                    ${
                      primaryParams.length
                        ? primaryParams.map(renderToolField).join("")
                        : `<div class="mint-card tinted"><p class="t-body">No input fields required — tap Run below to execute immediately.</p></div>`
                    }
                    ${
                      extraParams.length
                        ? `
                          <details class="mint-card" style="margin-top:16px">
                            <summary class="t-heading" style="min-height:48px;display:flex;align-items:center;justify-content:space-between;cursor:pointer">
                              <span>More options (${extraParams.length} additional fields)</span>
                              ${M.icon("chev", "sm")}
                            </summary>
                            <div style="margin-top:12px">
                              ${extraParams.map(renderToolField).join("")}
                            </div>
                          </details>
                        `
                        : ""
                    }
                  </section>

                  <div id="tool-result-slot" style="margin-top:18px"></div>

                  <section class="mint-section">
                    <div class="sec-header">
                      <h2 class="t-section">Standard actions</h2>
                    </div>
                    ${M.stdActionsHtml()}
                  </section>

                  <div class="sticky-footer" style="padding-left:0;padding-right:0">
                    <button class="mint-btn secondary" data-go="steer/chat" style="flex:1">${M.icon("spark", "sm")}<span>Ask STEER</span></button>
                    <button class="mint-btn primary" id="run-generic-tool" style="flex:2">
                      <span class="btn-text">${t.approval ? "Review & confirm" : "Run tool"}</span>
                      <span class="progress-bar"></span>
                    </button>
                  </div>
                `
            }
          </div>
        </article>
      `;
    },
    {
      tab: "tools",
      title: "Tool page",
      mount: (v, { name }) => {
        const t = M.tool(name) || { name, title: name, approval: false, params: [] };
        v.querySelectorAll("[data-enum-pick]").forEach((btn) => {
          btn.onclick = () => {
            const group = btn.parentElement.querySelectorAll("[data-enum-pick]");
            group.forEach((b) => {
              b.classList.remove("on");
              b.innerHTML = `<span>${esc(b.textContent.trim())}</span>`;
            });
            btn.classList.add("on");
            btn.innerHTML = `${M.icon("check", "sm")}<span>${esc(btn.textContent.trim())}</span>`;
          };
        });
        v.querySelectorAll("[data-bool-toggle]").forEach((btn) => {
          btn.onclick = () => {
            const on = btn.getAttribute("aria-pressed") !== "true";
            btn.setAttribute("aria-pressed", String(on));
            btn.querySelector(".row-trail").innerHTML = M.statusBadge(on ? "Done" : "Draft", on ? "On" : "Off");
          };
        });
        const runBtn = v.querySelector("#run-generic-tool");
        if (runBtn) {
          runBtn.onclick = () => {
            const pairs = [...v.querySelectorAll("[data-param-input]")].map((inp) => [
              inp.dataset.paramInput,
              inp.value.trim() || "Default sample value",
            ]);
            if (t.approval) {
              M.confirmAction({
                title: `Run ${M.displayToolTitle(t)}?`,
                consequence: "Check every detail below before confirming.",
                specLines: pairs.length ? pairs : [["Tool", M.displayToolTitle(t)]],
                confirmLabel: "Confirm & run",
                onConfirmed: () => {
                  v.querySelector("#tool-result-slot").innerHTML = `
                    <div class="mint-card active-step">
                      ${M.statusBadge("Done", "Executed · Receipt logged")}
                      <p class="t-body-strong" style="margin-top:8px">${esc(M.displayToolTitle(t))} finished cleanly.</p>
                    </div>
                  `;
                  M.toast(`${M.displayToolTitle(t)} completed`);
                },
              });
            } else {
              runBtn.classList.add("running");
              setTimeout(() => {
                runBtn.classList.remove("running");
                v.querySelector("#tool-result-slot").innerHTML = `
                  <div class="mint-card active-step">
                    ${M.statusBadge("Done", "Completed")}
                    <p class="t-body-strong" style="margin-top:8px">${esc(M.displayToolTitle(t))} result ready.</p>
                  </div>
                `;
                M.toast(`${M.displayToolTitle(t)}: Done`);
              }, 240);
            }
          };
        }
      },
    }
  );

  /* 10. Shop home (S23 — Signature screen of Mint: Shoe-app hero + category rail + 8 photo tiles) */
  M.screen(
    "shop",
    () => {
      const cartCount = M.cart.reduce((s, x) => s + x.qty, 0);
      return `
        <article data-screen="S23">
          ${M.topbar({
            title: "Shop Marketplace",
            sub: "Catalog, POS counter, stock & debtors",
            back: false,
            rightHtml: `
              <button class="ctrl-btn" data-go="shop/sale">${M.icon("bag", "sm")}<span>Cart (${cartCount})</span></button>
            `,
          })}
          <div class="page-pad" style="padding-top:16px">
            <!-- Promotional Shop Hero Card (Shoe-commerce pattern) -->
            <section class="mint-hero" aria-label="Today's shop counter">
              <div class="mint-hero-grid">
                <div>
                  <div class="hero-kicker">Shift open · Counter #1</div>
                  <div class="hero-metric num" data-count="48200" data-pre="₦">₦48,200</div>
                  <p class="hero-support">14 sales today · 2 credit accounts due (₦17,500)</p>
                  <button class="hero-cta" data-go="shop/sale">
                    <span>Open POS counter</span>
                    ${M.icon("arrow", "sm")}
                  </button>
                </div>
                <div>
                  <img class="hero-thumb" src="../assets/light/shop-interior.png" alt="Shop counter">
                </div>
              </div>
            </section>

            <!-- Category Rail (>=48px chips) -->
            <div class="chip-rail" style="margin-top:18px" id="shop-cat-rail">
              ${[
                ["", "All items (8)"],
                ["Grains & staples", "Grains & staples (3)"],
                ["Dairy & drinks", "Dairy & drinks (2)"],
                ["Packaged food", "Packaged food (2)"],
                ["Household", "Household (1)"],
                ["low", "Low stock (2)"],
              ]
                .map(
                  ([val, label], i) => `
                    <button class="mint-chip ${i === 0 ? "on" : ""}" data-shop-cat="${esc(val)}">
                      ${i === 0 ? M.icon("check", "sm") : ""}<span>${esc(label)}</span>
                    </button>
                  `
                )
                .join("")}
            </div>

            <!-- 2-Column Product Photo Grid -->
            <section class="mint-section" style="margin-top:16px">
              <div class="product-grid" id="shop-product-grid"></div>
            </section>

            <!-- Shop Operations & Tools rows -->
            <section class="mint-section">
              <div class="sec-header">
                <h2 class="t-section">Shop operations</h2>
                <a class="sec-link" href="#/tools" data-go="tools"><span>All 64 shop tools</span>${M.icon("chev", "sm")}</a>
              </div>
              <div class="row-group">
                <button class="mint-row" data-go="approvals/a2">
                  <span class="row-media"><img src="../assets/light/person-middle-aged-man.png" alt="Mr. Okafor"></span>
                  <span class="row-body">
                    <strong class="row-title">Debtors &amp; customer credit</strong>
                    <span class="row-sub">Mr. Okafor · ₦12,500 payment waiting confirmation</span>
                  </span>
                  <span class="row-trail">${M.statusBadge("Needs you")}${M.icon("chev", "sm")}</span>
                </button>
                <button class="mint-row" data-go="approvals/a1">
                  <span class="row-media"><img src="../assets/light/person-shopkeeper-woman.png" alt="Kemi"></span>
                  <span class="row-body">
                    <strong class="row-title">Suppliers &amp; restock orders</strong>
                    <span class="row-sub">Kemi Wholesale · Rice &amp; Milk order ready</span>
                  </span>
                  <span class="row-trail">${M.statusBadge("Ready", "Draft")}${M.icon("chev", "sm")}</span>
                </button>
                <button class="mint-row" data-go="tools/shop_sales_report">
                  <span class="row-media">${M.icon("wallet")}</span>
                  <span class="row-body">
                    <strong class="row-title">Sales &amp; valuation reports</strong>
                    <span class="row-sub">Gross margin 16.4% · Shift cash &amp; transfer breakdown</span>
                  </span>
                  <span class="row-trail">${M.icon("chev", "sm")}</span>
                </button>
              </div>
            </section>

            <div class="sticky-footer" style="padding-left:0;padding-right:0">
              <button class="mint-btn primary block" data-go="shop/sale">
                ${M.icon("bag", "sm")}
                <span>New sale · Open POS counter (${cartCount} in cart)</span>
              </button>
            </div>
          </div>
        </article>
      `;
    },
    {
      tab: "shop",
      title: "Shop home",
      mount: (v) => {
        const grid = v.querySelector("#shop-product-grid");
        let activeCat = "";

        const drawProducts = () => {
          const list = M.PRODUCTS.filter((p) => {
            if (!activeCat) return true;
            if (activeCat === "low") return p.stock <= p.reorderAt;
            return p.category === activeCat;
          });
          grid.innerHTML = list
            .map((p) => {
              const isLow = p.stock <= p.reorderAt;
              return `
                <div class="product-tile">
                  <button class="product-tile-main" data-go="shop/product/${p.id}">
                    <div class="product-photo-box">
                      <img src="${p.photo}" alt="${esc(p.title)}">
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap">
                      ${
                        isLow
                          ? M.statusBadge("Needs you", `Low: ${p.stock} left`)
                          : M.statusBadge("Done", `${p.stock} in stock`)
                      }
                    </div>
                    <strong class="t-heading">${esc(p.title)}</strong>
                    <span class="t-small">${esc(p.unit)}</span>
                  </button>
                  <div class="product-foot">
                    <span class="product-price num">₦${p.price.toLocaleString()}</span>
                    <button class="ctrl-btn" data-quick-add="${p.id}" aria-label="Add ${esc(p.title)} to sale">
                      ${M.icon("plus", "sm")}<span>Add</span>
                    </button>
                  </div>
                </div>
              `;
            })
            .join("");

          grid.querySelectorAll("[data-quick-add]").forEach((btn) => {
            btn.onclick = (e) => {
              e.stopPropagation();
              const pid = btn.dataset.quickAdd;
              const prod = M.PRODUCTS.find((x) => x.id === pid);
              const existing = M.cart.find((x) => x.id === pid);
              if (existing) existing.qty += 1;
              else M.cart.push({ id: pid, qty: 1 });
              M.toast(`Added ${prod.title} to sale`, () => {
                if (existing) existing.qty = Math.max(0, existing.qty - 1);
              });
              dispatchRoute();
            };
          });
        };

        v.querySelectorAll("[data-shop-cat]").forEach((chip) => {
          chip.onclick = () => {
            activeCat = chip.dataset.shopCat;
            v.querySelectorAll("[data-shop-cat]").forEach((c) => {
              const on = c.dataset.shopCat === activeCat;
              c.classList.toggle("on", on);
              c.innerHTML = `${on ? M.icon("check", "sm") : ""}<span>${esc(c.textContent.trim())}</span>`;
            });
            drawProducts();
          };
        });
        drawProducts();
      },
    }
  );

  /* 11. New sale / POS Counter (S24) */
  M.screen(
    "shop/sale",
    () => {
      const items = M.cart
        .map((c) => {
          const p = M.PRODUCTS.find((x) => x.id === c.id);
          return p ? { ...p, qty: c.qty, lineTotal: p.price * c.qty } : null;
        })
        .filter(Boolean);
      const total = items.reduce((s, x) => s + x.lineTotal, 0);

      return `
        <article data-screen="S24">
          ${M.topbar({
            title: "New Sale (POS)",
            sub: "Counter #1 · Tap product to add",
            back: true,
            rightHtml: `<button class="ctrl-btn" id="clear-pos-cart"><span>Clear</span></button>`,
          })}
          <div class="page-pad" style="padding-top:16px">
            <!-- POS Total Summary Card -->
            <div class="mint-card active-step">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <span class="t-label">Current sale total (${items.reduce((s, x) => s + x.qty, 0)} items)</span>
                ${M.statusBadge("Ready", "Walk-in / Customer")}
              </div>
              <div class="t-display-xl num" style="margin-top:6px" data-count="${total}" data-pre="₦">₦${total.toLocaleString()}</div>
            </div>

            <!-- Quick-add product rail -->
            <section class="mint-section" style="margin-top:20px">
              <span class="t-label">Tap product to add to basket</span>
              <div class="chip-rail" style="margin-top:8px">
                ${M.PRODUCTS.map(
                  (p) => `
                    <button class="mint-chip" data-pos-add="${p.id}">
                      ${M.icon("plus", "sm")}
                      <span>${esc(p.title.split(" ").slice(0, 2).join(" "))} · ₦${p.price.toLocaleString()}</span>
                    </button>
                  `
                ).join("")}
              </div>
            </section>

            <!-- Cart line items with 48x48 steppers -->
            <section class="mint-section" style="margin-top:20px">
              <div class="sec-header">
                <h2 class="t-section">Basket items</h2>
              </div>
              <div class="row-group">
                ${
                  items.length
                    ? items
                        .map(
                          (it) => `
                            <div class="mint-row">
                              <span class="row-media"><img src="${it.photo}" alt="${esc(it.title)}"></span>
                              <span class="row-body">
                                <strong class="row-title">${esc(it.title)}</strong>
                                <span class="row-sub num">₦${it.price.toLocaleString()} × ${it.qty} = ₦${it.lineTotal.toLocaleString()}</span>
                              </span>
                              <span class="row-trail">
                                <button class="ctrl-btn" data-qty-delta="${it.id}:-1" aria-label="Decrease ${esc(it.title)}">${M.icon("minus", "sm")}</button>
                                <span class="num" style="min-width:24px;text-align:center;font-weight:700">${it.qty}</span>
                                <button class="ctrl-btn" data-qty-delta="${it.id}:1" aria-label="Increase ${esc(it.title)}">${M.icon("plus", "sm")}</button>
                              </span>
                            </div>
                          `
                        )
                        .join("")
                    : `<div class="mint-row"><span class="row-body"><strong class="row-title">Basket is empty</strong><span class="row-sub">Tap any product chip above to add items.</span></span></div>`
                }
              </div>
            </section>

            <!-- Tender selection chips -->
            <section class="mint-section" style="margin-top:20px">
              <span class="t-label">Payment method</span>
              <div class="chip-wrap" style="margin-top:8px" id="pos-tender-chips">
                <button class="mint-chip on" data-tender="Cash">${M.icon("check", "sm")}<span>Cash</span></button>
                <button class="mint-chip" data-tender="Bank transfer"><span>Bank transfer</span></button>
                <button class="mint-chip" data-tender="POS card"><span>POS card</span></button>
                <button class="mint-chip" data-tender="Credit (Mr. Okafor)"><span>Credit (Mr. Okafor)</span></button>
              </div>
            </section>

            <div class="sticky-footer" style="padding-left:0;padding-right:0">
              <button class="mint-btn secondary" id="hold-cart-btn" style="flex:1">Hold cart</button>
              <button class="mint-btn primary" id="complete-sale-btn" style="flex:2">
                <span>Complete sale · ₦${total.toLocaleString()}</span>
                ${M.icon("check", "sm")}
              </button>
            </div>
          </div>
        </article>
      `;
    },
    {
      tab: "shop",
      title: "New sale",
      mount: (v) => {
        let tender = "Cash";
        v.querySelectorAll("[data-pos-add]").forEach((btn) => {
          btn.onclick = () => {
            const id = btn.dataset.posAdd;
            const ex = M.cart.find((x) => x.id === id);
            if (ex) ex.qty += 1;
            else M.cart.push({ id, qty: 1 });
            dispatchRoute();
          };
        });
        v.querySelectorAll("[data-qty-delta]").forEach((btn) => {
          btn.onclick = () => {
            const [id, d] = btn.dataset.qtyDelta.split(":");
            const ex = M.cart.find((x) => x.id === id);
            if (ex) {
              ex.qty += Number(d);
              if (ex.qty <= 0) M.cart = M.cart.filter((x) => x.id !== id);
            }
            dispatchRoute();
          };
        });
        v.querySelector("#clear-pos-cart").onclick = () => {
          M.cart = [];
          dispatchRoute();
        };
        v.querySelectorAll("[data-tender]").forEach((chip) => {
          chip.onclick = () => {
            tender = chip.dataset.tender;
            v.querySelectorAll("[data-tender]").forEach((c) => {
              const on = c.dataset.tender === tender;
              c.classList.toggle("on", on);
              c.innerHTML = `${on ? M.icon("check", "sm") : ""}<span>${esc(c.dataset.tender)}</span>`;
            });
          };
        });
        v.querySelector("#hold-cart-btn").onclick = () => {
          M.toast("Cart held for later pickup");
        };
        v.querySelector("#complete-sale-btn").onclick = () => {
          const total = M.cart.reduce((s, c) => {
            const p = M.PRODUCTS.find((x) => x.id === c.id);
            return s + (p ? p.price * c.qty : 0);
          }, 0);
          M.confirmAction({
            title: "Complete sale & issue receipt?",
            consequence: "Deducts sold quantities from inventory and records payment in today's shift ledger.",
            specLines: [
              ["Total amount", `₦${total.toLocaleString()}`],
              ["Payment tender", tender],
              ["Items count", `${M.cart.reduce((s, c) => s + c.qty, 0)} units`],
            ],
            confirmLabel: `Record ₦${total.toLocaleString()} sale`,
            onConfirmed: () => {
              M.toast(`Sale of ₦${total.toLocaleString()} recorded · Receipt #S-209`, () =>
                M.toast("Sale voided")
              );
              M.go("shop");
            },
          });
        };
      },
    }
  );

  /* 12. Product detail (N30 — Signature screen: Shoe-app variants + Mela inline tools) */
  M.screen(
    "shop/product/:id",
    ({ id }) => {
      const p = M.PRODUCTS.find((x) => x.id === id) || M.PRODUCTS[0];
      const marginPct = Math.round(((p.price - p.cost) / p.price) * 100);
      const isLow = p.stock <= p.reorderAt;

      return `
        <article data-screen="N30">
          ${M.topbar({
            title: "Product Detail",
            sub: p.category,
            back: true,
            rightHtml: `<button class="ctrl-btn" data-go="shop/sale">${M.icon("bag", "sm")}<span>POS</span></button>`,
          })}
          <div class="page-pad" style="padding-top:16px">
            <div class="mint-card" style="padding:14px">
              <div class="product-photo-box" style="aspect-ratio:4/3">
                <img src="${p.photo}" alt="${esc(p.title)}">
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap">
                ${
                  isLow
                    ? M.statusBadge("Needs you", `Low stock: ${p.stock} left (Reorder at ${p.reorderAt})`)
                    : M.statusBadge("Done", `${p.stock} in stock`)
                }
                <span class="t-small num">${esc(p.batch)}</span>
              </div>
              <h2 class="t-title" style="margin-top:10px">${esc(p.title)}</h2>
              <div class="t-display num" id="prod-detail-price" style="margin-top:4px;color:var(--action)">₦${p.price.toLocaleString()}</div>
            </div>

            <!-- Mela-style 3 inline labelled tool buttons directly inside the item -->
            <div class="mela-tool-strip">
              <button class="mela-pill" id="prod-adjust-stock">${M.icon("plus", "sm")}<span>Adjust stock</span></button>
              <button class="mela-pill" id="prod-edit-price">${M.icon("pen", "sm")}<span>Edit price</span></button>
              <button class="mela-pill" data-go="approvals/a1">${M.icon("bag", "sm")}<span>Reorder draft</span></button>
            </div>

            <!-- Shoe-commerce style Variant / Pack Size Chips -->
            <section class="mint-section" style="margin-top:20px">
              <span class="t-label">Select pack / unit variant</span>
              <div class="chip-wrap" style="margin-top:8px" id="prod-variant-chips">
                ${p.variants
                  .map(
                    ([vLabel, vPrice, sku], idx) => `
                      <button class="mint-chip ${idx === 0 ? "on" : ""}" data-var-price="${vPrice}" data-var-sku="${esc(sku)}" data-var-label="${esc(vLabel)}">
                        ${idx === 0 ? M.icon("check", "sm") : ""}
                        <span>${esc(vLabel)} · ₦${Number(vPrice).toLocaleString()}</span>
                      </button>
                    `
                  )
                  .join("")}
              </div>
            </section>

            <!-- 4-column Mela metadata strip -->
            <div class="kpi-strip" style="margin-top:18px">
              <div class="kpi-box">
                <span class="t-label">Cost price</span>
                <strong class="kpi-val num">₦${p.cost.toLocaleString()}</strong>
              </div>
              <div class="kpi-box">
                <span class="t-label">Gross margin</span>
                <strong class="kpi-val num">${marginPct}%</strong>
              </div>
              <div class="kpi-box">
                <span class="t-label">On hand</span>
                <strong class="kpi-val num" id="prod-stock-count">${p.stock}</strong>
              </div>
            </div>

            <!-- Standard actions -->
            <section class="mint-section">
              <div class="sec-header">
                <h2 class="t-section">Item actions</h2>
              </div>
              ${M.stdActionsHtml()}
            </section>

            <div class="sticky-footer" style="padding-left:0;padding-right:0">
              <button class="mint-btn secondary" data-go="tools/shop_receipt_stock_in" style="flex:1">Stock in</button>
              <button class="mint-btn primary" id="prod-add-to-sale" style="flex:2">
                ${M.icon("bag", "sm")}
                <span id="prod-add-cta-text">Add to sale · ₦${p.price.toLocaleString()}</span>
              </button>
            </div>
          </div>
        </article>
      `;
    },
    {
      tab: "shop",
      title: "Product detail",
      mount: (v, { id }) => {
        const p = M.PRODUCTS.find((x) => x.id === id) || M.PRODUCTS[0];
        v.querySelectorAll("[data-var-price]").forEach((chip) => {
          chip.onclick = () => {
            const pr = Number(chip.dataset.varPrice);
            v.querySelectorAll("[data-var-price]").forEach((c) => {
              const on = c === chip;
              c.classList.toggle("on", on);
              c.innerHTML = `${on ? M.icon("check", "sm") : ""}<span>${esc(c.dataset.varLabel)} · ₦${Number(c.dataset.varPrice).toLocaleString()}</span>`;
            });
            v.querySelector("#prod-detail-price").textContent = "₦" + pr.toLocaleString();
            v.querySelector("#prod-add-cta-text").textContent = "Add to sale · ₦" + pr.toLocaleString();
          };
        });
        v.querySelector("#prod-adjust-stock").onclick = () => {
          M.openSheet(`
            <h2 class="t-title">Adjust stock · ${esc(p.title)}</h2>
            <label class="field-group">
              <span class="t-label">New stock count (${esc(p.unit)})</span>
              <input class="field-input num" id="new-stock-val" value="${p.stock + 10}">
            </label>
            <button class="mint-btn primary block" style="margin-top:16px" id="save-stock-adj">Update inventory</button>
          `);
          document.getElementById("save-stock-adj").onclick = () => {
            p.stock = Number(document.getElementById("new-stock-val").value) || p.stock;
            M.closeSheet();
            M.toast(`Stock updated to ${p.stock} units`);
            dispatchRoute();
          };
        };
        v.querySelector("#prod-edit-price").onclick = () => {
          M.openSheet(`
            <h2 class="t-title">Update selling price</h2>
            <label class="field-group">
              <span class="t-label">Selling price (₦)</span>
              <input class="field-input num" id="new-price-val" value="${p.price}">
            </label>
            <button class="mint-btn primary block" style="margin-top:16px" id="save-price-adj">Save price</button>
          `);
          document.getElementById("save-price-adj").onclick = () => {
            p.price = Number(document.getElementById("new-price-val").value) || p.price;
            M.closeSheet();
            M.toast(`Price updated to ₦${p.price.toLocaleString()}`);
            dispatchRoute();
          };
        };
        v.querySelector("#prod-add-to-sale").onclick = () => {
          const ex = M.cart.find((x) => x.id === p.id);
          if (ex) ex.qty += 1;
          else M.cart.push({ id: p.id, qty: 1 });
          M.toast(`Added ${p.title} to POS cart`);
          M.go("shop/sale");
        };
      },
    }
  );

  /* 13. Learn home (S34 / N25 — Study Buddy question + prompt chips + source photo cards) */
  M.screen(
    "learn",
    () => `
      <article data-screen="S34">
        ${M.topbar({
          title: "Study Buddy & Learn",
          sub: "Decks, exam plan, YouTube notes & quizzes",
          back: false,
          rightHtml: `<img class="avatar-photo" src="../assets/light/person-student-glasses.png" alt="Student profile">`,
        })}
        <div class="page-pad" style="padding-top:16px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            ${M.statusBadge("Ready", "Spaced repetition ready · Works offline")}
            <span class="t-small num">18 cards due</span>
          </div>

          <h2 class="t-display" style="margin-top:14px">What are we learning today?</h2>

          <!-- Study Buddy Prompt Starter Chips -->
          <div class="chip-rail" style="margin-top:12px">
            <button class="mint-chip soft" data-go="learn/goal">${M.icon("book", "sm")}<span>Resume Hypothesis Testing</span></button>
            <button class="mint-chip" data-go="tools/edu_explain">${M.icon("spark", "sm")}<span>Explain a concept</span></button>
            <button class="mint-chip" data-go="tools/edu_youtube_transcript">${M.icon("file", "sm")}<span>Import YouTube lecture</span></button>
            <button class="mint-chip" data-go="tools/study_due_cards">${M.icon("ready", "sm")}<span>Review 18 flashcards</span></button>
          </div>

          <!-- Hero Study Goal Card -->
          <section class="mint-hero" style="margin-top:18px" aria-label="Active learning goal">
            <div class="mint-hero-grid">
              <div>
                <div class="hero-kicker">Active Goal · Exam in 4 days</div>
                <h3 class="hero-headline">BUS 204: Business Statistics</h3>
                <p class="hero-support">68% mastery · Module 3 of 5: Hypothesis Testing &amp; Confidence Intervals</p>
                <button class="hero-cta" data-go="learn/goal">
                  <span>Continue step 3</span>
                  ${M.icon("arrow", "sm")}
                </button>
              </div>
              <div>
                <img class="hero-thumb" src="../assets/light/learning-student-studying.png" alt="Studying statistics">
              </div>
            </div>
          </section>

          <!-- Source Materials & Flashcard Decks -->
          <section class="mint-section">
            <div class="sec-header">
              <h2 class="t-section">Study materials &amp; decks</h2>
              <a class="sec-link" href="#/tools/edu_youtube_transcript" data-go="tools/edu_youtube_transcript"><span>Add source</span>${M.icon("plus", "sm")}</a>
            </div>
            <div class="product-grid">
              <div class="product-tile">
                <button class="product-tile-main" data-go="learn/goal">
                  <div class="product-photo-box"><img src="../assets/light/learning-textbook-notebook.png" alt="Statistics textbook and notes"></div>
                  ${M.statusBadge("Working", "Module 3 active")}
                  <strong class="t-heading">Ch. 4 Probability &amp; Hypothesis Testing</strong>
                  <span class="t-small">42 flashcards · 12 worked formulas</span>
                </button>
                <div class="product-foot">
                  <button class="mint-btn primary block" data-go="learn/goal">Open lesson</button>
                </div>
              </div>
              <div class="product-tile">
                <button class="product-tile-main" data-go="tools/edu_lesson_plan">
                  <div class="product-photo-box"><img src="../assets/light/person-teacher.png" alt="Teacher helper"></div>
                  ${M.statusBadge("Ready", "YouTube + PDF")}
                  <strong class="t-heading">Retail Accounting &amp; Pricing Margins</strong>
                  <span class="t-small">24 flashcards · Imported from lecture</span>
                </button>
                <div class="product-foot">
                  <button class="mint-btn secondary block" data-go="tools/study_due_cards">Review deck</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </article>
    `,
    { tab: "tools", title: "Learn home" }
  );

  /* 14. Learning goal (S36B — Mela Cooking-Mode Active Step Focus + inline practice check) */
  const GOAL_MODULES = [
    {
      step: 1,
      title: "1. Descriptive statistics & sampling",
      dur: "20 min · Completed",
      status: "Done",
      summary: "Mean, variance, standard deviation (σ) and central limit theorem.",
      formula: "s = √[ Σ(xᵢ - x̄)² / (n - 1) ]",
    },
    {
      step: 2,
      title: "2. Normal distribution & Z-scores",
      dur: "25 min · Completed",
      status: "Done",
      summary: "Standardizing observations and reading 95% confidence intervals.",
      formula: "Z = (X - μ) / σ",
    },
    {
      step: 3,
      title: "3. Hypothesis testing & p-values (Current Step)",
      dur: "25 min · Active focus",
      status: "Working",
      summary: "Null hypothesis (H₀) vs alternative (H₁), Type I error (α = 0.05), and sample mean test.",
      formula: "z = (x̄ - μ₀) / (σ / √n)",
      question: "A sample of n = 36 rice bags has mean weight x̄ = 49.4 kg (population μ₀ = 50 kg, σ = 1.2 kg). What is the test statistic z?",
      options: ["z = -3.00 (Reject H₀)", "z = -0.50 (Keep H₀)", "z = +2.00"],
      correct: "z = -3.00 (Reject H₀)",
    },
    {
      step: 4,
      title: "4. Regression & demand forecasting",
      dur: "30 min · Tomorrow",
      status: "Waiting",
      summary: "Linear trend lines for weekly shop restock prediction.",
      formula: "ŷ = b₀ + b₁x",
    },
  ];

  M.screen(
    "learn/goal",
    () => `
      <article data-screen="S36B">
        ${M.topbar({
          title: "Learning Goal",
          sub: "BUS 204 · Exam in 4 days",
          back: true,
          rightHtml: `<button class="ctrl-btn" data-go="tools/edu_goal_replan">${M.icon("cal", "sm")}<span>Re-plan</span></button>`,
        })}
        <div class="page-pad" style="padding-top:16px">
          <!-- Goal header card -->
          <div class="mint-card">
            <div style="display:flex;gap:14px;align-items:center">
              <img class="avatar-photo" src="../assets/light/learning-textbook-notebook.png" alt="Study book" style="border-radius:14px;width:56px;height:56px">
              <div style="flex:1">
                <span class="t-label">Mastery progress · 68%</span>
                <h2 class="t-heading" style="margin-top:2px">Pass BUS 204 Statistics with Grade A</h2>
                <div class="mint-meter" style="margin-top:8px"><i style="width:68%"></i></div>
              </div>
            </div>
            <div class="mela-tool-strip">
              <button class="mela-pill" data-go="tools/study_due_cards">${M.icon("book", "sm")}<span>18 Due cards</span></button>
              <button class="mela-pill" data-go="tools/edu_quiz_create">${M.icon("ready", "sm")}<span>Take 5-Q quiz</span></button>
              <button class="mela-pill" data-go="steer/chat">${M.icon("spark", "sm")}<span>Ask tutor</span></button>
            </div>
          </div>

          <!-- Mela Cooking-Mode Step Focus: Active step full contrast, other steps softly dimmed -->
          <section class="mint-section" style="margin-top:22px">
            <div class="sec-header">
              <h2 class="t-section">Step-by-step study path (Tap step to focus)</h2>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px">
              ${GOAL_MODULES.map((m, idx) => {
                const isFocused = M.activeGoalStep === idx;
                return `
                  <div class="mint-card ${isFocused ? "active-step" : "dimmed-step"}" data-focus-step="${idx}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                      <span class="t-label">${esc(m.dur)}</span>
                      ${M.statusBadge(isFocused ? "Working" : m.status, isFocused ? "Active focus" : m.status)}
                    </div>
                    <h3 class="${isFocused ? "t-title" : "t-heading"}" style="margin-top:6px">${esc(m.title)}</h3>
                    <p class="t-body" style="margin-top:6px">${esc(m.summary)}</p>
                    <div class="exact-spec" style="margin-top:10px;padding:12px">
                      <dt>Key formula</dt>
                      <dd class="num" style="font-weight:700">${esc(m.formula)}</dd>
                    </div>
                    ${
                      isFocused && m.question
                        ? `
                          <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line-decorative)">
                            <span class="t-label">Quick check</span>
                            <p class="t-body-strong" style="margin-top:4px">${esc(m.question)}</p>
                            <div class="chip-wrap" style="margin-top:10px">
                              ${m.options
                                .map(
                                  (opt) => `
                                    <button type="button" class="mint-chip" data-quiz-opt="${esc(opt)}" data-quiz-correct="${esc(m.correct)}">
                                      <span>${esc(opt)}</span>
                                    </button>
                                  `
                                )
                                .join("")}
                            </div>
                            <div id="quiz-feedback" style="margin-top:10px"></div>
                          </div>
                        `
                        : `
                          <button type="button" class="ctrl-btn" style="margin-top:10px" data-focus-btn="${idx}">
                            <span>Focus on this step</span>${M.icon("arrow", "sm")}
                          </button>
                        `
                    }
                  </div>
                `;
              }).join("")}
            </div>
          </section>
        </div>
      </article>
    `,
    {
      tab: "tools",
      title: "Learning goal",
      mount: (v) => {
        v.querySelectorAll("[data-focus-btn]").forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            M.activeGoalStep = Number(btn.dataset.focusBtn);
            dispatchRoute();
          };
        });
        v.querySelectorAll("[data-quiz-opt]").forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const pick = btn.dataset.quizOpt;
            const cor = btn.dataset.quizCorrect;
            const ok = pick === cor;
            v.querySelectorAll("[data-quiz-opt]").forEach((b) => b.classList.remove("on"));
            btn.classList.add("on");
            v.querySelector("#quiz-feedback").innerHTML = ok
              ? `${M.statusBadge("Done", "Correct! (49.4 - 50) / (1.2 / 6) = -0.6 / 0.2 = -3.00")}`
              : `${M.statusBadge("Failed", "Not quite — divide -0.6 by standard error (1.2 / √36 = 0.2)")}`;
          };
        });
      },
    }
  );

  /* 15. Settings root (S27) */
  M.screen(
    "settings",
    () => `
      <article data-screen="S27">
        ${M.topbar({
          title: "Settings",
          sub: "Account, appearance, AI keys & privacy",
          back: false,
        })}
        <div class="page-pad" style="padding-top:16px">
          <div class="mint-card" style="display:flex;gap:14px;align-items:center">
            <img class="avatar-photo" src="../assets/light/person-shopkeeper-woman.png" alt="Tola" style="width:60px;height:60px">
            <div style="flex:1">
              <h2 class="t-heading">Tola Adeyemi</h2>
              <p class="t-small">STEER ID: tola.shop · Owner phone</p>
              <div style="margin-top:6px">${M.statusBadge("Done", "Synced 2 min ago")}</div>
            </div>
            <button class="ctrl-btn" data-go="welcome"><span>Goals</span></button>
          </div>

          <section class="mint-section" style="margin-top:22px">
            <div class="sec-header"><h2 class="t-section">Display &amp; design</h2></div>
            <div class="row-group">
              <button class="mint-row" data-go="settings/appearance">
                <span class="row-media">${M.icon("spark")}</span>
                <span class="row-body">
                  <strong class="row-title">Appearance, text scale &amp; state inspector</strong>
                  <span class="row-sub">Version C (Mint) · 100% / 200% text zoom · Reduced motion</span>
                </span>
                <span class="row-trail">${M.statusBadge("Done", "Mint")}${M.icon("chev", "sm")}</span>
              </button>
              <button class="mint-row" data-go="welcome">
                <span class="row-media">${M.icon("grid")}</span>
                <span class="row-body">
                  <strong class="row-title">What you use STEER for</strong>
                  <span class="row-sub">${esc(M.selectedPurposes.join(" · "))}</span>
                </span>
                <span class="row-trail">${M.icon("chev", "sm")}</span>
              </button>
            </div>
          </section>

          <section class="mint-section" style="margin-top:22px">
            <div class="sec-header"><h2 class="t-section">STEER &amp; autonomy</h2></div>
            <div class="row-group">
              <button class="mint-row" data-go="tools/autonomy_get">
                <span class="row-media">${M.icon("dotring")}</span>
                <span class="row-body">
                  <strong class="row-title">What STEER may do alone</strong>
                  <span class="row-sub">Always ask before sending messages or changing money/stock</span>
                </span>
                <span class="row-trail">${M.statusBadge("Ready", "Strict")}${M.icon("chev", "sm")}</span>
              </button>
              <button class="mint-row" data-go="tools/memory_list">
                <span class="row-media">${M.icon("book")}</span>
                <span class="row-body">
                  <strong class="row-title">What STEER remembers</strong>
                  <span class="row-sub">Supplier preferences, reorder thresholds &amp; exam dates</span>
                </span>
                <span class="row-trail">${M.icon("chev", "sm")}</span>
              </button>
              <button class="mint-row" data-go="steer/voice">
                <span class="row-media">${M.icon("mic")}</span>
                <span class="row-body">
                  <strong class="row-title">Voice &amp; offline speech</strong>
                  <span class="row-sub">Natural voice online · Phone voice when offline</span>
                </span>
                <span class="row-trail">${M.icon("chev", "sm")}</span>
              </button>
            </div>
          </section>

          <section class="mint-section" style="margin-top:22px">
            <div class="sec-header"><h2 class="t-section">Shop &amp; connections</h2></div>
            <div class="row-group">
              <button class="mint-row" data-go="tools/shop_config_get">
                <span class="row-media"><img src="../assets/light/shop-interior.png" alt="Shop"></span>
                <span class="row-body">
                  <strong class="row-title">Shop configuration &amp; receipt header</strong>
                  <span class="row-sub">Currency: NGN (₦) · FEFO batch tracking enabled</span>
                </span>
                <span class="row-trail">${M.icon("chev", "sm")}</span>
              </button>
              <button class="mint-row" data-go="tools/email_fetch_recent">
                <span class="row-media">${M.icon("msg")}</span>
                <span class="row-body">
                  <strong class="row-title">Connected email &amp; channels</strong>
                  <span class="row-sub">Gmail connected · Telegram bot ready</span>
                </span>
                <span class="row-trail">${M.statusBadge("Done", "Connected")}${M.icon("chev", "sm")}</span>
              </button>
            </div>
          </section>
        </div>
      </article>
    `,
    { tab: "settings", title: "Settings" }
  );

  /* 16. Appearance (S27-appearance — Text scale 200%, Reduced motion, Global state switcher) */
  M.screen(
    "settings/appearance",
    () => `
      <article data-screen="S27-appearance">
        ${M.topbar({
          title: "Appearance & Accessibility",
          sub: "Version C · Mint visual utility system",
          back: true,
        })}
        <div class="page-pad" style="padding-top:16px">
          <div class="mint-card">
            <span class="t-label">Active design proposal</span>
            <h2 class="t-title" style="margin-top:4px">Version C — Mint (Visual Utility Marketplace)</h2>
            <p class="t-body" style="margin-top:6px">Combines Study Buddy prompt hierarchy, Shoe-commerce product cards, and Mela inline tools &amp; step focus on a high-contrast forest-and-mint palette.</p>
          </div>

          <section class="mint-section" style="margin-top:20px">
            <span class="t-label">Text size &amp; 200% reflow test (UX-STANDARDS §4)</span>
            <div class="chip-wrap" style="margin-top:8px">
              <button class="mint-chip ${M.textScale === "100" ? "on" : ""}" data-scale-pick="100">
                ${M.textScale === "100" ? M.icon("check", "sm") : ""}<span>100% Default</span>
              </button>
              <button class="mint-chip ${M.textScale === "200" ? "on" : ""}" data-scale-pick="200">
                ${M.textScale === "200" ? M.icon("check", "sm") : ""}<span>200% Large text (Single-column reflow)</span>
              </button>
            </div>
          </section>

          <section class="mint-section" style="margin-top:20px">
            <span class="t-label">Motion preference (UX-STANDARDS §5)</span>
            <div class="chip-wrap" style="margin-top:8px">
              <button class="mint-chip ${M.motionMode === "standard" ? "on" : ""}" data-motion-pick="standard">
                ${M.motionMode === "standard" ? M.icon("check", "sm") : ""}<span>Standard calm motion (160–280ms)</span>
              </button>
              <button class="mint-chip ${M.motionMode === "reduced" ? "on" : ""}" data-motion-pick="reduced">
                ${M.motionMode === "reduced" ? M.icon("check", "sm") : ""}<span>Reduced motion (120ms fades only)</span>
              </button>
            </div>
          </section>

          <section class="mint-section" style="margin-top:20px">
            <span class="t-label">Global State Inspector (Test all 5 required states on any screen)</span>
            <div class="chip-wrap" style="margin-top:8px">
              ${[
                ["normal", "Normal view"],
                ["loading", "Loading (G01)"],
                ["empty", "Empty (G02)"],
                ["offline", "Offline (G03)"],
                ["error", "Error (G04)"],
                ["permission", "No permission (G05)"],
              ]
                .map(
                  ([st, label]) => `
                    <button class="mint-chip ${M.stateMode === st ? "on" : ""}" data-set-state="${st}">
                      ${M.stateMode === st ? M.icon("check", "sm") : ""}<span>${esc(label)}</span>
                    </button>
                  `
                )
                .join("")}
            </div>
          </section>

          <section class="mint-section" style="margin-top:20px">
            <span class="t-label">All 10 status shapes &amp; words (PREMIUM-DESIGN-SYSTEM.md §6)</span>
            <div class="mint-card" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px">
              ${[
                "Draft",
                "Ready",
                "Needs you",
                "Sending",
                "Working",
                "Waiting",
                "Done",
                "Failed",
                "Unknown",
                "Offline",
              ]
                .map((s) => M.statusBadge(s))
                .join("")}
            </div>
          </section>
        </div>
      </article>
    `,
    {
      tab: "settings",
      title: "Appearance",
      mount: (v) => {
        const frame = document.getElementById("screen-frame");
        v.querySelectorAll("[data-scale-pick]").forEach((btn) => {
          btn.onclick = () => {
            M.textScale = btn.dataset.scalePick;
            frame.setAttribute("data-text-scale", M.textScale);
            dispatchRoute();
          };
        });
        v.querySelectorAll("[data-motion-pick]").forEach((btn) => {
          btn.onclick = () => {
            M.motionMode = btn.dataset.motionPick;
            frame.setAttribute("data-motion", M.motionMode);
            dispatchRoute();
          };
        });
      },
    }
  );

  /* 17. Day plan (N39 — Unified timeline combining fixed events + movable tasks + Mela active step focus) */
  M.screen(
    "dayplan",
    () => {
      const doneCount = M.DAY_BLOCKS.filter((b) => b.status === "Done").length;
      const pct = Math.round((doneCount / M.DAY_BLOCKS.length) * 100);

      return `
        <article data-screen="N39">
          ${M.topbar({
            title: "Today's Day Plan",
            sub: "Wednesday · Fixed events & movable tasks",
            back: true,
            rightHtml: `<button class="ctrl-btn" id="add-day-block">${M.icon("plus", "sm")}<span>Add</span></button>`,
          })}
          <div class="page-pad" style="padding-top:16px">
            <div class="mint-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <span class="t-label">Daily goal progress</span>
                <span class="t-small num">${doneCount} of ${M.DAY_BLOCKS.length} blocks done (${pct}%)</span>
              </div>
              <h2 class="t-heading" style="margin-top:4px">Restock shop staples &amp; complete Chapter 4 hypothesis testing</h2>
              <div class="mint-meter" style="margin-top:10px"><i style="width:${pct}%"></i></div>
            </div>

            <section class="mint-section" style="margin-top:20px">
              <div class="sec-header">
                <h2 class="t-section">Unified timeline</h2>
                <button class="sec-link" data-go="steer/chat">${M.icon("spark", "sm")}<span>Re-balance with STEER</span></button>
              </div>
              <div style="display:flex;flex-direction:column;gap:12px">
                ${M.DAY_BLOCKS.map((b, idx) => {
                  const isNow = b.status === "Working";
                  const isDone = b.status === "Done";
                  return `
                    <div class="mint-card ${isNow ? "active-step" : isDone ? "dimmed-step" : ""}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                        <span class="t-body-strong num">${esc(b.time)} · ${esc(b.dur)}</span>
                        <button type="button" class="ctrl-btn" data-toggle-block="${idx}" aria-label="Toggle status for ${esc(b.title)}">
                          ${M.statusBadge(b.status, isNow ? "Happening now" : b.status)}
                        </button>
                      </div>
                      <div style="display:flex;gap:12px;align-items:center;margin-top:10px">
                        ${
                          b.photo
                            ? `<img class="avatar-photo" src="${b.photo}" alt="${esc(b.title)}">`
                            : `<span class="row-media">${M.icon(b.kind === "Shop" ? "bag" : b.kind === "Money" ? "wallet" : "book")}</span>`
                        }
                        <div style="flex:1">
                          <h3 class="t-heading">${esc(b.title)}</h3>
                          <p class="t-small">${esc(b.sub)}</p>
                        </div>
                        <button type="button" class="ctrl-btn" data-edit-block="${idx}" aria-label="Edit ${esc(b.title)}">
                          ${M.icon("pen", "sm")}<span>Edit</span>
                        </button>
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            </section>
          </div>
        </article>
      `;
    },
    {
      tab: "home",
      title: "Day plan",
      mount: (v) => {
        v.querySelectorAll("[data-toggle-block]").forEach((btn) => {
          btn.onclick = () => {
            const b = M.DAY_BLOCKS[Number(btn.dataset.toggleBlock)];
            b.status = b.status === "Done" ? "Ready" : "Done";
            M.toast(`${b.title}: marked ${b.status}`);
            dispatchRoute();
          };
        });
        const openBlockSheet = (idx) => {
          const b =
            idx !== null
              ? M.DAY_BLOCKS[idx]
              : { time: "15:00", dur: "30 min", title: "", sub: "Reminder 10 min before", status: "Ready", kind: "Shop" };
          M.openSheet(`
            <h2 class="t-title">${idx !== null ? "Edit timeline block" : "Add timeline block"}</h2>
            <label class="field-group">
              <span class="t-label">Block title</span>
              <input class="field-input" id="blk-title" value="${esc(b.title)}" placeholder="e.g. Check evening delivery">
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <label class="field-group">
                <span class="t-label">Start time</span>
                <input class="field-input num" id="blk-time" value="${esc(b.time)}">
              </label>
              <label class="field-group">
                <span class="t-label">Duration</span>
                <input class="field-input num" id="blk-dur" value="${esc(b.dur)}">
              </label>
            </div>
            <div class="field-group">
              <span class="t-label">Reminder lead time</span>
              <div class="chip-wrap" style="margin-top:8px">
                ${["At start", "5 min before", "10 min before", "15 min before"]
                  .map(
                    (r, i) => `
                      <button type="button" class="mint-chip ${i === 2 ? "on" : ""}" data-rem-pick="${esc(r)}">
                        ${i === 2 ? M.icon("check", "sm") : ""}<span>${esc(r)}</span>
                      </button>
                    `
                  )
                  .join("")}
              </div>
            </div>
            <button class="mint-btn primary block" style="margin-top:18px" id="save-blk-btn">Save block</button>
          `);
          document.getElementById("save-blk-btn").onclick = () => {
            const titleVal = document.getElementById("blk-title").value.trim() || "New schedule block";
            const timeVal = document.getElementById("blk-time").value.trim() || "15:00";
            const durVal = document.getElementById("blk-dur").value.trim() || "30 min";
            if (idx !== null) {
              b.title = titleVal;
              b.time = timeVal;
              b.dur = durVal;
            } else {
              M.DAY_BLOCKS.push({
                id: "b" + (M.DAY_BLOCKS.length + 1),
                time: timeVal,
                dur: durVal,
                title: titleVal,
                sub: "Reminder 10 min before",
                status: "Ready",
                kind: "Shop",
              });
            }
            M.closeSheet();
            M.toast("Day plan updated");
            dispatchRoute();
          };
        };
        v.querySelectorAll("[data-edit-block]").forEach((btn) => {
          btn.onclick = () => openBlockSheet(Number(btn.dataset.editBlock));
        });
        v.querySelector("#add-day-block").onclick = () => openBlockSheet(null);
      },
    }
  );

  /* ---------- Global Click Delegation ---------- */
  document.addEventListener("click", (e) => {
    const goBtn = e.target.closest("[data-go]");
    if (goBtn) {
      e.preventDefault();
      M.go(goBtn.dataset.go);
      return;
    }
    if (e.target.closest("[data-back]")) {
      e.preventDefault();
      M.back();
      return;
    }
    if (e.target.closest("[data-close-sheet]")) {
      e.preventDefault();
      M.closeSheet();
      return;
    }
    const stBtn = e.target.closest("[data-set-state]");
    if (stBtn) {
      e.preventDefault();
      M.stateMode = stBtn.dataset.setState;
      const pill = document.getElementById("sys-mode-pill");
      if (pill) {
        pill.textContent = M.stateMode === "offline" ? "Offline mode" : "Offline-ready";
      }
      dispatchRoute();
      return;
    }
    const stdBtn = e.target.closest("[data-std-act]");
    if (stdBtn) {
      e.preventDefault();
      const act = stdBtn.dataset.stdAct;
      if (act === "Ask STEER") {
        M.go("steer/chat");
        return;
      }
      if (act === "More") {
        M.openSheet(`
          <h2 class="t-title">More item actions</h2>
          <div class="row-group" style="margin-top:14px">
            <button class="mint-row" data-close-sheet onclick="STEER.toast('Duplicate copy created')">
              <span class="row-body"><strong class="row-title">Duplicate</strong><span class="row-sub">Create an editable copy</span></span>
            </button>
            <button class="mint-row" data-close-sheet onclick="STEER.toast('Last change undone')">
              <span class="row-body"><strong class="row-title">Undo last change</strong><span class="row-sub">Revert to previous state</span></span>
            </button>
            <button class="mint-row" id="std-delete-confirm">
              <span class="row-body"><strong class="row-title" style="color:var(--danger-text)">Delete item</strong><span class="row-sub">Asks for confirmation first</span></span>
              <span class="row-trail">${M.statusBadge("Failed", "Delete")}</span>
            </button>
          </div>
        `);
        const delBtn = document.getElementById("std-delete-confirm");
        if (delBtn) {
          delBtn.onclick = () => {
            M.confirmAction({
              title: "Delete this item?",
              consequence: "Moves the item to trash. You can undo within 10 seconds.",
              specLines: [["Action", "Delete item"], ["Recovery", "Undo available"]],
              confirmLabel: "Confirm delete",
              onConfirmed: () => M.toast("Item deleted", () => M.toast("Item restored")),
            });
          };
        }
        return;
      }
      M.toast(`${act}: Saved`, () => M.toast("Action undone"));
    }
  });

  window.addEventListener("hashchange", dispatchRoute);
  window.addEventListener("DOMContentLoaded", dispatchRoute);
})();
