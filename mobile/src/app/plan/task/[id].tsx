// matches screens-final/N05-Task-detail.jpg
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
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { priorityWord } from '@/api/plan';
import { call } from '@/ui';
import { DatePick, toLocalIso } from '@/ui/DatePick';

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = Boolean(id && id !== 'new');
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [due, setDue] = useState('');  // local time with zone, from the picker
  const [saved, setSaved] = useState<{ title: string; notes: string; due: string; priority: string } | null>(null);
  const [priority, setPriority] = useState<'' | 'low' | 'medium' | 'high' | 'urgent'>('');

  useEffect(() => {
    if (!existing || !id) return;
    let cancelled = false;
    void plan
      .getTask(id)
      .then((t) => {
        if (cancelled || !t) return;
        const d = t.due_at ? toLocalIso(new Date(t.due_at)) : '';  // shown in the user's own time, not UTC
        const pr = priorityWord(t.priority);
        setTitle(t.title || '');
        setNotes(t.notes || '');
        setDue(d);
        setPriority(pr);
        setSaved({ title: t.title || '', notes: t.notes || '', due: d, priority: pr });
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [existing, id, plan]);

  const addSubtask = () => {
    o.sheet('Add another task', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Add task"
        fields={[{ name: 'title', label: 'Task', required: true, placeholder: 'What else needs doing?' }]}
        onSubmit={async (vals) => {
          await plan.createTask({ title: (vals.title ?? '').trim() });
          o.toast('Task added');
        }}
      />
    ));
  };

  const changed = !!saved && (saved.title !== title || saved.notes !== notes || saved.due !== due || saved.priority !== priority);
  const markDone = async () => {
    if (!id) return;
    try {
      await plan.completeTask(id);
      o.toast('Task completed');
      router.navigate('/tasks' as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };
  const saveChanges = async () => {
    if (!id || !title.trim()) { o.toast('Enter a task title'); return; }
    try {
      await call((api) => api.request(`/v1/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: {
        title: title.trim(), notes: notes.trim() || null, due_at: due || null,
        ...(priority ? { priority: priority === 'low' ? 3 : priority === 'medium' ? 2 : 1 } : {}),
      } }));
      setSaved({ title: title.trim(), notes: notes.trim(), due, priority });
      o.toast('Changes saved');
    } catch (e) {
      o.toast((e as Error).message);
    }
  };

  const handlePrimary = async () => {
    if (existing && id && changed) {
      await saveChanges();
      return;
    }
    if (existing && id) {
      try {
        await plan.completeTask(id);
        o.toast('Task completed');
        router.navigate('/tasks' as never);
      } catch (e) {
        o.toast(describeDataError(e).message);
      }
      return;
    }
    const t = title.trim();
    if (!t) {
      o.toast('Enter a task title');
      return;
    }
    const due_at = due || undefined;
    try {
      await plan.createTask({
        title: t,
        notes: notes.trim() || undefined,
        priority: priority || undefined,
        due_at,
      });
      o.toast('Task saved');
      router.navigate('/tasks' as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-pages-wave"
      backTo="/tasks"
      headline={['Task', 'details.']}
      ctaLabel={existing ? (changed ? 'Save changes' : 'Mark task as done') : 'Save task'}
      onCtaPress={() => void handlePrimary()}
    >
      <FieldsCard
        title="Task"
        cols={2}
        fields={[
          { name: 'title', label: 'Title', placeholder: 'Task', value: title, onChangeText: setTitle },
          { name: 'notes', label: 'Notes', placeholder: 'Write notes or add a link', value: notes, onChangeText: setNotes },
        ]}
      />

      <AgCard title="When">
        <DatePick value={due} onChange={setDue} withTime label="Due" placeholder="No due time (tap to choose)" />
      </AgCard>

      <PillTray
        title="Priority"
        items={PRIORITIES.map((p) => {
          const val = p.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent';
          return {
            label: p,
            selected: priority === val,
            onPress: () => setPriority(val),
          };
        })}
      />

      <AgCard title="More">
        {existing && changed ? <AgRow first icon="check" title="Mark as done" sub="Your unsaved changes are dropped" onPress={() => void markDone()} /> : null}
        <AgRow first={!(existing && changed)} icon="plus" title="Add another task" chev onPress={addSubtask} />
      </AgCard>

      <PillTray
        items={[
          { label: 'Set reminder alarm', onPress: () => router.navigate('/plan/reminders' as never) },
          ...(existing && id ? [{ label: 'Delete task', onPress: () => o.confirm({
            title: 'Delete this task?', lines: [['Task', title || 'Task']], confirm: 'Delete task',
            onConfirm: async () => {
              await call((api) => api.request(`/v1/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }));
              router.navigate('/tasks' as never);
              return 'Task deleted';
            },
          }) }] : []),
        ]}
      />
    </AgScreen>
  );
}
