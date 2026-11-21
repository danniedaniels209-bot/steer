import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { ApiClient, AuthenticationRequired, SessionChanged, NetworkUnavailable } from './api/client';
import type { JsonObject, SyncTable, Task } from './api/types';
import { SecureSessionVault } from './auth/vault';
import { openOfflineStore, type SQLiteStore, type SyncConflict } from './offline/store';
import { SyncEngine } from './offline/sync';
import { DeviceActivation, type ActivationState } from './device/activation';
import { ensureInstallMarker } from './device/install';

type SyncState = { status: 'idle' | 'syncing' | 'offline' | 'error' | 'signed-out' | 'activation-blocked'; message?: string };
const SERVER_KEY = 'steer.server-url.v1';
const newId = () => Crypto.randomUUID().replace(/-/g, '');

function defaultServerUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  if (!__DEV__) throw new Error('EXPO_PUBLIC_API_URL must be configured for a release build');
  // Physical phones must reach the computer's LAN address rather than their own localhost.
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri ? new URL(`http://${hostUri}`).hostname : '127.0.0.1';
  return `http://${host.includes(':') ? `[${host}]` : host}:8000`;
}

/** Nonvisual integration point for future screens. No account is created or network action run at boot. */
export class MobileRuntime {
  private state: SyncState = { status: 'signed-out' };
  private listeners = new Set<(state: SyncState) => void>();
  private syncEngine: SyncEngine | null = null;
  private activeScope: string | null = null;
  private unsubscribeSession: (() => void) | null = null;
  private foreground: { remove(): void } | null = null;
  private unsubscribeActivation: (() => void) | null = null;
  private openedStore: SQLiteStore | null = null;
  private opening: Promise<SQLiteStore> | null = null;
  private sessionWork: Promise<void> | null = null;

  constructor(public readonly api: ApiClient, private readonly storeFactory: () => Promise<SQLiteStore>,
    public readonly activation: DeviceActivation) {}

  get activationState(): ActivationState { return this.activation.state; }
  get store(): SQLiteStore {
    if (!this.activation.active || !this.openedStore) throw new Error('Activate this installation before opening local data');
    return this.openedStore;
  }
  private async prepareStore(): Promise<void> {
    await this.activation.require();
    if (!this.openedStore) {
      if (!this.opening) this.opening = this.storeFactory().finally(() => { this.opening = null; });
      const store = await this.opening;
      if (!this.activation.active) { await store.close(); throw new Error('Installation activation changed'); }
      this.openedStore = store;
    }
    const scope = this.scope();
    if (!this.syncEngine || scope !== this.activeScope) this.syncEngine = new SyncEngine(scope, this.store, this.api);
    this.activeScope = scope;
  }

  get syncState(): SyncState { return this.state; }
  /** True while the API is waiting for a sleeping server; screens can show a "Waking the server..." notice. */
  get waking(): boolean { return this.api.waking; }
  subscribeWaking(listener: (waking: boolean) => void): () => void {
    return this.api.subscribeWaking(listener);
  }
  subscribe(listener: (state: SyncState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private publish(state: SyncState): void {
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }

  private onSession(): Promise<void> {
    if (this.sessionWork) return this.sessionWork;
    const requestedScope = this.api.scope;
    this.sessionWork = (async () => {
      await this.activation.restore();
      if (!this.api.scope) { this.syncEngine = null; this.activeScope = null; this.publish({ status: 'signed-out' }); return; }
      try { await this.activation.checkIn(); }
      catch (error) {
        if (!(error instanceof NetworkUnavailable)) throw error;
      }
      if (!this.activation.active) { this.syncEngine = null; this.publish({ status: 'activation-blocked' }); return; }
      await this.prepareStore();
      await this.refresh();
    })().catch((error) => {
      this.publish({ status: this.activation.active ? 'error' : 'activation-blocked',
        message: error instanceof Error ? error.message : 'Installation check-in could not finish' });
    }).finally(() => {
      this.sessionWork = null;
      if (this.api.scope && this.api.scope !== requestedScope) void this.onSession();
    });
    return this.sessionWork;
  }

  /** Explicit retry for activation, expired leases and foreground check-ins. Cached valid leases survive an outage. */
  checkIn(): Promise<void> { return this.onSession(); }

  async start(): Promise<void> {
    if (this.unsubscribeSession) return;
    let previousScope = this.api.scope;
    this.unsubscribeSession = this.api.subscribe(() => {
      if (previousScope === this.api.scope) return;
      previousScope = this.api.scope;
      this.syncEngine = null; this.activeScope = null;
      if (this.api.scope) void this.onSession();
      else this.publish({ status: 'signed-out' });
    });
    this.unsubscribeActivation = this.activation.subscribe(() => {
      if (!this.activation.active) { this.syncEngine = null; this.activeScope = null; this.publish({ status: 'activation-blocked' }); }
    });
    this.activation.startMonitoring();
    this.foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void this.checkIn();
    });
    await this.api.restore();
    await this.onSession();
  }

