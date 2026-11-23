/* People screens, rebuilt to match screens-final: S50 Chat and requests (tab), S46 Contacts, S49 Connections,
   N23 Spaces, N22 Conversation info, N24 Space members, S53 Calls (outgoing / incoming / connected), S97 Nearby
   pairing, S98 Share nearby. Layout stays whatever the data state; real values only; every action that reaches
   another person goes through a confirm that shows exactly what happens. */
import { Rings } from '@/ui/Animations';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Platform, Pressable, RefreshControl, Share, Switch, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { peopleApi, type PeopleConnection, type PeopleRoom, type PublicPerson } from '@/api/people';
import { spacesApi, type Space } from '@/api/spaces';
import type { PeopleCall } from '@/api/types';
import { CallVideo, callVideoReady } from '@/calls/native';
import { useInternetCall } from '@/calls/useInternetCall';
import type { Identity } from '@/nearby/crypto';
import { getNearby, pairedPeers, stopNearby, type Nearby } from '@/nearby/session';
import {
  BackTitle, BigTop, Card, Field, LocalField, Glass, GoButton, Headline, Icon, LoadNote, OverdueChip, Page, Pill, Row, RowCard, Screen, SectionLabel,
  Segmented, SmallButton, StTop, TipTarget, ago, call, color as C, dash, dataOf, font, humanize, type, useEngine, useOverlay, type IconName,
} from '@/ui';

