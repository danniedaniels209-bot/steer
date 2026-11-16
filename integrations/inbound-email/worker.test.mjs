import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import worker, { relay } from './worker.mjs';

const env = { STEER_INBOUND_URL: 'https://steer.example.com/hooks/inbound/email', STEER_INBOUND_RELAY_SECRET: 'test-shared-secret-more-than-32-bytes' };
const raw = new TextEncoder().encode('From: sender@example.com\r\nSubject: Example\r\n\r\nbody');
function message(data = raw) {
  return { to: 'steer-abc@inbound.example.com', from: 'sender@example.com', rawSize: data.byteLength,
    raw: new ReadableStream({ start(controller) { controller.enqueue(data); controller.close(); } }),
    setReject(reason) { this.rejected = reason; } };
}

test('signs exact MIME bytes and envelope; retries keep event id, refresh signature timestamp', async () => {
  const calls = [];
  const fetcher = async (url, options) => { calls.push({ url, ...options }); return new Response('{}', { status: 202 }); };
  await relay(message(), env, fetcher, () => 1900000000000);
  await relay(message(), env, fetcher, () => 1900000001000);
  assert.equal(calls[0].redirect, 'error');
  assert.deepEqual(calls[0].body, raw);
  const hash = createHash('sha256').update(raw).digest('hex');
  const event = createHash('sha256').update(`steer-abc@inbound.example.com\nsender@example.com\n${hash}`).digest('hex');
  const canonical = `v1\n1900000000\n${event}\nsteer-abc@inbound.example.com\nsender@example.com\n${hash}`;
  assert.equal(calls[0].headers['X-Steer-Signature'], createHmac('sha256', env.STEER_INBOUND_RELAY_SECRET).update(canonical).digest('hex'));
  assert.equal(calls[1].headers['X-Steer-Event-Id'], event);
  assert.notEqual(calls[0].headers['X-Steer-Signature'], calls[1].headers['X-Steer-Signature']);
});

test('refuses invalid URL, secret and envelope without fetching', async () => {
  let fetched = false;
  const fetcher = async () => { fetched = true; };
  await assert.rejects(relay(message(), { ...env, STEER_INBOUND_URL: 'http://steer.example.com/hooks/inbound/email' }, fetcher));
  await assert.rejects(relay(message(), { ...env, STEER_INBOUND_RELAY_SECRET: 'short' }, fetcher));
  const mail = message(); mail.from = 'bad\nheader';
  await relay(mail, env, fetcher);
  assert.ok(mail.rejected);
  assert.equal(fetched, false);
});

test('bounds declared and streaming bytes', async () => {
  const fetcher = async () => assert.fail('must not fetch');
  const declared = message(); declared.rawSize = 9 * 1024 * 1024;
  await relay(declared, env, fetcher);
  assert.match(declared.rejected, /8 MiB/);
  const streamed = message(new Uint8Array(8 * 1024 * 1024 + 1)); streamed.rawSize = 1;
  await relay(streamed, env, fetcher);
  assert.match(streamed.rejected, /8 MiB/);
});

test('network and server failures report no mail, secret or URL details', async () => {
  await assert.rejects(relay(message(), env, async () => { throw new Error('secret content'); }), { message: 'Inbound relay unavailable' });
  await assert.rejects(relay(message(), env, async () => new Response('private upstream error', { status: 500 })), { message: 'Inbound relay did not accept email' });
});

test('Cloudflare entrypoint accepts the platform execution context as third argument', async t => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 202 }));
  await worker.email(message(), env, { waitUntil() {} });
  assert.equal(fetcher.mock.callCount(), 1);
});
