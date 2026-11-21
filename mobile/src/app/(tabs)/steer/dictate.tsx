/* S17 Dictate - matches screens-final/S17-Dictate.jpg (light, as approved). The phone's own speech typing writes
   into the transcript; the person edits it and Done puts it in the STEER box. Nothing is sent from here. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Chip, Chips, GoButton, Headline, Page, Row, Screen, StTop, TipTarget, color as C, font, TypingInput } from '@/ui';

type Recog = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

export default function Dictate() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<[string, string]>(['Listening…', 'Your words appear here.']);
  const mod = useRef<Recog | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true; const subs: { remove(): void }[] = [];
    import('expo-speech-recognition').then(async ({ ExpoSpeechRecognitionModule: m }) => {
      if (!alive) return; mod.current = m;
      const p = await m.requestPermissionsAsync();
      if (!p.granted) return setStatus(['Microphone is off', 'Allow the microphone to dictate, or type instead.']);
      let base = '';
      subs.push(m.addListener('result', (e: { results: { transcript: string }[]; isFinal: boolean }) => {
        const t = e.results[0]?.transcript ?? ''; if (e.isFinal) { base = (base + ' ' + t).trim(); setText(base); } else setText((base + ' ' + t).trim());
      }));
      subs.push(m.addListener('end', () => alive && setStatus(['Paused', 'Tap Done to use the text, or keep editing.'])));
      subs.push(m.addListener('error', () => alive && setStatus(["Couldn't hear you", 'Speech typing stopped. Type instead, or try again.'])));
      m.start({ lang: 'en-US', interimResults: true, continuous: true });
    }).catch(() => setStatus(["Dictation isn't available here", 'Type your words instead.']));
    return () => { alive = false; subs.forEach((s) => s.remove()); try { mod.current?.stop(); } catch { /* already stopped */ } };
  }, []));
  return (
    <Screen bg="horizon-motion-field" nav={false} dock={<GoButton label="Done" onPress={() => router.replace({ pathname: '/steer', params: { prefill: text.trim() } } as never)} />}>
      <StTop close backTo="/steer" />
      <Page>
        <Headline lines={[['Dictate', 'k'], ['your words.', 'g']]} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, height: 90, marginTop: 26 }} accessible={false}>
          {[0.3, 0.5, 0.7, 0.45, 0.9, 0.55, 0.35, 0.6, 0.4].map((h, k) => <View key={k} style={{ width: 5, borderRadius: 3, height: 14 + 46 * h, backgroundColor: k === 4 ? C.orange : C.ink }} />)}
        </View>
        <Card><Row first icon="mic" title={status[0]} sub={status[1]} /></Card>
        <Card>
          <TipTarget tip={{ key: 'S17:text', title: 'Fix it before it goes', text: 'Edit the words here, then tap Done to use them.' }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>Transcript</Text>
            <TypingInput value={text} onChangeText={setText} multiline placeholder="Start speaking to add text." placeholderTextColor={C.ink3} accessibilityLabel="Transcript"
              style={{ minHeight: 80, fontFamily: font.body, fontSize: 15, lineHeight: 22, color: C.ink, textAlignVertical: 'top', paddingVertical: 6 }} />
          </TipTarget>
        </Card>
        <Card><Chips><Chip label="Cancel" onPress={() => router.back()} /></Chips></Card>
      </Page>
    </Screen>
  );
}
