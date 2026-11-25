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
import { SmallButton, call, dataOf, useEngine } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { friendlyValue } from '@/ui/DatePick';

type Stop = { id: string; title: string; category?: string; location?: string | null; starts_at?: string | null };
type Pack = { id: string; name: string; category?: string; quantity?: number; packed?: boolean; reason?: string | null };
type TripDetail = { itinerary?: Stop[]; packing_items?: Pack[] };
const whenText = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function TripsScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [nowMs] = useState(() => Date.now());
  const [trip, setTrip] = useState<TravelTrip | null>(null);
  const [tab, setTab] = useState<'itinerary' | 'packing'>('itinerary');
  const [cat, setCat] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void plan
      .listTrips()
      .then((list) => {
        if (!cancelled) setTrip(list[0] ?? null);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [plan, reloadKey]);

  // the trip's itinerary and packing list; reloads by itself when STEER adds to them
  const details = useEngine((api) => (trip ? api.request<TripDetail>(`/v1/travel/trips/${encodeURIComponent(trip.id)}`) : Promise.resolve({} as TripDetail)), [trip?.id, reloadKey]);
  const d = dataOf(details) ?? {};
  const stops = d.itinerary ?? [];
  const packs = d.packing_items ?? [];
  const cats = [...new Set(packs.map((x) => x.category || 'essentials'))];
  const shownPacks = packs.filter((x) => !cat || (x.category || 'essentials') === cat);
  const packedCount = packs.filter((x) => x.packed).length;
  const togglePack = async (x: Pack) => {
    try {
      await call((api) => api.request(`/v1/travel/packing/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { packed: !x.packed } }));
      details.reload();
    } catch (e) { o.toast((e as Error).message); }
  };
  const addStop = () => {
    if (!trip) { openCreateTrip(); return; }
    o.sheet('Add to itinerary', (close) => (
      <FormSheetBody close={close} submitLabel="Add" fields={[
        { name: 'title', label: 'What', required: true, placeholder: 'Flight to Abuja' },
        { name: 'starts_at', label: 'When', required: true, kind: 'datetime' },
        { name: 'location', label: 'Where', placeholder: 'Airport, hotel or address' },
      ]} onSubmit={async (v) => {
        const when = (v.starts_at ?? '').trim();
        await call((api) => api.request(`/v1/travel/trips/${encodeURIComponent(trip.id)}/itinerary`, { method: 'POST',
          body: { title: (v.title ?? '').trim(), starts_at: when, location: v.location?.trim() || undefined } }));
        o.toast('Added to your itinerary');
        details.reload();
      }} />
    ));
  };
  const addPack = () => {
    if (!trip) { openCreateTrip(); return; }
    o.sheet('Add to packing list', (close) => (
      <FormSheetBody close={close} submitLabel="Add" fields={[
        { name: 'name', label: 'Item', required: true, placeholder: 'Phone charger' },
        { name: 'category', label: 'Group', placeholder: 'Clothes, Documents, Electronics…' },
      ]} onSubmit={async (v) => {
        await call((api) => api.request(`/v1/travel/trips/${encodeURIComponent(trip.id)}/packing`, { method: 'POST',
          body: { name: (v.name ?? '').trim(), category: v.category?.trim().toLowerCase() || 'essentials' } }));
        o.toast('Added to your packing list');
        details.reload();
      }} />
    ));
  };

  const openCreateTrip = () => {
    o.sheet('Plan a trip', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Save trip"
        fields={[
          { name: 'title', label: 'Trip name', required: true, placeholder: 'Trip title' },
          { name: 'destination', label: 'Destination', required: true, placeholder: 'City or country' },
          { name: 'start_date', label: 'Departure date', required: true, kind: 'date' },
          { name: 'end_date', label: 'Return date', placeholder: 'Choose a date (optional)', kind: 'date' },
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
      setTab('packing');
      details.reload();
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
              ? `${trip.destination || 'Place'} · Departure ${friendlyValue(trip.start_date, false) || 'not set'} · Days left ${daysLeft}`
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

      {tab === 'itinerary' ? (
        <AgCard title="Itinerary">
          {stops.length ? stops.map((x, i) => (
            <AgRow key={x.id} first={i === 0} icon={x.category === 'flight' ? 'plane' : x.category === 'hotel' ? 'building' : 'route'}
              title={x.title} sub={[whenText(x.starts_at), x.location].filter(Boolean).join(' · ') || undefined} />
          )) : (
            <AgRow first icon="cal" title={trip ? 'Nothing planned yet' : 'No trip yet'}
              sub={trip ? "Add stops here, or ask STEER: 'add my flight on Friday at 9am to the trip'." : 'Plan a trip first.'} />
          )}
          <AgRow icon="plus" title="Add to itinerary" onPress={addStop} chev />
        </AgCard>
      ) : (
        <>
          {cats.length > 1 ? (
            <PillTray
              items={[{ label: 'All', selected: !cat, onPress: () => setCat(null) },
                ...cats.map((c) => ({ label: cap(c), selected: cat === c, onPress: () => setCat(cat === c ? null : c) }))]}
            />
          ) : null}
          <AgCard title={packs.length ? `Packing list · ${packedCount} of ${packs.length} packed` : 'Packing list'}>
            {shownPacks.length ? shownPacks.map((x, i) => (
              <AgRow key={x.id} first={i === 0} icon={x.packed ? 'checkc' : 'checkbox'}
                title={`${x.name}${x.quantity && x.quantity > 1 ? ` × ${x.quantity}` : ''}`}
                sub={x.packed ? 'Packed' : x.reason || cap(x.category || 'essentials')}
                onPress={() => void togglePack(x)} />
            )) : (
              <AgRow first icon="bag" title="Nothing on the list yet" sub={trip ? 'Tap "Generate packing list" below, or add items yourself.' : 'Plan a trip first.'} />
            )}
            <AgRow icon="plus" title="Add an item" onPress={addPack} chev />
          </AgCard>
        </>
      )}
    </AgScreen>
  );
}
