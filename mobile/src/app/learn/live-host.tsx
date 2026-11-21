// matches screens-final/S37-Teacher-live-quiz.jpg
import { useState } from 'react';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

export default function TeacherLiveQuizScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [pin, setPin] = useState('');
  const [tab, setTab] = useState<'q' | 'r' | 't' | 'l'>('q');

  const handleNext = () => {
    if (pin) {
      o.toast('Moved to next question');
      return;
    }
    o.sheet('Start live quiz room', (close) => (
      <FormSheetBody
        fields={[{ name: 'title', label: 'Quiz title', required: true, placeholder: 'Enter quiz title' }]}
        submitLabel="Open room"
        close={close}
        onSubmit={async (vals) => {
          const res = await learn.createShare({ kind: 'quiz', title: vals.title ?? '' });
          setPin(res.code || res.id || '');
          o.toast('Live room ready');
        }}
      />
    ));
  };

  const handleEnd = () => {
    if (!pin) {
      o.toast('No active room');
      return;
    }
    o.confirm({
      title: 'End live quiz?',
      note: 'Students will no longer be able to submit answers.',
      lines: [['Room PIN', pin]],
      confirm: 'End session',
      onConfirm: () => {
        setPin('');
        return 'Session ended';
      },
    });
  };

  return (
    <AgScreen
      bg="learn-auditorium-mist"
      tab="today"
      backTo="/learn"
      headline={['Host a', 'live quiz.']}
      ctaLabel="Next question"
      onCtaPress={handleNext}
    >
      <AgCard>
        <AgRow first icon="key" title={`Room PIN ${pin || '—'}`} sub="0 students joined" />
      </AgCard>

      <PillTray
        items={[
          { label: 'Question', selected: tab === 'q', onPress: () => setTab('q') },
          { label: 'Responses', selected: tab === 'r', onPress: () => setTab('r') },
          { label: 'Topics', selected: tab === 't', onPress: () => setTab('t') },
          { label: 'Leaderboard', selected: tab === 'l', onPress: () => setTab('l') },
        ]}
      />

      <AgCard title="Active question">
        <AgRow first icon="help" title="Question prompt" sub="Options A / B / C · Timer —" chev />
        <AgRow icon="chart" title="Responses" sub="No responses yet" value="0" />
      </AgCard>

      <AgCard title="Class results">
        <AgRow first icon="chart" title="Response distribution" sub="No answers yet" chev />
        <AgRow icon="grid" title="Weak topics" sub="No data yet" chev />
        <AgRow icon="listnum" title="Leaderboard" sub="Student · Score — · Class accuracy —" chev />
      </AgCard>

      <PillTray
        items={[
          { label: 'Reveal answers', onPress: () => o.toast(pin ? 'Answers revealed' : 'Start a live room first') },
          { label: 'End session', onPress: handleEnd },
          { label: 'Export results', onPress: () => o.toast(pin ? 'Exporting results' : 'No session results to export yet') },
        ]}
      />
    </AgScreen>
  );
}
