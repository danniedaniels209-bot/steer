/* N09 Job detail - matches screens-final/N09-Job-detail.jpg (light, as approved). Real: GET /v1/agent/runs/{id},
   POST cancel; the plan, tool-call trail and output open as sheets; Resume continues it in Chat with STEER. */
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Card, Chip, Chips, DataView, GoButton, Headline, Page, Row, Screen, StTop, TipTarget, ago, call, humanize, type, useEngine, useOverlay } from '@/ui';
import { resumeChat } from '@/steer/chatMemory';

type Step = { tool?: string; friendly?: string; status?: string; summary?: string };
type Run = { id: string; goal: string; status: string; trigger: string | null; plan: { title?: string; step?: string; status?: string }[] | null; activity: Step[] | null; output: string | null; error: string | null; created_at: string };
const WORD: Record<string, string> = { running: 'Running', completed: 'Done', finished: 'Done', answered: 'Done', needs_input: 'Waiting', needs_approval: 'Waiting', failed: 'Failed', cancelled: 'Stopped' };

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const o = useOverlay();
  const d = useEngine((api) => api.request<Run>(`/v1/agent/runs/${id}`), [id]);
  const r = d.state === 'ok' ? d.data : null;
  return (
    <Screen bg="approvals" mistTop dock={<GoButton label="Resume in chat" disabled={!r} onPress={() => { if (r) { resumeChat(r.goal, r.output); router.push('/steer/chat' as never); } }} />}>
      <StTop backTo="/steer/history" />
      <Page>
        <Headline lines={[['Job', 'k'], ['details.', 'g']]} />
        <DataView load={d} reload={d.reload} what="job" emptyWhen={() => false} empty={{ title: '' }}>
          {(run) => {
            const plan = run.plan ?? [], act = run.activity ?? [], waits = act.filter((e) => e.status === 'needs_approval').length;
            return (
              <View>
                <Card><Row first icon="spark" title={run.goal || 'Chat'} sub={`${run.trigger && run.trigger !== 'chat' ? `Started by ${humanize(run.trigger).toLowerCase()}` : 'Requested by you'} · ${WORD[run.status] ?? humanize(run.status)} · ${ago(run.created_at)}`} /></Card>
                <Card title="Run details">
                  <Row first icon="todo" title="To-do list" sub={plan.length ? `${plan.length} ${plan.length === 1 ? 'step' : 'steps'}` : 'No plan for this run'}
                    onPress={() => o.sheet('To-do list', () => <View style={{ marginTop: 10 }}>{plan.length ? plan.map((p, i) => <Row key={i} first={i === 0} icon={/done|complete/.test(p.status ?? '') ? 'check' : 'todo'} title={p.title ?? p.step ?? 'Step'} sub={humanize(p.status)} />) : <Text style={type.body}>STEER didn&apos;t need a plan for this one.</Text>}</View>)} />
                  <TipTarget tip={{ key: 'N09:trail', title: 'See every step', text: 'The tool-call trail shows exactly what STEER did.' }}>
                    <Row icon="list" title="Tool-call trail" sub={act.length ? `${act.length} ${act.length === 1 ? 'call' : 'calls'}` : 'No calls recorded'}
                      onPress={() => o.sheet('What STEER did', () => <View style={{ marginTop: 10 }}>{act.length ? act.map((e, i) => <Row key={i} first={i === 0} icon={e.status === 'failed' ? 'alert' : e.status === 'needs_approval' ? 'shield' : 'check'} title={e.friendly || humanize(e.tool)} sub={[e.status === 'needs_approval' ? 'Waiting for your OK' : humanize(e.status), e.summary].filter(Boolean).join(' · ')} />) : <Text style={type.body}>No tool calls on this run.</Text>}</View>)} />
                  </TipTarget>
                  <Row icon="shield" title="Approvals" sub={waits ? `${waits} waiting for your OK` : 'Nothing waiting'} onPress={() => router.push('/approvals' as never)} />
                  <Row icon="file" title="Outputs" sub={run.output ? run.output.slice(0, 80) : run.error ? "Didn't finish" : 'No outputs yet'}
                    onPress={() => o.sheet('Outputs', () => <Text style={[type.body, { marginTop: 10 }]}>{run.output || run.error || 'Nothing yet.'}</Text>)} />
                </Card>
                <Card><Chips>
                  <Chip label="Stop job" disabled={run.status !== 'running'} onPress={() => call((api) => api.request(`/v1/agent/runs/${id}/cancel`, { method: 'POST' })).then(() => { o.toast('Stopped'); d.reload(); }).catch((e: Error) => o.toast(e.message))} />
                  <Chip label="Check status" onPress={() => { d.reload(); o.toast('Status updated'); }} />
                </Chips></Card>
              </View>
            );
          }}
        </DataView>
      </Page>
    </Screen>
  );
}
