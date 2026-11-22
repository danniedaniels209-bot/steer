// matches screens-final/S34-Study-decks.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { StudyCard, StudyDeck } from '@/api/learn';
import { HubTiles } from '@/features/hubs/HubTiles';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { TipTarget } from '@/ui';

export default function LearnRootScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [decks, setDecks] = useState<StudyDeck[]>([]);
  const [cards, setCards] = useState<StudyCard[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [nowMs] = useState(() => Date.now());

  const loadAll = useCallback(() => {
    void Promise.all([
      learn.listDecks(),
      learn.listCards(),
    ]).then(([dk, cd]) => {
      setDecks(dk);
      setCards(cd);
      setLoadState('ok');
    }).catch(() => setLoadState('error'));
  }, [learn]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const dueCount = cards.filter((c) => !c.due_at || new Date(c.due_at).getTime() <= nowMs).length;

  const openCreateDeck = () =>
    o.sheet('Create study deck', (close) => (
      <FormSheetBody
        fields={[
          { name: 'title', label: 'Deck title', required: true, placeholder: 'Topic or deck title' },
          { name: 'subject', label: 'Subject', placeholder: 'Course or subject' },
          { name: 'exam_date', label: 'Exam date (YYYY-MM-DD)', placeholder: 'Choose date' },
        ]}
        submitLabel="Create deck"
        close={close}
        onSubmit={async (vals) => {
          await learn.createDeck({
            title: vals.title ?? '',
            subject: vals.subject || undefined,
            exam_date: vals.exam_date || undefined,
          });
          o.toast('Study deck created');
          loadAll();
        }}
      />
    ));

  return (
    <AgScreen
      bg="learn-pages-wave"
      tab="today"
      backTo="/"
      headline={['Study', 'decks.']}
    >
      <HubTiles items={[
        { icon: 'book', label: 'Review cards', onPress: () => router.navigate('/learn/review' as never) },
        { icon: 'layers', label: 'My decks', onPress: () => router.navigate('/learn/decks' as never) },
        { icon: 'cal', label: 'Exam plan', onPress: () => router.navigate('/learn/exam-plan' as never) },
        { icon: 'folder', label: 'Materials', onPress: () => router.navigate('/learn/materials' as never) },
      ]} />

      <MetricsCard
        items={[
          { label: 'Decks', value: loadState === 'ok' ? String(decks.length) : '—' },
          { label: 'Cards', value: loadState === 'ok' ? String(cards.length) : '—' },
          { label: 'Due today', value: loadState === 'ok' ? String(dueCount) : '—' },
        ]}
      />

      {loadState === 'error' ? <AgCard><AgRow first icon="alert" title="Could not load your study details"
        sub="Tap to try again" onPress={loadAll} /></AgCard> : null}

      <TipTarget
        tip={{
          key: 's34-create',
          title: 'Build a deck',
          text: 'Create a flashcard deck or generate one from your notes.',
        }}
      >
        <AgCard title="More">
          <AgRow first icon="plus" title="Create study deck" sub="Start with your own cards" onPress={openCreateDeck} />
          <AgRow icon="spark" title="Generate deck from notes" onPress={() => router.navigate('/learn/materials' as never)} />
          <AgRow icon="userc" title="Join live study" onPress={() => router.navigate('/learn/join' as never)} />
          <AgRow icon="book" title="Student tools" onPress={() => router.navigate('/learn/student-helpers' as never)} />
          <AgRow icon="pen" title="Teacher tools" onPress={() => router.navigate('/learn/teacher-helpers' as never)} />
        </AgCard>
      </TipTarget>
    </AgScreen>
  );
}
