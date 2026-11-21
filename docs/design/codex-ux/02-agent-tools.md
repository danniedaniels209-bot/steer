# Agent, approvals, tools and creation: 23 destinations

Inherit [shared controls](INTERACTION-CONTRACT.md) and [overlay IDs](OVERLAYS-AND-DECISIONS.md). Source paths below are under `engine/src/steer/`. All presentation is proposed; endpoint/tool availability must be checked on the user's actual server.

## S16 — Chat with STEER

17 November refinement: put a clear **STEER | People** segment at the top. People uses the existing S50 inbox/conversation presentation with unread counts; the Chat-tab dot represents unread people messages and clears per thread as it is read. Keep History and attachment entry within STEER. Both the explicit composer mic and **press-and-hold Chat** open S99; a normal tap still opens Chat, and keyboard users retain the explicit mic. Replace the decorative sphere with the original STEER mark signalling idle, thinking, listening, needs-you or done. Use at most one animated signal per screen; reduced motion uses a still mark and distinct static shapes. Task and draft context survive segment/tab/setup detours. The standalone HTML demonstrates these behaviors with simulated data and does not call an AI service or microphone.

Entry tab, Today Ask, a module's Ask about this, or a resumed run. Header **History → N08; Messages → S50**. Show readable user/agent turns, distinct status cards, sources and actual returned image/document/entity links. Composer has labelled text, **Attach → O14; Model → O09; Voice → S99; Send** → agent/run. Context chips can be removed before sending. An approval card says **Review action → S19**, not 'done'. A document/image opens N11; a run opens N09. Stop needs a known run ID: before the response supplies one, label local cancellation honestly and offer history inspection. Source `api/core.py`, agent runtime. Why: users can inspect the work without reading raw tool JSON.

## S19 — Approvals

Entry tab, agent/status/notification. Waiting and Recent are views of this route (S21 is a state). Each card shows the exact action, recipient/resource, channel, amount/currency where relevant, proposed content and reason. **Details** expands full arguments/result; **Edit → O13; Approve → explicit reviewed decision; Reject** optionally captures a reason; **Rules → S22; Open run → N09; Delivery → N21** when known. API `approvals/{id}/approve` can merge validated edits; never call an invented save-edit endpoint. Editing offers **Approve with changes**, with a final recap if consequences changed. Disable decisions while executing or resolved. Recent differentiates executed/rejected/failed/unknown; unknown offers Inspect outcome, not Approve again. Why: authority must remain intelligible when the agent proposes many actions.

## S22 — Autonomy rules

Entry S19/Me. Area list and the actual supported levels: off, suggest, draft, approve, act, with returned plain-language help. **Change area** opens O05-style selection; **Save** writes the area map; **Reset → O01** then autonomy reset. Explain that sending/publishing/deleting and other mandatory approvals still apply at the highest setting. Do not say explicitly asking in chat bypasses rules. Source `autonomy/api.py`, agent permission policy. Back preserves unsaved choices via O07. Why: 'more freedom' must not suggest unlimited authority.

## S71 — Message composer

Entry draft, email reply, contact, debtor reminder or content handoff. Fields: supported channel, recipient/address, subject when email, body, permitted attachments and sender identity. Show origin context (reply thread/contact/customer). **Save draft** only through the supported draft contract; **AI improve** creates a proposed revision with Keep/Discard; **Send → O01** direct confirmation, then the supported send action → N21. **Set up sender → N19/N15** returns here with draft intact; **Preview attachments → O14; Cancel → origin/O07**. Agent-created send goes through S19 instead. Unsupported channels offer Copy text/OS share only where actually possible, never pretend to deliver. Source `tools/messaging.py`, feature routes, outbound. Why: writing and transmitting are separate steps.

## S79 — Drafts

Entry Chat/tools. Filter draft/all and rows with channel, recipient and modified time. **Open → S71**; **New → S71**; **Related delivery → N21** only if present. Source core drafts list; do not add Delete, bulk send or server draft editing without a supported binding. Client-local drafts are labelled and scoped separately. Why: users recover preparation without accidentally resending.

## S82 — Scans and transcripts

Entry Chat/tools. Scans/Transcripts tabs, dated rows with source and extracted preview. **New scan → O14 → O17; Transcribe audio → O14 → transcription request; Open scan → O17; Open stored document → N11; Copy text** uses available extracted text. **Use in chat → S16** with explicit text/attachment preview. Voice transcripts are not automatically another agent turn. Source `ocr/api.py`, `voice/api.py`; raw-media retention and deletion must use actual document/file contracts. Why: review recognition before using it in a financial or learning action.

## S99 — Voice chat

Entry Today/Chat voice. Focused silver halo, live status and transcript, with **Start listening; Finish & send; Type instead → S16; Mute reply; Close → origin**. Current one-turn capture uses local native recognition when supported, otherwise bounded recording/STT. **Natural end of speech submits automatically in recognition mode. Finish & send calls stopListening(), which finishes capture and submits in recognition/recording mode; it is not Cancel.** Close/Type instead calls cancel() before returning; cancellation stops local work, while an already accepted server request may still finish. Show the relevant submission behavior before starting. Do not add another Send after the same utterance has already run. **Play/Stop reply** controls playback only; **Approvals → S19; Image/document → N11; Run → N09**. Permission denial offers Type instead/settings; interruptions cancel local capture/playback. Retry never resubmits a turn whose agent action might have completed. Sources mobile voice session/speaker, voice_chat API. Why: users can distinguish finishing an utterance from discarding it.

