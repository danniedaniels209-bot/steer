/* Email and Customer care screens, rebuilt to match screens-final: S43 Inbox, N18 Inbox account setup, N19 Email
   sending setup, N20 Forward to STEER, N21 Delivery detail, S55 Customer care inbox, S58 Business setup, S57
   Knowledge, S59 Insights, N34 Support staff, N35 Channels & escalation, S91 Choose a business, S60 Web chat
   (live preview of the business's own public chat), S61 WhatsApp escalation. Real engine data only; anything
   that leaves STEER (email, customer replies) goes through a confirm with the exact content. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import { careApi, emailApi, type CareKnowledge, type CareTicket, type CareWorkspace, type EmailAccount, type EmailMessage } from '@/api/email-care';
import { getMobileRuntime } from '@/runtime';
import {
  BackTitle, BigTop, Card, Field, LocalField, Glass, GoButton, Headline, Icon, LoadNote, Page, Pill, Row, RowCard, Screen, SectionLabel,
  Segmented, SmallButton, Stats, StTop, TipTarget, ToggleRow, ago, call, color as C, dash, dataOf, font, humanize, type, useEngine, useOverlay, type IconName, TypingInput } from '@/ui';


type J = Record<string, unknown>;
const go = (p: string) => () => router.push(p as never);
const when = (iso?: unknown) => (typeof iso === 'string' && iso ? new Date(iso).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' }) : '—');
const time = (iso: string) => { const d = new Date(iso); return Date.now() - d.getTime() < 864e5 ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ago(iso); };

/* ================= EMAIL ================= */

/* S43 Inbox */
export function InboxScreen() {
  const o = useOverlay();
  const [q, setQ] = useState(''), [f, setF] = useState<'all' | 'reply' | 'follow'>('all'), [acct, setAcct] = useState('');
  const accts = useEngine((api) => emailApi.accounts(api).then((r) => r.accounts), []);
  const msgs = useEngine((api) => (f === 'follow' ? api.request<{ messages?: EmailMessage[]; followups?: EmailMessage[] }>('/v1/email/followups').then((r) => r.messages ?? r.followups ?? []) : emailApi.messages(api).then((r) => r.messages)), [f]);
  const list = (dataOf(msgs) ?? []).filter((m) => (f !== 'reply' || m.needs_reply) && (!q.trim() || `${m.subject} ${m.sender} ${m.summary}`.toLowerCase().includes(q.trim().toLowerCase())));
  const accounts = dataOf(accts) ?? [], cur = accounts.find((a) => a.id === acct) ?? accounts[0];
  const [syncing, setSyncing] = useState(false);
  const sync = () => {
    if (syncing) return;
    setSyncing(true);
    call((api) => emailApi.sync(api, cur?.id)).then((r) => { msgs.reload(); o.toast(`Inbox synced${r.count != null ? ` · ${r.count} new` : ''}`); })
      .catch((e: Error) => o.toast(e.message)).finally(() => setSyncing(false));
  };
  return (
    <Screen bg="email" mistTop nav={false} dock={<View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}><GoButton label="Compose" onPress={go('/compose')} /></View>
      <View style={{ justifyContent: 'center' }}><SmallButton label="Manage inbox" icon="mail" onPress={go('/email/setup')} /></View></View>}>
      <BigTop title="Inbox" backTo="/(tabs)" right={<View style={{ flexDirection: 'row', gap: 6 }}>
        <SmallButton label={cur ? (cur.label || 'Inbox').slice(0, 10) : 'None'} icon="down" onPress={() => accounts.length > 1 && o.sheet('Inbox', (close) => <Card>{accounts.map((a, i) => <Row key={a.id} first={i === 0} icon="mail" title={a.label || dash(a.email_address)} sub={a.email_address ?? ''} onPress={() => { setAcct(a.id); close(); }} />)}</Card>)} />
        <SmallButton label={syncing ? 'Syncing…' : 'Sync inbox'} name={syncing ? 'Syncing inbox' : 'Sync inbox'} icon="refresh" onPress={() => void sync()} disabled={!cur || syncing} /></View>} />
      <Page>
        <Field icon="search" value={q} onChange={setQ} placeholder="Search emails" />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {([['all', 'All'], ['reply', 'Needs reply'], ['follow', 'Follow-up']] as const).map(([k, l]) => <SmallButton key={k} label={l} tone={f === k ? 'dark' : 'outline'} onPress={() => setF(k)} />)}
        </View>
        <LoadNote loads={[accts, msgs]} reload={() => { accts.reload(); msgs.reload(); }} />
        {accts.state === 'ok' && !accounts.length ? <RowCard icon="mail" title="Connect your inbox" sub="Add an email account, like 'shop@example.com', so STEER can sort and draft replies." right={<SmallButton label="Connect" tone="dark" onPress={go('/email/setup')} />} onPress={go('/email/setup')} /> : null}
        {accounts.length && msgs.state === 'ok' && !list.length ? <RowCard icon="check" title={f === 'all' ? 'No emails yet' : 'Nothing here'} sub="Sync your inbox or write a new email, like 'Order confirmation for Friday'." right={<SmallButton label="Sync now" tone="dark" onPress={() => void sync()} />} onPress={() => void sync()} /> : null}
        {list.map((m) => (
          <Pressable key={m.id} onPress={go(`/email/${encodeURIComponent(m.thread_id || m.id)}`)} accessibilityRole="button">
            <Glass strong radius={22} style={{ flexDirection: 'row', gap: 12, padding: 14, marginTop: 10 }}>
              <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}><Icon name="mail" /></View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[type.rowTitle, { flex: 1 }]} numberOfLines={1}>{m.sender || 'Unknown sender'}</Text>
                  {m.needs_reply ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.orange }} /> : null}
                  <Text style={[type.rowSub, { fontSize: 12 }]}>{time(m.received_at)}</Text>
                </View>
                <Text style={[type.rowTitle, { fontSize: 14.5 }]} numberOfLines={1}>{m.subject || '(no subject)'}</Text>
                <Text style={[type.rowSub, { fontSize: 12.5 }]} numberOfLines={1}>{m.summary || m.body_text || ''}</Text>
              </View>
            </Glass>
          </Pressable>))}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* N18 Inbox account setup */
