/* The five tabs with the floating bottom bar: Today · Chat · STEER · Shop · Me. Screens that show the bar in the final
   images (Decisions, Alerts, Activity, Job detail, Dictate, Code studio) live here too. The bar draws only the five
   tabs (not href:null, which in SDK 58 also blocks navigating to the screen);
   the bar lights the tab they belong to. */
import { Tabs, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { getMobileRuntime } from '@/runtime';
import { BottomBar } from '@/ui';

const HIDDEN = ['approvals', 'alerts', 'activity', 'steer/job/[id]', 'steer/dictate', 'code/index', 'me/devices/index', 'me/routines/index', 'me/night', 'me/admin/index', 'me/admin/releases', 'care/index', 'care/insights'];

/* The tabs need a signed-in person. On the first open of a run, the splash (Launch) shows first and sends people on;
   after that, anyone who isn't signed in is sent to Sign in. */
let splashShown = false;

export default function TabsLayout() {
  /* First open of a run: show nothing here (no flash of Today) and hand over to the splash. */
  const [firstRun] = useState(() => !splashShown);
  useEffect(() => {
    if (firstRun) { splashShown = true; const t = setTimeout(() => router.replace('/launch' as never), 0); return () => clearTimeout(t); }
    let alive = true;
    void getMobileRuntime().then(async (rt) => { await rt.api.restore(); if (alive && !rt.api.currentSession) router.replace('/sign-in' as never); }).catch(() => {});
    return () => { alive = false; };
  }, [firstRun]);
  if (firstRun) return <View style={{ flex: 1, backgroundColor: '#F2F2F2' }} />;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <BottomBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="steer" />
      <Tabs.Screen name="shop" />
      <Tabs.Screen name="me" />
      {HIDDEN.map((name) => <Tabs.Screen key={name} name={name} />)}
    </Tabs>
  );
}