## N08 — Agent run history

Entry Chat. Dated goals with status and known IDs. **Row → N09; Continue conversation → S16** using permitted available context; **New chat → S16** with a fresh history. Current API lists runs, not a complete durable conversation store: do not promise all chat turns are restored or searchable. Filters apply within loaded records; refresh is read-only. Source core agent/runs. Why: recover interrupted work without rerunning it.

## N09 — Run detail

Entry history/activity/notification. Goal, mode, start/end, known steps/results and partial effects from available run/activity data. **Stop requested** calls cancel for an owned running known ID, then refreshes until confirmed; it stops before the next step, not reverses effects. **Approval → S19; Delivery → N21; Result entity → real detail; Continue → S16** with explicit new prompt. No invented GET run detail endpoint: bind to owned run list/activity until a dedicated endpoint is added. Unknown/interrupted actions show Inspect status O08. Why: progress and side effects remain honest after connection loss.

## N10 — Documents and files library

Entry Chat attachments/tools/results. Search/filter by supported type/source, filename/title rows, owner/scope and date. **Upload → O14** then document upload; **Row → N11; Create file → S74; Nearby share → S98** after selection. **Delete → O01** only for an owned document using documents delete, explaining whether independent generated-file records remain. Search uses documents search, not universal search. Source `documents/api.py`, files API. Why: generated and imported material has a common retrieval path.

## N11 — Document/file detail

Entry library/generated image/received copy. Title, type, source, size, created time, safe preview and available text. **Download** uses its actual documents-content or files-download URL; **Share → O16; Use in chat → S16; Study from this → S68; Teacher tools → S69; Convert/export → S74** with explicit selected source. **Delete → O01** requires ownership and supported entity type. Unsupported preview says Download to open; no fabricated full PDF editor. Received copy names local versus server storage. Why: users know which source will feed the next tool.

## S63 — All tools

Discovery follow-up: group by **Plan · Track money · Learn · Make · Find · Talk · Sell**, with role-relevant choices first and no engine identifiers in customer-facing group names. Show at most six capability rows per group, with explicit next-page controls. The search is focused on entry and matches all documented friendly action names and tool IDs; a result opens that action's form directly. Apply the account's live availability and authority before making a real action runnable. The Today Ask dock and Chat composer share this finder and can carry a recognized intent into a draft. See [Discovery and context](DISCOVERY-AND-CONTEXT.md).

Entry Today/Me, always reachable. Search and category tiles: **Planning → N04/N06/S42; Money → S32/S65; Learning → S34/S68/S69/N25; Create → S41/S70/S73/S74; People → S50/S46/N23; Look-ups → S64; Time → S67; Shop → S23; Customer care → S91**. An **All available tools** list reads `/v1/tools` (excluding agent-only orchestration), and opens a labelled generic form within the appropriate tool page. No separate page for each tool. Show unavailable configuration as a specific setup detour rather than a silently failing button. Why: every tool has a manual route, so using the app does not require knowing a prompt.

## S64 — Look-ups

Entry hub. Tool choices from actual feature catalogue: Weather, Currency, Holidays, Country facts, Wikipedia, Books, Research papers and DOI check. Selected tool exposes its required fields (place; amount/from/to; country/year; topic/query; DOI as appropriate) from tool schema. **Look up** runs direct read; **Clear** resets inputs with draft warning if needed; **Source link** opens the cited provider; **Use result → S16/N11/S74** only with an explicit supported creation action. Results include units/date/source and keep the inputs above. Live-data failure never becomes invented cached data. Source `api/feature_routes.py`, connector tools.

## S65 — Calculators and decisions

Entry hub/Money. Choices: Loan repayments, Savings goal, Rent or buy, Break-even, Compare options, Pros and cons, Quotation, Shift pay, Split bill. Form labels include currency, rate period, term and assumptions; exact numeric fields and limits come from tool schema. **Calculate/Compare** runs the selected tool; **Edit assumptions** returns focus to the form; **Export result → S74** only as a new reviewed export; **Create quotation → S40** with mapped values. S66 is the result state, not a new route. No actual loan application or payment action. Why: assumptions remain visible beside a financial estimate.

## S67 — Time tools

Entry hub/calendar. Choices: Time now, Convert zones, Add/subtract time, Date difference, Weekday, Countdown, Working days, Add working days, Plan backwards. Inputs use named zones and explicit dates, holiday country/calendar and working-day rules when relevant. **Calculate** runs the corresponding feature tool; **Use in task → O02** opens a filled draft; **Create event → O04** opens a filled draft. Neither saves until reviewed. Current countdown output is a calculation, not proof of an OS alarm. Why: scheduling outcomes retain timezone and local-date context.

## S68 — Student helpers

