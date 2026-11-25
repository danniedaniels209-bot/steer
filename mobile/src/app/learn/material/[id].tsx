// matches screens-final/N26-Learning-material-editor.jpg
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

export default function LearningMaterialEditorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { make, learn } = useSteerApis();
  const o = useOverlay();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    if (!id || id === 'new') return;
    let cancelled = false;
    void make
      .getDocument(id)
      .then((doc) => {
        if (cancelled) return;
        setTitle(doc.filename || doc.title || '');
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [id, make]);

  const addItem = () => {
    o.sheet('Add question or note item', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Add item"
        fields={[{ name: 'text', label: 'Item text', required: true, placeholder: 'Write question or study note' }]}
        onSubmit={(vals) => {
          const t = (vals.text ?? '').trim();
          if (t) setItems((prev) => [...prev, t]);
        }}
      />
    ));
  };

  const exportPdf = async () => {
    const t = title.trim();
    if (!t) {
      o.toast('Enter a material title first');
      return;
    }
    try {
      await learn.exportLessonDocument(t, 'pdf', items.join('\n\n') || t);
      o.toast('PDF exported to Files');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const makeQuiz = async () => {
    const t = title.trim();
    if (!t) {
      o.toast('Enter a material title first');
      return;
    }
    try {
      // the server builds questions from subject + notes (it has no "topic" field, so that was dropped and the
      // material's own text was never sent: quizzes came out generic)
      const q = await learn.createQuiz({
        title: t,
        subject: subject.trim() || undefined,
        notes: items.join('\n\n').trim() || undefined,
        num_questions: 5,
      });
      if (q.id) router.navigate(`/learn/quiz/${encodeURIComponent(q.id)}` as never);
      else o.toast('Quiz created');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const saveMaterial = async () => {
    const filename = title.trim();
    if (!filename) {
      o.toast('Enter a title');
      return;
    }
    const content = [subject.trim(), grade.trim(), ...items].filter(Boolean).join('\n') || filename;
    try {
      await make.createDocumentRecord({ filename, content });
      o.toast('Material saved');
      router.navigate('/learn/materials' as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-goal-lamp"
      backTo="/learn/materials"
      headline={['Learning material', 'editor.']}
      ctaLabel="Save material"
      onCtaPress={() => void saveMaterial()}
    >
      <FieldsCard
        title="Material"
        cols={2}
        fields={[
          { name: 'title', label: 'Title', placeholder: 'Material', value: title, onChangeText: setTitle },
          { name: 'subject', label: 'Subject', placeholder: 'Choose subject', value: subject, onChangeText: setSubject },
          { name: 'grade', label: 'Grade level', placeholder: 'Choose level', value: grade, onChangeText: setGrade },
        ]}
      />

      <PillTray
        items={[
          { label: 'Edit', selected: mode === 'edit', onPress: () => setMode('edit') },
          { label: 'Preview as student', selected: mode === 'preview', onPress: () => setMode('preview') },
        ]}
      />

      <AgCard title="Items">
        {items.length > 0 ? (
          items.map((txt, idx) => (
            <AgRow
              key={`${idx}-${txt.slice(0, 12)}`}
              first={idx === 0}
              icon="grid"
              title={mode === 'preview' ? `Question ${idx + 1}` : `Item ${idx + 1}`}
              sub={txt}
            />
          ))
        ) : (
          <AgRow first icon="grid" title="Question" sub="Drag to reorder" chev onPress={addItem} />
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Add item', onPress: addItem },
          {
            label: 'Edit item',
            onPress: () => o.toast(items.length ? 'Tap Add item to append revisions' : 'Add an item first'),
          },
          {
            label: 'Delete item',
            onPress: () => {
              if (!items.length) {
                o.toast('No items to remove');
                return;
              }
              setItems((prev) => prev.slice(0, -1));
              o.toast('Last item removed');
            },
          },
        ]}
      />

      <PillTray
        title="More actions"
        items={[
          { label: 'Share', onPress: () => router.navigate('/learn/share' as never) },
          { label: 'Send nearby', onPress: () => router.navigate('/nearby/share' as never) },
          { label: 'Export PDF', onPress: () => void exportPdf() },
          { label: 'Ask STEER', onPress: () => router.navigate('/steer' as never) },
        ]}
      />

      <PillTray
        items={[
          { label: 'Make quiz', onPress: () => void makeQuiz() },
          { label: 'Make worksheet', onPress: () => router.navigate(`/learn/worksheet/${encodeURIComponent(id || 'new')}` as never) },
        ]}
      />
    </AgScreen>
  );
}
