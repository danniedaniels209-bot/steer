import { InternetCall, callSocketUrl, type CallInfo, type Candidate, type InternetCallDeps, type MediaPeer, type PeerEvents, type SocketLike } from '../src/calls/internet';

jest.setTimeout(15_000);
const flush = async (n = 20) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
async function waitFor(check: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 5)); }
}

/* A tiny in-memory stand-in for the engine: /v1/ws auth + call.signal relay + call REST. */
class FakeServer {
  sockets = new Map<string, FakeSocket[]>();
  dropAnswers = 0;
  frames: Record<string, unknown>[] = [];
  call: CallInfo = { id: 'c'.repeat(32), user_id: 'alice', media: 'audio', status: 'ringing',
    participants: [{ user_id: 'alice', state: 'accepted' }, { user_id: 'bob', state: 'invited' }] };
  deliver(user: string, frame: object) { for (const s of this.sockets.get(user) ?? []) s.push(frame); }
  frame(user: string, frame: Record<string, unknown>) {
    this.frames.push(frame);
    if (frame.type !== 'call.signal') return;
    if (this.call.status !== 'active') { this.deliver(user, { type: 'error', status: 409 }); return; }
    if (frame.kind === 'answer' && this.dropAnswers > 0) { this.dropAnswers -= 1; return; }
    this.deliver(frame.target_id as string, { ...frame, conversation_id: 'room', actor_id: user });
  }
  deps(user: string, rtc: InternetCallDeps['rtc'], requests: string[] = []): InternetCallDeps {
    return {
      baseUrl: 'http://engine.test:8000', rtc, offerRetryMs: 30, connectTimeoutMs: 2000,
      token: async () => `token-${user}`,
      socket: (url) => { expect(url).toBe('ws://engine.test:8000/v1/ws'); return new FakeSocket(this); },
      request: async <T,>(path: string, method = 'GET') => {
        requests.push(`${method} ${path}`);
        if (path.startsWith('/v1/people/calls/ice')) {
          const relay = path.includes('relay_only=true');
          return { iceServers: [{ urls: [relay ? 'turns:turn.test:5349' : 'stun:stun.test:3478'] }], relay_only: relay, iceTransportPolicy: relay ? 'relay' : 'all' } as T;
        }
        if (path.endsWith('/accept')) {
          this.call = { ...this.call, status: 'active', participants: this.call.participants.map((p) => p.user_id === user ? { ...p, state: 'accepted' } : p) };
          this.deliver('alice', { type: 'call.accept', call: this.call });
          this.deliver('bob', { type: 'call.accept', call: this.call });
          return this.call as T;
        }
        throw new Error(`unexpected ${path}`);
      },
    };
  }
}
class FakeSocket implements SocketLike {
  onopen: SocketLike['onopen'] = null; onmessage: SocketLike['onmessage'] = null; onclose: SocketLike['onclose'] = null; onerror: SocketLike['onerror'] = null;
  user = ''; closed = false;
  constructor(private server: FakeServer) { setTimeout(() => this.onopen?.({}), 0); }
  push(frame: object) { if (!this.closed) setTimeout(() => this.onmessage?.({ data: JSON.stringify(frame) }), 0); }
  send(data: string) {
    if (this.closed) throw new Error('closed');
    const frame = JSON.parse(data) as Record<string, unknown>;
    if (!this.user) {
      expect(frame).toEqual({ type: 'auth', token: expect.stringMatching(/^token-/) });
      this.user = String(frame.token).slice(6);
      this.server.sockets.set(this.user, [...(this.server.sockets.get(this.user) ?? []), this]);
      this.push({ type: 'auth.ok', user_id: this.user });
      return;
    }
    expect(Object.keys(frame).sort()).toEqual(['call_id', 'kind', 'payload', 'target_id', 'type']);
    this.server.frame(this.user, frame);
  }
  close() { if (this.closed) return; this.closed = true; this.server.sockets.set(this.user, (this.server.sockets.get(this.user) ?? []).filter((s) => s !== this)); setTimeout(() => this.onclose?.({ code: 1000 }), 0); }
}

