/* The primary action: wide black pill, label (+ optional small second line), round orange knob with an arrow.
   One per screen, low within thumb reach. A short orange streak runs across it on press. */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { KnobState, haptic } from './Animations';
import { useReducedMotion } from './motion';
import { color as C, knobGradient, radius, type } from './tokens';

export function GoButton({ label, sub, onPress, disabled, light, accessibilityHint, shine }: {
  /** When onPress returns a promise, the knob shows a spinner until it settles, then a drawn tick if it succeeded. */
  label: string; sub?: string; onPress: () => unknown; disabled?: boolean; light?: boolean; accessibilityHint?: string;
  /** Onboarding: a soft light band sweeps across the orange knob every 2.6s (the approved onboarding's knob). */
  shine?: boolean;
}) {
  const reduced = useReducedMotion();
  const [streak] = useState(() => new Animated.Value(0));
  const [band] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!shine || reduced) return;
    const loop = Animated.loop(Animated.timing(band, { toValue: 1, duration: 2600, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [shine, reduced, band]);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (state !== 'done') return;
    const t = setTimeout(() => setState('idle'), 1300);
    return () => clearTimeout(t);
  }, [state]);
  const press = () => {
    if (state === 'busy') return;
    if (!reduced) {
      streak.setValue(0);
      Animated.timing(streak, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    const r = onPress();
    if (r && typeof (r as Promise<unknown>).then === 'function') {
      setState('busy');
      (r as Promise<unknown>).then(() => { haptic.success(); setState('done'); }, () => setState('idle'));
    }
  };
  const x = streak.interpolate({ inputRange: [0, 1], outputRange: [-120, 420] });
  return (
    <Pressable onPress={press} disabled={disabled} accessibilityRole="button" accessibilityLabel={sub ? `${label}. ${sub}` : label}
      accessibilityHint={accessibilityHint} accessibilityState={{ disabled: !!disabled, busy: state === 'busy' }}
      onPressIn={() => setNudge(true)} onPressOut={() => setNudge(false)}
      style={({ pressed }) => [s.go, light && s.light, disabled && { opacity: 0.45 }, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.button, { color: light ? C.ink : '#fff' }]} numberOfLines={1}>{label}</Text>
        {sub ? <Text style={[s.sub, { color: light ? C.ink3 : 'rgba(255,255,255,0.65)' }]} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <LinearGradient colors={knobGradient} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }} style={[s.knob, nudge ? { transform: [{ translateX: 3 }] } : null]}>
        {shine ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 24, overflow: 'hidden', alignItems: 'center' }]}>
            <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, width: 26, opacity: 0.8,
              transform: [{ translateX: band.interpolate({ inputRange: [0, 1], outputRange: [-40, 40] }) }, { skewX: '-18deg' }] }}>
              <LinearGradient colors={['rgba(255,240,215,0)', 'rgba(255,240,215,0.85)', 'rgba(255,240,215,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
            </Animated.View>
          </View>
        ) : null}
        <KnobState state={state} size={20} />
      </LinearGradient>
      <Animated.View pointerEvents="none" style={[s.streak, { opacity: streak.interpolate({ inputRange: [0, 0.9, 1], outputRange: [1, 1, 0] }), transform: [{ translateX: x }] }]} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  go: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, paddingLeft: 22, paddingRight: 8, borderRadius: radius.pill, backgroundColor: C.ink, overflow: 'hidden' },
  light: { backgroundColor: 'rgba(255,255,255,0.94)' },
  sub: { fontFamily: 'Inter_500Medium', fontSize: 13, marginTop: 2 },
  knob: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', shadowColor: C.orange, shadowOpacity: 0.55, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  streak: { position: 'absolute', top: '50%', left: 0, width: 110, height: 2, marginTop: -1, backgroundColor: C.orange },
});
