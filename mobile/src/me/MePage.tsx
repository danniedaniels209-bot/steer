import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { meApi, type ApiRecord } from '@/api/me';
import { ago, call, Card, DataView, EmptyState, GoButton, Headline, Page, Row, Screen, StTop, Sub, TipTarget, useEngine, useOverlay } from '@/ui';
import { color, type } from '@/ui/tokens';

type Item = { title: string; sub: string; route?: string; icon: 'me' | 'grid' | 'shield' | 'spark' | 'bell' | 'undo' | 'book' | 'cal' | 'check' | 'doc' | 'mail' | 'chat' | 'mic' };
const nav = (path: string) => router.push(path as never);
const items: Record<string, Item[]> = {
  '/me': [
    { title: 'Appearance & accessibility', sub: 'Theme, contrast and text size', route: '/me/appearance', icon: 'me' },
    { title: 'My AI', sub: 'Models, voice and web search', route: '/me/ai', icon: 'spark' },
    { title: 'What STEER knows', sub: 'Review and manage saved memories', route: '/me/memory', icon: 'book' },
    { title: 'Notifications', sub: 'Quiet hours and alerts', route: '/me/notifications', icon: 'bell' },
    { title: 'Connected services', sub: 'Accounts and integrations', route: '/me/services', icon: 'grid' },
    { title: 'Security', sub: 'Sign-in, API keys and devices', route: '/me/security', icon: 'shield' },
    { title: 'Offline & sync', sub: 'Connection and synchronization', route: '/me/sync', icon: 'undo' },
    { title: 'Routines', sub: 'Recurring scheduled work', route: '/me/routines', icon: 'cal' },
    { title: 'Night work', sub: 'Schedule and limits', route: '/me/night', icon: 'spark' },
    { title: 'Admin console', sub: 'Platform operations', route: '/me/admin', icon: 'shield' },
  ],
  '/me/appearance': [
    { title: 'Text size', sub: 'Adjust readable text size', route: '/me/appearance/text', icon: 'me' },
    { title: 'Reduced motion', sub: 'Use calmer animation', route: '/me/appearance/motion', icon: 'undo' },
    { title: 'High contrast', sub: 'Make controls easier to locate', route: '/me/appearance/contrast', icon: 'check' },
  ],
  '/me/security': [
    { title: 'Profile & sign-in', sub: 'Your account details', route: '/me/profile', icon: 'me' },
    { title: 'API keys', sub: 'Create and review access keys', route: '/me/security/keys', icon: 'shield' },
    { title: 'App lock', sub: 'Device lock availability', route: '/me/security/lock', icon: 'shield' },
    { title: 'Signed-in devices', sub: 'Review and sign out installations', route: '/me/devices', icon: 'me' },
  ],
  '/me/ai': [
    { title: 'Provider keys', sub: 'Use your own AI provider keys', route: '/me/ai/keys', icon: 'shield' },
    { title: 'Model preferences', sub: 'Current Smart and Fast models', route: '/me/ai/models', icon: 'spark' },
    { title: 'Voice', sub: 'Voice preferences', route: '/me/ai/voice', icon: 'mic' },
    { title: 'Web search', sub: 'Manage search provider access', route: '/me/ai/search', icon: 'grid' },
  ],
  '/me/notifications': [
    { title: 'Quiet hours', sub: 'Choose when non-urgent alerts pause', route: '/me/quiet-hours', icon: 'bell' },
    { title: 'Jobs', sub: 'Briefings and task updates', route: '/me/notifications/jobs', icon: 'cal' },
    { title: 'People', sub: 'Messages and mentions', route: '/me/notifications/people', icon: 'chat' },
  ],
  '/me/services': [
    { title: 'Email inbox and forwarding', sub: 'Email connection status and setup', route: '/me/services/forwarding', icon: 'mail' },
    { title: 'Telegram', sub: 'Link a chat with a one-time code', route: '/me/services/telegram', icon: 'chat' },
    { title: 'Calendar', sub: 'Calendar connection status', route: '/me/services/calendar', icon: 'cal' },
  ],
  '/me/admin': [
    { title: 'Users', sub: 'Platform accounts', route: '/me/admin/users', icon: 'me' },
    { title: 'Devices', sub: 'Platform installations', route: '/me/admin/devices', icon: 'grid' },
    { title: 'Audit events', sub: 'Recorded platform actions', route: '/me/admin/audit', icon: 'doc' },
    { title: 'Platform versions', sub: 'Current release and version state', route: '/me/admin/system', icon: 'shield' },
    { title: 'Releases', sub: 'Release metadata', route: '/me/admin/releases', icon: 'grid' },
  ],
};
const config: Record<string, { title: string; sub: string; endpoint?: string; empty: string; tip?: string }> = {
  '/me': { title: 'Settings', sub: 'Your account and STEER preferences.', empty: 'Profile information is not available.', tip: 'Manage your STEER account and preferences here.' },
  '/me/appearance': { title: 'Appearance & accessibility', sub: 'Choose comfortable display preferences.', endpoint: '/v1/ai/preferences', empty: 'No saved appearance preferences.' },
  '/me/appearance/text': { title: 'Text size', sub: 'Choose a comfortable reading size.', empty: 'Text size controls are not exposed by the current mobile API.' },
  '/me/appearance/motion': { title: 'Reduced motion', sub: 'Use calmer, simpler animation.', empty: 'Motion preferences are not exposed by the current mobile API.' },
  '/me/appearance/contrast': { title: 'High contrast', sub: 'Make control outlines easier to see.', empty: 'Contrast preferences are not exposed by the current mobile API.' },
  '/me/profile': { title: 'Your profile', sub: 'Review the account details STEER has for you.', endpoint: '/v1/auth/me', empty: 'Profile details are not available.' },
  '/me/security': { title: 'Security', sub: 'Review account access and devices.', endpoint: '/v1/auth/api-keys', empty: 'No API keys are connected.' },
  '/me/security/keys': { title: 'API keys', sub: 'Keys are displayed only when created.', endpoint: '/v1/auth/api-keys', empty: 'No API keys have been created.' },
  '/me/security/password': { title: 'Password', sub: 'Password changes are managed by your account provider.', empty: 'Password change is not available in this app.' },
  '/me/security/lock': { title: 'App lock', sub: 'Use your device security to protect STEER.', empty: 'App lock controls are not available on this device.' },
  '/me/ai': { title: 'My AI', sub: 'Review model and provider preferences.', endpoint: '/v1/ai/preferences', empty: 'No AI preferences have been saved.' },
  '/me/ai/keys': { title: 'Provider keys', sub: 'Review connected provider key status.', endpoint: '/v1/providers/keys', empty: 'No provider keys are connected.' },
  '/me/ai/models': { title: 'Model preferences', sub: 'Current model choices from your account.', endpoint: '/v1/ai/preferences', empty: 'No model preferences have been saved.' },
  '/me/ai/voice': { title: 'Voice', sub: 'Review your voice preference.', endpoint: '/v1/ai/preferences', empty: 'No voice preference has been saved.' },
  '/me/ai/search': { title: 'Web search', sub: 'Review the configured search key.', endpoint: '/v1/search/keys', empty: 'No search key is configured.' },
  '/me/memory': { title: 'What STEER knows', sub: 'Review or remove information saved to personalize your work.', endpoint: '/v1/memory', empty: 'No memories are saved yet.' },
  '/me/notifications': { title: 'Notifications', sub: 'Set a quiet window for non-urgent alerts.', endpoint: '/v1/notifications/prefs', empty: 'Notification preferences are unavailable.' },
  '/me/quiet-hours': { title: 'Quiet hours', sub: 'Pause non-urgent notifications during your chosen hours.', endpoint: '/v1/notifications/prefs', empty: 'Quiet-hour preferences are not available.' },
  '/me/notifications/jobs': { title: 'Job notifications', sub: 'Briefings and task updates.', endpoint: '/v1/notifications/prefs', empty: 'Notification preferences are unavailable.' },
  '/me/notifications/people': { title: 'People notifications', sub: 'Messages and mentions.', endpoint: '/v1/notifications/prefs', empty: 'Notification preferences are unavailable.' },
  '/me/services': { title: 'Connected services', sub: 'Review integrations before linking accounts.', empty: 'Service status is not available.' },
  '/me/services/telegram': { title: 'Telegram', sub: 'Check link status before creating a one-time code.', endpoint: '/v1/telegram/status', empty: 'Telegram is not linked.' },
  '/me/services/calendar': { title: 'Calendar', sub: 'Calendar connection is managed from Calendar.', empty: 'No calendar connection status is available.' },
  '/me/services/forwarding': { title: 'Forwarded mail', sub: 'Email forwarding setup is managed in Email.', empty: 'No forwarding status is available.' },
  '/me/sync': { title: 'Offline & sync', sub: 'Check your connection to STEER.', endpoint: '/v1/auth/me', empty: 'Connection details are unavailable.' },
  '/me/devices': { title: 'Signed-in devices', sub: 'Review the devices with access to your account.', endpoint: '/v1/devices', empty: 'No devices are registered to this account.' },
  '/me/routines': { title: 'Routines', sub: 'Review scheduled work from your account.', endpoint: '/v1/scheduler/schedules', empty: 'No routines are scheduled.' },
  '/me/night': { title: 'Night work', sub: 'Review night-work settings and limits.', endpoint: '/v1/nightshift/config', empty: 'No night-work schedule is configured.' },
  '/me/admin': { title: 'Platform admin', sub: 'Platform operations require an administrator account.', endpoint: '/v1/admin/stats', empty: 'Admin data is not available for this account.' },
  '/me/admin/users': { title: 'Users', sub: 'Platform accounts.', endpoint: '/v1/admin/users', empty: 'No users are available.' },
  '/me/admin/devices': { title: 'Devices', sub: 'Platform installations.', endpoint: '/v1/admin/devices', empty: 'No devices are available.' },
  '/me/admin/audit': { title: 'Audit events', sub: 'Recorded platform actions.', endpoint: '/v1/admin/audit', empty: 'No audit events are available.' },
  '/me/admin/system': { title: 'Platform versions', sub: 'Current platform version data.', endpoint: '/v1/admin/stats', empty: 'No platform version data is available.' },
  '/me/admin/releases': { title: 'Releases', sub: 'Current release metadata.', endpoint: '/v1/admin/updates/releases', empty: 'No release metadata is available.' },
};
function records(value: unknown): ApiRecord[] {
  const rows = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
  return rows.filter((item): item is ApiRecord => !!item && typeof item === 'object');
}
function label(row: ApiRecord, keys: string[], fallback: string) {
  for (const key of keys) if (typeof row[key] === 'string' && row[key]) return row[key] as string;
  return fallback;
}
function rowsFor(path: string, rows: ApiRecord[]) {
  return rows.map((row, i) => {
    const id = typeof row.id === 'string' || typeof row.id === 'number' ? String(row.id) : '';
    const detail = path === '/me/devices' ? `/me/devices/${encodeURIComponent(id)}` : path === '/me/memory' ? `/me/memory/${encodeURIComponent(id)}` : path === '/me/routines' ? `/me/routines/${encodeURIComponent(id)}` : path === '/me/admin/users' ? `/me/admin/users/${encodeURIComponent(id)}` : path === '/me/admin/devices' ? `/me/admin/devices/${encodeURIComponent(id)}` : undefined;
    const sub = label(row, ['status', 'category', 'platform', 'cron_expr', 'version', 'created_at'], '');
    return <Row key={id || `${path}-${i}`} first={i === 0} icon={path.includes('admin') ? 'shield' : path.includes('memory') ? 'book' : 'grid'} title={label(row, ['display_name', 'name', 'summary', 'email', 'provider', 'version', 'action', 'id'], 'Account record')} sub={sub ? `${sub}${typeof row.created_at === 'string' ? ` · ${ago(row.created_at)}` : ''}` : undefined} onPress={detail ? () => nav(detail) : undefined} />;
  });
}

