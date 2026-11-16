# Antigravity flow handoff

These are planning diagrams. Mobile screens have not been built (`steer/mobile/App.tsx` renders `null`). Each PNG has a matching editable source under `src/`.

| Goal | Diagrams |
| --- | --- |
| Shop sales, credit, debt reminders, held carts, refunds, voids and shifts | [04](04-shop-sale-and-debts.png), [04b](04b-held-carts-refunds-shifts.png) |
| Shop products, prices, suppliers, batches, stocktake, online catalogue and reports | [14](14-shop-products-and-stock.png), [14b](14b-batches-stocktake-catalog.png) |
| Study decks, flashcards, quizzes, exam plans, live classroom and offline sharing | [05](05-study-and-classroom.png), [05b](05b-live-classroom-and-sharing.png) |
| Study helpers, teacher tools, gradebook and guarded grade release | [18](18-study-and-teacher-tools.png) |
| Tools hub, calculators, money decisions, free public look-ups and time tools | [19](19-calculators-lookups-time.png) |
| Money overview, expenses, receipt OCR, bank CSV import, budgets and bills | [09](09-money.png) |
| Calendar day view, clash checks, leave-now travel alerts, calendar sync and trips | [10](10-calendar-and-travel.png) |
| Content studio, writing voice, templates, documents, files, FLUX images and web saves | [12](12-writing-content-and-documents.png), [12b](12b-documents-files-images-web.png) |
| Habits streaks and job/gig/grant/tender opportunity watches | [13](13-habits-and-opportunities.png) |

Code-backed boundaries are shown explicitly in the diagrams:
- Shop customer debt reminders and PO submissions wait in `S19` Approvals when agent-initiated, or use `S72` confirmation / direct REST calls when user-tapped; real SMS and WhatsApp customer delivery for shop reminders is planned (email/Telegram or manual copy today).
- Classroom live quiz and sharing APIs (`/v1/shares`, `/s/{code}`, `/bundle`, `/import`) are built; native nearby Wi-Fi/Bluetooth peer discovery (`S38`/`S39`) requires the mobile UI layer (`planned`).
- Education helpers use checked AI validation with deterministic fallback (`education/ai_content.py`) so quiz, lesson plan, and worksheet generation still succeeds if AI is unavailable; `/v1/education/release-grades` and `/v1/content/publish` require `?confirm=true` (`428` without it -> `S72` confirm sheet).
- `/v1/calendar/accounts/{id}/watch` push registration is currently a stub (manual `/sync` works); `GET /v1/documents/{id}/content` download is queued next.

The numbered screen names (`S15`, `S18`, `S23`–`S26`, `S32`–`S47`, `S62`–`S75`, `S82`–`S90`) refer to `../CHATGPT-SCREENS-PROMPT.md`.
