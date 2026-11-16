/**
 * Device layer (no UI): a stable install ID, registering this phone with the server on every start, and the
 * app-version state the UI will read later ("ok", "update_available" or "update_required").
 *
 * The admin sees each install as a device with an ID, can sign it out, and can require a newer native version.
 * Over-the-air updates themselves are handled by expo-updates pointed at /v1/updates/manifest (signed releases);
 * call setUpdateInstallId() so staged rollouts can place this phone in a stable bucket.
 */

export type VersionStatus = 'ok' | 'update_available' | 'update_required';

export interface VersionState {
  status: VersionStatus;
  message?: string;
  store_url?: string;
  latest_version?: string;
  min_supported_version?: string;
}

export interface DeviceFacts {
  platform: 'android' | 'ios' | 'web';
  os_version?: string;
  model?: string;
  app_version?: string;
  runtime_version?: string;
  update_id?: string;
  channel?: string;
}

/** Minimal key-value secure storage (expo-secure-store in the app, an in-memory map in tests). */
export interface SecureKV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export interface Requester {
  request<T>(path: string, options?: { method?: string; body?: unknown }): Promise<T>;
}

export const INSTALL_KEY = 'steer.install.v1';
const INSTALL_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** Random ID for this install, created once and kept in secure storage. Not linked to the phone's hardware. */
export async function getInstallId(store: SecureKV, randomId: () => string): Promise<string> {
  const existing = await store.get(INSTALL_KEY);
  if (existing && INSTALL_RE.test(existing)) return existing;
  const fresh = randomId().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!INSTALL_RE.test(fresh)) throw new Error('could not create an install id');
  await store.set(INSTALL_KEY, fresh);
  return fresh;
}

export function normalizeVersion(raw: unknown): VersionState {
  const v = (raw ?? {}) as Partial<VersionState>;
  const status: VersionStatus = v.status === 'update_required' || v.status === 'update_available' ? v.status : 'ok';
  const out: VersionState = { status };
  for (const k of ['message', 'store_url', 'latest_version', 'min_supported_version'] as const) {
    if (typeof v[k] === 'string' && v[k]) out[k] = v[k];
  }
  if (out.store_url && !out.store_url.startsWith('https://')) delete out.store_url; // never open non-https links
  return out;
}

export interface Registration {
  deviceId: string;
  installId: string;
  version: VersionState;
}

/**
 * Call after sign-in and on every app start (it doubles as a heartbeat). Safe to call offline: it throws the client's
 * NetworkUnavailable and the app simply tries again next start.
 */
export async function registerDevice(api: Requester, store: SecureKV, facts: DeviceFacts, randomId: () => string): Promise<Registration> {
  const installId = await getInstallId(store, randomId);
  const body: Record<string, string> = { install_id: installId, platform: facts.platform };
  for (const [k, v] of Object.entries(facts)) {
    if (k !== 'platform' && typeof v === 'string' && v) body[k] = v.slice(0, 80);
  }
  const res = await api.request<{ device_id: string; version: unknown }>('/v1/devices/register', { method: 'POST', body });
  return { deviceId: String(res.device_id), installId, version: normalizeVersion(res.version) };
}

/** Tell expo-updates which install this is, so staged rollouts are stable per phone. */
export async function setUpdateInstallId(setExtraParam: (key: string, value: string) => Promise<void>, installId: string): Promise<void> {
  await setExtraParam('install_id', installId);
}