export function InboxSetupScreen() {
  const o = useOverlay();
  const accts = useEngine((api) => emailApi.accounts(api).then((r) => r.accounts), []);
  const a: EmailAccount | undefined = (dataOf(accts) ?? [])[0];
  const [v, setV] = useState({ provider: 'imap', email: '', host: '', port: '993', username: '', password: '', ssl: true, body: true, enabled: true });
  const set = (k: keyof typeof v) => (x: string | boolean) => setV({ ...v, [k]: x });
  const save = () => {
    if (!v.email.trim() || !v.host.trim() || !v.password) return o.toast('Fill in email, mail server and password');
    o.confirm({ title: 'Connect this inbox?', note: 'STEER signs in to read and sort your mail. It never sends without your approval.', lines: [['Email', v.email.trim()], ['Server', `${v.host.trim()}:${v.port}`], ['Username', v.username.trim() || v.email.trim()], ['Encrypted', v.ssl ? 'Yes' : 'No'], ['Keep message body', v.body ? 'Yes' : 'No']], confirm: 'Connect',
      onConfirm: async () => { await call((api) => emailApi.addAccount(api, { provider: v.provider, label: 'Personal inbox', email_address: v.email.trim(), host: v.host.trim(), port: Number(v.port) || 993, username: v.username.trim() || v.email.trim(), password: v.password, use_ssl: v.ssl, store_body: v.body, enabled: v.enabled })); setV({ ...v, password: '' }); accts.reload(); return 'Inbox connected'; } });
  };
  const row = (label: string, el: ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}><Text style={[type.rowTitle, { width: 112, fontSize: 14.5 }]}>{label}</Text>{el}</View>);
  return (
    <Screen bg="email-setup" mistTop nav={false}>
      <BackTitle title="Inbox account setup" sub="Connect and configure an email account for your inbox." backTo="/email" />
      <Page>
        <LoadNote loads={[accts]} reload={accts.reload} />
        <Glass dark radius={24} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginTop: 14 }}>
          <View style={{ alignItems: 'center' }}><Icon name="mail" color="#fff" size={28} /><Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: '#fff', marginTop: 4 }}>{(a?.provider ?? 'imap').toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.headBold, fontSize: 19, color: '#fff' }}>{a?.label || 'No inbox connected'}</Text>
            <Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>{a?.email_address ?? 'Add one below'}</Text>
          </View>
          {a ? <Pill label={a.enabled ? 'Enabled' : 'Paused'} tone={a.enabled ? 'ok' : 'off'} /> : null}
        </Glass>
        <Card title="Configuration" style={{ paddingBottom: 12 }}>
          <Text style={[type.rowSub, { marginBottom: 6 }]}>Set up how STEER connects to your inbox.</Text>
          {row('Provider', <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>{['imap', 'gmail', 'outlook'].map((p) => <SmallButton key={p} label={p === 'imap' ? 'IMAP' : humanize(p)} tone={v.provider === p ? 'dark' : 'outline'} onPress={() => setV({ ...v, provider: p, host: p === 'gmail' ? 'imap.gmail.com' : p === 'outlook' ? 'outlook.office365.com' : v.host })} />)}</View>)}
          {row('Email', <Field inline value={v.email} onChange={set('email')} placeholder="you@example.com" keyboard="email-address" />)}
          {row('Host', <Field inline value={v.host} onChange={set('host')} placeholder="Mail server (e.g., imap.example.com)" auto="none" />)}
          {row('Port', <Field inline value={v.port} onChange={set('port')} placeholder="e.g., 993" keyboard="number-pad" />)}
          {row('Username', <Field inline value={v.username} onChange={set('username')} placeholder="Your email address" auto="none" />)}
          {row('Password or token', <Field inline value={v.password} onChange={set('password')} placeholder="App password" secure />)}
          <ToggleRow icon="shield" title="SSL" sub="Encrypted connection" value={v.ssl} onChange={set('ssl')} />
          <ToggleRow icon="cloud" title="Store message body" sub="Download for offline use" value={v.body} onChange={set('body')} />
          <ToggleRow icon="check" title="Enabled" sub="Keep this account active" value={v.enabled} onChange={set('enabled')} />
        </Card>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <View style={{ flex: 1 }}><SmallButton label="Sync now" icon="refresh" disabled={!a} onPress={() => call((api) => emailApi.sync(api, a?.id)).then(() => o.toast('Synced')).catch((e: Error) => o.toast(e.message))} /></View>
        </View>
        <View style={{ marginTop: 12 }}><GoButton label="Save account" onPress={save} /></View>
        <Pressable onPress={() => void Linking.openURL(v.provider === 'gmail' ? 'https://support.google.com/accounts/answer/185833' : 'https://support.microsoft.com/account-billing/manage-app-passwords-for-two-step-verification-d6dc8c6d-4bf7-4851-ad95-6d07799387e9')} accessibilityRole="link" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="book" size={18} /><Text style={{ fontFamily: font.bodySemi, textDecorationLine: 'underline', color: C.ink }}>Provider guide</Text>
        </Pressable>
        {a ? <RowCard icon="trash" title="Disconnect" sub="This will remove the account from STEER, including its local data and settings." onPress={() => o.confirm({ title: 'Disconnect this inbox?', lines: [['Inbox', a.email_address ?? a.label], ['Can it be undone', 'No']], confirm: 'Disconnect',
          onConfirm: async () => { await call((api) => emailApi.removeAccount(api, a.id)); accts.reload(); return 'Disconnected'; } })} /> : null}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* N19 Email sending setup */
