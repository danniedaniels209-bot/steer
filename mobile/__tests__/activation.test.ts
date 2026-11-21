import { ApiClient } from '../src/api/client';
import type { Session } from '../src/api/types';
import { CLOCK_SKEW_MS, DeviceActivation, type ActivationStorage } from '../src/device/activation';
import { ensureInstallMarker } from '../src/device/install';
import { MobileRuntime } from '../src/runtime';
import type { SQLiteStore } from '../src/offline/store';
import { prepareNearby } from '../src/nearby/native';
import { createNativeVoiceSession } from '../src/voice/native';

const base = Date.parse('2026-11-16T10:00:00Z');
const controllers: DeviceActivation[] = [];
afterEach(() => { controllers.splice(0).forEach((controller) => controller.dispose()); });
const session: Session = { serverUrl: 'https://steer.example', user: { id: 'u1', email: 'one@example.com', display_name: 'One',
  locale: 'en', timezone: 'UTC', created_at: new Date(base).toISOString() },
  access_token: 'access', refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600 };
class Storage implements ActivationStorage {
  map = new Map<string, string>();
  async get(key: string) { return this.map.get(key) ?? null; }
  async set(key: string, value: string) { this.map.set(key, value); }
  async remove(key: string) { this.map.delete(key); }
}
const response = (status: number, body: unknown) => ({ status, ok: status < 400, json: async () => body,
  headers: { get: () => null } }) as unknown as Response;
function fixture(saved: Session | null = session, storage = new Storage()) {
  let now = base, server = base, days = 7, offline = false, replyStatus = 200, replyBody: unknown;
  let version = 'ok';
  const fetcher = jest.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    if (offline) throw new Error('offline');
    if (url.endsWith('/v1/health')) return response(200, {});
    if (replyStatus !== 200) return response(replyStatus, replyBody);
    if (url.includes('/v1/app/version-check')) return response(200, { status: version });
    if (init?.method === 'DELETE') return response(200, { device_id: 'phone-1', sessions_revoked: 1 });
    if (url.endsWith('/v1/devices/register')) {
      const body = JSON.parse(String(init?.body));
      return response(200, { device_id: 'phone-1', user_id: api.currentSession?.user.id, install_id: body.install_id,
        activated: true, activated_at: new Date(base).toISOString(), version: { status: version },
        server_time: new Date(server).toISOString(), lease_until: new Date(server + days * 86400000).toISOString(), max_offline_days: days });
    }
    return response(200, []);
  });
  const vault = { read: async () => saved, write: jest.fn(async (_value: Session | null) => {}) };
  const api: ApiClient = new ApiClient(session.serverUrl, vault, fetcher);
  const activation = new DeviceActivation(api, storage, () => 'fresh-install-id', { platform: 'android', app_version: '1.0.0' }, () => now);
  controllers.push(activation);
  return { api, activation, storage, fetcher, vault,
    time: (value: number) => { now = value; }, server: (value: number) => { server = value; }, days: (value: number) => { days = value; },
    offline: () => { offline = true; }, online: () => { offline = false; }, version: (value: string) => { version = value; },
    reject: (status: number, body: unknown) => { replyStatus = status; replyBody = body; } };
}

test('fresh offline install blocks features; sign-in alone does not activate', async () => {
  const f = fixture(); f.offline();
  await expect(f.activation.isActivated()).resolves.toBe(false);
  expect(f.activation.state).toBe('needs_internet_to_activate');
  await expect(f.api.tasks()).rejects.toMatchObject({ name: 'ActivationRequired' });
  expect(f.fetcher).not.toHaveBeenCalled();
  await expect(f.activation.checkIn()).rejects.toMatchObject({ name: 'NetworkUnavailable' });
  expect(f.activation.active).toBe(false); f.activation.dispose();
});

test('online registration activates the exact install; cached lease survives offline restart', async () => {
  const f = fixture(); await f.activation.checkIn();
  expect(f.activation.active).toBe(true);
  expect(JSON.parse(String(f.fetcher.mock.calls.find(([url]) => url.endsWith('/register'))?.[1]?.body)))
    .toMatchObject({ install_id: 'fresh-install-id', platform: 'android' });
  f.offline(); await expect(f.activation.checkIn()).rejects.toMatchObject({ name: 'NetworkUnavailable' });
  expect(f.activation.active).toBe(true); f.activation.dispose();
  const next = fixture(session, f.storage); next.offline();
  await expect(next.activation.isActivated()).resolves.toBe(true);
  expect(next.fetcher).not.toHaveBeenCalled(); next.activation.dispose();
});

