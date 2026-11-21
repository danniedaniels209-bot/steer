import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getMobileRuntime, type MobileRuntime } from '../runtime';
import { rearmTodayReminders } from '../dayplan/sync';
import { palette } from '../ui/theme';

/**
 * Foreground presentation. This shows the same text and sound the system would
 * show when the app is closed; it does not invent a reminder that was not set.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  useEffect(() => {
    let disposed = false;
    let runtime: MobileRuntime | undefined;
    void getMobileRuntime()
      .then(async (instance) => {
        if (disposed) return;
        runtime = instance;
        await instance.start();
      })
      .catch(() => {
        // The timetable is local-first; a failed session does not block it.
        console.error('STEER local data initialization failed');
      });
    return () => {
      disposed = true;
      runtime?.stop();
    };
  }, []);

  useEffect(() => {
    // Android forgets this app's scheduled alarms after a force-stop; re-register
    // them as soon as the app is opened again (D1, answer a).
    void rearmTodayReminders().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.ink },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen
          name="day-plan"
          options={{ animation: 'slide_from_right', gestureEnabled: false }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}
