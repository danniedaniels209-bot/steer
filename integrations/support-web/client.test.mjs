import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SupportClient } from './client.mjs';

const token = 'vt_' + 'a'.repeat(40);
const response = (data) => ({ ok: true, json: async () => data });
const create = (fetchImpl, WebSocketImpl) => new SupportClient({ baseUrl: 'https://support.example', publicKey: 'sp_public_business', fetchImpl, WebSocketImpl });

test('tokens travel in headers/first frame, never URLs or cookie storage', async () => {
  const calls = [];
  const sockets = [];
  class Socket {
    constructor(url) { this.url = url; this.frames = []; sockets.push(this); }
    send(frame) { this.frames.push(JSON.parse(frame)); }
    close() { this.closed = true; }
  }
  const client = create(async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/start') ? response({ visitor_token: token, greeting: 'Hi', open_now: true }) : response({ messages: [] });
  }, Socket);
  await client.start();
  await client.send('Question');
  assert.equal(calls[1].options.headers['X-Visitor-Token'], token);
  assert.equal(calls[1].options.credentials, 'omit');
  client.connect();
  sockets[0].onopen();
  assert.equal(sockets[0].url, 'wss://support.example/pub/support/sp_public_business/ws');
  assert.deepEqual(sockets[0].frames, [{ type: 'auth', visitor_token: token }]);
  assert.ok(calls.every(({ url }) => !url.includes(token)));
  client.clear();
  assert.ok(sockets[0].closed);
  await assert.rejects(client.history(), /Start a support session/);
});

test('failed sends are never automatically retried or raw bodies reflected', async () => {
  let count = 0;
  const client = create(async (url) => {
    if (url.endsWith('/start')) return response({ visitor_token: token });
    count += 1;
    return { ok: false, status: 502, json: async () => ({ secret: token }) };
  });
  await client.start();
  await assert.rejects(client.send('Hello'), (error) => error.status === 502 && !error.message.includes(token));
  assert.equal(count, 1);
});

test('late session creation cannot restore a cleared visitor token', async () => {
  let resolve;
  const client = create(() => new Promise((done) => { resolve = done; }));
  const starting = client.start();
  client.clear();
  resolve(response({ visitor_token: token }));
  await assert.rejects(starting, /session changed/);
  assert.equal(client.visitorToken, null);
});

test('old history response cannot enter a replacement visitor session', async () => {
  let resolve;
  const client = create(async (url) => url.endsWith('/start') ? response({ visitor_token: token }) : new Promise((done) => { resolve = done; }));
  await client.start();
  const history = client.history();
  client.clear();
  resolve(response({ messages: [{ body: 'Private old session' }] }));
  await assert.rejects(history, /session changed/);
});