test('lease expires, cannot be unlocked by clock rollback, and renews only on check-in', async () => {
  const f = fixture(); f.days(1); await f.activation.checkIn();
  f.time(base + 86400000); expect(f.activation.state).toBe('check_in_required');
  f.time(base + 1000); expect(f.activation.active).toBe(false);
  await expect(f.api.tasks()).rejects.toMatchObject({ state: 'check_in_required' });
  f.server(base + 1000); await f.activation.checkIn();
  expect(f.activation.active).toBe(true); f.activation.dispose();
});

test('clock moved behind server or behind latest observed local time locks until online', async () => {
  for (const offset of [-(CLOCK_SKEW_MS + 1), 3000]) {
    const f = fixture(); await f.activation.checkIn();
    f.time(base + 5000); expect(f.activation.active).toBe(true);
    f.time(base + offset); expect(f.activation.state).toBe('check_in_required');
    f.activation.dispose();
  }
});

test('a phone clock a few seconds behind the server still activates (normal clock skew)', async () => {
  const f = fixture();
  f.server(base + 2000);  // the live server's clock runs 2 s ahead of this phone
  await f.activation.checkIn();
  expect(f.activation.active).toBe(true);
  f.time(base + 60_000); expect(f.activation.active).toBe(true);
  f.activation.dispose();
});

test('owner offline-days changes apply at next check-in and required updates block', async () => {
  const f = fixture(); await f.activation.checkIn();
  f.time(base + 2 * 86400000); expect(f.activation.active).toBe(true);
  f.server(base + 2 * 86400000); f.days(1); await f.activation.checkIn();
  f.time(base + 3 * 86400000); expect(f.activation.state).toBe('check_in_required');
  f.server(base + 3 * 86400000); f.version('update_required'); await f.activation.checkIn();
  expect(f.activation.state).toBe('deactivated'); expect(f.activation.reason).toBe('update_required');
  f.version('ok'); await f.activation.checkIn(); expect(f.activation.active).toBe(true); f.activation.dispose();
});

test('sign-out and account/server changes clear activation immediately and durably', async () => {
  for (const action of ['logout', 'server'] as const) {
    const f = fixture(); await f.activation.checkIn();
    if (action === 'logout') await f.api.logout(); else await f.api.setServerUrl('https://other.example');
    expect(f.activation.active).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([...f.storage.map.keys()].some((key) => key.startsWith('steer.activation'))).toBe(false);
    f.activation.dispose();
  }
});

test('suspension and revoked sessions deactivate; ordinary forbidden actions do not', async () => {
  for (const [status, body, deactivated] of [[403, { detail: 'this account is suspended' }, true],
    [401, { detail: 'invalid session' }, true], [403, { detail: 'not a manager' }, false]] as const) {
    const f = fixture(); await f.activation.checkIn(); f.reject(status, body);
    await expect(f.api.tasks()).rejects.toBeDefined();
    expect(f.activation.active).toBe(!deactivated); f.activation.dispose();
  }
});

test('another account or installation cannot borrow a stored activation', async () => {
  const f = fixture(); await f.activation.checkIn(); f.activation.dispose();
  const other = fixture({ ...session, user: { ...session.user, id: 'u2' } }, f.storage);
  expect(await other.activation.isActivated()).toBe(false); other.activation.dispose();
  await f.storage.set('steer.install.v1', 'different-install');
  const next = fixture(session, f.storage); expect(await next.activation.isActivated()).toBe(false); next.activation.dispose();
});

test('public forced-version response and own-device sign-out block features immediately', async () => {
  const f = fixture(); await f.activation.checkIn(); f.version('update_required');
  await f.api.versionCheck('android', '1.0.0');
  expect(f.activation.active).toBe(false); expect(f.activation.reason).toBe('update_required');
  f.version('ok'); await f.activation.checkIn();
  await f.api.signOutDevice('another-phone'); expect(f.activation.active).toBe(true);
  await f.api.signOutDevice('phone-1'); expect(f.activation.active).toBe(false);
});

test('registration for the wrong account never saves activation', async () => {
  const f = fixture(); await f.activation.restore();
  jest.spyOn(f.api, 'request').mockResolvedValue({ activated: true, user_id: 'u2', install_id: 'fresh-install-id',
    device_id: 'phone-1', version: { status: 'ok' }, activated_at: new Date(base).toISOString(),
    server_time: new Date(base).toISOString(), lease_until: new Date(base + 86400000).toISOString(), max_offline_days: 1 });
  await expect(f.activation.checkIn()).rejects.toThrow('Invalid installation');
  expect(f.activation.active).toBe(false);
  expect([...f.storage.map.keys()].some((key) => key.startsWith('steer.activation'))).toBe(false);
});