type Smtp = { configured?: boolean; account?: { host?: string; port?: number; tls_mode?: string; from_email?: string; username?: string; enabled?: boolean; updated_at?: string } | null; allowed_hosts?: string[] };
export function SendingSetupScreen() {
  const o = useOverlay();
  const sm = useEngine((api) => api.request<Smtp>('/v1/outbound/smtp'), []);
  const s = dataOf(sm), acc = s?.account;
  const [v, setV] = useState({ host: '', port: '', username: '', from: '', password: '', tls: true });
  const [tested, setTested] = useState('');
  const save = () => {
    const host = v.host || acc?.host || '', from = v.from || acc?.from_email || '';
    if (!host || !from || (!v.password && !acc)) return o.toast('Fill in host, from address and password');
    o.confirm({ title: 'Save this sender?', lines: [['Host', `${host}:${v.port || acc?.port || 587}`], ['From', from], ['Username', dash(v.username || acc?.username)], ['TLS', v.tls ? 'On' : 'Off']], confirm: 'Save sender',
      onConfirm: async () => { await call((api) => api.request('/v1/outbound/smtp', { method: 'PUT', body: { host, port: Number(v.port || acc?.port || 587), tls_mode: v.tls ? 'starttls' : 'ssl', from_email: from, username: v.username || acc?.username || from, password: v.password } })); setV({ ...v, password: '' }); sm.reload(); return 'Sender saved'; } });
  };
  const field = (icon: IconName, label: string, k: keyof typeof v, ph: string, extra: { secure?: boolean; keyboard?: 'email-address' | 'number-pad' } = {}) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 }}><Icon name={icon} size={18} /><Text style={[type.rowTitle, { width: 96, fontSize: 14 }]}>{label}</Text>
      <Field inline value={String(v[k])} onChange={(x) => setV({ ...v, [k]: x })} placeholder={ph} auto="none" secure={extra.secure} keyboard={extra.keyboard} /></View>);
  return (
    <Screen bg="email" mistTop nav={false}>
      <BackTitle title="Email sending setup" sub="Configure a sender to send emails from STEER." backTo="/me/services" backLabel="Connected services" />
      <Page>
        <LoadNote loads={[sm]} reload={sm.reload} />
        <RowCard big icon="mail" title={s?.configured ? 'Sender configured' : 'No sender yet'} sub={s?.configured ? `SMTP sender ${acc?.from_email ?? ''} is set up and ready.` : 'Add your SMTP details so STEER can send approved emails.'} right={<Pill label={tested || (s?.configured ? 'Not tested yet' : 'Not set up')} tone={tested === 'Working' ? 'ok' : 'off'} />} />
        <Card title="SMTP settings" style={{ paddingBottom: 12 }}>
          <Text style={[type.rowSub, { marginBottom: 6 }]}>Provide the SMTP details for your email sender.</Text>
          {field('list', 'Host', 'host', acc?.host || 'e.g. smtp.example.com')}
          {field('grid', 'Port', 'port', acc?.port ? String(acc.port) : 'e.g. 587', { keyboard: 'number-pad' })}
          {field('user', 'Username', 'username', acc?.username || 'e.g. your-username')}
          {field('mail', 'From address', 'from', acc?.from_email || 'e.g. you@example.com', { keyboard: 'email-address' })}
          {field('shield', 'Password', 'password', acc ? '•••••••• (saved)' : 'App password', { secure: true })}
          <ToggleRow icon="shield" title="TLS" value={v.tls} onChange={(x) => setV({ ...v, tls: x })} />
          {s?.allowed_hosts?.length ? <Text style={[type.rowSub, { fontSize: 12, marginTop: 6 }]}>Allowed servers: {s.allowed_hosts.join(', ')}</Text> : null}
        </Card>
        <View style={{ marginTop: 12 }}><GoButton label="Save sender" onPress={save} /></View>
        <RowCard icon="send" title="Test sender" sub="Send a test email to yourself to confirm it works." right={<SmallButton label="Test sender" tone="dark" disabled={!s?.configured} onPress={() => o.confirm({ title: 'Send a test email?', lines: [['To', dash(acc?.from_email)], ['Subject', 'STEER sender test']], confirm: 'Send test',
          onConfirm: async () => { const r = await call((api) => api.request<J>('/v1/outbound/smtp/test', { method: 'POST' })); setTested(r.ok === false ? 'Failed' : 'Working'); return r.ok === false ? `Test failed: ${dash(r.error)}` : 'Test sent'; } })} />} />
        <RowCard icon="refresh" title="Refresh status" sub="Check the latest sender status and test result." onPress={sm.reload} />
        <RowCard icon="history" title="Message delivery" sub="See what STEER has sent and its status." onPress={go('/email/delivery')} />
        {s?.configured ? <RowCard icon="trash" title="Disconnect sender" sub="Stops future sends from this SMTP sender." onPress={() => o.confirm({ title: 'Disconnect this sender?', lines: [['From', dash(acc?.from_email)]], confirm: 'Disconnect',
          onConfirm: async () => { await call((api) => api.request('/v1/outbound/smtp', { method: 'DELETE' })); sm.reload(); return 'Disconnected'; } })} /> : null}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* N20 Forward to STEER */
type Addr = { configured?: boolean; address?: string; enabled?: boolean; instruction?: string; generation?: number };
type Inb = { id: string; status: string; subject: string; sender: string; error_code?: string | null; created_at: string };
export function ForwardScreen() {
  const o = useOverlay();
  const ad = useEngine((api) => api.request<Addr>('/v1/inbound/address'), []);
  const ms = useEngine((api) => api.request<Inb[] | { messages: Inb[] }>('/v1/inbound/messages').then((r) => (Array.isArray(r) ? r : r.messages ?? [])), []);
  const a = dataOf(ad);
  const [instr, setInstr] = useState<string | null>(null);
  const masked = a?.address ? a.address.replace(/^[^@]+/, (u) => `${'•'.repeat(Math.max(4, u.length - 4))}${u.slice(-4)}`) : '';
  const patch = (body: J, lines: [string, string][], done: string) => o.confirm({ title: 'Change forwarding?', lines, confirm: 'Save', onConfirm: async () => { await call((api) => api.request('/v1/inbound/address', { method: 'PATCH', body })); ad.reload(); return done; } });
  const steps: [IconName, string, string][] = [['mail', 'Open your email', 'Go to your email service settings.'], ['share', 'Add a forward', 'Create a forwarding rule using the address above.'], ['check', "You're set", 'New emails will be processed by STEER.']];
  return (
    <Screen bg="email" mistTop nav={false}>
      <BigTop title="Forward to STEER" backTo="/me/services" />
      <Page>
        <LoadNote loads={[ad, ms]} reload={() => { ad.reload(); ms.reload(); }} />
        <Glass strong radius={26} style={{ padding: 16, marginTop: 14 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="mail" size={26} /><View style={{ flex: 1 }}><Text style={type.rowTitle}>Private forwarding address</Text><Text style={type.rowSub}>Use this address to forward your emails to STEER.</Text></View>
            {a?.configured ? <Pill label={a.enabled ? 'Active' : 'Paused'} tone={a.enabled ? 'ok' : 'off'} /> : null}</View>
          {a?.configured ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
              <View style={{ flex: 1, minHeight: 50, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.92)' }}><Text style={type.rowTitle} numberOfLines={1}>{masked}</Text></View>
              <SmallButton label="Share" icon="share" tone="dark" onPress={() => void Share.share({ message: a.address ?? '' })} />
            </View>
          ) : <View style={{ marginTop: 12 }}><GoButton label="Create my address" onPress={() => o.confirm({ title: 'Create a private forwarding address?', lines: [['For', 'Your account only']], confirm: 'Create',
            onConfirm: async () => { await call((api) => api.request('/v1/inbound/address', { method: 'POST' })); ad.reload(); return 'Address ready'; } })} /></View>}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            {steps.map(([i, t, d], n) => <View key={t} style={{ flex: 1, alignItems: 'center' }}><Icon name={i} /><Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: C.ink, marginTop: 6, textAlign: 'center' }}>{n + 1}. {t}</Text><Text style={{ fontFamily: font.body, fontSize: 11, color: C.ink3, textAlign: 'center' }}>{d}</Text></View>)}
          </View>
        </Glass>
        <Text style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink, marginTop: 20 }}>Processing instructions</Text>
        <Text style={type.rowSub}>Tell STEER how to handle your forwarded emails.</Text>
        <Field icon="pen" value={instr ?? a?.instruction ?? ''} onChange={setInstr} placeholder="Summarize and suggest follow-ups." right={instr !== null ? <SmallButton label="Save" tone="dark" onPress={() => patch({ instruction: instr }, [['Instruction', instr ?? '']], 'Saved')} /> : undefined} />
        <Card>
          <Row first icon="refresh" title="Rotate address" sub="Generate a new private forwarding address." onPress={() => o.confirm({ title: 'Rotate your forwarding address?', note: 'The old address stops working. Update your forwarding rule afterwards.', lines: [['Current', masked || '—']], confirm: 'Rotate',
            onConfirm: async () => { await call((api) => api.request('/v1/inbound/address/rotate', { method: 'POST' })); ad.reload(); return 'New address ready'; } })} />
          <Row icon="stop" title={a?.enabled === false ? 'Enable forwarding' : 'Disable forwarding'} sub={a?.enabled === false ? 'Start processing forwarded emails again.' : 'Stop receiving and processing forwarded emails.'} onPress={() => a?.configured && patch({ enabled: !a.enabled }, [['Forwarding', a.enabled ? 'Off' : 'On']], a.enabled ? 'Forwarding off' : 'Forwarding on')} />
        </Card>
        <SectionLabel>Forwarded messages history</SectionLabel>
        <Text style={type.rowSub}>Recent emails you&apos;ve forwarded to STEER and their processing status.</Text>
        <Card>{(dataOf(ms) ?? []).length === 0 ? <Row first icon="mail" title="Nothing forwarded yet" /> : (dataOf(ms) ?? []).slice(0, 10).map((m, i) => (
          <Row key={m.id} first={i === 0} icon="mail" title={m.subject || '(no subject)'} sub={`From: ${m.sender || '—'} · ${humanize(m.status)}${m.error_code ? ` · ${humanize(m.error_code)}` : ''}`}
            onPress={() => o.confirm({ title: 'Delete this record?', lines: [['Email', m.subject || '(no subject)']], confirm: 'Delete', onConfirm: async () => { await call((api) => api.request(`/v1/inbound/messages/${m.id}`, { method: 'DELETE' })); ms.reload(); return 'Deleted'; } })} />))}
        </Card>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* N21 Delivery detail */
type Delivery = { id: string; draft_id?: string; channel: string; recipient: string; status: string; provider_message_id?: string | null; error_code?: string | null; created_at: string; finished_at?: string | null };
export function DeliveryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const o = useOverlay();
  const all = useEngine((api) => api.request<Delivery[] | { deliveries: Delivery[] }>('/v1/outbound/deliveries').then((r) => (Array.isArray(r) ? r : r.deliveries ?? [])), []);
  const list = dataOf(all) ?? [];
  const d = list.find((x) => x.id === id) ?? list[0];
  const sent = d?.status === 'sent' || d?.status === 'delivered' || d?.status === 'accepted';
  const failed = d?.status === 'failed' || d?.status === 'error';
  const steps: [string, boolean, string | null | undefined][] = [['Queued', !!d, d?.created_at], ['Sending', !!d && d.status !== 'queued', d?.created_at], [sent ? 'Sent' : failed ? 'Failed' : 'Sent', sent || failed, d?.finished_at]];
  return (
    <Screen bg="email" mistTop nav={false}>
      <BigTop title="Delivery detail" backTo="/email/sending" />
      <Page>
        <LoadNote loads={[all]} reload={all.reload} />
        <Glass dark radius={26} style={{ marginTop: 14, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name={failed ? 'close' : 'check'} color="#fff" size={26} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 26, color: '#fff' }}>{d ? humanize(d.status) : 'Nothing sent yet'}</Text>
              <Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>{!d ? 'Approved emails STEER sends appear here.' : sent ? 'Your message was delivered successfully.' : failed ? `It didn't send${d.error_code ? `: ${humanize(d.error_code)}` : ''}.` : 'Your message is on its way.'}</Text></View>
          </View>
          <View style={{ backgroundColor: 'rgba(255,255,255,0.94)', padding: 14 }}>
            {([['mail', 'Channel', humanize(d?.channel)], ['user', 'Recipient', d?.recipient], ['send', 'Submitted', when(d?.created_at)], ['check', 'Delivered', when(d?.finished_at)], ['list', 'Provider reference', d?.provider_message_id ? `••••••${String(d.provider_message_id).slice(-4)}` : undefined]] as [IconName, string, unknown][]).map(([i, k, val]) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 }}><Icon name={i} size={16} /><Text style={[type.rowSub, { width: 130 }]}>{k}</Text><Text style={[type.rowTitle, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{dash(val)}</Text></View>))}
          </View>
        </Glass>
        <Text style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink, marginTop: 20 }}>Delivery timeline</Text>
        <Card>{steps.map(([label, done, at], i) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderTopWidth: i ? 1 : 0, borderTopColor: C.hairline }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? (i === 2 ? (failed ? C.orangeInk : C.orange) : '#fff') : 'transparent', borderWidth: 1.5, borderColor: done ? C.orange : C.ink3 }}>{done ? <Icon name={failed && i === 2 ? 'close' : 'check'} size={13} color={i === 2 ? '#fff' : C.ink} strokeWidth={2.4} /> : null}</View>
            <View style={{ flex: 1 }}><Text style={type.rowTitle}>{label}</Text><Text style={[type.rowSub, { fontSize: 12 }]}>{done ? when(at) : 'Waiting'}</Text></View>
            <Pill label={done ? (i === 2 ? humanize(d?.status) : 'Completed') : 'Pending'} tone={done ? 'ok' : 'off'} />
          </View>))}
        </Card>
        <View style={{ marginTop: 12 }}><GoButton label="Refresh status" onPress={all.reload} /></View>
        {list.length > 1 ? <RowCard icon="history" title="Other deliveries" sub={`${list.length - 1} more`} onPress={() => o.sheet('Deliveries', (close) => <Card>{list.map((x, i) => <Row key={x.id} first={i === 0} icon="mail" title={x.recipient} sub={`${humanize(x.status)} · ${ago(x.created_at)}`} onPress={() => { close(); router.setParams({ id: x.id }); }} />)}</Card>)} /> : null}
        <RowCard icon="stop" title="Cancel pending action" sub={d && !sent && !failed ? 'Stop this message before it sends.' : 'This message has already been sent.'} onPress={d && !sent && !failed ? () => o.confirm({ title: 'Cancel this send?', lines: [['To', d.recipient]], confirm: 'Cancel send',
          onConfirm: async () => { await call((api) => api.request(`/v1/outbound/deliveries/${d.id}/cancel`, { method: 'POST' })); all.reload(); return 'Cancelled'; } }) : undefined} />
        <RowCard icon="doc" title="Need to make a change?" sub="Edit a new draft if you need to change the message, recipient or delivery details, then send it again." onPress={go('/drafts')} />
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* ================= CUSTOMER CARE ================= */

