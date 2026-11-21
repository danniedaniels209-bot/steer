import { router, usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { EmptyState, Page, Screen, color as C } from '@/ui';
import { featureForMobilePath, useFeatureFlags } from './flags';

/** Mount above the root Stack so old deep links show an honest state when a feature is disabled. */
export function FeatureRouteNotice() {
  const path = usePathname();
  const { flags } = useFeatureFlags();
  const key = featureForMobilePath(path);
  if (!key || flags[key] !== false) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.mist, zIndex: 100 }]}>
      <Screen nav={false} scroll={false}>
        <Page>
          <EmptyState icon="shield" title="This feature is switched off"
            text="An administrator has turned off this area for your account."
            action="Go to Today" onAction={() => router.replace('/(tabs)' as never)} />
        </Page>
      </Screen>
    </View>
  );
}
