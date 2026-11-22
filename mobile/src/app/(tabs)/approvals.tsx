/* S19 Decisions + S20 Edit before approving - matches screens-final/S19-Decisions.jpg and S20-Edit-before-approving.jpg.
   Real: GET /v1/questions (first pending), GET /v1/approvals, approve (with the person's edits) / reject. */
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Approval, JsonObject } from '@/api/types';
import { Settled, haptic } from '@/ui/Animations';
import { refreshPendingCount } from '@/features/approvals/pending';
import { Chip, DataView, Glass, GoButton, Headline, Icon, Lift, Page, Screen, StTop, Sub, TipTarget, ago, call, color as C, font, humanize, type, useEngine, useOverlay, type IconName, TypingInput } from '@/ui';

type Question = { id: string; question: string; context?: string | null; options?: string[] };
const toolIcon = (t: string): IconName => /mail|email|message|send/.test(t) ? 'mail' : /calendar|event|invite/.test(t) ? 'cal' : /pay|money|finance|expense/.test(t) ? 'wallet' : /delete|remove/.test(t) ? 'trash' : 'shield';
const leaves = (t: string) => /send|pay|publish|order|post/.test(t);
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

export default function Decisions() {
  const [tab, setTab] = useState<'pending' | 'recent'>('pending');
  const o = useOverlay();
  const d = useEngine(async (api) => {
    const rows = tab === 'pending' ? await api.approvals('pending') : (await api.recentApprovals()).filter((a) => a.status !== 'pending');
    const q = tab === 'pending' ? await api.request<{ questions: Question[] }>('/v1/questions?status=pending&limit=1').then((r) => r.questions[0] ?? null).catch(() => null) : null;
    return { rows, q };
  }, [tab]);

  // a decided card shows its result, then folds away before the list refreshes
  const [settled, setSettled] = useState<Record<string, string>>({});
  const reload = d.reload;
  const gone = useCallback(() => { setSettled({}); reload(); void refreshPendingCount(); }, [reload]);
  const approve = (a: Approval, edits?: JsonObject) => call((api) => api.approve(a.id, undefined, edits)).then((r) => {
    haptic.success();
    setSettled((m) => ({ ...m, [a.id]: r.status === 'executed' ? 'Approved and done' : humanize(r.status) }));
    return r.status === 'executed' ? 'Approved and done' : `Status: ${humanize(r.status)}`;
  });
  const review = (a: Approval) => o.confirm({
    title: `${a.summary || humanize(a.tool_name)}?`, note: 'This is exactly what STEER will do.', confirm: leaves(a.tool_name) ? 'Approve and send' : 'Approve',
    lines: [['Action', humanize(a.tool_name)], ...Object.entries(a.arguments || {}).filter(([, v]) => str(v)).map(([k, v]) => [humanize(k), str(v)] as [string, string])],
    onConfirm: () => approve(a),
  });
  const edit = (a: Approval) => o.sheet('Edit before approving', (close) => <EditSheet a={a} onSave={async (edits) => { const m = await approve(a, edits); close(); o.toast(m); }} />);
  const reject = (a: Approval) => call((api) => api.reject(a.id)).then(() => { o.toast('Rejected. Nothing was sent'); setSettled((m) => ({ ...m, [a.id]: 'Rejected' })); }).catch((e: Error) => o.toast(e.message));
  const answer = (q: Question, v: string) => call((api) => api.request(`/v1/questions/${q.id}/answer`, { method: 'POST', body: { answer: v } }))
    .then(() => { o.toast('Answered. STEER carries on'); d.reload(); }).catch((e: Error) => o.toast(e.message));

  return (
    <Screen bg="approvals" mistTop onRefresh={() => d.reload()}>
      <StTop />
      <Page>
        <Headline lines={[['Your call.', 'k']]} />
        <Sub>Nothing leaves without your OK.</Sub>
        <TipTarget tip={{ key: 'S19:tabs', title: 'Nothing leaves without you', text: 'Waiting items stay here until you approve, edit or reject them.' }}>
          <View style={{ flexDirection: 'row', gap: 26, marginTop: 18, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.08)' }}>
            {(['pending', 'recent'] as const).map((k) => (
              <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ minHeight: 48, justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 17, color: tab === k ? C.ink : C.ink3 }}>{k === 'pending' ? 'Waiting' : 'Recent'}</Text>
                {tab === k ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, borderRadius: 2, backgroundColor: C.orange }} /> : null}
              </Pressable>
            ))}
          </View>
        </TipTarget>
        <DataView load={d} reload={d.reload} what="decisions" emptyWhen={(x) => !x.rows.length && !x.q}
          empty={tab === 'pending' ? { icon: 'check', title: 'Nothing waiting', text: 'When STEER needs your OK, it shows up here first.' } : { icon: 'check', title: 'No decisions yet', text: 'Things you approve or reject show up here.' }}>
          {({ rows, q }) => (
            <View>
              {q ? (
                <Glass strong style={{ marginTop: 14, padding: 16 }} radius={24}>
                  <Text style={{ fontFamily: font.head, fontSize: 20, color: C.ink }}>STEER needs an answer</Text>
                  <Text style={[type.body, { color: C.ink, fontSize: 17, marginTop: 10 }]}>{q.question}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
                    {(q.options ?? []).slice(0, 4).map((v) => <Chip key={v} label={v} onPress={() => answer(q, v)} />)}
                  </View>
                </Glass>
              ) : null}
              {rows.map((a, i) => {
                const args = a.arguments || {}, to = str(args.recipient ?? args.to ?? args.email), body = str(args.body ?? args.text ?? args.message);
                return (
                  <Lift key={a.id} i={i}>
                    <Settled result={settled[a.id]} onGone={gone}>
                    <Glass strong style={{ marginTop: 14, padding: 16 }} radius={24}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}><Icon name={toolIcon(a.tool_name)} size={26} /></View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: font.head, fontSize: 20, color: C.ink }}>{a.summary || humanize(a.tool_name)}</Text>
                          <Text style={type.rowSub}>{to ? `To: ${to}` : `${humanize(a.tool_name)} · ${ago(a.created_at)}`}</Text>
                        </View>
                      </View>
                      {body ? <Text style={[type.body, { color: C.ink, fontSize: 17, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)' }]}>“{body.slice(0, 280)}”</Text>
                        : a.reason ? <Text style={[type.body, { marginTop: 12 }]}>{a.reason}</Text> : null}
                      {a.status === 'pending' ? (
                        <>
                          {leaves(a.tool_name) ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}><Icon name="alert" size={18} color={C.ink3} /><Text style={type.rowSub}>Leaves STEER · Can&apos;t be unsent</Text></View> : null}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
                            <Chip label="Edit" onPress={() => edit(a)} />
                            <Chip label="Reject" onPress={() => reject(a)} />
                            <View style={{ flex: 1 }}><GoButton label={leaves(a.tool_name) ? 'Review and send' : 'Review'} onPress={() => review(a)} /></View>
                          </View>
                        </>
                      ) : <Text style={[type.rowSub, { marginTop: 12 }]}>{humanize(a.status)} · {ago(a.decided_at ?? a.created_at)}</Text>}
                    </Glass>
                    </Settled>
                  </Lift>
                );
              })}
            </View>
          )}
        </DataView>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

