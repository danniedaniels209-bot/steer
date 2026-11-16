"""Generate STEER user-flow diagrams (Mermaid) as HTML, render each to PNG with headless Chrome, crop to content."""
import pathlib
import subprocess

from PIL import Image, ImageChops

HERE = pathlib.Path(__file__).parent
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
OUT = pathlib.Path(r"C:\Users\USER\steer\docs\design\user-flows")
OUT.mkdir(parents=True, exist_ok=True)

CLASSES = """
classDef start fill:#12324A,stroke:#7DD3FC,stroke-width:2px,color:#EEF2FF
classDef endn fill:#0F3B2E,stroke:#34D399,stroke-width:2px,color:#EEF2FF
classDef screen fill:#141B2D,stroke:#3A4B73,stroke-width:1.5px,color:#EEF2FF
classDef decision fill:#3A2E10,stroke:#FBBF24,stroke-width:1.5px,color:#FEF3C7
classDef system fill:#2A2147,stroke:#A78BFA,stroke-width:1.5px,color:#EDE9FE
classDef danger fill:#3B1416,stroke:#F87171,stroke-width:1.5px,color:#FEE2E2
classDef approval fill:#10283B,stroke:#7DD3FC,stroke-width:2px,stroke-dasharray:5 3,color:#E0F2FE
"""

