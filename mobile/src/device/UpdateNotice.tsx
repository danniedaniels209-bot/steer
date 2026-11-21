import { Linking, Pressable, Text, View } from 'react-native';
import { Glass, GoButton, Icon, color as C, font, useOverlay } from '@/ui';
import { useAppUpdates } from './updates';

/**
 * Honest update notice driven by /v1/app/version-check and expo-updates.
 * Renders nothing when up to date; shows a clear banner for update_available or downloaded OTA updates,
 * and a blocking card when update_required is set by the platform admin.
 */
export function UpdateNotice() {
  const { snapshot, check, restart } = useAppUpdates(true);
  const overlay = useOverlay();
  const ver = snapshot.version;

  const openStoreUrl = (url: string) => {
    overlay.confirm({
      title: 'Open update download?',
      note: 'This leaves STEER to open the official update link.',
      lines: [['Link', url]],
      confirm: 'Open link',
      onConfirm: async () => {
        await Linking.openURL(url);
      },
    });
  };

  if (ver?.status === 'update_required') {
    return (
      <Glass strong radius={20} style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="shield" size={20} color={C.orangeInk} />
          <Text style={{ fontFamily: font.headBold, fontSize: 18, color: C.ink }}>Update required</Text>
        </View>
        <Text style={{ fontFamily: font.body, fontSize: 14, lineHeight: 20, color: C.ink2 }}>
          {ver.message || 'Please install the latest version of STEER to continue.'}
        </Text>
        {ver.min_supported_version ? (
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 12.5, color: C.ink3 }}>
            Minimum supported version: {ver.min_supported_version}
            {ver.latest_version ? ` · Latest: ${ver.latest_version}` : ''}
          </Text>
        ) : null}
        {ver.store_url ? (
          <GoButton label="Open update link" onPress={() => openStoreUrl(ver.store_url!)} />
        ) : null}
        <Pressable
          onPress={() => void check()}
          accessibilityRole="button"
          accessibilityLabel="Check version again"
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink2 }}>Check again</Text>
        </Pressable>
      </Glass>
    );
  }

  if (snapshot.phase === 'ready') {
    return (
      <Glass strong radius={18} style={{ padding: 14, gap: 8 }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.ink }}>Update ready to apply</Text>
        <Text style={{ fontFamily: font.body, fontSize: 13, color: C.ink3 }}>
          A verified update has finished downloading. Restart STEER to use it.
        </Text>
        <GoButton label="Restart STEER" onPress={() => void restart()} />
      </Glass>
    );
  }

  if (ver?.status === 'update_available') {
    return (
      <Glass strong radius={18} style={{ padding: 14, gap: 8 }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.ink }}>
          Update available{ver.latest_version ? ` (${ver.latest_version})` : ''}
        </Text>
        <Text style={{ fontFamily: font.body, fontSize: 13, color: C.ink3 }}>
          {ver.message || 'A newer build of STEER is available.'}
        </Text>
        {ver.store_url ? (
          <Pressable
            onPress={() => openStoreUrl(ver.store_url!)}
            accessibilityRole="button"
            accessibilityLabel="Open update link"
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.orangeInk }}>Open update link</Text>
          </Pressable>
        ) : null}
      </Glass>
    );
  }

  return null;
}
