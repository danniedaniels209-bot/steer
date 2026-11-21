/* Baseline Shop and Settings roots so the bar works end to end.
   Antigravity owns Shop (replace "shop" and add shop/*), Codex owns Settings (replace "settings" and settings/*). */
(function () {
  const S = window.STEER, U = S.ui, I = S.icon, esc = S.esc;
  const QA = [["New sale", "shop_sale_record", "plus"], ["Products", "shop_products_list", "box"], ["Stock in", "shop_receipt_stock_in", "scan"], ["Debtors", "shop_debtors_list", "wallet"], ["Orders", "shop_catalog_orders_list", "list"], ["Reports", "shop_sales_report", "chart"], ["Promotions", "shop_promotions_list", "spark"], ["Customers", "shop_customers_list", "people"]];
  S.screen("shop", () => `<div class="top"><div class="title">Shop</div><button class="iconbtn" aria-label="Search products" data-go="tools/shop_product_lookup">${I("search")}</button></div>
    <div class="page stg">
      <div class="hero" style="margin-top:12px"><div class="glow"></div><div class="label">Sales today · shift open</div><div class="big num" data-count="48200" data-pre="₦">₦0</div><div class="sub">14 sales · ₦6,300 more than yesterday</div><button class="act" data-go="tools/shop_today_summary">Today's summary <span class="circ">${I("arrow", "s")}</span></button></div>
      <div class="section"><div class="quick">${QA.map(([l, n, i]) => `<button class="qa" data-go="tools/${n}"><span class="c">${I(i)}</span><span>${l}</span></button>`).join("")}</div></div>
      <div class="section">${U.sectionHead("Running low", "Reorder", "tools/shop_reorder_plan_preview")}<div class="rows">${[["Indomie (carton)", "1 left · reorder at 5"], ["Rice 50kg", "4 left · reorder at 6"], ["Peak milk (carton)", "6 left · reorder at 10"]].map(([a, b]) => U.row({ icon: "box", title: a, sub: b, go: "tools/shop_product_upsert" })).join("")}</div></div>
      <div class="section">${U.sectionHead("Recent sales", "All", "tools/shop_sales_list")}<div class="rows">${[["₦3,500", "2 items · cash · 9:41"], ["₦12,000", "Mr. Okafor · on credit · 9:20"]].map(([a, b]) => U.row({ icon: "bag", title: a, sub: b, go: "tools/shop_sale_get" })).join("")}</div></div>
      <div class="section">${U.row({ icon: "grid", title: "All 64 shop tools", sub: "Stock, suppliers, orders, labels, shifts", go: "tools" })}</div>
    </div>
    <div class="actionbar"><button class="btn primary block arrow" data-go="tools/shop_sale_record"><span>New sale</span><span class="circ">${I("plus", "s")}</span></button></div>`);

  const GROUPS = [
    ["You", [["people", "Account and profile", "Name, STEER ID, photo"], ["sliders", "What you use STEER for", "Changes Home and Tools order"]]],
    ["STEER", [["spark", "AI models and keys", "Smart · Fast · your own keys with guides"], ["mic", "Voice", "Natural voice on · phone voice when offline"], ["list", "Skills", "3 saved skills"], ["lock", "What STEER may do alone", "Ask me first for anything that leaves the app"]]],
    ["Connections", [["msg", "Email and Telegram", "Gmail connected"], ["cal", "Calendar", "Not set up"], ["wifi", "Nearby and calls", "Wi-Fi and hotspot calls on"]]],
    ["Phone", [["bell", "Notifications and quiet hours", "Quiet 22:00 to 07:00"], ["key", "Privacy and app lock", "Lock with fingerprint"], ["file", "Storage and sync", "Synced 2 min ago"]]],
    ["More", [["q", "Help and guides", ""], ["grid", "Admin", "For shop owners with staff"]]],
  ];
  S.screen("settings", () => `<div class="top"><div class="title">Settings</div><span></span></div><div class="page stg">${GROUPS.map(([g, rows]) => `<div class="section" style="margin-top:24px">${U.sectionHead(g)}<div class="rows">${rows.map(([i, t, s]) => U.row({ icon: i, title: t, sub: s, go: "settings/" + encodeURIComponent(t) })).join("")}</div></div>`).join("")}</div>`);
  S.screen("settings/:section", ({ section }) => U.top({ title: section }) + `<div class="page">${U.empty({ icon: "gear", title: section, sub: "Codex is designing this page from master flow file 20.", action: "Back to Settings", go: "settings" })}</div>`, { tab: "settings" });
})();
