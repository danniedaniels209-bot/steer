/* S51 Conversation: frosted header (back, contact, Direct · connected, call, video), day pill, light incoming and
   dark outgoing bubbles (files, edited, read ticks), tap a message for Ask STEER, and the attach / message / send
   bar. Real messages only; anything that reaches the other person is confirmed with the exact content first. */
import * as DocumentPicker from 'expo-document-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { peopleApi, type PeopleMessage, type PeopleRoom } from '@/api/people';
import {
  GoButton, Glass, Icon, LoadNote, Page, Screen, TipTarget, TypingInput, call, color as C, dataOf, font, knobGradient, useEngine, useOverlay, type IconName,
} from '@/ui';

type Doc = { id: string; filename?: string; extension?: string; size_bytes?: number };
const clock = (iso: string) => new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const dayOf = (iso: string) => {
  const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`), d = new Date(); d.setHours(0, 0, 0, 0);
  if (t >= d) return 'Today';
  if (t.getTime() >= d.getTime() - 864e5) return 'Yesterday';
  return t.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};
const size = (b?: number) => (b == null ? '—' : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

function titleFor(room: PeopleRoom | undefined, me: string) {
  if (!room) return 'Conversation';
  return room.kind === 'group' ? room.title || 'Group' : room.members.find((m) => m.user_id !== me)?.display_name || room.title || 'Conversation';
}

/* 44px round frosted button used in the header bar. */
function Round({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.93 : 1 }] })}>
      <Icon name={icon} size={21} />
    </Pressable>
  );
}

/* The dark surface with the one orange light flow in its corner (outgoing bubbles, Ask STEER). */
function DarkGlow({ children, style }: { children: ReactNode; style?: object }) {
  return (
    <View style={[{ backgroundColor: '#141210', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }, style]}>
      <LinearGradient pointerEvents="none" colors={['rgba(255,91,18,0)', 'rgba(255,91,18,0)', 'rgba(255,91,18,0.55)']} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0.9 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

export default function ConversationScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const o = useOverlay();
  const room = useEngine((api) => peopleApi.conversation(api, id), [id]);
  const page = useEngine((api) => peopleApi.messages(api, id), [id]);
  const me = useEngine((api) => Promise.resolve(api.currentSession?.user.id ?? ''), []);
  const r = dataOf(room), uid = dataOf(me) ?? '';
  const messages = dataOf(page)?.messages ?? [];
  const attachIds = [...new Set(messages.flatMap((m) => m.attachments))];
  const docs = useEngine(async (api) => {
    const got = await Promise.allSettled(attachIds.map((d) => api.request<Doc>(`/v1/documents/${encodeURIComponent(d)}`)));
    return Object.fromEntries(got.flatMap((g, i) => (g.status === 'fulfilled' ? [[attachIds[i]!, g.value]] : []))) as Record<string, Doc>;
  }, [attachIds.join(',')]);
  const [text, setText] = useState('');
  const [sel, setSel] = useState('');
  const title = titleFor(r, uid);
  const others = (r?.members ?? []).filter((m) => m.user_id !== uid);
  /* tell the engine this chat has been read, so unread counts and "Seen" stay true */
  useEffect(() => {
    if (!r || r.state !== 'active' || r.last_seq <= (r.read_seq ?? 0)) return;
    void call((api) => api.request(`/v1/people/conversations/${encodeURIComponent(id)}/receipts`, { method: 'POST', body: { read_seq: r.last_seq } })).catch(() => {});
  }, [id, r?.state, r?.last_seq, r?.read_seq]);  // eslint-disable-line react-hooks/exhaustive-deps -- r itself changes identity on every reload
  const cannotWrite = r?.state === 'left' || r?.role === 'viewer';
  const status = !r ? '—' : r.kind === 'group' ? `Group · ${r.members.length} member${r.members.length === 1 ? '' : 's'}` : r.state === 'requested' ? 'Direct · message request' : 'Direct · connected';

  const send = () => {
    const clean = text.trim();
    if (!clean || !r) return;
    o.confirm({ title: 'Send this message?', note: 'Check the exact text before it leaves STEER.', lines: [['To', title], ['Message', clean]], confirm: 'Send message',
      onConfirm: async () => { await call((api) => peopleApi.sendMessage(api, id, clean)); setText(''); page.reload(); return 'Message sent'; } });
  };
  const attach = async () => {
    if (!r) return;
    const pick = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    const a = pick.canceled ? null : pick.assets[0];
    if (!a) return;
    const clean = text.trim();
    o.confirm({ title: 'Send this file?', note: 'The file is shared with everyone in this conversation.', lines: [['To', title], ['File', `${a.name} · ${size(a.size ?? undefined)}`], ['Message', clean || '—']], confirm: 'Send file',
      onConfirm: async () => {
        const form = new FormData();
        form.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } as unknown as Blob);
        const doc = await call((api) => api.request<Doc>('/v1/documents/upload', { method: 'POST', body: form }));
        await call((api) => api.request(`/v1/people/conversations/${encodeURIComponent(id)}/messages`, { method: 'POST', body: { text: clean, attachments: [doc.id] } }));
        setText(''); page.reload(); return 'File sent';
      } });
  };
  const startCall = (media: 'audio' | 'video') => {
    if (!r || !others.length) return;
    o.confirm({ title: media === 'video' ? 'Start a video call?' : 'Start a call?', note: 'Their phone rings over the internet.', lines: [['To', title], ['Type', media === 'video' ? 'Video call' : 'Voice call']], confirm: 'Call',
      onConfirm: async () => { const c = await call((api) => api.startPeopleCall(id, media, others.slice(0, 7).map((m) => m.user_id))); router.push(`/calls/${encodeURIComponent(c.id)}` as never); return 'Calling'; } });
  };
  const askSteer = (m: PeopleMessage) => o.confirm({ title: 'Ask STEER about this message?', note: 'STEER reads this message and answers in this conversation, where everyone in it can see the reply.', lines: [['Conversation', title], ['Message', m.text || 'A shared file']], confirm: 'Ask STEER',
    onConfirm: async () => { await call((api) => api.request(`/v1/people/messages/${encodeURIComponent(m.id)}/ask-steer`, { method: 'POST' })); setSel(''); return 'STEER is looking at it'; } });
  const decide = (action: 'accept' | 'decline') => r && o.confirm({ title: action === 'accept' ? 'Accept this message request?' : 'Decline this message request?', note: action === 'accept' ? 'This conversation moves into your Chats list.' : 'You will not continue this conversation.',
    lines: [['Conversation', title], ['Action', action === 'accept' ? 'Accept future messages' : 'Decline and close the request']], confirm: action === 'accept' ? 'Accept request' : 'Decline request',
    onConfirm: async () => { await call((api) => peopleApi.decideRequest(api, id, action)); room.reload(); if (action === 'decline') router.replace('/(tabs)/chat' as never); return action === 'accept' ? 'Request accepted' : 'Request declined'; } });

  const dock = cannotWrite ? (
    <Glass strong radius={22} style={{ padding: 16 }}>
      <Text style={{ fontFamily: font.body, fontSize: 15, color: C.ink, textAlign: 'center' }}>
        {r?.state === 'left' ? 'You left this conversation. You can still read it.' : 'You can read this conversation but not send messages.'}
      </Text>
    </Glass>
  ) : r?.state === 'requested' ? (
    <Glass strong radius={26} style={{ padding: 14, gap: 8 }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>Message request</Text>
      <GoButton label="Accept request" onPress={() => decide('accept')} />
      <Pressable onPress={() => decide('decline')} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: font.bodySemi, color: C.ink, textDecorationLine: 'underline' }}>Decline request</Text>
      </Pressable>
    </Glass>
  ) : (
    <TipTarget tip={{ key: 'conversation-message', title: 'Review before sending', text: 'STEER shows the recipient and exact message before sending it.' }}>
      <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 7 }}>
        <Round icon="clip" label="Attach a file" onPress={() => void attach().catch((e: Error) => o.toast(e.message))} disabled={!r} />
        <View style={{ width: 1, height: 30, backgroundColor: 'rgba(0,0,0,0.12)' }} />
        <TypingInput value={text} onChangeText={setText} multiline maxLength={10000} placeholder="Message" placeholderTextColor={C.ink3} accessibilityLabel="Write a message"
          style={{ flex: 1, minHeight: 48, maxHeight: 110, paddingHorizontal: 16, paddingVertical: 13, textAlignVertical: 'center', borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.6)', color: C.ink, fontFamily: font.body, fontSize: 16 }} />
        <Pressable onPress={send} disabled={!text.trim() || !r} accessibilityRole="button" accessibilityLabel="Review and send message" accessibilityState={{ disabled: !text.trim() || !r }}
          style={({ pressed }) => ({ opacity: !text.trim() || !r ? 0.5 : pressed ? 0.75 : 1 })}>
          <LinearGradient colors={knobGradient} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }} style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="arrow" color="#fff" size={22} />
          </LinearGradient>
        </Pressable>
      </Glass>
    </TipTarget>
  );

  return (
    <Screen bg="messages" mistTop nav={false} dock={dock} scroll={false}>
      <View style={{ paddingHorizontal: 12, paddingTop: 16 }}>
        <Glass strong radius={30} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 10 }}>
          <Round icon="back" label="Back to chats" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/chat' as never))} />
          <Round icon="user" label="Conversation details" onPress={() => router.push(`/chat/${encodeURIComponent(id)}/info` as never)} />
          <View style={{ width: 1, height: 36, backgroundColor: 'rgba(0,0,0,0.12)', marginHorizontal: 2 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: font.headBold, fontSize: 20, letterSpacing: -0.3, color: C.ink }}>{title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r ? C.orange : '#9A9A9A' }} />
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.body, fontSize: 13, color: C.ink3 }}>{status}</Text>
            </View>
          </View>
          <Round icon="phone" label="Voice call" onPress={() => startCall('audio')} disabled={!r || !others.length || r.state !== 'active'} />
          <Round icon="camera" label="Video call" onPress={() => startCall('video')} disabled={!r || !others.length || r.state !== 'active'} />
        </Glass>
      </View>
      <Page>
        <LoadNote loads={[room, page]} reload={() => { room.reload(); page.reload(); }} />
        <FlatList
          inverted
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingTop: 4, paddingBottom: 16, flexGrow: 1 }}
          data={[...messages].reverse()}
          keyExtractor={(m) => m.id}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={page.state === 'loading' && messages.length > 0}
            onRefresh={() => { room.reload(); page.reload(); }} colors={[C.orange]} tintColor={C.orange} />}
          ListEmptyComponent={page.state !== 'loading' ? <DayPill label="No messages yet" /> : undefined}
          renderItem={({ item: m, index: i }) => {
            const originalIndex = messages.length - 1 - i;
            const day = dayOf(m.created_at);
            const showDay = originalIndex === 0 || day !== dayOf(messages[originalIndex - 1]!.created_at);
            const own = m.user_id === uid;
            const read = m.read_by.some((u) => u !== uid);
            return (
              <View style={{ marginBottom: 12 }}>
                {showDay ? <DayPill label={day} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: own ? 'flex-end' : 'flex-start', gap: 0 }}>
                  <Bubble message={m} own={own} read={read} docs={dataOf(docs) ?? {}} selected={sel === m.id} sender={r?.kind === 'group' && !own ? r.members.find((x) => x.user_id === m.user_id)?.display_name : undefined}
                    onPress={() => setSel(sel === m.id ? '' : m.id)} narrow={sel === m.id && !m.deleted_at} />
                  {sel === m.id && !m.deleted_at ? <>
                    <View style={{ width: 12, height: 2, backgroundColor: C.orange }} />
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.orange, marginLeft: -2, marginRight: 4 }} />
                    <Pressable onPress={() => askSteer(m)} accessibilityRole="button" accessibilityLabel="Ask STEER about this message">
                      <DarkGlow style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 16, borderRadius: 999 }}>
                        <Icon name="spark" color="#fff" size={20} /><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: '#fff' }}>Ask STEER</Text>
                      </DarkGlow>
                    </Pressable>
                  </> : null}
                </View>
              </View>
            );
          }}
        />
      </Page>
    </Screen>
  );
}

function DayPill({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, marginBottom: 4 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(0,0,0,0.12)' }} />
      <View style={{ paddingHorizontal: 14, minHeight: 30, justifyContent: 'center', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink2 }}>{label}</Text>
      </View>
      <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(0,0,0,0.12)' }} />
    </View>
  );
}

function Bubble({ message: m, own, read, docs, selected, onPress, narrow, sender }: { message: PeopleMessage; own: boolean; read: boolean; docs: Record<string, Doc>; selected: boolean; onPress: () => void; narrow: boolean; sender?: string }) {
  const ink = own ? '#fff' : C.ink, sub = own ? 'rgba(255,255,255,0.66)' : C.ink3;
  const meta = `${clock(m.created_at)}${m.edited_at ? ' (edited)' : ''}`;
  const body = (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
      {sender ? <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: C.ink3 }}>{sender}</Text> : null}
      {m.deleted_at ? <Text style={{ fontFamily: font.body, fontStyle: 'italic', fontSize: 15.5, color: sub }}>Message deleted</Text>
        : m.text ? <Text style={{ fontFamily: font.bodyMedium, fontSize: 16.5, lineHeight: 23, color: ink }}>{m.text}</Text> : null}
      {m.deleted_at ? null : m.attachments.map((d) => {
        const doc = docs[d];
        return (
          <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: own ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)' }}><Icon name="doc" color={ink} size={24} /></View>
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: own ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.1)' }} />
            <View style={{ flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: font.bodySemi, fontSize: 16, color: ink }}>{doc?.filename ?? 'Shared file'}</Text>
              <Text style={{ fontFamily: font.body, fontSize: 13, color: sub }}>{doc ? `${size(doc.size_bytes)} · ${(doc.extension ?? '').replace('.', '').toUpperCase() || 'FILE'}` : '—'}</Text>
            </View>
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: own ? 'flex-end' : 'flex-start', gap: 4 }}>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: sub }}>{meta}</Text>
        {own ? <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={read ? 'Read' : 'Sent'}>
          <Icon name="check" size={14} color={sub} strokeWidth={2} />{read ? <View style={{ marginLeft: -8 }}><Icon name="check" size={14} color={sub} strokeWidth={2} /></View> : null}
        </View> : null}
      </View>
    </View>
  );
  const shape = { maxWidth: narrow ? '60%' : '84%', borderRadius: 22, borderBottomRightRadius: own ? 6 : 22, borderBottomLeftRadius: own ? 22 : 6 } as const;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${own ? 'You' : sender || 'Them'}: ${m.deleted_at ? 'Message deleted' : m.text || 'File'}. ${meta}`} accessibilityHint="Shows Ask STEER" style={{ maxWidth: shape.maxWidth, flexShrink: 1 }}>
      {own ? <DarkGlow style={{ ...shape, maxWidth: undefined, borderColor: selected ? C.orange : 'rgba(255,255,255,0.12)', borderWidth: selected ? 1.5 : 1 }}>{body}</DarkGlow>
        : <View style={{ ...shape, maxWidth: undefined, backgroundColor: 'rgba(255,255,255,0.72)', borderWidth: selected ? 1.5 : 1, borderColor: selected ? C.orange : 'rgba(255,255,255,0.95)', shadowColor: C.orange, shadowOpacity: selected ? 0.5 : 0, shadowRadius: 10, elevation: selected ? 4 : 0 }}>{body}</View>}
    </Pressable>
  );
}
