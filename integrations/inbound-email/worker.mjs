/** Cloudflare Email Worker relay. No deployment, dependencies, body logging or external resource fetches. */
const MAX_BYTES = 8 * 1024 * 1024;
const encoder = new TextEncoder();

function hex(bytes) {
  return [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
}

async function hash(bytes) {
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}

async function readBounded(stream) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error('Email exceeds 8 MiB');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const raw = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    raw.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return raw;
}

export async function relay(message, env, fetcher = fetch, now = Date.now) {
  const url = new URL(env.STEER_INBOUND_URL);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/hooks/inbound/email') {
    throw new Error('Configure an HTTPS STEER_INBOUND_URL ending in /hooks/inbound/email');
  }
  const secret = env.STEER_INBOUND_RELAY_SECRET ?? '';
  if (encoder.encode(secret).byteLength < 32) throw new Error('Configure a relay secret of at least 32 bytes');
  const recipient = String(message.to).toLowerCase();
  const sender = String(message.from ?? '');
  if (recipient.length > 320 || sender.length > 320 || /[^\x21-\x7e]/.test(recipient + sender)) {
    message.setReject('Unsupported email envelope');
    return;
  }
  if (message.rawSize > MAX_BYTES) {
    message.setReject('Email exceeds 8 MiB');
    return;
  }
  let raw;
  try {
    raw = await readBounded(message.raw);
  } catch {
    message.setReject('Email exceeds 8 MiB or cannot be read');
    return;
  }
  if (!raw.byteLength) {
    message.setReject('Empty email');
    return;
  }
  const bodyHash = await hash(raw);
  const event = await hash(encoder.encode(`${recipient}\n${sender}\n${bodyHash}`));
  const timestamp = String(Math.floor(now() / 1000));
  const canonical = `v1\n${timestamp}\n${event}\n${recipient}\n${sender}\n${bodyHash}`;
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = hex(await crypto.subtle.sign('HMAC', key, encoder.encode(canonical)));
  let response;
  try {
    response = await fetcher(url.href, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25000), body: raw,
      headers: {
        'Content-Type': 'message/rfc822', 'X-Steer-To': recipient, 'X-Steer-From': sender,
        'X-Steer-Timestamp': timestamp, 'X-Steer-Event-Id': event, 'X-Steer-Signature': signed,
      },
    });
  } catch {
    throw new Error('Inbound relay unavailable');
  }
  await response.body?.cancel();
  if (response.status !== 202) throw new Error('Inbound relay did not accept email');
}

export default { async email(message, env) { await relay(message, env); } };
