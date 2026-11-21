/* TypingInput: a drop-in TextInput with the onboarding's typing effect, used everywhere people type.
   Single-line: the newest letter lands from the left out of a soft fade (0.34s), an orange glowing cursor blinks
   (1.1s, like the onboarding), and a light sweeps under the text each time it grows (0.5s). Passwords land as dots.
   Multi-line: the real text stays (wrapping is the system's job) with the orange cursor and the light sweep.
   Editing in the middle of the text shows the plain text and caret until the caret is back at the end.
   Reduce motion: no movement; the text simply appears. */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentRef, type Ref } from 'react';
import { Animated, Easing, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useReducedMotion } from './motion';
import { color as C } from './tokens';

const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);   // --ease in the onboarding
const POOL = 256;   // per-letter animations, reused round-robin
const TAIL = 10;    // letters drawn individually at the end (the rest are settled)
const OUTER = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'width', 'minWidth', 'maxWidth', 'margin', 'marginTop', 'marginBottom', 'marginLeft',
  'marginRight', 'marginHorizontal', 'marginVertical', 'alignSelf', 'position', 'top', 'left', 'right', 'bottom', 'zIndex'] as const;

export type TypingInputProps = TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>>; plain?: boolean };

export function TypingInput({ ref, style, value, defaultValue, onChangeText, onFocus, onBlur, onSelectionChange, multiline, secureTextEntry, plain, ...rest }: TypingInputProps) {
  const reduced = useReducedMotion();
  const [inner, setInner] = useState(defaultValue ?? '');
  const text = value ?? inner;
  const [focused, setFocused] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const [boxW, setBoxW] = useState(0);
  const [textW, setTextW] = useState(0);

  /* One animation per letter (like the onboarding): every new letter finishes its own landing even when typing
     fast. New letters are set to "not landed" in the same render they appear, so they never flash in first. */
  const [pool] = useState(() => Array.from({ length: POOL }, () => new Animated.Value(1)));
  const [seen, setSeen] = useState({ len: text.length, from: text.length, to: text.length });
  if (seen.len !== text.length) {
    const grew = text.length > seen.len && !reduced;
    if (grew) for (let i = seen.len; i < text.length; i++) pool[i % POOL]!.setValue(0);
    setSeen({ len: text.length, from: grew ? seen.len : text.length, to: text.length });
  }
  const [sweep] = useState(() => new Animated.Value(0));
  const [blink] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (seen.from >= seen.to) return;
    for (let i = seen.from; i < seen.to; i++) Animated.timing(pool[i % POOL]!, { toValue: 1, duration: 340, easing: EASE, useNativeDriver: true }).start();
    sweep.setValue(0);
    Animated.timing(sweep, { toValue: 1, duration: 500, easing: EASE, useNativeDriver: true }).start();
  }, [seen, pool, sweep]);

  useEffect(() => {
    if (!focused || reduced) { blink.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(blink, { toValue: 1, duration: 0, useNativeDriver: true }), Animated.delay(550),
      Animated.timing(blink, { toValue: 0.25, duration: 0, useNativeDriver: true }), Animated.delay(550),
    ]));
    loop.start();
    return () => loop.stop();
  }, [focused, reduced, blink]);

  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle & ViewStyle & Record<string, unknown>;
  const outer: Record<string, unknown> = {}, innerStyle: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) ((OUTER as readonly string[]).includes(k) ? outer : innerStyle)[k] = v;
  const padL = Number(flat.paddingLeft ?? flat.paddingHorizontal ?? flat.padding ?? 0);
  const padR = Number(flat.paddingRight ?? flat.paddingHorizontal ?? flat.padding ?? 0);
  const fontSize = Number(flat.fontSize ?? 16);
  const ink = (flat.color as string | undefined) ?? C.ink;
  const textStyle: TextStyle = { fontFamily: flat.fontFamily, fontSize, fontWeight: flat.fontWeight, letterSpacing: flat.letterSpacing, color: ink };

  /* the drawn-text overlay is used for single-line fields while the caret is at the end */
  const overlay = !plain && !multiline && atEnd && text.length > 0;
  const shown = secureTextEntry ? '•'.repeat(text.length) : text;
  const tailStart = Math.max(0, shown.length - TAIL);   // the last few letters may still be landing
  const head = shown.slice(0, tailStart), tail = [...shown.slice(tailStart)];
  const nb = (ch: string) => (ch === ' ' ? ' ' : ch);
  const avail = Math.max(0, boxW - padL - padR - 8);
  const shift = textW > avail ? avail - textW : 0;   // keep the end in view, like the field itself scrolls

  return (
    <View style={[outer as ViewStyle, { justifyContent: 'center' }]} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      <TextInput ref={ref} {...rest} value={value} defaultValue={value === undefined ? defaultValue : undefined} multiline={multiline} secureTextEntry={secureTextEntry}
        onChangeText={(t) => { if (value === undefined) setInner(t); onChangeText?.(t); }}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }} onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        onSelectionChange={(e) => { const s = e.nativeEvent.selection; setAtEnd(s.start === s.end && s.end >= text.length); onSelectionChange?.(e); }}
        cursorColor={C.orange} selectionColor="rgba(255,91,18,0.35)" caretHidden={overlay && focused} underlineColorAndroid="transparent"
        style={[innerStyle as TextStyle, { paddingLeft: padL, paddingRight: padR }, overlay ? { color: 'transparent', opacity: 0.011 } : null]} />
      {overlay ? (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
          style={{ position: 'absolute', left: padL, right: padR, top: 0, bottom: 0, overflow: 'hidden', justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', transform: [{ translateX: shift }] }} onLayout={(e) => setTextW(e.nativeEvent.layout.width)}>
            {head ? <Text style={textStyle} numberOfLines={1}>{head.replace(/ /g, ' ')}</Text> : null}
            {tail.map((ch, k) => {
              const a = pool[(tailStart + k) % POOL]!;
              return <Animated.Text key={tailStart + k} style={[textStyle, { opacity: a, transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] }]}>{nb(ch)}</Animated.Text>;
            })}
            {focused ? (
              <Animated.View style={{ width: 3, height: fontSize * 1.15, marginLeft: 2, borderRadius: 2, opacity: blink, shadowColor: C.orange, shadowOpacity: 0.7, shadowRadius: 6, elevation: 3, overflow: 'hidden' }}>
                <LinearGradient colors={['#FFB27A', '#FF5B12', '#B8360A']} locations={[0, 0.55, 1]} style={{ flex: 1 }} />
              </Animated.View>
            ) : null}
          </View>
        </View>
      ) : null}
      {!plain ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: padL, bottom: multiline ? 4 : 6, height: 3, borderRadius: 2,
          width: multiline ? Math.max(0, boxW - padL - padR) : Math.min(textW, avail || textW), opacity: sweep.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }) }}>
          <LinearGradient colors={['rgba(255,91,18,0)', '#FF5B12', '#FFF1DC', 'rgba(255,255,255,0)']} locations={[0, 0.55, 0.85, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
        </Animated.View>
      ) : null}
    </View>
  );
}
