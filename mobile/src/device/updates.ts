import { requireOptionalNativeModule } from 'expo';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { useEffect, useState } from 'react';
import { normalizeVersion, setUpdateInstallId, type Requester, type VersionState } from './device';

export type UpdatePhase = 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'unavailable' | 'error';
export interface UpdateSnapshot {
  phase: UpdatePhase;
  version: VersionState | null;
  error?: string;
}

export function updateNoticeKind(snapshot: UpdateSnapshot, dismissedVersion: string | null): 'required' | 'ready' | 'available' | 'none' {
  if (snapshot.version?.status === 'update_required') return 'required';
  const key = `${snapshot.version?.latest_version || 'new'}:${snapshot.version?.store_url || ''}`;
  if (snapshot.version?.status === 'update_available' && dismissedVersion !== key) return 'available';
  if (snapshot.phase === 'ready') return 'ready';
  return 'none';
}
export interface UpdateAdapter {
  enabled: boolean;
  cachedVersion?(): Promise<unknown | null>;
  installId(): Promise<string>;
  setExtraParam(key: string, value: string): Promise<void>;
  version(): Promise<unknown>;
  available(): Promise<boolean>;
  download(): Promise<boolean>;
  reload(): Promise<void>;
}

/** A single check owns its downloads. Failures retain an already-known mandatory native update. */
export class UpdateController {
  private snapshot: UpdateSnapshot = { phase: 'idle', version: null };
  private listeners = new Set<() => void>();
  private work: Promise<void> | null = null;
  private disposed = false;

  constructor(private adapter: UpdateAdapter) {}
  getSnapshot = (): UpdateSnapshot => this.snapshot;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private publish(snapshot: UpdateSnapshot): void {
    if (this.disposed) return;
    this.snapshot = snapshot;
    this.listeners.forEach((listener) => listener());
  }
  check = (): Promise<void> => {
    if (this.work) return this.work;
    if (this.disposed) return Promise.resolve();
    this.work = this.run().finally(() => { this.work = null; });
    return this.work;
  };
  private async run(): Promise<void> {
    const alreadyDownloaded = this.snapshot.phase === 'ready';
    this.publish({ ...this.snapshot, phase: 'checking', error: undefined });
    try {
      const cached = await this.adapter.cachedVersion?.();
      if (cached && !this.disposed) this.publish({ phase: 'checking', version: normalizeVersion(cached) });
      const version = normalizeVersion(await this.adapter.version());
      if (this.disposed) return;
      this.publish({ phase: 'checking', version });
      if (version.status === 'update_required' || !this.adapter.enabled) {
        this.publish({ phase: this.adapter.enabled ? 'current' : 'unavailable', version });
        return;
      }
      if (alreadyDownloaded) {
        this.publish({ phase: 'ready', version });
        return;
      }
      await setUpdateInstallId(this.adapter.setExtraParam, await this.adapter.installId());
      if (this.disposed) return;
      if (!(await this.adapter.available())) {
        this.publish({ phase: 'current', version });
        return;
      }
      if (this.disposed) return;
      this.publish({ phase: 'downloading', version });
      const downloaded = await this.adapter.download();
      this.publish({ phase: downloaded ? 'ready' : 'current', version });
    } catch {
      this.publish({ ...this.snapshot, phase: 'error', error: 'Could not check or download the update. Check your connection and try again.' });
    }
  }
  restart = async (): Promise<void> => {
    if (this.snapshot.phase !== 'ready' || this.disposed) return;
    try { await this.adapter.reload(); }
    catch { this.publish({ ...this.snapshot, error: 'Could not restart STEER. Close and reopen the app to apply the downloaded update.' }); }
  };
  dispose(): void { this.disposed = true; this.listeners.clear(); }
}

export interface VersionCheckFacts {
  platform: 'android' | 'ios' | 'web';
  appVersion: string;
  channel?: string;
}

export async function checkNativeVersion(api: Requester, facts: VersionCheckFacts): Promise<VersionState> {
  const params = new URLSearchParams({
    platform: facts.platform,
    version: facts.appVersion || '0.0.0',
    channel: facts.channel || 'production',
  });
  const raw = await api.request<unknown>(`/v1/app/version-check?${params.toString()}`);
  return normalizeVersion(raw);
}

