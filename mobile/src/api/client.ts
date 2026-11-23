import type { SessionVault } from '../auth/vault';
import { Mutex } from '../lib/mutex';
import { ApiError, responseError } from './errors';
import type {
  AgentCommandInput, AgentCommandResult, AgentCommands, AgentResult, AgentSkill, AgentSkillInput, AgentSkillPatch,
  AgentSkillSummary, AIPreferences, Approval, AuthResponse, Briefing, ChatMessage, Device, DeviceRegistration, DeviceSignOut,
  DocumentSpecInput, FileExportInput, GeneratedFile, GeneratedImage, ImageGenerateInput, ImageOptions, JsonObject,
  KeyGuideResponse, KeyGuidesResponse, PeopleCall,
  Platform, RegisterDeviceInput, RegisterInput, SearchKeyGuide, SearchKeyStatus, SearchKeyTest, Session,
  SpreadsheetInput, SyncPull, SyncPush, SyncWrite, Task, TokenPair, VersionState, VoiceChatInput, VoiceChatResult,
} from './types';

/* Sent with every request so the server can refuse versions the owner no longer supports (the server-side update lock). */
const APP_IDENTITY: Record<string, string> = {};
/** One live step from /v1/agent/run/stream. */
export type AgentStreamEvent = { type: string; run_id?: string; call?: { i: number; tool: string; title?: string; friendly?: string | null; live?: string | null; status: string }; [key: string]: unknown };

export function setAppIdentity(platform: string, version: string | null | undefined): void {
  APP_IDENTITY['X-Steer-Platform'] = platform;
  if (version) APP_IDENTITY['X-Steer-App-Version'] = version;
}
export { ApiError } from './errors';

/* The engine sends UTC times without a zone marker ("2026-11-20T18:26:10.8"). Read as-is, phones would treat them
   as local time and every clock, "x min ago" and due date would be off by the phone's UTC offset. Mark them UTC. */
const NAIVE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
export function utcTimes<T>(value: T, depth = 0): T {
  if (depth > 12 || value == null) return value;
  if (typeof value === 'string') return (NAIVE_TIME.test(value) ? `${value}Z` : value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => utcTimes(v, depth + 1)) as unknown as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = utcTimes(v, depth + 1);
    return out as T;
  }
  return value;
}

export class AuthenticationRequired extends Error {
  constructor() { super('Sign in to continue'); this.name = 'AuthenticationRequired'; }
}
export class SessionChanged extends Error {
  constructor() { super('The account or server changed'); this.name = 'SessionChanged'; }
}
export class NetworkUnavailable extends Error {
  constructor() { super('Could not reach the server. Try again when connected.'); this.name = 'NetworkUnavailable'; }
}
export class VoiceUnavailable extends Error {
  constructor() { super('Recording transcription is unavailable. Use speech typing or enter text.'); this.name = 'VoiceUnavailable'; }
}

export function normalizeServerUrl(value: string, allowHttp = false): string {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error('Enter a complete server URL'); }
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) {
    throw new Error('Use HTTPS for the server URL; HTTP is allowed only in development');
  }
  if (url.username || url.password || url.search || url.hash) throw new Error('Server URL cannot contain credentials, a query, or a fragment');
  return url.toString().replace(/\/+$/, '');
}

export function sessionScope(session: Session): string {
  return JSON.stringify([session.serverUrl, session.user.id]);
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type RequestOptions = { method?: string; body?: unknown; multipart?: FormData; expectedScope?: string; timeoutMs?: number; signal?: AbortSignal; responseType?: 'mp3' | 'text' };

/** The server sleeps when idle (free tier), so the first call after a quiet spell may wait for a cold start. */
export interface WakeOptions {
  /** Quiet time before the next call is treated as a cold start. */
  idleBeforeWakeMs?: number;
  /** How long to wait for the server to answer its health probe (retried once). */
  wakeTimeoutMs?: number;
  /** Floor for the real request that follows a wake, so it doesn't time out while the server is still warming. */
  coldTimeoutMs?: number;
}

const WAKE_PROBE = '/v1/health';
const IDLE_BEFORE_WAKE_MS = 60_000;
const WAKE_TIMEOUT_MS = 75_000;
const COLD_REQUEST_TIMEOUT_MS = 45_000;

/** Fetch resolves at headers; give the binary body its own cancellation/deadline. */
function readAudioBytes(response: Response, signal?: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const abort = () => { cleanup(); reject(new Error('Voice request cancelled')); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('Speech audio download timed out')); }, 30_000);
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    Promise.resolve().then(() => response.arrayBuffer())
      .then((bytes) => { cleanup(); resolve(bytes); }, (error: unknown) => { cleanup(); reject(error); });
  });
}

