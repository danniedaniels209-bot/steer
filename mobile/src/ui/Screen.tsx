/* A screen: full-bleed background (photo, the user's orange-to-black, or the chat black), safe areas, scrolling
   content that ends above the floating bottom bar, a light mist at the top on darker photos, and an optional
   primary action docked just above the bar. */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SpinWheel, haptic } from './Animations';
import { useGlobalBarVisible } from './navState';
import { BACKGROUNDS, type BackgroundName } from './backgrounds';
import { agentGradient, agentStops, color as C, space } from './tokens';

export const BAR_SPACE = 92; // room for the floating bottom bar

export function Screen({ bg, agent, chat, mistTop, nav = true, dock, children, scroll = true, onRefresh }: {
  bg?: BackgroundName; agent?: boolean; chat?: boolean; mistTop?: boolean; nav?: boolean; dock?: ReactNode; children: ReactNode; scroll?: boolean;
  /** Pull down to refresh: an orange spinner, and the STEER wheel turns at the top while the real reload runs. */
  onRefresh?: () => unknown;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const pull = onRefresh ? () => {
    setRefreshing(true);
    haptic.tap();
    void Promise.resolve(onRefresh()).catch(() => {}).finally(() => setTimeout(() => setRefreshing(false), 350));
  } : undefined;
  const ins = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const globalBar = useGlobalBarVisible();
  /* while the keyboard is open the bottom bar is hidden, so the content sits right above the keyboard */
  const withBar = nav || globalBar;
  const bottom = kb ? 10 : (withBar ? BAR_SPACE : 12) + ins.bottom * (withBar ? 0.5 : 1);
  return (
    <View style={{ flex: 1, backgroundColor: agent || chat ? '#000' : C.mist }}>
      <StatusBar style={agent || chat ? 'light' : 'dark'} />
      {bg ? <Image source={BACKGROUNDS[bg]} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '55%' }} transition={450} accessible={false} /> : null}
      {agent ? <LinearGradient colors={agentGradient} locations={agentStops} start={{ x: 0.3, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
      {chat ? <View style={[StyleSheet.absoluteFill, { borderWidth: 0, shadowColor: C.orange }]}>
        <LinearGradient colors={['rgba(255,91,18,0.55)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(200,40,0,0.5)']} locations={[0, 0.18, 0.75, 1]} style={StyleSheet.absoluteFill} />
      </View> : null}
      {mistTop ? <LinearGradient pointerEvents="none" colors={['rgba(242,242,242,0.86)', 'rgba(242,242,242,0.55)', 'rgba(242,242,242,0)']} locations={[0, 0.32, 0.58]} style={StyleSheet.absoluteFill} /> : null}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: ins.top, paddingBottom: dock ? 0 : bottom }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          refreshControl={pull ? <RefreshControl refreshing={refreshing} onRefresh={pull} colors={[C.orange]} tintColor={C.orange} progressBackgroundColor="#fff" progressViewOffset={ins.top} /> : undefined}>
          {refreshing ? <View style={{ alignItems: 'center', paddingTop: 6 }} accessibilityLabel="Refreshing"><SpinWheel /></View> : null}
          <View style={{ flex: 1 }}>{children}</View>
          {dock ? <View style={{ paddingHorizontal: space.gutter, paddingTop: 14, paddingBottom: bottom }}>{dock}</View> : null}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingTop: ins.top, paddingBottom: dock ? 0 : bottom }}>
          {/* fills the height so a virtualized list (FlatList) can scroll inside it, above the pinned dock */}
          <View style={{ flex: 1 }}>{children}</View>
          {dock ? <View style={{ paddingHorizontal: space.gutter, paddingTop: 14, paddingBottom: bottom }}>{dock}</View> : null}
        </View>
      )}
      </KeyboardAvoidingView>
      {/* the phone's status bar keeps a soft strip of the screen's own colour, so scrolled content fades out under it */}
      <LinearGradient pointerEvents="none" colors={agent ? ['rgba(255,138,42,0.96)', 'rgba(255,138,42,0)'] : chat ? ['rgba(0,0,0,0.92)', 'rgba(0,0,0,0)'] : ['rgba(242,242,242,0.94)', 'rgba(242,242,242,0)']}
        locations={[0.55, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: ins.top + 14 }} />
    </View>
  );
}

/* Page body with the side gutters. */
export function Page({ children }: { children: ReactNode }) {
  return <View style={{ paddingHorizontal: space.gutter, flex: 1 }}>{children}</View>;
}

/* True while the on-screen keyboard is open (Android and iPhone). */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return open;
}