export interface NativePolicyCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

function policyKey(server: string, facts: VersionCheckFacts): string {
  let hash = 2166136261;
  for (const char of server) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `steer.native-policy.v1.${(hash >>> 0).toString(16)}.${facts.platform}.${facts.channel || 'production'}`;
}

function compareVersions(a: string, b: string): number | null {
  const pattern = /^\d{1,4}(\.\d{1,4}){0,3}$/;
  if (!pattern.test(a) || !pattern.test(b)) return null;
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    const delta = (left[i] || 0) - (right[i] || 0);
    if (delta) return delta;
  }
  return 0;
}

export function policyForInstalledVersion(raw: unknown, installedVersion: string): VersionState {
  const policy = normalizeVersion(raw);
  const minimum = policy.min_supported_version;
  if (minimum && (compareVersions(installedVersion, minimum) ?? 0) < 0)
    return { ...policy, status: 'update_required' };
  const latest = policy.latest_version;
  if (latest && (compareVersions(installedVersion, latest) ?? 0) < 0)
    return { ...policy, status: 'update_available' };
  return { ...policy, status: 'ok' };
}

export async function cachedNativeVersion(store: NativePolicyCache, server: string, facts: VersionCheckFacts): Promise<VersionState | null> {
  try {
    const raw = await store.get(policyKey(server, facts));
    return raw ? policyForInstalledVersion(JSON.parse(raw), facts.appVersion) : null;
  } catch { return null; }
}

export async function checkNativeVersionCached(api: Requester, facts: VersionCheckFacts, server: string,
                                               store: NativePolicyCache): Promise<VersionState> {
  try {
    const current = await checkNativeVersion(api, facts);
    try { await store.set(policyKey(server, facts), JSON.stringify(current)); } catch { /* online response remains valid */ }
    return current;
  } catch (error) {
    const cached = await cachedNativeVersion(store, server, facts);
    if (cached) return cached;
    throw error;
  }
}

interface ExpoUpdatesModule {
  isEnabled?: boolean;
  updateId?: string | null;
  runtimeVersion?: string | null;
  channel?: string | null;
  setExtraParamAsync?: (key: string, value: string | null) => Promise<void>;
  checkForUpdateAsync?: () => Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean }>;
  fetchUpdateAsync?: () => Promise<{ isNew?: boolean; isRollBackToEmbedded?: boolean }>;
  reloadAsync?: () => Promise<void>;
}

async function loadExpoUpdates(): Promise<ExpoUpdatesModule | null> {
  if (Platform.OS === 'web') return null;
  // Builds made before expo-updates was added have no native module: loading the JS would throw at import time.
  if (!requireOptionalNativeModule('ExpoUpdates')) return null;
  try {
    return (await import('expo-updates')) as unknown as ExpoUpdatesModule;
  } catch {
    return null;
  }
}

export interface RuntimeUpdateInfo {
  enabled: boolean;
  appVersion: string;
  runtimeVersion: string;
  updateId: string;
  channel: string;
}

export async function getRuntimeUpdateInfo(): Promise<RuntimeUpdateInfo> {
  const mod = await loadExpoUpdates();
  const appVersion = Application.nativeApplicationVersion || Constants.expoConfig?.version || '1.0.0';
  const cfgRuntime = typeof Constants.expoConfig?.runtimeVersion === 'string' ? Constants.expoConfig.runtimeVersion : '';
  return {
    enabled: Boolean(mod?.isEnabled),
    appVersion,
    runtimeVersion: mod?.runtimeVersion || cfgRuntime || appVersion,
    updateId: mod?.updateId || '',
    channel: mod?.channel || 'production',
  };
}

