/* App-wide navigation rules (owner feedback 2026-11-21: "the bottom nav bar should be there everywhere" and
   "going back walked through every screen I had opened").
   - One bottom bar for every screen outside the tab navigator (the tabs draw their own), hidden only on screens
     where it would be in the way: sign-in/onboarding, calls, full-screen voice, chat composers, admin mode.
   - Tapping a bar button clears the trail of screens first, so "back" never replays old screens.
   - Back buttons go UP to their real parent screen instead of replaying history. */
import { router, usePathname, useSegments } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { useAdminMode } from '@/me/adminMode';

export const TAB_ROUTES = [
  { key: 'index', name: 'index', href: '/' },
  { key: 'chat', name: 'chat', href: '/chat' },
  { key: 'steer', name: 'steer', href: '/steer' },
  { key: 'shop', name: 'shop', href: '/shop' },
  { key: 'me', name: 'me', href: '/me' },
];

/** Screens where a bottom bar would get in the way. Matched against the start of the path. */
const NO_BAR = ['/launch', '/sign-in', '/create-account', '/forgot-password', '/set-new-password', '/email-verification',
  '/server', '/first-open', '/onboarding', '/calls', '/steer/voice', '/steer/chat', '/chat/', '/kit', '/states'];

/* A screen can ask for no bar while it is shown (e.g. a full-screen checkout); counted so nesting is safe. */
let hideRequests = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useHideGlobalBar(hide: boolean): void {
  useEffect(() => {
    if (!hide) return;
    hideRequests += 1; emit();
    return () => { hideRequests -= 1; emit(); };
  }, [hide]);
}

/** Which tab a screen belongs to, so the bar lights the right section. */
export function tabForPath(path: string): number {
  if (path.startsWith('/shop')) return 3;
  if (path.startsWith('/me') || path.startsWith('/autonomy')) return 4;
  if (/^\/(chat|connections|contacts|spaces|nearby|steer-id|people|calls)(\/|$)/.test(path)) return 1;
  if (/^\/(steer|tools|questions|approvals|code)(\/|$)/.test(path)) return 2;
  return 0;
}

export function barAllowed(path: string): boolean {
  return !NO_BAR.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p || path.startsWith(p + '/')));
}

/** True when the global bar is on screen (used by Screen to leave room for it). */
export function useGlobalBarVisible(): boolean {
  const segments = useSegments();
  const path = usePathname();
  const { active: adminMode } = useAdminMode();
  const hidden = useSyncExternalStore(subscribe, () => hideRequests > 0, () => false);
  return segments[0] !== '(tabs)' && barAllowed(path) && !adminMode && !hidden;
}

/** Go to a main section and clear the screens stacked above it. */
export function goToTab(href: string): void {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href as never);
}

/** Back button: go up to the screen's real parent (clearing anything above it), not through history. */
export function goUp(fallback?: string): void {
  // Back goes to the screen you came from (tapping a section in the bar already clears long trails);
  // the parent is only used when there is no history, e.g. after opening a link.
  if (router.canGoBack()) router.back();
  else router.replace((fallback ?? '/(tabs)') as never);
}

