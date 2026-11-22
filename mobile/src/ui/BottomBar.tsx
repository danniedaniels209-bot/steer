/* The bottom bar from the final images: a floating black pill, Today · Chat · STEER · Shop · Me, with the raised
   orange STEER disc in the middle carrying the real "needs your OK" count. Used as the tab bar of src/app/(tabs). */
import { router } from 'expo-router';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFeatureFlag } from '@/features/flags';
import { TipTarget } from './Guide';
import { useKeyboardOpen } from './Screen';
import { TabLine, TurnWheel, haptic } from './Animations';
import { useAdminMode } from '@/me/adminMode';
import { usePendingCount } from '@/features/approvals/pending';
import { Icon, type IconName } from './Icon';
import { color as C, font, knobGradient } from './tokens';

/* The part of the tab bar props this bar uses (structural, so it fits expo-router's Tabs tabBar). */
type BottomTabBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  navigateToTab: (routeKey: string) => void;
};

/* screens inside the tab group that are not tabs themselves light the tab they belong to */
const PARENT: Record<string, string> = { approvals: 'steer', 'steer/job/[id]': 'steer', 'steer/dictate': 'steer', alerts: 'index', activity: 'index', 'code/index': 'index', 'me/devices/index': 'me', 'me/routines/index': 'me', 'me/night': 'me', 'me/admin/index': 'me', 'me/admin/releases': 'me', 'care/index': 'me', 'care/insights': 'me' };

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Today', icon: 'today' },
  chat: { label: 'Chat', icon: 'chat' },
  steer: { label: 'STEER', icon: 'wheel' },
  shop: { label: 'Shop', icon: 'bag' },
  me: { label: 'Me', icon: 'me' },
};

/** `reselect`: tapping the lit section still goes to its main screen (used by the app-wide bar on sub-screens). */
export function BottomBar({ state, emitter, navigateToTab, needs: needsProp = 0, reselect = false }: BottomTabBarProps & { needs?: number; reselect?: boolean }) {
  const shopEnabled = useFeatureFlag('shop');
  const ins = useSafeAreaInsets();
  const pending = usePendingCount();
  const needs = needsProp || pending;
  const typing = useKeyboardOpen();
  const { active: adminMode } = useAdminMode();
  const activeName = state.routes[state.index]?.name ?? '';
  const lit = PARENT[activeName] ?? activeName;
  const [spins, setSpins] = useState(0);
  if (typing || adminMode) return null;  // hidden while the keyboard is open, so the text box sits right above it
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: ins.bottom * 0.5 + 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', minHeight: 68, borderRadius: 34, paddingHorizontal: 4, paddingVertical: 8, backgroundColor: C.bar }}>
        {state.routes.map((route) => {
          const t = TABS[route.name];
          if (!t) return null;
          if (route.name === 'shop' && !shopEnabled) return null;
          const on = route.name === lit;
          const press = () => {
            haptic.tap();
            if (route.name === 'steer') setSpins((n) => n + 1);
            // The badge says something needs your OK: the button takes you straight to it.
            if (route.name === 'steer' && needs > 0) { router.push('/approvals' as never); return; }
            const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if ((reselect || activeName !== route.name) && !e.defaultPrevented) navigateToTab(route.key);
          };
          if (route.name === 'steer') {
            const label = needs ? `STEER, ${needs} ${needs === 1 ? 'needs' : 'need'} your OK. Opens Decisions` : 'STEER';
            return (
              <TipTarget key={route.key} tip={{ key: 'nav-steer', title: 'Ask STEER anything', text: 'Tap here to ask for anything. When something needs your OK, a number shows here first.' }} style={{ flex: 1, alignItems: 'center' }}>
                <Pressable onPress={press} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={{ alignItems: 'center', minHeight: 50, justifyContent: 'flex-end', width: '100%' }}>
                  <LinearGradient colors={knobGradient} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }}
                    style={{ position: 'absolute', bottom: 24, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: C.bar }}>
                    <TurnWheel turns={spins} />
                    {needs ? <View style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.orange, borderWidth: 2, borderColor: C.bar, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: font.bodyBold, fontSize: 11, color: '#1A0900' }}>{needs}</Text></View> : null}
                  </LinearGradient>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: on ? '#fff' : 'rgba(255,255,255,0.72)' }}>STEER</Text>
                  {on ? <TabLine /> : null}
                </Pressable>
              </TipTarget>
            );
          }
          return (
            <Pressable key={route.key} onPress={press} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 50 }}>
              <Icon name={t.icon} color={on ? '#fff' : 'rgba(255,255,255,0.72)'} />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: on ? '#fff' : 'rgba(255,255,255,0.72)' }}>{t.label}</Text>
              {on ? <TabLine /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
