# 80 · End-to-end flows

Owner: Claude; Codex and Antigravity add flows for their areas from F20 (Codex) and F40 (Antigravity).
Each flow runs through real screens (S/N), overlays (O-), global states (G) and decisions (D).

### F01 · First open to first success (onboarding updated 18 Nov to the adopted design)
```mermaid
flowchart TD
  A[S1 Launch] --> B{Gates 01 §3}
  B -->|not signed in| C[S2 Sign in] -->|new| D[S3 Create account]
  B -->|never activated| G1[G01 Activation]
  C --> W[Welcome: 'Less to remember. More gets done.' · Begin setup / Skip]
  D --> W
  W -->|Begin setup| E[S5 'What matters most right now?' multi-select: Study · Work · Money · Shop · Daily life]
  W -->|Skip| F
  E -->|Continue| AU[O-SETUPQ autonomy: 'How far should STEER go?' Suggest only / Prepare things for me (default) / Work ahead when safe]
  AU -->|Continue: PUT /v1/autonomy| F[S11 Home ordered by the chosen areas, Start here card]
  F -->|Start here| T[Tool page, no AI needed]
  T --> F2[Done toast + item on Home]
```
Notes: every onboarding step can be skipped and changed later in Settings; "Important actions always wait for your
approval" is shown on the autonomy step whatever is chosen. No calendar on Home (user rule).

### F02 · Ask STEER with a question back and a to-do list
```mermaid
flowchart TD
  A[S11 Ask bar / S16 composer] --> B{AI key?}
  B -->|no| K[O-KEY guide] -->|saved| C
  B -->|yes| C[POST /v1/agent/run/stream]
  C --> TR[Tool-call trail lines appear live under your message: 'Called …' running -> done / failed / waiting for approval; tap = inputs + result]
  C --> P[plan_update: chip 'To-do list · View' under reply]
  P -->|View| O[O-PLAN edit: tick, rename, mine/STEER's, Update list]
  C --> Q{ask_user?}
  Q -->|yes| QC[Question card in S16 + Home Needs you]
  QC -->|answer| AN[POST /runs/id/answer -> job continues]
  C --> R{Consequential tool?}
  R -->|yes| AP[Home Needs you S19 card, D20 tiers]
  AP -->|approved| DONE[Result chip / N21 / record]
  AP -->|unknown| D07[D07 Check status]
  R -->|no| DONE
```

### F03 · Voice to action
```mermaid
flowchart TD
  M[Mic in Ask bar or hold Chat] --> PERM{Mic allowed?}
  PERM -->|first time| OP[O-PERM] --> V
  PERM -->|yes| V[S99 listening]
  V --> T{Question or action? D18}
  T -->|question| SEND[Sent on pause, reply spoken D13]
  T -->|action| CHK[Transcript with name/amount highlighted]
  CHK -->|Looks right| AP[S19 approval card]
  CHK -->|Edit text| S16[S16 field with transcript]
```

### F04 · Approval with second confirm and outcome
```mermaid
flowchart TD
  C[S19 consequential card: exact content] --> E{Edit?}
  E -->|yes| S20[S20 edit] --> C
  E -->|no| SC[Send: inline 'Yes, send now']
  SC --> OFF{Online?}
  OFF -->|no| Q[Stays queued G06]
  OFF -->|yes| X[approve route]
  X --> R{Result}
  R -->|sent| RE[S21 Recent: Sent -> N21]
  R -->|unknown| D7[D07 Check status]
  R -->|failed| F[S21 Failed: Try again after edit]
```

### F05 · STEER calls someone for you
```mermaid
flowchart TD
  A[S16 'Call Tunde and Ada'] --> T[people_call_start: STEER IDs, route auto]
  T --> AP[S19 approval: who, audio/video, route]
  AP -->|approve| CA[client_action to phone]
  CA --> R{Route}
  R -->|auto, one person, paired on same Wi-Fi/hotspot| NB[Nearby call: S53 Calling -> Connected when they accept]
  R -->|auto otherwise, or group| IN[Internet call: ring all; only those who accept join]
  R -->|explicit nearby, peer only on Bluetooth| BT[Explain: calls need the same Wi-Fi or a hotspot]
  IN --> S53[S53 Connected: mute, speaker, video; add person = GAP]
  NB --> S53
```

