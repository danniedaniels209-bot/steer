"""Step-by-step guides for getting each key a user needs (shown in Me › My AI keys and Me › Web search).
Everyone except the platform owner must bring their own keys (steer/llm/keys_policy.py)."""

from __future__ import annotations

GUIDES = [
    {"provider": "nim", "name": "NVIDIA", "needed_for": "AI chat, agent work, FLUX images", "cost": "free credits to start",
     "url": "https://build.nvidia.com", "key_starts_with": "nvapi-", "where": "Me › My AI keys › Add key › NVIDIA",
     "steps": ["Open build.nvidia.com and sign in or create a free NVIDIA account.",
               "Open any model page (for example a Llama model).",
               "Tap 'Get API Key', then 'Generate Key'.",
               "Copy the key (it starts with nvapi-).",
               "In STEER: Me › My AI keys › Add key › NVIDIA, paste it, tap Save, then Test."]},
    {"provider": "openrouter", "name": "OpenRouter", "needed_for": "AI chat (many models, some free)", "cost": "free models available",
     "url": "https://openrouter.ai/keys", "key_starts_with": "sk-or-v1-", "where": "Me › My AI keys › Add key › OpenRouter",
     "steps": ["Open openrouter.ai and sign in.", "Go to Keys and tap 'Create Key'; give it a name.",
               "Copy the key (it starts with sk-or-v1-). It is shown only once.",
               "In STEER: Me › My AI keys › Add key › OpenRouter, paste it, tap Save, then Test."]},
    {"provider": "groq", "name": "Groq", "needed_for": "voice: turning recordings into text", "cost": "free plan",
     "url": "https://console.groq.com/keys", "key_starts_with": "gsk_", "where": "Me › My AI keys › Add key › Groq",
     "steps": ["Open console.groq.com and sign in.", "Go to API Keys and tap 'Create API Key'.",
               "Copy the key (it starts with gsk_).", "In STEER: Me › My AI keys › Add key › Groq, paste it, tap Save, then Test."]},
    {"provider": "tavily", "name": "Tavily", "needed_for": "better web search", "cost": "free 1,000 searches a month",
     "url": "https://app.tavily.com", "key_starts_with": "tvly-", "where": "Me › Web search",
     "steps": ["Open app.tavily.com and sign up (no card).", "Find your key in the API Keys section (it starts with tvly-).",
               "Copy it.", "In STEER: Me › Web search, paste it and tap 'Save and test'."]},
]


def guides() -> dict:
    return {"rule": "STEER uses your own keys. Each one below is free to start; add at least NVIDIA or OpenRouter.",
            "guides": GUIDES}
