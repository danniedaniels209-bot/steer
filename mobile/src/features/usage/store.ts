import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { Requester } from '@/device/device';
import { DEFAULT_FEATURE_FLAGS, featureVisible, type FeatureFlags, type FeatureKey } from '@/features/flags';
import type { IconName } from '@/ui';

export const DECAY_HALF_LIFE_DAYS = 7;
export const DECAY_HALF_LIFE_MS = DECAY_HALF_LIFE_DAYS * 86_400_000;
export const MAX_TODAY_PINS = 4;

export const TODAY_TOOL_KEYS = [
  'tasks',
  'calendar',
  'money',
  'learn',
  'shop',
  'dayplan',
  'habits',
  'make',
  'docs',
  'calculators',
  'find',
  'email',
  'chat',
  'calls',
  'nearby',
  'care',
  'scans',
  'briefing',
  'tools',
] as const;

export type TodayToolKey = (typeof TODAY_TOOL_KEYS)[number];

export interface TodayToolItem {
  key: TodayToolKey;
  label: string;
  icon: IconName;
  route: string;
  feature: FeatureKey | null;
}

export const TODAY_TOOLS: readonly TodayToolItem[] = [
  { key: 'tasks', label: 'Tasks', icon: 'tasks', route: '/tasks', feature: 'plan' },
  { key: 'calendar', label: 'Calendar', icon: 'cal', route: '/plan/calendar', feature: 'plan' },
  { key: 'money', label: 'Money', icon: 'wallet', route: '/money', feature: 'money' },
  { key: 'learn', label: 'Learn', icon: 'book', route: '/learn', feature: 'learn' },
  { key: 'shop', label: 'Shop', icon: 'bag', route: '/shop', feature: 'shop' },
  { key: 'dayplan', label: 'Day plan', icon: 'today', route: '/dayplan', feature: 'plan' },
  { key: 'habits', label: 'Habits', icon: 'ring', route: '/plan/habits', feature: 'plan' },
  { key: 'make', label: 'Make', icon: 'pen', route: '/make', feature: 'make' },
  { key: 'docs', label: 'Documents', icon: 'doc', route: '/docs', feature: 'make' },
  { key: 'calculators', label: 'Calculators', icon: 'coins', route: '/calculators', feature: 'money' },
  { key: 'find', label: 'Web search', icon: 'search', route: '/find', feature: 'tools' },
  { key: 'email', label: 'Email', icon: 'mail', route: '/email', feature: 'email' },
  { key: 'chat', label: 'Chats', icon: 'chat', route: '/chat', feature: 'people' },
  { key: 'calls', label: 'Calls', icon: 'phone', route: '/calls', feature: 'calls' },
  { key: 'nearby', label: 'Nearby sharing', icon: 'pin', route: '/nearby', feature: 'nearby' },
  { key: 'care', label: 'Customer care', icon: 'help', route: '/care', feature: 'care' },
  { key: 'scans', label: 'Scans and voice notes', icon: 'scan', route: '/scans', feature: null },
  { key: 'briefing', label: 'Briefing', icon: 'spark', route: '/briefing', feature: null },
  { key: 'tools', label: 'All tools', icon: 'grid', route: '/tools', feature: 'tools' },
] as const;

export const DEFAULT_TODAY_PINS: readonly TodayToolKey[] = ['tasks', 'calendar', 'money', 'learn'];

const TOOL_BY_KEY: Record<TodayToolKey, TodayToolItem> = Object.fromEntries(
  TODAY_TOOLS.map((t) => [t.key, t]),
) as Record<TodayToolKey, TodayToolItem>;