test('lease monitoring notifies active consumers when time jumps beyond the offline limit', async () => {
  const f = fixture(); await f.activation.checkIn();
  jest.useFakeTimers();
  try {
    const changed = jest.fn(); f.activation.subscribe(changed); f.activation.startMonitoring();
    f.time(base + 8 * 86400000); jest.advanceTimersByTime(1000);
    expect(changed).toHaveBeenCalled(); expect(f.activation.state).toBe('check_in_required');
  } finally { f.activation.dispose(); jest.useRealTimers(); }
});

test('late check-in cannot restore activation after sign-out', async () => {
  const f = fixture(); await f.activation.restore();
  const original = f.api.request.bind(f.api);
  let finish!: () => void;
  jest.spyOn(f.api, 'request').mockImplementation(async (path, options) => {
    const result = await original(path, options);
    await new Promise<void>((resolve) => { finish = resolve; }); return result;
  });
  const pending = f.activation.checkIn();
  while (!finish) await new Promise((resolve) => setTimeout(resolve, 0));
  await f.api.logout(); finish();
  await expect(pending).rejects.toMatchObject({ name: 'SessionChanged' });
  expect(f.activation.active).toBe(false); f.activation.dispose();
});

test('uninstall marker rotates leftover iOS Keychain identity and credentials; ordinary restart keeps them', async () => {
  const storage = new Storage(); await storage.set('steer.install.v1', 'old-install-id'); await storage.set('steer.session.v1', 'old-credentials');
  let local: string | null = null;
  const marker = { read: async () => local, write: async (value: string) => { local = value; } };
  const random = jest.fn(() => 'new-install-id');
  await ensureInstallMarker(storage, marker, random);
  expect(await storage.get('steer.session.v1')).toBeNull();
  expect(await storage.get('steer.install.v1')).toBe('new-install-id');
  await ensureInstallMarker(storage, marker, random); expect(random).toHaveBeenCalledTimes(1);
});

test('runtime leaves SQLite unopened and native nearby/voice untouched before activation', async () => {
  const f = fixture(); f.offline();
  const factory = jest.fn(async () => ({} as SQLiteStore));
  const runtime = new MobileRuntime(f.api, factory, f.activation);
  await runtime.start();
  expect(factory).not.toHaveBeenCalled();
  await expect(runtime.tasks()).rejects.toThrow('Activate');
  await expect(runtime.createTask('Must not queue')).rejects.toThrow('Activate');
  expect(() => runtime.store).toThrow('Activate');
  const initialize = jest.fn();
  await expect(prepareNearby(f.api, { scope: f.api.scope, initialize } as never, true)).rejects.toMatchObject({ name: 'ActivationRequired' });
  expect(initialize).not.toHaveBeenCalled();
  await expect(createNativeVoiceSession(f.api)).rejects.toMatchObject({ name: 'ActivationRequired' });
  runtime.stop(); f.activation.dispose();
});

test('activated offline runtime opens scoped cache but expiry blocks reads, writes and sync', async () => {
  const f = fixture(); f.days(1); await f.activation.checkIn(); f.offline();
  const rows = jest.fn(async () => [{ payload: { id: 't1', title: 'Cached' } }]);
  const queue = jest.fn(), clientId = jest.fn(async () => 'client');
  const store = { rows, queue, clientId, pending: jest.fn(async () => []), cursor: jest.fn(async () => 0) } as unknown as SQLiteStore;
  const factory = jest.fn(async () => store);
  const runtime = new MobileRuntime(f.api, factory, f.activation);
  await runtime.start();
  expect(factory).toHaveBeenCalledTimes(1); expect(await runtime.tasks()).toEqual([{ id: 't1', title: 'Cached' }]);
  f.time(base + 86400000);
  await expect(runtime.tasks()).rejects.toThrow('Activate');
  await expect(runtime.createTask('Expired')).rejects.toThrow('Activate');
  const previous = clientId.mock.calls.length; await runtime.refresh();
  expect(clientId).toHaveBeenCalledTimes(previous); expect(queue).not.toHaveBeenCalled();
  runtime.stop(); f.activation.dispose();
});
