import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useAdminMode } from '@/me/adminMode';
import { getToolUsageStore, isAdminPathOrKey, toolKeyForPath } from './store';

/**
 * Headless route observer mounted in RootLayout (_layout.tsx).
 * Records real screen visits for tool/area routes per account while excluding admin mode and admin screens.
 */
export function UsageRouteTracker() {
  const pathname = usePathname();
  const { active: adminMode } = useAdminMode();
  const lastTrackedPath = useRef<string>('');

  useEffect(() => {
    if (!pathname || adminMode || isAdminPathOrKey(pathname)) return;
    if (pathname === lastTrackedPath.current) return;
    lastTrackedPath.current = pathname;
    const key = toolKeyForPath(pathname);
    if (key) {
      getToolUsageStore().recordToolUse(key);
    }
  }, [pathname, adminMode]);

  return null;
}