const PATH_PREFIX_MAP: readonly [string, TodayToolKey | null][] = [
  ['/me/admin', null],
  ['/admin', null],
  ['/tasks', 'tasks'],
  ['/plan/todo', 'tasks'],
  ['/plan/tasks', 'tasks'],
  ['/plan/task', 'tasks'],
  ['/plan/calendar', 'calendar'],
  ['/plan/event', 'calendar'],
  ['/me/services/calendar', 'calendar'],
  ['/dayplan', 'dayplan'],
  ['/plan/habits', 'habits'],
  ['/habits', 'habits'],
  ['/calculators', 'calculators'],
  ['/money', 'money'],
  ['/finance', 'money'],
  ['/learn', 'learn'],
  ['/study', 'learn'],
  ['/shop', 'shop'],
  ['/docs', 'docs'],
  ['/documents', 'docs'],
  ['/files', 'docs'],
  ['/make', 'make'],
  ['/code', 'make'],
  ['/find', 'find'],
  ['/email', 'email'],
  ['/inbox', 'email'],
  ['/compose', 'email'],
  ['/calls', 'calls'],
  ['/nearby', 'nearby'],
  ['/care', 'care'],
  ['/chat', 'chat'],
  ['/people', 'chat'],
  ['/contacts', 'chat'],
  ['/connections', 'chat'],
  ['/spaces', 'chat'],
  ['/scans', 'scans'],
  ['/briefing', 'briefing'],
  ['/tools', 'tools'],
];

const DIRECT_TOOL_ENGINE_MAP: Record<string, TodayToolKey> = {
  shop: 'shop',
  finance: 'money',
  education: 'learn',
  study: 'learn',
  calendar: 'calendar',
  habits: 'habits',
  scheduler: 'dayplan',
  content: 'make',
  imagegen: 'make',
  webcode: 'make',
  documents: 'docs',
  files: 'docs',
  people: 'chat',
  spaces: 'chat',
  contacts: 'chat',
  email: 'email',
  inbound: 'email',
  outbound: 'email',
  support: 'care',
  support_channels: 'care',
  nearby: 'nearby',
  search: 'find',
  ocr: 'scans',
  briefing: 'briefing',
};

export function isAdminPathOrKey(value: string): boolean {
  const s = (value || '').trim().toLowerCase();
  if (!s) return false;
  if (s === 'admin' || s === '/admin' || s === '/me/admin' || s.startsWith('/me/admin/') || s.startsWith('/admin/')) {
    return true;
  }
  return s.split(/[/._-]+/).includes('admin');
}

export function toolKeyForPath(pathname: string): TodayToolKey | null {
  const raw = (pathname || '').trim().toLowerCase().split('?')[0]?.split('#')[0] ?? '';
  if (!raw || isAdminPathOrKey(raw)) return null;
  if (raw in TOOL_BY_KEY) return raw as TodayToolKey;
  for (const [prefix, mapped] of PATH_PREFIX_MAP) {
    if (raw === prefix || raw.startsWith(prefix + '/')) {
      return mapped;
    }
  }
  return null;
}

export function toolKeyForDirectTool(toolName: string, engine?: string): TodayToolKey | null {
  const name = (toolName || '').trim().toLowerCase();
  const eng = (engine || '').trim().toLowerCase();
  if (isAdminPathOrKey(name) || isAdminPathOrKey(eng)) return null;
  if (eng === 'people' && /(?:^|_)calls?(?:_|$)/i.test(name)) return 'calls';
  if (eng && eng in DIRECT_TOOL_ENGINE_MAP) return DIRECT_TOOL_ENGINE_MAP[eng]!;
  if (name in TOOL_BY_KEY) return name as TodayToolKey;
  const prefix = name.split(/[_/-]/)[0] ?? '';
  if (prefix === 'task' || prefix === 'todo') return 'tasks';
  if (prefix === 'habit') return 'habits';
  if (prefix in DIRECT_TOOL_ENGINE_MAP) return DIRECT_TOOL_ENGINE_MAP[prefix]!;
  if (prefix in TOOL_BY_KEY) return prefix as TodayToolKey;
  return name ? 'tools' : null;
}

