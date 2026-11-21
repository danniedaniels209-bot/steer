/* Two-tone headline that falls into place letter by letter with a small bounce (black first line, grey second).
   Screen readers get the whole sentence once; reduce motion shows it settled. */
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { motion, useReducedMotion } from './motion';
import { color as C, type } from './tokens';

type Tone = 'k' | 'g' | 'w' | 'w2';
const TONE: Record<Tone, string> = { k: C.ink, g: C.grey, w: '#fff', w2: 'rgba(255,255,255,0.62)' };

export function Headline({ lines, size = 'xl', inline, center }: { lines: [string, Tone][]; size?: 'xl' | 'l' | 'm'; inline?: boolean; center?: boolean }) {
  const reduced = useReducedMotion();
  const st = size === 'xl' ? type.headlineXL : size === 'l' ? type.headlineL : type.headlineM;
  const letters = useMemo(() => lines.flatMap(([t]) => [...t]).length, [lines]);
  const [anims] = useState(() => Array.from({ length: letters }, () => new Animated.Value(0)));
  useEffect(() => {
    if (reduced) { anims.forEach((a) => a.setValue(1)); return; }
    Animated.stagger(motion.letterStagger, anims.map((a) =>
      Animated.timing(a, { toValue: 1, duration: 700, easing: Easing.bezier(0.22, 1.45, 0.36, 1), useNativeDriver: true }))).start();
  }, [reduced, anims]);
  let k = 0;
  const label = lines.map(([t]) => t).join(' ');
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={label} style={inline ? { flexDirection: 'row', flexWrap: 'wrap' } : undefined}>
      {lines.map(([t, tone], li) => (
        <View key={li} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: center ? 'center' : 'flex-start', marginLeft: inline && li ? st.fontSize * 0.22 : 0 }} importantForAccessibility="no-hide-descendants">
          {t.split(' ').map((word, wi) => (
            <View key={wi} style={{ flexDirection: 'row', marginRight: st.fontSize * 0.22 }}>
              {[...word].map((ch) => {
                const a = anims[k++] ?? new Animated.Value(1);
                const i = k;
                const rot = a.interpolate({ inputRange: [0, 1], outputRange: [`${(i % 2 ? 1 : -1) * (4 + ((i * 7) % 9))}deg`, '0deg'] });
                return (
                  <Animated.Text key={i} style={[st, { color: TONE[tone], opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-st.fontSize * 1.3, 0] }) }, { rotate: rot }] }]}>
                    {ch}
                  </Animated.Text>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/* Supporting line under a headline. */
export function Sub({ children, dark }: { children: string; dark?: boolean }) {
  return <Text style={[type.body, { marginTop: 10, color: dark ? C.onDark2 : C.ink3 }]}>{children}</Text>;
}
