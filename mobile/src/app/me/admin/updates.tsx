// Phone OTA & native version-check status route under mobile/src/app/me/admin/
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getRuntimeUpdateInfo, useAppUpdates, type RuntimeUpdateInfo } from '@/device/updates';
import { AgCard, AgRow, AgScreen, MetricsCard } from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const PHASE_LABELS: Record<string, string> = {
  idle: 'Not checked yet',
  checking: 'Checking for updates…',
  current: 'Up to date',
  downloading: 'Downloading signed update…',
  ready: 'Downloaded — restart to apply',
  unavailable: 'Over-the-air updates off in this build',
  error: 'Check failed',
};

export default function AdminAppUpdatesScreen() {
  const { snapshot, check, restart } = useAppUpdates(true);
  const [info, setInfo] = useState<RuntimeUpdateInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getRuntimeUpdateInfo()
      .then((res) => {
        if (!cancelled) setInfo(res);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, []);

  const verStatus = snapshot.version?.status ?? 'ok';

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin/system"
      headline={['App', 'updates.']}
      ctaLabel={snapshot.phase === 'ready' ? 'Restart STEER' : 'Check for updates'}
      onCtaPress={() => void (snapshot.phase === 'ready' ? restart() : check())}
    >
      <AgCard title="Choose the update type">
        <AgRow first icon="refresh" title="Instant update (no reinstall)"
          sub="Screens, logic, images and fonts. Sign and stage on your PC; control rollout here."
          chev onPress={() => router.navigate('/me/admin/releases' as never)} />
        <AgRow icon="phone" title="New app version (reinstall)"
          sub="Native modules, permissions and SDK changes. Announce the new version with a download link."
          chev onPress={() => router.navigate('/me/admin/policies' as never)} />
      </AgCard>
      <MetricsCard
        items={[
          { label: 'App version', value: info?.appVersion || '—' },
          { label: 'Runtime', value: info?.runtimeVersion || '—' },
        ]}
      />

      <AgCard title="Over-the-air status">
        <AgRow
          first
          icon="cloud"
          title={PHASE_LABELS[snapshot.phase] ?? snapshot.phase}
          sub={snapshot.error || (info?.enabled ? `Channel: ${info.channel}` : 'Requires a public HTTPS release build')}
        />
        <AgRow
          icon="shield"
          title="Native version policy"
          sub={
            verStatus === 'update_required'
              ? 'Update required by platform policy'
              : verStatus === 'update_available'
                ? `Newer version available (${snapshot.version?.latest_version || '—'})`
                : 'Supported version'
          }
          value={verStatus}
        />
        <AgRow
          icon="key"
          title="Running update ID"
          sub={info?.updateId || 'Embedded build'}
        />
      </AgCard>
    </AgScreen>
  );
}
