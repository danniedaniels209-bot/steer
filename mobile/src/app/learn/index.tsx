// matches screens-final/S34-Study-decks.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { StudyCard, StudyDeck } from '@/api/learn';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { TipTarget } from '@/ui';

export default function LearnRootScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [decks, setDecks] = useState<StudyDeck[]>([]);
  const [cards, setCards] = useState<StudyCard[]>([]);
  const [nowMs] = useState(() => Date.now());

  const loadAll = useCallback(() => {
    void Promise.all([
      learn.listDecks().catch(() => []),
      learn.listCards().catch(() => []),
    ]).then(([dk, cd]) => {
      setDecks(dk);
      setCards(cd);
    });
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
      ctaLabel="Review cards"
      onCtaPress={() => router.navigate('/learn/review' as never)}
    >
      <MetricsCard
        items={[
          { label: 'Cards', value: String(cards.length) },
          { label: 'Due today', value: String(dueCount) },
          { label: 'Study streak', value: '0' },
        ]}
      />

      <AgCard title="Your decks">
        {decks.length > 0 ? (
          decks.map((dk, idx) => {
            const n = cards.filter((c) => c.deck_id === dk.id).length;
            return (
              <AgRow
                key={dk.id}
                first={idx === 0}
                icon="layers"
                title={dk.title || 'Study deck'}
                sub={`Subject ${dk.subject || '—'} · Exam ${dk.exam_date || '—'} · ${n} cards`}
                value={`${n} due`}
                onPress={() => router.navigate('/learn/review' as never)}
              />
            );
          })
        ) : (
          <AgRow
            first
            icon="layers"
            title="Study deck"
            sub="Subject — · Exam — · 0 cards"
            value="0 due"
            onPress={() => router.navigate('/learn/review' as never)}
          />
        )}
      </AgCard>

      <TipTarget
        tip={{
          key: 's34-create',
          title: 'Build a deck',
          text: 'Create a flashcard deck or generate one from your notes.',
        }}
      >
        <PillTray
          items={[
            { label: 'Create study deck', onPress: openCreateDeck },
            {
              label: 'Generate deck from notes',
              onPress: () => router.navigate('/learn/materials' as never),
            },
          ]}
        />
      </TipTarget>
    </AgScreen>
  );
}
