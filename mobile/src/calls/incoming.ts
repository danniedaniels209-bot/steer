/* Foreground incoming-call signalling. Media remains owned by the call screen. */
import { AppState } from 'react-native';
import type { ApiClient } from '@/api/client';
import { callSocketUrl, type SocketLike } from './internet';

type AppStateSource = { currentState: string | null | undefined; addEventListener(event: 'change', listener: (state: string) => void): { remove(): void } };
type SessionSource = Pick<ApiClient, 'baseUrl' | 'currentSession' | 'scope' | 'subscribe' | 'me'>;
type IncomingCall = { id?: unknown; user_id?: unknown; status?: unknown; participants?: { user_id?: unknown; state?: unknown }[] };

export class IncomingCallListener {
  private socket: SocketLike | null = null;
  private subscription: (() => void) | null = null;
  private appSubscription: { remove(): void } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private authTimer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private attempts = 0;
  private scope: string | null = null;
  private foreground = false;
  private stopped = true;
  private opened = new Set<string>();

  constructor(private api: SessionSource, private onIncoming: (id: string) => void,
    private socketFactory: (url: string) => SocketLike = (url) => new WebSocket(url) as unknown as SocketLike,
    private appState: AppStateSource = AppState) {}

  start(): () => void {
    if (!this.stopped) return () => this.stop();
    this.stopped = false;
    this.scope = this.api.scope;
    this.foreground = this.appState.currentState === 'active';
    this.subscription = this.api.subscribe(() => this.sync());
    this.appSubscription = this.appState.addEventListener('change', (state) => {
      this.foreground = state === 'active';
      this.sync();
    });
    this.sync();
    return () => this.stop();
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.subscription?.(); this.subscription = null;
    this.appSubscription?.remove(); this.appSubscription = null;
    this.disconnect();
  }

  private disconnect(): void {
    this.generation++;
    if (this.timer) clearTimeout(this.timer);
    if (this.authTimer) clearTimeout(this.authTimer);
    this.timer = null; this.authTimer = null;
    const socket = this.socket;
    this.socket = null;
    if (socket) { try { socket.close(1000); } catch { /* already closed */ } }
  }

  private sync(): void {
    const scope = this.api.scope;
    if (scope !== this.scope) {
      this.scope = scope;
      this.opened.clear();
      this.attempts = 0;
      this.disconnect();
    }
    if (this.stopped || !this.foreground || !scope || !this.api.currentSession) {
      this.disconnect();
      return;
    }
    if (!this.socket && !this.timer) void this.connect();
  }

  private async connect(): Promise<void> {
    const generation = ++this.generation;
    const scope = this.api.scope;
    if (!scope || this.stopped || !this.foreground) return;
    try {
      if (this.attempts > 0) await this.api.me(); // refreshes an expired access token through ApiClient
      if (generation !== this.generation || scope !== this.api.scope || !this.foreground || this.stopped) return;
      const token = this.api.currentSession?.access_token;
      if (!token) return;
      const socket = this.socketFactory(callSocketUrl(this.api.baseUrl));
      this.socket = socket;
      let authed = false;
      socket.onopen = () => {
        if (generation !== this.generation) return;
        try { socket.send(JSON.stringify({ type: 'auth', token })); }
        catch { socket.close(); }
        this.authTimer = setTimeout(() => { if (!authed) socket.close(); }, 10_000);
      };
      socket.onmessage = ({ data }) => {
        if (generation !== this.generation || typeof data !== 'string' || data.length > 200_000) return;
        let frame: { type?: unknown; call?: IncomingCall };
        try { frame = JSON.parse(data); } catch { return; }
        if (!frame || typeof frame !== 'object') return;
        if (frame.type === 'auth.ok') {
          authed = true;
          this.attempts = 0;
          if (this.authTimer) clearTimeout(this.authTimer);
          this.authTimer = null;
          return;
        }
        if (!authed || frame.type !== 'call.ringing') return;
        const call = frame.call;
        const self = this.api.currentSession?.user.id;
        if (!call || typeof call.id !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(call.id) ||
          call.status !== 'ringing' || call.user_id === self ||
          !call.participants?.some((p) => p.user_id === self && p.state === 'invited') ||
          this.opened.has(call.id)) return;
        this.opened.add(call.id);
        this.onIncoming(call.id);
      };
      socket.onerror = () => { /* onclose schedules the retry */ };
      socket.onclose = () => {
        if (generation !== this.generation) return;
        if (this.authTimer) clearTimeout(this.authTimer);
        this.authTimer = null;
        this.socket = null;
        this.retry();
      };
    } catch { if (generation === this.generation) this.retry(); }
  }

  private retry(): void {
    if (this.stopped || !this.foreground || !this.api.scope || this.timer) return;
    this.attempts = Math.min(this.attempts + 1, 6);
    this.timer = setTimeout(() => { this.timer = null; void this.connect(); }, Math.min(1000 * 2 ** (this.attempts - 1), 30_000));
  }
}

export function startIncomingCallListener(api: ApiClient, onIncoming: (id: string) => void): () => void {
  return new IncomingCallListener(api, onIncoming).start();
}
