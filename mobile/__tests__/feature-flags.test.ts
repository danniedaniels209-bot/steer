import {
  DEFAULT_FEATURE_FLAGS,
  FeatureFlagStore,
  directToolVisible,
  featureForMobilePath,
  featureVisible,
  fetchAdminFeatures,
  normalizeFeatureFlags,
  setAdminFeature,
} from '@/features/flags';
import { responseError } from '@/api/errors';
import type { Requester } from '@/device/device';

function mockApi(impl: (path: string, options?: { method?: string; body?: unknown }) => Promise<unknown>): {
  api: Requester;
  request: jest.Mock;
} {
  const request = jest.fn(impl);
  return { api: { request: request as unknown as Requester['request'] }, request };
}

describe('Feature flags client store and admin helpers', () => {
  test('defaults all features to enabled and updates from GET /v1/features', async () => {
    const store = new FeatureFlagStore();
    expect(store.getSnapshot().flags).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(store.isEnabled('shop')).toBe(true);

    const { api, request } = mockApi(async () => ({
      features: { shop: false, calls: false, tools: true },
    }));
    const flags = await store.refresh(api);

    expect(request).toHaveBeenCalledWith('/v1/features');
    expect(flags.shop).toBe(false);
    expect(flags.calls).toBe(false);
    expect(flags.tools).toBe(true);
    expect(flags.money).toBe(true);
    expect(store.isEnabled('shop')).toBe(false);
    expect(store.getSnapshot().loaded).toBe(true);
  });

  test('keeps last known flags and records honest error when offline', async () => {
    const store = new FeatureFlagStore();
    const { api } = mockApi(async () => {
      throw new Error('Network unavailable');
    });
    const flags = await store.refresh(api);
    expect(flags.shop).toBe(true);
    expect(store.getSnapshot().error).toBe('Network unavailable');
  });

  test('uses the last cached snapshot offline and keeps accounts separate', async () => {
    const snapshots = new Map<string, unknown>([['account-a', { shop: false, nearby: false }]]);
    const cache = {
      read: jest.fn(async (scope: string) => snapshots.get(scope) ?? null),
      write: jest.fn(async (scope: string, flags: unknown) => { snapshots.set(scope, flags); }),
    };
    const store = new FeatureFlagStore(cache);
    const offline = mockApi(async () => { throw new Error('Offline'); }).api;
    await store.setScope('account-a');
    expect(store.getSnapshot().flags.shop).toBe(false);
    await store.refresh(offline);
    expect(store.getSnapshot().flags.shop).toBe(false);
    await store.setScope('account-b');
    expect(store.getSnapshot().flags.shop).toBe(true);
    await store.refresh(offline);
    expect(store.getSnapshot().flags.shop).toBe(true);
    expect(cache.read).toHaveBeenCalledWith('account-b');
  });

  test('hides mapped routes and direct tools without hiding unknown destinations', () => {
    const flags = { ...DEFAULT_FEATURE_FLAGS, shop: false, calls: false, nearby: false, tools: false };
    expect(featureForMobilePath('/shop/product/1')).toBe('shop');
    expect(featureForMobilePath('/calls/123')).toBe('calls');
    expect(featureForMobilePath('/me/services/calendar')).toBe('plan');
    expect(featureVisible('/shop/product/1', flags)).toBe(false);
    expect(featureVisible('/me', flags)).toBe(true);
    expect(directToolVisible({ engine: 'finance', name: 'summarize' }, flags)).toBe(false);
    const toolsOn = { ...flags, tools: true };
    expect(directToolVisible({ engine: 'people', name: 'start_call' }, toolsOn)).toBe(false);
    expect(directToolVisible({ engine: 'people', name: 'recall_memory' }, toolsOn)).toBe(true);
  });

  test('shows the server switch-off sentence for its exact 403 response', async () => {
    const response = {
      status: 403,
      headers: { get: () => null },
      json: async () => ({ detail: 'This feature is switched off' }),
    } as unknown as Response;
    const error = await responseError(response);
    expect(error.message).toBe('This feature is switched off');
    expect(error.code).toBe('feature_disabled');
  });

  test('normalizeFeatureFlags ignores malformed values cleanly', () => {
    const out = normalizeFeatureFlags({ features: { shop: false, money: 'invalid', unknown: false } });
    expect(out.shop).toBe(false);
    expect(out.money).toBe(true);
  });

  test('fetchAdminFeatures and setAdminFeature target /v1/admin/features for global and per-user scopes', async () => {
    const { api, request } = mockApi(async () => ({ user_id: 'user-1', features: [] }));
    await fetchAdminFeatures(api, 'user-1');
    expect(request).toHaveBeenCalledWith('/v1/admin/features?user_id=user-1');

    await setAdminFeature(api, { key: 'shop', enabled: false, user_id: 'user-1' });
    expect(request).toHaveBeenCalledWith('/v1/admin/features', {
      method: 'PUT',
      body: { key: 'shop', enabled: false, user_id: 'user-1' },
    });

    await setAdminFeature(api, { key: 'shop', enabled: null });
    expect(request).toHaveBeenCalledWith('/v1/admin/features', {
      method: 'PUT',
      body: { key: 'shop', enabled: null, user_id: null },
    });
  });
});
