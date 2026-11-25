// matches screens-final/N06-Reminders-watches.jpg
import { useEffect, useState } from 'react';
import type { ScheduledReminder } from '@/api/plan';
import type { Task } from '@/api/types';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton, call } from '@/ui';
import { friendlyValue, toLocalIso } from '@/ui/DatePick';
import { useReloadKey } from '@/ui/dataSignal';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

export default function RemindersScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();
  const [schedules, setSchedules] = useState<ScheduledReminder[]>([]);
  const [reminders, setReminders] = useState<Task[]>([]);
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void plan
      .listSchedules()
      .then((list) => {
        if (!cancelled) setSchedules(list);
      })
      .catch(reportLoadError);
    // reminders are open tasks with a time; soonest first
    void plan
      .listTasks()
      .then((list) => {
        if (!cancelled) setReminders(list.filter((t) => t.status === 'open' && t.due_at).sort((a, b) => String(a.due_at).localeCompare(String(b.due_at))));
      })
      .catch(reportLoadError);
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
          { name: 'due_at', label: 'When', required: true, kind: 'datetime' },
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

  const snooze = async (t: Task, until: Date, said: string) => {
    try {
      await call((api) => api.request(`/v1/tasks/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: { due_at: toLocalIso(until) } }));
      o.toast(said);
      setReloadKey((k) => k + 1);
    } catch (e) { o.toast((e as Error).message); }
  };
  const done = async (t: Task) => {
    try { await plan.completeTask(t.id); o.toast('Done'); setReloadKey((k) => k + 1); } catch (e) { o.toast((e as Error).message); }
  };
  const actions = (t: Task) => o.sheet(t.title, (close) => {
    const hour = new Date(Date.now() + 3600_000);
    const morning = new Date(); morning.setDate(morning.getDate() + 1); morning.setHours(9, 0, 0, 0);
    const week = new Date(); week.setDate(week.getDate() + 7); week.setHours(9, 0, 0, 0);
    return (
      <AgCard>
        <AgRow first icon="check" title="Mark done" onPress={() => { close(); void done(t); }} />
        <AgRow icon="clock" title="Snooze 1 hour" onPress={() => { close(); void snooze(t, hour, 'Snoozed for 1 hour'); }} />
        <AgRow icon="sun" title="Tomorrow at 9:00" onPress={() => { close(); void snooze(t, morning, 'Moved to tomorrow morning'); }} />
        <AgRow icon="cal" title="Next week" onPress={() => { close(); void snooze(t, week, 'Moved to next week'); }} />
      </AgCard>
    );
  });
  const [nowMs] = useState(() => Date.now());

  return (
    <AgScreen
      bg="plan-habits-water"
      backTo="/dayplan"
      headline={['Reminders', 'and watches.']}
      ctaLabel="Create reminder"
      onCtaPress={openCreate}
    >
      <AgCard title="Reminders">
        {reminders.length > 0 ? (
          reminders.map((t, idx) => {
            const late = new Date(String(t.due_at)).getTime() < nowMs;
            return (
              <AgRow key={t.id} first={idx === 0} icon={late ? 'alert' : 'bell'} title={t.title}
                sub={`${late ? 'Overdue · ' : ''}${friendlyValue(t.due_at, true)}`} chev onPress={() => actions(t)} />
            );
          })
        ) : (
          <AgRow first icon="bell" title="No reminders yet"
            sub="Set a reminder, like 'Pay electricity bill on the 25th at 9:00 AM'."
            right={<SmallButton label="Create reminder" tone="dark" onPress={openCreate} />}
            onPress={openCreate} />
        )}
      </AgCard>

      {schedules.length > 0 ? (
        <AgCard title="Repeating checks">
          {schedules.map((s, idx) => (
            <AgRow key={s.id} first={idx === 0} icon="refresh" title={s.title || s.name || 'Scheduled check'}
              sub={s.next_run_at ? `Next: ${friendlyValue(s.next_run_at, true)}` : 'Repeats on a schedule'} />
          ))}
        </AgCard>
      ) : null}
    </AgScreen>
  );
}
