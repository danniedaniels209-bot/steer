/* Sheets that slide up, the exact-content confirm (nothing leaves STEER without it), and short toasts.
   Wrap the app in <OverlayProvider>; screens call useOverlay(). */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './Glass';
import { GoButton } from './GoButton';
import { DrawTick } from './Animations';
import { Icon } from './Icon';
import { useReducedMotion } from './motion';
import { color as C, font, radius, space, type } from './tokens';

type SheetContent = (close: () => void) => ReactNode;
type ConfirmArgs = { title: string; note?: string; lines: [string, string][]; confirm?: string; onConfirm: () => Promise<string | void> | string | void };
type Ctx = { sheet: (title: string, content: SheetContent) => void; close: () => void; confirm: (a: ConfirmArgs) => void; toast: (msg: string, undo?: () => void) => void };
const OverlayCtx = createContext<Ctx | null>(null);
export const useOverlay = (): Ctx => {
  const c = useContext(OverlayCtx);
  if (!c) throw new Error('useOverlay needs <OverlayProvider>');
  return c;
};

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ id: number; title: string; content: SheetContent; closeSelf: () => void } | null>(null);
  const [toastMsg, setToast] = useState<{ msg: string; undo?: () => void; id: number } | null>(null);
  const nextId = useRef(0);
  const close = useCallback(() => setOpen(null), []);
  const makeCloser = useCallback(
    (id: number) => () => setOpen((cur) => (cur?.id === id ? null : cur)),
    [],
  );
  const sheet = useCallback(
    (title: string, content: SheetContent) => {
      const id = ++nextId.current;
      setOpen({ id, title, content, closeSelf: makeCloser(id) });
    },
    [makeCloser],
  );
  const toast = useCallback((msg: string, undo?: () => void) => setToast({ msg, undo, id: Date.now() }), []);
  const confirm = useCallback(
    (a: ConfirmArgs) => {
      const id = ++nextId.current;
      setOpen({
        id,
        title: a.title,
        content: (done) => <ConfirmBody {...a} done={done} toast={toast} />,
        closeSelf: makeCloser(id),
      });
    },
    [makeCloser, toast],
  );
  const value = useMemo(() => ({ sheet, close, confirm, toast }), [sheet, close, confirm, toast]);
  return (
    <OverlayCtx.Provider value={value}>
      {children}
      <Sheet open={!!open} title={open?.title ?? ''} onClose={close}>{open ? open.content(open.closeSelf) : null}</Sheet>
      {toastMsg ? <Toast key={toastMsg.id} msg={toastMsg.msg} undo={toastMsg.undo} onDone={() => setToast(null)} /> : null}
    </OverlayCtx.Provider>
  );
}

/** Height of the on-screen keyboard (0 when hidden). Measured directly: KeyboardAvoidingView is unreliable inside
    Android modals, especially on edge-to-edge phones, where it let the keyboard cover forms. */
function useKeyboardHeight(): number {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKb(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return kb;
}

function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const kb = useKeyboardHeight();
  // with the keyboard up, the sheet sits on top of it and shrinks to the space left, so the field and Save stay visible
  const room = kb ? Math.max(180, height - kb - ins.top - 120) : Math.round(height * 0.72);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[s.sheet, { bottom: kb, paddingBottom: kb ? 12 : ins.bottom + 22 }]} accessibilityViewIsModal>
        <View style={s.grab} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: font.head, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: C.ink }}>{title}</Text>
          <IconButton icon="close" label="Close" onPress={onClose} />
        </View>
        <ScrollView style={{ maxHeight: room }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
      </View>
    </Modal>
  );
}

/* Exact content first, a deliberate confirm, then the honest result. */
function ConfirmBody({ note, lines, confirm = 'Confirm', onConfirm, done, toast }: ConfirmArgs & { done: () => void; toast: (m: string) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [err, setErr] = useState('');
  const go = async () => {
    if (state === 'busy') return;
    setState('busy');
    try {
      const msg = await onConfirm();
      done();
      if (msg) toast(msg);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'That did not work. Nothing was changed.');
      setState('error');
    }
  };
  return (
    <View>
      {note ? <Text style={[type.body, { marginTop: 8 }]}>{note}</Text> : null}
      <View style={s.exact}>
        {lines.map(([k, v], i) => (
          <View key={i} style={{ marginTop: i ? 12 : 0 }}>
            <Text style={type.label}>{k}</Text>
            <Text style={{ fontFamily: font.body, fontSize: 16, lineHeight: 24, color: C.ink, marginTop: 3 }}>{v}</Text>
          </View>
        ))}
      </View>
      {state === 'error' ? <Text style={[type.body, { color: C.orangeInk, marginTop: 10 }]}>{err}</Text> : null}
      <View style={{ marginTop: 18 }}>
        <GoButton label={state === 'busy' ? 'Working…' : state === 'error' ? 'Try again' : confirm} onPress={go} disabled={state === 'busy'} />
      </View>
      <Pressable onPress={done} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>Cancel</Text>
      </Pressable>
    </View>
  );
}

/* A toast about a problem shows an alert mark, never a success tick. */
const PROBLEM = /(couldn|can't|cannot|can not|unable|failed|fail|error|invalid|denied|not |no |missing|try again|first|offline|reach|wrong|expired|too )/i;

function Toast({ msg, undo, onDone }: { msg: string; undo?: () => void; onDone: () => void }) {
  const ins = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: reduced ? 1 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const t = setTimeout(() => Animated.timing(a, { toValue: 0, duration: reduced ? 1 : 220, useNativeDriver: true }).start(onDone), 4500);
    return () => clearTimeout(t);
  }, [a, onDone, reduced]);
  return (
    /* box-none: the toast never blocks taps on what is underneath, only its own Undo */
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', padding: 16, paddingBottom: ins.bottom + 176 }]}>
      <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert"
        style={[s.toast, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
        {PROBLEM.test(msg) ? <Icon name="alert" size={18} color={C.orange2} /> : <DrawTick size={20} color={C.orange2} />}
        <Text style={{ flex: 1, fontFamily: font.bodyMedium, fontSize: 15, color: '#fff' }}>{msg}</Text>
        {undo ? <Pressable onPress={() => { undo(); onDone(); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}>
          <Text style={{ fontFamily: font.bodyBold, color: C.orange2, textDecorationLine: 'underline' }}>Undo</Text></Pressable> : null}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,10,10,0.4)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: 10, paddingHorizontal: space.gutter, backgroundColor: 'rgba(246,246,246,0.98)' },
  grab: { width: 42, height: 5, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.25)', alignSelf: 'center', marginBottom: 10 },
  exact: { borderRadius: 18, padding: 16, marginTop: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingVertical: 12, paddingLeft: 16, paddingRight: 12, backgroundColor: C.ink },
});
