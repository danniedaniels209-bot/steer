/* S30 Activity - matches screens-final/S30-Activity.jpg. Real: GET /v1/activity; a row with a run opens what STEER did
   (the tool-call trail of that run). */
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Chip, Chips, DataView, GoButton, Headline, Page, Row, Screen, StTop, TipTarget, ago, call, humanize, type, useEngine, useOverlay, type IconName } from '@/ui';

type Entry = { id: string; run_id: string | null; kind: string; summary: string; created_at: string };
type Run = { goal?: string; activity?: { tool?: string; friendly?: string; status?: string; summary?: string }[] };
const KIND: Record<string, [IconName, string]> = {
  run_started: ['spark', 'You asked'], tool_executed: ['check', 'Done'], approval_requested: ['shield', 'Waiting for your OK'], approval_executed: ['check', 'Approved and done'],
  tool_failed: ['alert', 'Failed'], tool_blocked: ['alert', 'Stopped by your rules'], question_asked: ['help', 'Needs your answer'],
  run_completed: ['check', 'Finished'], run_finished: ['check', 'Finished'], run_failed: ['alert', "Didn't finish"], run_cancelled: ['close', 'Stopped'],
};
const FILTERS: Record<string, (e: Entry) => boolean> = {
  all: () => true, wait: (e) => /approval_requested|question_asked/.test(e.kind),
  done: (e) => /tool_executed|approval_executed|run_completed|run_finished/.test(e.kind), failed: (e) => /tool_failed|tool_blocked|run_failed/.test(e.kind),
};
const STATUS: Record<string, string> = { done: 'Done', failed: 'Failed', needs_approval: 'Waiting for your OK', running: 'Running', skipped: 'Skipped' };

export default function Activity() {
  const [f, setF] = useState('all');
  const o = useOverlay();
  const d = useEngine((api) => api.request<Entry[]>('/v1/activity?limit=200'));
  const showRun = (id: string) => call((api) => api.request<Run>(`/v1/agent/runs/${id}`)).then((run) => o.sheet('What STEER did', () => (
    <View style={{ marginTop: 10 }}>
      {run.goal ? <Text style={[type.body, { marginBottom: 8 }]}>{run.goal}</Text> : null}
      {(run.activity ?? []).length ? (run.activity ?? []).map((e, i) => <Row key={i} first={i === 0} icon={e.status === 'failed' ? 'alert' : e.status === 'needs_approval' ? 'shield' : 'check'}
        title={e.friendly || humanize(e.tool)} sub={[STATUS[e.status ?? ''] ?? humanize(e.status), e.summary].filter(Boolean).join(' · ')} />)
        : <Text style={type.body}>No tool calls on this run.</Text>}
    </View>))).catch((e: Error) => o.toast(e.message));
  const lastRun = d.state === 'ok' ? d.data.find((e) => e.run_id)?.run_id : undefined;
  return (
    <Screen bg="horizon-motion-field" dock={<GoButton label="View details" disabled={!lastRun} onPress={() => lastRun && showRun(lastRun)} />}>
      <StTop />
      <Page>
        <Headline lines={[['Activity', 'k'], ['and updates.', 'g']]} />
        <Card>
          <TipTarget tip={{ key: 'S30:wait', title: 'What needs you', text: 'Shows only the things waiting for your answer or OK.' }}>
            <Chips>{[['all', 'All'], ['wait', 'Needs you'], ['done', 'Done'], ['failed', 'Failed']].map(([k, l]) => <Chip key={k} label={l ?? ''} selected={f === k} onPress={() => setF(k ?? 'all')} />)}</Chips>
          </TipTarget>
        </Card>
        <DataView load={d} reload={d.reload} what="activity" emptyWhen={() => false} empty={{ title: '' }}>
          {(rows) => {
            const since = new Date(); since.setHours(0, 0, 0, 0);
            const night = rows.filter((r) => { const t = new Date(r.created_at + (/Z|[+-]\d\d:?\d\d$/.test(r.created_at) ? '' : 'Z')); return t >= since && t.getHours() < 7; });
            const list = rows.filter(FILTERS[f] ?? FILTERS.all!).slice(0, 40);
            return (
              <View>
                <Card><Row first icon="moon" title="While you slept" sub={night.length ? `${night.length} ${night.length === 1 ? 'thing' : 'things'} done overnight` : 'Nothing to review'} /></Card>
                <Card title="Activity">
                  {list.length ? list.map((e, i) => {
                    const [ic, w] = KIND[e.kind] ?? ['spark', humanize(e.kind)];
                    return <Row key={e.id} first={i === 0} icon={ic} title={e.summary} sub={`${ago(e.created_at)} · ${w}`}
                      onPress={e.kind === 'approval_requested' ? () => router.push('/approvals' as never) : e.run_id ? () => showRun(e.run_id!) : undefined} />;
                  }) : <Row first icon="history" title={rows.length ? 'Nothing for this filter' : 'Nothing yet'} sub={rows.length ? 'Try another filter.' : 'When STEER does something for you, it shows up here.'} />}
                </Card>
              </View>
            );
          }}
        </DataView>
      </Page>
    </Screen>
  );
}
