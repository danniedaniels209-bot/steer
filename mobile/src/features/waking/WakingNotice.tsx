/* The free STEER server sleeps after 15 quiet minutes and takes up to about a minute to wake. While the app
   waits for it, say so plainly at the top of every screen instead of leaving a silent wait. */
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMobileRuntime } from '@/runtime';
import { LoadingStreak } from '@/ui/Animations';
import { Glass } from '@/ui/Glass';
import { color as C, font } from '@/ui/tokens';

export function WakingNotice() {
  const ins = useSafeAreaInsets();
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    let stop: (() => void) | undefined, alive = true;
    void getMobileRuntime().then((rt) => {
      if (!alive) return;
      setWaking(rt.api.waking);
      stop = rt.api.subscribeWaking(setWaking);
    }).catch(() => {});
    return () => { alive = false; stop?.(); };
  }, []);
  if (!waking) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: ins.top + 6, left: 16, right: 16, zIndex: 900 }}
      accessibilityLiveRegion="polite" accessibilityLabel="Waking the STEER server. This can take up to a minute.">
      <Glass strong radius={18} style={{ paddingVertical: 10, paddingHorizontal: 14, gap: 6 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>Waking the STEER server</Text>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: C.ink3 }}>This can take up to a minute after a quiet spell. Your request will go through.</Text>
        <LoadingStreak active width={180} />
      </Glass>
    </View>
  );
}
