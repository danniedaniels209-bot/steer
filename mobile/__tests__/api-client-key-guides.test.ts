import { ApiClient, ApiError, AuthenticationRequired } from '../src/api/client';
import type { KeyGuide, KeyGuideResponse, KeyGuidesResponse } from '../src/api/types';
import { MemoryVault, response, session } from './helpers';

const HEALTH = `${session.serverUrl}/v1/health`;
const GUIDES = `${session.serverUrl}/v1/ai/key-guides`;

const ai: KeyGuide = {
  provider: 'nim', kind: 'ai_key', name: 'NVIDIA', recommended: true,
  needed_for: 'AI chat', cost: 'See provider terms', url: 'https://build.nvidia.com',
  key_starts_with: 'nvapi-', where: 'Me > My AI keys > NVIDIA', steps: ['Create a key.', 'Paste it here.'],
};
const search: KeyGuide = { ...ai, provider: 'tavily', kind: 'search_key', name: 'Tavily', key_starts_with: 'tvly-' };
const email: KeyGuide = { ...ai, provider: 'gmail', kind: 'email_password', name: 'Gmail', key_starts_with: '', recommended: false };

function clientWith(handler: (url: string) => Response, vault = new MemoryVault()) {
  const fetcher = jest.fn(async (url: string, _init?: RequestInit) =>
    url === HEALTH ? response(200, { status: 'ok' }) : handler(url));
  return { client: new ApiClient(session.serverUrl, vault, fetcher), fetcher };
}

test('keyGuides returns all guide kinds, server instructions and owner-key policy using authenticated GET', async () => {
  const payload: KeyGuidesResponse = {
    rule: 'Use your own keys.', start_with: ['nim', 'tavily'], guides: [ai, search, email], uses_owner_keys: false,
  };
  const { client, fetcher } = clientWith(() => response(200, payload));
  await expect(client.keyGuides()).resolves.toEqual(payload);
  const calls = fetcher.mock.calls.filter(([url]) => url !== HEALTH);
  expect(calls).toHaveLength(1);
  expect(calls[0]?.[0]).toBe(GUIDES);
  expect(calls[0]?.[1]).toMatchObject({ method: 'GET', headers: { Authorization: `Bearer ${session.access_token}` } });
  expect(calls[0]?.[1]?.body).toBeUndefined();
});

test.each([ai, search, email, { ...ai, provider: 'future-service', recommended: false }])(
  'keyGuide fetches the matching $provider guide and preserves its response wrapper', async (guide) => {
    const payload: KeyGuideResponse = { guide, uses_owner_keys: true };
    const { client, fetcher } = clientWith(() => response(200, payload));
    await expect(client.keyGuide(guide.provider)).resolves.toEqual(payload);
    expect(fetcher.mock.calls.filter(([url]) => url !== HEALTH)[0]?.[0])
      .toBe(`${GUIDES}?provider=${guide.provider}`);
  },
);

test('provider text is encoded as one query value', async () => {
  const { client, fetcher } = clientWith(() => response(200, { guide: ai, uses_owner_keys: false }));
  await client.keyGuide('custom &provider=nim/#?');
  const url = new URL(fetcher.mock.calls.filter(([url]) => url !== HEALTH)[0]![0]);
  expect(url.pathname).toBe('/v1/ai/key-guides');
  expect([...url.searchParams.entries()]).toEqual([['provider', 'custom &provider=nim/#?']]);
  expect(url.hash).toBe('');
});

test('an unknown provider surfaces 404 without silently falling back to another guide', async () => {
  const { client, fetcher } = clientWith(() => response(404, { detail: 'no guide for that provider' }));
  const result = client.keyGuide('unknown');
  await expect(result).rejects.toBeInstanceOf(ApiError);
  await expect(result).rejects.toMatchObject({ status: 404 });
  expect(fetcher.mock.calls.filter(([url]) => url !== HEALTH)).toHaveLength(1);
});

test.each(['all', 'single'])('%s guide lookup requires a session before making requests', async (kind) => {
  const { client, fetcher } = clientWith(() => response(200), new MemoryVault(null));
  await expect(kind === 'all' ? client.keyGuides() : client.keyGuide('nim')).rejects.toBeInstanceOf(AuthenticationRequired);
  expect(fetcher).not.toHaveBeenCalled();
});
