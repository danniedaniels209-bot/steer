/* Holding screens for areas other agents are building, so the bottom bar works end to end.
   A real screen registered in screens/<agent>.js with the same route replaces these (K.screen replaces by route). */
(function () {
  const K = window.K;
  const hold = (route, tab, title, owner, bg) => {
    if (K.routes.some((r) => r.pattern === route)) return;  // already built by its owner
    K.screen(route, { tab, bg, render: () => `<div class="top"><span style="width:48px"></span><div class="ttl">${title}</div><span style="width:48px"></span></div>
      <div class="page" style="padding-top:24px">${K.headline([[title, "k"], ["coming next.", "g"]], "l")}
      <p class="sub">${owner} is building this screen with the shared kit.</p></div>` });
  };
  hold("chat", "chat", "Chat", "Codex", "messages");
  hold("shop", "shop", "Shop", "Antigravity", "shop-home");
  hold("me", "me", "Me", "Codex", "me-settings");
  hold("tools", "today", "All tools", "Antigravity", "horizon-motion-field");
  hold("learn", "today", "Learn", "Antigravity", "learn-pages-wave");
  hold("money", "today", "Money", "Antigravity", "corp-treasury-columns");
  hold("dayplan", "today", "Day plan", "Antigravity", "plan-skylight-horizon");
  hold("activity", "today", "Activity", "Claude", "activity-tunnel");
  hold("code", "today", "Code studio", "Claude", "code-studio");
})();
