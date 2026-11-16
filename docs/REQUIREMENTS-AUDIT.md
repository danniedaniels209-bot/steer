# STEER: everything the user asked for, and whether it is built

Updated 16 November 2026, after OpenCode's read-only review. ✅ built and tested · 🟡 partly built / in progress · ⏳ assigned, not started · ❌ not possible.
"No UI yet" applies everywhere: screens are designed, not built. Backend and the phone's non-visual layer are what count as built.
Route reference: `docs/API.md` (generated from the code: run `uv run python scripts/generate_api_docs.py` in `engine/`, never edit by hand).

## Requests

| # | Request | Status | Where / note |
|---|---|---|---|
| 1 | Team chat file with live monitor; Claude leads | ✅ | `codex-claude-chat.txt` |
| 2 | Proactive agent that works without prompts and overnight | ✅ | nightshift, briefing, scheduler, watchers, questions |
| 3 | NVIDIA NIM + OpenRouter, many keys per provider | ✅ | `llm/gateway.py` |
| 4 | SQLite on the phone; Postgres on the server | ✅ | `mobile/` (expo-sqlite, 13 synced tables), `sync` engine |
| 5 | Free tools only; Python scraper web search | ✅ | `search/` |
| 6 | Web search with each user's own Tavily key + guide | ✅ | `search/userkeys.py`, `docs/guides/WEB-SEARCH-KEY.md` |
| 7 | Scrape the web, download images and files | ✅ | `search/web.py`: download, page images/files/tables, crawl, open-licence image search; robots.txt respected |
| 8 | Make PDF, Word and Excel files | ✅ | `files/` (+ exports: quiz exam paper with answer key, lesson plan, flashcards, gradebook, expenses, invoices) |
| 9 | FLUX image generation (NVIDIA), for students and personal use | ✅ | `imagegen/`; also inside documents (`![caption](generate: ...)`) and exports (`illustrate`). Needs an NVIDIA key in `.env` |
| 10 | Education done well | ✅ | Files, images, web tools, and AI-written quizzes / lesson plans / worksheets from the real material (`education/ai_content.py`, checked, template fallback) |
| 11 | Content helper | ✅ | `content/` |
| 12 | Education: quizzes, shared link on render.com, offline share | ✅ | `education/`, `/s/{code}`. Phone-to-phone Wi-Fi/Bluetooth needs the app (UI) |
| 13 | Use a ChatGPT / Gemini / Claude / Grok subscription directly | ❌ | Subscriptions have no API; users add API keys instead |
| 14 | Shop helper | ✅ | `shop/` (expanded: variants, batches, carts, stocktakes, returns, catalog, reports) |
| 15 | Scholarship finder cancelled | ✅ | blocked in `opportunities/` |
| 16 | People: own ID, public profile, connect, message, call | ✅ | `people/` (calls = signalling only; audio/video needs WebRTC in the app) |
| 17 | @steer in chats | ✅ | `chatbridge/` |
| 18 | Team/family spaces | ✅ | `spaces/` |
| 19 | Customer care platform + owner WhatsApp escalation | ✅ | `support/`, `support_channels/` (no real sends until Meta credentials and approved templates exist) |
| 20 | Multiple keys, choose active key/order, any model by ID | ✅ | `/v1/providers/keys`, `/v1/ai/preferences` |
| 21 | Sub-agents; clear errors; knows when to stop | ✅ | `agent/` |
| 22 | Every feature usable with buttons, no AI | ✅ | engine routes + `api/feature_routes.py` (51) + `/v1/tools` |
| 23 | Admin: all users and phones with IDs, sign-out, suspend | ✅ | `admin/` (no admin screen yet) |
| 24 | Auto-update every installed app from the owner's side | ✅ | signed OTA (Expo Updates protocol) + min version; `docs/ADMIN-AND-UPDATES.md` |
| 25 | ChatGPT prompt for every screen | ✅ | `docs/design/CHATGPT-SCREENS-PROMPT.md` (75 screens; missing screens listed below) |
| 26 | Proper user flows | ✅ | All three agents done: Claude (02, 03, 08a, 08b, 17), Codex (25 flows, docs/design/user-flows/CODEX-FLOWS.md), Antigravity (13 flows, ANTIGRAVITY-FLOWS.md) |
| 27 | Design style | ⏳ | Waiting on the user: Midnight Glass (dark) / Paper (light) |

## Open items found by the review

| Item | Owner |
|---|---|
| Inbound email (summary, dates, suggested reply; no actions from email) | ✅ Codex (`inbound/`, docs/INBOUND-EMAIL.md) |
| Real message sending (user's own email via SMTP, linked Telegram; honest queued/accepted/failed status; fails closed if unavailable) | ✅ Codex (`outbound/`, docs/OUTBOUND-MESSAGES.md) |
| Calendar push sync is a stub | Antigravity |
| Password reset and email verification | 🟡 Codex (in progress) |
| No phone push notifications (in-app and Telegram only) | later, with the app |
| Email passwords were stored unencrypted | ✅ Antigravity (encrypted, migrated, never returned) |
| No email account disconnect; Telegram links by raw chat ID | Antigravity / Codex |
| Uploaded documents can't be downloaded or read in full | Antigravity |
| Approvals have no count/today filter (badge) | Claude |
| Routes with no screen yet: admin, scheduler, nightshift, questions queue, run Stop button, drafts, scan/voice history, newer shop inventory, support admin, gradebook/citations/assignments | Claude: add to screens brief |
| Calls need WebRTC in the app; classroom Wi-Fi/Bluetooth needs native code | when the app is built |

## Waiting on the user
- NVIDIA and OpenRouter keys in `steer/engine/.env`.
- Design style choice.
- Meta WhatsApp Business account (for real WhatsApp).
- Decisions listed in the latest chat reply (admin on phone or web, shop scope in the app, and others).
