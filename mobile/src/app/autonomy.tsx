/* S22 Autonomy rules - matches screens-final/S22-Autonomy-rules.jpg (the same decision as the onboarding's
   "How far should STEER go?"). Real: GET/PUT /v1/autonomy, POST /v1/autonomy/reset. */
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DataView, Glass, GoButton, Icon, Page, Screen, StTop, Sub, TipTarget, call, color as C, font, humanize, type, useEngine, useOverlay, type IconName } from '@/ui';

type Area = { area: string; level: string; description: string };
const LV: [string, string][] = [['off', 'Off'], ['suggest', 'Suggest'], ['draft', 'Draft'], ['approve', 'Ask first'], ['act', 'Act']];
const ICON: Record<string, IconName> = { email: 'mail', messages: 'chat', money: 'wallet', shop: 'bag2', calendar: 'cal', tasks: 'tasks', content: 'pen', study: 'book', documents: 'folder', travel: 'send', contacts: 'user', habits: 'check', spaces: 'grid' };
const DEF: Record<string, string> = { email: 'draft', messages: 'draft', money: 'draft', shop: 'approve', calendar: 'draft', tasks: 'approve', content: 'draft', study: 'approve', documents: 'approve', travel: 'approve', contacts: 'approve', habits: 'approve', spaces: 'draft' };

export default function Autonomy() {
  const o = useOverlay();
  const d = useEngine((api) => api.request<{ areas: Area[] }>('/v1/autonomy').then((r) => r.areas));
  const [cur, setCur] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  /* depend on the loaded data itself: the useEngine result object is new on every render */
  const loaded = d.state === 'ok' ? d.data : undefined;
  useEffect(() => { if (loaded) { setCur(Object.fromEntries(loaded.map((a) => [a.area, a.level]))); setDirty(false); } }, [loaded]); // eslint-disable-line react-hooks/set-state-in-effect
  const areas = d.state === 'ok' ? d.data : [];
  const vals = areas.map((a) => cur[a.area]);
  const preset = !areas.length ? '' : vals.every((v) => v === 'suggest') ? 'careful' : vals.every((v) => v === 'act') ? 'handsoff' : areas.every((a) => cur[a.area] === (DEF[a.area] ?? 'draft')) ? 'balanced' : '';
  const apply = (p: string) => { setCur(Object.fromEntries(areas.map((a) => [a.area, p === 'careful' ? 'suggest' : p === 'handsoff' ? 'act' : DEF[a.area] ?? 'draft']))); setDirty(true); };
  return (
    <Screen bg="onboarding-autonomy" nav={false}
      dock={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Pressable onPress={() => o.confirm({ title: 'Reset to the defaults?', lines: [['What changes', "Every area goes back to STEER's default"]], confirm: 'Reset',
          onConfirm: async () => { await call((api) => api.request('/v1/autonomy/reset', { method: 'POST' })); d.reload(); return 'Back to the defaults'; } })}
          accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink, textDecorationLine: 'underline' }}>Reset</Text></Pressable>
        <View style={{ flex: 1 }}><GoButton label="Save changes" disabled={!dirty} onPress={() => call((api) => api.request('/v1/autonomy', { method: 'PUT', body: cur })).then(() => { o.toast('Saved'); d.reload(); }).catch((e: Error) => o.toast(e.message))} /></View>
      </View>}>
      <StTop />
      <Page>
        <Text accessibilityRole="header" style={{ fontFamily: font.head, fontSize: 30, lineHeight: 33, letterSpacing: -0.8, color: C.ink }}>How far should STEER go?</Text>
        <Sub>Choose how much autonomy STEER has in different areas, from suggestions to taking action for you.</Sub>
        <TipTarget tip={{ key: 'S22:preset', title: 'One tap for everything', text: 'Pick a preset, then fine-tune any area below.' }}>
          <Glass strong radius={999} style={{ flexDirection: 'row', gap: 4, padding: 4, marginTop: 18 }}>
            {[['careful', 'Careful'], ['balanced', 'Balanced'], ['handsoff', 'Hands-off']].map(([k, l]) => (
              <Pressable key={k} onPress={() => apply(k ?? '')} accessibilityRole="button" accessibilityState={{ selected: preset === k }} style={{ flex: 1, minHeight: 46, borderRadius: 999, overflow: 'hidden' }}>
                {preset === k ? <LinearGradient colors={['#FF8A3D', '#F2600F']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: '#fff' }}>{l}</Text></LinearGradient>
                  : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>{l}</Text></View>}
              </Pressable>
            ))}
          </Glass>
        </TipTarget>
        <DataView load={d} reload={d.reload} what="autonomy settings" empty={{ title: 'No areas', text: 'STEER has no areas to set yet.' }}>
          {() => areas.map((a) => (
            <Glass key={a.area} strong radius={20} style={{ padding: 12, marginTop: 10 }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center' }}><Icon name={ICON[a.area] ?? 'spark'} /></View>
                <View style={{ flex: 1 }}><Text style={type.rowTitle}>{humanize(a.area)}</Text><Text style={type.rowSub}>{a.description}</Text></View>
              </View>
              <View accessibilityRole="radiogroup" accessibilityLabel={humanize(a.area)} style={{ flexDirection: 'row', gap: 2, padding: 3, marginTop: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.7)' }}>
                {LV.map(([k, l]) => (
                  <Pressable key={k} onPress={() => { setCur({ ...cur, [a.area]: k }); setDirty(true); }} accessibilityRole="radio" accessibilityState={{ checked: cur[a.area] === k }}
                    style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: cur[a.area] === k ? C.ink : 'transparent' }}>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: cur[a.area] === k ? '#fff' : C.ink2 }}>{l}</Text>
                  </Pressable>
                ))}
              </View>
            </Glass>
          ))}
        </DataView>
        <Text style={[type.body, { fontSize: 13.5, marginTop: 14 }]}>Sending, paying, publishing and deleting always ask you first, whatever you choose.</Text>
      </Page>
    </Screen>
  );
}
