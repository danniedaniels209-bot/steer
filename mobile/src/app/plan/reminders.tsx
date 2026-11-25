// matches screens-final/N06-Reminders-watches.jpg
import { useEffect, useState } from 'react';
import type { ScheduledReminder } from '@/api/plan';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';

export default function RemindersScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();
  const [schedules, setSchedules] = useState<ScheduledReminder[]>([]);
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void plan
      .listSchedules()
      .then((list) => {
        if (!cancelled) setSchedules(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [plan, reloadKey]);

  const openCreate = () => {
    o.sheet('Create reminder', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Save reminder"
        fields={[
          { name: 'title', label: 'Reminder', required: true, placeholder: 'What to remind you about' },
          { name: 'due_at', label: 'When', required: true, placeholder: 'YYYY-MM-DD HH:MM' },
        ]}
        onSubmit={async (vals) => {
          await plan.createTask({
            title: (vals.title ?? '').trim(),
            due_at: (vals.due_at ?? '').trim(),
          });
          o.toast('Reminder created');
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  return (
    <AgScreen
      bg="plan-habits-water"
      backTo="/dayplan"
      headline={['Reminders', 'and watches.']}
      ctaLabel="Create reminder"
      onCtaPress={openCreate}
    >
      <AgCard title="Active watches">
        {schedules.length > 0 ? (
          schedules.map((s, idx) => (
            <AgRow
              key={s.id}
              first={idx === 0}
              icon="bell"
              title={s.title || s.name || s.id}
              sub={s.cron || s.next_run_at || 'Scheduled'}
              chev
            />
          ))
        ) : (
          <AgRow
            first
            icon="bell"
            title="No reminders yet"
            sub="Set a reminder, like 'Pay electricity bill on the 25th at 9:00 AM'."
            right={<SmallButton label="Create reminder" tone="dark" onPress={openCreate} />}
            onPress={openCreate}
          />
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Mark done', onPress: () => o.toast('No active reminder selected') },
          { label: 'Resolve', onPress: () => o.toast('No active watch selected') },
        ]}
      />

      <PillTray
        title="Snooze"
        items={[
          { label: 'One hour', onPress: () => o.toast('Snoozed for one hour') },
          { label: 'Tomorrow morning', onPress: () => o.toast('Snoozed until tomorrow morning') },
        ]}
      />
    </AgScreen>
  );
}
