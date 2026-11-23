/* Internet call media: WebRTC peer-to-peer, signalled through the engine's /v1/ws "call.signal" relay.
   Nothing is captured until the person starts or accepts the call. Tokens and SDP are never logged.
   No imports on purpose: the PC test peer (scripts/call_peer) runs this same file in Chromium. */

export interface Description { type: 'offer' | 'answer'; sdp: string }
export interface Candidate { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }
export interface IceServer { urls: string | string[]; username?: string; credential?: string }
export interface MediaPeer {
  localStream: unknown;
  offer(): Promise<Description>;
  answer(offer: Description): Promise<Description>;
  accept(answer: Description): Promise<void>;
  candidate(candidate: Candidate): Promise<void>;
  setMuted(muted: boolean): void;
  setCamera(on: boolean): void;
  close(): void;
}
export interface PeerEvents { ice(candidate: Candidate): void; remote(stream: unknown): void; state(state: string): void }
export interface PeerOptions { iceTransportPolicy?: 'all' | 'relay' }
export interface PeerFactory { create(video: boolean, iceServers: IceServer[], events: PeerEvents, options?: PeerOptions): Promise<MediaPeer> }
export interface SocketLike {
  send(data: string): void;
  close(code?: number): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code?: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}
export interface CallInfo {
  id: string; user_id: string | null; media: string; status: string;
  participants: { user_id: string; state: string }[];
}
export interface InternetCallDeps {
  baseUrl: string;
  /** fresh=true after the server rejected the previous token. */
  token(fresh: boolean): Promise<string>;
  request<T>(path: string, method?: 'GET' | 'POST'): Promise<T>;
  socket(url: string): SocketLike;
  rtc: PeerFactory;
  relayOnly?: boolean;
  connectTimeoutMs?: number;
  offerRetryMs?: number;
}
export type InternetCallStatus = 'idle' | 'connecting' | 'connected' | 'ended';
export interface InternetCallState {
  status: InternetCallStatus; error?: string; muted: boolean; camera: boolean; video: boolean;
  localStream?: unknown; remoteStream?: unknown;
}

type Frame = Record<string, unknown>;
const MAX_SDP = 60_000;
const OFFER_TRIES = 8;

export function callSocketUrl(base: string): string {
  const url = base.trim().replace(/\/+$/, '');
  if (url.startsWith('https://')) return `wss://${url.slice(8)}/v1/ws`;
  if (url.startsWith('http://')) return `ws://${url.slice(7)}/v1/ws`;
  throw new Error('Unsupported STEER server address');
}

function parse(data: unknown): Frame | null {
  if (typeof data !== 'string' || data.length > 200_000) return null;
  try { const value: unknown = JSON.parse(data); return value && typeof value === 'object' && !Array.isArray(value) ? value as Frame : null; }
  catch { return null; }
}
function description(payload: unknown, type: 'offer' | 'answer'): Description | null {
  const p = payload as Partial<Description> | null;
  return p && p.type === type && typeof p.sdp === 'string' && p.sdp.length > 0 && p.sdp.length <= MAX_SDP ? { type, sdp: p.sdp } : null;
}
function candidate(payload: unknown): Candidate | null {
  const p = payload as Partial<Candidate> | null;
  if (!p || typeof p.candidate !== 'string' || p.candidate.length > 4096) return null;
  return { candidate: p.candidate, sdpMid: typeof p.sdpMid === 'string' ? p.sdpMid : null,
    sdpMLineIndex: typeof p.sdpMLineIndex === 'number' ? p.sdpMLineIndex : null };
}

/** One internet call on this device. Caller sends the offer once the call is active; the callee captures only in accept(). */
export class InternetCall {
  private current: InternetCallState;
  private listeners = new Set<(state: InternetCallState) => void>();
  private readonly role: 'caller' | 'callee';
  private target: string | null = null;
  private ws: SocketLike | null = null;
  private ready: Promise<void> | null = null;
  private attempts = 0;
  private peer: MediaPeer | null = null;
  private starting: Promise<void> | null = null;
  private remoteSet = false;
  private pendingIce: Candidate[] = [];
  private pendingOffer: Description | null = null;
  private lastOffer: string | null = null;
  private lastAnswer: Description | null = null;
  private answered = false;
  private offerTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private chain: Promise<void> = Promise.resolve();
  private closed = false;
  private iceServers: IceServer[] | null = null;
  private iceTransportPolicy: 'all' | 'relay' | undefined = undefined;

  constructor(private deps: InternetCallDeps, private call: CallInfo, private self: string) {
    this.role = call.user_id === self ? 'caller' : 'callee';
    const video = call.media === 'video';
    this.current = { status: 'idle', muted: false, camera: video, video };
  }

