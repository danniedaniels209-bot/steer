/* Email and Customer care detail screens, built to match screens-final:
   S56 Support ticket (/care/ticket/[id]), N17 Email thread (/email/[id]) and the single-channel view of
   N35 Channels & escalation (/care/channels/[id], id = web | whatsapp | telegram or a connection id).
   Layout stays whatever the data state: real values, or "—" / 0 / "Nothing yet" with one LoadNote line.
   Anything that leaves STEER (customer replies, channel credentials) is confirmed with the exact content. */
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { careApi, emailApi, type CareTicket, type EmailMessage } from '@/api/email-care';
import {
  Field, Glass, GoButton, Icon, IconButton, LoadNote, Page, Pill, Screen, SectionLabel, Segmented, SmallButton, TipTarget,
  call, color as C, dash, dataOf, font, humanize, knobGradient, type, useEngine, useOverlay, type IconName,
} from '@/ui';
import { useWorkspace } from './screens';

type J = Record<string, unknown>;
const param = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) ?? '';
const parse = (iso: string) => new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
const dayTime = (iso?: string | null) => {
  if (!iso) return '—';
  const t = parse(iso), d = new Date(); d.setHours(0, 0, 0, 0);
  const day = t >= d ? 'Today' : t.getTime() >= d.getTime() - 864e5 ? 'Yesterday' : t.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `${day}, ${t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
const longDate = (iso?: string | null) => (iso ? parse(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
const back = (to: string) => () => (router.canGoBack() ? router.back() : router.replace(to as never));
const HLine = ({ m = 18 }: { m?: number }) => <View style={{ height: 1, backgroundColor: 'rgba(0,0,0,0.12)', marginTop: m }} />;
const VLine = ({ h = 40 }: { h?: number }) => <View style={{ width: 1, height: h, backgroundColor: 'rgba(0,0,0,0.12)' }} />;

/* Dark surface with the one orange light flow (staff replies, STEER summary, owner escalation). */
function DarkGlow({ children, style, radius = 22 }: { children: ReactNode; style?: object; radius?: number }) {
  return (
    <View style={[{ borderRadius: radius, backgroundColor: '#131110', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }, style]}>
      <LinearGradient pointerEvents="none" colors={['rgba(255,91,18,0)', 'rgba(255,91,18,0)', 'rgba(255,91,18,0.6)']} locations={[0, 0.5, 1]} start={{ x: 0.05, y: 0.95 }} end={{ x: 1, y: 0.1 }} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
/* Pill with the orange knob: dark (Review and send) or light (Use this summary). */
function KnobPill({ label, onPress, light, disabled, width }: { label: string; onPress: () => void; light?: boolean; disabled?: boolean; width?: number }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      style={({ pressed }) => ({ width, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingLeft: 22, paddingRight: 5, borderRadius: 999, backgroundColor: light ? 'rgba(255,255,255,0.94)' : C.ink, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 17, color: light ? C.ink : '#fff' }}>{label}</Text>
      <LinearGradient colors={knobGradient} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="arrow" color="#fff" size={20} />
      </LinearGradient>
    </Pressable>
  );
}

/* ================= S56 Support ticket ================= */

type TMsg = { id: string; sender?: string; body: string; created_at?: string; meta?: J };
type Ticket = CareTicket & { handoff_reason?: string | null; messages?: TMsg[] };
const STATUS: [string, string, IconName][] = [['waiting_staff', 'Waiting human', 'hour'], ['open', 'Open', 'chat'], ['waiting_customer', 'Waiting customer', 'user'], ['resolved', 'Resolved', 'check'], ['closed', 'Closed', 'close']];
const PRIORITY: [string, string, IconName][] = [['high', 'High', 'up'], ['normal', 'Normal', 'list'], ['low', 'Low', 'down']];
const TAG: Record<string, [string, 'dark' | 'light' | 'grey']> = { customer: ['Customer message', 'dark'], staff: ['Staff reply', 'light'], ai: ['STEER reply', 'light'], note: ['Internal note', 'grey'], system: ['System', 'grey'] };

export function TicketScreen() {
  const p = useLocalSearchParams<{ id?: string; ws?: string }>();
  const id = param(p.id), wsParam = param(p.ws);
  const o = useOverlay();
  const { ws, list, cur } = useWorkspace();
  const wsId = wsParam || cur?.id || '';
  const wsName = list.find((w) => w.id === wsId)?.name;
  const tk = useEngine((api) => (wsId ? careApi.ticket(api, wsId, id) as Promise<Ticket> : Promise.resolve(undefined)), [wsId, id]);
  const t = dataOf(tk);
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [body, setBody] = useState('');
  const customer = t?.customer?.name || t?.customer?.email || t?.customer?.phone;
  const st = STATUS.find(([k]) => k === t?.status), pr = PRIORITY.find(([k]) => k === t?.priority);

  const patch = (field: 'status' | 'priority', value: string, label: string) => t && o.confirm({ title: field === 'status' ? 'Change ticket status?' : 'Change priority?', lines: [['Ticket', t.subject || customer || 'Customer conversation'], [field === 'status' ? 'Status' : 'Priority', label]], confirm: 'Save',
    onConfirm: async () => { await call((api) => api.request(`/v1/support/workspaces/${encodeURIComponent(wsId)}/tickets/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: { [field]: value } })); tk.reload(); return 'Saved'; } });
  const pick = (field: 'status' | 'priority') => o.sheet(field === 'status' ? 'Status' : 'Priority', (close) => (
    <View style={{ marginTop: 6, gap: 8 }}>{(field === 'status' ? STATUS : PRIORITY).map(([k, l, i]) => (
      <Pressable key={k} onPress={() => { close(); if (k !== (field === 'status' ? t?.status : t?.priority)) patch(field, k, l); }} accessibilityRole="button" accessibilityState={{ selected: k === (field === 'status' ? t?.status : t?.priority) }}>
        <Glass strong radius={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14 }}>
          <Icon name={i} color={k === 'waiting_staff' || k === 'high' ? C.orange : C.ink} /><Text style={[type.rowTitle, { flex: 1 }]}>{l}</Text>
          {k === (field === 'status' ? t?.status : t?.priority) ? <Icon name="check" /> : null}
        </Glass>
      </Pressable>))}
    </View>));
  const send = () => {
    const clean = body.trim();
    if (!t || !clean) { o.toast(t ? 'Write the reply first.' : 'This ticket has not loaded yet.'); return; }
    const note = mode === 'note';
    o.confirm({ title: note ? 'Add this internal note?' : 'Send this reply to the customer?', note: note ? 'Only workspace staff can see it. The customer never does.' : `It goes to ${customer || 'the customer'} on ${humanize(t.channel)}.`,
      lines: note ? [['Ticket', t.subject || customer || 'Customer conversation'], ['Note', clean]] : [['To', customer || 'Customer'], ['Channel', humanize(t.channel)], ['Message', clean]], confirm: note ? 'Add note' : 'Send reply',
      onConfirm: async () => { const r = await call((api) => careApi.reply(api, wsId, t.id, clean, note)); setBody(''); tk.reload(); return note ? 'Note added' : r.delivered === false ? 'Saved, but the channel did not confirm delivery' : 'Reply sent'; } });
  };
  const col = (label: string, value: string, flex = 1) => (
    <View style={{ flex, minWidth: 0 }}><Text style={[type.rowSub, { fontSize: 13 }]}>{label}</Text><Text numberOfLines={1} style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink, marginTop: 2 }}>{value}</Text></View>);
  const drop = (label: string, icon: IconName, value: string, onPress: () => void, orange?: boolean) => (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[type.rowSub, { fontSize: 13 }]}>{label}</Text>
      <Pressable onPress={onPress} disabled={!t} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Change`} accessibilityState={{ disabled: !t }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, marginTop: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', opacity: t ? 1 : 0.6 }}>
        <Icon name={icon} size={19} color={orange ? C.orange : C.ink} /><Text numberOfLines={1} style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>{value}</Text><Icon name="down" size={16} />
      </Pressable>
    </View>);
  const tool = (icon: IconName, title: string, sub: string, onPress: () => void) => (
    <Pressable key={title} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} style={{ flex: 1 }}>
      <Glass strong radius={18} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 74, paddingHorizontal: 10, paddingVertical: 10 }}>
        <Icon name={icon} size={22} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>{title}</Text><Text style={[type.rowSub, { fontSize: 11.5, lineHeight: 15 }]} numberOfLines={2}>{sub}</Text></View>
        <Icon name="arrow" size={16} />
      </Glass>
    </Pressable>);
  const msgs = t?.messages ?? [];

  return (
    <Screen bg="customer-care" mistTop nav={false}>
      <View style={{ paddingHorizontal: 14, paddingTop: 8, minHeight: 60, justifyContent: 'center' }}><IconButton icon="back" label="Back to customer care" onPress={back('/care')} /></View>
      <Page>
        <Text style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink, marginTop: 6 }}>{wsName ?? '—'}</Text>
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: C.ink, marginTop: 6 }}>Support ticket</Text>
        <LoadNote loads={[ws, tk]} reload={() => { ws.reload(); tk.reload(); }} />
        {ws.state === 'ok' && !wsId ? <Text style={[type.rowSub, { marginTop: 8 }]}>Choose a business in Customer care to open its tickets.</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 }}>{col('Customer', customer || '—', 1.4)}<VLine />{col('Channel', t ? humanize(t.channel) : '—')}</View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14, marginTop: 12 }}>
          {drop('Status', st?.[2] ?? 'hour', st?.[1] ?? (t ? humanize(t.status) : '—'), () => pick('status'), t?.status === 'waiting_staff')}
          <VLine h={46} />
          {drop('Priority', pr?.[2] ?? 'list', pr?.[1] ?? '—', () => pick('priority'), t?.priority === 'high')}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          {tool('book', 'Knowledge', 'Find answers and guides', () => router.push('/care/knowledge' as never))}
          {tool('bag', 'Order lookup', 'Find order and update details', () => o.sheet('Order lookup', () => <OrderLookup />))}
        </View>
        <HLine />
        <SectionLabel>Ticket timeline</SectionLabel>
        <View style={{ marginTop: 8 }}>
          {tk.state !== 'loading' && !msgs.length ? <TimelineItem tag={['Nothing yet', 'grey']} at="—" text="Messages on this ticket appear here." last /> : null}
          {msgs.map((m, i) => <TimelineItem key={m.id} tag={TAG[m.sender ?? ''] ?? [humanize(m.sender) || 'Message', 'grey']} at={dayTime(m.created_at)} text={m.body} last={i === msgs.length - 1} />)}
        </View>
        <HLine m={14} />
        <SectionLabel>Add reply</SectionLabel>
        <Glass strong radius={24} style={{ marginTop: 10, paddingHorizontal: 12, paddingBottom: 14 }}>
        <Segmented options={[['reply', 'Reply'], ['note', 'Internal note']]} value={mode} onChange={setMode} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <Text style={[type.rowSub, { fontSize: 14 }]}>Destination</Text>
          <Pressable onPress={() => setMode(mode === 'reply' ? 'note' : 'reply')} accessibilityRole="button" accessibilityLabel={`Destination: ${mode === 'reply' ? 'Visible to customer' : 'Staff only'}. Change`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)' }}>
            <Icon name={mode === 'reply' ? 'user' : 'shield'} size={20} /><Text style={{ fontFamily: font.bodySemi, fontSize: 15.5, color: C.ink }}>{mode === 'reply' ? 'Visible to customer' : 'Staff only'}</Text><Icon name="down" size={16} />
          </Pressable>
        </View>
        <Field multiline value={body} onChange={setBody} placeholder={mode === 'reply' ? 'Type your reply here…' : 'Type an internal note…'} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14 }}>
          <Pressable onPress={() => o.toast('Ticket replies are text only. STEER cannot attach files to them yet.')} accessibilityRole="button" accessibilityLabel="Attach"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, paddingHorizontal: 20, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' }}>
            <Icon name="clip" size={20} /><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>Attach</Text>
          </Pressable>
          <TipTarget tip={{ key: 'care-ticket', title: 'You see every word first', text: 'Customer replies only send after you confirm the exact message. Internal notes stay with your staff.' }}>
            <KnobPill label={mode === 'reply' ? 'Review and send' : 'Review note'} onPress={send} disabled={!t} width={200} />
          </TipTarget>
        </View>
        </Glass>
        <View style={{ height: 18 }} />
      </Page>
    </Screen>
  );
}

function TimelineItem({ tag: [label, tone], at, text, last }: { tag: [string, 'dark' | 'light' | 'grey']; at: string; text: string; last?: boolean }) {
  const dark = tone === 'light'; // staff and STEER replies sit on the dark card with a light tag
  const dot = tone === 'dark' ? C.ink : tone === 'light' ? C.orange : '#8E8E8E';
  const content = (
    <View style={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <View style={{ paddingHorizontal: 12, minHeight: 28, justifyContent: 'center', borderRadius: 999, backgroundColor: tone === 'dark' ? C.ink : tone === 'light' ? '#fff' : '#7A7A7A' }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: tone === 'light' ? C.ink : '#fff' }}>{label}</Text>
        </View>
        <Text style={{ fontFamily: font.body, fontSize: 13, color: dark ? 'rgba(255,255,255,0.72)' : C.ink3 }}>{at}</Text>
      </View>
      <Text style={{ fontFamily: font.body, fontSize: 15.5, lineHeight: 22, color: dark ? '#fff' : C.ink }}>{text}</Text>
    </View>);
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ width: 28, alignItems: 'center' }}>
        {last ? null : <View style={{ position: 'absolute', top: 30, bottom: -24, width: 2, backgroundColor: 'rgba(0,0,0,0.22)' }} />}
        <View style={{ position: 'absolute', top: 22, width: 18, height: 18, borderRadius: 9, backgroundColor: dot, borderWidth: 3, borderColor: '#fff' }} />
      </View>
      <View style={{ flex: 1, marginBottom: 14 }}>
        {dark ? <DarkGlow radius={18}>{content}</DarkGlow> : <Glass strong radius={18}>{content}</Glass>}
      </View>
    </View>
  );
}

/* Read-only order lookup against the shop (order number + the customer's phone or email). */
function OrderLookup() {
  const [num, setNum] = useState(''), [contact, setContact] = useState('');
  const [res, setRes] = useState<J | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const look = async () => {
    if (!num.trim() || !contact.trim()) { setErr('Enter the order number and the customer phone or email.'); return; }
    setBusy(true); setErr(''); setRes(null);
    try { setRes(await call((api) => api.request<J>(`/v1/shop/support/order-status?order_number=${encodeURIComponent(num.trim())}&customer_contact=${encodeURIComponent(contact.trim())}`))); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const show = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? humanize(String(v)) : dash(null));
  return (
    <View style={{ marginTop: 4 }}>
      <Text style={type.rowSub}>Checks your shop for the order. Nothing is changed or sent.</Text>
      <Field icon="list" value={num} onChange={setNum} placeholder="Order number" auto="none" />
      <Field icon="user" value={contact} onChange={setContact} placeholder="Customer phone or email" auto="none" keyboard="email-address" />
      <View style={{ marginTop: 12 }}><GoButton label={busy ? 'Looking…' : 'Look up order'} onPress={() => void look()} disabled={busy} /></View>
      {err ? <Text style={[type.rowSub, { color: C.orangeInk, marginTop: 10 }]}>{err}</Text> : null}
      {res ? <Glass strong radius={18} style={{ padding: 14, marginTop: 12, gap: 6 }}>
        {Object.entries(res).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', gap: 10 }}><Text style={[type.rowSub, { width: 120 }]}>{humanize(k.replace(/_cents$/, ''))}</Text><Text style={[type.rowTitle, { flex: 1, fontSize: 15 }]}>{/total|amount|price/.test(k) && typeof v === 'number' ? `₦${(k.endsWith('_cents') ? v / 100 : v).toLocaleString('en-NG', { maximumFractionDigits: 2 })}` : show(v)}</Text></View>))}
      </Glass> : null}
    </View>
  );
}

/* ================= N17 Email thread ================= */

export function EmailThreadScreen() {
  const p = useLocalSearchParams<{ id?: string }>();
  const id = param(p.id);
  const o = useOverlay();
  const th = useEngine((api) => emailApi.messages(api, id).then((r) => r.messages), [id]);
  const ac = useEngine((api) => emailApi.accounts(api).then((r) => r.accounts), []);
  const rows: EmailMessage[] = [...(dataOf(th) ?? [])].sort((a, b) => parse(a.received_at).getTime() - parse(b.received_at).getTime());
  const accounts = dataOf(ac) ?? [];
  const people = [...new Set(rows.map((m) => m.sender).filter(Boolean))] as string[];
  const subject = rows.find((m) => m.subject)?.subject || (th.state === 'ok' ? '(no subject)' : 'Email thread');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const bullets = (summary ?? '').replace(/\.\s+(?=[A-Z])/g, '.\n').split(/\n+/).map((s) => s.trim().replace(/^([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 5);

  const summarize = async () => {
    setBusy('sum');
    try { const r = await call((api) => emailApi.summarize(api, id)); setSummary(r.summary || ''); if (!r.summary) o.toast('STEER returned an empty summary.'); }
    catch (e) { o.toast((e as Error).message); } finally { setBusy(''); }
  };
  const draft = () => o.confirm({ title: 'Draft a reply?', note: 'STEER writes a draft and saves it to Drafts. Nothing is sent.', lines: [['Thread', subject], ['To', people[people.length - 1] ?? '—']], confirm: 'Create draft',
    onConfirm: async () => { const r = await call((api) => emailApi.draftReply(api, id)); o.sheet('Reply draft', (close) => (
      <View style={{ marginTop: 6 }}>
        <Text style={type.rowSub}>{dash(r.draft.recipient)} · {dash(r.draft.subject)}</Text>
        <Glass strong radius={18} style={{ padding: 14, marginTop: 10 }}><Text style={[type.body, { color: C.ink }]}>{r.draft.body}</Text></Glass>
        <Text style={[type.rowSub, { marginTop: 10 }]}>Saved as a draft. It only sends after you approve it in Drafts.</Text>
        <View style={{ marginTop: 12 }}><GoButton label="Open drafts" onPress={() => { close(); router.push('/drafts' as never); }} /></View>
      </View>)); } });
  const extract = () => o.confirm({ title: 'Extract tasks and events?', note: 'STEER reads this thread and adds what it finds to your tasks and reminders.', lines: [['Thread', subject]], confirm: 'Extract',
    onConfirm: async () => { const r = await call((api) => emailApi.extract(api, id)); return `Added ${r.tasks_created ?? 0} task${r.tasks_created === 1 ? '' : 's'} and ${r.watchers_created ?? 0} reminder${r.watchers_created === 1 ? '' : 's'}`; } });
  const ask = () => router.push({ pathname: '/steer', params: { prefill: `About the email "${subject}": ` } } as never);
  const square = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={2}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <Icon name={icon} size={22} />
    </Pressable>);
  const action = (icon: IconName, label: string, onPress: () => void, isBusy?: boolean) => (
    <Pressable onPress={onPress} disabled={!rows.length || isBusy} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !rows.length || !!isBusy, busy: !!isBusy }}
      style={{ flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2, opacity: rows.length ? 1 : 0.5 }}>
      <Icon name={icon} size={24} /><Text style={{ fontFamily: font.bodySemi, fontSize: 13, lineHeight: 16, color: C.ink, textAlign: 'center' }}>{isBusy ? 'Working…' : label}</Text>
    </Pressable>);

  return (
    <Screen bg="email" mistTop nav={false}>
      <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>
        <Glass strong radius={24} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 }}>
          {square('back', 'Back to inbox', back('/email'))}
          <Pressable onPress={() => o.sheet('Inboxes', (close) => (
            <View style={{ marginTop: 6, gap: 8 }}>
              {accounts.length ? accounts.map((a) => <Glass key={a.id} strong radius={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14 }}><Icon name="mail" /><View style={{ flex: 1 }}><Text style={type.rowTitle}>{a.label || 'Inbox'}</Text><Text style={type.rowSub}>{dash(a.email_address)}</Text></View></Glass>)
                : <Text style={type.body}>No inbox connected yet.</Text>}
              <GoButton label="Manage inbox" onPress={() => { close(); router.push('/email/setup' as never); }} />
            </View>))} accessibilityRole="button" accessibilityLabel={`Inbox: ${accounts[0]?.label || '—'}. Show inboxes`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 10 }}>
            <Text numberOfLines={1} style={{ maxWidth: 150, fontFamily: font.bodySemi, fontSize: 18, color: C.ink }}>{accounts[0]?.label || '—'}</Text><Icon name="down" size={18} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {square('dots', 'More actions', () => o.sheet(subject, (close) => (
            <View style={{ marginTop: 6, gap: 8 }}>
              {([['refresh', 'Refresh thread', () => th.reload()], ['doc', 'Summarize', () => void summarize()], ['undo', 'Draft reply', draft], ['cal', 'Extract tasks and events', extract], ['mail', 'Manage inbox', () => router.push('/email/setup' as never)]] as [IconName, string, () => void][]).map(([i, l, f]) => (
                <Pressable key={l} onPress={() => { close(); f(); }} accessibilityRole="button"><Glass strong radius={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14 }}><Icon name={i} /><Text style={type.rowTitle}>{l}</Text></Glass></Pressable>))}
            </View>)))}
        </Glass>
      </View>
      <Page>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: font.headBold, fontSize: 34, lineHeight: 39, letterSpacing: -1, color: C.ink }}>{subject}</Text>
            <Text style={[type.body, { fontSize: 16 }]}>{people.length} participant{people.length === 1 ? '' : 's'}</Text>
          </View>
          <VLine h={50} />
          <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={`${people.length} participants`}>
            {Array.from({ length: Math.max(1, Math.min(3, people.length)) }).map((_, i) => (
              <View key={i} style={{ width: 44, height: 44, borderRadius: 22, marginLeft: i ? -10 : 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1.5, borderColor: '#fff', opacity: people.length ? 1 : 0.5 }}><Icon name="user" size={20} /></View>))}
          </View>
        </View>
        <LoadNote loads={[th, ac]} reload={() => { th.reload(); ac.reload(); }} />
        {th.state !== 'loading' && !rows.length ? (
          <Glass strong radius={22} style={{ marginTop: 14, padding: 16 }}><Text style={type.rowTitle}>Nothing yet</Text><Text style={type.rowSub}>No stored messages were returned for this thread. Sync your inbox and try again.</Text></Glass>
        ) : null}
        {rows.map((m) => {
          const shut = !!closed[m.id];
          return (
            <Glass key={m.id} strong radius={22} style={{ marginTop: 14, padding: 16 }}>
              <Pressable onPress={() => setClosed({ ...closed, [m.id]: !shut })} accessibilityRole="button" accessibilityLabel={`${m.sender || 'Unknown sender'}, ${longDate(m.received_at)}. ${shut ? 'Show more' : 'Show less'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' }}><Icon name="user" /></View>
                <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={{ fontFamily: font.bodyBold, fontSize: 17, color: C.ink }}>{m.sender || 'Unknown sender'}</Text><Text style={type.rowSub}>{longDate(m.received_at)}</Text></View>
                <View style={{ transform: [{ rotate: shut ? '-90deg' : '0deg' }] }}><Icon name="down" size={20} /></View>
              </Pressable>
              <View style={{ height: 1, backgroundColor: C.hairline, marginVertical: 10 }} />
              <Text numberOfLines={shut ? 2 : undefined} style={{ fontFamily: font.body, fontSize: 15.5, lineHeight: 23, color: C.ink }}>{m.body_text || m.summary || 'The message body was not stored for this inbox.'}</Text>
              {shut ? <Text style={{ marginTop: 8, fontFamily: font.bodySemi, fontSize: 13, color: C.ink3 }}>Show more</Text> : <Text style={{ marginTop: 8, fontFamily: font.bodySemi, fontSize: 13, color: C.ink3 }}>Show less</Text>}
            </Glass>);
        })}
        <DarkGlow radius={24} style={{ marginTop: 16, padding: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="spark" color="#fff" size={26} /><Text style={{ fontFamily: font.headBold, fontSize: 24, color: '#fff' }}>STEER summary</Text></View>
          <View style={{ marginTop: 10, gap: 6 }}>
            {bullets.length ? bullets.map((b, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10 }}><Text style={{ color: '#fff', fontSize: 15 }}>•</Text><Text style={{ flex: 1, fontFamily: font.body, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.88)' }}>{b}</Text></View>))
              : <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.75)' }}>{busy === 'sum' ? 'STEER is reading the thread…' : 'Nothing yet. Tap Summarize to have STEER read this thread.'}</Text>}
          </View>
          <View style={{ marginTop: 16, alignSelf: 'flex-start' }}>
            <KnobPill light label="Use this summary" width={250} disabled={!bullets.length} onPress={() => void Share.share({ message: `${subject}\n\n${bullets.map((b) => `• ${b}`).join('\n')}` })} />
          </View>
        </DarkGlow>
        <TipTarget tip={{ key: 'email-thread', title: 'Work with this thread', text: 'Summarize it, save a reply draft, or pull out tasks and events. Nothing is sent from here.' }}>
          <Glass strong radius={26} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 18, padding: 8 }}>
            {action('doc', 'Summarize', () => void summarize(), busy === 'sum')}<VLine h={44} />
            {action('undo', 'Draft reply', draft)}<VLine h={44} />
            <Pressable onPress={() => o.sheet('More email actions', (close) => <View style={{ marginTop: 6, gap: 8 }}>
              <Pressable onPress={() => { close(); extract(); }} accessibilityRole="button"><Glass strong radius={16} style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 14 }}><Text style={type.rowTitle}>Extract tasks and events</Text></Glass></Pressable>
              <Pressable onPress={() => { close(); ask(); }} accessibilityRole="button"><Glass strong radius={16} style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 14 }}><Text style={type.rowTitle}>Ask STEER about this email</Text></Glass></Pressable>
            </View>)} accessibilityRole="button" accessibilityLabel="More email actions" style={{ flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="dots" size={24} /><Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink }}>More</Text>
            </Pressable>
          </Glass>
        </TipTarget>
      </Page>
    </Screen>
  );
}

