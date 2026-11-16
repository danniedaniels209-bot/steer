# Get your free web search key (Tavily)

STEER searches the web with **your own** free Tavily key. Each person adds their own key, so nobody runs out because of someone else.

- Free plan: 1,000 credits a month, resets on the 1st. A normal search uses 1 credit.
- No credit card needed.
- Your key is stored encrypted on the STEER server and used only for your searches.
- Without a key, STEER still searches using a free fallback, but results are slower, have less detail, and can be blocked when many people share one server.

## Steps

1. **Open Tavily.** Go to https://app.tavily.com.
2. **Create a free account.** Tap Sign up and use Google, GitHub or your email. No card is asked for.
3. **Find your API key.** After signing in you land on the dashboard. Your key is in the **API Keys** section and starts with `tvly-`.
4. **Copy it.** Tap the copy icon next to the key. Keep it private: anyone who has it can use your searches.
5. **Paste it into STEER.** In STEER go to **Me › Web search**, paste the key and tap **Save and test**.
6. **Done.** You'll see **Working**. From now on your searches use your key. You can turn it off or remove it there at any time.

## Tips

- In Tavily you can set a monthly limit on the key so it never goes over.
- If searches stop working near the end of the month, your free credits are used up. They come back on the 1st.
- Never share the key in a chat or a screenshot.

## If something goes wrong

| STEER says | What to do |
|---|---|
| Key rejected | The key was wrong or deleted. Copy it again from app.tavily.com and save it. |
| Free searches used up | They reset on the 1st, or upgrade in Tavily. STEER uses the free fallback meanwhile. |
| Tavily is busy | Too many searches at once. Wait a minute. |
| Couldn't reach Tavily | Check your internet connection. |

## For developers

- Guide data for the app screen: `GET /v1/search/keys/guide`
- Status: `GET /v1/search/keys` · Save and test: `PUT /v1/search/keys/tavily {"api_key", "label"?, "test"?}` · Test again: `POST /v1/search/keys/tavily/test` · On/off: `PATCH /v1/search/keys/tavily {"enabled"}` · Remove: `DELETE /v1/search/keys/tavily`
- `GET /v1/search` returns `used` ("your_key" or "free"), `notice` (plain message) and `own_key_error`.
- Search order: the user's own key, then the server chain (`SEARCH_PROVIDERS`, default `searxng,duckduckgo`). A shared server Tavily key is used only if `tavily` is listed there.
- Requires `STEER_SECRET_KEY` (a Fernet key) on the server to store keys; without it, saving returns 503 and search uses the free fallback.
