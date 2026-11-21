// matches screens-final/N29-Assignment-preview.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

const TIERS = ['Foundation', 'Core', 'Extension'] as const;

export default function AssignmentPreviewScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [tier, setTier] = useState<(typeof TIERS)[number]>('Foundation');
  const [answerKey, setAnswerKey] = useState(false);

  const downloadPdf = async () => {
    try {
      await learn.exportLessonDocument(
        `Worksheet (${tier})`,
        'pdf',
        `Printable worksheet · Tier: ${tier} · Answer key: ${answerKey ? 'Included' : 'Excluded'}`,
      );
      o.toast('Printable PDF saved to Files');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-pages-wave"
      backTo="/learn"
      headline={['Assignment', 'preview.']}
      ctaLabel="Download printable PDF"
      onCtaPress={() => void downloadPdf()}
    >
      <PillTray
        items={TIERS.map((t) => ({
          label: t,
          selected: tier === t,
          onPress: () => setTier(t),
        }))}
      />

      <AgCard>
        <View
          style={{
            backgroundColor: 'rgba(255,255,255,0.94)',
            borderRadius: 14,
            paddingHorizontal: 18,
            paddingVertical: 16,
            maxWidth: 240,
            width: '100%',
            alignSelf: 'center',
            marginVertical: 6,
          }}
        >
          <Text style={{ fontFamily: font.headBold, fontSize: 14, color: C.ink }}>Printable worksheet</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: C.ink3, marginTop: 3 }}>
            Student: — · {tier}
          </Text>
          <View style={{ height: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: 14, width: '85%' }} />
          <View style={{ height: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: 8, width: '96%' }} />
          <View style={{ height: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: 8, width: '68%' }} />
        </View>
      </AgCard>

      <AgCard title="Print options">
        <AgRow
          first
          icon="target"
          title="Detachable answer key"
          sub="Include in PDF"
          value={answerKey ? 'On' : 'Off'}
          onPress={() => setAnswerKey((v) => !v)}
        />
      </AgCard>

      <PillTray
        title="Share with class"
        items={[
          { label: 'Join code', onPress: () => router.navigate('/learn/share' as never) },
          { label: 'Send nearby', onPress: () => router.navigate('/nearby/share' as never) },
        ]}
      />
    </AgScreen>
  );
}
