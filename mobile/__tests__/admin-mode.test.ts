import { ApiError } from '@/api/errors';
import type { Requester } from '@/device/device';
import { AdminModeStore, canShowAdminSwitch, type AdminModeCache } from '@/me/adminMode';

function fakeApi(verify: () => Promise<unknown>): Requester {
  return { request: jest.fn(verify) as unknown as Requester['request'] };
}

function memoryCache() {
  const values = new Map<string, { active: boolean; returnPath: string }>();
  const cache: AdminModeCache = {
    read: jest.fn(async (scope) => values.get(scope) ?? null),
    write: jest.fn(async (scope, value) => { values.set(scope, value); }),
  };
  return { values, cache };
}

describe('per-account admin mode', () => {
  test('a 403 keeps the switch hidden and prevents entry', async () => {
    const { cache } = memoryCache();
    const store = new AdminModeStore(cache);
    await store.setScope('account-a');
    const denied = fakeApi(async () => { throw new ApiError(403); });
    await store.verify(denied);
    expect(canShowAdminSwitch(store.getSnapshot())).toBe(false);
    expect(await store.enter(denied, '/me')).toBe(false);
    expect(store.getSnapshot().active).toBe(false);
  });

  test('one session enters, persists and returns to the exact origin', async () => {
    const { values, cache } = memoryCache();
    const admin = fakeApi(async () => ({ user_id: 'admin-a', is_admin: true }));
    const store = new AdminModeStore(cache);
    await store.setScope('account-a');
    await store.verify(admin);
    expect(canShowAdminSwitch(store.getSnapshot())).toBe(true);
    expect(await store.enter(admin, '/me')).toBe(true);
    expect(store.getSnapshot().active).toBe(true);
    expect(values.get('account-a')).toEqual({ active: true, returnPath: '/me' });

    const restored = new AdminModeStore(cache);
    await restored.setScope('account-a');
    expect(restored.getSnapshot().active).toBe(false);
    await restored.verify(admin);
    expect(restored.getSnapshot().active).toBe(true);
    expect(await restored.exit()).toBe('/me');
    expect(values.get('account-a')?.active).toBe(false);
  });

  test('access removal exits automatically and a different account never inherits admin mode', async () => {
    const { values, cache } = memoryCache();
    const store = new AdminModeStore(cache);
    const admin = fakeApi(async () => ({ user_id: 'admin-a', is_admin: true }));
    await store.setScope('account-a');
    await store.enter(admin, '/me');
    await store.verify(fakeApi(async () => { throw new ApiError(403); }));
    expect(store.getSnapshot().active).toBe(false);
    expect(store.getSnapshot().eligible).toBe(false);
    expect(values.get('account-a')?.active).toBe(false);
    await store.setScope('account-b');
    expect(canShowAdminSwitch(store.getSnapshot())).toBe(false);
    expect(store.getSnapshot().active).toBe(false);
  });
});