export function normalizeTodayToolKey(raw: string): TodayToolKey | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || isAdminPathOrKey(clean)) return null;
  if (clean in TOOL_BY_KEY) return clean as TodayToolKey;
  return toolKeyForPath(clean) ?? toolKeyForDirectTool(clean);
}

export function isTodayToolVisible(item: TodayToolItem, flags: FeatureFlags): boolean {
  if (item.feature && flags[item.feature] === false) return false;
  return featureVisible(item.route, flags);
}

export interface UsageEntry {
  count: number;
  score: number;
  lastUsedAt: string;
}

export interface QueuedUsageEvent {
  key: TodayToolKey;
  count: number;
  used_at: string;
}

export interface PersistedUsageState {
  entries: Partial<Record<TodayToolKey, UsageEntry>>;
  queue: QueuedUsageEvent[];
  manualPins: TodayToolKey[];
  adaptiveEnabled: boolean;
  serverTop: TodayToolKey[];
}

export interface UsageSnapshot extends PersistedUsageState {
  loaded: boolean;
  syncing: boolean;
}

export interface UsageCache {
  read(scope: string): Promise<unknown>;
  write(scope: string, state: PersistedUsageState): Promise<void>;
}

function usageCacheKey(scope: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const char of scope) {
    hash ^= BigInt(char.codePointAt(0)!);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return `steer.usage.${hash.toString(16).padStart(16, '0')}`;
}

const deviceUsageCache: UsageCache = {
  async read(scope) {
    const store = await import('expo-secure-store');
    const raw = await store.getItemAsync(usageCacheKey(scope));
    return raw ? JSON.parse(raw) : null;
  },
  async write(scope, state) {
    const store = await import('expo-secure-store');
    await store.setItemAsync(usageCacheKey(scope), JSON.stringify(state));
  },
};

export function decayFactorMs(elapsedMs: number): number {
  if (elapsedMs <= 0) return 1;
  return Math.pow(2, -elapsedMs / DECAY_HALF_LIFE_MS);
}

export function effectiveEntryScore(entry: UsageEntry, nowMs: number): number {
  const lastMs = Date.parse(entry.lastUsedAt);
  const base = entry.score > 0 ? entry.score : entry.count;
  if (!Number.isFinite(lastMs)) return base;
  const elapsed = Math.max(0, nowMs - lastMs);
  return base * decayFactorMs(elapsed);
}

const EMPTY_PERSISTED: PersistedUsageState = {
  entries: {},
  queue: [],
  manualPins: [],
  adaptiveEnabled: true,
  serverTop: [],
};

function sanitizePersisted(raw: unknown): PersistedUsageState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_PERSISTED, entries: {}, queue: [], manualPins: [], serverTop: [] };
  const obj = raw as Record<string, unknown>;
  const entries: Partial<Record<TodayToolKey, UsageEntry>> = {};
  if (obj.entries && typeof obj.entries === 'object') {
    for (const [k, v] of Object.entries(obj.entries as Record<string, unknown>)) {
      const key = normalizeTodayToolKey(k);
      if (!key || !v || typeof v !== 'object') continue;
      const e = v as Record<string, unknown>;
      const count = typeof e.count === 'number' && e.count > 0 ? Math.floor(e.count) : 0;
      const score = typeof e.score === 'number' && e.score > 0 ? e.score : count;
      const lastUsedAt = typeof e.lastUsedAt === 'string' && e.lastUsedAt ? e.lastUsedAt : new Date(0).toISOString();
      if (count > 0) entries[key] = { count, score, lastUsedAt };
    }
  }
  const queue: QueuedUsageEvent[] = [];
  if (Array.isArray(obj.queue)) {
    for (const item of obj.queue) {
      if (!item || typeof item !== 'object') continue;
      const q = item as Record<string, unknown>;
      const key = typeof q.key === 'string' ? normalizeTodayToolKey(q.key) : null;
      const count = typeof q.count === 'number' && q.count > 0 ? Math.floor(q.count) : 1;
      const used_at = typeof q.used_at === 'string' && q.used_at ? q.used_at : new Date(0).toISOString();
      if (key) queue.push({ key, count, used_at });
    }
  }
  const manualPins: TodayToolKey[] = [];
  if (Array.isArray(obj.manualPins)) {
    for (const p of obj.manualPins) {
      const key = typeof p === 'string' ? normalizeTodayToolKey(p) : null;
      if (key && !manualPins.includes(key) && manualPins.length < MAX_TODAY_PINS) {
        manualPins.push(key);
      }
    }
  }
  const serverTop: TodayToolKey[] = [];
  if (Array.isArray(obj.serverTop)) {
    for (const s of obj.serverTop) {
      const key = typeof s === 'string' ? normalizeTodayToolKey(s) : null;
      if (key && !serverTop.includes(key)) serverTop.push(key);
    }
  }
  const adaptiveEnabled = typeof obj.adaptiveEnabled === 'boolean' ? obj.adaptiveEnabled : true;
  return { entries, queue, manualPins, adaptiveEnabled, serverTop };
}

