// matches screens-final/N27-Take-quiz.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { EducationQuizQuestion } from '@/api/learn';
import { setLastQuizResult } from '@/lib/ag-learn-state';
import {
  AgCard,
  AgIcon,
  AgRow,
  AgScreen,
  FieldsCard,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C } from '@/ui';

export default function TakeQuizScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { learn } = useSteerApis();
  const o = useOverlay();

  const [title, setTitle] = useState('Quiz');
  const [questions, setQuestions] = useState<EducationQuizQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<number[]>([]);  // questions to come back to before handing in
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void learn
      .getQuiz(id)
      .then((q) => {
        if (cancelled) return;
        setLoadErr(null);
        if (q.title) setTitle(q.title);
        if (q.questions && q.questions.length > 0) setQuestions(q.questions);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadErr(describeDataError(e).message);
      });
    return () => {
      cancelled = true;
    };
  }, [id, learn]);

  const current = questions[idx];
  const opts = current?.options && current.options.length > 0 ? current.options : null;

  const submit = async () => {
    if (!questions.length || !id) {
      o.toast('Generate a quiz from Materials first');
      return;
    }
    const answerMap: Record<string, string> = {};
    questions.forEach((q, i) => {
      answerMap[q.id ?? String(i)] = picks[i] ?? '';
    });
    try {
      const res = await learn.markQuiz(id, answerMap);
      setLastQuizResult(res);
      router.navigate(`/learn/quiz/${encodeURIComponent(id)}/results` as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-pages-wave"
      backTo="/learn"
      headline={['Take a quiz', 'and review.']}
      sub={loadErr ?? undefined}
      ctaLabel="Submit answers"
      onCtaPress={submit}
    >
      <AgCard>
        <AgRow
          first
          icon="clock"
          title={title}
          sub={
            questions.length > 0
              ? `Question ${idx + 1} of ${questions.length} · ${Object.values(picks).filter((v) => v.trim()).length} answered${flagged.length ? ` · ${flagged.length} flagged` : ''}`
              : loadErr ? loadErr : 'Loading questions…'
          }
        />
      </AgCard>

      <AgCard title="Question">
        <AgRow
          first
          icon="help"
          title={current?.prompt || current?.question || (loadErr ? 'Could not load this quiz' : 'Loading…')}
          sub={current ? `${flagged.includes(idx) ? 'Flagged · ' : ''}${opts ? 'Choose the best answer' : 'Type your answer below'}` : undefined}
        />
      </AgCard>

      {opts ? (
        <AgCard title="Answer options">
          {opts.map((opt, i) => {
            const picked = picks[idx] === opt;
            return (
              <AgRow
                key={`${i}-${opt}`}
                first={i === 0}
                icon={picked ? 'checkc' : 'checkbox'}
                title={opt}
                chev
                right={
                  picked ? (
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        backgroundColor: C.ink,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AgIcon name="check" size={14} color="#fff" />
                    </View>
                  ) : null
                }
                onPress={() => setPicks((prev) => ({ ...prev, [idx]: opt }))}
              />
            );
          })}
        </AgCard>
      ) : (
        <FieldsCard
          title="Your answer"
          cols={1}
          fields={[
            {
              name: 'answer',
              label: 'Response',
              placeholder: 'Type your answer',
              value: picks[idx] ?? '',
              onChangeText: (txt) => setPicks((prev) => ({ ...prev, [idx]: txt })),
            },
          ]}
        />
      )}

      <PillTray
        items={[
          { label: 'Previous', onPress: () => setIdx((i) => Math.max(0, i - 1)) },
          { label: flagged.includes(idx) ? 'Unflag' : 'Flag for review', selected: flagged.includes(idx),
            onPress: () => setFlagged((f) => (f.includes(idx) ? f.filter((x) => x !== idx) : [...f, idx])) },
          ...(flagged.some((x) => x !== idx) ? [{ label: 'Next flagged', onPress: () => setIdx(flagged.find((x) => x > idx) ?? flagged.find((x) => x !== idx) ?? idx) }] : []),
          {
            label: 'Next question',
            onPress: () => setIdx((i) => (questions.length > 0 ? Math.min(questions.length - 1, i + 1) : i)),
          },
        ]}
      />
    </AgScreen>
  );
}
