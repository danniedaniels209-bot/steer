import { IncomingCallListener } from '../src/calls/incoming';
import type { SocketLike } from '../src/calls/internet';

const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

class Socket implements SocketLike {
  onopen: SocketLike['onopen'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  closed = false;
  sent: unknown[] = [];
  send(value: string) { this.sent.push(JSON.parse(value)); }
  close() { if (this.closed) return; this.closed = true; this.onclose?.({ code: 1000 }); }
  frame(value: object) { this.onmessage?.({ data: JSON.stringify(value) }); }
}

function setup() {
  let scope: string | null = 'server:bob';
  let session: { user: { id: string }; access_token: string } | null = { user: { id: 'bob' }, access_token: 'token-1' };
  let active = 'active';
  const sockets: Socket[] = [];
  const listeners = new Set<() => void>();
  const states = new Set<(state: string) => void>();
  const me = jest.fn(async () => { if (session) session.access_token = 'token-2'; });
  const api = {
    baseUrl: 'https://engine.test', get scope() { return scope; }, get currentSession() { return session; },
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, me,
  };
  const appState = { get currentState() { return active; }, addEventListener: (_: 'change', fn: (state: string) => void) => {
    states.add(fn); return { remove: () => { states.delete(fn); } };
  } };
  const incoming = jest.fn();
  const listener = new IncomingCallListener(api as never, incoming, (url) => {
    expect(url).toBe('wss://engine.test/v1/ws');
    const socket = new Socket(); sockets.push(socket); return socket;
  }, appState);
  const emit = () => { for (const fn of listeners) fn(); };
  const setActive = (next: string) => { active = next; for (const fn of states) fn(next); };
  const signOut = () => { scope = null; session = null; emit(); };
  return { listener, sockets, incoming, me, setActive, signOut };
}

test('opens a call only once for an authenticated invited callee and closes on background', async () => {
  const x = setup(); x.listener.start(); await tick();
  const socket = x.sockets[0]!;
  socket.onopen?.({});
  expect(socket.sent).toEqual([{ type: 'auth', token: 'token-1' }]);
  const ring = { type: 'call.ringing', call: { id: 'call_1', user_id: 'alice', status: 'ringing', participants: [{ user_id: 'bob', state: 'invited' }] } };
  socket.frame(ring); expect(x.incoming).not.toHaveBeenCalled();
  socket.frame({ type: 'auth.ok' });
  socket.frame(ring); socket.frame(ring);
  socket.frame({ ...ring, call: { ...ring.call, id: 'call_2', user_id: 'bob' } });
  expect(x.incoming).toHaveBeenCalledTimes(1);
  expect(x.incoming).toHaveBeenCalledWith('call_1');
  x.setActive('background'); expect(socket.closed).toBe(true);
  x.setActive('active'); await tick();
  expect(x.sockets).toHaveLength(2);
  x.listener.start(); await tick();
  expect(x.sockets).toHaveLength(2);
  x.listener.stop();
});

test('reconnects with a refreshed token and disconnects on sign-out', async () => {
  jest.useFakeTimers();
  try {
    const x = setup(); x.listener.start(); await tick();
    x.sockets[0]!.onopen?.({}); x.sockets[0]!.frame({ type: 'auth.ok' });
    x.sockets[0]!.close();
    jest.advanceTimersByTime(1000); await tick();
    expect(x.me).toHaveBeenCalledTimes(1);
    expect(x.sockets).toHaveLength(2);
    x.sockets[1]!.onopen?.({});
    expect(x.sockets[1]!.sent).toEqual([{ type: 'auth', token: 'token-2' }]);
    x.signOut(); expect(x.sockets[1]!.closed).toBe(true);
    jest.advanceTimersByTime(60_000); await tick();
    expect(x.sockets).toHaveLength(2);
    x.listener.stop();
  } finally { jest.useRealTimers(); }
});
