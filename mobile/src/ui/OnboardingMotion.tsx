/* The approved onboarding's motion, ported from docs/design/onboarding (onboarding.css / onboarding.js):
   - TypedName: each typed letter lands from the left out of a soft blur (0.34s), an orange glowing cursor blinks
     (1.1s), and a light sweeps under the name every time it grows (0.5s).
   - PageStreak: a light streak runs across the screen when the step changes (0.55s).
   - RiseIn: the line under a headline rises in once the letters have landed.
   - Wordmark: the giant "steer" lands last, heavier and slower (70ms between letters).
   All of it settles instantly when the phone asks for reduced motion. */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from './motion';
import { color as C, font } from './tokens';

const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);       // --ease in the prototype
const BOUNCE = Easing.bezier(0.22, 1.45, 0.36, 1);  // the landing overshoot
const MAX = 30;

/* ---------- TypedName ---------- */
export function TypedName({ value, onChange, placeholder = 'Your name', label = 'First name or nickname', onSubmit }: {
  value: string; onChange: (v: string) => void; placeholder?: string; label?: string; onSubmit?: () => void;
}) {
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [letters] = useState(() => Array.from({ length: MAX }, () => new Animated.Value(1)));
  const [blink] = useState(() => new Animated.Value(1));
  const [sweep] = useState(() => new Animated.Value(0));
  const [textW, setTextW] = useState(0);
  const prev = useRef(value.length);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  /* new letters land; a light sweeps under the name */
  useEffect(() => {
    const was = prev.current;
    prev.current = value.length;
    if (reduced || value.length <= was) return;
    for (let i = was; i < Math.min(value.length, MAX); i++) {
      letters[i]!.setValue(0);
      Animated.timing(letters[i]!, { toValue: 1, duration: 340, easing: EASE, useNativeDriver: true }).start();
    }
    sweep.setValue(0);
    Animated.timing(sweep, { toValue: 1, duration: 500, easing: EASE, useNativeDriver: true }).start();
  }, [value, reduced, letters, sweep]);

  /* the cursor blinks (steps, like the prototype) while the field has focus */
  useEffect(() => {
    if (!focused || reduced) { blink.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(blink, { toValue: 1, duration: 0, useNativeDriver: true }), Animated.delay(550),
      Animated.timing(blink, { toValue: 0.25, duration: 0, useNativeDriver: true }), Animated.delay(550),
    ]));
    loop.start();
    return () => loop.stop();
  }, [focused, reduced, blink]);

  const size = 30;
  const cursor = (
    <Animated.View style={{ width: 4, height: size * 0.9, marginHorizontal: 3, borderRadius: 3, opacity: focused ? blink : 0,
      shadowColor: C.orange, shadowOpacity: 0.7, shadowRadius: 8, elevation: 4, overflow: 'hidden' }}>
      <LinearGradient colors={['#FFB27A', '#FF5B12', '#B8360A']} locations={[0, 0.55, 1]} style={{ flex: 1 }} />
    </Animated.View>
  );
  return (
    <Pressable onPress={() => input.current?.focus()} accessible={false}
      style={{ minHeight: 76, borderRadius: 24, paddingHorizontal: 20, justifyContent: 'center', overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1.5, borderColor: focused ? 'rgba(255,91,18,0.55)' : 'rgba(255,255,255,0.9)',
        shadowColor: focused ? C.orange : '#000', shadowOpacity: focused ? 0.25 : 0.08, shadowRadius: 14, elevation: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        {value ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }} onLayout={(e) => setTextW(e.nativeEvent.layout.width)}>
            {[...value].map((ch, i) => {
              const a = letters[Math.min(i, MAX - 1)]!;
              return (
                <Animated.Text key={i} style={{ fontFamily: font.head, fontSize: size, letterSpacing: -0.9, color: C.ink,
                  opacity: a, transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] }}>{ch === ' ' ? ' ' : ch}</Animated.Text>
              );
            })}
          </View>
        ) : null}
        {cursor}
        {!value ? <Text style={{ fontFamily: font.bodyMedium, fontSize: size, letterSpacing: -0.9, color: '#8A8A8A' }}>{placeholder}</Text> : null}
      </View>
      {/* light sweeping under the name as it grows */}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 20, bottom: 14, height: 4, width: Math.max(textW, 0), borderRadius: 3,
        opacity: sweep.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }) }}>
        <LinearGradient colors={['rgba(255,91,18,0)', '#FF5B12', '#FFF1DC', 'rgba(255,255,255,0)']} locations={[0, 0.55, 0.85, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
      {/* the real input is tiny and invisible (it takes the typing; tapping the field focuses it). Drawn letters show instead. */}
      <TextInput ref={input} value={value} onChangeText={(t) => onChange(t.slice(0, MAX))} maxLength={MAX}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onSubmitEditing={onSubmit}
        autoCapitalize="words" autoCorrect={false} autoComplete="off" importantForAutofill="no" textContentType="none" returnKeyType="done"
        caretHidden selectionColor="transparent" accessibilityLabel={label}
        underlineColorAndroid="transparent"
        style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, padding: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 1, opacity: 0 }} />
    </Pressable>
  );
}

