import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { Requester } from '@/device/device';

export interface AdminModeSnapshot {
  eligible: boolean;
  active: boolean;
  checking: boolean;
  returnPath: string;
}

export function canShowAdminSwitch(snapshot: AdminModeSnapshot): boolean {
  return snapshot.eligible;
}

interface SavedMode { active: boolean; returnPath: string }
export interface AdminModeCache {
  read(scope: string): Promise<SavedMode | null>;
  write(scope: string, value: SavedMode): Promise<void>;
}

function storageKey(scope: string): string {
  let hash = 2166136261;
  for (let i = 0; i < scope.length; i++) hash = Math.imul(hash ^ scope.charCodeAt(i), 16777619);
  return `steer.admin.mode.${(hash >>> 0).toString(16)}`;
}

const deviceCache: AdminModeCache = {
  async read(scope) {
    const store = await import('expo-secure-store');
    const raw = await store.getItemAsync(storageKey(scope));
    if (!raw) return null;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || !('scope' in saved) || saved.scope !== scope) return null;
    const item = saved as { active?: unknown; returnPath?: unknown };
    return { active: item.active === true, returnPath: safeReturnPath(item.returnPath) };
  },
  async write(scope, value) {
    const store = await import('expo-secure-store');
    await store.setItemAsync(storageKey(scope), JSON.stringify({ scope, ...value }));
  },
};

function safeReturnPath(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    && !value.startsWith('/me/admin') ? value : '/me';
}

function isDenied(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'status' in error
    && [401, 403].includes(Number((error as { status?: unknown }).status));
}

/** Per-account mode. Cached intent is restored only after the server confirms admin access. */
export class AdminModeStore {
  private snapshot: AdminModeSnapshot = { eligible: false, active: false, checking: false, returnPath: '/me' };
  private listeners = new Set<() => void>();
  private scope: string | null = null;
  private generation = 0;
  private desiredActive = false;
  private verification: Promise<void> | null = null;

  constructor(private cache: AdminModeCache = deviceCache) {}

  getSnapshot = (): AdminModeSnapshot => this.snapshot;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private publish(next: AdminModeSnapshot): void {
    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  }

  async setScope(scope: string | null): Promise<void> {
    if (scope === this.scope) return;
    this.scope = scope;
    const generation = ++this.generation;
    this.verification = null;
    this.desiredActive = false;
    this.publish({ eligible: false, active: false, checking: false, returnPath: '/me' });
    if (!scope) return;
    try {
      const saved = await this.cache.read(scope);
      if (generation !== this.generation || scope !== this.scope || !saved) return;
      this.desiredActive = saved.active;
      this.publish({ ...this.snapshot, returnPath: safeReturnPath(saved.returnPath) });
    } catch { /* Secure storage can be unavailable; default to normal mode. */ }
  }

  async verify(api: Requester): Promise<void> {
    if (!this.scope) return;
    if (this.verification) return this.verification;
    const generation = this.generation;
    const scope = this.scope;
    this.publish({ ...this.snapshot, checking: true });
    const work = (async () => {
      try {
        await api.request('/v1/admin/me');
        if (generation === this.generation) {
          this.publish({ ...this.snapshot, eligible: true, active: this.desiredActive, checking: false });
        }
      } catch (error) {
        if (generation !== this.generation) return;
        if (isDenied(error)) {
          this.desiredActive = false;
          this.publish({ ...this.snapshot, eligible: false, active: false, checking: false });
          void this.cache.write(scope, { active: false, returnPath: this.snapshot.returnPath }).catch(() => {});
        } else {
          this.publish({ ...this.snapshot, checking: false });
        }
      }
    })();
    this.verification = work;
    void work.finally(() => { if (this.verification === work) this.verification = null; });
    return work;
  }

  async enter(api: Requester, returnPath: string): Promise<boolean> {
    if (!this.scope) return false;
    await this.verify(api);
    if (!this.snapshot.eligible) return false;
    this.desiredActive = true;
    const path = safeReturnPath(returnPath);
    this.publish({ ...this.snapshot, active: true, returnPath: path });
    await this.cache.write(this.scope, { active: true, returnPath: path }).catch(() => {});
    return true;
  }

  async exit(): Promise<string> {
    const path = this.snapshot.returnPath;
    this.desiredActive = false;
    this.publish({ ...this.snapshot, active: false });
    if (this.scope) await this.cache.write(this.scope, { active: false, returnPath: path }).catch(() => {});
    return path;
  }
}

const sharedStore = new AdminModeStore();
let syncing = false;

export function startAdminModeSync(): void {
  if (syncing) return;
  syncing = true;
  void import('@/runtime').then(({ getMobileRuntime }) => getMobileRuntime()).then((rt) => {
    const sync = async () => {
      await sharedStore.setScope(rt.api.scope);
      if (rt.api.scope) await sharedStore.verify(rt.api);
    };
    rt.api.subscribe(() => { void sync(); });
    AppState.addEventListener('change', (state) => { if (state === 'active') void sync(); });
    void sync();
  }).catch(() => { syncing = false; });
}

export function getAdminModeStore(): AdminModeStore { return sharedStore; }

export function useAdminMode() {
  const [snapshot, setSnapshot] = useState(() => sharedStore.getSnapshot());
  useEffect(() => {
    const unsubscribe = sharedStore.subscribe(() => setSnapshot(sharedStore.getSnapshot()));
    startAdminModeSync();
    return unsubscribe;
  }, []);
  return snapshot;
}
