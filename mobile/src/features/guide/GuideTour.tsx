/* The tour that runs "Learn STEER" tracks.
   Mounted once at the root (see the chat post for the two lines): it draws a calm card over the real app, points at
   the real control the step is about, and gets out of the way - the person taps the actual tab, row or button, and
   the step completes when the screen they were sent to arrives. Practice steps use the normal confirm sheet with the
   words "practice" in them, so nothing is ever sent or saved.
   Rules kept here: no emoji, no scrim over the app (taps pass through), 48 dp buttons, reduced motion respected,
   ending or skipping any step is one tap. */
import { router, usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DrawTick, color as C, font, radius, useGuide, useOverlay, useReducedMotion } from '@/ui';
import { finish, isFinished, percent, resumeIndex, rewind, visit } from './progress';
import { getTrack, type GuideStep, type GuideTrack } from './tracks';
import { getGuideProgressStore, useGuideProgress } from './useGuideProgress';

type Run = { trackId: string; index: number };
type Hint = { route: string; tipKey?: string; title: string; sub: string };
type Measurable = { measure?: (key: string) => Promise<LayoutRectangle | null> };

type TourCtx = {
  start: (trackId: string) => void;
  stop: () => void;
  running: boolean;
  /** Search: go to the place and ring the control there for a moment. */
  peek: (route: string, tipKey?: string, title?: string) => void;
};

const Ctx = createContext<TourCtx | null>(null);
const TABS = ['/', '/chat', '/steer', '/shop', '/me'];
const noop: TourCtx = { start: () => {}, stop: () => {}, running: false, peek: () => {} };

export function useGuideTour(): TourCtx {
  return useContext(Ctx) ?? noop;
}

export function GuideTourProvider({ children }: { children: ReactNode }) {
  const store = getGuideProgressStore();
  const { progress } = useGuideProgress();
  const path = usePathname();
  const { height } = useWindowDimensions();
  const overlay = useOverlay();
  const guide = useGuide() as unknown as Measurable;

  const [run, setRun] = useState<Run | null>(null);
  const [finished, setFinished] = useState<string | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [measured, setMeasured] = useState<{ key: string; rect: LayoutRectangle } | null>(null);
  const runRef = useRef<Run | null>(null);

  const track = run ? getTrack(run.trackId) : null;
  const step: GuideStep | null = track && run ? track.steps[run.index] ?? null : null;

  const put = useCallback((next: Run | null) => {
    runRef.current = next;
    setRun(next);
  }, []);

  const start = useCallback((trackId: string) => {
    const t = getTrack(trackId);
    if (!t || !t.steps.length) return;
    const snap = store.getSnapshot().progress;
    const alreadyDone = isFinished(snap, t.id);
    const index = alreadyDone ? 0 : resumeIndex(snap, t.id, t.steps.length);
    setFinished(null);
    setHint(null);
    put({ trackId: t.id, index });
    store.update((p) => {
      const base = alreadyDone ? rewind(p, t.id) : p;
      return visit(base, t.id, index, t.steps.length);
    });
    const first = t.steps[index];
    if (first?.route) router.navigate(first.route as never);
  }, [put, store]);

  const stop = useCallback(() => {
    setHint(null);
    put(null);
  }, [put]);

  /* The real navigation is the proof: when the screen the step asked for arrives, move on. */
  const advance = useCallback(() => {
    const r = runRef.current;
    if (!r) return;
    const t = getTrack(r.trackId);
    if (!t) return;
    const next = r.index + 1;
    if (next >= t.steps.length) {
      store.update((p) => finish(p, t.id, t.steps.length));
      put(null);
      setFinished(t.id);
      return;
    }
    store.update((p) => visit(p, t.id, next, t.steps.length));
    put({ trackId: t.id, index: next });
  }, [put, store]);

  useEffect(() => {
    if (!run || !step) return;
    if (step.done !== 'route' || !step.to || path !== step.to || step.route === step.to) return;
    const t = setTimeout(() => advance(), 1100);
    return () => clearTimeout(t);
  }, [path, run, step, advance]);

  /* Ring the control a step points at, if that screen registered one with this tip key. */
  useEffect(() => {
    if (!step?.tipKey || !guide.measure) return;
    const key = step.tipKey;
    let alive = true;
    let tries = 0;
    const tick = async () => {
      if (!alive) return;
      const rect = await guide.measure?.(key).catch(() => null);
      if (!alive) return;
      if (rect && rect.width > 8) {
        setMeasured({ key, rect });
        return;
      }
      if (++tries < 9) setTimeout(() => void tick(), 250);
    };
    const t = setTimeout(() => void tick(), 420);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [step?.id, step?.tipKey, path, guide]);

  /* The search's "here it is" ring fades by itself. */
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 8000);
    return () => clearTimeout(t);
  }, [hint]);

  useEffect(() => {
    if (!hint?.tipKey || !guide.measure) return;
    const key = hint.tipKey;
    let alive = true;
    const tick = async () => {
      const rect = await guide.measure?.(key).catch(() => null);
      if (alive && rect && rect.width > 8) setMeasured({ key, rect });
    };
    const t = setTimeout(() => void tick(), 500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [hint, guide]);

  const peek = useCallback((route: string, tipKey?: string, title?: string) => {
    setHint({ route, tipKey, title: title ?? 'Here it is', sub: 'Tap the ringed control.' });
    router.navigate(route as never);
  }, []);

  const tryPractice = useCallback((s: GuideStep) => {
    const p = s.practice;
    if (!p) return;
    if (p.kind === 'confirm') {
      overlay.confirm({
        title: p.title,
        note: p.note,
        lines: p.lines,
        confirm: p.confirm,
        onConfirm: () => {
          advance();
          return p.done;
        },
      });
      return;
    }
    overlay.sheet(p.title, (close) => (
      <PracticeWrite practice={p} onDone={() => {
        close();
        advance();
      }} />
    ));
  }, [advance, overlay]);

  const ring = step?.tipKey && measured?.key === step.tipKey ? measured.rect : null;
  const hintRing = hint?.tipKey && measured?.key === hint.tipKey ? measured.rect : null;
  const below = ring ? ring.y + ring.height > height * 0.45 : true;

  const value = useMemo<TourCtx>(() => ({ start, stop, running: !!run, peek }), [start, stop, run, peek]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {ring ? <Ring rect={ring} /> : null}
      {hintRing ? <Ring rect={hintRing} /> : null}
      {run && track && step ? (
        <TourCard
          track={track}
          step={step}
          index={run.index}
          path={path}
          below={below}
          progress={progress}
          onTake={() => {
            const to = step.route && path !== step.route ? step.route : (step.to ?? step.route);
            if (to && to !== path) router.navigate(to as never);
          }}
          onPractice={() => tryPractice(step)}
          onSkip={advance}
          onEnd={stop}
        />
      ) : null}
      {finished ? (
        <FinishedCard
          track={getTrack(finished)}
          onGuide={() => { setFinished(null); router.navigate('/guide' as never); }}
          onReplay={() => { const id = finished; setFinished(null); start(id); }}
          onClose={() => setFinished(null)}
        />
      ) : null}
      {!run && hint ? (
        <HintCard hint={hint} onClose={() => setHint(null)} />
      ) : null}
    </Ctx.Provider>
  );
}

/* ---------- pieces ---------- */

function Ring({ rect }: { rect: LayoutRectangle }) {
  const round = Math.min(rect.width, rect.height) >= 44;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill]}>
      <View style={{
        position: 'absolute', left: rect.x - 6, top: rect.y - 6, width: rect.width + 12, height: rect.height + 12,
        borderRadius: round ? 999 : 16, borderWidth: 2, borderColor: C.orange,
      }} />
    </View>
  );
}

