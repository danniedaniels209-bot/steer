import type { Requester } from '@/device/device';
import { DEFAULT_FEATURE_FLAGS } from '@/features/flags';
import {
  DECAY_HALF_LIFE_MS,
  DEFAULT_TODAY_PINS,
  ToolUsageStore,
  toolKeyForDirectTool,
  toolKeyForPath,
  type PersistedUsageState,
  type UsageCache,
} from '@/features/usage';

function createMemoryUsageCache(): UsageCache & { data: Map<string, PersistedUsageState> } {
  const data = new Map<string, PersistedUsageState>();
  return {
    data,
    async read(scope: string) {
      return data.get(scope) ?? null;
    },
    async write(scope: string, state: PersistedUsageState) {
      data.set(scope, JSON.parse(JSON.stringify(state)) as PersistedUsageState);
    },
  };
}

describe('Adaptive Today tool usage store', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('falls back to the four defaults for new users and excludes switched-off features and admin screens', async () => {
    const cache = createMemoryUsageCache();
    const store = new ToolUsageStore(cache, 1000);
    await store.setScope('https://steer.test|u1');

    // New user -> Tasks, Calendar, Money, Learn
    expect(store.getTopTools(DEFAULT_FEATURE_FLAGS).map((t) => t.key)).toEqual([...DEFAULT_TODAY_PINS]);

    // Admin routes and keys are ignored
    expect(toolKeyForPath('/me/admin/users')).toBeNull();
    expect(toolKeyForPath('/admin')).toBeNull();
    expect(store.recordToolUse('/me/admin/features')).toBe(false);
    expect(store.recordToolUse('admin_audit')).toBe(false);
    expect(store.getSnapshot().queue).toHaveLength(0);

    // Direct tool names map to their owning Today shortcut
    expect(toolKeyForDirectTool('shop_record_sale', 'shop')).toBe('shop');
    expect(toolKeyForDirectTool('people_start_call', 'people')).toBe('calls');

    // If 'money' feature switch is off, Money is never shown in top tools
    const noMoneyFlags = { ...DEFAULT_FEATURE_FLAGS, money: false };
    const filteredKeys = store.getTopTools(noMoneyFlags).map((t) => t.key);
    expect(filteredKeys).not.toContain('money');
    expect(filteredKeys).not.toContain('calculators');
    expect(filteredKeys).toHaveLength(4);
  });

  it('ranks by recent-weighted 7-day half-life decay and manual pins always win over automatic ones', async () => {
    const cache = createMemoryUsageCache();
    const store = new ToolUsageStore(cache, 5000);
    await store.setScope('https://steer.test|u1');

    const t0 = 1_700_000_000_000;
    // Use 'docs' 4 times 21 days ago (3 half-lives -> score decays to 4 * 0.125 = 0.5 at tNow)
    for (let i = 0; i < 4; i++) {
      store.recordToolUse('/docs', t0);
    }
    // Use 'shop' 1 time today (score = 1.0 > 0.5)
    const tNow = t0 + 3 * DECAY_HALF_LIFE_MS;
    store.recordToolUse('/shop/sale', tNow);

    const topAdaptive = store.getTopTools(DEFAULT_FEATURE_FLAGS, 4, tNow).map((t) => t.key);
    expect(topAdaptive.slice(0, 2)).toEqual(['shop', 'docs']);

    // Manual pins always win over automatic ones
    await store.setManualPins(['care', 'nearby']);
    const topWithManual = store.getTopTools(DEFAULT_FEATURE_FLAGS, 4, tNow).map((t) => t.key);
    expect(topWithManual).toEqual(['care', 'nearby', 'shop', 'docs']);

    // Even manual pins are hidden when their feature switch is turned off
    const careOff = { ...DEFAULT_FEATURE_FLAGS, care: false };
    expect(store.getTopTools(careOff, 4, tNow).map((t) => t.key)).toEqual(['nearby', 'shop', 'docs', 'tasks']);

    // Turning off "Adapt Today to how I use STEER" keeps manual pins and falls back to defaults
    await store.setAdaptiveEnabled(false);
    expect(store.getTopTools(DEFAULT_FEATURE_FLAGS, 4, tNow).map((t) => t.key)).toEqual([
      'care',
      'nearby',
      'tasks',
      'calendar',
    ]);
  });

  it('debounces and batches POST /v1/usage/tools, queues offline, and flushes on reconnect or reset', async () => {
    const cache = createMemoryUsageCache();
    const store = new ToolUsageStore(cache, 1200);
    await store.setScope('https://steer.test|u1');

    let online = false;
    const calls: { path: string; method?: string; body?: unknown }[] = [];
    const requestMock: Requester['request'] = jest.fn(async (path, options) => {
      calls.push({ path, method: options?.method, body: options?.body });
      if (!online) {
        throw new Error('Network unavailable');
      }
      return { ok: true } as never;
    });
    const api: Requester = { request: requestMock };
    store.setRequesterGetter(async () => api);

    // Rapid uses within the 1200ms debounce window coalesce into a single queued batch
    const t0 = 1_700_000_000_000;
    store.recordToolUse('/shop', t0);
    store.recordToolUse('/shop/stock', t0 + 100);
    store.recordToolUse('/learn/review', t0 + 200);

    expect(calls).toHaveLength(0);
    expect(store.getSnapshot().queue).toEqual([
      { key: 'shop', count: 2, used_at: new Date(t0 + 100).toISOString() },
      { key: 'learn', count: 1, used_at: new Date(t0 + 200).toISOString() },
    ]);

    // Debounce timer fires while offline -> request fails, queue stays persisted in cache
    jest.advanceTimersByTime(1300);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(calls).toHaveLength(1);
    expect(store.getSnapshot().queue).toHaveLength(2);

    // Simulating app restart while still offline restores the queued events and counts
    const reloadedStore = new ToolUsageStore(cache, 1200);
    await reloadedStore.setScope('https://steer.test|u1');
    expect(reloadedStore.getSnapshot().queue).toHaveLength(2);
    expect(reloadedStore.getTopTools(DEFAULT_FEATURE_FLAGS, 4, t0 + 300).slice(0, 2).map((t) => t.key)).toEqual([
      'shop',
      'learn',
    ]);

    // Back online -> flush sends the batched items and clears the queue
    online = true;
    const flushed = await reloadedStore.flush(api);
    expect(flushed).toBe(true);
    expect(reloadedStore.getSnapshot().queue).toHaveLength(0);
    expect(calls[calls.length - 1]).toEqual({
      path: '/v1/usage/tools',
      method: 'POST',
      body: {
        items: [
          { key: 'shop', count: 2, used_at: new Date(t0 + 100).toISOString() },
          { key: 'learn', count: 1, used_at: new Date(t0 + 200).toISOString() },
        ],
      },
    });

    // Reset clears the account's counts and returns to defaults
    await reloadedStore.resetCounts(api);
    expect(reloadedStore.getSnapshot().entries).toEqual({});
    expect(reloadedStore.getTopTools(DEFAULT_FEATURE_FLAGS).map((t) => t.key)).toEqual([...DEFAULT_TODAY_PINS]);
  });
});
