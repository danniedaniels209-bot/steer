/* Root of the phone app: fonts, safe areas, sheets/toasts, the in-app guide, and the STEER runtime (local data,
   session, sync) started once - the same start-up the app had before screens existed. */
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { InterTight_600SemiBold, InterTight_700Bold } from '@expo-google-fonts/inter-tight';
import { useFonts } from 'expo-font';
import { requireOptionalNativeModule } from 'expo';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { rearmTodayReminders } from '@/dayplan/sync';
import { UpdateNotice } from '@/device/UpdateNotice';
import { startAppUpdateChecks } from '@/device/updates';
import { startIncomingCallListener } from '@/calls/incoming';
import { loadTodayShown } from '@/ui/Animations';
import { FeatureRouteNotice } from '@/features/FeatureRouteNotice';
import { AdminModeFrame } from '@/me/AdminModeFrame';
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
      await instance.start();
      // ring when someone calls while the app is open
      if (!disposed) stopCalls = startIncomingCallListener(instance.api, (id) => router.push(`/calls/${id}` as never));
      // over-the-air updates and the version policy (does nothing in development or when updates are off)
      // only when this build actually contains the update module (older builds and dev clients may not)
      if (requireOptionalNativeModule('ExpoUpdates')) {
        void startAppUpdateChecks().then((stop) => { if (disposed) stop(); else stopUpdates = stop; }).catch(() => {});
      }
      // Android drops a force-stopped app's scheduled reminders; re-register today's day-plan reminders after start-up.
      await rearmTodayReminders();
    }).catch(() => { console.error('STEER local data initialization failed'); });
    return () => { disposed = true; runtime?.stop(); stopUpdates?.(); stopCalls?.(); };
  }, []);

  if (!fontsReady) return null;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <OverlayProvider>
        <GuideProvider>
          <StatusBar style="dark" />
          <AdminModeFrame>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.mist }, animation: 'slide_from_right' }} />
          </AdminModeFrame>
          <FeatureRouteNotice />
          <UpdateNotice />
        </GuideProvider>
      </OverlayProvider>
    </SafeAreaProvider>
  );
}
