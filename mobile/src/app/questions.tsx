/* S78 Questions - matches screens-final/S78-Questions.jpg. Real: GET /v1/questions, POST answer; "Not now" moves on. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DataView, Glass, GoButton, Headline, Page, Screen, Sub, TipTarget, TitleTop, call, color as C, font, type, useEngine, useOverlay, TypingInput } from '@/ui';

type Question = { id: string; question: string; context?: string | null; options?: string[] };

export default function Questions() {
  const o = useOverlay();
  const [i, setI] = useState(0);
  const [pick, setPick] = useState('');
  const [own, setOwn] = useState('');
  const d = useEngine((api) => api.request<{ questions: Question[] }>('/v1/questions?status=pending&limit=50').then((r) => r.questions));
  const list = d.state === 'ok' ? d.data : [];
  const q = list[i % Math.max(1, list.length)];
  const answer = () => {
    const a = own.trim() || pick;
    if (!q) return;
    if (!a) return o.toast('Choose or type an answer');
    call((api) => api.request(`/v1/questions/${q.id}/answer`, { method: 'POST', body: { answer: a } })).then(() => { o.toast('Answered. STEER carries on'); setPick(''); setOwn(''); d.reload(); }).catch((e: Error) => o.toast(e.message));
  };
  return (
    <Screen bg="approvals" nav={false} mistTop dock={q ? <View><GoButton label="Answer" onPress={answer} />
      <Pressable onPress={() => (list.length > 1 ? setI(i + 1) : router.back())} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink, textDecorationLine: 'underline' }}>Not now</Text></Pressable></View> : undefined}>
      <TitleTop title="Questions" />
      <Page>
        <Headline lines={[['A few things', 'k'], ['need your answer.', 'g']]} size="l" />
        <Sub>Answer now or leave them for later.</Sub>
        <DataView load={d} reload={d.reload} what="questions" empty={{ icon: 'check', title: 'Nothing to answer', text: 'When STEER needs something from you to carry on, it asks here.' }}>
          {() => q ? (
            <TipTarget tip={{ key: 'S78:card', title: 'Answer in your words', text: 'Pick an option or type your own. STEER carries on from there.' }}>
              <Glass strong radius={24} style={{ padding: 18, marginTop: 22 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>STEER is waiting{list.length > 1 ? ` · ${(i % list.length) + 1} of ${list.length}` : ''}</Text>
                <Text style={{ fontFamily: font.head, fontSize: 24, lineHeight: 29, color: C.ink, marginTop: 8 }}>{q.question}</Text>
                {q.context ? <Text style={[type.body, { marginTop: 6 }]}>{q.context}</Text> : null}
                {q.options?.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
                    {q.options.map((v) => (
                      <Pressable key={v} onPress={() => setPick(v)} accessibilityRole="button" accessibilityState={{ selected: pick === v }}
                        style={{ flexGrow: 1, minHeight: 52, borderRadius: 16, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pick === v ? C.ink : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' }}>
                        <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: pick === v ? '#fff' : C.ink }}>{v}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <TypingInput value={own} onChangeText={setOwn} placeholder="Type your own answer" placeholderTextColor={C.ink3} accessibilityLabel="Your own answer"
                  style={{ minHeight: 50, marginTop: 12, borderRadius: 14, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', fontFamily: font.body, fontSize: 16, color: C.ink }} />
              </Glass>
            </TipTarget>
          ) : null}
        </DataView>
      </Page>
    </Screen>
  );
}
