// Admin feature switches route (global and per-user overrides via GET/PUT /v1/admin/features)
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import {
  FEATURE_KEYS,
  FEATURE_LABELS,
  fetchAdminFeatures,
  getFeatureFlagStore,
  setAdminFeature,
  type FeatureSwitchRow,
} from '@/features/flags';
import { AdminOnlyCard, isAdminForbidden } from '@/lib/ag-admin';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  SearchPill,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

function defaultRows(): FeatureSwitchRow[] {
  return FEATURE_KEYS.map((key) => ({
    key,
    label: FEATURE_LABELS[key],
    global_enabled: true,
    user_enabled: null,
    enabled: true,
  }));
}

export default function AdminFeatureSwitchesScreen() {
  const params = useLocalSearchParams<{ user_id?: string }>();
  const { api } = useSteerApis();
  const o = useOverlay();

  const [scopeInput, setScopeInput] = useState(params.user_id ?? '');
  const [activeUserId, setActiveUserId] = useState<string | null>(params.user_id?.trim() || null);
  const [rows, setRows] = useState<FeatureSwitchRow[]>(defaultRows);
  const [statusNote, setStatusNote] = useState('Global defaults for every user.');
  const [forbidden, setForbidden] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchAdminFeatures(api, activeUserId ?? undefined)
      .then((res) => {
        if (cancelled) return;
        setForbidden(false);
        setRows(res.features);
        setStatusNote(
          res.user_id
            ? `Editing overrides for Account ID ${res.user_id}.`
            : 'Global defaults for every user.',
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isAdminForbidden(err)) {
          setForbidden(true);
        } else {
          setStatusNote(describeDataError(err).message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api, activeUserId, reloadKey]);

  const applyChange = async (row: FeatureSwitchRow, enabled: boolean | null) => {
    setBusyKey(row.key);
    try {
      const res = await setAdminFeature(api, {
        key: row.key,
        enabled,
        user_id: activeUserId,
      });
      setRows(res.features);
      void getFeatureFlagStore().refresh(api);
      o.toast(
        enabled === null
          ? `${row.label} reset to global default`
          : `${row.label} turned ${enabled ? 'on' : 'off'}`,
      );
    } catch (err) {
      o.toast(describeDataError(err).message);
    } finally {
      setBusyKey(null);
    }
  };

  const toggleFeature = (row: FeatureSwitchRow, nextValue: boolean) => {
    if (!activeUserId && !nextValue) {
      o.confirm({
        title: `Turn off ${row.label} globally?`,
        note: 'This hides this area for everyone without a per-user override.',
        lines: [
          ['Feature', row.label],
          ['Scope', 'All users'],
        ],
        confirm: `Turn off ${row.label}`,
        onConfirm: async () => {
          await applyChange(row, false);
        },
      });
      return;
    }
    void applyChange(row, nextValue);
  };

  const applyScope = () => {
    const trimmed = scopeInput.trim();
    setActiveUserId(trimmed || null);
  };

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin/system"
      headline={['Feature', 'switches.']}
      ctaLabel={forbidden ? undefined : 'Refresh switches'}
      onCtaPress={forbidden ? undefined : () => setReloadKey((k) => k + 1)}
    >
      {forbidden ? (
        <AdminOnlyCard />
      ) : (
        <>
          <SearchPill
        icon="user"
        value={scopeInput}
        onChangeText={setScopeInput}
        placeholder="Optional Account ID for user overrides"
        onSubmitEditing={applyScope}
      />

      <PillTray
        items={[
          { label: 'Load scope', selected: Boolean(activeUserId), onPress: applyScope },
          {
            label: 'Global defaults',
            selected: !activeUserId,
            onPress: () => {
              setScopeInput('');
              setActiveUserId(null);
            },
          },
        ]}
      />

      <AgCard>
        <AgRow first icon="shield" title={activeUserId ? `Account ${activeUserId}` : 'Global scope'} sub={statusNote} />
      </AgCard>

      <AgCard title={activeUserId ? 'Per-user overrides' : 'App areas'}>
        {rows.map((row: FeatureSwitchRow, idx: number) => {
          const isBusy = busyKey === row.key;
          const subText = activeUserId
            ? row.user_enabled === null
              ? `Inheriting global (${row.global_enabled ? 'On' : 'Off'})`
              : `Override: ${row.user_enabled ? 'On' : 'Off'} · Global: ${row.global_enabled ? 'On' : 'Off'}`
            : `${row.key} · ${row.enabled ? 'Visible' : 'Hidden'}`;
          return (
            <View key={row.key}>
              <AgRow
                first={idx === 0}
                icon="sliders"
                title={row.label}
                sub={subText}
                right={
                  <Switch
                    value={row.enabled}
                    disabled={isBusy}
                    onValueChange={(val) => toggleFeature(row, val)}
                    trackColor={{ true: C.orange, false: 'rgba(0,0,0,0.18)' }}
                    accessibilityLabel={`Toggle ${row.label}`}
                  />
                }
              />
              {activeUserId && row.user_enabled !== null ? (
                <Text
                  onPress={() => void applyChange(row, null)}
                  accessibilityRole="button"
                  style={{
                    fontFamily: font.bodySemi,
                    fontSize: 12,
                    color: C.orangeInk,
                    marginLeft: 44,
                    marginBottom: 6,
                  }}
                >
                  Reset {row.label} to global default
                </Text>
              ) : null}
            </View>
          );
        })}
      </AgCard>
        </>
      )}
    </AgScreen>
  );
}