  get state(): InternetCallState { return this.current; }
  get callId(): string { return this.call.id; }
  subscribe(listener: (state: InternetCallState) => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private publish(patch: Partial<InternetCallState>): void {
    if (this.closed && patch.status !== 'ended') return;
    this.current = { ...this.current, ...patch };
    for (const listener of this.listeners) listener(this.current);
  }
  private fail(message: string): void { if (!this.closed) this.publish({ error: message }); }

  /** Opens the signalling socket only (no capture), so the caller hears about the accept quickly. */
  prepare(): Promise<void> { return this.connect(); }

  private connect(): Promise<void> {
    if (this.closed) return Promise.reject(new Error('The call has ended'));
    if (this.ready) return this.ready;
    const ready = (async () => {
      const token = await this.deps.token(this.attempts > 0);
      if (this.closed) throw new Error('The call has ended');
      await new Promise<void>((resolve, reject) => {
        const ws = this.deps.socket(callSocketUrl(this.deps.baseUrl));
        this.ws = ws;
        let authed = false;
        ws.onopen = () => { try { ws.send(JSON.stringify({ type: 'auth', token })); } catch { /* onclose follows */ } };
        ws.onerror = () => {};
        ws.onmessage = (event) => {
          const frame = parse(event.data);
          if (!frame || this.ws !== ws) return;
          if (!authed) {
            if (frame.type === 'auth.ok') { authed = true; this.attempts = 0; resolve(); }
            return;
          }
          this.chain = this.chain.then(() => this.receive(frame)).catch((error: Error) => this.fail(error.message || 'Call audio failed'));
        };
        ws.onclose = () => {
          if (this.ws === ws) { this.ws = null; this.ready = null; }
          if (!authed) reject(new Error("Couldn't reach the STEER server for call audio"));
          else this.reconnectLater();
        };
      });
    })();
    this.ready = ready;
    ready.catch(() => { if (this.ready === ready) this.ready = null; });
    return ready;
  }

  private reconnectLater(): void {
    if (this.closed || this.reconnectTimer) return;
    if (this.attempts >= 5) { if (this.current.status !== 'connected') this.fail('Lost the connection to the STEER server'); return; }
    this.attempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch(() => this.reconnectLater());
    }, 1000 * this.attempts);
  }

  private async signal(kind: 'offer' | 'answer' | 'ice', payload: object): Promise<void> {
    if (this.closed || !this.target) return;
    await this.connect();
    this.ws?.send(JSON.stringify({ type: 'call.signal', call_id: this.call.id, target_id: this.target, kind, payload }));
  }

  private others(call: CallInfo): { user_id: string; state: string }[] {
    return call.participants.filter((p) => p.user_id !== this.self);
  }

  private async ice(): Promise<{ iceServers: IceServer[]; iceTransportPolicy?: 'all' | 'relay' }> {
    if (!this.iceServers) {
      const qs = new URLSearchParams({ call_id: this.call.id });
      if (this.deps.relayOnly !== undefined) qs.set('relay_only', String(this.deps.relayOnly));
      const config = await this.deps.request<{ iceServers?: IceServer[]; iceTransportPolicy?: 'all' | 'relay'; relay_only?: boolean }>(`/v1/people/calls/ice?${qs.toString()}`);
      const servers = Array.isArray(config.iceServers) ? config.iceServers : [];
      const hasTurn = servers.some((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]).some((u) => typeof u === 'string' && /^turns?:/i.test(u)));
      const wantsRelay = config.iceTransportPolicy === 'relay' || config.relay_only === true || this.deps.relayOnly === true;
      this.iceServers = servers;
      // Never force 'relay' when no TURN server is configured, or calls cannot connect.
      this.iceTransportPolicy = hasTurn && wantsRelay ? 'relay' : 'all';
    }
    return { iceServers: this.iceServers, iceTransportPolicy: this.iceTransportPolicy };
  }

  private async createPeer(): Promise<MediaPeer> {
    const { iceServers: servers, iceTransportPolicy } = await this.ice();
    if (this.closed) throw new Error('The call has ended');
    const peer = await this.deps.rtc.create(this.current.video, servers, {
      ice: (c) => { if (this.peer === peer) void this.signal('ice', c).catch(() => {}); },
      remote: (stream) => { if (this.peer === peer) this.publish({ remoteStream: stream }); },
      state: (state) => {
        if (this.peer !== peer) return;
        if (state === 'connected') {
          if (this.connectTimer) clearTimeout(this.connectTimer);
          this.connectTimer = null;
          this.publish({ status: 'connected', error: undefined });
        } else if (state === 'failed') this.fail('Call audio connection failed');
      },
    }, iceTransportPolicy ? { iceTransportPolicy } : undefined);
    if (this.closed) { peer.close(); throw new Error('The call has ended'); }
    this.peer = peer;
    peer.setMuted(this.current.muted);
    peer.setCamera(this.current.camera);
    this.publish({ status: 'connecting', localStream: peer.localStream, error: undefined });
    const ms = this.deps.connectTimeoutMs ?? 30_000;
    this.connectTimer = setTimeout(() => {
      this.connectTimer = null;
      if (this.current.status === 'connecting') this.fail("Call audio couldn't connect. Check both phones are online.");
    }, ms);
    return peer;
  }

  private dropMedia(): void {
    const peer = this.peer;
    this.peer = null; this.remoteSet = false; this.pendingIce = []; this.pendingOffer = null;
    peer?.close();
  }

  /** Callee: open the socket and capture, then accept on the server. Media is released if accepting fails. */
  async accept<T = CallInfo>(): Promise<T> {
    if (this.role !== 'callee' || this.peer || this.starting) throw new Error('This call cannot be answered here');
    const caller = this.call.user_id;
    if (!caller) throw new Error('This call cannot be answered');
    if (this.others(this.call).length > 1) throw new Error("Group call audio isn't available yet");
    this.target = caller;
    try {
      await this.connect();
      await this.createPeer();
      const updated = await this.deps.request<T>(`/v1/people/calls/${encodeURIComponent(this.call.id)}/accept`, 'POST');
      const offer = this.pendingOffer;
      this.pendingOffer = null;
      if (offer) this.chain = this.chain.then(() => this.onOffer(offer)).catch((e: Error) => this.fail(e.message));
      return updated;
    } catch (error) {
      this.dropMedia();
      if (!this.closed) this.publish({ status: 'idle', localStream: undefined, remoteStream: undefined });
      throw error;
    }
  }

  /** Feed every fresh call snapshot (socket event or poll). Ends media when the call ends; caller starts on active. */
  update(call: CallInfo): void {
    if (call.id !== this.call.id || this.closed) return;
    this.call = call;
    if (call.status !== 'ringing' && call.status !== 'active') { this.close(); return; }
    if (call.status === 'active' && this.role === 'caller' && !this.peer && !this.starting) {
      this.starting = this.start().catch((error: Error) => {
        this.dropMedia();
        this.fail(error.message || "Couldn't start call audio");
      }).finally(() => { this.starting = null; });
    }
  }

  private async start(): Promise<void> {
    const others = this.others(this.call);
    if (others.length > 1) throw new Error("Group call audio isn't available yet");
    const other = others.find((p) => p.state === 'accepted');
    if (!other) return;
    this.target = other.user_id;
    await this.connect();
    const peer = await this.createPeer();
    const offer = await peer.offer();
    let tries = 0;
    const send = () => {
      if (this.answered || this.closed || this.peer !== peer) { this.stopOffers(); return; }
      if (tries++ >= OFFER_TRIES) { this.stopOffers(); this.fail("The other phone didn't answer the audio connection"); return; }
      void this.signal('offer', offer).catch(() => {});
    };
    send();
    this.offerTimer = setInterval(send, this.deps.offerRetryMs ?? 3000);
  }

  private stopOffers(): void { if (this.offerTimer) clearInterval(this.offerTimer); this.offerTimer = null; }

  private async onOffer(offer: Description): Promise<void> {
    const peer = this.peer;
    if (!peer) { this.pendingOffer = offer; return; }
    if (this.lastAnswer && this.lastOffer === offer.sdp) { await this.signal('answer', this.lastAnswer); return; }
    const answer = await peer.answer(offer);
    if (this.peer !== peer) return;
    this.lastOffer = offer.sdp; this.lastAnswer = answer; this.remoteSet = true;
    await this.signal('answer', answer);
    await this.flushIce(peer);
  }

  private async flushIce(peer: MediaPeer): Promise<void> {
    for (const c of this.pendingIce.splice(0)) { if (this.peer === peer) await peer.candidate(c).catch(() => {}); }
  }

  private async receive(frame: Frame): Promise<void> {
    if (this.closed) return;
    const type = typeof frame.type === 'string' ? frame.type : '';
    if (type === 'call.signal') {
      if (frame.call_id !== this.call.id || !this.target || frame.actor_id !== this.target) return;
      if (frame.kind === 'offer' && this.role === 'callee') {
        const offer = description(frame.payload, 'offer');
        if (offer) await this.onOffer(offer);
      } else if (frame.kind === 'answer' && this.role === 'caller') {
        const answer = description(frame.payload, 'answer');
        const peer = this.peer;
        if (!answer || !peer || this.answered) return;
        this.answered = true; this.stopOffers();
        await peer.accept(answer);
        this.remoteSet = true;
        await this.flushIce(peer);
      } else if (frame.kind === 'ice') {
        const c = candidate(frame.payload);
        if (!c) return;
        if (this.peer && this.remoteSet) await this.peer.candidate(c).catch(() => {});
        else if (this.pendingIce.length < 64) this.pendingIce.push(c);
      }
      return;
    }
    const call = frame.call as CallInfo | undefined;
    if (type.startsWith('call.') && call && typeof call === 'object' && call.id === this.call.id) this.update(call);
  }

  setMuted(muted: boolean): void { this.peer?.setMuted(muted); this.publish({ muted }); }
  setCamera(on: boolean): void { if (!this.current.video) return; this.peer?.setCamera(on); this.publish({ camera: on }); }

  /** Stops tracks, the peer connection and the socket. Safe to call more than once. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.stopOffers();
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.connectTimer = null; this.reconnectTimer = null;
    this.dropMedia();
    const ws = this.ws;
    this.ws = null; this.ready = null;
    try { ws?.close(1000); } catch { /* already closed */ }
    this.current = { ...this.current, status: 'ended', localStream: undefined, remoteStream: undefined };
    for (const listener of this.listeners) listener(this.current);
    this.listeners.clear();
  }
}
