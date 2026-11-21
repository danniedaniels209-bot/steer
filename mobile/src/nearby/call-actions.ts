import type { ApiClient } from '../api/client';
import type { PeopleCall, PeopleCallClientAction } from '../api/types';
import type { NearbyCalls } from './calls';
import type { NearbyService } from './service';

export interface CallClientActionDependencies {
  api: Pick<ApiClient, 'startPeopleCall'>;
  nearby?: { calls: NearbyCalls; service: Pick<NearbyService, 'activeDeviceForUser'> };
}

export type CallClientActionResult =
  | { route: 'nearby'; call: null }
  | { route: 'internet'; call: PeopleCall };

function validAction(value: unknown): value is PeopleCallClientAction {
  if (!value || typeof value !== 'object') return false;
  const action = value as Partial<PeopleCallClientAction>;
  return action.type === 'people.call.start'
    && ['auto', 'internet', 'nearby'].includes(String(action.route))
    && typeof action.conversation_id === 'string' && action.conversation_id.length > 0
    && ['audio', 'video'].includes(String(action.media))
    && Array.isArray(action.participant_ids) && action.participant_ids.length >= 1 && action.participant_ids.length <= 7
    && action.participant_ids.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)
    && new Set(action.participant_ids).size === action.participant_ids.length;
}

/** Execute only the structured action returned by an already-approved call tool. */
export async function executeCallClientAction(value: unknown, dependencies: CallClientActionDependencies): Promise<CallClientActionResult> {
  if (!validAction(value)) throw new Error('Invalid call action from the server');
  const action = value;
  const group = action.participant_ids.length > 1;
  if (action.route === 'nearby' && group) {
    throw new Error('Nearby group calls are not available yet. Use an internet call.');
  }

  if (action.route !== 'internet' && !group && dependencies.nearby) {
    const peer = await dependencies.nearby.service.activeDeviceForUser(action.participant_ids[0]!);
    if (peer?.medium === 'wifi') {
      // NearbyCalls.start sends only an encrypted invite. It creates no RTC peer
      // and requests no microphone/camera until the receiving person accepts.
      await dependencies.nearby.calls.start(peer.device_id, action.media === 'video');
      return { route: 'nearby', call: null };
    }
    if (action.route === 'nearby' && peer?.medium === 'ble') {
      throw new Error('Bluetooth cannot carry a STEER call. Put both phones on the same Wi-Fi or one phone hotspot.');
    }
  }

  if (action.route === 'nearby') {
    throw new Error('This person is not reachable for a nearby call. Pair the phones and use the same Wi-Fi or one phone hotspot.');
  }
  const call = await dependencies.api.startPeopleCall(action.conversation_id, action.media, action.participant_ids);
  return { route: 'internet', call };
}