  async refresh(): Promise<void> {
    if (!this.activation.active) { this.syncEngine = null; this.publish({ status: 'activation-blocked' }); return; }
    const engine = this.syncEngine;
    const scope = this.api.scope;
    if (!engine || !scope) { this.publish({ status: 'signed-out' }); return; }
    this.publish({ status: 'syncing' });
    try {
      await engine.run();
      if (scope === this.api.scope) {
        this.publish({ status: 'idle' });
        // An edit made while pull was in flight must not wait for another foreground event.
        if ((await this.store.pending(scope, 1)).length) void this.refresh();
      }
    } catch (error) {
      if (error instanceof SessionChanged || scope !== this.api.scope) return;
      if (error instanceof AuthenticationRequired) this.publish({ status: 'signed-out' });
      else if (error instanceof NetworkUnavailable) this.publish({ status: 'offline', message: error.message });
      else this.publish({ status: 'error', message: error instanceof Error ? error.message : 'Sync could not finish' });
    }
  }

  private scope(): string {
    if (!this.api.scope) throw new AuthenticationRequired();
    if (!this.activation.active) throw new Error('Activate this installation before using local data');
    return this.api.scope;
  }

  async cached<T extends object>(table: SyncTable): Promise<T[]> {
    const scope = this.scope();
    const rows = await this.store.rows(scope, table);
    if (scope !== this.api.scope) throw new SessionChanged();
    return rows.map((row) => row.payload as T);
  }

  async write(table: SyncTable, rowId: string, payload: JsonObject): Promise<void> {
    const scope = this.scope();
    await this.store.queue(scope, { table, rowId, op: 'upsert', payload });
    if (scope !== this.api.scope) throw new SessionChanged();
    void this.refresh();
  }

  async createTask(title: string, notes: string | null = null): Promise<string> {
    this.scope();
    if (!title.trim()) throw new Error('Task title is required');
    const id = newId();
    await this.write('tasks', id, { title: title.trim(), notes, status: 'open', priority: 2, source: 'user' });
    return id;
  }

  async completeTask(id: string): Promise<void> {
    const scope = this.scope();
    const row = await this.store.row(scope, 'tasks', id);
    if (!row || row.deleted) throw new Error('Task not found in the local store');
    if (scope !== this.api.scope) throw new SessionChanged();
    await this.write('tasks', id, { ...row.payload, status: 'done', completed_at: new Date().toISOString() });
  }

  tasks(): Promise<Task[]> { return this.cached<Task>('tasks'); }

  async syncConflicts(): Promise<SyncConflict[]> {
    const scope = this.scope();
    const conflicts = await this.store.conflicts(scope);
    if (scope !== this.api.scope) throw new SessionChanged();
    return conflicts;
  }

  async restoreConflictAsCopy(id: string, reviewedPayload?: JsonObject): Promise<string> {
    const scope = this.scope();
    const restored = await this.store.restoreConflictAsCopy(scope, id, reviewedPayload);
    if (scope !== this.api.scope) throw new SessionChanged();
    void this.refresh();
    return restored.rowId;
  }

  async discardConflict(id: string): Promise<void> {
    const scope = this.scope();
    await this.store.discardConflict(scope, id);
    if (scope !== this.api.scope) throw new SessionChanged();
  }
  async pendingCount(): Promise<number> { return (await this.store.pending(this.scope(), 100_000)).length; }

  async setServerUrl(value: string): Promise<void> {
    await this.api.setServerUrl(value);
    await SecureStore.setItemAsync(SERVER_KEY, this.api.baseUrl);
  }

  stop(): void {
    this.unsubscribeSession?.();
    this.unsubscribeSession = null;
    this.foreground?.remove();
    this.foreground = null;
    this.unsubscribeActivation?.(); this.unsubscribeActivation = null;
    this.activation.stopMonitoring();
  }
}

let runtimePromise: Promise<MobileRuntime> | null = null;
export function getMobileRuntime(): Promise<MobileRuntime> {
  if (!runtimePromise) runtimePromise = (async () => {
    const secure = {
      get: (key: string) => SecureStore.getItemAsync(key),
      set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      remove: (key: string) => SecureStore.deleteItemAsync(key),
    };
    if (Platform.OS === 'web') {
      // Browsers have no app document folder; the marker lives in this site's storage instead.
      await ensureInstallMarker(secure, {
        read: async () => { try { return localStorage.getItem('steer.install-marker'); } catch { return null; } },
        write: async (value) => { try { localStorage.setItem('steer.install-marker', value); } catch { /* private mode */ } },
      }, newId);
    } else {
      const files = await import('expo-file-system');
      const marker = new files.File(files.Paths.document, 'steer-install-v1');
      await ensureInstallMarker(secure, {
        read: async () => marker.exists ? marker.text() : null,
        write: async (value) => { marker.create({ overwrite: true }); await marker.write(value); },
      }, newId);
    }
    const savedUrl = await SecureStore.getItemAsync(SERVER_KEY);
    const api = new ApiClient(savedUrl ?? defaultServerUrl(), new SecureSessionVault(), globalThis.fetch, __DEV__);
    const activation = new DeviceActivation(api, secure, newId, { platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
      app_version: Constants.expoConfig?.version ?? '', runtime_version: typeof Constants.expoConfig?.runtimeVersion === 'string'
        ? Constants.expoConfig.runtimeVersion : '' });
    return new MobileRuntime(api, () => openOfflineStore(newId), activation);
  })().catch((error) => { runtimePromise = null; throw error; });
  return runtimePromise;
}
