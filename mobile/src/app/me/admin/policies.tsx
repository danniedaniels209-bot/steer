import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { AdminOnlyCard, isAdminForbidden } from '@/lib/ag-admin';
import { AgCard, AgRow, AgScreen, PillTray, describeDataError, useOverlay, useSteerApis } from '@/lib/ag-ui';
import { EmptyState, Field, color as C, font } from '@/ui';

type Policy = {
  platform: 'android' | 'ios' | 'web'; channel: string;
  min_supported_version: string; latest_version: string; store_url: string; message: string;
};

const emptyPolicy = (): Policy => ({ platform: 'android', channel: 'production',
  min_supported_version: '0.0.0', latest_version: '', store_url: '', message: '' });

export default function AdminVersionPoliciesScreen() {
  const { api } = useSteerApis();
  const o = useOverlay();
  const [rows, setRows] = useState<Policy[]>([]);
  const [draft, setDraft] = useState<Policy>(emptyPolicy);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void api.request<Policy[]>('/v1/admin/app-versions').then((list) => {
      if (cancelled) return;
      setRows(Array.isArray(list) ? list : []);
      setError(null);
      setLoading(false);
    }).catch((err: unknown) => {
      if (!cancelled) { setError(err); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [api, reloadKey]);

  const edit = (field: keyof Policy, value: string) => setDraft((old) => ({ ...old, [field]: value }));
  const save = () => {
    const channel = draft.channel.trim();
    const version = /^\d{1,4}(\.\d{1,4}){0,3}$/;
    if (!channel || channel.length > 32) return o.toast('Enter a channel of up to 32 characters.');
    if (!version.test(draft.min_supported_version) || (draft.latest_version && !version.test(draft.latest_version)))
      return o.toast('Use versions like 1.2.3.');
    if (draft.store_url && !draft.store_url.startsWith('https://')) return o.toast('Store URL must begin with https://.');
    if (draft.message.length > 300) return o.toast('Keep the update message under 300 characters.');
    const body = { ...draft, channel };
    o.confirm({
      title: `Save ${body.platform} version policy?`,
      note: 'Phones below the minimum version may be required to update.',
      lines: [['Platform', body.platform], ['Channel', body.channel], ['Minimum version', body.min_supported_version],
        ['Latest version', body.latest_version || 'Not set'], ['Store URL', body.store_url || 'Not set']],
      confirm: 'Save policy',
      onConfirm: async () => {
        await api.request('/v1/admin/app-versions', { method: 'PUT', body });
        setReloadKey((k) => k + 1);
        return 'Version policy saved';
      },
    });
  };

  return (
    <AgScreen bg="admin" backTo="/me/admin/system" headline={['Version', 'policies.']}
      ctaLabel={error || loading ? undefined : 'Save policy'} onCtaPress={error || loading ? undefined : save}>
      {error ? (isAdminForbidden(error) ? <AdminOnlyCard />
        : <AgCard><AgRow first icon="refresh" title={describeDataError(error).message} sub="Tap to retry" onPress={() => setReloadKey((k) => k + 1)} /></AgCard>) : <>
        <AgCard title="Policies on the server">
          {loading ? <AgRow first icon="refresh" title="Loading version policies" />
            : rows.length === 0 ? <EmptyState icon="phone" title="No version policies" text="Create one below for Android, iOS or web." />
              : rows.map((row, idx) => <AgRow key={`${row.platform}:${row.channel}`} first={idx === 0} icon="phone"
                title={`${row.platform} · ${row.channel}`} sub={`Minimum ${row.min_supported_version} · Latest ${row.latest_version || 'Not set'}`}
                chev onPress={() => setDraft(row)} />)}
        </AgCard>
        <Text style={{ color: C.ink, fontFamily: font.headBold, fontSize: 20, marginTop: 18 }}>Edit or create policy</Text>
        <PillTray items={(['android', 'ios', 'web'] as const).map((platform) => ({
          label: platform === 'ios' ? 'iOS' : platform === 'web' ? 'Web' : 'Android',
          selected: draft.platform === platform, onPress: () => setDraft((old) => ({ ...old, platform })),
        }))} />
        <Field plain label="Channel" value={draft.channel} onChange={(v) => edit('channel', v)} placeholder="production" />
        <Field plain label="Minimum supported version" value={draft.min_supported_version} onChange={(v) => edit('min_supported_version', v)} placeholder="1.0.0" auto="none" />
        <Field plain label="Latest version (optional)" value={draft.latest_version} onChange={(v) => edit('latest_version', v)} placeholder="1.2.0" auto="none" />
        <Field plain label="Store URL (optional)" value={draft.store_url} onChange={(v) => edit('store_url', v)} placeholder="https://..." auto="none" />
        <Field plain label="Update message (optional)" value={draft.message} onChange={(v) => edit('message', v)} multiline />
      </>}
    </AgScreen>
  );
}
