import { ApiClient, ApiError } from '../src/api/client';
import { MemoryVault, response, session } from './helpers';

type FetcherCall = [string, RequestInit | undefined];
type MockFetcher = jest.Mock<Promise<Response>, [string, RequestInit?]>;

const HEALTH = 'https://steer.example/v1/health';

function clientWith(handler: (url: string, init?: RequestInit) => Response) {
  const fetcher: MockFetcher = jest.fn(async (url: string, init?: RequestInit) =>
    (url === HEALTH ? response(200, { status: 'ok' }) : handler(url, init)));
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>);
  return { client, fetcher };
}

/** Real requests only: the client's cold-start health probe is not part of what these tests assert. */
function realCalls(fetcher: MockFetcher): FetcherCall[] {
  return fetcher.mock.calls.filter(([url]) => url !== HEALTH) as unknown as FetcherCall[];
}

function callAt(fetcher: MockFetcher, index: number): FetcherCall {
  return realCalls(fetcher)[index] as FetcherCall;
}

test('creating a document posts the spec and keeps the illustration warnings', async () => {
  const created = {
    id: 'f1', kind: 'pdf', title: 'Cells', filename: 'Cells.pdf', size_bytes: 1200,
    media_type: 'application/pdf', source: 'markdown', download: '/v1/files/f1/download',
    created_at: '2026-11-16T09:00:00Z', warnings: ['No NVIDIA key: illustration left out.'],
  };
  const { client, fetcher } = clientWith(() => response(201, created));
  await expect(client.createDocument({ format: 'pdf', title: 'Cells', markdown: '# Cells' })).resolves.toEqual(created);
  const [url, init] = callAt(fetcher, 0);
  expect(url).toBe('https://steer.example/v1/files/document');
  expect(init?.method).toBe('POST');
  expect(JSON.parse(String(init?.body))).toEqual({ format: 'pdf', title: 'Cells', markdown: '# Cells' });
});

test('listing, fetching and deleting files use the documented routes', async () => {
  const { client, fetcher } = clientWith((url, init) => {
    if (init?.method === 'DELETE') return response(204);
    if (url.includes('/v1/files/f1')) return response(200, { id: 'f1' });
    return response(200, [{ id: 'f1' }, { id: 'f2' }]);
  });
  await expect(client.files(25)).resolves.toHaveLength(2);
  expect(callAt(fetcher, 0)[0]).toBe('https://steer.example/v1/files?limit=25');
  await expect(client.file('f1')).resolves.toEqual({ id: 'f1' });
  await expect(client.deleteFile('f1')).resolves.toBeUndefined();
  expect(callAt(fetcher, 2)[1]?.method).toBe('DELETE');
});

test('a download URL is absolute and survives ids that need escaping', () => {
  const client = new ApiClient(session.serverUrl, new MemoryVault(null), jest.fn() as unknown as (input: string, init?: RequestInit) => Promise<Response>);
  expect(client.fileDownloadUrl('a/b c')).toBe('https://steer.example/v1/files/a%2Fb%20c/download');
});

test('exporting a quiz sends the export contract', async () => {
  const { client, fetcher } = clientWith(() => response(201, { id: 'f9', kind: 'pdf' }));
  await client.exportFile({ kind: 'quiz', id: 'q1', format: 'pdf', answers: 'separate', illustrate: true });
  const [url, init] = callAt(fetcher, 0);
  expect(url).toBe('https://steer.example/v1/files/export');
  expect(JSON.parse(String(init?.body))).toEqual({ kind: 'quiz', id: 'q1', format: 'pdf', answers: 'separate', illustrate: true });
});

test('image generation posts prompt, size and model and returns the stored image', async () => {
  const image = { id: 'i1', document_id: 'd1', model: 'flux.1-dev', prompt: 'a plant cell', width: 768, height: 1344, seed: 7, licence: 'non-commercial', created_at: '2026-11-16T09:00:00Z', use_in_files: '![a plant cell](document:d1)' };
  const { client, fetcher } = clientWith(() => response(201, image));
  await expect(client.generateImage({ prompt: 'a plant cell', size: 'portrait', model: 'flux.1-dev' })).resolves.toEqual(image);
  const [url, init] = callAt(fetcher, 0);
  expect(url).toBe('https://steer.example/v1/images/generate');
  expect(JSON.parse(String(init?.body))).toEqual({ prompt: 'a plant cell', size: 'portrait', model: 'flux.1-dev' });
});

