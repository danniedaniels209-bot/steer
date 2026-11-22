/* How many decisions wait for the person's OK, for the STEER button's badge. One shared check for the whole
   app: on start, when the app comes back to the front, and at most once a minute while it is open
   (gentle on the free server). Signed out, not activated, or offline = no badge, never a made-up number. */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { getMobileRuntime } from '@/runtime';

let count = 0;
let started = false;
const listeners = new Set<() => void>();
const set = (n: number) => { if (n !== count) { count = n; listeners.forEach((l) => l()); } };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export async function refreshPendingCount(): Promise<void> {
  try {
    const rt = await getMobileRuntime();
    if (!rt.api.currentSession) { set(0); return; }
    const rows = await rt.api.approvals('pending');
    set(Array.isArray(rows) ? rows.length : 0);
  } catch { /* keep the last known count; the next check tries again */ }
}

function start(): void {
  if (started) return;
  started = true;
  void refreshPendingCount();
  setInterval(() => { if (AppState.currentState === 'active') void refreshPendingCount(); }, 60_000);
  AppState.addEventListener('change', (s) => { if (s === 'active') void refreshPendingCount(); });
}

export function usePendingCount(): number {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => count, () => 0);
}
