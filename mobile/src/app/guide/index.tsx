/* Learn STEER - the hub.
   Short tracks, progress that comes back, and a "Where is…?" search that jumps to the real screen and rings the
   control. Nobody has to come here: every screen also shows one short tip on its own. */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Circle, Svg } from 'react-native-svg';
import { featureForMobilePath, useFeatureFlags } from '@/features/flags';
import { PLACES } from '@/features/search/registry';
import { useAdminMode } from '@/me/adminMode';
import { Glass, Headline, Icon, Page, Row, Screen, Sub, TitleTop, TypingInput, color as C, font, type, useGuide, useOverlay } from '@/ui';
import { searchGuide, visibleTracks } from '@/features/guide/tracks';
import { isFinished, reached } from '@/features/guide/progress';
import { getGuideProgressStore, useGuideProgress } from '@/features/guide/useGuideProgress';
import { useGuideTour } from '@/features/guide/GuideTour';

export default function GuideHub() {
  const { progress, loaded } = useGuideProgress();
  const store = getGuideProgressStore();
  const { flags } = useFeatureFlags();
  const admin = useAdminMode().eligible;
  const tour = useGuideTour();
  const guide = useGuide();
  const overlay = useOverlay();
  const [q, setQ] = useState('');
  const availablePlaces = useMemo(
    () =>
      PLACES.filter((p) => {
        if (p.adminOnly && !admin) return false;
        const key = featureForMobilePath(p.path);
        return !key || flags[key] !== false;
      }),
    [flags, admin],
  );
  const hits = useMemo(() => searchGuide(q, availablePlaces, admin, flags), [q, availablePlaces, admin, flags]);
  const tracks = useMemo(() => visibleTracks(admin, flags), [admin, flags]);

  /* Finding the guide on your own answers the offer once storage has hydrated. */
  useEffect(() => {
    if (!loaded) return;
    if (store.getSnapshot().progress.offer === 'unanswered') store.update((p) => ({ ...p, offer: 'accepted' }));
  }, [loaded, store]);

  return (
    <Screen bg="me-settings" mistTop>
      <TitleTop title="Learn STEER" backTo="/me" />
      <Page>
        <Headline lines={[['Learn STEER.', 'k'], ['On your own time.', 'g']]} size="l" />
        <Sub>Short tours of the parts you use. Stop any time, on any step. Nothing is sent in practice.</Sub>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 999, paddingHorizontal: 16, marginTop: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' }}>
          <Icon name="search" size={18} color={C.ink3} />
          <TypingInput value={q} onChangeText={setQ} placeholder="Where is…? e.g. budget, stock, calls" placeholderTextColor={C.ink3}
            accessibilityLabel="Where is…?" style={{ flex: 1, fontFamily: font.body, fontSize: 16, color: C.ink, minHeight: 48 }} />
          {q ? (
            <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ minWidth: 48, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' }}>
              <Icon name="close" size={18} color={C.ink3} />
            </Pressable>
          ) : null}
        </View>

        {q.trim().length >= 2 ? (
          <View>
            <Text style={[type.label, { marginTop: 20, marginBottom: 6, marginLeft: 4 }]}>Results</Text>
            {hits.length ? (
              <Glass strong style={{ paddingHorizontal: 12 }}>
                {hits.map((h, i) => (
                  <Row key={`${h.kind}-${h.route}-${h.title}`} first={i === 0}
                    icon={h.kind === 'step' ? 'play' : 'pin'} title={h.title} sub={h.sub}
                    onPress={() => { setQ(''); if (h.tipKey) tour.peek(h.route, h.tipKey, h.title); else { overlay.toast(h.title); router.navigate(h.route as never); } }} />
                ))}
              </Glass>
            ) : (
              <Text style={[type.body, { marginTop: 12 }]}>{`Nothing found for "${q.trim()}". Try one word, like budget or calls.`}</Text>
            )}
          </View>
        ) : (
          <View>
            <Text style={[type.label, { marginTop: 22, marginBottom: 6, marginLeft: 4 }]}>Tours</Text>
            {tracks.map((t, i) => {
              const count = t.steps.length;
              const done = isFinished(progress, t.id);
              const at = reached(progress, t.id, count);
              return (
                <Pressable key={t.id} onPress={() => router.navigate(`/guide/${t.id}` as never)} accessibilityRole="button"
                  accessibilityLabel={`${t.title}. ${done ? 'Finished' : `${at} of ${count} steps`}. ${t.sub}`}
                  style={({ pressed }) => ({ marginTop: i === 0 ? 2 : 10, opacity: pressed ? 0.7 : 1 })}>
                  <Glass strong radius={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 82, paddingHorizontal: 16, paddingVertical: 12 }}>
                    <ProgressRing value={done ? 1 : loaded ? at / count : 0} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 16.5, color: C.ink }} numberOfLines={1}>{t.title}</Text>
                      <Text style={type.rowSub} numberOfLines={2}>{t.sub}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={{ fontFamily: font.bodyBold, fontSize: 12.5, color: done ? C.ink : C.ink3 }}>{done ? 'Done' : loaded ? `${at} of ${count}` : `0 of ${count}`}</Text>
                      {done ? <Text style={{ fontFamily: font.body, fontSize: 12, color: C.orangeInk }}>Replay</Text> : null}
                    </View>
                    <Icon name="chev" size={18} color={C.ink3} />
                  </Glass>
                </Pressable>
              );
            })}

            <Text style={[type.label, { marginTop: 22, marginBottom: 6, marginLeft: 4 }]}>Help</Text>
            <Glass strong style={{ paddingHorizontal: 12 }}>
              <Row first icon="help" title="One tip per screen" sub="Each screen shows a short tip the first time you open it"
                onPress={() => { guide.replay(); overlay.toast('Tips are on'); }} />
              <Row icon="grid" title="Find any place" sub="The menu at the top right jumps anywhere" onPress={guide.openWhereTo} />
            </Glass>
            <Text style={{ fontFamily: font.body, fontSize: 13, lineHeight: 19, color: C.ink3, marginTop: 16, marginBottom: 8 }}>
              Progress stays on this phone, for this account. Nothing about the guide is sent to STEER.
            </Text>
          </View>
        )}
      </Page>
    </Screen>
  );
}

function ProgressRing({ value, size = 42 }: { value: number; size?: number }) {
  const stroke = 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View accessible={false} importantForAccessibility="no">
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(0,0,0,0.14)" strokeWidth={stroke} fill="none" />
        {v > 0 ? (
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.orange} strokeWidth={stroke} fill="none"
            strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - v)} strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </Svg>
    </View>
  );
}
