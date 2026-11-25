// matches screens-final/S39-Share-QR.jpg
import QRCode from 'react-native-qrcode-svg';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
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
  const [perm, setPerm] = useState<'open' | 'code' | 'approved'>('code');
  const [codeVal, setCodeVal] = useState('');
  const [shareUrl, setShareUrl] = useState('');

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
          const nextCode = res.code || res.id || '';
          setCodeVal(nextCode);
          setShareUrl(res.public_url || (nextCode ? `/s/${nextCode}` : ''));
          o.toast('Share code ready');
        }}
      />
    ));

  const copyCode = async () => {
    if (!codeVal) {
      o.toast('Generate a share link first');
      return;
    }
    const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (s: string) => Promise<void> } } }).navigator?.clipboard;
    if (clip?.writeText) {
      await clip.writeText(codeVal);
      o.toast('Code copied');
      return;
    }
    await Share.share({ message: codeVal });
  };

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
          title={codeVal ? `Code ${codeVal}` : 'No code yet'}
          sub={codeVal ? 'Students type this in Learn → Join with a code' : 'Tap "Share link" below to make one'}
          right={
            <Pressable
              onPress={() => void copyCode()}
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
          {codeVal ? <QRCode value={shareUrl || codeVal} size={104} backgroundColor="transparent" /> : <AgIcon name="qr" size={44} />}
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 11.5, color: C.ink3, marginTop: 8 }}>
            {codeVal ? 'Scan to join' : 'QR code appears here'}
          </Text>
        </AgCard>
      </View>

      <AgCard title="Direct link">
        <AgRow
          first
          icon="clip"
          title="Share link"
          sub={shareUrl || (codeVal ? `/s/${codeVal}` : 'No link yet')}
          onPress={() => (codeVal ? void Share.share({ message: shareUrl || codeVal }) : o.toast('Make a share link first'))}
        />
      </AgCard>

      <PillTray
        title="Permissions"
        items={[
          { label: 'Open to all', selected: perm === 'open', onPress: () => setPerm('open') },
          { label: 'Code required', selected: perm === 'code', onPress: () => setPerm('code') },
          { label: 'Teacher approval', selected: perm === 'approved', onPress: () => setPerm('approved') },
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