type J = Record<string, unknown>;
const go = (p: string) => () => router.push(p as never);
const initials = (s?: string) => (s || '?').replace(/^@/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
const Avatar = ({ text, size = 46 }: { text: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' }}>
    <Text style={{ fontFamily: font.bodyBold, fontSize: size * 0.33, color: C.ink }}>{text}</Text>
  </View>);
const tile = (icon: IconName, label: string, onPress: () => void) => (
  <Pressable key={label} onPress={onPress} accessibilityRole="button" style={{ flex: 1 }}>
    <Glass strong radius={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12 }}>
      <Icon name={icon} size={19} /><Text style={{ fontFamily: font.bodySemi, fontSize: 14.5, color: C.ink }}>{label}</Text>
    </Glass>
  </Pressable>);

/* Open (or create) the direct conversation with someone you're connected to. */
async function openDirect(handle: string) {
  const room = await call((api) => peopleApi.createDirect(api, handle));
  router.push(`/chat/${encodeURIComponent(room.id)}` as never);
}
/* Start an internet call with one person (after a confirm). */
async function startCall(handle: string, userId: string) {
  const room = await call((api) => peopleApi.createDirect(api, handle));
  const c = await call((api) => api.startPeopleCall(room.id, 'audio', [userId]));
  router.push(`/calls/${encodeURIComponent(c.id)}` as never);
}

/* ---------------- S50 Chat and requests ---------------- */
export function ChatHome() {
  const o = useOverlay();
  const [tab, setTab] = useState<'chats' | 'requests'>('chats');
  const chats = useEngine((api) => peopleApi.conversations(api, false), []);
  const reqs = useEngine((api) => peopleApi.conversations(api, true), []);
  const cons = useEngine((api) => peopleApi.connections(api, 'accepted'), []);
  const rooms = dataOf(chats) ?? [], requests = dataOf(reqs) ?? [];
  const label = (r: PeopleRoom) => r.title || r.members.map((m) => m.display_name || `@${m.handle}`).join(', ') || 'Conversation';
  const unread = (r: PeopleRoom) => Math.max(0, r.last_seq - r.read_seq);
  const newMessage = () => o.sheet('New message', (close) => {
    const list = dataOf(cons) ?? [];
    return list.length ? <Card>{list.map((p, i) => <Row key={p.id} first={i === 0} icon="user" title={p.display_name || `@${p.handle}`} sub={`@${p.handle}`} onPress={() => { close(); void openDirect(p.handle).catch((e: Error) => o.toast(e.message)); }} />)}</Card>
      : <View style={{ gap: 12 }}><Text style={type.body}>Connect with someone first. Find people by their STEER ID.</Text><GoButton label="Find a STEER ID" onPress={() => { close(); router.push('/connections' as never); }} /></View>;
  });
  const newGroup = () => { let title = ''; o.sheet('New group', (close) => (
    <View style={{ gap: 12 }}><LocalField onText={(x) => { title = x; }} placeholder="Group name" auto="words" />
      <GoButton label="Create group" onPress={() => { close(); if (!title.trim()) return; o.confirm({ title: 'Create this group?', lines: [['Name', title.trim()], ['Members', 'Just you for now']], confirm: 'Create',
        onConfirm: async () => { const g = await call((api) => peopleApi.createGroup(api, title.trim())); router.push(`/chat/${encodeURIComponent(g.id)}` as never); return 'Group created'; } }); }} /></View>)); };
  return (
    <Screen bg="messages" dock={<GoButton label="New message" onPress={newMessage} />}>
      <StTop />
      <Page>
        <Headline lines={[['Chat', 'k'], ['and requests.', 'g']]} />
        <Segmented options={[['chats', 'Chats'], ['requests', `Requests${requests.length ? ` (${requests.length})` : ''}`]]} value={tab} onChange={setTab} />
        <TipTarget tip={{ key: 'S50:people', title: 'People and groups', text: 'Connections, shared spaces, nearby pairing and group chats start here.' }}>
          <View style={{ gap: 8, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>{tile('share', 'Connections', go('/connections'))}{tile('grid', 'Spaces', go('/spaces'))}</View>
            <View style={{ flexDirection: 'row', gap: 8 }}>{tile('wave', 'Nearby', go('/nearby'))}{tile('user', 'New group', newGroup)}</View>
          </View>
        </TipTarget>
        <LoadNote loads={[chats, reqs]} reload={() => { chats.reload(); reqs.reload(); }} />
        {tab === 'chats' ? (
          <Card title="Chats">
            {rooms.length === 0 ? <Row first icon="chat" title="No chats yet" sub={chats.state === 'ok' ? "Start your first conversation, like 'Check with your supplier about tomorrow's delivery'." : 'Last activity — · 0 unread'} right={<SmallButton label="New message" tone="dark" onPress={newMessage} />} onPress={newMessage} />
              : rooms.map((r, i) => <Row key={r.id} first={i === 0} icon={r.kind === 'group' ? 'user' : 'chat'} title={label(r)} sub={`${r.kind === 'group' ? `${r.members.length} members` : 'Direct'} · ${unread(r)} unread${r.muted ? ' · Muted' : ''}`} onPress={go(`/chat/${encodeURIComponent(r.id)}`)} />)}
          </Card>) : null}
        <Card title="Requests">
          {requests.length === 0 ? <Row first icon="mail" title="No requests" sub="Incoming message requests appear here." />
            : requests.map((r, i) => <Row key={r.id} first={i === 0} icon="mail" title={label(r)} sub="Wants to message you · Review" onPress={go(`/chat/${encodeURIComponent(r.id)}`)} />)}
        </Card>
        <View style={{ flexDirection: 'row', marginTop: 12 }}><SmallButton label="Open STEER chat" icon="wheel" onPress={go('/steer/chat')} /></View>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S46 Contacts ---------------- */
/* The engine returns a contact's details as primary_email / primary_phone; older rows may use email / phone. */
const emailOf = (c: { primary_email?: string | null; email?: string | null }) => c.primary_email ?? c.email ?? null;
const phoneOf = (c: { primary_phone?: string | null; phone?: string | null }) => c.primary_phone ?? c.phone ?? null;

type Contact = { id: string; name: string; roles?: string[]; channels?: string[]; email?: string | null; phone?: string | null; primary_email?: string | null; primary_phone?: string | null; last_contact_at?: string | null; notes?: string | null };
export function ContactsScreen() {
  const o = useOverlay();
  /* opening the phone or mail app leaves STEER, so show exactly where first */
  const leaveTo = (action: 'Email' | 'Call', name: string, to: string, url: string) => o.confirm({
    title: action === 'Call' ? `Call ${name}?` : `Email ${name}?`, note: 'This opens another app on your phone.',
    lines: [[action === 'Call' ? 'Number' : 'Email', to]], confirm: action === 'Call' ? 'Call' : 'Open email',
    onConfirm: async () => { await Linking.openURL(url).catch(() => { throw new Error(`Could not open the ${action === 'Call' ? 'phone' : 'email'} app`); }); },
  });
  const [q, setQ] = useState(''), [stale, setStale] = useState(false);
  const all = useEngine((api) => api.request<{ contacts: Contact[] }>('/v1/contacts').then((r) => r.contacts), []);
  const st = useEngine((api) => api.request<{ stale: (Contact & { contact?: Contact })[] }>('/v1/contacts/stale').then((r) => r.stale.map((x) => x.contact?.id ?? x.id)), []);
  const staleIds = new Set(dataOf(st) ?? []);
  const list = (dataOf(all) ?? []).filter((c) => (!stale || staleIds.has(c.id)) && (!q.trim() || `${c.name} ${(c.roles ?? []).join(' ')} ${emailOf(c) ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())));
  const add = () => { const f = { name: '', email: '', phone: '', role: '' }; o.sheet('Add contact', (close) => (
    <View style={{ gap: 4 }}>
      <LocalField onText={(x) => { f.name = x; }} placeholder="Name" auto="words" />
      <LocalField onText={(x) => { f.role = x; }} placeholder="Role, for example Supplier" auto="words" />
      <LocalField onText={(x) => { f.email = x; }} placeholder="Email (optional)" keyboard="email-address" />
      <LocalField onText={(x) => { f.phone = x; }} placeholder="Phone (optional)" keyboard="phone-pad" />
      <View style={{ marginTop: 10 }}><GoButton label="Save contact" onPress={() => { close(); if (!f.name.trim()) return; o.confirm({ title: 'Save this contact?', lines: [['Name', f.name.trim()], ['Role', dash(f.role.trim())], ['Email', dash(f.email.trim())], ['Phone', dash(f.phone.trim())]], confirm: 'Save',
        onConfirm: async () => { await call((api) => api.request('/v1/contacts', { method: 'POST', body: { name: f.name.trim(), roles: f.role.trim() ? [f.role.trim()] : [], email: f.email.trim() || null, phone: f.phone.trim() || null } })); all.reload(); return 'Contact saved'; } }); }} /></View>
    </View>)); };
  const importFile = async () => {
    const pick = await DocumentPicker.getDocumentAsync({ type: ['text/vcard', 'text/x-vcard', 'text/csv', 'text/comma-separated-values', '*/*'] });
    const a = pick.canceled ? null : pick.assets[0]; if (!a) return;
    const format = /\.csv$/i.test(a.name) ? 'csv' : 'vcard';
    const content = await (await fetch(a.uri)).text();
    o.confirm({ title: 'Import these contacts?', lines: [['File', a.name], ['Format', format.toUpperCase()]], note: 'Contacts stay on your STEER server. Nobody is messaged.', confirm: 'Import',
      onConfirm: async () => { const r = await call((api) => api.request<J>('/v1/contacts/import', { method: 'POST', body: { format, content } })); all.reload(); return `Imported ${dash(r.imported ?? r.count)}`; } });
  };
  const log = (c?: Contact) => { const f = { who: c?.id ?? '', summary: '' }; o.sheet('Log interaction', (close) => (
    <View style={{ gap: 6 }}>
      {c ? <Text style={type.rowTitle}>{c.name}</Text> : <Card>{(dataOf(all) ?? []).slice(0, 8).map((x, i) => <Row key={x.id} first={i === 0} icon="user" title={x.name} onPress={() => { close(); log(x); }} />)}</Card>}
      {c ? <><LocalField multiline onText={(x) => { f.summary = x; }} placeholder="What happened? For example: called about the delivery" />
        <GoButton label="Save" onPress={() => { close(); if (!f.summary.trim()) return; o.confirm({ title: 'Log this interaction?', lines: [['Contact', c.name], ['Note', f.summary.trim()]], confirm: 'Log',
          onConfirm: async () => { await call((api) => api.request(`/v1/contacts/${c.id}/interactions`, { method: 'POST', body: { channel: 'other', summary: f.summary.trim() } })); all.reload(); st.reload(); return 'Logged'; } }); }} /></> : null}
    </View>)); };
  return (
    <Screen bg="contacts" mistTop nav={false} dock={<GoButton light label="Log interaction" onPress={() => log()} />} scroll={false}>
      <BigTop title="Contacts" backTo="/connections" right={<View style={{ flexDirection: 'row', gap: 6 }}><SmallButton label="Add" name="Add contact" icon="plus" onPress={add} /><SmallButton label="Import" icon="down" tone="dark" onPress={() => void importFile().catch((e: Error) => o.toast(e.message))} /></View>} />
      <Page>
        <Field icon="search" value={q} onChange={setQ} placeholder="Search contacts..." />
        <View style={{ flexDirection: 'row', marginTop: 10 }}><SmallButton label={stale ? `Overdue (${staleIds.size})` : 'All · Overdue'} icon="list" tone={stale ? 'dark' : 'outline'} onPress={() => setStale(!stale)} /></View>
        <LoadNote loads={[all]} reload={all.reload} />
        <FlatList data={list} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}
          keyExtractor={(c) => c.id} initialNumToRender={12} maxToRenderPerBatch={8} windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={all.state === 'loading' && list.length > 0} onRefresh={() => { all.reload(); st.reload(); }} colors={[C.orange]} tintColor={C.orange} />}
          ListEmptyComponent={all.state === 'ok' ? <RowCard icon="user" title={stale ? 'Nobody is overdue' : 'No contacts yet'} sub={stale ? 'Contacts you have not spoken to in a while appear here.' : "Add your first contact, like 'Flour Distributor - 0803 000 0000'."} right={stale ? undefined : <SmallButton label="Add contact" tone="dark" onPress={add} />} onPress={stale ? undefined : add} /> : undefined}
          renderItem={({ item: c }) => {
          const due = staleIds.has(c.id);
          return (
            <Glass strong radius={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginTop: 10, borderWidth: due ? 1.5 : 0, borderColor: 'rgba(255,91,18,0.45)' }}>
              <Avatar text={initials(c.name)} />
              <Pressable style={{ flex: 1 }} onPress={() => log(c)} accessibilityRole="button" accessibilityLabel={`${c.name}${due ? ', Overdue' : ''}, log an interaction`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={type.rowTitle}>{c.name}</Text>
                  {due ? <OverdueChip /> : null}
                </View>
                <Text style={type.rowSub} numberOfLines={1}>{(c.roles ?? []).join(' · ') || '—'}</Text>
                <Text style={[type.rowSub, { fontSize: 12 }]}>{due ? 'Follow-up due · ' : ''}Last interaction {c.last_contact_at ? ago(c.last_contact_at) : '—'}</Text>
              </Pressable>
              {emailOf(c) ? <SmallButton label="Email" name={`Email ${c.name}`} icon="mail" onPress={() => leaveTo('Email', c.name, emailOf(c)!, `mailto:${emailOf(c)}`)} /> : null}
              {phoneOf(c) ? <SmallButton label="Call" name={`Call ${c.name}`} icon="phone" onPress={() => leaveTo('Call', c.name, phoneOf(c)!, `tel:${phoneOf(c)}`)} /> : null}
            </Glass>);
          }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S49 Connections ---------------- */
export function ConnectionsScreen() {
  const o = useOverlay();
  const [tab, setTab] = useState<'connections' | 'incoming' | 'outgoing' | 'blocked'>('connections');
  const [q, setQ] = useState(''), [found, setFound] = useState<PublicPerson[] | null>(null);
  const acc = useEngine((api) => peopleApi.connections(api, 'accepted'), []);
  const pen = useEngine((api) => peopleApi.connections(api, 'pending'), []);
  const blk = useEngine((api) => api.request<{ user_id: string; handle?: string; display_name?: string }[]>('/v1/people/blocks'), []);
  const reload = () => { acc.reload(); pen.reload(); blk.reload(); };
  const pending = dataOf(pen) ?? [];
  const rows: PeopleConnection[] = tab === 'connections' ? dataOf(acc) ?? [] : tab === 'incoming' ? pending.filter((p) => p.direction !== 'outgoing') : tab === 'outgoing' ? pending.filter((p) => p.direction === 'outgoing') : [];
  const visibleRows: ({ kind: 'found'; item: PublicPerson } | { kind: 'blocked'; item: { user_id: string; handle?: string; display_name?: string } } | { kind: 'connection'; item: PeopleConnection })[] =
    found ? found.map((item) => ({ kind: 'found', item }))
      : tab === 'blocked' ? (dataOf(blk) ?? []).map((item) => ({ kind: 'blocked', item }))
      : rows.map((item) => ({ kind: 'connection', item }));
  const search = async () => {
    const h = q.trim().replace(/^@/, ''); if (h.length < 3) return o.toast('Enter at least 3 characters of a STEER ID');
    try { setFound(await call((api) => peopleApi.search(api, h))); } catch (e) { o.toast((e as Error).message); }
  };
  const decide = (p: PeopleConnection, action: 'accept' | 'decline' | 'cancel' | 'remove') => o.confirm({ title: { accept: 'Accept this request?', decline: 'Decline this request?', cancel: 'Cancel your request?', remove: 'Remove this connection?' }[action], lines: [['STEER ID', `@${p.handle}`]], confirm: humanize(action),
    onConfirm: async () => { await call((api) => peopleApi.decideConnection(api, p.id, action)); reload(); return 'Done'; } });
  const more = (p: PeopleConnection) => o.sheet(`@${p.handle}`, (close) => (
    <Card>
      <Row first icon="close" title="Remove connection" onPress={() => { close(); decide(p, 'remove'); }} />
      <Row icon="shield" title="Block" sub="They can't message, call or find you" onPress={() => { close(); o.confirm({ title: `Block @${p.handle}?`, lines: [['STEER ID', `@${p.handle}`]], confirm: 'Block',
        onConfirm: async () => { await call((api) => api.request('/v1/people/blocks', { method: 'POST', body: { user_id: p.user_id } })); reload(); return 'Blocked'; } }); }} />
    </Card>));
  const callP = (p: PeopleConnection) => o.confirm({ title: `Call @${p.handle}?`, note: 'Their phone rings in STEER.', lines: [['To', p.display_name || `@${p.handle}`], ['Type', 'Voice, over the internet']], confirm: 'Call',
    onConfirm: async () => { await startCall(p.handle, p.user_id); return 'Calling'; } });
  return (
    <Screen bg="contacts" mistTop nav={false} scroll={false}>
      <BigTop title="Connections" backTo="/chat" right={<SmallButton label="Contacts" icon="user" onPress={go('/contacts')} />} />
      <Page>
        <Segmented options={[['connections', 'Connections'], ['incoming', 'Incoming'], ['outgoing', 'Outgoing'], ['blocked', 'Blocked']]} value={tab} onChange={setTab} />
        <Field icon="search" value={q} onChange={setQ} placeholder="Find a STEER ID" auto="none" right={<SmallButton label="Find" tone="dark" onPress={() => void search()} />} />
        <LoadNote loads={[acc, pen]} reload={reload} />
        <FlatList data={visibleRows} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}
          keyExtractor={(entry) => entry.kind === 'found' ? `found:${entry.item.handle}` : entry.kind === 'blocked' ? `blocked:${entry.item.user_id}` : entry.item.id}
          initialNumToRender={12} maxToRenderPerBatch={8} windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={(acc.state === 'loading' || pen.state === 'loading') && visibleRows.length > 0}
            onRefresh={reload} colors={[C.orange]} tintColor={C.orange} />}
          ListEmptyComponent={found ? <RowCard icon="search" title="No one found" sub="Check the STEER ID and try again." />
            : tab === 'blocked' ? <RowCard icon="shield" title="Nobody blocked" />
            : <RowCard icon="user" title={tab === 'connections' ? 'No connections yet' : tab === 'incoming' ? 'No incoming requests' : 'No outgoing requests'} sub="Find someone by their STEER ID above, like '@shop_partner'." right={<SmallButton label="My STEER ID" onPress={go('/steer-id')} />} onPress={go('/steer-id')} />}
          renderItem={({ item: entry }) => entry.kind === 'found' ? <RowCard icon="user"
            title={entry.item.display_name || `@${entry.item.handle}`}
            sub={`@${entry.item.handle}${entry.item.bio ? ` · ${entry.item.bio}` : ''}`}
            right={<SmallButton label="Connect" tone="dark" onPress={() => o.confirm({ title: `Send @${entry.item.handle} a connection request?`, note: 'They see your request. No message is sent.', lines: [['STEER ID', `@${entry.item.handle}`]], confirm: 'Send request',
              onConfirm: async () => { await call((api) => peopleApi.requestConnection(api, entry.item.handle, entry.item.connect_token)); setFound(null); reload(); return 'Request sent'; } })} />} />
            : entry.kind === 'blocked' ? <RowCard icon="shield"
            title={entry.item.display_name || (entry.item.handle ? `@${entry.item.handle}` : 'Blocked person')}
            right={<SmallButton label="Unblock" onPress={() => o.confirm({ title: 'Unblock?', lines: [['Person', entry.item.display_name || dash(entry.item.handle)]], confirm: 'Unblock',
              onConfirm: async () => { await call((api) => api.request(`/v1/people/blocks/${entry.item.user_id}`, { method: 'DELETE' })); reload(); return 'Unblocked'; } })} />} /> : (() => {
            const p = entry.item;
            return <Glass strong radius={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginTop: 10, borderWidth: tab === 'incoming' ? 1.5 : 0, borderColor: 'rgba(255,91,18,0.4)' }}>
            <Avatar text={initials(p.display_name || p.handle)} />
            <View style={{ flex: 1 }}><Text style={type.rowTitle} numberOfLines={1}>@{p.handle}</Text><Text style={type.rowSub} numberOfLines={1}>{tab === 'incoming' ? 'Incoming request' : tab === 'outgoing' ? 'Request sent' : p.display_name || 'Connected'}</Text></View>
            {tab === 'connections' ? <><SmallButton label="Chat" name={`Message @${p.handle}`} icon="chat" onPress={() => void openDirect(p.handle).catch((e: Error) => o.toast(e.message))} /><SmallButton label="Call" name={`Call @${p.handle}`} icon="phone" onPress={() => callP(p)} /><SmallButton label="More" name="More options" icon="dots" onPress={() => more(p)} /></>
              : tab === 'incoming' ? <><SmallButton label="Review" tone="dark" onPress={() => o.sheet(`@${p.handle}`, (close) => (
                <View style={{ gap: 10 }}><Text style={type.body}>{p.display_name || `@${p.handle}`} wants to connect with you on STEER.</Text>
                  <GoButton label="Accept" onPress={() => { close(); decide(p, 'accept'); }} /><GoButton light label="Decline" onPress={() => { close(); decide(p, 'decline'); }} /></View>))} /></>
              : <SmallButton label="Cancel" onPress={() => decide(p, 'cancel')} />}
          </Glass>;
          })()} />
      </Page>
    </Screen>
  );
}

/* ---------------- N23 Spaces ---------------- */
type Invite = { id: string; kind?: string; space_id?: string | null; space_name?: string | null; conversation_title?: string | null; title?: string | null; role?: string; expires_at?: string | null };
export function SpacesScreen() {
  const o = useOverlay();
  const sp = useEngine((api) => spacesApi.list(api), []);
  const inv = useEngine((api) => api.request<Invite[] | { invites: Invite[] }>('/v1/people/invites').then((r) => (Array.isArray(r) ? r : r.invites ?? [])), []);
  const me = useEngine((api) => Promise.resolve(api.currentSession?.user.id ?? ''), []);
  const list = dataOf(sp) ?? [], invites = dataOf(inv) ?? [], uid = dataOf(me) ?? '';
  const create = () => { let name = ''; o.sheet('Create a space', (close) => (
    <View style={{ gap: 12 }}><LocalField onText={(x) => { name = x; }} placeholder="Space name, for example Family board" auto="words" />
      <GoButton label="Create space" onPress={() => { close(); if (!name.trim()) return; o.confirm({ title: 'Create this space?', lines: [['Name', name.trim()], ['Members', 'Just you for now']], confirm: 'Create',
        onConfirm: async () => { const s = await call((api) => spacesApi.create(api, name.trim())); router.push(`/spaces/${s.id}` as never); return 'Space created'; } }); }} /></View>)); };
  const myRole = (s: Space) => s.conversation.members.find((m) => m.user_id === uid)?.role;
  const top = invites[0];
  return (
    <Screen bg="spaces" mistTop nav={false}>
      <BigTop title="Spaces" backTo="/chat" right={<SmallButton label="Create space" tone="dark" onPress={create} />} />
      <Page>
        <LoadNote loads={[sp]} reload={sp.reload} />
        {top ? (
          <Glass strong radius={26} style={{ padding: 16, marginTop: 14 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="mail" /><View style={{ flex: 1 }}><Text style={type.rowTitle}>You&apos;re invited to join</Text><Text style={type.rowSub}>A space invitation is waiting for you.</Text></View></View>
            <View style={{ flexDirection: 'row', marginTop: 12 }}>
              {([['Space', top.space_name || top.conversation_title || top.title], ['Role', humanize(top.role)], ['Expires', top.expires_at ? ago(top.expires_at).replace(' ago', '') : '—']] as [string, unknown][]).map(([k, v], i) => (
                <View key={k} style={{ flex: 1, paddingLeft: i ? 10 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.hairline }}><Text style={[type.rowSub, { fontSize: 12 }]}>{k}</Text><Text style={type.rowTitle} numberOfLines={1}>{dash(v)}</Text></View>))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}><SmallButton label="Review" onPress={() => o.confirm({ title: 'Join this space?', lines: [['Space', dash(top.space_name || top.conversation_title || top.title)], ['Role', humanize(top.role) || '—']], confirm: 'Join',
              onConfirm: async () => { await call((api) => api.request(`/v1/people/invites/${top.id}/accept`, { method: 'POST' })); inv.reload(); sp.reload(); return 'Joined'; } })} /></View>
          </Glass>) : null}
        {list.map((s) => <RowCard key={s.id} big icon="grid" title={s.name} sub={`${humanize(myRole(s)) || 'Member'} · ${s.conversation.members.length} member${s.conversation.members.length === 1 ? '' : 's'}`} onPress={go(`/spaces/${s.id}`)} />)}
        <View style={{ alignItems: 'center', marginTop: 26, gap: 6 }}>
          <Icon name="list" color="#fff" />
          <Text style={{ fontFamily: font.headBold, fontSize: 17, color: '#fff', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }}>{list.length ? 'Create collaborative work areas.' : 'No spaces yet. Create collaborative work areas.'}</Text>
          <Text style={{ fontFamily: font.body, fontSize: 13, color: '#fff', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }}>Bring people, plans and resources together in a space.</Text>
        </View>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* Invite sheet shared by conversation info and space members: by STEER ID or as a link. */
function useInvite(kind: 'conversation' | 'space', id: string, roles: string[]) {
  const o = useOverlay();
  return (mode: 'handle' | 'link', role = 'member', days = 7, handle = '') => o.confirm({
    title: mode === 'link' ? 'Create an invite link?' : `Invite @${handle.replace(/^@/, '')}?`,
    lines: [mode === 'link' ? ['Link', 'Anyone with it can join'] : ['STEER ID', `@${handle.replace(/^@/, '')}`], ['Role', humanize(role)], ['Expires', `In ${days} days`]],
    note: roles.includes(role) ? undefined : undefined, confirm: mode === 'link' ? 'Create link' : 'Send invite',
    onConfirm: async () => {
      const body = { role, days, max_uses: mode === 'link' ? 10 : 1, ...(mode === 'handle' ? { handle: handle.replace(/^@/, '') } : {}) };
      const r = await call((api) => api.request<J>(kind === 'space' ? `/v1/spaces/${id}/invites` : `/v1/people/conversations/${id}/invites`, { method: 'POST', body }));
      if (mode === 'link' && r.join_url) await Share.share({ message: String(r.join_url) });
      return mode === 'link' ? 'Link ready' : 'Invite sent';
    } });
}

/* ---------------- N22 Conversation info ---------------- */
export function ConversationInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const o = useOverlay();
  const room = useEngine((api) => peopleApi.conversation(api, id), [id]);
  const me = useEngine((api) => Promise.resolve(api.currentSession?.user.id ?? ''), []);
  const r = dataOf(room), uid = dataOf(me) ?? '';
  const invite = useInvite('conversation', id, ['member', 'admin']);
  const admin = r?.role === 'owner' || r?.role === 'admin';
  /* one-to-one chats have no title and no group actions: show the other person's name instead */
  const peer = r?.members.find((m) => m.user_id !== uid && m.user_id !== 'steer');
  const groupChat = r?.kind === 'group' && !r.managed_by;  // a Space's chat is managed from the Space
  const shownTitle = r?.title || peer?.display_name || (peer ? `@${peer.handle}` : '');
  const ask = (handle = '') => { let h = handle; o.sheet('Invite people', (close) => (
    <View style={{ gap: 12 }}><LocalField onText={(x) => { h = x; }} placeholder="STEER ID, for example @handle" auto="none" />
      <GoButton label="Send invite" onPress={() => { close(); if (h.trim()) invite('handle', 'member', 7, h.trim()); }} /></View>)); };
  return (
    <Screen bg="messages" mistTop nav={false}>
      <BigTop title="Conversation info" backTo={`/chat/${id}`} />
      <Page>
        <LoadNote loads={[room]} reload={room.reload} />
        <Glass strong radius={26} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginTop: 14 }}>
          <Avatar text={initials(shownTitle)} size={60} />
          <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 21, color: C.ink }} numberOfLines={1}>{shownTitle || '—'}</Text><Text style={type.rowSub}>{r ? `${r.members.length} members · You are ${r.role}` : '— members'}</Text></View>
          <SmallButton label="Open chat" icon="chat" tone="dark" onPress={() => router.back()} />
        </Glass>
        <Glass strong radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 16, marginTop: 10 }}>
          <Icon name="bell" /><Text style={[type.rowTitle, { flex: 1 }]}>Mute notifications</Text>
          <Switch value={!!r?.muted} disabled={!r} onValueChange={(x) => void call((api) => api.request(`/v1/people/conversations/${id}/mute`, { method: 'PUT', body: { muted: x } })).then(room.reload).catch((e: Error) => o.toast(e.message))} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" accessibilityLabel="Mute notifications" />
        </Glass>
        <SectionLabel>Members</SectionLabel>
        <Card>{(r?.members ?? []).length === 0 ? <Row first icon="user" title="—" /> : r!.members.map((m, i) => (
          <Row key={m.user_id} first={i === 0} icon="user" title={m.user_id === uid ? `${m.display_name || `@${m.handle}`} (You)` : m.display_name || `@${m.handle}`} sub={humanize(m.role) || 'Member'}
            onPress={admin && m.user_id !== uid ? () => o.sheet(m.display_name || `@${m.handle}`, (close) => (
              <Card>
                <Row first icon="shield" title={m.role === 'admin' ? 'Make member' : 'Make admin'} onPress={() => { close(); o.confirm({ title: 'Change role?', lines: [['Person', `@${m.handle}`], ['New role', m.role === 'admin' ? 'Member' : 'Admin']], confirm: 'Change',
                  onConfirm: async () => { await call((api) => api.request(`/v1/people/conversations/${id}/members/${m.user_id}`, { method: 'PATCH', body: { role: m.role === 'admin' ? 'member' : 'admin' } })); room.reload(); return 'Role changed'; } }); }} />
                <Row icon="close" title="Remove from conversation" onPress={() => { close(); o.confirm({ title: `Remove @${m.handle}?`, lines: [['Person', `@${m.handle}`]], confirm: 'Remove',
                  onConfirm: async () => { await call((api) => api.request(`/v1/people/conversations/${id}/members/${m.user_id}`, { method: 'DELETE' })); room.reload(); return 'Removed'; } }); }} />
              </Card>)) : undefined} />))}
        </Card>
        {groupChat ? <Card>
          <Row first icon="user" title="Invite people" onPress={() => ask()} />
          <Row icon="clip" title="Invite link" onPress={() => invite('link')} />
        </Card> : null}
        <RowCard dark icon="spark" title="Add STEER to this conversation" sub="Get answers, ideas and a plan from STEER right in this conversation." onPress={() => o.confirm({ title: 'Add STEER to this conversation?', note: 'Everyone in the conversation will see STEER join. It only answers when asked.', lines: [['Conversation', dash(r?.title)]], confirm: 'Add STEER',
          onConfirm: async () => { await call((api) => api.request(`/v1/people/conversations/${id}/steer`, { method: 'POST' })); room.reload(); return 'STEER added'; } })} />
        <RowCard icon="doc" title="Shared files" sub="Files sent in this conversation" onPress={() => router.back()} />
        {groupChat ? <><SectionLabel>Ownership</SectionLabel>
        <Card>
          <Row first icon="share" title="Transfer ownership" onPress={() => r?.role !== 'owner' ? o.toast('Only the owner can transfer ownership') : o.sheet('New owner', (close) => (
            <Card>{r.members.filter((m) => m.user_id !== uid && m.user_id !== 'steer').map((m, i) => <Row key={m.user_id} first={i === 0} icon="user" title={m.display_name || `@${m.handle}`} onPress={() => { close(); o.confirm({ title: `Make @${m.handle} the owner?`, lines: [['New owner', `@${m.handle}`], ['You become', 'Admin']], confirm: 'Transfer',
              onConfirm: async () => { await call((api) => api.request(`/v1/people/conversations/${id}/transfer-owner`, { method: 'POST', body: { user_id: m.user_id } })); room.reload(); return 'Ownership transferred'; } }); }} />)}</Card>))} />
          <Row icon="back" title="Leave conversation" onPress={() => o.confirm({ title: 'Leave this conversation?', lines: [['Conversation', dash(r?.title)]], confirm: 'Leave',
            onConfirm: async () => { await call((api) => api.request(`/v1/people/conversations/${id}/leave`, { method: 'POST' })); router.replace('/chat' as never); return 'Left'; } })} />
        </Card></> : null}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- N24 Space members ---------------- */
const ROLE_ICON: Record<string, IconName> = { owner: 'wheel', admin: 'shield', member: 'user', viewer: 'eye' };
const ROLE_TEXT: Record<string, string> = { owner: 'Full control of this space.', admin: 'Manage members, content and settings.', member: 'Access space content and collaborate.', viewer: 'Can view, not change.' };
export function SpaceMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const o = useOverlay();
  const sp = useEngine((api) => spacesApi.detail(api, id), [id]);
  const me = useEngine((api) => Promise.resolve(api.currentSession?.user.id ?? ''), []);
  const s = dataOf(sp), uid = dataOf(me) ?? '';
  const mine = s?.conversation.members.find((m) => m.user_id === uid)?.role;
  const [mode, setMode] = useState<'handle' | 'link'>('handle'), [role, setRole] = useState('member'), [days, setDays] = useState(7), [handle, setHandle] = useState('');
  const invite = useInvite('space', id, ['admin', 'member', 'viewer']);
  const memberMenu = (m: Space['conversation']['members'][number]) => o.sheet(m.display_name || `@${m.handle}`, (close) => (
    <Card>
      {(['admin', 'member', 'viewer'] as const).filter((x) => x !== m.role).map((x, i) => <Row key={x} first={i === 0} icon={ROLE_ICON[x]!} title={`Make ${x}`} onPress={() => { close(); o.confirm({ title: 'Change role?', lines: [['Person', `@${m.handle}`], ['New role', humanize(x)]], confirm: 'Change',
        onConfirm: async () => { await call((api) => api.request(`/v1/spaces/${id}/members/${m.user_id}`, { method: 'PATCH', body: { role: x } })); sp.reload(); return 'Role changed'; } }); }} />)}
      <Row icon="close" title="Remove from space" onPress={() => { close(); o.confirm({ title: `Remove @${m.handle}?`, lines: [['Person', `@${m.handle}`], ['Space', s?.name ?? '—']], confirm: 'Remove',
        onConfirm: async () => { await call((api) => api.request(`/v1/spaces/${id}/members/${m.user_id}`, { method: 'DELETE' })); sp.reload(); return 'Removed'; } }); }} />
    </Card>));
  return (
    <Screen bg="spaces" mistTop nav={false}>
      <BackTitle title="Space members" sub="Manage who can access this space and what they can do." backTo={`/spaces/${id}`} backLabel={s?.name ?? 'Space'} />
      <Page>
        <LoadNote loads={[sp]} reload={sp.reload} />
        <Card>{(s?.conversation.members ?? []).length === 0 ? <Row first icon="user" title="—" /> : s!.conversation.members.map((m, i) => (
          <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.hairline }}>
            <Avatar text={initials(m.display_name || m.handle)} size={44} />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row' }}><Pill label={`${m.user_id === uid ? 'You · ' : ''}${humanize(m.role)}`} tone={m.role === 'owner' ? 'on' : 'off'} /></View>
              <Text style={[type.rowSub, { fontSize: 12 }]}>{m.display_name || `@${m.handle}`} · {ROLE_TEXT[m.role] ?? ''}</Text>
            </View>
            {(mine === 'owner' || mine === 'admin') && m.user_id !== uid && m.role !== 'owner' ? <SmallButton label="More" name={`Options for @${m.handle}`} icon="dots" onPress={() => memberMenu(m)} /> : null}
          </View>))}
        </Card>
        <Glass dark radius={24} style={{ padding: 16, marginTop: 14 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="user" color="#fff" /><View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 19, color: '#fff' }}>Invite people</Text><Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>Add people to this space with a direct invite or a shareable link.</Text></View></View>
          <Segmented options={[['handle', 'Invite'], ['link', 'Link']]} value={mode} onChange={setMode} />
          {mode === 'handle' ? <Field value={handle} onChange={setHandle} placeholder="STEER ID, for example @handle" auto="none" /> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <SmallButton label={`Role: ${humanize(role)}`} icon="user" onPress={() => o.sheet('Role', (close) => <Card>{['admin', 'member', 'viewer'].map((x, i) => <Row key={x} first={i === 0} icon={ROLE_ICON[x]!} title={humanize(x)} sub={ROLE_TEXT[x]} onPress={() => { setRole(x); close(); }} />)}</Card>)} />
            <SmallButton label={`${days} days`} icon="cal" onPress={() => o.sheet('Expires in', (close) => <View style={{ flexDirection: 'row', gap: 8 }}>{[1, 7, 30].map((d) => <SmallButton key={d} label={`${d} day${d === 1 ? '' : 's'}`} tone={d === days ? 'dark' : 'outline'} onPress={() => { setDays(d); close(); }} />)}</View>)} />
          </View>
          <View style={{ marginTop: 12 }}><GoButton label={mode === 'link' ? 'Create link' : 'Send invite'} onPress={() => (mode === 'handle' && !handle.trim() ? o.toast('Enter a STEER ID') : invite(mode, role, days, handle))} /></View>
        </Glass>
        <RowCard icon="chat" title="Open chat" sub="Go to the space chat for this project." onPress={() => s && router.push(`/chat/${encodeURIComponent(s.conversation_id)}` as never)} />
        <RowCard icon="share" title="Transfer ownership" sub="Give full control of this space to another member." onPress={() => mine !== 'owner' ? o.toast('Only the owner can transfer ownership') : o.sheet('New owner', (close) => (
          <Card>{s!.conversation.members.filter((m) => m.user_id !== uid).map((m, i) => <Row key={m.user_id} first={i === 0} icon="user" title={m.display_name || `@${m.handle}`} onPress={() => { close(); o.confirm({ title: `Make @${m.handle} the owner?`, lines: [['New owner', `@${m.handle}`], ['Space', s!.name]], confirm: 'Transfer',
            onConfirm: async () => { await call((api) => api.request(`/v1/spaces/${id}/transfer-owner`, { method: 'POST', body: { user_id: m.user_id } })); sp.reload(); return 'Ownership transferred'; } }); }} />)}</Card>))} />
        <RowCard icon="back" title="Leave space" sub="Remove yourself from this space. You'll lose access." onPress={() => o.confirm({ title: 'Leave this space?', lines: [['Space', s?.name ?? '—']], confirm: 'Leave',
          onConfirm: async () => { await call((api) => api.request(`/v1/spaces/${id}/leave`, { method: 'POST' })); router.replace('/spaces' as never); return 'Left'; } })} />
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S53 Call (outgoing / incoming / connected), internet calls ---------------- */
const roundBtn = (icon: IconName, label: string, onPress?: () => void, on = false) => (
  <View key={label} style={{ alignItems: 'center', gap: 6, opacity: onPress ? 1 : 0.45 }}>
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !onPress, selected: on }} accessibilityHint={onPress ? undefined : 'Available when call audio connects'}
      style={{ width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.orange : 'rgba(255,255,255,0.88)' }}><Icon name={icon} size={24} color={on ? '#fff' : undefined} /></Pressable>
    <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: C.ink }}>{label}</Text>
  </View>);
const streamUrl = (s: unknown) => (s as { toURL?: () => string } | undefined)?.toURL?.();
export function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const o = useOverlay();
  const [c, setC] = useState<PeopleCall | null>(null), [err, setErr] = useState(''), [uid, setUid] = useState(''), [now, setNow] = useState(() => Date.now());
  const [accepting, setAccepting] = useState(false), [acceptErr, setAcceptErr] = useState('');
  const load = useCallback(() => call((api) => { setUid(api.currentSession?.user.id ?? ''); return api.request<PeopleCall>(`/v1/people/calls/${encodeURIComponent(id)}`); }).then(setC).catch((e: Error) => setErr(e.message)), [id]);
  /* keep checking only while the call can still change; a finished call stops polling */
  const finished = !!c && !['ringing', 'active', 'connecting'].includes(String(c.status));
  useEffect(() => { void load(); if (finished) return; const t = setInterval(() => { void load(); setNow(Date.now()); }, 2000); return () => clearInterval(t); }, [load, finished]);
  const [acting, setActing] = useState(false);
  const act = (a: 'accept' | 'decline' | 'cancel' | 'end') => {
    if (acting) return;  // one tap, one request
    setActing(true);
    call((api) => api.request<PeopleCall>(`/v1/people/calls/${encodeURIComponent(id)}/${a}`, { method: 'POST' })).then(setC).catch((e: Error) => o.toast(e.message)).finally(() => setActing(false));
  };
  const media = useInternetCall(c, uid);
  const ms = media.state;
  // The microphone (and camera for video calls) opens only here, after the person taps Accept.
  const accept = () => {
    if (accepting) return; setAccepting(true); setAcceptErr('');
    media.accept().then(setC).catch((e: Error) => { setAcceptErr(e.message); o.toast(e.message); }).finally(() => setAccepting(false));
  };
  const caller = c?.user_id === uid;
  const status = c?.status;
  const secs = c?.started_at ? Math.max(0, Math.floor((now - new Date(c.started_at).getTime()) / 1000)) : 0;
  const clock = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const others = (c?.participants ?? []).filter((p) => p.user_id !== uid);
  const title = others.length > 1 ? `${others.length} people` : 'STEER contact';
  const mediaErr = status === 'ringing' || status === 'active' ? acceptErr || media.error : '';
  const videoReady = callVideoReady();
  const remoteUrl = ms?.video ? streamUrl(ms.remoteStream) : undefined;
  const localUrl = ms?.video && ms.camera ? streamUrl(ms.localStream) : undefined;
  const mediaLabel = c?.media === 'video' ? 'video' : 'audio';
  return (
    <Screen bg="calls" nav={false} scroll={false}>
      <View style={{ paddingHorizontal: 14, paddingTop: 8, minHeight: 60, justifyContent: 'center' }}>
        <SmallButton label={status === 'active' ? 'Back to conversation' : 'Back'} icon="back" onPress={() => (c ? router.replace(`/chat/${encodeURIComponent(c.conversation_id)}` as never) : router.back())} />
      </View>
      <View style={{ flex: 1, alignItems: 'center', paddingTop: 30, paddingHorizontal: 20 }}>
        {videoReady && remoteUrl && status === 'active' ? (
          <View style={{ width: '100%', height: 300, borderRadius: 24, overflow: 'hidden', backgroundColor: C.ink }}>
            <CallVideo streamURL={remoteUrl} objectFit="cover" style={{ flex: 1 }} />
            {localUrl ? <CallVideo streamURL={localUrl} objectFit="cover" mirror zOrder={1} style={{ position: 'absolute', right: 10, bottom: 10, width: 84, height: 112, borderRadius: 12 }} /> : null}
          </View>
        ) : (
          <View style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }}>
            <Rings size={120} active={status === 'ringing'} color="rgba(255,91,18,0.55)" />
            <View style={{ width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.88)' }}><Icon name="me" size={52} /></View>
          </View>
        )}
        {status === 'ringing' && !caller ? <View style={{ marginTop: 16 }}><Pill label="Incoming call" /></View> : null}
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 38, letterSpacing: -1, color: C.ink, marginTop: 14, textAlign: 'center' }}>
          {err && !c ? 'Call' : status === 'ringing' ? (caller ? 'Calling' : title) : status === 'active' ? title : status ? 'Call ended' : '—'}
        </Text>
        <Text style={[type.body, { fontSize: 18, textAlign: 'center' }]} accessibilityLiveRegion="polite">
          {err && !c ? err : status === 'ringing' ? (caller ? `${title} · Ringing…` : `${humanize(c?.media)} call · Internet`) : status === 'active' ? `Connected · Internet · ${clock}` : status ? humanize(c?.end_reason) || humanize(status) : 'Loading…'}
        </Text>
        {mediaErr ? <Text style={[type.rowSub, { textAlign: 'center', marginTop: 10, maxWidth: 300, color: C.orangeInk }]} accessibilityLiveRegion="polite">{mediaErr}</Text>
          : status === 'active' && ms?.status !== 'connected' ? <Text style={[type.rowSub, { textAlign: 'center', marginTop: 10, maxWidth: 300 }]}>Connecting audio…</Text> : null}
        {status === 'active' ? <View style={{ marginTop: 14 }}><Pill label={`${others.filter((p) => p.state === 'accepted').length + 1} active`} /></View> : null}
      </View>
      <View style={{ paddingHorizontal: 20, paddingBottom: 34 }}>
        {status === 'ringing' && !caller ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
              {roundBtn('close', 'Decline', () => void act('decline'))}
              <View style={{ alignItems: 'center', gap: 6, opacity: accepting ? 0.6 : 1 }}><Pressable onPress={accept} disabled={accepting} accessibilityRole="button" accessibilityLabel={`Accept ${mediaLabel}`} style={{ width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', backgroundColor: C.orange }}><Icon name="phone" size={28} color="#fff" /></Pressable><Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: C.ink }}>{accepting ? 'Joining…' : `Accept ${mediaLabel}`}</Text></View>
            </View>
            <View style={{ marginTop: 18 }}><GoButton light label="Message instead" onPress={() => { void act('decline'); if (c) router.replace(`/chat/${encodeURIComponent(c.conversation_id)}` as never); }} /></View>
          </>
        ) : status === 'ringing' || status === 'active' ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 }}>
              {roundBtn('mic', ms?.muted ? 'Unmute' : 'Mute', media.capturing ? media.toggleMute : undefined, !!ms?.muted)}
              {roundBtn('sound', 'Speaker', media.capturing && media.canRoute ? media.toggleSpeaker : undefined, media.speaker)}
              {roundBtn('camera', 'Video', media.capturing && ms?.video ? media.toggleCamera : undefined, !!(ms?.video && ms.camera))}
              {roundBtn('user', 'Add person')}
            </View>
            <GoButton label={status === 'ringing' ? 'Cancel' : 'End call'} onPress={() => void act(status === 'ringing' ? 'cancel' : 'end')} />
          </>
        ) : <GoButton label="Back to conversation" onPress={() => (c ? router.replace(`/chat/${encodeURIComponent(c.conversation_id)}` as never) : router.back())} />}
      </View>
    </Screen>
  );
}

/* /calls with no call open: where calls start. */
export function CallsHome() {
  return (
    <Screen bg="calls" mistTop nav={false}>
      <BigTop title="Calls" backTo="/chat" />
      <Page>
        <RowCard icon="phone" title="Call someone you're connected to" sub="Open Connections and tap Call next to a person." onPress={go('/connections')} />
        <RowCard icon="wave" title="Nearby calls" sub="Pair phones on the same Wi-Fi to call without the internet." onPress={go('/nearby')} />
      </Page>
    </Screen>
  );
}

/* ---------------- S97 Nearby pairing ---------------- */
function Scanner({ onCode }: { onCode: (data: string) => void }) {
  const [perm, ask] = useCameraPermissions();
  const [done, setDone] = useState(false);
  if (!perm) return <Text style={type.body}>Checking camera…</Text>;
  if (!perm.granted) return <View style={{ gap: 12 }}><Text style={type.body}>STEER needs the camera to scan the other phone&apos;s pairing code.</Text><GoButton label="Allow camera" onPress={() => void ask()} /></View>;
  return (
    <View style={{ height: 320, borderRadius: 22, overflow: 'hidden' }}>
      <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={done ? undefined : ({ data }) => { setDone(true); onCode(data); }} />
    </View>);
}
export function NearbyScreen() {
  const o = useOverlay();
  const [nb, setNb] = useState<Nearby | null>(null), [err, setErr] = useState(''), [peers, setPeers] = useState<Identity[]>([]), [disc, setDisc] = useState<string>('off'), [code, setCode] = useState('');
  const refresh = useCallback(() => pairedPeers().then(setPeers).catch(() => {}), []);
  useEffect(() => { getNearby().then((n) => { setNb(n); void refresh(); }).catch((e: Error) => setErr(e.message)); }, [refresh]);
  const startDiscovery = () => nb?.start({ wifi: true, bluetooth: true }).then((r) => { setDisc(r.enabled.length ? 'on' : 'off'); if (r.errors?.length) o.toast(String(r.errors[0])); }).catch((e: Error) => o.toast(e.message));
  const pair = (qr: string) => {
    if (!nb) return;
    try {
      const p = nb.inspectPairing(qr); setCode(p.code);
      o.confirm({ title: `Pair with @${p.identity.handle}?`, note: 'Check that the other phone shows the same comparison code before you pair.', lines: [['STEER ID', `@${p.identity.handle}`], ['Comparison code', p.code]], confirm: 'Codes match, pair',
        onConfirm: async () => { await nb.service.pair(p.certificate, p.code); await refresh(); return 'Paired'; } });
    } catch (e) { o.toast((e as Error).message); }
  };
  const scan = () => o.sheet('Scan peer', (close) => <Scanner onCode={(d) => { close(); pair(d); }} />);
  const enter = () => { let t = ''; o.sheet('Enter code', (close) => (
    <View style={{ gap: 12 }}><Text style={type.body}>Paste the pairing text the other phone shared with Share locally.</Text>
      <LocalField multiline onText={(x) => { t = x; }} placeholder="Pairing text" auto="none" />
      <GoButton label="Check code" onPress={() => { close(); if (t.trim()) pair(t.trim()); }} /></View>)); };
  return (
    <Screen bg="nearby-pairing" mistTop nav={false}>
      <BigTop title="Nearby" backTo="/chat" right={<Pill label={disc === 'on' ? 'Discovery active' : 'Discovery off'} tone={disc === 'on' ? 'on' : 'off'} />} />
      <Page>
        {err ? <RowCard icon="alert" title="Nearby isn't ready" sub={err} onPress={/STEER ID/.test(err) ? go('/steer-id') : undefined} /> : null}
        <Glass strong radius={28} style={{ flexDirection: 'row', gap: 14, padding: 18, marginTop: 14 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.headBold, fontSize: 24, color: C.ink }}>This phone</Text>
            <Text style={type.rowSub}>Let nearby devices find and pair with this phone.</Text>
            <Text style={[type.rowSub, { marginTop: 12 }]}>Comparison code</Text>
            <Text style={{ fontFamily: font.headBold, fontSize: 22, letterSpacing: 4, color: C.ink }}>{code || '••• •••'}</Text>
          </View>
          <View style={{ width: 120, height: 120, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }} accessible accessibilityLabel={nb ? 'Pairing code for this phone' : 'Pairing code not ready'}>
            {nb ? <QRCode value={nb.pairingQr} size={104} /> : <Icon name="scan" size={40} color={C.ink3} />}
          </View>
        </Glass>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <View style={{ flex: 1 }}><SmallButton label="Show code" icon="eye" disabled={!nb} onPress={() => nb && o.sheet('This phone', () => <View style={{ alignItems: 'center', padding: 10, backgroundColor: '#fff', borderRadius: 18 }}><QRCode value={nb.pairingQr} size={260} /></View>)} /></View>
          <View style={{ flex: 1 }}><SmallButton label="Share locally" icon="share" disabled={!nb} onPress={() => nb && void Share.share({ message: nb.pairingQr })} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <View style={{ flex: 1.3 }}><GoButton label="Scan peer" onPress={scan} disabled={!nb} /></View>
          <View style={{ flex: 1, justifyContent: 'center' }}><SmallButton label="Enter code" icon="grid" onPress={enter} disabled={!nb} /></View>
        </View>
        <Text style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink, marginTop: 22 }}>Paired devices</Text>
        {peers.length === 0 ? <RowCard icon="phone" title="No paired phones yet" sub="Scan another phone's code to pair. You both see the same comparison code." /> : peers.map((p) => (
          <Glass key={p.device_id} strong radius={24} style={{ padding: 14, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar text={initials(p.handle)} /><View style={{ flex: 1 }}><Text style={type.rowTitle}>@{p.handle}</Text><Text style={type.rowSub}>Paired phone · until {new Date(p.expires_at * 1000).toLocaleDateString()}</Text></View></View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <SmallButton label="Message" icon="chat" onPress={() => void openDirect(p.handle).catch((e: Error) => o.toast(e.message))} />
              <SmallButton label="Share" icon="share" onPress={() => router.push({ pathname: '/nearby/share', params: { peer: p.device_id } } as never)} />
            </View>
          </Glass>))}
        <RowCard icon="history" title="Sync history" sub="Send nearby messages to your STEER server" onPress={() => nb?.sync().then(() => o.toast('Synced')).catch((e: Error) => o.toast(e.message))} />
        <View style={{ marginTop: 12 }}>
          {disc === 'on' ? <GoButton light label="Stop discovery" onPress={() => void stopNearby().then(() => { setDisc('off'); setNb(null); void getNearby().then(setNb).catch(() => {}); })} />
            : <GoButton light label="Start discovery" onPress={() => void startDiscovery()} disabled={!nb} />}
        </View>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S98 Share nearby ---------------- */
type Picked = { uri: string; name: string; mime: string; size: number };
type Transfer = Awaited<ReturnType<Nearby['shares']['list']>>[number];
export function NearbyShareScreen() {
  const { peer: peerParam } = useLocalSearchParams<{ peer?: string }>();
  const o = useOverlay();
  const [nb, setNb] = useState<Nearby | null>(null), [err, setErr] = useState(''), [peers, setPeers] = useState<Identity[]>([]), [peer, setPeer] = useState<string>(peerParam ?? ''), [files, setFiles] = useState<Picked[]>([]), [recent, setRecent] = useState<Transfer[]>([]);
  const refresh = useCallback((n: Nearby) => { void pairedPeers().then(setPeers).catch(() => {}); void n.shares.list().then(setRecent).catch(() => {}); }, []);
  useEffect(() => { getNearby().then((n) => { setNb(n); refresh(n); }).catch((e: Error) => setErr(e.message)); }, [refresh]);
  const target = peers.find((p) => p.device_id === peer);
  const add = async () => {
    const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (!r.canceled) setFiles([...files, ...r.assets.map((a) => ({ uri: a.uri, name: a.name, mime: a.mimeType ?? 'application/octet-stream', size: a.size ?? 0 }))]);
  };
  const total = files.reduce((s, f) => s + f.size, 0);
  const send = () => {
    if (!nb || !target || !files.length) return o.toast(!target ? 'Choose a paired phone first' : 'Add something to send');
    o.confirm({ title: `Send to @${target.handle}?`, note: 'Sent directly to the paired phone, encrypted. Nothing goes through the internet.', lines: [['To', `@${target.handle}`], ['Items', files.map((f) => f.name).join(', ')], ['Size', `${(total / 1e6).toFixed(1)} MB`]], confirm: 'Send',
      onConfirm: async () => { await nb.shares.send(target.device_id, files.length === 1 ? files[0]!.name : `${files.length} files`, files.map((f, i) => ({ kind: 'file' as const, title: f.name, data: {}, fileIndexes: [i] })), files.map((f) => ({ uri: f.uri, name: f.name, mime: f.mime }))); setFiles([]); refresh(nb); return 'Sending'; } });
  };
  return (
    <Screen bg="nearby-share" mistTop nav={false} dock={<GoButton label="Review and send" onPress={send} disabled={!target || !files.length} />}>
      <BigTop title="Share nearby" backTo="/nearby" />
      <Page>
        {err ? <RowCard icon="alert" title="Nearby isn't ready" sub={err} onPress={/STEER ID/.test(err) ? go('/steer-id') : undefined} /> : null}
        <View style={{ height: 140 }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => o.sheet('Paired device', (close) => peers.length ? <Card>{peers.map((p, i) => <Row key={p.device_id} first={i === 0} icon="phone" title={`@${p.handle}`} onPress={() => { setPeer(p.device_id); close(); }} />)}</Card>
            : <View style={{ gap: 12 }}><Text style={type.body}>Pair a phone first.</Text><GoButton label="Go to Nearby" onPress={() => { close(); router.push('/nearby' as never); }} /></View>)}>
            <Glass strong radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingHorizontal: 12 }}><Icon name="user" /><View style={{ flex: 1 }}><Text style={type.rowTitle} numberOfLines={1}>{target ? `@${target.handle}` : 'Paired device'}</Text><Text style={[type.rowSub, { fontSize: 12 }]}>{target ? 'Paired' : 'Choose'}</Text></View></Glass>
          </Pressable>
          <Glass dark radius={20} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingHorizontal: 12 }}><Icon name="wave" color="#fff" /><View><Text style={[type.rowTitle, { color: '#fff' }]}>Wi-Fi direct</Text><Text style={[type.rowSub, { fontSize: 12, color: 'rgba(255,255,255,0.75)' }]}>Same network</Text></View></Glass>
        </View>
        <Glass strong radius={24} style={{ padding: 14, marginTop: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="file" size={28} />
            <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 18, color: C.ink }}>{files.length ? `${files.length} file${files.length === 1 ? '' : 's'}` : 'Nothing selected'}</Text><Text style={type.rowSub}>{files.length ? `${(total / 1e6).toFixed(1)} MB` : 'Add documents, photos or notes'}</Text></View>
            {files.length ? <SmallButton label="Clear" name="Clear selected files" icon="close" onPress={() => setFiles([])} /> : null}
          </View>
          <View style={{ marginTop: 10 }}><SmallButton label="Add items" icon="plus" onPress={() => void add().catch((e: Error) => o.toast(e.message))} /></View>
        </Glass>
        <RowCard icon={target && files.length ? 'check' : 'ring'} title={target && files.length ? 'Ready to send' : 'Not ready yet'} sub="Encrypted · peer verified when paired" />
        <SectionLabel>Recent transfers</SectionLabel>
        {recent.length === 0 ? <RowCard icon="history" title="No transfers yet" /> : recent.slice(0, 8).map((t) => {
          const awaiting = !t.outgoing && !t.accepted;
          const sizeLabel = `${(t.manifest.files.reduce((s, f) => s + f.size, 0) / 1e6).toFixed(1)} MB`;
          return (
            <RowCard key={t.id} icon="doc" title={t.manifest.title} sub={`${t.manifest.files.length} file${t.manifest.files.length === 1 ? '' : 's'} · ${sizeLabel} · Nearby`}
              onPress={awaiting && nb ? () => o.confirm({ title: `Accept "${t.manifest.title}"?`, note: 'Files only download after you accept.',
                lines: [['Files', String(t.manifest.files.length)], ['Size', sizeLabel]], confirm: 'Accept',
                onConfirm: async () => { await nb.shares.accept(t.id); refresh(nb); return 'Accepted'; } }) : undefined}
              right={awaiting && nb ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <SmallButton label="Accept" onPress={() => void nb.shares.accept(t.id).then(() => refresh(nb)).catch((e: Error) => o.toast(e.message))} />
                  <SmallButton label="Decline" onPress={() => void nb.shares.decline(t.id).then(() => refresh(nb)).catch((e: Error) => o.toast(e.message))} />
                </View>
              ) : <Pill label={!t.complete ? 'In progress' : t.outgoing ? 'Sent' : t.synced ? 'Synced' : 'Received'} tone={t.complete ? 'ok' : 'on'} />} />
          );
        })}
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}
