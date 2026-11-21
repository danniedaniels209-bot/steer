/** Shared monochrome primitives. No screen declares raw colour or type sizes. */

import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  palette,
  radius,
  silverGradient,
  space,
  touch,
  type,
} from './theme';

type TypeVariant = keyof typeof type;

export function T({
  variant = 'body',
  style,
  children,
  ...rest
}: TextProps & { variant?: TypeVariant }) {
  return (
    <Text {...rest} style={[type[variant] as TextStyle, style]}>
      {children}
    </Text>
  );
}

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function SectionLabel({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <T variant="label" style={[styles.sectionLabel, style]}>
      {children}
    </T>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

export function SilverButton({
  label,
  onPress,
  disabled = false,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.buttonBase,
        style,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <LinearGradient
        colors={silverGradient.colors}
        locations={silverGradient.locations}
        start={silverGradient.start}
        end={silverGradient.end}
        style={styles.silverFill}
      >
        <Text style={styles.silverLabel}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
  disabled = false,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.ghost,
        style,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text style={styles.ghostLabel}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  disabled = false,
  accessibilityHint,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.chipSelected : styles.chipIdle,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text style={[styles.chipLabel, selected ? styles.chipLabelSelected : null]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  label,
  glyph,
  onPress,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
    >
      <Text style={styles.iconGlyph}>{glyph}</Text>
    </Pressable>
  );
}

/** Status is word + shape, never colour. */
export function StatusWord({ state }: { state: 'done' | 'skipped' | 'upcoming' | 'now' | 'missed' }) {
  const glyph =
    state === 'done'
      ? '■'
      : state === 'skipped'
        ? '–'
        : state === 'now'
          ? '◆'
          : state === 'missed'
            ? '▲'
            : '○';
  const word =
    state === 'done'
      ? 'Done'
      : state === 'skipped'
        ? 'Skipped'
        : state === 'now'
          ? 'Now'
          : state === 'missed'
            ? 'Missed'
            : 'Upcoming';
  return (
    <T variant="micro" style={styles.status}>
      {glyph} {word}
    </T>
  );
}

export function Notice({
  children,
  actionLabel,
  onAction,
}: {
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.notice}>
      <T variant="micro" style={styles.noticeGlyph}>
        !
      </T>
      <View style={styles.noticeBody}>
        <T variant="bodyS" style={styles.noticeText}>
          {children}
        </T>
        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={onAction}
            style={({ pressed }) => [styles.noticeAction, pressed ? styles.pressed : null]}
          >
            <Text style={styles.noticeActionLabel}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.ink },
  flex: { flex: 1 },
  scrollContent: {
    paddingHorizontal: space.lg,
    paddingBottom: space.huge,
    gap: space.xl,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    color: palette.textLow,
  },
  card: {
    backgroundColor: palette.surface1,
    borderColor: palette.line1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: space.base,
    gap: space.sm,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.line1,
    width: '100%',
  },
  buttonBase: {
    minHeight: 52,
    borderRadius: radius.pill,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  silverFill: {
    minHeight: 52,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  silverLabel: {
    fontFamily: type.label.fontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: palette.ink,
  },
  ghost: {
    minHeight: touch.min,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostLabel: {
    fontFamily: type.label.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: palette.textHi,
  },
  chip: {
    minHeight: touch.min,
    paddingHorizontal: space.base,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipIdle: {
    backgroundColor: palette.surface1,
    borderColor: palette.line1,
  },
  chipSelected: {
    backgroundColor: palette.silver,
    borderColor: palette.silver,
  },
  chipLabel: {
    fontFamily: type.label.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: palette.textMid,
  },
  chipLabelSelected: { color: palette.ink },
  iconButton: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: {
    color: palette.textHi,
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '300',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.35 },
  status: { color: palette.textLow, letterSpacing: 0.6 },
  notice: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.base,
    borderRadius: radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line2,
    backgroundColor: palette.surface1,
  },
  noticeGlyph: {
    color: palette.textHi,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    width: 12,
  },
  noticeBody: { flex: 1, gap: space.sm },
  noticeText: { color: palette.textMid },
  noticeAction: { minHeight: touch.min, justifyContent: 'center' },
  noticeActionLabel: {
    fontFamily: type.label.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: palette.textHi,
    textDecorationLine: 'underline',
  },
});
