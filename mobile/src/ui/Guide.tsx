/* STEER guide on the phone (same rules as the prototype's guide.js, from NN/g, Shopify, Appcues, Pendo and the
   ARIA coach-mark pattern):
   - No tutorial up front. The first time a screen is opened, ONE short tip points at a real control.
   - Easy to dismiss ("Got it", "Turn off tips"), never shown again, and it clears as soon as you use the screen.
   - Non-blocking: no scrim; taps elsewhere go through and also dismiss it. Screen readers hear it as an alert.
   - "Where to?": find any place by name, see where you are, replay tips or the intro, or ask STEER.
   Screens wrap a control in <TipTarget tip={{ key, title, text }}>. Only targets on the focused screen take part. */
import { TypingInput } from './TypingInput';
import * as SecureStore from 'expo-secure-store';
import { router, useFocusEffect, usePathname, useSitemap, type SitemapType } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, View, useWindowDimensions, type LayoutRectangle, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { featureVisible, useFeatureFlags } from '@/features/flags';
import { Glass, Row } from './Glass';
import { Icon, type IconName } from './Icon';
import { useOverlay } from './Overlay';
import { color as C, font, type } from './tokens';

export type Tip = { key: string; title: string; text: string };
type Target = { tip: Tip; measure: () => Promise<LayoutRectangle | null> };
type Ctx = {
  register: (t: Target) => () => void;
  openWhereTo: () => void;
  replay: () => void;
  measure: (key: string) => Promise<LayoutRectangle | null>;
};
const GuideCtx = createContext<Ctx | null>(null);
const STORE = 'steer-guide';
const noop: Ctx = { register: () => () => {}, openWhereTo: () => {}, replay: () => {}, measure: async () => null };
export const useGuide = (): Ctx => useContext(GuideCtx) ?? noop;

/* The map of places. Only routes that exist in the app are shown. */
export const PLACES: [string, [string, string, string, IconName][]][] = [
  ['Today', [['/', 'Today', 'Your day at a glance', 'today'], ['/briefing', 'Briefing', 'What matters before you move', 'spark'], ['/alerts', 'Alerts', 'Everything STEER told you', 'bell'],
    ['/activity', 'Activity', 'Everything STEER did', 'check'], ['/tasks', 'Tasks', 'Your to-do list', 'tasks'], ['/dayplan', 'Day plan', 'Plan today hour by hour', 'cal'], ['/plan/calendar', 'Calendar', 'Events and reminders', 'cal']]],
  ['STEER', [['/steer', 'Ask STEER', 'Ask for anything', 'wheel'], ['/steer/voice', 'Talk to STEER', 'Speak instead of typing', 'mic'], ['/approvals', 'Decisions', 'Things waiting for your OK', 'shield'],
    ['/questions', 'Questions', 'What STEER needs from you', 'help'], ['/steer/history', 'Past chats and jobs', 'Pick up where you left off', 'history'], ['/autonomy', 'What STEER may do alone', 'Off, suggest, draft, ask first or act', 'shield']]],
  ['Chat', [['/chat', 'Chats', 'Messages with people', 'chat'], ['/compose', 'New message', 'Email or Telegram', 'send'], ['/drafts', 'Drafts', 'Saved for later', 'doc'], ['/email', 'Email', 'Your inbox', 'mail'],
    ['/contacts', 'Contacts', 'People you know', 'me'], ['/spaces', 'Spaces', 'Shared places for groups', 'grid'], ['/calls', 'Calls', 'Voice and video', 'phone']]],
  ['Shop', [['/shop', 'Shop', 'Your shop at a glance', 'bag'], ['/shop/sale', 'New sale', 'Sell at the counter', 'bag'], ['/shop/stock', 'Stock', 'Products and movements', 'grid'],
    ['/shop/debtors', 'Who owes me', 'Customers on credit', 'wallet'], ['/shop/stocktake', 'Count my stock', 'Check what is on the shelf', 'check'], ['/shop/reports', 'Shop reports', 'Sales, costs and profit', 'coins'], ['/shop/tools', 'Shop tools', 'Everything else for the shop', 'grid']]],
  ['Learn and money', [['/learn', 'Learn', 'Study decks and plans', 'book'], ['/learn/review', 'Review cards', "Today's flashcards", 'book'], ['/money', 'Money', "This month's money", 'wallet'],
    ['/money/expense', 'Add expense or income', 'Record money in or out', 'coins'], ['/calculators', 'Calculators', 'Loans, splits, profit', 'grid']]],
  ['Make and find', [['/make', 'Make', 'Posts, images and templates', 'pen'], ['/docs', 'Documents', 'Your files', 'doc'], ['/scans', 'Scans and voice notes', 'Receipts, pages and voice notes', 'camera'],
    ['/code', 'Code studio', 'Games and tools STEER builds', 'code'], ['/find', 'Web search', 'Look things up online', 'search'], ['/tools', 'All tools', 'Every tool in one place', 'grid']]],
  ['Me', [['/me', 'Me and settings', 'Profile and settings', 'me'], ['/me/ai', 'My AI', 'AI keys and model choices', 'spark'], ['/me/notifications', 'Notifications', 'What reaches you, and when', 'bell'],
    ['/me/security', 'Security', 'Password, lock and devices', 'shield'], ['/me/night', 'Overnight tasks', 'Work STEER prepares overnight', 'moon'], ['/guide', 'Learn STEER', 'Short guided tours of every part', 'book'], ['/care', 'Customer care', 'Your business inbox', 'chat']]],
];

