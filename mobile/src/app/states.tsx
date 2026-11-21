// Honest states gallery (P-STATES) showcasing kit states from '@/ui'
import { router } from 'expo-router';
import { useState } from 'react';
import { AgScreen, PillTray } from '@/lib/ag-ui';
import { EmptyState, ErrorState, OfflineState, Skeleton } from '@/ui';

const STATES = ['Loading', 'Empty', 'Offline', 'Error', 'Permission'] as const;

export default function HonestStatesGalleryScreen() {
  const [active, setActive] = useState<(typeof STATES)[number]>('Loading');

  return (
    <AgScreen bg="horizon-motion-field" backTo="/tools" headline={['Honest', 'states.']}>
      <PillTray
        items={STATES.map((st) => ({
          label: st,
          selected: active === st,
          onPress: () => setActive(st),
        }))}
      />

      {active === 'Loading' ? <Skeleton lines={4} /> : null}

      {active === 'Empty' ? (
        <EmptyState
          icon="spark"
          title="Nothing here yet"
          text="Your real items appear as soon as you create or connect them."
          action="Open tools"
          onAction={() => router.navigate('/tools' as never)}
        />
      ) : null}

      {active === 'Offline' ? <OfflineState what="STEER data" /> : null}

      {active === 'Error' ? (
        <ErrorState
          message="The engine returned an error. Your existing data is safe."
          onRetry={() => setActive('Loading')}
        />
      ) : null}

      {active === 'Permission' ? (
        <EmptyState
          icon="shield"
          title="Permission needed"
          text="STEER asks before accessing your camera, microphone or contacts."
          action="Review privacy"
          onAction={() => router.navigate('/me/security' as never)}
        />
      ) : null}
    </AgScreen>
  );
}
