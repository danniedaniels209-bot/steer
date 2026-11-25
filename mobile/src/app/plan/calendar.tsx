// matches screens-final/S42-Calendar.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
import { SmallButton, color as C, font } from '@/ui';
import { friendlyValue } from '@/ui/DatePick';

const VIEWS = ['Day', 'Week', 'Month'] as const;

export default function CalendarScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [view, setView] = useState<(typeof VIEWS)[number]>('Day');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const loadEvents = useCallback(() => {
    let cancelled = false;
    setLoadState('loading');
    void plan
      .listEvents()
      .then((list) => {
        if (!cancelled) {
          setEvents(list);
          setLoadedAt(new Date());
          setLoadState('ready');
        }
      })
      .catch(() => {
        if (!cancelled) setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [plan]);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void Promise.resolve().then(() => { if (!cancelled) cleanup = loadEvents(); });
    return () => { cancelled = true; cleanup?.(); };
  }, [loadEvents]);

  const findFocusSlot = async () => {
    try {
      const fr = await plan.findFreeSlots();
      o.sheet('Next focus slot', () => (
        <View style={{ marginTop: 12 }}>
          {(fr.free_slots ?? []).length ? (fr.free_slots ?? []).slice(0, 6).map((slot) => (
            <Text key={slot.starts_at} style={{ fontFamily: font.body, fontSize: 15, color: C.ink, marginTop: 6 }}>
              {`${new Date(slot.starts_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} to ${new Date(slot.ends_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
              {slot.duration_minutes ? ` · ${slot.duration_minutes} min` : ''}
            </Text>
          )) : (
            <Text style={{ fontFamily: font.body, fontSize: 15, color: C.ink }}>No free time of 30 minutes or more in the next 24 hours.</Text>
          )}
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
      onRefresh={loadEvents}
    >
      <PillTray
        items={VIEWS.map((v) => ({
          label: v,
          selected: view === v,
          onPress: () => setView(v),
        }))}
      />

      {loadState === 'error' && events.length > 0 ? (
        <AgCard>
          <AgRow first icon="alert" title="Could not refresh" sub={`Showing what was loaded${loadedAt ? ` at ${loadedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}.`} right={<SmallButton label="Retry" tone="dark" onPress={loadEvents} />} />
        </AgCard>
      ) : null}
      <AgCard title="Today">
        {loadState === 'loading' && events.length === 0 ? (
          <AgRow first icon="cal" title="Loading calendar" sub="Getting your events…" />
        ) : loadState === 'error' && events.length === 0 ? (
          <AgRow first icon="alert" title="Could not load calendar" sub="Check your connection and try again." right={<SmallButton label="Retry" tone="dark" onPress={loadEvents} />} onPress={loadEvents} />
        ) : events.length > 0 ? (
          events.slice(0, 5).map((ev, idx) => (
            <AgRow
              key={ev.id}
              first={idx === 0}
              icon="cal"
              title={ev.title}
              sub={[friendlyValue(ev.starts_at, true), ev.location].filter(Boolean).join(' · ')}
              chev
              onPress={() => router.navigate(`/plan/event/${encodeURIComponent(ev.id)}` as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="cal"
            title="No events today"
            sub="Add your first event, like 'Restock market run - 9:00 AM'."
            right={<SmallButton label="New event" tone="dark" onPress={() => router.navigate('/plan/event/new' as never)} />}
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
          sub="Your trips, itinerary and packing"
          chev
          onPress={() => router.navigate('/plan/trips' as never)}
        />
      </AgCard>

      <PillTray items={[{ label: 'Find next focus slot', onPress: () => void findFocusSlot() }]} />
    </AgScreen>
  );
}
