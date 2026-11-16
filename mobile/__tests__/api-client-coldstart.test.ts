import { ApiClient, NetworkUnavailable } from '../src/api/client';
import { deferred, eventually, MemoryVault, response, session } from './helpers';

type MockFetcher = jest.Mock<Promise<Response>, [string, RequestInit?]>;

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  return jest.fn(async (url: string, init?: RequestInit) => handler(url, init)) as unknown as MockFetcher;
}
const asFetcher = (mock: MockFetcher) =>
  mock as unknown as (input: string, init?: RequestInit) => Promise<Response>;
const urls = (mock: MockFetcher) => mock.mock.calls.map(([url]) => url);
const healthCalls = (mock: MockFetcher) => urls(mock).filter((url) => url.endsWith('/v1/health')).length;

test('the first call probes health before the real request and reports waking', async () => {
  const fetcher = mockFetch((url) => (url.endsWith('/v1/health') ? response(200, { status: 'ok' }) : response(200, [{ id: 't1' }])));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), asFetcher(fetcher));
  const waking: boolean[] = [];
  client.subscribeWaking((value) => waking.push(value));

  await expect(client.tasks()).resolves.toEqual([{ id: 't1' }]);

  expect(urls(fetcher)).toEqual(['https://steer.example/v1/health', 'https://steer.example/v1/tasks?status=all']);
  expect(waking).toEqual([true, false]);
  expect(client.waking).toBe(false);
});

test('a warm call inside the idle window does not probe again', async () => {
  const fetcher = mockFetch(() => response(200, [{ id: 't1' }]));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), asFetcher(fetcher));

  await client.tasks();
  await client.tasks();
  await client.me();

  expect(healthCalls(fetcher)).toBe(1);
});

test('a call after the idle window wakes the server again', async () => {
  const fetcher = mockFetch((url) => (url.endsWith('/v1/health') ? response(200, {}) : response(200, [])));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), asFetcher(fetcher), false, { idleBeforeWakeMs: 5 });

  await client.tasks();
  await new Promise((resolve) => setTimeout(resolve, 15));
  await client.tasks();

  expect(healthCalls(fetcher)).toBe(2);
});

test('concurrent cold calls share one probe and still send each request once', async () => {
  const gate = deferred<Response>();
  const fetcher = mockFetch((url) => (url.endsWith('/v1/health') ? gate.promise : response(200, { ok: true })));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), asFetcher(fetcher));

  const first = client.tasks();
  const second = client.me();
  await eventually(() => healthCalls(fetcher) === 1);
  gate.resolve(response(200, { status: 'ok' }));
  await Promise.all([first, second]);

  expect(healthCalls(fetcher)).toBe(1);
  expect(urls(fetcher).filter((url) => !url.endsWith('/v1/health'))).toHaveLength(2);
});

test('a dead probe is retried once and the real request is still attempted exactly once', async () => {
  const fetcher = mockFetch((url) => {
    if (url.endsWith('/v1/health')) throw new Error('offline');
    return response(200, { ok: true });
  });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), asFetcher(fetcher));

  await expect(client.tasks()).resolves.toEqual({ ok: true });
  expect(healthCalls(fetcher)).toBe(2);
  expect(urls(fetcher).filter((url) => !url.endsWith('/v1/health'))).toHaveLength(1);
});

test('a cold POST is never duplicated: one health probe, one write', async () => {
  const fetcher = mockFetch((url) => (url.endsWith('/v1/health') ? response(200, {}) : response(200, { id: 'a1', status: 'approved' })));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), asFetcher(fetcher));

  await expect(client.approve('a1')).resolves.toEqual({ id: 'a1', status: 'approved' });
  const writes = fetcher.mock.calls.filter(([url]) => url.endsWith('/v1/approvals/a1/approve'));
  expect(writes).toHaveLength(1);
  expect((writes[0]?.[1] as RequestInit | undefined)?.method).toBe('POST');
  expect(healthCalls(fetcher)).toBe(1);
});

test('signing in on a sleeping server probes first, and a total outage surfaces NetworkUnavailable', async () => {
  const offline = mockFetch(() => {
    throw new Error('offline');
  });
  const asleep = new ApiClient(session.serverUrl, new MemoryVault(null), asFetcher(offline));
  await expect(asleep.login('owner@example.com', 'password123')).rejects.toBeInstanceOf(NetworkUnavailable);
  expect(healthCalls(offline)).toBe(2);

  const fetcher = mockFetch((url) => (url.endsWith('/v1/health') ? response(200, {}) : response(200, session)));
  const client = new ApiClient(session.serverUrl, new MemoryVault(null), asFetcher(fetcher));
  await expect(client.login('owner@example.com', 'password123')).resolves.toMatchObject({ serverUrl: session.serverUrl });
  expect(healthCalls(fetcher)).toBe(1);
});
