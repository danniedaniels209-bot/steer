import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError } from '@/api/client';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  PillTray,
  SearchPill,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { EmptyState, ErrorState, OfflineState, Skeleton, ago } from '@/ui';

export function isAdminForbidden(err: unknown): boolean {
  if (err instanceof ApiError && err.status === 403) return true;
  if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 403) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return msg.includes('403') || msg.includes('admins only') || msg.includes('forbidden');
}

export function AdminOnlyCard() {
  return (
    <EmptyState
      icon="shield"
      title="Administrators only"
      text="Sign in with an administrator account."
    />
  );
}

function AdminErrorView({ error, what, onRetry }: { error: unknown; what: string; onRetry: () => void }) {
  if (isAdminForbidden(error)) return <AdminOnlyCard />;
  const desc = describeDataError(error);
  if (desc.kind === 'offline') return <OfflineState what={what} />;
  if (desc.kind === 'auth') {
    return (
      <EmptyState
        icon="shield"
        title="Sign in to STEER"
        text={`Sign in with an administrator account to view ${what}.`}
        action="Sign in"
        onAction={() => router.push('/sign-in' as never)}
      />
    );
  }
  return <ErrorState message={desc.message} onRetry={onRetry} />;
}

interface AdminUserRow {
  id: string;
  email: string;
  display_name?: string | null;
  handle?: string | null;
  status: string;
  device_count: number;
  last_active?: string | null;
  is_admin?: boolean;
  suspended_reason?: string | null;
}

interface AdminDeviceRow {
  id: string;
  user_id: string;
  install_id: string;
  platform: string;
  os_version?: string;
  model?: string;
  app_version?: string;
  runtime_version?: string;
  last_seen?: string | null;
  signed_out_at?: string | null;
}

interface AdminAuditRow {
  id: string;
  admin_id: string;
  action: string;
  target_type?: string;
  target_id?: string;
  detail?: Record<string, unknown>;
  at?: string | null;
}

interface AdminUserDetail extends AdminUserRow {
  devices?: AdminDeviceRow[];
  admin_history?: AdminAuditRow[];
}

interface AdminStats {
  users?: number;
  suspended?: number;
  devices?: number;
  online_now?: number;
  outdated_devices?: number;
  devices_by_version?: { platform: string; app_version: string; devices: number }[];
}

export function AdminUsersView() {
  const { api } = useSteerApis();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (status !== 'all') params.set('status', status);
    const qs = params.toString();
    void api
      .request<AdminUserRow[]>(`/v1/admin/users${qs ? `?${qs}` : ''}`)
      .then((list) => {
        if (cancelled) return;
        setRows(Array.isArray(list) ? list : []);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, query, status, reloadKey]);

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin"
      headline={['Platform', 'users.']}
      ctaLabel="Refresh users"
      onCtaPress={() => setReloadKey((k) => k + 1)}
    >
      {error ? (
        <AdminErrorView error={error} what="platform users" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <>
          <SearchPill
            icon="search"
            value={query}
            onChangeText={setQuery}
            placeholder="Search ID, @handle, or email"
          />
          <PillTray
            items={[
              { label: 'All', selected: status === 'all', onPress: () => setStatus('all') },
              { label: 'Active', selected: status === 'active', onPress: () => setStatus('active') },
              { label: 'Suspended', selected: status === 'suspended', onPress: () => setStatus('suspended') },
            ]}
          />
          {loading ? (
            <Skeleton lines={4} />
          ) : rows.length === 0 ? (
            <EmptyState icon="user" title="No matching accounts" text="Accounts appear here as people sign up." />
          ) : (
            <AgCard title={`Accounts (${rows.length})`}>
              {rows.map((u, idx) => (
                <AgRow
                  key={u.id}
                  first={idx === 0}
                  icon="userc"
                  title={u.handle ? `@${u.handle.replace(/^@/, '')}` : u.email || u.id}
                  sub={`${u.email} · ${u.device_count} phone(s) · ${u.status}`}
                  chev
                  onPress={() => router.navigate(`/me/admin/users/${encodeURIComponent(u.id)}` as never)}
                />
              ))}
            </AgCard>
          )}
        </>
      )}
    </AgScreen>
  );
}