/* The chosen business workspace, shared by the care screens while the app runs. */
let chosenWs = '';
export function useWorkspace() {
  const ws = useEngine((api) => careApi.workspaces(api), []);
  const all = dataOf(ws) ?? [];
  // an invitation is not membership: those businesses stay out of the care screens until the person accepts
  const list = all.filter((w) => !isInvite(w));
  const cur: CareWorkspace | undefined = list.find((w) => w.id === chosenWs) ?? list[0];
  return { ws, list, cur, invites: all.filter(isInvite), choose: (id: string) => { chosenWs = id; ws.reload(); } };
}
const isInvite = (w: CareWorkspace) => (w.role ?? '').startsWith('invited:');
const ROLE_ICON: Record<string, IconName> = { owner: 'wheel', admin: 'shield', agent: 'help', viewer: 'eye' };
/* Someone added you to their business: you decide whether to join (until then you get nothing from it). */
function answerInvite(o: ReturnType<typeof useOverlay>, w: CareWorkspace, choose: (id: string) => void) {
  const role = humanize((w.role ?? '').slice(8));
  const answer = (accept: boolean) => call((api) => api.request(`/v1/support/workspaces/${encodeURIComponent(w.id)}/invite/${accept ? 'accept' : 'decline'}`, { method: 'POST' }))
    .then(() => { choose(accept ? w.id : ''); o.toast(accept ? `Joined ${w.name}` : 'Invitation declined'); }).catch((e: Error) => o.toast(e.message));
  o.sheet(`Join ${w.name}?`, (close) => (
    <View style={{ gap: 10 }}>
      <Text style={type.body}>{`You were invited to help as ${role}. You would see this business's customer conversations and could be asked to reply. Decline if you do not know this business.`}</Text>
      <GoButton label="Accept invitation" onPress={() => { close(); void answer(true); }} />
      <SmallButton label="Decline" onPress={() => { close(); void answer(false); }} />
    </View>));
}
function chooser(o: ReturnType<typeof useOverlay>, list: CareWorkspace[], choose: (id: string) => void, invites: CareWorkspace[] = []) {
  o.sheet('Choose a business', (close) => (
    <View>
      <Text style={[type.rowSub, { marginBottom: 6 }]}>Select the workspace for customer care.</Text>
      {list.map((w) => <RowCard key={w.id} big icon={ROLE_ICON[w.role ?? ''] ?? 'grid'} title={w.name} sub={humanize(w.role) || 'Member'} highlight={w.id === chosenWs} onPress={() => { choose(w.id); close(); }} />)}
      {invites.map((w) => <RowCard key={w.id} big icon="user" title={w.name} sub={`Invitation to join as ${humanize((w.role ?? '').slice(8))} · Tap to answer`}
        onPress={() => { close(); answerInvite(o, w, choose); }} />)}
      <View style={{ marginTop: 12 }}><GoButton label="Create business" onPress={() => { close(); router.push('/care/setup?new=1' as never); }} /></View>
    </View>));
}
function WorkspaceRow({ cur, onChange }: { cur?: CareWorkspace; onChange: () => void }) {
  return <RowCard icon="bag" title={cur?.name ?? 'Your shop'} sub={`Workspace · Role ${humanize(cur?.role) || '—'}`} onPress={onChange} />;
}

