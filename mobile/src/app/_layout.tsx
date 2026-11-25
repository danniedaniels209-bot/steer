/* Root of the phone app: fonts, safe areas, sheets/toasts, the in-app guide, and the STEER runtime (local data,
   session, sync) started once - the same start-up the app had before screens existed. */
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { InterTight_600SemiBold, InterTight_700Bold } from '@expo-google-fonts/inter-tight';
import { useFonts } from 'expo-font';
import { requireOptionalNativeModule } from 'expo';
import { Stack, router } from 'expo-router';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { rearmTodayReminders } from '@/dayplan/sync';
import { UpdateNotice } from '@/device/UpdateNotice';
import { startAppUpdateChecks } from '@/device/updates';
import { startIncomingCallListener } from '@/calls/incoming';
import { loadTodayShown } from '@/ui/Animations';
import { FeatureRouteNotice } from '@/features/FeatureRouteNotice';
import { GuideOffer } from '@/features/guide/GuideOffer';
import { GuideTourProvider } from '@/features/guide/GuideTour';
import { AdminModeFrame } from '@/me/AdminModeFrame';
import { GlobalBottomBar } from '@/ui/AppNav';
import { FloatingSteer } from '@/steer/FloatingSteer';
import { LoadProblemBanner } from '@/features/loadproblem/LoadProblem';
import { WakingNotice } from '@/features/waking/WakingNotice';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { setAppIdentity } from '@/api/client';
import { syncTimeZone } from '@/features/timezone';

// before any request: tell the server which app and version is asking (it refuses versions the owner retired)
setAppIdentity(Platform.OS, Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? null);
import { getMobileRuntime, type MobileRuntime } from '@/runtime';
import { GuideProvider, OverlayProvider, color } from '@/ui';

void loadTodayShown();

export default function RootLayout() {
  const [fontsReady] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, InterTight_600SemiBold, InterTight_700Bold });

  useEffect(() => {
    let disposed = false;
    let runtime: MobileRuntime | undefined;
    let stopUpdates: (() => void) | undefined;
    let stopCalls: (() => void) | undefined;
    void getMobileRuntime().then(async (instance) => {
      if (disposed) return;
      runtime = instance;
      // Offline storage can be missing (the web version, or a phone short on space): carry on online-only.
      try { await instance.start(); }
      catch (e) { console.warn('STEER offline storage unavailable; working online only:', e instanceof Error ? e.message : String(e)); }
      // the account uses the phone's time zone, so the AI's '9am' is local 9am
      void syncTimeZone(instance.api);
      // ring when someone calls while the app is open
      if (!disposed) stopCalls = startIncomingCallListener(instance.api, (id) => router.push(`/calls/${id}` as never));
      // over-the-air updates and the version policy (does nothing in development or when updates are off)
      // only when this build actually contains the update module (older builds and dev clients may not)
      if (requireOptionalNativeModule('ExpoUpdates')) {
        void startAppUpdateChecks().then((stop) => { if (disposed) stop(); else stopUpdates = stop; }).catch(() => {});
      }
      // Android drops a force-stopped app's scheduled reminders; re-register today's day-plan reminders after start-up.
      if (Platform.OS !== 'web') await rearmTodayReminders().catch(() => {});
    }).catch((e) => { console.error('STEER could not start:', e instanceof Error ? e.message : String(e)); });
    return () => { disposed = true; runtime?.stop(); stopUpdates?.(); stopCalls?.(); };
  }, []);

  if (!fontsReady) return null;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <OverlayProvider>
        <GuideProvider>
          <GuideTourProvider>
            <StatusBar style="dark" />
            <AdminModeFrame>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.mist }, animation: 'slide_from_right' }} />
            </AdminModeFrame>
            <GlobalBottomBar />
            <FloatingSteer />
            <GuideOffer />
            <WakingNotice />
            <LoadProblemBanner />
            <FeatureRouteNotice />
            <UpdateNotice />
          </GuideTourProvider>
        </GuideProvider>
      </OverlayProvider>
    </SafeAreaProvider>
  );
}