export function AdminUserDetailView({ id }: { id?: string }) {
  const { api } = useSteerApis();
  const o = useOverlay();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void api
      .request<AdminUserDetail>(`/v1/admin/users/${encodeURIComponent(id)}`)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, id, reloadKey]);

  const signOutAll = () => {
    if (!detail) return;
    o.confirm({
      title: 'Sign user out everywhere?',
      note: 'Ends all sessions and revokes nearby keys for this account.',
      lines: [
        ['Account ID', detail.id],
        ['Email', detail.email],
      ],
      confirm: 'Sign out everywhere',
      onConfirm: async () => {
        await api.request(`/v1/admin/users/${encodeURIComponent(detail.id)}/sign-out-all`, { method: 'POST' });
        setReloadKey((k) => k + 1);
        return 'Signed out everywhere';
      },
    });
  };

  const toggleSuspend = () => {
    if (!detail) return;
    const isSusp = detail.status === 'suspended';
    if (isSusp) {
      o.confirm({
        title: 'Unsuspend account?',
        note: 'Allows this user to sign in again.',
        lines: [['Account ID', detail.id]],
        confirm: 'Unsuspend',
        onConfirm: async () => {
          await api.request(`/v1/admin/users/${encodeURIComponent(detail.id)}/unsuspend`, { method: 'POST' });
          setReloadKey((k) => k + 1);
          return 'Account unsuspended';
        },
      });
      return;
    }
    o.sheet('Suspend account', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Continue"
        fields={[{ name: 'reason', label: 'Reason', placeholder: 'Optional note for audit log' }]}
        onSubmit={(vals) => {
          o.confirm({
            title: 'Suspend this account?',
            note: 'Blocks sign-in immediately and signs out all phones.',
            lines: [
              ['Account ID', detail.id],
              ['Reason', (vals.reason ?? '').trim() || 'None'],
            ],
            confirm: 'Suspend account',
            onConfirm: async () => {
              await api.request(`/v1/admin/users/${encodeURIComponent(detail.id)}/suspend`, {
                method: 'POST',
                body: { reason: (vals.reason ?? '').trim() },
              });
              setReloadKey((k) => k + 1);
              return 'Account suspended';
            },
          });
        }}
      />
    ));
  };

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin/users"
      headline={['Account', 'details.']}
      ctaLabel={detail ? 'Sign out everywhere' : undefined}
      onCtaPress={detail ? signOutAll : undefined}
    >
      {error ? (
        <AdminErrorView error={error} what="account details" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : loading || !detail ? (
        <Skeleton lines={4} />
      ) : (
        <>
          <AgCard title="Account metadata">
            <AgRow first icon="userc" title="Account ID" sub={detail.id} />
            <AgRow icon="tag" title="@handle" sub={detail.handle ? `@${detail.handle.replace(/^@/, '')}` : '—'} />
            <AgRow icon="mail" title="Email" sub={detail.email || '—'} />
            <AgRow icon="shield" title="Status" sub={detail.status} />
          </AgCard>
          <PillTray
            items={[
              {
                label: detail.status === 'suspended' ? 'Unsuspend' : 'Suspend',
                disabled: Boolean(detail.is_admin),
                onPress: toggleSuspend,
              },
              {
                label: 'Feature switches',
                onPress: () => router.navigate(`/me/admin/features?user_id=${encodeURIComponent(detail.id)}` as never),
              },
            ]}
          />
          <AgCard title={`Phones (${(detail.devices ?? []).length})`}>
            {(detail.devices ?? []).length === 0 ? (
              <AgRow first icon="grid" title="No registered phones" sub="Phones appear after online activation." />
            ) : (
              (detail.devices ?? []).map((d, idx) => (
                <AgRow
                  key={d.id}
                  first={idx === 0}
                  icon="grid"
                  title={d.model || d.platform}
                  sub={`${d.platform} ${d.os_version || ''} · v${d.app_version || '—'}`}
                  chev
                  onPress={() => router.navigate(`/me/admin/devices/${encodeURIComponent(d.id)}` as never)}
                />
              ))
            )}
          </AgCard>
        </>
      )}
    </AgScreen>
  );
}