/* S55 Customer care inbox (shows the bar) */
export function CareInboxScreen() {
  const o = useOverlay();
  const { ws, list, cur, choose, invites } = useWorkspace();
  const [tab, setTab] = useState<'queue' | 'esc'>('queue'), [st, setSt] = useState(''), [ch, setCh] = useState('');
  const tk = useEngine((api) => (cur ? careApi.tickets(api, cur.id) : Promise.resolve([] as CareTicket[])), [cur?.id]);
  const es = useEngine((api) => (cur ? careApi.escalations(api, cur.id) : Promise.resolve([])), [cur?.id]);
  const tickets = (dataOf(tk) ?? []).filter((t) => (!st || t.status === st) && (!ch || t.channel === ch));
  const esc = dataOf(es) ?? [];
  const pick = (label: string, opts: string[], set: (x: string) => void) => o.sheet(label, (close) => <Card><Row first icon="list" title="Any" onPress={() => { set(''); close(); }} />{opts.map((x) => <Row key={x} icon="list" title={humanize(x)} onPress={() => { set(x); close(); }} />)}</Card>);
  return (
    <Screen bg="customer-care" mistTop>
      <StTop backTo="/me" />
      <Page>
        <Headline lines={[['Customer care', 'k'], ['inbox.', 'g']]} />
        <LoadNote loads={[ws, tk]} reload={() => { ws.reload(); tk.reload(); }} />
        {invites.map((w) => <RowCard key={w.id} icon="user" title={`Invitation: ${w.name}`} sub={`Join as ${humanize((w.role ?? '').slice(8))}? Tap to accept or decline.`} onPress={() => answerInvite(o, w, choose)} />)}
        {ws.state === 'ok' && !list.length ? <RowCard icon="bag" title="Set up your business" sub="Create a support workspace, like 'My shop support', so STEER can answer your customers." right={<SmallButton label="Set up" tone="dark" onPress={go('/care/setup?new=1')} />} onPress={go('/care/setup?new=1')} /> : <WorkspaceRow cur={cur} onChange={() => chooser(o, list, choose, invites)} />}
        <Segmented options={[['queue', 'Queue'], ['esc', `Escalations${esc.length ? ` (${esc.length})` : ''}`]]} value={tab} onChange={setTab} />
        <Card title="Filters"><View style={{ flexDirection: 'row', gap: 8, paddingBottom: 6 }}>
          <SmallButton label={st ? humanize(st) : 'Status'} tone={st ? 'dark' : 'outline'} onPress={() => pick('Status', ['open', 'waiting_staff', 'waiting_customer', 'resolved', 'closed'], setSt)} />
          <SmallButton label={ch ? humanize(ch) : 'Channel'} tone={ch ? 'dark' : 'outline'} onPress={() => pick('Channel', ['web', 'whatsapp', 'telegram', 'email'], setCh)} />
        </View></Card>
        <Card title={tab === 'queue' ? 'Tickets' : 'Escalations'}>
          {tab === 'queue' ? (tickets.length === 0 ? <Row first icon="chat" title="No customer messages yet" sub="Connect WhatsApp, Telegram or web chat, like 'WhatsApp Business support line', to receive questions." onPress={go('/care/channels')} /> : tickets.map((t, i) => (
            <Row key={t.id} first={i === 0} icon="chat" title={t.customer?.name || t.subject || 'Customer'} sub={`${humanize(t.channel)} · ${humanize(t.status)} · ${humanize(t.priority) || '—'} · ${t.created_at ? ago(t.created_at) : '—'}`} onPress={go(`/care/ticket/${t.id}${cur ? `?ws=${cur.id}` : ''}`)} />)))
            : (esc.length === 0 ? <Row first icon="alert" title="No escalations" sub="Nothing waiting for a person." /> : esc.map((e, i) => (
              <Row key={e.id} first={i === 0} icon="alert" title={`${humanize(e.channel)} · ${humanize(e.status)}`} sub={`${e.reason || 'No reason recorded'} · ${e.created_at ? ago(e.created_at) : ''}`} onPress={go(`/care/ticket/${e.ticket_id}${cur ? `?ws=${cur.id}` : ''}`)} />)))}
        </Card>
        <View style={{ gap: 8, marginTop: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><SmallButton label="Knowledge" icon="book" onPress={go('/care/knowledge')} /></View><View style={{ flex: 1 }}><SmallButton label="Setup" icon="gear" onPress={go('/care/setup')} /></View></View>
          <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><SmallButton label="Insights" icon="list" onPress={go('/care/insights')} /></View><View style={{ flex: 1 }}><SmallButton label="Change workspace" icon="bag" onPress={() => chooser(o, list, choose, invites)} /></View></View>
        </View>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* S58 Business setup (create or edit the workspace) */
export function BusinessSetupScreen() {
  const { new: fresh } = useLocalSearchParams<{ new?: string }>();
  const o = useOverlay();
  const { ws, list, cur, choose, invites } = useWorkspace();
  const w = fresh ? undefined : cur;
  const det = useEngine((api) => (w ? careApi.workspace(api, w.id) : Promise.resolve(undefined)), [w?.id]);
  const mem = useEngine((api) => (w ? careApi.members(api, w.id) : Promise.resolve([])), [w?.id]);
  const chs = useEngine((api) => (w ? careApi.channels(api, w.id).then((r) => (Array.isArray(r) ? r : r.channels)) : Promise.resolve([])), [w?.id]);
  const kn = useEngine((api) => (w ? careApi.knowledge(api, w.id) : Promise.resolve([])), [w?.id]);
  const d = (dataOf(det) ?? w) as (CareWorkspace & J) | undefined;
  const [v, setV] = useState<Record<string, string>>({});
  const val = (k: string) => v[k] ?? (typeof d?.[k] === 'string' ? (d[k] as string) : '');
  const save = () => {
    const body = { name: val('name'), greeting: val('greeting'), tone: val('tone'), timezone: val('timezone') || Intl.DateTimeFormat().resolvedOptions().timeZone, handoff_message: val('handoff_message') };
    if (!body.name.trim()) return o.toast('Give the business a name');
    o.confirm({ title: w ? 'Save workspace?' : 'Create this business?', lines: [['Name', body.name], ['Greeting', dash(body.greeting)], ['Tone', dash(body.tone)], ['Timezone', body.timezone], ['Handoff message', dash(body.handoff_message)]], confirm: w ? 'Save' : 'Create',
      onConfirm: async () => { if (w) await call((api) => careApi.updateWorkspace(api, w.id, body)); else { const n = await call((api) => careApi.createWorkspace(api, body)); choose(n.id); router.replace('/care/setup' as never); } ws.reload(); det.reload(); setV({}); return 'Saved'; } });
  };
  const row = (label: string, k: string, ph: string, multi?: boolean) => (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 4, alignItems: multi ? 'flex-start' : 'center' }}><Text style={[type.rowTitle, { width: 110, fontSize: 14, paddingTop: multi ? 12 : 0 }]}>{label}</Text>
      <Field inline multiline={multi} value={val(k)} onChange={(x) => setV({ ...v, [k]: x })} placeholder={ph} auto="sentences" /></View>);
  const webUrl = d?.public_key ? `${'/pub/support/'}${d.public_key}` : '';
  return (
    <Screen bg="care-corporate" mistTop nav={false} dock={<GoButton label={w ? 'Save workspace' : 'Create business'} onPress={save} />}>
      <BackTitle title="Business setup" sub="Configure your workspace to deliver great customer care." backTo="/care" backLabel="Customer care"
        right={list.length ? <SmallButton label={cur?.name ?? 'Workspace'} icon="down" onPress={() => chooser(o, list, choose, invites)} /> : undefined} />
      <Page>
        <LoadNote loads={[ws, det]} reload={() => { ws.reload(); det.reload(); }} />
        <Card style={{ paddingBottom: 10 }}>
          {row('Business name', 'name', 'Studio Support')}
          {row('Greeting', 'greeting', 'How customers are welcomed', true)}
          {row('Tone', 'tone', 'Friendly, concise, professional')}
          {row('Support timezone', 'timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)}
          {row('Owner escalation instructions', 'handoff_message', 'What customers hear when a person takes over', true)}
        </Card>
        {w ? <>
          <Glass dark radius={24} style={{ padding: 16, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="chat" color="#fff" /><View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 18, color: '#fff' }}>Public web chat</Text><Text style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.8)' }}>Embed a chat on your site so people can get help anytime.</Text></View></View>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 12.5, color: '#fff', marginTop: 10 }} numberOfLines={1}>Public key: {d?.public_key ? `${String(d.public_key).slice(0, 6)}••••${String(d.public_key).slice(-4)}` : '—'}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}><SmallButton label="Preview" icon="eye" onPress={go('/care/web-chat')} disabled={!webUrl} /><SmallButton label="Share key" icon="share" disabled={!d?.public_key} onPress={() => void Share.share({ message: String(d?.public_key ?? '') })} /></View>
          </Glass>
          <RowCard icon="user" title="Staff" sub="Manage workspace members and roles." right={<Pill label={`${(dataOf(mem) ?? []).length} members`} />} onPress={go('/care/staff')} />
          <RowCard icon="list" title="Channels & escalation" sub="Connect channels and set escalation rules." right={<Pill label={`${(dataOf(chs) ?? []).length} connected`} />} onPress={go('/care/channels')} />
          <RowCard icon="book" title="Knowledge" sub="Add and manage help content for faster support." right={<Pill label={`${(dataOf(kn) ?? []).length} entries`} />} onPress={go('/care/knowledge')} />
          <RowCard icon="list" title="Insights" sub="Track performance and customer care activity." right={<Pill label="View report" />} onPress={go('/care/insights')} />
        </> : null}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* S57 Knowledge */
export function KnowledgeScreen() {
  const o = useOverlay();
  const { cur } = useWorkspace();
  const [q, setQ] = useState(''), [kind, setKind] = useState(''), [sel, setSel] = useState('');
  const kn = useEngine((api) => (cur ? careApi.knowledge(api, cur.id) : Promise.resolve([] as CareKnowledge[])), [cur?.id]);
  const list = (dataOf(kn) ?? []).filter((k) => (!kind || k.kind === kind) && (!q.trim() || `${k.title} ${k.content}`.toLowerCase().includes(q.trim().toLowerCase())));
  const pick = list.find((k) => k.id === sel);
  const add = () => { const f = { title: '', content: '', kind: 'faq' }; o.sheet('Add knowledge', (close) => (
    <View style={{ gap: 4 }}>
      <LocalField onText={(x) => { f.title = x; }} placeholder="Title, for example Returns policy" auto="sentences" />
      <LocalField multiline onText={(x) => { f.content = x; }} placeholder="Answer or detail. Only add what your business has confirmed." />
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>{['faq', 'policy', 'product', 'doc'].map((k) => <SmallButton key={k} label={k.toUpperCase()} onPress={() => { f.kind = k; }} />)}</View>
      <View style={{ marginTop: 10 }}><GoButton label="Save" onPress={() => { close(); if (!cur || !f.title.trim() || !f.content.trim()) return; o.confirm({ title: 'Add this to your knowledge?', note: 'STEER may use it in replies to customers.', lines: [['Title', f.title.trim()], ['Type', f.kind.toUpperCase()], ['Content', f.content.trim()]], confirm: 'Add',
        onConfirm: async () => { await call((api) => careApi.addKnowledge(api, cur.id, { title: f.title.trim(), content: f.content.trim(), kind: f.kind })); kn.reload(); return 'Added'; } }); }} /></View>
    </View>)); };
  const toggle = (k: CareKnowledge) => cur && o.confirm({ title: `${k.active === false ? 'Enable' : 'Disable'} "${k.title}"?`, note: k.active === false ? 'STEER can use it in replies again.' : 'STEER stops using it in replies.', lines: [['Entry', k.title]], confirm: k.active === false ? 'Enable' : 'Disable',
    onConfirm: async () => { await call((api) => api.request(`/v1/support/workspaces/${cur.id}/knowledge/${k.id}`, { method: 'PATCH', body: { active: k.active === false } })); kn.reload(); return 'Saved'; } });
  return (
    <Screen bg="care-corporate" mistTop nav={false}>
      <BigTop title="Knowledge" sub={cur ? cur.name.toUpperCase() : undefined} backTo="/care" />
      <Page>
        <Field icon="search" value={q} onChange={setQ} placeholder="Search or ask a support question..." />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>{([['', 'All'], ['faq', 'FAQ'], ['policy', 'Policy'], ['product', 'Product']] as const).map(([k, l]) => <SmallButton key={l} label={l} tone={kind === k ? 'dark' : 'outline'} onPress={() => setKind(k)} />)}</View>
        <LoadNote loads={[kn]} reload={kn.reload} />
        {!cur ? <RowCard icon="bag" title="Choose a business" sub="Knowledge belongs to a customer-care workspace." onPress={go('/care')} /> : null}
        {cur && kn.state === 'ok' && !list.length ? <RowCard icon="book" title="No knowledge yet" sub="Add answers your business has confirmed: policies, delivery times, payment methods." /> : null}
        {list.map((k) => <RowCard key={k.id} icon={k.kind === 'policy' ? 'doc' : k.kind === 'product' ? 'bag' : 'help'} title={k.title} highlight={k.id === sel}
          right={<View style={{ flexDirection: 'row', gap: 4 }}><Pill label={k.kind.toUpperCase()} /><Pill label={k.active === false ? 'Off' : 'Active'} tone={k.active === false ? 'off' : 'ok'} /></View>} onPress={() => setSel(k.id)} />)}
        {pick ? (
          <Glass strong radius={24} style={{ padding: 16, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1, fontFamily: font.headBold, fontSize: 19, color: C.ink }}>{pick.title}</Text><Pill label="Verified content" tone="ok" /></View>
            <Text style={[type.body, { marginTop: 6 }]} numberOfLines={6}>{pick.content}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}><SmallButton label="Use in reply" tone="dark" onPress={() => void Share.share({ message: pick.content })} /><SmallButton label={pick.active === false ? 'Enable' : 'Disable'} icon="stop" onPress={() => toggle(pick)} /></View>
          </Glass>) : null}
        <View style={{ flexDirection: 'row', marginTop: 14 }}><SmallButton label="Add knowledge" icon="plus" tone="dark" onPress={add} disabled={!cur} /></View>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* S59 Insights (shows the bar) */
type Analytics = { tickets?: number; by_status?: Record<string, number>; csat_average?: number | null; csat_count?: number; median_first_response_s?: number | null; handoffs?: number; handoff_reasons?: Record<string, number>; ai_resolution_rate?: number | null };
export function InsightsScreen() {
  const o = useOverlay();
  const { list, cur, choose, invites } = useWorkspace();
  const [days, setDays] = useState(1);
  const an = useEngine((api) => (cur ? careApi.analytics(api, cur.id, days) as Promise<Analytics> : Promise.resolve(undefined)), [cur?.id, days]);
  const a = dataOf(an);
  const resolved = a?.by_status ? (a.by_status.resolved ?? 0) + (a.by_status.closed ?? 0) : 0;
  const reasons = Object.keys(a?.handoff_reasons ?? {});
  const report = () => `Customer care report · ${cur?.name ?? ''} · last ${days} day${days === 1 ? '' : 's'}\nTickets: ${a?.tickets ?? 0}\nResolved: ${resolved}\nRating: ${a?.csat_average ?? '—'}\nHandoffs: ${a?.handoffs ?? 0}`;
  return (
    <Screen bg="care-corporate" mistTop dock={<GoButton label="Export report" onPress={() => void Share.share({ message: report() })} disabled={!a} />}>
      <StTop backTo="/care" />
      <Page>
        <Headline lines={[['Customer care', 'k'], ['insights.', 'g']]} />
        <LoadNote loads={[an]} reload={an.reload} />
        <WorkspaceRow cur={cur} onChange={() => chooser(o, list, choose, invites)} />
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>{([[1, 'Today'], [7, 'Last 7 days'], [30, 'Last 30 days']] as const).map(([d, l]) => <SmallButton key={l} label={l} tone={days === d ? 'dark' : 'outline'} onPress={() => setDays(d)} />)}</View>
        <Stats items={[['Tickets', a?.tickets ?? 0], ['Resolved', resolved], ['Rating', a?.csat_average != null ? a.csat_average.toFixed(1) : '—']]} />
        <Card title="Response and escalation">
          <Row first icon="hour" title="Response time" sub={a?.median_first_response_s != null ? `Median first reply ${Math.round(a.median_first_response_s / 60)} min` : '—'} />
          <Row icon="alert" title="Escalations" sub={`${a?.handoffs ?? 0} handed to a person · ${reasons.length ? reasons.map(humanize).join(', ') : 'No reasons recorded'}`} onPress={go('/care/whatsapp-escalation')} />
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}><SmallButton label="Share report" icon="share" onPress={() => void Share.share({ message: report() })} disabled={!a} /><SmallButton label="Change workspace" onPress={() => chooser(o, list, choose, invites)} /></View>
      </Page>
    </Screen>
  );
}

/* N34 Support staff */
export function StaffScreen() {
  const o = useOverlay();
  const { cur } = useWorkspace();
  const mem = useEngine((api) => (cur ? careApi.members(api, cur.id) : Promise.resolve([])), [cur?.id]);
  const me = useEngine((api) => Promise.resolve(api.currentSession?.user.id ?? ''), []);
  const list = dataOf(mem) ?? [], uid = dataOf(me) ?? '';
  const [sel, setSel] = useState(''), [newId, setNewId] = useState(''), [role, setRole] = useState('agent');
  const pick = list.find((m) => m.user_id === sel);
  const mask = (id: string) => `STEER-••••${id.slice(-4)}`;
  const setRoleFor = (userId: string, r: string, adding = false) => cur && o.confirm({ title: adding ? 'Add this staff member?' : 'Change role?', lines: [['STEER account', mask(userId)], ['Role', humanize(r)], ['Workspace', cur.name]], confirm: adding ? 'Add staff' : 'Change',
    onConfirm: async () => { await call((api) => careApi.setMember(api, cur.id, userId, r)); setNewId(''); mem.reload(); return 'Saved'; } });
  return (
    <Screen bg="care-corporate" mistTop nav={false}>
      <BigTop title="Support staff" backTo="/care/setup" />
      <Page>
        <Glass strong radius={20} style={{ flexDirection: 'row', padding: 14, marginTop: 12 }}>
          <View style={{ flex: 1, flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="list" /><View><Text style={[type.rowSub, { fontSize: 12 }]}>Workspace</Text><Text style={type.rowTitle}>{cur?.name ?? '—'}</Text></View></View>
          <View style={{ flex: 1, flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="user" /><View><Text style={[type.rowSub, { fontSize: 12 }]}>Your role</Text><Text style={type.rowTitle}>{humanize(cur?.role) || '—'}</Text></View></View>
        </Glass>
        <LoadNote loads={[mem]} reload={mem.reload} />
        <SectionLabel>Members</SectionLabel>
        <Card>{list.length === 0 ? <Row first icon="user" title={cur ? 'No staff yet' : 'Choose a business'} sub={cur ? 'Add people by their STEER account ID below.' : 'Workspace members belong to a business.'} /> : list.map((m, i) => (
          <Pressable key={m.user_id} onPress={() => setSel(m.user_id)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderTopWidth: i ? 1 : 0, borderTopColor: C.hairline }}>
            <Icon name="user" /><View style={{ flex: 1 }}><Text style={type.rowTitle}>{m.user_id === uid ? 'You' : `Account ${i + 1}`}</Text><Text style={[type.rowSub, { fontSize: 12 }]}>{mask(m.user_id)}</Text></View>
            <Pill label={humanize(m.role)} tone={m.role === 'owner' ? 'on' : 'off'} />
          </Pressable>))}
        </Card>
        <Text style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink, marginTop: 20 }}>Add staff</Text>
        <Text style={type.rowSub}>Invite a STEER account to this workspace.</Text>
        <Field icon="user" value={newId} onChange={setNewId} placeholder="STEER account ID" auto="none" />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <SmallButton label={`Role: ${humanize(role)}`} icon={ROLE_ICON[role]} onPress={() => o.sheet('Role', (close) => <Card>{['admin', 'agent', 'viewer'].map((r, i) => <Row key={r} first={i === 0} icon={ROLE_ICON[r]!} title={humanize(r)} onPress={() => { setRole(r); close(); }} />)}</Card>)} />
          <SmallButton label="Add staff" tone="dark" disabled={!cur || !newId.trim()} onPress={() => setRoleFor(newId.trim(), role, true)} />
        </View>
        {pick && pick.user_id !== uid && pick.role !== 'owner' ? <>
          <Text style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink, marginTop: 20 }}>Selected member</Text>
          <RowCard icon="user" title={mask(pick.user_id)} right={<Pill label={humanize(pick.role)} />} />
          <RowCard icon="refresh" title="Change role" sub="Update their permissions and what they can do." onPress={() => o.sheet('New role', (close) => <Card>{['admin', 'agent', 'viewer'].filter((r) => r !== pick.role).map((r, i) => <Row key={r} first={i === 0} icon={ROLE_ICON[r]!} title={humanize(r)} onPress={() => { close(); setRoleFor(pick.user_id, r); }} />)}</Card>)} />
          <RowCard icon="trash" title="Remove staff" sub="Revoke their access to this workspace." onPress={() => cur && o.confirm({ title: 'Remove from this workspace?', lines: [['STEER account', mask(pick.user_id)], ['Workspace', cur.name]], confirm: 'Remove',
            onConfirm: async () => { await call((api) => careApi.removeMember(api, cur.id, pick.user_id)); setSel(''); mem.reload(); return 'Removed'; } })} />
        </> : null}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* N35 Channels & escalation */
type Chan = { id: string; channel: string; external_id?: string; enabled?: boolean; webhook_url?: string; created_at?: string };
type Del = { id: string; status: string; error_code?: string | null; updated_at?: string };
export function ChannelsScreen() {
  const o = useOverlay();
  const { cur } = useWorkspace();
  const chs = useEngine((api) => (cur ? api.request<Chan[]>(`/v1/support/workspaces/${cur.id}/channels`) : Promise.resolve([] as Chan[])), [cur?.id]);
  const dl = useEngine((api) => (cur ? api.request<Del[]>(`/v1/support/workspaces/${cur.id}/channels/delivery/status`) : Promise.resolve([] as Del[])), [cur?.id]);
  const list = dataOf(chs) ?? [], dels = dataOf(dl) ?? [];
  const count = (s: string[]) => dels.filter((d) => s.includes(d.status)).length;
  const byName = (n: string) => list.find((c) => c.channel === n);
  const connect = (n: 'whatsapp' | 'telegram') => { const f: Record<string, string> = {}; const keys = n === 'telegram' ? [['bot_token', 'Bot token'], ['webhook_secret', 'Webhook secret (20+ characters)']] : [['phone_number_id', 'Phone number ID'], ['access_token', 'Access token'], ['app_secret', 'App secret'], ['verify_token', 'Verify token'], ['api_version', 'API version (for example v21.0)']];
    o.sheet(`Connect ${n === 'whatsapp' ? 'WhatsApp Business' : 'Business Telegram'}`, (close) => (
      <View style={{ gap: 4 }}>{keys.map(([k, l]) => <LocalField key={k} onText={(x) => { f[k!] = x; }} placeholder={l} auto="none" secure={/token|secret/.test(k!)} />)}
        <View style={{ marginTop: 10 }}><GoButton label="Connect" onPress={() => { if (!cur || keys.some(([k]) => !f[k!]?.trim())) { o.toast('Fill in every field first.'); return; } if (n === 'telegram' && (f.webhook_secret?.trim().length ?? 0) < 20) { o.toast('Use at least 20 characters for the webhook secret.'); return; } if (n === 'whatsapp' && !/^v[0-9]{1,3}\.0$/.test(f.api_version?.trim() ?? '')) { o.toast('Use an API version such as v21.0.'); return; } close(); o.confirm({ title: 'Connect this channel?', note: 'Customers who message this number or bot reach your workspace.', lines: [['Channel', humanize(n)], ['Workspace', cur.name]], confirm: 'Connect',
          onConfirm: async () => { await call((api) => api.request(`/v1/support/workspaces/${cur.id}/channels/${n}`, { method: 'PUT', body: f })); chs.reload(); return 'Connected'; } }); }} /></View></View>)); };
  const disconnect = (n: string) => cur && o.confirm({ title: `Disconnect ${humanize(n)}?`, note: 'Stops all message delivery, removes the channel configuration, and needs reconnection to use again.', lines: [['Channel', humanize(n)], ['Workspace', cur.name]], confirm: 'Disconnect',
    onConfirm: async () => { await call((api) => api.request(`/v1/support/workspaces/${cur.id}/channels/${n}`, { method: 'DELETE' })); chs.reload(); return 'Disconnected'; } });
  const chan = (n: string, icon: IconName, title: string, connectable?: 'whatsapp' | 'telegram') => {
    const c = byName(n), on = n === 'web' ? !!cur : !!c;
    return (
      <RowCard key={n} icon={icon} title={title} onPress={cur ? () => router.push({ pathname: '/care/channels/[id]', params: { id: n, ws: cur.id } } as never) : undefined} sub={n === 'web' ? 'Public link and embed' : c ? `${c.external_id ? `ID ${String(c.external_id).slice(0, 4)}••••` : 'Connected'}${c.enabled === false ? ' · Paused' : ''}` : 'Not connected'}
        right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Pill label={on ? (c?.enabled === false ? 'Paused' : 'Delivering') : 'Off'} tone={on && c?.enabled !== false ? 'ok' : 'off'} />
          {n === 'web' ? <SmallButton label="Preview" onPress={go('/care/web-chat')} disabled={!cur} /> : c ? <SmallButton label="More" name={`Options for ${title}`} icon="dots" onPress={() => o.sheet(title, (close) => <Card><Row first icon="trash" title="Disconnect permanently" onPress={() => { close(); disconnect(n); }} /></Card>)} />
            : <SmallButton label="Connect" tone="dark" onPress={() => connectable && connect(connectable)} disabled={!cur} />}</View>} />);
  };
  return (
    <Screen bg="care-corporate" mistTop nav={false}>
      <BackTitle title="Channels & escalation" sub="Manage support channels, delivery status and owner escalation for this workspace." backTo="/care/setup" backLabel={cur?.name ?? 'Workspace'} />
      <Page>
        <LoadNote loads={[chs, dl]} reload={() => { chs.reload(); dl.reload(); }} />
        {!cur ? <RowCard icon="bag" title="Choose a business" sub="Channels belong to a customer-care workspace." onPress={go('/care')} /> : null}
        <SectionLabel right="Connect, configure and monitor your support channels.">Channels</SectionLabel>
        {chan('web', 'chat', 'Web chat')}{chan('whatsapp', 'phone', 'WhatsApp Business', 'whatsapp')}{chan('telegram', 'send', 'Business Telegram', 'telegram')}
        <SectionLabel right="Outcomes for messages across all channels.">Delivery status</SectionLabel>
        <Glass strong radius={22} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, marginTop: 10 }}>
          <View style={{ flex: 1, gap: 6 }}>
            {([['check', 'Sent', count(['sent', 'delivered', 'accepted'])], ['hour', 'Pending', count(['queued', 'pending', 'retrying'])], ['close', 'Failed', count(['failed', 'error', 'unknown'])]] as [IconName, string, number][]).map(([i, l, n]) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name={i} size={16} color={l === 'Failed' ? C.orangeInk : C.ink} /><Text style={[type.rowTitle, { flex: 1, fontSize: 14 }]}>{l}</Text><Text style={type.rowTitle}>{n}</Text></View>))}
          </View>
          <View style={{ marginLeft: 14 }}><SmallButton label="Refresh" icon="refresh" onPress={dl.reload} /></View>
        </Glass>
        <SectionLabel right="Route unresolved cases to an owner for follow-up.">Owner escalation</SectionLabel>
        <RowCard dark icon="user" title="Owner escalation" sub="Set what customers hear and how cases reach you in workspace setup." right={<SmallButton label="Edit in setup" tone="orange" onPress={go('/care/setup')} />} />
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* S91 Choose a business (full screen version of the chooser) */
export function BusinessChooserScreen() {
  const { ws, list, choose } = useWorkspace();
  return (
    <Screen bg="care-corporate" nav={false} dock={<View style={{ gap: 10 }}><GoButton label="Create business" onPress={go('/care/setup?new=1')} /><GoButton light label="Cancel" onPress={() => router.back()} /></View>}>
      <View style={{ flex: 1, minHeight: 260 }} />
      <Glass strong radius={34} style={{ marginHorizontal: 8, padding: 20 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.25)', marginBottom: 12 }} />
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 30, color: C.ink }}>Choose a business</Text>
        <Text style={type.body}>Select the workspace for customer care.</Text>
        <LoadNote loads={[ws]} reload={ws.reload} />
        {ws.state === 'ok' && !list.length ? <RowCard icon="bag" title="No businesses yet" sub="Create one to start answering customers." /> : null}
        {list.map((w) => <RowCard key={w.id} big icon={ROLE_ICON[w.role ?? ''] ?? 'grid'} title={w.name} sub={humanize(w.role) || 'Member'} highlight={w.id === chosenWs} onPress={() => { choose(w.id); router.back(); }} />)}
      </Glass>
    </Screen>
  );
}

/* S60 Web chat: a live preview of this business's own public chat, exactly as a customer sees it. */
export function WebChatScreen() {
  const o = useOverlay();
  const { cur } = useWorkspace();
  const det = useEngine((api) => (cur ? careApi.workspace(api, cur.id) : Promise.resolve(undefined)), [cur?.id]);
  const key = dataOf(det)?.public_key ?? cur?.public_key;
  const [tok, setTok] = useState(''), [msgs, setMsgs] = useState<{ who: 'you' | 'support' | 'note'; text: string; at: string }[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const base = useRef('');
  useEffect(() => { void getMobileRuntime().then((rt) => { base.current = rt.api.baseUrl; }).catch(() => {}); }, []);
  const pub = async <T,>(path: string, body: unknown, t?: string): Promise<T> => {
    const r = await fetch(`${base.current}/pub/support/${key}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { 'X-Visitor-Token': t } : {}) }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(typeof (d as J).detail === 'string' ? String((d as J).detail) : `Web chat said ${r.status}`); return d as T;
  };
  const start = () => o.confirm({ title: 'Start a test chat?', note: 'This opens a real conversation with your web chat. It appears in your care queue, so you can see exactly what customers get.', lines: [['Business', cur?.name ?? '—']], confirm: 'Start',
    onConfirm: async () => { const r = await pub<{ visitor_token: string; greeting?: string }>('/start', { name: 'UI check' }); setTok(r.visitor_token); setMsgs(r.greeting ? [{ who: 'support', text: r.greeting, at: new Date().toISOString() }] : []); return 'Chat started'; } });
  const send = async () => {
    const t = text.trim(); if (!t || !tok) return; setBusy(true); setText('');
    setMsgs((m) => [...m, { who: 'you', text: t, at: new Date().toISOString() }]);
    try { const r = await pub<{ reply?: string; handed_to_person?: boolean }>('/messages', { text: t }, tok);
      setMsgs((m) => [...m, ...(r.reply ? [{ who: 'support' as const, text: r.reply, at: new Date().toISOString() }] : []), ...(r.handed_to_person ? [{ who: 'note' as const, text: 'A human agent will join', at: new Date().toISOString() }] : [])]);
    } catch (e) { o.toast((e as Error).message); } finally { setBusy(false); }
  };
  const t = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return (
    <Screen bg="care-corporate" nav={false}>
      <BackTitle title="" backTo="/care/setup" backLabel="Business setup" />
      <Page>
        <Glass strong radius={30} style={{ padding: 14, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.hairline }}>
            <View style={{ width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink }}><Icon name="help" color={C.orange} size={26} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink }}>{cur?.name ?? 'Your business'}</Text><Text style={type.rowSub}>{key ? 'Support online' : 'No public chat yet'}</Text></View>
          </View>
          <LoadNote loads={[det]} reload={det.reload} />
          {msgs.length === 0 ? <Text style={[type.body, { textAlign: 'center', marginVertical: 30 }]}>{key ? 'Start a test chat to see exactly what your customers get.' : 'Create a business in Setup to get a public web chat.'}</Text> : null}
          {msgs.map((m, i) => m.who === 'note' ? (
            <View key={i} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 40, borderRadius: 14, backgroundColor: C.ink, marginVertical: 8 }}><Icon name="user" color="#fff" size={16} /><Text style={{ fontFamily: font.bodySemi, color: '#fff' }}>{m.text}</Text></View>
          ) : (
            <View key={i} style={{ alignSelf: m.who === 'you' ? 'flex-end' : 'flex-start', maxWidth: '82%', marginTop: 10, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.95)' }}>
              <Text style={[type.rowSub, { fontSize: 12 }]}><Text style={{ fontFamily: font.bodyBold, color: C.ink }}>{m.who === 'you' ? 'You' : 'Support'}</Text> · {t(m.at)}</Text>
              <Text style={[type.body, { color: C.ink }]}>{m.text}</Text>
            </View>))}
          {tok ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 6, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.95)' }}>
              <TypingInput value={text} onChangeText={setText} placeholder="Type a message..." placeholderTextColor={C.ink3} accessibilityLabel="Message" style={{ flex: 1, minHeight: 44, paddingHorizontal: 10, fontFamily: font.body, fontSize: 15, color: C.ink }} />
              <SmallButton label={busy ? '…' : 'Send'} icon="send" tone="orange" onPress={() => void send()} disabled={busy || !text.trim()} />
            </View>) : <View style={{ marginTop: 14 }}><GoButton label="Start test chat" onPress={start} disabled={!key} /></View>}
          {tok ? <View style={{ alignItems: 'center', marginTop: 10 }}><SmallButton label="End conversation" icon="stop" onPress={() => { setTok(''); setMsgs([]); }} /></View> : null}
        </Glass>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* S61 WhatsApp escalation: the latest WhatsApp ticket handed to a person, with a reply box. */
export function EscalationThreadScreen() {
  const o = useOverlay();
  const { cur } = useWorkspace();
  const tk = useEngine(async (api) => {
    if (!cur) return undefined;
    const all = await careApi.tickets(api, cur.id);
    const t = all.find((x) => x.channel === 'whatsapp') ?? all[0];
    return t ? careApi.ticket(api, cur.id, t.id) : undefined;
  }, [cur?.id]);
  const t = dataOf(tk) as (CareTicket & { messages?: { id: string; sender?: string; body: string; created_at?: string }[] }) | undefined;
  const [text, setText] = useState('');
  const send = () => {
    if (!t || !cur || !text.trim()) return;
    o.confirm({ title: 'Send this reply to the customer?', note: `It goes to them on ${humanize(t.channel)}.`, lines: [['To', t.customer?.name || 'Customer'], ['Message', text.trim()]], confirm: 'Send',
      onConfirm: async () => { await call((api) => careApi.reply(api, cur.id, t.id, text.trim(), false)); setText(''); tk.reload(); return 'Sent'; } });
  };
  const mine = (s?: string) => s === 'staff' || s === 'agent' || s === 'ai' || s === 'business' || s === 'owner';
  return (
    <Screen bg="care-corporate" nav={false} dock={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, borderRadius: 26, backgroundColor: 'rgba(30,30,30,0.92)' }}>
      <TypingInput value={text} onChangeText={setText} placeholder="Type a message..." placeholderTextColor="rgba(255,255,255,0.6)" accessibilityLabel="Reply" style={{ flex: 1, minHeight: 46, paddingHorizontal: 12, fontFamily: font.body, fontSize: 15, color: '#fff' }} />
      <SmallButton label="Send" icon="send" tone="orange" onPress={send} disabled={!t || !text.trim()} /></View>}>
      <BigTop title={cur?.name ?? 'Escalations'} sub={t ? `${humanize(t.channel)} · ${t.customer?.name || 'Customer'}` : 'Business account'} backTo="/care" />
      <Page>
        <LoadNote loads={[tk]} reload={tk.reload} />
        {!t && tk.state === 'ok' ? <RowCard icon="check" title={cur ? 'No escalations' : 'Choose a business'} sub={cur ? 'Conversations handed to a person appear here.' : 'Escalations belong to a customer-care workspace.'} onPress={cur ? undefined : go('/care')} /> : null}
        {(t?.messages ?? []).map((m) => (
          m.sender === 'system' || m.sender === 'note' ? (
            <View key={m.id} style={{ alignSelf: 'center', paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.9)', marginTop: 10 }}><Text style={type.rowSub}>{m.body}</Text></View>
          ) : (
            <View key={m.id} style={{ alignSelf: mine(m.sender) ? 'flex-start' : 'flex-end', maxWidth: '82%', marginTop: 10, padding: 12, borderRadius: 18, backgroundColor: mine(m.sender) ? 'rgba(40,40,40,0.92)' : 'rgba(255,255,255,0.94)' }}>
              <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 21, color: mine(m.sender) ? '#fff' : C.ink }}>{m.body}</Text>
              <Text style={{ fontFamily: font.body, fontSize: 11, color: mine(m.sender) ? 'rgba(255,255,255,0.6)' : C.ink3, alignSelf: 'flex-end', marginTop: 4 }}>{m.created_at ? new Date(m.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''}</Text>
            </View>)))}
        {t ? <View style={{ marginTop: 12 }}><GoButton label="Open STEER ticket" onPress={go(`/care/ticket/${t.id}?ws=${cur?.id ?? ''}`)} /></View> : null}
        <TipTarget tip={{ key: 'S61:reply', title: 'You see every word first', text: 'Replies to customers only send after you confirm the exact message.' }}><View /></TipTarget>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}