export class ApiClient {
  private serverUrl: string;
  private session: Session | null = null;
  private epoch = 0;
  private restored: Promise<void> | null = null;
  private refreshing: { epoch: number; promise: Promise<void> } | null = null;
  private storage = new Mutex();
  private listeners = new Set<(session: Session | null) => void>();
  private featureAccess: { require(): Promise<void>; active(): boolean; subscribe(listener: () => void): () => void;
    version?(state: VersionState): void; signedOut?(id: string): void } | null = null;
  /** When the server last answered anything. 0 means "not yet this run". */
  private lastActivityAt = 0;
  private wakePromise: Promise<void> | null = null;
  private sleepers = new Set<(waking: boolean) => void>();
  private _waking = false;
  private readonly idleBeforeWakeMs: number;
  private readonly wakeTimeoutMs: number;
  private readonly coldTimeoutMs: number;

  constructor(
    serverUrl: string,
    private readonly vault: SessionVault,
    private readonly fetcher: Fetcher = globalThis.fetch,
    private readonly allowHttp = false,
    wake: WakeOptions = {},
  ) {
    this.serverUrl = normalizeServerUrl(serverUrl, allowHttp);
    this.idleBeforeWakeMs = wake.idleBeforeWakeMs ?? IDLE_BEFORE_WAKE_MS;
    this.wakeTimeoutMs = wake.wakeTimeoutMs ?? WAKE_TIMEOUT_MS;
    this.coldTimeoutMs = wake.coldTimeoutMs ?? COLD_REQUEST_TIMEOUT_MS;
  }

  get baseUrl(): string { return this.serverUrl; }
  get currentSession(): Session | null { return this.session; }
  get scope(): string | null { return this.session ? sessionScope(this.session) : null; }
  setFeatureAccess(access: NonNullable<ApiClient['featureAccess']>): void { this.featureAccess = access; }
  get featuresActive(): boolean { return this.featureAccess?.active() ?? false; }
  async requireActivated(): Promise<void> {
    if (!this.featureAccess) throw new Error('Activate this installation online first');
    await this.featureAccess.require();
  }
  subscribeFeatureAccess(listener: () => void): () => void { return this.featureAccess?.subscribe(listener) ?? (() => {}); }
  /** True while waiting for a sleeping server to wake; show "Waking the server..." and keep the action pending. */
  get waking(): boolean { return this._waking; }

