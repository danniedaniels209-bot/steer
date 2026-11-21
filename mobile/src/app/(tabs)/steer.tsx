/* S16 STEER AI page - matches docs/design/screens-final/S16-Chat-with-STEER.jpg (the user's orange-to-black design).
   Typing and sending opens Chat with STEER; the mic opens Voice; "/" shows shortcuts. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Orb } from '@/ui/Orb';
import { Headline, Icon, Page, Row, Screen, TipTarget, font, knobGradient, useOverlay, TypingInput } from '@/ui';

const STARTERS = ['Plan my day', 'Summarise my notes', 'Prepare tomorrow'];
const CMDS: [string, string][] = [['/code', 'Build a game, learning tool or app'], ['/tools', 'See every tool'], ['/voice', 'Talk instead'], ['/dictate', 'Speak, then edit the words'], ['/new', 'New chat'], ['/help', 'What STEER can do']];

export default function SteerAI() {
  const { prefill } = useLocalSearchParams<{ prefill?: string }>();
  const [q, setQ] = useState('');
  const o = useOverlay();
  useEffect(() => { if (prefill) setQ(prefill); }, [prefill]); // eslint-disable-line react-hooks/set-state-in-effect
  const send = (text: string) => { const t = text.trim(); if (!t) return router.push('/steer/voice' as never); setQ(''); router.push({ pathname: '/steer/chat', params: { q: t } } as never); };
  const pick = (c: string) => {
    if (c === '/voice') return router.push('/steer/voice' as never);
    if (c === '/dictate') return router.push('/steer/dictate' as never);
    if (c === '/tools') return router.push('/tools' as never);
    setQ(c + ' ');
  };
  const shown = q.startsWith('/') ? CMDS.filter(([c]) => c.startsWith(q.split(' ')[0] ?? '')) : [];
  return (
    <Screen agent>
      <KeyboardAvoidingView behavior={undefined} style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, minHeight: 64 }}>
          <Orb size={44} />
          <Text style={{ flex: 1, fontFamily: font.headBold, fontSize: 26, color: '#fff', letterSpacing: 0.3 }}>STEER</Text>
          <Pressable onPress={() => router.push('/steer/history' as never)} accessibilityRole="button" accessibilityLabel="History, past chats and jobs"
            style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' }}>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 16, color: '#fff' }}>History</Text>
          </Pressable>
        </View>
        <Page>
          <View style={{ marginTop: 24 }}><Headline lines={[['What shall we', 'w'], ['get done today?', 'w2']]} /></View>
          <TipTarget tip={{ key: 'S16:start', title: 'Start with one tap', text: 'Pick a starter, or type anything below.' }}>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 22 }}>
              {STARTERS.map((t) => (
                <Pressable key={t} onPress={() => send(t)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, minHeight: 104, borderRadius: 20, padding: 10, justifyContent: 'space-between',
                  backgroundColor: 'rgba(40,8,0,0.34)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', transform: [{ scale: pressed ? 0.96 : 1 }] })}>
                  <Icon name="spark" color="#FFB070" size={18} />
                  <Text textBreakStrategy="simple" android_hyphenationFrequency="none" style={{ fontFamily: font.bodyMedium, fontSize: 14.5, lineHeight: 18, color: '#fff' }}>{t}</Text>
                </Pressable>
              ))}
            </View>
          </TipTarget>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingVertical: 28 }}>
            <Orb size={74} />
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 17, color: '#fff' }}>Ready when you are.</Text>
          </View>
          {shown.length ? (
            <View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: 'rgba(20,4,0,0.85)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', marginBottom: 10 }}>
              {shown.map(([c, d]) => (
                <Pressable key={c} onPress={() => pick(c)} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 16, paddingVertical: 10 }}>
                  <Text style={{ fontFamily: font.bodySemi, color: '#fff' }}>{c}</Text><Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>{d}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 66, borderRadius: 999, paddingHorizontal: 8, marginBottom: 6, backgroundColor: 'rgba(30,6,0,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            <Pressable onPress={() => o.sheet('Add to your message', (close) => <View style={{ marginTop: 12 }}>
                <Row first icon="camera" title="Scan a document" sub="Receipt, bill or any page" onPress={() => { close(); router.push('/scans' as never); }} />
                <Row icon="cursor" title="Dictate" sub="Speak, then edit the words" onPress={() => { close(); router.push('/steer/dictate' as never); }} />
                <Row icon="grid" title="All tools" sub="Run any tool yourself" onPress={() => { close(); router.push('/tools' as never); }} />
              </View>)} accessibilityRole="button" accessibilityLabel="Add"
              style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' }}>
              <Icon name="plus" color="#fff" />
            </Pressable>
            <TypingInput value={q} onChangeText={setQ} onSubmitEditing={() => send(q)} placeholder="Ask STEER anything" placeholderTextColor="rgba(255,255,255,0.62)" accessibilityLabel="Message STEER"
              returnKeyType="send" style={{ flex: 1, minHeight: 48, fontFamily: font.body, fontSize: 16.5, color: '#fff' }} />
            <TipTarget tip={{ key: 'S16:mic', title: 'Talk instead', text: 'Tap the mic to speak. Type a / for shortcuts like /code.' }}>
              <Pressable onPress={() => send(q)} accessibilityRole="button" accessibilityLabel={q.trim() ? 'Send' : 'Talk to STEER'}>
                <LinearGradient colors={knobGradient} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }} style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={q.trim() ? 'up' : 'mic'} color="#fff" />
                </LinearGradient>
              </Pressable>
            </TipTarget>
          </View>
        </Page>
      </KeyboardAvoidingView>
    </Screen>
  );
}