### F06 · Approval fatigue to autonomy
```mermaid
flowchart TD
  A[Approve 'Record expense' x2-3] --> S[D19 suggestion card in S19]
  S -->|Record automatically| AU[PUT /v1/autonomy money=act for recording]
  S -->|Keep asking| K[No change]
  AU --> L[Later expenses recorded, listed in S30 with Undo]
```


---------------------------------------------------------------------------------------------------------------------
## Codex flows (F20–F39: People, communications, care, settings and admin)

### F20 · STEER call: prepare, approve, route and accept
```mermaid
flowchart TD
  A[S16 request names exact STEER users or a conversation] --> P[people_call_start prepares up to 8 people including caller]
  P --> AP[S19 shows people, audio/video and requested route]
  AP -->|reject| X[No client action; nobody rings]
  AP -->|approve| CA[Phone receives people.call.start client_action]
  CA --> R{D30 route and eligibility}
  R -->|auto, one person, paired active Wi-Fi/hotspot| NB[Nearby invite]
  R -->|auto fallback or group| IN[Internet signalling rings eligible people]
  R -->|explicit nearby but Bluetooth only| BT[Explain same Wi-Fi/hotspot; offer Internet]
  R -->|explicit nearby group| GAP[Explain nearby group calls unavailable; offer Internet]
  NB --> AC{Recipient accepts?}
  IN --> AC
  AC -->|yes| MEDIA[S53 creates media only now]
  AC -->|decline / expires| MISS[S53 terminal missed or declined state]
  MEDIA --> END[End stops tracks; non-answering invitees remain missed]
```

### F21 · Pair and send nearby
```mermaid
flowchart TD
  A[Record or file opens Share] --> S98[S98 Nearby transfer]
  S98 --> E{D33 eligible paired peer?}
  E -->|not paired| S97[S97 Nearby people] --> O25[O25 verify peer/code] --> S98
  E -->|Bluetooth only / item too large| WAIT[Explain same Wi-Fi/hotspot or wait; keep selection]
  E -->|active Wi-Fi/hotspot| O26[O26 manifest: sender, items, sizes]
  O26 -->|decline| BACK[Return with source unchanged]
  O26 -->|accept| TX[Encrypted resumable transfer]
  TX --> V{Hash and signature valid?}
  V -->|no| REJECT[Reject import; keep safe retry]
  V -->|yes| IMPORT[Import to N11 document or N26 study item]
```

### F22 · Email reply with setup return and truthful delivery
```mermaid
flowchart TD
  A[S43 inbox] --> N17[N17 thread]
  N17 --> S71[S71 reply draft]
  S71 --> S{Sender configured?}
  S -->|no| N19[N19 sending setup; draft retained] --> S71
  S -->|yes, direct| C[O-CONFIRM exact recipients, subject and body]
  S -->|yes, prepared by STEER| AP[S19 approval exact recipients, subject and body]
  C --> Q[Queue delivery]
  AP --> Q
  Q --> N21[N21 status]
  N21 -->|unknown| D07[Check status; never blind retry]
  N21 -->|failed| EDIT[Return to editable retained draft]
  N21 -->|sent| DONE[Thread shows sent receipt]
```

### F23 · Customer-care ticket: internal note versus customer reply
```mermaid
flowchart TD
  A[S91 business chooser] --> S55[S55 support inbox]
  S55 --> S56[S56 ticket]
  S56 --> M{D38 composition mode}
  M -->|internal note| NOTE[Save internal note; labelled Staff only]
  M -->|customer reply| REV[O-CONFIRM exact customer, channel and body]
  REV --> SEND[Send or S19 approval if STEER prepared it]
  SEND --> STATUS[N21/channel delivery status]
  S56 --> SETUP{Missing knowledge, workspace, staff or channel?}
  SETUP --> S57[S57 knowledge]
  SETUP --> S58[S58 business setup]
  SETUP --> N34[N34 staff]
  SETUP --> N35[N35 channel]
  S57 --> S56
  S58 --> S56
  N34 --> S56
  N35 --> S56
```

### F24 · Security secret, device and sign-out
```mermaid
flowchart TD
  A[S27 Settings] --> N13[N13 security]
  N13 --> K{API key or phone?}
  K -->|API key| CREATE[Create key] --> ONCE[Show secret once; copy then dismiss]
  K -->|phone| S77[S77 phones]
  ONCE --> RV[O34 review revoke]
  S77 --> RV
  RV --> D36{D36 destructive action}
  D36 -->|cancel| BACK[Return unchanged]
  D36 -->|confirm other key/phone| REFRESH[Refresh N13 or S77]
  D36 -->|confirm this phone| ACCESS[Clear local account scope; return to access]
```