export function AdminDevicesView() {
  const { api } = useSteerApis();
  const [outdatedOnly, setOutdatedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [rows, setRows] = useState<AdminDeviceRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const qs = outdatedOnly ? '?outdated=true' : '';
    void api
      .request<AdminDeviceRow[]>(`/v1/admin/devices${qs}`)
      .then((list) => {
        if (cancelled) return;
        setRows(Array.isArray(list) ? list : []);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, outdatedOnly, reloadKey]);

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin"
      headline={['Registered', 'phones.']}
      ctaLabel="Refresh phones"
      onCtaPress={() => setReloadKey((k) => k + 1)}
    >
      {error ? (
        <AdminErrorView error={error} what="registered phones" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <>
          <PillTray
            items={[
              { label: 'All phones', selected: !outdatedOnly, onPress: () => setOutdatedOnly(false) },
              { label: 'Outdated only', selected: outdatedOnly, onPress: () => setOutdatedOnly(true) },
            ]}
          />
          {loading ? (
            <Skeleton lines={4} />
          ) : rows.length === 0 ? (
            <EmptyState icon="grid" title="No phones found" text="Installed phones appear once activated." />
          ) : (
            <AgCard title={`Phones (${rows.length})`}>
              {rows.map((d, idx) => (
                <AgRow
                  key={d.id}
                  first={idx === 0}
                  icon="grid"
                  title={d.model || d.platform}
                  sub={`ID ${d.id} · v${d.app_version || '—'} · ${d.signed_out_at ? 'Signed out' : 'Active'}`}
                  chev
                  onPress={() => router.navigate(`/me/admin/devices/${encodeURIComponent(d.id)}` as never)}
                />
              ))}
            </AgCard>
          )}
        </>
      )}
    </AgScreen>
  );
}

export function AdminDeviceDetailView({ id }: { id?: string }) {
  const { api } = useSteerApis();
  const o = useOverlay();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [dev, setDev] = useState<AdminDeviceRow | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void api
      .request<AdminDeviceRow>(`/v1/admin/devices/${encodeURIComponent(id)}`)
      .then((res) => {
        if (cancelled) return;
        setDev(res);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, id, reloadKey]);

  const signOutDevice = () => {
    if (!dev) return;
    o.confirm({
      title: 'Sign this phone out?',
      note: 'Revokes all sessions and nearby keys for this installation immediately.',
      lines: [
        ['Device ID', dev.id],
        ['Install ID', dev.install_id],
      ],
      confirm: 'Sign out phone',
      onConfirm: async () => {
        await api.request(`/v1/admin/devices/${encodeURIComponent(dev.id)}/sign-out`, { method: 'POST' });
        setReloadKey((k) => k + 1);
        return 'Phone signed out';
      },
    });
  };

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin/devices"
      headline={['Phone', 'details.']}
      ctaLabel={dev ? 'Sign out phone' : undefined}
      onCtaPress={dev ? signOutDevice : undefined}
    >
      {error ? (
        <AdminErrorView error={error} what="phone details" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : loading || !dev ? (
        <Skeleton lines={4} />
      ) : (
        <AgCard title="Installation">
          <AgRow first icon="grid" title="Device ID" sub={dev.id} />
          <AgRow icon="key" title="Install ID" sub={dev.install_id} />
          <AgRow icon="userc" title="Account ID" sub={dev.user_id} chev onPress={() => router.navigate(`/me/admin/users/${encodeURIComponent(dev.user_id)}` as never)} />
          <AgRow icon="sliders" title="Platform & model" sub={`${dev.model || 'Unknown'} · ${dev.platform} ${dev.os_version || ''}`.trim()} />
          <AgRow icon="cloud" title="App version" sub={`App ${dev.app_version || '—'} · Runtime ${dev.runtime_version || '—'}`} />
          <AgRow icon="clock" title="Last seen" sub={dev.last_seen ? ago(dev.last_seen) : '—'} value={dev.signed_out_at ? 'Signed out' : 'Active'} />
        </AgCard>
      )}
    </AgScreen>
  );
}

