/* One track of \"Learn STEER\": what it covers, where you are in it, and one button to start, resume or replay.
   The tour itself runs as an overlay (GuideTour), so leaving this screen is normal - the steps point at the real
   app. Nothing here is required reading: Back leaves at any time and every step can be skipped. */
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Circle, Svg } from 'react-native-svg';
import { useFeatureFlags } from '@/features/flags';
import { useAdminMode } from '@/me/adminMode';
import { DrawTick, GoButton, Glass, Headline, Icon, Page, Screen, Sub, TitleTop, color as C, font, type } from '@/ui';
import { TRACKS, visibleTracks, type GuideStep } from '@/features/guide/tracks';
import { isFinished, reached, resumeIndex } from '@/features/guide/progress';
import { useGuideProgress } from '@/features/guide/useGuideProgress';
import { useGuideTour } from '@/features/guide/GuideTour';

export default function GuideTrackScreen() {
  const params = useLocalSearchParams<{ track?: string }>();
  const id = typeof params.track === 'string' ? params.track : undefined;
  const { flags } = useFeatureFlags();
  const admin = useAdminMode().eligible;
  const track = visibleTracks(admin, flags).find((t) => t.id === id) ?? null;
  const hiddenAdminTour = !track && !!TRACKS.find((t) => t.id === id)?.adminOnly;
  const { progress, loaded } = useGuideProgress();
  const tour = useGuideTour();

  if (!track) {
    return (
      <Screen bg="me-settings" mistTop>
        <TitleTop title="Learn STEER" backTo="/guide" />
        <Page>
          <Headline lines={[['That tour', 'k'], ['is not here.', 'g']]} size="l" />
          <Sub>
            {hiddenAdminTour
              ? 'Admin tours only appear for administrators on this phone.'
              : 'The address may have changed. Open Learn STEER to see the tours.'}
          </Sub>
          <View style={{ marginTop: 22 }}>
            <GoButton label="Back to Learn STEER" onPress={() => router.navigate('/guide' as never)} />
          </View>
        </Page>
      </Screen>
    );
  }

  const count = track.steps.length;
  const done = isFinished(progress, track.id);
  const at = reached(progress, track.id, count);
  const resume = resumeIndex(progress, track.id, count);
  const label = !loaded ? 'Start' : done ? 'Replay' : at === 0 ? 'Start' : `Resume at ${resume + 1} of ${count}`;

  return (
    <Screen bg="me-settings" mistTop
      dock={<GoButton shine={!done} label={label} onPress={() => tour.start(track.id)} accessibilityHint={`Starts ${track.title}. Every step can be skipped.`} />}>
      <TitleTop title="Learn STEER" backTo="/guide" />
      <Page>
        <Headline lines={[[track.title, 'k'], ['at your pace.', 'g']]} size="l" />
        <Sub>{track.sub}</Sub>

        <Glass strong radius={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginTop: 18 }}>
          <ProgressRing value={done ? 1 : loaded ? at / count : 0} size={54} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 16.5, color: C.ink }}>
              {done ? 'Finished' : loaded ? `${at} of ${count}` : `0 of ${count}`}
            </Text>
            <Text style={type.rowSub}>
              {done ? 'Replay any time. Nothing is scored.' : 'Stop any time. Nothing is scored.'}
            </Text>
          </View>
          {done ? <DrawTick size={20} color={C.orangeInk} /> : null}
        </Glass>

        <Text style={[type.label, { marginTop: 22, marginBottom: 6, marginLeft: 4 }]}>Steps</Text>
        <Glass strong style={{ paddingHorizontal: 12 }}>
          {track.steps.map((step, i) => (
            <StepRow key={step.id} step={step} index={i} count={count} reached={at} finished={done} first={i === 0}
              onPress={() => tour.start(track.id)} />
          ))}
        </Glass>

        <Text style={{ fontFamily: font.body, fontSize: 13, lineHeight: 19, color: C.ink3, marginTop: 16, marginBottom: 8 }}>
          Steps marked practice never leave STEER: nothing is sent, saved or recorded. Your progress stays on this phone, for this account.
        </Text>
      </Page>
    </Screen>
  );
}

function StepRow({ step, index, count, reached: at, finished, first, onPress }: {
  step: GuideStep; index: number; count: number; reached: number; finished: boolean; first: boolean; onPress: () => void;
}) {
  const complete = finished || index < at;
  const current = !finished && index === at;
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${index + 1} of ${count}. ${step.title}. ${complete ? 'Done' : current ? 'Next' : 'Not yet'}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10,
        borderTopWidth: first ? 0 : 1, borderTopColor: C.hairline,
      }}>
        <Mark done={complete} current={current} index={index} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15.5, lineHeight: 21, color: C.ink }} numberOfLines={2}>{step.title}</Text>
          {step.hint ? <Text style={type.rowSub} numberOfLines={2}>{step.hint}</Text> : null}
        </View>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 11.5, letterSpacing: 0.4, color: current ? C.orangeInk : C.ink3 }}>
          {complete ? 'Done' : current ? 'Next' : 'Later'}
        </Text>
        <Icon name="chev" size={18} color={C.ink3} />
      </View>
    </Pressable>
  );
}

/* A calm marker: a drawn tick when done, a number otherwise. */
function Mark({ done, current, index }: { done: boolean; current: boolean; index: number }) {
  if (done) {
    return (
      <View accessible={false} importantForAccessibility="no"
        style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)', alignItems: 'center', justifyContent: 'center' }}>
        <DrawTick size={16} color={C.orangeInk} />
      </View>
    );
  }
  return (
    <View accessible={false} importantForAccessibility="no"
      style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: current ? C.orange : 'rgba(0,0,0,0.06)' }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: current ? '#fff' : C.ink3 }}>{index + 1}</Text>
    </View>
  );
}

function ProgressRing({ value, size = 54 }: { value: number; size?: number }) {
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View accessible={false} importantForAccessibility="no">
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(0,0,0,0.12)" strokeWidth={stroke} fill="none" />
        {v > 0 ? (
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.orange} strokeWidth={stroke} fill="none"
            strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - v)} strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </Svg>
    </View>
  );
}
