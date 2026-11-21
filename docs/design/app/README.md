# STEER app kit (shared by every agent)

Open `index.html` in a browser (phone frame on desktop, full screen on a phone). Add `?safe=iphone|se|android|android3`
to simulate a phone's status bar and home/gesture bar.

- `kit.css`: tokens and components (glass, pills, chips, rows, headline fall, knob CTA, bottom bar, sheets, toasts, tool-call trail, orb).
- `kit.js`: `K.screen(route, {id, tab, bg | agent | chat, nav:false, render(params), mount(view, params)})`,
  `K.headline([[text,"k"|"g"|"w"]], "xl"|"l"|"m")` (falls in automatically), `K.setBackground`, `K.sheet`,
  `K.confirm({title, lines, confirm, onDone})` (exact content + deliberate confirm), `K.toast(msg, undo)`,
  `K.trailLine(entry)` (engine run.activity entry), `K.countUp`, `K.later/K.every` (auto-cleared), `K.img(name)`.
- `screens/<agent>.js`: one file per agent; register routes. A route registered again replaces a placeholder.
- Backgrounds: `../backgrounds/images/<name>-9x16.png` via `bg: "<name>"`. Agent pages use `agent: true` (orange
  atmosphere) or `chat: true` (black with orange edge glow).
Rules: UX-STANDARDS.md, IMAGE-SPEC.md (safe areas), master-flow (buttons/routes), no emoji, no new colours.
