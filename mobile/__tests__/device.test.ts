import { getInstallId, normalizeVersion, registerDevice, type SecureKV } from '../src/device/device';

class MemoryKV implements SecureKV {
  map = new Map<string, string>();
  async get(k: string) { return this.map.get(k) ?? null; }
  async set(k: string, v: string) { this.map.set(k, v); }
}

test('install id is created once and reused', async () => {
  const kv = new MemoryKV();
  let n = 0;
  const rand = () => `0b8e7f2c-4d1a-4b33-9e3f-${String(++n).padStart(12, '0')}`;
  const first = await getInstallId(kv, rand);
  const second = await getInstallId(kv, rand);
  expect(first).toBe(second);
  expect(n).toBe(1);
  expect(first).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
});

test('register sends only known facts and returns the version state', async () => {
  const kv = new MemoryKV();
  const calls: { path: string; body: unknown }[] = [];
  const api = {
    async request<T>(path: string, options?: { method?: string; body?: unknown }): Promise<T> {
      calls.push({ path, body: options?.body });
      return { device_id: 'dev-1', version: { status: 'update_required', store_url: 'http://bad.example', message: 'Please update' } } as T;
    },
  };
  const out = await registerDevice(api, kv, { platform: 'android', app_version: '1.0.0', model: 'Tecno Spark', os_version: '' }, () => 'install-abc-123');
  expect(calls[0]?.path).toBe('/v1/devices/register');
  expect(calls[0]?.body).toEqual({ install_id: 'install-abc-123', platform: 'android', app_version: '1.0.0', model: 'Tecno Spark' });
  expect(out).toEqual({ deviceId: 'dev-1', installId: 'install-abc-123', version: { status: 'update_required', message: 'Please update' } });
});

test('version state normalises unknown values', () => {
  expect(normalizeVersion({ status: 'weird' })).toEqual({ status: 'ok' });
});
