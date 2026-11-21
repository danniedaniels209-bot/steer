import { Share } from 'react-native';
import { useFeatureFlags } from '@/features/flags';
import { Card, Pill, Row, RowCard, ToggleRow, useOverlay } from '@/ui';
import { TODAY_TOOLS, useTodayTools } from './store';

/**
 * Me > Personalization controls:
 * - Toggle: "Adapt Today to how I use STEER" (on by default)
 * - Action: "Reset" which clears that account's tool usage counts (with exact-content confirm).
 */
export function UsagePersonalizationCard() {
  const { flags } = useFeatureFlags();
  const overlay = useOverlay();
  const { adaptiveEnabled, entries, setAdaptiveEnabled, resetCounts } = useTodayTools(flags);

  const recordedToolsCount = Object.values(entries).filter((e) => (e?.count ?? 0) > 0).length;
  const totalUses = Object.values(entries).reduce((sum, e) => sum + (e?.count ?? 0), 0);

  const handleReset = () => {
    overlay.confirm({
      title: 'Reset Today tool usage?',
      note: 'This clears your tool usage counts for this account and returns automatic shortcuts to the four defaults.',
      lines: [
        ['Tracked tools', String(recordedToolsCount)],
        ['Total recorded uses', String(totalUses)],
        ['Can it be undone', 'No'],
      ],
      confirm: 'Reset',
      onConfirm: async () => {
        await resetCounts();
        return 'Tool usage reset';
      },
    });
  };

  return (
    <Card title="Personalization">
      <ToggleRow
        first
        icon="spark"
        title="Adapt Today to how I use STEER"
        sub="Rank Today's Pinned shortcuts by the tools you open and run most."
        value={adaptiveEnabled}
        onChange={(next) => {
          void setAdaptiveEnabled(next);
        }}
      />
      <Row
        icon="refresh"
        title="Reset"
        sub={
          totalUses > 0
            ? `${totalUses} recorded ${totalUses === 1 ? 'use' : 'uses'} across ${recordedToolsCount} ${recordedToolsCount === 1 ? 'tool' : 'tools'}`
            : 'Clear tool usage counts for this account'
        }
        onPress={handleReset}
      />
    </Card>
  );
}

/**
 * "Your data" usage rows for What STEER knows (MemoryScreen):
 * Shows the account's own recorded tool usage and lets the user export or clear it.
 */
export function UsageYourDataSection() {
  const { flags } = useFeatureFlags();
  const overlay = useOverlay();
  const { entries, manualPins, adaptiveEnabled, resetCounts } = useTodayTools(flags);

  const activeRows = TODAY_TOOLS.map((tool) => ({
    tool,
    entry: entries[tool.key],
  })).filter((r) => (r.entry?.count ?? 0) > 0);

  const exportUsage = async () => {
    const payload = {
      adaptive_enabled: adaptiveEnabled,
      manual_pins: manualPins,
      tools: activeRows.map(({ tool, entry }) => ({
        key: tool.key,
        label: tool.label,
        count: entry?.count ?? 0,
        last_used_at: entry?.lastUsedAt ?? null,
      })),
    };
    try {
      await Share.share({ message: JSON.stringify(payload, null, 2) });
    } catch (e) {
      overlay.toast(e instanceof Error ? e.message : 'Could not export usage data');
    }
  };

  return (
    <>
      <RowCard
        icon="grid"
        title="Today tool usage"
        sub={
          activeRows.length > 0
            ? activeRows.map(({ tool, entry }) => `${tool.label} (${entry?.count ?? 0})`).join(' · ')
            : 'No tool usage recorded yet.'
        }
        right={<Pill label={adaptiveEnabled ? 'Adaptive' : 'Manual'} tone={adaptiveEnabled ? 'on' : 'off'} />}
      />
      <RowCard
        icon="share"
        title="Export my tool usage"
        sub="Share a JSON copy of your account's tool usage counts and pinned shortcuts."
        onPress={() => {
          void exportUsage();
        }}
      />
      <RowCard
        icon="trash"
        title="Clear my tool usage"
        sub="Reset all recorded tool counts for your account."
        onPress={() =>
          overlay.confirm({
            title: 'Clear your tool usage counts?',
            lines: [
              ['Tracked tools', String(activeRows.length)],
              ['Can it be undone', 'No'],
            ],
            confirm: 'Clear usage',
            onConfirm: async () => {
              await resetCounts();
              return 'Tool usage cleared';
            },
          })
        }
      />
    </>
  );
}
