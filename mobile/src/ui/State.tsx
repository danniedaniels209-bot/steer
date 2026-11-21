/* Honest states: loading skeleton, empty (one sentence + one action), not connected, real error with Try again.
   Nothing here is ever made up: screens show these instead of sample records. */
import { useEffect, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { DrawIn } from './Animations';
import { Glass } from './Glass';
import { GoButton } from './GoButton';
import { Icon, type IconName } from './Icon';
import { useReducedMotion } from './motion';
import { color as C, font, type } from './tokens';

export function EmptyState({ icon = 'spark', title, text, action, onAction }: { icon?: IconName; title: string; text?: string; action?: string; onAction?: () => void }) {
  return (
    <Glass strong style={{ marginTop: 16, alignItems: 'center', paddingVertical: 28, paddingHorizontal: 22, gap: 10 }} radius={26}>
<DrawIn>
      <View accessibilityRole="summary" style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1.5, borderColor: 'rgba(255,91,18,0.45)' }}>
        <Icon name={icon} />
      </View></DrawIn>
      <Text style={{ fontFamily: font.head, fontSize: 18, color: C.ink, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={[type.body, { textAlign: 'center', maxWidth: 290 }]}>{text}</Text> : null}
      {action && onAction ? <View style={{ alignSelf: 'stretch', marginTop: 8 }}><GoButton label={action} onPress={onAction} /></View> : null}
    </Glass>
  );
}

export function OfflineState({ what }: { what: string }) {
  return <EmptyState icon="shield" title="Not connected to STEER" text={`Connect to the internet or your STEER server to see your ${what}. Nothing here is made up.`} />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <EmptyState icon="alert" title="Couldn't load this" text={message} action="Try again" onAction={onRetry} />;
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.5, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [a, reduced]);
  return (
    <Glass strong style={{ marginTop: 16, padding: 22, gap: 12 }} radius={26}>
      <View accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }}>
        {Array.from({ length: lines }, (_, i) => (
          <Animated.View key={i} style={{ height: 14, borderRadius: 8, width: `${92 - i * 14}%`, marginTop: i ? 12 : 0, backgroundColor: 'rgba(0,0,0,0.09)', opacity: a }} />
        ))}
      </View>
    </Glass>
  );
}

/* Cards lift in with a short stagger. */
export function Lift({ i = 0, still = false, children }: { i?: number; still?: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion() || still;
  const [a] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) { a.setValue(1); return; }
    Animated.timing(a, { toValue: 1, duration: 500, delay: i * 60, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [a, i, reduced]);
  return <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>;
}