function EditSheet({ a, onSave }: { a: Approval; onSave: (edits: JsonObject) => Promise<void> }) {
  const textKeys = Object.keys(a.arguments || {}).filter((k) => typeof a.arguments[k] === 'string');
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(textKeys.map((k) => [k, str(a.arguments[k])])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const LABEL: Record<string, string> = { recipient: 'To', to: 'To', subject: 'Subject', body: 'Message', text: 'Message', message: 'Message', date: 'Date' };
  return (
    <View>
      {textKeys.length ? textKeys.map((k) => {
        const long = /body|text|message|note|description/.test(k);
        return (
          <View key={k} style={{ marginTop: 14 }}>
            <Text style={[type.rowTitle, { fontSize: 15, marginBottom: 6 }]}>{LABEL[k] ?? humanize(k)}</Text>
            <TypingInput value={vals[k]} onChangeText={(v) => setVals({ ...vals, [k]: v })} multiline={long} accessibilityLabel={LABEL[k] ?? humanize(k)}
              style={{ minHeight: long ? 110 : 50, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', fontFamily: font.body, fontSize: 16, color: C.ink, textAlignVertical: 'top' }} />
          </View>
        );
      }) : <Sub>There is nothing to edit on this one. You can still approve or reject it.</Sub>}
      <LinearGradient colors={['#141414', '#2a120a', '#D9480A', '#FF7A2A']} locations={[0, 0.5, 0.85, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ borderRadius: 22, padding: 18, marginTop: 16 }}>
        <Text style={{ fontFamily: font.head, fontSize: 20, color: '#fff' }}>What will happen</Text>
        <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.85)', marginTop: 6 }}>{a.summary || humanize(a.tool_name)}{'\n'}Can it be undone? {leaves(a.tool_name) ? 'No' : 'Check before approving'}</Text>
      </LinearGradient>
      {err ? <Text style={[type.body, { color: C.orangeInk, marginTop: 10 }]}>{err}</Text> : null}
      <View style={{ marginTop: 16 }}>
        <GoButton label={busy ? 'Working…' : 'Save and approve'} disabled={busy} onPress={() => {
          const edits: JsonObject = {}; textKeys.forEach((k) => { if (vals[k] !== str(a.arguments[k])) edits[k] = vals[k] ?? ''; });
          setBusy(true); setErr('');
          onSave(edits).catch((e: Error) => { setErr(e.message); setBusy(false); });
        }} />
      </View>
    </View>
  );
}
