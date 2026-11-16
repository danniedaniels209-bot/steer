import { NearbyCalls, localCandidate, type RtcFactory, type Candidate } from '../src/nearby/calls';
import { mockLinkPair } from '../src/nearby/transport';
import { pairServices, waitFor } from './nearby-helpers';

jest.setTimeout(30_000);
function factory() {
  const close = jest.fn();
  let ready: (() => void) | undefined;
  let emitIce: ((candidate: Candidate) => void) | undefined;
  const rtc: RtcFactory = { create: jest.fn(async (_video, ice, remote) => {
    ready = () => remote({ id: 'remote-stream' }); emitIce = ice;
    return { offer: async () => ({ type: 'offer' as const, sdp: 'local offer' }),
      answer: async () => ({ type: 'answer' as const, sdp: 'local answer' }), accept: async () => {}, candidate: async () => {}, close };
  }) };
  return { rtc, close, ready: () => ready?.(), emitIce: (candidate: Candidate) => emitIce?.(candidate) };
}

test('local calls ring without capture, require explicit accept, then exchange offers and answers over Wi-Fi', async () => {
  const state = await pairServices(); const a = factory(), b = factory();
  const caller = new NearbyCalls(state.left, a.rtc, () => 'a'.repeat(32));
  const callee = new NearbyCalls(state.right, b.rtc, () => 'b'.repeat(32));
  try {
    const [left, right] = mockLinkPair(); state.right.attachIncoming(right); await state.left.attachPeer(state.b.profile.device_id, left);
    await caller.start(state.b.profile.device_id, true);
    await waitFor(() => callee.state.status === 'ringing');
    expect(a.rtc.create).not.toHaveBeenCalled(); expect(b.rtc.create).not.toHaveBeenCalled();
    await callee.accept();
    await waitFor(() => caller.state.status === 'connecting');
    expect(a.rtc.create).toHaveBeenCalledTimes(1); expect(b.rtc.create).toHaveBeenCalledTimes(1);
    a.ready(); b.ready();
    expect(caller.state.status).toBe('active'); expect(callee.state.status).toBe('active');
    await caller.hangup();
    await waitFor(() => callee.state.status === 'ended');
    expect(a.close).toHaveBeenCalledTimes(1); expect(b.close).toHaveBeenCalledTimes(1);
  } finally { await caller.dispose(); await callee.dispose(); await state.close(); }
});

test('blocking a peer immediately closes local media and stale ICE cannot enter a later call', async () => {
  const state = await pairServices(); const a = factory(), b = factory();
  const caller = new NearbyCalls(state.left, a.rtc, () => 'a'.repeat(32));
  const callee = new NearbyCalls(state.right, b.rtc, () => 'b'.repeat(32));
  try {
    const [left, right] = mockLinkPair(); state.right.attachIncoming(right); await state.left.attachPeer(state.b.profile.device_id, left);
    await caller.start(state.b.profile.device_id); await waitFor(() => callee.state.status === 'ringing');
    await callee.accept(); await waitFor(() => caller.state.status === 'connecting');
    await state.left.block(state.b.profile.user_id);
    expect(caller.state.status).toBe('ended'); expect(a.close).toHaveBeenCalledTimes(1);
    a.emitIce({ candidate: 'candidate:1 1 udp 1 192.168.1.4 1234 typ host' });
    expect(caller.state.status).toBe('ended');
  } finally { await caller.dispose(); await callee.dispose(); await state.close(); }
});

test('Bluetooth calls are refused before microphone/camera capture', async () => {
  const state = await pairServices(); const a = factory();
  const caller = new NearbyCalls(state.left, a.rtc, () => 'a'.repeat(32));
  try {
    const [left, right] = mockLinkPair('ble'); state.right.attachIncoming(right); await state.left.attachPeer(state.b.profile.device_id, left);
    await expect(caller.start(state.b.profile.device_id, true)).rejects.toThrow('Wi-Fi');
    expect(a.rtc.create).not.toHaveBeenCalled();
  } finally { await caller.dispose(); await state.close(); }
});

test('local ICE excludes public, relay and STUN-reflexive candidates', () => {
  expect(localCandidate({ candidate: 'candidate:1 1 udp 1 192.168.1.4 1234 typ host' })).toBe(true);
  expect(localCandidate({ candidate: 'candidate:1 1 udp 1 abc-123.local 1234 typ host' })).toBe(true);
  for (const candidate of ['candidate:1 1 udp 1 8.8.8.8 1234 typ host', 'candidate:1 1 udp 1 192.168.1.4 1234 typ relay',
    'candidate:1 1 udp 1 192.168.1.4 1234 typ srflx']) expect(localCandidate({ candidate })).toBe(false);
});
