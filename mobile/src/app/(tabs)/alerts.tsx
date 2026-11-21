/* S14 Alerts - matches screens-final/S14-Alerts.jpg. Real: GET /v1/notifications (+ held during quiet hours),
   mark one / all read, show held now. Approval alerts are the dark orange card; each alert opens its item. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { DataView, Glass, Icon, IconButton, Lift, Page, Screen, TipTarget, call, color as C, dayGroup, font, type, useEngine, useOverlay, type IconName } from '@/ui';

type Alert = { id: string; title: string; body?: string | null; category?: string | null; is_read: boolean; action_url?: string | null; created_at: string };
const icon = (c?: string | null): IconName => /approv|decision/.test(c ?? '') ? 'check' : /message|chat|email|sent/.test(c ?? '') ? 'send' : /money|finance|bill|sale/.test(c ?? '') ? 'wallet' : /calendar|remind|event/.test(c ?? '') ? 'cal' : /plan|task|brief/.test(c ?? '') ? 'doc' : 'bell';
const target = (a: Alert) => { const u = a.action_url ?? ''; return u.startsWith('#/') ? '/' + u.slice(2) : u.startsWith('/') && !u.startsWith('/v1') ? u : /approv/.test(a.category ?? '') ? '/approvals' : ''; };
const when = (iso: string) => { const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z'); const tm = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const g = dayGroup(iso); return g === 'Today' ? tm : `${g === 'Yesterday' ? 'Yesterday' : t.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${tm}`; };

export default function Alerts() {
  const o = useOverlay();
  const d = useEngine(async (api) => ({
    list: await api.request<Alert[]>('/v1/notifications?limit=100'),
    held: await api.request<Alert[]>('/v1/notifications?status=held&limit=200').catch(() => [] as Alert[]),
  }));
  const open = (a: Alert) => { call((api) => api.request(`/v1/notifications/${a.id}/read`, { method: 'POST' })).catch(() => {}); const t = target(a); if (t) router.push(t as never); else d.reload(); };
  const card = (a: Alert, i: number) => {
    const hot = /approv/.test(a.category ?? ''), t = target(a);
    const inner = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: hot ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.88)', borderWidth: hot ? 1 : 0, borderColor: 'rgba(255,255,255,0.2)' }}>
          <Icon name={icon(a.category)} color={hot ? '#fff' : C.ink} />
        </View>
        <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: hot ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)' }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: hot ? '#fff' : C.ink }}>{a.title}{a.is_read ? '' : '  •'}</Text>
          {a.body ? <Text style={[type.rowSub, hot && { color: 'rgba(255,255,255,0.78)' }]} numberOfLines={2}>{a.body}</Text> : null}
          <Text style={[type.rowSub, { fontSize: 12.5, marginTop: 4 }, hot && { color: 'rgba(255,255,255,0.7)' }]}>{when(a.created_at)}</Text>
        </View>
        {t ? <Icon name="arrow" size={18} color={hot ? '#fff' : C.ink} /> : null}
      </View>
    );
    return (
      <Lift key={a.id} i={i}>
        <Pressable onPress={() => open(a)} accessibilityRole="button" accessibilityLabel={`${a.is_read ? '' : 'Unread. '}${a.title}. ${a.body ?? ''}`} style={{ marginBottom: 10 }}>
          {hot ? <LinearGradient colors={['#141414', '#2a120a', '#D9480A', '#FF7A2A']} locations={[0, 0.45, 0.82, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ borderRadius: 22 }}>{inner}</LinearGradient>
            : <Glass strong>{inner}</Glass>}
        </Pressable>
      </Lift>
    );
  };
  const group = (label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, marginBottom: 10 }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 14, letterSpacing: 1.1, color: C.ink }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(0,0,0,0.14)' }} />
    </View>
  );
  return (
    <Screen bg="notifications" mistTop>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 66, paddingHorizontal: 20, paddingTop: 6 }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: font.head, fontSize: 34, letterSpacing: -1, color: C.ink }}>Alerts</Text>
        <TipTarget tip={{ key: 'S14:read', title: 'Clear the dots', text: 'Marks every alert as read. Nothing is deleted.' }}>
          <Pressable onPress={() => call((api) => api.request('/v1/notifications/read-all', { method: 'POST' })).then(() => { o.toast('All marked read'); d.reload(); }).catch((e: Error) => o.toast(e.message))}
            accessibilityRole="button"><Glass strong radius={999} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}><Text style={type.chip}>Mark all read</Text></Glass></Pressable>
        </TipTarget>
        <IconButton icon="gear" label="Alert settings" onPress={() => router.push('/me/notifications' as never)} />
      </View>
      <Page>
        <DataView load={d} reload={d.reload} what="alerts" emptyWhen={(x) => !x.list.length && !x.held.length} empty={{ icon: 'bell', title: "You're all caught up", text: 'New alerts from STEER show up here.' }}>
          {({ list, held }) => {
            const today = list.filter((a) => dayGroup(a.created_at) === 'Today'), earlier = list.filter((a) => dayGroup(a.created_at) !== 'Today');
            return (
              <View>
                {held.length ? (
                  <Glass strong style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 16, paddingRight: 10, marginTop: 14 }}>
                    <Icon name="bellx" size={24} />
                    <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 15.5, color: C.ink }}>{held.length} held during quiet hours</Text>
                    <Pressable onPress={() => call((api) => api.request('/v1/notifications/flush', { method: 'POST' })).then(d.reload).catch((e: Error) => o.toast(e.message))}
                      accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontFamily: font.bodySemi, color: '#fff' }}>Show now</Text><Icon name="arrow" size={16} color="#fff" />
                    </Pressable>
                  </Glass>
                ) : null}
                {today.length ? <>{group('TODAY')}{today.map(card)}</> : null}
                {earlier.length ? <>{group('EARLIER')}{earlier.map(card)}</> : null}
              </View>
            );
          }}
        </DataView>
      </Page>
    </Screen>
  );
}
