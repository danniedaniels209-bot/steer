/* S99 Voice - matches screens-final/S99-Voice.jpg (the user's orange-edged black with the orb).
   Uses the app's voice session: the phone's own speech typing first, the server (Groq) only when the phone can't,
   the phone's own voice for replies. One turn at a time; nothing is sent without the person speaking. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VoiceState } from '@/voice/session';
import { createNativeVoiceSession, voiceLevel } from '@/voice/native';
import { Orb } from '@/ui/Orb';
import { GoButton, Icon, Screen, engine, font, knobGradient } from '@/ui';

const WORD: Record<VoiceState['status'], string> = {
  idle: 'Tap the mic to talk', listening: 'STEER is listening…', recording: 'Recording… tap the mic when you finish', sending: 'Working on it…',
  speaking: 'STEER is speaking…', needs_text: 'Type instead', error: 'Something went wrong',
};

export default function Voice() {
  const ins = useSafeAreaInsets();
  const [st, setSt] = useState<VoiceState>({ status: 'idle' });
  const [err, setErr] = useState('');
  const sess = useRef<Awaited<ReturnType<typeof createNativeVoiceSession>> | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    engine().then((api) => createNativeVoiceSession(api)).then((s) => {
      if (!alive) { void s.dispose(); return; }
      sess.current = s; s.session.subscribe(setSt);
      s.session.start().catch((e: Error) => alive && setErr(e.message));
    }).catch((e: Error) => alive && setErr(/sign|auth/i.test(e.message) ? 'Sign in to talk to STEER.' : e.message || 'Voice is not available here.'));
    return () => { alive = false; void sess.current?.dispose(); sess.current = null; };
  }, []));
  const mic = () => {
    const s = sess.current?.session; if (!s) return;
    if (st.status === 'listening' || st.status === 'recording') void s.stopListening();
    else if (st.status === 'idle' || st.status === 'error' || st.status === 'needs_text') { setErr(''); s.start().catch((e: Error) => setErr(e.message)); }
  };
  // the orb follows the real microphone loudness while listening, and is still when you are quiet
  const [loud, setLoud] = useState(0);
  useEffect(() => voiceLevel.subscribe((v) => setLoud((p) => p * 0.5 + v * 0.5)), []);
  const hearing = st.status === 'listening' || st.status === 'recording';
  const level = hearing ? loud : st.status === 'speaking' ? 0.35 : 0;
  const r = st.result;
  return (
    <Screen chat nav={false} scroll={false}>
      <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 20 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 18, marginTop: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
          <Icon name="close" size={18} color="#fff" /><Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: '#fff' }}>Close voice</Text>
        </Pressable>
        <View style={{ marginTop: 40 }}><Orb size={196} level={level} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 40 }} accessibilityLiveRegion="polite">
          <Icon name="wheel" size={18} color="rgba(255,255,255,0.7)" />
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: 'rgba(255,255,255,0.7)' }}>{err || st.message || WORD[st.status]}</Text>
        </View>
        {r ? (
          <View style={{ marginTop: 22, alignItems: 'center', gap: 12 }}>
            <Text style={{ fontFamily: font.head, fontSize: 24, lineHeight: 31, color: '#fff', textAlign: 'center' }}>{r.heard}</Text>
            <Text style={{ fontFamily: font.body, fontSize: 17, lineHeight: 25, color: 'rgba(255,255,255,0.88)', textAlign: 'center' }}>{r.reply}</Text>
            {r.approvals.length ? <View style={{ alignSelf: 'stretch' }}><GoButton light label="Waiting for your OK" sub="Review before anything is sent" onPress={() => router.push('/approvals' as never)} /></View> : null}
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 38, marginBottom: ins.bottom + 24 }}>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Pressable onPress={() => router.replace('/steer' as never)} accessibilityRole="button" accessibilityLabel="Type instead" style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' }}><Icon name="keyboard" color="#fff" /></Pressable>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>Type</Text>
          </View>
          <View style={{ alignItems: 'center', gap: 22 }}>
            <Pressable onPress={mic} accessibilityRole="button" accessibilityLabel={st.status === 'listening' || st.status === 'recording' ? 'Finish speaking' : 'Talk'}
              style={{ width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,2,0,0.85)', borderWidth: 1, borderColor: 'rgba(255,140,60,0.35)' }}>
              <LinearGradient colors={knobGradient} style={{ width: 86, height: 86, borderRadius: 43, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={30} color="#fff" /></LinearGradient>
            </Pressable>
          </View>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Pressable onPress={() => sess.current?.session.stopListening()} accessibilityRole="button" accessibilityLabel="Send now" style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" color="#fff" /></Pressable>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>Send</Text>
          </View>
        </View>
      </View>
    </Screen>
  );
}
