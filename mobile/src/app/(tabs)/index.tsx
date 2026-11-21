/* S11 Today - matches docs/design/screens-final/S11-Today.jpg. Real data only: approvals waiting, onboarding state,
   STEER's running jobs, the latest briefing and the next task with a time. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { Approval, Briefing, Task } from '@/api/types';
import { featureVisible, useFeatureFlags } from '@/features/flags';
import { useFirstOpenToday } from '@/ui/Animations';
import { Glass, Headline, Icon, IconButton, Lift, Page, Screen, TipTarget, color as C, font, type, useEngine, type IconName } from '@/ui';

type TodayData = { needs: number; briefing: Briefing | null; next: Task | null; setupDone: boolean; running: number };

const PINS: [IconName, string, string][] = [['tasks', 'Tasks', '/tasks'], ['cal', 'Calendar', '/plan/calendar'], ['wallet', 'Money', '/money'], ['book', 'Learn', '/learn']];
const go = (r: string) => router.push(r as never);

export default function Today() {
  const { flags } = useFeatureFlags();
  const h = new Date().getHours();
  const greet = h < 12 ? 'morning.' : h < 17 ? 'afternoon.' : 'evening.';
  const d = useEngine<TodayData>(async (api) => {
    const soft = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
    const [approvals, briefing, tasks, onboarding, runs] = await Promise.all([
      api.approvals('pending') as Promise<Approval[]>,
      soft(api.latestBriefing(), null),
      soft(api.tasks(), [] as Task[]),
      soft(api.request<{ status?: string }>('/v1/onboarding'), { status: 'completed' }),
      soft(api.request<{ status: string }[]>('/v1/agent/runs?limit=20'), []),
    ]);
    const next = tasks.filter((t) => t.status === 'open' && t.due_at).sort((a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? ''))[0] ?? null;
    return { needs: approvals.length, briefing, next, setupDone: onboarding.status === 'completed', running: runs.filter((r) => r.status === 'running').length };
  });
  const data = d.state === 'ok' ? d.data : null;
  const offline = d.state === 'error';

  const firstToday = useFirstOpenToday();
  return (
    <Screen bg="trips-cinematic-sedan" onRefresh={() => d.reload()}
      dock={
        <TipTarget tip={{ key: 'S11:ask', title: 'Find anything', text: 'Search for a tool, or just say what you need.' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderRadius: 999, paddingHorizontal: 8, backgroundColor: 'rgba(14,14,14,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            {flags.tools ? <><Pressable onPress={() => go('/tools')} accessibilityRole="button" accessibilityLabel="All tools" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" color="#fff" /></Pressable>
            <View style={{ width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.25)' }} /></> : null}
            <Pressable onPress={() => go('/search')} accessibilityRole="search" accessibilityLabel="Search STEER: find a tool or ask STEER" style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="search" size={18} color="rgba(255,255,255,0.72)" />
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 16, color: 'rgba(255,255,255,0.72)' }}>Find a tool or ask STEER</Text>
            </Pressable>
            <Pressable onPress={() => go('/steer/voice')} accessibilityRole="button" accessibilityLabel="Talk to STEER" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" color="#fff" /></Pressable>
          </View>
        </TipTarget>
      }>
      <Page>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 13, letterSpacing: 1.3, color: C.ink }}>TODAY</Text>
            <Headline lines={[['Good', 'k'], [greet, 'g']]} size="l" inline />
          </View>
          <IconButton icon="scan" label="Scan a document" onPress={() => go('/scans')} />
          <IconButton icon="user" label="Me" onPress={() => go('/me')} />
        </View>

        <Lift i={1} still={!firstToday}>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <TipTarget tip={{ key: 'S11:decisions', title: 'Your decisions', text: 'When STEER needs your OK, it shows here. Nothing leaves without it.' }} style={{ flex: 1.55 }}>
              <Pressable onPress={() => go('/approvals')} accessibilityRole="button" style={{ flex: 1 }}>
                <LinearGradient colors={['#141414', '#2a120a', '#E2500C', '#FF7A2A']} locations={[0, 0.45, 0.8, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 12, minHeight: 92 }}>
                  <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,140,60,0.75)' }}><Icon name="check" color="#FFB070" size={26} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: font.head, fontSize: 17, color: '#fff' }}>{data && data.needs ? `${data.needs} ${data.needs === 1 ? 'needs' : 'need'} your OK` : 'Nothing waiting'}</Text>
                    <Text style={{ fontFamily: font.body, fontSize: 14, color: 'rgba(255,255,255,0.75)' }}>{data && data.needs ? 'Nothing leaves until you say so.' : "You're all clear."}</Text>
                  </View>
                </LinearGradient>
              </Pressable>
            </TipTarget>
            <Pressable onPress={() => go('/dayplan')} accessibilityRole="button" accessibilityLabel="Start here, plan your day" style={{ flex: 1 }}>
              <Glass strong style={{ flex: 1, padding: 12, minHeight: 92, justifyContent: 'space-between' }}>
                <Icon name="today" />
                <View><Text style={[type.rowTitle, { fontFamily: font.head }]}>Start here</Text><Text style={type.rowSub}>Plan your day</Text></View>
              </Glass>
            </Pressable>
          </View>
        </Lift>

        <Lift i={2} still={!firstToday}>
          <Pressable onPress={data && !data.setupDone ? () => go('/onboarding') : undefined} accessibilityRole={data && !data.setupDone ? 'button' : 'text'}>
            <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingLeft: 12, paddingRight: 18, marginTop: 10 }}>
              <LinearGradient colors={offline ? ['#bbb', '#bbb'] : ['rgba(255,91,18,0.1)', C.orange, '#FFE3C8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: 46, height: 10, borderRadius: 6 }} />
              <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>
                {offline ? 'Not connected to STEER' : !data ? 'Checking STEER…' : !data.setupDone ? 'Finish setting up STEER' : data.running ? `STEER is working on ${data.running} ${data.running === 1 ? 'thing' : 'things'}` : 'STEER is ready'}
              </Text>
              {data && !data.setupDone ? <Icon name="arrow" size={18} /> : null}
            </Glass>
          </Pressable>
        </Lift>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 12 }}>
          <Text style={[type.title]}>Pinned</Text>
        </View>
        <TipTarget tip={{ key: 'S11:pins', title: 'Your shortcuts', text: 'The places you use most, one tap away.' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {PINS.filter(([, , r]) => featureVisible(r, flags)).map(([i, l, r]) => (
              <Pressable key={r} onPress={() => go(r)} accessibilityRole="button" style={{ alignItems: 'center', gap: 8, width: '24%' }}>
                <Glass strong radius={26} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}><Icon name={i} /></Glass>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>{l}</Text>
              </Pressable>
            ))}
          </View>
        </TipTarget>

        <Lift i={3} still={!firstToday}>
          <Pressable onPress={() => go('/briefing')} accessibilityRole="button">
            <Glass strong style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginTop: 14 }}>
              <Icon name="spark" size={26} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.head, fontSize: 17, color: C.ink }}>{"Today's briefing"}</Text>
                <Text style={type.rowSub} numberOfLines={1}>{data?.briefing?.title || 'Make your first briefing'}</Text>
              </View>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow" size={18} /></View>
            </Glass>
          </Pressable>
        </Lift>
        <Lift i={4} still={!firstToday}>
          <Pressable onPress={() => go('/tasks')} accessibilityRole="button">
            <Glass strong style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginTop: 10 }}>
              <Icon name="cal" size={26} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.head, fontSize: 17, color: C.ink }}>Next up</Text>
                <Text style={type.rowSub} numberOfLines={1}>
                  {data?.next ? `${data.next.title} · ${new Date(data.next.due_at ?? '').toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Nothing scheduled'}
                </Text>
              </View>
            </Glass>
          </Pressable>
        </Lift>
        {flags.tools ? <Pressable onPress={() => go('/tools')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink, textDecorationLine: 'underline' }}>All tools</Text>
        </Pressable> : null}
      </Page>
    </Screen>
  );
}
