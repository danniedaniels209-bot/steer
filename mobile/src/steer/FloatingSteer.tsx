/* The STEER circle: floats over every page. Tap it to open the chat. While STEER works it glows and a small
   bubble beside it says what it is doing right now; when it finishes, the bubble shows the answer's first line.
   Drag it anywhere; it settles against the nearest side. */
import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { Animated, PanResponder, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Orb } from '@/ui/Orb';
import { BAR_SPACE, font, haptic } from '@/ui';
import { useKeyboardOpen } from '@/ui/Screen';
import { clearFinished, useLiveRun } from './liveRun';

const SIZE = 54;
/* No circle where it would be in the way or makes no sense: signing in, first open, the chat and voice themselves,
   the STEER tab (already the AI), and calls. */
const HIDE = ['/launch', '/sign-in', '/create-account', '/forgot-password', '/set-new-password', '/email-verification',
  '/server', '/first-open', '/onboarding', '/steer', '/steer/chat', '/steer/voice', '/steer/dictate', '/calls', '/kit', '/states'];
export const circleHiddenOn = (path: string) => HIDE.some((p) => path === p || (p !== '/steer' && path.startsWith(p + '/')));

const openChat = () => { haptic.tap(); clearFinished(); router.push('/steer/chat' as never); };
const spot: { saved: { x: number; y: number } | null } = { saved: null };  // where the user left it, for this app session

export function FloatingSteer() {
  const path = usePathname();
  const live = useLiveRun();
  const ins = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const kb = useKeyboardOpen();
  const start = spot.saved ?? { x: width - SIZE - 14, y: height - ins.bottom - BAR_SPACE - SIZE - 86 };
  const [pos] = useState(() => new Animated.ValueXY(start));
  const [drag] = useState(() => ({ at: start, moved: false }));  // drag bookkeeping, not shown
  const [side, setSide] = useState<'left' | 'right'>(start.x < width / 2 ? 'left' : 'right');
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderGrant: () => { drag.moved = false; },
    onPanResponderMove: (_e, g) => {
      if (Math.abs(g.dx) + Math.abs(g.dy) > 6) drag.moved = true;
      pos.setValue({ x: drag.at.x + g.dx, y: drag.at.y + g.dy });
    },
    onPanResponderRelease: (_e, g) => {
      if (!drag.moved) { openChat(); return; }
      const x = drag.at.x + g.dx + SIZE / 2 < width / 2 ? 14 : width - SIZE - 14;
      const y = Math.min(Math.max(drag.at.y + g.dy, ins.top + 70), height - ins.bottom - BAR_SPACE - SIZE - 10);
      drag.at = { x, y }; spot.saved = drag.at; setSide(x < width / 2 ? 'left' : 'right');
      Animated.spring(pos, { toValue: drag.at, useNativeDriver: false, friction: 7 }).start();
    },
  }));

  if (circleHiddenOn(path) || kb) return null;
  const now = live.busy ? (live.steps.length ? live.steps[live.steps.length - 1]!.label : 'STEER is working…') : live.finished;
  return (
    <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, transform: pos.getTranslateTransform(), zIndex: 50, elevation: 50 }}>
      <View {...pan.panHandlers} accessible accessibilityRole="button"
        accessibilityLabel={live.busy ? `STEER is working: ${now ?? ''}. Open chat` : 'Open STEER chat'}>
        <Orb size={SIZE} thinking={live.busy} />
      </View>
      {now ? (
        <Pressable onPress={openChat} accessibilityRole="button" accessibilityLiveRegion="polite"
          style={{ position: 'absolute', top: 6, [side === 'right' ? 'right' : 'left']: SIZE + 8, width: Math.min(250, width - SIZE - 48),
            borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: 'rgba(18,10,8,0.88)',
            borderWidth: 1, borderColor: 'rgba(255,120,40,0.45)' }}>
          <Text numberOfLines={2} style={{ fontFamily: font.bodyMedium, fontSize: 13.5, lineHeight: 18, color: '#fff' }}>{now}</Text>
          {!live.busy ? <Text style={{ fontFamily: font.body, fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 2 }}>Tap to see the full answer</Text> : null}
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
