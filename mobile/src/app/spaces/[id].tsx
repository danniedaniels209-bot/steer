/* Space (S54, redesigned as a hub at the user's request): two-tone name headline, member strip with invite,
   a snapshot of what is open / due soon / done, the latest group message with Open chat, kind filters with counts,
   open and done items with a one-tap complete, and one docked primary action (Add item).
   Real space data only; anything other members will see is confirmed first. */
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { peopleApi } from '@/api/people';
import { spacesApi, type Space, type SpaceItem } from '@/api/spaces';
import {
  Field, Glass, GoButton, Headline, Icon, IconButton, LoadNote, Page, Screen, SectionLabel, Segmented, TipTarget, call, color as C, dataOf, font, humanize, knobGradient, type, useEngine, useOverlay, type IconName,
} from '@/ui';

type Kind = SpaceItem['kind'];
type Item = SpaceItem & { amount?: string | number | null; deleted_at?: string | null };
const KINDS: [Kind, string, IconName][] = [['task', 'Tasks', 'tasks'], ['chore', 'Chores', 'todo'], ['grocery', 'Groceries', 'bag'], ['bill', 'Bills', 'wallet']];
const KIND_ONE: Record<Kind, string> = { task: 'Task', chore: 'Chore', grocery: 'Grocery', bill: 'Bill' };
const KIND_ICON = Object.fromEntries(KINDS.map(([k, , i]) => [k, i])) as Record<Kind, IconName>;
const parse = (iso: string) => new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
const DAY = 864e5;
const when = (iso?: string | null) => {
  if (!iso) return '—';
  const t = parse(iso), d = new Date(); d.setHours(0, 0, 0, 0);
  const n = t.getTime() - d.getTime();
  const day = n >= 0 && n < DAY ? 'Today' : n >= DAY && n < 2 * DAY ? 'Tomorrow' : n < 0 && n >= -DAY ? 'Yesterday' : t.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `${day}, ${t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
const overdue = (x: Item) => x.status === 'open' && !!x.due_at && parse(x.due_at).getTime() < Date.now();
const dueSoon = (x: Item) => x.status === 'open' && !!x.due_at && parse(x.due_at).getTime() < Date.now() + 2 * DAY;
const naira = (v?: string | number | null) => (v == null || v === '' ? null : `₦${Number(v).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`);
const initials = (s?: string) => (s || '?').replace(/^@/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

function Avatar({ text, i, faded }: { text: string; i: number; faded?: boolean }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, marginLeft: i ? -12 : 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 2, borderColor: C.mist, opacity: faded ? 0.5 : 1 }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 13.5, color: C.ink }}>{text}</Text>
    </View>
  );
}

export default function SpaceScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const o = useOverlay();
  const sp = useEngine((api) => spacesApi.detail(api, id), [id]);
  const it = useEngine((api) => spacesApi.items(api, id), [id]);
  const me = useEngine((api) => Promise.resolve(api.currentSession?.user.id ?? ''), []);
  const s: Space | undefined = dataOf(sp);
  const conv = s?.conversation_id ?? '';
  const last = useEngine((api) => (conv ? peopleApi.messages(api, conv).then((p) => p.messages.filter((m) => !m.deleted_at).pop()) : Promise.resolve(undefined)), [conv]);
  const [kind, setKind] = useState<Kind | ''>('');
  const all = ((dataOf(it)?.items ?? []) as Item[]).filter((x) => !x.deleted_at);
  const shown = all.filter((x) => !kind || x.kind === kind);
  const open = shown.filter((x) => x.status === 'open').sort((a, b) => (a.due_at ? parse(a.due_at).getTime() : Infinity) - (b.due_at ? parse(b.due_at).getTime() : Infinity));
  const done = shown.filter((x) => x.status !== 'open');
  const members = s?.conversation.members ?? [];
  const uid = dataOf(me);
  const role = members.find((m) => m.user_id === uid)?.role;
  const nameOf = (u: string | null) => (u === uid ? 'You' : members.find((m) => m.user_id === u)?.display_name) || (u ? 'A member' : 'Nobody');
  const msg = dataOf(last);
  const loaded = it.state === 'ok';
  const count = (f: (x: Item) => boolean) => (loaded ? all.filter(f).length : '—');

  const invite = () => s && o.confirm({ title: 'Create an invite link?', note: 'Anyone with the link can ask to join this space. You choose where to share it next.', lines: [['Space', s.name], ['Joins as', 'Member'], ['Link works for', '7 days, up to 20 people']], confirm: 'Create link',
    onConfirm: async () => { const r = await call((api) => spacesApi.invite(api, s.id)); await Share.share({ message: r.join_url }); return 'Invite link ready'; } });
  const add = () => o.sheet('Add item', (close) => <NewItem spaceId={id} spaceName={s?.name ?? 'This space'} initial={kind || 'task'} close={close} onSaved={it.reload} />);
  const setStatus = (x: Item) => {
    const next = x.status === 'open' ? (x.kind === 'bill' ? 'paid' : 'done') : 'open';
    o.confirm({ title: next === 'open' ? 'Reopen this item?' : `Mark as ${next}?`, note: 'Everyone in the space sees the change.', lines: [['Item', x.title], ['Status', humanize(next)]], confirm: 'Save',
      onConfirm: async () => { await call((api) => api.request(`/v1/spaces/${encodeURIComponent(id)}/items/${encodeURIComponent(x.id)}`, { method: 'PUT', body: { status: next, expected_version: x.version } })); it.reload(); return 'Saved'; } });
  };
  const details = (x: Item) => o.sheet(x.title, (close) => (
    <View style={{ marginTop: 8 }}>
      <Glass strong radius={20} style={{ padding: 14, gap: 8 }}>
        {([['Type', KIND_ONE[x.kind]], ['Status', humanize(x.status)], ['Due', when(x.due_at)], ['Assigned to', nameOf(x.assignee_id)], ...(x.kind === 'bill' ? [['Amount', naira(x.amount) ?? '—']] : []), ...(x.notes ? [['Notes', x.notes]] : [])] as [string, string][]).map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', gap: 10 }}><Text style={[type.rowSub, { width: 96 }]}>{k}</Text><Text style={[type.rowTitle, { flex: 1, fontSize: 15 }]}>{v}</Text></View>))}
      </Glass>
      <View style={{ marginTop: 14 }}><GoButton label={x.status === 'open' ? (x.kind === 'bill' ? 'Mark as paid' : 'Mark as done') : 'Reopen'} onPress={() => { close(); setStatus(x); }} /></View>
    </View>));

  const row = (x: Item) => {
    const isDone = x.status !== 'open';
    const meta = x.kind === 'bill' && naira(x.amount) ? naira(x.amount)! : x.due_at ? when(x.due_at) : '';
    return (
      <Glass key={x.id} strong radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, paddingLeft: 4, paddingRight: 12, minHeight: 66, opacity: isDone ? 0.78 : 1 }}>
        <Pressable onPress={() => setStatus(x)} accessibilityRole="checkbox" accessibilityState={{ checked: isDone }} accessibilityLabel={isDone ? `Reopen ${x.title}` : `Mark ${x.title} as ${x.kind === 'bill' ? 'paid' : 'done'}`}
          style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: isDone ? C.ink : overdue(x) ? C.orange : 'rgba(0,0,0,0.35)', backgroundColor: isDone ? C.ink : 'rgba(255,255,255,0.7)' }}>
            {isDone ? <Icon name="check" size={15} color="#fff" strokeWidth={2.6} /> : null}
          </View>
        </Pressable>
        <Pressable onPress={() => details(x)} accessibilityRole="button" accessibilityLabel={`${x.title}, ${KIND_ONE[x.kind]}${meta ? `, ${meta}` : ''}. Details`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.bodySemi, fontSize: 16.5, color: C.ink, textDecorationLine: isDone ? 'line-through' : 'none' }}>{x.title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Icon name={KIND_ICON[x.kind]} size={14} color={C.ink3} />
              <Text numberOfLines={1} style={[type.rowSub, { flexShrink: 1, fontSize: 13 }]}>{[KIND_ONE[x.kind], x.assignee_id ? nameOf(x.assignee_id) : null].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          {meta ? <Text numberOfLines={1} style={{ maxWidth: 120, fontFamily: font.bodySemi, fontSize: 12.5, color: overdue(x) ? C.orangeInk : C.ink3 }}>{overdue(x) ? `Overdue · ${meta}` : meta}</Text> : null}
          <Icon name="chev" size={18} color={C.ink3} />
        </Pressable>
      </Glass>
    );
  };

  return (
    <Screen bg="spaces" mistTop nav={false} dock={
      <TipTarget tip={{ key: 'space-add', title: 'Shared with the group', text: 'Items you add here are visible to everyone in this space.' }}>
        <GoButton label="Add item" sub={kind ? `New ${KIND_ONE[kind].toLowerCase()}` : 'Task, chore, grocery or bill'} onPress={add} disabled={!s} />
      </TipTarget>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 14, paddingTop: 8 }}>
        <IconButton icon="back" label="Back to spaces" onPress={() => (router.canGoBack() ? router.back() : router.replace('/spaces' as never))} />
        <View style={{ flex: 1 }} />
        <IconButton icon="gear" label="Members and space settings" onPress={() => router.push(`/spaces/${encodeURIComponent(id)}/members` as never)} />
      </View>
      <Page>
        <View style={{ marginTop: 6 }}>
          <Headline key={s?.name ?? 'space'} lines={[[s?.name ?? 'Space', 'k'], ['shared space.', 'g']]} size="l" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <Pressable onPress={() => router.push(`/spaces/${encodeURIComponent(id)}/members` as never)} accessibilityRole="button" accessibilityLabel={`${members.length} members. Manage members`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, flex: 1 }}>
            <View style={{ flexDirection: 'row' }}>
              {members.length ? members.slice(0, 4).map((m, i) => <Avatar key={m.user_id} i={i} text={initials(m.display_name || m.handle)} />) : <Avatar i={0} text="—" faded />}
              {members.length > 4 ? <Avatar i={4} text={`+${members.length - 4}`} /> : null}
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>{s ? `${members.length} member${members.length === 1 ? '' : 's'}` : '— members'}</Text>
              <Text style={[type.rowSub, { fontSize: 12.5 }]}>You are {role ? humanize(role).toLowerCase() : '—'}</Text>
            </View>
          </Pressable>
          <Pressable onPress={invite} disabled={!s} accessibilityRole="button" accessibilityLabel="Invite people to this space" accessibilityState={{ disabled: !s }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', opacity: s ? 1 : 0.45 }}>
            <Icon name="plus" size={17} /><Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>Invite</Text>
          </Pressable>
        </View>
        <LoadNote loads={[sp, it, last]} reload={() => { sp.reload(); it.reload(); last.reload(); }} />

        <Glass strong radius={22} style={{ flexDirection: 'row', marginTop: 14, paddingVertical: 12 }}>
          {([['Open', count((x) => x.status === 'open'), false], ['Due soon', count(dueSoon), true], ['Done', count((x) => x.status !== 'open'), false]] as [string, number | string, boolean][]).map(([l, v, hot], i) => (
            <View key={l} accessible accessibilityLabel={`${l}: ${v}`} style={{ flex: 1, paddingHorizontal: 14, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.hairline }}>
              <Text style={type.rowSub}>{l}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontFamily: font.headBold, fontSize: 28, color: C.ink }}>{v}</Text>
                {hot && typeof v === 'number' && v > 0 ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.orange }} /> : null}
              </View>
            </View>))}
        </Glass>

        <Pressable onPress={() => conv && router.push(`/chat/${encodeURIComponent(conv)}` as never)} disabled={!conv} accessibilityRole="button" accessibilityLabel={`Group chat. ${msg?.text || 'Nothing yet'}. Open chat`}>
          <View style={{ marginTop: 12, borderRadius: 24, overflow: 'hidden', backgroundColor: '#131110', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
            <LinearGradient pointerEvents="none" colors={['rgba(255,91,18,0)', 'rgba(255,91,18,0)', 'rgba(255,91,18,0.6)']} locations={[0, 0.5, 1]} start={{ x: 0.05, y: 0.95 }} end={{ x: 1, y: 0.1 }} style={StyleSheet.absoluteFill} />
            <View style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="chat" color="#fff" size={20} />
                <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 14, letterSpacing: 0.3, color: 'rgba(255,255,255,0.75)' }}>LATEST IN CHAT</Text>
                <Text style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.65)' }}>{msg ? when(msg.created_at) : '—'}</Text>
              </View>
              {msg ? <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: 'rgba(255,255,255,0.75)' }}>{nameOf(msg.user_id)}</Text> : null}
              <Text numberOfLines={2} style={{ fontFamily: font.headBold, fontSize: 19, lineHeight: 25, color: '#fff' }}>{msg?.text || (msg ? 'Shared a file' : 'Nothing yet')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, alignSelf: 'flex-start', minHeight: 48, paddingLeft: 18, paddingRight: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.94)', opacity: conv ? 1 : 0.5 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 15.5, color: C.ink }}>Open chat</Text>
                <LinearGradient colors={knobGradient} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow" color="#fff" size={18} /></LinearGradient>
              </View>
            </View>
          </View>
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20, marginTop: 6 }} contentContainerStyle={{ gap: 8, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' }}>
          {([['', 'All', undefined], ...KINDS] as [Kind | '', string, IconName | undefined][]).map(([k, l, ic]) => {
            const on = kind === k, n = loaded ? all.filter((x) => !k || x.kind === k).length : null;
            return (
              <Pressable key={l} onPress={() => setKind(k)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${l}${n != null ? `, ${n}` : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: on ? C.ink : 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: on ? C.ink : 'rgba(0,0,0,0.07)' }}>
                {ic ? <Icon name={ic} size={17} color={on ? '#fff' : C.ink} /> : null}
                <Text style={{ fontFamily: font.bodySemi, fontSize: 14.5, color: on ? '#fff' : C.ink }}>{l}</Text>
                {n != null ? <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: on ? 'rgba(255,255,255,0.7)' : C.ink3 }}>{n}</Text> : null}
              </Pressable>);
          })}
        </ScrollView>

        <SectionLabel right={loaded ? `${open.length} to do` : undefined}>Open</SectionLabel>
        {it.state !== 'loading' && !open.length ? (
          <Glass strong radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 14 }}>
            <Icon name={kind ? KIND_ICON[kind] : 'tasks'} />
            <View style={{ flex: 1 }}><Text style={type.rowTitle}>Nothing open</Text><Text style={type.rowSub}>{loaded ? `Add a ${kind ? KIND_ONE[kind].toLowerCase() : 'task, chore, grocery or bill'} for the group.` : '—'}</Text></View>
          </Glass>
        ) : null}
        {open.map(row)}
        {done.length ? <><SectionLabel right={`${done.length} finished`}>Done</SectionLabel>{done.slice(0, 20).map(row)}</> : null}
        <View style={{ height: 8 }} />
      </Page>
    </Screen>
  );
}

function NewItem({ spaceId, spaceName, initial, close, onSaved }: { spaceId: string; spaceName: string; initial: Kind; close: () => void; onSaved: () => void }) {
  const o = useOverlay();
  const [kind, setKind] = useState<Kind>(initial);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const review = () => {
    const clean = title.trim();
    if (!clean) { o.toast('Give the item a title first.'); return; }
    // the engine only saves a bill with its amount and currency
    const value = Number(amount.replace(/[,\s₦]/g, ''));
    if (kind === 'bill' && !(value > 0)) { o.toast('Enter how much the bill is.'); return; }
    const money = kind === 'bill' ? { amount: Math.round(value * 100) / 100, currency: 'NGN' } : {};
    close();
    o.confirm({ title: 'Add this to the space?', note: 'Everyone in the space can see and update it.', lines: [['Type', KIND_ONE[kind]], ['Title', clean], ...(kind === 'bill' ? [['Amount', `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`] as [string, string]] : []), ['Space', spaceName]], confirm: 'Add item',
      onConfirm: async () => { await call((api) => api.request(`/v1/spaces/${encodeURIComponent(spaceId)}/items`, { method: 'POST', body: { kind, title: clean, ...money } })); onSaved(); return 'Item added'; } });
  };
  return (
    <View style={{ marginTop: 4 }}>
      <Segmented options={KINDS.map(([k, l]) => [k, l] as [Kind, string])} value={kind} onChange={setKind} />
      <Field value={title} onChange={setTitle} placeholder={kind === 'bill' ? 'For example, Electricity' : kind === 'grocery' ? 'For example, Rice' : 'What needs doing?'} auto="sentences" />
      {kind === 'bill' ? <Field value={amount} onChange={setAmount} placeholder="Amount in Naira, for example 15000" keyboard="decimal-pad" /> : null}
      <View style={{ marginTop: 14 }}><GoButton label="Review item" onPress={review} /></View>
    </View>
  );
}