/* ---------- PageStreak ---------- */
export function PageStreak({ trigger }: { trigger: string }) {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [t] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) return;
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 550, easing: EASE, useNativeDriver: true }).start();
  }, [trigger, reduced, t]);
  const w = width * 0.6;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: height * 0.72, left: 0, width: w, height: Math.max(8, width * 22 / 852), zIndex: 20,
      opacity: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
      transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-w, width * 1.1] }) }] }}>
      <LinearGradient colors={['rgba(255,90,20,0)', '#FF5B12', '#FFF1DC', '#FF7A2A', 'rgba(255,90,20,0)']} locations={[0, 0.4, 0.62, 0.75, 1]}
        start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1, borderRadius: 999 }} />
    </Animated.View>
  );
}

/* ---------- RiseIn ---------- */
export function RiseIn({ delay = 0, children }: { delay?: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { a.setValue(1); return; }
    a.setValue(0);
    const anim = Animated.timing(a, { toValue: 1, duration: 550, delay, easing: EASE, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [a, delay, reduced]);
  return <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>;
}

/* Delay that lets a headline's letters land first (140ms start + 26ms per letter + 250ms). */
export const afterHeadline = (lines: [string, unknown][]) => 140 + lines.reduce((n, [t]) => n + t.replace(/\s/g, '').length, 0) * 24 + 250;

/* ---------- Wordmark ---------- */
export function Wordmark({ text = 'steer', delay = 0 }: { text?: string; delay?: number }) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const chars = [...text];
  const [vals] = useState(() => chars.map(() => new Animated.Value(0)));
  useEffect(() => {
    if (reduced) { vals.forEach((v) => v.setValue(1)); return; }
    vals.forEach((v) => v.setValue(0));
    const anim = Animated.stagger(70, vals.map((v) => Animated.timing(v, { toValue: 1, duration: 760, easing: BOUNCE, useNativeDriver: true })));
    const t = setTimeout(() => anim.start(), delay);
    return () => { clearTimeout(t); anim.stop(); };
  }, [reduced, vals, delay]);
  const size = width * 0.37;
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: width * 0.05, bottom: -size * 0.24, flexDirection: 'row' }}>
      {chars.map((ch, i) => (
        <Animated.Text key={i} style={{ fontFamily: font.headBold, fontSize: size, lineHeight: size * 1.05, letterSpacing: -size * 0.06, color: '#fff',
          opacity: vals[i], transform: [{ translateY: vals[i]!.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.9, 0] }) },
            { rotate: vals[i]!.interpolate({ inputRange: [0, 1], outputRange: [`${i % 2 ? 6 : -6}deg`, '0deg'] }) }] }}>{ch}</Animated.Text>
      ))}
    </View>
  );
}

/* ---------- step change: content slides in a little and fades, like .step in the prototype ---------- */
export function StepIn({ step, children }: { step: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) return;
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 420, easing: EASE, useNativeDriver: true }).start();
  }, [step, reduced, a]);
  return <Animated.View style={{ flex: 1, opacity: a, transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>{children}</Animated.View>;
}
