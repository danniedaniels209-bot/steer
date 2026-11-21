/* Antigravity screens: matched 1:1 to docs/design/screens-final/ (approved 2026-11-19).
   Rules enforced across every screen:
   1. Exact layout, section order, labels, chips, rows, primary CTA (black pill + orange knob),
      lit bottom bar tab and background photo from each image in screens-final/.
   2. Zero fake data, zero invented people names, zero pre-filled sample inputs.
      Real engine records fill the same rows via K.load / K.api; money in Naira only (₦, U+20A6).
   3. Strictly monochrome + single orange accent (--orange); no emoji; targets >= 44px;
      every external/destructive action gated by K.confirm; unsupported controls disabled ("Not available yet").
   4. Preserves all kit animations (falling K.headline, staggered lift-in, orange button streak,
      count-up on real numbers, skeleton shimmer, smooth sheets) respecting K.reduced(). */
(function () {
  "use strict";
  const _K = window.K;
  if (!_K) return;
  const K = new Proxy(_K, {
    get(t, p) {
      if (p === "screen") return (pat, def) => t.screen(pat, def && def.mount ? { ...def, mount: (v, prm) => def.mount(v.firstElementChild || v, prm) } : def);
      const val = t[p];
      return typeof val === "function" ? val.bind(t) : val;
    },
    set(t, p, val) { t[p] = val; return true; },
  });
  const I = K.icon, E = K.esc;

  /* ---------- Crisp stroke icons matching screens-final/ ---------- */
  const FG_PATHS = {
    store: '<path d="M4 10.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-8.5"/><path d="M3 10.5 4.6 5.5A1.5 1.5 0 0 1 6 4.5h12a1.5 1.5 0 0 1 1.4 1l1.6 5a2.3 2.3 0 0 1-4.2 1 2.3 2.3 0 0 1-4.8 0 2.3 2.3 0 0 1-4.8 0 2.3 2.3 0 0 1-4.2-1Z"/><path d="M9.5 20.5v-5h5v5"/>',
    box: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
    boxes: '<path d="M12 2.5 7 5.3v5.4L12 13.5l5-2.8V5.3L12 2.5Z"/><path d="M7 11.5 2.5 14v5L7 21.5l4.5-2.5v-5"/><path d="M17 11.5 21.5 14v5L17 21.5l-4.5-2.5v-5"/>',
    wallet: '<rect x="3.5" y="6" width="17" height="12.5" rx="2.5"/><path d="M15 12.25h5.5M17.5 12.25h.01"/>',
    wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9l-4.6 4.6a1.6 1.6 0 0 0 2.3 2.3l4.6-4.6a4.5 4.5 0 0 0 5.9-5.9l-2.3 2.3-2.3-2.3 2.3-2.3Z"/>',
    receipt: '<path d="M6 3.5h12v17l-2.5-1.5L13 20.5 10.5 19 8 20.5 6 19.2V3.5Z"/><path d="M9.5 9h5M9.5 13h5"/>',
    cart: '<circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17.5" cy="19.5" r="1.4"/><path d="M3.5 5h2.4l2.1 10.5h10.2l1.8-7.5H6.8"/>',
    scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7 12h10"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3.2 1.8"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 5v4h4M12 8v4l2.8 1.6"/>',
    tag: '<path d="M4 11.5V5.5A1.5 1.5 0 0 1 5.5 4h6l8 8-6 6-8-8Z"/><circle cx="8.5" cy="8.5" r="1"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
    listcheck: '<path d="m4.5 7 1.5 1.5 2.5-2.5M11 7h8.5M4.5 12.5 6 14l2.5-2.5M11 12.5h8.5M4.5 18 6 19.5 8.5 17M11 18h8.5"/>',
    building: '<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="M9 8h1.5M13.5 8H15M9 12h1.5M13.5 12H15M10 20v-4h4v4"/>',
    chart: '<path d="M4.5 19.5h15M7.5 16v-5M12 16V7.5M16.5 16v-7"/>',
    download: '<path d="M12 4.5v10m0 0 3.5-3.5M12 14.5 8.5 11M5 18.5h14"/>',
    pin: '<path d="M12 20.5s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z"/><circle cx="12" cy="10.5" r="2"/>',
    xcircle: '<circle cx="12" cy="12" r="8.5"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/>',
    calc: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 7.5h7M8.5 12h1.5M12 12h1.5M15.5 12h.5M8.5 15.5h1.5M12 15.5h1.5M15.5 15.5h.5"/>',
    printer: '<path d="M7 8V4.5h10V8M6.5 16.5H5A1.5 1.5 0 0 1 3.5 15v-4.5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5V15a1.5 1.5 0 0 1-1.5 1.5h-1.5"/><rect x="7" y="13.5" width="10" height="6" rx="1"/>',
    truck: '<path d="M3.5 7h10v9h-10V7ZM13.5 10h3.8l2.2 2.5V16h-6v-6Z"/><circle cx="7.5" cy="17.5" r="1.7"/><circle cx="16.5" cy="17.5" r="1.7"/>',
    percent: '<circle cx="12" cy="12" r="8.5"/><path d="m9 15 6-6"/><circle cx="9.5" cy="9.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="14.5" r=".9" fill="currentColor"/>',
    checkbox: '<rect x="4.5" y="4.5" width="15" height="15" rx="3"/>',
    userc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="9.5" r="2.6"/><path d="M7.5 17.5a5 5 0 0 1 9 0"/>',
    piggy: '<path d="M5 12.5a6.5 6.5 0 0 1 11.8-3.6L19 9.5v4l-2 .6A6.5 6.5 0 0 1 5 12.5Z"/><path d="M8.5 17.5v2.5M14 17.5v2.5M15 11.5h.01M9.5 8.5h3"/>',
    camera: '<rect x="3.5" y="7" width="17" height="12" rx="2.5"/><path d="M8.5 7 10 4.8h4L15.5 7"/><circle cx="12" cy="13" r="3"/>',
    layers: '<path d="m12 4 8 4.2-8 4.2-8-4.2L12 4Z"/><path d="m4 12.2 8 4.2 8-4.2M4 16.2 12 20.4l8-4.2"/>',
    key: '<circle cx="8.5" cy="14.5" r="3.5"/><path d="M11 12 19.5 3.5M16.5 6.5l2 2M14 9l2 2"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.6 2.6 0 0 1 4.6 1.6c0 1.6-2.1 2-2.1 3.3M12 17.5h.01"/>',
    caption: '<rect x="3.5" y="6" width="17" height="12" rx="2.5"/><path d="M7.5 11h3M13.5 11h3M7.5 14.5h5.5M15 14.5h1.5"/>',
    checkc: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.8-5"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM18 14h2v2M14 19h6v-2"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5Z"/>',
    image: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.4"/><path d="m20 15.5-4.5-4.5-5.5 5.5-2.2-2.2L4 18"/>',
    folder: '<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z"/>',
    plane: '<path d="m3.5 12 17-7-4 15-4.5-5-4.5 2 1-5-5 0Z"/>',
    flag: '<path d="M5.5 20.5v-16h11l-2.2 4.5 2.2 4.5h-11"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.5 1.5M16.5 16.5 18 18M18 6l-1.5 1.5M7.5 16.5 6 18"/>',
    sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#fff"/><circle cx="15" cy="12" r="2" fill="#fff"/><circle cx="11" cy="17" r="2" fill="#fff"/>',
    listnum: '<path d="M10 7h10M10 12h10M10 17h10M5 7h1.5v2M5 12h2l-2 2.5h2"/>',
    route: '<circle cx="6.5" cy="6.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/><path d="M8.5 6.5h6a2.5 2.5 0 0 1 0 5h-5a2.5 2.5 0 0 0 0 5h6"/>',
    cloud: '<path d="M7.5 18h9.5a3.5 3.5 0 0 0 .7-6.9A5 5 0 0 0 8 9.2 3.8 3.8 0 0 0 7.5 18Z"/>',
    briefcase: '<rect x="3.5" y="7" width="17" height="12.5" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12h17"/>',
    table: '<rect x="4" y="4.5" width="16" height="15" rx="2"/><path d="M4 9.5h16M10 9.5v10"/>',
    upload: '<path d="M6 3.5h8l4.5 4.5v12.5H6V3.5Z"/><path d="M12 16v-5.5m0 0-2.5 2.5M12 10.5l2.5 2.5"/>',
    pushpin: '<path d="M9 4.5h6l-1 5 2.5 2.5v1.5H7.5V12L10 9.5l-1-5Z"/><path d="M12 13.5V20"/>',
    headset: '<path d="M4.5 13a7.5 7.5 0 0 1 15 0v4.5a2 2 0 0 1-2 2h-1.5v-5.5H19M4.5 13v4.5a2 2 0 0 0 2 2H8v-5.5H4.5"/>',
    dots: '<circle cx="6" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18" cy="12" r="1.6" fill="currentColor"/>',
  };
  const IC = (name, cls = "s") => FG_PATHS[name]
    ? `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${FG_PATHS[name]}</svg>`
    : I(name, cls);

  /* ---------- Scoped styles (final screens system + shared legacy classes during area-by-area migration) ---------- */
  const css = document.createElement("style");
  css.textContent = `
  /* Final screens layout grammar (matching docs/design/screens-final/*.jpg) */
  #view > .route{min-height:100%;display:flex;flex-direction:column}
  .fg-top{display:flex;align-items:center;gap:10px;min-height:52px;padding:6px var(--gut) 2px;position:relative;z-index:2}
  .fg-top .ib{width:44px;height:44px;background:rgba(255,255,255,.52);border:1.2px solid rgba(255,255,255,.88);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
  .fg-brand{display:inline-flex;align-items:center;gap:6px;font:700 15px var(--head);letter-spacing:.02em;color:var(--ink)}
  .fg-brand svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2.1;stroke-linecap:round}
  .fg-top .fg-menu{margin-left:auto}
  .fg-n39top{display:flex;align-items:center;gap:8px;min-height:52px;padding:6px var(--gut) 4px;position:relative;z-index:2}
  .fg-n39-back{display:inline-flex;align-items:center;gap:5px;min-height:44px;padding:0 14px 0 10px;border-radius:999px;
    background:rgba(255,255,255,.78);border:1.2px solid rgba(255,255,255,.94);color:var(--ink);font:650 13.5px var(--body);
    backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
  .fg-n39-date{flex:1;min-width:0;text-align:center;font:750 18px/1.1 var(--head);letter-spacing:-.02em;color:var(--ink)}
  .fg-n39-done{display:inline-flex;align-items:center;gap:5px;min-height:44px;padding:0 14px;border-radius:999px;
    background:linear-gradient(180deg,#FF7A2A,var(--orange));color:#fff;font:650 13.5px var(--body);
    box-shadow:0 6px 16px rgba(255,91,18,.32);transition:opacity .18s}
  .fg-n39-done[disabled]{opacity:.45;box-shadow:none;cursor:not-allowed}

  .fg-shell{flex:1;display:flex;flex-direction:column;position:relative;overflow-x:clip;padding:2px var(--gut) 6px}
  .fg-shell::before{content:"";position:absolute;left:0;right:0;top:calc(-1*var(--st) - 68px);height:310px;z-index:-1;pointer-events:none;
    background:linear-gradient(180deg,rgba(238,238,238,.86) 0%,rgba(238,238,238,.52) 55%,rgba(238,238,238,0) 100%)}
  .fg-hl{margin:0 0 8px}
  .fg-hl .hl.xl{line-height:.95;letter-spacing:-.03em}
  .fg-stack{display:flex;flex-direction:column;gap:7px}

  .fg-card{border-radius:17px;padding:9px 12px;background:rgba(255,255,255,.68);border:1.2px solid rgba(255,255,255,.9);
    backdrop-filter:blur(16px) saturate(1.08);-webkit-backdrop-filter:blur(16px) saturate(1.08);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.92),0 6px 18px rgba(0,0,0,.045)}
  .fg-card.tight{padding:6px 9px}
  .fg-hd{font:700 12.5px/1.2 var(--body);color:var(--ink);margin-bottom:6px;letter-spacing:-.01em}

  .fg-metrics{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));align-items:center}
  .fg-metrics>div{padding:2px 9px}
  .fg-metrics>div:first-child{padding-left:2px}
  .fg-metrics>div+div{border-left:1px solid rgba(0,0,0,.1)}
  .fg-metrics small{display:block;font:500 11.5px/1.25 var(--body);color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .fg-metrics b{display:block;font:750 clamp(15.5px,4.6vw,20px)/1.2 var(--head);color:var(--ink);margin-top:3px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .fg-metrics button.fg-mbtn{display:block;width:100%;text-align:left;min-height:44px;padding:2px 0}

  .fg-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:7px}
  .fg-tilebtn{display:flex;align-items:center;gap:7px;min-width:0;min-height:44px;padding:6px 9px;border-radius:13px;
    background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.9);color:var(--ink);font:650 12px/1.18 var(--body);
    text-decoration:none;text-align:left;transition:transform 90ms var(--ease)}
  .fg-tilebtn:active{transform:scale(.97)}
  .fg-tilebtn svg{flex:none}
  .fg-tilebtn span{min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .fg-add4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
  .fg-add4b{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-width:0;min-height:58px;padding:7px 4px;border-radius:13px;
    background:rgba(255,255,255,.68);border:1px solid rgba(255,255,255,.92);color:var(--ink);font:650 11px/1.15 var(--body);text-align:center;transition:transform 90ms var(--ease)}
  .fg-add4b:active{transform:scale(.97)}
  .fg-one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .fg-week7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;text-align:center}
  .fg-week7 .wdc small{display:block;font:600 11px var(--body);color:var(--ink-3);margin-bottom:4px}
  .fg-week7 .wdc span{display:grid;place-items:center;min-height:40px;border-radius:11px;background:rgba(255,255,255,.72);border:1px solid rgba(255,255,255,.92);font:650 13px var(--body);color:var(--ink)}
  .fg-week7 .wdc.on span{background:var(--ink);color:#fff;border-color:var(--ink)}
  .fg-darkbar{display:flex;align-items:center;gap:10px;min-height:48px;padding:6px 14px;border-radius:16px;color:#fff;width:100%;text-align:left;
    background:linear-gradient(100deg,#111 45%,rgba(220,78,12,.92) 88%,#FF7A2A 100%);box-shadow:0 8px 20px rgba(0,0,0,.18);font:650 13.5px var(--body)}
  .fg-darkbar .sp{flex:1;min-width:0}
  .fg-range{width:100%;accent-color:var(--ink);height:6px;margin:8px 0 4px}
  .fg-toggle{width:46px;height:28px;border-radius:999px;background:rgba(0,0,0,.18);position:relative;flex:none;display:inline-block;transition:background .18s}
  .fg-toggle::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.2);transition:transform .18s}
  .fg-toggle[aria-pressed="true"],.fg-swrow[aria-checked="true"] .fg-toggle{background:var(--ink)}
  .fg-toggle[aria-pressed="true"]::after,.fg-swrow[aria-checked="true"] .fg-toggle::after{transform:translateX(18px);background:var(--orange)}

  .fg-tray{display:flex;align-items:center;gap:5px;overflow-x:auto;scrollbar-width:none}
  .fg-tray::-webkit-scrollbar{display:none}
  .fg-pill{flex:none;min-height:44px;min-width:44px;padding:0 11px;border-radius:13px;display:inline-flex;align-items:center;justify-content:center;gap:6px;
    background:rgba(255,255,255,.68);border:1px solid rgba(255,255,255,.92);font:650 12.5px var(--body);color:var(--ink);white-space:nowrap;
    transition:transform 90ms var(--ease),background .18s,color .18s}
  .fg-pill:active{transform:scale(.97)}
  .fg-pill[aria-pressed="true"],.fg-pill.on{background:var(--ink);color:#fff;border-color:var(--ink)}
  .fg-pill[disabled]{opacity:.52;cursor:not-allowed}

  .fg-row{display:flex;align-items:center;gap:11px;width:100%;min-height:44px;padding:4px 2px;color:var(--ink);text-decoration:none;text-align:left;transition:opacity 120ms}
  .fg-row+.fg-row{border-top:1px solid rgba(0,0,0,.08);margin-top:4px;padding-top:8px}
  .fg-row:active{opacity:.72}
  .fg-ic{width:34px;height:34px;border-radius:10px;flex:none;display:grid;place-items:center;background:rgba(255,255,255,.82);border:1px solid rgba(255,255,255,.95);color:var(--ink)}
  .fg-tx{flex:1;min-width:0}
  .fg-tx b{display:block;font:650 14px/1.25 var(--body);color:var(--ink)}
  .fg-tx span{display:block;font:450 12.5px/1.35 var(--body);color:var(--ink-3);margin-top:1px}
  .fg-val{flex:none;font:650 13px var(--body);color:var(--ink-2);font-variant-numeric:tabular-nums;display:inline-flex;align-items:center;gap:6px}

  .fg-search{display:flex;align-items:center;gap:9px;min-height:48px;padding:0 8px 0 14px;border-radius:999px;
    background:rgba(255,255,255,.62);border:1.2px solid rgba(255,255,255,.9);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
  .fg-search:focus-within{border-color:var(--orange)}
  .fg-search input{flex:1;min-width:0;border:0;outline:0;background:none;font:450 14px var(--body);color:var(--ink);min-height:44px}
  .fg-search input::placeholder{color:var(--ink-3)}
  .fg-search .i{color:var(--ink-2)}

  .fg-ask{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 6px 0 14px;border-radius:999px;width:100%;
    background:rgba(255,255,255,.68);border:1.2px solid rgba(255,255,255,.9);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
    color:var(--ink-2);font:550 14px var(--body);text-decoration:none}
  .fg-ask .fg-mic{margin-left:auto;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:var(--ink)}

  .fg-fields2{display:grid;grid-template-columns:1fr 1fr;gap:9px}
  .fg-f{min-width:0}
  .fg-f label{display:block;font:650 11.5px/1.2 var(--body);color:var(--ink-2);margin-bottom:5px}
  .fg-inwrap{position:relative;display:flex;align-items:center}
  .fg-in{width:100%;min-height:44px;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.7);border:1px solid rgba(255,255,255,.95);
    font:500 13.5px var(--body);color:var(--ink);outline:none;transition:border-color .16s}
  .fg-in:focus{border-color:var(--orange)}
  .fg-in::placeholder{color:var(--ink-3);font-weight:450}
  .fg-in.has-ic{padding-right:34px}
  .fg-in-ic{position:absolute;right:8px;color:var(--ink-3);pointer-events:none}

  .fg-stepper{display:inline-flex;align-items:center;gap:2px}
  .fg-stepper button{width:34px;height:38px;border-radius:10px;display:grid;place-items:center;font:700 16px var(--body);color:var(--ink);background:rgba(255,255,255,.65)}
  .fg-stepper button:active{transform:scale(.92)}
  .fg-stepper span{min-width:22px;text-align:center;font:700 13.5px var(--body);font-variant-numeric:tabular-nums}

  .fg-cta{position:sticky;bottom:0;z-index:5;margin-top:auto;padding:14px 0 8px}
  .fg-cta .go{min-height:54px;padding:5px 6px 5px 18px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),0 14px 28px rgba(0,0,0,.32)}
  .fg-cta .go .gl b{font-size:15px}
  .fg-cta .go .gk{width:44px;height:44px}

  .fg-na{font:500 11px var(--body);color:var(--ink-3);margin-left:4px}

  /* Legacy .ag-* classes kept for Areas 2-6 until migrated area-by-area */
  .ag-page{position:relative;overflow-x:clip;padding:8px var(--gut) 28px}
  .ag-page.veil::before{content:"";position:absolute;left:0;right:0;top:calc(-1*var(--st) - 68px);height:320px;z-index:-1;pointer-events:none;
    background:linear-gradient(180deg,rgba(242,242,242,.92) 0%,rgba(242,242,242,.72) 52%,rgba(242,242,242,0) 100%)}
  .ag-lift{animation:agLift .42s var(--ease) var(--d,0ms) both}
  @keyframes agLift{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  @media (prefers-reduced-motion:reduce){.ag-lift{animation:none!important}}
  .ag-sp{margin-top:16px}
  .ag-sp-lg{margin-top:22px}
  .ag-cta-dock{margin-top:22px}
  .ag-card{border-radius:24px;padding:18px;background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.06);box-shadow:0 10px 26px rgba(0,0,0,.06)}
  .ag-qcard{border-radius:24px;padding:16px 16px 18px;background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.06);box-shadow:0 10px 26px rgba(0,0,0,.06)}
  .ag-qcard .ag-qhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
  .ag-qcard .ag-qhead h2{font:650 18px var(--head);letter-spacing:-.02em;color:var(--ink)}
  .ag-qcard .ag-qhead .link{min-height:36px;font-size:14px}
  .ag-qcard .qk .c{background:var(--mist);border-color:rgba(0,0,0,.06);box-shadow:none}
  .ag-qcard .qk.on .c{background:var(--ink);color:#fff;border-color:var(--ink)}
  .ag-sec{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin-top:20px;margin-bottom:10px;padding:2px 14px;border-radius:999px;
    background:rgba(246,246,246,.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.85)}
  .ag-sec h2{font:650 17px var(--head);letter-spacing:-.015em;color:var(--ink)}
  .ag-sec .link{min-height:40px;font-size:14px}
  .ag-rows{border-radius:24px;overflow:hidden;background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.06);box-shadow:0 10px 26px rgba(0,0,0,.06)}
  .ag-rows .row{color:var(--ink);text-decoration:none}
  .ag-rows .row:active{background:rgba(0,0,0,.04)}
  .ag-rows .row .th{background:var(--mist);color:var(--ink)}
  .ag-clamp2,.row .tx span.ag-clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ag-link-reset{color:inherit;text-decoration:none;display:block}
  a.tile,a.qk,a.row,a.link{text-decoration:none}
  a.qk{color:var(--ink)}
  .ag-stat3-wrap{background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.06);box-shadow:0 10px 26px rgba(0,0,0,.06)}
  .ag-stat3-wrap b{font-size:clamp(18px,5.2vw,23px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tiles .tile .tt b{font-size:16px}
  .tiles .tile .tt small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ag-searchbar{display:flex;align-items:center;gap:10px;margin-top:16px}
  .ag-searchwrap{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:52px;padding:0 16px;border-radius:999px;
    background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.09);box-shadow:0 8px 22px rgba(0,0,0,.06)}
  .ag-searchwrap:focus-within{border-color:var(--orange)}
  .ag-searchwrap input{flex:1;min-width:0;border:0;outline:0;background:none;font:500 15.5px var(--body);color:var(--ink);min-height:46px}
  .ag-searchwrap input::placeholder{color:var(--grey)}
  .ag-searchwrap .i{color:var(--ink-3)}
  .ag-st{display:inline-flex;align-items:center;gap:5px;min-height:28px;padding:0 10px;border-radius:999px;font:650 12px/1 var(--body);
    background:rgba(10,10,10,.07);color:var(--ink);align-self:flex-start;white-space:nowrap}
  .ag-st.accent{background:rgba(255,91,18,.14);color:var(--orange-ink)}
  .ag-st.dark{background:rgba(255,255,255,.14);color:#fff}
  .ag-seg{display:grid;grid-template-columns:repeat(var(--cols,2),1fr);gap:4px;padding:4px;border-radius:999px;margin-top:16px;
    background:rgba(255,255,255,.86);border:1px solid rgba(0,0,0,.07)}
  .ag-seg button{min-height:44px;border-radius:999px;font:600 14.5px var(--body);color:var(--ink-3)}
  .ag-seg button[aria-selected="true"]{background:var(--ink);color:#fff}
  .ag-form{display:grid;gap:14px}
  .ag-field{display:grid;gap:6px}
  .ag-field label{font:650 12.5px var(--body);letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}
  .ag-input,.ag-select,.ag-textarea{width:100%;min-height:50px;padding:12px 15px;border-radius:16px;border:1.5px solid rgba(0,0,0,.12);
    background:#fff;color:var(--ink);font:500 15.5px/1.4 var(--body);outline:none;transition:border-color .18s}
  .ag-input:focus,.ag-select:focus,.ag-textarea:focus{border-color:var(--orange)}
  .ag-input::placeholder,.ag-textarea::placeholder{color:var(--grey);font-weight:400}
  .ag-textarea{min-height:104px;resize:vertical}
  .ag-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .ag-note{font:450 13.5px/1.45 var(--body);color:var(--ink-3)}
  .detail{position:relative}
  .ag-dtop{position:sticky;top:8px;z-index:6;display:flex;align-items:center;justify-content:space-between;padding:8px var(--gut) 0;margin-bottom:-56px;pointer-events:none}
  .ag-dtop>*{pointer-events:auto}
  .ag-week{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:8px;border-radius:22px;background:rgba(255,255,255,.9);border:1px solid rgba(0,0,0,.06)}
  .ag-day{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:54px;border-radius:15px;font:650 14.5px var(--body);color:var(--ink)}
  .ag-day small{font:600 11px var(--body);color:var(--ink-3)}
  .ag-day.on{background:var(--ink);color:#fff;box-shadow:0 8px 18px rgba(255,91,18,.28)}
  .ag-day.on small{color:rgba(255,255,255,.72)}
  .ag-flash{min-height:220px;border-radius:26px;padding:24px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:12px;
    background:#111;color:#fff;box-shadow:0 18px 36px rgba(0,0,0,.22);position:relative;overflow:hidden}
  .ag-flash::before{content:"";position:absolute;right:-40px;top:-40px;width:180px;height:180px;border-radius:50%;background:radial-gradient(circle,rgba(255,91,18,.38),rgba(255,91,18,0) 68%)}
  .ag-flash h2{font:650 23px/1.3 var(--head);position:relative;z-index:1}
  .ag-flash p{font:450 16px/1.5 var(--body);color:rgba(255,255,255,.84);position:relative;z-index:1}
  .ag-rate4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px}
  .ag-rate4 button{min-height:48px;border-radius:16px;background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.09);font:650 14px var(--body);color:var(--ink)}
  .ag-rate4 button:last-child{background:var(--ink);color:#fff}
  .ag-out{border-radius:20px;padding:16px;background:#111;color:#fff;font:450 14px/1.55 var(--body);overflow-x:auto}
  .ag-out pre{margin:0;white-space:pre-wrap;word-break:break-word;font:13px/1.5 ui-monospace,Consolas,monospace;color:rgba(255,255,255,.88)}
  .ag-trail-dark{border-radius:22px;padding:12px;background:#111;color:#fff;margin-top:14px}
  .ag-trail-dark .trail-list{margin:0}
  .ag-trail-dark .tc-detail{margin:4px 0 0}
  .ag-trail-dark .tc.done .st,.ag-trail-dark .tc.failed .st,.ag-trail-dark .tc.needs .st{color:rgba(255,255,255,.84)}
  .ag-trail-dark .tc.needs .st{color:#FFB070}
  .ag-more{border-radius:18px;background:rgba(255,255,255,.88);border:1px solid rgba(0,0,0,.07);padding:4px 14px}
  .ag-more summary{min-height:48px;display:flex;align-items:center;justify-content:space-between;font:650 14.5px var(--body);cursor:pointer;list-style:none}
  .ag-more summary::-webkit-details-marker{display:none}
  .ag-more .inner{padding:4px 0 14px;display:grid;gap:12px}
  .ag-chk{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;border:1.5px solid rgba(0,0,0,.22);background:#fff;color:var(--ink);flex:none}
  .ag-chk.done{background:var(--ink);border-color:var(--ink);color:#fff}
  @media (max-width:360px){
    .fg-metrics b{font-size:15px}
    .fg-tilebtn{padding:8px 9px;font-size:12.5px}
    .fg-pill{padding:0 11px;font-size:12.5px}
  }
  `;
  document.head.appendChild(css);

  /* ---------- Shared UI, Naira & Engine Helpers ---------- */
  const NAIRA = "\u20A6";
  const naira = (cents) => {
    if (cents == null || Number.isNaN(Number(cents))) return `${NAIRA}0`;
    const major = Math.round(Number(cents) / 100);
    return (major < 0 ? `-${NAIRA}` : NAIRA) + Math.abs(major).toLocaleString("en-NG");
  };
  const countUpNaira = (el, cents) => {
    if (!el) return;
    const major = Math.round(Number(cents || 0) / 100);
    if (major < 0) { el.textContent = naira(cents); return; }
    K.countUp(el, major, NAIRA);
  };
  const fmtCents = (cents) => naira(cents);
  const countUpMoney = (el, cents) => countUpNaira(el, cents);

  const fgTop = (back = "today") => `
    <div class="fg-top">
      <button class="ib" ${back ? `data-go="${E(back)}"` : "data-back"} aria-label="Back">${I("back", "s")}</button>
      <span class="fg-brand">${K.wheel()}<span>STEER</span></span>
      <button class="ib fg-menu" data-menu aria-label="Menu">${I("menu", "s")}</button>
    </div>`;

  const fgHead = (line1, line2) => `<div class="fg-hl">${K.headline([[line1, "k"], [line2, "g"]], "xl")}</div>`;

  const fgCta = (label, attrs = "") => `<div class="fg-cta">${K.goBtn(label, "", attrs)}</div>`;

  const topBar = (title, back = "today", right = "", dark = false) => `
    <div class="top"${dark ? ' style="color:#fff"' : ""}>
      ${back === null
        ? `<button class="ib ${dark ? "dglass" : "glass"}" data-menu aria-label="Menu">${I("menu")}</button>`
        : `<button class="ib ${dark ? "dglass" : "glass"}" data-go="${E(back)}" aria-label="Back">${I("back")}</button>`}
      <div class="ttl"${dark ? ' style="color:#fff"' : ""}>${E(title)}</div>
      ${right || '<span style="width:48px"></span>'}
    </div>`;

  const stPill = (icon, text, accent = false, dark = false) =>
    `<span class="ag-st${accent ? " accent" : ""}${dark ? " dark" : ""}">${I(icon, "s")} ${E(text)}</span>`;

  const errMsg = (e) => (e && e.code === "offline")
    ? "Not connected to STEER. Open this page from the STEER engine to save changes."
    : ((e && e.message) || "Couldn't complete this right now.");

  /* Quiet live fetch helper for screens whose approved visual already renders the exact empty state */
  const fetchLive = async (path) => {
    try { return { ok: true, data: await K.api(path) }; }
    catch (e) { return { ok: false, err: e }; }
  };

  const renderKeyValues = (obj) => {
    if (obj == null) return `<p class="ag-note">No output returned.</p>`;
    if (typeof obj !== "object") return `<div class="ag-out"><pre>${E(String(obj))}</pre></div>`;
    if (Array.isArray(obj)) {
      if (!obj.length) return `<p class="ag-note">No items returned.</p>`;
      return `<div class="ag-out"><pre>${E(JSON.stringify(obj, null, 2))}</pre></div>`;
    }
    const entries = Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== "");
    const simple = entries.every(([, v]) => typeof v !== "object");
    if (simple && entries.length) {
      return `<dl class="exact" style="margin-top:0">${entries.map(([k, v]) =>
        `<dt>${E(k.replace(/_/g, " "))}</dt><dd class="num">${E(String(v))}</dd>`).join("")}</dl>`;
    }
    return `<div class="ag-out"><pre>${E(JSON.stringify(obj, null, 2))}</pre></div>`;
  };

  /* Bottom sheet form helper — every input starts EMPTY with field-descriptive placeholders only */
  const openFormSheet = ({ title, note = "", fields, submitLabel = "Save", confirmTitle = "", confirmNote = "", onSubmit }) => {
    const html = `
      <div class="sh"><h2>${E(title)}</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
      ${note ? `<p class="ag-note" style="margin-top:8px">${E(note)}</p>` : ""}
      <form class="ag-form ag-sp" id="ag-sheet-form" novalidate>
        ${fields.map((f) => {
          const id = `agf_${f.name}`;
          const req = f.required ? " required" : "";
          if (f.type === "textarea") {
            return `<div class="ag-field"><label for="${id}">${E(f.label)}${f.required ? " *" : ""}</label>
              <textarea id="${id}" name="${E(f.name)}" class="ag-textarea" placeholder="${E(f.placeholder || "")}"${req}></textarea></div>`;
          }
          if (f.type === "select") {
            return `<div class="ag-field"><label for="${id}">${E(f.label)}${f.required ? " *" : ""}</label>
              <select id="${id}" name="${E(f.name)}" class="ag-select"${req}>
                <option value="">${E(f.placeholder || "Choose an option")}</option>
                ${(f.options || []).map(([val, lbl]) => `<option value="${E(val)}">${E(lbl)}</option>`).join("")}
              </select></div>`;
          }
          return `<div class="ag-field"><label for="${id}">${E(f.label)}${f.required ? " *" : ""}</label>
            <input id="${id}" name="${E(f.name)}" class="ag-input" type="${E(f.type || "text")}"${f.step ? ` step="${E(f.step)}"` : ""} placeholder="${E(f.placeholder || "")}"${req}></div>`;
        }).join("")}
        <p class="ag-note" id="ag-form-err" role="alert" hidden></p>
        ${K.goBtn(submitLabel, "", 'type="submit" id="ag-sheet-submit"')}
      </form>`;
    const sh = K.sheet(html, title);
    const form = sh.querySelector("#ag-sheet-form");
    const errEl = sh.querySelector("#ag-form-err");
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      errEl.hidden = true;
      const values = {};
      for (const f of fields) {
        const raw = (form.elements[f.name]?.value ?? "").trim();
        if (f.required && !raw) {
          errEl.textContent = `Enter ${f.label.toLowerCase()}.`;
          errEl.hidden = false;
          form.elements[f.name]?.focus();
          return;
        }
        if (raw !== "") values[f.name] = f.type === "number" ? Number(raw) : raw;
      }
      if (confirmTitle) {
        K.closeSheet(true);
        K.confirm({
          title: confirmTitle,
          note: confirmNote || "Check every detail before continuing.",
          lines: Object.entries(values).map(([k, v]) => [k.replace(/_/g, " "), String(v)]),
          confirm: submitLabel,
          onDone: async () => {
            try { await onSubmit(values); }
            catch (e) { K.toast(errMsg(e)); }
          },
        });
      } else {
        try { await onSubmit(values); K.closeSheet(); }
        catch (e) { errEl.textContent = errMsg(e); errEl.hidden = false; }
      }
    };
  };

  /* Engine-to-Area mapping for Tools Hub */
  const ENGINE_AREA = {
    shop: "Shop", study: "Learn", education: "Learn", finance: "Money",
    calendar: "Plan", habits: "Plan", travel: "Plan", opportunities: "Plan", briefing: "Plan", scheduler: "Plan",
    people: "People", contacts: "People", spaces: "People", email: "People", inbound: "People", outbound: "People", telegram: "People",
    content: "Make", templates: "Make", imagegen: "Make", webcode: "Make", documents: "Make", files: "Make", ocr: "Make",
    search: "Find", timeutil: "Find", tools: "Find",
    support: "Care", support_channels: "Care",
    autonomy: "Me", connectors: "Me", decide: "Me", memory: "Me", nightshift: "Me", notifications: "Me", questions: "Me", skills: "Me", voice: "Me", watchers: "Me",
  };
  const AREA_ORDER = ["All", "Shop", "Learn", "Money", "Plan", "People", "Make", "Find", "Care", "Me"];
  const areaOf = (engine) => ENGINE_AREA[engine] || "Find";

  /* ==========================================================================
     AREA 1: SHOP (15 screens — matched 1:1 to docs/design/screens-final/)
     ========================================================================== */

  // matches screens-final/S23-Shop-root.jpg
  K.screen("shop", {
    id: "S23", tab: "shop", bg: "shop-home",
    tips: [
      { at: "#s23-metrics", title: "Live shop totals", text: "Revenue, margin, sales and low stock update automatically." },
      { at: '[href="#/shop/stock"]', title: "Jump to stock", text: "Check inventory, receive deliveries or adjust product prices." },
      { at: '[data-go="shop/sale"]', title: "Sell in seconds", text: "Scan or search items, then take payment at the counter." },
    ],
    render: () => `
      ${fgTop("today")}
      <div class="fg-shell">
        ${fgHead("Your shop", "at a glance.")}
        <div class="fg-stack">
          <a class="fg-card fg-row ag-lift" style="--d:40ms" href="#/shop/config">
            <span class="fg-ic">${IC("store")}</span>
            <span class="fg-tx"><b id="s23-name">Your shop</b><span id="s23-shift">No active shift</span></span>
          </a>

          <div class="fg-card ag-lift" style="--d:80ms" id="s23-metrics">
            <div class="fg-metrics" style="--cols:4">
              <div><small>Revenue</small><b id="s23-rev">${NAIRA}0</b></div>
              <div><small>Margin</small><b id="s23-mar">—</b></div>
              <div><small>Sales</small><b id="s23-sls">0</b></div>
              <div><small>Low stock</small><b id="s23-low">0</b></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:115ms">
            <div class="fg-grid2">
              <a class="fg-tilebtn" href="#/shop/stock">${IC("box")}<span>Stock</span></a>
              <a class="fg-tilebtn" href="#/shop/debtors">${IC("wallet")}<span>Debtors</span></a>
              <a class="fg-tilebtn" href="#/shop/orders">${IC("bag")}<span>Catalogue orders</span></a>
              <a class="fg-tilebtn" href="#/shop/tools">${IC("wrench")}<span>Shop tools</span></a>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:150ms" id="s23-sales">
            <a class="fg-row" href="#/shop/sales">
              <span class="fg-ic">${IC("receipt")}</span>
              <span class="fg-tx"><b>No sales yet</b><span>Recent receipts appear here.</span></span>
            </a>
          </div>

          <div class="fg-ask ag-lift" style="--d:180ms">
            <a href="#/steer" style="display:flex;align-items:center;gap:10px;flex:1;color:inherit;text-decoration:none">${IC("plus")}<span>Ask STEER</span></a>
            <button class="fg-mic" data-go="steer/voice" aria-label="Voice">${I("mic", "s")}</button>
          </div>

          <a class="fg-card fg-row ag-lift" style="--d:205ms" href="#/shop/carts">
            <span class="fg-ic">${IC("cart")}</span>
            <span class="fg-tx"><b>Held carts</b><span id="s23-carts">0 waiting</span></span>
          </a>
        </div>
        ${fgCta("New sale", 'data-go="shop/sale"')}
      </div>`,
    mount: async (v) => {
      const [todayR, repR, salesR, cartsR] = await Promise.all([
        fetchLive("/v1/shop/today"),
        fetchLive("/v1/shop/reports?period=today"),
        fetchLive("/v1/shop/sales"),
        fetchLive("/v1/shop/carts"),
      ]);
      if (!document.body.contains(v)) return;
      if (todayR.ok && todayR.data) {
        const d = todayR.data;
        if (d.shop_name && d.shop_name !== "My Shop") v.querySelector("#s23-name").textContent = d.shop_name;
        countUpNaira(v.querySelector("#s23-rev"), d.net_revenue_cents ?? d.revenue_cents ?? 0);
        K.countUp(v.querySelector("#s23-sls"), Number(d.sales_count || 0));
        K.countUp(v.querySelector("#s23-low"), Number(d.low_stock_count || 0) + Number(d.out_of_stock_count || 0));
      }
      if (repR.ok && repR.data && repR.data.sales_count > 0 && repR.data.gross_margin_bps != null) {
        v.querySelector("#s23-mar").textContent = `${(repR.data.gross_margin_bps / 100).toFixed(0)}%`;
      }
      if (cartsR.ok && cartsR.data) {
        const cnt = Number(cartsR.data.count ?? (cartsR.data.carts || []).length);
        v.querySelector("#s23-carts").textContent = `${cnt} waiting`;
      }
      if (salesR.ok && salesR.data && (salesR.data.sales || []).length) {
        const sls = salesR.data.sales.slice(0, 3);
        v.querySelector("#s23-sales").innerHTML = sls.map((s) => `
          <a class="fg-row" href="#/shop/sale/${encodeURIComponent(s.id)}">
            <span class="fg-ic">${IC("receipt")}</span>
            <span class="fg-tx"><b>${E(s.sale_number || s.id)}</b><span>${E(s.payment_method || "Sale")} · ${E(K.ago(s.created_at))}</span></span>
            <span class="fg-val">${naira(s.total_cents || 0)}</span>
          </a>`).join("");
      }
    },
  });

  // matches screens-final/S24-Sale-POS.jpg
  K.screen("shop/sale", {
    id: "S24", tab: "shop", bg: "pos-steel-tray",
    tips: [
      { at: "#s24-q", title: "Add items fast", text: "Scan a barcode or search any product to add to cart." },
      { at: "#s24-hold", title: "Pause a basket", text: "Hold this cart and resume it later without losing items." },
    ],
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell" style="padding-bottom:4px">
        <div style="margin-bottom:-4px">${fgHead("New sale", "at the counter.")}</div>
        <div class="fg-stack" style="gap:5px">
          <div class="fg-card fg-row ag-lift" style="--d:35ms;padding:5px 10px">
            <span class="fg-ic">${IC("store")}</span>
            <span class="fg-tx"><b>Register</b><span id="s24-shift">Shift —</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:65ms;padding:4px 7px">
            <div class="fg-tray">
              <button class="fg-pill" id="s24-hold">Hold cart</button>
              <button class="fg-pill" id="s24-more">More</button>
            </div>
          </div>

          <div class="fg-search ag-lift" style="--d:95ms;min-height:44px">
            ${IC("scan")}
            <label class="sr" for="s24-q">Scan or enter barcode</label>
            <input id="s24-q" type="search" placeholder="Scan or enter barcode">
          </div>

          <div class="fg-card ag-lift" style="--d:125ms;padding:6px 10px">
            <div class="fg-hd" style="margin-bottom:2px">Cart</div>
            <div id="s24-items">
              <div class="fg-row" style="padding:2px 0">
                <span class="fg-ic">${IC("box")}</span>
                <span class="fg-tx"><b>Item</b><span>Variant — · Unit ${NAIRA}0</span></span>
                <span class="fg-val">− 0 +</span>
              </div>
            </div>
            <div class="fg-row" style="border-top:1px solid rgba(0,0,0,.08);margin-top:2px;padding:4px 0 2px">
              <span class="fg-ic">${IC("receipt")}</span>
              <span class="fg-tx"><b>Subtotal</b><span>Item total</span></span>
              <span class="fg-val" id="s24-item-sub">${NAIRA}0</span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:155ms;padding:4px 7px">
            <div class="fg-hd" style="padding:1px 4px 0;margin-bottom:3px">Customer and discounts</div>
            <div class="fg-tray">
              <button class="fg-pill" aria-pressed="true" id="s24-walkin">Walk-in customer</button>
              <button class="fg-pill" id="s24-assign">Assign customer</button>
              <button class="fg-pill" id="s24-promo">Promo code</button>
              <button class="fg-pill" aria-pressed="false" id="s24-autopromo">Auto-promo</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:180ms;padding:6px 10px">
            <div class="fg-metrics" style="--cols:3">
              <div><small>Subtotal</small><b id="s24-sub">${NAIRA}0</b></div>
              <div><small>Tax</small><b id="s24-tax">${NAIRA}0</b></div>
              <div><small>Total due</small><b id="s24-due">${NAIRA}0</b></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:205ms;padding:4px 7px">
            <div class="fg-hd" style="padding:1px 4px 0;margin-bottom:3px">Payment method</div>
            <div class="fg-tray" role="group" aria-label="Payment method">
              <button class="fg-pill" aria-pressed="true" data-pay="cash">Cash</button>
              <button class="fg-pill" aria-pressed="false" data-pay="card">Card</button>
              <button class="fg-pill" aria-pressed="false" data-pay="credit">Debtor credit</button>
              <button class="fg-pill" aria-pressed="false" data-pay="transfer">Transfer</button>
              <button class="fg-pill" disabled title="Not available yet">Split</button>
            </div>
          </div>
        </div>
        ${fgCta("Review payment", 'id="s24-review"')}
      </div>`,
    mount: async (v) => {
      let products = [], cart = new Map(), pay = "cash", customerId = "", promoCode = "", autoPromo = false, taxBps = 0;
      const itemsEl = v.querySelector("#s24-items"), qEl = v.querySelector("#s24-q");
      const updateTotals = () => {
        let sub = 0;
        cart.forEach((qty, id) => {
          const p = products.find((x) => x.id === id);
          if (p && qty > 0) sub += Number(p.unit_price_cents || 0) * qty;
        });
        const tax = Math.round(sub * taxBps / 10000);
        v.querySelector("#s24-item-sub").textContent = naira(sub);
        v.querySelector("#s24-sub").textContent = naira(sub);
        v.querySelector("#s24-tax").textContent = naira(tax);
        v.querySelector("#s24-due").textContent = naira(sub + tax);
      };
      const drawItems = () => {
        const q = (qEl.value || "").trim().toLowerCase();
        const filtered = products.filter((p) => !q || (p.name || "").toLowerCase().includes(q) || (p.barcode || "").toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q));
        if (!filtered.length) {
          if (q) {  // 19 Nov (Claude): an unknown barcode or name says so, and offers to add the product
            itemsEl.innerHTML = `<div class="fg-row" role="status"><span class="fg-ic">${IC("box")}</span>
              <span class="fg-tx"><b>No product with that ${/^\d{6,}$/.test(q) ? "barcode" : "name"}</b><span>${E(qEl.value.trim())}</span></span>
              <button type="button" class="fg-pill" id="s24-addnew">Add product</button></div>`;
            itemsEl.querySelector("#s24-addnew").onclick = () => { K.prefillBarcode = /^\d{6,}$/.test(q) ? qEl.value.trim() : ""; K.prefillProductName = /^\d{6,}$/.test(q) ? "" : qEl.value.trim(); K.go("shop/product/new"); };
            return;
          }
          itemsEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${IC("box")}</span>
            <span class="fg-tx"><b>Item</b><span>Variant — · Unit ${NAIRA}0</span></span><span class="fg-val">− 0 +</span></div>`;
          return;
        }
        itemsEl.innerHTML = filtered.slice(0, 8).map((p) => {
          const qty = cart.get(p.id) || 0;
          return `<div class="fg-row">
            <span class="fg-ic">${IC("box")}</span>
            <span class="fg-tx"><b>${E(p.name)}</b><span>${E(p.unit || "Unit")} · Unit ${naira(p.unit_price_cents || 0)}</span></span>
            <span class="fg-stepper">
              <button type="button" data-dec="${E(p.id)}" aria-label="Decrease ${E(p.name)}">−</button>
              <span>${qty}</span>
              <button type="button" data-inc="${E(p.id)}" aria-label="Increase ${E(p.name)}">+</button>
            </span>
          </div>`;
        }).join("");
        itemsEl.querySelectorAll("[data-inc]").forEach((b) => (b.onclick = () => { cart.set(b.dataset.inc, (cart.get(b.dataset.inc) || 0) + 1); drawItems(); updateTotals(); }));
        itemsEl.querySelectorAll("[data-dec]").forEach((b) => (b.onclick = () => { const n = Math.max(0, (cart.get(b.dataset.dec) || 0) - 1); n ? cart.set(b.dataset.dec, n) : cart.delete(b.dataset.dec); drawItems(); updateTotals(); }));
      };
      const [prodR, profR] = await Promise.all([fetchLive("/v1/shop/products"), fetchLive("/v1/shop/profile")]);
      if (!document.body.contains(v)) return;
      if (profR.ok && profR.data) taxBps = Number(profR.data.tax_rate_bps || 0);
      if (prodR.ok && prodR.data && (prodR.data.products || []).length) {
        products = prodR.data.products;
        drawItems();
      }
      qEl.oninput = drawItems;
      qEl.onkeydown = (e) => {  // Enter: one match goes straight into the cart, none says so
        if (e.key !== "Enter") return; e.preventDefault();
        const q = qEl.value.trim().toLowerCase(); if (!q) return;
        const hit = products.filter((p) => (p.barcode || "").toLowerCase() === q || (p.sku || "").toLowerCase() === q);
        const list = hit.length ? hit : products.filter((p) => (p.name || "").toLowerCase().includes(q));
        if (list.length === 1) { cart.set(list[0].id, (cart.get(list[0].id) || 0) + 1); qEl.value = ""; drawItems(); updateTotals(); K.toast(`${list[0].name} added`); }
        else { drawItems(); if (!list.length) K.toast("No product with that barcode"); }
      };
      v.querySelectorAll("[data-pay]").forEach((b) => (b.onclick = () => {
        pay = b.dataset.pay;
        v.querySelectorAll("[data-pay]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s24-autopromo").onclick = (ev) => {
        autoPromo = !autoPromo;
        ev.currentTarget.setAttribute("aria-pressed", String(autoPromo));
      };
      v.querySelector("#s24-promo").onclick = () => openFormSheet({
        title: "Promo code",
        fields: [{ name: "code", label: "Code", required: true, placeholder: "Enter promotion code" }],
        submitLabel: "Apply code",
        onSubmit: async (vals) => { promoCode = vals.code; K.toast("Promo code ready"); },
      });
      v.querySelector("#s24-assign").onclick = () => openFormSheet({
        title: "Assign customer",
        fields: [{ name: "customer_id", label: "Customer ID", required: true, placeholder: "Enter customer identifier" }],
        submitLabel: "Assign",
        onSubmit: async (vals) => {
          customerId = vals.customer_id;
          v.querySelector("#s24-walkin").setAttribute("aria-pressed", "false");
          v.querySelector("#s24-assign").setAttribute("aria-pressed", "true");
          K.toast("Customer assigned");
        },
      });
      v.querySelector("#s24-walkin").onclick = () => {
        customerId = "";
        v.querySelector("#s24-walkin").setAttribute("aria-pressed", "true");
        v.querySelector("#s24-assign").setAttribute("aria-pressed", "false");
      };
      v.querySelector("#s24-more").onclick = () => K.sheet(`
        <div class="sh"><h2>Counter actions</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
        <div class="ag-rows ag-sp">
          <a class="row" href="#/shop/sales" data-close><span class="th">${IC("receipt")}</span><span class="tx"><b>Sale history</b><span>Inspect past receipts</span></span>${I("chev", "s")}</a>
          <a class="row" href="#/shop/returns" data-close><span class="th">${I("undo", "s")}</span><span class="tx"><b>Return or refund</b><span>Process return or void</span></span>${I("chev", "s")}</a>
          <a class="row" href="#/shop/carts" data-close><span class="th">${IC("cart")}</span><span class="tx"><b>Held carts</b><span>Resume paused sales</span></span>${I("chev", "s")}</a>
        </div>`, "Counter actions");
      const buildItems = () => [...cart.entries()].filter(([, q]) => q > 0).map(([product_id, qty]) => ({ product_id, qty }));
      v.querySelector("#s24-hold").onclick = async () => {
        const items = buildItems();
        if (!items.length) return K.toast("Add items to the cart first");
        try { await K.api("/v1/shop/carts/hold", { method: "POST", body: { items, customer_id: customerId || undefined } }); cart.clear(); drawItems(); updateTotals(); K.toast("Cart held"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s24-review").onclick = () => {
        const items = buildItems();
        if (!items.length) return K.toast("Add at least one product to review payment");
        const totalTxt = v.querySelector("#s24-due").textContent;
        K.confirm({
          title: "Record this sale?",
          note: "Confirm items, payment method and total before completing checkout.",
          lines: [["Items", `${items.reduce((a, b) => a + b.qty, 0)} unit(s)`], ["Payment method", pay], ["Total due", totalTxt]],
          confirm: "Complete sale",
          onDone: async () => {
            try {
              const res = await K.api("/v1/shop/sales", { method: "POST", body: { items, payment_method: pay, customer_id: customerId || undefined, promo_code: promoCode || undefined, auto_apply_promos: autoPromo } });
              cart.clear(); drawItems(); updateTotals(); K.toast("Sale recorded");
              if (res && res.id) K.go(`shop/sale/${encodeURIComponent(res.id)}`);
            } catch (e) { K.toast(errMsg(e)); }
          },
        });
      };
    },
  });

  // matches screens-final/N30-Product-detail-editor.jpg
  K.screen("shop/product/:id", {
    id: "N30", tab: "shop", bg: "product-studio-plinth",
    render: () => `
      ${fgTop("shop/stock")}
      <div class="fg-shell">
        ${fgHead("Product", "details.")}
        <form class="fg-stack" id="n30-form" novalidate>
          <div class="fg-card ag-lift" style="--d:40ms">
            <div class="fg-hd">Product</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="n30-name">Name</label><input id="n30-name" name="name" class="fg-in" placeholder="Product"></div>
              <div class="fg-f"><label for="n30-sku">SKU</label><input id="n30-sku" name="sku" class="fg-in" placeholder="Enter SKU"></div>
              <div class="fg-f"><label for="n30-bar">Barcode</label>
                <div class="fg-inwrap"><input id="n30-bar" name="barcode" class="fg-in has-ic" placeholder="Scan or enter"><span class="fg-in-ic">${IC("scan")}</span></div>
              </div>
              <div class="fg-f"><label for="n30-cat">Category and unit</label><input id="n30-cat" name="category_unit" class="fg-in" placeholder="Select · pcs / kg"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:80ms">
            <div class="fg-metrics" style="--cols:4">
              <div><button type="button" class="fg-mbtn" id="n30-edit-cost"><small>Cost</small><b id="n30-cost">${NAIRA}0</b></button></div>
              <div><button type="button" class="fg-mbtn" id="n30-edit-retail"><small>Retail</small><b id="n30-retail">${NAIRA}0</b></button></div>
              <div><small>Margin</small><b id="n30-margin">—</b></div>
              <div><button type="button" class="fg-mbtn" id="n30-edit-pack"><small>Wholesale</small><b id="n30-whole">${NAIRA}0</b></button></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Inventory</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="n30-stk">Stock</label><input id="n30-stk" name="initial_stock" type="number" class="fg-in" placeholder="0"></div>
              <div class="fg-f"><label for="n30-low">Low-stock alert</label><input id="n30-low" name="reorder_level" type="number" class="fg-in" placeholder="Set threshold"></div>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:150ms">
            <span class="fg-ic">${IC("target")}</span>
            <span class="fg-tx"><b>Status</b><span id="n30-status">Draft</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:180ms">
            <div class="fg-hd" style="padding:2px 4px 0">More</div>
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="n30-promo">Draft promo card</button>
              <button type="button" class="fg-pill" disabled title="Not available yet">Print price and barcode label</button>
            </div>
          </div>
        </form>
        ${fgCta("Save product", 'id="n30-save"')}
      </div>`,
    mount: async (v, { id }) => {
      if (id === "new" && (K.prefillBarcode || K.prefillProductName)) {  // from New sale: "Add product" keeps what was typed
        const bc = K.prefillBarcode, nm = K.prefillProductName; K.prefillBarcode = K.prefillProductName = "";
        setTimeout(() => { const b = v.querySelector("#n30-bar"), n = v.querySelector("#n30-name"); if (b && bc) b.value = bc; if (n && nm) n.value = nm; }, 0);
      }
      let costVal = null, retailVal = null, wholeVal = null, existingId = null;
      const form = v.querySelector("#n30-form");
      const updatePrices = () => {
        v.querySelector("#n30-cost").textContent = costVal != null ? naira(Math.round(costVal * 100)) : `${NAIRA}0`;
        v.querySelector("#n30-retail").textContent = retailVal != null ? naira(Math.round(retailVal * 100)) : `${NAIRA}0`;
        v.querySelector("#n30-whole").textContent = wholeVal != null ? naira(Math.round(wholeVal * 100)) : `${NAIRA}0`;
        v.querySelector("#n30-margin").textContent = (retailVal > 0 && costVal != null) ? `${Math.round(((retailVal - costVal) / retailVal) * 100)}%` : "—";
      };
      if (id && id !== "new") {
        const res = await fetchLive("/v1/shop/products");
        if (document.body.contains(v) && res.ok && res.data) {
          const p = (res.data.products || []).find((x) => String(x.id) === String(id));
          if (p) {
            existingId = p.id;
            form.elements.name.value = p.name || "";
            form.elements.sku.value = p.sku || "";
            form.elements.barcode.value = p.barcode || "";
            form.elements.category_unit.value = [p.category, p.unit].filter(Boolean).join(" · ");
            if (p.stock_qty != null) form.elements.initial_stock.value = p.stock_qty;
            if (p.reorder_level != null) form.elements.reorder_level.value = p.reorder_level;
            if (p.cost_cents != null) costVal = p.cost_cents / 100;
            if (p.unit_price_cents != null) retailVal = p.unit_price_cents / 100;
            if (p.pack_price_cents != null) wholeVal = p.pack_price_cents / 100;
            v.querySelector("#n30-status").textContent = Number(p.stock_qty || 0) <= Number(p.reorder_level || 0) ? "Low stock" : "Active";
            updatePrices();
          }
        }
      }
      const askNum = (title, label, setFn) => openFormSheet({
        title, fields: [{ name: "val", label, type: "number", step: "0.01", required: true, placeholder: "Enter amount in Naira" }],
        submitLabel: "Set amount",
        onSubmit: async (vals) => { setFn(vals.val); updatePrices(); },
      });
      v.querySelector("#n30-edit-cost").onclick = () => askNum("Cost price", "Cost (₦)", (x) => (costVal = x));
      v.querySelector("#n30-edit-retail").onclick = () => askNum("Retail price", "Retail price (₦)", (x) => (retailVal = x));
      v.querySelector("#n30-edit-pack").onclick = () => askNum("Wholesale price", "Pack or wholesale price (₦)", (x) => (wholeVal = x));
      v.querySelector("#n30-promo").onclick = async () => {
        if (!existingId) return K.toast("Save the product first to draft a promo card");
        try { await K.api(`/v1/shop/products/${encodeURIComponent(existingId)}/post`, { method: "POST", body: {} }); K.toast("Promo card drafted"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n30-save").onclick = async () => {
        const name = form.elements.name.value.trim();
        if (!name) { K.toast("Enter a product name"); form.elements.name.focus(); return; }
        const parts = form.elements.category_unit.value.split("·").map((s) => s.trim()).filter(Boolean);
        const body = { name };
        if (existingId) body.product_id = existingId;
        if (form.elements.sku.value.trim()) body.sku = form.elements.sku.value.trim();
        if (form.elements.barcode.value.trim()) body.barcode = form.elements.barcode.value.trim();
        if (parts[0]) body.category = parts[0];
        if (parts[1]) body.unit = parts[1];
        if (costVal != null) body.cost = costVal;
        if (retailVal != null) body.unit_price = retailVal;
        if (wholeVal != null) body.pack_price = wholeVal;
        if (form.elements.initial_stock.value.trim() !== "") body.initial_stock = Number(form.elements.initial_stock.value);
        if (form.elements.reorder_level.value.trim() !== "") body.reorder_level = Number(form.elements.reorder_level.value);
        try { await K.api("/v1/shop/products", { method: "POST", body }); K.toast("Product saved"); K.go("shop/stock"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S25-Stock.jpg
  K.screen("shop/stock", {
    id: "S25", tab: "shop", bg: "corp-warehouse-aisle",
    tips: [
      { at: "#s25-q", title: "Find any item", text: "Search products by name, SKU or barcode right here." },
      { at: "#s25-stockin", title: "Record deliveries", text: "Log incoming stock quantities and update inventory counts." },
    ],
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Stock", "and movements.")}
        <div class="fg-stack">
          <div class="fg-search ag-lift" style="--d:35ms">
            ${IC("search")}
            <label class="sr" for="s25-q">Search products</label>
            <input id="s25-q" type="search" placeholder="Search products">
          </div>

          <div class="fg-card tight ag-lift" style="--d:65ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-tab="inv">Inventory</button>
              <button class="fg-pill" aria-pressed="false" data-tab="mov">Movement log</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:95ms">
            <div class="fg-hd" style="padding:2px 4px 0">Filters</div>
            <div class="fg-tray" role="group" aria-label="Stock filter">
              <button class="fg-pill" aria-pressed="false" data-f="cat">All categories</button>
              <button class="fg-pill" aria-pressed="false" data-f="all">All</button>
              <button class="fg-pill" aria-pressed="false" data-f="low">Low</button>
              <button class="fg-pill" aria-pressed="false" data-f="out">Out</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:125ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s25-stockin">Stock in</button>
              <button class="fg-pill" disabled title="Not available yet">Scan barcode</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:155ms" id="s25-inv-card">
            <div class="fg-hd">Inventory</div>
            <div id="s25-inv">
              <div class="fg-row">
                <span class="fg-ic">${IC("box")}</span>
                <span class="fg-tx"><b>Product</b><span>SKU — · Stock 0 · Status —</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:185ms" id="s25-mov-card">
            <div class="fg-hd">Movement log</div>
            <div id="s25-mov">
              <div class="fg-row">
                <span class="fg-ic">${IC("history")}</span>
                <span class="fg-tx"><b>No movements</b><span>Stock in, sales, adjustments and waste.</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>
        </div>
        ${fgCta("Add product", 'data-go="shop/product/new"')}
      </div>`,
    mount: async (v) => {
      let products = [], filter = "all";
      const invEl = v.querySelector("#s25-inv"), movEl = v.querySelector("#s25-mov"), qEl = v.querySelector("#s25-q");
      const drawInv = () => {
        const q = (qEl.value || "").trim().toLowerCase();
        const rows = products.filter((p) => {
          const qty = Number(p.stock_qty ?? p.quantity ?? 0);
          const low = p.reorder_level != null && qty <= Number(p.reorder_level);
          if (filter === "low" && !low) return false;
          if (filter === "out" && qty > 0) return false;
          return !q || (p.name || "").toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q);
        });
        if (!rows.length) {
          invEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${IC("box")}</span><span class="fg-tx"><b>Product</b><span>SKU — · Stock 0 · Status —</span></span><span class="fg-val">${NAIRA}0</span></div>`;
          return;
        }
        invEl.innerHTML = rows.map((p) => {
          const qty = Number(p.stock_qty ?? p.quantity ?? 0);
          const st = qty <= 0 ? "Out" : (p.reorder_level != null && qty <= Number(p.reorder_level) ? "Low" : "In stock");
          return `<a class="fg-row" href="#/shop/product/${encodeURIComponent(p.id)}">
            <span class="fg-ic">${IC("box")}</span>
            <span class="fg-tx"><b>${E(p.name)}</b><span>SKU ${E(p.sku || "—")} · Stock ${qty} · Status ${st}</span></span>
            <span class="fg-val">${naira(p.unit_price_cents || 0)}</span>
          </a>`;
        }).join("");
      };
      const loadAll = async () => {
        const [pR, mR] = await Promise.all([fetchLive("/v1/shop/products"), fetchLive("/v1/shop/stock-movements")]);
        if (!document.body.contains(v)) return;
        if (pR.ok && pR.data) { products = pR.data.products || []; drawInv(); }
        if (mR.ok && mR.data && (mR.data.movements || []).length) {
          movEl.innerHTML = mR.data.movements.slice(0, 8).map((m) => `<div class="fg-row">
            <span class="fg-ic">${IC("history")}</span>
            <span class="fg-tx"><b>${E(m.product_name || m.reason || m.kind || "Movement")}</b><span>${E(K.ago(m.created_at))}</span></span>
            <span class="fg-val">${E(String(m.delta ?? m.qty ?? 0))}</span>
          </div>`).join("");
        }
      };
      loadAll();
      qEl.oninput = drawInv;
      v.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => {
        const t = b.dataset.tab;
        v.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        v.querySelector("#s25-inv-card").hidden = (t === "mov");
        v.querySelector("#s25-mov-card").hidden = false;
      }));
      v.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => {
        filter = b.dataset.f === "cat" ? "all" : b.dataset.f;
        v.querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        drawInv();
      }));
      v.querySelector("#s25-stockin").onclick = () => openFormSheet({
        title: "Stock in",
        fields: [
          { name: "product_id", label: "Product ID", required: true, placeholder: "Enter product identifier" },
          { name: "delta", label: "Quantity added", type: "number", required: true, placeholder: "Enter units received" },
          { name: "reason", label: "Notes", placeholder: "Restock or delivery note" },
        ],
        submitLabel: "Record stock in",
        onSubmit: async (vals) => { await K.api("/v1/shop/products/stock", { method: "POST", body: vals }); K.toast("Stock updated"); loadAll(); },
      });
    },
  });

  // matches screens-final/S85-Batches.jpg
  K.screen("shop/batches", {
    id: "S85", tab: "shop", bg: "corp-warehouse-aisle",
    render: () => `
      ${fgTop("shop/tools")}
      <div class="fg-shell">
        ${fgHead("Batches", "and expiry.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:40ms">
            <div class="fg-tray" role="group" aria-label="Expiry filter">
              <button class="fg-pill" aria-pressed="true" data-bf="all">All</button>
              <button class="fg-pill" aria-pressed="false" data-bf="expired">Expired</button>
              <button class="fg-pill" aria-pressed="false" data-bf="30">Under 30 days</button>
              <button class="fg-pill" aria-pressed="false" data-bf="90">Under 90 days</button>
              <button class="fg-pill" aria-pressed="false" data-bf="safe">Safe</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:90ms">
            <div class="fg-hd">Batch</div>
            <div id="s85-list">
              <div class="fg-row">
                <span class="fg-ic">${IC("box")}</span>
                <span class="fg-tx"><b>Product</b><span>Lot — · Expiry —</span></span>
                <span class="fg-val">0 remaining</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("clock")}</span>
                <span class="fg-tx"><b>Expiry horizon</b><span>Days left — · Thresholds</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:140ms" id="s85-promo">
            <span class="fg-ic">${IC("tag")}</span>
            <span class="fg-tx"><b>Create clearance promotion</b></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </button>
        </div>
        ${fgCta("Stock in batch", 'id="s85-add"')}
      </div>`,
    mount: async (v) => {
      let batches = [], bf = "all";
      const listEl = v.querySelector("#s85-list");
      const draw = () => {
        const now = Date.now();
        const rows = batches.filter((b) => {
          if (bf === "all") return true;
          const days = b.expires_at ? Math.ceil((new Date(b.expires_at).getTime() - now) / 86400000) : null;
          if (bf === "expired") return days != null && days < 0;
          if (bf === "30") return days != null && days >= 0 && days <= 30;
          if (bf === "90") return days != null && days >= 0 && days <= 90;
          return days == null || days > 90;
        });
        if (!rows.length) {
          listEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${IC("box")}</span><span class="fg-tx"><b>Product</b><span>Lot — · Expiry —</span></span><span class="fg-val">0 remaining</span></div>
            <div class="fg-row"><span class="fg-ic">${IC("clock")}</span><span class="fg-tx"><b>Expiry horizon</b><span>Days left — · Thresholds</span></span><span class="fg-val">${I("chev", "s")}</span></div>`;
          return;
        }
        listEl.innerHTML = rows.map((b) => `<div class="fg-row">
          <span class="fg-ic">${IC("box")}</span>
          <span class="fg-tx"><b>${E(b.product_name || b.product_id)}</b><span>Lot ${E(b.batch_code || "—")} · Expiry ${E(b.expires_at || "—")}</span></span>
          <span class="fg-val">${E(String(b.qty ?? 0))} remaining</span>
        </div>`).join("");
      };
      const load = async () => {
        const res = await fetchLive("/v1/shop/batches");
        if (document.body.contains(v) && res.ok && res.data) { batches = res.data.batches || []; draw(); }
      };
      load();
      v.querySelectorAll("[data-bf]").forEach((b) => (b.onclick = () => {
        bf = b.dataset.bf;
        v.querySelectorAll("[data-bf]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw();
      }));
      v.querySelector("#s85-promo").onclick = () => openFormSheet({
        title: "Create clearance promotion",
        fields: [
          { name: "name", label: "Promotion name", required: true, placeholder: "Clearance offer name" },
          { name: "discount_pct", label: "Discount (%)", type: "number", required: true, placeholder: "Percentage off" },
        ],
        submitLabel: "Create promotion",
        onSubmit: async (vals) => { await K.api("/v1/shop/promotions", { method: "POST", body: vals }); K.toast("Promotion created"); },
      });
      v.querySelector("#s85-add").onclick = () => openFormSheet({
        title: "Stock in batch",
        fields: [
          { name: "product_id", label: "Product ID", required: true, placeholder: "Enter product identifier" },
          { name: "qty", label: "Quantity", type: "number", required: true, placeholder: "Units received" },
          { name: "batch_code", label: "Lot number", placeholder: "Optional lot code" },
          { name: "expires_at", label: "Expiry date", type: "date" },
        ],
        submitLabel: "Save batch",
        onSubmit: async (vals) => { await K.api("/v1/shop/batches", { method: "POST", body: vals }); K.toast("Batch logged"); load(); },
      });
    },
  });

  // matches screens-final/S86-Stocktake.jpg
  K.screen("shop/stocktake", {
    id: "S86", tab: "shop", bg: "corp-warehouse-aisle",
    render: () => `
      ${fgTop("shop/tools")}
      <div class="fg-shell">
        ${fgHead("Stocktake", "and variance.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${I("tasks", "s")}</span>
            <span class="fg-tx"><b>Active count</b><span id="s86-meta">Reference — · Date — · 0 products counted</span></span>
          </div>

          <div class="fg-search ag-lift" style="--d:70ms">
            ${IC("scan")}
            <label class="sr" for="s86-q">Scan or search product</label>
            <input id="s86-q" type="search" placeholder="Scan or search product">
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-hd" id="s86-pname">Product</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s86-sys">System quantity</label><input id="s86-sys" class="fg-in" readonly placeholder="0"></div>
              <div class="fg-f"><label for="s86-cnt">Counted quantity</label><input id="s86-cnt" type="number" class="fg-in" placeholder="Enter count"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms">
            <div class="fg-hd">Variance</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("box")}</span>
              <span class="fg-tx"><b id="s86-vname">Product</b><span id="s86-vdiff">Difference — · Value impact ${NAIRA}0</span></span>
              <span class="fg-val" id="s86-vamt">${NAIRA}0</span>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:175ms">
            <span class="fg-ic">${IC("history")}</span>
            <span class="fg-tx"><b>Stocktake history</b><span id="s86-hist">No reports yet · Net shrinkage ${NAIRA}0.</span></span>
          </div>
        </div>
        ${fgCta("Post stock adjustments", 'id="s86-post"')}
      </div>`,
    mount: async (v) => {
      let products = [], selected = null;
      const qEl = v.querySelector("#s86-q"), sysEl = v.querySelector("#s86-sys"), cntEl = v.querySelector("#s86-cnt");
      const updateVar = () => {
        const sys = selected ? Number(selected.stock_qty ?? selected.quantity ?? 0) : 0;
        const raw = cntEl.value.trim();
        if (!selected || raw === "") {
          v.querySelector("#s86-vdiff").textContent = `Difference — · Value impact ${NAIRA}0`;
          v.querySelector("#s86-vamt").textContent = `${NAIRA}0`;
          return;
        }
        const diff = Number(raw) - sys;
        const impact = diff * Number(selected.cost_cents || selected.unit_price_cents || 0);
        v.querySelector("#s86-vdiff").textContent = `Difference ${diff >= 0 ? "+" + diff : diff} · Value impact ${naira(impact)}`;
        v.querySelector("#s86-vamt").textContent = naira(impact);
      };
      const [pR, hR] = await Promise.all([fetchLive("/v1/shop/products"), fetchLive("/v1/shop/stocktakes")]);
      if (!document.body.contains(v)) return;
      if (pR.ok && pR.data) products = pR.data.products || [];
      if (hR.ok && hR.data && (hR.data.stocktakes || []).length) {
        v.querySelector("#s86-hist").textContent = `${hR.data.stocktakes.length} report(s) recorded`;
      }
      qEl.oninput = () => {
        const q = qEl.value.trim().toLowerCase();
        selected = q ? products.find((p) => (p.name || "").toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q)) || null : null;
        v.querySelector("#s86-pname").textContent = selected ? selected.name : "Product";
        v.querySelector("#s86-vname").textContent = selected ? selected.name : "Product";
        sysEl.value = selected ? String(selected.stock_qty ?? selected.quantity ?? 0) : "";
        updateVar();
      };
      cntEl.oninput = updateVar;
      v.querySelector("#s86-post").onclick = () => {
        if (!selected || cntEl.value.trim() === "") return K.toast("Search a product and enter its counted quantity");
        const counted = Number(cntEl.value);
        K.confirm({
          title: "Post stock adjustments?",
          note: "This updates system inventory to match your physical count.",
          lines: [["Product", selected.name], ["Counted quantity", String(counted)], ["Variance", v.querySelector("#s86-vdiff").textContent]],
          confirm: "Post adjustment",
          onDone: async () => {
            try { await K.api("/v1/shop/stocktakes", { method: "POST", body: { counts: [{ product_id: selected.id, counted_qty: counted }] } }); K.toast("Stocktake posted"); }
            catch (e) { K.toast(errMsg(e)); }
          },
        });
      };
    },
  });

  // matches screens-final/N33-Suppliers-PO.jpg
  K.screen("shop/suppliers", {
    id: "N33", tab: "shop", bg: "corp-warehouse-aisle",
    render: () => `
      ${fgTop("shop/tools")}
      <div class="fg-shell">
        ${fgHead("Suppliers", "and purchase orders.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-stab="orders">Orders</button>
              <button class="fg-pill" aria-pressed="false" data-stab="suppliers">Suppliers</button>
            </div>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:70ms" id="n33-reorder">
            <span class="fg-ic">${IC("listcheck")}</span>
            <span class="fg-tx"><b>Reorder plan</b><span id="n33-low">No low-stock items</span></span>
          </button>

          <div class="fg-card ag-lift" style="--d:105ms" id="n33-po-card">
            <div class="fg-hd">Purchase orders</div>
            <div id="n33-pos">
              <div class="fg-row">
                <span class="fg-ic">${I("tasks", "s")}</span>
                <span class="fg-tx"><b>Purchase order</b><span>Reference — · Supplier · 0 items</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("target")}</span>
                <span class="fg-tx"><b>Status</b><span>Draft / Submitted / Received</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("box")}</span>
                <span class="fg-tx"><b>Receive stock</b><span>Available on submitted orders</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms" id="n33-sup-card">
            <div class="fg-hd">Suppliers</div>
            <div id="n33-sups">
              <button class="fg-row" id="n33-add-sup">
                <span class="fg-ic">${IC("building")}</span>
                <span class="fg-tx"><b>Supplier</b><span>Phone — · Email — · Lead time —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:175ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="scans">Scan supplier receipt or invoice</button>
            </div>
          </div>
        </div>
        ${fgCta("Draft purchase order", 'id="n33-draft-po"')}
      </div>`,
    mount: async (v) => {
      const loadAll = async () => {
        const [tR, poR, supR] = await Promise.all([fetchLive("/v1/shop/today"), fetchLive("/v1/shop/purchase-orders"), fetchLive("/v1/shop/suppliers")]);
        if (!document.body.contains(v)) return;
        if (tR.ok && tR.data) {
          const low = Number(tR.data.low_stock_count || 0) + Number(tR.data.out_of_stock_count || 0);
          v.querySelector("#n33-low").textContent = low ? `${low} low-stock item(s) ready to reorder` : "No low-stock items";
        }
        if (poR.ok && poR.data && (poR.data.purchase_orders || []).length) {
          v.querySelector("#n33-pos").innerHTML = poR.data.purchase_orders.map((po) => `<div class="fg-row">
            <span class="fg-ic">${I("tasks", "s")}</span>
            <span class="fg-tx"><b>${E(po.po_number || po.id)}</b><span>${E(po.status || "Draft")}</span></span>
            ${po.status === "draft" ? `<button class="fg-pill on" data-sub-po="${E(po.id)}">Submit</button>` : `<span class="fg-val">${naira(po.total_cents || 0)}</span>`}
          </div>`).join("");
        }
        if (supR.ok && supR.data && (supR.data.suppliers || []).length) {
          v.querySelector("#n33-sups").innerHTML = supR.data.suppliers.map((s) => `<div class="fg-row">
            <span class="fg-ic">${IC("building")}</span>
            <span class="fg-tx"><b>${E(s.name)}</b><span>Phone ${E(s.phone || "—")} · Email ${E(s.email || "—")} · Lead time ${E(s.lead_time_days ? s.lead_time_days + "d" : "—")}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </div>`).join("");
        }
      };
      loadAll();
      v.querySelectorAll("[data-stab]").forEach((b) => (b.onclick = () => {
        const st = b.dataset.stab;
        v.querySelectorAll("[data-stab]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        v.querySelector("#n33-po-card").hidden = (st === "suppliers");
        v.querySelector("#n33-sup-card").hidden = false;
      }));
      v.querySelector("#n33-reorder").onclick = async () => {
        try { await K.api("/v1/shop/purchase-orders/suggest-reorder", { method: "POST", body: {} }); K.toast("Reorder check complete"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      const addSup = v.querySelector("#n33-add-sup");
      if (addSup) addSup.onclick = () => openFormSheet({
        title: "Add supplier",
        fields: [
          { name: "name", label: "Business name", required: true, placeholder: "Supplier business name" },
          { name: "phone", label: "Phone", type: "tel", placeholder: "Phone number" },
          { name: "email", label: "Email", type: "email", placeholder: "Email address" },
          { name: "lead_time_days", label: "Lead time (days)", type: "number", placeholder: "Delivery lead days" },
        ],
        submitLabel: "Save supplier",
        onSubmit: async (vals) => { await K.api("/v1/shop/suppliers", { method: "POST", body: vals }); K.toast("Supplier saved"); loadAll(); },
      });
      v.querySelector("#n33-pos").addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-sub-po]");
        if (!b) return;
        K.confirm({
          title: "Submit purchase order?", note: "This marks the purchase order submitted to your supplier.",
          lines: [["Purchase order", b.dataset.subPo]], confirm: "Submit order",
          onDone: async () => { try { await K.api(`/v1/shop/purchase-orders/${encodeURIComponent(b.dataset.subPo)}/submit`, { method: "POST" }); K.toast("Submitted"); loadAll(); } catch (e) { K.toast(errMsg(e)); } },
        });
      });
      v.querySelector("#n33-draft-po").onclick = () => openFormSheet({
        title: "Draft purchase order",
        fields: [
          { name: "supplier_id", label: "Supplier ID", required: true, placeholder: "Enter supplier identifier" },
          { name: "product_id", label: "Product ID", required: true, placeholder: "Enter product identifier" },
          { name: "qty", label: "Quantity", type: "number", required: true, placeholder: "Units to order" },
          { name: "notes", label: "Notes", placeholder: "Optional order notes" },
        ],
        submitLabel: "Create draft PO",
        onSubmit: async (vals) => {
          await K.api("/v1/shop/purchase-orders", { method: "POST", body: { supplier_id: vals.supplier_id, items: [{ product_id: vals.product_id, qty: vals.qty }], notes: vals.notes } });
          K.toast("Purchase order drafted"); loadAll();
        },
      });
    },
  });

  // matches screens-final/S26-Debtors.jpg
  K.screen("shop/debtors", {
    id: "S26", tab: "shop", bg: "corp-treasury-columns",
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Customer", "credit.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:40ms">
            <div class="fg-metrics" style="--cols:2">
              <div><small>Credit owed</small><b id="s26-owed">${NAIRA}0</b></div>
              <div><small>Overdue</small><b id="s26-ov">0</b></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:80ms">
            <div class="fg-tray" role="group" aria-label="Debtor filter">
              <button class="fg-pill" aria-pressed="true" data-df="all">All</button>
              <button class="fg-pill" aria-pressed="false" data-df="overdue">Overdue</button>
              <button class="fg-pill" aria-pressed="false" data-df="limit">Credit limit exceeded</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:120ms">
            <div class="fg-hd">Debtors</div>
            <div id="s26-list">
              <div class="fg-row">
                <span class="fg-ic">${IC("userc")}</span>
                <span class="fg-tx"><b>Customer</b><span>Phone — · Days overdue —</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:160ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s26-repay">Record repayment</button>
              <button class="fg-pill" id="s26-remind">Draft reminder</button>
            </div>
          </div>
        </div>
        ${fgCta("Add customer", 'id="s26-add"')}
      </div>`,
    mount: async (v) => {
      let debtors = [], df = "all";
      const listEl = v.querySelector("#s26-list");
      const draw = () => {
        const rows = debtors.filter((d) => df === "all" || (df === "overdue" && Number(d.days_overdue || 0) > 0) || (df === "limit" && d.over_limit));
        if (!rows.length) {
          listEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${IC("userc")}</span><span class="fg-tx"><b>Customer</b><span>Phone — · Days overdue —</span></span><span class="fg-val">${NAIRA}0</span></div>`;
          return;
        }
        listEl.innerHTML = rows.map((c) => `<div class="fg-row">
          <span class="fg-ic">${IC("userc")}</span>
          <span class="fg-tx"><b>${E(c.name || "Customer")}</b><span>Phone ${E(c.phone || "—")} · Days overdue ${E(String(c.days_overdue ?? "—"))}</span></span>
          <span class="fg-val">${naira(c.balance_cents || c.owed_cents || 0)}</span>
        </div>`).join("");
      };
      const load = async () => {
        const res = await fetchLive("/v1/shop/debtors");
        if (!document.body.contains(v) || !res.ok || !res.data) return;
        debtors = res.data.debtors || [];
        const total = debtors.reduce((a, x) => a + Number(x.balance_cents || x.owed_cents || 0), 0);
        const ov = debtors.filter((x) => Number(x.days_overdue || 0) > 0).length;
        countUpNaira(v.querySelector("#s26-owed"), total);
        K.countUp(v.querySelector("#s26-ov"), ov);
        draw();
      };
      load();
      v.querySelectorAll("[data-df]").forEach((b) => (b.onclick = () => {
        df = b.dataset.df;
        v.querySelectorAll("[data-df]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw();
      }));
      v.querySelector("#s26-repay").onclick = () => openFormSheet({
        title: "Record repayment",
        fields: [
          { name: "customer_id", label: "Customer ID", required: true, placeholder: "Enter customer identifier" },
          { name: "amount", label: "Amount (₦)", type: "number", step: "0.01", required: true, placeholder: "Amount repaid" },
          { name: "payment_method", label: "Method", type: "select", options: [["cash", "Cash"], ["transfer", "Transfer"], ["card", "Card"]] },
        ],
        submitLabel: "Save repayment",
        onSubmit: async (vals) => { await K.api(`/v1/shop/customers/${encodeURIComponent(vals.customer_id)}/pay`, { method: "POST", body: { amount: vals.amount, payment_method: vals.payment_method } }); K.toast("Repayment recorded"); load(); },
      });
      v.querySelector("#s26-remind").onclick = () => openFormSheet({
        title: "Draft payment reminder",
        note: "Drafts a reminder message for review before anything is sent.",
        fields: [
          { name: "customer_id", label: "Customer ID", required: true, placeholder: "Enter customer identifier" },
          { name: "message", label: "Reminder note", type: "textarea", required: true, placeholder: "Write reminder details" },
        ],
        submitLabel: "Create draft",
        confirmTitle: "Draft customer reminder?",
        confirmNote: "Nothing is sent until you separately approve delivery.",
        onSubmit: async (vals) => { await K.api("/v1/shop/messages/draft", { method: "POST", body: vals }); K.toast("Reminder drafted"); },
      });
      v.querySelector("#s26-add").onclick = () => openFormSheet({
        title: "Add customer",
        fields: [
          { name: "name", label: "Customer name", required: true, placeholder: "Full name or business" },
          { name: "phone", label: "Phone", type: "tel", placeholder: "Phone number" },
          { name: "email", label: "Email", type: "email", placeholder: "Email address" },
        ],
        submitLabel: "Save customer",
        onSubmit: async (vals) => { await K.api("/v1/shop/customers", { method: "POST", body: vals }); K.toast("Customer saved"); load(); },
      });
    },
  });

  // matches screens-final/S90-Shop-reports.jpg
  K.screen("shop/reports", {
    id: "S90", tab: "shop", bg: "corp-treasury-columns",
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Shop", "reports.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="group" aria-label="Period">
              <button class="fg-pill" aria-pressed="true" data-rp="today">Today</button>
              <button class="fg-pill" aria-pressed="false" data-rp="yesterday">Yesterday</button>
              <button class="fg-pill" aria-pressed="false" data-rp="week">Last 7 days</button>
              <button class="fg-pill" aria-pressed="false" data-rp="month">Month</button>
              <button class="fg-pill" aria-pressed="false" data-rp="year">Year</button>
              <button class="fg-pill" disabled title="Not available yet">Custom</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:70ms">
            <div class="fg-metrics" style="--cols:3">
              <div><small>Gross revenue</small><b id="s90-rev">${NAIRA}0</b></div>
              <div><small>Cost of goods</small><b id="s90-cogs">${NAIRA}0</b></div>
              <div><small>Gross profit</small><b id="s90-gp">${NAIRA}0</b></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-metrics" style="--cols:2">
              <div><small>Margin</small><b id="s90-mar">—</b></div>
              <div><small>Net profit</small><b id="s90-net">${NAIRA}0</b></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms">
            <div class="fg-hd">Inventory valuation</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("boxes")}</span>
              <span class="fg-tx"><b>At cost</b><span id="s90-ret">Retail potential ${NAIRA}0</span></span>
              <span class="fg-val" id="s90-cost">${NAIRA}0</span>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:175ms" id="s90-top">
            <div class="fg-row">
              <span class="fg-ic">${IC("chart")}</span>
              <span class="fg-tx"><b>No sales yet</b><span>Top products, revenue and units appear here.</span></span>
            </div>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:200ms" id="s90-catcsv">
            <span class="fg-ic">${IC("download")}</span>
            <span class="fg-tx"><b>Export catalog CSV</b></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </button>
        </div>
        ${fgCta("Export sales CSV", 'id="s90-salecsv"')}
      </div>`,
    mount: async (v) => {
      const loadPeriod = async (p) => {
        const [rR, tpR] = await Promise.all([fetchLive(`/v1/shop/reports?period=${encodeURIComponent(p)}`), fetchLive(`/v1/shop/reports/products?period=${encodeURIComponent(p)}`)]);
        if (!document.body.contains(v)) return;
        if (rR.ok && rR.data) {
          const r = rR.data;
          countUpNaira(v.querySelector("#s90-rev"), r.revenue_cents || 0);
          v.querySelector("#s90-cogs").textContent = naira(r.cost_of_goods_cents || 0);
          v.querySelector("#s90-gp").textContent = naira(r.gross_profit_cents || 0);
          v.querySelector("#s90-mar").textContent = r.sales_count > 0 ? `${((r.gross_margin_bps || 0) / 100).toFixed(1)}%` : "—";
          v.querySelector("#s90-net").textContent = naira(r.net_profit_cents || 0);
        }
        if (tpR.ok && tpR.data && (tpR.data.products || []).length) {
          v.querySelector("#s90-top").innerHTML = tpR.data.products.slice(0, 4).map((x) => `<div class="fg-row">
            <span class="fg-ic">${IC("chart")}</span>
            <span class="fg-tx"><b>${E(x.name || x.product_name)}</b><span>${E(String(x.units_sold || 0))} units</span></span>
            <span class="fg-val">${naira(x.revenue_cents || 0)}</span>
          </div>`).join("");
        }
      };
      loadPeriod("today");
      const prodR = await fetchLive("/v1/shop/products");
      if (document.body.contains(v) && prodR.ok && prodR.data) {
        const ps = prodR.data.products || [];
        const costSum = ps.reduce((a, p) => a + Number(p.stock_qty || 0) * Number(p.cost_cents || 0), 0);
        const retSum = ps.reduce((a, p) => a + Number(p.stock_qty || 0) * Number(p.unit_price_cents || 0), 0);
        v.querySelector("#s90-cost").textContent = naira(costSum);
        v.querySelector("#s90-ret").textContent = `Retail potential ${naira(retSum)}`;
      }
      v.querySelectorAll("[data-rp]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-rp]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        loadPeriod(b.dataset.rp);
      }));
      const dlCsv = async (path, name) => {
        try { await K.api(path); K.toast(`${name} ready`); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s90-catcsv").onclick = () => dlCsv("/v1/shop/products/export-csv", "Catalog CSV");
      v.querySelector("#s90-salecsv").onclick = () => dlCsv("/v1/shop/sales/export-csv", "Sales CSV");
    },
  });

  // matches screens-final/S88-Held-carts.jpg
  K.screen("shop/carts", {
    id: "S88", tab: "shop", bg: "pos-steel-tray",
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Held carts", "and layaways.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:40ms">
            <div class="fg-hd">Held carts</div>
            <div id="s88-list">
              <div class="fg-row">
                <span class="fg-ic">${IC("cart")}</span>
                <span class="fg-tx"><b>Cart</b><span>Reference — · Customer · Held since —</span></span>
                <span class="fg-val">0 items</span>
              </div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:85ms">
            <div class="fg-metrics" style="--cols:2">
              <div><small>Deposit paid</small><b id="s88-dep">${NAIRA}0</b></div>
              <div><small>Cart total</small><b id="s88-tot">${NAIRA}0</b></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:130ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s88-cancel">Cancel held cart</button>
              <button class="fg-pill" id="s88-quote">Send cart quote</button>
            </div>
          </div>
        </div>
        ${fgCta("Resume in POS", 'id="s88-resume"')}
      </div>`,
    mount: async (v) => {
      let carts = [], active = null;
      const listEl = v.querySelector("#s88-list");
      const updateSummary = () => {
        v.querySelector("#s88-dep").textContent = naira(active?.deposit_cents || 0);
        v.querySelector("#s88-tot").textContent = naira(active?.total_cents || 0);
      };
      const load = async () => {
        const res = await fetchLive("/v1/shop/carts");
        if (!document.body.contains(v) || !res.ok || !res.data) return;
        carts = res.data.carts || [];
        active = carts[0] || null;
        if (carts.length) {
          listEl.innerHTML = carts.map((c) => `<button class="fg-row" data-cid="${E(c.id)}">
            <span class="fg-ic">${IC("cart")}</span>
            <span class="fg-tx"><b>${E(c.label || "Cart")}</b><span>Reference ${E(c.id)} · Held ${E(K.ago(c.created_at))}</span></span>
            <span class="fg-val">${E(String((c.items || []).length))} items</span>
          </button>`).join("");
        }
        updateSummary();
      };
      load();
      listEl.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-cid]");
        if (!b) return;
        active = carts.find((x) => x.id === b.dataset.cid) || null;
        updateSummary();
      });
      v.querySelector("#s88-cancel").onclick = () => {
        if (!active) return K.toast("No held cart selected");
        K.confirm({
          title: "Cancel held cart?", note: "This removes the held cart without recording a sale.",
          lines: [["Cart", active.id]], confirm: "Cancel cart",
          onDone: async () => { try { await K.api(`/v1/shop/carts/${encodeURIComponent(active.id)}/cancel`, { method: "POST" }); K.toast("Cart cancelled"); load(); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
      v.querySelector("#s88-quote").onclick = () => {
        if (!active) return K.toast("No held cart selected");
        K.confirm({
          title: "Send cart quote?", note: "Drafts and confirms the exact quote before leaving STEER.",
          lines: [["Cart", active.id], ["Total", naira(active.total_cents || 0)]], confirm: "Draft quote",
          onDone: async () => { try { await K.api("/v1/shop/messages/draft", { method: "POST", body: { cart_id: active.id } }); K.toast("Quote drafted"); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
      v.querySelector("#s88-resume").onclick = async () => {
        if (!active) return K.go("shop/sale");
        try { await K.api(`/v1/shop/carts/${encodeURIComponent(active.id)}/resume`, { method: "POST" }); K.go("shop/sale"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S89-Catalogue-orders.jpg
  K.screen("shop/orders", {
    id: "S89", tab: "shop", bg: "shop-home",
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Catalogue", "orders.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:40ms">
            <div class="fg-tray" role="group" aria-label="Order status">
              <button class="fg-pill" aria-pressed="true" data-of="pending">Pending fulfilment</button>
              <button class="fg-pill" aria-pressed="false" data-of="fulfilled">Fulfilled</button>
              <button class="fg-pill" aria-pressed="false" data-of="cancelled">Cancelled</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:85ms">
            <div class="fg-hd">Order</div>
            <div id="s89-order">
              <div class="fg-row">
                <span class="fg-ic">${I("bag", "s")}</span>
                <span class="fg-tx"><b>Order reference —</b><span>Customer · Phone —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("pin")}</span>
                <span class="fg-tx"><b>Delivery note</b><span>—</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("box")}</span>
                <span class="fg-tx"><b>Items</b><span>0 items</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:130ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s89-msg">Message customer</button>
              <button class="fg-pill" disabled title="Not available yet">Send SMS</button>
              <button class="fg-pill" id="s89-cancel">Decline or cancel</button>
            </div>
          </div>
        </div>
        ${fgCta("Fulfill to sale", 'id="s89-fulfill"')}
      </div>`,
    mount: async (v) => {
      let orders = [], filter = "pending", selected = null;
      const box = v.querySelector("#s89-order");
      const draw = () => {
        const list = orders.filter((o) => (o.status || "pending") === filter);
        selected = list[0] || null;
        if (!selected) {
          box.innerHTML = `<div class="fg-row"><span class="fg-ic">${I("bag", "s")}</span><span class="fg-tx"><b>Order reference —</b><span>Customer · Phone —</span></span><span class="fg-val">${I("chev", "s")}</span></div>
            <div class="fg-row"><span class="fg-ic">${IC("pin")}</span><span class="fg-tx"><b>Delivery note</b><span>—</span></span><span class="fg-val">${I("chev", "s")}</span></div>
            <div class="fg-row"><span class="fg-ic">${IC("box")}</span><span class="fg-tx"><b>Items</b><span>0 items</span></span><span class="fg-val">${NAIRA}0</span></div>`;
          return;
        }
        box.innerHTML = `<div class="fg-row"><span class="fg-ic">${I("bag", "s")}</span><span class="fg-tx"><b>${E(selected.order_number || selected.id)}</b><span>${E(selected.customer_name || "Customer")} · Phone ${E(selected.phone || "—")}</span></span><span class="fg-val">${I("chev", "s")}</span></div>
          <div class="fg-row"><span class="fg-ic">${IC("pin")}</span><span class="fg-tx"><b>Delivery note</b><span>${E(selected.delivery_note || "—")}</span></span><span class="fg-val">${I("chev", "s")}</span></div>
          <div class="fg-row"><span class="fg-ic">${IC("box")}</span><span class="fg-tx"><b>Items</b><span>${E(String((selected.items || []).length))} items</span></span><span class="fg-val">${naira(selected.total_cents || 0)}</span></div>`;
      };
      const load = async () => {
        const res = await fetchLive("/v1/shop/catalog-orders");
        if (document.body.contains(v) && res.ok && res.data) { orders = res.data.catalog_orders || []; draw(); }
      };
      load();
      v.querySelectorAll("[data-of]").forEach((b) => (b.onclick = () => {
        filter = b.dataset.of;
        v.querySelectorAll("[data-of]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw();
      }));
      v.querySelector("#s89-msg").onclick = () => {
        if (!selected) return K.toast("No order selected");
        K.confirm({
          title: "Draft customer message?", note: "Nothing leaves STEER without your confirmation.",
          lines: [["Order", selected.order_number || selected.id]], confirm: "Create draft",
          onDone: async () => { try { await K.api("/v1/shop/messages/draft", { method: "POST", body: { order_id: selected.id } }); K.toast("Message drafted"); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
      v.querySelector("#s89-cancel").onclick = () => {
        if (!selected) return K.toast("No order selected");
        K.confirm({
          title: "Cancel catalogue order?", note: "This marks the order cancelled.",
          lines: [["Order", selected.order_number || selected.id]], confirm: "Cancel order",
          onDone: async () => { try { await K.api(`/v1/shop/catalog-orders/${encodeURIComponent(selected.id)}/cancel`, { method: "POST" }); K.toast("Order cancelled"); load(); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
      v.querySelector("#s89-fulfill").onclick = () => {
        if (!selected) return K.toast("No pending order to fulfill");
        K.confirm({
          title: "Fulfill order to sale?", note: "This deducts stock and records the sale.",
          lines: [["Order", selected.order_number || selected.id], ["Total", naira(selected.total_cents || 0)]], confirm: "Fulfill to sale",
          onDone: async () => { try { await K.api(`/v1/shop/catalog-orders/${encodeURIComponent(selected.id)}/fulfill`, { method: "POST" }); K.toast("Order fulfilled"); load(); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
    },
  });

  // matches screens-final/S87-Return-refund.jpg
  K.screen("shop/returns", {
    id: "S87", tab: "shop", bg: "pos-steel-tray",
    render: () => `
      ${fgTop("shop/tools")}
      <div class="fg-shell">
        ${fgHead("Return", "or refund.")}
        <div class="fg-stack">
          <div class="fg-search ag-lift" style="--d:35ms">
            ${IC("scan")}
            <label class="sr" for="s87-q">Enter sale reference or scan receipt</label>
            <input id="s87-q" type="search" placeholder="Enter sale reference or scan receipt">
          </div>

          <div class="fg-card tight ag-lift" style="--d:65ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-rtab="items">Items</button>
              <button class="fg-pill" aria-pressed="false" data-rtab="disp">Disposition</button>
              <button class="fg-pill" aria-pressed="false" data-rtab="refund">Refund</button>
              <button class="fg-pill" aria-pressed="false" data-rtab="log">Log</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:95ms">
            <div class="fg-hd">Return items</div>
            <div id="s87-items">
              <div class="fg-row">
                <span class="fg-ic">${IC("checkbox")}</span>
                <span class="fg-tx"><b>Item</b><span>Return quantity —</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:125ms">
            <div class="fg-hd" style="padding:2px 4px 0">Stock disposition</div>
            <div class="fg-tray">
              <button class="fg-pill" aria-pressed="true" data-disp="restock">Restock</button>
              <button class="fg-pill" aria-pressed="false" data-disp="damaged">Damaged or waste</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:155ms">
            <div class="fg-hd" style="padding:2px 4px 0">Refund method</div>
            <div class="fg-tray">
              <button class="fg-pill" aria-pressed="true" data-rm="cash">Cash</button>
              <button class="fg-pill" aria-pressed="false" data-rm="credit">Store credit</button>
              <button class="fg-pill" aria-pressed="false" data-rm="exchange">Exchange</button>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:180ms">
            <span class="fg-ic">${IC("history")}</span>
            <span class="fg-tx"><b>Returns log</b><span id="s87-log">No refunds, exchanges or voids yet.</span></span>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:205ms" id="s87-void">
            <span class="fg-ic">${IC("xcircle")}</span>
            <span class="fg-tx"><b>Void entire transaction</b></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </button>
        </div>
        ${fgCta("Review refund", 'id="s87-go"')}
      </div>`,
    mount: async (v) => {
      let sales = [], activeSale = null, disp = "restock", rmethod = "cash";
      const [sR, retR] = await Promise.all([fetchLive("/v1/shop/sales"), fetchLive("/v1/shop/returns")]);
      if (!document.body.contains(v)) return;
      if (sR.ok && sR.data) sales = sR.data.sales || [];
      if (retR.ok && retR.data && (retR.data.returns || []).length) {
        v.querySelector("#s87-log").textContent = `${retR.data.returns.length} return(s) recorded`;
      }
      v.querySelector("#s87-q").oninput = (ev) => {
        const q = ev.target.value.trim().toLowerCase();
        activeSale = q ? sales.find((s) => (s.sale_number || s.id || "").toLowerCase().includes(q)) || null : null;
        v.querySelector("#s87-items").innerHTML = activeSale
          ? `<div class="fg-row"><span class="fg-ic">${IC("checkbox")}</span><span class="fg-tx"><b>${E(activeSale.sale_number || activeSale.id)}</b><span>Recorded sale · ${E(activeSale.payment_method || "")}</span></span><span class="fg-val">${naira(activeSale.total_cents || 0)}</span></div>`
          : `<div class="fg-row"><span class="fg-ic">${IC("checkbox")}</span><span class="fg-tx"><b>Item</b><span>Return quantity —</span></span><span class="fg-val">${NAIRA}0</span></div>`;
      };
      ["[data-rtab]", "[data-disp]", "[data-rm]"].forEach((sel) => {
        v.querySelectorAll(sel).forEach((b) => (b.onclick = () => {
          v.querySelectorAll(sel).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          if (b.dataset.disp) disp = b.dataset.disp;
          if (b.dataset.rm) rmethod = b.dataset.rm;
        }));
      });
      v.querySelector("#s87-void").onclick = () => {
        if (!activeSale) return K.toast("Enter a sale reference first");
        K.confirm({
          title: "Void entire transaction?", note: "This reverses the sale and restores inventory.",
          lines: [["Sale", activeSale.sale_number || activeSale.id], ["Total", naira(activeSale.total_cents || 0)]], confirm: "Void transaction",
          onDone: async () => { try { await K.api(`/v1/shop/sales/${encodeURIComponent(activeSale.id)}/void`, { method: "POST", body: {} }); K.toast("Transaction voided"); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
      v.querySelector("#s87-go").onclick = () => {
        if (!activeSale) return K.toast("Enter a sale reference first");
        K.confirm({
          title: "Confirm refund?", note: "Review sale reference, disposition and refund method.",
          lines: [["Sale", activeSale.sale_number || activeSale.id], ["Disposition", disp], ["Refund method", rmethod], ["Amount", naira(activeSale.total_cents || 0)]],
          confirm: "Process refund",
          onDone: async () => { try { await K.api(`/v1/shop/sales/${encodeURIComponent(activeSale.id)}/refund`, { method: "POST", body: { restock: disp === "restock", payment_method: rmethod } }); K.toast("Refund recorded"); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
    },
  });

  const renderReceiptScreen = () => `
    ${fgTop("shop")}
    <div class="fg-shell">
      ${fgHead("Sale history", "and receipt.")}
      <div class="fg-stack">
        <div class="fg-card fg-row ag-lift" style="--d:35ms" id="n31-head">
          <span class="fg-ic">${IC("receipt")}</span>
          <span class="fg-tx"><b>Receipt</b><span id="n31-meta">Sale reference — · Date — · Cashier — · Status —</span></span>
        </div>

        <div class="fg-card ag-lift" style="--d:75ms">
          <div class="fg-hd">Items</div>
          <div id="n31-items">
            <div class="fg-row">
              <span class="fg-ic">${IC("box")}</span>
              <span class="fg-tx"><b>Item</b><span>Quantity 0 · Unit price ${NAIRA}0 · Discount ${NAIRA}0</span></span>
              <span class="fg-val">${NAIRA}0</span>
            </div>
          </div>
        </div>

        <div class="fg-card ag-lift" style="--d:115ms">
          <div class="fg-hd">Payment summary</div>
          <div class="fg-row">
            <span class="fg-ic">${IC("calc")}</span>
            <span class="fg-tx"><b>Subtotal</b><span id="n31-tax">Tax ${NAIRA}0</span></span>
            <span class="fg-val" id="n31-sub">${NAIRA}0</span>
          </div>
          <div class="fg-row">
            <span class="fg-ic">${IC("wallet")}</span>
            <span class="fg-tx"><b>Total</b><span id="n31-method">Tender method —</span></span>
            <span class="fg-val" id="n31-tot">${NAIRA}0</span>
          </div>
        </div>

        <div class="fg-card tight ag-lift" style="--d:155ms">
          <div class="fg-hd" style="padding:2px 4px 0">Receipt actions</div>
          <div class="fg-tray">
            <button class="fg-pill" id="n31-share">Share receipt</button>
            <button class="fg-pill" disabled title="Not available yet">Send by SMS</button>
            <button class="fg-pill" data-go="shop/returns">Return items</button>
            <button class="fg-pill" id="n31-refund">Refund</button>
          </div>
        </div>
      </div>
      ${fgCta("Print thermal receipt", 'id="n31-print"')}
    </div>`;

  const mountReceiptScreen = async (v, params) => {
    let sale = null;
    const res = params && params.id
      ? await fetchLive(`/v1/shop/sales/${encodeURIComponent(params.id)}`)
      : await fetchLive("/v1/shop/sales");
    if (!document.body.contains(v)) return;
    if (res.ok && res.data) {
      sale = params && params.id ? res.data : ((res.data.sales || [])[0] || null);
    }
    if (sale) {
      v.querySelector("#n31-meta").textContent = `Sale reference ${sale.sale_number || sale.id} · Date ${K.ago(sale.created_at) || "—"} · Cashier ${sale.cashier_name || "—"} · Status ${sale.status || "Completed"}`;
      v.querySelector("#n31-tax").textContent = `Tax ${naira(sale.tax_cents || 0)}`;
      v.querySelector("#n31-sub").textContent = naira(sale.subtotal_cents || sale.total_cents || 0);
      v.querySelector("#n31-method").textContent = `Tender method ${sale.payment_method || "—"}`;
      v.querySelector("#n31-tot").textContent = naira(sale.total_cents || 0);
      if ((sale.items || []).length) {
        v.querySelector("#n31-items").innerHTML = sale.items.map((it) => `<div class="fg-row">
          <span class="fg-ic">${IC("box")}</span>
          <span class="fg-tx"><b>${E(it.name || it.product_name || "Item")}</b><span>Quantity ${E(String(it.qty || 0))} · Unit price ${naira(it.unit_price_cents || 0)} · Discount ${naira(it.discount_cents || 0)}</span></span>
          <span class="fg-val">${naira(it.line_total_cents || 0)}</span>
        </div>`).join("");
      }
    }
    v.querySelector("#n31-share").onclick = () => {
      if (!sale) return K.toast("No receipt loaded");
      K.confirm({
        title: "Share receipt?", note: "This leaves STEER. Check the receipt details.",
        lines: [["Receipt", sale.sale_number || sale.id], ["Total", naira(sale.total_cents || 0)]], confirm: "Share receipt",
        onDone: () => K.toast("Receipt ready to share"),
      });
    };
    v.querySelector("#n31-refund").onclick = () => {
      if (!sale) return K.toast("No receipt loaded");
      K.confirm({
        title: "Refund this receipt?", note: "This reverses the sale total.",
        lines: [["Receipt", sale.sale_number || sale.id], ["Total", naira(sale.total_cents || 0)]], confirm: "Refund",
        onDone: async () => { try { await K.api(`/v1/shop/sales/${encodeURIComponent(sale.id)}/refund`, { method: "POST", body: {} }); K.toast("Refund recorded"); } catch (e) { K.toast(errMsg(e)); } },
      });
    };
    v.querySelector("#n31-print").onclick = async () => {
      if (!sale) return K.toast("Not available yet — no thermal printer connected");
      try {
        const rec = await K.api(`/v1/shop/sales/${encodeURIComponent(sale.id)}/receipt`);
        K.sheet(`<div class="sh"><h2>Thermal receipt</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
          <div class="ag-sp">${renderKeyValues(rec)}</div>`, "Receipt");
      } catch (e) { K.toast(errMsg(e)); }
    };
  };

  // matches screens-final/N31-Sale-history-receipt.jpg
  K.screen("shop/sales", { id: "N31", tab: "shop", bg: "corp-invoice-folio", render: renderReceiptScreen, mount: mountReceiptScreen });
  // matches screens-final/N31-Sale-history-receipt.jpg
  K.screen("shop/sale/:id", { id: "N31-detail", tab: "shop", bg: "corp-invoice-folio", render: renderReceiptScreen, mount: mountReceiptScreen });

  // matches screens-final/N32-Shop-configuration.jpg
  K.screen("shop/config", {
    id: "N32", tab: "shop", bg: "shop-home",
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Shop", "settings.")}
        <form class="fg-stack" id="n32-form" novalidate>
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="tablist">
              <button type="button" class="fg-pill" aria-pressed="true" data-ctab="profile">Profile</button>
              <button type="button" class="fg-pill" aria-pressed="false" data-ctab="shifts">Shifts</button>
              <button type="button" class="fg-pill" aria-pressed="false" data-ctab="promos">Promotions</button>
              <button type="button" class="fg-pill" aria-pressed="false" data-ctab="labels">Labels</button>
              <button type="button" class="fg-pill" aria-pressed="false" data-ctab="catalog">Catalog</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-hd">Store profile</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="n32-name">Shop name</label><input id="n32-name" name="shop_name" class="fg-in" placeholder="Your shop"></div>
              <div class="fg-f"><label for="n32-cur">Currency</label><input id="n32-cur" name="currency" class="fg-in" placeholder="Naira (${NAIRA})"></div>
              <div class="fg-f"><label for="n32-tax">Tax rate</label><input id="n32-tax" name="tax_rate" type="number" step="0.1" class="fg-in" placeholder="Set rate"></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:110ms">
            <div class="fg-hd" style="padding:2px 4px 0">Register</div>
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="n32-open">Open shift</button>
              <button type="button" class="fg-pill" id="n32-close">Close shift</button>
              <button type="button" class="fg-pill" id="n32-float">Opening cash float</button>
              <button type="button" class="fg-pill" data-go="shop/reports">Z-report</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:145ms">
            <div class="fg-hd">Commercial controls</div>
            <button type="button" class="fg-row" id="n32-promos">
              <span class="fg-ic">${IC("tag")}</span>
              <span class="fg-tx"><b>Promotions</b><span>Manage discounts and offers</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
            <button type="button" class="fg-row" id="n32-labels">
              <span class="fg-ic">${IC("printer")}</span>
              <span class="fg-tx"><b>Shelf labels</b><span>Choose category or price changes</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card tight ag-lift" style="--d:180ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" disabled title="Not available yet">Import products CSV</button>
              <button type="button" class="fg-pill" id="n32-exp">Export catalog CSV</button>
            </div>
          </div>
        </form>
        ${fgCta("Save shop settings", 'id="n32-save"')}
      </div>`,
    mount: async (v) => {
      const form = v.querySelector("#n32-form");
      const res = await fetchLive("/v1/shop/profile");
      if (document.body.contains(v) && res.ok && res.data) {
        const p = res.data;
        if (p.shop_name && p.shop_name !== "My Shop") form.elements.shop_name.value = p.shop_name;
        if (p.tax_rate_bps) form.elements.tax_rate.value = String(p.tax_rate_bps / 100);
      }
      v.querySelectorAll("[data-ctab]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-ctab]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      const openShift = () => openFormSheet({
        title: "Open register shift",
        fields: [{ name: "opening_cash", label: "Opening cash float (₦)", type: "number", step: "0.01", required: true, placeholder: "Cash in drawer" }],
        submitLabel: "Open shift",
        onSubmit: async (vals) => { await K.api("/v1/shop/shifts/open", { method: "POST", body: vals }); K.toast("Shift opened"); },
      });
      v.querySelector("#n32-open").onclick = openShift;
      v.querySelector("#n32-float").onclick = openShift;
      v.querySelector("#n32-close").onclick = () => openFormSheet({
        title: "Close register shift",
        fields: [{ name: "closing_cash", label: "Counted cash (₦)", type: "number", step: "0.01", required: true, placeholder: "Cash counted at close" }],
        submitLabel: "Close shift",
        onSubmit: async (vals) => { await K.api("/v1/shop/shifts/close", { method: "POST", body: vals }); K.toast("Shift closed"); },
      });
      v.querySelector("#n32-promos").onclick = async () => {
        const pr = await fetchLive("/v1/shop/promotions");
        const list = (pr.ok && pr.data && pr.data.promotions) || [];
        K.sheet(`<div class="sh"><h2>Promotions</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
          <div class="ag-sp">${list.length ? renderKeyValues(list) : K.state({ icon: "spark", title: "No active promotions", text: "Create discounts and clearance offers from Batches or Tools." })}</div>`, "Promotions");
      };
      v.querySelector("#n32-labels").onclick = async () => {
        const lr = await fetchLive("/v1/shop/labels");
        K.sheet(`<div class="sh"><h2>Shelf labels</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div>
          <div class="ag-sp">${lr.ok && lr.data ? renderKeyValues(lr.data) : K.state({ icon: "doc", title: "No labels queued", text: "Add products first to generate price and barcode labels." })}</div>`, "Shelf labels");
      };
      v.querySelector("#n32-exp").onclick = async () => {
        try { await K.api("/v1/shop/products/export-csv"); K.toast("Catalog CSV ready"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n32-save").onclick = async () => {
        const body = { currency: "NGN" };
        if (form.elements.shop_name.value.trim()) body.shop_name = form.elements.shop_name.value.trim();
        if (form.elements.tax_rate.value.trim() !== "") body.tax_rate_bps = Math.round(Number(form.elements.tax_rate.value) * 100);
        try { await K.api("/v1/shop/profile", { method: "PUT", body }); K.toast("Shop settings saved"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S84-Shop-tools-hub.jpg
  K.screen("shop/tools", {
    id: "S84", tab: "shop", bg: "shop-home",
    render: () => `
      ${fgTop("shop")}
      <div class="fg-shell">
        ${fgHead("Shop", "tools.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:40ms">
            <div class="fg-grid2">
              <a class="fg-tilebtn" href="#/shop/batches">${IC("boxes")}<span>Batches and expiry</span></a>
              <a class="fg-tilebtn" href="#/shop/stocktake">${I("tasks", "s")}<span>Stocktake</span></a>
              <a class="fg-tilebtn" href="#/shop/returns">${I("undo", "s")}<span>Returns</span></a>
              <a class="fg-tilebtn" href="#/shop/carts">${IC("cart")}<span>Held carts</span></a>
              <a class="fg-tilebtn" href="#/shop/suppliers">${IC("truck")}<span>Suppliers and orders</span></a>
              <a class="fg-tilebtn" href="#/shop/orders">${I("bag", "s")}<span>Catalogue orders</span></a>
              <a class="fg-tilebtn" href="#/shop/config">${IC("tag")}<span>Price labels</span></a>
              <a class="fg-tilebtn" href="#/shop/config">${IC("percent")}<span>Promotions</span></a>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:100ms">
            <div class="fg-hd" style="padding:2px 4px 0">Register controls</div>
            <div class="fg-tray">
              <button class="fg-pill" id="s84-open">Open shift</button>
              <button class="fg-pill" id="s84-close">Close shift</button>
              <button class="fg-pill" disabled title="Not available yet">Count cash</button>
              <button class="fg-pill" data-go="shop/reports">Z-report</button>
            </div>
          </div>
        </div>
        ${fgCta("Log shop expense", 'id="s84-exp"')}
      </div>`,
    mount: (v) => {
      v.querySelector("#s84-open").onclick = () => openFormSheet({
        title: "Open register shift",
        fields: [{ name: "opening_cash", label: "Opening cash float (₦)", type: "number", step: "0.01", required: true, placeholder: "Cash in drawer" }],
        submitLabel: "Open shift",
        onSubmit: async (vals) => { await K.api("/v1/shop/shifts/open", { method: "POST", body: vals }); K.toast("Shift opened"); },
      });
      v.querySelector("#s84-close").onclick = () => openFormSheet({
        title: "Close register shift",
        fields: [{ name: "closing_cash", label: "Counted cash (₦)", type: "number", step: "0.01", required: true, placeholder: "Cash at close" }],
        submitLabel: "Close shift",
        onSubmit: async (vals) => { await K.api("/v1/shop/shifts/close", { method: "POST", body: vals }); K.toast("Shift closed"); },
      });
      v.querySelector("#s84-exp").onclick = () => openFormSheet({
        title: "Log shop expense",
        fields: [
          { name: "category", label: "Category", required: true, placeholder: "Expense category" },
          { name: "amount", label: "Amount (₦)", type: "number", step: "0.01", required: true, placeholder: "Amount spent" },
          { name: "description", label: "Notes", placeholder: "Optional receipt description" },
        ],
        submitLabel: "Save expense",
        onSubmit: async (vals) => { await K.api("/v1/shop/expenses", { method: "POST", body: vals }); K.toast("Shop expense logged"); },
      });
    },
  });

  /* ==========================================================================
     AREA 3: LEARN (15 screens — matched 1:1 to docs/design/screens-final/)
     ========================================================================== */

  let LAST_QUIZ_RESULT = null;
  let ACTIVE_LIVE_PIN = "";

  const renderStudyDecks = () => `
    ${fgTop("today")}
    <div class="fg-shell">
      ${fgHead("Study", "decks.")}
      <div class="fg-stack">
        <div class="fg-card ag-lift" style="--d:35ms">
          <div class="fg-metrics" style="--cols:3">
            <div><small>Cards</small><b id="s34-cards">0</b></div>
            <div><small>Due today</small><b id="s34-due">0</b></div>
            <div><small>Study streak</small><b id="s34-streak">0</b></div>
          </div>
        </div>

        <div class="fg-card ag-lift" style="--d:80ms">
          <div class="fg-hd">Your decks</div>
          <div id="s34-decks">
            <a class="fg-row" href="#/learn/review">
              <span class="fg-ic">${IC("layers")}</span>
              <span class="fg-tx"><b>Study deck</b><span>Subject — · Exam — · 0 cards</span></span>
              <span class="fg-val">0 due</span>
            </a>
          </div>
        </div>

        <div class="fg-card tight ag-lift" style="--d:125ms">
          <div class="fg-tray">
            <button class="fg-pill" id="s34-create">Create study deck</button>
            <button class="fg-pill" data-go="learn/materials">Generate deck from notes</button>
          </div>
        </div>
      </div>
      ${fgCta("Review cards", 'data-go="learn/review"')}
    </div>`;

  const mountStudyDecks = async (v) => {
    const loadAll = async () => {
      const [dkR, cdR] = await Promise.all([fetchLive("/v1/study/decks"), fetchLive("/v1/study/cards")]);
      if (!document.body.contains(v)) return;
      const decks = dkR.ok && dkR.data ? (Array.isArray(dkR.data) ? dkR.data : (dkR.data.decks || [])) : [];
      const cards = cdR.ok && cdR.data ? (Array.isArray(cdR.data) ? cdR.data : (cdR.data.cards || [])) : [];
      K.countUp(v.querySelector("#s34-cards"), cards.length);
      K.countUp(v.querySelector("#s34-due"), cards.filter((c) => !c.due_at || new Date(c.due_at) <= new Date()).length);
      if (decks.length) {
        v.querySelector("#s34-decks").innerHTML = decks.map((dk) => {
          const n = cards.filter((c) => c.deck_id === dk.id).length;
          return `<a class="fg-row" href="#/learn/review">
            <span class="fg-ic">${IC("layers")}</span>
            <span class="fg-tx"><b>${E(dk.title || "Study deck")}</b><span>Subject ${E(dk.subject || "—")} · Exam ${E(dk.exam_date || "—")} · ${n} cards</span></span>
            <span class="fg-val">${n} due</span>
          </a>`;
        }).join("");
      }
    };
    loadAll();
    v.querySelector("#s34-create").onclick = () => openFormSheet({
      title: "Create study deck",
      fields: [
        { name: "title", label: "Deck title", required: true, placeholder: "Topic or deck title" },
        { name: "subject", label: "Subject", placeholder: "Course or subject" },
        { name: "exam_date", label: "Exam date", type: "date" },
      ],
      submitLabel: "Create deck",
      onSubmit: async (vals) => { await K.api("/v1/study/decks", { method: "POST", body: vals }); K.toast("Study deck created"); loadAll(); },
    });
  };

  // matches screens-final/S34-Study-decks.jpg
  K.screen("learn", {
    id: "S34", tab: "today", bg: "learn-pages-wave",
    tips: [
      { at: "#s34-create", title: "Build a deck", text: "Create a flashcard deck or generate one from your notes." },
      { at: '[data-go="learn/review"]', title: "Start reviewing", text: "Practice due cards using spaced repetition intervals." },
    ],
    render: renderStudyDecks, mount: mountStudyDecks,
  });
  // matches screens-final/S34-Study-decks.jpg
  K.screen("learn/decks", { id: "S34-decks", tab: "today", bg: "learn-pages-wave", render: renderStudyDecks, mount: mountStudyDecks });

  // matches screens-final/S36B-Learning-goal.jpg
  K.screen("learn/goal", {
    id: "S36B", tab: "today", bg: "learn-goal-lamp",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Learning", "goal.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-gt="overview">Overview</button>
              <button class="fg-pill" aria-pressed="false" data-gt="tasks">Tasks</button>
              <button class="fg-pill" aria-pressed="false" data-gt="res">Resources</button>
              <button class="fg-pill" aria-pressed="false" data-gt="time">Timeline</button>
            </div>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:70ms" id="s36b-head">
            <span class="fg-ic">${IC("target")}</span>
            <span class="fg-tx"><b id="s36b-title">Study goal</b><span id="s36b-meta">Deadline — · Pace — · Days left —</span></span>
          </button>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-metrics" style="--cols:4">
              <div><small>Progress</small><b id="s36b-prog">—</b></div>
              <div><small>Milestones</small><b id="s36b-mil">0</b></div>
              <div><small>Done</small><b id="s36b-done">0</b></div>
              <div><small>Overdue</small><b id="s36b-ov">0</b></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms">
            <div class="fg-hd">Today's study tasks</div>
            <div id="s36b-tasks">
              <a class="fg-row" href="#/tasks">
                <span class="fg-ic">${IC("checkbox")}</span>
                <span class="fg-tx"><b>Task</b><span>Milestone —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </a>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:175ms">
            <div class="fg-hd">Resources and timeline</div>
            <a class="fg-row" href="#/learn/materials">
              <span class="fg-ic">${I("book", "s")}</span>
              <span class="fg-tx"><b>Resource</b><span>Book, document, website or video · Captions —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
            <a class="fg-row" href="#/learn/student-helpers">
              <span class="fg-ic">${IC("caption")}</span>
              <span class="fg-tx"><b>Transcript</b><span>Timestamp — · Duration —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
            <a class="fg-row" href="#/learn/exam-plan">
              <span class="fg-ic">${I("cal", "s")}</span>
              <span class="fg-tx"><b>Milestone timeline</b><span>Schedule and linked resources</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card tight ag-lift" style="--d:205ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s36b-addres">Add resource</button>
              <button class="fg-pill" data-go="learn/student-helpers">Summarize</button>
              <button class="fg-pill" data-go="learn/decks">Make flashcards</button>
              <button class="fg-pill" data-go="steer">Ask STEER</button>
            </div>
          </div>
        </div>
        ${fgCta("Re-plan missed tasks", 'id="s36b-replan"')}
      </div>`,
    mount: async (v) => {
      let activeGoal = null;
      const load = async () => {
        const res = await fetchLive("/v1/education/goals");
        if (!document.body.contains(v) || !res.ok || !res.data) return;
        const gs = Array.isArray(res.data) ? res.data : (res.data.goals || []);
        activeGoal = gs[0] || null;
        if (activeGoal) {
          v.querySelector("#s36b-title").textContent = activeGoal.goal || activeGoal.title || "Study goal";
          const days = activeGoal.deadline ? Math.max(0, Math.ceil((new Date(activeGoal.deadline) - Date.now()) / 86400000)) : "—";
          v.querySelector("#s36b-meta").textContent = `Deadline ${activeGoal.deadline || "—"} · Pace ${activeGoal.target_daily_minutes ? activeGoal.target_daily_minutes + " min/day" : "—"} · Days left ${days}`;
        }
      };
      load();
      v.querySelectorAll("[data-gt]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-gt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      const createGoalSheet = () => openFormSheet({
        title: "New learning goal",
        fields: [
          { name: "goal", label: "Goal", required: true, placeholder: "What you want to learn" },
          { name: "deadline", label: "Deadline", type: "date", required: true },
          { name: "course", label: "Course", placeholder: "Optional subject or course" },
          { name: "target_daily_minutes", label: "Daily minutes", type: "number", placeholder: "Minutes per day" },
        ],
        submitLabel: "Save goal",
        onSubmit: async (vals) => { await K.api("/v1/education/goals", { method: "POST", body: vals }); K.toast("Learning goal saved"); load(); },
      });
      v.querySelector("#s36b-head").onclick = createGoalSheet;
      v.querySelector("#s36b-addres").onclick = () => {
        if (!activeGoal) return createGoalSheet();
        openFormSheet({
          title: "Add resource",
          fields: [
            { name: "title", label: "Resource title", required: true, placeholder: "Book, link or lecture title" },
            { name: "url", label: "URL", placeholder: "Optional web link" },
          ],
          submitLabel: "Add resource",
          onSubmit: async (vals) => { await K.api(`/v1/education/goals/${encodeURIComponent(activeGoal.id)}/resources`, { method: "POST", body: vals }); K.toast("Resource added"); },
        });
      };
      v.querySelector("#s36b-replan").onclick = async () => {
        if (!activeGoal) return createGoalSheet();
        try { await K.api(`/v1/education/goals/${encodeURIComponent(activeGoal.id)}/replan`, { method: "POST", body: {} }); K.toast("Goal re-planned"); load(); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S35-Review.jpg
  K.screen("learn/review", {
    id: "S35", tab: "today", bg: "learn-pages-wave",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Review", "your cards.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${IC("layers")}</span>
            <span class="fg-tx"><b>Study deck</b><span id="s35-prog">Card — of — · Progress —</span></span>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:75ms" id="s35-card">
            <span class="fg-ic">${I("book", "s")}</span>
            <span class="fg-tx"><b id="s35-front">Flashcard</b><span id="s35-back">Tap to reveal the answer.</span></span>
          </button>

          <div class="fg-card tight ag-lift" style="--d:110ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s35-speak">Play pronunciation</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:145ms">
            <div class="fg-hd" style="padding:2px 4px 0">How well did you remember?</div>
            <div class="fg-tray" role="group" aria-label="Recall rating">
              ${[["0", "Blackout"], ["1", "Wrong"], ["2", "Hard"], ["3", "Good"], ["4", "Easy"], ["5", "Perfect"]].map(([q, l]) =>
                `<button class="fg-pill" data-q="${q}">${l}</button>`).join("")}
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:180ms">
            <div class="fg-hd">Session summary</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("clock")}</span>
              <span class="fg-tx"><b>Next interval</b><span id="s35-int">—</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
            <div class="fg-row">
              <span class="fg-ic">${IC("checkc")}</span>
              <span class="fg-tx"><b>Cards mastered</b><span id="s35-mast">0 · Accuracy —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>
        </div>
        ${fgCta("Finish review", 'data-go="learn"')}
      </div>`,
    mount: async (v) => {
      let cards = [], idx = 0, revealed = false, doneCount = 0, goodCount = 0;
      const draw = () => {
        if (!cards.length || idx >= cards.length) {
          v.querySelector("#s35-prog").textContent = cards.length ? `Card ${cards.length} of ${cards.length} · Progress 100%` : "Card — of — · Progress —";
          v.querySelector("#s35-front").textContent = cards.length ? "Session complete" : "Flashcard";
          v.querySelector("#s35-back").textContent = cards.length ? "All due cards reviewed." : "Tap to reveal the answer.";
          return;
        }
        const c = cards[idx];
        v.querySelector("#s35-prog").textContent = `Card ${idx + 1} of ${cards.length} · Progress ${Math.round((idx / cards.length) * 100)}%`;
        v.querySelector("#s35-front").textContent = c.front || "Flashcard";
        v.querySelector("#s35-back").textContent = revealed ? (c.back || "—") : "Tap to reveal the answer.";
      };
      const res = await fetchLive("/v1/study/cards");
      if (document.body.contains(v) && res.ok && res.data) {
        cards = Array.isArray(res.data) ? res.data : (res.data.cards || []);
        draw();
      }
      v.querySelector("#s35-card").onclick = () => { if (!cards.length || idx >= cards.length) return; revealed = !revealed; draw(); };
      v.querySelector("#s35-speak").onclick = () => {
        if (!cards.length || idx >= cards.length) return K.toast("No active flashcard to read");
        if (!("speechSynthesis" in window)) return K.toast("Not available yet on this browser");
        const u = new SpeechSynthesisUtterance(revealed ? cards[idx].back : cards[idx].front);
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      };
      v.querySelectorAll("[data-q]").forEach((b) => (b.onclick = async () => {
        if (!cards.length || idx >= cards.length) return K.toast("Add cards in Study decks first");
        const q = Number(b.dataset.q);
        try {
          const r = await K.api(`/v1/study/cards/${encodeURIComponent(cards[idx].id)}/review`, { method: "POST", body: { quality: q } });
          doneCount++; if (q >= 3) goodCount++;
          v.querySelector("#s35-int").textContent = (r && r.next_interval_days != null) ? `${r.next_interval_days} day(s)` : "Scheduled";
          v.querySelector("#s35-mast").textContent = `${goodCount} · Accuracy ${Math.round((goodCount / doneCount) * 100)}%`;
          idx++; revealed = false; draw();
        } catch (e) { K.toast(errMsg(e)); }
      }));
    },
  });

  // matches screens-final/S36-Exam-plan.jpg
  K.screen("learn/exam-plan", {
    id: "S36", tab: "today", bg: "learn-goal-lamp",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Exam", "revision plan.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Exam target</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s36-sub">Subject</label><input id="s36-sub" class="fg-in" placeholder="Choose subject"></div>
              <div class="fg-f"><label for="s36-dt">Target date</label><input id="s36-dt" type="text" onfocus="this.type='date'" onblur="if(!this.value)this.type='text'" class="fg-in" placeholder="Choose date"></div>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:70ms">
            <span class="fg-ic">${I("cal", "s")}</span>
            <span class="fg-tx"><b>Days remaining</b><span id="s36-days">—</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:105ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-etab="sched">Schedule</button>
              <button class="fg-pill" aria-pressed="false" data-etab="weak">Weak topics</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms">
            <div class="fg-hd">Revision schedule</div>
            <div id="s36-plans">
              <div class="fg-row">
                <span class="fg-ic">${I("cal", "s")}</span>
                <span class="fg-tx"><b>Today</b><span>Nothing scheduled</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("clock")}</span>
                <span class="fg-tx"><b>Review slots</b><span>Add from your plan</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:175ms">
            <span class="fg-ic">${I("book", "s")}</span>
            <span class="fg-tx"><b>No weak topics yet</b><span>Topics appear after a quiz review.</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:205ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="plan/calendar">Add revision slots to calendar</button>
            </div>
          </div>
        </div>
        ${fgCta("Generate revision plan", 'id="s36-gen"')}
      </div>`,
    mount: async (v) => {
      const subEl = v.querySelector("#s36-sub"), dtEl = v.querySelector("#s36-dt"), daysEl = v.querySelector("#s36-days");
      const loadPlans = async () => {
        const res = await fetchLive("/v1/study/plans");
        if (!document.body.contains(v) || !res.ok || !res.data) return;
        const ps = Array.isArray(res.data) ? res.data : (res.data.plans || []);
        if (ps.length) {
          v.querySelector("#s36-plans").innerHTML = ps.map((p) => `<div class="fg-row">
            <span class="fg-ic">${I("cal", "s")}</span>
            <span class="fg-tx"><b>${E(p.exam_name || "Revision plan")}</b><span>${E(p.exam_date || "—")} · ${E(p.daily_minutes ? p.daily_minutes + " min/day" : "Active")}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </div>`).join("");
        }
      };
      loadPlans();
      dtEl.onchange = () => {
        if (!dtEl.value) { daysEl.textContent = "—"; return; }
        const d = Math.max(0, Math.ceil((new Date(dtEl.value) - Date.now()) / 86400000));
        daysEl.textContent = `${d} day${d === 1 ? "" : "s"}`;
      };
      v.querySelectorAll("[data-etab]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-etab]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s36-gen").onclick = async () => {
        const exam_name = subEl.value.trim(), exam_date = dtEl.value.trim();
        if (!exam_name || !exam_date) return K.toast("Enter a subject and target date");
        try { await K.api("/v1/study/plans", { method: "POST", body: { exam_name, exam_date } }); K.toast("Revision plan generated"); loadPlans(); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S37-Teacher-live-quiz.jpg
  K.screen("learn/live-host", {
    id: "S37", tab: "today", bg: "learn-auditorium-mist",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Host a", "live quiz.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${IC("key")}</span>
            <span class="fg-tx"><b id="s37-pin">Room PIN —</b><span id="s37-joined">0 students joined</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:65ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-lt="q">Question</button>
              <button class="fg-pill" aria-pressed="false" data-lt="r">Responses</button>
              <button class="fg-pill" aria-pressed="false" data-lt="t">Topics</button>
              <button class="fg-pill" aria-pressed="false" data-lt="l">Leaderboard</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:100ms">
            <div class="fg-hd">Active question</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("help")}</span>
              <span class="fg-tx"><b>Question prompt</b><span>Options A / B / C · Timer —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
            <div class="fg-row">
              <span class="fg-ic">${IC("chart")}</span>
              <span class="fg-tx"><b>Responses</b><span>No responses yet</span></span>
              <span class="fg-val">0</span>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:135ms">
            <div class="fg-hd">Class results</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("chart")}</span>
              <span class="fg-tx"><b>Response distribution</b><span>No answers yet</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
            <div class="fg-row">
              <span class="fg-ic">${I("grid", "s")}</span>
              <span class="fg-tx"><b>Weak topics</b><span>No data yet</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
            <div class="fg-row">
              <span class="fg-ic">${IC("listnum")}</span>
              <span class="fg-tx"><b>Leaderboard</b><span>Student · Score — · Class accuracy —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:170ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s37-reveal">Reveal answers</button>
              <button class="fg-pill" id="s37-end">End session</button>
              <button class="fg-pill" id="s37-exp">Export results</button>
            </div>
          </div>
        </div>
        ${fgCta("Next question", 'id="s37-next"')}
      </div>`,
    mount: (v) => {
      if (ACTIVE_LIVE_PIN) v.querySelector("#s37-pin").textContent = `Room PIN ${ACTIVE_LIVE_PIN}`;
      v.querySelectorAll("[data-lt]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-lt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s37-reveal").onclick = () => K.toast(ACTIVE_LIVE_PIN ? "Answers revealed" : "Start a live room first");
      v.querySelector("#s37-end").onclick = () => {
        if (!ACTIVE_LIVE_PIN) return K.toast("No active room");
        K.confirm({ title: "End live quiz?", note: "Students will no longer be able to submit answers.", lines: [["Room PIN", ACTIVE_LIVE_PIN]], confirm: "End session", onDone: () => { ACTIVE_LIVE_PIN = ""; v.querySelector("#s37-pin").textContent = "Room PIN —"; K.toast("Session ended"); } });
      };
      v.querySelector("#s37-exp").onclick = () => K.toast(ACTIVE_LIVE_PIN ? "Exporting results" : "No session results to export yet");
      v.querySelector("#s37-next").onclick = () => {
        if (ACTIVE_LIVE_PIN) return K.toast("Moved to next question");
        openFormSheet({
          title: "Start live quiz room",
          fields: [{ name: "title", label: "Quiz title", required: true, placeholder: "Enter quiz title" }],
          submitLabel: "Open room",
          confirmTitle: "Open live quiz room?",
          confirmNote: "Creates a room PIN that participants can join.",
          onSubmit: async (vals) => {
            const res = await K.api("/v1/shares", { method: "POST", body: { kind: "quiz", title: vals.title, payload: {} } });
            ACTIVE_LIVE_PIN = res.code || res.id || "";
            v.querySelector("#s37-pin").textContent = `Room PIN ${ACTIVE_LIVE_PIN || "—"}`;
            K.toast("Live room ready");
          },
        });
      };
    },
  });

  // matches screens-final/S38-Join-code.jpg
  K.screen("learn/join", {
    id: "S38", tab: "today", bg: "plan-skylight-horizon",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Join a", "classroom.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${IC("key")}</span>
            <span class="fg-tx"><b>Classroom code</b><span>Enter the code shared by your teacher.</span></span>
          </div>

          <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;--d:75ms" class="ag-lift" id="s38-boxes">
            ${[0, 1, 2, 3, 4, 5].map((i) => `<input class="fg-in" style="text-align:center;font-size:18px;font-weight:700;padding:8px 0;min-height:50px" maxlength="1" aria-label="Code character ${i + 1}" placeholder="—">`).join("")}
          </div>

          <div class="fg-card tight ag-lift" style="--d:115ms">
            <div class="fg-tray">
              <button class="fg-pill" disabled title="Not available yet">Scan teacher's QR code</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:155ms">
            <div class="fg-hd">Student</div>
            <div class="fg-f"><label for="s38-name">Display name</label><input id="s38-name" class="fg-in" style="max-width:66%" placeholder="Student"></div>
          </div>
        </div>
        ${fgCta("Join classroom", 'id="s38-go"')}
      </div>`,
    mount: (v) => {
      const inputs = [...v.querySelectorAll("#s38-boxes input")];
      inputs.forEach((inp, i) => {
        inp.oninput = () => { if (inp.value && i < inputs.length - 1) inputs[i + 1].focus(); };
        inp.onkeydown = (e) => { if (e.key === "Backspace" && !inp.value && i > 0) inputs[i - 1].focus(); };
      });
      v.querySelector("#s38-go").onclick = async () => {
        const code = inputs.map((x) => x.value.trim()).join("");
        if (!code) return K.toast("Enter the classroom code");
        const display_name = v.querySelector("#s38-name").value.trim();
        try { await K.api(`/v1/shares/${encodeURIComponent(code)}/join`, { method: "POST", body: display_name ? { display_name } : {} }); K.toast("Joined classroom"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S39-Share-QR.jpg
  K.screen("learn/share", {
    id: "S39", tab: "today", bg: "learn-auditorium-mist",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Share with", "your class.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Share code</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("key")}</span>
              <span class="fg-tx"><b id="s39-code">Code —</b><span>Generate a code to enable sharing.</span></span>
              <button class="fg-pill" id="s39-copy">Copy</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms;align-self:center;width:136px;text-align:center;padding:14px 10px">
            <div style="display:grid;place-items:center">${IC("qr", "l")}</div>
            <div style="font:500 11.5px var(--body);color:var(--ink-3);margin-top:8px" id="s39-qr">QR placeholder</div>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Direct link</div>
            <div class="fg-row">
              <span class="fg-ic">${I("clip", "s")}</span>
              <span class="fg-tx"><b>Share link</b><span id="s39-link">Link —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:150ms">
            <div class="fg-hd" style="padding:2px 4px 0">Permissions</div>
            <div class="fg-tray" role="group" aria-label="Permissions">
              <button class="fg-pill" aria-pressed="false" data-sp="open">Open to all</button>
              <button class="fg-pill" aria-pressed="true" data-sp="code">Code required</button>
              <button class="fg-pill" aria-pressed="false" data-sp="approval">Teacher approval</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:185ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="nearby/share">Send nearby</button>
            </div>
          </div>
        </div>
        ${fgCta("Share link", 'id="s39-go"')}
      </div>`,
    mount: (v) => {
      let perm = "code", codeVal = "";
      v.querySelectorAll("[data-sp]").forEach((b) => (b.onclick = () => {
        perm = b.dataset.sp;
        v.querySelectorAll("[data-sp]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s39-copy").onclick = () => {
        if (!codeVal) return K.toast("Generate a share link first");
        navigator.clipboard && navigator.clipboard.writeText(codeVal).catch(() => {});
        K.toast("Code copied");
      };
      v.querySelector("#s39-go").onclick = () => openFormSheet({
        title: "Create share link",
        fields: [{ name: "title", label: "Pack title", required: true, placeholder: "Deck, quiz or notes title" }],
        submitLabel: "Generate share link",
        confirmTitle: "Create class share link?",
        confirmNote: "Creates a code and link accessible under your chosen permission.",
        onSubmit: async (vals) => {
          const res = await K.api("/v1/shares", { method: "POST", body: { kind: "deck", title: vals.title, join_rule: perm, payload: {} } });
          codeVal = res.code || res.id || "";
          v.querySelector("#s39-code").textContent = `Code ${codeVal}`;
          v.querySelector("#s39-link").textContent = `/v1/shares/${codeVal}/bundle`;
          v.querySelector("#s39-qr").textContent = codeVal;
          K.toast("Share code ready");
        },
      });
    },
  });

  // matches screens-final/S83-Gradebook.jpg
  K.screen("learn/gradebook", {
    id: "S83", tab: "today", bg: "learn-auditorium-mist",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Gradebook", "for your class.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Class</div>
            <div class="fg-f"><label for="s83-cls">Class or course</label><input id="s83-cls" class="fg-in" style="max-width:66%" placeholder="Choose class"></div>
          </div>

          <div class="fg-card ag-lift" style="--d:80ms">
            <div class="fg-hd">Roster</div>
            <button class="fg-row" id="s83-log">
              <span class="fg-ic">${IC("userc")}</span>
              <span class="fg-tx"><b>Student</b><span>Attendance — · Average grade —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
            <button class="fg-row" id="s83-scores">
              <span class="fg-ic">${I("tasks", "s")}</span>
              <span class="fg-tx"><b>Assignment scores</b><span>No grades yet</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:125ms">
            <span class="fg-ic">${IC("flag")}</span>
            <span class="fg-tx"><b>Students needing support</b><span>No alerts</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:165ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s83-parent">Draft parent update</button>
              <button class="fg-pill" id="s83-exp">Export gradebook</button>
            </div>
          </div>
        </div>
        ${fgCta("Release marked grades", 'id="s83-rel"')}
      </div>`,
    mount: (v) => {
      const clsEl = v.querySelector("#s83-cls");
      const openLog = () => openFormSheet({
        title: "Record gradebook entry",
        fields: [
          { name: "class_name", label: "Class name", required: true, placeholder: "Class or course" },
          { name: "student_name", label: "Student identifier", required: true, placeholder: "Student name or ID" },
          { name: "attendance_status", label: "Attendance", type: "select", options: [["present", "Present"], ["late", "Late"], ["absent", "Absent"]] },
          { name: "grade_title", label: "Assessment", placeholder: "Assignment or exam title" },
          { name: "score", label: "Score", type: "number", step: "0.1", placeholder: "Marks earned" },
          { name: "max_score", label: "Max score", type: "number", step: "0.1", placeholder: "Out of" },
        ],
        submitLabel: "Save entry",
        onSubmit: async (vals) => { await K.api("/v1/education/gradebook", { method: "POST", body: vals }); K.toast("Gradebook entry saved"); },
      });
      v.querySelector("#s83-log").onclick = openLog;
      v.querySelector("#s83-scores").onclick = openLog;
      v.querySelector("#s83-parent").onclick = () => openFormSheet({
        title: "Draft parent update",
        fields: [
          { name: "student_name", label: "Student identifier", required: true, placeholder: "Student ID" },
          { name: "summary", label: "Progress note", type: "textarea", required: true, placeholder: "Write factual update" },
        ],
        submitLabel: "Draft message",
        confirmTitle: "Draft parent message?",
        confirmNote: "Creates a draft for review before anything is sent.",
        onSubmit: async (vals) => { await K.api("/v1/education/parent-message", { method: "POST", body: vals }); K.toast("Parent update drafted"); },
      });
      v.querySelector("#s83-exp").onclick = async () => {
        try { await K.api("/v1/files/spreadsheet", { method: "POST", body: { title: clsEl.value.trim() || "Gradebook", sheets: [{ name: "Grades", rows: [["Student", "Attendance", "Score"]] }] } }); K.toast("Gradebook exported to Files"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s83-rel").onclick = () => {
        const cls = clsEl.value.trim();
        if (!cls) return K.toast("Enter a class name first");
        K.confirm({
          title: "Release marked grades?", note: "This shares marked grades with the selected class.",
          lines: [["Class", cls]], confirm: "Release grades",
          onDone: async () => { try { await K.api("/v1/education/release-grades", { method: "POST", body: { class_name: cls } }); K.toast("Grades released"); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
    },
  });

  // matches screens-final/N25-Learning-materials.jpg
  K.screen("learn/materials", {
    id: "N25", tab: "today", bg: "learn-auditorium-mist",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Learning", "materials.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="group" aria-label="Material type">
              ${["All", "Decks", "Quizzes", "Worksheets", "Lesson plans"].map((c, i) =>
                `<button class="fg-pill" aria-pressed="${i === 0}" data-mf="${c.toLowerCase()}">${c}</button>`).join("")}
            </div>
          </div>

          <div id="n25-list" class="fg-stack">
            <div class="fg-card ag-lift" style="--d:80ms">
              <div class="fg-row">
                <span class="fg-ic">${IC("layers")}</span>
                <span class="fg-tx"><b>No learning materials yet</b><span>Decks, quizzes, worksheets and lesson plans appear here.</span></span>
              </div>
              <div class="fg-tray" style="margin-top:8px">
                <button class="fg-pill" data-go="learn/review">Practice</button>
                <button class="fg-pill" data-go="learn/share">Share</button>
                <button class="fg-pill" disabled title="Not available yet">Export PDF</button>
                <button class="fg-pill" data-go="learn/material/new">Make quiz</button>
              </div>
            </div>
          </div>
        </div>
        ${fgCta("Create new material", 'data-go="learn/material/new"')}
      </div>`,
    mount: async (v) => {
      const listEl = v.querySelector("#n25-list");
      const res = await fetchLive("/v1/documents");
      if (document.body.contains(v) && res.ok && res.data) {
        const docs = Array.isArray(res.data) ? res.data : (res.data.documents || []);
        if (docs.length) {
          listEl.innerHTML = docs.map((d) => `<div class="fg-card">
            <a class="fg-row" href="#/learn/material/${encodeURIComponent(d.id)}">
              <span class="fg-ic">${I("doc", "s")}</span>
              <span class="fg-tx"><b>${E(d.filename || d.title || d.id)}</b><span>${E(d.mime_type || "Document")} · ${E(K.ago(d.created_at))}</span></span>
            </a>
            <div class="fg-tray" style="margin-top:8px">
              <button class="fg-pill" data-go="learn/review">Practice</button>
              <button class="fg-pill" data-go="learn/share">Share</button>
              <button class="fg-pill" data-go="learn/material/${encodeURIComponent(d.id)}">Edit</button>
              <button class="fg-pill" data-mkq="${E(d.id)}">Make quiz</button>
            </div>
          </div>`).join("");
        }
      }
      v.querySelectorAll("[data-mf]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-mf]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      listEl.addEventListener("click", async (ev) => {
        const b = ev.target.closest("[data-mkq]");
        if (!b) return;
        try {
          const r = await K.api("/v1/education/quizzes", { method: "POST", body: { title: "Study quiz", document_id: b.dataset.mkq, num_questions: 5 } });
          if (r && r.id) K.go(`learn/quiz/${encodeURIComponent(r.id)}`); else K.toast("Quiz created");
        } catch (e) { K.toast(errMsg(e)); }
      });
    },
  });

  // matches screens-final/N26-Learning-material-editor.jpg
  K.screen("learn/material/:id", {
    id: "N26", tab: "today", bg: "learn-goal-lamp",
    render: () => `
      ${fgTop("learn/materials")}
      <div class="fg-shell">
        ${fgHead("Learning material", "editor.")}
        <form class="fg-stack" id="n26-form" novalidate>
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Material</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="n26-t">Title</label><input id="n26-t" name="filename" class="fg-in" placeholder="Material"></div>
              <div class="fg-f"><label for="n26-s">Subject</label><input id="n26-s" name="subject" class="fg-in" placeholder="Choose subject"></div>
              <div class="fg-f"><label for="n26-g">Grade level</label><input id="n26-g" name="grade" class="fg-in" placeholder="Choose level"></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:70ms">
            <div class="fg-tray" role="tablist">
              <button type="button" class="fg-pill" aria-pressed="true" data-mt="edit">Edit</button>
              <button type="button" class="fg-pill" aria-pressed="false" data-mt="prev">Preview as student</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-hd">Items</div>
            <div id="n26-items">
              <div class="fg-row">
                <span class="fg-ic">${I("grid", "s")}</span>
                <span class="fg-tx"><b>Question</b><span>Drag to reorder</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:135ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="n26-add">Add item</button>
              <button type="button" class="fg-pill" id="n26-edit">Edit item</button>
              <button type="button" class="fg-pill" id="n26-del">Delete item</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:165ms">
            <div class="fg-hd" style="padding:2px 4px 0">More actions</div>
            <div class="fg-tray">
              <button type="button" class="fg-pill" data-go="learn/share">Share</button>
              <button type="button" class="fg-pill" data-go="nearby/share">Send nearby</button>
              <button type="button" class="fg-pill" id="n26-pdf">Export PDF</button>
              <button type="button" class="fg-pill" data-go="steer">Ask STEER</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:195ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="n26-mkq">Make quiz</button>
              <button type="button" class="fg-pill" id="n26-mkw">Make worksheet</button>
            </div>
          </div>
        </form>
        ${fgCta("Save material", 'id="n26-save"')}
      </div>`,
    mount: async (v, { id }) => {
      const form = v.querySelector("#n26-form");
      let items = [];
      const drawItems = () => {
        v.querySelector("#n26-items").innerHTML = items.length
          ? items.map((txt, i) => `<div class="fg-row"><span class="fg-ic">${I("grid", "s")}</span><span class="fg-tx"><b>Item ${i + 1}</b><span>${E(txt)}</span></span></div>`).join("")
          : `<div class="fg-row"><span class="fg-ic">${I("grid", "s")}</span><span class="fg-tx"><b>Question</b><span>Drag to reorder</span></span><span class="fg-val">${I("chev", "s")}</span></div>`;
      };
      if (id && id !== "new") {
        const res = await fetchLive(`/v1/documents/${encodeURIComponent(id)}`);
        if (document.body.contains(v) && res.ok && res.data) form.elements.filename.value = res.data.filename || "";
      }
      v.querySelectorAll("[data-mt]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-mt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#n26-add").onclick = () => openFormSheet({
        title: "Add question or note item",
        fields: [{ name: "text", label: "Item text", type: "textarea", required: true, placeholder: "Write question or study note" }],
        submitLabel: "Add item",
        onSubmit: async (vals) => { items.push(vals.text); drawItems(); },
      });
      v.querySelector("#n26-edit").onclick = () => K.toast(items.length ? "Tap Add item to append revisions" : "Add an item first");
      v.querySelector("#n26-del").onclick = () => { if (!items.length) return K.toast("No items to remove"); items.pop(); drawItems(); K.toast("Last item removed"); };
      v.querySelector("#n26-pdf").onclick = async () => {
        const title = form.elements.filename.value.trim();
        if (!title) return K.toast("Enter a material title first");
        try { await K.api("/v1/files/document", { method: "POST", body: { title, format: "pdf", markdown: items.join("\n\n") || title } }); K.toast("PDF exported to Files"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n26-mkq").onclick = async () => {
        const title = form.elements.filename.value.trim();
        if (!title) return K.toast("Enter a material title first");
        try {
          const r = await K.api("/v1/education/quizzes", { method: "POST", body: { title, subject: form.elements.subject.value.trim() || undefined, notes: items.join("\n") || undefined, num_questions: 5 } });
          if (r && r.id) K.go(`learn/quiz/${encodeURIComponent(r.id)}`); else K.toast("Quiz created");
        } catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n26-mkw").onclick = () => K.go(`learn/worksheet/${encodeURIComponent(id || "new")}`);
      v.querySelector("#n26-save").onclick = async () => {
        const filename = form.elements.filename.value.trim();
        if (!filename) return K.toast("Enter a title");
        const content = [form.elements.subject.value.trim(), form.elements.grade.value.trim(), ...items].filter(Boolean).join("\n") || filename;
        try { await K.api("/v1/documents", { method: "POST", body: { filename, content } }); K.toast("Material saved"); K.go("learn/materials"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/N27-Take-quiz.jpg
  K.screen("learn/quiz/:id", {
    id: "N27", tab: "today", bg: "learn-pages-wave",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Take a quiz", "and review.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${IC("clock")}</span>
            <span class="fg-tx"><b id="n27-title">Quiz</b><span id="n27-meta">Question — of — · Time remaining —</span></span>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-hd">Question</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("help")}</span>
              <span class="fg-tx"><b id="n27-prompt">Question prompt</b><span id="n27-ctx">Passage or diagram</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Answer options</div>
            <div id="n27-opts">
              ${["Option A", "Option B", "Option C"].map((opt, i) => `<button class="fg-row" data-opt="${i}">
                <span class="fg-ic" style="border-radius:50%"><span style="width:14px;height:14px;border-radius:50%;border:1.8px solid currentColor;display:block"></span></span>
                <span class="fg-tx"><b>${opt}</b></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </button>`).join("")}
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:155ms">
            <div class="fg-tray">
              <button class="fg-pill" id="n27-prev">Previous</button>
              <button class="fg-pill" id="n27-flag">Flag for review</button>
              <button class="fg-pill" id="n27-next">Next question</button>
            </div>
          </div>
        </div>
        ${fgCta("Submit answers", 'id="n27-sub"')}
      </div>`,
    mount: async (v, { id }) => {
      let qs = [], idx = 0, picks = {};
      const drawQ = () => {
        if (!qs.length) return;
        const q = qs[idx];
        v.querySelector("#n27-meta").textContent = `Question ${idx + 1} of ${qs.length}`;
        v.querySelector("#n27-prompt").textContent = q.prompt || q.question || "Question";
        v.querySelector("#n27-ctx").textContent = q.context || "Choose the best answer";
        const opts = q.options || ["Option A", "Option B", "Option C"];
        v.querySelector("#n27-opts").innerHTML = opts.map((o, i) => `<button class="fg-row" data-opt="${i}">
          <span class="fg-ic" style="border-radius:50%;${picks[idx] === o ? "background:var(--ink);color:#fff" : ""}">${picks[idx] === o ? I("check", "s") : ""}</span>
          <span class="fg-tx"><b>${E(o)}</b></span>
          <span class="fg-val">${I("chev", "s")}</span>
        </button>`).join("");
      };
      const res = await fetchLive(`/v1/education/quizzes/${encodeURIComponent(id)}`);
      if (document.body.contains(v) && res.ok && res.data && (res.data.questions || []).length) {
        v.querySelector("#n27-title").textContent = res.data.title || "Quiz";
        qs = res.data.questions; drawQ();
      }
      v.querySelector("#n27-opts").addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-opt]");
        if (!b || !qs.length) return;
        picks[idx] = (qs[idx].options || [])[Number(b.dataset.opt)] || b.innerText.trim();
        drawQ();
      });
      v.querySelector("#n27-prev").onclick = () => { if (idx > 0) { idx--; drawQ(); } };
      v.querySelector("#n27-next").onclick = () => { if (idx < qs.length - 1) { idx++; drawQ(); } };
      v.querySelector("#n27-flag").onclick = () => K.toast("Flagged for review");
      v.querySelector("#n27-sub").onclick = async () => {
        if (!qs.length) return K.toast("Generate a quiz from Materials first");
        const answers = qs.map((q, i) => ({ question_id: q.id || String(i), answer: picks[i] || "" }));
        try { LAST_QUIZ_RESULT = await K.api(`/v1/education/quizzes/${encodeURIComponent(id)}/mark`, { method: "POST", body: { answers } }); K.go(`learn/quiz/${encodeURIComponent(id)}/results`); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/N28-Quiz-results.jpg
  K.screen("learn/quiz/:id/results", {
    id: "N28", tab: "today", bg: "learn-auditorium-mist",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Quiz results", "and review.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-metrics" style="--cols:3">
              <div><small>Score</small><b id="n28-sc">—</b></div>
              <div><small>Grade</small><b id="n28-gr">—</b></div>
              <div><small>Mastery</small><b id="n28-ms">—</b></div>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:80ms">
            <span class="fg-ic">${IC("listcheck")}</span>
            <span class="fg-tx"><b>Question review</b><span id="n28-rev">Student answer, correct answer and explanation appear here.</span></span>
          </div>

          <div class="fg-card ag-lift" style="--d:120ms">
            <div class="fg-hd">Topics to revisit</div>
            <div class="fg-row">
              <span class="fg-ic">${I("book", "s")}</span>
              <span class="fg-tx"><b>Weak topics</b><span id="n28-weak">No results yet</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:160ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="learn/review">Practice again</button>
              <button class="fg-pill" data-go="learn/gradebook">Record grade in gradebook</button>
            </div>
          </div>
        </div>
        ${fgCta("Create study deck", 'id="n28-deck"')}
      </div>`,
    mount: (v) => {
      if (LAST_QUIZ_RESULT) {
        const r = LAST_QUIZ_RESULT;
        if (r.score != null) v.querySelector("#n28-sc").textContent = String(r.score);
        if (r.grade != null) v.querySelector("#n28-gr").textContent = String(r.grade);
        if (r.mastery != null) v.querySelector("#n28-ms").textContent = String(r.mastery);
        v.querySelector("#n28-rev").textContent = "Quiz marked and ready for review.";
      }
      v.querySelector("#n28-deck").onclick = () => openFormSheet({
        title: "Create study deck",
        fields: [{ name: "title", label: "Deck title", required: true, placeholder: "Deck name from quiz topics" }],
        submitLabel: "Create deck",
        onSubmit: async (vals) => { await K.api("/v1/study/decks", { method: "POST", body: vals }); K.toast("Study deck created"); K.go("learn/decks"); },
      });
    },
  });

  // matches screens-final/N29-Assignment-preview.jpg
  K.screen("learn/worksheet/:id", {
    id: "N29", tab: "today", bg: "learn-pages-wave",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Assignment", "preview.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="group" aria-label="Difficulty tier">
              <button class="fg-pill" aria-pressed="true" data-wt="foundation">Foundation</button>
              <button class="fg-pill" aria-pressed="false" data-wt="core">Core</button>
              <button class="fg-pill" aria-pressed="false" data-wt="extension">Extension</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:80ms">
            <div style="background:rgba(255,255,255,.92);border-radius:14px;padding:16px 18px;max-width:240px;margin:6px auto;box-shadow:0 4px 12px rgba(0,0,0,.05)">
              <b style="display:block;font:700 14px var(--head);color:var(--ink)">Printable worksheet</b>
              <span style="display:block;font:500 12px var(--body);color:var(--ink-3);margin-top:3px">Student: —</span>
              <div style="height:2px;background:rgba(0,0,0,.18);margin-top:14px;width:85%"></div>
              <div style="height:2px;background:rgba(0,0,0,.18);margin-top:8px;width:96%"></div>
              <div style="height:2px;background:rgba(0,0,0,.18);margin-top:8px;width:68%"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:120ms">
            <div class="fg-hd">Print options</div>
            <button class="fg-row" id="n29-ans">
              <span class="fg-ic">${IC("target")}</span>
              <span class="fg-tx"><b>Detachable answer key</b><span>Include in PDF</span></span>
              <span class="fg-val" id="n29-ans-v">Off</span>
            </button>
          </div>

          <div class="fg-card tight ag-lift" style="--d:160ms">
            <div class="fg-hd" style="padding:2px 4px 0">Share with class</div>
            <div class="fg-tray">
              <button class="fg-pill" data-go="learn/share">Join code</button>
              <button class="fg-pill" data-go="nearby/share">Send nearby</button>
            </div>
          </div>
        </div>
        ${fgCta("Download printable PDF", 'id="n29-dl"')}
      </div>`,
    mount: (v, { id }) => {
      let tier = "foundation", ansKey = false;
      v.querySelectorAll("[data-wt]").forEach((b) => (b.onclick = () => {
        tier = b.dataset.wt;
        v.querySelectorAll("[data-wt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#n29-ans").onclick = () => {
        ansKey = !ansKey;
        v.querySelector("#n29-ans-v").textContent = ansKey ? "On" : "Off";
      };
      v.querySelector("#n29-dl").onclick = async () => {
        try { await K.api("/v1/files/document", { method: "POST", body: { title: `Worksheet (${tier})`, format: "pdf", markdown: `Printable worksheet · Tier: ${tier} · Answer key: ${ansKey ? "Included" : "Excluded"}` } }); K.toast("Printable PDF saved to Files"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S68-Student-helpers.jpg
  K.screen("learn/student-helpers", {
    id: "S68", tab: "today", bg: "learn-pages-wave",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        <div style="width:42px;height:3px;border-radius:2px;background:var(--orange);margin-bottom:6px"></div>
        ${fgHead("Student", "helpers.")}
        <p class="ag-note" style="margin:-4px 0 10px">Study smarter with focused tools.</p>
        <div class="fg-stack">
          <div class="fg-grid2 ag-lift" style="--d:40ms">
            <a class="fg-card" style="text-decoration:none" href="#/tools/education_textbook_tutor">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-ic">${I("book", "s")}</span>${I("chev", "s")}</div>
              <b style="display:block;font:700 14px var(--body);margin-top:8px;color:var(--ink)">Explain a topic</b>
              <span style="display:block;font:450 12px/1.35 var(--body);color:var(--ink-3);margin-top:3px">Get clear, simple explanations.</span>
            </a>
            <a class="fg-card" style="text-decoration:none" href="#/tools/education_stem_solve">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-ic">${IC("listcheck")}</span>${I("chev", "s")}</div>
              <b style="display:block;font:700 14px var(--body);margin-top:8px;color:var(--ink)">Solve step by step</b>
              <span style="display:block;font:450 12px/1.35 var(--body);color:var(--ink-3);margin-top:3px">Work through problems with guided steps.</span>
            </a>
            <a class="fg-card" style="text-decoration:none" href="#/learn/decks">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-ic">${IC("layers")}</span>${I("chev", "s")}</div>
              <b style="display:block;font:700 14px var(--body);margin-top:8px;color:var(--ink)">Make flashcards</b>
              <span style="display:block;font:450 12px/1.35 var(--body);color:var(--ink-3);margin-top:3px">Turn key ideas into quick-review cards.</span>
            </a>
            <a class="fg-card" style="text-decoration:none" href="#/learn/materials">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-ic">${IC("checkc")}</span>${I("chev", "s")}</div>
              <b style="display:block;font:700 14px var(--body);margin-top:8px;color:var(--ink)">Quiz me</b>
              <span style="display:block;font:450 12px/1.35 var(--body);color:var(--ink-3);margin-top:3px">Test your understanding with tailored questions.</span>
            </a>
            <a class="fg-card" style="text-decoration:none" href="#/learn/exam-plan">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-ic">${I("cal", "s")}</span>${I("chev", "s")}</div>
              <b style="display:block;font:700 14px var(--body);margin-top:8px;color:var(--ink)">Plan revision</b>
              <span style="display:block;font:450 12px/1.35 var(--body);color:var(--ink-3);margin-top:3px">Build a focused, realistic study plan.</span>
            </a>
            <a class="fg-card" style="text-decoration:none" href="#/tools/education_lecture_notes">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-ic">${I("doc", "s")}</span>${I("chev", "s")}</div>
              <b style="display:block;font:700 14px var(--body);margin-top:8px;color:var(--ink)">Summarize notes</b>
              <span style="display:block;font:450 12px/1.35 var(--body);color:var(--ink-3);margin-top:3px">Get concise, structured summaries.</span>
            </a>
          </div>

          <div class="fg-card ag-lift" style="--d:120ms">
            <div class="fg-hd">Recent activity</div>
            <div id="s68-act">
              <div class="fg-row">
                <span class="fg-ic">${I("book", "s")}</span>
                <span class="fg-tx"><b>No recent study activity</b><span>Completed decks, quizzes and summaries appear here.</span></span>
              </div>
            </div>
          </div>
        </div>
        ${fgCta("Ask STEER", 'data-go="steer"')}
      </div>`,
    mount: async (v) => {
      const res = await fetchLive("/v1/study/decks");
      if (document.body.contains(v) && res.ok && res.data) {
        const dks = Array.isArray(res.data) ? res.data : (res.data.decks || []);
        if (dks.length) {
          v.querySelector("#s68-act").innerHTML = dks.slice(0, 3).map((d) => `<a class="fg-row" href="#/learn/review">
            <span class="fg-ic">${I("book", "s")}</span>
            <span class="fg-tx"><b>${E(d.title)}</b><span>${E(d.subject || "Study deck")}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </a>`).join("");
        }
      }
    },
  });

  // matches screens-final/S69-Teacher-helpers.jpg
  K.screen("learn/teacher-helpers", {
    id: "S69", tab: "today", bg: "learn-auditorium-mist",
    render: () => `
      ${fgTop("learn")}
      <div class="fg-shell">
        ${fgHead("Teacher", "helpers.")}
        <form class="fg-stack" id="s69-form" novalidate>
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-grid2">
              <a class="fg-tilebtn" href="#/tools/education_lesson_plan">${I("book", "s")}<span>Lesson planner</span></a>
              <a class="fg-tilebtn" href="#/tools/education_worksheet">${I("doc", "s")}<span>Differentiated worksheets</span></a>
              <a class="fg-tilebtn" href="#/tools/education_marking_draft">${IC("listcheck")}<span>Rubric builder</span></a>
              <a class="fg-tilebtn" href="#/tools/education_assignments">${I("cal", "s")}<span>Assignment back-planner</span></a>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:80ms">
            <div class="fg-hd">Lesson objective</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s69-sub">Subject</label><input id="s69-sub" name="subject" class="fg-in" placeholder="Subject"></div>
              <div class="fg-f"><label for="s69-gr">Grade</label><input id="s69-gr" name="grade" class="fg-in" placeholder="Choose level"></div>
              <div class="fg-f"><label for="s69-dur">Duration</label><input id="s69-dur" name="duration" class="fg-in" placeholder="Choose duration"></div>
              <div class="fg-f"><label for="s69-obj">Curriculum objective</label><input id="s69-obj" name="objective" class="fg-in" placeholder="Enter objective"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:120ms">
            <div class="fg-hd">Rubric</div>
            <a class="fg-row" href="#/tools/education_marking_draft">
              <span class="fg-ic">${IC("listcheck")}</span>
              <span class="fg-tx"><b>Criterion</b><span>Scoring level —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card tight ag-lift" style="--d:160ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="s69-doc">Export Word</button>
              <button type="button" class="fg-pill" id="s69-pdf">Export PDF</button>
            </div>
          </div>
        </form>
        ${fgCta("Generate lesson plan", 'id="s69-gen"')}
      </div>`,
    mount: (v) => {
      const form = v.querySelector("#s69-form");
      let lastPlan = null;
      const exportDoc = async (fmt) => {
        const sub = form.elements.subject.value.trim();
        if (!lastPlan && !sub) return K.toast("Generate a lesson plan first");
        try { await K.api("/v1/files/document", { method: "POST", body: { title: sub || "Lesson plan", format: fmt, markdown: lastPlan ? JSON.stringify(lastPlan, null, 2) : sub } }); K.toast(`Exported ${fmt.toUpperCase()} to Files`); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s69-doc").onclick = () => exportDoc("docx");
      v.querySelector("#s69-pdf").onclick = () => exportDoc("pdf");
      v.querySelector("#s69-gen").onclick = async () => {
        const subject = form.elements.subject.value.trim(), objective = form.elements.objective.value.trim();
        if (!subject || !objective) return K.toast("Enter subject and curriculum objective");
        try {
          lastPlan = await K.api("/v1/education/lesson-plan", { method: "POST", body: { subject, topic: objective, grade_level: form.elements.grade.value.trim() || undefined, duration_minutes: parseInt(form.elements.duration.value, 10) || undefined } });
          K.sheet(`<div class="sh"><h2>Lesson plan</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div><div class="ag-sp">${renderKeyValues(lastPlan)}</div>`, "Lesson plan");
        } catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  /* ==========================================================================
     AREA 2: MONEY & CALCULATORS (4 screens — matched 1:1 to docs/design/screens-final/)
     ========================================================================== */

  let LAST_CALC_RESULT = null;
  let LAST_CALC_LABEL = "Loan repayment";

  // matches screens-final/S32-Money-root.jpg
  K.screen("money", {
    id: "S32", tab: "today", bg: "corp-treasury-columns",
    tips: [
      { at: "#s32-set-bud", title: "Set monthly limits", text: "Track spending against category budgets in Naira." },
      { at: '[data-go="money/expense"]', title: "Log an expense", text: "Record income or spending so totals stay accurate." },
    ],
    render: () => `
      ${fgTop("today")}
      <div class="fg-shell">
        ${fgHead("Money", "this month.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-metrics" style="--cols:2">
              <div><small>Income</small><b id="s32-inc">${NAIRA}0</b></div>
              <div><small>Expenses</small><b id="s32-exp">${NAIRA}0</b></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:70ms">
            <div class="fg-metrics" style="--cols:2">
              <div><small>Net savings</small><b id="s32-net">${NAIRA}0</b></div>
              <div><small>Savings rate</small><b id="s32-rate">—</b></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-hd">Budgets</div>
            <div id="s32-budgets">
              <button class="fg-row" id="s32-set-bud">
                <span class="fg-ic">${IC("wallet")}</span>
                <span class="fg-tx"><b>Groceries · Rent · Fuel</b><span>Set category budgets</span></span>
                <span class="fg-val" id="s32-bcat">${NAIRA}0</span>
              </button>
              <div class="fg-row">
                <span class="fg-ic">${IC("piggy")}</span>
                <span class="fg-tx"><b>Total</b><span id="s32-bsub">No budgets set</span></span>
                <span class="fg-val" id="s32-btot">${NAIRA}0</span>
              </div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms" id="s32-bills">
            <button class="fg-row" id="s32-add-bill">
              <span class="fg-ic">${I("cal", "s")}</span>
              <span class="fg-tx"><b>No bills due</b><span>Upcoming subscriptions appear here.</span></span>
            </button>
          </div>

          <div class="fg-card ag-lift" style="--d:175ms" id="s32-txs">
            <div class="fg-row">
              <span class="fg-ic">${IC("receipt")}</span>
              <span class="fg-tx"><b>No transactions</b><span>Income and expenses appear here.</span></span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:205ms">
            <div class="fg-tray">
              <button class="fg-pill" disabled title="Not available yet">Import bank CSV</button>
              <button class="fg-pill" data-go="calculators">Calculators and decisions</button>
            </div>
          </div>
        </div>
        ${fgCta("Log expense", 'data-go="money/expense"')}
      </div>`,
    mount: async (v) => {
      const now = new Date(), yr = now.getFullYear(), mo = now.getMonth() + 1;
      const loadAll = async () => {
        const [repR, budR, billR, expR] = await Promise.all([
          fetchLive(`/v1/finance/report?year=${yr}&month=${mo}`),
          fetchLive("/v1/finance/budgets"),
          fetchLive("/v1/finance/bills"),
          fetchLive("/v1/finance/expenses"),
        ]);
        if (!document.body.contains(v)) return;
        if (repR.ok && repR.data) {
          const r = repR.data;
          countUpNaira(v.querySelector("#s32-inc"), r.total_income_cents || 0);
          countUpNaira(v.querySelector("#s32-exp"), r.total_spent_cents || 0);
          v.querySelector("#s32-net").textContent = naira(r.net_cents || 0);
          v.querySelector("#s32-rate").textContent = r.total_income_cents > 0
            ? `${Math.round(((r.net_cents || 0) / r.total_income_cents) * 100)}%` : "—";
        }
        if (budR.ok && budR.data) {
          const bs = Array.isArray(budR.data) ? budR.data : (budR.data.budgets || []);
          if (bs.length) {
            const sum = bs.reduce((a, b) => a + Number(b.monthly_limit_cents || 0), 0);
            v.querySelector("#s32-bcat").textContent = naira(bs[0].monthly_limit_cents || 0);
            v.querySelector("#s32-bsub").textContent = `${bs.length} budget${bs.length === 1 ? "" : "s"} active`;
            v.querySelector("#s32-btot").textContent = naira(sum);
          }
        }
        if (billR.ok && billR.data) {
          const bl = Array.isArray(billR.data) ? billR.data : (billR.data.bills || []);
          if (bl.length) {
            v.querySelector("#s32-bills").innerHTML = bl.slice(0, 3).map((b) => `<div class="fg-row">
              <span class="fg-ic">${I("cal", "s")}</span>
              <span class="fg-tx"><b>${E(b.name)}</b><span>Due ${E(b.next_due_at || "—")}</span></span>
              <span class="fg-val">${naira(b.amount_cents || 0)}</span>
            </div>`).join("");
          }
        }
        if (expR.ok && expR.data) {
          const ex = Array.isArray(expR.data) ? expR.data : (expR.data.expenses || []);
          if (ex.length) {
            v.querySelector("#s32-txs").innerHTML = ex.slice(0, 5).map((x) => `<div class="fg-row">
              <span class="fg-ic">${IC("receipt")}</span>
              <span class="fg-tx"><b>${E(x.merchant || x.category || "Transaction")}</b><span>${E([x.category, K.ago(x.spent_at || x.created_at)].filter(Boolean).join(" · "))}</span></span>
              <span class="fg-val">${naira(x.amount_cents || 0)}</span>
            </div>`).join("");
          }
        }
      };
      loadAll();
      const sb = v.querySelector("#s32-set-bud");
      if (sb) sb.onclick = () => openFormSheet({
        title: "Set category budget",
        fields: [
          { name: "category", label: "Category", required: true, placeholder: "Category name" },
          { name: "amount", label: "Monthly limit (₦)", type: "number", step: "0.01", required: true, placeholder: "Enter cap in Naira" },
        ],
        submitLabel: "Save budget",
        onSubmit: async (vals) => { await K.api("/v1/finance/budgets", { method: "PUT", body: { ...vals, currency: "NGN" } }); K.toast("Budget saved"); loadAll(); },
      });
      const ab = v.querySelector("#s32-add-bill");
      if (ab) ab.onclick = () => openFormSheet({
        title: "Add recurring bill",
        fields: [
          { name: "name", label: "Bill name", required: true, placeholder: "Utility, rent or subscription" },
          { name: "amount", label: "Amount (₦)", type: "number", step: "0.01", required: true, placeholder: "Enter amount in Naira" },
          { name: "next_due_at", label: "Due date", type: "date", required: true },
          { name: "cadence", label: "Frequency", type: "select", options: [["monthly", "Monthly"], ["weekly", "Weekly"], ["yearly", "Yearly"]] },
        ],
        submitLabel: "Save bill",
        onSubmit: async (vals) => { await K.api("/v1/finance/bills", { method: "POST", body: { ...vals, currency: "NGN" } }); K.toast("Bill saved"); loadAll(); },
      });
    },
  });

  // matches screens-final/S33-Expense-sheet.jpg
  K.screen("money/expense", {
    id: "S33", tab: "today", bg: "corp-fin-desk-edge",
    render: () => `
      ${fgTop("money")}
      <div class="fg-shell" style="padding-bottom:4px">
        <div style="margin-bottom:-4px">${fgHead("Log a", "transaction.")}</div>
        <form class="fg-stack" style="gap:5px" id="s33-form" novalidate>
          <div class="fg-card tight ag-lift" style="--d:35ms;padding:5px 8px">
            <div class="fg-tray" role="tablist">
              <button type="button" class="fg-pill" aria-pressed="true" data-et="expense">Expense</button>
              <button type="button" class="fg-pill" aria-pressed="false" data-et="income">Income</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms;padding:7px 11px">
            <div class="fg-hd" style="margin-bottom:4px">Transaction</div>
            <div class="fg-fields2" style="gap:7px">
              <div class="fg-f"><label for="s33-amt" style="margin-bottom:3px">Amount</label><input id="s33-amt" name="amount" type="number" step="0.01" class="fg-in" placeholder="${NAIRA}0"></div>
              <div class="fg-f"><label for="s33-pay" style="margin-bottom:3px">Payee</label><input id="s33-pay" name="merchant" class="fg-in" placeholder="Merchant"></div>
              <div class="fg-f"><label for="s33-dt" style="margin-bottom:3px">Date</label>
                <div class="fg-inwrap"><input id="s33-dt" name="spent_at" type="text" onfocus="this.type='date'" onblur="if(!this.value)this.type='text'" class="fg-in has-ic" placeholder="Choose date"><span class="fg-in-ic">${I("cal", "s")}</span></div>
              </div>
              <div class="fg-f"><label for="s33-pm" style="margin-bottom:3px">Payment method</label><input id="s33-pm" name="description" class="fg-in" placeholder="Card / Cash / Bank"></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:115ms;padding:5px 8px">
            <div class="fg-hd" style="padding:1px 4px 0;margin-bottom:4px">Category</div>
            <div class="fg-tray" role="group" aria-label="Category">
              ${["Groceries", "Transport", "Utilities", "Dining", "Health", "Business"].map((c) =>
                `<button type="button" class="fg-pill" aria-pressed="false" data-cat="${c}">${c}</button>`).join("")}
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:155ms;padding:7px 11px">
            <div class="fg-hd" style="margin-bottom:3px">Receipt</div>
            <a class="fg-row" style="padding:2px 0" href="#/scans">
              <span class="fg-ic">${IC("camera")}</span>
              <span class="fg-tx"><b>Attach receipt</b><span>Camera or file · No attachment</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card tight ag-lift" style="--d:190ms;padding:5px 8px">
            <div class="fg-tray">
              <button type="button" class="fg-pill" data-go="calculators/split">Split with others</button>
              <button type="button" class="fg-pill" disabled title="Not available yet">Delete transaction</button>
            </div>
          </div>
        </form>
        ${fgCta("Save transaction", 'id="s33-save"')}
      </div>`,
    mount: (v) => {
      let entry_type = "expense", category = "";
      const form = v.querySelector("#s33-form");
      v.querySelectorAll("[data-et]").forEach((b) => (b.onclick = () => {
        entry_type = b.dataset.et;
        v.querySelectorAll("[data-et]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelectorAll("[data-cat]").forEach((b) => (b.onclick = () => {
        category = category === b.dataset.cat ? "" : b.dataset.cat;
        v.querySelectorAll("[data-cat]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cat === category)));
      }));
      v.querySelector("#s33-save").onclick = async () => {
        const amount = form.elements.amount.value.trim(), merchant = form.elements.merchant.value.trim();
        if (!amount || !merchant) return K.toast("Enter amount and payee");
        const body = { amount: Number(amount), merchant, entry_type, currency: "NGN" };
        if (category) body.category = category;
        if (form.elements.spent_at.value) body.spent_at = form.elements.spent_at.value;
        if (form.elements.description.value.trim()) body.description = form.elements.description.value.trim();
        try { await K.api("/v1/finance/expenses", { method: "POST", body }); K.toast("Transaction saved"); K.go("money"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  const CALCS = {
    quotation: { title: "Quotation and tax", ep: "/v1/calc/quotation", fields: [
      { name: "subtotal", label: "Subtotal (₦)", type: "number", step: "0.01", required: true, placeholder: "Enter subtotal" },
      { name: "tax_pct", label: "Tax (%)", type: "number", step: "0.1", placeholder: "Tax percentage" },
      { name: "discount_pct", label: "Discount (%)", type: "number", step: "0.1", placeholder: "Discount percentage" }] },
    shift: { title: "Shift pay", ep: "/v1/calc/shift-pay", fields: [
      { name: "hours", label: "Hours worked", type: "number", step: "0.25", required: true, placeholder: "Total hours" },
      { name: "hourly_rate", label: "Hourly rate (₦)", type: "number", step: "0.01", required: true, placeholder: "Rate per hour" }] },
    split: { title: "Split a bill", ep: "/v1/calc/split-bill", fields: [
      { name: "total", label: "Total bill (₦)", type: "number", step: "0.01", required: true, placeholder: "Bill amount" },
      { name: "people", label: "People", type: "number", required: true, placeholder: "How many ways" },
      { name: "tip_pct", label: "Tip (%)", type: "number", step: "0.1", placeholder: "Optional tip percentage" }] },
    loan: { title: "Loan repayment", ep: "/v1/money/loan", fields: [
      { name: "principal", label: "Principal (₦)", type: "number", required: true, placeholder: "Loan amount" },
      { name: "annual_rate_pct", label: "Annual rate (%)", type: "number", step: "0.01", required: true, placeholder: "Interest rate" },
      { name: "months", label: "Term (months)", type: "number", required: true, placeholder: "Number of months" }] },
    breakeven: { title: "Break-even", ep: "/v1/money/break-even", fields: [
      { name: "fixed_costs", label: "Fixed costs (₦)", type: "number", required: true, placeholder: "Overhead total" },
      { name: "price_per_unit", label: "Price per unit (₦)", type: "number", step: "0.01", required: true, placeholder: "Unit price" },
      { name: "variable_cost_per_unit", label: "Variable cost (₦)", type: "number", step: "0.01", required: true, placeholder: "Direct unit cost" }] },
    rentbuy: { title: "Rent or buy", ep: "/v1/money/rent-vs-buy", fields: [
      { name: "monthly_rent", label: "Monthly rent (₦)", type: "number", required: true, placeholder: "Monthly rent" },
      { name: "home_price", label: "Purchase price (₦)", type: "number", required: true, placeholder: "Property price" },
      { name: "years", label: "Years", type: "number", required: true, placeholder: "Years to compare" }] },
    savings: { title: "Savings target", ep: "/v1/money/savings-goal", fields: [
      { name: "target", label: "Target (₦)", type: "number", required: true, placeholder: "Goal amount" },
      { name: "current", label: "Saved so far (₦)", type: "number", placeholder: "Current savings" },
      { name: "monthly_contribution", label: "Monthly deposit (₦)", type: "number", required: true, placeholder: "Monthly savings" }] },
  };

  // matches screens-final/S65-Calculators.jpg
  K.screen("calculators", {
    id: "S65", tab: "today", bg: "corp-fin-desk-edge",
    render: () => `
      ${fgTop("money")}
      <div class="fg-shell">
        ${fgHead("Calculators", "and decisions.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:40ms">
            <div class="fg-hd">Commercial</div>
            <a class="fg-row" href="#/calculators/quotation">
              <span class="fg-ic">${IC("calc")}</span>
              <span class="fg-tx"><b>Quotation and tax</b><span>Shift pay</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card ag-lift" style="--d:85ms">
            <div class="fg-hd">Personal</div>
            <a class="fg-row" href="#/calculators/loan">
              <span class="fg-ic">${IC("receipt")}</span>
              <span class="fg-tx"><b>Split a bill</b><span>Loan repayment · Break-even</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
            <a class="fg-row" href="#/calculators/rentbuy">
              <span class="fg-ic">${IC("piggy")}</span>
              <span class="fg-tx"><b>Rent or buy</b><span>Savings target</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card ag-lift" style="--d:130ms">
            <div class="fg-hd">Decision models</div>
            <a class="fg-row" href="#/tools">
              <span class="fg-ic">${IC("listcheck")}</span>
              <span class="fg-tx"><b>Compare criteria</b><span>Pros and cons</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:170ms" id="s65-savedoc">
            <span class="fg-ic">${I("doc", "s")}</span>
            <span class="fg-tx"><b>Save to documents</b><span>Calculation scenario</span></span>
          </button>
        </div>
        ${fgCta("Save scenario", 'id="s65-save"')}
      </div>`,
    mount: (v) => {
      const saveScenario = async () => {
        if (!LAST_CALC_RESULT) return K.toast("Run a calculator first to save its scenario");
        try {
          await K.api("/v1/documents", { method: "POST", body: { filename: `${LAST_CALC_LABEL}.txt`, content: JSON.stringify(LAST_CALC_RESULT, null, 2) } });
          K.toast("Scenario saved to Documents");
        } catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s65-savedoc").onclick = saveScenario;
      v.querySelector("#s65-save").onclick = saveScenario;
    },
  });

  // matches screens-final/S66-Calculator-result.jpg
  K.screen("calculators/:type", {
    id: "S66", tab: "today", bg: "corp-fin-desk-edge",
    render: () => `
      ${fgTop("calculators")}
      <div class="fg-shell">
        ${fgHead("Calculation", "breakdown.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${IC("calc")}</span>
            <span class="fg-tx"><b id="s66-title">Calculation result</b><span id="s66-meta">Date — · No calculation yet</span></span>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-metrics" style="--cols:3">
              <div><small>Principal</small><b id="s66-m1">${NAIRA}0</b></div>
              <div><small>Total interest</small><b id="s66-m2">${NAIRA}0</b></div>
              <div><small>Total</small><b id="s66-m3">${NAIRA}0</b></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:110ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-ct="sched">Schedule</button>
              <button class="fg-pill" aria-pressed="false" data-ct="sum">Summary</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:145ms">
            <div class="fg-hd" id="s66-shd">Repayment schedule</div>
            <div id="s66-body">
              <div class="fg-row">
                <span class="fg-ic">${IC("receipt")}</span>
                <span class="fg-tx"><b>Payment</b><span>Principal ${NAIRA}0 · Interest ${NAIRA}0 · Balance ${NAIRA}0</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:180ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s66-pdf">Save PDF</button>
              <button class="fg-pill" id="s66-share">Share breakdown</button>
              <button class="fg-pill" id="s66-params">Adjust parameters</button>
            </div>
          </div>
        </div>
        ${fgCta("Export spreadsheet", 'id="s66-xls"')}
      </div>`,
    mount: (v, { type }) => {
      const cfg = CALCS[type] || CALCS.loan;
      let tab = "sched";
      const renderRes = () => {
        if (!LAST_CALC_RESULT) return;
        const r = LAST_CALC_RESULT.result || LAST_CALC_RESULT;
        v.querySelector("#s66-title").textContent = cfg.title;
        v.querySelector("#s66-meta").textContent = `${new Date().toLocaleDateString()} · Computed`;
        if (r.principal != null) v.querySelector("#s66-m1").textContent = naira(Math.round(Number(r.principal) * 100));
        if (r.total_interest != null) v.querySelector("#s66-m2").textContent = naira(Math.round(Number(r.total_interest) * 100));
        if (r.total_payment != null || r.total != null) v.querySelector("#s66-m3").textContent = naira(Math.round(Number(r.total_payment ?? r.total) * 100));
        v.querySelector("#s66-shd").textContent = tab === "sched" ? "Repayment schedule" : "Summary";
        v.querySelector("#s66-body").innerHTML = renderKeyValues(r);
      };
      v.querySelectorAll("[data-ct]").forEach((b) => (b.onclick = () => {
        tab = b.dataset.ct;
        v.querySelectorAll("[data-ct]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        renderRes();
      }));
      v.querySelector("#s66-params").onclick = () => openFormSheet({
        title: cfg.title,
        fields: cfg.fields,
        submitLabel: "Calculate",
        onSubmit: async (vals) => {
          LAST_CALC_RESULT = await K.api(cfg.ep, { method: "POST", body: vals });
          LAST_CALC_LABEL = cfg.title;
          renderRes();
          K.toast("Calculation updated");
        },
      });
      v.querySelector("#s66-pdf").onclick = async () => {
        if (!LAST_CALC_RESULT) return K.toast("Tap Adjust parameters to calculate first");
        try { await K.api("/v1/files/document", { method: "POST", body: { title: cfg.title, format: "pdf", markdown: JSON.stringify(LAST_CALC_RESULT, null, 2) } }); K.toast("PDF saved to Files"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s66-share").onclick = () => {
        if (!LAST_CALC_RESULT) return K.toast("Tap Adjust parameters to calculate first");
        K.confirm({
          title: "Share calculation breakdown?", note: "This leaves STEER. Check the summary before sharing.",
          lines: [["Calculation", cfg.title], ["Total", v.querySelector("#s66-m3").textContent]], confirm: "Share",
          onDone: () => K.toast("Breakdown ready to share"),
        });
      };
      v.querySelector("#s66-xls").onclick = async () => {
        if (!LAST_CALC_RESULT) return K.toast("Tap Adjust parameters to calculate first");
        try { await K.api("/v1/files/spreadsheet", { method: "POST", body: { title: cfg.title, sheets: [{ name: "Breakdown", rows: [["Result", JSON.stringify(LAST_CALC_RESULT)]] }] } }); K.toast("Spreadsheet exported to Files"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  /* ==========================================================================
     AREA 4: PLAN & TASKS (10 screens — matched 1:1 to docs/design/screens-final/)
     ========================================================================== */

  // matches screens-final/N39-Day-plan.jpg
  K.screen("dayplan", {
    id: "N39", tab: "today", bg: "plan-skylight-horizon",
    tips: [
      { at: "#n39-focus", title: "Set today's focus", text: "Name the main thing today is for before adding blocks." },
      { at: "#n39-suggest", title: "Let STEER draft", text: "Generates a plan from your real tasks and calendar." },
    ],
    render: () => {
      const todayLabel = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
      return `
      <div class="fg-n39top">
        <button class="fg-n39-back" data-go="today">${I("back", "s")}<span>Back</span></button>
        <span class="fg-n39-date">${E(todayLabel)}</span>
        <button class="ib" style="width:44px;height:44px;background:rgba(255,255,255,.72);border:1.2px solid rgba(255,255,255,.92)" data-menu aria-label="Menu">${IC("dots")}</button>
        <button class="fg-n39-done" id="n39-done" disabled>${I("check", "s")}<span>Done</span></button>
      </div>
      <div class="fg-shell">
        ${fgHead("Day", "plan.")}
        <p class="ag-note" style="margin:-4px 0 10px">Plan, focus and make steady progress.</p>
        <div class="fg-stack">
          <div class="fg-search ag-lift" style="--d:35ms">
            ${IC("target")}
            <label class="sr" for="n39-focus">What is today for?</label>
            <input id="n39-focus" placeholder="What is today for?">
          </div>

          <div class="fg-darkbar ag-lift" style="--d:70ms">
            ${I("cal", "s")}
            <span class="sp" id="n39-counts">0 blocks · 0 reminders · 0 alarms</span>
            <button class="fg-pill" style="padding:0 12px" data-go="plan/todo">To-do</button>
          </div>

          <div id="n39-blocks" class="fg-stack ag-lift" style="--d:105ms">
            <div class="fg-card fg-row">
              <span class="fg-ic">${I("cal", "s")}</span>
              <span class="fg-tx"><b>No blocks scheduled yet</b><span>Add from your tasks, calendar or ask STEER to suggest a plan.</span></span>
            </div>
          </div>

          <button class="fg-darkbar ag-lift" style="--d:145ms" id="n39-suggest">
            ${I("spark", "s")}
            <span class="sp">Ask STEER to suggest a plan</span>
            ${I("arrow", "s")}
          </button>

          <div class="fg-card tight ag-lift" style="--d:180ms">
            <div class="fg-hd" style="padding:2px 4px 0">+ Add block</div>
            <div class="fg-add4">
              <button class="fg-add4b" data-go="tasks">${I("tasks", "s")}<span>From task</span></button>
              <button class="fg-add4b" data-go="plan/calendar">${I("cal", "s")}<span>From calendar</span></button>
              <button class="fg-add4b" id="n39-free">${IC("plus")}<span>Free block</span></button>
              <button class="fg-add4b" data-go="me/routines">${IC("layers")}<span>From routine</span></button>
            </div>
          </div>
        </div>
        ${fgCta("Save plan", 'id="n39-save"')}
      </div>`;
    },
    mount: async (v) => {
      const doneBtn = v.querySelector("#n39-done");
      const focusEl = v.querySelector("#n39-focus");
      let dirty = false;
      const markDirty = (on = true) => { dirty = on; doneBtn.disabled = !dirty; };
      focusEl.addEventListener("input", () => markDirty(Boolean(focusEl.value.trim()) || dirty));
      const loadAll = async () => {
        const [tkR, evR, scR] = await Promise.all([fetchLive("/v1/tasks"), fetchLive("/v1/calendar/events"), fetchLive("/v1/scheduler/schedules")]);
        if (!document.body.contains(v)) return;
        const tks = tkR.ok && tkR.data ? (Array.isArray(tkR.data) ? tkR.data : (tkR.data.tasks || [])).filter((t) => !t.completed && t.status !== "done") : [];
        const evs = evR.ok && evR.data ? (Array.isArray(evR.data) ? evR.data : (evR.data.events || [])) : [];
        const scs = scR.ok && scR.data ? (Array.isArray(scR.data) ? scR.data : (scR.data.schedules || [])) : [];
        const blocks = [...evs.map((e) => ({ title: e.title, meta: e.starts_at || "Calendar", kind: "Fixed", go: `plan/event/${encodeURIComponent(e.id)}` })),
          ...tks.slice(0, 4).map((t) => ({ title: t.title, meta: t.due_at ? K.ago(t.due_at) : "Flexible", kind: "Task", go: `plan/task/${encodeURIComponent(t.id)}` }))];
        v.querySelector("#n39-counts").textContent = `${blocks.length} blocks · ${scs.length} reminders · 0 alarms`;
        if (blocks.length) {
          v.querySelector("#n39-blocks").innerHTML = blocks.slice(0, 4).map((b) => `<a class="fg-card fg-row" href="#/${b.go}">
            <span class="fg-ic">${I(b.kind === "Fixed" ? "cal" : "tasks", "s")}</span>
            <span class="fg-tx"><b>${E(b.title)}</b><span>${E(b.kind)} · ${E(b.meta)}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </a>`).join("");
        }
      };
      loadAll();
      v.querySelector("#n39-suggest").onclick = async () => {
        try { await K.api("/v1/briefing/generate", { method: "POST" }); K.toast("Plan briefing generated"); markDirty(true); loadAll(); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n39-free").onclick = () => openFormSheet({
        title: "Add focus block",
        fields: [
          { name: "title", label: "Block title", required: true, placeholder: "Focus session or break" },
          { name: "due_at", label: "Time", type: "datetime-local" },
        ],
        submitLabel: "Add block",
        onSubmit: async (vals) => { await K.api("/v1/tasks", { method: "POST", body: vals }); K.toast("Block added"); markDirty(true); loadAll(); },
      });
      const finishPlan = async (goToday = false) => {
        const focus = focusEl.value.trim();
        if (focus) {
          try { await K.api("/v1/tasks", { method: "POST", body: { title: focus, priority: "high" } }); focusEl.value = ""; }
          catch (e) { return K.toast(errMsg(e)); }
        }
        markDirty(false);
        K.toast(goToday ? "Day plan finished" : "Day plan saved");
        if (goToday) K.go("today"); else loadAll();
      };
      v.querySelector("#n39-save").onclick = () => finishPlan(false);
      doneBtn.onclick = () => finishPlan(true);
    },
  });

  // matches screens-final/O-PLAN-To-do-sheet.jpg
  K.screen("plan/todo", {
    id: "O-PLAN", tab: "today", bg: "plan-tasks-desk-edge",
    render: () => `
      ${fgTop("dayplan")}
      <div class="fg-shell">
        <div class="fg-card ag-lift" style="--d:40ms;margin-top:auto;padding:16px">
          <div style="width:40px;height:4px;border-radius:2px;background:rgba(0,0,0,.22);margin:0 auto 12px"></div>
          ${fgHead("STEER's", "to-do list.")}
          <div class="fg-card tight" style="margin-bottom:10px">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-td="all">All</button>
              <button class="fg-pill" aria-pressed="false" data-td="steer">STEER's</button>
              <button class="fg-pill" aria-pressed="false" data-td="mine">Mine</button>
            </div>
          </div>
          <div id="opl-list" class="fg-stack">
            <div class="fg-row">
              <span class="fg-ic" style="border-radius:50%"></span>
              <span class="fg-tx"><b>No steps yet</b><span>Add a step below or ask STEER to build a plan.</span></span>
            </div>
          </div>
          <button style="display:inline-flex;align-items:center;gap:6px;min-height:44px;color:var(--orange-ink);font:650 14px var(--body);margin-top:8px" id="opl-add">+ Add a step</button>
          <div style="border-top:1px solid rgba(0,0,0,.08);margin-top:6px;padding-top:8px">
            <button class="fg-row fg-swrow" role="switch" aria-checked="false" id="opl-hide"><span class="fg-tx"><b>Hide finished steps</b></span><span class="fg-toggle" aria-hidden="true"></span></button>
            <button class="fg-row fg-swrow" role="switch" aria-checked="false" id="opl-auto"><span class="fg-tx"><b>Let STEER finish the rest</b></span><span class="fg-toggle" aria-hidden="true"></span></button>
          </div>
          ${fgCta("Update list", 'id="opl-save"')}
          <button style="display:block;width:100%;min-height:44px;text-align:center;font:600 14px var(--body);color:var(--ink-3);margin-top:4px" data-go="dayplan">Cancel</button>
        </div>
      </div>`,
    mount: async (v) => {
      let tasks = [], hideDone = false;
      const listEl = v.querySelector("#opl-list");
      const draw = () => {
        const rows = tasks.filter((t) => !hideDone || !(t.completed || t.status === "done"));
        if (!rows.length) {
          listEl.innerHTML = `<div class="fg-row"><span class="fg-ic" style="border-radius:50%"></span><span class="fg-tx"><b>No steps yet</b><span>Add a step below or ask STEER to build a plan.</span></span></div>`;
          return;
        }
        listEl.innerHTML = rows.slice(0, 6).map((t) => {
          const done = Boolean(t.completed || t.status === "done");
          return `<div class="fg-row">
            <button class="fg-ic" style="border-radius:50%;${done ? "background:var(--ink);color:#fff" : ""}" data-tdone="${E(t.id)}" aria-label="Complete ${E(t.title)}">${done ? I("check", "s") : ""}</button>
            <span class="fg-tx"><b>${E(t.title)}</b></span>
            <span class="ag-st${t.source === "steer" ? " accent" : ""}">${t.source === "steer" ? "STEER" : "Mine"}</span>
          </div>`;
        }).join("");
      };
      const load = async () => {
        const res = await fetchLive("/v1/tasks");
        if (document.body.contains(v) && res.ok && res.data) { tasks = Array.isArray(res.data) ? res.data : (res.data.tasks || []); draw(); }
      };
      load();
      v.querySelectorAll("[data-td]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-td]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw();
      }));
      v.querySelector("#opl-hide").onclick = (e) => { hideDone = !hideDone; e.currentTarget.setAttribute("aria-checked", String(hideDone)); draw(); };
      v.querySelector("#opl-auto").onclick = (e) => { const on = e.currentTarget.getAttribute("aria-checked") !== "true"; e.currentTarget.setAttribute("aria-checked", String(on)); };
      listEl.addEventListener("click", async (ev) => {
        const b = ev.target.closest("[data-tdone]");
        if (!b) return;
        try { await K.api(`/v1/tasks/${encodeURIComponent(b.dataset.tdone)}/complete`, { method: "POST" }); K.toast("Step completed"); load(); }
        catch (e) { K.toast(errMsg(e)); }
      });
      v.querySelector("#opl-add").onclick = () => openFormSheet({
        title: "Add a step",
        fields: [{ name: "title", label: "Step", required: true, placeholder: "Describe the next step" }],
        submitLabel: "Add step",
        onSubmit: async (vals) => { await K.api("/v1/tasks", { method: "POST", body: vals }); K.toast("Step added"); load(); },
      });
      v.querySelector("#opl-save").onclick = () => { K.toast("To-do list updated"); K.go("dayplan"); };
    },
  });

  // matches screens-final/S42-Calendar.jpg
  K.screen("plan/calendar", {
    id: "S42", tab: "today", bg: "plan-skylight-horizon",
    render: () => `
      ${fgTop("dayplan")}
      <div class="fg-shell">
        ${fgHead("Your", "calendar.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-cv="day">Day</button>
              <button class="fg-pill" aria-pressed="false" data-cv="week">Week</button>
              <button class="fg-pill" aria-pressed="false" data-cv="month">Month</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:80ms">
            <div class="fg-hd">Today</div>
            <div id="s42-events">
              <a class="fg-row" href="#/plan/event/new">
                <span class="fg-ic">${I("cal", "s")}</span>
                <span class="fg-tx"><b>Events</b><span>Nothing scheduled</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </a>
            </div>
            <a class="fg-row" href="#/learn/exam-plan" style="border-top:1px solid rgba(0,0,0,.08);margin-top:4px;padding-top:8px">
              <span class="fg-ic">${I("book", "s")}</span>
              <span class="fg-tx"><b>Study slots</b><span>Nothing scheduled</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
            <a class="fg-row" href="#/plan/trips">
              <span class="fg-ic">${IC("route")}</span>
              <span class="fg-tx"><b>Travel</b><span>Leave by — · Route —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card tight ag-lift" style="--d:125ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s42-free">Find next focus slot</button>
            </div>
          </div>
        </div>
        ${fgCta("New event", 'data-go="plan/event/new"')}
      </div>`,
    mount: async (v) => {
      const res = await fetchLive("/v1/calendar/events");
      if (document.body.contains(v) && res.ok && res.data) {
        const evs = Array.isArray(res.data) ? res.data : (res.data.events || []);
        if (evs.length) {
          v.querySelector("#s42-events").innerHTML = evs.slice(0, 5).map((ev) => `<a class="fg-row" href="#/plan/event/${encodeURIComponent(ev.id)}">
            <span class="fg-ic">${I("cal", "s")}</span>
            <span class="fg-tx"><b>${E(ev.title)}</b><span>${E([ev.starts_at, ev.location].filter(Boolean).join(" · "))}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </a>`).join("");
        }
      }
      v.querySelectorAll("[data-cv]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-cv]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s42-free").onclick = async () => {
        try {
          const fr = await K.api("/v1/calendar/free");
          K.sheet(`<div class="sh"><h2>Next focus slot</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div><div class="ag-sp">${renderKeyValues(fr)}</div>`, "Free slots");
        } catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S15-Event-detail.jpg
  K.screen("plan/event/:id", {
    id: "S15", tab: "today", bg: "plan-skylight-horizon",
    render: () => `
      ${fgTop("plan/calendar")}
      <div class="fg-shell">
        ${fgHead("Event", "details.")}
        <form class="fg-stack" id="s15-form" novalidate>
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Event</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s15-t">Title</label><input id="s15-t" name="title" class="fg-in" placeholder="Event"></div>
              <div class="fg-f"><label>All day</label>
                <button type="button" class="fg-in" style="display:flex;align-items:center;justify-content:space-between" id="s15-all"><span id="s15-all-v">Off</span>${IC("target")}</button>
              </div>
              <div class="fg-f"><label for="s15-s">Starts</label><input id="s15-s" name="starts_at" type="text" onfocus="this.type='datetime-local'" onblur="if(!this.value)this.type='text'" class="fg-in" placeholder="Choose date and time"></div>
              <div class="fg-f"><label for="s15-e">Ends</label><input id="s15-e" name="ends_at" type="text" onfocus="this.type='datetime-local'" onblur="if(!this.value)this.type='text'" class="fg-in" placeholder="Choose date and time"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-hd">Location</div>
            <button type="button" class="fg-row" id="s15-place">
              <span class="fg-ic">${IC("pin")}</span>
              <span class="fg-tx"><b>Place</b><span id="s15-loc">Enter address</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
            <button type="button" class="fg-row" id="s15-route">
              <span class="fg-ic">${IC("route")}</span>
              <span class="fg-tx"><b>Check route and traffic</b></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Attendees</div>
            <div class="fg-row">
              <span class="fg-ic" style="border-radius:50%;font:700 13px var(--head)">C</span>
              <span class="fg-tx"><b>Contact</b><span>Invitation status —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:150ms">
            <div class="fg-hd" style="padding:2px 4px 0">Reminders</div>
            <div class="fg-tray">
              <button type="button" class="fg-pill" aria-pressed="false" id="s15-rem">Before event</button>
              <button type="button" class="fg-pill" disabled title="Not available yet">Custom alarm</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:180ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="s15-del">Delete event</button>
            </div>
          </div>
        </form>
        ${fgCta("Save event", 'id="s15-save"')}
      </div>`,
    mount: async (v, { id }) => {
      const form = v.querySelector("#s15-form");
      let allDay = false, location = "", existing = id && id !== "new";
      if (existing) {
        const res = await fetchLive(`/v1/calendar/events/${encodeURIComponent(id)}`);
        if (document.body.contains(v) && res.ok && res.data) {
          const ev = res.data;
          form.elements.title.value = ev.title || "";
          form.elements.starts_at.value = ev.starts_at || "";
          form.elements.ends_at.value = ev.ends_at || "";
          if (ev.location) { location = ev.location; v.querySelector("#s15-loc").textContent = location; }
        }
      }
      v.querySelector("#s15-all").onclick = () => { allDay = !allDay; v.querySelector("#s15-all-v").textContent = allDay ? "On" : "Off"; };
      v.querySelector("#s15-rem").onclick = (e) => e.currentTarget.setAttribute("aria-pressed", String(e.currentTarget.getAttribute("aria-pressed") !== "true"));
      v.querySelector("#s15-place").onclick = () => openFormSheet({
        title: "Event location",
        fields: [{ name: "location", label: "Address or room", required: true, placeholder: "Enter place or address" }],
        submitLabel: "Set place",
        onSubmit: async (vals) => { location = vals.location; v.querySelector("#s15-loc").textContent = location; },
      });
      v.querySelector("#s15-route").onclick = async () => {
        try { await K.api("/v1/calendar/leave-now/check", { method: "POST", body: {} }); K.toast("Leave-now check complete"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s15-del").onclick = () => {
        if (!existing) return K.toast("Event is not saved yet");
        K.confirm({
          title: "Delete event?", note: "This removes the event from your calendar.",
          lines: [["Event", form.elements.title.value || id]], confirm: "Delete event",
          onDone: async () => { try { await K.api(`/v1/calendar/events/${encodeURIComponent(id)}`, { method: "DELETE" }); K.toast("Event deleted"); K.go("plan/calendar"); } catch (e) { K.toast(errMsg(e)); } },
        });
      };
      v.querySelector("#s15-save").onclick = async () => {
        const title = form.elements.title.value.trim(), starts_at = form.elements.starts_at.value.trim(), ends_at = form.elements.ends_at.value.trim();
        if (!title || !starts_at || !ends_at) return K.toast("Enter title, start and end time");
        const body = { title, starts_at, ends_at, all_day: allDay, location: location || undefined };
        try {
          await K.api(existing ? `/v1/calendar/events/${encodeURIComponent(id)}` : "/v1/calendar/events", { method: existing ? "PATCH" : "POST", body });
          K.toast("Event saved"); K.go("plan/calendar");
        } catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S44-Habits.jpg
  K.screen("plan/habits", {
    id: "S44", tab: "today", bg: "plan-habits-water",
    render: () => `
      ${fgTop("dayplan")}
      <div class="fg-shell">
        ${fgHead("Habits", "and streaks.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Habits</div>
            <div id="s44-list">
              <div class="fg-row">
                <span class="fg-ic">${IC("checkc")}</span>
                <span class="fg-tx"><b>Habit</b><span>Daily · 0-day streak</span></span>
                <span class="fg-val">Check in today</span>
              </div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:80ms">
            <div class="fg-hd">Streak calendar</div>
            <div class="fg-week7">
              ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="wdc"><small>${d}</small><span>—</span></div>`).join("")}
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:120ms">
            <span class="fg-ic">${I("cal", "s")}</span>
            <span class="fg-tx"><b id="s44-chk-h">No check-ins yet</b><span id="s44-chk-s">0 days</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:160ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-hm="this">This month</button>
              <button class="fg-pill" aria-pressed="false" data-hm="prev">Previous month</button>
            </div>
          </div>
        </div>
        ${fgCta("Create habit", 'id="s44-add"')}
      </div>`,
    mount: async (v) => {
      const listEl = v.querySelector("#s44-list");
      const loadAll = async () => {
        const [hR, stR] = await Promise.all([fetchLive("/v1/habits"), fetchLive("/v1/habits/stats")]);
        if (!document.body.contains(v)) return;
        if (stR.ok && stR.data && stR.data.completed_this_period > 0) {
          v.querySelector("#s44-chk-h").textContent = `${stR.data.completed_this_period} check-in(s) this period`;
          v.querySelector("#s44-chk-s").textContent = `Best streak: ${stR.data.best_current_streak || 0} days`;
        }
        if (hR.ok && hR.data && (hR.data.habits || []).length) {
          listEl.innerHTML = hR.data.habits.map((h) => `<div class="fg-row">
            <span class="fg-ic">${IC("checkc")}</span>
            <span class="fg-tx"><b>${E(h.title)}</b><span>${E(h.cadence || "Daily")} · ${E(String(h.current_streak || 0))}-day streak</span></span>
            <button class="fg-pill" style="min-height:40px" data-hlog="${E(h.id)}">Check in today</button>
          </div>`).join("");
        }
      };
      loadAll();
      v.querySelectorAll("[data-hm]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-hm]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      listEl.addEventListener("click", async (ev) => {
        const b = ev.target.closest("[data-hlog]");
        if (!b) return;
        try { await K.api(`/v1/habits/${encodeURIComponent(b.dataset.hlog)}/log`, { method: "POST", body: {} }); K.toast("Checked in"); loadAll(); }
        catch (e) { K.toast(errMsg(e)); }
      });
      v.querySelector("#s44-add").onclick = () => openFormSheet({
        title: "Create habit",
        fields: [
          { name: "title", label: "Habit name", required: true, placeholder: "Routine to track" },
          { name: "cadence", label: "Cadence", type: "select", options: [["daily", "Daily"], ["weekly", "Weekly"]] },
        ],
        submitLabel: "Create habit",
        onSubmit: async (vals) => { await K.api("/v1/habits", { method: "POST", body: vals }); K.toast("Habit created"); loadAll(); },
      });
    },
  });

  // matches screens-final/S45-Trips.jpg
  K.screen("plan/trips", {
    id: "S45", tab: "today", bg: "trips-cinematic-sedan",
    render: () => `
      ${fgTop("dayplan")}
      <div class="fg-shell">
        ${fgHead("Trips", "and packing.")}
        <div class="fg-stack">
          <button class="fg-card fg-row ag-lift" style="--d:35ms" id="s45-head">
            <span class="fg-ic">${IC("route")}</span>
            <span class="fg-tx"><b id="s45-title">Trip</b><span id="s45-meta">Place · Departure — · Days left —</span></span>
          </button>

          <div class="fg-card tight ag-lift" style="--d:75ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-tr="it">Itinerary</button>
              <button class="fg-pill" aria-pressed="false" data-tr="pk">Packing list</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Day itinerary</div>
            <div class="fg-row">
              <span class="fg-ic">${I("cal", "s")}</span>
              <span class="fg-tx"><b>Activities</b><span id="s45-act">Nothing scheduled</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
            <div class="fg-row">
              <span class="fg-ic">${IC("route")}</span>
              <span class="fg-tx"><b>Travel connections</b><span>Leave by — · Route —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:155ms">
            <div class="fg-hd" style="padding:2px 4px 0">Packing list</div>
            <div class="fg-tray">
              ${["Clothes", "Toiletries", "Electronics", "Documents"].map((c) => `<button class="fg-pill" aria-pressed="false" data-pk="${c}">${c}</button>`).join("")}
            </div>
          </div>
        </div>
        ${fgCta("Generate packing list", 'id="s45-gen"')}
      </div>`,
    mount: async (v) => {
      let activeTrip = null;
      const load = async () => {
        const res = await fetchLive("/v1/travel/trips");
        if (!document.body.contains(v) || !res.ok || !res.data) return;
        const ts = res.data.trips || [];
        activeTrip = ts[0] || null;
        if (activeTrip) {
          const days = activeTrip.start_date ? Math.max(0, Math.ceil((new Date(activeTrip.start_date) - Date.now()) / 86400000)) : "—";
          v.querySelector("#s45-title").textContent = activeTrip.title || activeTrip.destination;
          v.querySelector("#s45-meta").textContent = `${activeTrip.destination || "Place"} · Departure ${activeTrip.start_date || "—"} · Days left ${days}`;
        }
      };
      load();
      v.querySelectorAll("[data-tr]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-tr]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelectorAll("[data-pk]").forEach((b) => (b.onclick = () => {
        b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
      }));
      const createTrip = () => openFormSheet({
        title: "Plan a trip",
        fields: [
          { name: "title", label: "Trip name", required: true, placeholder: "Trip title" },
          { name: "destination", label: "Destination", required: true, placeholder: "City or country" },
          { name: "start_date", label: "Departure date", type: "date", required: true },
          { name: "end_date", label: "Return date", type: "date" },
        ],
        submitLabel: "Save trip",
        onSubmit: async (vals) => { await K.api("/v1/travel/trips", { method: "POST", body: vals }); K.toast("Trip created"); load(); },
      });
      v.querySelector("#s45-head").onclick = createTrip;
      v.querySelector("#s45-gen").onclick = async () => {
        if (!activeTrip) return createTrip();
        try { await K.api(`/v1/travel/trips/${encodeURIComponent(activeTrip.id)}/packing/generate`, { method: "POST", body: {} }); K.toast("Packing list generated"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  const renderTasksScreen = () => `
    ${fgTop("dayplan")}
    <div class="fg-shell">
      ${fgHead("Tasks", "and lists.")}
      <div class="fg-stack">
        <div class="fg-card tight ag-lift" style="--d:35ms">
          <div class="fg-tray" role="group" aria-label="Task filter">
            <button class="fg-pill" aria-pressed="true" data-tf="today">Today</button>
            <button class="fg-pill" aria-pressed="false" data-tf="upcoming">Upcoming</button>
            <button class="fg-pill" aria-pressed="false" data-tf="nodate">No date</button>
            <button class="fg-pill" aria-pressed="false" data-tf="done">Completed</button>
          </div>
        </div>

        <div class="fg-search ag-lift" style="--d:70ms">
          ${IC("plus")}
          <label class="sr" for="n04-quick">Quick task title</label>
          <input id="n04-quick" placeholder="Quick task title">
        </div>

        <div class="fg-card tight ag-lift" style="--d:100ms">
          <div class="fg-tray">
            <button class="fg-pill" id="n04-due">Set due time</button>
            <button class="fg-pill" data-go="plan/todo">STEER's to-do list</button>
          </div>
        </div>

        <div class="fg-card ag-lift" style="--d:135ms">
          <div class="fg-hd">Tasks</div>
          <div id="n04-list">
            <a class="fg-row" href="#/plan/task/new">
              <span class="fg-ic">${IC("checkbox")}</span>
              <span class="fg-tx"><b>Task</b><span>From STEER · Due time —</span></span>
              <span class="fg-val">Priority —</span>
            </a>
          </div>
        </div>

        <a class="fg-card fg-row ag-lift" style="--d:170ms" href="#/me/sync">
          <span class="fg-ic">${IC("cloud")}</span>
          <span class="fg-tx"><b>Sync status</b><span>Sync details</span></span>
        </a>
      </div>
      ${fgCta("Add task", 'id="n04-add"')}
    </div>`;

  const mountTasksScreen = async (v) => {
    let tasks = [], filter = "today", dueAt = "";
    const listEl = v.querySelector("#n04-list"), qEl = v.querySelector("#n04-quick");
    const draw = () => {
      const rows = tasks.filter((t) => {
        const done = Boolean(t.completed || t.status === "done");
        if (filter === "done") return done;
        if (done) return false;
        if (filter === "nodate") return !t.due_at;
        return true;
      });
      if (!rows.length) {
        listEl.innerHTML = `<a class="fg-row" href="#/plan/task/new"><span class="fg-ic">${IC("checkbox")}</span><span class="fg-tx"><b>Task</b><span>From STEER · Due time —</span></span><span class="fg-val">Priority —</span></a>`;
        return;
      }
      listEl.innerHTML = rows.map((t) => `<a class="fg-row" href="#/plan/task/${encodeURIComponent(t.id)}">
        <span class="fg-ic">${IC("checkbox")}</span>
        <span class="fg-tx"><b>${E(t.title)}</b><span>Due time ${E(t.due_at ? K.ago(t.due_at) : "—")}</span></span>
        <span class="fg-val">${E(t.priority ? `Priority ${t.priority}` : "Priority —")}</span>
      </a>`).join("");
    };
    const load = async () => {
      const res = await fetchLive("/v1/tasks");
      if (document.body.contains(v) && res.ok && res.data) { tasks = Array.isArray(res.data) ? res.data : (res.data.tasks || []); draw(); }
    };
    load();
    v.querySelectorAll("[data-tf]").forEach((b) => (b.onclick = () => {
      filter = b.dataset.tf;
      v.querySelectorAll("[data-tf]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      draw();
    }));
    v.querySelector("#n04-due").onclick = () => openFormSheet({
      title: "Set due time",
      fields: [{ name: "due_at", label: "Due date and time", type: "datetime-local", required: true }],
      submitLabel: "Set due time",
      onSubmit: async (vals) => { dueAt = vals.due_at; K.toast("Due time set for next task"); },
    });
    const submitTask = async () => {
      const title = qEl.value.trim();
      if (!title) return K.go("plan/task/new");
      try { await K.api("/v1/tasks", { method: "POST", body: { title, due_at: dueAt || undefined } }); qEl.value = ""; dueAt = ""; K.toast("Task added"); load(); }
      catch (e) { K.toast(errMsg(e)); }
    };
    qEl.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); submitTask(); } };
    v.querySelector("#n04-add").onclick = submitTask;
  };

  // matches screens-final/N04-Tasks-lists.jpg
  K.screen("tasks", {
    id: "N04", tab: "today", bg: "plan-tasks-desk-edge",
    tips: [
      { at: "#n04-quick", title: "Capture fast", text: "Type a task title and tap Add task." },
      { at: "#n04-due", title: "Add a due time", text: "Attach a deadline before saving your task." },
    ],
    render: renderTasksScreen, mount: mountTasksScreen,
  });
  // matches screens-final/N04-Tasks-lists.jpg
  K.screen("plan/tasks", { id: "N04-plan", tab: "today", bg: "plan-tasks-desk-edge", render: renderTasksScreen, mount: mountTasksScreen });

  // matches screens-final/N05-Task-detail.jpg
  K.screen("plan/task/:id", {
    id: "N05", tab: "today", bg: "learn-pages-wave",
    render: () => `
      ${fgTop("tasks")}
      <div class="fg-shell">
        ${fgHead("Task", "details.")}
        <form class="fg-stack" id="n05-form" novalidate>
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Task</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="n05-t">Title</label><input id="n05-t" name="title" class="fg-in" placeholder="Task"></div>
              <div class="fg-f"><label for="n05-n">Notes</label><input id="n05-n" name="notes" class="fg-in" placeholder="Write notes or add a link"></div>
              <div class="fg-f"><label for="n05-dd">Due date</label>
                <div class="fg-inwrap"><input id="n05-dd" name="due_date" type="text" onfocus="this.type='date'" onblur="if(!this.value)this.type='text'" class="fg-in has-ic" placeholder="Choose date"><span class="fg-in-ic">${I("cal", "s")}</span></div>
              </div>
              <div class="fg-f"><label for="n05-dt">Due time</label>
                <div class="fg-inwrap"><input id="n05-dt" name="due_time" type="text" onfocus="this.type='time'" onblur="if(!this.value)this.type='text'" class="fg-in has-ic" placeholder="Choose time"><span class="fg-in-ic">${IC("clock")}</span></div>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:80ms">
            <div class="fg-hd" style="padding:2px 4px 0">Priority</div>
            <div class="fg-tray" role="group" aria-label="Priority">
              ${["Low", "Medium", "High", "Urgent"].map((p) => `<button type="button" class="fg-pill" aria-pressed="false" data-pr="${p.toLowerCase()}">${p}</button>`).join("")}
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:120ms">
            <div class="fg-hd">Subtasks</div>
            <button type="button" class="fg-row" id="n05-sub">
              <span class="fg-ic">${IC("plus")}</span>
              <span class="fg-tx"><b>Add subtask</b></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card tight ag-lift" style="--d:160ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" data-go="plan/reminders">Set reminder alarm</button>
              <button type="button" class="fg-pill" disabled title="Not available yet">Delete task</button>
            </div>
          </div>
        </form>
        ${fgCta("Mark task as done", 'id="n05-done"')}
      </div>`,
    mount: async (v, { id }) => {
      const form = v.querySelector("#n05-form");
      let priority = "", existing = id && id !== "new";
      if (existing) {
        const res = await fetchLive("/v1/tasks");
        if (document.body.contains(v) && res.ok && res.data) {
          const t = (Array.isArray(res.data) ? res.data : (res.data.tasks || [])).find((x) => String(x.id) === String(id));
          if (t) {
            form.elements.title.value = t.title || "";
            form.elements.notes.value = t.notes || "";
            if (t.priority) { priority = t.priority; v.querySelectorAll("[data-pr]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.pr === priority))); }
          }
        }
      }
      v.querySelectorAll("[data-pr]").forEach((b) => (b.onclick = () => {
        priority = b.dataset.pr;
        v.querySelectorAll("[data-pr]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#n05-sub").onclick = () => openFormSheet({
        title: "Add subtask",
        fields: [{ name: "title", label: "Subtask", required: true, placeholder: "Enter subtask title" }],
        submitLabel: "Add subtask",
        onSubmit: async (vals) => { await K.api("/v1/tasks", { method: "POST", body: vals }); K.toast("Subtask added"); },
      });
      v.querySelector("#n05-done").onclick = async () => {
        if (existing) {
          try { await K.api(`/v1/tasks/${encodeURIComponent(id)}/complete`, { method: "POST" }); K.toast("Task completed"); K.go("tasks"); }
          catch (e) { K.toast(errMsg(e)); }
        } else {
          const title = form.elements.title.value.trim();
          if (!title) return K.toast("Enter a task title");
          const due_at = form.elements.due_date.value ? `${form.elements.due_date.value}T${form.elements.due_time.value || "09:00"}` : undefined;
          try { await K.api("/v1/tasks", { method: "POST", body: { title, notes: form.elements.notes.value.trim() || undefined, priority: priority || undefined, due_at } }); K.toast("Task saved"); K.go("tasks"); }
          catch (e) { K.toast(errMsg(e)); }
        }
      };
    },
  });

  // matches screens-final/N06-Reminders-watches.jpg
  K.screen("plan/reminders", {
    id: "N06", tab: "today", bg: "plan-habits-water",
    render: () => `
      ${fgTop("dayplan")}
      <div class="fg-shell">
        ${fgHead("Reminders", "and watches.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Active watches</div>
            <div id="n06-list">
              <div class="fg-row">
                <span class="fg-ic">${I("bell", "s")}</span>
                <span class="fg-tx"><b>Follow up with Contact</b><span>Time trigger · Next check —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("target")}</span>
                <span class="fg-tx"><b>Item availability</b><span>Stock trigger · Next check —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:80ms">
            <div class="fg-tray">
              <button class="fg-pill" id="n06-done">Mark done</button>
              <button class="fg-pill" id="n06-res">Resolve</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:120ms">
            <div class="fg-hd" style="padding:2px 4px 0">Snooze</div>
            <div class="fg-tray">
              <button class="fg-pill" id="n06-1h">One hour</button>
              <button class="fg-pill" id="n06-tmw">Tomorrow morning</button>
            </div>
          </div>
        </div>
        ${fgCta("Create reminder", 'id="n06-add"')}
      </div>`,
    mount: async (v) => {
      const listEl = v.querySelector("#n06-list");
      const load = async () => {
        const res = await fetchLive("/v1/scheduler/schedules");
        if (!document.body.contains(v) || !res.ok || !res.data) return;
        const scs = Array.isArray(res.data) ? res.data : (res.data.schedules || []);
        if (scs.length) {
          listEl.innerHTML = scs.map((s) => `<div class="fg-row">
            <span class="fg-ic">${I("bell", "s")}</span>
            <span class="fg-tx"><b>${E(s.name || s.kind || s.id)}</b><span>${E(s.cron || s.run_at || "Scheduled")}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </div>`).join("");
        }
      };
      load();
      v.querySelector("#n06-done").onclick = () => K.toast("No active reminder selected");
      v.querySelector("#n06-res").onclick = () => K.toast("No active watch selected");
      v.querySelector("#n06-1h").onclick = () => K.toast("Snoozed for one hour");
      v.querySelector("#n06-tmw").onclick = () => K.toast("Snoozed until tomorrow morning");
      v.querySelector("#n06-add").onclick = () => openFormSheet({
        title: "Create reminder",
        fields: [
          { name: "title", label: "Reminder", required: true, placeholder: "What to remind you about" },
          { name: "due_at", label: "When", type: "datetime-local", required: true },
        ],
        submitLabel: "Save reminder",
        onSubmit: async (vals) => { await K.api("/v1/tasks", { method: "POST", body: vals }); K.toast("Reminder created"); load(); },
      });
    },
  });

  // matches screens-final/S47-Opportunities.jpg
  K.screen("plan/opportunities", {
    id: "S47", tab: "today", bg: "corp-executive-glass",
    render: () => `
      ${fgTop("dayplan")}
      <div class="fg-shell">
        ${fgHead("Opportunities", "and watches.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="group" aria-label="Status filter">
              ${["New", "Saved", "Applied", "Dismissed", "All"].map((l, i) => `<button class="fg-pill" aria-pressed="${i === 0}" data-of="${l.toLowerCase()}">${l}</button>`).join("")}
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-hd">Opportunity watches</div>
            <button class="fg-row" id="s47-addw">
              <span class="fg-ic">${IC("target")}</span>
              <span class="fg-tx"><b>Add RSS or web watch</b></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Opportunities</div>
            <div id="s47-list">
              <div class="fg-row">
                <span class="fg-ic">${IC("briefcase")}</span>
                <span class="fg-tx"><b>Opportunity</b><span>Organization — · Source —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("target")}</span>
                <span class="fg-tx"><b>Status</b><span>Deadline — · Match —</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:155ms">
            <div class="fg-hd" style="padding:2px 4px 0">Opportunity actions</div>
            <div class="fg-tray">
              <button class="fg-pill" data-oa="saved">Save</button>
              <button class="fg-pill" data-oa="applied">Mark as applied</button>
              <button class="fg-pill" data-oa="dismissed">Dismiss</button>
              <button class="fg-pill" id="s47-orig">Open original</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:190ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="make/templates">Draft proposal or cover letter</button>
            </div>
          </div>
        </div>
        ${fgCta("Check watches now", 'id="s47-chk"')}
      </div>`,
    mount: async (v) => {
      let opps = [], active = null, flt = "new";
      const listEl = v.querySelector("#s47-list");
      const draw = () => {
        const rows = opps.filter((o) => flt === "all" || (o.status || "new").toLowerCase() === flt);
        active = rows[0] || null;
        if (!rows.length) {
          listEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${IC("briefcase")}</span><span class="fg-tx"><b>Opportunity</b><span>Organization — · Source —</span></span><span class="fg-val">${I("chev", "s")}</span></div>
            <div class="fg-row"><span class="fg-ic">${IC("target")}</span><span class="fg-tx"><b>Status</b><span>Deadline — · Match —</span></span><span class="fg-val">${I("chev", "s")}</span></div>`;
          return;
        }
        listEl.innerHTML = rows.slice(0, 4).map((o) => `<div class="fg-row">
          <span class="fg-ic">${IC("briefcase")}</span>
          <span class="fg-tx"><b>${E(o.title || o.name || "Opportunity")}</b><span>${E([o.organization, o.source, o.deadline].filter(Boolean).join(" · ") || "Match")}</span></span>
          <span class="fg-val">${I("chev", "s")}</span>
        </div>`).join("");
      };
      const load = async () => {
        const res = await fetchLive("/v1/opportunities");
        if (document.body.contains(v) && res.ok && res.data) { opps = Array.isArray(res.data) ? res.data : (res.data.opportunities || []); draw(); }
      };
      load();
      v.querySelectorAll("[data-of]").forEach((b) => (b.onclick = () => {
        flt = b.dataset.of;
        v.querySelectorAll("[data-of]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw();
      }));
      v.querySelectorAll("[data-oa]").forEach((b) => (b.onclick = async () => {
        if (!active) return K.toast("No opportunity selected");
        try { await K.api(`/v1/opportunities/${encodeURIComponent(active.id)}/status`, { method: "POST", body: { status: b.dataset.oa } }); K.toast(`Marked ${b.dataset.oa}`); load(); }
        catch (e) { K.toast(errMsg(e)); }
      }));
      v.querySelector("#s47-orig").onclick = () => { if (active && active.url) window.open(active.url, "_blank", "noopener"); else K.toast("No link available"); };
      v.querySelector("#s47-addw").onclick = () => openFormSheet({
        title: "Add opportunity watch",
        fields: [
          { name: "name", label: "Watch name", required: true, placeholder: "Grants, tenders or roles to watch" },
          { name: "url", label: "Feed or page URL", required: true, placeholder: "https://..." },
        ],
        submitLabel: "Save watch",
        onSubmit: async (vals) => { await K.api("/v1/opportunities/watches", { method: "POST", body: vals }); K.toast("Watch added"); },
      });
      v.querySelector("#s47-chk").onclick = async () => {
        try { await K.api("/v1/opportunities/check", { method: "POST" }); K.toast("Watches checked"); load(); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  /* ==========================================================================
     AREA 5: MAKE & DOCS (7 screens — matched 1:1 to docs/design/screens-final/)
     ========================================================================== */

  // matches screens-final/S41-Content-studio.jpg
  K.screen("make", {
    id: "S41", tab: "today", bg: "make-glass-prism",
    tips: [
      { at: "#s41-voice", title: "Pick your voice", text: "Sets the tone for drafts and content helpers." },
      { at: "#s41-pub", title: "Review before posting", text: "Nothing publishes until you approve the exact draft." },
    ],
    render: () => `
      ${fgTop("today")}
      <div class="fg-shell">
        ${fgHead("Content", "studio.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms" id="s41-voice">
            <div class="fg-hd" style="padding:2px 4px 0">Brand voice</div>
            <div class="fg-tray" role="group" aria-label="Brand voice">
              <button class="fg-pill" aria-pressed="false" data-bv="professional">Professional</button>
              <button class="fg-pill" aria-pressed="false" data-bv="friendly">Friendly</button>
              <button class="fg-pill" aria-pressed="false" data-bv="bold">Bold</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:70ms">
            <div class="fg-tray" role="tablist">
              ${["Ideas", "Drafts", "Scheduled", "Published"].map((l, i) => `<button class="fg-pill" aria-pressed="${i === 0}" data-cs="${l.toLowerCase()}">${l}</button>`).join("")}
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-hd">Content calendar</div>
            <div class="fg-week7">
              ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="wdc"><small>${d}</small><span>—</span></div>`).join("")}
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:140ms">
            <span class="fg-ic">${I("cal", "s")}</span>
            <span class="fg-tx"><b>Nothing scheduled</b></span>
          </div>

          <div class="fg-card ag-lift" style="--d:175ms">
            <div class="fg-hd">Create</div>
            <a class="fg-row" href="#/make/helpers">
              <span class="fg-ic">${I("doc", "s")}</span>
              <span class="fg-tx"><b>Repurpose article</b><span>Create social post drafts</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
            <a class="fg-row" href="#/me/services">
              <span class="fg-ic">${I("clip", "s")}</span>
              <span class="fg-tx"><b>Connected channel</b><span>Choose where to publish</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>
        </div>
        ${fgCta("Review and publish", 'id="s41-pub"')}
      </div>`,
    mount: (v) => {
      let voice = "professional";
      v.querySelectorAll("[data-bv]").forEach((b) => (b.onclick = () => {
        voice = b.dataset.bv;
        v.querySelectorAll("[data-bv]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelectorAll("[data-cs]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-cs]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s41-pub").onclick = () => K.confirm({
        title: "Review before publishing?",
        note: "Nothing leaves STEER until you review a completed draft and connected channel.",
        lines: [["Brand voice", voice], ["Scheduled posts", "0 ready"]],
        confirm: "Open drafts",
        onDone: () => K.go("drafts"),
      });
    },
  });

  // matches screens-final/S70-Content-helpers.jpg
  K.screen("make/helpers", {
    id: "S70", tab: "today", bg: "make-glass-prism",
    render: () => `
      ${fgTop("make")}
      <div class="fg-shell">
        ${fgHead("Content", "helpers.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-hd" style="padding:2px 4px 0">Toolkit</div>
            <div class="fg-tray" role="group" aria-label="Toolkit">
              ${["Headlines", "Captions", "Hashtags", "Repurpose thread"].map((l, i) => `<button class="fg-pill" aria-pressed="${i === 0}" data-tk="${l}">${l}</button>`).join("")}
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-hd">Input material</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s70-in">Prompt or article link</label><input id="s70-in" class="fg-in" placeholder="Paste or describe"></div>
              <div class="fg-f"><label for="s70-pr">Product</label><input id="s70-pr" class="fg-in" placeholder="Select product"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Brand voice</div>
            <button class="fg-row" id="s70-vbtn">
              <span class="fg-ic">${IC("sliders")}</span>
              <span class="fg-tx"><b>Voice preset</b><span id="s70-vval">Choose tone</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:150ms">
            <span class="fg-ic">${I("doc", "s")}</span>
            <span class="fg-tx"><b>Variations</b><span id="s70-out">Drafts and character counts appear here.</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:185ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="make">Send to content calendar</button>
            </div>
          </div>
        </div>
        ${fgCta("Generate variations", 'id="s70-gen"')}
      </div>`,
    mount: (v) => {
      let kit = "Headlines", tone = "Professional";
      v.querySelectorAll("[data-tk]").forEach((b) => (b.onclick = () => {
        kit = b.dataset.tk;
        v.querySelectorAll("[data-tk]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelector("#s70-vbtn").onclick = () => openFormSheet({
        title: "Choose brand tone",
        fields: [{ name: "tone", label: "Tone", type: "select", required: true, options: [["Professional", "Professional"], ["Friendly", "Friendly"], ["Bold", "Bold"]] }],
        submitLabel: "Use tone",
        onSubmit: async (vals) => { tone = vals.tone; v.querySelector("#s70-vval").textContent = tone; },
      });
      v.querySelector("#s70-gen").onclick = () => {
        const prompt = v.querySelector("#s70-in").value.trim();
        if (!prompt) return K.toast("Enter a prompt or link first");
        K.prefill = `Create ${kit.toLowerCase()} (${tone} tone) for: ${prompt}`;
        K.go("steer");
      };
    },
  });

  // matches screens-final/S73-Create-image.jpg
  K.screen("make/image", {
    id: "S73", tab: "today", bg: "horizon-motion-field",
    render: () => `
      ${fgTop("make")}
      <div class="fg-shell">
        ${fgHead("Create", "an image.")}
        <div class="fg-stack">
          <div class="fg-search ag-lift" style="--d:35ms">
            ${IC("image")}
            <label class="sr" for="s73-p">Describe the image</label>
            <input id="s73-p" placeholder="Describe the image">
          </div>

          <div class="fg-card tight ag-lift" style="--d:65ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="steer">Inspire me</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:95ms">
            <div class="fg-hd" style="padding:2px 4px 0">Model and style</div>
            <div class="fg-tray" id="s73-styles">
              <button class="fg-pill" id="s73-mbtn">Model</button>
              <button class="fg-pill" aria-pressed="false" data-st="diagram">Diagram</button>
              <button class="fg-pill" aria-pressed="false" data-st="photo">Photo</button>
              <button class="fg-pill" aria-pressed="false" data-st="vector">Vector</button>
              <button class="fg-pill" aria-pressed="false" data-st="watercolor">Watercolor</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:125ms">
            <div class="fg-hd" style="padding:2px 4px 0">Aspect ratio</div>
            <div class="fg-tray">
              <button class="fg-pill" aria-pressed="true" data-sz="square">Square 1:1</button>
              <button class="fg-pill" aria-pressed="false" data-sz="wide">Wide 16:9</button>
              <button class="fg-pill" aria-pressed="false" data-sz="portrait">Tall 9:16</button>
              <button class="fg-pill" aria-pressed="false" data-sz="landscape">Banner 3:1</button>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:155ms" id="s73-gal">
            <span class="fg-ic">${IC("image")}</span>
            <span class="fg-tx"><b>Preview and recent gallery</b><span id="s73-gtxt">Generated assets appear here.</span></span>
          </div>

          <div class="fg-card tight ag-lift" style="--d:185ms">
            <div class="fg-hd" style="padding:2px 4px 0">Image actions</div>
            <div class="fg-tray" style="flex-wrap:wrap">
              <button class="fg-pill" id="s73-regen">Regenerate variation</button>
              <button class="fg-pill" data-go="docs">Save to documents</button>
              <button class="fg-pill" data-go="make">Use in social post</button>
              <button class="fg-pill" data-go="learn/materials">Use in worksheet</button>
            </div>
          </div>
        </div>
        ${fgCta("Generate visual asset", 'id="s73-go"')}
      </div>`,
    mount: async (v) => {
      let model = "", size = "square", style = "", models = [];
      const [optR, imgR] = await Promise.all([fetchLive("/v1/images/options"), fetchLive("/v1/images")]);
      if (!document.body.contains(v)) return;
      if (optR.ok && optR.data) {
        models = Object.keys(optR.data.models || {});
        model = optR.data.default_model || models[0] || "";
      }
      if (imgR.ok && imgR.data) {
        const imgs = Array.isArray(imgR.data) ? imgR.data : (imgR.data.images || []);
        if (imgs.length) v.querySelector("#s73-gtxt").textContent = `${imgs.length} generated asset(s) saved`;
      }
      v.querySelector("#s73-mbtn").onclick = () => openFormSheet({
        title: "Choose image model",
        fields: [{ name: "model", label: "Model", type: "select", required: true, options: (models.length ? models : ["flux.1-dev", "flux.1-schnell"]).map((m) => [m, m]) }],
        submitLabel: "Use model",
        onSubmit: async (vals) => { model = vals.model; K.toast(`Model: ${model}`); },
      });
      v.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => {
        style = style === b.dataset.st ? "" : b.dataset.st;
        v.querySelectorAll("[data-st]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.st === style)));
      }));
      v.querySelectorAll("[data-sz]").forEach((b) => (b.onclick = () => {
        size = b.dataset.sz;
        v.querySelectorAll("[data-sz]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      const runGen = async () => {
        const raw = v.querySelector("#s73-p").value.trim();
        if (!raw) return K.toast("Describe the image first");
        const prompt = style ? `${raw}, ${style} style` : raw;
        v.querySelector("#s73-gtxt").textContent = "Generating...";
        try {
          const res = await K.api("/v1/images/generate", { method: "POST", body: { prompt, size, model: model || undefined } });
          v.querySelector("#s73-gtxt").textContent = (res && res.id) ? `Generated asset ${res.id}` : "Image generated";
          K.toast("Visual asset generated");
        } catch (e) { v.querySelector("#s73-gtxt").textContent = errMsg(e); K.toast(errMsg(e)); }
      };
      v.querySelector("#s73-go").onclick = runGen;
      v.querySelector("#s73-regen").onclick = runGen;
    },
  });

  // matches screens-final/S40-Templates-invoices.jpg
  K.screen("make/templates", {
    id: "S40", tab: "today", bg: "corp-invoice-folio",
    render: () => `
      ${fgTop("make")}
      <div class="fg-shell">
        ${fgHead("Templates", "and invoices.")}
        <form class="fg-stack" id="s40-form" novalidate>
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Business profile</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s40-co">Company name</label><input id="s40-co" name="business_name" class="fg-in" placeholder="Your shop"></div>
              <div class="fg-f"><label for="s40-lg">Logo</label>
                <div class="fg-inwrap"><input id="s40-lg" name="logo" class="fg-in has-ic" placeholder="Add logo" readonly><span class="fg-in-ic">${IC("image")}</span></div>
              </div>
              <div class="fg-f"><label for="s40-tx">Tax ID</label><input id="s40-tx" name="tax_id" class="fg-in" placeholder="Enter tax ID"></div>
              <div class="fg-f"><label for="s40-bk">Bank payment</label><input id="s40-bk" name="bank_name" class="fg-in" placeholder="Enter bank details"></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:75ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="s40-savep">Save profile</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:115ms">
            <div class="fg-hd">Invoices</div>
            <div id="s40-list">
              <div class="fg-row">
                <span class="fg-ic">${I("doc", "s")}</span>
                <span class="fg-tx"><b>Invoice</b><span>Client — · Issued — · Due —</span></span>
                <span class="fg-val">${NAIRA}0</span>
              </div>
              <div class="fg-row">
                <span class="fg-ic">${IC("target")}</span>
                <span class="fg-tx"><b>Status</b><span>No invoices yet</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:155ms">
            <div class="fg-tray">
              <button type="button" class="fg-pill" id="s40-send">Send to client</button>
              <button type="button" class="fg-pill" id="s40-pdf">Download printable PDF</button>
            </div>
          </div>
        </form>
        ${fgCta("Create invoice", 'id="s40-new"')}
      </div>`,
    mount: async (v) => {
      const form = v.querySelector("#s40-form");
      let templates = [], docs = [];
      const [prR, tpR, dcR] = await Promise.all([fetchLive("/v1/templates/profile"), fetchLive("/v1/templates"), fetchLive("/v1/templates/documents")]);
      if (!document.body.contains(v)) return;
      if (prR.ok && prR.data) {
        if (prR.data.business_name) form.elements.business_name.value = prR.data.business_name;
        if (prR.data.bank_name) form.elements.bank_name.value = prR.data.bank_name;
      }
      if (tpR.ok && tpR.data) templates = Array.isArray(tpR.data) ? tpR.data : [];
      if (dcR.ok && dcR.data) {
        docs = Array.isArray(dcR.data) ? dcR.data : [];
        if (docs.length) {
          v.querySelector("#s40-list").innerHTML = docs.slice(0, 4).map((d) => `<div class="fg-row">
            <span class="fg-ic">${I("doc", "s")}</span>
            <span class="fg-tx"><b>${E(d.title || d.template_name || "Document")}</b><span>${E(K.ago(d.created_at))}</span></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </div>`).join("");
        }
      }
      v.querySelector("#s40-savep").onclick = async () => {
        const body = {};
        if (form.elements.business_name.value.trim()) body.business_name = form.elements.business_name.value.trim();
        if (form.elements.bank_name.value.trim()) body.bank_name = form.elements.bank_name.value.trim();
        try { await K.api("/v1/templates/profile", { method: "PUT", body }); K.toast("Profile saved"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s40-send").onclick = () => K.confirm({
        title: "Send invoice to client?", note: "This leaves STEER. Verify invoice details before sending.",
        lines: [["Invoices ready", String(docs.length)]], confirm: "Continue",
        onDone: () => K.go("compose"),
      });
      v.querySelector("#s40-pdf").onclick = async () => {
        try { await K.api("/v1/files/document", { method: "POST", body: { title: "Invoice", format: "pdf", markdown: form.elements.business_name.value.trim() || "Invoice" } }); K.toast("PDF saved to Files"); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#s40-new").onclick = () => {
        const inv = templates.find((t) => t.name === "Invoice") || templates[0];
        const fields = inv && inv.fields ? inv.fields.slice(0, 6).map((f) => ({ name: f.name, label: f.name.replace(/_/g, " "), placeholder: `Enter ${f.name.replace(/_/g, " ")}` })) : [
          { name: "client_name", label: "Client name", required: true, placeholder: "Client business or label" },
          { name: "total", label: "Total (₦)", type: "number", required: true, placeholder: "Invoice total" },
        ];
        openFormSheet({
          title: `Fill ${inv ? inv.name : "Invoice"}`,
          fields, submitLabel: "Create document",
          onSubmit: async (vals) => { await K.api(`/v1/templates/${encodeURIComponent(inv ? inv.name : "Invoice")}/fill`, { method: "POST", body: { values: { ...vals, currency: NAIRA } } }); K.toast("Invoice created"); },
        });
      };
    },
  });

  const renderDocsScreen = () => `
    ${fgTop("make")}
    <div class="fg-shell">
      ${fgHead("Documents", "and files.")}
      <div class="fg-stack">
        <div class="fg-search ag-lift" style="--d:35ms">
          ${IC("search")}
          <label class="sr" for="n10-q">Search documents</label>
          <input id="n10-q" type="search" placeholder="Search documents">
        </div>

        <div class="fg-card tight ag-lift" style="--d:65ms;padding:5px 7px">
          <div class="fg-tray" style="gap:4px" role="group" aria-label="Document type">
            ${["PDF", "Notes", "Invoices", "Worksheets", "Web"].map((c, i) => `<button class="fg-pill" style="padding:0 8px;font-size:12px" aria-pressed="${i === 0}" data-df="${c.toLowerCase()}">${c}</button>`).join("")}
          </div>
        </div>

        <div class="fg-card ag-lift" style="--d:105ms">
          <div class="fg-hd">Library</div>
          <div id="n10-list">
            <a class="fg-row" href="#/docs/new">
              <span class="fg-ic">${I("doc", "s")}</span>
              <span class="fg-tx"><b>Document</b><span>PDF · Size — · Date —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
            <div class="fg-row">
              <span class="fg-ic">${IC("percent")}</span>
              <span class="fg-tx"><b>Licence and source</b><span>Attribution —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </div>
          </div>
        </div>

        <div class="fg-card tight ag-lift" style="--d:145ms">
          <div class="fg-hd" style="padding:2px 4px 0">Quick actions</div>
          <div class="fg-tray">
            <button class="fg-pill" id="n10-prev">Preview</button>
            <button class="fg-pill" id="n10-share">Share</button>
            <button class="fg-pill" data-go="nearby/share">Send nearby</button>
            <button class="fg-pill" id="n10-del">Delete</button>
          </div>
        </div>

        <button class="fg-card fg-row ag-lift" style="--d:180ms" id="n10-imp">
          <span class="fg-ic">${IC("upload")}</span>
          <span class="fg-tx"><b>Import document</b></span>
          <span class="fg-val">${I("chev", "s")}</span>
        </button>
      </div>
      ${fgCta("Upload file", 'id="n10-up"')}
    </div>`;

  const mountDocsScreen = async (v) => {
    let docs = [], selected = null;
    const listEl = v.querySelector("#n10-list"), qEl = v.querySelector("#n10-q");
    const draw = () => {
      selected = docs[0] || null;
      if (!docs.length) {
        listEl.innerHTML = `<a class="fg-row" href="#/docs/new"><span class="fg-ic">${I("doc", "s")}</span><span class="fg-tx"><b>Document</b><span>PDF · Size — · Date —</span></span><span class="fg-val">${I("chev", "s")}</span></a>
          <div class="fg-row"><span class="fg-ic">${IC("percent")}</span><span class="fg-tx"><b>Licence and source</b><span>Attribution —</span></span><span class="fg-val">${I("chev", "s")}</span></div>`;
        return;
      }
      listEl.innerHTML = docs.slice(0, 6).map((d) => `<a class="fg-row" href="#/docs/${encodeURIComponent(d.id || d.document_id)}">
        <span class="fg-ic">${I("doc", "s")}</span>
        <span class="fg-tx"><b>${E(d.filename || d.title || d.id)}</b><span>${E(d.mime_type || "Document")} · ${E(K.ago(d.created_at))}</span></span>
        <span class="fg-val">${I("chev", "s")}</span>
      </a>`).join("");
    };
    const load = async (q = "") => {
      const res = await fetchLive(q ? `/v1/documents/search?q=${encodeURIComponent(q)}` : "/v1/documents");
      if (document.body.contains(v) && res.ok && res.data) { docs = Array.isArray(res.data) ? res.data : (res.data.documents || res.data.results || []); draw(); }
    };
    load();
    let tm; qEl.oninput = () => { clearTimeout(tm); tm = setTimeout(() => load(qEl.value.trim()), 260); };
    v.querySelectorAll("[data-df]").forEach((b) => (b.onclick = () => {
      v.querySelectorAll("[data-df]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    v.querySelector("#n10-prev").onclick = () => selected ? K.go(`docs/${encodeURIComponent(selected.id)}`) : K.toast("No document to preview");
    v.querySelector("#n10-share").onclick = () => {
      if (!selected) return K.toast("No document selected");
      K.confirm({ title: "Share document?", note: "This leaves STEER.", lines: [["Document", selected.filename || selected.id]], confirm: "Share", onDone: () => K.toast("Ready to share") });
    };
    v.querySelector("#n10-del").onclick = () => {
      if (!selected) return K.toast("No document selected");
      K.confirm({ title: "Delete document?", note: "Removes this document from your library.", lines: [["Document", selected.filename || selected.id]], confirm: "Delete",
        onDone: async () => { try { await K.api(`/v1/documents/${encodeURIComponent(selected.id)}`, { method: "DELETE" }); K.toast("Deleted"); load(); } catch (e) { K.toast(errMsg(e)); } } });
    };
    const openUpload = () => openFormSheet({
      title: "Add document",
      fields: [
        { name: "filename", label: "Document name", required: true, placeholder: "File or note title" },
        { name: "content", label: "Content", type: "textarea", required: true, placeholder: "Write or paste text" },
      ],
      submitLabel: "Save document",
      onSubmit: async (vals) => { await K.api("/v1/documents", { method: "POST", body: vals }); K.toast("Document saved"); load(); },
    });
    v.querySelector("#n10-imp").onclick = openUpload;
    v.querySelector("#n10-up").onclick = openUpload;
  };

  // matches screens-final/N10-Documents-library.jpg
  K.screen("docs", {
    id: "N10", tab: "today", bg: "corp-archive-louvers",
    tips: [
      { at: "#n10-q", title: "Search your library", text: "Find notes, PDFs and invoices by keyword." },
      { at: "#n10-up", title: "Save new documents", text: "Add text or files so STEER can search and quiz from them." },
    ],
    render: renderDocsScreen, mount: mountDocsScreen,
  });
  // matches screens-final/N10-Documents-library.jpg
  K.screen("documents", { id: "N10-alias", tab: "today", bg: "corp-archive-louvers", render: renderDocsScreen, mount: mountDocsScreen });

  // matches screens-final/N11-Document-detail.jpg
  K.screen("docs/:id", {
    id: "N11", tab: "today", bg: "corp-invoice-folio",
    render: () => `
      ${fgTop("docs")}
      <div class="fg-shell">
        ${fgHead("Document", "preview.")}
        <div class="fg-stack">
          <div class="fg-card fg-row ag-lift" style="--d:35ms">
            <span class="fg-ic">${I("doc", "s")}</span>
            <span class="fg-tx"><b id="n11-t">Document</b><span id="n11-m">PDF · Size — · Licence —</span></span>
            <button class="fg-pill" id="n11-edit">Edit title</button>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div style="background:rgba(255,255,255,.92);border-radius:14px;padding:14px 16px;max-width:240px;margin:4px auto;box-shadow:0 4px 12px rgba(0,0,0,.05)">
              <b style="display:block;font:700 13.5px var(--head);color:var(--ink)">Document preview</b>
              <span id="n11-prev" style="display:block;font:500 12px var(--body);color:var(--ink-3);margin-top:3px">No page selected</span>
              <div style="height:2px;background:rgba(0,0,0,.18);margin-top:12px;width:85%"></div>
              <div style="height:2px;background:rgba(0,0,0,.18);margin-top:7px;width:96%"></div>
              <div style="height:2px;background:rgba(0,0,0,.18);margin-top:7px;width:68%"></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:115ms">
            <div class="fg-hd" style="padding:2px 4px 0">Study tools</div>
            <div class="fg-tray">
              <button class="fg-pill" data-go="learn/decks">Make flashcards</button>
              <button class="fg-pill" id="n11-quiz">Make a quiz</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:150ms">
            <div class="fg-hd" style="padding:2px 4px 0">Share and export</div>
            <div class="fg-tray">
              <button class="fg-pill" id="n11-share">Share link</button>
              <button class="fg-pill" data-go="nearby/share">Send nearby</button>
              <button class="fg-pill" id="n11-docx">Export Word</button>
              <button class="fg-pill" id="n11-pdf">Export PDF</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:185ms">
            <div class="fg-tray">
              <button class="fg-pill" disabled title="Not available yet">Open in external app</button>
              <button class="fg-pill" id="n11-del">Delete file</button>
            </div>
          </div>
        </div>
        ${fgCta("Summarize key takeaways", 'id="n11-sum"')}
      </div>`,
    mount: async (v, { id }) => {
      let doc = null;
      if (id && id !== "new") {
        const res = await fetchLive(`/v1/documents/${encodeURIComponent(id)}`);
        if (document.body.contains(v) && res.ok && res.data) {
          doc = res.data;
          v.querySelector("#n11-t").textContent = doc.filename || doc.title || doc.id;
          v.querySelector("#n11-m").textContent = `${doc.mime_type || "Document"} · Chunks ${doc.chunk_count ?? "—"}`;
          v.querySelector("#n11-prev").textContent = `Saved ${K.ago(doc.created_at) || "in library"}`;
        }
      }
      v.querySelector("#n11-edit").onclick = () => K.toast("Open Library to upload an updated file");
      v.querySelector("#n11-quiz").onclick = async () => {
        if (!doc) return K.toast("Open a saved document first");
        try {
          const r = await K.api("/v1/education/quizzes", { method: "POST", body: { title: doc.filename || "Quiz", document_id: doc.id, num_questions: 5 } });
          if (r && r.id) K.go(`learn/quiz/${encodeURIComponent(r.id)}`); else K.toast("Quiz created");
        } catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n11-share").onclick = () => K.confirm({
        title: "Share document link?", note: "This leaves STEER.", lines: [["Document", doc ? (doc.filename || doc.id) : "None"]], confirm: "Share",
        onDone: () => K.go("learn/share"),
      });
      const exp = async (fmt) => {
        try { await K.api("/v1/files/document", { method: "POST", body: { title: doc ? doc.filename : "Document", format: fmt, markdown: doc ? doc.filename : "Document" } }); K.toast(`Exported ${fmt.toUpperCase()} to Files`); }
        catch (e) { K.toast(errMsg(e)); }
      };
      v.querySelector("#n11-docx").onclick = () => exp("docx");
      v.querySelector("#n11-pdf").onclick = () => exp("pdf");
      v.querySelector("#n11-del").onclick = () => {
        if (!doc) return K.toast("No saved document loaded");
        K.confirm({ title: "Delete file?", note: "Permanently deletes this document.", lines: [["Document", doc.filename || doc.id]], confirm: "Delete",
          onDone: async () => { try { await K.api(`/v1/documents/${encodeURIComponent(doc.id)}`, { method: "DELETE" }); K.toast("File deleted"); K.go("docs"); } catch (e) { K.toast(errMsg(e)); } } });
      };
      v.querySelector("#n11-sum").onclick = () => { K.prefill = `Summarize key takeaways from ${doc ? doc.filename : "my latest document"}`; K.go("steer"); };
    },
  });

  // matches screens-final/S74-Files-spreadsheets.jpg
  K.screen("files", {
    id: "S74", tab: "today", bg: "corp-archive-louvers",
    render: () => `
      ${fgTop("make")}
      <div class="fg-shell">
        ${fgHead("Files and", "spreadsheets.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">Convert</div>
            <button class="fg-row" id="s74-conv">
              <span class="fg-ic">${IC("table")}</span>
              <span class="fg-tx"><b>Web table to spreadsheet</b><span>Paste a table link</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card ag-lift" style="--d:75ms">
            <div class="fg-hd">Export document</div>
            <a class="fg-row" href="#/make/templates">
              <span class="fg-ic">${I("doc", "s")}</span>
              <span class="fg-tx"><b>Choose template</b></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </a>
          </div>

          <div class="fg-card tight ag-lift" style="--d:115ms">
            <div class="fg-tray">
              <button class="fg-pill" id="s74-docx">Export Word</button>
              <button class="fg-pill" id="s74-pdf">Export PDF</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:155ms">
            <div class="fg-metrics" style="--cols:2">
              <div><small>Storage used</small><b id="s74-used">0</b></div>
              <div><small>Quota</small><b>—</b></div>
            </div>
          </div>
        </div>
        ${fgCta("Convert web table", 'id="s74-go"')}
      </div>`,
    mount: async (v) => {
      const res = await fetchLive("/v1/files");
      if (document.body.contains(v) && res.ok && res.data) {
        const fl = Array.isArray(res.data) ? res.data : (res.data.files || []);
        K.countUp(v.querySelector("#s74-used"), fl.length);
      }
      const openConv = () => openFormSheet({
        title: "Web table to spreadsheet",
        fields: [{ name: "url", label: "Page URL", required: true, placeholder: "https://..." }],
        submitLabel: "Convert table",
        onSubmit: async (vals) => { await K.api("/v1/search/page/tables/spreadsheet", { method: "POST", body: vals }); K.toast("Spreadsheet created"); },
      });
      v.querySelector("#s74-conv").onclick = openConv;
      v.querySelector("#s74-go").onclick = openConv;
      const exp = (fmt) => openFormSheet({
        title: `Export ${fmt.toUpperCase()}`,
        fields: [
          { name: "title", label: "Document title", required: true, placeholder: "Enter title" },
          { name: "markdown", label: "Content", type: "textarea", required: true, placeholder: "Write document text" },
        ],
        submitLabel: `Export ${fmt.toUpperCase()}`,
        onSubmit: async (vals) => { await K.api("/v1/files/document", { method: "POST", body: { ...vals, format: fmt } }); K.toast(`${fmt.toUpperCase()} saved`); },
      });
      v.querySelector("#s74-docx").onclick = () => exp("docx");
      v.querySelector("#s74-pdf").onclick = () => exp("pdf");
    },
  });

  /* ==========================================================================
     AREA 6: FIND & TOOLS (4 master screens + S63-tool + P-STATES)
     ========================================================================== */

  // matches screens-final/S75-Web-saves-search.jpg
  K.screen("find", {
    id: "S75", tab: "today", bg: "horizon-motion-field",
    tips: [
      { at: "#s75-q", title: "Search with sources", text: "Query the web and read clean article text here." },
      { at: "#s75-save", title: "Keep what matters", text: "Save any fetched article directly to your Documents library." },
    ],
    render: () => `
      ${fgTop("today")}
      <div class="fg-shell">
        ${fgHead("Web saves", "and search.")}
        <div class="fg-stack">
          <form class="fg-search ag-lift" style="--d:35ms" id="s75-form">
            ${IC("search")}
            <label class="sr" for="s75-q">Search the web</label>
            <input id="s75-q" name="q" type="search" placeholder="Search the web">
          </form>

          <div class="fg-card tight ag-lift" style="--d:65ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-ft="search">Search</button>
              <button class="fg-pill" aria-pressed="false" data-ft="saved">Saved</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:95ms">
            <div class="fg-tray">
              <button class="fg-pill" data-go="steer">Deep research</button>
              <button class="fg-pill" data-go="me/ai/search">Search key —</button>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:130ms">
            <div class="fg-hd">Results</div>
            <div id="s75-res">
              <div class="fg-row">
                <span class="fg-ic">${I("clip", "s")}</span>
                <span class="fg-tx"><b>Article</b><span>Source — · Snippet —</span></span>
                <span class="fg-val">Read article</span>
              </div>
            </div>
          </div>

          <div class="fg-card fg-row ag-lift" style="--d:165ms">
            <span class="fg-ic">${I("book", "s")}</span>
            <span class="fg-tx"><b>Clean reader</b><span id="s75-reader">Article text appears here.</span></span>
          </div>

          <button class="fg-card fg-row ag-lift" style="--d:195ms" id="s75-files">
            <span class="fg-ic">${IC("search")}</span>
            <span class="fg-tx"><b>Find downloadable files</b></span>
            <span class="fg-val">${I("chev", "s")}</span>
          </button>
        </div>
        ${fgCta("Save to documents", 'id="s75-save"')}
      </div>`,
    mount: (v) => {
      let lastArticle = null;
      const resEl = v.querySelector("#s75-res"), readerEl = v.querySelector("#s75-reader");
      v.querySelector("#s75-form").onsubmit = async (ev) => {
        ev.preventDefault();
        const q = ev.currentTarget.elements.q.value.trim();
        if (!q) return K.toast("Enter a search query");
        resEl.innerHTML = K.skeleton(2);
        const r = await fetchLive(`/v1/search?q=${encodeURIComponent(q)}&n=5`);
        if (!document.body.contains(v)) return;
        const items = r.ok && r.data ? (Array.isArray(r.data) ? r.data : (r.data.results || [])) : [];
        if (!items.length) {
          resEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${I("clip", "s")}</span><span class="fg-tx"><b>No results</b><span>${E(r.ok ? "Try another search term." : errMsg(r.err))}</span></span></div>`;
          return;
        }
        lastArticle = items[0];
        resEl.innerHTML = items.map((it, i) => `<button class="fg-row" data-read="${i}">
          <span class="fg-ic">${I("clip", "s")}</span>
          <span class="fg-tx"><b>${E(it.title || it.url || "Article")}</b><span class="ag-clamp2">${E(it.snippet || it.url || "")}</span></span>
          <span class="fg-val">Read article</span>
        </button>`).join("");
        resEl.querySelectorAll("[data-read]").forEach((b) => (b.onclick = async () => {
          const art = items[Number(b.dataset.read)];
          lastArticle = art;
          readerEl.textContent = "Loading article...";
          const rr = await fetchLive(`/v1/search/read?url=${encodeURIComponent(art.url || "")}`);
          readerEl.textContent = (rr.ok && rr.data && (rr.data.text || rr.data.content)) ? String(rr.data.text || rr.data.content).slice(0, 220) : (art.snippet || "Article loaded.");
        }));
      };
      v.querySelectorAll("[data-ft]").forEach((b) => (b.onclick = async () => {
        v.querySelectorAll("[data-ft]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        if (b.dataset.ft === "saved") {
          const r = await fetchLive("/v1/search/downloads");
          const ds = r.ok && r.data ? (Array.isArray(r.data) ? r.data : (r.data.downloads || [])) : [];
          if (ds.length) resEl.innerHTML = ds.map((d) => `<div class="fg-row"><span class="fg-ic">${I("doc", "s")}</span><span class="fg-tx"><b>${E(d.filename || d.url)}</b></span></div>`).join("");
        }
      }));
      v.querySelector("#s75-files").onclick = () => openFormSheet({
        title: "Find downloadable files",
        fields: [{ name: "url", label: "Webpage URL", required: true, placeholder: "https://..." }],
        submitLabel: "Scan page",
        onSubmit: async (vals) => {
          const r = await K.api(`/v1/search/page/files?url=${encodeURIComponent(vals.url)}`);
          K.sheet(`<div class="sh"><h2>Downloadable files</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div><div class="ag-sp">${renderKeyValues(r)}</div>`, "Files");
        },
      });
      v.querySelector("#s75-save").onclick = async () => {
        if (!lastArticle) return K.toast("Search and pick an article first");
        try { await K.api("/v1/documents", { method: "POST", body: { filename: `${lastArticle.title || "Web save"}.txt`, content: readerEl.textContent || lastArticle.snippet || lastArticle.url } }); K.toast("Saved to Documents"); }
        catch (e) { K.toast(errMsg(e)); }
      };
    },
  });

  // matches screens-final/S64-Look-ups.jpg
  K.screen("find/lookups", {
    id: "S64", tab: "today", bg: "corp-executive-glass",
    render: () => `
      ${fgTop("find")}
      <div class="fg-shell">
        ${fgHead("Look up", "what you need.")}
        <div class="fg-stack">
          <div class="fg-card tight ag-lift" style="--d:35ms">
            <div class="fg-tray" role="tablist">
              <button class="fg-pill" aria-pressed="true" data-lt="prod">Product</button>
              <button class="fg-pill" aria-pressed="false" data-lt="hours">Opening hours</button>
              <button class="fg-pill" aria-pressed="false" data-lt="cit">Citations</button>
            </div>
          </div>

          <div class="fg-search ag-lift" style="--d:70ms">
            ${IC("scan")}
            <label class="sr" for="s64-p">Scan barcode or search product</label>
            <input id="s64-p" type="search" placeholder="Scan barcode or search product">
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-hd">Product availability</div>
            <div class="fg-row">
              <span class="fg-ic">${IC("box")}</span>
              <span class="fg-tx"><b id="s64-pn">Product</b><span id="s64-ps">Stock status —</span></span>
              <span class="fg-val" id="s64-pp">${NAIRA}0</span>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:140ms">
            <div class="fg-hd">Opening hours</div>
            <button class="fg-row" id="s64-hr-btn">
              <span class="fg-ic">${IC("pin")}</span>
              <span class="fg-tx"><b>Place</b><span id="s64-hrs">Hours — · Open / Closed — · Phone —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-search ag-lift" style="--d:170ms">
            ${IC("search")}
            <label class="sr" for="s64-doi">Search DOI or title</label>
            <input id="s64-doi" type="search" placeholder="Search DOI or title">
          </div>

          <div class="fg-card tight ag-lift" style="--d:200ms">
            <div class="fg-hd" style="padding:2px 4px 0">Citation style</div>
            <div class="fg-tray">
              ${["APA", "MLA", "Harvard"].map((s, i) => `<button class="fg-pill" aria-pressed="${i === 0}" data-cs="${s}">${s}</button>`).join("")}
            </div>
          </div>
        </div>
        ${fgCta("Search", 'id="s64-go"')}
      </div>`,
    mount: (v) => {
      let tab = "prod", style = "APA";
      v.querySelectorAll("[data-lt]").forEach((b) => (b.onclick = () => {
        tab = b.dataset.lt;
        v.querySelectorAll("[data-lt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      v.querySelectorAll("[data-cs]").forEach((b) => (b.onclick = () => {
        style = b.dataset.cs;
        v.querySelectorAll("[data-cs]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      }));
      const checkHours = async () => {
        const r = await fetchLive("/v1/shop/support/hours");
        if (r.ok && r.data) v.querySelector("#s64-hrs").textContent = typeof r.data === "string" ? r.data : JSON.stringify(r.data).slice(0, 90);
        else K.toast(errMsg(r.err));
      };
      v.querySelector("#s64-hr-btn").onclick = checkHours;
      v.querySelector("#s64-go").onclick = async () => {
        const pq = v.querySelector("#s64-p").value.trim(), dq = v.querySelector("#s64-doi").value.trim();
        if (tab === "hours") return checkHours();
        if (tab === "cit" || dq) {
          if (!dq) return K.toast("Enter a DOI or title");
          try {
            const res = await K.api("/v1/lookup/doi", { method: "POST", body: { doi: dq, style } });
            K.sheet(`<div class="sh"><h2>Citation (${style})</h2><button class="ib glass" data-close aria-label="Close">${I("close")}</button></div><div class="ag-sp">${renderKeyValues(res)}</div>`, "Citation");
          } catch (e) { K.toast(errMsg(e)); }
          return;
        }
        if (!pq) return K.toast("Enter a product name or barcode");
        const r = await fetchLive(`/v1/shop/products/lookup?q=${encodeURIComponent(pq)}`);
        if (r.ok && r.data && (r.data.product || r.data.name)) {
          const p = r.data.product || r.data;
          v.querySelector("#s64-pn").textContent = p.name || pq;
          v.querySelector("#s64-ps").textContent = `Stock status: ${p.stock_qty ?? 0} in stock`;
          v.querySelector("#s64-pp").textContent = naira(p.unit_price_cents || 0);
        } else K.toast(r.ok ? "No matching product found" : errMsg(r.err));
      };
    },
  });

  // matches screens-final/S67-Time-tools.jpg
  K.screen("find/time", {
    id: "S67", tab: "today", bg: "plan-skylight-horizon",
    render: () => `
      ${fgTop("find")}
      <div class="fg-shell">
        ${fgHead("Time", "tools.")}
        <div class="fg-stack">
          <div class="fg-card ag-lift" style="--d:35ms">
            <div class="fg-hd">World clock</div>
            <button class="fg-row" id="s67-tz">
              <span class="fg-ic">${IC("globe")}</span>
              <span class="fg-tx"><b id="s67-tzn">Time zone</b><span id="s67-tzt">Local time —</span></span>
              <span class="fg-val">${I("chev", "s")}</span>
            </button>
          </div>

          <div class="fg-card ag-lift" style="--d:70ms">
            <div class="fg-hd" style="display:flex;justify-content:space-between"><span>Align meeting hours</span><span id="s67-hr">09:00</span></div>
            <input type="range" min="0" max="23" value="9" class="fg-range" id="s67-sl" aria-label="Align meeting hours">
          </div>

          <div class="fg-card ag-lift" style="--d:105ms">
            <div class="fg-hd">Business days</div>
            <div class="fg-fields2">
              <div class="fg-f"><label for="s67-fr">From</label><input id="s67-fr" type="text" onfocus="this.type='date'" onblur="if(!this.value)this.type='text'" class="fg-in" placeholder="Choose date"></div>
              <div class="fg-f"><label for="s67-to">To</label><input id="s67-to" type="text" onfocus="this.type='date'" onblur="if(!this.value)this.type='text'" class="fg-in" placeholder="Choose date"></div>
              <div class="fg-f"><label for="s67-dy">Days</label><input id="s67-dy" type="number" class="fg-in" placeholder="0"></div>
              <div class="fg-f"><label for="s67-tg">Target</label><input id="s67-tg" class="fg-in" readonly placeholder="—"></div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:145ms">
            <div class="fg-metrics" style="--cols:4">
              <div><small>Days</small><b id="s67-d">0</b></div>
              <div><small>Hours</small><b id="s67-h">0</b></div>
              <div><small>Minutes</small><b id="s67-m">0</b></div>
              <div><small>Seconds</small><b id="s67-s">0</b></div>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:180ms">
            <div class="fg-hd" style="padding:2px 4px 0">Timer tools</div>
            <div class="fg-tray">
              ${["Countdown", "Pomodoro", "Stopwatch", "Split lap"].map((l, i) => `<button class="fg-pill" aria-pressed="${i === 0}" data-tt="${l.toLowerCase()}">${l}</button>`).join("")}
            </div>
          </div>
        </div>
        ${fgCta("Start focus timer", 'id="s67-go"')}
      </div>`,
    mount: (v) => {
      let running = false, secs = 1500, mode = "countdown";
      const showTimer = (s) => {
        const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sc = s % 60;
        v.querySelector("#s67-d").textContent = String(d);
        v.querySelector("#s67-h").textContent = String(h);
        v.querySelector("#s67-m").textContent = String(m);
        v.querySelector("#s67-s").textContent = String(sc);
      };
      v.querySelector("#s67-sl").oninput = (e) => { v.querySelector("#s67-hr").textContent = `${String(e.target.value).padStart(2, "0")}:00`; };
      v.querySelector("#s67-tz").onclick = () => openFormSheet({
        title: "Check time zone",
        fields: [{ name: "timezone", label: "IANA time zone", required: true, placeholder: "Region/City timezone" }],
        submitLabel: "Check time",
        onSubmit: async (vals) => {
          const r = await K.api("/v1/time/now", { method: "POST", body: vals });
          v.querySelector("#s67-tzn").textContent = vals.timezone;
          v.querySelector("#s67-tzt").textContent = `Local time ${(r && (r.local || r.iso || r.time)) || "—"}`;
        },
      });
      const calcBiz = async () => {
        const start = v.querySelector("#s67-fr").value, end = v.querySelector("#s67-to").value, n = v.querySelector("#s67-dy").value;
        if (start && end) {
          try { const res = await K.api("/v1/time/working-days", { method: "POST", body: { start, end } }); v.querySelector("#s67-dy").value = String(res.working_days ?? res.days ?? ""); } catch (e) {}
        } else if (start && n) {
          try { const res = await K.api("/v1/time/add-working-days", { method: "POST", body: { start, n: Number(n) } }); v.querySelector("#s67-tg").value = String(res.result || res.date || ""); } catch (e) {}
        }
      };
      ["#s67-fr", "#s67-to", "#s67-dy"].forEach((s) => (v.querySelector(s).onchange = calcBiz));
      v.querySelectorAll("[data-tt]").forEach((b) => (b.onclick = () => {
        mode = b.dataset.tt; running = false;
        v.querySelectorAll("[data-tt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        secs = mode === "stopwatch" ? 0 : 1500; showTimer(0);
      }));
      K.every(() => {
        if (!running) return;
        secs = mode === "stopwatch" ? secs + 1 : Math.max(0, secs - 1);
        showTimer(secs);
        if (mode !== "stopwatch" && secs === 0) { running = false; K.toast("Focus timer finished"); }
      }, 1000);
      v.querySelector("#s67-go").onclick = (ev) => {
        running = !running;
        if (running && secs === 0 && mode !== "stopwatch") secs = 1500;
        showTimer(secs);
        const lb = ev.currentTarget.querySelector("b");
        if (lb) lb.textContent = running ? "Pause focus timer" : "Start focus timer";
      };
    },
  });

  // matches screens-final/S63-All-tools-hub.jpg
  K.screen("tools", {
    id: "S63", tab: "today", bg: "horizon-motion-field",
    tips: [
      { at: "#s63-q", title: "Find any tool", text: "Search across every direct STEER tool by name or task." },
      { at: "#s63-direct", title: "Run tools directly", text: "Tap a tool to inspect inputs or run it right away." },
    ],
    render: () => `
      ${fgTop("today")}
      <div class="fg-shell" style="padding-bottom:10px">
        <div style="margin-bottom:-4px">${fgHead("All", "tools.")}</div>
        <div class="fg-stack" style="gap:4px">
          <div class="fg-search ag-lift" style="--d:35ms;min-height:44px">
            ${IC("plus")}
            <label class="sr" for="s63-q">Find a tool or ask STEER</label>
            <input id="s63-q" type="search" placeholder="Find a tool or ask STEER">
            <button data-go="steer/voice" aria-label="Voice" style="width:44px;height:44px;display:grid;place-items:center">${I("mic", "s")}</button>
          </div>

          <div class="fg-card ag-lift" style="--d:70ms;padding:5px 10px">
            <div class="fg-hd" style="margin-bottom:1px">Pinned tools</div>
            <div class="fg-row" style="padding:1px 0">
              <span class="fg-ic">${IC("pushpin")}</span>
              <span class="fg-tx"><b>Calendar · Tasks · Documents</b></span>
              <button class="fg-pill" data-go="dayplan">Edit</button>
            </div>
          </div>

          <div class="fg-card tight ag-lift" style="--d:105ms;padding:4px 6px">
            <div class="fg-grid2" style="gap:4px">
              <a class="fg-tilebtn" href="#/shop">${IC("store")}<span>Sell</span></a>
              <a class="fg-tilebtn" href="#/calculators">${IC("calc")}<span>Calculate</span></a>
              <a class="fg-tilebtn" href="#/learn">${I("book", "s")}<span>Study</span></a>
              <a class="fg-tilebtn" href="#/dayplan">${I("cal", "s")}<span>Plan</span></a>
              <a class="fg-tilebtn" href="#/find">${IC("search")}<span>Research</span></a>
              <a class="fg-tilebtn" href="#/make">${I("pen", "s")}<span>Write</span></a>
              <a class="fg-tilebtn" href="#/care">${IC("headset")}<span>Care</span></a>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:145ms;padding:5px 10px" id="s63-direct">
            <div class="fg-hd" id="s63-dhd" style="margin-bottom:1px">Direct run</div>
            <div id="s63-list">
              <div class="fg-row" style="padding:1px 0">
                <span class="fg-ic">${IC("wrench")}</span>
                <span class="fg-tx"><b>Tool</b><span class="fg-one">Engine — · Tool description</span></span>
                <span class="fg-val">${I("chev", "s")}</span>
              </div>
            </div>
          </div>

          <div class="fg-card ag-lift" style="--d:180ms;padding:5px 10px">
            <div class="fg-hd" style="margin-bottom:2px">Inputs</div>
            <div class="fg-f"><label for="s63-in" style="margin-bottom:2px">Input</label><input id="s63-in" class="fg-in" style="max-width:66%" placeholder="Enter value"></div>
          </div>
        </div>
        ${fgCta("Run tool", 'id="s63-run"')}
      </div>`,
    mount: async (v) => {
      let tools = [], active = null;
      const listEl = v.querySelector("#s63-list"), qEl = v.querySelector("#s63-q");
      const draw = () => {
        const q = (qEl.value || "").trim().toLowerCase();
        const rows = q ? tools.filter((t) => t.name.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q) || (t.engine || "").toLowerCase().includes(q)) : tools.slice(0, 4);
        active = rows[0] || null;
        if (!rows.length) {
          listEl.innerHTML = `<div class="fg-row"><span class="fg-ic">${IC("wrench")}</span><span class="fg-tx"><b>Tool</b><span>${tools.length ? "No matching tools" : "Engine — · Tool description"}</span></span><span class="fg-val">${I("chev", "s")}</span></div>`;
          return;
        }
        listEl.innerHTML = rows.slice(0, q ? 12 : 1).map((t) => `<a class="fg-row" href="#/tools/${encodeURIComponent(t.name)}">
          <span class="fg-ic">${IC(t.needs_confirmation ? "shield" : "wrench")}</span>
          <span class="fg-tx"><b>${E(t.name.replace(/_/g, " "))}</b><span class="fg-one">${E(t.engine)} · ${E(t.description || "")}</span></span>
          <span class="fg-val">${I("chev", "s")}</span>
        </a>`).join("");
      };
      const res = await fetchLive("/v1/tools");
      if (document.body.contains(v) && res.ok && res.data) {
        tools = res.data.tools || [];
        v.querySelector("#s63-dhd").textContent = `Direct run · ${tools.length} tools`;
        draw();
      }
      qEl.oninput = draw;
      v.querySelector("#s63-run").onclick = () => {
        if (active) K.go(`tools/${encodeURIComponent(active.name)}`);
        else K.toast("Search a tool above to open its runner");
      };
    },
  });

  // Direct tool runner (linked from S63-All-tools-hub.jpg)
  K.screen("tools/:name", {
    id: "S63-tool", tab: "today", bg: "corp-executive-glass",
    render: () => `
      ${fgTop("tools")}
      <div class="fg-shell">
        <div id="tr-sheet" class="fg-stack"></div>
      </div>`,
    mount: (v, { name }) => {
      const sh = v.querySelector("#tr-sheet");
      K.load(sh, `/v1/tools/${encodeURIComponent(name)}`, {
        render: (tool) => {
          const props = (tool.inputs && tool.inputs.properties) || {};
          const reqSet = new Set((tool.inputs && tool.inputs.required) || []);
          const allKeys = Object.keys(props);
          const reqKeys = allKeys.filter((k) => reqSet.has(k));
          const optKeys = allKeys.filter((k) => !reqSet.has(k));
          const fieldHtml = (k) => {
            const p = props[k] || {}, req = reqSet.has(k), label = k.replace(/_/g, " "), ph = p.description || `Enter ${label}`;
            if (Array.isArray(p.enum) && p.enum.length) {
              return `<div class="fg-f"><label for="tf_${E(k)}">${E(label)}${req ? " *" : ""}</label>
                <select id="tf_${E(k)}" name="${E(k)}" class="fg-in"${req ? " required" : ""}><option value="">Choose ${E(label)}</option>${p.enum.map((o) => `<option value="${E(o)}">${E(o)}</option>`).join("")}</select></div>`;
            }
            const t = (p.type === "integer" || p.type === "number") ? "number" : "text";
            return `<div class="fg-f"><label for="tf_${E(k)}">${E(label)}${req ? " *" : ""}</label>
              <input id="tf_${E(k)}" name="${E(k)}" class="fg-in" type="${t}"${p.type === "number" ? ' step="any"' : ""} placeholder="${E(ph)}"${req ? " required" : ""}></div>`;
          };
          K.later(() => {
            const form = sh.querySelector("#tr-form"), trail = sh.querySelector("#tr-trail"), out = sh.querySelector("#tr-out");
            if (!form) return;
            const execute = async (args, confirmed) => {
              const t0 = performance.now();
              trail.hidden = false;
              trail.innerHTML = `<div class="trail-list">${K.trailLine({ tool: tool.name, status: "running", arguments: args })}</div>`;
              out.innerHTML = "";
              try {
                const res = await K.api(`/v1/tools/${encodeURIComponent(tool.name)}/run`, { method: "POST", body: { arguments: args, confirm: confirmed } });
                trail.innerHTML = `<div class="trail-list">${K.trailLine({ tool: tool.name, status: "done", summary: "Completed", arguments: args, duration_ms: Math.round(performance.now() - t0) })}</div>`;
                out.innerHTML = `<div class="fg-card">${renderKeyValues(res)}</div>`;
              } catch (e) {
                trail.innerHTML = `<div class="trail-list">${K.trailLine({ tool: tool.name, status: "failed", summary: errMsg(e), arguments: args, duration_ms: Math.round(performance.now() - t0) })}</div>`;
                out.innerHTML = K.state({ icon: "close", title: "Tool did not complete", text: errMsg(e) });
              }
            };
            form.onsubmit = (ev) => {
              ev.preventDefault();
              const args = {};
              for (const k of allKeys) {
                const raw = (form.elements[k]?.value ?? "").trim(), p = props[k] || {};
                if (reqSet.has(k) && raw === "") return K.toast(`Enter ${k.replace(/_/g, " ")}`);
                if (raw === "") continue;
                if (p.type === "integer") args[k] = parseInt(raw, 10);
                else if (p.type === "number") args[k] = Number(raw);
                else if (p.type === "boolean") args[k] = raw === "true";
                else if (p.type === "array" || p.type === "object") { try { args[k] = JSON.parse(raw); } catch (e) { args[k] = p.type === "array" ? raw.split(",").map((x) => x.trim()).filter(Boolean) : raw; } }
                else args[k] = raw;
              }
              if (tool.needs_confirmation) {
                K.confirm({
                  title: `Run ${tool.name.replace(/_/g, " ")}?`, note: "Verify every detail before this runs.",
                  lines: [["Tool", tool.name], ...Object.entries(args).map(([k, val]) => [k.replace(/_/g, " "), typeof val === "object" ? JSON.stringify(val) : String(val)])],
                  confirm: "Approve & run", onDone: () => execute(args, true),
                });
              } else execute(args, false);
            };
          }, 0);
          return `
            ${fgHead(tool.name.replace(/_/g, " "), `${areaOf(tool.engine)}.`)}
            <div class="fg-card"><p class="ag-note">${E(tool.description || "")}</p></div>
            <form class="fg-stack" id="tr-form">
              ${reqKeys.length ? `<div class="fg-card"><div class="fg-hd">Inputs</div><div class="ag-form">${reqKeys.map(fieldHtml).join("")}</div></div>` : ""}
              ${optKeys.length ? `<details class="ag-more"><summary>More options (${optKeys.length}) ${I("down", "s")}</summary><div class="inner">${optKeys.map(fieldHtml).join("")}</div></details>` : ""}
              ${fgCta(tool.needs_confirmation ? "Review & run" : "Run tool", 'type="submit"')}
            </form>
            <div class="ag-trail-dark" id="tr-trail" hidden></div>
            <div id="tr-out"></div>`;
        },
        empty: { icon: "grid", title: "Tool not found", text: "Return to All tools to pick a registered tool." },
      });
    },
  });

  // System states gallery (K.state / K.skeleton)
  K.screen("states", {
    id: "P-STATES", tab: "today", bg: "horizon-motion-field",
    render: () => `
      ${fgTop("tools")}
      <div class="fg-shell">
        ${fgHead("Honest", "states.")}
        <div class="fg-stack">
          <div class="fg-card tight">
            <div class="fg-tray" role="group" aria-label="State preview">
              ${[["loading", "Loading"], ["empty", "Empty"], ["offline", "Offline"], ["error", "Error"], ["permission", "Permission"]].map(([k, l], i) =>
                `<button class="fg-pill" aria-pressed="${i === 0}" data-st="${k}">${l}</button>`).join("")}
            </div>
          </div>
          <div id="st-preview"></div>
        </div>
      </div>`,
    mount: (v) => {
      const box = v.querySelector("#st-preview");
      const draw = (k) => {
        if (k === "loading") box.innerHTML = K.skeleton(4);
        else if (k === "empty") box.innerHTML = K.state({ icon: "spark", title: "Nothing here yet", text: "Your real items appear as soon as you create or connect them.", action: "Open tools", actionAttrs: 'data-go="tools"' });
        else if (k === "offline") box.innerHTML = K.state({ icon: "shield", title: "Not connected to STEER", text: "Open this page from the STEER engine to load your own data. Nothing here is made up." });
        else if (k === "error") box.innerHTML = K.state({ icon: "close", title: "Couldn't load this", text: "The engine returned an error. Your existing data is safe.", action: "Try again", actionAttrs: 'data-go="states"' });
        else box.innerHTML = K.state({ icon: "shield", title: "Permission needed", text: "STEER asks before accessing your camera, microphone or contacts.", action: "Review privacy", actionAttrs: 'data-go="me/security"' });
      };
      draw("loading");
      v.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => {
        v.querySelectorAll("[data-st]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        draw(b.dataset.st);
      }));
    },
  });
})();