export class ToolUsageStore {
  private snapshot: UsageSnapshot = {
    ...EMPTY_PERSISTED,
    entries: {},
    queue: [],
    manualPins: [],
    serverTop: [],
    loaded: false,
    syncing: false,
  };
  private listeners = new Set<() => void>();
  private scope: string | null = null;
  private generation = 0;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private requesterGetter: (() => Promise<Requester | null>) | null = null;

  constructor(
    private cache: UsageCache = deviceUsageCache,
    private debounceMs = 1500,
  ) {}

  setRequesterGetter(getter: (() => Promise<Requester | null>) | null): void {
    this.requesterGetter = getter;
  }

  getSnapshot = (): UsageSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(next: UsageSnapshot): void {
    this.snapshot = next;
    this.listeners.forEach((fn) => fn());
  }

  private persistState(): PersistedUsageState {
    return {
      entries: this.snapshot.entries,
      queue: this.snapshot.queue,
      manualPins: this.snapshot.manualPins,
      adaptiveEnabled: this.snapshot.adaptiveEnabled,
      serverTop: this.snapshot.serverTop,
    };
  }

  private async saveToCache(): Promise<void> {
    if (!this.scope) return;
    try {
      await this.cache.write(this.scope, this.persistState());
    } catch {
      /* Ignore storage write failures cleanly. */
    }
  }

  private clearTimer(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  async setScope(scope: string | null): Promise<void> {
    if (scope === this.scope && this.snapshot.loaded) return;
    this.clearTimer();
    this.scope = scope;
    const gen = ++this.generation;
    this.publish({
      ...EMPTY_PERSISTED,
      entries: {},
      queue: [],
      manualPins: [],
      serverTop: [],
      loaded: !scope,
      syncing: false,
    });
    if (!scope) return;
    try {
      const raw = await this.cache.read(scope);
      if (gen !== this.generation || scope !== this.scope) return;
      const restored = sanitizePersisted(raw);
      this.publish({ ...restored, loaded: true, syncing: false });
    } catch {
      if (gen === this.generation && scope === this.scope) {
        this.publish({ ...this.snapshot, loaded: true, syncing: false });
      }
    }
  }

  /** Record opening a tool/area screen or running a tool. Excludes admin screens. */
  recordToolUse(keyOrPath: string, nowMs = Date.now(), api?: Requester): boolean {
    const key = normalizeTodayToolKey(keyOrPath);
    if (!key) return false;
    const nowIso = new Date(nowMs).toISOString();
    const prev = this.snapshot.entries[key];
    let nextScore = 1;
    let nextCount = 1;
    if (prev) {
      nextScore = effectiveEntryScore(prev, nowMs) + 1;
      nextCount = prev.count + 1;
    }
    const nextEntries: Partial<Record<TodayToolKey, UsageEntry>> = {
      ...this.snapshot.entries,
      [key]: { count: nextCount, score: nextScore, lastUsedAt: nowIso },
    };

    const nextQueue = [...this.snapshot.queue];
    const lastQueued = nextQueue[nextQueue.length - 1];
    if (lastQueued && lastQueued.key === key) {
      nextQueue[nextQueue.length - 1] = {
        key,
        count: lastQueued.count + 1,
        used_at: nowIso,
      };
    } else {
      nextQueue.push({ key, count: 1, used_at: nowIso });
    }

    this.publish({
      ...this.snapshot,
      entries: nextEntries,
      queue: nextQueue,
    });
    void this.saveToCache();
    this.scheduleFlush(api);
    return true;
  }

  private scheduleFlush(api?: Requester): void {
    this.clearTimer();
    if (this.debounceMs <= 0) {
      void this.flush(api);
      return;
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.flush(api);
    }, this.debounceMs);
  }

