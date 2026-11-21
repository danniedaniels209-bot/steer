/* N07 Briefing history - matches screens-final/N07-Briefing-history.jpg. Real: GET /v1/briefing/history. */
import { Text, View } from 'react-native';
import type { Briefing } from '@/api/types';
import { Card, DataView, Headline, Page, Row, Screen, TitleTop, dayGroup, type, useEngine, useOverlay } from '@/ui';

export default function BriefingHistory() {
  const o = useOverlay();
  const d = useEngine((api) => api.request<Briefing[]>('/v1/briefing/history?limit=60'));
  const label = (iso: string) => { const g = dayGroup(iso); return g !== 'Earlier' ? g : new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }); };
  return (
    <Screen bg="plan-skylight-horizon" nav={false} mistTop>
      <TitleTop title="Briefing history" backTo="/briefing" />
      <Page>
        <View style={{ marginTop: 18 }}><Headline lines={[['Past days.', 'k'], ['Still within reach.', 'g']]} size="l" /></View>
        <DataView load={d} reload={d.reload} what="briefings" empty={{ icon: 'doc', title: 'No briefings yet', text: 'Each briefing STEER makes is kept here.' }}>
          {(rows) => (
            <Card>
              {rows.map((b, i) => <Row key={b.id} first={i === 0} icon="doc" title={label(b.created_at)} sub={b.title || 'Briefing summary'}
                onPress={() => o.sheet(b.title || 'Briefing', () => <Text style={[type.body, { marginTop: 10 }]}>{b.summary}</Text>)} />)}
            </Card>
          )}
        </DataView>
      </Page>
    </Screen>
  );
}
