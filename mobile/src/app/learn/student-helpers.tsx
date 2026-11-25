// matches screens-final/S68-Student-helpers.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { StudyDeck } from '@/api/learn';
import { AgCard, AgIcon, AgRow, AgScreen, type AgIconName, useSteerApis } from '@/lib/ag-ui';
import { Glass, Icon, color as C, font } from '@/ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const STUDENT_TILES: { icon: AgIconName; title: string; sub: string; href: string }[] = [
  { icon: 'book', title: 'Explain a topic', sub: 'Get clear, simple explanations.', href: '/tools/edu_textbook_tutor' },
  { icon: 'listcheck', title: 'Solve step by step', sub: 'Work through problems with guided steps.', href: '/tools/edu_stem_solve' },
  { icon: 'layers', title: 'Make flashcards', sub: 'Turn key ideas into quick-review cards.', href: '/learn/decks' },
  { icon: 'checkc', title: 'Quiz me', sub: 'Test your understanding with tailored questions.', href: '/learn/materials' },
  { icon: 'cal', title: 'Plan revision', sub: 'Build a focused, realistic study plan.', href: '/learn/exam-plan' },
  { icon: 'doc', title: 'Summarize notes', sub: 'Get concise, structured summaries.', href: '/tools/edu_lecture_capture' },
];

export default function StudentHelpersScreen() {
  const { learn } = useSteerApis();
  const [decks, setDecks] = useState<StudyDeck[]>([]);

  useEffect(() => {
    let cancelled = false;
    void learn
      .listDecks()
      .then((list) => {
        if (!cancelled) setDecks(list.slice(0, 3));
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [learn]);

  const rows: (typeof STUDENT_TILES)[] = [];
  for (let i = 0; i < STUDENT_TILES.length; i += 2) rows.push(STUDENT_TILES.slice(i, i + 2));

  return (
    <AgScreen
      bg="learn-pages-wave"
      backTo="/learn"
      headline={['Student', 'helpers.']}
      sub="Study smarter with focused tools."
      ctaLabel="Ask STEER"
      onCtaPress={() => router.navigate('/steer' as never)}
    >
      <View style={{ width: 42, height: 3, borderRadius: 2, backgroundColor: C.orange, marginTop: -4, marginBottom: 2 }} />

      <View style={{ gap: 8 }}>
        {rows.map((pair, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: 8 }}>
            {pair.map((tile) => (
              <Pressable
                key={tile.title}
                onPress={() => router.navigate(tile.href as never)}
                accessibilityRole="button"
                accessibilityLabel={tile.title}
                style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}
              >
                <Glass strong radius={18} style={{ padding: 12, minHeight: 112 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: 'rgba(255,255,255,0.84)',
                      }}
                    >
                      <AgIcon name={tile.icon} size={18} />
                    </View>
                    <Icon name="chev" size={16} color={C.ink3} />
                  </View>
                  <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.ink, marginTop: 8 }}>{tile.title}</Text>
                  <Text style={{ fontFamily: font.body, fontSize: 12, lineHeight: 16, color: C.ink3, marginTop: 3 }}>
                    {tile.sub}
                  </Text>
                </Glass>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <AgCard title="Recent activity">
        {decks.length > 0 ? (
          decks.map((d, idx) => (
            <AgRow
              key={d.id}
              first={idx === 0}
              icon="book"
              title={d.title}
              sub={d.subject || 'Study deck'}
              chev
              onPress={() => router.navigate('/learn/review' as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="book"
            title="No recent study activity"
            sub="Completed decks, quizzes and summaries appear here."
          />
        )}
      </AgCard>
    </AgScreen>
  );
}