FLOWS = [
    ("01-first-time-setup", "1. First-time setup", "From opening the app for the first time to the Today screen.", """
flowchart TD
A(["Opens STEER for the first time"]):::start --> B["Splash screen"]:::screen --> C{"Has an account?"}:::decision
C -- "No" --> D["Create account<br/>name, email, password"]:::screen
C -- "Yes" --> E["Sign in"]:::screen
E --> F{"Details correct?"}:::decision
F -- "No" --> E1["Error under the field<br/>'Wrong email or password'"]:::danger --> E
F -- "Yes" --> T
D --> G["Onboarding welcome<br/>'10 quick questions'"]:::screen --> H{"Start or skip?"}:::decision
H -- "Skip for now" --> T
H -- "Start" --> Q1["Name · role · work"]:::screen --> Q2["Goals · time zone · currency"]:::screen
Q2 --> QV{"Answer valid?"}:::decision
QV -- "No" --> QE["Hint under the field<br/>e.g. 'use a 3-letter code like NGN'"]:::danger --> Q2
QV -- "Yes" --> Q3["Quiet hours · briefing time"]:::screen --> Q4["How much should STEER do alone?<br/>Careful · Balanced · Hands-off"]:::screen --> Q5["Writing voice (optional)"]:::screen
Q5 --> S[/"STEER saves everything: memory, profile, voice,<br/>autonomy, quiet hours, briefing schedule"/]:::system --> R["'You're all set' summary"]:::screen --> T["Today screen<br/>first day: 'No briefing yet'"]:::screen
T --> U{"Wants a briefing now?"}:::decision
U -- "Make my first briefing" --> V[/"STEER prepares a briefing"/]:::system --> W(["Briefing shown"]):::endn
U -- "Later" --> X(["First briefing arrives tomorrow at the chosen time"]):::endn
"""),
    ("02-overnight-and-morning-approvals", "2. Overnight work and morning approvals", "What STEER does while you sleep, and how you approve it in the morning.", """
flowchart TD
A(["Quiet hours start, user asleep"]):::start --> B[/"STEER checks email, calendar, bills, shop, study"/]:::system --> C{"Is the action consequential?<br/>send · pay · publish · order · delete"}:::decision
C -- "No, routine" --> E{"Autonomy setting for that area"}:::decision
C -- "Yes" --> F[/"Puts it in Approvals, never does it alone"/]:::system --> G
E -- "Off" --> E0[/"Leaves it alone, notes it in the log"/]:::system --> G
E -- "Suggest" --> E1[/"Writes a suggestion only"/]:::system --> G
E -- "Draft" --> F
E -- "Approve / Act" --> D[/"Does it: drafts, plans, reminders"/]:::system --> G
G[/"Morning: writes the briefing"/]:::system --> H["Phone notification<br/>'Your briefing is ready · 2 need you'"]:::screen --> I["Today screen"]:::screen --> J["Approval card<br/>'Send reply to Amara'"]:::approval --> K{"User decides"}:::decision
K -- "Approve" --> L[/"STEER does the action"/]:::system --> M{"Did it work?"}:::decision
M -- "Yes" --> N(["Card disappears · badge goes down"]):::endn
M -- "No" --> M1["Error on the card<br/>'Couldn't send: draft was deleted'"]:::danger
K -- "Edit" --> O["Edit sheet"]:::screen --> P{"Edit valid?"}:::decision
P -- "No" --> P1["Message under the field, sheet stays open"]:::danger --> O
P -- "Yes" --> L
K -- "Reject" --> R["Optional note: why not"]:::screen --> S[/"STEER remembers this as a preference"/]:::system --> T(["Card removed"]):::endn
K -- "Not now" --> U(["Stays in the Approvals tab"]):::endn
"""),
    ("03-ask-steer", "3. Ask STEER to do something", "Typing or speaking a request from the Ask bar or the Chat tab.", """
flowchart TD
A(["User needs something done"]):::start --> B{"How?"}:::decision
B -- "Type in the Ask bar or Chat" --> C["Message sent"]:::screen
B -- "Hold the mic" --> V["Speaks the request"]:::screen --> V2[/"Turns speech into text"/]:::system --> C
C --> D[/"STEER plans and uses its tools<br/>big jobs are split between sub-agents"/]:::system
D --> X{"AI reachable?"}:::decision
X -- "No" --> X1["Card: 'Can't reach the AI. Try again'"]:::danger --> C
X -- "Yes" --> E{"Needs a consequential action?"}:::decision
E -- "No" --> F["Answer card with the result<br/>and which tools were used"]:::screen --> G{"Anything else?"}:::decision
G -- "Tap a suggestion chip" --> D
G -- "Done" --> Z(["Task finished"]):::endn
E -- "Yes" --> H["Reply: 'This is waiting for your approval'"]:::approval --> I["Tap Review"]:::screen --> J["Approvals tab"]:::screen --> K(["Approve · Edit · Reject"]):::endn
"""),
    ("04-shop-sale-and-debts", "4. Record a sale and chase what's owed", "A shop owner records a sale; STEER handles stock and customer credit.", """
flowchart TD
A(["Customer buys something"]):::start --> B{"How does the owner record it?"}:::decision
B -- "Says it" --> C["Ask bar: 'Sold 3 blue banners, 10% off,<br/>Mama Tobi paid half by transfer'"]:::screen
B -- "Uses the till" --> D["New sale: items · discount · payment"]:::screen
B -- "Scans a barcode" --> D
C --> E[/"STEER records the sale, discount, payment and credit"/]:::system
D --> E
E --> F["Receipt card: 'Mama Tobi owes 10,125'"]:::screen
E --> G{"Stock below reorder level?"}:::decision
G -- "Yes" --> H[/"Drafts an order to the supplier"/]:::system --> I["Approval: 'Order 10 bags of flour from Kola'"]:::approval --> J{"Owner decides"}:::decision
J -- "Approve" --> J1(["Order sent to supplier"]):::endn
J -- "Change amount" --> J2["Edit sheet"]:::screen --> J1
G -- "No" --> K
E --> K{"Customer still owes money?"}:::decision
K -- "Paid in full" --> O(["Sale complete"]):::endn
K -- "Yes" --> L[/"On the due day, drafts a polite reminder"/]:::system --> M["Approval: 'Send reminder to Mama Tobi'"]:::approval --> N{"Owner decides"}:::decision
N -- "Approve" --> N1(["Reminder sent"]):::endn
N -- "Reject" --> N2(["Skipped; STEER remembers"]):::endn
E --> P[/"Evening: end-of-day summary in the briefing"/]:::system
"""),
    ("05-study-and-classroom", "5. Study for an exam, and join a live class quiz", "A student revises with STEER; a teacher runs a class quiz that works without internet.", """
flowchart TD
A(["Exam coming up"]):::start --> B["Me › Study"]:::screen --> C{"Has notes?"}:::decision
C -- "Upload notes or a photo" --> D[/"Makes flashcards and a quiz from the notes"/]:::system --> E
C -- "Uses an existing deck" --> E["Deck screen"]:::screen
E --> F["Review a card"]:::screen --> G{"How well did you know it?"}:::decision
G -- "Again · Hard · Good · Easy" --> H[/"Schedules the next review"/]:::system --> I{"More cards due?"}:::decision
I -- "Yes" --> F
I -- "No" --> J["Exam plan: day by day,<br/>around shifts and calendar"]:::screen --> K(["Daily reminders and briefing items"]):::endn
T(["Teacher starts a live quiz"]):::start --> T2["Share: code K7M4QX · QR · nearby Wi-Fi · Bluetooth"]:::screen --> S1["Student: Join a class"]:::screen --> S2{"How to join?"}:::decision
S2 -- "Type the code" --> S3
S2 -- "Scan the QR" --> S3
S2 -- "Tap nearby class" --> S3["Answers questions live"]:::screen
S3 --> S4["Leaderboard after each question"]:::screen --> S5[/"Weak topics added to the student's study plan"/]:::system --> E
"""),
    ("06a-customer-care-setup", "6a. Customer care: business owner sets it up", "Done once. After this the assistant answers customers on the website, WhatsApp or Telegram.", """
flowchart TD
O1(["Owner opens Me › Customer care"]):::start --> O2["Create workspace<br/>name · greeting · tone"]:::screen --> O3["Opening hours and time zone"]:::screen --> O4["Add knowledge<br/>FAQs · prices · policies · documents"]:::screen
O4 --> O5{"Test a question:<br/>does the assistant find the right answer?"}:::decision
O5 -- "No" --> O4
O5 -- "Yes" --> O6{"Where should problems go?"}:::decision
O6 -- "WhatsApp" --> O7["Enter the admin's WhatsApp number"]:::screen
O6 -- "Telegram" --> O8["Link the admin's Telegram chat"]:::screen
O6 -- "STEER app" --> O9["Alerts in the STEER app"]:::screen
O7 --> O10
O8 --> O10
O9 --> O10["Choose: reword my replies politely? forward customer replies? suggest FAQs?"]:::screen
O10 --> O11["Add staff: admin · agent · viewer"]:::screen --> O12["Copy the website chat code into the website"]:::screen --> O13(["Assistant is live"]):::endn
"""),
    ("06b-customer-care-journey", "6b. Customer care: a customer gets help", "The assistant answers from the business's knowledge; hard cases go to the owner's WhatsApp and the reply comes back.", """
flowchart TD
C1(["Customer opens chat on the business website"]):::start --> C2["Greeting: 'Hi! How can we help?'"]:::screen --> C3["Customer types a question"]:::screen --> C4{"Asks for a person, a refund,<br/>a complaint, or is upset?"}:::decision
C4 -- "No" --> C5[/"Assistant searches the business's knowledge only"/]:::system --> C6{"Answer found?"}:::decision
C6 -- "Yes" --> C7["Assistant replies with the answer"]:::screen --> C8{"Customer satisfied?"}:::decision
C8 -- "Yes" --> C9["Rates the chat 1 to 5"]:::screen --> C10(["Resolved"]):::endn
C8 -- "Asks something else" --> C11(["Next question goes through the same steps"]):::endn
C6 -- "Not sure twice" --> H1
C4 -- "Yes" --> H1[/"Hands over: 'Connecting you with our team'"/]:::system
H1 --> H2["Owner's WhatsApp gets a summary<br/>with a code like #K7M4"]:::approval --> H3{"Owner's reply"}:::decision
H3 -- "Writes an answer" --> H4[/"STEER rewords it politely, keeping every fact"/]:::system --> H5["Customer sees the reply"]:::screen --> H6["Owner gets 'Sent to Ada ✓'"]:::screen --> H9(["Customer's next message is forwarded to the owner"]):::endn
H4 --> H7[/"Suggests saving the answer as a new FAQ"/]:::system
H3 -- "'done'" --> C10
H3 -- "'ai'" --> H8(["Assistant takes over again"]):::endn
H2 -. "or" .-> H10["Staff reply from the Customer care inbox"]:::screen --> H5
"""),
    ("07-people-chat-calls", "7. Connect with people, chat, call and ask @steer", "Sharing your STEER ID, connecting, messaging, calling, and calling STEER into a chat.", """
flowchart TD
A(["Wants to connect with someone"]):::start --> B["Me › My STEER ID: @dan + QR"]:::screen --> C{"How to share?"}:::decision
C -- "Show QR" --> D["Other person scans it"]:::screen
C -- "Share link" --> D2["They open steer.onrender.com/p/dan"]:::screen
D --> E
D2 --> E["Connection request sent"]:::screen --> F{"Dan's choice"}:::decision
F -- "Decline" --> X(["Not connected"]):::endn
F -- "Block" --> X2(["Blocked: cannot message, call or find Dan"]):::danger
F -- "Accept" --> G["Chat opens"]:::screen --> H{"What next?"}:::decision
H -- "Message" --> I["Text, photos, files, voice notes"]:::screen
H -- "Call" --> J["Voice or video call: ring → accept or decline"]:::screen --> J2(["Call ends; shows in history"]):::endn
H -- "'@steer find the past paper'" --> K[/"STEER reads the recent chat (only when called) and does the task"/]:::system --> L["STEER replies in the chat"]:::screen
H -- "Make a team or family space" --> M["Space: shared tasks, chores, groceries, bills"]:::screen
"""),
    ("08-control-and-trust", "8. Stay in control", "Choosing keys and models, setting how much STEER does alone, and managing what it knows.", """
flowchart TD
A(["Wants to adjust STEER"]):::start --> B["Me tab"]:::screen --> C{"What to change?"}:::decision
C -- "My AI keys" --> D["Add a key: provider + key"]:::screen --> E["Test"]:::screen --> F{"Key works?"}:::decision
F -- "No" --> F1["Error: key rejected"]:::danger --> D
F -- "Yes" --> G["Set which keys are active and their order"]:::screen --> H["Choose models by ID<br/>e.g. openrouter:anthropic/claude-sonnet-4"]:::screen --> I{"Use only my keys?"}:::decision
I -- "Yes" --> I1(["Never falls back to shared keys"]):::endn
I -- "No" --> I2(["Your keys first, shared keys as backup"]):::endn
C -- "Approvals › Rules" --> J["Per area: Off · Suggest · Draft · Approve · Act"]:::screen --> J2(["Sending, paying, publishing and deleting always ask"]):::endn
C -- "What STEER knows" --> K["Memory list"]:::screen --> L{"Change it?"}:::decision
L -- "Edit or delete one" --> L1(["Updated"]):::endn
L -- "Forget everything" --> L2["Confirm"]:::danger --> L3(["Memory cleared"]):::endn
C -- "While you slept" --> M(["Timeline of every overnight action"]):::endn
C -- "Quiet hours" --> N(["Times and digest saved"]):::endn
"""),
]

