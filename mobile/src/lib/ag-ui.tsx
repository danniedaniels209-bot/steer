/* Shared layout & data primitives for Antigravity's 55 final master screens.
   Uses '@/ui' tokens/components and '@/api/*' data modules; keeps non-route code outside src/app/ per AGENTS.md. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, type KeyboardTypeOptions, type StyleProp, type ViewStyle } from 'react-native';
import { CountText, haptic } from '@/ui/Animations';
import { useHideGlobalBar } from '@/ui/navState';
import { DatePick } from '@/ui/DatePick';
import { ApiClient } from '@/api/client';
import { FindApi } from '@/api/find';
import { LearnApi } from '@/api/learn';
import { MakeApi } from '@/api/make';
import { MoneyApi, type OfflineContext } from '@/api/money';
import { PlanApi } from '@/api/plan';
import { NAIRA, ShopApi, describeDataError, formatNairaCents } from '@/api/shop';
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

export type AgIconName = IconName;

export function AgIcon({
  name,
  size = 20,
  color = C.ink,
  strokeWidth,
}: {
  name: AgIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return <Icon name={name} size={size} color={color} strokeWidth={strokeWidth} />;
}

/* Inert vault prevents boot-time fallback client from wiping SecureStore on non-localhost servers. */
const NOOP_VAULT = { read: async () => null, write: async () => {} };
const FALLBACK_API = new ApiClient('http://127.0.0.1:8000', NOOP_VAULT, globalThis.fetch, true);

export function useSteerApis() {
  const [client, setClient] = useState<ApiClient>(FALLBACK_API);
  const [offline, setOffline] = useState<OfflineContext | undefined>(undefined);
  const [ready, setReady] = useState(false);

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
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo(
    () => ({
      api: client,
      ready,
      shop: new ShopApi(client),
      money: new MoneyApi(client, offline),
      learn: new LearnApi(client, offline),
      plan: new PlanApi(client, offline),
      make: new MakeApi(client, offline),
      find: new FindApi(client),
    }),
    [client, offline, ready],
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
  scroll = true,
  dock,
  children,
}: {
  onRefresh?: () => unknown;
  scroll?: boolean;
  dock?: ReactNode;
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
  onCtaPress?: () => unknown;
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
        scroll={scroll}
        dock={dock ?? (ctaLabel && onCtaPress ? <GoButton label={ctaLabel} onPress={onCtaPress} disabled={ctaDisabled} /> : undefined)}
      >
        {topSlot === undefined ? <StTop backTo={backTo} /> : topSlot}
        <Page>
          {headline ? <Headline lines={[[headline[0], 'k'], [headline[1], 'g']]} size="xl" /> : null}
          {sub ? <Text style={[type.body, { marginTop: 2, marginBottom: 2 }]}>{sub}</Text> : null}
          <View style={{ gap: 6, marginTop: 6, paddingBottom: 4, flex: !scroll || hideBar ? 1 : undefined }}>{children}</View>
        </Page>
      </Screen>
    </View>
  );
}

export function AgCard({ title, tight, style, children }: { title?: string; tight?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Glass
      strong
      radius={radius.card}
      style={[
        {
          paddingHorizontal: 14,
          paddingVertical: tight ? 10 : 14,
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
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 11.5, color: C.ink3 }} numberOfLines={2}>
                {it.label}
              </Text>
              <CountText text={it.value} style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink, marginTop: 3 }} numberOfLines={2} />
            </View>
          );
          if (!it.onPress) return cell;
          return (
            <Pressable
              key={it.label}
              onPress={it.onPress}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`${it.label}: ${it.value}`}
              style={{ flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' }}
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
            hitSlop={4}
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
        style={{ flex: 1, minHeight: 48, fontFamily: font.body, fontSize: 14, color: C.ink }}
      />
      {rightIcon && onRightPress ? (
        <Pressable
          onPress={onRightPress}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={rightLabel ?? 'Action'}
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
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
        style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <AgIcon name="plus" size={18} color={C.ink2} />
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: C.ink2 }}>{label}</Text>
      </Pressable>
      <Pressable
        onPress={() => router.navigate('/steer/voice' as never)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Voice"
        style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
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
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={rightPill}
          style={[s.pill, { minHeight: 48, minWidth: 48, paddingHorizontal: 12 }]}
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
  /** 'date' or 'datetime' shows a picker instead of a text box (no typing dates) */
  kind?: 'date' | 'datetime';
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
        o.toast(f.kind ? `Choose ${f.label.toLowerCase().replace(/ \(.*\)/, '')}` : `Enter ${f.label.toLowerCase()}`);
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
          {f.kind ? (
            <DatePick value={vals[f.name] ?? ''} withTime={f.kind === 'datetime'} label={f.label}
              placeholder={f.placeholder && !/YYYY/.test(f.placeholder) ? f.placeholder : undefined}
              onChange={(t) => setVals((prev) => ({ ...prev, [f.name]: t }))} />
          ) : (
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
          )}
        </View>
      ))}
      <View style={{ marginTop: 6 }}>
        <GoButton label={busy ? 'Saving…' : submitLabel} onPress={submit} disabled={busy} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 4, paddingHorizontal: 2 },
  rowBorder: { borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)', marginTop: 3, paddingTop: 6 },
  rowIc: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
  },
  tileBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
  },
  pill: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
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
    minHeight: 48,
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
