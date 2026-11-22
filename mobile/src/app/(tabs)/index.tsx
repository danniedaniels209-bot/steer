/* S11 Today - matches docs/design/screens-final/S11-Today.jpg. Real data only: approvals waiting, onboarding state,
   STEER's running jobs, the latest briefing and the next task with a time. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Approval, Briefing, Task } from '@/api/types';
import { useFeatureFlags } from '@/features/flags';
import { TodayPinnedSection } from '@/features/usage';
import { getMobileRuntime } from '@/runtime';
import { useFirstOpenToday } from '@/ui/Animations';
import { Glass, Headline, Icon, IconButton, Lift, Page, Screen, TipTarget, color as C, font, type, useEngine } from '@/ui';

type TodayData = { needs: number; briefing: Briefing | null; next: Task | null; setupDone: boolean;
  running: number; briefingLoaded: boolean; tasksLoaded: boolean; partialError: boolean };

const go = (r: string) => router.push(r as never);

export default function Today() {
  const { flags } = useFeatureFlags();
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void getMobileRuntime().then((runtime) => {
      if (!active) return;
      setWaking(runtime.waking);
      unsubscribe = runtime.subscribeWaking(setWaking);
    }).catch(() => {});
    return () => { active = false; unsubscribe?.(); };
  }, []);
  const h = new Date().getHours();
  const greet = h < 12 ? 'morning.' : h < 17 ? 'afternoon.' : 'evening.';
  const d = useEngine<TodayData>(async (api) => {
    const probe = <T,>(promise: Promise<T>, fallback: T) => promise.then((data) => ({ data, ok: true }))
      .catch(() => ({ data: fallback, ok: false }));
    const [approvals, briefing, tasks, onboarding, runs] = await Promise.all([
      api.approvals('pending') as Promise<Approval[]>,
      probe(api.latestBriefing(), null),
      probe(api.tasks(), [] as Task[]),
      probe(api.request<{ status?: string }>('/v1/onboarding'), { status: 'completed' }),
      probe(api.request<{ status: string }[]>('/v1/agent/runs?limit=20'), [] as { status: string }[]),
    ]);
    const next = tasks.data.filter((t) => t.status === 'open' && t.due_at).sort((a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? ''))[0] ?? null;
    return { needs: approvals.length, briefing: briefing.data, next, setupDone: onboarding.data.status === 'completed',
      running: runs.data.filter((r) => r.status === 'running').length, briefingLoaded: briefing.ok,
      tasksLoaded: tasks.ok, partialError: !briefing.ok || !tasks.ok || !onboarding.ok || !runs.ok };
  });
  const data = d.state === 'ok' ? d.data : null;
  const loadError = d.state === 'error';
  const offline = loadError && d.error.kind === 'offline';
  const hasDecisions = Boolean(data && data.needs > 0);
  const primaryIsDecisions = !data || hasDecisions;
  const status = waking ? 'Waking the server' : offline ? 'Not connected to STEER'
    : loadError ? "Couldn't load STEER" : !data ? 'Checking STEER…' : !data.setupDone ? 'Finish setting up STEER'
    : data.partialError ? 'Some details are unavailable'
    : data.running ? `STEER is working on ${data.running} ${data.running === 1 ? 'thing' : 'things'}` : 'STEER is ready';

  const firstToday = useFirstOpenToday();
  return (
    <Screen bg="trips-cinematic-sedan" onRefresh={() => d.reload()}
      dock={
        <TipTarget tip={{ key: 'S11:ask', title: 'Find anything', text: 'Search for a tool, or just say what you need.' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderRadius: 999, paddingHorizontal: 8, backgroundColor: 'rgba(14,14,14,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            {flags.tools ? <><Pressable onPress={() => go('/tools')} accessibilityRole="button" accessibilityLabel="All tools" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" color="#fff" /></Pressable>
            <View style={{ width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.25)' }} /></> : null}
            <Pressable onPress={() => go('/search')} accessibilityRole="search" accessibilityLabel="Search STEER: find a tool or ask STEER" style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="search" size={18} color="rgba(255,255,255,0.72)" />
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 16, color: 'rgba(255,255,255,0.72)' }}>Find a tool or ask STEER</Text>
            </Pressable>
            <Pressable onPress={() => go('/steer/voice')} accessibilityRole="button" accessibilityLabel="Talk to STEER" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" color="#fff" /></Pressable>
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
          <TipTarget tip={{ key: 'S11:decisions', title: 'Start with what matters', text: 'Answer a decision when STEER needs your OK, or plan your day.' }}>
            <Pressable onPress={() => go(primaryIsDecisions ? '/approvals' : '/dayplan')} accessibilityRole="button"
              accessibilityLabel={!data ? 'Check decisions' : hasDecisions ? `${data.needs} ${data.needs === 1 ? 'decision needs' : 'decisions need'} your OK` : 'Plan your day'} style={{ marginTop: 12 }}>
              <LinearGradient colors={['#141414', '#2a120a', '#E2500C', '#FF7A2A']} locations={[0, 0.45, 0.8, 1]}
                start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 16, minHeight: 92 }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,140,60,0.75)' }}>
                  <Icon name={primaryIsDecisions ? 'check' : 'today'} color="#FFB070" size={26} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: font.head, fontSize: 20, color: '#fff' }}>
                    {!data ? loadError ? 'Check your decisions' : 'Checking decisions…'
                      : hasDecisions ? `${data.needs} ${data.needs === 1 ? 'decision needs' : 'decisions need'} your OK` : 'Plan your day'}
                  </Text>
                  <Text style={{ fontFamily: font.body, fontSize: 14, color: 'rgba(255,255,255,0.85)' }}>
                    {!data ? 'See what needs your OK.' : hasDecisions ? 'Review before STEER acts.' : 'Choose what matters today.'}
                  </Text>
                </View>
                <Icon name="arrow" size={18} color="#fff" />
              </LinearGradient>
            </Pressable>
          </TipTarget>
        </Lift>

        <Lift i={2} still={!firstToday}>
          <Pressable onPress={data && !data.setupDone ? () => go('/onboarding') : undefined} accessibilityRole={data && !data.setupDone ? 'button' : 'text'}>
            <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingLeft: 12, paddingRight: 18, marginTop: 10 }}>
              <LinearGradient colors={loadError ? ['#bbb', '#bbb'] : ['rgba(255,91,18,0.1)', C.orange, '#FFE3C8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: 46, height: 10, borderRadius: 6 }} />
              <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>
                {status}
              </Text>
              {data && !data.setupDone ? <Icon name="arrow" size={18} /> : null}
            </Glass>
          </Pressable>
        </Lift>

        <TodayPinnedSection />

        <Lift i={3} still={!firstToday}>
          <Pressable onPress={() => go('/tasks')} accessibilityRole="button">
            <Glass strong style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginTop: 14 }}>
              <Icon name="cal" size={26} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.head, fontSize: 17, color: C.ink }}>Next up</Text>
                <Text style={type.rowSub} numberOfLines={1}>
                  {data?.next ? `${data.next.title} · ${new Date(data.next.due_at ?? '').toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : loadError || data && !data.tasksLoaded ? 'Tasks unavailable right now' : !data ? 'Checking your tasks…' : 'Nothing scheduled'}
                </Text>
              </View>
            </Glass>
          </Pressable>
        </Lift>
        <Lift i={4} still={!firstToday}>
          <Pressable onPress={() => go('/briefing')} accessibilityRole="button">
            <Glass strong style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginTop: 10 }}>
              <Icon name="spark" size={26} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.head, fontSize: 17, color: C.ink }}>{"Today's briefing"}</Text>
                <Text style={type.rowSub} numberOfLines={1}>{data?.briefing?.title || (loadError || data && !data.briefingLoaded ? 'Briefing unavailable right now' : !data ? 'Checking your briefing…' : 'Make your first briefing')}</Text>
              </View>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow" size={18} /></View>
            </Glass>
          </Pressable>
        </Lift>
      </Page>
    </Screen>
  );
}