### F25 · Platform-admin action with fresh authorization
```mermaid
flowchart TD
  A[S27 Settings Admin entry] --> CHECK[GET /v1/admin/me]
  CHECK -->|not admin| G07[G07 back to Settings]
  CHECK -->|admin| S92[S92 admin overview]
  S92 --> S93[S93 users and sessions]
  S92 --> S94[S94 engine and service controls]
  S93 --> O38[O38 exact target and consequence]
  S94 --> O38
  O38 --> ROLE{Fresh admin check}
  ROLE -->|lost| CLOSE[G07 close admin stack]
  ROLE -->|valid and confirmed| WRITE[Perform audited write]
  WRITE --> RESULT[Show actual result or D07 unknown outcome]
```


---------------------------------------------------------------------------------------------------------------------
## Antigravity Flows (F40–F59: Commerce, Money, Learning, and Creation)

### F40 · Counter POS sale with multi-tender and receipt
```mermaid
flowchart TD
  A[S23 New Sale] --> S24[S24 Sale Counter]
  S24 --> B[Scan barcode O-SCAN or type name]
  B --> C{In stock? D60}
  C -->|no| C1[D60 Out of stock warning] --> S24
  C -->|yes| D[Line item added to cart]
  D --> E{Debtor customer?}
  E -->|yes| CR{Under credit limit? D61}
  CR -->|exceeded| D61[D61 Require cash/override] --> S24
  CR -->|ok| PAY[Select tender O42: Cash / Card / Credit / Split]
  E -->|no| PAY
  PAY --> S[POST /v1/shop/sales]
  S --> R[N31 Sale Receipt]
  R --> P[Print thermal receipt GET /sales/id/receipt]
  R --> M[Share WhatsApp receipt S71]
  R --> DONE[S23 Shop updated]
```

### F41 · Auto-reorder plan to stock-in receiving
```mermaid
flowchart TD
  A[S25 Low stock alert / S23 KPI] --> N33[N33 Suppliers & POs]
  N33 --> B[Suggest reorder plan: group low stock by supplier]
  B --> C[Draft PO created O44: status draft]
  C --> D[Submit PO to supplier: requires approval D20]
  D -->|approved| SUB[POST /purchase-orders/id/submit]
  SUB --> REC{Goods arrive at dock}
  REC --> E[POST /purchase-orders/id/receive O43]
  E --> FEFO[Record lot batch # and expiry date S85]
  FEFO --> UP[Stock level updated in S25]
```

### F42 · Log expense from camera receipt scan
```mermaid
flowchart TD
  A[Home S11 / Money S32 scan icon] --> PERM{Camera allowed? D11}
  PERM -->|first time| OP[O-PERM] --> CAM[O-SCAN camera]
  PERM -->|yes| CAM
  CAM --> OCR[S18 OCR receipt extraction]
  OCR --> PRE[S33 Expense sheet prefilled: amount, merchant, date]
  PRE --> CAT[Select category]
  CAT --> BDG{Exceeds monthly budget? D66}
  BDG -->|yes| D66[D66 Budget warning: $X over budget] --> SAVE[POST /v1/finance/expenses]
  BDG -->|no| SAVE
  SAVE --> DONE[S32 updated with net savings & budget utilization]
```

### F43 · Teacher live classroom assessment and grade release
```mermaid
flowchart TD
  A[S69 Teacher toolkit / N26 Quiz] --> S37[S37 Live Quiz Host Console]
  S37 --> PIN[Displays 6-char PIN #A7X9K2 and QR code S38/S39]
  STU[Students on phones] --> S38[S38 Enter PIN or scan QR]
  S38 --> N27[N27 Take quiz: timer active, radio choices]
  N27 --> SUB[POST /education/quizzes/id/mark]
  SUB --> HIST[S37 Responses so far (live chart = proposed, GAP)]
  S37 --> END[Teacher ends quiz session]
  END --> GB[Scores sent to S83 Gradebook as draft]
  GB --> REL{Teacher clicks Release Grades D71}
  REL -->|confirm approval| PUB[POST /v1/education/release-grades: marking draft + final score/feedback into the teacher gradebook]
  PUB --> DONE[S83 gradebook updated; students see results in N28 only where the share/exam window allows; parent message is a separate optional draft S71]
```

