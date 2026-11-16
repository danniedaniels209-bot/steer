/** Nonvisual browser transport. No DOM, widgets, analytics, cookies or persistent token storage. */
export class SupportClient {
  constructor({ baseUrl, publicKey, fetchImpl = globalThis.fetch, WebSocketImpl = globalThis.WebSocket }) {
    const base = new URL(baseUrl);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
      throw new Error('Use an HTTP(S) support server URL without credentials or URL parameters');
    }
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(publicKey)) throw new Error('Invalid public business key');
    this.baseUrl = base.toString().replace(/\/$/, '');
    this.publicKey = publicKey;
    this.fetchImpl = fetchImpl;
    this.WebSocketImpl = WebSocketImpl;
    this.visitorToken = null;
    this.socket = null;
    this.sessionEpoch = 0;
  }

  async request(path, { method = 'GET', body, authenticated = false } = {}) {
    if (authenticated && !this.visitorToken) throw new Error('Start a support session first');
    const epoch = this.sessionEpoch;
    const response = await this.fetchImpl(`${this.baseUrl}/pub/support/${encodeURIComponent(this.publicKey)}${path}`, {
      method, credentials: 'omit', redirect: 'error',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(authenticated ? { 'X-Visitor-Token': this.visitorToken } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      const error = new Error(`Support request failed (${response.status})`);
      error.status = response.status;
      throw error; // Do not reflect remote HTML, private response bodies or credentials.
    }
    const result = await response.json();
    if (authenticated && epoch !== this.sessionEpoch) throw new Error('Support session changed');
    return result;
  }

  info() { return this.request(''); }

  async start({ name, email } = {}) {
    const epoch = ++this.sessionEpoch;
    this.disconnect();
    this.visitorToken = null;
    const result = await this.request('/start', { method: 'POST', body: { name, email } });
    if (epoch !== this.sessionEpoch) throw new Error('Support session changed');
    if (typeof result.visitor_token !== 'string' || result.visitor_token.length < 20) throw new Error('Invalid support session response');
    this.visitorToken = result.visitor_token;
    return { greeting: result.greeting, open_now: result.open_now };
  }

  send(text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw new Error('Enter 1 to 2000 characters');
    // A response may be lost after the server accepted it. Never automatically retry sends.
    return this.request('/messages', { method: 'POST', authenticated: true, body: { text } });
  }

  history(after) {
    return this.request('/messages' + (after ? `?after=${encodeURIComponent(after)}` : ''), { authenticated: true });
  }

  rate(score, comment) {
    if (!Number.isInteger(score) || score < 1 || score > 5) throw new Error('Rating must be 1 to 5');
    return this.request('/rating', { method: 'POST', authenticated: true, body: { score, comment } });
  }

  connect({ onEvent, onClose, onError } = {}) {
    if (!this.visitorToken) throw new Error('Start a support session first');
    this.disconnect();
    const url = new URL(`${this.baseUrl}/pub/support/${encodeURIComponent(this.publicKey)}/ws`);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new this.WebSocketImpl(url.toString());
    const token = this.visitorToken;
    this.socket = socket;
    socket.onopen = () => {
      if (socket === this.socket && token === this.visitorToken) socket.send(JSON.stringify({ type: 'auth', visitor_token: token }));
      else socket.close();
    };
    socket.onmessage = (event) => {
      if (socket !== this.socket) return;
      try { onEvent?.(JSON.parse(event.data)); }
      catch { onError?.(new Error('Invalid support event')); }
    };
    socket.onerror = () => { if (socket === this.socket) onError?.(new Error('Support stream disconnected')); };
    socket.onclose = (event) => {
      if (socket === this.socket) { this.socket = null; onClose?.({ code: event.code }); }
    };
    return () => { if (socket === this.socket) this.disconnect(); };
  }

  disconnect() {
    const previous = this.socket;
    this.socket = null;
    previous?.close();
  }

  clear() {
    this.sessionEpoch += 1;
    this.disconnect();
    this.visitorToken = null;
  }
}