export function AdminAuditView() {
  const { api } = useSteerApis();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [rows, setRows] = useState<AdminAuditRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void api
      .request<AdminAuditRow[]>('/v1/admin/audit?limit=100')
      .then((list) => {
        if (cancelled) return;
        setRows(Array.isArray(list) ? list : []);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, reloadKey]);

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin"
      headline={['Audit', 'log.']}
      ctaLabel="Refresh log"
      onCtaPress={() => setReloadKey((k) => k + 1)}
    >
      {error ? (
        <AdminErrorView error={error} what="the audit log" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : loading ? (
        <Skeleton lines={4} />
      ) : rows.length === 0 ? (
        <EmptyState icon="doc" title="No audit events yet" text="Every administrative action appears here." />
      ) : (
        <AgCard title={`Recent events (${rows.length})`}>
          {rows.slice(0, 40).map((a, idx) => (
            <AgRow
              key={a.id}
              first={idx === 0}
              icon="shield"
              title={a.action}
              sub={`${[a.target_type, a.target_id].filter(Boolean).join(': ') || 'Platform'}${a.at ? ` · ${ago(a.at)}` : ''}`}
            />
          ))}
        </AgCard>
      )}
    </AgScreen>
  );
}

export function AdminSystemView() {
  const { api } = useSteerApis();
  const o = useOverlay();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [maxOfflineDays, setMaxOfflineDays] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const editOfflineAllowance = () => o.sheet('Offline allowance', (close) => (
    <FormSheetBody
      fields={[{ name: 'days', label: 'Days before online check-in (1 to 90)', required: true,
        keyboardType: 'number-pad', defaultValue: maxOfflineDays == null ? '' : String(maxOfflineDays) }]}
      submitLabel="Save allowance"
      close={close}
      onSubmit={async (values) => {
        const days = Number(values.days);
        if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('Enter a whole number from 1 to 90.');
        await api.request('/v1/admin/settings', { method: 'PUT', body: { max_offline_days: days } });
        setMaxOfflineDays(days);
        o.toast(`Offline allowance set to ${days} day${days === 1 ? '' : 's'}`);
      }}
    />
  ));

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      api.request<AdminStats>('/v1/admin/stats'),
      api.request<{ max_offline_days: number }>('/v1/admin/settings'),
    ])
      .then(([st, cfg]) => {
        if (cancelled) return;
        setStats(st);
        setMaxOfflineDays(cfg.max_offline_days);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, reloadKey]);

  return (
    <AgScreen
      bg="admin"
      backTo="/me/admin"
      headline={['Platform', 'system.']}
      ctaLabel="Refresh status"
      onCtaPress={() => setReloadKey((k) => k + 1)}
    >
      {error ? (
        <AdminErrorView error={error} what="platform system status" onRetry={() => setReloadKey((k) => k + 1)} />
      ) : loading ? (
        <Skeleton lines={4} />
      ) : (
        <>
          <MetricsCard
            items={[
              { label: 'Users', value: String(stats?.users ?? 0) },
              { label: 'Phones', value: String(stats?.devices ?? 0) },
              { label: 'Outdated', value: String(stats?.outdated_devices ?? 0) },
            ]}
          />
          <AgCard title="Controls">
            <AgRow
              first
              icon="sliders"
              title="Feature switches"
              sub="Turn app areas on or off globally or per user"
              chev
              onPress={() => router.navigate('/me/admin/features' as never)}
            />
            <AgRow
              icon="cloud"
              title="App updates"
              sub="Check OTA update and version policy status"
              chev
              onPress={() => router.navigate('/me/admin/updates' as never)}
            />
            <AgRow
              icon="clock"
              title="Offline allowance"
              sub={maxOfflineDays != null ? `${maxOfflineDays} day(s) before check-in required` : '—'}
              chev
              onPress={editOfflineAllowance}
            />
            <AgRow icon="phone" title="Version policies" sub="Minimum and latest app versions by platform" chev
              onPress={() => router.navigate('/me/admin/policies' as never)} />
          </AgCard>
          {(stats?.devices_by_version ?? []).length > 0 ? (
            <AgCard title="App versions in use">
              {(stats?.devices_by_version ?? []).map((v, idx) => (
                <AgRow
                  key={`${v.platform}-${v.app_version}-${idx}`}
                  first={idx === 0}
                  icon="grid"
                  title={`${v.platform || 'unknown'} · v${v.app_version || '—'}`}
                  value={`${v.devices} phone(s)`}
                />
              ))}
            </AgCard>
          ) : null}
        </>
      )}
    </AgScreen>
  );
}