### F44 · Uploaded document to spaced flashcards and exam plan
```mermaid
flowchart TD
  A[N10 Document Library] --> N11[N11 Document Detail: chapter PDF]
  N11 --> ACT[Tap 'Convert to Flashcards / Quiz']
  ACT --> AI[edu_lecture_capture: extract terms & cards]
  AI --> S34[S34 Study Deck created: 40 cards]
  S34 --> EXAM{Exam target date set?}
  EXAM -->|yes| PLAN[S36 Generate Spaced Revision Plan]
  PLAN --> CLASH{Calendar conflict? D67}
  CLASH -->|clash| D67[D67 Find next free slot] --> CAL[S42 Calendar study blocks scheduled]
  CLASH -->|ok| CAL
  S34 --> REV[S35 Review session: SM-2 recall rating 0-5]
```

### F45 · Web research to structured spreadsheet
```mermaid
flowchart TD
  A[S75 Web saves & search] --> Q[Enter query: 'Commodity market prices 2026']
  Q --> RES[web_search: retrieve sources via SearXNG/DuckDuckGo or optional Tavily]
  RES --> READ[web_read: strip boilerplate, view article text]
  READ --> TAB[web_page_tables: detect HTML pricing table]
  TAB --> CONV[POST /search/page/tables/spreadsheet O59]
  CONV --> XLSX[Native Excel .xlsx file created in N10 Documents]
  XLSX --> SHARE[Share via O-SHARE or open in Files S74]
```

### F07 · Learning goal from first idea to daily lesson (added 18 Nov)
```mermaid
flowchart TD
  A[Tools › Learn S34 / Ask STEER 'help me pass my exam'] --> G[S36B New goal: goal, date, days per week]
  G -->|edu_goal_create| P[edu_goal_plan: daily tasks to the date]
  P --> M[Add materials: course details, books, PDFs, sites, YouTube links]
  M -->|YouTube link| YT[edu_youtube_transcript: captions only; no captions -> say so plainly]
  M --> H[Home 'Keep learning' + Day plan block for today's lesson]
  H -->|Start today's lesson| L[Lesson / flashcards / quiz tool pages]
  L -->|check-in| PR[edu_goal_progress; behind plan -> edu_goal_replan proposal, you accept or keep]
```

### F08 · Day plan with reminders and an optional alarm (added 18 Nov)
```mermaid
flowchart TD
  A[Home Up next / Tools › Plan / 'plan my day'] --> N[N39 Day plan: goal + blocks]
  N -->|Add block| B[Block sheet: title, start, reminder lead times up to 3, Important]
  B -->|Important on| AL{Phone allows exact alarms?}
  AL -->|yes| AA[Alarm set for that block]
  AL -->|no| RR['This block will remind you instead']
  B --> NP{Notification permission?}
  NP -->|no| OP[O-PERM with one-line reason] --> N
  N -->|Ask STEER to suggest| S[STEER proposal; you accept, edit or ignore; nothing changes on its own]
  N -->|Save| RC[Receipt: 'Plan saved · 4 reminders · 1 alarm'; quiet hours respected]
```

### F09 · Teach STEER a skill and reuse it (added 18 Nov)
```mermaid
flowchart TD
  A[S16 composer: /skill-creator 'my weekly stock report'] --> D[STEER drafts the skill: name, description, steps, tools]
  D --> AP[S19 approval: exact skill text (skill_create needs approval)]
  AP -->|approve| SV[Saved in Settings › Skills]
  AP -->|reject| X[Nothing saved]
  SV --> U[Later: /skill weekly-stock-report or STEER picks it by description]
  U --> R[Run with the skill's instructions; trail shows 'Used one of your skills']
  SV -->|edit| E[skill_update -> approval again]
```

### F10 · Slash commands and model choice (added 18 Nov)
```mermaid
flowchart TD
  A[S16 composer: type '/'] --> L[Command list: /model /skill /skill-creator /tools /voice /new /help]
  L -->|/model| M[O-MODEL: Smart, Fast, your saved models; 'Keep as my default'] --> C[Chat continues with that model]
  L -->|/tools| T[List of tools STEER can use, each opens its tool page]
  L -->|/voice| V[S99 Voice]
  L -->|/new| N[New chat]
  L -->|/help| H[What STEER can do; no AI used]
```

