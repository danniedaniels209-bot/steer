/* Chat with STEER (the user's black-with-orange-glow chat). Real: POST /v1/agent/run with the conversation so far;
   shows every tool step STEER took, and a "Waiting for your OK" card that opens Decisions when something must be approved. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chatMemory as memory } from '@/steer/chatMemory';
import { clearFinished, runSteer, useLiveRun } from '@/steer/liveRun';
import { Orb } from '@/ui/Orb';
import { DrawTick, RowIn } from '@/ui/Animations';
import { GoButton, Icon, Row, Screen, font, humanize, useOverlay, TypingInput } from '@/ui';

export default function SteerChat() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const ins = useSafeAreaInsets();
  const o = useOverlay();
  const live = useLiveRun();
  const turns = memory.turns;
  const busy = live.busy;
  const steps = live.steps.map((s) => s.label);
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance | null>(null);
  const sent = useRef(false);
  const shown = useRef(true);
  useEffect(() => () => { shown.current = false; }, []);
  /* Shrink to the floating circle; STEER keeps working. */
  const minimize = () => { if (router.canGoBack()) router.back(); else router.replace('/' as never); };
  const send = (t: string) => {
    const goal = t.trim(); if (!goal || busy) return;
    setText('');
    // when STEER starts changing something, the chat shrinks to the circle and the page opens so you watch it happen
    void runSteer(goal, (page) => { if (shown.current) { shown.current = false; router.replace(page as never); } });
  };
  useEffect(() => { clearFinished(); }, []);
  useEffect(() => { if (q && !sent.current) { sent.current = true; send(q); } }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, [turns.length, busy, steps.length]);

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
          <Pressable onPress={minimize} accessibilityRole="button" accessibilityLabel="Minimize to the STEER circle" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
            <Icon name="down" size={18} color="#fff" /><Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: '#fff' }}>{busy ? 'Minimize (keeps working)' : 'Minimize'}</Text>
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
                  {steps.length ? steps[steps.length - 1] : 'STEER is working…'}
                </Text>
                {steps.slice(0, -1).slice(-3).map((step, k) => (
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
