import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { Requester } from '@/device/device';

export const FEATURE_KEYS = [
  'shop',
  'money',
  'learn',
  'plan',
  'make',
  'people',
  'email',
  'care',
  'nearby',
  'calls',
  'tools',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureFlags = Record<FeatureKey, boolean>;

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  shop: 'Shop',
  money: 'Money',
  learn: 'Learning',
  plan: 'Planning',
  make: 'Content studio',
  people: 'People and chat',
  email: 'Email',
  care: 'Customer care',
  nearby: 'Nearby sharing',
  calls: 'Calls',
  tools: 'Tools',
};

const MOBILE_PREFIXES: readonly [string, FeatureKey][] = [
  ['/shop', 'shop'], ['/money', 'money'], ['/finance', 'money'],
  ['/learn', 'learn'], ['/study', 'learn'],
  ['/dayplan', 'plan'], ['/plan', 'plan'], ['/tasks', 'plan'], ['/habits', 'plan'],
  ['/make', 'make'], ['/code', 'make'],
  ['/calls', 'calls'], ['/nearby', 'nearby'],
  ['/me/services/calendar', 'plan'], ['/me/routines', 'plan'],
  ['/me/services/email', 'email'], ['/me/services/nearby', 'nearby'],
  ['/chat', 'people'], ['/people', 'people'], ['/spaces', 'people'], ['/contacts', 'people'], ['/connections', 'people'],
  ['/steer-id', 'people'],
  ['/email', 'email'], ['/inbox', 'email'], ['/compose', 'email'],
  ['/care', 'care'], ['/tools', 'tools'],
];

export function featureForMobilePath(path: string): FeatureKey | null {
  for (const [prefix, feature] of MOBILE_PREFIXES) {
    if (path === prefix || path.startsWith(prefix + '/')) return feature;
  }
  return null;
}

export function featureVisible(path: string, flags: FeatureFlags): boolean {
  const key = featureForMobilePath(path);
  return key === null || flags[key] !== false;
}

const TOOL_ENGINES: Record<string, FeatureKey> = {
  shop: 'shop', finance: 'money', education: 'learn', study: 'learn',
  calendar: 'plan', habits: 'plan', scheduler: 'plan',
  content: 'make', imagegen: 'make', webcode: 'make',
  people: 'people', spaces: 'people', email: 'email', inbound: 'email', outbound: 'email',
  support: 'care', support_channels: 'care', nearby: 'nearby',
};

export function directToolVisible(tool: { engine: string; name: string }, flags: FeatureFlags): boolean {
  if (!flags.tools) return false;
  const key = tool.engine === 'people' && /(?:^|_)calls?(?:_|$)/i.test(tool.name) ? 'calls' : TOOL_ENGINES[tool.engine];
  return !key || flags[key] !== false;
}

export interface FeatureSwitchRow {
  key: FeatureKey;
  label: string;
  global_enabled: boolean;
  user_enabled: boolean | null;
  enabled: boolean;
}

export interface AdminFeaturesResponse {
  user_id: string | null;
  features: FeatureSwitchRow[];
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  shop: true,
  money: true,
  learn: true,
  plan: true,
  make: true,
  people: true,
  email: true,
  care: true,
  nearby: true,
  calls: true,
  tools: true,
};

export function normalizeFeatureFlags(raw: unknown): FeatureFlags {
  const input =
    raw && typeof raw === 'object' && 'features' in raw
      ? (raw as { features?: Record<string, unknown> }).features
      : (raw as Record<string, unknown> | null | undefined);
  const out: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };
  if (!input || typeof input !== 'object') return out;
  for (const key of FEATURE_KEYS) {
    if (typeof input[key] === 'boolean') {
      out[key] = input[key];
    }
  }
  return out;
}

