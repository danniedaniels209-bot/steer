/* Shared layout & data primitives for Antigravity's 55 final master screens.
   Uses '@/ui' tokens/components and '@/api/*' data modules; keeps non-route code outside src/app/ per AGENTS.md. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type KeyboardTypeOptions, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { CountText, haptic } from '@/ui/Animations';
import { useHideGlobalBar } from '@/ui/navState';
import { ApiClient } from '@/api/client';
import { FindApi } from '@/api/find';
import { LearnApi } from '@/api/learn';
import { MakeApi } from '@/api/make';
import { MoneyApi, type OfflineContext } from '@/api/money';
import { PlanApi } from '@/api/plan';
import { NAIRA, ShopApi, describeDataError, formatNairaCents } from '@/api/shop';
import { SecureSessionVault } from '@/auth/vault';
import { getMobileRuntime } from '@/runtime';

import {
  BottomBar,
  Card,
  Chip,
  Chips,
  Glass,
  GoButton,
  Headline,
  Icon,
  Lift,
  Page,
  Screen,
  StTop,
  color as C,
  font,
  radius,
  type,
  useGuide,
  useOverlay,
  type BackgroundName,
  type IconName, TypingInput } from '@/ui';

/* Decorative icons are hidden from screen readers; browsers take aria-hidden, phones take accessible={false}. */
const ICON_A11Y = Platform.OS === 'web' ? ({ 'aria-hidden': true } as object) : { accessible: false };

