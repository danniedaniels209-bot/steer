// Learn: ONE screen for everything to do with studying and teaching. Ask STEER at the top, today's study at a
// glance, then every education action one tap away (study, create, teach, share). Background: learn-pages-wave.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { LearningGoal, StudyCard, StudyDeck, StudyPlan } from '@/api/learn';
import { AgCard, AgRow, AgScreen, FormSheetBody, MetricsCard, useOverlay, useSteerApis } from '@/lib/ag-ui';
import { Chip, Field, Glass, SmallButton, TipTarget, color as C, font, type IconName } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';

type Item = { icon: IconName; title: string; sub?: string; go?: string; run?: () => void };
const STARTERS = ['Quiz me on ', 'Explain ', 'Make flashcards about ', 'Summarize my notes on ', 'Plan my revision for '];
const day = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
const daysUntil = (iso: string, now: number) => Math.ceil((new Date(iso).getTime() - now) / 86400000);

export default function LearnScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [reloadKey] = useReloadKey();  // STEER adding cards, goals or plans shows up here by itself
  const [nowMs] = useState(() => Date.now());
  const [decks, setDecks] = useState<StudyDeck[]>([]);
  const [cards, setCards] = useState<StudyCard[]>([]);
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [ask, setAsk] = useState('');

  const loadAll = useCallback(() => {
    void Promise.all([learn.listDecks(), learn.listCards(), learn.listStudyPlans().catch(() => []), learn.listGoals().catch(() => [])])
      .then(([dk, cd, pl, gl]) => { setDecks(dk); setCards(cd); setPlans(pl); setGoals(gl); setState('ok'); })
      .catch(() => setState('error'));
  }, [learn]);
  useEffect(() => { loadAll(); }, [loadAll, reloadKey]);

  const due = cards.filter((c) => !c.due_at || new Date(c.due_at).getTime() <= nowMs).length;
  const nextExam = plans.filter((p) => p.exam_date && daysUntil(p.exam_date, nowMs) >= 0)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date))[0];
  const goal = goals[0];
  const ok = state === 'ok';

  const send = () => {
    const q = ask.trim();
    if (!q) { o.toast('Type what you want to learn or do'); return; }
    setAsk('');
    router.push({ pathname: '/steer/chat', params: { q } } as never);
  };
  const newDeck = () => o.sheet('New flashcard deck', (close) => (
    <FormSheetBody close={close} submitLabel="Create deck" fields={[
      { name: 'title', label: 'Deck name', required: true, placeholder: 'Biology: cells' },
      { name: 'subject', label: 'Subject', placeholder: 'Course or subject' },
      { name: 'exam_date', label: 'Exam date', placeholder: 'Choose a date (optional)', kind: 'date' },
    ]} onSubmit={async (v) => {
      await learn.createDeck({ title: v.title ?? '', subject: v.subject || undefined, exam_date: v.exam_date || undefined });
      o.toast('Deck created');
      loadAll();
    }} />
  ));

  const sections: { title: string; items: Item[] }[] = [
    { title: 'Study', items: [
      { icon: 'book', title: 'Review flashcards', sub: ok ? (due ? `${due} due now` : 'Nothing due right now') : undefined, go: '/learn/review' },
      { icon: 'layers', title: 'My flashcard decks', sub: ok ? `${decks.length} deck${decks.length === 1 ? '' : 's'} · ${cards.length} cards` : undefined, go: '/learn/decks' },
      { icon: 'checkc', title: 'Quizzes', sub: 'Make a quiz from your notes and practise', go: '/learn/materials' },
      { icon: 'cal', title: 'Exam revision plan', sub: nextExam ? `${nextExam.exam_name} · ${day(nextExam.exam_date)}` : 'Plan daily revision before an exam', go: '/learn/exam-plan' },
      { icon: 'target', title: 'Learning goal', sub: goal ? (goal.title || goal.goal) : 'Set a goal and get a step-by-step plan', go: '/learn/goal' },
      { icon: 'spark', title: 'Explain a topic', sub: 'Clear, simple explanations', go: '/tools/edu_textbook_tutor' },
      { icon: 'listcheck', title: 'Solve step by step', sub: 'Maths, science and other problems', go: '/tools/edu_stem_solve' },
      { icon: 'doc', title: 'Summarize a lecture or notes', go: '/tools/edu_lecture_capture' },
    ] },
    { title: 'Create', items: [
      { icon: 'plus', title: 'New flashcard deck', run: newDeck },
      { icon: 'folder', title: 'Notes and materials', sub: 'Your notes; make flashcards or quizzes from them', go: '/learn/materials' },
      { icon: 'pen', title: 'Write new notes', go: '/learn/material/new' },
    ] },
    { title: 'Teach', items: [
      { icon: 'pen', title: 'Lesson planner', sub: 'Plan a lesson and export it', go: '/learn/teacher-helpers' },
      { icon: 'listnum', title: 'Worksheets', sub: 'Different levels for one class', go: '/tools/edu_worksheet' },
      { icon: 'listcheck', title: 'Marking and rubrics', go: '/tools/edu_marking_draft' },
      { icon: 'clock', title: 'Assignment planner', sub: 'Work back from the due date', go: '/tools/edu_assignment_plan' },
      { icon: 'table', title: 'Gradebook', go: '/learn/gradebook' },
      { icon: 'play', title: 'Run a live quiz', sub: 'Your class answers on their phones', go: '/learn/live-host' },
    ] },
    { title: 'Share', items: [
      { icon: 'share', title: 'Share a study pack', sub: 'With a link or a code', go: '/learn/share' },
      { icon: 'userc', title: 'Join with a code', sub: 'A class, live quiz or shared pack', go: '/learn/join' },
    ] },
  ];

  return (
    <AgScreen bg="learn-pages-wave" tab="today" backTo="/" headline={['Learn', 'everything here.']}>
      <TipTarget tip={{ key: 'learn-ask', title: 'Ask STEER', text: 'Type anything you want to learn or do. STEER does it and opens the right page.' }}>
        <Glass strong radius={22} style={{ padding: 14, gap: 10 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>What do you want to learn or do?</Text>
          <Field value={ask} onChange={setAsk} placeholder="e.g. Quiz me on photosynthesis" icon="spark" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {STARTERS.map((s) => <Chip key={s} label={s.trim()} onPress={() => setAsk(s)} />)}
          </View>
          <SmallButton label="Ask STEER" icon="send" tone="dark" onPress={send} />
        </Glass>
      </TipTarget>

      <MetricsCard items={[
        { label: 'Due now', value: ok ? String(due) : '—' },
        { label: 'Decks', value: ok ? String(decks.length) : '—' },
        { label: 'Next exam', value: ok ? (nextExam ? `${daysUntil(nextExam.exam_date, nowMs)}d` : 'None') : '—' },
      ]} />

      {state === 'error' ? (
        <AgCard><AgRow first icon="alert" title="Could not load your study details" sub="Tap to try again" onPress={loadAll} /></AgCard>
      ) : null}
      {ok && due > 0 ? (
        <AgCard><AgRow first icon="book" title={`Review ${due} card${due === 1 ? '' : 's'} now`} sub="A few minutes keeps them fresh" onPress={() => router.navigate('/learn/review' as never)} chev /></AgCard>
      ) : null}

      {sections.map((sec) => (
        <AgCard key={sec.title} title={sec.title}>
          {sec.items.map((it, i) => (
            <AgRow key={it.title} first={i === 0} icon={it.icon} title={it.title} sub={it.sub} chev
              onPress={it.run ?? (() => router.navigate(it.go as never))} />
          ))}
        </AgCard>
      ))}
    </AgScreen>
  );
}