function Lift({ children, from }: { children: ReactNode; from: 'bottom' | 'top' }) {
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) {
      a.setValue(1);
      return;
    }
    Animated.timing(a, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [a, reduced]);
  return (
    <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [from === 'bottom' ? 18 : -18, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

function useCardPlacement(below: boolean) {
  const ins = useSafeAreaInsets();
  const path = usePathname();
  const bar = TABS.includes(path) ? 100 : 16;
  return below
    ? { left: 16, right: 16, bottom: ins.bottom + bar }
    : { left: 16, right: 16, top: ins.top + 10 };
}

function TourCard({ track, step, index, path, below, progress, onTake, onPractice, onSkip, onEnd }: {
  track: GuideTrack; step: GuideStep; index: number; path: string; below: boolean; progress: ReturnType<typeof useGuideProgress>['progress'];
  onTake: () => void; onPractice: () => void; onSkip: () => void; onEnd: () => void;
}) {
  const place = useCardPlacement(below);
  const count = track.steps.length;
  const here = step.route ? path === step.route : true;
  const selfStep = !!step.to && step.route === step.to && here;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Lift from={below ? 'bottom' : 'top'}>
        <View style={[s.card, place]} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={s.eyebrow} numberOfLines={1}>{track.title.toUpperCase()} · {index + 1} OF {count}</Text>
            <View style={{ flex: 1 }} />
            <Pressable onPress={onEnd} accessibilityRole="button" accessibilityLabel="End the tour" hitSlop={6}
              style={{ minWidth: 48, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' }}>
              <Text style={s.quiet}>End</Text>
            </Pressable>
          </View>
          <Text style={s.title}>{step.title}</Text>
          {step.hint ? <Text style={s.text}>{step.hint}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
            {step.done === 'practice' ? (
              <Pressable onPress={onPractice} accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]}>
                <Text style={s.primaryText}>Try it</Text>
              </Pressable>
            ) : selfStep ? (
              <Pressable onPress={onSkip} accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]}>
                <Text style={s.primaryText}>Next</Text>
              </Pressable>
            ) : !here ? (
              <Pressable onPress={onTake} accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]}>
                <Text style={s.primaryText}>Take me there</Text>
              </Pressable>
            ) : (
              <View style={{ minHeight: 48, justifyContent: 'center' }}>
                <Text style={s.waiting}>Do it on the screen</Text>
              </View>
            )}
            <Pressable onPress={onSkip} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={s.quiet}>Skip</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 14 }}>
            {track.steps.map((st, i) => (
              <View key={st.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= index ? C.orange : 'rgba(255,255,255,0.22)' }} />
            ))}
            <Text style={s.count}>{percent(progress, track.id, count)}%</Text>
          </View>
        </View>
      </Lift>
    </View>
  );
}

