// matches screens-final/N11-Document-detail.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
import { ago, color as C, font } from '@/ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

export default function DocumentDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { make, learn } = useSteerApis();
  const o = useOverlay();

  const [doc, setDoc] = useState<LibraryDocument | null>(null);

  useEffect(() => {
    if (!id || id === 'new') return;
    let cancelled = false;
    void make
      .getDocument(id)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [id, make]);

  const makeQuiz = async () => {
    if (!doc) {
      o.toast('Open a saved document first');
      return;
    }
    try {
      const q = await learn.createQuiz({
        title: doc.filename || 'Quiz',
        document_id: doc.id,
        num_questions: 5,
      });
      if (q.id) router.navigate(`/learn/quiz/${encodeURIComponent(q.id)}` as never);
      else o.toast('Quiz created');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const shareLink = () => {
    o.confirm({
      title: 'Share document link?',
      note: 'This leaves STEER.',
      lines: [['Document', doc ? doc.filename || doc.id : 'None']],
      confirm: 'Share',
      onConfirm: () => {
        router.navigate('/learn/share' as never);
      },
    });
  };

  const exportDoc = async (format: 'docx' | 'pdf') => {
    try {
      const text = id && id !== 'new' ? await make.getDocumentText(id).catch(() => '') : '';
      await make.createGeneratedDocument({
        title: doc?.filename || 'Document',
        format,
        markdown: text.trim() || doc?.filename || 'Document',
      });
      o.toast(`Exported ${format.toUpperCase()} to Files`);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const deleteFile = () => {
    if (!doc) {
      o.toast('No saved document loaded');
      return;
    }
    o.confirm({
      title: 'Delete file?',
      note: 'Permanently deletes this document.',
      lines: [['Document', doc.filename || doc.id]],
      confirm: 'Delete',
      onConfirm: async () => {
        await make.deleteDocumentRecord(doc.id);
        router.navigate('/docs' as never);
        return 'File deleted';
      },
    });
  };

  return (
    <AgScreen
      bg="corp-invoice-folio"
      backTo="/docs"
      headline={['Document', 'preview.']}
      ctaLabel="Summarize key takeaways"
      onCtaPress={() => router.navigate('/steer' as never)}
    >
      <AgCard>
        <AgRow
          first
          icon="doc"
          title={doc?.filename || doc?.title || 'Document'}
          sub={doc ? `${doc.mime_type || 'Document'} · Chunks ${doc.chunk_count ?? '—'}` : 'PDF · Size — · Licence —'}
          right={
            <Pressable
              onPress={() => o.toast('Open Library to upload an updated file')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Edit title"
              style={{
                minHeight: 48,
                minWidth: 48,
                paddingHorizontal: 12,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.78)',
                borderWidth: 1,
                borderColor: 'rgba(0,0,0,0.1)',
              }}
            >
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: C.ink }}>Edit title</Text>
            </Pressable>
          }
        />
      </AgCard>

      <AgCard>
        <View
          style={{
            backgroundColor: 'rgba(255,255,255,0.94)',
            borderRadius: 14,
            paddingHorizontal: 16,
            paddingVertical: 14,
            maxWidth: 240,
            width: '100%',
            alignSelf: 'center',
            marginVertical: 4,
          }}
        >
          <Text style={{ fontFamily: font.headBold, fontSize: 13.5, color: C.ink }}>Document preview</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: C.ink3, marginTop: 3 }}>
            {doc ? `Saved ${doc.created_at ? ago(doc.created_at) : 'in library'}` : 'No page selected'}
          </Text>
          <View style={{ height: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: 12, width: '85%' }} />
          <View style={{ height: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: 7, width: '96%' }} />
          <View style={{ height: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: 7, width: '68%' }} />
        </View>
      </AgCard>

      <PillTray
        title="Study tools"
        items={[
          { label: 'Make flashcards', onPress: () => router.navigate('/learn/decks' as never) },
          { label: 'Make a quiz', onPress: () => void makeQuiz() },
        ]}
      />

      <PillTray
        title="Share and export"
        items={[
          { label: 'Share link', onPress: shareLink },
          { label: 'Send nearby', onPress: () => router.navigate('/nearby/share' as never) },
          { label: 'Export Word', onPress: () => void exportDoc('docx') },
          { label: 'Export PDF', onPress: () => void exportDoc('pdf') },
        ]}
      />

      <PillTray
        items={[
          { label: 'Open in external app', disabled: true, onPress: () => {} },
          { label: 'Delete file', onPress: deleteFile },
        ]}
      />
    </AgScreen>
  );
}