const EXTRA_PATHS: Record<string, string> = {
  store: '<path d="M4 10.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-8.5"/><path d="M3 10.5 4.6 5.5A1.5 1.5 0 0 1 6 4.5h12a1.5 1.5 0 0 1 1.4 1l1.6 5a2.3 2.3 0 0 1-4.2 1 2.3 2.3 0 0 1-4.8 0 2.3 2.3 0 0 1-4.8 0 2.3 2.3 0 0 1-4.2-1Z"/><path d="M9.5 20.5v-5h5v5"/>',
  box: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  boxes: '<path d="M12 2.5 7 5.3v5.4L12 13.5l5-2.8V5.3L12 2.5Z"/><path d="M7 11.5 2.5 14v5L7 21.5l4.5-2.5v-5"/><path d="M17 11.5 21.5 14v5L17 21.5l-4.5-2.5v-5"/>',
  wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9l-4.6 4.6a1.6 1.6 0 0 0 2.3 2.3l4.6-4.6a4.5 4.5 0 0 0 5.9-5.9l-2.3 2.3-2.3-2.3 2.3-2.3Z"/>',
  receipt: '<path d="M6 3.5h12v17l-2.5-1.5L13 20.5 10.5 19 8 20.5 6 19.2V3.5Z"/><path d="M9.5 9h5M9.5 13h5"/>',
  cart: '<circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/><path d="M3.5 4.5h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.2a1.5 1.5 0 0 0 1.4-1.1L20.5 8H6.4"/>',
  truck: '<rect x="2.5" y="6" width="12" height="10" rx="1.5"/><path d="M14.5 9.5h3.3l2.7 3.2V16h-6V9.5Z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
  building: '<rect x="4.5" y="3.5" width="15" height="17" rx="1.5"/><path d="M8.5 7.5h2M13.5 7.5h2M8.5 11.5h2M13.5 11.5h2M10 20.5v-4h4v4"/>',
  userc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.5" r="2.8"/><path d="M6.8 18.2a6 6 0 0 1 10.4 0"/>',
  tag: '<path d="M3.5 12.2V5.5a2 2 0 0 1 2-2h6.7l8.3 8.3a2 2 0 0 1 0 2.8l-5.9 5.9a2 2 0 0 1-2.8 0l-8.3-8.3Z"/><circle cx="8" cy="8" r="1.3"/>',
  printer: '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 14h10v6H7v-6Z"/>',
  calc: '<rect x="5" y="3.5" width="14" height="17" rx="2.2"/><path d="M8 7.5h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  piggy: '<path d="M19 11c0-3.3-3.1-6-7-6-3.6 0-6.5 2.3-6.9 5.3L3.5 11v2.5l1.8.6c.5 1.1 1.4 2 2.5 2.6V19h2.5v-1.5h3.4V19h2.5v-2.6c1.7-1 2.8-2.6 2.8-4.4h1.5v-1H19Z"/><circle cx="14.5" cy="9.5" r=".9"/>',
  layers: '<path d="m12 4 8 4.2-8 4.2-8-4.2L12 4Z"/><path d="m4 12.2 8 4.2 8-4.2M4 16.2 12 20.4l8-4.2"/>',
  key: '<circle cx="8.5" cy="14.5" r="3.5"/><path d="M11 12 19.5 3.5M16.5 6.5l2 2M14 9l2 2"/>',
  caption: '<rect x="3.5" y="6" width="17" height="12" rx="2.5"/><path d="M7.5 11h3M13.5 11h3M7.5 14.5h5.5M15 14.5h1.5"/>',
  checkc: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.8-5"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM18 14h2v2M14 19h6v-2"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5Z"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.4"/><path d="m20 15.5-4.5-4.5-5.5 5.5-2.2-2.2L4 18"/>',
  plane: '<path d="m3.5 12 17-7-4 15-4.5-5-4.5 2 1-5-5 0Z"/>',
  flag: '<path d="M5.5 20.5v-16h11l-2.2 4.5 2.2 4.5h-11"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.5 1.5M16.5 16.5 18 18M18 6l-1.5 1.5M7.5 16.5 6 18"/>',
  sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#fff"/><circle cx="15" cy="12" r="2" fill="#fff"/><circle cx="11" cy="17" r="2" fill="#fff"/>',
  listnum: '<path d="M10 7h10M10 12h10M10 17h10M5 7h1.5v2M5 12h2l-2 2.5h2"/>',
  route: '<circle cx="6.5" cy="6.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/><path d="M8.5 6.5h6a2.5 2.5 0 0 1 0 5h-5a2.5 2.5 0 0 0 0 5h6"/>',
  briefcase: '<rect x="3.5" y="7" width="17" height="12.5" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12h17"/>',
  table: '<rect x="4" y="4.5" width="16" height="15" rx="2"/><path d="M4 9.5h16M10 9.5v10"/>',
  upload: '<path d="M6 3.5h8l4.5 4.5v12.5H6V3.5Z"/><path d="M12 16v-5.5m0 0-2.5 2.5M12 10.5l2.5 2.5"/>',
  pushpin: '<path d="M9 4.5h6l-1 5 2.5 2.5v1.5H7.5V12L10 9.5l-1-5Z"/><path d="M12 13.5V20"/>',
  headset: '<path d="M4.5 13a7.5 7.5 0 0 1 15 0v4.5a2 2 0 0 1-2 2h-1.5v-5.5H19M4.5 13v4.5a2 2 0 0 0 2 2H8v-5.5H4.5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3.2 1.9"/>',
  percent: '<circle cx="12" cy="12" r="8.5"/><path d="m9 15 6-6"/><circle cx="9.2" cy="9.2" r="1"/><circle cx="14.8" cy="14.8" r="1"/>',
  xcircle: '<circle cx="12" cy="12" r="8.5"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/>',
  chart: '<path d="M4 19.5h16M7.5 16v-4.5M12 16V8M16.5 16v-6.5"/>',
  listcheck: '<path d="M10 7h10M10 12h10M10 17h10"/><path d="m4 7 1.5 1.5L8 6M4 12l1.5 1.5L8 11M4 17l1.5 1.5L8 16"/>',
  checkbox: '<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/>',
};

export type AgIconName = IconName | keyof typeof EXTRA_PATHS;

export function AgIcon({ name, size = 20, color = C.ink }: { name: AgIconName; size?: number; color?: string }) {
  const custom = EXTRA_PATHS[name];
  if (custom) {
    const body = custom.replace(/currentColor/g, color);
    const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    return <SvgXml xml={xml} width={size} height={size} {...ICON_A11Y} />;
  }
  return <Icon name={name as IconName} size={size} color={color} />;
}

const FALLBACK_API = new ApiClient('http://127.0.0.1:8000', new SecureSessionVault(), globalThis.fetch, true);

