import { useEffect, useState } from 'react';
import { BackHandler, Linking, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass, GoButton, Icon, color as C, font, useOverlay } from '@/ui';
import { updateNoticeKind, useAppUpdates } from './updates';

/** Native version policy blocks unsupported builds; optional versions can be dismissed for this run. */
export const blockRequiredUpdateBack = () => true;

export function UpdateNotice() {
  const { snapshot, check, restart } = useAppUpdates(true);
  const overlay = useOverlay();
  const insets = useSafeAreaInsets();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const ver = snapshot.version;
  const kind = updateNoticeKind(snapshot, dismissed);

  useEffect(() => {
    if (kind !== 'required') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', blockRequiredUpdateBack);
    return () => sub.remove();
  }, [kind]);

  const openStoreUrl = (url: string) => {
    overlay.confirm({
      title: 'Open update download?',
      note: 'This leaves STEER to open the app download link.',
      lines: [['Link', url]],
      confirm: 'Open link',
      onConfirm: async () => { await Linking.openURL(url); },
    });
  };

  if (kind === 'required' && ver) {
    return (
      <Modal visible animationType="none" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={() => { /* the required-update lock cannot be closed */ }}>
        <View style={{ flex: 1, backgroundColor: '#111214', paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 28, paddingHorizontal: 28, justifyContent: 'center' }}
          accessibilityViewIsModal>
          <View style={{ alignItems: 'center', gap: 18 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#DADDE0',
              justifyContent: 'center', alignItems: 'center' }}><Icon name="shield" size={34} color="#111214" /></View>
            <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 34, color: '#FFFFFF', textAlign: 'center' }}>UPDATE NOW</Text>
            <Text style={{ fontFamily: font.body, fontSize: 17, lineHeight: 25, color: '#E3E5E7', textAlign: 'center' }}>
              There is a new version of STEER. Install it to keep using the app.
            </Text>
            {ver.message ? <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 23, color: '#B8BEC4', textAlign: 'center' }}>
              {ver.message}
            </Text> : null}
          </View>
          <View style={{ gap: 18, marginTop: 42 }}>
            <GoButton label="Download the update" disabled={!ver.store_url}
              onPress={() => { if (ver.store_url) void Linking.openURL(ver.store_url); }} />
            {!ver.store_url ? <Text style={{ fontFamily: font.body, color: '#B8BEC4', textAlign: 'center' }}>
              Download link unavailable. Ask the administrator for the new version.
            </Text> : null}
            <Pressable onPress={() => void check()} accessibilityRole="button" accessibilityLabel="I've installed it - check again"
              style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: '#E3E5E7', textAlign: 'center' }}>
                I&apos;ve installed it - check again
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  }

  if (kind === 'ready') {
    return (
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16, zIndex: 500 }}>
        <Glass strong radius={18} style={{ padding: 16, gap: 8 }}>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.ink }}>Instant update ready</Text>
          <Text style={{ fontFamily: font.body, fontSize: 13, color: C.ink3 }}>A verified update has downloaded. Restart STEER to use it.</Text>
          <GoButton label="Restart STEER" onPress={() => void restart()} />
        </Glass>
      </View>
    );
  }

  const availableKey = `${ver?.latest_version || 'new'}:${ver?.store_url || ''}`;
  if (kind === 'available' && ver) {
    return (
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16, zIndex: 500 }}>
        <Glass strong radius={18} style={{ padding: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Text style={{ flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: C.ink }}>
              New app version available{ver.latest_version ? ` (${ver.latest_version})` : ''}
            </Text>
            <Pressable onPress={() => setDismissed(availableKey)} accessibilityRole="button" accessibilityLabel="Dismiss update notice"
              style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={18} /></Pressable>
          </View>
          <Text style={{ fontFamily: font.body, fontSize: 13, color: C.ink3 }}>{ver.message || 'Install the new STEER app version when you are ready.'}</Text>
          {ver.store_url ? <Pressable onPress={() => openStoreUrl(ver.store_url!)} accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.orangeInk }}>Download new app</Text>
          </Pressable> : null}
        </Glass>
      </View>
    );
  }

  return null;
}
