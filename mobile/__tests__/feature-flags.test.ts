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

  