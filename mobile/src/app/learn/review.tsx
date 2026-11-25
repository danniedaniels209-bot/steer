// matches screens-final/S35-Review.jpg
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import type { StudyCard } from '@/api/learn';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const RATINGS = [
  [0, 'Blackout'],
  [1, 'Wrong'],
  [2, 'Hard'],
  [3, 'Good'],
  [4, 'Easy'],
  [5, 'Perfect'],
] as const;

export default function FlashcardReviewScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [cards, setCards] = useState<StudyCard[]>([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const [goodCount, setGoodCount] = useState(0);
  const [nextInterval, setNextInterval] = useState('—');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void learn.listCards().then(setCards).catch(reportLoadError);
  }, [learn]);

  const active = cards[idx] ?? null;

  const speakCard = () => {
    if (!active) {
      o.toast('No active flashcard to read');
      return;
    }
    const text = (revealed ? active.back : active.front).slice(0, 3800);
    try {
      Speech.stop();
      Speech.speak(text);
    } catch {
      o.toast('Speech unavailable on this device');
    }
  };

  const rateCard = async (quality: number) => {
    if (submitting) return;
    if (!active) {
      o.toast('Add cards in Study decks first');
      return;
    }
    setSubmitting(true);
    try {
      const res = await learn.reviewCard(active.id, quality);
      setDoneCount((d) => d + 1);
      if (quality >= 3) setGoodCount((g) => g + 1);
      const interval = res.interval_days ?? res.next_interval_days;
      setNextInterval(interval != null ? `${interval} day(s)` : 'Scheduled');
      setIdx((i) => i + 1);
      setRevealed(false);
    } catch (e) {
      o.toast(describeDataError(e).message);
    } finally {
      setSubmitting(false);
    }
  };

  const progressText = active
    ? `Card ${idx + 1} of ${cards.length} · Progress ${Math.round((idx / cards.length) * 100)}%`
    : cards.length > 0
      ? `Card ${cards.length} of ${cards.length} · Progress 100%`
      : 'Card — of — · Progress —';

  return (
    <AgScreen
      bg="learn-pages-wave"
      tab="today"
      backTo="/learn"
      headline={['Review', 'your cards.']}
      ctaLabel="Finish review"
      onCtaPress={() => router.navigate('/learn' as never)}
    >
      <AgCard>
        <AgRow first icon="layers" title="Study deck" sub={progressText} />
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="book"
          title={active ? active.front : cards.length > 0 ? 'Session complete' : 'Flashcard'}
          sub={
            active
              ? revealed
                ? active.back
                : 'Tap to reveal the answer.'
              : cards.length > 0
                ? 'All due cards reviewed.'
                : 'Tap to reveal the answer.'
          }
          onPress={() => {
            if (active) setRevealed((r) => !r);
          }}
        />
      </AgCard>

      <PillTray items={[{ label: 'Play pronunciation', onPress: speakCard }]} />

      <PillTray
        title="How well did you remember?"
        items={RATINGS.map(([q, label]) => ({
          label,
          onPress: () => void rateCard(q),
        }))}
      />

      <AgCard title="Session summary">
        <AgRow first icon="clock" title="Next interval" sub={nextInterval} />
        <AgRow
          icon="checkc"
          title="Cards mastered"
          sub={
            doneCount > 0
              ? `${goodCount} · Accuracy ${Math.round((goodCount / doneCount) * 100)}%`
              : '0 · Accuracy —'
          }
          chev
        />
      </AgCard>
    </AgScreen>
  );
}
