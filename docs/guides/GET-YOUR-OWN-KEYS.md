# Get your own keys for STEER

STEER uses **your own** keys: they are free to start, stored encrypted, and used only for you.
The same steps appear in the app, next to where you paste each key.

**Start with:** NVIDIA or OpenRouter (AI), Groq (voice), Tavily (better web search).

_Generated from `engine/src/steer/llm/guides.py`; edit that file, not this page._

## AI keys (Me › My AI keys)

### NVIDIA (recommended)

- **What it unlocks:** AI chat and agent work, FLUX images, document search
- **Cost:** free credits to start
- **Website:** https://build.nvidia.com
- **The key starts with:** `nvapi-`
- **Where it goes in STEER:** Me › My AI keys › Add key › NVIDIA

1. Open build.nvidia.com and sign in or create a free NVIDIA account.
2. Open any model page (for example a Llama model).
3. Tap 'Get API Key', then 'Generate Key'.
4. Copy the key (it starts with nvapi-).
5. In STEER: Me › My AI keys › Add key › NVIDIA, paste it, tap Save, then Test.

### OpenRouter (recommended)

- **What it unlocks:** AI chat with many models (some free), Recraft images, natural voice
- **Cost:** free models available
- **Website:** https://openrouter.ai/keys
- **The key starts with:** `sk-or-v1-`
- **Where it goes in STEER:** Me › My AI keys › Add key › OpenRouter

1. Open openrouter.ai and sign in (Google or email).
2. Go to Keys and tap 'Create Key'; give it a name such as STEER.
3. Copy the key (it starts with sk-or-v1-). It is shown only once.
4. In STEER: Me › My AI keys › Add key › OpenRouter, paste it, tap Save, then Test.

### Groq (recommended)

- **What it unlocks:** voice: turning your recordings into text (also fast AI chat)
- **Cost:** free plan
- **Website:** https://console.groq.com/keys
- **The key starts with:** `gsk_`
- **Where it goes in STEER:** Me › My AI keys › Add key › Groq

1. Open console.groq.com and sign in.
2. Go to API Keys and tap 'Create API Key'.
3. Copy the key (it starts with gsk_).
4. In STEER: Me › My AI keys › Add key › Groq, paste it, tap Save, then Test.

### Google Gemini

- **What it unlocks:** AI chat with Google's Gemini models
- **Cost:** free tier with daily limits
- **Website:** https://aistudio.google.com/apikey
- **The key starts with:** `AIza`
- **Where it goes in STEER:** Me › My AI keys › Add key › Gemini

1. Open aistudio.google.com/apikey and sign in with a Google account.
2. Tap 'Create API key' (choose or create a project if asked).
3. Copy the key (it starts with AIza).
4. In STEER: Me › My AI keys › Add key › Gemini, paste it, tap Save, then Test.

### Mistral

- **What it unlocks:** AI chat with Mistral models
- **Cost:** free 'Experiment' plan (phone number check), paid plans
- **Website:** https://console.mistral.ai/api-keys
- **Where it goes in STEER:** Me › My AI keys › Add key › Mistral

1. Open console.mistral.ai and create an account.
2. Choose a plan (the free 'Experiment' plan asks you to verify a phone number).
3. Open API Keys and tap 'Create new key'.
4. Copy the key (it is shown only once).
5. In STEER: Me › My AI keys › Add key › Mistral, paste it, tap Save, then Test.

### OpenAI

- **What it unlocks:** AI chat with GPT models
- **Cost:** paid: add credit on your OpenAI account first
- **Website:** https://platform.openai.com/api-keys
- **The key starts with:** `sk-`
- **Where it goes in STEER:** Me › My AI keys › Add key › OpenAI

1. Open platform.openai.com and sign in (this is separate from a ChatGPT subscription).
2. Add a payment method and some credit under Billing.
3. Open API keys and tap 'Create new secret key'.
4. Copy the key (it starts with sk-). It is shown only once.
5. In STEER: Me › My AI keys › Add key › OpenAI, paste it, tap Save, then Test.

### DeepSeek

