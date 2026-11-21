// matches screens-final/S42-Calendar.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { CalendarEvent } from '@/api/plan';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

const VIEWS = ['Day', 'Week', 'Month'] as const;

export default function CalendarScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [view, setView] = useState<(typeof VIEWS)[number]>('Day');
  const [events, setEvents] = useState<CalendarEvent[]>([]);

  useEffect(() => {
    let cancelled = false;
    void plan
      .listEvents()
      .then((list) => {
        if (!cancelled) setEvents(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [plan]);

  const findFocusSlot = async () => {
    try {
      const fr = await plan.findFreeSlots();
      o.sheet('Next focus slot', () => (
        <View style={{ marginTop: 12 }}>
          <Text style={{ fontFamily: font.body, fontSize: 14, color: C.ink }}>
            {JSON.stringify(fr, null, 2)}
          </Text>
        </View>
      ));
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="plan-skylight-horizon"
      backTo="/dayplan"
      headline={['Your', 'calendar.']}
      ctaLabel="New event"
      onCtaPress={() => router.navigate('/plan/event/new' as never)}
    >
      <PillTray
        items={VIEWS.map((v) => ({
          label: v,
          selected: view === v,
          onPress: () => setView(v),
        }))}
      />

      <AgCard title="Today">
        {events.length > 0 ? (
          events.slice(0, 5).map((ev, idx) => (
            <AgRow
              key={ev.id}
              first={idx === 0}
              icon="cal"
              title={ev.title}
              sub={[ev.starts_at, ev.location].filter(Boolean).join(' · ')}
              chev
              onPress={() => router.navigate(`/plan/event/${encodeURIComponent(ev.id)}` as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="cal"
            title="Events"
            sub="Nothing scheduled"
            chev
            onPress={() => router.navigate('/plan/event/new' as never)}
          />
        )}
        <AgRow
          icon="book"
          title="Study slots"
          sub="Nothing scheduled"
          chev
          onPress={() => router.navigate('/learn/exam-plan' as never)}
        />
        <AgRow
          icon="route"
          title="Travel"
          sub="Leave by — · Route —"
          chev
          onPress={() => router.navigate('/plan/trips' as never)}
        />
      </AgCard>

      <PillTray items={[{ label: 'Find next focus slot', onPress: () => void findFocusSlot() }]} />
    </AgScreen>
  );
}
