// matches screens-final/N28-Quiz-results.jpg
import { router } from 'expo-router';
import { getLastQuizResult } from '@/lib/ag-learn-state';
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

export default function QuizResultsScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const res = getLastQuizResult();

  const scoreStr =
    res?.correct != null && res?.total != null
      ? `${res.correct}/${res.total}`
      : res?.score_pct != null
        ? `${Math.round(res.score_pct)}%`
        : '—';
  const gradeStr =
    res?.score_pct != null
      ? res.score_pct >= 80
        ? 'A'
        : res.score_pct >= 65
          ? 'B'
          : res.score_pct >= 50
            ? 'C'
            : 'D'
      : '—';
  const masteryStr = res?.score_pct != null ? `${Math.round(res.score_pct)}%` : '—';

  const createDeck = () => {
    o.sheet('Create study deck', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Create deck"
        fields={[{ name: 'title', label: 'Deck title', required: true, placeholder: 'Deck name from quiz topics' }]}
        onSubmit={async (vals) => {
          await learn.createDeck({ title: (vals.title ?? '').trim() });
          o.toast('Study deck created');
          router.navigate('/learn/decks' as never);
        }}
      />
    ));
  };

  return (
    <AgScreen
      bg="learn-auditorium-mist"
      backTo="/learn"
      headline={['Quiz results', 'and review.']}
      ctaLabel="Create study deck"
      onCtaPress={createDeck}
    >
      <MetricsCard
        items={[
          { label: 'Score', value: scoreStr },
          { label: 'Grade', value: gradeStr },
          { label: 'Mastery', value: masteryStr },
        ]}
      />

      <AgCard>
        <AgRow
          first
          icon="listcheck"
          title="Question review"
          sub={res ? 'Quiz marked and ready for review.' : 'Student answer, correct answer and explanation appear here.'}
        />
      </AgCard>

      <AgCard title="Topics to revisit">
        <AgRow
          first
          icon="book"
          title="Weak topics"
          sub={res?.weak_topics && res.weak_topics.length > 0 ? res.weak_topics.join(' · ') : 'No results yet'}
          chev
          onPress={() => router.navigate('/learn/review' as never)}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Practice again', onPress: () => router.navigate('/learn/review' as never) },
          { label: 'Record grade in gradebook', onPress: () => router.navigate('/learn/gradebook' as never) },
        ]}
      />
    </AgScreen>
  );
}
