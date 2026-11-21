// matches screens-final/S15-Event-detail.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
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
  const [remindBefore, setRemindBefore] = useState(false);

  useEffect(() => {
    if (!existing || !id) return;
    let cancelled = false;
    void plan
      .getEvent(id)
      .then((ev) => {
        if (cancelled) return;
        setTitle(ev.title || '');
        setStartsAt(ev.starts_at || '');
        setEndsAt(ev.ends_at || '');
        setAllDay(Boolean(ev.all_day));
        if (ev.location) setLocation(ev.location);
      })
      .catch(() => {});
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
      o.toast('Enter title, start and end time');
      return;
    }
    const body = { title: t, starts_at: s, ends_at: e, all_day: allDay, location: location || undefined };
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
          { name: 'starts_at', label: 'Starts', placeholder: 'Choose date and time', value: startsAt, onChangeText: setStartsAt },
          { name: 'ends_at', label: 'Ends', placeholder: 'Choose date and time', value: endsAt, onChangeText: setEndsAt },
        ]}
      />

      <AgCard title="Location">
        <AgRow first icon="pin" title="Place" sub={location || 'Enter address'} chev onPress={setPlace} />
        <AgRow icon="route" title="Check route and traffic" chev onPress={() => void checkRoute()} />
      </AgCard>

      <AgCard title="Attendees">
        <AgRow first icon="userc" title="Contact" sub="Invitation status —" chev />
      </AgCard>

      <PillTray
        title="Reminders"
        items={[
          { label: 'Before event', selected: remindBefore, onPress: () => setRemindBefore((v) => !v) },
          { label: 'Custom alarm', disabled: true, onPress: () => {} },
        ]}
      />

      <PillTray items={[{ label: 'Delete event', onPress: handleDelete }]} />
    </AgScreen>
  );
}
