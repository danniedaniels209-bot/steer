# STEER tools inventory

Generated from the live tool registry by `engine/scripts/tools_inventory.py` (do not edit by hand).

| | Count |
|---|---|
| Tools the STEER agent has | 295 |
| Tools people can also use themselves (Tools tab / `POST /v1/tools/{name}/run`) | 291 |
| Agent-only tools (exist only to run the agent) | 4: agent_delegate, ask_user, plan_update, skill_use |
| Tools that wait for approval before they act | 44 |

When a person uses a tool themselves there is no approval queue: their own tap is the decision, and anything
that sends, pays, publishes or deletes asks "Are you sure?" first.

## Slash commands in STEER chat

| Command | What it does |
|---|---|
| `/help` | List the commands you can use. |
| `/model [model] [--default]` | See your saved models, or switch the model for this chat (add --default to keep it). |
| `/tools [search]` | See every tool STEER can use. |
| `/skill [name] [request]` | List your skills, or use one. |
| `/skill-creator [what the skill should do]` | Create a new skill with STEER's help (you approve it before it's saved). |
| `/code [what to build]` | STEER builds a game, learning tool or small app in HTML, CSS and JavaScript, ready to open in Code studio. |
| `/new` | Start a new chat. |
| `/voice` | Talk to STEER. |
| `/<skill-name> [request]` | Run one of your saved skills |

## Customer care (6)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `support_knowledge_add` | Teach the customer-care AI a fact, FAQ answer, policy or product detail the user gave you | no | yes |
| `support_overview` | How the user's customer support is doing: conversations waiting for a person, AI resolution rate, ratings and top questions (last N days) | no | yes |
| `support_reply_customer` | Send a reply to a customer in a support conversation | yes | yes |
| `support_waiting_list` | Customer conversations waiting for a person, newest first, with the reason the AI handed over | no | yes |
| `support_channel_deliveries` | Read delivery status for a managed support workspace's channels | no | yes |
| `support_channel_status` | Read a managed support workspace's WhatsApp/Telegram channel status, without credentials | no | yes |

