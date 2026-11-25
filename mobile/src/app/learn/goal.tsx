// matches screens-final/S36B-Learning-goal.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { LearningGoal } from '@/api/learn';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { friendlyValue } from '@/ui/DatePick';

export default function LearningGoalScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [tab, setTab] = useState<'overview' | 'tasks' | 'res' | 'time'>('overview');
  const [goal, setGoal] = useState<LearningGoal | null>(null);
  const [nowMs] = useState(() => Date.now());

  const load = useCallback(() => {
    void learn
      .listGoals()
      .then((gs) => setGoal(gs[0] ?? null))
      .catch(reportLoadError);
  }, [learn]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreateGoal = () =>
    o.sheet('New learning goal', (close) => (
      <FormSheetBody
        fields={[
          { name: 'goal', label: 'Goal', required: true, placeholder: 'What you want to learn' },
          { name: 'deadline', label: 'Deadline', required: true, kind: 'date' },
          { name: 'course', label: 'Course', placeholder: 'Optional subject or course' },
          { name: 'target_daily_minutes', label: 'Daily minutes', keyboardType: 'numeric', placeholder: 'Minutes per day' },
        ]}
        submitLabel="Save goal"
        close={close}
        onSubmit={async (vals) => {
          await learn.createGoal({
            goal: vals.goal ?? '',
            deadline: vals.deadline ?? '',
            course: vals.course || undefined,
            target_daily_minutes: vals.target_daily_minutes ? Number(vals.target_daily_minutes) : undefined,
          });
          o.toast('Learning goal saved');
          load();
        }}
      />
    ));

  const openAddResource = () => {
    if (!goal) {
      openCreateGoal();
      return;
    }
    o.sheet('Add resource', (close) => (
      <FormSheetBody
        fields={[
          { name: 'title', label: 'Resource title', required: true, placeholder: 'Book, link or lecture title' },
          { name: 'url', label: 'URL', placeholder: 'Optional web link' },
        ]}
        submitLabel="Add resource"
        close={close}
        onSubmit={async (vals) => {
          await learn.addGoalResource(goal.id, {
            title: vals.title ?? '',
            url: vals.url || undefined,
          });
          o.toast('Resource added');
          load();
        }}
      />
    ));
  };

  const handleReplan = async () => {
    if (!goal) {
      openCreateGoal();
      return;
    }
    try {
      await learn.replanGoal(goal.id);
      o.toast('Goal re-planned');
      load();
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const daysLeft =
    goal?.days_left != null
      ? String(goal.days_left)
      : goal?.deadline != null
        ? String(Math.max(0, Math.ceil((new Date(goal.deadline).getTime() - nowMs) / 86400000)))
        : '—';

  const prog = goal?.progress;
  const milestones = goal?.plan?.milestones ?? [];
  const resources = goal?.resources ?? [];

  return (
    <AgScreen
      bg="learn-goal-lamp"
      tab="today"
      backTo="/learn"
      headline={['Learning', 'goal.']}
      ctaLabel="Re-plan missed tasks"
      onCtaPress={handleReplan}
    >
      <PillTray
        items={[
          { label: 'Overview', selected: tab === 'overview', onPress: () => setTab('overview') },
          { label: 'Tasks', selected: tab === 'tasks', onPress: () => setTab('tasks') },
          { label: 'Resources', selected: tab === 'res', onPress: () => setTab('res') },
          { label: 'Timeline', selected: tab === 'time', onPress: () => setTab('time') },
        ]}
      />

      <AgCard>
        <AgRow
          first
          icon="target"
          title={goal?.goal || goal?.title || 'Study goal'}
          sub={`Deadline ${goal?.deadline ? friendlyValue(String(goal.deadline), false) : 'not set'} · Pace ${goal?.target_daily_minutes ? `${goal.target_daily_minutes} min/day` : (prog?.pace || '—')} · Days left ${daysLeft}`}
          onPress={openCreateGoal}
        />
      </AgCard>

      <MetricsCard
        items={[
          { label: 'Progress', value: prog?.completion_pct != null ? `${Math.round(prog.completion_pct)}%` : '—' },
          { label: 'Milestones', value: String(prog?.total_tasks ?? milestones.length) },
          { label: 'Done', value: String(prog?.completed_tasks ?? 0) },
          { label: 'Overdue', value: String(prog?.overdue_tasks ?? 0) },
        ]}
      />

      <AgCard title="Today's study tasks">
        {milestones.length > 0 ? (
          milestones.slice(0, 5).map((m, idx) => (
            <AgRow
              key={`${m.title ?? idx}-${idx}`}
              first={idx === 0}
              icon="checkbox"
              title={m.title || `Milestone ${idx + 1}`}
              sub={`${m.date || 'Scheduled'} · ${m.status || 'open'}`}
              chev
              onPress={() => router.navigate('/tasks' as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="checkbox"
            title="No tasks yet"
            sub="Tasks from your goal plan show here"
            chev
            onPress={() => router.navigate('/tasks' as never)}
          />
        )}
      </AgCard>

      <AgCard title="Resources and timeline">
        {resources.length > 0 ? (
          resources.map((r, idx) => (
            <AgRow
              key={`${r.title ?? idx}-${idx}`}
              first={idx === 0}
              icon="book"
              title={r.title || 'Resource'}
              sub={r.url || r.kind || 'Study resource'}
              chev
              onPress={() => router.navigate('/learn/materials' as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="book"
            title="No resources yet"
            sub="Add a book, document, website or video"
            chev
            onPress={() => router.navigate('/learn/materials' as never)}
          />
        )}
        <AgRow
          icon="caption"
          title="Transcript"
          sub="Turn a lecture or video into notes"
          chev
          onPress={() => router.navigate('/learn/student-helpers' as never)}
        />
        <AgRow
          icon="cal"
          title="Milestone timeline"
          sub="Schedule and linked resources"
          chev
          onPress={() => router.navigate('/learn/exam-plan' as never)}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Add resource', onPress: openAddResource },
          { label: 'Summarize', onPress: () => router.navigate('/learn/student-helpers' as never) },
          { label: 'Make flashcards', onPress: () => router.navigate('/learn/decks' as never) },
          { label: 'Ask STEER', onPress: () => router.navigate('/steer' as never) },
        ]}
      />
    </AgScreen>
  );
}
