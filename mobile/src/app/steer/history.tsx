/* N08 Past chats and jobs (orange-to-black) - matches screens-final/N08-Past-chats-and-jobs.jpg.
   Real: GET /v1/agent/runs; waiting jobs can be resumed. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { EmptyState, Headline, Icon, IconButton, Page, Screen, Skeleton, ago, color as C, font, useEngine, type IconName, TypingInput } from '@/ui';

type Run = { id: string; goal: string; status: string; created_at: string; parent_run_id: string | null };
const RUN: Record<string, [IconName, string, string]> = {
  running: ['refresh', 'Running', 'running'], completed: ['ring', 'Done', 'done'], finished: ['ring', 'Done', 'done'], answered: ['ring', 'Done', 'done'],
  needs_input: ['hour', 'Waiting', 'waiting'], needs_approval: ['hour', 'Waiting', 'waiting'], failed: ['alert', 'Failed', 'failed'], cancelled: ['close', 'Stopped', 'failed'],
};
const state = (r: Run) => RUN[r.status] ?? (['spark', r.status, 'done'] as [IconName, string, string]);

export default function PastChats() {
  const [f, setF] = useState('all');
  const [q, setQ] = useState('');
  const d = useEngine((api) => api.request<Run[]>('/v1/agent/runs?limit=200').then((r) => r.filter((x) => !x.parent_run_id)));
  const rows = d.state === 'ok' ? d.data.filter((r) => (f === 'all' || state(r)[2] === f) && (!q || r.goal.toLowerCase().includes(q.toLowerCase()))) : [];
  return (
    <Screen agent nav={false}>
      <View style={{ paddingHorizontal: 14, paddingTop: 6, minHeight: 60, justifyContent: 'center' }}><IconButton icon="back" label="Back" dark onPress={() => router.back()} /></View>
      <Page>
        <Headline lines={[['Past chats and jobs', 'w']]} size="l" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, borderRadius: 999, paddingHorizontal: 18, marginTop: 16, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
          <Icon name="search" color="#fff" />
          <TypingInput value={q} onChangeText={setQ} placeholder="Search chats" placeholderTextColor="rgba(255,255,255,0.7)" accessibilityLabel="Search chats" style={{ flex: 1, minHeight: 48, fontFamily: font.body, fontSize: 17, color: '#fff' }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} style={{ marginTop: 14, flexGrow: 0 }}>
          {[['all', 'All'], ['running', 'Running'], ['waiting', 'Waiting'], ['done', 'Done'], ['failed', 'Failed']].map(([k, l]) => (
            <Pressable key={k} onPress={() => setF(k ?? 'all')} accessibilityRole="button" accessibilityState={{ selected: f === k }}
              style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', backgroundColor: f === k ? C.orange2 : 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: f === k ? C.orange2 : 'rgba(255,255,255,0.22)' }}>
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 15.5, color: '#fff' }}>{l}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {d.state === 'loading' ? <Skeleton /> : d.state === 'error' ? <EmptyState icon="shield" title="Couldn't load your chats" text={d.error.message} action="Try again" onAction={d.reload} />
          : !rows.length ? <EmptyState icon="history" title={d.data.length ? 'Nothing matches' : 'No chats yet'} text={d.data.length ? 'Try another filter or word.' : 'Everything you ask STEER, and the jobs it runs for you, is kept here.'} />
          : rows.map((r) => {
            const [ic, word, kind] = state(r);
            return (
              <Pressable key={r.id} onPress={() => router.push(`/steer/job/${r.id}` as never)} accessibilityRole="button" accessibilityLabel={`${r.goal}, ${word}, ${ago(r.created_at)}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 16, marginTop: 12, backgroundColor: 'rgba(20,6,2,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.head, fontSize: 18, color: '#fff' }}>{r.goal || 'Chat'}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}><Icon name={ic} size={18} color="#FFB070" /><Text style={{ fontFamily: font.bodyMedium, fontSize: 15.5, color: 'rgba(255,255,255,0.85)' }}>{word}</Text></View>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 8 }}>
                  <Text style={{ fontFamily: font.bodyMedium, fontSize: 14.5, color: 'rgba(255,255,255,0.75)' }}>{ago(r.created_at)}</Text>
                  {kind === 'waiting' ? <View style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: '#FF8A3D', justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, color: '#fff' }}>Resume</Text></View> : null}
                </View>
                <Icon name="chev" size={18} color="#fff" />
              </Pressable>
            );
          })}
        <View style={{ height: 24 }} />
      </Page>
    </Screen>
  );
}
