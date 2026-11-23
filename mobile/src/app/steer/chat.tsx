/* Chat with STEER (the user's black-with-orange-glow chat). Real: POST /v1/agent/run with the conversation so far;
   shows every tool step STEER took, and a "Waiting for your OK" card that opens Decisions when something must be approved. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { fetch as streamingFetch } from 'expo/fetch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AgentResult } from '@/api/types';
import type { AgentStreamEvent } from '@/api/client';
import { chatMemory as memory, type Turn } from '@/steer/chatMemory';
import { Orb } from '@/ui/Orb';
import { DrawTick, RowIn } from '@/ui/Animations';
import { GoButton, Icon, Row, Screen, call, font, humanize, useOverlay, TypingInput } from '@/ui';

export default function SteerChat() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const ins = useSafeAreaInsets();
  const o = useOverlay();
  const [turns, setTurns] = useState<Turn[]>(memory.turns);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<string[]>([]);  // what STEER is doing right now, step by step
  const scroll = useRef<ScrollViewInstance | null>(null);
  const sent = useRef(false);
  const send = async (t: string) => {
    const goal = t.trim(); if (!goal || busy) return;
    setBusy(true); setText('');
    const next = [...memory.turns, { you: goal }]; memory.turns = next; setTurns(next);
    let turn: Turn;
    try {
      setLive([]);
      const steps: Record<number, string> = {};
      const onEvent = (ev: AgentStreamEvent) => {
        if (!ev.call || (ev.type !== 'tool_call.started' && ev.type !== 'tool_call.finished')) return;
        const label = ev.call.live ?? ev.call.friendly ?? humanize(String(ev.call.title ?? ev.call.tool));
        steps[ev.call.i] = ev.type === 'tool_call.started' ? `${label}…` : `${ev.call.friendly ?? label}`;
        setLive(Object.keys(steps).map(Number).sort((a, b) => a - b).map((k) => steps[k]!));
      };
      // phones need expo's fetch to read the answer as it streams; browsers stream with their own fetch
      const r = await call((api) => api.runStream(goal, memory.history.slice(-20), onEvent,
        Platform.OS === 'web' ? undefined : (streamingFetch as unknown as typeof fetch)) as Promise<AgentResult>);
      const out = (r.output ?? '').trim() || (r.needs_input && r.question ? r.question.question : 'Done.');
      memory.history = [...memory.history, { role: 'user', content: goal }, { role: 'assistant', content: out }];
      turn = { you: goal, reply: out, approvals: r.approvals.length,
        steps: r.tool_calls.map((c) => ({ name: String(c.friendly ?? humanize(String(c.tool ?? c.name ?? 'step'))), status: String(c.status ?? 'done') })) };
    } catch (e) { turn = { you: goal, error: (e as Error).message }; }
    memory.turns = [...memory.turns.slice(0, -1), turn]; setTurns(memory.turns); setBusy(false);
  };
  useEffect(() => { if (q && !sent.current) { sent.current = true; void send(q); } }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, [turns, busy]);

  const bubbleS = (children: React.ReactNode) => (
    <View style={{ flexDirection: 'row', gap: 10, maxWidth: '92%' }}>
      <View style={{ marginTop: 4 }}><Orb size={32} /></View>
      <View style={{ flexShrink: 1, borderRadius: 20, borderBottomLeftRadius: 6, paddingVertical: 13, paddingHorizontal: 17, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)' }}>{children}</View>
    </View>
  );
  return (
    <Screen chat nav={false} scroll={false}>
      <KeyboardAvoidingView behavior={undefined} style={{ flex: 1 }}>
        <View style={{ alignItems: 'center', paddingTop: 10 }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
            <Icon name="close" size={18} color="#fff" /><Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: '#fff' }}>Close chat</Text>
          </Pressable>
        </View>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {!turns.length ? bubbleS(<Text style={{ fontFamily: font.body, fontSize: 16, lineHeight: 23, color: '#fff' }}>What would you like to get done?</Text>) : null}
          {turns.map((t, i) => (
            <RowIn key={i}><View style={{ gap: 10 }}>
              <View style={{ alignSelf: 'flex-end', maxWidth: '82%', borderRadius: 22, borderBottomRightRadius: 6, paddingVertical: 13, paddingHorizontal: 17, backgroundColor: '#E8600F' }}>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 16, lineHeight: 22, color: '#fff' }}>{t.you}</Text>
              </View>
              {t.steps?.length ? (
                <View style={{ marginLeft: 42, gap: 6 }}>
                  {t.steps.map((s, k) => {
                    const ok = ['done', 'executed', 'ok', 'success', 'completed'].includes(s.status);
                    return (
                      <RowIn key={k} index={k}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
                          <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? 'rgba(255,91,18,0.9)' : 'rgba(255,255,255,0.14)' }}>
                            {ok ? <DrawTick size={14} color="#fff" /> : <Icon name={s.status === 'needs_approval' ? 'alert' : 'dots'} size={12} color="#fff" />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: font.bodyMedium, fontSize: 13.5, color: 'rgba(255,255,255,0.9)' }}>{s.name}</Text>
                            <Text style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.7)' }}>{s.status === 'needs_approval' ? 'Waiting for your OK' : humanize(s.status)}</Text>
                          </View>
                        </View>
                      </RowIn>
                    );
                  })}
                </View>
              ) : null}
              {t.reply || t.error ? bubbleS(<Text style={{ fontFamily: font.body, fontSize: 16, lineHeight: 23, color: '#fff' }}>{t.reply ?? t.error}</Text>) : null}
              {t.approvals ? (
                <View style={{ marginLeft: 42, borderRadius: 20, padding: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
                  <Text style={{ fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 1, color: 'rgba(255,255,255,0.62)' }}>WAITING FOR YOUR OK</Text>
                  <Text style={{ fontFamily: font.body, fontSize: 15, color: '#fff', marginTop: 6 }}>{t.approvals === 1 ? 'One action is' : `${t.approvals} actions are`} waiting. Nothing leaves STEER until you approve.</Text>
                  <View style={{ marginTop: 12 }}><GoButton light label="Review" sub="See exactly what will be sent" onPress={() => router.push('/approvals' as never)} /></View>
                </View>
              ) : null}
            </View></RowIn>
          ))}
          {busy ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Orb size={32} thinking />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontFamily: font.body, fontStyle: 'italic', fontSize: 15, color: 'rgba(255,255,255,0.62)' }} accessibilityLiveRegion="polite">
                  {live.length ? live[live.length - 1] : 'STEER is working…'}
                </Text>
                {live.slice(0, -1).slice(-3).map((step, k) => (
                  <Text key={k} style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.45)' }}>{step}</Text>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 58, marginHorizontal: 20, marginBottom: ins.bottom + 10, borderRadius: 999, paddingLeft: 8, paddingRight: 8, backgroundColor: 'rgba(20,10,8,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
          <Pressable onPress={() => o.sheet('Add to your message', (close) => <View style={{ marginTop: 12 }}>
              <Row first icon="camera" title="Scan a document" sub="Receipt, bill or any page" onPress={() => { close(); router.push('/scans' as never); }} />
              <Row icon="cursor" title="Dictate" sub="Speak, then edit the words" onPress={() => { close(); router.push('/steer/dictate' as never); }} />
              <Row icon="doc" title="Your documents" sub="Pick a file to talk about" onPress={() => { close(); router.push('/docs' as never); }} />
            </View>)} accessibilityRole="button" accessibilityLabel="Attach" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="clip" color="#fff" />
          </Pressable>
          <TypingInput value={text} onChangeText={setText} onSubmitEditing={() => send(text)} placeholder="Ask STEER anything" placeholderTextColor="rgba(255,255,255,0.55)" accessibilityLabel="Message STEER"
            returnKeyType="send" style={{ flex: 1, minHeight: 48, fontFamily: font.body, fontSize: 17, color: '#fff' }} />
          <Pressable onPress={() => (text.trim() ? send(text) : router.push('/steer/voice' as never))} accessibilityRole="button" accessibilityLabel={text.trim() ? 'Send' : 'Talk'} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={text.trim() ? 'up' : 'mic'} color="#fff" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
