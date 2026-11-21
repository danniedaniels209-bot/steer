# Reach the next useful tool

17 November 2026 discovery refinement, following the user's request to reduce hunting and repeated navigation. The [current demo](nav-demo.html) implements these interactions with local sample data. [Version two](nav-demo-v2.html) preserves the earlier refined navigation. No mobile/backend code or native integrations are implemented by this HTML.

## Tap budget and entry points

Today contains **eight direct tool shortcuts**: up to four stable user pins plus enough **For you** suggestions to fill the remaining positions. Selecting a visible shortcut opens its tool, module or Scan chooser in one navigation tap. Scrolling is permitted on small displays; pins remain stable while recommendations can change when the user returns.

Any of the **277 documented manual actions** can be reached in at most **two navigation taps** through **All tools → type the action name → select the result**. All tools focuses its finder synchronously, so activating a second search field is unnecessary. This budget excludes typing/keyboard keystrokes; browsing paginated categories can take more taps. It measures reaching the action, not completing its required fields, confirmations, permissions or setup. A missing integration, sensitive action or structured input still requires its existing review flow.

## Instant Ask finder

The Today Ask dock and the STEER composer offer matching actions immediately while typing, before any AI request. Results appear above the input and keyboard; an optional virtual keyboard in the review side panel demonstrates the geometry. Native keyboard integration remains mobile work.

- Typing **inv** prioritizes **Invoice** and **Stock / inventory**, followed by other matches. Rows have a readable name, brief description and **Open** action. Selecting a row opens its existing module destination with the action form selected; there is no intermediate engine menu.
- Typing **invoice Ada 20,000** offers a specifically labelled prefill intent. Selecting it opens S40 with Customer Ada and Amount 20000. Currency and description stay blank and required. This is deterministic UI parsing, not an AI-generated invoice or an issued financial document. Malformed trailing input does not become a zero-value invoice.
- **Use this as a chat draft** keeps the text and opens STEER for an explicit Send. It never starts the agent merely because no tool matches. Enter on Today opens the first matching tool, or a preserved chat draft if no match exists. Arrow Down moves to results and Escape dismisses them.
- The generic action preview uses the documented input fields and shows required/optional state. Invoice has a proposed human form that will compose the template payload; structured fields remain editor previews. **Review this draft** validates required values, shows a recap, then **Keep demo draft** stores it only in page memory. Production must bind schema validation, units, provider access, O01 confirmation and real results explicitly.

Every raw documented tool ID and every friendly display label was checked for discoverability. The static demo catalogue comes from TOOL-FORMS.md; production must use the account-authorized live `/v1/tools` catalogue and omit unavailable actions.

## Today: pins, recommendations and signals

**Edit shortcuts → O30** changes only the user's pins, with search, a maximum of four, Save and Cancel. **For you** fills the eight positions using one recent item, a role-relevant item, a time-relevant item and further useful choices, excluding duplicates and unavailable/admin-only shortcuts. The demo updates recent use when a tool is opened. Morning favors briefing/calendar; evening makes night work available. The review side panel changes role and time so these differences can be tested. Teacher learning opens teacher helpers S69; choosing a focus never grants roles or hides other tools.

Suggested-for-now chips derive from sample records using actual backend field names:

| Signal | Evidence and condition | One-tap destination |
| --- | --- | --- |
| Internet bill due tomorrow | Active bill with `next_due_at` within 48 hours; `amount_cents` and currency preserved | S32 bill context, with reviewed expense entry; no Pay/bank-transfer promise |
| Biology exam in three days | Revision plan `exam_date` within seven days | S36 exam context, then plan/review choices |
| Notebook stock is low | Product `stock_qty <= reorder_level` | N30 product context, then review product or prepare reorder |

The role-relevant chip is first. The demo uses a fixed 17 November sample clock and explicitly simulated records. It is not a connection to live finances or stock. When those records are absent, offer **Add your first task** and **Try a scan** instead of inventing urgency.

## Record actions carry their source