export async function createExpoUpdateAdapter(
  api: Requester,
  resolveInstallId: () => Promise<string>,
  facts?: Partial<VersionCheckFacts>,
): Promise<UpdateAdapter> {
  const mod = await loadExpoUpdates();
  const platform: 'android' | 'ios' | 'web' =
    facts?.platform ?? (Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web');
  const appVersion = facts?.appVersion ?? Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';
  const channel = facts?.channel ?? mod?.channel ?? 'production';
  const enabled = Boolean(mod?.isEnabled && mod.checkForUpdateAsync && mod.fetchUpdateAsync && mod.reloadAsync);
  const versionFacts = { platform, appVersion, channel };
  const cache: NativePolicyCache = {
    get: async (key) => (await import('expo-secure-store')).getItemAsync(key),
    set: async (key, value) => (await import('expo-secure-store')).setItemAsync(key, value),
  };
  const server = () => 'baseUrl' in api && typeof api.baseUrl === 'string' ? api.baseUrl : 'default';

  return {
    enabled,
    cachedVersion: () => cachedNativeVersion(cache, server(), versionFacts),
    installId: resolveInstallId,
    setExtraParam: async (key, value) => {
      if (mod?.setExtraParamAsync) {
        await mod.setExtraParamAsync(key, value);
      }
    },
    version: () => checkNativeVersionCached(api, versionFacts, server(), cache),
    available: async () => {
      if (!mod?.checkForUpdateAsync) return false;
      const res = await mod.checkForUpdateAsync();
      return Boolean(res.isAvailable || res.isRollBackToEmbedded);
    },
    download: async () => {
      if (!mod?.fetchUpdateAsync) return false;
      const res = await mod.fetchUpdateAsync();
      return Boolean(res.isNew || res.isRollBackToEmbedded);
    },
    reload: async () => {
      if (mod?.reloadAsync) await mod.reloadAsync();
    },
  };
}

let sharedControllerPromise: Promise<UpdateController> | null = null;
let foregroundSub: { remove(): void } | null = null;

/** Creates the shared app UpdateController wired to MobileRuntime's ApiClient and install ID. */
export function getAppUpdateController(): Promise<UpdateController> {
  if (!sharedControllerPromise) {
    sharedControllerPromise = (async () => {
      const { getMobileRuntime } = await import('../runtime');
      const rt = await getMobileRuntime();
      const adapter = await createExpoUpdateAdapter(rt.api, async () => {
        await rt.activation.restore().catch(() => {});
        if (rt.activation.installId) return rt.activation.installId;
        const SecureStore = await import('expo-secure-store');
        const Crypto = await import('expo-crypto');
        const { getInstallId } = await import('./device');
        return getInstallId(
          {
            get: (k) => SecureStore.getItemAsync(k),
            set: (k, v) => SecureStore.setItemAsync(k, v),
          },
          () => Crypto.randomUUID().replace(/-/g, ''),
        );
      });
      return new UpdateController(adapter);
    })().catch((err) => {
      sharedControllerPromise = null;
      throw err;
    });
  }
  return sharedControllerPromise;
}

/** Starts startup and foreground update + version checks. Safe to call once from the root layout. */
export async function startAppUpdateChecks(): Promise<() => void> {
  const controller = await getAppUpdateController();
  void controller.check();
  if (!foregroundSub) {
    foregroundSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void controller.check();
    });
  }
  return () => {
    foregroundSub?.remove();
    foregroundSub = null;
  };
}

/** React hook exposing live OTA and native version-policy status for update banners and admin diagnostics. */
export function useAppUpdates(autoCheck = true) {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot>({ phase: 'idle', version: null });
  const [controller, setController] = useState<UpdateController | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;
    void getAppUpdateController()
      .then((ctrl) => {
        if (cancelled) return;
        setController(ctrl);
        setSnapshot(ctrl.getSnapshot());
        unsub = ctrl.subscribe(() => {
          if (!cancelled) setSnapshot(ctrl.getSnapshot());
        });
        if (autoCheck) void ctrl.check();
      })
      .catch(() => {
        if (!cancelled) setSnapshot({ phase: 'unavailable', version: null });
      });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [autoCheck]);

  return {
    snapshot,
    check: () => controller?.check() ?? Promise.resolve(),
    restart: () => controller?.restart() ?? Promise.resolve(),
  };
}