export default function MePage({ path: propPath }: { path?: string }) {
  const params = useLocalSearchParams<{ id?: string }>();
  const path = propPath || '/me';
  const c = config[path] || { title: path.includes('/memory/') ? 'Memory detail' : path.includes('/devices/') ? 'Device details' : path.includes('/routines/') ? 'Routine details' : path.includes('/users/') ? 'User details' : 'Details', sub: 'Review the information returned by STEER.', empty: 'This record is unavailable.' };
  const dynamicEndpoint = path.includes('/memory/') ? `/v1/memory/${encodeURIComponent(String(params.id || ''))}`
    : path.includes('/admin/users/') ? `/v1/admin/users/${encodeURIComponent(String(params.id || ''))}`
      : path.includes('/admin/devices/') ? `/v1/admin/devices/${encodeURIComponent(String(params.id || ''))}`
        : path.includes('/devices/') ? `/v1/devices/${encodeURIComponent(String(params.id || ''))}`
          : path.includes('/routines/') ? `/v1/scheduler/schedules/${encodeURIComponent(String(params.id || ''))}` : undefined;
  const endpoint = dynamicEndpoint || c.endpoint;
  const load = useEngine((api) => endpoint ? meApi.get<unknown>(api, endpoint) : meApi.profile(api), [path, endpoint]);
  const overlay = useOverlay();
  const title = c.title;
  const action = async () => {
    if (path === '/me/security') nav('/me/security/keys');
    else if (path === '/me/services/telegram') {
      overlay.confirm({ title: 'Create a Telegram link code?', note: 'A one-time code will be requested from STEER. Continue only if you are linking your own account.', lines: [['Service', 'Telegram'], ['Effect', 'STEER requests a one-time link code']], confirm: 'Request code', onConfirm: async () => {
        const res = await call((api) => meApi.create<ApiRecord>(api, '/v1/telegram/link', {}));
        return `Link request sent. ${typeof res.code === 'string' ? `Code: ${res.code}` : 'Return here to check the link status.'}`;
      } });
    } else if (path === '/me') {
      overlay.confirm({ title: 'Sign out of STEER?', note: 'This device will need to sign in again.', lines: [['Account', 'Current STEER account'], ['Effect', 'This device will need to sign in again']], confirm: 'Sign out', onConfirm: async () => {
        const api = await import('@/ui/data').then((m) => m.engine());
        await api.logout();
        router.replace('/sign-in' as never);
        return 'Signed out on this device.';
      } });
    } else if (path === '/me/sync') {
      await call((api) => api.me());
      overlay.toast('Connected to STEER');
      load.reload();
    } else if (detail && (path.includes('/memory/') || path.includes('/devices/') || path.includes('/admin/users/') || path.includes('/admin/devices/'))) {
      const id = String(params.id || '');
      const isMemory = path.includes('/memory/');
      const isAdminUser = path.includes('/admin/users/');
      const isAdminDevice = path.includes('/admin/devices/');
      const endpoint = isMemory ? `/v1/memory/${encodeURIComponent(id)}`
        : isAdminDevice ? `/v1/admin/devices/${encodeURIComponent(id)}/sign-out`
          : isAdminUser ? `/v1/admin/users/${encodeURIComponent(id)}/sign-out-all`
            : `/v1/devices/${encodeURIComponent(id)}`;
      const title = isMemory ? 'Forget this memory?' : isAdminUser ? 'Sign out this user everywhere?' : 'Sign out this device?';
      const effect = isMemory ? 'STEER will remove this saved memory.' : isAdminUser ? 'All of this user’s sessions will be signed out.' : 'This installation will lose access to this account.';
      overlay.confirm({ title, note: 'This action cannot be undone from this screen.', lines: [['Record', id], ['Effect', effect]], confirm: isMemory ? 'Forget memory' : 'Sign out', onConfirm: async (): Promise<string> => {
        await call<unknown>((api) => isAdminUser || isAdminDevice ? meApi.create(api, endpoint, {}) : meApi.remove(api, endpoint));
        load.reload();
        return isMemory ? 'Memory forgotten.' : 'Session signed out.';
      } });
    } else overlay.toast('This action is not available in this app yet.');
  };
  const detail = path.includes('/users/') || path.includes('/devices/') || path.includes('/memory/') || path.includes('/routines/');
  return <Screen bg={path.startsWith('/me/admin') ? 'admin' : path.startsWith('/me/ai') || path.startsWith('/me/security') ? 'security' : path.startsWith('/me/memory') ? 'memory' : path.startsWith('/me/notifications') || path === '/me/quiet-hours' ? 'quiet-hours' : 'me-settings'}
    dock={['/me', '/me/sync', '/me/services/telegram'].includes(path) ? <GoButton label={path === '/me' ? 'Sign out' : path === '/me/sync' ? 'Check connection' : 'Request link code'} sub={path === '/me' ? 'This device only' : undefined} onPress={action} /> : (detail && (path.includes('/memory/') || path.includes('/devices/') || path.includes('/admin/users/') || path.includes('/admin/devices/'))) ? <GoButton label={path.includes('/memory/') ? 'Forget memory' : 'Sign out'} onPress={action} /> : path === '/me/memory' ? <GoButton label="Forget all memories" onPress={() => overlay.confirm({ title: 'Forget all memories?', note: 'This will remove every memory saved to personalize STEER.', lines: [['Scope', 'All saved memories'], ['Effect', 'STEER will no longer use these memories']], confirm: 'Forget all', onConfirm: async () => { await call((api) => meApi.remove(api, '/v1/memory')); load.reload(); return 'All memories forgotten.'; } })} /> : undefined}>
    <StTop backTo={path === '/me' ? undefined : path.startsWith('/me/admin') ? '/me/admin' : path.startsWith('/me/services') ? '/me/services' : path.startsWith('/me/security') ? '/me/security' : path.startsWith('/me/ai') ? '/me/ai' : '/me'} />
    <Page>
      <Headline lines={[[title, 'k']]} size="l" />
      <Sub>{c.sub}</Sub>
      {(path === '/me' || path === '/me/profile') && <Card><Row icon="me" first title={load.state === 'ok' && typeof load.data === 'object' && load.data && 'display_name' in load.data ? String((load.data as ApiRecord).display_name || 'Your account') : 'Your account'} sub={load.state === 'ok' && typeof load.data === 'object' && load.data && 'email' in load.data ? String((load.data as ApiRecord).email || '') : 'Profile details are only shown when returned by STEER.'} onPress={() => path === '/me' && nav('/me/profile')} /></Card>}
      {items[path] && <Card>{items[path].map((item, i) => <Row key={item.route} first={i === 0} icon={item.icon} title={item.title} sub={item.sub} onPress={() => item.route && nav(item.route)} />)}</Card>}
      {endpoint && <DataView load={load} what={title.toLowerCase()} reload={load.reload} empty={{ icon: path.includes('admin') ? 'shield' : 'grid', title: c.empty }} emptyWhen={(data) => records(data).length === 0}>
        {(data) => {
          const recordsList = records(data);
          if (path === '/me/night' && recordsList.length) {
            const d = recordsList[0] || {};
            return <Card title="Schedule status"><Row first icon="cal" title={d.config && typeof d.config === 'object' && 'enabled' in d.config ? (d.config as ApiRecord).enabled ? 'Night work on' : 'Night work off' : 'Status unavailable'} sub={JSON.stringify(d.window || 'No schedule window returned')} /></Card>;
          }
          return <Card title={path === '/me/memory' ? 'Saved memories' : path === '/me/routines' ? 'Scheduled work' : undefined}>{rowsFor(path, recordsList)}</Card>;
        }}
      </DataView>}
      {detail && <Card title="Record"><Text style={type.body}>{params.id ? `Record ID: ${String(params.id)}. Details appear when STEER returns this record.` : 'Record details are not available.'}</Text></Card>}
      {path === '/me/sync' && <Card><Row first icon="undo" title="Last sync" sub="Sync history is not exposed by the current mobile API." /></Card>}
      {path === '/me/appearance' && <Card><Text style={[type.body, { color: color.ink2 }]}>STEER’s black, white and orange appearance is applied consistently. Display preferences are shown only when saved by the account.</Text></Card>}
      {path === '/me/security/password' && <EmptyState icon="shield" title="Password management unavailable" text="Your sign-in provider owns password changes. Use its account recovery flow." />}
      {path === '/me/security/lock' && <EmptyState icon="shield" title="Use your device lock" text="App-level lock controls are not exposed by the current mobile API." />}
      {path === '/me/services/calendar' && <Card><Row first icon="cal" title="Calendar" sub="Open Calendar to review available events and connections." onPress={() => nav('/plan/calendar')} /></Card>}
      {path === '/me/services/forwarding' && <Card><Row first icon="mail" title="Email setup" sub="Review inbox and forwarding connections." onPress={() => nav('/email/setup')} /></Card>}
      {c.tip && <TipTarget tip={{ key: 'me-settings', title: 'Settings stay in one place', text: c.tip }}><View style={{ height: 1 }} /></TipTarget>}
    </Page>
  </Screen>;
}