- **What it unlocks:** AI chat with DeepSeek models
- **Cost:** paid: low prices, top up first
- **Website:** https://platform.deepseek.com/api_keys
- **The key starts with:** `sk-`
- **Where it goes in STEER:** Me › My AI keys › Add key › DeepSeek

1. Open platform.deepseek.com and sign in.
2. Top up a small balance.
3. Open API keys and tap 'Create new API key'.
4. Copy the key (it starts with sk-). It is shown only once.
5. In STEER: Me › My AI keys › Add key › DeepSeek, paste it, tap Save, then Test.

### xAI (Grok)

- **What it unlocks:** AI chat with Grok models
- **Cost:** paid credits
- **Website:** https://console.x.ai
- **The key starts with:** `xai-`
- **Where it goes in STEER:** Me › My AI keys › Add key › xAI

1. Open console.x.ai and sign in.
2. Add credits under Billing.
3. Open API Keys and create a key.
4. Copy the key (it starts with xai-).
5. In STEER: Me › My AI keys › Add key › xAI, paste it, tap Save, then Test.

### Ollama (your own computer)

- **What it unlocks:** AI chat with models running on a computer you control
- **Cost:** free, but needs your own computer
- **Website:** https://ollama.com/download
- **Where it goes in STEER:** Me › My AI keys › Add key › Ollama

1. Not available on the public STEER server: for safety it only talks to public HTTPS services.
2. It works only on a STEER server you run yourself in development mode, on the same network as Ollama.
3. Install Ollama from ollama.com/download and start a model, for example: ollama run llama3.1
4. In STEER: Add key › Ollama, set the address (for example http://localhost:11434/v1), leave the key empty, then tap Save and Test.

### Other (OpenAI-compatible)

- **What it unlocks:** any AI service that offers an OpenAI-compatible API
- **Cost:** depends on the service
- **Where it goes in STEER:** Me › My AI keys › Add key › Custom

1. The service needs a public https:// address that the STEER owner has approved; if it isn't approved yet, saving shows 'must be approved', so ask the owner to add it.
2. Find the service's 'OpenAI-compatible' base address (it usually ends in /v1) and create an API key there.
3. In STEER: Add key › Custom, enter the base address, the key and a model name.
4. Tap Save, then Test.

## Web search key (Me › Web search)

### Tavily (recommended)

- **What it unlocks:** better web search (free search works without it)
- **Cost:** free 1,000 searches a month
- **Website:** https://app.tavily.com
- **The key starts with:** `tvly-`
- **Where it goes in STEER:** Me › Web search

1. Open app.tavily.com and sign up (no card needed).
2. Find your key in the API Keys section (it starts with tvly-).
3. Copy it.
4. In STEER: Me › Web search, paste it and tap 'Save and test'.

## Email app passwords (Me › Connected services)

### Gmail app password

- **What it unlocks:** reading your inbox and sending email from your Gmail address
- **Cost:** free
- **Website:** https://myaccount.google.com/apppasswords
- **Where it goes in STEER:** Me › Connected services › Email

1. Turn on 2-Step Verification for your Google account (myaccount.google.com › Security) if it is off.
2. Open myaccount.google.com/apppasswords.
3. Type a name such as STEER and tap Create.
4. Copy the 16-letter password (spaces don't matter). Use it instead of your normal password.
5. In STEER: Me › Connected services › Email inbox (and Email sending), choose Gmail, enter your address and paste the app password, then tap Connect / Send test email.

### Outlook / Microsoft app password

- **What it unlocks:** reading and sending email from Outlook.com or Hotmail
- **Cost:** free
- **Website:** https://account.microsoft.com/security
- **Where it goes in STEER:** Me › Connected services › Email

1. Turn on two-step verification at account.microsoft.com › Security.
2. Under Advanced security options, choose 'Create a new app password'.
3. Copy the password shown.
4. In STEER: Me › Connected services › Email inbox (and Email sending), choose Outlook, enter your address and paste the app password, then tap Connect / Send test email.
5. Some work or school accounts block app passwords; ask your administrator if the option is missing.

## Keep your keys safe

- Never share a key in chats, screenshots or emails. If one leaks, delete it on the provider's site and add a new one.
- STEER shows only the last 4 characters of a saved key. Remove a key anytime: Me › My AI keys › the key › Remove.
