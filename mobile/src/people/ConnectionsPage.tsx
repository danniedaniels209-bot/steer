import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { peopleApi, type PeopleConnection, type PublicPerson } from '@/api/people';
import { Card, Chip, Chips, DataView, GoButton, Headline, Icon, Page, Row, Screen, StTop, Sub, TipTarget, call, color, font, type, useEngine, useOverlay, TypingInput } from '@/ui';

export default function ConnectionsPage({ mode = 'contacts' }: { mode?: 'contacts' | 'connections' }) {
  const [status, setStatus] = useState<'accepted' | 'pending'>('accepted');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicPerson[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const connections = useEngine((api) => peopleApi.connections(api, mode === 'contacts' ? 'accepted' : status), [mode, status]);
  const overlay = useOverlay();
  const search = async () => {
    const q = query.trim().replace(/^@/, '');
    if (q.length < 3) { setSearchError('Enter at least 3 characters from a STEER ID.'); return; }
    setSearching(true); setSearchError('');
    try { setResults(await call((api) => peopleApi.search(api, q))); }
    catch (cause) { setSearchError(cause instanceof Error ? cause.message : 'Could not search STEER IDs.'); }
    finally { setSearching(false); }
  };

  const connect = (person: PublicPerson) => overlay.confirm({ title: 'Send a connection request?', note: 'The person will see your request in STEER. This does not send a chat message.', lines: [['STEER ID', `@${person.handle}`], ['Effect', 'Send a connection request']], confirm: 'Send request', onConfirm: async () => {
    const result = await call((api) => peopleApi.requestConnection(api, person.handle, person.connect_token));
    setResults((current) => current?.filter((x) => x.handle !== person.handle) ?? null);
    connections.reload();
    return result.status === 'accepted' ? 'You are now connected.' : 'Connection request sent.';
  } });

  const openChat = (person: PeopleConnection) => overlay.confirm({ title: 'Open a conversation?', note: 'This creates or opens a direct conversation. No message is sent yet.', lines: [['To', person.display_name], ['STEER ID', `@${person.handle}`]], confirm: 'Open chat', onConfirm: async () => {
    const room = await call((api) => peopleApi.createDirect(api, person.handle));
    router.push(`/chat/${encodeURIComponent(room.id)}` as never);
    return 'Conversation opened.';
  } });

  const decide = (item: PeopleConnection, action: 'accept' | 'decline' | 'cancel' | 'remove') => overlay.confirm({
    title: action === 'accept' ? 'Accept this connection?' : action === 'decline' ? 'Decline this request?' : action === 'cancel' ? 'Cancel this request?' : 'Remove this connection?',
    note: action === 'accept' ? 'You will be able to start direct conversations.' : 'You can send another request later if you choose.',
    lines: [['STEER ID', `@${item.handle}`], ['Action', action]], confirm: ({ accept: 'Accept', decline: 'Decline', cancel: 'Cancel request', remove: 'Remove connection' })[action], onConfirm: async () => {
      await call((api) => peopleApi.decideConnection(api, item.id, action));
      connections.reload();
      return action === 'accept' ? 'Connection accepted.' : action === 'decline' ? 'Request declined.' : action === 'cancel' ? 'Request cancelled.' : 'Connection removed.';
    },
  });

  return (
    <Screen bg="contacts" mistTop nav={mode === 'contacts'} dock={mode === 'contacts' ? <GoButton label="Find a STEER ID" sub="Search using a handle" onPress={() => router.push('/contacts' as never)} /> : undefined}>
      {mode !== 'contacts' ? <StTop backTo="/(tabs)/chat" /> : null}
      <Page>
        <View style={{ marginTop: mode === 'contacts' ? 18 : 8 }}>
          <Headline lines={mode === 'contacts' ? [['Contacts', 'k']] : [['Connections', 'k']]} size="xl" />
          <Sub>{mode === 'contacts' ? 'Find people by their STEER ID. Your phone contacts are not uploaded.' : 'Manage accepted connections and pending requests.'}</Sub>
        </View>
        {mode === 'connections' ? <Card style={{ marginTop: 16, padding: 6 }}><Chips>
          <Chip label="Connected" selected={status === 'accepted'} onPress={() => setStatus('accepted')} />
          <Chip label="Requests" selected={status === 'pending'} onPress={() => setStatus('pending')} />
        </Chips></Card> : null}
        {mode === 'contacts' ? <TipTarget tip={{ key: 'contacts-search', title: 'Search by STEER ID', text: 'Only people discoverable under their profile settings appear. Your device contacts stay on your phone.' }}>
          <Card title="Find someone" style={{ marginTop: 18, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderRadius: 16, paddingHorizontal: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: color.hairline }}>
              <Text style={{ fontFamily: font.bodySemi, color: color.ink3 }}>@</Text>
              <TypingInput value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} maxLength={31} placeholder="Enter a STEER ID" placeholderTextColor={color.grey} accessibilityLabel="STEER ID to search" style={{ flex: 1, minHeight: 48, fontFamily: font.body, fontSize: 15, color: color.ink }} />
              <Pressable onPress={() => void search()} disabled={searching} accessibilityRole="button" accessibilityLabel="Search STEER IDs" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: color.ink, justifyContent: 'center', alignItems: 'center', opacity: searching ? 0.55 : 1 }}><Icon name="search" size={19} color="#fff" /></Pressable>
            </View>
            {searchError ? <Text accessibilityRole="alert" style={[type.body, { marginTop: 8, color: color.orangeInk }]}>{searchError}</Text> : null}
            {searching ? <Text style={[type.body, { marginTop: 8 }]}>Searching…</Text> : null}
            {results?.length === 0 ? <Text style={[type.body, { marginTop: 8 }]}>No discoverable STEER IDs matched that search.</Text> : null}
            {results?.map((person) => <View key={person.handle} style={{ marginTop: 10 }}>
              <Row first icon="user" title={person.display_name} sub={`@${person.handle}`} />
              <View style={{ marginTop: 8 }}><GoButton label="Connect" sub={`Send a request to @${person.handle}`} onPress={() => connect(person)} /></View>
            </View>)}
          </Card>
        </TipTarget> : null}
        <DataView load={connections} what="connections" reload={connections.reload}
          empty={{ icon: 'me', title: mode === 'contacts' ? 'No connections yet' : status === 'accepted' ? 'No connections yet' : 'No pending requests', text: mode === 'contacts' ? 'Search by STEER ID to connect with someone.' : 'Connection requests will appear here when someone contacts you.' }}>
          {(items) => <Card title={mode === 'contacts' ? 'Your connections' : status === 'accepted' ? 'Connected' : 'Requests'} style={{ marginTop: 14, paddingHorizontal: 14, paddingBottom: 10 }}>
            {items.map((item, index) => {
              const action = item.status === 'accepted' ? 'remove' : item.direction === 'incoming' ? 'accept' : 'cancel';
              return <View key={item.id}>
                <Row first={index === 0} icon="user" title={item.display_name} sub={`@${item.handle}${item.direction ? ` · ${item.direction}` : ''}`} onPress={item.status === 'accepted' ? () => openChat(item) : undefined} />
                {mode === 'connections' && item.status !== 'accepted' ? <View style={{ flexDirection: 'row', gap: 9, paddingBottom: 10 }}>
                  {item.direction === 'incoming' ? <GoButton label="Accept" onPress={() => decide(item, 'accept')} /> : null}
                  <Pressable onPress={() => decide(item, action)} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.06)' }}><Text style={{ fontFamily: font.bodySemi, color: color.ink }}>{item.direction === 'incoming' ? 'Decline' : 'Cancel'}</Text></Pressable>
                </View> : mode === 'connections' ? <Pressable onPress={() => decide(item, 'remove')} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 42, justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, color: color.ink3, textDecorationLine: 'underline' }}>Remove connection</Text></Pressable> : null}
              </View>;
            })}
          </Card>}
        </DataView>
        {mode === 'contacts' ? <Pressable onPress={() => router.push('/connections' as never)} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, color: color.ink, textDecorationLine: 'underline' }}>Manage connection requests</Text></Pressable> : null}
      </Page>
    </Screen>
  );
}
