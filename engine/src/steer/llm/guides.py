"""Step-by-step guides for getting every key or password a user can add, shown right where they paste it
(Me › My AI keys, Me › Web search, Me › Connected services). Served by GET /v1/ai/key-guides.

Everyone except the platform owner brings their own keys (steer/llm/keys_policy.py), so every provider that
Me › My AI keys accepts (llm/userkeys.py KNOWN_PROVIDERS, plus "custom") must have a guide here; a test enforces it.
Prices and site layouts change: guides say "free to start" or "paid" and send people to the provider's own page.
"""

from __future__ import annotations

AI_KEYS_PAGE = "Me › My AI keys › Add key"


def _paste(name: str) -> str:
    return f"In STEER: {AI_KEYS_PAGE} › {name}, paste it, tap Save, then Test."


GUIDES: list[dict] = [
    # ---- Recommended first: free to start -------------------------------------------------------------------
    {"provider": "nim", "kind": "ai_key", "name": "NVIDIA", "recommended": True,
     "needed_for": "AI chat and agent work, FLUX images, document search", "cost": "free credits to start",
     "url": "https://build.nvidia.com", "key_starts_with": "nvapi-", "where": f"{AI_KEYS_PAGE} › NVIDIA",
     "steps": ["Open build.nvidia.com and sign in or create a free NVIDIA account.",
               "Open any model page (for example a Llama model).",
               "Tap 'Get API Key', then 'Generate Key'.",
               "Copy the key (it starts with nvapi-).",
               _paste("NVIDIA")]},
    {"provider": "openrouter", "kind": "ai_key", "name": "OpenRouter", "recommended": True,
     "needed_for": "AI chat with many models (some free), image models you pay for yourself, natural voice", "cost": "free models available",
     "url": "https://openrouter.ai/keys", "key_starts_with": "sk-or-v1-", "where": f"{AI_KEYS_PAGE} › OpenRouter",
     "steps": ["Open openrouter.ai and sign in (Google or email).",
               "Go to Keys and tap 'Create Key'; give it a name such as STEER.",
               "Copy the key (it starts with sk-or-v1-). It is shown only once.",
               _paste("OpenRouter")]},
    {"provider": "groq", "kind": "ai_key", "name": "Groq", "recommended": True,
     "needed_for": "voice: turning your recordings into text (also fast AI chat)", "cost": "free plan",
     "url": "https://console.groq.com/keys", "key_starts_with": "gsk_", "where": f"{AI_KEYS_PAGE} › Groq",
     "steps": ["Open console.groq.com and sign in.",
               "Go to API Keys and tap 'Create API Key'.",
               "Copy the key (it starts with gsk_).",
               _paste("Groq")]},
    {"provider": "gemini", "kind": "ai_key", "name": "Google Gemini", "recommended": False,
     "needed_for": "AI chat with Google's Gemini models", "cost": "free tier with daily limits",
     "url": "https://aistudio.google.com/apikey", "key_starts_with": "AIza", "where": f"{AI_KEYS_PAGE} › Gemini",
     "steps": ["Open aistudio.google.com/apikey and sign in with a Google account.",
               "Tap 'Create API key' (choose or create a project if asked).",
               "Copy the key (it starts with AIza).",
               _paste("Gemini")]},
    {"provider": "mistral", "kind": "ai_key", "name": "Mistral", "recommended": False,
     "needed_for": "AI chat with Mistral models", "cost": "free 'Experiment' plan (phone number check), paid plans",
     "url": "https://console.mistral.ai/api-keys", "key_starts_with": "", "where": f"{AI_KEYS_PAGE} › Mistral",
     "steps": ["Open console.mistral.ai and create an account.",
               "Choose a plan (the free 'Experiment' plan asks you to verify a phone number).",
               "Open API Keys and tap 'Create new key'.",
               "Copy the key (it is shown only once).",
               _paste("Mistral")]},
    # ---- Paid: only if you already use them -----------------------------------------------------------------
    {"provider": "openai", "kind": "ai_key", "name": "OpenAI", "recommended": False,
     "needed_for": "AI chat with GPT models", "cost": "paid: add credit on your OpenAI account first",
     "url": "https://platform.openai.com/api-keys", "key_starts_with": "sk-", "where": f"{AI_KEYS_PAGE} › OpenAI",
     "steps": ["Open platform.openai.com and sign in (this is separate from a ChatGPT subscription).",
               "Add a payment method and some credit under Billing.",
               "Open API keys and tap 'Create new secret key'.",
               "Copy the key (it starts with sk-). It is shown only once.",
               _paste("OpenAI")]},
    {"provider": "deepseek", "kind": "ai_key", "name": "DeepSeek", "recommended": False,
     "needed_for": "AI chat with DeepSeek models", "cost": "paid: low prices, top up first",
     "url": "https://platform.deepseek.com/api_keys", "key_starts_with": "sk-", "where": f"{AI_KEYS_PAGE} › DeepSeek",
     "steps": ["Open platform.deepseek.com and sign in.",
               "Top up a small balance.",
               "Open API keys and tap 'Create new API key'.",
               "Copy the key (it starts with sk-). It is shown only once.",
               _paste("DeepSeek")]},
    {"provider": "xai", "kind": "ai_key", "name": "xAI (Grok)", "recommended": False,
     "needed_for": "AI chat with Grok models", "cost": "paid credits",
     "url": "https://console.x.ai", "key_starts_with": "xai-", "where": f"{AI_KEYS_PAGE} › xAI",
     "steps": ["Open console.x.ai and sign in.",
               "Add credits under Billing.",
               "Open API Keys and create a key.",
               "Copy the key (it starts with xai-).",
               _paste("xAI")]},
    # ---- Advanced ------------------------------------------------------------------------------------------
    {"provider": "ollama", "kind": "ai_key", "name": "Ollama (your own computer)", "recommended": False,
     "needed_for": "AI chat with models running on a computer you control", "cost": "free, but needs your own computer",
     "url": "https://ollama.com/download", "key_starts_with": "", "where": f"{AI_KEYS_PAGE} › Ollama",
     "steps": ["Not available on the public STEER server: for safety it only talks to public HTTPS services.",
               "It works only on a STEER server you run yourself in development mode, on the same network as Ollama.",
               "Install Ollama from ollama.com/download and start a model, for example: ollama run llama3.1",
               "In STEER: Add key › Ollama, set the address (for example http://localhost:11434/v1), leave the key empty, "
               "then tap Save and Test."]},
    {"provider": "custom", "kind": "ai_key", "name": "Other (OpenAI-compatible)", "recommended": False,
     "needed_for": "any AI service that offers an OpenAI-compatible API", "cost": "depends on the service",
     "url": "", "key_starts_with": "", "where": f"{AI_KEYS_PAGE} › Custom",
     "steps": ["The service needs a public https:// address that the STEER owner has approved; if it isn't approved yet, "
               "saving shows 'must be approved', so ask the owner to add it.",
               "Find the service's 'OpenAI-compatible' base address (it usually ends in /v1) and create an API key there.",
               "In STEER: Add key › Custom, enter the base address, the key and a model name.",
               "Tap Save, then Test."]},
    # ---- Not AI keys, but keys/passwords people need for other features --------------------------------------
    {"provider": "tavily", "kind": "search_key", "name": "Tavily", "recommended": True,
     "needed_for": "better web search (free search works without it)", "cost": "free 1,000 searches a month",
     "url": "https://app.tavily.com", "key_starts_with": "tvly-", "where": "Me › Web search",
     "steps": ["Open app.tavily.com and sign up (no card needed).",
               "Find your key in the API Keys section (it starts with tvly-).",
               "Copy it.",
               "In STEER: Me › Web search, paste it and tap 'Save and test'."]},
    {"provider": "gmail", "kind": "email_password", "name": "Gmail app password", "recommended": False,
     "needed_for": "reading your inbox and sending email from your Gmail address", "cost": "free",
     "url": "https://myaccount.google.com/apppasswords", "key_starts_with": "", "where": "Me › Connected services › Email",
     "steps": ["Turn on 2-Step Verification for your Google account (myaccount.google.com › Security) if it is off.",
               "Open myaccount.google.com/apppasswords.",
               "Type a name such as STEER and tap Create.",
               "Copy the 16-letter password (spaces don't matter). Use it instead of your normal password.",
               "In STEER: Me › Connected services › Email inbox (and Email sending), choose Gmail, enter your address "
               "and paste the app password, then tap Connect / Send test email."]},
    {"provider": "outlook", "kind": "email_password", "name": "Outlook / Microsoft app password", "recommended": False,
     "needed_for": "reading and sending email from Outlook.com or Hotmail", "cost": "free",
     "url": "https://account.microsoft.com/security", "key_starts_with": "", "where": "Me › Connected services › Email",
     "steps": ["Turn on two-step verification at account.microsoft.com › Security.",
               "Under Advanced security options, choose 'Create a new app password'.",
               "Copy the password shown.",
               "In STEER: Me › Connected services › Email inbox (and Email sending), choose Outlook, enter your address "
               "and paste the app password, then tap Connect / Send test email.",
               "Some work or school accounts block app passwords; ask your administrator if the option is missing."]},
]


def guides() -> dict:
    return {"rule": "STEER uses your own keys. Start with NVIDIA or OpenRouter (both free to start); add Groq for voice "
                    "and Tavily for better web search. Your keys are stored encrypted and used only for you.",
            "start_with": [g["provider"] for g in GUIDES if g.get("recommended")],
            "guides": GUIDES}


def guide_for(provider: str) -> dict | None:
    """The guide for one provider, for "add your own key" messages that link straight to the right steps."""
    return next((g for g in GUIDES if g["provider"] == provider), None)