Entry hub/document/material. Tool selector: Essay coach, Homework help, STEM solver, Textbook tutor, Language practice, Lecture notes, Past-paper practice, Skill roadmap, Course tracker, Timetable and Group study. The schema-driven form shows source/topic, desired outcome, level/language and permitted options per selected tool. **Choose source → N10; Run helper** creates returned output; **Open material → N26; Decks → S34; Exam plan → S36; Shared resources → N25**. Not every tool creates a material automatically; **Save** needs an actual material/document contract. Sources feature routes/education tools. Why: users see what kind of help and source evidence they requested.

## S69 — Teacher helpers

Entry hub/document. Select Lesson plan, Worksheet, Draft marking, Parent-message draft or Grade release. **Choose source → N10; Generate** runs its schema form; **Worksheet/assignment → N29; Host quiz → S37; Gradebook → S83; Materials → N25**. Draft marking remains proposed marks until teacher review. Parent-message output opens **S71**, never sends on generation. Grade release selects the owned marking draft, optional final score and final feedback, then O01/S19 as appropriate; it approves that draft into the gradebook, not a broadcast to students. No invented full submission LMS. Why: generation and teacher authority remain distinct.

## S70 — Content helpers

Entry hub/Content Studio. Select Repurpose, Split thread, Plan calendar, Find images, Publish where configured. Fields: source text/item, platform format, tone/constraints and selected channel according to schema. **Generate** returns drafts; **Edit draft → S41; Image generation → S73; File → S74; Compose message → S71**. **Publish → O01** only for an actually available connector, with destination/account/preview. Missing publish connector yields Copy/export, not success. Source feature routes/content tools. Why: creative assistance is useful without implying every social platform is integrated.

## S40 — Templates, invoices and quotations

Entry tools/calculator. Template list and selected document form; fields derive from template placeholders, including counterparty/items/amount/currency for invoice-like output. **Choose template** loads required fields; **Fill/Create document** calls templates fill; **Preview → N11** when stored or on-page preview; **Download/export → S74** as supported; **Business profile** opens an inline editor for template profile; **Create template** uses title/body/placeholders in a sheet. No Pay invoice button or automatic delivery. Source `templates/api.py`. Why: a generated document is different from collecting funds.

## S41 — Content Studio

Entry hub/helper/product-post result. List of content items and selected editor, with body, tone, platform and available metadata. **Draft** calls content draft; **Save revision** patches selected item; **Writing voice** edits the voice profile; **Repurpose → S70; Add image → S73; Export/copy; Publish → S70 review** if supported. **Limits** shows current server content limits, not an invented scheduling subscription. Source `content/api.py`. Why: a user can refine and reuse output without losing its original draft.

## S73 — Images

Entry creation/chat. Prompt, size/aspect selector, and available model list from `/v1/images/options`; show returned license/access/free-until information rather than hardcoded 'free forever'. **Generate** submits once with progress; **Model details** expands supplied information; **History thumbnail → N11; Download** uses returned document content; **Use in content → S41; Share → O16**. Advanced steps/CFG appear only for applicable models; omit seed because source says it is ignored. A failed request retains prompt; uncertain completion first refreshes image history. Source `imagegen/api.py`, latest runtime image result support. Why: useful results remain retrievable outside the originating chat.

## S74 — File creation and export

Entry hub/document/calculation. Document/Spreadsheet/Export modes; title/format, source or table content and supported options from files API. **Choose source → N10; Preview input** reveals selected content; **Create/Export** calls the respective files action; **Result → N11; Download; Share → O16; Delete → O01** for an owned stored file. No arbitrary file-system browser or unsupported format list. Source `files/api.py`. Why: users see what will be serialized before creating a shareable artifact.

## S75 — Web search and saved material

Entry hub/research result. Search query and result rows with title, source URL and snippet; **Search** uses search API; **Open source** external browser; **Read/extract** only through the supported scraper/tool; **Save as document** only if its resulting content is stored via documents API; **Saved documents → N10; Search setup → S76**. A dedicated bookmark CRUD store is not established by this audit, so do not promise synchronized bookmarks or an invented Delete bookmark action. Why: distinguish a search result, an extracted document and a future bookmark feature.

## Generic manual-tool form (inside the tool pages)

`GET /v1/tools` supplies the available catalogue; `GET /v1/tools/{name}` supplies the schema. Render persistent human labels, descriptions, required fields, enums, units, arrays with Add/Remove row, nested groups with Add/Edit/Cancel and validation. Object/array fields need a reviewed specialized editor before customer exposure; never force ordinary users to write JSON. If that editor is absent, link the existing manual module or clearly mark the tool's manual form as unfinished.

**Run** uses `/v1/tools/{name}/run` with the exact arguments. If confirmation is required, O01 recaps the action; explicit confirmation supplies the actual confirm flag. A tool run does not silently create another approval card. Display `ok=false` as failure, regardless of HTTP success. Results use typed text/table/file/image/entity components; raw diagnostic data is optional in activity, not the primary experience. An unavailable tool is hidden from runnable choices or honestly labelled unavailable. The source appendix provides static tool declarations; actual registry membership is the runtime authority.