export interface FeatureFlagsSnapshot {
  flags: FeatureFlags;
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

export interface FeatureCache {
  read(scope: string): Promise<unknown>;
  write(scope: string, flags: FeatureFlags): Promise<void>;
}

function cacheKey(scope: string): string {
  // SecureStore keys cannot contain a server URL. A stable 64-bit hash keeps account caches separate.
  let hash = 0xcbf29ce484222325n;
  for (const char of scope) {
    hash ^= BigInt(char.codePointAt(0)!);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return `steer.flags.${hash.toString(16).padStart(16, '0')}`;
}

const deviceCache: FeatureCache = {
  async read(scope) {
    const store = await import('expo-secure-store');
    const raw = await store.getItemAsync(cacheKey(scope));
    return raw ? JSON.parse(raw) : null;
  },
  async write(scope, flags) {
    const store = await import('expo-secure-store');
    await store.setItemAsync(cacheKey(scope), JSON.stringify(flags));
  },
};

/** Shared client store for signed-in feature switches fetched from GET /v1/features. */
export class FeatureFlagStore {
  private snapshot: FeatureFlagsSnapshot = {
    flags: { ...DEFAULT_FEATURE_FLAGS },
    loaded: false,
    loading: false,
    error: null,
  };
  private listeners = new Set<() => void>();
  private inflight: Promise<FeatureFlags> | null = null;
  private scope: string | null = null;
  private generation = 0;

  constructor(private cache: FeatureCache = deviceCache) {}

  getSnapshot = (): FeatureFlagsSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(next: FeatureFlagsSnapshot): void {
    this.snapshot = next;
    this.listeners.forEach((fn) => fn());
  }

  isEnabled(key: FeatureKey): boolean {
    return this.snapshot.flags[key] !== false;
  }

  reset(): void {
    this.scope = null;
    this.generation++;
    this.inflight = null;
    this.publish({
      flags: { ...DEFAULT_FEATURE_FLAGS },
      loaded: false,
      loading: false,
      error: null,
    });
  }

  async setScope(scope: string | null): Promise<void> {
    if (scope === this.scope) return;
    this.scope = scope;
    const generation = ++this.generation;
    this.inflight = null;
    this.publish({ flags: { ...DEFAULT_FEATURE_FLAGS }, loaded: false, loading: false, error: null });
    if (!scope) return;
    try {
      const raw = await this.cache.read(scope);
      if (generation !== this.generation || scope !== this.scope || !raw) return;
      this.publish({ flags: normalizeFeatureFlags(raw), loaded: true, loading: false, error: null });
    } catch { /* A missing or unreadable cache leaves first-run defaults in place. */ }
  }

  async refresh(api: Requester): Promise<FeatureFlags> {
    if (this.inflight) return this.inflight;
    const scope = this.scope;
    const generation = this.generation;
    this.publish({ ...this.snapshot, loading: true, error: null });
    const work = (async () => {
      try {
        const res = await api.request<{ features?: Record<string, boolean> }>('/v1/features');
        const flags = normalizeFeatureFlags(res);
        if (generation === this.generation) {
          this.publish({ flags, loaded: true, loading: false, error: null });
          if (scope) void this.cache.write(scope, flags).catch(() => {});
        }
        return flags;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not load feature flags';
        if (generation === this.generation) this.publish({ ...this.snapshot, loading: false, error: msg });
        return this.snapshot.flags;
      }
    })();
    this.inflight = work;
    void work.finally(() => { if (this.inflight === work) this.inflight = null; });
    return work;
  }
}

const sharedStore = new FeatureFlagStore();
let syncing = false;

function startSync(): void {
  if (syncing) return;
  syncing = true;
  void import('@/runtime').then(({ getMobileRuntime }) => getMobileRuntime()).then((rt) => {
    const sync = async () => {
      const scope = rt.api.scope;
      await sharedStore.setScope(scope);
      if (scope) await sharedStore.refresh(rt.api);
    };
    rt.api.subscribe(() => { void sync(); });
    AppState.addEventListener('change', (state) => { if (state === 'active') void sync(); });
    void sync();
  }).catch(() => { syncing = false; });
}

export function getFeatureFlagStore(): FeatureFlagStore {
  return sharedStore;
}

/** Admin API helpers (GET/PUT /v1/admin/features). */
export function fetchAdminFeatures(api: Requester, userId?: string): Promise<AdminFeaturesResponse> {
  const qs = userId?.trim() ? `?user_id=${encodeURIComponent(userId.trim())}` : '';
  return api.request<AdminFeaturesResponse>(`/v1/admin/features${qs}`);
}

export function setAdminFeature(
  api: Requester,
  input: { key: FeatureKey; enabled: boolean | null; user_id?: string | null },
): Promise<AdminFeaturesResponse> {
  return api.request<AdminFeaturesResponse>('/v1/admin/features', {
    method: 'PUT',
    body: {
      key: input.key,
      enabled: input.enabled,
      user_id: input.user_id?.trim() ? input.user_id.trim() : null,
    },
  });
}

/** React hook reading the current signed-in user's feature switches (GET /v1/features). */
export function useFeatureFlags(autoRefresh = true) {
  const [snap, setSnap] = useState<FeatureFlagsSnapshot>(() => sharedStore.getSnapshot());

  const refresh = useCallback(async () => {
    try {
      const { getMobileRuntime } = await import('@/runtime');
      const rt = await getMobileRuntime();
      await sharedStore.setScope(rt.api.scope);
      if (!rt.api.scope) return DEFAULT_FEATURE_FLAGS;
      return await sharedStore.refresh(rt.api);
    } catch {
      return sharedStore.getSnapshot().flags;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unsub = sharedStore.subscribe(() => {
      if (!cancelled) setSnap(sharedStore.getSnapshot());
    });
    if (autoRefresh) startSync();
    return () => {
      cancelled = true;
      unsub();
    };
  }, [autoRefresh, refresh]);

  return {
    ...snap,
    isEnabled: (key: FeatureKey) => snap.flags[key] !== false,
    refresh,
  };
}

/** Convenience hook for hiding a switched-off feature cleanly. */
export function useFeatureFlag(key: FeatureKey): boolean {
  const { flags } = useFeatureFlags(true);
  return flags[key] !== false;
}
