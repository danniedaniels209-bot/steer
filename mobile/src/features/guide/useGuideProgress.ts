/* The progress store wired to the signed-in account (same scope the feature switches use). */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { GuideProgressStore, type GuideSnapshot } from './progress';

const shared = new GuideProgressStore();
let wiring = false;

function wire(): void {
  if (wiring) return;
  wiring = true;
  void import('@/runtime')
    .then(({ getMobileRuntime }) => getMobileRuntime())
    .then((rt) => {
      const sync = async () => {
        await shared.setScope(rt.api.scope);
      };
      rt.api.subscribe(() => {
        void sync();
      });
      AppState.addEventListener('change', (state) => {
        if (state === 'active') void sync();
      });
      void sync();
    })
    .catch(() => {
      wiring = false;
    });
}

export function getGuideProgressStore(): GuideProgressStore {
  wire();
  return shared;
}

export function useGuideProgress(): GuideSnapshot {
  const store = getGuideProgressStore();
  useEffect(() => {
    wire();
  }, []);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
