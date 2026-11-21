/* STEER motion kit: small, purposeful animations in black, white and the one orange, used across the app.
   Every piece respects the phone's reduce-motion setting (it shows the final state at once) and never carries
   information by motion alone: labels and states stay readable without it. Haptics are light and only on
   deliberate, confirmed actions. */
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon } from './Icon';
import { useReducedMotion } from './motion';
import { color as C, font } from './tokens';

/* decorative drawings: hidden from screen readers (browsers take aria-hidden, phones accessible={false}) */
const SVG_HIDDEN = Platform.OS === 'web' ? ({ 'aria-hidden': true } as object) : { accessible: false };
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/* ---------- haptics (never required; fail silently where unavailable) ---------- */
export const haptic = {
  select: () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {}); },
  tap: () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  commit: () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(() => {}); },
  success: () => { if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  error: () => { if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); },
};

/* ---------- a tick drawn in one stroke ---------- */
export function DrawTick({ size = 18, color = '#fff', on = true, width = 2.6, duration = 320 }: { size?: number; color?: string; on?: boolean; width?: number; duration?: number }) {
  const reduced = useReducedMotion();
  const LEN = 22;
  const [d] = useState(() => new Animated.Value(on ? 0 : LEN));
  useEffect(() => {
    if (reduced) { d.setValue(on ? 0 : LEN); return; }
    Animated.timing(d, { toValue: on ? 0 : LEN, duration, easing: EASE, useNativeDriver: false }).start();
  }, [on, reduced, d, duration]);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...SVG_HIDDEN}>
      <AnimatedPath d="M5 12.5l4.2 4.2L19 7" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={`${LEN} ${LEN}`} strokeDashoffset={d} />
    </Svg>
  );
}

/* ---------- task check: the circle fills orange and an orange-on-white tick draws in ---------- */
export function TaskCheck({ done, onToggle, size = 28, label }: { done: boolean; onToggle: () => void; size?: number; label: string }) {
  const reduced = useReducedMotion();
  const [fill] = useState(() => new Animated.Value(done ? 1 : 0));
  useEffect(() => {
    if (reduced) { fill.setValue(done ? 1 : 0); return; }
    Animated.timing(fill, { toValue: done ? 1 : 0, duration: 220, easing: EASE, useNativeDriver: true }).start();
  }, [done, reduced, fill]);
  return (
    <Pressable onPress={() => { haptic.select(); onToggle(); }} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={label}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: done ? C.orange : C.ink3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: C.orange, opacity: fill, transform: [{ scale: fill.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }} />
        <DrawTick size={size * 0.7} on={done} />
      </View>
    </Pressable>
  );
}

/* ---------- a line drawn through text, left to right ---------- */
export function StrikeText({ done, children, style, numberOfLines }: { done: boolean; children: string; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const [p] = useState(() => new Animated.Value(done ? 1 : 0));
  useEffect(() => {
    if (reduced) { p.setValue(done ? 1 : 0); return; }
    Animated.timing(p, { toValue: done ? 1 : 0, duration: 260, easing: EASE, useNativeDriver: false }).start();
  }, [done, reduced, p]);
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Text style={[style, done ? { color: C.ink3 } : null]} numberOfLines={numberOfLines}>{children}</Text>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: '52%', height: 1.6, backgroundColor: C.ink3,
        width: p.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }} />
    </View>
  );
}