/* ================= N35 Channel detail ================= */

type Chan = { id: string; channel: string; external_id?: string; enabled?: boolean; settings?: J; webhook_url?: string; created_at?: string };
type Del = { id: string; status: string; error_code?: string | null };
const CH: Record<string, [string, IconName]> = { web: ['Web chat', 'chat'], whatsapp: ['WhatsApp Business', 'phone'], telegram: ['Business Telegram', 'send'] };
const mask = (v?: string) => (v ? `•••• •••• ${String(v).slice(-4)}` : '—');

export function ChannelDetailScreen() {
  const p = useLocalSearchParams<{ id?: string; ws?: string }>();
  const id = param(p.id);
  const o = useOverlay();
  const { ws, list, cur } = useWorkspace();
  const wsId = param(p.ws) || cur?.id || '';
  const w = list.find((x) => x.id === wsId);
  const det = useEngine((api) => (wsId ? careApi.workspace(api, wsId) : Promise.resolve(undefined)), [wsId]);
  const chs = useEngine((api) => (wsId ? api.request<Chan[]>(`/v1/support/workspaces/${encodeURIComponent(wsId)}/channels`) : Promise.resolve([] as Chan[])), [wsId]);
  const dl = useEngine((api) => (wsId ? api.request<Del[]>(`/v1/support/workspaces/${encodeURIComponent(wsId)}/channels/delivery/status`) : Promise.resolve([] as Del[])), [wsId]);
  const d = dataOf(det);
  const conn = (dataOf(chs) ?? []).find((c) => c.id === id || c.channel === id);
  const kind = conn?.channel ?? id.toLowerCase();
  const known = !!CH[kind];
  const [title, icon] = CH[kind] ?? ['Channel', 'chat' as IconName];
  const web = kind === 'web';
  const linked = web ? !!d?.public_key : !!conn;
  const dels = dataOf(dl) ?? [];
  const count = (s: string[]) => (dl.state === 'ok' ? dels.filter((x) => s.includes(x.status)).length : '—');
  const pill: [string, 'ok' | 'on' | 'off'] = !wsId || chs.state !== 'ok' || !known ? ['—', 'off'] : web ? (linked ? ['Active', 'ok'] : ['Not set up', 'off']) : !conn ? ['Not connected', 'off'] : conn.enabled === false ? ['Paused', 'on'] : ['Connected', 'ok'];
  const details: [string, string][] = web ? [['Origin', 'Public link and embed'], ['Public key', d?.public_key ? `${String(d.public_key).slice(0, 6)}••••${String(d.public_key).slice(-4)}` : '—']]
    : kind === 'whatsapp' ? [['Number ID', mask(conn?.external_id)], ['API version', dash(conn?.settings?.api_version)]] : kind === 'telegram' ? [['Bot', mask(conn?.external_id)], ['Connected', conn?.created_at ? longDate(conn.created_at) : '—']] : [['Channel', 'Not found in this workspace']];
  const connect = () => w && (kind === 'whatsapp' || kind === 'telegram') && o.sheet(`${conn ? 'Edit' : 'Connect'} ${title}`, (close) => <ConnectSheet kind={kind} wsId={w.id} wsName={w.name} close={close} onDone={chs.reload} />);
  const disconnect = () => {
    if (web) { o.toast('Web chat is part of the workspace. It cannot be disconnected.'); return; }
    if (!conn || !w) { o.toast('This channel is not connected.'); return; }
    o.confirm({ title: `Disconnect ${title}?`, note: 'Stops all message delivery, removes the channel configuration, and needs reconnecting to use again.', lines: [['Channel', title], ['Workspace', w.name], ['Can it be undone', 'No, you must connect it again']], confirm: 'Disconnect',
      onConfirm: async () => { await call((api) => api.request(`/v1/support/workspaces/${encodeURIComponent(w.id)}/channels/${kind}`, { method: 'DELETE' })); chs.reload(); return 'Disconnected'; } });
  };
  const stat = (ic: IconName, tint: string, fg: string, label: string, sub: string, n: number | string) => (
    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: tint }}><Icon name={ic} size={16} color={fg} strokeWidth={2.2} /></View>
      <View style={{ flex: 1, minWidth: 0 }}><Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>{label}</Text><Text numberOfLines={1} style={[type.rowSub, { fontSize: 11.5, lineHeight: 15 }]}>{sub}</Text></View>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink, minWidth: 24, textAlign: 'right' }}>{n}</Text>
    </View>);
  const quiet = (ic: IconName, head: string, sub: string, consequence: string, btn: ReactNode) => (
    <Glass strong radius={20} style={{ marginTop: 10, padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' }}><Icon name={ic} /></View>
        <View style={{ flex: 1 }}><Text style={{ fontFamily: font.bodySemi, fontSize: 16.5, color: C.ink }}>{head}</Text><Text style={[type.rowSub, { fontSize: 12.5 }]}>{sub}</Text></View>
        {btn}
      </View>
      <View style={{ height: 1, backgroundColor: C.hairline, marginVertical: 10 }} />
      <Text style={[type.rowSub, { fontSize: 12.5 }]}><Text style={{ fontFamily: font.bodyBold, color: C.ink }}>Consequence: </Text>{consequence}</Text>
    </Glass>);

  return (
    <Screen bg="customer-care" mistTop nav={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingTop: 8 }}>
        <IconButton icon="back" label="Back to channels" onPress={back('/care/channels')} />
        <View><Text style={[type.label, { fontSize: 11 }]}>Workspace</Text><Text style={{ fontFamily: font.bodySemi, fontSize: 17, color: C.ink }}>{w?.name ?? '—'}</Text></View>
      </View>
      <Page>
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 36, lineHeight: 41, letterSpacing: -1.1, color: C.ink, marginTop: 12 }}>{title}</Text>
        <Text style={[type.body, { marginTop: 6 }]}>Manage this channel, its delivery status and owner escalation for this workspace.</Text>
        <LoadNote loads={[ws, det, chs, dl]} reload={() => { ws.reload(); det.reload(); chs.reload(); dl.reload(); }} />
        <HLine />
        <SectionLabel right="Configure and monitor it.">Channel</SectionLabel>
        <Glass strong radius={24} style={{ marginTop: 10, padding: 14, flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' }}><Icon name={icon} size={26} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink }}>{title}</Text>
            <View style={{ alignSelf: 'flex-start' }}><Pill label={pill[0]} tone={pill[1]} /></View>
            {details.map(([k, v]) => <Text key={k} numberOfLines={1} style={[type.rowSub, { fontSize: 12.5 }]}><Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{k}: </Text>{v}</Text>)}
          </View>
          <View style={{ gap: 8, alignItems: 'flex-end' }}>
            {web ? <>
              <SmallButton label="Preview" icon="eye" onPress={() => router.push('/care/web-chat' as never)} disabled={!linked} />
              <SmallButton label="Share" icon="share" tone="dark" disabled={!d?.public_key} onPress={() => void Share.share({ message: String(d?.public_key ?? '') })} />
            </> : <>
              <SmallButton label={conn ? 'Edit' : 'Connect'} icon="pen" tone={conn ? 'outline' : 'dark'} onPress={connect} disabled={!w || !known} />
              {conn ? <Pill label={conn.enabled === false ? 'Paused' : 'Delivering'} tone={conn.enabled === false ? 'off' : 'ok'} /> : null}
            </>}
          </View>
        </Glass>
        <SectionLabel right="Across all channels.">Delivery status</SectionLabel>
        <Glass strong radius={22} style={{ marginTop: 10, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            {stat('check', 'rgba(46,155,79,0.16)', '#1F6E37', 'Sent', 'Delivered to channel', count(['sent', 'delivered']))}
            {stat('hour', 'rgba(255,91,18,0.14)', C.orange, 'Pending', 'In queue or retrying', count(['queued', 'pending', 'retrying', 'sending']))}
            {stat('close', 'rgba(179,58,0,0.12)', C.orangeInk, 'Failed', 'Not delivered', count(['failed', 'error', 'cancelled']))}
          </View>
          <VLine h={110} />
          <SmallButton label="Refresh" icon="refresh" onPress={dl.reload} disabled={!wsId} />
        </Glass>
        <SectionLabel right="Unresolved cases go to an owner.">Owner escalation</SectionLabel>
        <DarkGlow radius={22} style={{ marginTop: 10, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}><Icon name="user" color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 17, color: '#fff' }}>Owner escalation</Text>
              <Text numberOfLines={3} style={{ fontFamily: font.body, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.8)' }}>Current rule: {d?.handoff_message || '—'}</Text>
            </View>
          </View>
          <View style={{ alignSelf: 'flex-end', marginTop: 10 }}><SmallButton label="Edit in workspace setup" icon="share" tone="dark" onPress={() => router.push('/care/setup' as never)} /></View>
        </DarkGlow>
        <SectionLabel right="End it safely.">Quiet disconnect</SectionLabel>
        {quiet('stop', 'Pause connection', 'Temporarily stop receiving new messages.', "Incoming messages won't be received. Re-enable anytime to resume.",
          <SmallButton label="Pause" onPress={() => o.toast(web ? 'Web chat cannot be paused from the app yet.' : 'Pausing is not available in STEER yet. Disconnect stops the channel.')} />)}
        {quiet('close', 'Disconnect permanently', 'Remove the channel from this workspace.', 'Stops all message delivery, removes channel configuration, and requires reconnection to use again.',
          <SmallButton label="Disconnect" tone="orange" onPress={disconnect} disabled={!web && !conn} />)}
        <View style={{ height: 18 }} />
      </Page>
    </Screen>
  );
}

/* Channel credentials. They are sent to your STEER server only, never shown back. */
function ConnectSheet({ kind, wsId, wsName, close, onDone }: { kind: 'whatsapp' | 'telegram'; wsId: string; wsName: string; close: () => void; onDone: () => void }) {
  const o = useOverlay();
  const keys: [string, string, boolean][] = kind === 'telegram'
    ? [['bot_token', 'Bot token', true], ['webhook_secret', 'Webhook secret (20+ characters)', true]]
    : [['phone_number_id', 'Phone number ID', false], ['access_token', 'Access token', true], ['app_secret', 'App secret', true], ['verify_token', 'Verify token (20+ characters)', true], ['api_version', 'API version, for example v21.0', false]];
  const [v, setV] = useState<Record<string, string>>({});
  const review = () => {
    if (keys.some(([k]) => !v[k]?.trim())) { o.toast('Fill in every field first.'); return; }
    close();
    const label = kind === 'telegram' ? 'Business Telegram' : 'WhatsApp Business';
    o.confirm({ title: `Connect ${label}?`, note: 'Customers who message this number or bot reach your workspace. Secrets are stored on your STEER server and never shown again.',
      lines: [['Channel', label], ['Workspace', wsName], ...keys.filter(([, , secret]) => !secret).map(([k, l]) => [l.split(',')[0]!, v[k]!.trim()] as [string, string])], confirm: 'Connect',
      onConfirm: async () => { await call((api) => api.request(`/v1/support/workspaces/${encodeURIComponent(wsId)}/channels/${kind}`, { method: 'PUT', body: Object.fromEntries(keys.map(([k]) => [k, v[k]!.trim()])) })); onDone(); return 'Connected'; } });
  };
  return (
    <View style={{ marginTop: 2 }}>
      {keys.map(([k, l, secret]) => <Field key={k} value={v[k] ?? ''} onChange={(x) => setV((s) => ({ ...s, [k]: x }))} placeholder={l} secure={secret} auto="none" plain={secret} />)}
      <View style={{ marginTop: 14 }}><GoButton label="Review connection" onPress={review} /></View>
    </View>
  );
}
