# STEER: prompts for generating every app screen with ChatGPT

For the current page count, grouped navigation and additional setup/recovery pages, use [SCREEN-MAP.md](SCREEN-MAP.md). The 99 numbered entries here include sheets, state variants and external surfaces. They are mockup descriptions; implementation boundaries and corrected recovery paths are documented in the [reviewed flow index](user-flows/CODEX-FLOWS.md).

How to use
1. Start a new ChatGPT chat. Paste **PART A (master brief)** first and send it. Wait for "Ready".
2. Then paste ONE screen block at a time from PART C ("Screen 1", "Screen 2"…). One image per message keeps quality high.
3. If text in an image comes out garbled, reply: "Regenerate the same screen. Keep layout identical. Render all text exactly as written, crisp and legible."
4. For light mode, reply after any screen: "Same screen in the Paper (light) theme from the master brief."

Everything below is the real product: every screen maps to features that exist in the STEER backend.

---

## PART A: Master brief (paste this first)

```
You are a senior mobile product designer. Generate high-fidelity iPhone app screen mockups for an app called STEER. I will send one screen at a time. Wait for my screen description before generating. Reply "Ready" now.

WHAT STEER IS
STEER is a proactive personal AI agent. It understands the user and works without being asked, including overnight while they sleep: it reads email and calendar, drafts replies, plans the day, tracks bills, stock, study and deadlines, and leaves a morning briefing. Anything consequential (sending, paying, publishing, deleting, ordering) waits in an Approvals queue for the user. The AI is optional: every feature also has its own screen with normal forms and buttons, so the user can do everything themselves by tapping, without asking STEER. It serves students, employees, freelancers, teachers, shop owners and small businesses. Businesses can also use STEER as an AI customer-care agent for their own customers.

FORMAT FOR EVERY IMAGE
- One iPhone screen, portrait, 390 x 844 points (render at 1170 x 2532 px), shown flat and straight-on, no hand, no device angle, no background scene, no extra phones.
- Include the iOS status bar (9:41, signal, battery) and the home indicator bar at the bottom.
- Real, readable UI text exactly as I write it. No lorem ipsum. No watermarks. No brand logos of other companies.

VISUAL STYLE: "Midnight Glass" (default, dark)
- Background: deep navy-black vertical gradient (#1B2A4A at top fading to #0B0F1A then #07090F). Two very soft blurred colour glows behind content: sky blue #7DD3FC and violet #A78BFA at about 15% opacity.
- Cards: frosted glass. Fill white at 7% opacity, 1px border white at 12%, background blur, corner radius 20 (hero cards 24). Soft deep shadow.
- Text: primary #EEF2FF, secondary #C7D0EA, muted #9AA6C4.
- Accent: sky blue #7DD3FC (primary buttons have dark text #07121F on the accent). Success #34D399, warning #FBBF24, danger #F87171, violet #A78BFA for "plans".
- Chips: pill shapes, tinted 14% fills of the accent colours with lighter text.
- Typography: titles in Space Grotesk SemiBold 28pt; everything else Inter. Section headers 15pt SemiBold, body 14pt, captions 12pt.
- Spacing: 22pt screen side margins, 16pt between sections, 12pt inside cards. Touch targets at least 44pt.
- Icons: thin, rounded line icons (like Lucide), 2px stroke. Never emoji.
- Mood: calm, premium, trustworthy, quiet. Not playful, not neon, no gradients on text.

LIGHT THEME: "Paper" (only when I ask)
- Background warm off-white #F6F3EE, cards solid white with 1px #E6E1D8 border, no blur. Text #171512 / #3E3A33 / #6B655C. Accent deep green #1F6F5F with white button text. Danger #9A3B2E. Titles in Fraunces serif, body Inter.

PERSISTENT NAVIGATION (on main screens unless I say otherwise)
- Bottom tab bar, 5 tabs with line icons and labels: Today (sun), Chat (speech bubble), Approvals (check mark, with a small red count badge), Shop (shopping bag), Me (person). Active tab: white; others muted #8B97B8.
- On Today, Chat and Shop: an "Ask bar" just above the tab bar: a rounded glass pill, placeholder "Tell STEER anything…", with a round sky-blue microphone button on the right.

SAMPLE PEOPLE AND DATA (use consistently)
- User: Dan Musa, owns "Musa Prints" (a print shop), also studying part-time. Currency NGN with no symbol, written like 14,500. Time zone Africa/Lagos. Today is Saturday 14 November.
- Customers and contacts: Amara (client), Mama Tobi, Bayo, Kola (flour supplier), Chiamaka and Tunde (classmates).
```

---

## PART B: Screen list