HTML = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@600&display=swap" rel="stylesheet">
<style>
body{{margin:0;background:#0B0F1A;color:#EEF2FF;font-family:Inter,sans-serif}}
.wrap{{padding:40px 48px 48px;display:inline-block;min-width:900px}}
h1{{margin:0 0 6px;font-family:'Space Grotesk',sans-serif;font-size:34px;letter-spacing:-.6px}}
p{{margin:0 0 18px;color:#9AA6C4;font-size:16px}}
.legend{{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:22px;font-size:13px;color:#C7D0EA}}
.legend span{{display:inline-flex;align-items:center;gap:7px}}
.k{{width:14px;height:14px;border-radius:3px;border:1.5px solid}}
.mermaid{{font-size:15px}}
</style></head><body><div class="wrap">
<h1>{title}</h1><p>{sub}</p>
<div class="legend">
<span><i class="k" style="background:#12324A;border-color:#7DD3FC;border-radius:7px"></i>Start</span>
<span><i class="k" style="background:#141B2D;border-color:#3A4B73"></i>Screen</span>
<span><i class="k" style="background:#3A2E10;border-color:#FBBF24;transform:rotate(45deg)"></i>Decision</span>
<span><i class="k" style="background:#2A2147;border-color:#A78BFA;transform:skewX(-15deg)"></i>STEER does it</span>
<span><i class="k" style="background:#10283B;border-color:#7DD3FC;border-style:dashed"></i>Waits for approval / alert</span>
<span><i class="k" style="background:#3B1416;border-color:#F87171"></i>Error</span>
<span><i class="k" style="background:#0F3B2E;border-color:#34D399;border-radius:7px"></i>End</span>
</div>
<pre class="mermaid">
{code}
{classes}
</pre></div>
<script src="mermaid.min.js"></script>
<script>
mermaid.initialize({{startOnLoad:true, securityLevel:'loose', theme:'base',
 flowchart:{{curve:'basis', nodeSpacing:28, rankSpacing:42, padding:14, htmlLabels:true, useMaxWidth:false}},
 themeVariables:{{fontFamily:'Inter, sans-serif', fontSize:'15px', lineColor:'#7D8BB0', edgeLabelBackground:'#0B0F1A',
   clusterBkg:'#0F1526', clusterBorder:'#2A3A5E', titleColor:'#C7D0EA', textColor:'#EEF2FF', primaryTextColor:'#EEF2FF'}}}});
</script></body></html>"""


def crop(path: pathlib.Path) -> None:
    im = Image.open(path).convert("RGB")
    bg = Image.new("RGB", im.size, (11, 15, 26))
    box = ImageChops.difference(im, bg).getbbox()
    if box:
        l, t, r, b = box
        im.crop((max(0, l - 40), max(0, t - 40), min(im.width, r + 40), min(im.height, b + 40))).save(path)


if __name__ == "__main__":
    for slug, title, sub, code in FLOWS:
        page = HERE / f"{slug}.html"
        page.write_text(HTML.format(title=title, sub=sub, code=code.strip(), classes=CLASSES.strip()), encoding="utf-8")
        png = OUT / f"{slug}.png"
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1.5",
                        "--window-size=2600,3200", "--virtual-time-budget=12000", f"--user-data-dir={HERE / 'chrome-prof'}",
                        f"--screenshot={png}", page.as_uri()], capture_output=True, timeout=120)
        crop(png)
        print(slug, Image.open(png).size)
