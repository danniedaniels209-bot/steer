// matches screens-final/S41-Content-studio.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  useOverlay,
} from '@/lib/ag-ui';
import { TipTarget, color as C, font } from '@/ui';

const VOICES = ['Professional', 'Friendly', 'Bold'] as const;
const STAGES = ['Ideas', 'Drafts', 'Scheduled', 'Published'] as const;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function ContentStudioScreen() {
  const o = useOverlay();
  const [voice, setVoice] = useState<(typeof VOICES)[number]>('Professional');
  const [stage, setStage] = useState<(typeof STAGES)[number]>('Ideas');

  const reviewPublish = () => {
    o.confirm({
      title: 'Review before publishing?',
      note: 'Nothing leaves STEER until you review a completed draft and connected channel.',
      lines: [
        ['Brand voice', voice],
        ['Scheduled posts', '0 ready'],
      ],
      confirm: 'Open drafts',
      onConfirm: () => {
        router.navigate('/drafts' as never);
      },
    });
  };

  return (
    <AgScreen
      bg="make-glass-prism"
      backTo="/"
      headline={['Content', 'studio.']}
      ctaLabel="Review and publish"
      onCtaPress={reviewPublish}
    >
      <TipTarget
        tip={{
          key: 's41-voice',
          title: 'Pick your voice',
          text: 'Sets the tone for drafts and content helpers.',
        }}
      >
        <PillTray
          title="Brand voice"
          items={VOICES.map((v) => ({
            label: v,
            selected: voice === v,
            onPress: () => setVoice(v),
          }))}
        />
      </TipTarget>

      <PillTray
        items={STAGES.map((s) => ({
          label: s,
          selected: stage === s,
          onPress: () => setStage(s),
        }))}
      />

      <AgCard title="Content calendar">
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {DAYS.map((d) => (
            <View
              key={d}
              style={{
                flex: 1,
                borderRadius: 10,
                paddingVertical: 8,
                alignItems: 'center',
                backgroundColor: 'rgba(255,255,255,0.68)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.9)',
              }}
            >
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 11, color: C.ink3 }}>{d}</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink, marginTop: 4 }}>—</Text>
            </View>
          ))}
        </View>
      </AgCard>

      <AgCard>
        <AgRow first icon="cal" title="Nothing scheduled" />
      </AgCard>

      <TipTarget
        tip={{
          key: 's41-create',
          title: 'Review before posting',
          text: 'Nothing publishes until you approve the exact draft.',
        }}
      >
        <AgCard title="Create">
          <AgRow
            first
            icon="doc"
            title="Repurpose article"
            sub="Create social post drafts"
            chev
            onPress={() => router.navigate('/make/helpers' as never)}
          />
          <AgRow
            icon="clip"
            title="Connected channel"
            sub="Choose where to publish"
            chev
            onPress={() => router.navigate('/me/services' as never)}
          />
        </AgCard>
      </TipTarget>
    </AgScreen>
  );
}
