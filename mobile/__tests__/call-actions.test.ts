import { executeCallClientAction } from '../src/nearby/call-actions';
import type { PeopleCall, PeopleCallClientAction } from '../src/api/types';

const internetCall = { id: 'c1', status: 'ringing' } as PeopleCall;
const base: PeopleCallClientAction = {
  type: 'people.call.start', route: 'auto', conversation_id: 'room', media: 'audio', participant_ids: ['u2'],
};

function setup(peer: { device_id: string; medium: 'wifi' | 'ble' } | null = null) {
  const startPeopleCall = jest.fn(async () => internetCall);
  const start = jest.fn(async () => undefined);
  const activeDeviceForUser = jest.fn(async () => peer);
  return {
    startPeopleCall, start, activeDeviceForUser,
    dependencies: { api: { startPeopleCall }, nearby: { calls: { start }, service: { activeDeviceForUser } } } as never,
  };
}

test('auto uses a paired active Wi-Fi phone without starting internet signalling', async () => {
  const state = setup({ device_id: 'phone-2', medium: 'wifi' });
  await expect(executeCallClientAction({ ...base, media: 'video' }, state.dependencies))
    .resolves.toEqual({ route: 'nearby', call: null });
  expect(state.activeDeviceForUser).toHaveBeenCalledWith('u2');
  expect(state.start).toHaveBeenCalledWith('phone-2', true);
  expect(state.startPeopleCall).not.toHaveBeenCalled();
});

test.each([null, { device_id: 'phone-2', medium: 'ble' as const }])(
  'auto falls back to internet when local Wi-Fi is unavailable', async (peer) => {
    const state = setup(peer);
    await expect(executeCallClientAction(base, state.dependencies)).resolves.toEqual({ route: 'internet', call: internetCall });
    expect(state.start).not.toHaveBeenCalled();
    expect(state.startPeopleCall).toHaveBeenCalledWith('room', 'audio', ['u2']);
  },
);

test('explicit nearby explains that Bluetooth cannot carry calls and suggests Wi-Fi or hotspot', async () => {
  const state = setup({ device_id: 'phone-2', medium: 'ble' });
  await expect(executeCallClientAction({ ...base, route: 'nearby' }, state.dependencies))
    .rejects.toThrow('Bluetooth cannot carry a STEER call. Put both phones on the same Wi-Fi or one phone hotspot.');
  expect(state.start).not.toHaveBeenCalled();
  expect(state.startPeopleCall).not.toHaveBeenCalled();
});

test('group auto uses internet and explicit nearby is a stated gap', async () => {
  const state = setup({ device_id: 'phone-2', medium: 'wifi' });
  const group = { ...base, participant_ids: ['u2', 'u3'] };
  await expect(executeCallClientAction(group, state.dependencies)).resolves.toEqual({ route: 'internet', call: internetCall });
  await expect(executeCallClientAction({ ...group, route: 'nearby' }, state.dependencies))
    .rejects.toThrow('Nearby group calls are not available yet');
  expect(state.start).not.toHaveBeenCalled();
});

test('malformed server actions are rejected before either route runs', async () => {
  const state = setup();
  await expect(executeCallClientAction({ ...base, participant_ids: [] }, state.dependencies))
    .rejects.toThrow('Invalid call action');
  expect(state.start).not.toHaveBeenCalled();
  expect(state.startPeopleCall).not.toHaveBeenCalled();
});
