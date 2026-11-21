/* S13 Briefing - matches screens-final/S13-Briefing.jpg. Real: GET /v1/briefing/latest (404 = none yet),
   POST /v1/briefing/generate, read aloud with the phone's own voice. */
import * as Speech from 'expo-speech';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Briefing } from '@/api/types';
import { Card, Glass, Headline, Icon, IconButton, Lift, Page, Row, Screen, Skeleton, TipTarget, TitleTop, call, color as C, font, knobGradient, naira, type, useOverlay } from '@/ui';

type Snap = { tasks_due?: unknown[]; pending_approvals?: unknown[]; extra_sections?: Record<string, unknown> };
const count = (a: unknown): string => Array.isArray(a) ? String(a.length) : a && typeof a === 'object' && Array.isArray((a as { items?: unknown[] }).items) ? String((a as { items: unknown[] }).items.length) : '–';

export default function BriefingScreen() {
  const o = useOverlay();
  const [b, setB] = useState<Briefing | null | 'loading' | 'offline'>('loading');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    call((api) => api.latestBriefing()).then(setB).catch((e: Error) => setB(/not found|404/i.test(e.message) ? null : 'offline'));
  }, []);
  useFocusEffect(load);
  useFocusEffect(useCallback(() => () => { Speech.stop(); }, []));
  const brief = b && typeof b === 'object' ? b : null;
  const snap = (brief?.snapshot ?? {}) as Snap, x = (snap.extra_sections ?? {}) as Record<string, { spent_cents?: number; summary?: string; text?: string } | unknown[] | undefined>;
  const fin = x.finance ?? x.money, w = x.weather;
  const money = fin && !Array.isArray(fin) && typeof fin.spent_cents === 'number' ? naira(fin.spent_cents) : '₦0';
  const weather = w && !Array.isArray(w) ? (w.summary || w.text || '–') : '–';
  return (
    <Screen bg="plan-skylight-horizon" mistTop
      dock={
        <TipTarget tip={{ key: 'S13:regen', title: 'Fresh briefing', text: 'Made again from your latest tasks, money and alerts.' }}>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityState={{ busy }} onPress={() => { setBusy(true);
            call((api) => api.request('/v1/briefing/generate', { method: 'POST', body: { kind: 'morning', notify: false } })).then(() => { o.toast('Briefing updated'); load(); }).catch((e: Error) => o.toast(e.message)).finally(() => setBusy(false)); }}>
            <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingLeft: 20, paddingRight: 8 }}>
              <Icon name="refresh" />
              <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>{busy ? 'Making your briefing…' : 'Regenerate briefing'}</Text>
              <LinearGradient colors={knobGradient} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow" color="#fff" size={18} /></LinearGradient>
            </Glass>
          </Pressable>
        </TipTarget>
      }>
      <TitleTop title="Briefing" backTo="/" right={<>
        <TipTarget tip={{ key: 'S13:say', title: 'Listen instead', text: 'STEER can read your briefing aloud.' }}>
          <IconButton icon="sound" label="Read aloud" onPress={() => brief?.summary ? Speech.speak(brief.summary) : o.toast('No briefing to read yet')} />
        </TipTarget>
        <IconButton icon="dots" label="More" onPress={() => o.sheet('Briefing', (close) => <View style={{ marginTop: 12 }}>
          <Row first icon="history" title="Past briefings" sub="Every briefing STEER made" onPress={() => { close(); router.push('/briefing/history' as never); }} />
          <Row icon="cal" title="When it arrives" sub="Set the time in Routines" onPress={() => { close(); router.push('/me/routines' as never); }} />
        </View>)} />
      </>} />
      <Page>
        <Pressable onPress={() => router.push('/briefing/history' as never)} accessibilityRole="link" style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink, textDecorationLine: 'underline' }}>History</Text>
        </Pressable>
        <Headline lines={[['A clear view.', 'k'], ['Before you move.', 'g']]} size="l" />
        {b === 'loading' ? <Skeleton /> : (
          <>
            <Lift i={1}>
              <Glass strong radius={24} style={{ padding: 18, paddingBottom: 26, marginTop: 20 }}>
                <Text style={{ fontFamily: font.head, fontSize: 21, color: C.ink }}>{b === 'offline' ? 'Not connected to STEER' : brief?.title || 'Your day is open'}</Text>
                <Text style={[type.body, { marginTop: 6 }]}>{b === 'offline' ? 'Connect to see your briefing. Nothing here is made up.' : brief?.summary || "Add plans, tasks or events when you're ready."}</Text>
                <LinearGradient colors={['rgba(255,91,18,0)', C.orange, '#FFE3C8', 'rgba(255,91,18,0)']} locations={[0, 0.45, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 10, height: 3, opacity: 0.85 }} />
              </Glass>
            </Lift>
            <Lift i={2}>
              <Card>
                <Row first icon="cal" title="Events" value={count(x.calendar ?? x.events)} onPress={() => router.push('/plan/calendar' as never)} />
                <Row icon="tasks" title="Tasks" value={count(snap.tasks_due)} onPress={() => router.push('/tasks' as never)} />
                <Row icon="wallet" title="Money" value={money} onPress={() => router.push('/money' as never)} />
                <Row icon="hour" title="Waiting" value={count(snap.pending_approvals)} onPress={() => router.push('/approvals' as never)} />
                <Row icon="cloud" title="Weather" value={String(weather).slice(0, 18)} onPress={() => router.push('/find' as never)} />
              </Card>
            </Lift>
          </>
        )}
      </Page>
    </Screen>
  );
}