export function useSteerApis() {
  const [client, setClient] = useState<ApiClient>(FALLBACK_API);
  const [offline, setOffline] = useState<OfflineContext | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void getMobileRuntime()
      .then((rt) => {
        if (cancelled) return;
        setClient(rt.api);
        try {
          setOffline({ store: rt.store, scope: rt.api.scope });
        } catch {
          setOffline(undefined);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo(
    () => ({
      api: client,
      shop: new ShopApi(client),
      money: new MoneyApi(client, offline),
      learn: new LearnApi(client, offline),
      plan: new PlanApi(client, offline),
      make: new MakeApi(client, offline),
      find: new FindApi(client),
    }),
    [client, offline],
  );
}

const TAB_ROUTES = [
  { key: 'index', name: 'index', href: '/' },
  { key: 'chat', name: 'chat', href: '/chat' },
  { key: 'steer', name: 'steer', href: '/steer' },
  { key: 'shop', name: 'shop', href: '/shop' },
  { key: 'me', name: 'me', href: '/me' },
];

export function SubScreenBottomBar({ tab = 'today' }: { tab?: 'today' | 'shop' }) {
  const idx = tab === 'shop' ? 3 : 0;
  return (
    <BottomBar
      state={{ index: idx, routes: TAB_ROUTES }}
      emitter={{ emit: () => ({ defaultPrevented: false }) }}
      navigateToTab={(key) => {
        const hit = TAB_ROUTES.find((r) => r.key === key);
        if (hit) router.navigate(hit.href as never);
      }}
    />
  );
}

/** Standard Antigravity screen shell matching docs/design/screens-final/*.jpg 1:1. */
export function AgScreen({
  bg,
  tab = 'today',
  inTabs = false,
  hideBar = false,
  mistTop = true,
  backTo,
  topSlot,
  headline,
  sub,
  ctaLabel,
  onCtaPress,
  ctaDisabled,
  onRefresh,
  children,
}: {
  onRefresh?: () => unknown;
  bg: BackgroundName;
  tab?: 'today' | 'shop';
  inTabs?: boolean;
  hideBar?: boolean;
  mistTop?: boolean;
  backTo?: string;
  topSlot?: ReactNode;
  headline?: [string, string];
  sub?: string;
  ctaLabel?: string;
  onCtaPress?: () => void;
  ctaDisabled?: boolean;
  children: ReactNode;
}) {
  useHideGlobalBar(hideBar);
  return (
    <View style={{ flex: 1 }}>
      <Screen
        bg={bg}
        mistTop={mistTop}
        nav={!hideBar}
        onRefresh={onRefresh}
        dock={ctaLabel && onCtaPress ? <GoButton label={ctaLabel} onPress={onCtaPress} disabled={ctaDisabled} /> : undefined}
      >
        {topSlot === undefined ? <StTop backTo={backTo} /> : topSlot}
        <Page>
          {headline ? <Headline lines={[[headline[0], 'k'], [headline[1], 'g']]} size="xl" /> : null}
          {sub ? <Text style={[type.body, { marginTop: 2, marginBottom: 2 }]}>{sub}</Text> : null}
          <View style={{ gap: 6, marginTop: 6, paddingBottom: 4, flex: hideBar ? 1 : undefined }}>{children}</View>
        </Page>
      </Screen>
    </View>
  );
}

export function AgCard({ title, tight, style, children }: { title?: string; tight?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Glass
      strong
      radius={18}
      style={[
        {
          paddingHorizontal: tight ? 8 : 11,
          paddingVertical: tight ? 5 : 8,
        },
        style,
      ]}
    >
      {title ? <Text style={{ fontFamily: font.bodyBold, fontSize: 12, color: C.ink, marginBottom: 4, marginLeft: 2 }}>{title}</Text> : null}
      {children}
    </Glass>
  );
}

export function AgRow({
  icon,
  title,
  sub,
  value,
  chev,
  first = false,
  onPress,
  right,
}: {
  icon: AgIconName;
  title: string;
  sub?: string;
  value?: string;
  chev?: boolean;
  first?: boolean;
  onPress?: () => void;
  right?: ReactNode;
}) {
  const inner = (
    <View style={[s.row, !first && s.rowBorder]}>
      <View style={s.rowIc}>
        <AgIcon name={icon} size={18} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18, color: C.ink }} numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text style={{ fontFamily: font.body, fontSize: 12.5, lineHeight: 17, color: C.ink3, marginTop: 1 }} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
      {value ? <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink2 }}>{value}</Text> : null}
      {chev || (onPress && !value && !right) ? <Icon name="chev" size={16} color={C.ink3} /> : null}
    </View>
  );
  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      style={({ pressed }) => ({ opacity: pressed ? 0.68 : 1 })}
    >
      {inner}
    </Pressable>
  );
}