const flatten = (n: SitemapType | null, out: Set<string> = new Set()): Set<string> => {
  if (!n) return out;
  if (typeof n.href === 'string') out.add(n.href.replace(/\/\([^)]+\)/g, '') || '/');
  n.children.forEach((c) => flatten(c, out));
  return out;
};

export function GuideProvider({ children }: { children: ReactNode }) {
  const overlay = useOverlay();
  const path = usePathname();
  const sitemap = useSitemap();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { flags } = useFeatureFlags();
  const [state, setState] = useState<{ off: boolean; seen: Record<string, 1> }>({ off: false, seen: {} });
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const [cur, setCur] = useState<{ tip: Tip; rect: LayoutRectangle; path: string } | null>(null);
  const curRef = useRef(cur);
  useEffect(() => { curRef.current = cur; }, [cur]);
  const targets = useRef<Target[]>([]);
  const [loaded, setLoaded] = useState(false);
  const tipBox = useRef<LayoutRectangle | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(STORE)
      .then((v) => { if (v) setState(JSON.parse(v)); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);
  const save = useCallback((s: { off: boolean; seen: Record<string, 1> }) => {
    stateRef.current = s;
    setState(s);
    SecureStore.setItemAsync(STORE, JSON.stringify(s)).catch(() => {});
  }, []);
  const dismiss = useCallback((mark: boolean) => {
    const c = curRef.current;
    if (c && mark) save({ ...stateRef.current, seen: { ...stateRef.current.seen, [c.tip.key]: 1 } });
    setCur(null);
  }, [save]);

  /* one tip per visit: the first unseen tip on the focused screen, a moment after it settles */
  useEffect(() => {
    if (!loaded || state.off) return;
    const t = setTimeout(async () => {
      for (const target of targets.current) {
        if (stateRef.current.seen[target.tip.key]) continue;
        const rect = await target.measure();
        if (rect && rect.width > 0 && rect.y > 40 && rect.y + rect.height < height - 20) { setCur({ tip: target.tip, rect, path }); return; }
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [path, loaded, state.off, state.seen, height]);

  const existing = useMemo(() => flatten(sitemap), [sitemap]);
  const openWhereTo = useCallback(() => {
    setCur(null);
    overlay.sheet('Where to?', (close) => <WhereTo here={path} existing={existing} flags={flags} close={close}
      onTips={() => { save({ off: false, seen: {} }); close(); overlay.toast('Tips are on'); }} />);
  }, [overlay, path, existing, flags, save]);

  const measure = useCallback(async (key: string): Promise<LayoutRectangle | null> => {
    const found = targets.current.find((t) => t.tip.key === key);
    if (!found) return null;
    return found.measure();
  }, []);

  const value = useMemo<Ctx>(() => ({
    register: (t) => { targets.current.push(t); return () => { targets.current = targets.current.filter((x) => x !== t); }; },
    openWhereTo,
    replay: () => save({ off: false, seen: {} }),
    measure,
  }), [openWhereTo, measure, save]);

  return (
    <GuideCtx.Provider value={value}>
      {/* any touch outside the tip clears it, and still reaches the screen */}
      <View style={{ flex: 1 }} onStartShouldSetResponderCapture={(e) => {
        if (cur && cur.path === path) { const b = tipBox.current, { pageX: x, pageY: y } = e.nativeEvent;
          if (!b || x < b.x || x > b.x + b.width || y < b.y || y > b.y + b.height) dismiss(true); }
        return false;
      }}>
        {children}
        {cur && cur.path === path ? <TipBubble tip={cur.tip} rect={cur.rect} screenH={height} safeTop={insets.top} onLayout={(r) => (tipBox.current = r)}
          onOk={() => dismiss(true)} onOff={() => { save({ ...stateRef.current, off: true }); setCur(null); overlay.toast('Tips are off. Turn them on again from the menu'); }} /> : null}
      </View>
    </GuideCtx.Provider>
  );
}

function TipBubble({ tip, rect, screenH, safeTop, onOk, onOff, onLayout }: { tip: Tip; rect: LayoutRectangle; screenH: number; safeTop: number; onOk: () => void; onOff: () => void; onLayout: (r: LayoutRectangle) => void }) {
  const below = rect.y + rect.height / 2 < screenH / 2;
  const [h, setH] = useState(150);
  const rawTop = below ? rect.y + rect.height + 14 : rect.y - h - 14;
  const top = Math.max(safeTop + 8, Math.min(screenH - h - 20, rawTop));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: rect.x - 4, top: rect.y - 4, width: rect.width + 8, height: rect.height + 8, borderRadius: Math.min(rect.width, rect.height) / 2 > 18 ? 999 : 14, borderWidth: 2, borderColor: C.orange }} />
      <View accessibilityRole="alert" accessibilityLiveRegion="polite"
        onLayout={(e) => { setH(e.nativeEvent.layout.height); onLayout({ ...e.nativeEvent.layout, y: top }); }}
        style={{ position: 'absolute', left: 16, right: 16, top, borderRadius: 20, padding: 16, backgroundColor: 'rgba(16,10,6,0.97)', borderWidth: 1, borderColor: 'rgba(255,140,60,0.55)' }}>
        <Text style={{ fontFamily: font.head, fontSize: 16, color: '#fff' }}>{tip.title}</Text>
        <Text style={{ fontFamily: font.body, fontSize: 14.5, lineHeight: 21, color: 'rgba(255,255,255,0.82)', marginTop: 6 }}>{tip.text}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <Pressable onPress={onOff} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.bodySemi, color: 'rgba(255,255,255,0.75)', textDecorationLine: 'underline' }}>Turn off tips</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable onPress={onOk} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: C.orange }}>
            <Text style={{ fontFamily: font.bodySemi, color: '#fff' }}>Got it</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/* Wrap the control a tip points at. It only takes part while its screen is focused. */
