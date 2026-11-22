/* Frosted surfaces: cards on photos, round icon buttons, rows inside cards, chips. */
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { haptic } from './Animations';
import { Icon, type IconName } from './Icon';
import { color as C, radius, TAP, type } from './tokens';

/* iOS and web blur the photo behind; Android uses a slightly stronger white tint (blur there needs a target view). */
export function Glass({ children, style, strong, dark, radius: r = radius.card }: {
  children?: ReactNode; style?: StyleProp<ViewStyle>; strong?: boolean; dark?: boolean; radius?: number;
}) {
  const tint = dark ? C.darkGlass : strong ? C.glassStrong : C.glass;
  /* layout (padding, alignment, gaps, direction) belongs to the content layer; size and margins to the frame */
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle & Record<string, unknown>;
  const inner: Record<string, unknown> = {}, outer: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (/^(padding|align|justify|gap|rowGap|columnGap|flexDirection|flexWrap)/.test(k) ? inner : outer)[k] = v;
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', borderWidth: 1.5, borderColor: dark ? C.darkLine : C.glassLine }, outer as ViewStyle]}>
      {Platform.OS !== 'android' && <BlurView intensity={dark ? 30 : 24} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'android' ? (dark ? 'rgba(16,12,10,0.72)' : 'rgba(255,255,255,0.74)') : tint }]} />
      {/* content sits in its own layer above the blur, so the blur never softens text or icons */}
      <View style={[{ zIndex: 1, flexGrow: 1 }, inner as ViewStyle]}>{children}</View>
    </View>
  );
}

/* A frosted card with an optional small heading ("Run details", "Projects"...). */
export function Card({ title, children, style }: { title?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Glass strong style={[{ marginTop: 12, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6 }, style]}>
      {title ? <Text style={[type.rowTitle, { fontSize: 15, marginBottom: 4, marginHorizontal: 2 }]}>{title}</Text> : null}
      {children}
    </Glass>
  );
}

/* Icon row: icon tile, title, one line under it, optional value or right control, chevron when it goes somewhere. */
export function Row({ icon, title, sub, value, right, onPress, first, accessibilityHint }: {
  icon: IconName; title: string; sub?: string; value?: string; right?: ReactNode; onPress?: () => void; first?: boolean; accessibilityHint?: string;
}) {
  const body = (
    <View style={[s.row, !first && s.rowLine]}>
      <View style={s.rowIcon}><Icon name={icon} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.rowTitle} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={type.rowSub} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right}
      {value ? <Text style={[type.rowSub, { fontFamily: 'Inter_600SemiBold' }]}>{value}</Text> : null}
      {onPress && !right ? <Icon name="chev" size={18} color={C.ink3} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${title}, ${sub}` : title} accessibilityHint={accessibilityHint}
      style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }]}>
      {body}
    </Pressable>
  );
}

/* Round frosted icon button (back, menu, settings). */
export function IconButton({ icon, label, onPress, dark }: { icon: IconName; label: string; onPress: () => void; dark?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.92 : 1 }] })}>
      <Glass dark={dark} radius={TAP / 2} style={{ width: TAP, height: TAP }}>
        <View style={{ width: TAP - 3, height: TAP - 3, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} color={dark ? '#fff' : C.ink} />
        </View>
      </Glass>
    </Pressable>
  );
}

/* Chips: selected = filled black. Inside a card they wrap; elsewhere pass `scroll` to the parent. */
export function Chip({ label, selected, onPress, disabled }: { label: string; selected?: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (!selected) haptic.select();
        onPress();
      }}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      style={({ pressed }) => [s.chip, selected && s.chipOn, disabled && { opacity: 0.45 }, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <Text style={[type.chip, { color: selected ? '#fff' : C.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>{children}</View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8, paddingHorizontal: 2 },
  rowLine: { borderTopWidth: 1, borderTopColor: C.hairline },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.78)' },
  chip: { minHeight: 48, minWidth: 48, paddingHorizontal: 15, borderRadius: radius.pill, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
});
