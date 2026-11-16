# Nonvisual business support client

This dependency-free ES module wraps STEER's public support HTTP API and visitor socket. It creates no UI. Serve it from your own application when a widget is implemented; no business credentials belong in the browser.

```js
import { SupportClient } from './client.mjs';

const client = new SupportClient({
  baseUrl: 'https://your-steer-server.example',
  publicKey: 'PUBLIC_KEY_FROM_WORKSPACE',
});
const business = await client.info();
const session = await client.start({ name: 'Customer' }); // optional email
const closeStream = client.connect({
  onEvent: event => handleSupportEvent(event),
  onError: error => showConnectionState(error),
});
await client.send('What are your opening hours?');
const history = await client.history();
await client.rate(5, 'Helpful');
closeStream();
client.clear();
```

The example handler functions are supplied by the eventual application. The server's workspace `allowed_origins` must include your website origin for cross-origin HTTP. HTTPS is required outside local development. Use a workspace public key, never a staff JWT or provider token.

Visitor tokens are memory-only. Reloading or `clear()` loses access to the old visitor session; it does not erase the server's business records. A late start/history response cannot replace a cleared or newer session. `disconnect()` only closes the socket; `clear()` also removes the token.

Stream events: `auth.ok`, `support.history`, `support.message`, `support.status`, `pong`, `error`. Use HTTP to send messages; the socket only supports ping and receiving. No automatic reconnect or POST retry is performed. If a send times out, fetch history before considering another send: the original may have committed.

HTTP failures throw a generic error with `error.status`, without reflecting the remote response body. Typical recovery: 401 start a new visitor session, 403 check allowed origins, 404 check workspace, 422 fix input, 429 wait, network/server error retain the draft. The current rating API saves feedback; rating does not resolve a ticket.

Run checks with `node --test client.test.mjs`. See [support channels](../../docs/SUPPORT-CHANNELS.md) for server setup and delivery limits.