export function TipTarget({ tip, children, style }: { tip: Tip; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const g = useGuide();
  const ref = useRef<ComponentRef<typeof View>>(null);
  useFocusEffect(useCallback(() => g.register({ tip, measure: () => new Promise((res) => {
    if (!ref.current) return res(null);
    ref.current.measureInWindow((x: number, y: number, width: number, height: number) => res({ x, y, width, height }));
  }) }), [g, tip.key])); // eslint-disable-line react-hooks/exhaustive-deps
  return <View ref={ref} collapsable={false} style={style}>{children}</View>;
}

function WhereTo({ here, existing, flags, close, onTips }: { here: string; existing: Set<string>; flags: ReturnType<typeof useFeatureFlags>['flags']; close: () => void; onTips: () => void }) {
  const [q, setQ] = useState('');
  const hereName = PLACES.flatMap(([, l]) => l).find(([r]) => r === here)?.[1] ?? 'This screen';
  const groups = PLACES.map(([area, list]) => [area, list.filter(([r, t, s]) => existing.has(r) && featureVisible(r, flags) && (!q || `${t} ${s} ${area}`.toLowerCase().includes(q.toLowerCase())))] as const).filter(([, l]) => l.length);
  const go = (r: string) => { close(); router.navigate(r as never); };
  return (
    <View>
      <Text style={[type.body, { marginTop: 10 }]}>You are on <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{hereName}</Text></Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 999, paddingHorizontal: 16, marginTop: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' }}>
        <Icon name="search" size={18} color={C.ink3} />
        <TypingInput value={q} onChangeText={setQ} placeholder="Find a place, e.g. stock, drafts" placeholderTextColor={C.ink3} accessibilityLabel="Find a place" style={{ flex: 1, fontFamily: font.body, fontSize: 16, color: C.ink, minHeight: 48 }} />
      </View>
      {groups.length ? groups.map(([area, list]) => (
        <View key={area}>
          <Text style={[type.label, { marginTop: 18, marginBottom: 6, marginLeft: 4 }]}>{area}</Text>
          <Glass strong style={{ paddingHorizontal: 12 }}>{list.map(([r, t, s, i], k) => <Row key={r} first={k === 0} icon={i} title={t} sub={s} onPress={() => go(r)} />)}</Glass>
        </View>
      )) : <Text style={[type.body, { marginTop: 16 }]}>{`Nothing called "${q}". Try another word, or ask STEER.`}</Text>}
      <Text style={[type.label, { marginTop: 18, marginBottom: 6, marginLeft: 4 }]}>Help</Text>
      <Glass strong style={{ paddingHorizontal: 12 }}>
        <Row first icon="undo" title="Show tips again" sub="One short tip per screen, the first time you open it" onPress={onTips} />
        {existing.has('/onboarding') ? <Row icon="wheel" title="Replay the intro" sub="Your name, what matters most, how far STEER goes" onPress={() => go('/onboarding')} /> : null}
        <Row icon="chat" title="Still stuck? Ask STEER" sub={'"How do I…" works too'} onPress={() => go('/steer')} />
      </Glass>
    </View>
  );
}
