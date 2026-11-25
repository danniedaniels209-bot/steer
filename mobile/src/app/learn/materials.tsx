// matches screens-final/N25-Learning-materials.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { LibraryDocument } from '@/api/make';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton, ago } from '@/ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const FILTERS = ['All', 'Decks', 'Quizzes', 'Worksheets', 'Lesson plans'] as const;

export default function LearningMaterialsScreen() {
  const { make, learn } = useSteerApis();
  const o = useOverlay();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [docs, setDocs] = useState<LibraryDocument[]>([]);

  useEffect(() => {
    let cancelled = false;
    void make
      .listDocuments()
      .then((list) => {
        if (!cancelled) setDocs(list);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [make]);

  const makeQuizFromDoc = async (docId: string, title?: string) => {
    try {
      const q = await learn.createQuiz({
        title: title || 'Study quiz',
        document_id: docId,
        num_questions: 5,
      });
      if (q.id) router.navigate(`/learn/quiz/${encodeURIComponent(q.id)}` as never);
      else o.toast('Quiz created');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-auditorium-mist"
      backTo="/learn"
      headline={['Learning', 'materials.']}
      ctaLabel="Create new material"
      onCtaPress={() => router.navigate('/learn/material/new' as never)}
    >
      <PillTray
        items={FILTERS.map((f) => ({
          label: f,
          selected: filter === f,
          onPress: () => setFilter(f),
        }))}
      />

      {docs.length > 0 ? (
        docs.map((d) => (
          <View key={d.id} style={{ gap: 6 }}>
            <AgCard>
              <AgRow
                first
                icon="doc"
                title={d.filename || d.title || d.id}
                sub={`${d.mime_type || 'Document'}${d.created_at ? ` · ${ago(d.created_at)}` : ''}`}
                onPress={() => router.navigate(`/learn/material/${encodeURIComponent(d.id)}` as never)}
              />
            </AgCard>
            <PillTray
              items={[
                { label: 'Practice', onPress: () => router.navigate('/learn/review' as never) },
                { label: 'Share', onPress: () => router.navigate('/learn/share' as never) },
                { label: 'Edit', onPress: () => router.navigate(`/learn/material/${encodeURIComponent(d.id)}` as never) },
                { label: 'Make quiz', onPress: () => void makeQuizFromDoc(d.id, d.filename || d.title) },
              ]}
            />
          </View>
        ))
      ) : (
        <View style={{ gap: 6 }}>
          <AgCard>
            <AgRow
              first
              icon="layers"
              title="No learning materials yet"
              sub="Add your first study notes, like 'WAEC Biology Chapter 3 - Cell Division'."
              right={<SmallButton label="Add material" tone="dark" onPress={() => router.navigate('/learn/material/new' as never)} />}
              onPress={() => router.navigate('/learn/material/new' as never)}
            />
          </AgCard>
          <PillTray
            items={[
              { label: 'Practice', onPress: () => router.navigate('/learn/review' as never) },
              { label: 'Share', onPress: () => router.navigate('/learn/share' as never) },
              { label: 'Export PDF', disabled: true, onPress: () => {} },
              { label: 'Make quiz', onPress: () => router.navigate('/learn/material/new' as never) },
            ]}
          />
        </View>
      )}
    </AgScreen>
  );
}
