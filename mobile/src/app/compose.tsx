/* S71 New message - matches screens-final/S71-Message-composer.jpg. Saves a real draft (message_draft), shows the
   exact content in a confirm, then sends (message_send, the person's tap is the approval). Opened with ?draft=<id>
   it continues that draft. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Chip, Glass, GoButton, Icon, Page, Screen, TipTarget, TitleTop, call, color as C, font, humanize, type, useOverlay, TypingInput } from '@/ui';

type Draft = { id: string; channel: string; recipient: string | null; subject: string | null; body: string };
const field = { minHeight: 50, borderRadius: 14, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', fontFamily: font.body, fontSize: 16, color: C.ink } as const;

export default function Compose() {
  const o = useOverlay();
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  const [to, setTo] = useState(''), [subj, setSubj] = useState(''), [body, setBody] = useState('');
  const [ch, setCh] = useState<'email' | 'telegram'>('email');
  const [saved, setSaved] = useState<string | null>(draft ?? null);
  useEffect(() => {
    if (!draft) return;
    call((api) => api.request<Draft[]>('/v1/drafts')).then((rows) => { const x = rows.find((r) => r.id === draft); if (!x) return;
      setTo(x.recipient ?? ''); setSubj(x.subject ?? ''); setBody(x.body); setCh(x.channel === 'telegram' ? 'telegram' : 'email'); }).catch(() => {});
  }, [draft]);
  const send = async () => {
    if (!to.trim()) return o.toast('Add who it goes to');
    if (!body.trim()) return o.toast('Write the message first');
    try {
      const r = await call((api) => api.request<{ result?: { draft?: Draft }; draft?: Draft }>('/v1/tools/message_draft/run', { method: 'POST',
        body: { arguments: { channel: ch, body, recipient: to.trim(), ...(ch === 'email' && subj.trim() ? { subject: subj.trim() } : {}) } } }));
      const id = r.result?.draft?.id ?? r.draft?.id; if (!id) throw new Error("The draft wasn't saved, so nothing was sent.");
      setSaved(id);
      o.confirm({ title: 'Send this message?', note: "This is exactly what will be sent. It can't be unsent.", confirm: 'Send',
        lines: [['To', to.trim()], ['By', humanize(ch)], ...(ch === 'email' && subj.trim() ? [['Subject', subj.trim()] as [string, string]] : []), ['Message', body]],
        onConfirm: async () => {
          const res = await call((api) => api.request<{ ok?: boolean; result?: { status?: string; error?: string }; status?: string }>('/v1/tools/message_send/run', { method: 'POST', body: { arguments: { draft_id: id }, confirm: true } }));
          // the engine answers 200 even when sending failed: ok is false and the reason is in result.error
          if (res.ok === false || res.result?.error) throw new Error(res.result?.error ? `Not sent: ${res.result.error}` : 'Not sent. Your draft is saved in Drafts.');
          const st = res.result?.status ?? res.status ?? 'queued'; router.replace('/drafts' as never);
          return st === 'sent' ? 'Sent' : `Message ${humanize(st).toLowerCase()}`;
        } });
    } catch (e) { o.toast((e as Error).message); }
  };
  return (
    <Screen bg="email" nav={false}>
      <TitleTop title="New message" right={saved ? <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14 }}><Icon name="check" size={16} /><Text style={type.chip}>Saved</Text></Glass> : null} />
      <Page>
        <Glass strong radius={26} style={{ padding: 16, marginTop: 12 }}>
          <Text style={[type.rowTitle, { marginBottom: 6 }]}>To</Text>
          <TypingInput value={to} onChangeText={setTo} placeholder="Add recipients" placeholderTextColor={C.ink3} accessibilityLabel="To" autoCapitalize="none" style={field} />
          <View style={{ flexDirection: 'row', gap: 4, padding: 4, marginTop: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.6)' }}>
            {(['email', 'telegram'] as const).map((c) => (
              <Pressable key={c} onPress={() => setCh(c)} accessibilityRole="button" accessibilityState={{ selected: ch === c }}
                style={{ flex: 1, minHeight: 46, borderRadius: 999, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: ch === c ? C.ink : 'transparent' }}>
                <Icon name={c === 'email' ? 'mail' : 'send'} color={ch === c ? '#fff' : C.ink} /><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: ch === c ? '#fff' : C.ink }}>{humanize(c)}</Text>
              </Pressable>
            ))}
          </View>
          {ch === 'email' ? <><Text style={[type.rowTitle, { marginTop: 14, marginBottom: 6 }]}>Subject</Text>
            <TypingInput value={subj} onChangeText={setSubj} placeholder="Add a subject" placeholderTextColor={C.ink3} accessibilityLabel="Subject" style={field} /></> : null}
          <Text style={[type.rowTitle, { marginTop: 14, marginBottom: 6 }]}>Body</Text>
          <TypingInput value={body} onChangeText={setBody} placeholder="Write your message" placeholderTextColor={C.ink3} accessibilityLabel="Message" multiline
            style={[field, { minHeight: 140, paddingTop: 12, textAlignVertical: 'top' }]} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <TipTarget tip={{ key: 'S71:ai', title: 'Let STEER write it', text: 'STEER drafts it. You still review it before it is sent.' }}>
              <Chip label="Draft with STEER (uses AI)" onPress={() => router.push({ pathname: '/steer/chat', params: { q: `Draft a ${ch} message${to ? ` to ${to}` : ''}${subj ? ` about "${subj}"` : ''}. ${body ? `My notes: ${body}` : ''}`.trim() } } as never)} />
            </TipTarget>
            <Chip label="Attach" onPress={() => o.toast("Attachments aren't available in messages yet")} />
          </View>
          <View style={{ marginTop: 14 }}><GoButton label="Review and send" onPress={send} /></View>
        </Glass>
      </Page>
    </Screen>
  );
}
