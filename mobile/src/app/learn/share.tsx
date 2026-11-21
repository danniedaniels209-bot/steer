// matches screens-final/S39-Share-QR.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  AgCard,
  AgIcon,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

export default function ShareQrScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [perm, setPerm] = useState<'open' | 'code' | 'approval'>('code');
  const [codeVal, setCodeVal] = useState('');

  const openShare = () =>
    o.sheet('Create share link', (close) => (
      <FormSheetBody
        fields={[{ name: 'title', label: 'Pack title', required: true, placeholder: 'Deck, quiz or notes title' }]}
        submitLabel="Generate share link"
        close={close}
        onSubmit={async (vals) => {
          const res = await learn.createShare({
            kind: 'deck',
            title: vals.title ?? '',
            join_rule: perm,
          });
          setCodeVal(res.code || res.id || '');
          o.toast('Share code ready');
        }}
      />
    ));

  return (
    <AgScreen
      bg="learn-auditorium-mist"
      tab="today"
      backTo="/learn"
      headline={['Share with', 'your class.']}
      ctaLabel="Share link"
      onCtaPress={openShare}
    >
      <AgCard title="Share code">
        <AgRow
          first
          icon="key"
          title={`Code ${codeVal || '—'}`}
          sub="Generate a code to enable sharing."
          right={
            <Pressable
              onPress={() => o.toast(codeVal ? 'Code copied' : 'Generate a share link first')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Copy"
              style={{
                minHeight: 48,
                minWidth: 48,
                paddingHorizontal: 12,
                borderRadius: 12,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: 'rgba(255,255,255,0.75)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.92)',
              }}
            >
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: C.ink }}>Copy</Text>
            </Pressable>
          }
        />
      </AgCard>

      <View style={{ alignItems: 'center' }}>
        <AgCard style={{ width: 136, alignItems: 'center', paddingVertical: 14 }}>
          <AgIcon name="qr" size={44} />
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 11.5, color: C.ink3, marginTop: 8 }}>
            {codeVal || 'QR placeholder'}
          </Text>
        </AgCard>
      </View>

      <AgCard title="Direct link">
        <AgRow
          first
          icon="clip"
          title="Share link"
          sub={codeVal ? `/v1/shares/${codeVal}/bundle` : 'Link —'}
          chev
        />
      </AgCard>

      <PillTray
        title="Permissions"
        items={[
          { label: 'Open to all', selected: perm === 'open', onPress: () => setPerm('open') },
          { label: 'Code required', selected: perm === 'code', onPress: () => setPerm('code') },
          { label: 'Teacher approval', selected: perm === 'approval', onPress: () => setPerm('approval') },
        ]}
      />

      <PillTray
        items={[
          { label: 'Send nearby', onPress: () => router.navigate('/nearby/share' as never) },
        ]}
      />
    </AgScreen>
  );
}