/* ---------- swipe a row: right = complete, left = delete; the buttons stay too ---------- */
export function SwipeRow({ children, onComplete, onDelete, completeLabel = 'Done', deleteLabel = 'Delete' }: {
  children: ReactNode; onComplete?: () => void; onDelete?: () => void; completeLabel?: string; deleteLabel?: string;
}) {
  const [x] = useState(() => new Animated.Value(0));
  const crossed = useRef(false);
  const latest = useRef({ onComplete, onDelete });
  useEffect(() => { latest.current = { onComplete, onDelete }; }, [onComplete, onDelete]);
  const LIMIT = 88;
  // eslint-disable-next-line react-hooks/refs -- the refs are read only inside gesture handlers, never while rendering
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderMove: (_e, g) => {
      const { onComplete: c, onDelete: d } = latest.current;
      const dx = (g.dx > 0 && !c) || (g.dx < 0 && !d) ? g.dx * 0.15 : g.dx;
      x.setValue(Math.abs(dx) > LIMIT ? Math.sign(dx) * (LIMIT + (Math.abs(dx) - LIMIT) * 0.3) : dx);   // elastic past the line
      const over = Math.abs(dx) >= LIMIT;
      if (over !== crossed.current) { crossed.current = over; if (over) haptic.commit(); }
    },
    onPanResponderRelease: (_e, g) => {
      const go = Math.abs(g.dx) >= LIMIT;
      crossed.current = false;
      Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
      const { onComplete: c, onDelete: d } = latest.current;
      if (go && g.dx > 0 && c) c();
      if (go && g.dx < 0 && d) d();
    },
    onPanResponderTerminate: () => { crossed.current = false; Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }));
  return (
    <View accessibilityActions={[...(onComplete ? [{ name: 'activate', label: completeLabel }] : []), ...(onDelete ? [{ name: 'delete', label: deleteLabel }] : [])]}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') onComplete?.(); if (e.nativeEvent.actionName === 'delete') onDelete?.(); }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22 }}>
        <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: x.interpolate({ inputRange: [0, LIMIT], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
          {onComplete ? <><Icon name="check" color={C.orange} /><Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{completeLabel}</Text></> : null}
        </Animated.View>
        <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: x.interpolate({ inputRange: [-LIMIT, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
          {onDelete ? <><Text style={{ fontFamily: font.bodySemi, color: C.orangeInk }}>{deleteLabel}</Text><Icon name="trash" color={C.orangeInk} /></> : null}
        </Animated.View>
      </View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
    </View>
  );
}

/* ---------- numbers that roll up to their value the first time they appear ---------- */
export function CountUp({ value, format = (n) => String(Math.round(n)), style, duration = 700 }: { value: number; format?: (n: number) => string; style?: StyleProp<TextStyle>; duration?: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  const still = reduced || !Number.isFinite(value);
  useEffect(() => {
    if (still) { from.current = value; return; }
    const start = Date.now(), a = from.current, b = value;
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / duration), e = 1 - Math.pow(1 - t, 3);
      setShown(a + (b - a) * e);
      if (t < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, still, duration]);
  return <Text style={style} accessibilityLabel={format(value)}>{format(still ? value : shown)}</Text>;
}

/* ---------- a row or card that fades and lifts into place when it first appears ---------- */
export function RowIn({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) { a.setValue(1); return; }
    Animated.timing(a, { toValue: 1, duration: 220, delay: Math.min(index, 6) * 40, easing: EASE, useNativeDriver: true }).start();
  }, [a, reduced, index]);
  return <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>{children}</Animated.View>;
}

/* ---------- soft rings that expand while something is ringing / waiting ---------- */
export function Rings({ size = 120, active, color = 'rgba(255,255,255,0.7)' }: { size?: number; active: boolean; color?: string }) {
  const reduced = useReducedMotion();
  const [r1] = useState(() => new Animated.Value(0));
  const [r2] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || reduced) { r1.setValue(0); r2.setValue(0); return; }
    const loop = (v: Animated.Value, delay: number) => Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true })]));
    const a = loop(r1, 0), b = loop(r2, 800);
    a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  }, [active, reduced, r1, r2]);
  const ring = (v: Animated.Value) => (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color,
      opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.8, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }] }} />
  );
  if (!active) return null;
  return <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center', width: size, height: size }}>{ring(r1)}{ring(r2)}</View>;
}

/* ---------- an icon that draws in once (empty states) ---------- */
export function DrawIn({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => { if (!reduced) Animated.timing(a, { toValue: 1, duration: 520, easing: EASE, useNativeDriver: true }).start(); }, [a, reduced]);
  return <Animated.View style={{ opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }, { rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) }] }}>{children}</Animated.View>;
}