  private async resolveApi(api?: Requester): Promise<Requester | null> {
    if (api) return api;
    if (this.requesterGetter) return this.requesterGetter();
    return null;
  }

  /** Flush queued tool usage events to POST /v1/usage/tools; keeps queue intact if offline. */
  async flush(api?: Requester): Promise<boolean> {
    this.clearTimer();
    const batch = this.snapshot.queue;
    if (batch.length === 0) return true;
    const client = await this.resolveApi(api);
    if (!client) return false;
    const gen = this.generation;
    this.publish({ ...this.snapshot, syncing: true });
    try {
      const body =
        batch.length === 1 && batch[0]!.count === 1
          ? { key: batch[0]!.key, used_at: batch[0]!.used_at }
          : { items: batch };
      await client.request('/v1/usage/tools', { method: 'POST', body });
      if (gen !== this.generation) return false;
      const sentCount = batch.length;
      const remaining = this.snapshot.queue.slice(sentCount);
      this.publish({ ...this.snapshot, queue: remaining, syncing: false });
      await this.saveToCache();
      return true;
    } catch {
      if (gen === this.generation) {
        this.publish({ ...this.snapshot, syncing: false });
      }
      return false;
    }
  }

  /** Sync offline queue and fetch the account's latest top tools & preferences from the server. */
  async refresh(api?: Requester): Promise<void> {
    const client = await this.resolveApi(api);
    if (!client) return;
    const gen = this.generation;
    await this.flush(client);
    try {
      const res = await client.request<{
        tools?: { key: string; count?: number; score?: number; last_used_at?: string | null }[];
        keys?: string[];
        adaptive_enabled?: boolean;
        manual_pins?: string[];
      }>('/v1/usage/tools/top?limit=4');
      if (gen !== this.generation) return;

      const nextEntries = { ...this.snapshot.entries };
      for (const t of res.tools ?? []) {
        const key = normalizeTodayToolKey(t.key);
        if (!key) continue;
        const count = typeof t.count === 'number' ? t.count : 0;
        const score = typeof t.score === 'number' ? t.score : count;
        const lastUsedAt = typeof t.last_used_at === 'string' && t.last_used_at ? t.last_used_at : null;
        if (count > 0 && lastUsedAt) {
          const local = nextEntries[key];
          if (!local || count >= local.count) {
            nextEntries[key] = { count, score, lastUsedAt };
          }
        }
      }

      const serverTop: TodayToolKey[] = [];
      for (const k of res.keys ?? []) {
        const norm = normalizeTodayToolKey(k);
        if (norm && !serverTop.includes(norm)) serverTop.push(norm);
      }

      const manualPins: TodayToolKey[] =
        Array.isArray(res.manual_pins)
          ? res.manual_pins
              .map((k) => normalizeTodayToolKey(k))
              .filter((k): k is TodayToolKey => k !== null)
              .slice(0, MAX_TODAY_PINS)
          : this.snapshot.manualPins;

      const adaptiveEnabled =
        typeof res.adaptive_enabled === 'boolean' ? res.adaptive_enabled : this.snapshot.adaptiveEnabled;

      this.publish({
        ...this.snapshot,
        entries: nextEntries,
        serverTop,
        manualPins,
        adaptiveEnabled,
        loaded: true,
        syncing: false,
      });
      await this.saveToCache();
    } catch {
      /* Offline: retain cached snapshot. */
    }
  }