## Files and documents (3)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `documents_list` | List documents uploaded by the user | no | yes |
| `documents_search` | Search the user's uploaded documents (.txt, .md, and indexed PDFs) using semantic vector similarity with keyword fallback | no | yes |
| `ocr_scan` | Run OCR on an uploaded image document (by document_id) or base64 image payload, extract structured receipt/document fields (merchant, date, total, lin… | no | yes |

## Find (32)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `book_search` | Search books by title, author or subject (reading lists, textbooks, ISBN lookup) | no | yes |
| `country_info` | Facts about a country: capital, currency, languages, time zones, dial code, population | no | yes |
| `fx_convert` | Convert money between currencies using central-bank rates (ISO codes like USD, EUR, NGN, KES, GBP) | no | yes |
| `public_holidays` | Public holidays for a country (ISO 2-letter code) and year | no | yes |
| `research_papers` | Search academic papers (title, authors, year, venue, citations, open-access PDF link when available) | no | yes |
| `verify_doi` | Look up and verify a citation by DOI | no | yes |
| `weather_forecast` | Current weather and a daily forecast (up to 7 days) for a place name | no | yes |
| `wikipedia_summary` | Short encyclopedia summary of a topic, person, place or concept | no | yes |
| `opportunities_check` | Check all active watches now and return new matches (normally runs on a schedule) | no | yes |
| `opportunities_list` | List found opportunities, best matches first | no | yes |
| `opportunities_mark` | Mark an opportunity as saved, applied or dismissed | no | yes |
| `opportunities_watch_add` | Start watching for jobs, gigs, grants or business tenders that match the user | no | yes |
| `opportunities_watch_list` | List the user's opportunity watches | no | yes |
| `web_crawl` | Read several pages of ONE website (same site, up to 25 pages, polite, robots.txt respected), e.g | no | yes |
| `web_download` | Download an image (JPG, PNG, GIF, WebP) or a file (PDF, Word, Excel, CSV, text) from a link into the user's Documents | no | yes |
| `web_downloads_list` | List what the user downloaded from the web, with source links and licences | no | yes |
| `web_image_search` | Find openly licensed images (Openverse, Wikimedia Commons): diagrams, photos, maps for notes, worksheets and posts | no | yes |
| `web_page_files` | List downloadable files linked from a web page (PDF, Word, Excel, CSV, text, images): past papers, syllabuses, notes, data | no | yes |
| `web_page_images` | List the images on a web page (largest version of each, with alt text) | no | yes |
| `web_page_tables` | Read the tables on a web page as headers and rows (timetables, price lists, statistics, results) | no | yes |
| `web_read` | Fetch a web page and return its readable text (boilerplate removed), title and links | no | yes |
| `web_research` | Search the web and read the top pages in one step | no | yes |
| `web_search` | Search the web for current information | no | yes |
| `add_working_days` | The date N working days after (or before, if negative) a start date | no | yes |
| `countdown_to` | Time remaining until a target date-time | no | yes |
| `plan_backwards` | Schedule steps backwards from a deadline in working days (assignments, projects, launches, orders) | no | yes |
| `time_add` | Add or subtract days/hours/minutes/weeks to a date-time (negative values subtract) | no | yes |
| `time_convert` | Convert a date-time between time zones (meetings across countries) | no | yes |
| `time_difference` | Exact difference between two date-times (days, hours, minutes) | no | yes |
| `time_now` | Current date and time in a time zone (IANA name, e.g | no | yes |
| `weekday_of` | Weekday, ISO week number and day of year for a date | no | yes |
| `working_days_between` | Count working days between two dates, excluding weekends and the given holidays (YYYY-MM-DD) | no | yes |

## Learn (35)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `edu_assignment_plan` | Plan an assignment backwards from its deadline around calendar events | no | yes |
| `edu_course_track` | Add or update an online course / certification with module progress and weekly study reminders | no | yes |
| `edu_essay_coach` | Essay outline, structure feedback and DOI citation checks | no | yes |
| `edu_goal_create` | Create a structured learning goal (e.g | no | yes |
| `edu_goal_plan` | Get the full day-by-day study schedule, linked resources, milestone tasks, and calendar events for a learning goal | no | yes |
| `edu_goal_progress` | Check progress on a learning goal: completed tasks, overdue items, days left, completion percentage, next upcoming task, and pace status (on track or … | no | yes |
| `edu_goal_replan` | Re-plan a learning goal when tasks are missed or overdue | no | yes |
| `edu_grade_release` | Release a marked grade into the gradebook | yes | yes |
| `edu_gradebook_record` | Record attendance and/or a grade for a student | no | yes |
| `edu_group_study` | Start a group study circle (shared deck) or a group project board with tasks split between members | no | yes |
| `edu_homework_helper` | Help with homework by guiding, not giving the answer | no | yes |
| `edu_language` | Language learning: vocabulary deck from text or pairs, pronunciation score from a transcript, translation | no | yes |
| `edu_lecture_capture` | Turn a lecture (transcript text or an uploaded audio/document id) into notes, key terms, review questions and a study deck | no | yes |
| `edu_lesson_plan` | Create a lesson plan: objectives, timed activities and materials | no | yes |
| `edu_marking_draft` | Draft rubric-based marking feedback and a suggested score for the teacher to review | no | yes |
| `edu_parent_message_draft` | Draft a progress message to a student's parent into message drafts | no | yes |
| `edu_past_paper` | Create a timed mock from a past paper, or mark answers for an existing mock and add weak topics to a study deck | no | yes |
| `edu_quiz_create` | Build a quiz (mcq, true_false, fill_blank, matching, ordering, short_answer, image_based) from notes, a document or an OCR scan | no | yes |
| `edu_quiz_export_worksheet` | Export a quiz to a printable worksheet (optionally with answer key) via templates | no | yes |
| `edu_quiz_mark` | Mark answers for a quiz | no | yes |
| `edu_research_citations` | Search academic papers and return a citation list in APA, MLA or Harvard (formatted by code) | no | yes |
| `edu_share_create` | Share a deck, notes, worksheet, quiz, live quiz, assignment, project board, read-only progress summary, exam, lecture relay or hand-in | no | yes |
| `edu_share_state` | Get the live state of a share by code: leaderboard, per-question stats, group weak-topic heat map, submissions | no | yes |
| `edu_skill_roadmap` | Create a week-by-week roadmap for learning a trade or tool, with a habit check-in | no | yes |
| `edu_stem_solve` | Solve a maths/science calculation step by step with an exact computed answer | no | yes |
| `edu_textbook_tutor` | Explain a question about an uploaded chapter at a chosen level, with practice problems | no | yes |
| `edu_timetable_slot` | Schedule a lesson or cover slot on the calendar | no | yes |
| `edu_worksheet` | Generate a differentiated worksheet (foundation, core, extension) with an answer key | no | yes |
| `edu_youtube_transcript` | Fetch public captions and timestamped transcript for a YouTube video URL | no | yes |
| `study_add_card` | Add a new flashcard to a study deck | no | yes |
| `study_create_deck` | Create a study flashcard deck, optionally linked to a subject and target exam date | no | yes |
| `study_create_revision_plan` | Build a day-by-day spaced exam revision schedule leading up to an exam date | no | yes |
| `study_due_cards` | List flashcards that are due for spaced-repetition review | no | yes |
| `study_generate_quiz` | Generate and save practice quiz questions from raw study notes | no | yes |
| `study_review_card` | Record an SM-2 flashcard review grade (0=blackout  | no | yes |

## Make (23)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `content_draft` | Write content in the user's voice and save it as a draft: social posts, captions, video scripts, blog posts, newsletters, product listings, ads, bios | no | yes |
| `content_find_images` | Find free, openly licensed photos for a post (Openverse by default | no | yes |
| `content_list` | List the user's content items (drafts, approved, scheduled, published) | no | yes |
| `content_plan_calendar` | Plan a posting calendar: rotating topics across weekdays and platforms for 1-12 weeks | no | yes |
| `content_publish` | Publish an approved content item | yes | yes |
| `content_repurpose` | Rewrite an existing content item for other platforms, keeping its facts | no | yes |
| `content_split_thread` | Split long text into numbered parts that fit a per-post character limit (default 280 for X) | no | yes |
| `content_update` | Edit a content item's body, title or hashtags, or mark it approved or discarded | no | yes |
| `content_voice_get` | The user's saved writing voice (tone, audience, phrases to use/avoid, samples) | no | yes |
| `content_voice_update` | Update the user's writing voice from what they told you, or add an approved sample of their writing | no | yes |
| `files_create_document` | Create a real PDF or Word (.docx) file: notes, study guides, essays, letters, reports, worksheets, exam papers, handouts | no | yes |
| `files_create_spreadsheet` | Create a real Excel (.xlsx) file with one or more sheets: tables of data, budgets, gradebooks, timetables, comparison tables, data pulled from web pag… | no | yes |
| `files_export` | Turn something the user already has into a file: quiz (exam paper, answers separate/inline/none), lesson_plan, deck (flashcards | no | yes |
| `files_list` | List the PDF, Word and Excel files STEER has made for the user, newest first | no | yes |
| `image_generate` | Create a new image from a description (FLUX on NVIDIA by default | no | yes |
| `images_list` | List the images STEER has generated for the user, newest first (each is also saved in Documents) | no | yes |
| `images_options` | Check which image generation models and sizes this user can use right now, along with licences | no | yes |
| `documents_generated_list` | List documents previously generated from templates | no | yes |
| `profile_get` | The user's saved profile used to pre-fill documents (name, business, address, phone, email, bank details) | no | yes |
| `profile_update` | Save or update the user's profile with facts the user gave you | no | yes |
| `templates_fill` | Fill a template (by id or name) with values plus the user's saved profile, producing a finished markdown document | no | yes |
| `templates_list` | List document templates: built-in Quotation, Invoice, Formal letter, Meeting notes, CV, Site report, plus the user's own | no | yes |
| `templates_save` | Save a reusable template for the user | no | yes |

## Money (12)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `decide_compare` | Rank options against weighted criteria (jobs, purchases, suppliers, schools, apartments) | no | yes |
| `decide_pros_cons` | Weigh pros and cons (weight 1-5 each) into a lean and a confidence | no | yes |
| `money_break_even` | Units needed to cover fixed costs given unit price and unit cost (small business, side hustle, events) | no | yes |
| `money_loan_schedule` | Monthly payment, total interest and a sample repayment schedule for a loan | no | yes |
| `money_rent_vs_buy` | Rough cash comparison of renting versus buying over a number of years | no | yes |
| `money_savings_goal` | How much to save per month and week to reach a target by a deadline, optionally with interest | no | yes |
| `finance_add_expense` | Record an expense or income transaction in exact integer cents | no | yes |
| `finance_add_recurring_bill` | Track a recurring subscription or bill with its cadence and next due date | no | yes |
| `finance_delete_expense` | Delete a recorded expense or income entry by ID | yes | yes |
| `finance_list_expenses` | List recorded expenses and income transactions | no | yes |
| `finance_monthly_report` | Compute exact deterministic monthly totals, category breakdown, budget utilization, and recurring cost estimate | no | yes |
| `finance_set_budget` | Set or update a monthly spending budget for a category (or '__total__' for overall spending) | no | yes |

## Other (6)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `webcode_check` | Check files before saving: only HTML/CSS/JS, has index.html, no internet resources, within size limits | no | yes |
| `webcode_create` | Build a new web project for the person (a game, an educational/learning tool or a small app) using ONLY HTML, CSS and JavaScript | no | yes |
| `webcode_delete` | Delete a web project | yes | yes |
| `webcode_get` | Get a web project's files (to read or improve them) | no | yes |
| `webcode_list` | List the person's web projects (games, learning tools, apps) | no | yes |
| `webcode_update` | Change an existing web project: add or replace files (only .html, .css, .js), remove files, or rename it | no | yes |

## Plan (38)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `briefing_generate` | Generate a fresh morning briefing or evening wrap-up from current tasks, approvals, alerts, and memories | no | yes |
| `briefing_latest` | Fetch the user's most recent morning briefing or evening wrap-up | no | yes |
| `calendar_add` | Add an event to the user's own local calendar (supports cron or RRULE recurrence and leave-now lead time) | no | yes |
| `calendar_detect_conflicts` | Check whether a proposed [start_at, end_at) slot conflicts with existing busy events | no | yes |
| `calendar_external_add` | Create an event on a connected external calendar (Google Calendar / Microsoft Graph) | yes | yes |
| `calendar_find_free` | Find free time windows of at least min_duration_minutes inside a date/time range | no | yes |
| `calendar_list` | List unified calendar events (local and synced external events, including recurring occurrences) in a time range | no | yes |
| `habits_add` | Create a new daily or weekly habit with target completions per period and optional reminder hour | no | yes |
| `habits_checkin` | Send check-in notification reminders for active habits still remaining in the current period | no | yes |
| `habits_list` | List the user's tracked habits and their current/longest streaks | no | yes |
| `habits_log` | Log a completion for a habit (by habit ID or exact title) and recalculate current/longest streaks | no | yes |
| `habits_stats` | Get completion progress for the current day/week and overall habit streak statistics | no | yes |
| `nightshift_config_update` | Update overnight orchestrator config (enabled, timezone, quiet window hours, budgets, RPM cap, focus areas) | no | yes |
| `nightshift_report_get` | Get the morning nightshift activity report (tasks completed, AI calls vs budget, approvals queued, morning questions) | no | yes |
| `nightshift_status_get` | Get the user's nightshift settings, timezone window status, and whether overnight quiet hours are currently active | no | yes |
| `nightshift_task_queue` | Queue a safe preparation task to run overnight inside tonight's resumable nightshift cycle | no | yes |
| `scheduler_create_cron` | Create a recurring cron schedule in the user's time zone | no | yes |
| `scheduler_delete_schedule` | Delete a recurring cron schedule by ID | no | yes |
| `scheduler_enqueue_job` | Enqueue a one-off background or interactive job on the persistent queue | no | yes |
| `scheduler_list_schedules` | List the user's recurring cron schedules | no | yes |
| `calc_quotation` | Calculate a quotation or invoice total from line items, with optional discount and tax percentages | no | yes |
| `calc_shift_pay` | Calculate gross and net pay from worked shifts, an hourly rate, optional overtime rules and deductions | no | yes |
| `calc_split_expense` | Split a shared expense between people, with optional unequal shares and amounts already paid | no | yes |
| `message_draft` | Save a draft message (email, sms, telegram or note) for the user to review | no | yes |
| `message_send` | Send a saved draft | yes | yes |
| `tasks_add` | Add a task or reminder for the user | no | yes |
| `tasks_complete` | Mark a task as done | no | yes |
| `tasks_list` | List the user's tasks | no | yes |
| `travel_itinerary_add` | Add a flight, train, hotel, meeting, or activity to a trip itinerary and optionally mirror it to calendar | no | yes |
| `travel_leave_now_check` | Check upcoming calendar events with locations, estimate travel time, create watch rules, and fire 'leave now' alerts if due | no | yes |
| `travel_packing_update` | Add an item to a trip's packing list or mark an existing packing item packed/unpacked | no | yes |
| `travel_route` | Estimate distance and travel time between two addresses or coordinates using OpenRouteService or deterministic fallback | no | yes |
| `travel_trip_create` | Create a trip with destination, dates, weather forecast lookup, auto-generated packing list, and departure watch rule | no | yes |
| `travel_trip_list` | List the user's trips or get full details (itinerary + packing list) for a specific trip_id | no | yes |
| `watchers_create` | Create a proactive watch rule for deadlines, bills, subscription renewals, document/warranty expirations, or follow-ups | no | yes |
| `watchers_list` | List proactive watch rules or upcoming watches within N hours | no | yes |
| `watchers_resolve` | Resolve a watch rule (or roll a recurring watch forward to its next cycle) | no | yes |
| `watchers_snooze` | Snooze a watch rule until a specified ISO-8601 timestamp | no | yes |

## STEER itself (18)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `agent_delegate` | Split a bigger job into up to 4 independent sub-tasks handled by sub-agents in parallel, then combine their reports | no | no (agent only) |
| `ask_user` | Ask the person ONE question and wait for their answer, when you need something only they know or the request could mean different things that lead to … | no | no (agent only) |
| `plan_update` | Your own to-do list for the current job, shown to the person while you work | no | no (agent only) |
| `autonomy_get` | How much freedom the user has given STEER in each area (off, suggest, draft, approve, act) | no | yes |
| `memory_forget` | Delete a saved user memory by ID (or top match for a specific query) | yes | yes |
| `memory_recall` | Search the user's saved memories (facts, preferences, routines, goals, people, decisions) | no | yes |
| `memory_remember` | Save a durable fact, preference, routine, goal, person note, or past decision that the user directly stated or confirmed | no | yes |
| `notifications_list` | List notifications in the user's inbox | no | yes |
| `notifications_mark_read` | Mark a specific notification as read or unread | no | yes |
| `notifications_send` | Send a notification to the user's inbox | no | yes |
| `questions_answer` | Record an answer to a pending question, save it to memory, and unblock paused background work | no | yes |
| `questions_ask` | Queue an ambiguous decision or missing preference as a morning question instead of guessing overnight | no | yes |
| `questions_dismiss` | Dismiss a pending question that no longer needs an answer | no | yes |
| `questions_pending_list` | List questions waiting for the user's answer (or answered/dismissed/all) | no | yes |
| `skill_create` | Save a new skill for the person (needs their approval): a short lowercase name with hyphens (becomes /name), a title, a one-line description of WHEN t… | yes | yes |
| `skill_list` | List the person's saved skills (name, description, enabled) | no | yes |
| `skill_update` | Change a saved skill (needs approval): any of name, title, description, instructions, tools, enabled | yes | yes |
| `skill_use` | Load a saved skill's full instructions by name, then follow them for the current request | no | no (agent only) |

## Sell (64)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `shop_batch_stock_in` | Record an inventory lot/batch with optional expiry date (FEFO) and stock_in movement | no | yes |
| `shop_batches_expiring_list` | List open inventory lot batches sorted by earliest expiry date | no | yes |
| `shop_cart_cancel` | Cancel an open held cart without recording a sale | no | yes |
| `shop_cart_hold` | Park/hold a counter cart or layaway deposit to resume later | no | yes |
| `shop_cart_resume` | Convert a held/parked cart (applying any deposit) into a completed POS sale | no | yes |
| `shop_carts_list` | List held/parked carts and layaway deposits | no | yes |
| `shop_catalog_order_cancel` | Cancel a pending customer catalog order request | no | yes |
| `shop_catalog_order_create` | Log an incoming customer order request from a published catalog/listing | no | yes |
| `shop_catalog_order_fulfill` | Fulfill a pending catalog order request into a ShopCustomer + completed ShopSale | no | yes |
| `shop_catalog_orders_list` | List incoming customer catalog order requests (pending, fulfilled, cancelled) | no | yes |
| `shop_credit_payment` | Record a customer's repayment toward their credit balance and log payment method | no | yes |
| `shop_csv_import` | Bulk import/upsert products from CSV text (columns: name, sku, barcode, category, unit, cost/cost_cents, price/unit_price_cents, stock_qty, reorder_le… | no | yes |
| `shop_customer_history_get` | Get a customer's purchases, total spent, and credit payment history | no | yes |
| `shop_customer_upsert` | Add or update a shop customer (credit limit, pricing tier, contact link, phone/email) | no | yes |
| `shop_customers_list` | List shop customers filtered by query, tier (retail/wholesale/vip), or credit balance | no | yes |
| `shop_debtors_list` | List shop customers who owe a credit balance (optionally overdue only) | no | yes |
| `shop_expense_record` | Record a shop expense and log it in steer.finance | no | yes |
| `shop_expenses_list` | List recorded shop operating/inventory expenses with total amount | no | yes |
| `shop_export_report` | Export shop catalog or sales ledger as CSV text | no | yes |
| `shop_inventory_report` | Get stock valuation, retail value, top sellers, dead stock, category margin summary, and expiring/expired batches | no | yes |
| `shop_item_delete` | Delete/deactivate a shop product, customer, or supplier | yes | yes |
| `shop_labels_get` | Generate printable shelf price & barcode labels for selected products or a category | no | yes |
| `shop_listing_publish` | Publish a public promotional listing / shoppable catalog share card | yes | yes |
| `shop_message_draft` | Draft a customer payment reminder or supplier restock inquiry without sending it (sending requires approval) | no | yes |
| `shop_message_send` | Send a drafted or new reminder/inquiry message to a customer or supplier | yes | yes |
| `shop_po_draft` | Create a draft purchase order for a supplier (submitting to supplier requires approval) | no | yes |
| `shop_po_list` | List purchase orders filtered by status or supplier | no | yes |
| `shop_po_receive` | Mark a purchase order as received (or partially received with batch/expiry and damaged qty), restock products, and optionally record finance expense | no | yes |
| `shop_po_submit` | Submit a draft purchase order externally to a supplier | yes | yes |
| `shop_po_update` | Edit items or notes on an existing draft purchase order | no | yes |
| `shop_price_change` | Change a product's retail price and record audit history | yes | yes |
| `shop_product_lookup` | Look up a shop product by fuzzy name/alias, SKU, or exact barcode | no | yes |
| `shop_product_post_draft` | Draft a promotional post caption and poster card for one product without publishing | no | yes |
| `shop_product_upsert` | Add a new product or update catalog metadata (SKU, barcode, category, unit, description, image, packs, variants, wholesale tiers, reorder_level) | no | yes |
| `shop_products_list` | List shop products filtered by category, stock status (in_stock/low_stock/out_of_stock), search query, and sort order | no | yes |
| `shop_profile_get` | Get shop profile settings: shop name, currency, tax rate (bps), low-stock/credit defaults, opening hours, support contact | no | yes |
| `shop_profile_update` | Update shop profile (shop_name, currency, tax_rate_bps, low_stock_default, overdue_credit_days, opening_hours, address, support_phone, support_email) | no | yes |
| `shop_promotion_create` | Create a promotional discount (pct_off, amount_off, bundle, bogo) with optional coupon code, min_spend, auto_apply, and date window | no | yes |
| `shop_promotion_toggle` | Activate or deactivate an existing promotion | no | yes |
| `shop_promotions_list` | List shop promotions filtered by active status and expiration | no | yes |
| `shop_receipt_stock_in` | Ingest a supplier receipt (via OCR scan ID, receipt_text, or line items) into inventory stock and link a shop/finance expense | no | yes |
| `shop_reorder_drafts_create` | Create supplier-grouped draft purchase orders for low/out-of-stock items (subtracts open POs | no | yes |
| `shop_reorder_plan_preview` | Preview supplier-grouped reorder plan for low/out-of-stock products, subtracting open PO quantities | no | yes |
| `shop_returns_list` | List sale refunds, exchanges, and void records | no | yes |
| `shop_sale_get` | Get complete detail for one sale (by ID or sale_number) including customer, returns, and balance due | no | yes |
| `shop_sale_receipt_get` | Render formatted thermal plain-text and Markdown receipt for a sale | no | yes |
| `shop_sale_record` | Record a POS sale (supports variants, packs, wholesale tiers, coupon promo_code, auto-apply promos, tax, split/credit payment, and FEFO batches) | no | yes |
| `shop_sale_refund` | Process a partial or full refund (or exchange) for a sale, restocking items and updating credit/shift | yes | yes |
| `shop_sale_void` | Void an un-refunded sale completely, restoring stock, batches, credit, and open shift | yes | yes |
| `shop_sales_list` | List and search historical POS sales by date range, status, customer, payment method, or query | no | yes |
| `shop_sales_report` | Get daily, weekly, monthly, yearly, or custom date-range sales, refunds, COGS, expenses, net profit, payment breakdown, and time series | no | yes |
| `shop_shift_close` | Close the active register shift, compare counted closing cash vs expected cash, and compute EOD variance | no | yes |
| `shop_shift_open` | Open a register shift with an opening cash float | no | yes |
| `shop_stock_move` | Record a stock movement (stock_in, sale, adjustment, return, waste) with exact Decimal quantity delta and optional batch/expiry | no | yes |
| `shop_stock_movements_list` | Inspect stock movement audit log filtered by product, movement_type, or date range | no | yes |
| `shop_stocktake_record` | Record a physical stocktake / cycle count, compute variance, and post inventory adjustments | no | yes |
| `shop_stocktakes_list` | List past physical stocktake/cycle count records and variances | no | yes |
| `shop_supplier_upsert` | Add or update a supplier with contact details and lead time | no | yes |
| `shop_suppliers_list` | List shop suppliers, optionally filtered by query | no | yes |
| `shop_support_availability_lookup` | Read-only customer-support lookup of product availability and public retail price (no wholesale cost or supplier data) | no | yes |
| `shop_support_hours_get` | Read-only shop opening hours and support contact details | no | yes |
| `shop_support_order_status` | Verified read-only lookup of a customer order status using exact order_number + matching customer_contact (phone or email) | no | yes |
| `shop_today_summary` | Get today's live shop KPIs: revenue, gross profit, margin %, sales count, low-stock count, overdue debtors, and active shift | no | yes |
| `shop_watchers_check` | Evaluate low-stock and overdue-credit watchers now and emit alert notifications if needed | no | yes |

## Talk (58)

| Tool | What it does | Needs approval | You can use it directly |
|---|---|---|---|
| `contacts_add` | Add or update a contact with roles, channels, birthday (YYYY-MM-DD or --MM-DD), cadence_weeks, notes, and memory link | no | yes |
| `contacts_find` | Search the user's contacts by name, role, channel, email, or notes, plus related person memories | no | yes |
| `contacts_log_interaction` | Log a conversation or meeting with a contact (updates last_contact_at, resets reconnect watcher, links to memory) | no | yes |
| `email_draft_reply` | Draft an email reply and save it to message_drafts (never sends automatically | no | yes |
| `email_extract_commitments` | Extract deadlines and commitments from an email message or thread into user tasks and watchers | no | yes |
| `email_fetch_recent` | Fetch/list recent synced emails (metadata and AI summaries only by default | no | yes |
| `email_find_followups` | Detect email threads with no reply after N days and create follow-up watchers | no | yes |
| `email_summarize_thread` | Summarize an email thread via the background LLM route and extract any deadlines or commitments | no | yes |
| `inbound_address` | Show your existing STEER forwarding address and processing status | no | yes |
| `inbound_delete` | Delete a forwarded email after approval | yes | yes |
| `inbound_message` | Read one forwarded email's stored metadata, document references and processing result | no | yes |
| `inbound_messages` | List your forwarded incoming email and processing results | no | yes |
| `inbound_search` | Search your forwarded incoming email by subject or sender (not encrypted raw bodies) | no | yes |
| `outbound_cancel` | Cancel a still-pending delivery after approval | yes | yes |
| `outbound_deliveries` | List your real email/Telegram delivery queue and outcomes | no | yes |
| `outbound_delivery` | Check a delivery's real pending/sent/failed/unknown outcome | no | yes |
| `nearby_copies` | List your received nearby share copies and their server import state | no | yes |
| `nearby_copy_status` | Inspect one of your received nearby copies, imported documents and classroom items | no | yes |
| `nearby_status` | Show your enrolled nearby devices and supported sharing types | no | yes |
| `people_add_steer` | Add STEER to a group after approval (group admins only) | yes | yes |
| `people_block` | Block a person, ending affected calls, after approval | yes | yes |
| `people_blocks` | List people blocked by the current user | no | yes |
| `people_call_end` | End, cancel or decline a call after approval | yes | yes |
| `people_call_start` | After approval, ask the phone to call one or more connected STEER users by STEER ID, handle, or an existing conversation | yes | yes |
| `people_call_status` | Check a call's actual ringing/active/ended status | no | yes |
| `people_calls` | List your call history in a conversation | no | yes |
| `people_connection_decide` | Accept, decline, cancel or remove a connection after approval | yes | yes |
| `people_connection_request` | Send a connection request after approval | yes | yes |
| `people_connections` | List accepted connections or incoming/outgoing pending requests | no | yes |
| `people_conversation` | Read a conversation's details and members | no | yes |
| `people_conversation_create` | Create a direct conversation or group after approval | yes | yes |
| `people_conversations` | List your conversations or message requests | no | yes |
| `people_invite` | Invite someone to a group or create an invite link after approval | yes | yes |
| `people_invite_accept` | Accept a group invitation addressed to you after approval | yes | yes |
| `people_invite_revoke` | Revoke a group invitation after approval (group admins only) | yes | yes |
| `people_invites` | List invitations addressed to you | no | yes |
| `people_leave` | Leave a conversation after approval | yes | yes |
| `people_member_remove` | Remove a group member and revoke their calls after approval | yes | yes |
| `people_member_role` | Change a group member role after approval (group admins only) | yes | yes |
| `people_message_delete` | Delete your own STEER message after approval | yes | yes |
| `people_message_edit` | Edit your own STEER message after approval | yes | yes |
| `people_message_react` | Add or remove your reaction to a visible message after approval | yes | yes |
| `people_message_request_decide` | Accept or decline a message request after approval | yes | yes |
| `people_message_send` | Send a STEER conversation message after approval | yes | yes |
| `people_messages` | Read messages in a conversation you belong to | no | yes |
| `people_mute` | Mute or unmute your conversation notifications | no | yes |
| `people_owner_transfer` | Transfer group ownership after approval | yes | yes |
| `people_receipt` | Mark conversation messages delivered or read after approval | yes | yes |
| `people_report` | Report abuse to STEER after approval | yes | yes |
| `people_search` | Search discoverable STEER people by handle, respecting privacy and blocks | no | yes |
| `people_unblock` | Unblock a person after approval | yes | yes |
| `spaces_item_create` | Add a shared task/chore/grocery/bill after approval | yes | yes |
| `spaces_item_delete` | Delete a shared item after approval | yes | yes |
| `spaces_item_update` | Edit selected shared item fields after approval | yes | yes |
| `spaces_items_list` | Read shared tasks, chores, groceries or bills in a space this user belongs to | no | yes |
| `spaces_list` | List the teams/families this user belongs to | no | yes |
| `telegram_link_status` | Show your verified personal Telegram links and bot availability, without exposing bot tokens | no | yes |
| `voice_transcribe` | Transcribe an uploaded audio document (by document_id) using local faster-whisper or gateway audio model fallback | no | yes |