/* ---------- a small spinner in the knob, or a drawn tick when done ---------- */
export function KnobState({ state, size = 20 }: { state: 'idle' | 'busy' | 'done'; size?: number }) {
  const reduced = useReducedMotion();
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (state !== 'busy' || reduced) return;
    const l = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => { l.stop(); spin.setValue(0); };
  }, [state, reduced, spin]);
  if (state === 'done') return <DrawTick size={size + 4} />;
  if (state === 'busy') return (
    <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} accessibilityLabel="Working">
      <Svg width={size} height={size} viewBox="0 0 24 24"><Circle cx="12" cy="12" r="9" stroke="rgba(255,255,255,0.35)" strokeWidth="2.6" fill="none" /><Path d="M12 3a9 9 0 0 1 9 9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" /></Svg>
    </Animated.View>
  );
  return <Icon name="arrow" color="#fff" size={size} />;
}

/* ---------- STEER's launch wheel: a quarter turn that settles, then a gentle sway while still loading ---------- */
export function LaunchWheel({ size = 64, loading = true }: { size?: number; loading?: boolean }) {
  const reduced = useReducedMotion();
  const [turn] = useState(() => new Animated.Value(0));
  const [sway] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { turn.setValue(1); return; }
    Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.bezier(0.22, 1.35, 0.36, 1), useNativeDriver: true }).start();
  }, [turn, reduced]);
  useEffect(() => {
    if (!loading || reduced) { sway.setValue(0); return; }
    const l = Animated.loop(Animated.sequence([
      Animated.delay(1100),
      Animated.timing(sway, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(sway, { toValue: -1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(sway, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, [loading, reduced, sway]);
  const rotate = Animated.add(turn.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }), sway.interpolate({ inputRange: [-1, 1], outputRange: [-12, 12] }))
    .interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }} accessible={false}><Icon name="wheel" size={size} strokeWidth={2.2} /></Animated.View>;
}

/* ---------- a thin orange light that runs under a label only while work is really happening ---------- */
export function LoadingStreak({ active, width = 160 }: { active: boolean; width?: number }) {
  const reduced = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || reduced) return;
    const l = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    l.start();
    return () => { l.stop(); t.setValue(0); };
  }, [active, reduced, t]);
  if (!active) return <View style={{ height: 3, width }} />;
  return (
    <View style={{ height: 3, width, overflow: 'hidden', borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.06)' }} accessibilityLabel="Loading">
      <Animated.View style={{ width: width * 0.45, height: 3, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.45, width] }) }] }}>
        <LinearGradient colors={['rgba(255,91,18,0)', C.orange, '#FFF1DC', 'rgba(255,91,18,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/* ---------- a light that moves across the STEER orb while a real request runs ---------- */
export function OrbSheen({ size, active }: { size: number; active: boolean }) {
  const reduced = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || reduced) return;
    const l = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }));
    l.start();
    return () => { l.stop(); t.setValue(0); };
  }, [active, reduced, t]);
  if (!active) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      <Animated.View style={{ position: 'absolute', top: -size * 0.2, bottom: -size * 0.2, width: size * 0.35, opacity: 0.55,
        transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.4, size] }) }, { rotate: '20deg' }] }}>
        <LinearGradient colors={['rgba(255,240,215,0)', 'rgba(255,240,215,0.9)', 'rgba(255,240,215,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/* ---------- the active tab's orange line draws in from the centre ---------- */
export function TabLine() {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => { if (!reduced) Animated.timing(a, { toValue: 1, duration: 200, easing: EASE, useNativeDriver: true }).start(); }, [a, reduced]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', bottom: -5, width: 22, height: 3, borderRadius: 2, backgroundColor: C.orange, transform: [{ scaleX: a }] }} />;
}

/* ---------- the STEER wheel in the bar turns a little each time it is tapped ---------- */
export function TurnWheel({ turns, size = 30, color: tint = '#1A0900' }: { turns: number; size?: number; color?: string }) {
  const reduced = useReducedMotion();
  const [r] = useState(() => new Animated.Value(turns));
  useEffect(() => {
    if (reduced) { r.setValue(turns); return; }
    Animated.timing(r, { toValue: turns, duration: 420, easing: Easing.bezier(0.22, 1.3, 0.36, 1), useNativeDriver: true }).start();
  }, [turns, reduced, r]);
  return <Animated.View style={{ transform: [{ rotate: r.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '60deg'] }) }] }}><Icon name="wheel" size={size} color={tint} strokeWidth={2.2} /></Animated.View>;
}

