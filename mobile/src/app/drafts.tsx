/* S79 Drafts - matches screens-final/S79-Drafts.jpg. Real: GET /v1/drafts; a draft opens in the composer. */
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Card, DataView, GoButton, Headline, Icon, Page, Screen, TipTarget, TitleTop, ago, color as C, font, humanize, type, useEngine } from '@/ui';

type Draft = { id: string; channel: string; recipient: string | null; subject: string | null; body: string; created_at: string };

export default function Drafts() {
  const d = useEngine((api) => api.request<Draft[]>('/v1/drafts'));
  return (
    <Screen bg="approvals" nav={false} mistTop dock={<GoButton label="New message" light onPress={() => router.push('/compose' as never)} />}>
      <TitleTop title="Drafts" />
      <Page>
        <View style={{ marginTop: 18 }}><Headline lines={[['Saved for later.', 'k'], ['Ready when you are.', 'g']]} size="l" /></View>
        <DataView load={d} reload={d.reload} what="drafts" empty={{ icon: 'doc', title: 'No drafts', text: 'Messages you or STEER save for later show up here.' }}>
          {(rows) => (
            <TipTarget tip={{ key: 'S79:row', title: 'Finish a draft', text: 'Tap a draft to edit it, then review and send.' }}>
              <Card>
                {rows.map((x, i) => (
                  <Pressable key={x.id} onPress={() => router.push({ pathname: '/compose', params: { draft: x.id } } as never)} accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 84, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(0,0,0,0.07)' }}>
                    <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.88)', alignItems: 'center', justifyContent: 'center' }}><Icon name="user" /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 17, color: C.ink }}>{x.recipient || 'No recipient yet'}</Text>
                      <Text style={type.rowSub} numberOfLines={1}>{x.subject || x.body.split('\n')[0] || 'Untitled draft'}</Text>
                      <View style={{ alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 10, minHeight: 26, borderRadius: 999, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.85)' }}>
                        <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink }}>{humanize(x.channel)}</Text>
                      </View>
                    </View>
                    <Text style={type.rowSub}>{ago(x.created_at)}</Text>
                    <Icon name="chev" size={18} color={C.ink3} />
                  </Pressable>
                ))}
              </Card>
            </TipTarget>
          )}
        </DataView>
      </Page>
    </Screen>
  );
}
