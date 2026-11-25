// matches screens-final/S15-Event-detail.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  FormSheetBody,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { DatePick, toLocalIso } from '@/ui/DatePick';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = Boolean(id && id !== 'new');
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [location, setLocation] = useState('');
  const [remind, setRemind] = useState(15);  // minutes before; 0 = no reminder (server default is 15)

  useEffect(() => {
    if (!existing || !id) return;
    let cancelled = false;
    void plan
      .getEvent(id)
      .then((ev) => {
        if (cancelled) return;
        setTitle(ev.title || '');
        setStartsAt(ev.starts_at ? toLocalIso(new Date(ev.starts_at)) : '');  // the user's own time, not UTC
        setEndsAt(ev.ends_at ? toLocalIso(new Date(ev.ends_at)) : '');
        const lead = (ev as { leave_now_minutes?: number }).leave_now_minutes;
        if (typeof lead === 'number') setRemind(lead);
        setAllDay(Boolean(ev.all_day));
        if (ev.location) setLocation(ev.location);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [existing, id, plan]);

  const setPlace = () => {
    o.sheet('Event location', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Set place"
        fields={[{ name: 'location', label: 'Address or room', required: true, placeholder: 'Enter place or address', defaultValue: location }]}
        onSubmit={(vals) => setLocation((vals.location ?? '').trim())}
      />
    ));
  };

  const checkRoute = async () => {
    try {
      await plan.checkLeaveNow({});
      o.toast('Leave-now check complete');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const handleDelete = () => {
    if (!existing || !id) {
      o.toast('Event is not saved yet');
      return;
    }
    o.confirm({
      title: 'Delete event?',
      note: 'This removes the event from your calendar.',
      lines: [['Event', title || id]],
      confirm: 'Delete event',
      onConfirm: async () => {
        await plan.deleteEvent(id);
        router.navigate('/plan/calendar' as never);
        return 'Event deleted';
      },
    });
  };

  const handleSave = async () => {
    const t = title.trim();
    const s = startsAt.trim();
    const e = endsAt.trim();
    if (!t || !s || !e) {
      o.toast(!t ? 'Enter a title' : 'Choose when it starts and ends');
      return;
    }
    if (new Date(e).getTime() <= new Date(s).getTime()) {
      o.toast('The end must be after the start');
      return;
    }
    const body = { title: t, starts_at: s, ends_at: e, all_day: allDay, location: location || undefined, leave_now_minutes: remind };
    try {
      if (existing && id) await plan.updateEvent(id, body);
      else await plan.createEvent(body);
      o.toast('Event saved');
      router.navigate('/plan/calendar' as never);
    } catch (err) {
      o.toast(describeDataError(err).message);
    }
  };

  return (
    <AgScreen
      bg="plan-skylight-horizon"
      backTo="/plan/calendar"
      headline={['Event', 'details.']}
      ctaLabel="Save event"
      onCtaPress={() => void handleSave()}
    >
      <FieldsCard
        title="Event"
        cols={2}
        fields={[
          { name: 'title', label: 'Title', placeholder: 'Event', value: title, onChangeText: setTitle },
          {
            name: 'all_day',
            label: 'All day',
            placeholder: 'Off',
            value: allDay ? 'On' : 'Off',
            rightIcon: 'target',
            onPress: () => setAllDay((v) => !v),
          },
        ]}
      />

      <AgCard title="When">
        <View style={{ gap: 10 }}>
          <DatePick label="Starts" value={startsAt} withTime={!allDay} placeholder="Starts: choose a day and time" onChange={(v) => {
            setStartsAt(v);
            // keep the end after the start: an hour later by default
            const st = new Date(v).getTime();
            if (v && (!endsAt || new Date(endsAt).getTime() <= st)) setEndsAt(toLocalIso(new Date(st + 3600_000)));
          }} />
          <DatePick label="Ends" value={endsAt} withTime={!allDay} placeholder="Ends: choose a day and time" onChange={setEndsAt} />
        </View>
      </AgCard>

      <AgCard title="Location">
        <AgRow first icon="pin" title="Place" sub={location || 'Enter address'} chev onPress={setPlace} />
        <AgRow icon="route" title="Check route and traffic" chev onPress={() => void checkRoute()} />
      </AgCard>


      <PillTray
        title="Remind me"
        items={[[0, 'Off'], [15, '15 min before'], [30, '30 min before'], [60, '1 hour before']].map(([m, l]) => ({
          label: String(l), selected: remind === m, onPress: () => setRemind(Number(m)),
        }))}
      />

      <PillTray items={[{ label: 'Delete event', onPress: handleDelete }]} />
    </AgScreen>
  );
}
