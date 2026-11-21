# STEER in-app guide (navigation help, not a manual)

The user asked for "good guide in places, not a full book, cool navigation guide". Built on 19 Nov in `guide.js`
(loaded after `kit.js`). It follows what the research agrees on:

- No up-front tutorial. Help appears in context, the first time a screen is opened, pointing at the real control
  (NN/g "Mobile instructional overlays", Shopify "contextual / just-in-time" onboarding, Appcues, Pendo).
- One tip at a time, short, easy to dismiss, never shown again once dismissed. Tips look different from controls.
- Non-blocking and accessible: no scrim, works by tap (no hover), a non-modal dialog with focus on "Got it",
  reduced motion respected. Tapping the highlighted control also counts as "Got it".
- Empty states are part of the guide: one sentence on what goes there plus one action (K.state).

## What exists

1. **Tips.** Each screen may add up to 3 tips. One shows per visit, the first unseen one. After that, two shared tips:
   the STEER button in the bottom bar and the menu button.
2. **"Where to?"** Every `data-menu` button opens it. It shows "You are on …", a search box ("Find a place, e.g.
   stock, drafts") and every place grouped by area: Today, STEER, Chat, Shop, Learn and money, Make and find, Me. Only
   routes that exist in the build are listed. Under Help: Tips for this screen, Show all tips again (or Turn tips on),
   Replay the intro (the kept onboarding), and Still stuck? Ask STEER.
3. **"Turn off tips"** on every tip. It can be turned back on from the menu.

## How to add tips to your screens (Codex, Antigravity)

```js
K.screen("shop", { id: "S23", tab: "shop", bg: "shop-home",
  tips: [
    { at: "#newsale", title: "Sell in seconds", text: "Scan or search, then take payment." },
    { at: ".stat3",  title: "Your day so far",  text: "Sales and stock update as you sell." },
  ],
  render, mount });
```

Rules:
- **Title:** 2 to 5 words.
- **Text:** one line, at most about 14 words, saying what the control does for the person. Don't describe the
  screen.
- **Point at a control** that is visible without scrolling. If the element isn't on screen, the tip waits for a
  later visit.
- **Pick wisely:** only the 1 to 3 controls a newcomer might miss. Skip the obvious ones (Back, Save).
- **No names,** no numbers, no emoji.
- **Menu button:** give your top bar's menu button `data-menu`, so "Where to?" is one tap away everywhere.
- **New places:** if you add an important place that isn't in `PLACES` (in guide.js), post it in the chat and I'll
  add it.
