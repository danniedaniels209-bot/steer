import { AuthenticationRequired, SessionChanged, type ApiClient } from '../api/client';
import type { DeviceRegistration } from '../api/types';
import { Mutex } from '../lib/mutex';
import { hash } from '../nearby/crypto';
import { getInstallId, normalizeVersion, type DeviceFacts, type SecureKV } from './device';

/** How far the phone's clock may trail the server's before it counts as winding the clock back. */
export const CLOCK_SKEW_MS = 5 * 60_000;
const LOCAL_JITTER_MS = 1_000;

export type ActivationState = 'needs_internet_to_activate' | 'needs_sign_in' | 'activated' | 'deactivated' | 'check_in_required';
export interface ActivationStorage extends SecureKV { remove(key: string): Promise<void> }
interface RecordData extends DeviceRegistration { scope: string; highest_server_time: number; highest_local_time: number; clock_locked?: boolean }
export class ActivationRequired extends Error {
  constructor(public readonly state: ActivationState, public readonly reason?: string) {
    super(reason === 'update_required' ? 'Update the app to continue' : state === 'check_in_required'
      ? 'Connect to the Internet to check in' : 'Sign in and activate this installation online first');
    this.name = 'ActivationRequired';
  }
}

/** Account/server/install-bound activation. A cached lease permits offline use, never a fresh installation. */
export class DeviceActivation {
  private record: RecordData | null = null;
  private key: string | null = null;
  private loadedScope: string | null = null;
  private install: string | null = null;
  private generation = 0;
  private mutex = new Mutex();
  private listeners = new Set<() => void>();
  private current: ActivationState = 'needs_sign_in';
  private blockedReason: string | undefined;
  private updateRequired = false;
  private blockedScopes = new Set<string>();
  private unsubscribe: () => void;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private api: ApiClient, private storage: ActivationStorage, private randomId: () => string,
    private facts: DeviceFacts, private now = () => Date.now()) {
    let scope = api.scope;
    this.unsubscribe = api.subscribe(() => {
      if (scope === api.scope) return; // token rotation preserves the current installation lease
      scope = api.scope;
      this.invalidate();
    });
    api.setFeatureAccess({ require: () => this.require(), active: () => this.active, subscribe: (fn) => this.subscribe(fn),
      version: (version) => {
        if (version.status !== 'update_required') return; // only a full check-in may unlock
        this.updateRequired = true;
        if (this.record) { this.record.version = normalizeVersion(version); this.persist(this.record); }
        this.check();
      }, signedOut: (id) => { if (this.record?.device_id === id) this.invalidate(); } });
  }

  get state(): ActivationState { this.check(); return this.current; }
  get reason(): string | undefined { return this.blockedReason; }
  get installId(): string | null { return this.install; }
  get active(): boolean { this.check(); return this.current === 'activated'; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private publish(state: ActivationState, reason?: string): void {
    if (this.current === state && this.blockedReason === reason) return;
    this.current = state; this.blockedReason = reason;
    for (const listener of this.listeners) listener();
  }
  invalidate(): void {
    const key = this.key;
    const hadRecord = Boolean(this.record);
    if (this.loadedScope) this.blockedScopes.add(this.loadedScope);
    this.generation++; this.record = null; this.key = null; this.loadedScope = null;
    this.publish(hadRecord ? 'deactivated' : this.api.scope ? 'needs_internet_to_activate' : 'needs_sign_in');
    if (key) void this.mutex.run(() => this.storage.remove(key)).catch(() => {});
  }
  private valid(value: unknown, scope: string, installId: string): value is RecordData {
    if (!value || typeof value !== 'object') return false;
    const row = value as Partial<RecordData>;
    const issued = Date.parse(row.server_time ?? ''), until = Date.parse(row.lease_until ?? '');
    return row.activated === true && row.scope === scope && row.user_id === this.api.currentSession?.user.id
      && row.install_id === installId && typeof row.device_id === 'string' && !!row.device_id
      && typeof row.activated_at === 'string' && Number.isFinite(Date.parse(row.activated_at))
      && Number.isInteger(row.max_offline_days) && row.max_offline_days! >= 1 && row.max_offline_days! <= 90
      && Number.isFinite(issued) && until > issued && until - issued <= row.max_offline_days! * 86400000 + 1000
      && Number.isFinite(row.highest_server_time) && row.highest_server_time! >= issued
      && Number.isFinite(row.highest_local_time) && Boolean(row.version && typeof row.version === 'object');
  }
  async restore(): Promise<void> {
    await this.api.restore();
    const scope = this.api.scope;
    if (!scope) { this.publish(this.current === 'deactivated' ? 'deactivated' : 'needs_sign_in'); return; }
    if (this.loadedScope === scope) { this.check(); return; }
    await this.mutex.run(async () => {
      if (this.loadedScope === scope) return;
      const generation = this.generation;
      const install = await getInstallId(this.storage, this.randomId);
      const key = `steer.activation.v1.${hash(JSON.stringify([scope, install])).slice(0, 48)}`;
      const raw = await this.storage.get(key);
      if (scope !== this.api.scope || generation !== this.generation) throw new SessionChanged();
      this.key = key; this.install = install; this.loadedScope = scope;
      let value: unknown;
      try { value = raw ? JSON.parse(raw) : null; } catch { value = null; }
      this.record = !this.blockedScopes.has(scope) && this.valid(value, scope, install) ? value : null;
      if (raw && !this.record) await this.storage.remove(key);
      this.check();
    });
  }
  private check(): void {
    if (this.updateRequired) { this.publish('deactivated', 'update_required'); return; }
    const row = this.record;
    if (!this.api.scope || !row || row.scope !== this.api.scope) {
      if (this.current !== 'deactivated') this.publish(this.api.scope ? 'needs_internet_to_activate' : 'needs_sign_in');
      return;
    }
    if (row.version.status === 'update_required') { this.publish('deactivated', 'update_required'); return; }
    const now = this.now(), issued = Date.parse(row.server_time), until = Date.parse(row.lease_until);
    // Phone and server clocks are never exactly equal (seconds apart is normal), so allow a small skew;
    // winding the clock back further than that still locks the app until it checks in online.
    if (!Number.isFinite(now) || row.clock_locked || now + CLOCK_SKEW_MS < row.highest_server_time || now + LOCAL_JITTER_MS < row.highest_local_time
      || now >= until || now - issued > row.max_offline_days * 86400000 + 1000) {
      const wasLocked = row.clock_locked;
      row.clock_locked = true;
      this.publish('check_in_required');
      if (!wasLocked) this.persist(row);
      return;
    }
    // Persist a high-water mark so moving the clock back after using the app cannot extend offline access.
    if (now > row.highest_local_time) { row.highest_local_time = now; this.persist(row); }
    this.publish('activated');
  }
  private persist(row: RecordData): void {
    const key = this.key, generation = this.generation;
    if (!key) return;
    const value = JSON.stringify(row);
    void this.mutex.run(async () => {
      if (generation === this.generation && this.record === row) await this.storage.set(key, value);
    }).catch(() => { if (generation === this.generation) this.invalidate(); });
  }
  async isActivated(): Promise<boolean> { await this.restore(); return this.active; }
  async require(): Promise<void> {
    await this.restore();
    if (!this.api.scope) throw new AuthenticationRequired();
    if (!this.active) throw new ActivationRequired(this.current, this.blockedReason);
  }
  async checkIn(): Promise<void> {
    await this.restore();
    const scope = this.api.scope, generation = this.generation, installId = this.install, key = this.key;
    if (!scope || !installId || !key) throw new AuthenticationRequired();
    const response = await this.api.request<DeviceRegistration>('/v1/devices/register', {
      method: 'POST', body: { ...this.facts, install_id: installId }, expectedScope: scope,
    });
    if (scope !== this.api.scope || generation !== this.generation) throw new SessionChanged();
    const row: RecordData = { ...response, version: normalizeVersion(response.version), scope,
      highest_server_time: Math.max(this.record?.highest_server_time ?? 0, Date.parse(response.server_time)),
      highest_local_time: this.now() };
    if (!this.valid(row, scope, installId)) throw new Error('Invalid installation activation response');
    await this.mutex.run(async () => {
      if (scope !== this.api.scope || generation !== this.generation) throw new SessionChanged();
      await this.storage.set(key, JSON.stringify(row));
      if (scope !== this.api.scope || generation !== this.generation) {
        await this.storage.remove(key); throw new SessionChanged();
      }
      this.record = row;
      this.blockedScopes.delete(scope);
      this.updateRequired = row.version.status === 'update_required';
    });
    this.check();
  }
  startMonitoring(): void {
    if (!this.timer) this.timer = setInterval(() => this.check(), 1000);
  }
  stopMonitoring(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
  dispose(): void { this.unsubscribe(); this.stopMonitoring(); }
}