function FinishedCard({ track, onGuide, onReplay, onClose }: { track: GuideTrack | null; onGuide: () => void; onReplay: () => void; onClose: () => void }) {
  const place = useCardPlacement(true);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Lift from="bottom">
        <View style={[s.card, place]} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={s.tick}><DrawTick size={22} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{track ? `${track.title} complete` : 'Track complete'}</Text>
              <Text style={s.text}>Replay it any time from Learn STEER.</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 }}>
            <Pressable onPress={onGuide} accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]}>
              <Text style={s.primaryText}>Back to the guide</Text>
            </Pressable>
            <Pressable onPress={onReplay} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={s.quiet}>Replay</Text>
            </Pressable>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}>
            <Text style={[s.quiet, { textAlign: 'center' }]}>Close</Text>
          </Pressable>
        </View>
      </Lift>
    </View>
  );
}

function HintCard({ hint, onClose }: { hint: Hint; onClose: () => void }) {
  const place = useCardPlacement(true);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Lift from="bottom">
        <View style={[s.card, place]} accessibilityLiveRegion="polite">
          <Text style={s.eyebrow}>WHERE IS…?</Text>
          <Text style={[s.title, { marginTop: 6 }]}>{hint.title}</Text>
          <Text style={s.text}>{hint.sub}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 6 }}>
            <Text style={s.quiet}>Got it</Text>
          </Pressable>
        </View>
      </Lift>
    </View>
  );
}

function PracticeWrite({ practice, onDone }: {
  practice: { title: string; label: string; placeholder: string; button: string; done: string };
  onDone: () => void;
}) {
  const [text, setText] = useState('');
  const overlay = useOverlay();
  return (
    <View>
      <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 22, color: C.ink3, marginTop: 8 }}>
        This is practice. Nothing is saved and nothing leaves STEER.
      </Text>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: C.ink3, marginTop: 16 }}>{practice.label}</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={practice.placeholder}
        placeholderTextColor={C.ink3}
        accessibilityLabel={practice.label}
        autoFocus
        style={{ minHeight: 52, borderRadius: radius.input, paddingHorizontal: 14, marginTop: 6, backgroundColor: '#fff', borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)', fontFamily: font.body, fontSize: 16, color: C.ink }}
      />
      <Pressable
        onPress={() => {
          overlay.toast(practice.done);
          onDone();
        }}
        accessibilityRole="button"
        accessibilityState={{ disabled: !text.trim() }}
        disabled={!text.trim()}
        style={({ pressed }) => [s.primary, { marginTop: 16, alignSelf: 'stretch', justifyContent: 'center', opacity: text.trim() ? (pressed ? 0.85 : 1) : 0.45 }]}
      >
        <Text style={s.primaryText}>{practice.button}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    position: 'absolute', borderRadius: 22, padding: 16, backgroundColor: 'rgba(14,10,8,0.97)',
    borderWidth: 1, borderColor: 'rgba(255,140,60,0.55)',
  },
  eyebrow: { fontFamily: font.bodyBold, fontSize: 11, letterSpacing: 1.1, color: 'rgba(255,255,255,0.62)' },
  title: { fontFamily: font.head, fontSize: 19, lineHeight: 24, color: '#fff', marginTop: 4 },
  text: { fontFamily: font.body, fontSize: 14.5, lineHeight: 21, color: 'rgba(255,255,255,0.82)', marginTop: 6 },
  waiting: { fontFamily: font.bodyMedium, fontSize: 14, color: 'rgba(255,255,255,0.72)' },
  quiet: { fontFamily: font.bodySemi, fontSize: 15, color: 'rgba(255,255,255,0.75)', textDecorationLine: 'underline' },
  primary: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: font.bodySemi, fontSize: 16, color: '#fff' },
  count: { fontFamily: font.bodyBold, fontSize: 11, color: 'rgba(255,255,255,0.62)', marginLeft: 4 },
  tick: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
});
