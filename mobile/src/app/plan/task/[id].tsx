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

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = Boolean(id && id !== 'new');
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<'' | 'low' | 'medium' | 'high' | 'urgent'>('');

  useEffect(() => {
    if (!existing || !id) return;
    let cancelled = false;
    void plan
      .getTask(id)
      .then((t) => {
        if (cancelled || !t) return;
        setTitle(t.title || '');
        setNotes(t.notes || '');
        if (t.due_at) {
          const [d, tm] = t.due_at.split('T');
          if (d) setDueDate(d);
          if (tm) setDueTime(tm.slice(0, 5));
        }
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [existing, id, plan]);

  const addSubtask = () => {
    o.sheet('Add subtask', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Add subtask"
        fields={[{ name: 'title', label: 'Subtask', required: true, placeholder: 'Enter subtask title' }]}
        onSubmit={async (vals) => {
          await plan.createTask({ title: (vals.title ?? '').trim() });
          o.toast('Subtask added');
        }}
      />
    ));
  };

  const handlePrimary = async () => {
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
    const due_at = dueDate.trim() ? `${dueDate.trim()}T${dueTime.trim() || '09:00'}` : undefined;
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
      ctaLabel={existing ? 'Mark task as done' : 'Save task'}
      onCtaPress={() => void handlePrimary()}
    >
      <FieldsCard
        title="Task"
        cols={2}
        fields={[
          { name: 'title', label: 'Title', placeholder: 'Task', value: title, onChangeText: setTitle },
          { name: 'notes', label: 'Notes', placeholder: 'Write notes or add a link', value: notes, onChangeText: setNotes },
          { name: 'due_date', label: 'Due date', placeholder: 'Choose date', value: dueDate, onChangeText: setDueDate, rightIcon: 'cal' },
          { name: 'due_time', label: 'Due time', placeholder: 'Choose time', value: dueTime, onChangeText: setDueTime, rightIcon: 'clock' },
        ]}
      />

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

      <AgCard title="Subtasks">
        <AgRow first icon="plus" title="Add subtask" chev onPress={addSubtask} />
      </AgCard>

      <PillTray
        items={[
          { label: 'Set reminder alarm', onPress: () => router.navigate('/plan/reminders' as never) },
          { label: 'Delete task', disabled: true, onPress: () => {} },
        ]}
      />
    </AgScreen>
  );
}