  async setManualPins(pins: readonly TodayToolKey[], api?: Requester): Promise<void> {
    const cleaned: TodayToolKey[] = [];
    for (const p of pins) {
      const norm = normalizeTodayToolKey(p);
      if (norm && !cleaned.includes(norm) && cleaned.length < MAX_TODAY_PINS) {
        cleaned.push(norm);
      }
    }
    this.publish({ ...this.snapshot, manualPins: cleaned });
    await this.saveToCache();
    const client = await this.resolveApi(api);
    if (client) {
      try {
        await client.request('/v1/usage/tools/preferences', {
          method: 'PUT',
          body: { manual_pins: cleaned },
        });
      } catch {
        /* Persisted locally; syncs on next online update. */
      }
    }
  }

  async toggleManualPin(key: TodayToolKey, api?: Requester): Promise<boolean> {
    const current = this.snapshot.manualPins;
    if (current.includes(key)) {
      await this.setManualPins(
        current.filter((k) => k !== key),
        api,
      );
      return false;
    }
    const next = [...current, key].slice(-MAX_TODAY_PINS);
    await this.setManualPins(next, api);
    return true;
  }

  async setAdaptiveEnabled(enabled: boolean, api?: Requester): Promise<void> {
    this.publish({ ...this.snapshot, adaptiveEnabled: enabled });
    await this.saveToCache();
    const client = await this.resolveApi(api);
    if (client) {
      try {
        await client.request('/v1/usage/tools/preferences', {
          method: 'PUT',
          body: { adaptive_enabled: enabled },
        });
      } catch {
        /* Persisted locally. */
      }
    }
  }

  async resetCounts(api?: Requester): Promise<void> {
    this.clearTimer();
    this.publish({
      ...this.snapshot,
      entries: {},
      queue: [],
      serverTop: [],
    });
    await this.saveToCache();
    const client = await this.resolveApi(api);
    if (client) {
      try {
        await client.request('/v1/usage/tools/reset', { method: 'POST', body: { clear_pins: false } });
      } catch {
        /* Local counts already cleared. */
      }
    }
  }

