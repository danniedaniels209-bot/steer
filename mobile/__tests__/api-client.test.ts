import { ApiClient, ApiError, AuthenticationRequired, NetworkUnavailable, SessionChanged, normalizeServerUrl } from '../src/api/client';
import type { Session } from '../src/api/types';
import { deferred, eventually, MemoryVault, response, rotated, session } from './helpers';

test('parallel 401s rotate refresh once and both retry with the replacement access token', async () => {
  const gate = deferred<Response>();
  const fetcher = jest.fn(async (url: string, options?: RequestInit) => {
    if (url.endsWith('/auth/refresh')) return gate.promise;
    return response((options?.headers as Record<string, string>).Authorization === 'Bearer access-old-private' ? 401 : 200, { ok: true });
  });
  const vault = new MemoryVault();
  const client = new ApiClient(session.serverUrl, vault, fetcher);
  const first = client.request('/v1/auth/me');
  const second = client.request('/v1/tasks');
  await eventually(() => fetcher.mock.calls.some(([url]) => url.endsWith('/auth/refresh')));
  gate.resolve(response(200, rotated));
  await expect(Promise.all([first, second])).resolves.toEqual([{ ok: true }, { ok: true }]);
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  expect(vault.value?.refresh_token).toBe(rotated.refresh_token);
});

test('a delayed old 401 reuses the newly rotated token instead of rotating again', async () => {
  const slow = deferred<Response>();
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/refresh')) return response(200, rotated);
    if ((init?.headers as Record<string, string>).Authorization === 'Bearer access-old-private') {
      return url.endsWith('/slow') ? slow.promise : response(401);
    }
    return response(200, {});
  });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  const delayed = client.request('/v1/slow');
  await client.request('/v1/fast');
  slow.resolve(response(401));
  await delayed;
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
});

test('expired refresh clears the secure session and emits signed-out state', async () => {
  const vault = new MemoryVault();
  const client = new ApiClient(session.serverUrl, vault, jest.fn(async () => response(401)));
  const listener = jest.fn(); client.subscribe(listener);
  await expect(client.me()).rejects.toBeInstanceOf(AuthenticationRequired);
  expect(vault.value).toBeNull();
  expect(client.currentSession).toBeNull();
  expect(listener).toHaveBeenLastCalledWith(null);
});

test('a refresh server outage preserves credentials for a later retry', async () => {
  const vault = new MemoryVault();
  const client = new ApiClient(session.serverUrl, vault, jest.fn(async (url) => response(url.endsWith('/refresh') ? 503 : 401)));
  await expect(client.me()).rejects.toMatchObject({ status: 503 });
  expect(vault.value?.refresh_token).toBe(session.refresh_token);
});

test('sign-out during an in-flight refresh cannot resurrect persisted credentials', async () => {
  const gate = deferred<Response>();
  const vault = new MemoryVault();
  const fetcher = jest.fn(async (url: string) => url.endsWith('/refresh') ? gate.promise : response(url.endsWith('/logout') ? 204 : 401));
  const client = new ApiClient(session.serverUrl, vault, fetcher);
  const request = client.me();
  const assertion = expect(request).rejects.toBeInstanceOf(SessionChanged);
  await eventually(() => fetcher.mock.calls.some(([url]) => url.endsWith('/refresh')));
  await client.logout();
  gate.resolve(response(200, rotated));
  await assertion;
  expect(vault.value).toBeNull();
});

test('sign-out during a slow native credential write clears the late write too', async () => {
  const write = deferred<void>();
  const entered = deferred<void>();
  class SlowVault extends MemoryVault {
    override async write(value: Session | null) {
      if (value?.access_token === rotated.access_token) { entered.resolve(); await write.promise; }
      await super.write(value);
    }
  }
  const vault = new SlowVault();
  const fetcher = jest.fn(async (url: string) => response(url.endsWith('/refresh') ? 200 : url.endsWith('/logout') ? 204 : 401, rotated));
  const client = new ApiClient(session.serverUrl, vault, fetcher);
  const active = client.me();
  const assertion = expect(active).rejects.toBeInstanceOf(SessionChanged);
  await entered.promise;
  const logout = client.logout();
  write.resolve();
  await Promise.all([assertion, logout]);
  expect(vault.value).toBeNull();
});

test('server switches reject old responses and never forward the old bearer token', async () => {
  const gate = deferred<Response>();
  const fetcher = jest.fn(async () => gate.promise);
  const vault = new MemoryVault();
  const client = new ApiClient(session.serverUrl, vault, fetcher);
  const request = client.me();
  const assertion = expect(request).rejects.toBeInstanceOf(SessionChanged);
  await eventually(() => fetcher.mock.calls.length > 0);
  await client.setServerUrl('https://other.example');
  gate.resolve(response(200, { id: 'old-owner' }));
  await assertion;
  await expect(client.me()).rejects.toBeInstanceOf(AuthenticationRequired);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(vault.value).toBeNull();
});

test('network failures do not automatically retry consequential POSTs', async () => {
  // The cold-start probe may hit the network first, so count only the write itself.
  const fetcher = jest.fn(async (_url: string) => { throw new TypeError('offline'); });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.approve('pending')).rejects.toBeInstanceOf(NetworkUnavailable);
  const writes = fetcher.mock.calls.filter(([url]) => url.endsWith('/v1/approvals/pending/approve'));
  expect(writes).toHaveLength(1);
});

test('login saves tokens together and logout works offline', async () => {
  const vault = new MemoryVault(null);
  const fetcher = jest.fn(async (url: string) => {
    if (url.endsWith('/logout')) throw new TypeError('offline');
    return response(200, { ...rotated, user: session.user });
  });
  const client = new ApiClient(session.serverUrl, vault, fetcher);
  await client.login('owner@example.com', 'private-password');
  expect(vault.value?.user.id).toBe('owner');
  expect(vault.value?.serverUrl).toBe(session.serverUrl);
  await client.logout();
  expect(vault.value).toBeNull();
});

test('unexpected server errors do not reflect passwords or token bodies', async () => {
  const client = new ApiClient(session.serverUrl, new MemoryVault(null), jest.fn(async () => response(422, { password: 'private-password' })));
  await expect(client.login('owner@example.com', 'private-password')).rejects.toBeInstanceOf(ApiError);
  await expect(client.login('owner@example.com', 'private-password')).rejects.not.toThrow('private-password');
});

test('mismatched account scope is rejected before making a network call', async () => {
  const fetcher = jest.fn();
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.pull(0, 'a-different-account')).rejects.toBeInstanceOf(SessionChanged);
  expect(fetcher).not.toHaveBeenCalled();
});

test('production server configuration requires HTTPS and excludes URL credentials', () => {
  expect(normalizeServerUrl(' https://example.com/ ')).toBe('https://example.com');
  for (const url of ['http://example.com', 'https://user:password@example.com', 'https://example.com/?token=private', 'file:///secret']) {
    expect(() => normalizeServerUrl(url)).toThrow();
  }
  expect(normalizeServerUrl('http://192.168.1.10:8000/', true)).toBe('http://192.168.1.10:8000');
});
