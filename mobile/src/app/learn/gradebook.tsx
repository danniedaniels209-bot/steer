// matches screens-final/S83-Gradebook.jpg
import { useEffect, useState } from 'react';
import type { GradebookEntry } from '@/api/learn';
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

export default function GradebookScreen() {
  const { learn, make } = useSteerApis();
  const o = useOverlay();
  const [className, setClassName] = useState('');
  const [entries, setEntries] = useState<GradebookEntry[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void learn
      .getGradebook(className.trim() || undefined)
      .then((list) => {
        if (!cancelled) setEntries(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [learn, className, reloadKey]);

  const openLogEntry = () => {
    o.sheet('Record gradebook entry', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Save entry"
        fields={[
          { name: 'class_name', label: 'Class name', required: true, placeholder: 'Class or course', defaultValue: className },
          { name: 'student_name', label: 'Student identifier', required: true, placeholder: 'Student name or ID' },
          { name: 'assessment', label: 'Assessment', required: true, placeholder: 'Assignment or exam title' },
          { name: 'score', label: 'Score', required: true, keyboardType: 'decimal-pad', placeholder: 'Marks earned' },
          { name: 'max_score', label: 'Max score', keyboardType: 'decimal-pad', placeholder: 'Out of' },
        ]}
        onSubmit={async (vals) => {
          await learn.recordGrade({
            class_name: vals.class_name?.trim(),
            student_name: (vals.student_name ?? '').trim(),
            assessment: (vals.assessment ?? '').trim(),
            score: Number(vals.score ?? 0),
            max_score: vals.max_score ? Number(vals.max_score) : undefined,
          });
          o.toast('Gradebook entry saved');
          if (vals.class_name?.trim()) setClassName(vals.class_name.trim());
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  const openParentDraft = () => {
    o.sheet('Draft parent update', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Draft message"
        fields={[
          { name: 'student_name', label: 'Student identifier', required: true, placeholder: 'Student ID' },
          { name: 'note', label: 'Progress note', required: true, placeholder: 'Write factual update' },
        ]}
        onSubmit={async (vals) => {
          o.confirm({
            title: 'Draft parent message?',
            note: 'Creates a draft for review before anything is sent.',
            lines: [
              ['Student', (vals.student_name ?? '').trim()],
              ['Note', (vals.note ?? '').trim().slice(0, 60)],
            ],
            confirm: 'Draft message',
            onConfirm: async () => {
              await learn.draftParentMessage({
                student_name: (vals.student_name ?? '').trim(),
                note: (vals.note ?? '').trim(),
              });
              return 'Parent update drafted';
            },
          });
        }}
      />
    ));
  };

  const exportGradebook = async () => {
    try {
      const rows = [
        ['Student', 'Assessment', 'Score', 'Max'],
        ...entries.map((e) => [e.student_name, e.assessment, String(e.score), String(e.max_score ?? '')]),
      ];
      await make.createGeneratedSpreadsheet({
        title: className.trim() || 'Gradebook',
        sheets: [{ name: 'Grades', headers: ['Student', 'Assessment', 'Score', 'Max'], rows: rows.slice(1) }],
      });
      o.toast('Gradebook exported to Files');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const releaseGrades = () => {
    const cls = className.trim();
    if (!cls) {
      o.toast('Enter a class name first');
      return;
    }
    o.confirm({
      title: 'Release marked grades?',
      note: 'This shares marked grades with the selected class.',
      lines: [['Class', cls]],
      confirm: 'Release grades',
      onConfirm: async () => {
        await learn.releaseGrades({ class_name: cls }, true);
        return 'Grades released';
      },
    });
  };

  const lowEntries = entries.filter((e) => (e.max_score ? e.score / e.max_score < 0.5 : e.score < 50));

  return (
    <AgScreen
      bg="learn-auditorium-mist"
      backTo="/learn"
      headline={['Gradebook', 'for your class.']}
      ctaLabel="Release marked grades"
      onCtaPress={releaseGrades}
    >
      <FieldsCard
        title="Class"
        cols={1}
        fields={[
          {
            name: 'class_name',
            label: 'Class or course',
            placeholder: 'Choose class',
            value: className,
            onChangeText: setClassName,
          },
        ]}
      />

      <AgCard title="Roster">
        {entries.length > 0 ? (
          entries.map((e, idx) => (
            <AgRow
              key={`${e.student_name}-${e.assessment}-${idx}`}
              first={idx === 0}
              icon="userc"
              title={e.student_name}
              sub={`${e.assessment} · ${e.score}${e.max_score ? ` / ${e.max_score}` : ''}`}
              chev
              onPress={openLogEntry}
            />
          ))
        ) : (
          <>
            <AgRow first icon="userc" title="Student" sub="Attendance — · Average grade —" chev onPress={openLogEntry} />
            <AgRow icon="tasks" title="Assignment scores" sub="No grades yet" chev onPress={openLogEntry} />
          </>
        )}
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="flag"
          title="Students needing support"
          sub={lowEntries.length > 0 ? `${lowEntries.length} flagged below 50%` : 'No alerts'}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Draft parent update', onPress: openParentDraft },
          { label: 'Export gradebook', onPress: () => void exportGradebook() },
        ]}
      />
    </AgScreen>
  );
}
