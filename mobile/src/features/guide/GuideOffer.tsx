/* The one-time soft offer after setup: "Want a 2-minute tour?".
   Mounted once at the root; it never blocks anything (a sheet can be closed), it is asked once per account, and it
   stays quiet for the rest of the session even if it is swiped away without an answer. */
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { color as C, font, useOverlay } from '@/ui';
import { setOffer } from './progress';
import { getGuideProgressStore, useGuideProgress } from './useGuideProgress';

const TABS = ['/', '/chat', '/steer', '/shop', '/me'];

/* Asked once per app run, so a swipe-away is not followed by the same question a minute later. */
let askedThisRun = false;

export function resetGuideOfferAskedForTests(): void {
  askedThisRun = false;
}

export function GuideOffer() {
  const { progress, loaded } = useGuideProgress();
  const path = usePathname();
  const overlay = useOverlay();
  const [asked, setAsked] = useState(askedThisRun);

  useEffect(() => {
    if (!loaded || asked || progress.offer !== 'unanswered') return;
    if (!TABS.includes(path)) return;
    const t = setTimeout(() => {
      askedThisRun = true;
      setAsked(true);
      overlay.sheet('Want a 2-minute tour?', (close) => <OfferBody close={close} />);
    }, 1600);
    return () => clearTimeout(t);
  }, [loaded, asked, progress.offer, path, overlay]);

  return null;
}

function OfferBody({ close }: { close: () => void }) {
  const store = getGuideProgressStore();
  const answer = (value: 'accepted' | 'declined') => {
    store.update((p) => setOffer(p, value));
    close();
    if (value === 'accepted') router.navigate('/guide' as never);
  };
  return (
    <View>
      <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 22, color: C.ink3, marginTop: 8 }}>
        Short tours of the parts you will use: the tabs, asking STEER, your day, money and shop, people. You do the
        real taps, and every step can be skipped.
      </Text>
      <Pressable
        onPress={() => answer('accepted')}
        accessibilityRole="button"
        style={({ pressed }) => ({ minHeight: 52, borderRadius: 999, marginTop: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink, opacity: pressed ? 0.85 : 1 })}
      >
        <Text style={{ fontFamily: font.bodySemi, fontSize: 16.5, color: '#fff' }}>Take the tour</Text>
      </Pressable>
      <Pressable onPress={() => answer('declined')} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>Not now</Text>
      </Pressable>
    </View>
  );
}