| # | Screen | Group |
|---|---|---|
| 1 | Launch / splash | Start |
| 2 | Sign in | Start |
| 3 | Create account | Start |
| 4 | Server settings | Start |
| 5–10 | Onboarding (welcome, role, goals, quiet hours, autonomy, finished) | Start |
| 11 | Today | Main tabs |
| 12 | Today, empty first day | Main tabs |
| 13 | Morning briefing | Today |
| 14 | Notifications inbox | Today |
| 15 | Event detail with leave-by | Today |
| 16 | Chat with STEER | Main tabs |
| 17 | Chat, voice listening | Chat |
| 18 | Scan result (receipt) | Chat |
| 19 | Approvals, waiting | Main tabs |
| 20 | Edit approval sheet | Approvals |
| 21 | Approvals, recent decisions | Approvals |
| 22 | Autonomy rules | Approvals |
| 23 | Shop dashboard | Main tabs |
| 24 | Record a sale | Shop |
| 25 | Products and stock | Shop |
| 26 | Who owes me (customer credit) | Shop |
| 27 | Me / settings | Main tabs |
| 28 | My AI keys | Me |
| 29 | What STEER knows (memory) | Me |
| 30 | While you slept (activity) | Me |
| 31 | Quiet hours and notifications | Me |
| 32 | Money overview | Tools |
| 33 | Add expense | Tools |
| 34 | Study decks | Tools |
| 35 | Flashcard review | Tools |
| 36 | Exam plan | Tools |
| 37 | Live class quiz (teacher) | Classroom |
| 38 | Join with code (student) | Classroom |
| 39 | Share sheet with QR | Classroom |
| 40 | Templates and invoice | Tools |
| 41 | Content studio | Tools |
| 42 | Calendar day | Tools |
| 43 | Email inbox summary | Tools |
| 44 | Habits | Tools |
| 45 | Trip and packing | Tools |
| 46 | Contacts | Tools |
| 47 | Opportunities | Tools |
| 48 | My @ID and QR | People |
| 49 | Connections and requests | People |
| 50 | Messages list | People |
| 51 | Group chat with @steer | People |
| 52 | Incoming call | People |
| 53 | In a call | People |
| 54 | Team space | People |
| 55 | Customer care inbox | Business |
| 56 | Support conversation (ticket) | Business |
| 57 | Knowledge base | Business |
| 58 | Customer care setup and escalation | Business |
| 59 | Customer care insights | Business |
| 60 | Customer web chat (customer's phone) | Business |
| 61 | WhatsApp escalation (owner's phone) | Business |
| 62 | Offline and error states | System |
| 63 | All tools (hub) | Tools |
| 64 | Look-ups (weather, currency, holidays, facts) | Tools |
| 65 | Calculators and money decisions | Tools |
| 66 | Loan calculator (result) | Tools |
| 67 | Time tools | Tools |
| 68 | Study helpers (student) | Tools |
| 69 | Teacher tools | Tools |
| 70 | Content helpers (repurpose, thread, plan) | Tools |
| 71 | Message a contact | Tools |
| 72 | Confirm before sending | System |
| 73 | Create an image | Tools |
| 74 | Make a file (PDF / Word / Excel) | Tools |
| 75 | Save from the web (images, files, tables) | Tools |
| 76 | Web search key (Tavily) with guide | Me |
| 77 | My phones (signed-in devices) | Me |
| 78 | STEER's questions for you | Today |
| 79 | Drafts | Tools |
| 80 | Routines and scheduled jobs | Me |
| 81 | Overnight work settings | Me |
| 82 | Scans and voice notes history | Tools |
| 83 | Gradebook | Classroom |
| 84 | More shop tools (list) | Shop |
| 85 | Stock batches and expiry | Shop |
| 86 | Stocktake | Shop |
| 87 | Returns and refunds | Shop |
| 88 | Held carts | Shop |
| 89 | Online catalogue and orders | Shop |
| 90 | Shop reports (profit) | Shop |
| 91 | Customer care: choose a business | Business |
| 92 | Admin (phone): overview | Admin |
| 93 | Admin (phone): one user | Admin |
| 94 | Admin (phone): one phone | Admin |
| 95 | Admin web console (desktop) | Admin |
| 96 | Calling… (outgoing call) | People |
| 97 | Nearby: pair a phone | Nearby |
| 98 | Nearby: share without internet | Nearby |
| 99 | Voice chat with STEER | Chat |

---

## PART C: One prompt per screen (paste one at a time)

### Screen 1: Launch / splash
```
Screen 1: Launch. No tab bar, no Ask bar. Centered: a simple geometric logo mark (a stylised steering wheel made of three thin arcs) in sky blue, below it the word "STEER" in Space Grotesk 34pt, letter-spaced, and the tagline "Works while you sleep." in muted text. Soft violet and blue glows behind. A thin progress line near the bottom.
```

### Screen 2: Sign in
```
Screen 2: Sign in. No tab bar. Top: logo mark small, title "Welcome back", subtitle "Sign in to STEER". Glass card with two labelled fields: "Email" (dan@musaprints.com) and "Password" (dots, with a show/hide eye icon). Primary full-width button "Sign in". Text link "Forgot password?" in muted text with a small "Coming soon" chip. Below the card: "New here? Create account" link. At the very bottom: a small gear icon with "Server settings".
```

### Screen 3: Create account
```
Screen 3: Create account. No tab bar. Back arrow. Title "Create your account". Fields: "Your name" (Dan Musa), "Email", "Password" with a strength meter (3 of 4 bars, label "Strong"). Checkbox row "I agree to the Terms and Privacy Policy". Primary button "Create account". Footer link "Already have an account? Sign in".
```

### Screen 4: Server settings
```
Screen 4: Server settings (reachable before sign-in). Back arrow, title "Server". Glass card: field "Server address" with value "https://steer.onrender.com", a status row with a green dot "Connected · version 0.1.0". Secondary button "Test connection". Caption: "Changing the server signs you out and keeps each server's data separate." Danger-tinted text button "Reset to default".
```

### Screen 5: Onboarding, welcome
```
Screen 5: Onboarding welcome. No tab bar. Progress dots at top (1 of 10). Large title "Let's get to know you", body "10 quick questions so STEER can work for you, even while you sleep. You can change everything later." A glass card listing three icon rows: "Learns your routines", "Prepares your day overnight", "Always asks before anything important". Primary button "Start", text button "Skip for now".
```

### Screen 6: Onboarding, role
```
Screen 6: Onboarding question 2 of 10. Progress bar 20%. Question title "What do you mostly do?", helper "Pick the closest. You can add details next." A 2-column grid of selectable glass tiles with icons: Student, Employee, Business owner (selected: sky-blue border and check), Market trader, Freelancer, Teacher, Health worker, Tradesperson, Creator, Job seeker, Parent, Other. Bottom: "Back" text button and primary "Next".
```

### Screen 7: Onboarding, goals
```
Screen 7: Onboarding question 4 of 10. Title "What do you want help with most?", helper "Pick any." Multi-select chips, wrapped: Money (selected), Study (selected), Shop (selected), Clients and email, Schedule (selected), Writing content, Habits and routines, Travel, Documents and forms. Selected chips are filled sky blue with dark text. Primary "Next".
```

### Screen 8: Onboarding, quiet hours and briefing time
```
Screen 8: Onboarding question 7 of 10. Title "When should STEER stay quiet?". A glass card with a 24-hour circular dial showing a shaded arc from 22:00 to 06:00 labelled "Quiet" with a moon icon. Two time chips below: "From 22:00" and "To 06:00". Caption: "Urgent things can still reach you." Second card: "Morning briefing at" with a time picker showing 06:30. Primary "Next".
```

### Screen 9: Onboarding, autonomy preset
```
Screen 9: Onboarding question 9 of 10. Title "How much should STEER do on its own?". Three large selectable glass cards stacked:
1 "Careful" with shield icon: "Prepares everything, asks before any change."
2 "Balanced" (selected, sky-blue border, "Recommended" chip): "Does routine work alone, asks for anything important."
3 "Hands-off" with rocket icon: "Most freedom. Sending and paying still always ask you."
Caption under the cards: "You can set this per area later in Approvals › Rules." Primary "Next".
```

### Screen 10: Onboarding, finished
```
Screen 10: Onboarding finished. Big success check in a soft green glow. Title "You're all set, Dan". A glass summary card with rows and green ticks: "Remembered 8 things about you", "Quiet 22:00–06:00", "Briefing every day at 06:30", "Autonomy: Balanced", "Writing voice saved". Primary button "Go to Today". Text link "See what STEER knows".
```

### Screen 11: Today (main)
```
Screen 11: Today tab (active). Header: small muted "Saturday 14 November", title "Good morning", round avatar "D" on the right, and a bell icon with a dot left of it. Status line with a green dot: "STEER worked 6 h 12 m overnight · 9 actions · 2 need you".
Hero glass card "While you slept" with link "Full briefing": text "Rent is due Monday and your balance covers it. Two client emails got draft replies. Your 10:00 moved to 11:30, so you can sleep in." Chips: "3 drafts", "Plan for today", "Bills checked".
Section "Needs your approval" with count 2:
- Card: mail icon, "Send reply to Amara (quote follow-up)", caption "Email · drafted 02:14 · 3 lines", buttons "Approve" (primary), "Edit", and an icon-only reject "×" in red.
- Compact card: money icon, "Pay electricity bill, 14,500", "Due in 2 days · usual amount", chevron.
Section "Today": two side-by-side cards: "11:30 · Client call, Amara · Brief ready · leave by 11:05" and "Exam in 6 days · Revise: Chapter 4 · 18 cards due · 25 min".
Ask bar and tab bar at bottom (Approvals badge 2).
```

### Screen 12: Today, first day (empty)
```
Screen 12: Today tab on the first day, empty state. Header as Screen 11. Instead of the briefing card: a dashed glass card with a moon-and-stars line illustration, title "No briefing yet", text "Your first briefing arrives tomorrow at 06:30. Want one now?", primary button "Make my first briefing". Below: "Needs your approval: All clear" with a small check. "Today: Nothing scheduled. Connect your calendar" with a "Connect" chip. Ask bar and tab bar.
```

### Screen 13: Morning briefing
```
Screen 13: Morning briefing detail. Back arrow, title "Morning briefing", caption "Saturday 14 November · made 06:30". Top right: a "Listen" pill with a play icon and "1 min". Sections as glass cards:
"Top 3 today": numbered list "Call Amara at 11:30, the brief is ready", "Approve the electricity payment", "Revise Chapter 4 (25 min)".
"Money": "Spent 18,200 this week, 62% of budget" with a thin progress bar.
"Shop": "Flour runs out tomorrow. Order drafted for Kola."
"Overnight I": three ticked rows "Drafted 2 email replies", "Moved your 10:00 to 11:30", "Checked 4 bills".
Bottom: text buttons "History" and "Make a new one".
```

### Screen 14: Notifications inbox
```
Screen 14: Notifications inbox. Back arrow, title "Inbox", top-right text button "Mark all read". Segmented control "All · Unread 3". List grouped "Today" and "Earlier": rows with an icon tile, title, one-line text, time on the right, unread rows have a sky-blue dot: "Amara replied" / "Flour is low: 2 bags left" / "Weekly money summary ready" / "Chiamaka joined your study circle". A held-notifications banner at top: moon icon "3 notifications held during quiet hours".
```

### Screen 15: Event detail with leave-by
```
Screen 15: Event detail. Back arrow. Title "Client call, Amara", caption "Today 11:30 – 12:15 · Musa Prints office". Glass card "Brief from STEER": three bullets of what to discuss, link "Open quote". Card "Getting there": a small stylised map strip with a route line, "Leave by 11:05 · 22 min drive", chips "Weather: light rain" and "Traffic: normal", button "Remind me at 10:55". Card "People": avatar Amara with "Last spoke 3 days ago". Bottom buttons: "Reschedule" and "Cancel event" (red text).
```

### Screen 16: Chat with STEER
```
Screen 16: Chat tab (active). Title "Ask STEER", caption "Chat · voice or text", top-right pill with green dot "Your key · Gemini".
User bubble (right, sky-blue tinted glass): "Sold 3 of the blue banners at 7,500 each, gave Mama Tobi 10% off, she paid half by transfer."
STEER reply card (left): small sparkle avatar and "STEER · used 3 tools". Text: "Recorded. Mama Tobi still owes 10,125. I'll remind you on Friday if it's not settled." Inner receipt card: rows "Sale · 3 × Blue banner 22,500", "Discount 10% −2,250" in red, "Paid by transfer 10,125" in green, divider, bold "Owed by Mama Tobi 10,125". Chips: "shop_record_sale", "shop_record_credit", amber chip "Blue banners: 4 left".
Suggestion chips row: "Reorder blue banners", "Today's sales", "Who owes me?".
Ask bar with placeholder "Listening… say what happened", tab bar.
```

### Screen 17: Chat, voice listening
```
Screen 17: Chat while recording voice. Same as Screen 16 but dimmed, with a bottom sheet: large pulsing sky-blue circle with a microphone, live waveform, transcript text appearing: "Remind me to call Kola tomorrow at nine about the flour order", timer "0:07", buttons "Cancel" and "Send".
```

### Screen 18: Scan result (receipt)
```
Screen 18: Receipt scan result. Back arrow, title "Scanned receipt". Top: a photo thumbnail of a paper receipt (slightly angled, real-looking). Glass card "What I found": rows "Merchant: Kola Foods", "Date: 13 Nov 2026", "Total: 46,000", and line items "Flour 10 bags × 4,600". Category chip "Shop supplies". Toggle "Also add 10 bags to stock" (on). Buttons "Save expense" (primary) and "Edit".
```

### Screen 19: Approvals, waiting
```
Screen 19: Approvals tab (active, badge 3). Caption "Nothing happens until you say yes", title "Approvals". Segmented control: "Waiting · 3" (selected), "Recent", "Rules".
Card 1: mail icon, "Send reply to Amara", caption "Email · drafted 02:14 overnight", chip "Email". Quoted draft in an inner card: "Hi Amara, thanks for your patience. The revised quote is attached with the 10% discount we discussed. Happy to start Monday…". Info row: "Why: she asked for the quote on Tuesday and hasn't heard back." Buttons "Approve", "Edit", icon "×".
Card 2: money icon, "Pay electricity, 14,500", "Due Monday · same as last 3 months", buttons "Approve", "Remind me later".
Card 3: bag icon, "Order 10 bags of flour from Kola", "Shop · 2 bags left · sells 3 a day", buttons "Approve order", "Change amount".
Tab bar only (no Ask bar).
```

### Screen 20: Edit approval sheet
```
Screen 20: Edit before approving. Bottom sheet over the dimmed Approvals screen, grabber at top. Title "Edit reply to Amara". Fields: "To: amara@client.com", "Subject: Revised quote", a multi-line text area with the draft (cursor visible after "Monday"). An inline red error example under the subject field: "Subject is required" (only if you want to show the error state; otherwise omit). Caption "Your changes are checked before anything is sent." Buttons "Save and approve" (primary) and "Cancel".
```

### Screen 21: Approvals, recent decisions
```
Screen 21: Approvals with "Recent" selected. List of compact rows with status chips: "Sent reply to Bayo · Approved · 08:12" (green chip "Done"), "Paid water bill · Approved · yesterday" (green), "Post to Instagram · Rejected · yesterday" (grey chip "Declined", with your note "wrong photo"), "Order printer ink · Failed · Thu" (red chip "Failed", "Supplier didn't respond"). Small caption at bottom "Showing the latest 50".
```

### Screen 22: Autonomy rules
```
Screen 22: Approvals with "Rules" selected. Title row "How much STEER does on its own", caption "Only limits what STEER does by itself. When you ask in chat, it just does it." A list of glass rows, each with an area icon, name, and a 5-step segmented slider labelled Off · Suggest · Draft · Approve · Act, with the current step highlighted: Email (Draft), Messages (Draft), Money (Draft), Shop (Approve), Calendar (Draft), Tasks (Approve), Content (Draft), Study (Approve). A locked info card at the bottom with a padlock: "Sending, paying, publishing and deleting always ask you, at every level." Text button "Reset to defaults".
```

### Screen 23: Shop dashboard
```
Screen 23: Shop tab (active). Caption "Musa Prints · today", title "Shop", round icon button with a barcode scanner icon at top right. Hero card: "Sales today" big number "84,250" in Space Grotesk 34pt, green chip "▲ 18% vs last Sat", a small bar chart of sales by hour (one tall sky-blue bar at 12–1pm, others muted), axis labels "9am · Busiest 12–1pm · Now". Three small stat cards: "Profit 31,400", "Owed to you 46,125" (amber number), "Sales 23". Section "Needs attention · 3": rows "Flour: 2 bags left · Runs out tomorrow · order drafted" with chip "Review"; "3 customers owe 46,125 · Oldest: Bayo, 12 days" with chip "Remind"; "Weekend promo ends tonight · Stickers 20% off · 14 sold". Ask bar placeholder "Sold 2 stickers to Bayo…", tab bar.
```

### Screen 24: Record a sale
```
Screen 24: Record a sale (point of sale). Back arrow, title "New sale". Search field "Find product or scan" with barcode icon. Cart card: rows with quantity steppers: "Blue banner × 3 · 22,500", "Stickers (pack) × 2 · 3,000". Row "Discount" with chip "10%". Row "Customer: Mama Tobi" with change link. Payment segmented control: Cash · Transfer (selected) · Mobile money · Credit. Field "Paid now: 10,125", caption "Remaining 10,125 goes on Mama Tobi's credit". Total bar pinned at bottom: "Total 22,725" and primary "Record sale".
```

### Screen 25: Products and stock
```
Screen 25: Products and stock. Back arrow, title "Products", add "+" button. Filter chips: All · Low stock (selected, count 3) · Printing · Supplies. Product rows: thumbnail square, name, price, stock pill: "Flour (bag) · 4,600 · 2 left" red pill; "Blue banner · 7,500 · 4 left" amber; "A4 paper ream · 3,200 · 38" green; "Ink cartridge · 9,800 · 6" green. Floating secondary button "Suggest reorders".
```

### Screen 26: Who owes me
```
Screen 26: Customer credit. Back arrow, title "Who owes me", total "46,125 from 3 customers". Rows with avatar initials, name, amount, age: "Bayo · 21,000 · 12 days" (red age chip), "Mama Tobi · 10,125 · today", "Kemi · 15,000 · 5 days". Each row has a "Remind" text button. Caption "Reminders are drafted and wait for your approval."
```

### Screen 27: Me / settings
```
Screen 27: Me tab (active). Profile header: avatar "D", "Dan Musa", "@dan · Musa Prints", button "Edit profile". Grouped glass list sections:
"STEER": What STEER knows · While you slept · Autonomy rules · Quiet hours and notifications.
"AI": My AI keys (right value "Gemini · active").
"Connected": Email accounts (1) · Calendar (Google) · Telegram (linked) · WhatsApp (not connected).
"Business": Customer care (chip "2 waiting").
"Tools" as a 4-column icon grid: Money, Study, Documents, Templates, Content, Calendar, Email, Habits, Travel, Contacts, Opportunities, Classroom, Calculators, Look-ups, Time, Teacher, then a "See all tools" link.
"App": Theme (Dark) · Server · My phones · Device keys · Web search key · Routines · Overnight work · Sign out (red). If the user is the platform admin, an extra row "Admin" with a small shield icon appears at the top of "App". Tab bar.
```

### Screen 28: My AI keys
```
Screen 28: My AI keys. Back arrow, title "My AI keys", caption "Use your own keys. STEER tries yours first." Key cards: "Gemini · Personal · ••••7Q2c · Active" with green dot and buttons "Test" and "Remove"; "OpenRouter · Free models · ••••a91F · Active"; "Groq · Disabled" greyed with chip "Key rejected". Primary button "Add key". Info card: "ChatGPT Plus, Claude Pro, Gemini Advanced and SuperGrok subscriptions can't be connected. They don't include API access. Free keys: Gemini, OpenRouter, Groq." A toast at the bottom: "Gemini test passed · 412 ms".
```

### Screen 29: What STEER knows
```
Screen 29: Memory. Back arrow, title "What STEER knows", caption "You can edit or delete anything." Search field. Category chips: All · About you · Routines · Goals · People · Preferences. Memory rows with pin icons on some: "You like to be called Dan" (pinned), "You run a print shop in Ikeja", "Briefing at 06:30", "Amara prefers email, not calls", "You declined posting to Instagram on weekends (learned from your choice)" with small chip "Learned". Each row has a "⋯" menu. Danger text button at bottom "Forget everything".
```

### Screen 30: While you slept
```
Screen 30: Activity log. Back arrow, title "While you slept", caption "Fri 22:00 → Sat 06:30 · 9 actions". Vertical timeline with times and icons: "02:14 Drafted reply to Amara (waiting for you)", "02:20 Checked 4 bills, 1 due Monday", "03:05 Moved your 10:00 call to 11:30 (Amara asked)", "04:40 Found 2 new design jobs", "05:10 Planned revision: Chapter 4", "06:30 Made your briefing". Blocked item in muted style: "Wanted to post your promo, but Content is set to Draft" with chip "Rules".
```

### Screen 31: Quiet hours and notifications
```
Screen 31: Notifications settings. Back arrow, title "Quiet hours and notifications". Card: toggle "Quiet hours" on, rows "From 22:00", "To 06:00", "Time zone Africa/Lagos". Toggle "Group non-urgent into a digest" on. Card "Send me": toggles Approvals waiting, Morning briefing, Shop alerts, Customers needing a person, Study reminders. Card "Where": Phone notifications (on), Telegram (on), Email (off).
```

### Screen 32: Money overview
```
Screen 32: Money. Back arrow, title "Money", month switcher "‹ November 2026 ›". Hero card "Spent 128,400 of 200,000" with a ring chart 64%. Category bars: Shop supplies 46,000, Food 22,300, Transport 18,500, Bills 14,500, Other. Card "Upcoming bills": Electricity 14,500 Mon, Internet 12,000 Thu. Buttons row: "Add expense", "Scan receipt", "Import statement".
```

### Screen 33: Add expense
```
Screen 33: Add expense sheet. Big amount input "4,600" centered. Fields: Category chip "Shop supplies", Date "Today", Note "Flour, 1 bag", Payment "Transfer". Toggle "Repeat monthly" off. Primary "Save expense". Small link "Scan a receipt instead".
```

### Screen 34: Study decks
```
Screen 34: Study. Back arrow, title "Study", banner card "Exam in 6 days · Biology" with a countdown ring. Deck cards in a 2-column grid: "Chapter 4: Cells · 18 due" (sky badge), "Chapter 3 · 4 due", "Vocabulary · 0 due", "Past paper 2024 · quiz". Buttons "Review 22 cards" (primary) and "Make a quiz from notes".
```

### Screen 35: Flashcard review
```
Screen 35: Flashcard review. Top: close X, progress "7 / 18", thin progress bar. Large glass flashcard centered, flipped to the answer: front label "Question" small: "What does the mitochondria do?"; answer: "Makes most of the cell's energy (ATP) through respiration." Below, four rating buttons in a row: "Again" (red tint), "Hard" (amber), "Good" (sky), "Easy" (green), each with a tiny next-review time ("1m", "10m", "1d", "4d").
```

### Screen 36: Exam plan
```
Screen 36: Exam plan. Back arrow, title "Biology exam plan", caption "Exam Fri 20 Nov · planned around your shop shifts". Day-by-day list cards: "Sat 14 · Chapter 4 cards · 25 min · 15:00", "Sun 15 · Practice quiz · 30 min", "Mon 16 · Weak topic: osmosis · 20 min", … "Thu 19 · Light review · 15 min". Weak topics card with small bars: Osmosis 42%, Cell division 58%, Enzymes 71%.
```

### Screen 37: Live class quiz (teacher)
```
Screen 37: Teacher hosting a live class quiz. Caption "Biology · SS2 · live", title "Class quiz". Top right chip with wifi icon "Wi-Fi · no internet needed" and below it "Code K7M4QX" in bold spaced letters. Progress bar (violet to sky gradient) at 60% with "Q6 of 10" and amber timer chip "0:14". Question card: label "MULTIPLE CHOICE · FROM YOUR NOTES, P.12", question "Which organelle makes most of the cell's energy?", four answer rows with live counts: A Nucleus 3, B Mitochondria 24 ✓ (green highlighted), C Ribosome 4, D Golgi body 1. Leaderboard: "1 Chiamaka 5,840", "2 Tunde 5,610", "32 joined". Bottom buttons "Pause" and "Next question". No tab bar.
```

### Screen 38: Join with code (student)
```
Screen 38: Student joining a class. Title "Join a class". Large code input with 6 boxes showing "K7M4QX". Nearby card with radar animation: "Found nearby: Biology · SS2 (Mr Okafor) via Wi-Fi" with "Join" button, and "Bluetooth: 1 nearby device". Divider "or". Button "Scan QR code". Caption "No internet needed in the same classroom."
```

### Screen 39: Share sheet with QR
```
Screen 39: Share sheet. Bottom sheet titled "Share 'Chapter 4 cards'". Large QR code in a white rounded square, below it the link "steer.onrender.com/s/K7M4QX" with copy button. Three share method tiles: "Link", "Nearby Wi-Fi", "Bluetooth". Settings rows: "Who can join: Anyone with the code", "Others can: View", "Expires: in 7 days".
```

### Screen 40: Templates and invoice
```
Screen 40: Invoice created from a template. Back arrow, title "Invoice INV-7". A white paper-style document preview card (light on dark background) showing: "Invoice INV-7", "From: Musa Prints", "To: Amara", issue and due dates, a table "Banner × 2 · 22,500 · 45,000", "Total due 45,000", bank details "Bank X · Musa Prints · 0123…". Above the preview: chips "Quotation", "Invoice" (selected), "Letter", "CV", "Site report". Bottom buttons "Share PDF" and "Send to Amara" (with small lock icon meaning it needs approval).
```

### Screen 41: Content studio
```
Screen 41: Content studio. Back arrow, title "Write a post". Platform chips: LinkedIn, Instagram (selected), X, TikTok, WhatsApp status. Brief field: "Same-day banner printing for weekend events". Two draft variant cards side by side (swipeable), each with text, hashtags "#Lagos #printing" and character counter "186 / 2200". Card "Free photo" with three image thumbnails labelled "Openverse · CC BY". Buttons "Save draft" and "Publish" (with lock icon "needs approval"). Small link "My writing voice: friendly and direct".
```

### Screen 42: Calendar day
```
Screen 42: Calendar day view. Title "Saturday 14", week strip with days, selected Sat. Time grid from 08:00 to 18:00 with event blocks: "11:30 Client call, Amara" (sky), "15:00 Revise Chapter 4" (violet, labelled "Planned by STEER"), "17:00 Shop closes". A conflict warning chip on a Monday preview: "Clash: 2 events at 10:00". Floating "+" button. Top right "Free time" button.
```

### Screen 43: Email inbox summary
```
Screen 43: Email. Back arrow, title "Email", account chip "dan@musaprints.com". Card "Summary of 23 new emails": bullets "2 clients need replies (drafted)", "1 invoice paid", "3 newsletters skipped". List of threads with one-line AI summaries and labels: "Amara · Wants the revised quote · Draft ready" (chip "Reply drafted"), "Kola Foods · Price up 5% from Dec", "Bank · Statement for October". Card "Waiting for replies": "Bayo · no reply for 5 days" with "Follow up" button.
```

### Screen 44: Habits
```
Screen 44: Habits. Title "Habits", subtitle "4 of 5 done today". Habit rows with round check buttons and streak flames: "Read 20 minutes" with a flame line icon and "12-day streak" checked; "Walk 30 minutes · 5-day streak" checked; "Revise 1 chapter" unchecked; "No spending on snacks" checked; "Pray / meditate" checked. A small 7-day dot calendar under each habit. Button "Add habit".
```

### Screen 45: Trip and packing
```
Screen 45: Trip. Back arrow, title "Abuja trade fair", dates "Thu 26 – Sat 28 Nov". Weather row: three day chips with icons "31° / 22°", "rain 60%". Itinerary card: "Thu 07:30 Flight", "Thu 14:00 Set up stand", "Fri 09:00 Fair opens". Packing list card with checkboxes: Banners (2) checked, Business cards checked, Umbrella (added for rain) unchecked, Laptop charger unchecked. Button "Generate packing list".
```

### Screen 46: Contacts
```
Screen 46: Contacts. Title "People", search bar, filter chips "All · Clients · Suppliers · Family · Out of touch (2)". Rows with avatars: "Amara · Client · last spoke 3 days ago", "Kola · Supplier · 1 week", "Mum · Family · birthday in 4 days" (cake line icon), "Bayo · Client · 5 weeks" (amber "Out of touch" chip). Button "Import contacts".
```

### Screen 47: Opportunities
```
Screen 47: Opportunities. Back arrow, title "Opportunities", caption "Jobs, gigs, grants and tenders that match you". Segmented: New 4 · Saved · Applied. Cards: "Senior Graphic Designer (Remote) · jobs.example.com · 82% match" with reason chips "matches: designer, graphic", "keywords: figma", "posted this week", deadline "30 Nov"; "Brand refresh gig · 74% match"; "SME print equipment grant · 69% match". Each card has "Save", "Applied", "Dismiss". Footer "Watching: graphic designer (Lagos), print grants". No scholarships.
```

### Screen 48: My @ID and QR
```
Screen 48: My profile card for connecting. Back arrow, title "My STEER ID". Large glass card: avatar, "Dan Musa", handle "@dan" big, bio "Print shop owner · Ikeja", a QR code, and the link "steer.onrender.com/p/dan". Buttons "Share link", "Scan someone's code". Setting row "Who can find me: Everyone" with a chevron (options: Everyone, Friends of friends, Nobody).
```

### Screen 49: Connections and requests
```
Screen 49: Connections. Title "Connections", search "Find people by @id". Section "Requests · 2": rows "Chiamaka @chiamaka · 3 mutual" with "Accept" and "Decline"; "Kola Foods @kolafoods" with "Accept" and "Decline". Section "Connected · 48": rows Amara, Tunde, Bayo with message and call icons. Overflow menu shows "Block" and "Report".
```

### Screen 50: Messages list
```
Screen 50: Messages. Title "Messages", compose button. Rows: "Study circle (6) · Tunde: who has the past paper? · 2m" with unread badge 3; "Amara · Thanks Dan! · 1h"; "Musa Prints team · STEER: Today's orders summary · 3h" with a small sparkle chip "STEER"; "Mum · voice note 0:24 · yesterday". A missed-call row: "Kola · missed voice call · 9:12".
```

### Screen 51: Group chat with @steer
```
Screen 51: Group conversation "Study circle", member avatars stacked in the header, call and video icons. Messages: Tunde "who has the past paper for chapter 4?", Chiamaka "not me", Dan "@steer find the 2024 past paper in my documents and make a 10 question quiz for everyone". STEER message bubble with sparkle avatar and violet border: "Found 'Biology past paper 2024' in Dan's documents. Here's a 10-question quiz for the group." with a quiz card "Start quiz · 10 questions · 12 min" and a small caption "STEER only reads this chat when someone calls it in." Composer with "@steer" chip suggestion, attachment and mic icons.
```

### Screen 52: Incoming call
```
Screen 52: Incoming voice call, full screen, no tab bar. Blurred navy background with soft glow. Caller avatar large, "Amara", "STEER voice call…". Bottom: two big round buttons "Decline" (red) and "Accept" (green), plus small "Message" and "Remind me" buttons.
```

### Screen 53: In a call
```
Screen 53: In a video call. Full-screen remote video placeholder (a person in an office, softly lit), small self-view rounded rectangle top right, call timer "04:12" and name "Amara" at top. Bottom glass control bar with round buttons: mute, camera, speaker, "Ask STEER" (sparkle icon), and red end call. A small STEER pill above the bar: "Notes: 3 action items so far".
```

### Screen 54: Team space
```
Screen 54: Team space "Musa Prints team" (or family). Header with space avatar, "4 members", settings icon. Segmented: Chat · Tasks (selected) · Lists · Bills. Tasks list with assignee avatars and due chips: "Deliver Amara's banners · Tunde · Today", "Restock ink · Dan · Mon", "Clean printer heads · Kemi · Weekly". Card "Shared grocery list" preview. Card "Bills split": "Internet 12,000 · 3 people · Kemi owes 4,000". Role chip on members: Owner, Admin, Member.
```

### Screen 55: Customer care inbox (business)
```
Screen 55: Customer care inbox for the business. Back arrow, title "Customer care", business chip "Musa Prints", gear icon. Top stats row: "Waiting for you 2" (red), "AI handling 5", "Solved today 14". Filter chips: Waiting · AI handling · Waiting for customer · Solved. Ticket rows with channel icons (globe for website chat, WhatsApp-style green chat icon, Telegram-style paper plane, mail): "Ada · Website · 'I want a refund for the blurry print' · Refund request · 4m" with red chip "Needs you"; "+234 803… · WhatsApp · 'Do you ship to Kano?' · AI not sure twice · 12m" red chip; "Chinedu · Website · 'What time do you open?' · Answered by AI · 1h" green chip. Do not use real WhatsApp or Telegram logos, use generic chat icons in those colours.
```

### Screen 56: Support conversation (ticket)
```
Screen 56: Support ticket detail. Back arrow, title "Ada", caption "Website chat · Refund request · high priority". Status pills: "Waiting for you" (red) and "AI paused". Conversation: customer bubble "The banner I got is blurry, I want a refund"; system line in muted italic "Handed to a person: sensitive topic: refund. Owner notified on WhatsApp"; staff-only yellow-tinted note "Internal: check the file she sent, may be low resolution" with label "Only your team sees this". Staff bubble "Hi Ada, so sorry! Please send the order number and we'll reprint it free." with caption "Sent from WhatsApp by Dan, reworded by STEER". Composer with toggle "Internal note", buttons "Resolve" and "Hand back to AI".
```

### Screen 57: Knowledge base
```
Screen 57: Customer care knowledge. Back arrow, title "What the AI knows", caption "The AI answers customers only from this." Tabs: FAQ · Policies · Products · Documents. Rows: "Opening hours · Mon–Sat 8am–6pm · used 41 times", "Delivery · Lagos 2 days, other states 4 days · used 23", "Returns · within 7 days with receipt · used 9". A suggested card with violet border: "Suggested from your WhatsApp answer: 'We reprint blurry orders free within 7 days'" with buttons "Add" and "Ignore". Button "Add knowledge". Test box "Test a question" with input "Do you deliver to Kano?" and preview "Would use: Delivery".
```

### Screen 58: Customer care setup and escalation
```
Screen 58: Customer care settings. Back arrow, title "Customer care setup". Card "Business": name Musa Prints, tone "warm and professional", time zone, opening hours rows Mon–Sat 08:00–18:00, Sun closed. Card "Channels": Website chat (On, with "Copy widget code"), WhatsApp Business (Connected · +234 800 …), Telegram bot (Off), Email (support@musaprints.com). Card "When a customer needs a person": "Send to: WhatsApp · Dan +234 803 … 4421", toggle "Reword my replies politely before sending" on, toggle "Forward customer replies to me" on, toggle "Suggest my answers as new FAQs" on. Card "Always hand over when": chips "asks for a person", "refund", "complaint", "legal", "+ add topic". Staff card: Dan (Owner), Kemi (Agent), Tunde (Viewer), "Invite".
```

### Screen 59: Customer care insights
```
Screen 59: Customer care insights. Title "Insights", range chips "7 days · 30 days (selected) · 90 days". Big stat cards: "Solved by AI alone 71%", "Median first reply 4 seconds", "Customer rating 4.6 ★ (38)", "Handed to a person 29". A bar list "Why the AI handed over": Asked for a person 12, Refund 8, Not sure twice 6, Upset 3. Card "Top answers": Opening hours 41, Delivery 23, Prices 19.
```

### Screen 60: Customer web chat (customer's phone browser)
```
Screen 60: The chat a CUSTOMER sees on the business website, on a phone browser (show a minimal mobile browser address bar "musaprints.com"). Light, clean widget style using the business accent (deep green). Header "Musa Prints · usually replies instantly · Open now". Bubbles: business greeting "Hi! How can we help you today?", customer "Do you print banners same day?", AI reply "Yes! Orders before 1pm are ready the same day. Want a quote?" with a tiny caption "Answered by Musa Prints assistant". Quick replies: "Get a quote", "Opening hours", "Talk to a person". Input "Type a message…" and send button. Small footer "Powered by STEER".
```

### Screen 61: WhatsApp escalation on the owner's phone
```
Screen 61: The OWNER's phone showing a chat app conversation (generic messaging app look, green accents, do NOT use the real WhatsApp logo or name in the UI chrome) with the contact "STEER · Musa Prints". Incoming message: "Musa Prints: a customer needs you [#K7M4] From: Ada (website chat). Reason: refund request. Last messages: 'The banner I got is blurry, I want a refund'. Reply to this message and STEER will pass your answer to the customer. Reply 'done' to close, 'ai' to hand back." Owner's reply (quoted reply to that message): "Tell her sorry, we'll reprint free if she sends the order number". Next incoming: "Sent to Ada: 'Hi Ada, so sorry about that! Please send your order number and we'll reprint it for free.' ✓". Next incoming: "[#K7M4] Ada: Order number is MP-2231".
```

### Screen 62: Offline and error states
```
Screen 62: A sheet of three small phone screens side by side on one canvas (exception to the one-screen rule): (1) Today with a top banner "You're offline. Showing saved data. Changes will sync." with cloud-off icon; (2) Chat with an inline card "STEER can't reach the AI right now. Try again" with retry button; (3) Approvals with an error toast "Couldn't approve: the draft was deleted. List refreshed." All in Midnight Glass style.
```

### Screen 63: All tools (hub)
```
Screen 63: All tools. Back arrow, title "Tools", caption "Use any of these yourself. No need to ask STEER." Search field "Search tools". Category sections, each a glass card with a 4-column icon grid and labels:
"Everyday": Tasks, Calendar, Habits, Contacts, Messages, Documents, Scan, Voice notes.
"Money": Expenses, Budgets, Bills, Loan, Savings goal, Rent or buy, Break-even, Split a bill.
"Work": Quotation, Shift pay, Templates, Content, Email, Opportunities, Customer care.
"Study and teaching": Flashcards, Quizzes, Exam plan, Essay coach, Homework help, Maths solver, Lesson plan, Worksheet.
"Look up": Weather, Currency, Holidays, Wikipedia, Books, Research papers, Check a reference.
"Time": Time zones, Countdown, Working days, Plan back from a deadline.
Small row at the bottom: "Prefer to ask? Tell STEER anything" with a microphone icon. Tab bar.
```

### Screen 64: Look-ups
```
Screen 64: Look-ups. Back arrow, title "Look up". Segmented control: Weather (selected) · Currency · Holidays · Facts. Field "Place: Lagos" and primary button "Check". Result card: "Lagos · next 3 days", three day columns "Sat 31° / 24° light rain", "Sun 32° / 24° sunny", "Mon 30° / 23° storms 70%". Below, a second collapsed card preview for Currency: "100 USD = 154,300 NGN · rate updated 08:00". Caption "Free public data. No AI used."
```

### Screen 65: Calculators and money decisions
```
Screen 65: Calculators. Back arrow, title "Calculators". List of glass rows with icons and one-line descriptions, chevron on each: "Loan repayments · monthly payment and total interest", "Savings goal · how much to put away each month", "Rent or buy · compare the cost over years", "Break-even · how many sales to cover costs", "Split a bill · who owes whom", "Quotation · price a job with materials and labour", "Shift pay · hours, overtime and pay", "Compare options · score choices side by side", "Pros and cons".
```

### Screen 66: Loan calculator (result)
```
Screen 66: Loan repayments. Back arrow, title "Loan repayments". Form card: "Amount 500,000", "Interest per year 24%", "Months 12", primary button "Calculate". Result card: big number "47,280 a month" in Space Grotesk 34pt, rows "Total paid 567,360", "Total interest 67,360". A small table "Month · Payment · Interest · Left": "1 · 47,280 · 10,000 · 462,720", "2 · 47,280 · 9,254 · 424,694", "… 12 · 47,280 · 927 · 0". Buttons "Save to notes" and "Share". Caption "A calculation, not financial advice."
```

### Screen 67: Time tools
```
Screen 67: Time tools. Back arrow, title "Time". Card "Convert time zones": "Sat 14 Nov 09:00 · Lagos" arrow "17:00 · Tokyo", with "+ add city" link. Card "Countdown": "Exam · Fri 20 Nov 09:00", big "5 days 23 h". Card "Working days": "From Mon 16 Nov to Fri 4 Dec", result "15 working days". Card "Plan back from a deadline": "Proposal due Fri 27 Nov", steps "Draft by Mon 23", "Review by Wed 25", "Send Thu 26". Each card has its own small "Calculate" button.
```

### Screen 68: Study helpers (student)
```
Screen 68: Study helpers. Back arrow, title "Study". Grid of large glass tiles with icons: "Essay coach · feedback on structure and argument", "Homework help · step-by-step hints", "Maths and science solver · shows working", "Textbook tutor · ask about a chapter", "Lecture to notes · from a recording", "Past paper practice", "Language practice", "Skill roadmap". Below, an open tile "Essay coach": text area with a pasted paragraph, chips "Structure", "Clarity", "Evidence" (selected), primary button "Get feedback", result card with three numbered suggestions. Small chip on AI-powered tiles: "uses AI".
```

### Screen 69: Teacher tools
```
Screen 69: Teacher tools. Back arrow, title "Teaching". Tiles: "Lesson plan", "Worksheet", "Quiz", "Draft marking", "Gradebook", "Message to parents", "Timetable", "Release grades" (with lock icon). Open card "Lesson plan": fields "Subject: Biology", "Class: SS2", "Topic: Photosynthesis", "Length: 40 min", primary "Make plan", result preview with sections "Starter 5 min", "Teach 15 min", "Activity 15 min", "Exit ticket 5 min". Buttons "Save" and "Make worksheet from this".
```

### Screen 70: Content helpers
```
Screen 70: Content helpers. Back arrow, title "Content tools". Segmented control: Repurpose (selected) · Thread · Plan a month · Free images. Field "Paste a post" with Dan's LinkedIn post about same-day banner printing. Chips "Turn into": Instagram caption (selected), X post, WhatsApp status. Primary "Repurpose". Result cards: the Instagram caption with hashtags and "Copy" / "Save draft" buttons. Bottom secondary button "Publish" with lock icon.
```

### Screen 71: Message a contact
```
Screen 71: New message. Back arrow, title "Message". Field "To: Amara (client)" with contact chip. Channel chips: Email (selected), SMS, WhatsApp. Text area with Dan's typed message "Hi Amara, the banners are ready for pickup." Small text link "Help me write it" (uses AI, optional). Buttons "Save draft" and primary "Send".
```

### Screen 72: Confirm before sending
```
Screen 72: A bottom sheet over the Message screen (dimmed). Title "Send this message?", body "To Amara by email: 'Hi Amara, the banners are ready for pickup.'", buttons "Send" (primary) and "Cancel". Caption "You're sending this yourself, so it goes now. STEER's own sends still wait in Approvals."
```

### Screen 73: Create an image
```
Screen 73: Create an image. Back arrow, title "Create an image". Large text field "Describe the picture" containing "A labelled-style illustration of a plant cell, clean textbook look, white background". Shape chips: Square, Portrait (selected), Landscape, Wide. Small tip under the field: "Pictures can't spell well, so leave words out." Primary button "Create" with a small "uses AI" chip. Result card below: the generated image (a soft, colourful plant-cell illustration), and buttons "Save", "Add to a worksheet", "Try again". Section "Recent" with a row of three small thumbnails. Caption "Made with FLUX on NVIDIA."
```

### Screen 74: Make a file
```
Screen 74: Make a file. Back arrow, title "Make a file". Format chips: PDF (selected), Word, Excel. Field "Title: Photosynthesis revision sheet". Card "From something you have": rows with chevrons "Quiz → exam paper", "Lesson plan", "Flashcards", "Gradebook (Excel)", "Money this month (Excel)", "Invoice or letter". Toggles: "Answer key on a separate page" (on), "Add an illustration" (on, small "uses AI" chip). Primary button "Make file". Result row: PDF icon, "Photosynthesis revision sheet.pdf · 2 pages", buttons "Open", "Share", "Save to phone".
```

### Screen 75: Save from the web
```
Screen 75: Save from the web. Back arrow, title "Save from the web". Field "Paste a link" with "https://school.example/biology/cells". Segmented control: Images (selected) · Files · Tables. A grid of 6 image thumbnails from the page, each with a tick box and alt text below ("Animal cell diagram"). Below: "Or find free images" search field "leaf cross section" with results showing small licence chips "CC BY 4.0", "CC BY-SA". Primary button "Save 2 selected". Caption "Saved to Documents with the source and licence. Sites that ask not to be copied are skipped."
```

### Screen 76: Web search key (Tavily) with guide
```
Screen 76: Web search key. Back arrow, title "Web search". Status card: "Using: free search" with an amber dot, caption "Add your own free Tavily key for better, faster results." Card "Get your free key" with numbered steps: 1 "Open Tavily" (button "Open Tavily"), 2 "Create a free account (no card)", 3 "Find your key in API Keys (starts with tvly-)", 4 "Copy it", 5 "Paste it below and tap Save and test". Field "Paste your key" with a paste icon, primary "Save and test". After success the status card turns green: "Using: your Tavily key · tvly-…1234 · Working", with a toggle "Use my key" and a red text button "Remove key". Caption "1,000 free searches a month, resets on the 1st."
```

### Screen 77: My phones
```
Screen 77: My phones. Back arrow, title "My phones". Rows: "Tecno Spark 20 · Android 14 · STEER 1.0.1 · This phone" with a green "Active now" chip; "iPhone 12 · iOS 18 · STEER 1.0.0 · Last used 3 days ago" with a red text button "Sign out". Caption "Signing a phone out takes effect immediately."
```

### Screen 78: STEER's questions for you
```
Screen 78: Questions. Back arrow, title "STEER needs you", caption "Answer these so STEER can finish overnight work." Cards: "Which bank account should rent come from?" with chips "GTBank", "Opay", text field "Or type an answer", buttons "Answer" and "Not now"; "Should I remind Bayo about the 21,000 he owes?" with "Yes, draft it" and "No". Empty state: check-circle icon, "Nothing to answer."
```

### Screen 79: Drafts
```
Screen 79: Drafts. Back arrow, title "Drafts". Filter chips: All · Messages · Emails · Posts. Rows: mail icon "Reply to Amara: quote follow-up · 02:14", chat icon "Reminder to Bayo · yesterday", post icon "Instagram: weekend banners · Fri". Swipe left on a row shows "Delete". Tapping opens the draft with "Edit", "Send" (lock icon) and "Delete".
```

### Screen 80: Routines and scheduled jobs
```
Screen 80: Routines. Back arrow, title "Routines". Rows with switches: "Morning briefing · every day 06:30" (on), "Check opportunities · every Monday 08:00" (on), "Shop low-stock check · every evening 19:00" (off). Each row opens an edit sheet with "Time", "Repeat" (daily, weekdays, weekly, monthly) and a red "Delete routine". Floating button "+ New routine". Section "Running now" with one row "Night shift · started 01:10".
```

### Screen 81: Overnight work settings
```
Screen 81: Overnight work. Back arrow, title "While you sleep". Toggle "Let STEER work overnight" (on). Rows: "Window 22:00 – 06:00 (your quiet hours)", "Up to 12 tasks a night", "Budget: 80 AI calls". Card "Last night": "6 h 12 m · 9 actions · 2 questions for you", button "See report". Secondary button "Run now".
```

### Screen 82: Scans and voice notes
```
Screen 82: Scans and voice notes. Back arrow, title "Scans & voice". Segmented control: Scans (selected) · Voice notes. Scan rows with thumbnails: "Receipt · Kola Flour · 18,400 · saved as expense", "Notes page · Biology ch.4 · text ready". Voice tab rows: play icon, "Lecture 12 Nov · 48 min · transcript ready". Tapping a row opens the text with "Make a quiz", "Make flashcards", "Copy".
```

### Screen 83: Gradebook
```
Screen 83: Gradebook. Back arrow, title "Gradebook", class picker chip "SS2 Biology". Table: columns Student, Test 1, Test 2, Average, Attendance; rows "Ada 78 · 84 · 81% · 96%", "Bayo 52 · 58 · 55% (red) · 79% (red)" with a small red "Falling behind" chip. Buttons "Record a grade", "Take attendance", "Export to Excel".
```

### Screen 84: More shop tools
```
Screen 84: More shop tools. Back arrow, title "More shop tools". Grouped list with icons and one-line descriptions: "Stock batches and expiry · sell oldest first", "Stocktake · count what's on the shelf", "Returns and refunds", "Held carts · finish a paused sale", "Online catalogue and orders", "Reports · profit by day, week, month, year", "Price tiers and packs", "Promotions and coupons", "Suppliers and purchase orders", "Shifts and cash count", "Labels and barcodes", "Import or export products (CSV)".
```

### Screen 85: Stock batches and expiry
```
Screen 85: Batches. Back arrow, title "Batches and expiry". Filter chips: All · Expiring soon (selected, 3) · Expired. Rows: "Yoghurt · batch B12 · 14 left · expires Tue 17 Nov" (amber), "Milk · B9 · 6 left · expired yesterday" (red), "Bread · B30 · 20 left · expires Sat". Caption "Sales use the oldest batch first." Button "Add a batch".
```

### Screen 86: Stocktake
```
Screen 86: Stocktake. Back arrow, title "Stocktake · Sat 14 Nov". Search and scan field. Rows with a number field each: "A4 paper ream · system 38 · counted [36]" (difference -2 in red), "Ink cartridge · system 6 · counted [6]". Summary bar: "12 counted · 3 differences · value -6,400". Buttons "Save and continue later" and primary "Finish stocktake" (opens a confirm sheet).
```

### Screen 87: Returns and refunds
```
Screen 87: Return or refund. Back arrow, title "Sale #2231 · Mama Tobi". Items with steppers to choose what comes back: "Blue banner × 1 of 3". Reason chips: Damaged, Wrong item, Changed mind. Toggle "Put back in stock" (off for damaged). Refund method segmented: Cash · Transfer · Credit to customer. Total "Refund 7,500". Primary "Refund" (confirm sheet). Secondary "Exchange instead".
```

### Screen 88: Held carts
```
Screen 88: Held carts. Back arrow, title "Held carts". Rows: "Customer at counter · 3 items · 22,500 · held 10 min ago" with "Resume" and "Discard"; "Phone order: Kola · 5 items · 41,000 · held yesterday". Empty state "No paused sales."
```

### Screen 89: Online catalogue and orders
```
Screen 89: Catalogue. Back arrow, title "Online catalogue". Card "Your shop link: musaprints.steer.app/shop" with "Copy" and "Share". Segmented: Listings (selected) · Orders (badge 2). Listings rows with thumbnail, price and a "Visible" switch. Orders tab rows: "Order #41 · Ada · 3 items · 15,000 · new" with "Accept" and "Decline". Button "Publish changes" (lock icon).
```

### Screen 90: Shop reports
```
Screen 90: Reports. Back arrow, title "Reports". Period chips: Day · Week (selected) · Month · Year. Hero card "Net profit 214,300" with "▲ 9% vs last week". Small bar chart by day. Rows: "Sales 612,500", "Cost of goods 318,000", "Expenses 80,200". Section "Best sellers": "Blue banner 42", "Stickers 120 packs". Button "Export to Excel".
```

### Screen 91: Customer care: choose a business
```
Screen 91: A bottom sheet over the Customer care inbox. Title "Which business?". Rows: "Musa Prints · 2 waiting" (selected tick), "Musa Prints Abuja · 0 waiting". Text button "+ Set up another business".
```

### Screen 92: Admin (phone): overview
```
Screen 92: Admin overview (only the platform owner sees this). Back arrow, title "Admin", shield icon. Stat cards in a 2x2 grid: "Users 1,284", "Online now 37", "Active today 412", "Outdated phones 58" (amber). Search field "Find a user by name, email or @ID". Rows of recent users: avatar initials, "Ada Okafor · @ada · 2 phones · active 5 min ago". Section "Updates": "Live: v1.0.3 to 20% of Android phones" with buttons "Widen to 100%" and "Pause".
```

### Screen 93: Admin (phone): one user
```
Screen 93: Admin user. Back arrow, title "Ada Okafor", caption "@ada · ada@example.com · joined 3 Oct · ID u_8f2…". Status chip "Active" (green). Card "Phones": "Tecno Spark · Android 14 · v1.0.3 · active now" and "iPad · iPadOS 18 · v1.0.1 · 9 days ago", each with "Sign out". Card "History": "Signed out iPad · by you · 12 Nov". Buttons "Sign out everywhere" and a red "Suspend" (opens a sheet asking for a reason). Caption "Admins see account and phone details only, never messages, documents or keys."
```

### Screen 94: Admin (phone): one phone
```
Screen 94: Admin device. Back arrow, title "Tecno Spark 20", caption "Device ID d_41c… · install i_9a2…". Rows: "Owner: Ada Okafor", "Android 14", "App 1.0.3 (update 7b1…)", "Channel production", "First seen 3 Oct · Last seen 2 min ago". Red button "Sign this phone out".
```

### Screen 95: Admin web console (desktop)
```
Screen 95: EXCEPTION to the phone format: a desktop web page, 1440 x 900, same Midnight Glass style. Left sidebar: Overview, Users, Phones, Updates, App versions, Audit log. Main area shows "Updates": a table of releases (Platform, Runtime, Channel, Rollout %, Status, Published, Message) with row actions "Widen", "Pause", "Retire"; a panel "Publish a new update" explaining that updates are signed on the owner's computer with the publish script, with a copyable command line; a card "App versions" with fields "Android minimum 1.2.0", "latest 1.4.0", "Store link", button "Save".
```

### Screen 96: Calling… (outgoing call)
```
Screen 96: Outgoing call. Full-screen dark gradient. Large avatar "A" with name "Amara" and caption "Calling… · voice call". Small chip under it: "Over the internet" (or "Nearby Wi-Fi · no internet needed" with a Wi-Fi icon when offline). Pulsing ring animation around the avatar. Bottom row of round buttons: "Speaker", "Mute", and a large red "End call" button. Small caption "Rings for 45 seconds".
```

### Screen 97: Nearby: pair a phone
```
Screen 97: Pair a nearby phone. Back arrow, title "Nearby". Status card with Wi-Fi and Bluetooth icons: "No internet. You can still message, call and share with paired phones nearby." Segmented control: "Show my code" (selected) · "Scan a code". A large QR code in a white rounded square, caption "@dan · Musa Prints". Under it, "Check the other phone shows the same code: 4F7A 91C2 0BDE" in large monospaced text, with buttons "Codes match" and "They don't match". Section "Nearby now": rows "Amara (@amara) · Wi-Fi · paired" with a green dot, "Tunde (@tunde) · Bluetooth · not paired" with button "Pair". Caption "Everything sent nearby is encrypted and syncs to the server when the internet is back."
```

### Screen 98: Nearby: share without internet
```
Screen 98: Share nearby. Back arrow, title "Send to Amara", chip "Nearby Wi-Fi". Checklist of items with icons and sizes: "Biology quiz (exam paper).pdf · 240 KB" (checked), "Flashcards: Cells · 48 cards" (checked), "Photosynthesis notes" (checked), "Price list · 120 items", "Voice note 12 Nov · 4 MB". Summary bar: "3 items · 1.2 MB · about 5 seconds". Primary button "Send". Below, a transfer row in progress: "Sending… 64%" with a progress bar and "Resumes if the connection drops". Caption "Amara gets her own copy."
```

### Screen 99: Voice chat with STEER
```
Screen 99: Voice chat. Dark full screen. Centre: a large glowing sky-blue circle that pulses with the voice, caption "Listening…". Above it, the live transcript in large text: "Add buy printer ink to my tasks". Below, STEER's spoken reply as text with a small speaker icon: "Done. I've added Buy printer ink to your tasks." A small chip "Waiting for your approval: Send email to Amara · Review" appears when something needs approval. Bottom: a large round microphone button (hold to talk / tap to stop), a "Keyboard" icon to switch to typing, and an "×" to close. Caption "STEER can use all its tools by voice."
```

---

## Notes for the designer

- Every feature can be used by tapping, with no AI. The Ask bar and chat are a shortcut, never the only way in. Tiles that call the AI carry a small "uses AI" chip.
- When the user taps Send, Publish, Release or Delete themselves, show a confirm sheet (Screen 72). It is not an approval card.
- While STEER is working in Chat (Screen 16), show a "Stop" button; stopping keeps what was already done.
- Screens 73 to 75 open from the Tools hub and from result cards in Chat (for example "Save as PDF", "Add a picture").
- Admin screens (92 to 95) exist only for the platform owner; everyone else never sees them.
- Approval buttons that lead to sending, paying, publishing or ordering may show a small lock icon. This explains that STEER always asks first for these.
- STEER's own messages use a small sparkle icon and a violet edge. The user's messages use a sky-blue tint.
- Use the same people, numbers and dates across screens so the set feels like one real day.
- Accessibility: text contrast at least 4.5:1, touch targets 44pt, icon-only buttons need clear meaning.