test('image options and the image list are read from /v1/images', async () => {
  const { client, fetcher } = clientWith((url) => response(200, url.endsWith('/options') ? { default_model: 'flux.1-dev' } : [{ id: 'i1' }]));
  await expect(client.imageOptions()).resolves.toEqual({ default_model: 'flux.1-dev' });
  await expect(client.images(5)).resolves.toHaveLength(1);
  expect(callAt(fetcher, 0)[0]).toBe('https://steer.example/v1/images/options');
  expect(callAt(fetcher, 1)[0]).toBe('https://steer.example/v1/images?limit=5');
});

test('registering and signing out a device uses the device contract', async () => {
  const { client, fetcher } = clientWith((url, init) => {
    if (init?.method === 'DELETE') return response(200, { device_id: 'd1', sessions_revoked: 2 });
    if (url.endsWith('/register')) return response(200, { device_id: 'd1', version: { status: 'ok' } });
    return response(200, [{ id: 'd1' }]);
  });
  await expect(client.registerDevice({ install_id: 'install-1', platform: 'android', app_version: '1.2.3' }))
    .resolves.toEqual({ device_id: 'd1', version: { status: 'ok' } });
  expect(JSON.parse(String(callAt(fetcher, 0)[1]?.body))).toEqual({ install_id: 'install-1', platform: 'android', app_version: '1.2.3' });
  await expect(client.devices()).resolves.toHaveLength(1);
  await expect(client.signOutDevice('d1')).resolves.toEqual({ device_id: 'd1', sessions_revoked: 2 });
});

test('version check works before sign-in and never sends a token', async () => {
  const fetcher: MockFetcher = jest.fn(async (_url: string, _init?: RequestInit) => response(200, { status: 'update_required', store_url: 'https://play.example/steer' }));
  const client = new ApiClient(session.serverUrl, new MemoryVault(null), fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>);
  await expect(client.versionCheck('ios', '1.0.0', 'production')).resolves.toMatchObject({ status: 'update_required' });
  const [url, init] = callAt(fetcher, 0);
  expect(url).toBe('https://steer.example/v1/app/version-check?platform=ios&version=1.0.0&channel=production');
  expect((init?.headers as Record<string, string>).Authorization).toBeUndefined();
});

test('version check surfaces a server error as ApiError', async () => {
  const client = new ApiClient(session.serverUrl, new MemoryVault(null), jest.fn(async () => response(422)) as unknown as (input: string, init?: RequestInit) => Promise<Response>);
  await expect(client.versionCheck('web', '1.0.0')).rejects.toBeInstanceOf(ApiError);
});

test('search key status, save, test and delete follow the Tavily contract', async () => {
  const { client, fetcher } = clientWith((url, init) => {
    if (init?.method === 'DELETE') return response(204);
    if (url.endsWith('/test')) return response(200, { ok: true, code: null, message: 'Working' });
    if (init?.method === 'PUT') return response(200, { key: { provider: 'tavily', key_hint: 'tvly-…abcd' }, test: { ok: true, code: null, message: 'Working' } });
    if (url.endsWith('/guide')) return response(200, { provider: 'tavily', steps: [] });
    return response(200, { tavily: null, storage_available: true, using: 'free' });
  });
  await expect(client.searchKeyStatus()).resolves.toMatchObject({ using: 'free' });
  await expect(client.searchKeyGuide()).resolves.toMatchObject({ provider: 'tavily' });
  await expect(client.saveSearchKey('tvly-secret', 'work', false)).resolves.toMatchObject({ key: { provider: 'tavily' } });
  const [url, init] = callAt(fetcher, 2);
  expect(url).toBe('https://steer.example/v1/search/keys/tavily');
  expect(JSON.parse(String(init?.body))).toEqual({ api_key: 'tvly-secret', label: 'work', test: false });
  await expect(client.testSearchKey()).resolves.toMatchObject({ ok: true });
  await expect(client.deleteSearchKey()).resolves.toBeUndefined();
});
