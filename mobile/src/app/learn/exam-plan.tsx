// matches screens-final/S36-Exam-plan.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { StudyPlan } from '@/api/learn';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { friendlyValue } from '@/ui/DatePick';

export default function ExamPlanScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [subject, setSubject] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [tab, setTab] = useState<'sched' | 'weak'>('sched');
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [nowMs] = useState(() => Date.now());

  const loadPlans = useCallback(() => {
    void learn.listStudyPlans().then(setPlans).catch(reportLoadError);
  }, [learn]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const parsedMs = targetDate.trim() ? new Date(targetDate.trim()).getTime() : NaN;
  const daysRem = Number.isFinite(parsedMs)
    ? `${Math.max(0, Math.ceil((parsedMs - nowMs) / 86400000))} day(s)`
    : '—';

  const handleGenerate = async () => {
    if (!subject.trim() || !targetDate.trim()) {
      o.toast('Enter a subject and target date');
      return;
    }
    try {
      await learn.createStudyPlan({ exam_name: subject.trim(), exam_date: targetDate.trim() });
      o.toast('Revision plan generated');
      loadPlans();
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-goal-lamp"
      tab="today"
      backTo="/learn"
      headline={['Exam', 'revision plan.']}
      ctaLabel="Generate revision plan"
      onCtaPress={() => void handleGenerate()}
    >
      <FieldsCard
        title="Exam target"
        fields={[
          { name: 'sub', label: 'Subject', placeholder: 'Choose subject', value: subject, onChangeText: setSubject },
          { name: 'dt', label: 'Target date', placeholder: 'Choose date', value: targetDate, onChangeText: setTargetDate },
        ]}
      />

      <AgCard>
        <AgRow first icon="cal" title="Days remaining" sub={daysRem} />
      </AgCard>

      <PillTray
        items={[
          { label: 'Schedule', selected: tab === 'sched', onPress: () => setTab('sched') },
          { label: 'Weak topics', selected: tab === 'weak', onPress: () => setTab('weak') },
        ]}
      />

      <AgCard title="Revision schedule">
        {plans.length > 0 ? (
          plans.map((p, idx) => (
            <AgRow
              key={p.id}
              first={idx === 0}
              icon="cal"
              title={p.exam_name || 'Revision plan'}
              sub={`${friendlyValue(p.exam_date, false) || 'No date'} · ${p.daily_minutes ? `${p.daily_minutes} min/day` : 'Active'}`}
            />
          ))
        ) : (
          <AgRow first icon="cal" title="No revision plan yet" sub="Tap the button below and STEER plans your revision up to the exam." />
        )}
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="book"
          title="No weak topics yet"
          sub="Topics appear after a quiz review."
        />
      </AgCard>

      <PillTray
        items={[
          {
            label: 'Add revision slots to calendar',
            onPress: () => router.navigate('/plan/calendar' as never),
          },
        ]}
      />
    </AgScreen>
  );
}