The next-action panel belongs beside the current record. Users should not copy its title, amount, thread or source text into another module. Each destination is still a draft or deliberate review, not an automatic write.

| Record | Controls | Connection and safeguard |
| --- | --- | --- |
| Purchase receipt, N11 | **Add expense; Split bill** | Expense form receives merchant/amount/currency; split form receives total and asks for people. A merchant receipt is not the same as a shop's outgoing sale receipt. |
| Email thread, N17 | **Draft reply; Make tasks; Summarise** | Uses the selected thread and source text. Existing email commitment extraction can create tasks/watchers in production, so it needs explicit review. Drafting does not send. |
| Event, S15 | **Leave-by; Remind me** | Carries event/time/place context; reminder receives the event time, and leave-by exposes travel-buffer/origin assumptions. The live leave-by tool can create watches; do not present it as a harmless ETA lookup. |
| Notes/PDF, N11 | **Flashcards; Quiz me; Summarise; Make a file** | Preserves the source. Source-to-deck/card and summary handoffs are composed UI flows, not newly invented atomic endpoints. Quiz requires a selected reviewed deck. File creation carries source text. |
| Debtor/customer ledger, S26 | **Send reminder; Record payment** | Opens a reminder draft with customer/balance context, or repayment entry with the selected customer. Require the actual received amount and payment method before recording. Recording a repayment does not move bank funds. |

Record examples can be opened from Today, Documents, Inbox and Calendar, or the review side panel. **Other pages in this area** retains the rest of the canonical module navigation. Parent Back, tab preservation, ownership, business scope and uncertain-outcome handling still apply.

## Smart Scan and backend boundaries

The visible **Scan** button opens O14's Scan-input mode, with four sample routes. O17 remains the extraction/review step. These are named modes of existing families, not additional full pages or new overlay IDs.

| Input | Suggested next action | Supported source and remaining work |
| --- | --- | --- |
| Receipt image | Review → Add expense / Split bill | `POST /v1/ocr/scan`; extraction needs an available backend. `create_expense` defaults false, while `save_to_documents` defaults true: name the document-saving choice explicitly and never infer that scanning is a read-only request. Expense creation remains deliberate. |
| Handwritten notes | Review → Flashcards / Quiz | OCR endpoint exists; classification, source handoff and source-to-deck/card composition are proposed UI behavior. |
| Barcode | Lookup → Product | `GET /v1/shop/products/lookup?barcode=...` exists. Native barcode capture is not supplied by this prototype. The demo prefills the lookup, not a fabricated live match. |
| Document image | Review → Save + summary | OCR can save a document. Saving then summarizing is a composed workflow with separate effects, not a single new endpoint or transaction. |

Selecting a sample performs no upload or OCR call. Do not manufacture success when a backend is unavailable. Native camera/file access must use its proper permission and ownership controls when implemented.

## Outside entry and empty states

The review side panel contains working simulations of a home-screen icon's **New sale / Scan / Voice / New task** quick actions. Each opens the same existing destination as in-app navigation. Native shortcut registration, routing after sign-in/check-in and actual OS gestures remain mobile implementation work.

**Share a sample photo or PDF** simulates Share-to-STEER. A receipt photo offers expense/split actions; a PDF offers flashcards, quiz, summary and file actions. The incoming artifact becomes visible context for review. No file is uploaded by the HTML, and the demo does not install an iOS share extension or Android intent handler.

**Try empty states** demonstrates Documents → Scan/Make a file/Share, Inbox → Connect inbox/Draft a message, Tasks → New task/Ask STEER, Shop → Add product/New sale, and record contexts → related source tools. Empty data should explain the next useful action rather than leave a decorative empty container. Reset restores the original demo state without affecting real data.

The new controls reuse S11/S16/S63, existing module/detail destinations, O01/O14/O17/O30 and shared states. The design inventory remains **111 active destinations, 30 overlays and 19 decision entries**. OS surfaces and review-only controls do not add mobile pages.
