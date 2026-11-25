// matches screens-final/S37-Teacher-live-quiz.jpg
// Live class room: open a room, students join with the code, and who joined plus their scores and how each
// question went refresh every few seconds from the server. Nothing here is sample data.
import { useEffect, useState } from 'react';
import { Share } from 'react-native';
import { AgCard, AgRow, AgScreen, FormSheetBody, PillTray, useOverlay, useSteerApis } from '@/lib/ag-ui';
import { call } from '@/ui';

type Live = {
  leaderboard?: { user_id: string; display_name?: string | null; score?: number | null }[];
  question_stats?: Record<string, { attempts: number; correct: number; accuracy_pct: number }>;
  weak_topic_heatmap?: Record<string, number>;
};

export default function TeacherLiveQuizScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [pin, setPin] = useState('');
  const [title, setTitle] = useState('');
  const [tab, setTab] = useState<'people' | 'questions' | 'topics'>('people');
  const [live, setLive] = useState<Live | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!pin) return;
    let stop = false;
    const poll = () => call((api) => api.request<Live>(`/v1/shares/${encodeURIComponent(pin)}/state`))
      .then((r) => { if (!stop) { setLive(r); setProblem(''); } })
      .catch((e: Error) => { if (!stop) setProblem(e.message); });
    void poll();
    const t = setInterval(() => void poll(), 5000);
    return () => { stop = true; clearInterval(t); };
  }, [pin]);

  const openRoom = () => o.sheet('Open a live room', (close) => (
    <FormSheetBody close={close} submitLabel="Open room"
      fields={[{ name: 'title', label: 'What is the class about?', required: true, placeholder: 'Year 9 fractions' }]}
      onSubmit={async (v) => {
        const res = await learn.createShare({ kind: 'quiz', title: v.title ?? '' });
        setPin(res.code || res.id || '');
        setTitle(v.title ?? '');
        o.toast('Room open. Give your class the code.');
      }} />
  ));
  const closeRoom = () => o.confirm({
    title: 'Close this room?', note: 'You stop following it here. Scores so far are kept.',
    lines: [['Room code', pin]], confirm: 'Close room',
    onConfirm: () => { setPin(''); setLive(null); setTitle(''); return 'Room closed'; },
  });

  const people = live?.leaderboard ?? [];
  const questions = Object.entries(live?.question_stats ?? {});
  const topics = Object.entries(live?.weak_topic_heatmap ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <AgScreen bg="learn-auditorium-mist" tab="today" backTo="/learn" headline={['Run a', 'live class.']}
      ctaLabel={pin ? 'Share the code' : 'Open a room'}
      onCtaPress={pin ? () => void Share.share({ message: `Join my STEER class "${title}" with code ${pin}` }) : openRoom}>
      <AgCard>
        {pin ? (
          <AgRow first icon="key" title={`Room code ${pin}`}
            sub={`${people.length} student${people.length === 1 ? '' : 's'} joined${problem ? ` · ${problem}` : ' · updates every few seconds'}`}
            onPress={closeRoom} />
        ) : (
          <AgRow first icon="key" title="No room open" sub="Open a room, then students join from Learn → Join with a code." />
        )}
      </AgCard>

      {pin ? (
        <>
          <PillTray items={[
            { label: 'Students', selected: tab === 'people', onPress: () => setTab('people') },
            { label: 'Questions', selected: tab === 'questions', onPress: () => setTab('questions') },
            { label: 'Weak topics', selected: tab === 'topics', onPress: () => setTab('topics') },
          ]} />
          {tab === 'people' ? (
            <AgCard title="Leaderboard">
              {people.length ? people.map((p, i) => (
                <AgRow key={p.user_id} first={i === 0} icon="userc" title={p.display_name || `Student ${i + 1}`}
                  value={p.score == null ? '—' : String(Math.round(p.score))} />
              )) : <AgRow first icon="userc" title="Waiting for students" sub={`They join with code ${pin}`} />}
            </AgCard>
          ) : tab === 'questions' ? (
            <AgCard title="How each question went">
              {questions.length ? questions.map(([q, st], i) => (
                <AgRow key={q} first={i === 0} icon="chart" title={`Question ${i + 1}`}
                  sub={`${st.correct} of ${st.attempts} right`} value={`${Math.round(st.accuracy_pct)}%`} />
              )) : <AgRow first icon="chart" title="No answers yet" sub="Results show here as students answer." />}
            </AgCard>
          ) : (
            <AgCard title="Weak topics">
              {topics.length ? topics.map(([t, n], i) => (
                <AgRow key={t} first={i === 0} icon="grid" title={t.charAt(0).toUpperCase() + t.slice(1)} value={`${n}`} sub="students struggling" />
              )) : <AgRow first icon="grid" title="No weak topics yet" sub="Topics students find hard show here." />}
            </AgCard>
          )}
          <AgCard><AgRow first icon="close" title="Close room" sub="Stop following this room here" onPress={closeRoom} /></AgCard>
        </>
      ) : null}
    </AgScreen>
  );
}
