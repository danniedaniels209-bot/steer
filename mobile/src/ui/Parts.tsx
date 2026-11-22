/* Page parts used across the settings, people, email and care screens (from screens-final):
   big title rows, section labels, status pills, small pill buttons, frosted row cards and stat tiles. */
import { goUp } from './navState';
import { CountText } from './Animations';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Glass, IconButton } from './Glass';
import { SearchButton, SectionEyebrow } from './HeaderBits';
import { Icon, type IconName } from './Icon';
import { color as C, font, type } from './tokens';

const ICON_NAMES: Record<string, string> = { dots: 'More options', mail: 'Email', phone: 'Call', close: 'Clear', send: 'Send', user: 'Contacts', refresh: 'Refresh', search: 'Search' };

const goBack = (to?: string) => () => goUp(to);

/* Back button + large one-line title in the same row (Notifications, Security, Contacts, Edit profile). */
export function BigTop({ title, backTo, right, sub }: { title: string; backTo?: string; right?: ReactNode; sub?: string }) {
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 }}>
        <IconButton icon="back" label="Back" onPress={goBack(backTo)} />
        <View style={{ flexShrink: 0 }}>
          <SectionEyebrow title={title} />
          <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: font.headBold, fontSize: right ? 27 : 31, letterSpacing: -0.8, color: C.ink }}>{title}</Text>
        </View>
        <View style={{ flex: 1 }} />
        {right ? <View style={{ flexShrink: 1 }}>{right}</View> : <SearchButton />}
      </View>
      {sub ? <Text style={[type.body, { marginTop: 2, marginLeft: 6 }]}>{sub}</Text> : null}
    </View>
  );
}

/* Back (or a labelled back pill such as "Connected services") on its own row, then a large title and sub below. */
export function BackTitle({ title, sub, backTo, backLabel, right }: { title: string; sub?: string; backTo?: string; backLabel?: string; right?: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56 }}>
        {backLabel ? (
          <Pressable onPress={goBack(backTo)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Back to ${backLabel}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.82)' }}>
            <Icon name="back" size={18} /><Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>{backLabel}</Text>
          </Pressable>
        ) : <IconButton icon="back" label="Back" onPress={goBack(backTo)} />}
        <View style={{ flex: 1 }} />{right ?? <SearchButton />}
      </View>
      <View style={{ marginTop: 14, marginLeft: 6 }}><SectionEyebrow title={title} /></View>
      <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 34, lineHeight: 38, letterSpacing: -1, color: C.ink, marginLeft: 6 }}>{title}</Text>
      {sub ? <Text style={[type.body, { marginTop: 6, marginLeft: 6 }]}>{sub}</Text> : null}
    </View>
  );
}

export function SectionLabel({ children, right }: { children: string; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 22, marginBottom: 2, gap: 10 }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 16, letterSpacing: 0.4, textTransform: 'uppercase', color: C.ink }}>{children}</Text>
      {right ? <Text style={[type.rowSub, { flex: 1, textAlign: 'right', fontSize: 12 }]}>{right}</Text> : null}
    </View>
  );
}

/* Status pill: dot + label. on = orange dot, ok = green, off = grey, bad = orange ink. solid = filled orange. */
export function Pill({ label, tone = 'off', solid }: { label: string; tone?: 'on' | 'ok' | 'off' | 'bad'; solid?: boolean }) {
  const dot = tone === 'on' ? C.orange : tone === 'ok' ? '#2E9B4F' : tone === 'bad' ? C.orangeInk : '#9A9A9A';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, minHeight: 28, borderRadius: 999, backgroundColor: solid ? C.orange : tone === 'ok' ? 'rgba(46,155,79,0.12)' : 'rgba(255,255,255,0.9)' }}>
      {solid ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}
      <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: solid ? '#fff' : tone === 'ok' ? '#1F6E37' : C.ink }}>{label}</Text>
    </View>
  );
}

/* WCAG 1.4.1 non-colour overdue indicator: alert icon + "Overdue" text chip + high-contrast orangeInk colour. */
export function OverdueChip({ label = 'Overdue' }: { label?: string }) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        minHeight: 26,
        borderRadius: 999,
        backgroundColor: 'rgba(255,91,18,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,91,18,0.38)',
      }}
    >
      <Icon name="alert" size={13} color={C.orangeInk} />
      <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: C.orangeInk }}>{label}</Text>
    </View>
  );
}

/* Small pill button: outline (default), dark, orange or danger. */
export function SmallButton({ label, icon, onPress, tone = 'outline', disabled, name }: { label: string; icon?: IconName; onPress: () => void; tone?: 'outline' | 'dark' | 'orange' | 'danger'; disabled?: boolean; name?: string }) {
  const bg = tone === 'dark' ? C.ink : tone === 'orange' ? C.orange : tone === 'danger' ? 'rgba(255,91,18,0.12)' : 'rgba(255,255,255,0.9)';
  const fg = tone === 'dark' || tone === 'orange' ? '#fff' : tone === 'danger' ? C.orangeInk : C.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={4} accessibilityRole="button" accessibilityState={{ disabled }} accessibilityLabel={label || name || ICON_NAMES[icon ?? ''] || 'More'}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, minWidth: 48, paddingHorizontal: label ? 14 : 10, borderRadius: 999, backgroundColor: bg, borderWidth: tone === 'outline' ? 1 : 0, borderColor: 'rgba(0,0,0,0.1)', opacity: disabled ? 0.45 : 1 }}>
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: fg }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/* Frosted row card: icon, title/sub, optional right content, optional press (arrow). */
export function RowCard({ icon, title, sub, right, onPress, highlight, big, dark }: { icon: IconName; title: string; sub?: string; right?: ReactNode; onPress?: () => void; highlight?: boolean; big?: boolean; dark?: boolean }) {
  const ink = dark ? '#fff' : C.ink;
  const body = (
    <Glass strong={!dark} dark={dark} radius={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: big ? 76 : 64, paddingHorizontal: 16, paddingVertical: 10, marginTop: 10,
      borderWidth: highlight ? 1.5 : 0, borderColor: highlight ? C.orange : 'transparent' }}>
      <Icon name={icon} size={24} color={ink} />
      <View style={{ flex: 1 }}>
        <Text style={[type.rowTitle, { color: ink }, big ? { fontSize: 18 } : null]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[type.rowSub, dark ? { color: 'rgba(255,255,255,0.75)' } : null]} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right}
      {onPress ? <Icon name="arrow" size={20} color={ink} /> : null}
    </Glass>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${title}, ${sub}` : title}>{body}</Pressable> : body;
}

/* Stat tiles in one row: [label, value]. */
export function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <Glass strong radius={22} style={{ flexDirection: 'row', marginTop: 12, paddingVertical: 12 }}>
      {items.map(([l, v], i) => (
        <View key={l} style={{ flex: 1, paddingHorizontal: 14, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.hairline }} accessible accessibilityLabel={`${l}: ${v}`}>
          <Text style={type.rowSub}>{l}</Text>
          <CountText text={String(v)} style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink, marginTop: 2 }} />
        </View>
      ))}
    </Glass>
  );
}
