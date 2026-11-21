/* The one bottom bar shown on every screen outside the tab navigator. Rules live in navState.ts. */
import { usePathname } from 'expo-router';
import { BottomBar } from './BottomBar';
import { TAB_ROUTES, goToTab, tabForPath, useGlobalBarVisible } from './navState';

export { goToTab, goUp, useGlobalBarVisible, useHideGlobalBar } from './navState';

export function GlobalBottomBar() {
  const visible = useGlobalBarVisible();
  const path = usePathname();
  if (!visible) return null;
  return (
    <BottomBar
      reselect
      state={{ index: tabForPath(path), routes: TAB_ROUTES } as never}
      emitter={{ emit: () => ({ defaultPrevented: false }) } as never}
      navigateToTab={(key: string) => { const hit = TAB_ROUTES.find((r) => r.key === key); if (hit) goToTab(hit.href); }}

    />
  );
}
