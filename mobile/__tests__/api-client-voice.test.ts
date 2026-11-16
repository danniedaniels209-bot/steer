import { ApiClient, ApiError, SessionChanged, VoiceUnavailable } from '../src/api/client';
import { MemoryVault, deferred, eventually, response, session } from './helpers';

class Parts {
  entries: [string, unknown][] = [];
  append(name: string, value: unknown) { this.entries.push([name, value]); }
}
const originalForm = globalThis.FormData;
beforeEach(() => { globalThis.FormData = Parts as unknown as typeof FormData; });
afterEach(() => { globalThis.FormData = originalForm; });

test('voice text uses authenticated multipart without overriding its boundary', async () => {
  const fetcher = jest.fn(async (_url: string, _init?: RequestInit) => response(200, {}));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await client.voiceChat({ text: ' Hello ', history: [{ role: 'user', content: 'Earlier' }] });
  const call = fetcher.mock.calls.find((args) => String(args[0]).endsWith('/v1/agent/voice'));
  const init = call?.[1] as RequestInit;
  expect(init.headers).toEqual({ Accept: 'application/json', Authorization: 'Bearer access-old-private' });
  expect((init.body as unknown as Parts).entries).toContainEqual(['text', 'Hello']);
  expect((init.body as unknown as Parts).entries).toContainEqual(['speak', 'false']);
});

test('voice recording attaches a local file; remote URI and ambiguous input are refused', async () => {
  const fetcher = jest.fn(async (_url: string, _init?: RequestInit) => response(200, {}));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await client.voiceChat({ audioUri: 'file:///private/voice.m4a' });
  const call = fetcher.mock.calls.find((args) => String(args[0]).endsWith('/v1/agent/voice'));
  expect(((call?.[1] as RequestInit).body as unknown as Parts).entries).toContainEqual(['file', {
    uri: 'file:///private/voice.m4a', name: 'voice.m4a', type: 'audio/mp4',
  }]);
  expect(() => client.voiceChat({ audioUri: 'https://attacker/audio.m4a' })).toThrow('local');
  expect(() => client.voiceChat({ text: 'Hello', audioUri: 'file:///audio' })).toThrow('Provide text or');
});

test('only the explicit voice_unavailable error enables fallback and no upstream details leak', async () => {
  const fetcher = jest.fn(async (url: string) => url.endsWith('/v1/health') ? response(200)
    : response(503, { detail: { code: 'voice_unavailable', message: 'private provider details' } }));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.voiceChat({ text: 'Hello' })).rejects.toBeInstanceOf(VoiceUnavailable);
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/v1/agent/voice'))).toHaveLength(1);
  fetcher.mockImplementation(async () => response(503, { detail: { code: 'other', message: 'private provider details' } }));
  await expect(client.voiceChat({ text: 'Hello' })).rejects.toBeInstanceOf(ApiError);
});

test('cancel propagates to fetch and never replays the voice POST', async () => {
  const pending = deferred<Response>();
  let sentSignal: AbortSignal | undefined;
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/v1/health')) return response(200);
    sentSignal = init?.signal ?? undefined;
    return pending.promise;
  });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  const controller = new AbortController();
  const work = client.voiceChat({ text: 'Hello' }, controller.signal);
  await eventually(() => Boolean(sentSignal));
  controller.abort();
  expect(sentSignal?.aborted).toBe(true);
  pending.reject(new Error('aborted'));
  await expect(work).rejects.toThrow('cancelled');
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/v1/agent/voice'))).toHaveLength(1);
});

test('an old capture scope cannot send after an account change', async () => {
  const fetcher = jest.fn(async () => response(200));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.voiceChat({ text: 'Hello' }, undefined, 'other-account')).rejects.toBeInstanceOf(SessionChanged);
  expect(fetcher).not.toHaveBeenCalled();
});

function audioResponse(bytes: Uint8Array, type = 'audio/mpeg'): Response {
  return { ...response(200), headers: { get: (key: string) => key === 'content-type' ? type : String(bytes.length) },
    arrayBuffer: async () => bytes.buffer } as unknown as Response;
}