function fakeRtc(fail?: Error) {
  const peers: (MediaPeer & { events: PeerEvents; added: Candidate[]; muted: boolean; closed: boolean; answers: number })[] = [];
  const create = jest.fn(async (_video: boolean, _ice: unknown, events: PeerEvents) => {
    if (fail) throw fail;
    const peer = {
      events, added: [] as Candidate[], muted: false, closed: false, answers: 0, localStream: { id: 'local' },
      async offer() { setTimeout(() => events.ice({ candidate: 'candidate:1 1 udp 1 10.0.0.1 5000 typ host', sdpMid: '0', sdpMLineIndex: 0 }), 0); return { type: 'offer' as const, sdp: 'v=0 offer' }; },
      async answer() { peer.answers += 1; setTimeout(() => events.ice({ candidate: 'candidate:2 1 udp 1 10.0.0.2 5001 typ host', sdpMid: '0', sdpMLineIndex: 0 }), 0); return { type: 'answer' as const, sdp: 'v=0 answer' }; },
      async accept() {},
      async candidate(c: Candidate) { peer.added.push(c); },
      setMuted(m: boolean) { peer.muted = m; }, setCamera() {},
      close() { peer.closed = true; },
    };
    peers.push(peer);
    return peer;
  });
  return { rtc: { create }, peers };
}

test('socket URL follows the server scheme', () => {
  expect(callSocketUrl('https://steer.example/')).toBe('wss://steer.example/v1/ws');
  expect(callSocketUrl('http://192.168.1.10:8000')).toBe('ws://192.168.1.10:8000/v1/ws');
});

test('nothing is captured while ringing; accept captures, then offer/answer/ICE flow and end releases everything', async () => {
  const server = new FakeServer(); const a = fakeRtc(), b = fakeRtc(); const bobRequests: string[] = [];
  const caller = new InternetCall(server.deps('alice', a.rtc), server.call, 'alice');
  const callee = new InternetCall(server.deps('bob', b.rtc, bobRequests), server.call, 'bob');
  await caller.prepare(); await callee.prepare();
  caller.update(server.call); callee.update(server.call);
  await flush();
  expect(a.rtc.create).not.toHaveBeenCalled(); expect(b.rtc.create).not.toHaveBeenCalled();

  const accepted = await callee.accept();
  expect(accepted.status).toBe('active');
  expect(bobRequests).toEqual([`GET /v1/people/calls/ice?call_id=${server.call.id}`, `POST /v1/people/calls/${server.call.id}/accept`]);
  await waitFor(() => (a.peers[0]?.added.length ?? 0) > 0 && (b.peers[0]?.added.length ?? 0) > 0);
  expect(b.peers[0]!.added[0]!.candidate).toContain('10.0.0.1');
  expect(a.peers[0]!.added[0]!.candidate).toContain('10.0.0.2');
  const kinds = server.frames.filter((f) => f.type === 'call.signal').map((f) => f.kind);
  expect(kinds).toEqual(expect.arrayContaining(['offer', 'answer', 'ice']));

  a.peers[0]!.events.state('connected'); b.peers[0]!.events.state('connected');
  expect(caller.state.status).toBe('connected'); expect(callee.state.status).toBe('connected');
  caller.setMuted(true); expect(a.peers[0]!.muted).toBe(true); expect(caller.state.muted).toBe(true);

  const ended = { ...server.call, status: 'ended' };
  server.deliver('alice', { type: 'call.ended', call: ended }); server.deliver('bob', { type: 'call.ended', call: ended });
  await waitFor(() => caller.state.status === 'ended' && callee.state.status === 'ended');
  expect(a.peers[0]!.closed).toBe(true); expect(b.peers[0]!.closed).toBe(true);
  await waitFor(() => (server.sockets.get('alice') ?? []).length === 0 && (server.sockets.get('bob') ?? []).length === 0);
  const before = server.frames.length;
  a.peers[0]!.events.ice({ candidate: 'candidate:9 1 udp 1 10.0.0.9 5009 typ host' });
  await flush();
  expect(server.frames.length).toBe(before);
});