  /**
   * Compute the user's top Today shortcuts:
   * 1. Manual pins always win first (filtered by feature switches).
   * 2. Recent-weighted automatic tools next (7-day half-life decay) when adaptiveEnabled is true.
   * 3. Fallback to the four defaults (Tasks, Calendar, Money, Learn), skipping any switched-off features.
   */
  getTopTools(
    flags: FeatureFlags = DEFAULT_FEATURE_FLAGS,
    limit = MAX_TODAY_PINS,
    nowMs = Date.now(),
  ): TodayToolItem[] {
    const maxItems = Math.max(1, Math.min(limit, TODAY_TOOLS.length));
    const chosen: TodayToolItem[] = [];
    const seen = new Set<TodayToolKey>();

    const addKey = (key: TodayToolKey) => {
      if (seen.has(key) || chosen.length >= maxItems) return;
      const item = TOOL_BY_KEY[key];
      if (!item || !isTodayToolVisible(item, flags)) return;
      seen.add(key);
      chosen.push(item);
    };

    // 1. Manual pins always win over automatic ones.
    for (const pin of this.snapshot.manualPins) {
      addKey(pin);
    }

    // 2. Automatic recent-weighted tools (when adaptive mode is on).
    if (this.snapshot.adaptiveEnabled && chosen.length < maxItems) {
      const scored: { key: TodayToolKey; score: number; lastMs: number; count: number }[] = [];
      for (const [k, entry] of Object.entries(this.snapshot.entries) as [TodayToolKey, UsageEntry | undefined][]) {
        if (!entry || entry.count <= 0) continue;
        const item = TOOL_BY_KEY[k];
        if (!item || !isTodayToolVisible(item, flags)) continue;
        const lastMs = Date.parse(entry.lastUsedAt);
        scored.push({
          key: k,
          score: effectiveEntryScore(entry, nowMs),
          lastMs: Number.isFinite(lastMs) ? lastMs : 0,
          count: entry.count,
        });
      }
      scored.sort((a, b) => b.score - a.score || b.lastMs - a.lastMs || b.count - a.count);
      for (const s of scored) {
        addKey(s.key);
      }
      // Supplement from serverTop if local entries had fewer than limit items
      for (const k of this.snapshot.serverTop) {
        addKey(k);
      }
    }

    // 3. Fallback to the four defaults (Tasks, Calendar, Money, Learn)
    for (const defKey of DEFAULT_TODAY_PINS) {
      addKey(defKey);
    }

    // 4. If any of the 4 defaults was hidden by a feature switch, fill from remaining enabled catalogue tools
    if (chosen.length < maxItems) {
      for (const item of TODAY_TOOLS) {
        addKey(item.key);
      }
    }

    return chosen;
  }
}

const sharedUsageStore = new ToolUsageStore();
let syncStarted = false;

sharedUsageStore.setRequesterGetter(async () => {
  try {
    const { getMobileRuntime } = await import('@/runtime');
    const rt = await getMobileRuntime();
    return rt.api.scope ? rt.api : null;
  } catch {
    return null;
  }
});

function ensureUsageSync(): void {
  if (syncStarted) return;
  syncStarted = true;
  void import('@/runtime')
    .then(({ getMobileRuntime }) => getMobileRuntime())
    .then((rt) => {
      const sync = async () => {
        const scope = rt.api.scope;
        await sharedUsageStore.setScope(scope);
        if (scope) await sharedUsageStore.refresh(rt.api);
      };
      rt.api.subscribe(() => {
        void sync();
      });
      AppState.addEventListener('change', (state) => {
        if (state === 'active') void sync();
      });
      void sync();
    })
    .catch(() => {
      syncStarted = false;
    });
}

export function getToolUsageStore(): ToolUsageStore {
  return sharedUsageStore;
}

export function useTodayTools(flags: FeatureFlags, limit = MAX_TODAY_PINS) {
  const [snap, setSnap] = useState<UsageSnapshot>(() => sharedUsageStore.getSnapshot());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const unsub = sharedUsageStore.subscribe(() => {
      if (!cancelled) {
        setSnap(sharedUsageStore.getSnapshot());
        setNowMs(Date.now());
      }
    });
    ensureUsageSync();
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const topTools = sharedUsageStore.getTopTools(flags, limit, nowMs);

  const recordUse = useCallback((keyOrPath: string) => {
    return sharedUsageStore.recordToolUse(keyOrPath);
  }, []);

  const togglePin = useCallback((key: TodayToolKey) => {
    return sharedUsageStore.toggleManualPin(key);
  }, []);

  const setManualPins = useCallback((pins: readonly TodayToolKey[]) => {
    return sharedUsageStore.setManualPins(pins);
  }, []);

  const setAdaptiveEnabled = useCallback((enabled: boolean) => {
    return sharedUsageStore.setAdaptiveEnabled(enabled);
  }, []);

  const resetCounts = useCallback(() => {
    return sharedUsageStore.resetCounts();
  }, []);

  return {
    ...snap,
    topTools,
    recordUse,
    togglePin,
    setManualPins,
    setAdaptiveEnabled,
    resetCounts,
  };
}
