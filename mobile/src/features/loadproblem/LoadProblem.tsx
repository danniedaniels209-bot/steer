/* When a page cannot load its data, say so at the top instead of letting the page look empty ("No orders yet"
   when really the internet is off). Pages call reportLoadError from their load's catch. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { describeDataError } from '@/api/shop';
import { Glass } from '@/ui/Glass';
import { color as C, font } from '@/ui/tokens';

let problem: { text: string; at: number } | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const read = () => problem;

/** Use as `.catch(reportLoadError)` on a page's data load. */
export function reportLoadError(e: unknown): void {
  const text = describeDataError(e).message;
  if (problem && problem.text === text && Date.now() - problem.at < 4000) return;  // several loads failing at once
  problem = { text, at: Date.now() };
  listeners.forEach((l) => l());
}
export function clearLoadError(): void { problem = null; listeners.forEach((l) => l()); }

export function LoadProblemBanner() {
  const ins = useSafeAreaInsets();
  const p = useSyncExternalStore(subscribe, read, read);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!p) return;
    const t = setTimeout(() => { if (problem === p) clearLoadError(); else tick((n) => n + 1); }, 7000);
    return () => clearTimeout(t);
  }, [p]);
  if (!p) return null;
  return (
    <Pressable onPress={clearLoadError} accessibilityRole="alert" accessibilityLabel={`Could not load. ${p.text}`}
      style={{ position: 'absolute', top: ins.top + 6, left: 16, right: 16, zIndex: 899 }}>
      <Glass strong radius={18} style={{ paddingVertical: 10, paddingHorizontal: 14, gap: 3, borderWidth: 1, borderColor: 'rgba(255,91,18,0.45)' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>{'Could not load everything on this page'}</Text>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: C.ink3 }}>{p.text} Pull down or come back to try again.</Text>
      </Glass>
    </Pressable>
  );
}