/* ---------- a decided card: shows its result with a drawn tick, then folds away ---------- */
export function Settled({ result, children, onGone }: { result?: string; children: ReactNode; onGone?: () => void }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(1));
  const goneRef = useRef(onGone);
  useEffect(() => { goneRef.current = onGone; }, [onGone]);
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => {
      if (reduced) { goneRef.current?.(); return; }
      Animated.timing(a, { toValue: 0, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => goneRef.current?.());
    }, 1100);
    return () => clearTimeout(t);
  }, [result, reduced, a]);
  return (
    <Animated.View style={{ opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
      {children}
      {result ? (
        <View accessibilityLiveRegion="polite" accessibilityLabel={result} style={{ position: 'absolute', left: 0, right: 0, top: 14, bottom: 0, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}><DrawTick size={30} color={C.orange} width={3} /></View>
          <Text style={{ fontFamily: font.head, fontSize: 18, color: C.ink }}>{result}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/* ---------- a formatted value ("₦12,500.00", "7 days", "84%") whose number rolls up the first time it shows ---------- */
const NUM = /-?\d[\d,]*(\.\d+)?/;
export function CountText({ text, style, numberOfLines }: { text: string; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const m = NUM.exec(text);
  const raw = m ? m[0] : '';
  const value = m ? Number(raw.replace(/,/g, '')) : NaN;
  const decimals = m && m[1] ? m[1].length - 1 : 0;
  const commas = raw.includes(',');
  if (!m || !Number.isFinite(value) || value === 0) return <Text style={style} numberOfLines={numberOfLines}>{text}</Text>;
  const fmt = (n: number) => {
    const fixed = n.toFixed(decimals);
    const [i = '', d] = fixed.split('.');
    const int = commas ? i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : i;
    return text.slice(0, m.index) + int + (d ? `.${d}` : '') + text.slice(m.index + raw.length);
  };
  return <CountUp value={value} format={fmt} style={style} />;
}

/* ---------- a receipt feeding up out of a printer: rises from below with a soft unroll ---------- */
export function PrintIn({ ready, children }: { ready: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (!ready || reduced) { if (reduced) a.setValue(1); return; }
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 650, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }).start();
  }, [ready, reduced, a]);
  return (
    <Animated.View style={{ opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
      transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }, { scaleY: a.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
      {children}
    </Animated.View>
  );
}

/* ---------- Today's cards rise in on the first open of each day only ---------- */
let todayShown: string | null = null;
const dayKey = () => new Date().toDateString();
export function useFirstOpenToday(): boolean {
  const [first] = useState(() => todayShown !== dayKey());
  useEffect(() => {
    todayShown = dayKey();
    void import('expo-secure-store').then((ss) => ss.setItemAsync('steer.today.shown', dayKey())).catch(() => {});
  }, []);
  return first;
}
/** Call once at app start so a cold launch later the same day does not replay the rise. */
export async function loadTodayShown(): Promise<void> {
  try { const ss = await import('expo-secure-store'); todayShown = (await ss.getItemAsync('steer.today.shown')) ?? null; } catch { /* first run */ }
}

/* ---------- the STEER wheel turning steadily while a real refresh runs ---------- */
export function SpinWheel({ size = 26 }: { size?: number }) {
  const reduced = useReducedMotion();
  const [r] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const l = Animated.loop(Animated.timing(r, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [r, reduced]);
  return <Animated.View style={{ transform: [{ rotate: r.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}><Icon name="wheel" size={size} strokeWidth={2.2} /></Animated.View>;
}
