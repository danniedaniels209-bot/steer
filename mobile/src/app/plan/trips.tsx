// matches screens-final/S45-Trips.jpg
import { useEffect, useState } from 'react';
import type { TravelTrip } from '@/api/plan';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton } from '@/ui';

const PACK_CATS = ['Clothes', 'Toiletries', 'Electronics', 'Documents'] as const;

export default function TripsScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [nowMs] = useState(() => Date.now());
  const [trip, setTrip] = useState<TravelTrip | null>(null);
  const [tab, setTab] = useState<'itinerary' | 'packing'>('itinerary');
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void plan
      .listTrips()
      .then((list) => {
        if (!cancelled) setTrip(list[0] ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [plan, reloadKey]);

  const openCreateTrip = () => {
    o.sheet('Plan a trip', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Save trip"
        fields={[
          { name: 'title', label: 'Trip name', required: true, placeholder: 'Trip title' },
          { name: 'destination', label: 'Destination', required: true, placeholder: 'City or country' },
          { name: 'start_date', label: 'Departure date', required: true, placeholder: 'YYYY-MM-DD' },
          { name: 'end_date', label: 'Return date', placeholder: 'YYYY-MM-DD' },
        ]}
        onSubmit={async (vals) => {
          await plan.createTrip({
            title: (vals.title ?? '').trim(),
            destination: (vals.destination ?? '').trim(),
            start_date: (vals.start_date ?? '').trim(),
            end_date: vals.end_date?.trim() || undefined,
          });
          o.toast('Trip created');
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  const generatePacking = async () => {
    if (!trip) {
      openCreateTrip();
      return;
    }
    try {
      await plan.generatePackingList(trip.id);
      o.toast('Packing list generated');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const daysLeft = trip?.start_date
    ? String(Math.max(0, Math.ceil((new Date(trip.start_date).getTime() - nowMs) / 86400000)))
    : '—';

  return (
    <AgScreen
      bg="trips-cinematic-sedan"
      backTo="/dayplan"
      headline={['Trips', 'and packing.']}
      ctaLabel="Generate packing list"
      onCtaPress={() => void generatePacking()}
    >
      <AgCard>
        <AgRow
          first
          icon="route"
          title={trip?.title || trip?.destination || 'No trips planned yet'}
          sub={
            trip
              ? `${trip.destination || 'Place'} · Departure ${trip.start_date || '—'} · Days left ${daysLeft}`
              : "Plan a trip, like 'Abuja wholesale visit - 14 Dec'."
          }
          right={trip ? undefined : <SmallButton label="Plan a trip" tone="dark" onPress={openCreateTrip} />}
          onPress={openCreateTrip}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Itinerary', selected: tab === 'itinerary', onPress: () => setTab('itinerary') },
          { label: 'Packing list', selected: tab === 'packing', onPress: () => setTab('packing') },
        ]}
      />

      <AgCard title="Day itinerary">
        <AgRow first icon="cal" title="Activities" sub="Nothing scheduled" chev />
        <AgRow icon="route" title="Travel connections" sub="Leave by — · Route —" chev />
      </AgCard>

      <PillTray
        title="Packing list"
        items={PACK_CATS.map((c) => ({
          label: c,
          selected: Boolean(picked[c]),
          onPress: () => setPicked((prev) => ({ ...prev, [c]: !prev[c] })),
        }))}
      />
    </AgScreen>
  );
}