test('a lost answer is recovered: the caller resends the offer and the callee repeats the same answer', async () => {
  const server = new FakeServer(); server.dropAnswers = 1; const a = fakeRtc(), b = fakeRtc();
  const caller = new InternetCall(server.deps('alice', a.rtc), server.call, 'alice');
  const callee = new InternetCall(server.deps('bob', b.rtc), server.call, 'bob');
  await caller.prepare();
  await callee.accept();
  await waitFor(() => server.frames.filter((f) => f.kind === 'answer').length >= 2);
  await waitFor(() => (a.peers[0]?.added.length ?? 0) > 0);
  expect(b.peers[0]!.answers).toBe(1);
  expect(server.frames.filter((f) => f.kind === 'offer').length).toBeGreaterThanOrEqual(2);
  caller.close(); callee.close();
});

test('if capture is refused the call is not accepted and nothing stays open', async () => {
  const server = new FakeServer(); const b = fakeRtc(new Error('Allow the microphone for STEER to join the call')); const requests: string[] = [];
  const callee = new InternetCall(server.deps('bob', b.rtc, requests), server.call, 'bob');
  await expect(callee.accept()).rejects.toThrow('microphone');
  expect(requests.some((r) => r.endsWith('/accept'))).toBe(false);
  expect(callee.state.status).toBe('idle');
  callee.close();
});

test('a failed server accept releases the microphone', async () => {
  const server = new FakeServer(); const b = fakeRtc();
  const deps = server.deps('bob', b.rtc);
  const callee = new InternetCall({ ...deps, request: async <T,>(path: string) => {
    if (path.endsWith('/accept')) throw new Error('call has expired');
    return deps.request<T>(path);
  } }, server.call, 'bob');
  await expect(callee.accept()).rejects.toThrow('expired');
  expect(b.peers[0]!.closed).toBe(true);
  expect(callee.state.localStream).toBeUndefined();
  callee.close();
});

test('group calls say so instead of capturing', async () => {
  const server = new FakeServer();
  server.call = { ...server.call, participants: [...server.call.participants, { user_id: 'carol', state: 'invited' }] };
  const b = fakeRtc();
  const callee = new InternetCall(server.deps('bob', b.rtc), server.call, 'bob');
  await expect(callee.accept()).rejects.toThrow('Group call');
  expect(b.rtc.create).not.toHaveBeenCalled();
  callee.close();
});

test('relayOnly privacy option requests relay_only ICE and passes iceTransportPolicy=relay when TURN exists, and falls back to all without TURN', async () => {
  const server = new FakeServer();
  const b = fakeRtc();
  const requests: string[] = [];
  const callee = new InternetCall({ ...server.deps('bob', b.rtc, requests), relayOnly: true }, server.call, 'bob');
  await callee.accept();
  expect(requests[0]).toBe(`GET /v1/people/calls/ice?call_id=${server.call.id}&relay_only=true`);
  expect(b.rtc.create).toHaveBeenCalledWith(false, [{ urls: ['turns:turn.test:5349'] }], expect.any(Object), { iceTransportPolicy: 'relay' });
  callee.close();

  // Without a TURN URL in iceServers, never force 'relay' (otherwise calls cannot connect without TURN).
  const server2 = new FakeServer();
  const b2 = fakeRtc();
  const baseDeps = server2.deps('bob', b2.rtc);
  const calleeNoTurn = new InternetCall({
    ...baseDeps,
    relayOnly: true,
    request: async <T,>(path: string, method?: 'GET' | 'POST') => {
      if (path.startsWith('/v1/people/calls/ice')) return { iceServers: [{ urls: ['stun:stun.test:3478'] }], relay_only: true, iceTransportPolicy: 'relay' } as T;
      return baseDeps.request<T>(path, method);
    },
  }, server2.call, 'bob');
  await calleeNoTurn.accept();
  expect(b2.rtc.create).toHaveBeenCalledWith(false, [{ urls: ['stun:stun.test:3478'] }], expect.any(Object), { iceTransportPolicy: 'all' });
  calleeNoTurn.close();
});