test('AI preference toggle reads/writes and speech POST uses authenticated binary MP3', async () => {
  const bytes = new Uint8Array([73, 68, 51, 4]);
  const fetcher = jest.fn(async (url: string, _init?: RequestInit) => url.endsWith('/v1/voice/speak') ? audioResponse(bytes)
    : response(200, { natural_voice: true }));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  expect((await client.aiPreferences()).natural_voice).toBe(true);
  await client.updateAIPreferences({ natural_voice: true });
  const put = fetcher.mock.calls.find(([, init]) => init?.method === 'PUT');
  expect(put?.[1]?.body).toBe(JSON.stringify({ natural_voice: true }));
  expect(await client.voiceSpeak('Hello')).toEqual(bytes);
  const post = fetcher.mock.calls.find(([url]) => url.endsWith('/v1/voice/speak'))?.[1];
  expect(post?.headers).toEqual({ Accept: 'audio/mpeg', 'Content-Type': 'application/json', Authorization: 'Bearer access-old-private' });
  expect(post?.body).toBe(JSON.stringify({ text: 'Hello', output_format: 'mp3' }));
});

test('speech rejects fallback/error responses, wrong media and empty audio without decoding JSON as audio', async () => {
  const fetcher = jest.fn(async (url: string) => url.endsWith('/v1/health') ? response(200)
    : response(503, { detail: { code: 'use_phone_voice' } }));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.voiceSpeak('Hello')).rejects.toBeInstanceOf(ApiError);
  fetcher.mockImplementation(async () => audioResponse(new Uint8Array([1]), 'application/json'));
  await expect(client.voiceSpeak('Hello')).rejects.toThrow('MP3');
  fetcher.mockImplementation(async () => audioResponse(new Uint8Array()));
  await expect(client.voiceSpeak('Hello')).rejects.toThrow('size');
});

test('account changes while binary body is arriving cannot return the former account audio', async () => {
  const body = deferred<ArrayBuffer>();
  const fetcher = jest.fn(async (url: string) => url.endsWith('/v1/voice/speak')
    ? { ...audioResponse(new Uint8Array([1])), arrayBuffer: () => body.promise } as Response : response(200));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  const work = client.voiceSpeak('Private reply');
  await eventually(() => fetcher.mock.calls.some(([url]) => url.endsWith('/v1/voice/speak')));
  await client.setServerUrl('https://another.example');
  body.resolve(new Uint8Array([1]).buffer);
  await expect(work).rejects.toBeInstanceOf(SessionChanged);
});

test('cancelling after MP3 headers settles without waiting for a stuck response body', async () => {
  const body = deferred<ArrayBuffer>();
  const reading = jest.fn(() => body.promise);
  const fetcher = jest.fn(async (url: string) => url.endsWith('/v1/voice/speak')
    ? { ...audioResponse(new Uint8Array([1])), arrayBuffer: reading } as Response : response(200));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  const controller = new AbortController();
  const work = client.voiceSpeak('Reply', controller.signal);
  const rejected = expect(work).rejects.toThrow('cancelled');
  await eventually(() => reading.mock.calls.length === 1);
  controller.abort();
  await rejected;
  body.resolve(new Uint8Array([1]).buffer);
});

test('stalled MP3 body has its own deadline after headers and permits phone fallback', async () => {
  jest.useFakeTimers();
  try {
    const body = deferred<ArrayBuffer>();
    const fetcher = jest.fn(async (url: string) => url.endsWith('/v1/voice/speak')
      ? { ...audioResponse(new Uint8Array([1])), arrayBuffer: () => body.promise } as Response : response(200));
    const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
    const work = client.voiceSpeak('Reply');
    const rejected = expect(work).rejects.toThrow('download timed out');
    await jest.advanceTimersByTimeAsync(30_001);
    await rejected;
    body.resolve(new Uint8Array([1]).buffer);
  } finally { jest.useRealTimers(); }
});
