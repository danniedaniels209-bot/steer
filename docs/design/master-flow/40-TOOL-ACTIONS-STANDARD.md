# Tools inside tools: the standard action set (shared by every tool)

Shared action contract for the adopted app design. Tool screens are implemented after the shared kit is ready.

## The concept (user's idea)
Every tool is a parent object. Its sub-tools and settings live inside it, one tap down, never scattered in menus.
1. Where the tool appears (Today, Chat reply, a list) it shows a **short summary** and a way in, e.g.
   "To-do list · 2 of 5 done · View" or "Trip to Abuja · 3 left to pack".
2. Opening it shows the **tool's own page**: the thing itself, editable in place, plus its **standard actions** (same
   place in every tool) and its **own extra elements** (only where they make sense).
3. Related tools are reachable from inside (a lesson plan can become a quiz; a receipt can become an expense) so the
   whole job can be finished without going back to the menu.

## Standard actions (same names, same place, in every tool where they apply)

| Action | Meaning | Backend today | Status |
|---|---|---|---|
| Save / Save draft | Keep it; drafts stay private until used | Most items save on create; message drafts: `GET /v1/drafts` + sync table `drafts`; content items have Idea/Draft status | Partly exists; generic "draft" state missing for quizzes, lesson plans, invoices: **GAP** |
| Share | Give someone a copy or a join link | Education shares: `POST /v1/shares` for deck, notes, worksheet, quiz, live quiz, assignment, project board, progress summary, exam session, lecture relay, hand-in; people messages with attachments | Exists for learning items and files; other kinds (trip, invoice, list) as a file or message: OK; native share sheet = phone |
| Send nearby | Share without internet to a paired phone | Phone `mobile/src/nearby` + `POST /v1/share/import` | Exists (phone layer) |
| Export / Print | PDF, Word or Excel | `POST /v1/files/export` kinds: quiz, lesson_plan, deck, gradebook, expenses, template_document; `POST /v1/files/document`, `/spreadsheet` | Exists for those kinds; trip, invoice list, sales, to-do list: **GAP** (or via files/document from text) |
| Ask STEER about this | Open Chat with this item attached as context | `POST /v1/agent/run` with the item ID in the goal | Exists (UI composition) |
| Remind me / Schedule | A reminder or a repeat tied to this item | `POST /v1/watchers`, `/v1/scheduler/schedules` | Exists; link back to the item: check per tool |
| Pin to Today | Keep it on Today's Pinned row | none | **GAP** (could be a phone-only preference first) |
| Duplicate | Start a new one from this one | none generic | **GAP** per tool |
| Delete | Remove it | Many tools have DELETE; some only via sync | Per tool; say "can't be undone" when true |
| Undo | Reverse the last change | Some (tasks via sync, expenses delete) | Per tool; never promise undo where none exists |

## How each tool is written up (both halves use this)

```
### Quiz
- Parent summary (where it appears): "Photosynthesis quiz · 10 questions · draft" on Study, Chat replies, Documents.
- Opens: screen ID (from SCREEN-MAP / master flow).
- Standard actions: Save draft (GAP) · Share (POST /v1/shares kind=quiz) · Send nearby · Export PDF (files/export quiz)
  · Ask STEER · Remind me · Pin (GAP) · Duplicate (GAP) · Delete (route?)
- Own extra elements: preview as student · timer · shuffle · answer key on/off · join code/QR · live class · results ·
  send to gradebook · make worksheet (POST /v1/education/quizzes/{id}/worksheet) ...
- Sub-tools (children): questions (add/edit/reorder), answer key, marking.
- Settings that belong to it: ...
- Links to other tools: lesson plan, flashcards, gradebook.
- Agent use: which tools STEER calls for this.
- GAPs: list.
```

## Split
| Part | Owner | Tools |
|---|---|---|
| A | Claude (`40-TOOL-ACTIONS-A.md`) | STEER's to-do list and your Tasks, Chat items, Approvals, Today, Reminders/watchers, Routines, Calendar and events, Habits, Trips and packing, Email threads and drafts, Messages, Calls, Contacts, Spaces, Documents and files, Templates and invoices, Content studio, Notifications, Memory |
| B | Antigravity (`40-TOOL-ACTIONS-B.md`) | Shop (sale, cart, held carts, products, stock, batches, stocktake, returns, debtors/customers, suppliers and purchase orders, promotions, shifts, labels, catalogue orders, reports, shop expenses), Money (expenses, budgets, bills, CSV import, reports, money decisions, calculators), Study and education (decks, flashcards, review, exam plan, quizzes, worksheets, lesson plans, assignments, marking, gradebook, live class and shares, student helpers), Look-ups, Time tools, Web search and saves, Customer care (tickets, knowledge, channels, insights) |
| Excluded | | Images (user decision) |