  subscribe(listener: (session: Session | null) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  subscribeWaking(listener: (waking: boolean) => void): () => void {
    this.sleepers.add(listener);
    return () => { this.sleepers.delete(listener); };
  }

  private setWaking(value: boolean): void {
    if (this._waking === value) return;
    this._waking = value;
    for (const listener of this.sleepers) listener(value);
  }

  private isCold(): boolean {
    return this.lastActivityAt === 0 || Date.now() - this.lastActivityAt >= this.idleBeforeWakeMs;
  }

  /** One shared probe per idle period: concurrent callers wait on the same wake, and a retry is the retry. */
  private async ensureAwake(): Promise<void> {
    if (!this.isCold()) return;
    if (!this.wakePromise) {
      this.wakePromise = this.probe().finally(() => { this.wakePromise = null; });
    }
    await this.wakePromise;
  }

  private async probe(): Promise<void> {
    this.setWaking(true);
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await this.send(WAKE_PROBE, { timeoutMs: this.wakeTimeoutMs });
          // Any normal answer (even 4xx) means the server is up; only a starting/5xx answer is worth retrying.
          if (response.status < 500) return;
        } catch {
          // Both attempts failing is not an error here: the real request reports it with the proper message.
        }
      }
    } finally { this.setWaking(false); }
  }

  /** Cold starts get a longer budget for the real call too, since the process may still be booting. */
  private timed(options: RequestOptions, cold: boolean): RequestOptions {
    if (!cold) return options;
    return { ...options, timeoutMs: Math.max(options.timeoutMs ?? 30_000, this.coldTimeoutMs) };
  }

  private emit(): void { for (const listener of this.listeners) listener(this.session); }
  private assertEpoch(epoch: number): void { if (epoch !== this.epoch) throw new SessionChanged(); }

  restore(): Promise<void> {
    if (!this.restored) {
      const epoch = this.epoch;
      this.restored = this.storage.run(async () => {
        const saved = await this.vault.read();
        if (epoch !== this.epoch) return;
        if (saved && saved.serverUrl !== this.serverUrl) await this.vault.write(null);
        else this.session = saved;
        this.emit();
      }).catch((error) => { this.restored = null; throw error; });
    }
    return this.restored;
  }

  private async save(session: Session, epoch: number): Promise<void> {
    await this.storage.run(async () => {
      this.assertEpoch(epoch);
      await this.vault.write(session);
      if (epoch !== this.epoch) {
        // A sign-out during a slow native write must not resurrect credentials after restart.
        await this.vault.write(null);
        throw new SessionChanged();
      }
      this.session = session;
      this.emit();
    });
  }

  private async clearSession(): Promise<void> {
    this.epoch += 1;
    this.session = null;
    this.emit();
    this.restored = Promise.resolve();
    await this.storage.run(() => this.vault.write(null));
  }

  async setServerUrl(value: string): Promise<void> {
    const normalized = normalizeServerUrl(value, this.allowHttp);
    if (normalized === this.serverUrl) return;
    await this.clearSession();
    this.serverUrl = normalized;
  }

  /** Browsers refuse fetch() when it is called as a method of another object ("Illegal invocation"); phones don't mind.
      Calling it detached works everywhere. */
  private fetchFn(...args: Parameters<Fetcher>): ReturnType<Fetcher> { const f = this.fetcher; return f(...args); }

  private async send(path: string, options: RequestOptions, token?: string): Promise<Response> {
    if (!path.startsWith('/v1/') || path.includes('://')) throw new Error('Only STEER API paths are allowed');
    const controller = new AbortController();
    const abort = () => controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) controller.abort();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);
    try {
      const response = await this.fetchFn(this.serverUrl + path, {
        method: options.method ?? 'GET', signal: controller.signal,
        headers: { Accept: options.responseType === 'mp3' ? 'audio/mpeg' : 'application/json', ...(options.body === undefined || options.multipart ? {} : { 'Content-Type': 'application/json' }),
          ...APP_IDENTITY, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(options.multipart ? { body: options.multipart } : options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      });
      this.lastActivityAt = Date.now();
      return response;
    } catch {
      if (options.signal?.aborted) throw new Error('Voice request cancelled');
      throw new NetworkUnavailable();
    }
    finally { clearTimeout(timer); options.signal?.removeEventListener('abort', abort); }
  }

  private async authenticate(path: '/v1/auth/login' | '/v1/auth/register', body: unknown): Promise<Session> {
    await this.clearSession();
    const epoch = this.epoch;
    const cold = this.isCold();
    await this.ensureAwake();
    const response = await this.send(path, this.timed({ method: 'POST', body }, cold));
    this.assertEpoch(epoch);
    if (!response.ok) throw await this.rejected(response, epoch);
    const data = utcTimes(await response.json()) as AuthResponse;
    if (!data.user?.id || !data.access_token || !data.refresh_token) throw new Error('Invalid sign-in response');
    const session: Session = { ...data, serverUrl: this.serverUrl };
    await this.save(session, epoch);
    return session;
  }

  login(email: string, password: string): Promise<Session> { return this.authenticate('/v1/auth/login', { email, password }); }
  register(body: RegisterInput): Promise<Session> { return this.authenticate('/v1/auth/register', body); }

  async logout(): Promise<void> {
    await this.restore();
    const previous = this.session;
    const previousUrl = this.serverUrl;
    await this.clearSession();
    if (!previous) return;
    // Local sign-out always completes. Remote revocation is best effort while online.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      await this.fetchFn(previousUrl + '/v1/auth/logout', {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', ...APP_IDENTITY },
        body: JSON.stringify({ refresh_token: previous.refresh_token }),
      });
    } catch { /* Offline sign-out clears local credentials; remote token expires normally. */ }
    finally { clearTimeout(timer); }
  }

  private refresh(oldToken: string, epoch: number): Promise<void> {
    this.assertEpoch(epoch);
    if (this.session?.access_token !== oldToken) return Promise.resolve();
    if (!this.refreshing || this.refreshing.epoch !== epoch) {
      const promise = (async () => {
        const previous = this.session;
        if (!previous) throw new AuthenticationRequired();
        const response = await this.send('/v1/auth/refresh', { method: 'POST', body: { refresh_token: previous.refresh_token } });
        this.assertEpoch(epoch);
        if (response.status === 401 || response.status === 403) {
          await this.clearSession();
          throw new AuthenticationRequired();
        }
        if (!response.ok) throw await this.rejected(response, epoch);
        const tokens = await response.json() as TokenPair;
        if (!tokens.access_token || !tokens.refresh_token) throw new Error('Invalid refresh response');
        await this.save({ ...previous, ...tokens }, epoch);
      })().finally(() => { if (this.refreshing?.promise === promise) this.refreshing = null; });
      this.refreshing = { epoch, promise };
    }
    return this.refreshing.promise;
  }

  /** Unauthenticated GET for public endpoints (version check, guide). Never sends the bearer token. */
  private async rejected(response: Response, epoch?: number): Promise<ApiError> {
    const error = await responseError(response);
    if (epoch !== undefined) this.assertEpoch(epoch);
    if (epoch !== undefined && ['suspended', 'device_signed_out'].includes(error.code)) await this.clearSession();
    return error;
  }

  private async publicRequest<T>(path: string): Promise<T> {
    await this.ensureAwake();
    const response = await this.send(path, {});
    if (!response.ok) throw await this.rejected(response);
    return (response.status === 204 ? undefined : utcTimes(await response.json())) as T;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    // A FormData passed as `body` is a file upload: send it as multipart, never as JSON text.
    if (typeof FormData !== 'undefined' && options.body instanceof FormData) options = { ...options, multipart: options.body, body: undefined };
    const epoch = this.epoch;
    await this.restore();
    this.assertEpoch(epoch);
    if (options.expectedScope && options.expectedScope !== this.scope) throw new SessionChanged();
    if (!this.session) throw new AuthenticationRequired();
    if (this.featureAccess && !['/v1/devices/register', '/v1/auth/me'].includes(path)) {
      await this.requireActivated();
      this.assertEpoch(epoch);
    }
    const cold = this.isCold();
    await this.ensureAwake();
    this.assertEpoch(epoch);
    if (!this.session) throw new AuthenticationRequired();
    if (this.featureAccess && !['/v1/devices/register', '/v1/auth/me'].includes(path)) await this.requireActivated();
    const token = this.session.access_token;
    if (options.signal?.aborted) throw new Error('Voice request cancelled');
    let response = await this.send(path, this.timed(options, cold), token);
    this.assertEpoch(epoch);
    if (response.status === 401) {
      await this.refresh(token, epoch);
      this.assertEpoch(epoch);
      if (!this.session) throw new AuthenticationRequired();
      if (this.featureAccess && !['/v1/devices/register', '/v1/auth/me'].includes(path)) await this.requireActivated();
      response = await this.send(path, this.timed(options, cold), this.session.access_token);
      this.assertEpoch(epoch);
      if (response.status === 401) {
        await this.clearSession();
        throw new AuthenticationRequired();
      }
    }
    if (path === '/v1/agent/voice' && response.status === 503) {
      const error = await response.json().catch(() => null) as { detail?: { code?: string } } | null;
      this.assertEpoch(epoch);
      if (error?.detail?.code === 'voice_unavailable') throw new VoiceUnavailable();
    }
    if (!response.ok) throw await this.rejected(response, epoch);
    if (this.featureAccess && !['/v1/devices/register', '/v1/auth/me'].includes(path)) await this.requireActivated();
    let data: T;
    if (options.responseType === 'mp3') {
      const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      if (!['audio/mpeg', 'audio/mp3'].includes(mediaType ?? '')) throw new Error('Speech response must be MP3');
      if (Number(response.headers.get('content-length')) > 8 * 1024 * 1024) throw new Error('Speech audio is too large');
      const bytes = new Uint8Array(await readAudioBytes(response, options.signal));
      if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error('Invalid speech audio size');
      data = bytes as T;
    } else if (options.responseType === 'text') {
      data = (response.status === 204 ? '' : await response.text()) as T;
    } else data = response.status === 204 ? undefined as T : utcTimes(await response.json()) as T;
    this.assertEpoch(epoch);
    if (options.signal?.aborted) throw new Error('Voice request cancelled');
    return data;
  }

  keyGuides(): Promise<KeyGuidesResponse> {
    return this.request('/v1/ai/key-guides');
  }
  keyGuide(provider: string): Promise<KeyGuideResponse> {
    return this.request(`/v1/ai/key-guides?provider=${encodeURIComponent(provider)}`);
  }
  aiPreferences(signal?: AbortSignal, expectedScope?: string): Promise<AIPreferences> {
    return this.request('/v1/ai/preferences', { signal, expectedScope });
  }
  updateAIPreferences(preferences: Partial<AIPreferences>): Promise<AIPreferences> {
    return this.request('/v1/ai/preferences', { method: 'PUT', body: preferences });
  }
  voiceSpeak(text: string, signal?: AbortSignal, expectedScope?: string): Promise<Uint8Array> {
    return this.request('/v1/voice/speak', { method: 'POST', body: { text, output_format: 'mp3' },
      signal, expectedScope, responseType: 'mp3' });
  }

  me(): Promise<Session['user']> { return this.request('/v1/auth/me'); }
  tasks(): Promise<Task[]> { return this.request('/v1/tasks?status=all'); }
  latestBriefing(): Promise<Briefing> { return this.request('/v1/briefing/latest'); }
  approvals(status: Approval['status'] = 'pending'): Promise<Approval[]> {
    return this.request(`/v1/approvals?status=${encodeURIComponent(status)}`);
  }
  async recentApprovals(): Promise<Approval[]> {
    const rows = await Promise.all((['executed', 'rejected', 'failed', 'executing', 'unknown'] as const)
      .map((status) => this.approvals(status)));
    const unique = new Map<string, Approval>();
    const rank = (row: Approval) => row.status === 'executing' ? 0 : row.status === 'unknown' ? 1 : 2;
    for (const row of rows.flat()) {
      const previous = unique.get(row.id);
      if (!previous || rank(row) > rank(previous)) unique.set(row.id, row);
    }
    return [...unique.values()].sort((a, b) => (b.decided_at ?? b.created_at).localeCompare(a.decided_at ?? a.created_at));
  }
  approve(id: string, note?: string, argumentsOverride?: JsonObject): Promise<{ id: string; status: string; result: JsonObject | null }> {
    return this.request(`/v1/approvals/${encodeURIComponent(id)}/approve`, { method: 'POST', body: { note, arguments: argumentsOverride } });
  }
  reject(id: string, note?: string): Promise<{ id: string; status: string }> {
    return this.request(`/v1/approvals/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { note } });
  }
  /** Same as run(), but reports each step live ("Creating your PDF") through onEvent while STEER works.
      streamFetch must support streamed bodies (expo/fetch on phones; the browser's fetch on web). Any problem with
      the stream before STEER starts falls back to an ordinary run, so the chat never breaks. */
  async runStream(goal: string, history: ChatMessage[], onEvent: (event: AgentStreamEvent) => void, streamFetch?: Fetcher,
                  model?: string): Promise<AgentResult> {
    let started = false;
    try {
      await this.request('/v1/auth/me');  // same sign-in refresh, wake-up and activation checks as every request
      const token = this.session?.access_token;
      if (!token) throw new AuthenticationRequired();
      const f = streamFetch ?? this.fetcher;
      const response = await f(this.serverUrl + '/v1/agent/run/stream', {
        method: 'POST',
        headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json', ...APP_IDENTITY, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ goal, history, mode: 'interactive', model }),
      });
      if (!response.ok) throw await responseError(response);
      let result: AgentResult | null = null;
      let failure: string | null = null;
      const handle = (block: string) => {
        const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
        if (!data) return;
        let ev: AgentStreamEvent;
        try { ev = JSON.parse(data) as AgentStreamEvent; } catch { return; }
        started = true;
        if (ev.type === 'result') result = ev.result as AgentResult;
        else if (ev.type === 'error') failure = String(ev.error ?? 'STEER stopped');
        else onEvent(ev);
      };
      const reader = (response.body as ReadableStream<Uint8Array> | null)?.getReader?.();
      if (reader) {
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let cut = buffer.indexOf('\n\n');
          while (cut >= 0) { handle(buffer.slice(0, cut)); buffer = buffer.slice(cut + 2); cut = buffer.indexOf('\n\n'); }
        }
        if (buffer.trim()) handle(buffer);
      } else {
        (await response.text()).replace(/\r\n/g, '\n').split('\n\n').forEach(handle);  // no live updates, same result
      }
      if (failure) throw new Error(failure);
      if (result) return result;
      throw new Error('The answer stopped before it finished');
    } catch (error) {
      if (started || error instanceof AuthenticationRequired) throw error;  // the run happened: never send it twice
      return this.run(goal, history, model);
    }
  }

  run(goal: string, history: ChatMessage[] = [], model?: string): Promise<AgentResult> {
    return this.request('/v1/agent/run', { method: 'POST', body: { goal, history, mode: 'interactive', model }, timeoutMs: 120_000 });
  }
  answerRun(runId: string, answer: string | string[]): Promise<AgentResult> {
    return this.request(`/v1/agent/runs/${encodeURIComponent(runId)}/answer`,
      { method: 'POST', body: { answer }, timeoutMs: 120_000 });
  }
  agentCommands(): Promise<AgentCommands> {
    return this.request('/v1/agent/commands');
  }
  agentCommand(input: AgentCommandInput): Promise<AgentCommandResult> {
    return this.request('/v1/agent/command', { method: 'POST', body: input, timeoutMs: 120_000 });
  }
  skills(): Promise<AgentSkillSummary[]> {
    return this.request('/v1/skills');
  }
  createSkill(input: AgentSkillInput): Promise<AgentSkill> {
    return this.request('/v1/skills', { method: 'POST', body: input });
  }
  skill(skillId: string): Promise<AgentSkill> {
    return this.request(`/v1/skills/${encodeURIComponent(skillId)}`);
  }
  updateSkill(skillId: string, input: AgentSkillPatch): Promise<AgentSkill> {
    return this.request(`/v1/skills/${encodeURIComponent(skillId)}`, { method: 'PATCH', body: input });
  }
  deleteSkill(skillId: string): Promise<void> {
    return this.request(`/v1/skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
  }
  startPeopleCall(conversationId: string, media: 'audio' | 'video', participantIds: string[]): Promise<PeopleCall> {
    return this.request(`/v1/people/conversations/${encodeURIComponent(conversationId)}/calls`,
      { method: 'POST', body: { media, participant_ids: participantIds } });
  }
  voiceChat(input: VoiceChatInput, signal?: AbortSignal, expectedScope?: string): Promise<VoiceChatResult> {
    if (Boolean(input.text?.trim()) === Boolean(input.audioUri)) throw new Error('Provide text or one local audio recording');
    const form = new FormData();
    if (input.audioUri) {
      if (!input.audioUri.startsWith('file://') && !input.audioUri.startsWith('content://')) throw new Error('Use a local audio recording');
      const mime = input.audioMimeType ?? 'audio/mp4';
      // React Native's FormData accepts a local URI descriptor; its DOM typing accepts only Blob.
      form.append('file', { uri: input.audioUri, name: mime === 'audio/webm' ? 'voice.webm' : 'voice.m4a', type: mime } as unknown as Blob);
    } else form.append('text', input.text!.trim().slice(0, 4000));
    form.append('history', JSON.stringify((input.history ?? []).slice(-20)));
    form.append('speak', String(input.speak ?? false));
    if (input.language) form.append('language', input.language);
    return this.request('/v1/agent/voice', { method: 'POST', multipart: form, timeoutMs: 120_000, signal, expectedScope });
  }
  pull(since: number, expectedScope: string): Promise<SyncPull> {
    return this.request(`/v1/sync/pull?since=${since}&limit=500`, { expectedScope });
  }
  push(clientId: string, changes: SyncWrite[], expectedScope: string): Promise<SyncPush> {
    return this.request('/v1/sync/push', { method: 'POST', body: { client_id: clientId, changes }, expectedScope });
  }

  // ---- Files (PDF / Word / Excel the server makes) -------------------------------------------------------

  createDocument(input: DocumentSpecInput): Promise<GeneratedFile> {
    return this.request('/v1/files/document', { method: 'POST', body: input, timeoutMs: 60_000 });
  }
  createSpreadsheet(input: SpreadsheetInput): Promise<GeneratedFile> {
    return this.request('/v1/files/spreadsheet', { method: 'POST', body: input, timeoutMs: 60_000 });
  }
  exportFile(input: FileExportInput): Promise<GeneratedFile> {
    // Illustrations can take up to six image generations, so allow well over the default 30s.
    return this.request('/v1/files/export', { method: 'POST', body: input, timeoutMs: 180_000 });
  }
  files(limit = 50): Promise<GeneratedFile[]> {
    return this.request(`/v1/files?limit=${encodeURIComponent(String(limit))}`);
  }
  file(id: string): Promise<GeneratedFile> {
    return this.request(`/v1/files/${encodeURIComponent(id)}`);
  }
  /** Absolute URL for a generated file. Downloading is plain HTTP with the bearer token, not JSON. */
  fileDownloadUrl(id: string): string {
    return `${this.serverUrl}/v1/files/${encodeURIComponent(id)}/download`;
  }
  deleteFile(id: string): Promise<void> {
    return this.request(`/v1/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  // ---- Images (FLUX) --------------------------------------------------------------------------------------

  imageOptions(): Promise<ImageOptions> {
    return this.request('/v1/images/options');
  }
  images(limit = 50): Promise<GeneratedImage[]> {
    return this.request(`/v1/images?limit=${encodeURIComponent(String(limit))}`);
  }
  generateImage(input: ImageGenerateInput): Promise<GeneratedImage> {
    // Slow on purpose: one NVIDIA render plus failover across the user's keys.
    return this.request('/v1/images/generate', { method: 'POST', body: input, timeoutMs: 180_000 });
  }

  // ---- This account's devices ---------------------------------------------------------------------------

  registerDevice(input: RegisterDeviceInput): Promise<DeviceRegistration> {
    return this.request('/v1/devices/register', { method: 'POST', body: input });
  }
  devices(): Promise<Device[]> {
    return this.request('/v1/devices');
  }
  async signOutDevice(id: string): Promise<DeviceSignOut> {
    const result = await this.request<DeviceSignOut>(`/v1/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
    this.featureAccess?.signedOut?.(id);
    return result;
  }
  /** Public: works before sign-in, so a forced update can be shown on the launch screen. */
  async versionCheck(platform: Platform, version: string, channel = 'production'): Promise<VersionState> {
    const server = this.baseUrl;
    const result = await this.publicRequest<VersionState>(`/v1/app/version-check?platform=${encodeURIComponent(platform)}` +
      `&version=${encodeURIComponent(version)}&channel=${encodeURIComponent(channel)}`);
    if (server === this.baseUrl) this.featureAccess?.version?.(result);
    return result;
  }

  // ---- Me › Web search: the user's own Tavily key --------------------------------------------------------

  searchKeyStatus(): Promise<SearchKeyStatus> {
    return this.request('/v1/search/keys');
  }
  searchKeyGuide(): Promise<SearchKeyGuide> {
    return this.request('/v1/search/keys/guide');
  }
  saveSearchKey(apiKey: string, label = '', test = true): Promise<{ key: SearchKeyStatus['tavily']; test: SearchKeyTest | null }> {
    return this.request('/v1/search/keys/tavily', { method: 'PUT', body: { api_key: apiKey, label, test }, timeoutMs: 60_000 });
  }
  testSearchKey(): Promise<SearchKeyTest> {
    return this.request('/v1/search/keys/tavily/test', { method: 'POST', timeoutMs: 60_000 });
  }
  deleteSearchKey(): Promise<void> {
    return this.request('/v1/search/keys/tavily', { method: 'DELETE' });
  }
}
