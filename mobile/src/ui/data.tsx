/* Real data only: load from the STEER engine and show the honest state while it isn't there.
   useEngine(fn) -> { state, data, reload }; <DataView> turns that into Skeleton / content / EmptyState /
   "Not connected" / "Sign in" / the real error with Try again. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import { describeDataError, type HonestDataError } from '@/api/shop';
import type { ApiClient } from '@/api/client';
import { getMobileRuntime } from '@/runtime';
import { onDataChanged } from './dataSignal';
import { EmptyState, ErrorState, OfflineState, Skeleton } from './State';
import { Icon, type IconName } from './Icon';
import { color, font, type } from './tokens';

/* The engine client. If STEER itself can't start on this device (local storage failed), say that plainly instead of
   showing a low-level error. */
export const engine = async (): Promise<ApiClient> => {
  try { return (await getMobileRuntime()).api; }
  catch { throw new Error("STEER couldn't start on this device. Close the app and open it again."); }
};

export type Load<T> = { state: 'loading' } | { state: 'ok'; data: T } | { state: 'error'; error: HonestDataError };

/* Loads when the screen comes into focus (so going back shows fresh data). */
export function useEngine<T>(fn: (api: ApiClient) => Promise<T>, deps: unknown[] = []): Load<T> & { reload: () => void } {
  const [load, setLoad] = useState<Load<T>>({ state: 'loading' });
  const seq = useRef(0);
  const key = deps.map(String).join('|'); // the screen's inputs (e.g. the selected tab); a change reloads
  const run = useCallback(() => {
    const n = ++seq.current;
    engine().then(fn).then((data) => { if (n === seq.current) setLoad({ state: 'ok', data }); })
      .catch((e: unknown) => { if (n === seq.current) setLoad({ state: 'error', error: describeDataError(e) }); });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(run);
  useEffect(() => onDataChanged(run), [run]); // STEER changed something: show it without a pull-to-refresh
  return { ...load, reload: run };
}

/* Small helper for one-off calls from buttons: resolves to the data or throws an Error with an honest message. */
export async function call<T>(fn: (api: ApiClient) => Promise<T>): Promise<T> {
  try { return await fn(await engine()); } catch (e) { throw new Error(describeDataError(e).message); }
}

export function DataView<T>({ load, what, empty, emptyWhen, children, reload, lines }: {
  load: Load<T>; what: string; reload: () => void; lines?: number;
  empty: { icon?: IconName; title: string; text?: string; action?: string; onAction?: () => void };
  emptyWhen?: (data: T) => boolean; children: (data: T) => ReactNode;
}) {
  if (load.state === 'loading') return <Skeleton lines={lines} />;
  if (load.state === 'error') {
    const k = load.error.kind;
    if (k === 'offline') return <OfflineState what={what} />;
    if (k === 'auth') return <EmptyState icon="shield" title="Sign in to STEER" text={`Sign in to see your ${what}.`} action="Sign in" onAction={() => router.push('/sign-in' as never)} />;
    return <ErrorState message={load.error.message} onRetry={reload} />;
  }
  const isEmpty = emptyWhen ? emptyWhen(load.data) : Array.isArray(load.data) && load.data.length === 0;
  return isEmpty ? <EmptyState {...empty} /> : <>{children(load.data)}</>;
}

/* Time words used across screens ("Just now", "9:41 AM", "Yesterday", "19 Nov", or future "In 2 hr"). */
export function ago(iso?: string | null): string {
  if (!iso) return '';
  const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z');
  if (Number.isNaN(t.getTime())) return '';
  const s = (Date.now() - t.getTime()) / 1000;
  if (s < 0) {
    const abs = -s;
    if (abs < 60) return 'In less than a minute';
    if (abs < 3600) return `In ${Math.floor(abs / 60)} min`;
    if (abs < 86400) return `In ${Math.floor(abs / 3600)} hr`;
    return t.toLocaleDateString([], { day: 'numeric', month: 'short' });
  }
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (t >= today) return t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (t.getTime() >= today.getTime() - 864e5) return 'Yesterday';
  return t.toLocaleDateString([], { day: 'numeric', month: 'short' });
}
export function dayGroup(iso: string): 'Today' | 'Yesterday' | 'Earlier' {
  const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z');
  if (Number.isNaN(t.getTime())) return 'Earlier';
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return t >= d ? 'Today' : t.getTime() >= d.getTime() - 864e5 ? 'Yesterday' : 'Earlier';
}
export const humanize = (t?: string | null): string => (t || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/* Layout-first loading: screens keep the image's layout whatever happens and show honest empty values ("—", 0)
   inside it. LoadNote is the one small line that says why values are missing, with Try again. */
export function dataOf<T>(load: Load<T>): T | undefined { return load.state === 'ok' ? load.data : undefined; }
export function LoadNote({ loads, reload }: { loads: Load<unknown>[]; reload: () => void }) {
  const bad = loads.find((l) => l.state === 'error') as { state: 'error'; error: HonestDataError } | undefined;
  if (!bad) return null;
  const signIn = bad.error.kind === 'auth';
  return (
    <Pressable onPress={signIn ? () => router.push('/sign-in' as never) : reload} accessibilityRole="button" accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginTop: 12, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: 'rgba(179,58,0,0.25)' }}>
      <Icon name="alert" size={18} color={color.orangeInk} />
      <Text style={[type.rowSub, { flex: 1, color: color.ink }]} numberOfLines={2}>{signIn ? 'Sign in to STEER to see your details.' : bad.error.kind === 'offline' ? 'Not connected to STEER. Showing nothing until it answers.' : bad.error.message}</Text>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: color.ink, textDecorationLine: 'underline' }}>{signIn ? 'Sign in' : 'Try again'}</Text>
    </Pressable>
  );
}
export const dash = (v: unknown): string => (v === null || v === undefined || v === '' ? '—' : String(v));