export function MetricsCard({
  items,
}: {
  items: { label: string; value: string; onPress?: () => void }[];
}) {
  return (
    <AgCard>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {items.map((it, idx) => {
          const cell = (
            <View
              key={it.label}
              style={[
                { flex: 1, minWidth: 0, paddingHorizontal: idx === 0 ? 2 : 9, paddingVertical: 2 },
                idx > 0 && { borderLeftWidth: 1, borderLeftColor: 'rgba(0,0,0,0.1)' },
              ]}
            >
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 11.5, color: C.ink3 }} numberOfLines={1}>
                {it.label}
              </Text>
              <CountText text={it.value} style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink, marginTop: 3 }} numberOfLines={1} />
            </View>
          );
          if (!it.onPress) return cell;
          return (
            <Pressable
              key={it.label}
              onPress={it.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${it.label}: ${it.value}`}
              style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }}
            >
              {cell}
            </Pressable>
          );
        })}
      </View>
    </AgCard>
  );
}

export function Grid2Tiles({
  items,
}: {
  items: { icon: AgIconName; label: string; selected?: boolean; onPress: () => void }[];
}) {
  const pairs: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += 2) {
    pairs.push(items.slice(i, i + 2));
  }
  return (
    <AgCard tight>
      <View style={{ gap: 7 }}>
        {pairs.map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: 7 }}>
            {row.map((it) => (
              <Pressable
                key={it.label}
                onPress={it.onPress}
                accessibilityRole="button"
                accessibilityLabel={it.label}
                style={({ pressed }) => [
                  s.tileBtn,
                  it.selected && { backgroundColor: C.ink, borderColor: C.ink },
                  { transform: [{ scale: pressed ? 0.97 : 1 }] },
                ]}
              >
                <AgIcon name={it.icon} size={18} color={it.selected ? '#fff' : C.ink} />
                <Text
                  style={{
                    flex: 1,
                    fontFamily: font.bodySemi,
                    fontSize: 12.5,
                    lineHeight: 15,
                    color: it.selected ? '#fff' : C.ink,
                  }}
                  numberOfLines={2}
                >
                  {it.label}
                </Text>
              </Pressable>
            ))}
            {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
    </AgCard>
  );
}

export function PillTray({
  title,
  items,
}: {
  title?: string;
  items: { label: string; selected?: boolean; disabled?: boolean; onPress: () => void }[];
}) {
  // the black selected pill glides to the chosen item instead of jumping
  const sel = items.findIndex((it) => it.selected);
  const [boxes, setBoxes] = useState<Record<number, { x: number; w: number }>>({});
  const [px] = useState(() => new Animated.Value(0));
  const [pw] = useState(() => new Animated.Value(0));
  const target = sel >= 0 ? boxes[sel] : undefined;
  const placed = useRef(false);
  useEffect(() => {
    if (!target) return;
    if (!placed.current) { px.setValue(target.x); pw.setValue(target.w); placed.current = true; return; }
    Animated.parallel([
      Animated.spring(px, { toValue: target.x, useNativeDriver: false, bounciness: 0, speed: 20 }),
      Animated.spring(pw, { toValue: target.w, useNativeDriver: false, bounciness: 0, speed: 20 }),
    ]).start();
  }, [target, px, pw]);
  return (
    <AgCard title={title} tight>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 5 }}>
        {target ? <Animated.View pointerEvents="none" style={[s.pill, s.pillOn, { position: 'absolute', top: 0, bottom: 0, left: px, width: pw, paddingHorizontal: 0 }]} /> : null}
        {items.map((it, i) => (
          <Pressable
            key={it.label}
            onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setBoxes((b) => (b[i]?.x === x && b[i]?.w === width ? b : { ...b, [i]: { x, w: width } })); }}
            onPress={() => { if (!it.selected) haptic.select(); it.onPress(); }}
            disabled={it.disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: !!it.selected, disabled: !!it.disabled }}
            style={({ pressed }) => [
              s.pill,
              it.selected && (target ? { borderColor: 'transparent', backgroundColor: 'transparent' } : s.pillOn),
              it.disabled && { opacity: 0.48 },
              { transform: [{ scale: pressed ? 0.97 : 1 }] },
            ]}
          >
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: it.selected ? '#fff' : C.ink }} numberOfLines={1}>
              {it.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </AgCard>
  );
}

export function SearchPill({
  value,
  onChangeText,
  placeholder,
  icon = 'search',
  onSubmitEditing,
  rightIcon,
  onRightPress,
  rightLabel,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  icon?: AgIconName;
  onSubmitEditing?: () => void;
  rightIcon?: AgIconName;
  onRightPress?: () => void;
  rightLabel?: string;
}) {
  return (
    <Glass strong radius={radius.pill} style={{ minHeight: 48, paddingLeft: 14, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <AgIcon name={icon} size={18} color={C.ink2} />
      <TypingInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.ink3}
        accessibilityLabel={placeholder}
        onSubmitEditing={onSubmitEditing}
        returnKeyType="search"
        style={{ flex: 1, minHeight: 44, fontFamily: font.body, fontSize: 14, color: C.ink }}
      />
      {rightIcon && onRightPress ? (
        <Pressable
          onPress={onRightPress}
          accessibilityRole="button"
          accessibilityLabel={rightLabel ?? 'Action'}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <AgIcon name={rightIcon} size={18} color={C.ink} />
        </Pressable>
      ) : null}
    </Glass>
  );
}

export function AskSteerPill({ label = 'Ask STEER' }: { label?: string }) {
  return (
    <Glass strong radius={radius.pill} style={{ minHeight: 48, paddingLeft: 14, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable
        onPress={() => router.navigate('/steer' as never)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <AgIcon name="plus" size={18} color={C.ink2} />
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: C.ink2 }}>{label}</Text>
      </Pressable>
      <Pressable
        onPress={() => router.navigate('/steer/voice' as never)}
        accessibilityRole="button"
        accessibilityLabel="Voice"
        style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
      >
        <AgIcon name="mic" size={18} color={C.ink} />
      </Pressable>
    </Glass>
  );
}

export interface FieldDef {
  name: string;
  label: string;
  placeholder: string;
  value: string;
  onChangeText?: (v: string) => void;
  keyboardType?: KeyboardTypeOptions;
  rightIcon?: AgIconName;
  readOnly?: boolean;
  onPress?: () => void;
}

export function FieldsCard({ title, fields, cols = 2 }: { title?: string; fields: FieldDef[]; cols?: 1 | 2 }) {
  const rows: FieldDef[][] = [];
  if (cols === 1) {
    fields.forEach((f) => rows.push([f]));
  } else {
    for (let i = 0; i < fields.length; i += 2) rows.push(fields.slice(i, i + 2));
  }
  return (
    <AgCard title={title}>
      <View style={{ gap: 8 }}>
        {rows.map((r, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: 9 }}>
            {r.map((f) => (
              <View key={f.name} style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 11.5, color: C.ink2, marginBottom: 4 }}>
                  {f.label}
                </Text>
                {f.onPress ? (
                  <Pressable
                    onPress={f.onPress}
                    accessibilityRole="button"
                    accessibilityLabel={`${f.label}: ${f.value || f.placeholder}`}
                    style={s.fieldBox}
                  >
                    <Text style={{ flex: 1, fontFamily: font.bodyMedium, fontSize: 13.5, color: f.value ? C.ink : C.ink3 }} numberOfLines={1}>
                      {f.value || f.placeholder}
                    </Text>
                    {f.rightIcon ? <AgIcon name={f.rightIcon} size={16} color={C.ink3} /> : null}
                  </Pressable>
                ) : (
                  <View style={s.fieldBox}>
                    <TypingInput
                      value={f.value}
                      onChangeText={f.onChangeText}
                      placeholder={f.placeholder}
                      placeholderTextColor={C.ink3}
                      editable={!f.readOnly}
                      keyboardType={f.keyboardType}
                      accessibilityLabel={f.label}
                      style={{ flex: 1, fontFamily: font.bodyMedium, fontSize: 13.5, color: C.ink, minHeight: 42 }}
                    />
                    {f.rightIcon ? <AgIcon name={f.rightIcon} size={16} color={C.ink3} /> : null}
                  </View>
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    </AgCard>
  );
}

export function DarkGradientBar({
  icon,
  text,
  rightPill,
  onRightPress,
  onPress,
}: {
  icon: AgIconName;
  text: string;
  rightPill?: string;
  onRightPress?: () => void;
  onPress?: () => void;
}) {
  const content = (
    <LinearGradient
      colors={['#111111', '#DC4E0C', '#FF7A2A']}
      locations={[0.45, 0.88, 1]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={{
        minHeight: 48,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <AgIcon name={icon} size={18} color="#fff" />
      <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 13.5, color: '#fff' }} numberOfLines={1}>
        {text}
      </Text>
      {rightPill && onRightPress ? (
        <Pressable
          onPress={onRightPress}
          accessibilityRole="button"
          accessibilityLabel={rightPill}
          style={[s.pill, { minHeight: 38, paddingHorizontal: 12 }]}
        >
          <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: C.ink }}>{rightPill}</Text>
        </Pressable>
      ) : null}
      {onPress && !rightPill ? <AgIcon name="arrow" size={18} color="#fff" /> : null}
    </LinearGradient>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={text} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      {content}
    </Pressable>
  );
}

export interface SheetFieldSpec {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  keyboardType?: KeyboardTypeOptions;
  defaultValue?: string;
}

/** Opens an interactive form sheet inside OverlayProvider; zero pre-filled sample data. */
export function FormSheetBody({
  fields,
  submitLabel,
  onSubmit,
  close,
}: {
  fields: SheetFieldSpec[];
  submitLabel: string;
  onSubmit: (values: Record<string, string>) => Promise<void> | void;
  close: () => void;
}) {
  const o = useOverlay();
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ''])),
  );
  const [busy, setBusy] = useState(false);

  const submit = useCallback(async () => {
    for (const f of fields) {
      if (f.required && !(vals[f.name] ?? '').trim()) {
        o.toast(`Enter ${f.label.toLowerCase()}`);
        return;
      }
    }
    setBusy(true);
    try {
      await onSubmit(vals);
      close();
    } catch (e) {
      o.toast(describeDataError(e).message);
    } finally {
      setBusy(false);
    }
  }, [fields, vals, onSubmit, close, o]);

  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      {fields.map((f) => (
        <View key={f.name}>
          <Text style={[type.label, { marginBottom: 6 }]}>
            {f.label}
            {f.required ? ' *' : ''}
          </Text>
          <TypingInput
            value={vals[f.name] ?? ''}
            onChangeText={(t) => setVals((prev) => ({ ...prev, [f.name]: t }))}
            placeholder={f.placeholder ?? `Enter ${f.label.toLowerCase()}`}
            placeholderTextColor={C.ink3}
            keyboardType={f.keyboardType}
            accessibilityLabel={f.label}
            style={{
              minHeight: 48,
              borderRadius: 14,
              paddingHorizontal: 14,
              backgroundColor: '#fff',
              borderWidth: 1,
              borderColor: 'rgba(0,0,0,0.12)',
              fontFamily: font.bodyMedium,
              fontSize: 15,
              color: C.ink,
            }}
          />
        </View>
      ))}
      <View style={{ marginTop: 6 }}>
        <GoButton label={busy ? 'Saving…' : submitLabel} onPress={submit} disabled={busy} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 3, paddingHorizontal: 2 },
  rowBorder: { borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)', marginTop: 3, paddingTop: 6 },
  rowIc: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
  },
  tileBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
  },
  pill: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
  },
  pillOn: {
    backgroundColor: C.ink,
    borderColor: C.ink,
  },
  fieldBox: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
  },
});

export { NAIRA, formatNairaCents, describeDataError, Card, Chip, Chips, Glass, GoButton, Headline, Lift, Page, Screen, StTop, useGuide, useOverlay };
