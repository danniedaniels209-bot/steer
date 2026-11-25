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
import { pickAndUploadFiles, uploadSummary } from '@/features/files/upload';


export default function LearningMaterialsScreen() {
  const { make, learn } = useSteerApis();
  const o = useOverlay();
  const [reload, setReload] = useState(0);
  const [uploading, setUploading] = useState(false);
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
  }, [make, reload]);

  const upload = async () => {
    if (uploading) return;
    setUploading(true);
    try {
      const r = await pickAndUploadFiles();
      if (r) { o.toast(uploadSummary(r)); setReload((n) => n + 1); }
    } catch (e) {
      o.toast(describeDataError(e).message);
    } finally {
      setUploading(false);
    }
  };
  const addMaterial = () => o.sheet('Add material', (close) => (
    <AgCard>
      <AgRow first icon="upload" title="Upload files" sub="PDF, Word, PowerPoint, text or photos. You can pick several." chev
        onPress={() => { close(); void upload(); }} />
      <AgRow icon="pen" title="Write notes" sub="Type or paste your own notes" chev
        onPress={() => { close(); router.navigate('/learn/material/new' as never); }} />
    </AgCard>
  ));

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
      ctaLabel={uploading ? 'Uploading…' : 'Add material'}
      onCtaPress={addMaterial}
    >
      <AgCard>
        <AgRow first icon="upload" title={uploading ? 'Uploading your files…' : 'Upload files'}
          sub="PDF, Word, PowerPoint, text or photos. STEER reads them so you can make quizzes and flashcards."
          chev onPress={() => void upload()} />
      </AgCard>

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
              sub="Upload a PDF or Word file, or write notes, like 'WAEC Biology Chapter 3 - Cell Division'."
              right={<SmallButton label="Add material" tone="dark" onPress={addMaterial} />}
              onPress={addMaterial}
            />
          </AgCard>
          <PillTray
            items={[
              { label: 'Practice', onPress: () => router.navigate('/learn/review' as never) },
              { label: 'Share', onPress: () => router.navigate('/learn/share' as never) },
              { label: 'Make quiz', onPress: addMaterial },
            ]}
          />
        </View>
      )}
    </AgScreen>
  );
}
