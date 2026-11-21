/* Me / settings screens, rebuilt to match screens-final. Each screen keeps its image's layout whatever the data
   state: real values when STEER answers, honest "—" / 0 / "Not set" when it doesn't, and one LoadNote line saying
   why. Every write goes through a confirm that shows exactly what changes.
   S27 Settings, N12 Edit profile, S27 Appearance, S28 My AI, S76 Web search key, S29 What STEER knows,
   S31 Notifications, N14 Connected services, N15 Telegram, N16 Offline & sync, S77 My phones, S80 Routines,
   S81 Night work, N13 Security, S92 Platform admin, S95 Release operations, S48 My STEER ID. */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Linking, PixelRatio, Pressable, Share, Switch, Text, View } from 'react-native';
import { getMobileRuntime } from '@/runtime';
import { useFeatureFlags } from '@/features/flags';
import { canShowAdminSwitch, getAdminModeStore, useAdminMode } from './adminMode';
import {
  BackTitle, BigTop, Card, Field, Glass, GoButton, Headline, Icon, LoadNote, Page, Pill, Row, RowCard, Screen, SectionLabel,
  Segmented, SmallButton, Stats, StTop, TipTarget, ToggleRow, ago, call, color as C, dash, dataOf, font, humanize, type,
  useEngine, useOverlay, type IconName,
} from '@/ui';

type J = Record<string, unknown>;
const go = (p: string) => () => router.push(p as never);
const useJ = <T,>(path: string) => useEngine((api) => api.request<T>(path), [path]);
const when = (iso?: unknown) => (typeof iso === 'string' && iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const hour = (h?: unknown) => (typeof h === 'number' ? new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—');

/* ---------------- S27 Settings (Me tab) ---------------- */
type Me = { id?: string; email?: string; display_name?: string | null; locale?: string | null; timezone?: string | null; is_admin?: boolean; role?: string };
export function SettingsScreen() {
  const { flags } = useFeatureFlags();
  const adminMode = useAdminMode();
  const o = useOverlay();
  useEffect(() => { void getMobileRuntime().then((rt) => getAdminModeStore().verify(rt.api)).catch(() => {}); }, []);
  const me = useEngine((api) => api.me() as Promise<Me>, []);
  const m = dataOf(me);
  const automation = () => o.sheet('Offline & automation', (close) => (
    <Card>
      <Row first icon="cloud" title="Offline & sync" sub="Connection and pending changes" onPress={() => { close(); router.push('/me/sync' as never); }} />
      {flags.plan ? <Row icon="cal" title="Routines" sub="Recurring scheduled work" onPress={() => { close(); router.push('/me/routines' as never); }} /> : null}
      <Row icon="moon" title="Night work" sub="Schedule and limits" onPress={() => { close(); router.push('/me/night' as never); }} />
    </Card>));
  const signOut = () => o.confirm({ title: 'Sign out of STEER on this phone?', note: 'Your data stays on your STEER server. Sign in again any time.', lines: [['Account', m?.email ?? '—']], confirm: 'Sign out',
    onConfirm: async () => { const rt = await getMobileRuntime(); await rt.api.logout(); router.replace('/sign-in' as never); return 'Signed out'; } });
  const switchToAdmin = async () => {
    const rt = await getMobileRuntime();
    await getAdminModeStore().setScope(rt.api.scope);
    const entered = await getAdminModeStore().enter(rt.api, '/me');
    if (!entered) o.toast('Administrator access is unavailable.');
  };
  const rows: [IconName, string, string, () => void][] = [
    ['grid', 'Appearance & accessibility', 'Theme, contrast, text size', go('/me/appearance')],
    ['spark', 'My AI', 'Personalization, memory, response style', go('/me/ai')],
    ['bell', 'Privacy & notifications', 'Data, visibility, alerts and updates', go('/me/notifications')],
    ['list', 'Connected services', 'Accounts, integrations, and permissions', go('/me/services')],
    ['shield', 'Security', 'Sign-in, verification, and device management', go('/me/security')],
    ['cloud', 'Offline & automation', 'Offline access, sync, and automated tasks', automation],
    ['grid', 'Spaces', 'Manage your spaces and members', go('/spaces')],
    ['help', 'Customer care', 'Get help, report an issue, or give feedback', go('/care')],
  ];
  return (
    <Screen bg="me-settings" mistTop>
      <Page>
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 38, letterSpacing: -1.2, color: C.ink, marginTop: 26 }}>Settings</Text>
        <LoadNote loads={[me]} reload={me.reload} />
        <Glass strong radius={28} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, marginTop: 16 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}><Icon name="me" size={30} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.headBold, fontSize: 22, color: C.ink }} numberOfLines={1}>{m?.display_name || 'Your profile'}</Text>
            <Text style={type.rowSub} numberOfLines={1}>Locale: {dash(m?.locale)} · Timezone: {dash(m?.timezone)}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {flags.people ? <SmallButton label="My STEER ID" onPress={go('/steer-id')} /> : null}
              <SmallButton label="Edit" icon="pen" onPress={go('/me/profile')} />
            </View>
          </View>
        </Glass>
        {canShowAdminSwitch(adminMode) ? <RowCard icon="shield" title="Switch to Admin" sub="Manage accounts, phones, features and app updates" onPress={() => void switchToAdmin()} /> : null}
        {rows.filter(([, title]) => (title !== 'Spaces' || flags.people) && (title !== 'Customer care' || flags.care))
          .map(([i, t, s, p]) => <RowCard key={t} icon={i} title={t} sub={s} onPress={p} />)}
        <Pressable onPress={signOut} accessibilityRole="button">
          <Glass strong radius={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, marginTop: 14 }}>
            <Icon name="back" /><Text style={type.rowTitle}>Sign out</Text>
          </Glass>
        </Pressable>
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}
/* ---------------- N12 Edit profile ---------------- */
type PeopleMe = { handle?: string; display_name?: string; bio?: string; discoverability?: string; allow_message_requests?: boolean; share_presence?: boolean };
export function EditProfileScreen() {
  const o = useOverlay();
  const [tab, setTab] = useState<'account' | 'people' | 'ai'>('account');
  const me = useEngine((api) => api.me() as Promise<Me>, []);
  const pm = useJ<PeopleMe>('/v1/people/me');
  const ai = useJ<J>('/v1/ai/preferences');
  const em = useJ<{ verified?: boolean; email_verified?: boolean }>('/v1/auth/email/status');
  const m = dataOf(me), p = dataOf(pm), a = dataOf(ai);
  const [f, setF] = useState<Record<string, string>>({});
  const [t, setT] = useState<Record<string, boolean>>({});
  const v = (k: string, d?: unknown) => (f[k] ?? (typeof d === 'string' ? d : ''));
  const b = (k: string, d?: unknown) => (t[k] ?? d === true);
  const save = () => {
    const acct = { display_name: v('display_name', m?.display_name), locale: v('locale', m?.locale), timezone: v('timezone', m?.timezone) };
    const ppl = { handle: v('handle', p?.handle), display_name: v('public', p?.display_name), bio: v('bio', p?.bio), discoverability: b('disc', p?.discoverability === 'public' || p?.discoverability === 'discoverable') ? 'public' : 'connections',
      allow_message_requests: b('req', p?.allow_message_requests), share_presence: b('pres', p?.share_presence) };
    o.confirm({ title: 'Save your profile?', lines: [['Display name', dash(acct.display_name)], ['Locale', dash(acct.locale)], ['Timezone', dash(acct.timezone)], ['Handle', ppl.handle ? `@${ppl.handle}` : '—'], ['Discoverable', ppl.discoverability === 'public' ? 'Yes' : 'No']], confirm: 'Save',
      onConfirm: async () => {
        await call((api) => api.request('/v1/auth/me', { method: 'PATCH', body: Object.fromEntries(Object.entries(acct).filter(([, x]) => x)) }));
        if (ppl.handle) await call((api) => api.request('/v1/people/me', { method: 'PUT', body: ppl }));
        me.reload(); pm.reload(); return 'Profile saved';
      } });
  };
  const verified = dataOf(em)?.verified ?? dataOf(em)?.email_verified;
  const row = (icon: IconName, label: string, sub: string, k: string, d?: unknown) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.hairline }}>
      <Icon name={icon} />
      <View style={{ width: 108 }}><Text style={type.rowTitle}>{label}</Text><Text style={[type.rowSub, { fontSize: 12 }]}>{sub}</Text></View>
      <Field inline value={v(k, d)} onChange={(x) => setF({ ...f, [k]: x })} placeholder={label} />
    </View>);
  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BigTop title="Edit profile" backTo="/me" right={<View style={{ flexDirection: 'row', gap: 6 }}><SmallButton label="Cancel" onPress={() => router.back()} /><SmallButton label="Save" tone="dark" onPress={save} /></View>} />
      <Page>
        <Segmented options={[['account', 'Account'], ['people', 'People'], ['ai', 'AI preferences']]} value={tab} onChange={setTab} />
        <LoadNote loads={[me, pm]} reload={() => { me.reload(); pm.reload(); }} />
        {tab === 'account' ? (
          <Card style={{ paddingBottom: 8 }}>
            {row('me', 'Display name', 'Enter a display name', 'display_name', m?.display_name)}
            {row('grid', 'Locale', 'Select your locale', 'locale', m?.locale)}
            {row('hour', 'Timezone', 'Select your timezone', 'timezone', m?.timezone)}
          </Card>
        ) : null}
        {tab !== 'ai' ? (
          <Card title="People profile" style={{ paddingBottom: 8 }}>
            <Text style={[type.rowSub, { marginBottom: 6 }]}>How you appear to others across STEER.</Text>
            {row('user', 'Handle', 'Your STEER ID', 'handle', p?.handle)}
            {row('me', 'Public name', 'Shown to people', 'public', p?.display_name)}
            {row('pen', 'Short bio', 'A line about you', 'bio', p?.bio)}
            <ToggleRow icon="search" title="Discoverable" sub="Let others find your profile in search." value={b('disc', p?.discoverability === 'public' || p?.discoverability === 'discoverable')} onChange={(x) => setT({ ...t, disc: x })} />
            <ToggleRow icon="chat" title="Message requests" sub="Allow people you don't follow to message you." value={b('req', p?.allow_message_requests)} onChange={(x) => setT({ ...t, req: x })} />
            <ToggleRow icon="wave" title="Presence" sub="Show when you're active on STEER." value={b('pres', p?.share_presence)} onChange={(x) => setT({ ...t, pres: x })} />
          </Card>
        ) : null}
        <Card title="AI preferences">
          <Text style={type.rowSub}>Choose how you interact with AI in STEER.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 8 }}>
            <Pill label={`Smart: ${dash(a?.smart)}`} tone={a?.smart ? 'on' : 'off'} /><Pill label={`Fast: ${dash(a?.fast)}`} tone={a?.fast ? 'on' : 'off'} />
            <Pill label={a?.own_keys_only ? 'Own keys only' : 'STEER keys allowed'} tone={a?.own_keys_only ? 'on' : 'off'} />
          </View>
          <SmallButton label="Change in My AI" onPress={go('/me/ai')} />
        </Card>
        <RowCard icon="mail" title="Email" sub={m?.email ?? 'Your account email.'} right={<Pill label={verified ? 'Verified' : verified === false ? 'Not verified' : '—'} tone={verified ? 'ok' : 'off'} />} onPress={go('/email-verification')} />
        <RowCard icon="refresh" title="Restart onboarding" sub="You'll reset your setup and guided preferences, and can go through onboarding again." right={<SmallButton label="Restart" onPress={go('/onboarding')} />} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S27 Appearance & accessibility (reads the phone's real settings) ---------------- */
export function AppearanceScreen() {
  const [motion, setMotion] = useState<boolean | null>(null);
  const [bold, setBold] = useState<boolean | null>(null);
  useEffect(() => {
    const safe = (f?: () => Promise<boolean>) => { try { return f ? Promise.resolve(f()) : Promise.resolve(null); } catch { return Promise.resolve(null); } };
    void safe(AccessibilityInfo.isReduceMotionEnabled?.bind(AccessibilityInfo)).then(setMotion).catch(() => setMotion(null));
    void safe(AccessibilityInfo.isBoldTextEnabled?.bind(AccessibilityInfo)).then(setBold).catch(() => setBold(null));
    let s: { remove(): void } | undefined;
    try { s = AccessibilityInfo.addEventListener('reduceMotionChanged', setMotion); } catch { s = undefined; }
    return () => s?.remove();
  }, []);
  const scale = PixelRatio.getFontScale();
  const size = scale >= 1.75 ? '200' : scale > 1.1 ? 'large' : 'default';
  const styleCard = (k: string, label: string, dark: boolean, on: boolean, note?: string) => (
    <View key={k} accessible accessibilityLabel={`${label}${on ? ', selected' : ''}${note ? `, ${note}` : ''}`} style={{ flex: 1, borderRadius: 18, padding: 10, borderWidth: on ? 2 : 1, borderColor: on ? C.orange : 'rgba(0,0,0,0.1)', backgroundColor: dark ? '#1C1C1C' : 'rgba(255,255,255,0.88)', opacity: note ? 0.6 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: dark ? '#fff' : C.ink }}>{label}</Text>
        <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: on ? C.orange : dark ? '#fff' : C.ink3, backgroundColor: on ? C.orange : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="check" size={11} color="#fff" strokeWidth={2.5} /> : null}</View>
      </View>
      <View style={{ height: 6, width: '60%', borderRadius: 3, marginTop: 14, backgroundColor: dark ? '#555' : '#CFCFCF' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingLeft: 8, paddingRight: 3, height: 24, borderRadius: 12, backgroundColor: '#111' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 10, color: '#fff' }}>Continue</Text><View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.orange }} />
      </View>
      {note ? <Text style={{ fontFamily: font.body, fontSize: 11, color: dark ? '#ddd' : C.ink3, marginTop: 8 }}>{note}</Text> : null}
    </View>);
  const radio = (k: string, label: string) => (
    <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 16, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: size === k ? 1.5 : 0, borderColor: C.orange }} accessible accessibilityLabel={`${label}${size === k ? ', your phone uses this' : ''}`}>
      <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: size === k ? C.orange : C.ink3, alignItems: 'center', justifyContent: 'center' }}>{size === k ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.orange }} /> : null}</View>
      <Text style={type.rowTitle}>{label}</Text>
    </View>);
  return (
    <Screen bg="me-settings" mistTop nav={false} dock={<GoButton label="Open phone settings" sub="Text size, motion and contrast follow your phone" onPress={() => void Linking.openSettings()} />}>
      <BackTitle title="Appearance & accessibility" sub="Make STEER look and feel right for you." backTo="/me" />
      <Page>
        <SectionLabel right="Choose how STEER looks across the app.">Visual style</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {styleCard('light', 'STEER Light', false, true)}{styleCard('dark', 'STEER Dark', true, false, 'Not available yet')}{styleCard('system', 'System', false, false, 'Not available yet')}
        </View>
        <SectionLabel right="STEER follows your phone's text size. Larger sizes reflow content so it stays easy to read.">Text size</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>{radio('default', 'Default (100%)')}{radio('large', 'Large')}{radio('200', '200% (reflow)')}</View>
          <Glass strong radius={20} style={{ flex: 1, padding: 14, marginTop: 8 }}>
            <Text style={{ fontFamily: font.headBold, fontSize: 21, color: C.ink }}>Sample heading</Text>
            <Text style={[type.body, { fontSize: 13 }]}>This is sample body text at your phone&apos;s current size.</Text>
          </Glass>
        </View>
        <Card>
        <ToggleRow first icon="wave" title="Reduced / calm motion" sub={motion === null ? 'Set in your phone settings.' : 'Use calmer, simpler animations. Follows your phone.'} value={!!motion} onChange={() => void Linking.openSettings()} />
        <ToggleRow icon="check" title="High-contrast control outlines" sub="Bold text and contrast follow your phone settings." value={!!bold} onChange={() => void Linking.openSettings()} />
        </Card>
        <RowCard dark icon="spark" title="Changes preview instantly" sub="Your phone's text size and motion settings apply across STEER straight away." />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S28 My AI ---------------- */
type PKey = { id: string; provider: string; label: string; last4: string; enabled: boolean; priority: number; created_at: string };
type Prefs = { smart?: string | null; fast?: string | null; embed?: string | null; own_keys_only?: boolean; natural_voice?: boolean };
export function MyAIScreen() {
  const o = useOverlay();
  const keys = useJ<PKey[]>('/v1/providers/keys');
  const prefs = useJ<Prefs>('/v1/ai/preferences');
  const [route, setRoute] = useState<'smart' | 'fast' | 'embed'>('smart');
  const ks = dataOf(keys) ?? [], pf = dataOf(prefs);
  const setPref = (body: Prefs, what: string) => o.confirm({ title: 'Change AI preferences?', lines: Object.entries(body).map(([k, v]) => [humanize(k), typeof v === 'boolean' ? (v ? 'On' : 'Off') : dash(v)]), confirm: 'Save', note: what,
    onConfirm: async () => { await call((api) => api.request('/v1/ai/preferences', { method: 'PUT', body: { ...pf, ...body } })); prefs.reload(); return 'Saved'; } });
  const providers = [...new Set(ks.filter((k) => k.enabled).map((k) => k.provider))];
  const pick = (r: 'smart' | 'fast' | 'embed') => o.sheet(`${humanize(r)} provider`, (close) => (
    <Card>
      <Row first icon="spark" title="STEER default" sub="Let STEER choose" onPress={() => { close(); setPref({ [r]: null }, 'STEER picks the provider.'); }} />
      {providers.map((p) => <Row key={p} icon="shield" title={humanize(p)} sub="Your key" onPress={() => { close(); setPref({ [r]: p }, `Uses your ${humanize(p)} key.`); }} />)}
    </Card>));
  const toggleKey = (k: PKey) => o.confirm({ title: `${k.enabled ? 'Turn off' : 'Turn on'} ${k.label || humanize(k.provider)}?`, lines: [['Key', `•••• ${k.last4}`], ['Enabled', k.enabled ? 'Off' : 'On']], confirm: k.enabled ? 'Turn off' : 'Turn on',
    onConfirm: async () => { await call((api) => api.request(`/v1/providers/keys/${k.id}`, { method: 'PATCH', body: { enabled: !k.enabled } })); keys.reload(); return 'Saved'; } });
  const test = (k: PKey) => call((api) => api.request<J>(`/v1/providers/keys/${k.id}/test`, { method: 'POST' })).then((r) => o.toast(r.ok === false ? `Test failed: ${dash(r.error)}` : 'Key works')).catch((e: Error) => o.toast(e.message));
  return (
    <Screen bg="me-settings" mistTop nav={false} dock={<GoButton label="Add key" onPress={go('/me/ai/keys')} />}>
      <BackTitle title="My AI" sub="Manage your AI providers and model preferences." backTo="/me" />
      <Page>
        <LoadNote loads={[keys, prefs]} reload={() => { keys.reload(); prefs.reload(); }} />
        <SectionLabel>Provider keys</SectionLabel>
        {ks.length === 0 ? <RowCard icon="shield" title="No provider keys yet" sub="STEER uses its own AI until you add a key." onPress={go('/me/ai/keys')} /> : ks.map((k) => (
          <Glass key={k.id} strong radius={22} style={{ padding: 16, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink }}>{k.label || humanize(k.provider)}</Text><Text style={type.rowSub}>•••• •••• {k.last4} · Priority {k.priority}</Text></View>
              <Text style={[type.rowSub, { marginRight: 8 }]}>Enabled</Text><Switch value={k.enabled} onValueChange={() => toggleKey(k)} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" accessibilityLabel={`${k.label} enabled`} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}><SmallButton label="Edit" icon="pen" onPress={go('/me/ai/keys')} /><SmallButton label="Test" icon="play" tone="dark" onPress={() => void test(k)} /></View>
          </Glass>))}
        <SectionLabel>Model preferences</SectionLabel>
        <Segmented options={[['smart', 'Smart'], ['fast', 'Fast'], ['embed', 'Embed']]} value={route} onChange={setRoute} />
        <Card>
          {(['smart', 'fast', 'embed'] as const).map((r, i) => <Row key={r} first={i === 0} icon={r === route ? 'spark' : 'grid'} title={`${humanize(r)} provider`} value={pf?.[r] ? humanize(String(pf[r])) : 'STEER default'} onPress={() => pick(r)} />)}
        </Card>
        <Card>
          <ToggleRow first icon="shield" title="Own keys only" sub="Use only your added keys for all routes." value={!!pf?.own_keys_only} onChange={(x) => setPref({ own_keys_only: x }, x ? 'If your keys fail, STEER will not fall back to its own.' : 'STEER may use its own AI when your keys are not set.')} />
          <ToggleRow icon="mic" title="Natural voice" sub="Use a natural voice for spoken replies." value={!!pf?.natural_voice} onChange={(x) => setPref({ natural_voice: x }, 'Spoken replies only.')} />
        </Card>
        <RowCard icon="search" title="Web search" sub="Manage search provider access" onPress={go('/me/ai/search')} />
        <RowCard icon="book" title="What STEER knows" sub="Review and manage saved memories" onPress={go('/me/memory')} />
        <RowCard icon="spark" title="Capability impact" sub="Route choice affects quality, speed and available features." />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S76 Web search key ---------------- */
type SearchKeys = { tavily?: { label?: string; last4?: string; enabled?: boolean } | null; storage_available?: boolean; using?: string };
type Guide = { title?: string; why?: string; free_plan?: string; signup_url?: string; steps?: { n: number; title: string }[] };
export function WebSearchScreen() {
  const o = useOverlay();
  const keys = useJ<SearchKeys>('/v1/search/keys');
  const guide = useJ<Guide>('/v1/search/keys/guide');
  const k = dataOf(keys), g = dataOf(guide), cur = k?.tavily;
  const [label, setLabel] = useState(''), [secret, setSecret] = useState(''), [valid, setValid] = useState<string>('');
  const save = () => {
    if (!secret.trim() && !cur) return o.toast('Paste your key first');
    o.confirm({ title: 'Save this search key?', lines: [['Provider', 'Tavily'], ['Label', label || cur?.label || 'Tavily search'], ['Key', secret ? `•••• ${secret.slice(-4)}` : `•••• ${dash(cur?.last4)}`]], confirm: 'Save key',
      onConfirm: async () => { await call((api) => api.request('/v1/search/keys/tavily', { method: secret ? 'PUT' : 'PATCH', body: secret ? { api_key: secret.trim(), label: label || 'Tavily search', test: true } : { label } })); setSecret(''); keys.reload(); return 'Key saved'; } });
  };
  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BackTitle title="Web search key" sub="Connect a provider key to enable web search in STEER." backTo="/me/ai" backLabel="My AI" />
      <Page>
        <LoadNote loads={[keys, guide]} reload={() => { keys.reload(); guide.reload(); }} />
        <Glass dark radius={24} style={{ padding: 16, marginTop: 14 }}>
          <Text style={{ fontFamily: font.headBold, fontSize: 22, color: '#fff' }}>{g?.title ?? 'Tavily search'}</Text>
          <Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 4 }}>{g?.free_plan ?? '—'}</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#fff', marginTop: 12 }}>Setup steps</Text>
          {(g?.steps ?? []).slice(0, 4).map((s) => <Text key={s.n} style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 4 }}>{s.n}. {s.title}</Text>)}
          <View style={{ marginTop: 10 }}><Pill label={k?.using === 'tavily' ? 'Using your key' : `Using: ${dash(k?.using)}`} tone={k?.using === 'tavily' ? 'on' : 'off'} /></View>
        </Glass>
        <RowCard icon="share" title="Open provider site" onPress={() => g?.signup_url && void Linking.openURL(g.signup_url)} />
        <SectionLabel>Key</SectionLabel>
        <Card style={{ paddingBottom: 14 }}>
          <Field label="Label" value={label} onChange={setLabel} placeholder={cur?.label || 'Tavily search'} />
          <Field label="Secret key" value={secret} onChange={setSecret} placeholder={cur ? `•••• ${dash(cur.last4)} (saved)` : 'Paste your key'} secure />
          <Text style={[type.rowSub, { marginTop: 10 }]}>Enabled: {cur ? (cur.enabled === false ? 'Off' : 'On') : 'No key saved'}</Text>
        </Card>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <View style={{ flex: 1 }}><GoButton label="Save key" onPress={save} /></View>
          <SmallButton label={valid || 'Test key'} icon={valid === 'Valid' ? 'check' : undefined} onPress={() => call((api) => api.request<J>('/v1/search/keys/tavily/test', { method: 'POST' })).then((r) => setValid(r.ok === false ? 'Not valid' : 'Valid')).catch((e: Error) => o.toast(e.message))} disabled={!cur} />
        </View>
        <RowCard icon="trash" title="Remove key" sub="This will delete the key from STEER and disable web search." onPress={() => cur ? o.confirm({ title: 'Remove your search key?', lines: [['Key', `•••• ${dash(cur.last4)}`], ['Can it be undone', 'No']], confirm: 'Remove',
          onConfirm: async () => { await call((api) => api.request('/v1/search/keys/tavily', { method: 'DELETE' })); keys.reload(); return 'Key removed'; } }) : o.toast('No key saved')} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S29 What STEER knows ---------------- */
type Mem = { id: string; category: string; content: string; summary?: string | null; source: string; pinned: boolean; updated_at: string };
const CATS: [string, string][] = [['all', 'All'], ['preference', 'Preferences'], ['person', 'People'], ['goal', 'Goals'], ['routine', 'Routines']];
export function MemoryScreen() {
  const o = useOverlay();
  const [q, setQ] = useState(''), [cat, setCat] = useState('all');
  const mem = useEngine((api) => api.request<Mem[]>(`/v1/memory?limit=100${cat !== 'all' ? `&category=${cat}` : ''}${q.trim().length > 1 ? `&q=${encodeURIComponent(q.trim())}` : ''}`), [cat, q]);
  const list = dataOf(mem) ?? [];
  const add = () => { let text = ''; o.sheet('Add a memory', (close) => (
    <View style={{ gap: 12 }}>
      <Field multiline value="" onChange={(x) => { text = x; }} placeholder="Something STEER should remember" />
      <GoButton label="Save memory" onPress={() => { close(); if (!text.trim()) return; o.confirm({ title: 'Save this memory?', lines: [['Memory', text.trim()]], confirm: 'Save',
        onConfirm: async () => { await call((api) => api.request('/v1/memory', { method: 'POST', body: { content: text.trim(), category: cat === 'all' ? 'fact' : cat } })); mem.reload(); return 'Saved'; } }); }} />
    </View>)); };
  const pin = (m: Mem) => call((api) => api.request(`/v1/memory/${m.id}`, { method: 'PATCH', body: { pinned: !m.pinned } })).then(() => mem.reload()).catch((e: Error) => o.toast(e.message));
  return (
    <Screen bg="memory" mistTop nav={false}>
      <BigTop title="What STEER knows" backTo="/me/ai" />
      <Page>
        <Field icon="search" value={q} onChange={setQ} placeholder="Search memories..." />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {CATS.map(([k, l]) => <SmallButton key={k} label={l} tone={cat === k ? 'dark' : 'outline'} onPress={() => setCat(k)} />)}
        </View>
        <LoadNote loads={[mem]} reload={mem.reload} />
        {mem.state === 'ok' && list.length === 0 ? <RowCard icon="book" title="Nothing saved yet" sub="Memories STEER keeps about you appear here. Add one any time." /> : null}
        {list.map((m) => (
          <Pressable key={m.id} onPress={go(`/me/memory/${m.id}`)} accessibilityRole="button">
            <Glass strong radius={22} style={{ padding: 14, marginTop: 10, borderWidth: m.pinned ? 1.5 : 0, borderColor: C.orange }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <Text style={[type.rowTitle, { flex: 1 }]} numberOfLines={2}>{m.summary || m.content}</Text>
                <Pressable onPress={() => void pin(m)} accessibilityRole="button" accessibilityLabel={m.pinned ? 'Unpin' : 'Pin'} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="pin" size={18} color={m.pinned ? C.orange : C.ink} /></Pressable>
              </View>
              <Text style={[type.rowSub, { fontSize: 12 }]}>{humanize(m.category)} · Source: {humanize(m.source)} · Updated {when(m.updated_at)}</Text>
            </Glass>
          </Pressable>))}
        <View style={{ marginTop: 14 }}><GoButton label="Add a memory" onPress={add} /></View>
        <RowCard icon="share" title="Export my memories" sub="Exporting is not available right now." right={<Pill label="Unavailable" />} />
        <RowCard icon="trash" title="Forget all" sub="Permanently remove all memories STEER has about you." onPress={() => o.confirm({ title: 'Forget everything STEER knows about you?', lines: [['Memories', String(list.length || 'All')], ['Can it be undone', 'No']], confirm: 'Forget all',
          onConfirm: async () => { await call((api) => api.request('/v1/memory', { method: 'DELETE' })); mem.reload(); return 'Forgotten'; } })} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S31 Notifications (quiet hours) ---------------- */
type NPrefs = { quiet_enabled?: boolean; quiet_start_hour?: number; quiet_end_hour?: number; timezone?: string; digest_non_urgent?: boolean };
export function NotificationsScreen() {
  const o = useOverlay();
  const prefs = useJ<NPrefs>('/v1/notifications/prefs');
  const held = useJ<J[] | { notifications?: J[] }>('/v1/notifications?held=true&limit=50');
  const p = dataOf(prefs);
  const [d, setD] = useState<NPrefs>({});
  const cur = { ...p, ...d };
  const heldN = (() => { const h = dataOf(held); return Array.isArray(h) ? h.length : h?.notifications?.length ?? 0; })();
  const pickHour = (k: 'quiet_start_hour' | 'quiet_end_hour') => o.sheet(k === 'quiet_start_hour' ? 'Quiet hours start' : 'Quiet hours end', (close) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: 24 }, (_, h) => <SmallButton key={h} label={hour(h)} tone={cur[k] === h ? 'dark' : 'outline'} onPress={() => { setD({ ...d, [k]: h }); close(); }} />)}</View>));
  const save = () => o.confirm({ title: 'Save notification settings?', lines: [['Quiet hours', cur.quiet_enabled ? 'On' : 'Off'], ['From', hour(cur.quiet_start_hour)], ['To', hour(cur.quiet_end_hour)], ['Timezone', dash(cur.timezone)], ['Hold non-urgent', cur.digest_non_urgent ? 'Yes' : 'No']], confirm: 'Save',
    onConfirm: async () => { await call((api) => api.request('/v1/notifications/prefs', { method: 'PUT', body: cur })); setD({}); prefs.reload(); return 'Saved'; } });
  return (
    <Screen bg="quiet-hours" mistTop nav={false} dock={<GoButton label="Save preferences" onPress={save} />}>
      <BigTop title="Notifications" backTo="/me" />
      <Page>
        <LoadNote loads={[prefs]} reload={prefs.reload} />
        <Glass strong radius={28} style={{ padding: 18, marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>Quiet hours</Text><Text style={type.rowSub}>Pause non-urgent notifications and stay focused.</Text></View>
            <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}><Icon name="moon" size={28} /></View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <Switch value={!!cur.quiet_enabled} onValueChange={(x) => setD({ ...d, quiet_enabled: x })} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" accessibilityLabel="Quiet hours" />
            <Text style={type.rowTitle}>{p ? (cur.quiet_enabled ? 'On' : 'Off') : '—'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <SmallButton label={`Start ${hour(cur.quiet_start_hour)}`} icon="hour" onPress={() => pickHour('quiet_start_hour')} />
            <SmallButton label={`End ${hour(cur.quiet_end_hour)}`} icon="hour" onPress={() => pickHour('quiet_end_hour')} />
          </View>
          <Text style={[type.rowSub, { marginTop: 8 }]}>Timezone: {dash(cur.timezone)}</Text>
        </Glass>
        <SectionLabel>Notification preferences</SectionLabel>
        <Card>
          <ToggleRow first icon="bellx" title="Hold non-urgent alerts" sub="Briefings, reminders and updates wait for a digest during quiet hours." value={!!cur.digest_non_urgent} onChange={(x) => setD({ ...d, digest_non_urgent: x })} />
        </Card>
        <RowCard dark icon="list" title={`${heldN} notification${heldN === 1 ? '' : 's'} held`} sub="During quiet hours." right={heldN ? <SmallButton label="Show now" tone="orange" onPress={() => call((api) => api.request('/v1/notifications/flush', { method: 'POST' })).then(() => { held.reload(); o.toast('Delivered'); }).catch((e: Error) => o.toast(e.message))} /> : undefined} />
        <RowCard icon="phone" title="Phone permission" sub="Allow notifications from STEER." right={<SmallButton label="Open OS settings" icon="share" onPress={() => void Linking.openSettings()} />} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- N14 Connected services ---------------- */
export function ServicesScreen() {
  const { flags } = useFeatureFlags();
  const mail = useJ<{ accounts: J[] }>('/v1/email/accounts');
  const smtp = useJ<{ configured?: boolean }>('/v1/outbound/smtp');
  const tg = useJ<{ links?: J[]; configured?: boolean }>('/v1/telegram/status');
  const ws = useJ<J[]>('/v1/support/workspaces');
  const loads = [...(flags.email ? [mail, smtp] : []), tg, ...(flags.care ? [ws] : [])];
  const st = (ok: boolean | undefined, on: string, off: string) => (ok === undefined ? <Pill label="—" /> : <Pill label={ok ? on : off} tone={ok ? 'on' : 'off'} />);
  const accounts = dataOf(mail)?.accounts;
  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BackTitle title="Connected services" sub="Link and manage the services you use with STEER." backTo="/me" />
      <Page>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <Text style={[type.rowSub, { flex: 1 }]}>{loads.every((l) => l.state === 'ok') ? 'Last checked just now' : 'Checking…'}</Text>
          <SmallButton label="Refresh" icon="refresh" onPress={() => loads.forEach((l) => l.reload())} />
        </View>
        <LoadNote loads={loads} reload={() => loads.forEach((l) => l.reload())} />
        {flags.email ? <><RowCard big icon="mail" title="Email inbox" right={st(accounts ? accounts.length > 0 : undefined, 'Connected', 'Not set up')} onPress={go('/email/setup')} />
        <RowCard big icon="send" title="Email sender" right={st(dataOf(smtp)?.configured, 'Configured', 'Not set up')} onPress={go('/email/sending')} />
        <RowCard big icon="share" title="Forwarded mail" right={st(accounts ? accounts.length > 0 : undefined, 'Active', 'Off')} onPress={go('/email/forward')} /></> : null}
        <RowCard big icon="send" title="Telegram" sub="Link your Telegram account to receive updates." right={st(dataOf(tg) ? (dataOf(tg)?.links?.length ?? 0) > 0 : undefined, 'Linked', 'Not linked')} onPress={go('/me/services/telegram')} />
        {flags.plan ? <RowCard big icon="cal" title="Calendar" right={<Pill label="Built in" tone="on" />} onPress={go('/me/services/calendar')} /> : null}
        {flags.care ? <RowCard big icon="list" title="Business support channels" right={(dataOf(ws)?.length ?? 0) > 0 ? <Pill label={`${dataOf(ws)?.length} workspace${dataOf(ws)?.length === 1 ? '' : 's'}`} tone="on" /> : <Pill label="Choose workspace" solid />} onPress={go('/care/channels')} /> : null}
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- N15 Telegram linking ---------------- */
export function TelegramScreen() {
  const o = useOverlay();
  const st = useJ<{ configured?: boolean; links?: { chat_id: string; username?: string; created_at?: string }[] }>('/v1/telegram/status');
  const [code, setCode] = useState<J | null>(null);
  const s = dataOf(st), linked = (s?.links?.length ?? 0) > 0;
  const gen = () => call((api) => api.request<J>('/v1/telegram/link', { method: 'POST' })).then(setCode).catch((e: Error) => o.toast(e.message));
  const codeText = code ? String(code.code ?? code.token ?? '') : '';
  const steps: [IconName, string][] = [['code', 'Generate code'], ['send', 'Open Telegram'], ['chat', 'Send code to STEER bot'], ['refresh', 'Return and refresh']];
  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BackTitle title="Telegram linking" backTo="/me/services" backLabel="Connected services" />
      <Page>
        <LoadNote loads={[st]} reload={st.reload} />
        <RowCard big icon="clip" title={s ? (linked ? 'Linked' : 'Not linked') : '—'} sub={s?.configured === false ? 'Telegram is not set up on this STEER server yet. Ask your administrator.' : 'Link your Telegram account to STEER to receive updates and messages in Telegram.'} />
        <SectionLabel>Link flow</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {steps.map(([i, t]) => <Glass key={t} strong radius={18} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, gap: 6 }}><Icon name={i} /><Text style={{ fontFamily: font.bodySemi, fontSize: 11.5, textAlign: 'center', color: C.ink }}>{t}</Text></Glass>)}
        </View>
        <Card title="Temporary code" style={{ paddingBottom: 14 }}>
          <Text style={type.rowSub}>Use this one-time code in Telegram: send /link followed by the code to the STEER bot.</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <View style={{ flex: 1, minHeight: 50, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.9)' }}>
              <Text selectable style={{ fontFamily: font.headBold, fontSize: 20, letterSpacing: 3, color: C.ink }}>{codeText || '••••••'}</Text>
            </View>
            <SmallButton label="Share" icon="share" disabled={!codeText} onPress={() => void Share.share({ message: `/link ${codeText}` })} />
            <SmallButton label={codeText ? 'Regenerate' : 'Generate'} icon="refresh" onPress={() => void gen()} disabled={s?.configured === false} />
          </View>
          <View style={{ marginTop: 12 }}><GoButton label="Open Telegram" disabled={!codeText} onPress={() => void Linking.openURL(typeof code?.bot_url === 'string' ? code.bot_url : 'https://t.me')} /></View>
        </Card>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}><SmallButton label="Refresh status" icon="refresh" onPress={st.reload} /></View>
        <SectionLabel>Linked chats</SectionLabel>
        {linked ? s!.links!.map((l) => <RowCard key={l.chat_id} icon="chat" title={l.username ? `@${l.username}` : 'Telegram chat'} sub={`Linked ${when(l.created_at)}`} right={<SmallButton label="Unlink" tone="danger" onPress={() => o.confirm({ title: 'Unlink this Telegram chat?', lines: [['Chat', l.username ? `@${l.username}` : 'Telegram chat']], confirm: 'Unlink',
          onConfirm: async () => { await call((api) => api.request(`/v1/telegram/link/${encodeURIComponent(l.chat_id)}`, { method: 'DELETE' })); st.reload(); return 'Unlinked'; } })} />} />)
          : <RowCard icon="folder" title="No linked chats yet" sub="Link your Telegram account to see it here." />}
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- N16 Offline & sync (the phone's own sync engine) ---------------- */
type SyncInfo = { status: string; message?: string; pending: number; conflicts: { id: string; table: string; createdAt: string }[] };
export function SyncScreen() {
  const o = useOverlay();
  const [info, setInfo] = useState<SyncInfo | null>(null);
  const [err, setErr] = useState('');
  const load = () => getMobileRuntime().then(async (rt) => {
    const [pending, conflicts] = await Promise.all([rt.pendingCount().catch(() => 0), rt.syncConflicts().catch(() => [])]);
    setInfo({ status: rt.syncState.status, message: rt.syncState.message, pending, conflicts: conflicts.map((c) => ({ id: c.id, table: String((c.local as { table?: string }).table ?? 'record'), createdAt: c.createdAt })) });
  }).catch(() => setErr("STEER couldn't start on this device. Close the app and open it again."));
  useEffect(() => { void load(); }, []);
  const online = info?.status === 'idle' || info?.status === 'syncing';
  const resolve = (id: string, how: 'server' | 'copy' | 'discard') => o.confirm({ title: how === 'server' ? 'Keep the server version?' : how === 'copy' ? 'Keep your phone version as a copy?' : 'Discard your pending change?', lines: [['Record', id.slice(0, 8)]], confirm: 'Confirm',
    onConfirm: async () => { const rt = await getMobileRuntime(); if (how === 'copy') await rt.restoreConflictAsCopy(id); else await rt.discardConflict(id); void load(); return 'Done'; } });
  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BackTitle title="Offline & sync" sub="Work anywhere. Your data syncs when you're back online." backTo="/me" />
      <Page>
        {err ? <Text style={[type.body, { color: C.orangeInk, marginTop: 10 }]}>{err}</Text> : null}
        <Glass strong radius={26} style={{ padding: 16, marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={online ? 'check' : 'alert'} color={online ? '#2E9B4F' : C.orangeInk} /><Text style={{ fontFamily: font.headBold, fontSize: 24, color: C.ink }}>{info ? (online ? 'Online' : humanize(info.status.replace('-', ' '))) : '—'}</Text></View>
              <Text style={type.rowSub}>{info?.message ?? (info ? 'Sync runs in the background.' : '')}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {([['Pending', info?.pending ?? '—'], ['Conflict', info?.conflicts.length ?? '—']] as [string, number | string][]).map(([l, v]) => (
              <View key={l} style={{ flex: 1, borderRadius: 16, padding: 12, backgroundColor: l === 'Conflict' && Number(v) > 0 ? 'rgba(255,91,18,0.12)' : 'rgba(255,255,255,0.85)' }}>
                <Text style={{ fontFamily: font.headBold, fontSize: 24, color: C.ink }}>{v}</Text><Text style={type.rowSub}>{l}</Text></View>))}
          </View>
          <View style={{ marginTop: 12 }}><GoButton label="Sync now" onPress={() => getMobileRuntime().then((rt) => rt.refresh()).then(() => { void load(); o.toast('Synced'); }).catch((e: Error) => o.toast(e.message))} /></View>
        </Glass>
        <SectionLabel>Pending records</SectionLabel>
        {info && info.pending === 0 && info.conflicts.length === 0 ? <RowCard icon="check" title="Everything is synced" sub="Changes you make offline wait here until they reach the server." /> : null}
        {info && info.pending > 0 ? <RowCard icon="doc" title={`${info.pending} change${info.pending === 1 ? '' : 's'} waiting`} sub="Waiting to sync to server" right={<Pill label="Pending" />} /> : null}
        {(info?.conflicts ?? []).map((c) => (
          <Glass key={c.id} strong radius={22} style={{ padding: 14, marginTop: 10, borderWidth: 1.5, borderColor: 'rgba(255,91,18,0.4)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="alert" color={C.orangeInk} /><View style={{ flex: 1 }}><Text style={type.rowTitle}>Record conflict</Text><Text style={type.rowSub}>Different changes on this {humanize(c.table)} · {ago(c.createdAt)}</Text></View><Pill label="Conflict" tone="bad" /></View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              <SmallButton label="Keep server copy" tone="dark" onPress={() => resolve(c.id, 'server')} /><SmallButton label="Recover local copy" onPress={() => resolve(c.id, 'copy')} /><SmallButton label="Discard pending" icon="trash" onPress={() => resolve(c.id, 'discard')} />
            </View>
          </Glass>))}
        <RowCard icon="cloud" title="Server & check-in" sub="Sync keeps your local changes and the server in step. Check in when you're online to send your updates and get the latest." />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S77 My phones ---------------- */
type Dev = { id: string; platform?: string; model?: string; os_version?: string; app_version?: string; last_seen?: string; signed_out_at?: string | null; install_id?: string };
export function PhonesScreen() {
  const { flags } = useFeatureFlags();
  const o = useOverlay();
  const devs = useJ<Dev[]>('/v1/devices');
  const list = dataOf(devs) ?? [];
  return (
    <Screen bg="me-settings" mistTop dock={flags.nearby ? <GoButton label="View nearby peers" onPress={go('/nearby')} /> : undefined}>
      <StTop backTo="/me/security" />
      <Page>
        <Headline lines={[['My', 'k'], ['phones.', 'g']]} />
        <LoadNote loads={[devs]} reload={devs.reload} />
        <Card title="Signed-in devices">
          {list.length === 0 ? <Row first icon="phone" title="This phone" sub={devs.state === 'ok' ? 'No other devices signed in' : 'Current device · Platform —'} /> : list.map((d, i) => (
            <Row key={d.id} first={i === 0} icon="phone" title={d.model || humanize(d.platform) || 'Phone'} sub={`${humanize(d.platform) || '—'} · Version ${dash(d.app_version)} · Last seen ${d.last_seen ? ago(d.last_seen) : '—'}`} onPress={go(`/me/devices/${d.id}`)} />))}
        </Card>
        <Card title="Device actions">
          <Row first icon="back" title="Sign out phone" sub="Ends the session on this device" onPress={() => o.confirm({ title: 'Sign out this phone?', lines: [['Device', 'This phone']], confirm: 'Sign out',
            onConfirm: async () => { const rt = await getMobileRuntime(); await rt.api.logout(); router.replace('/sign-in' as never); return 'Signed out'; } })} />
          {flags.nearby ? <Row icon="wave" title="Nearby peers" sub="View separately paired phones" onPress={go('/nearby')} /> : null}
        </Card>
      </Page>
    </Screen>
  );
}

/* ---------------- S80 Routines ---------------- */
type Sched = { id: string; name: string; kind?: string; cron_expr: string; timezone?: string; enabled: boolean; next_run_at?: string | null; last_run_at?: string | null };
const cronText = (c: string) => {
  const [m, h, , , dow] = c.split(' ');
  const t = /^\d+$/.test(h ?? '') && /^\d+$/.test(m ?? '') ? new Date(2000, 0, 1, Number(h), Number(m)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : c;
  const days = dow === '*' ? 'Every day' : dow === '1-5' ? 'Weekdays' : dow === '0' || dow === '7' ? 'Sunday' : dow === '6' ? 'Saturday' : `Days ${dow}`;
  return `${days} · ${t}`;
};
export function RoutinesScreen() {
  const o = useOverlay();
  const [tab, setTab] = useState<'active' | 'paused' | 'history'>('active');
  const sc = useJ<Sched[]>('/v1/scheduler/schedules');
  const all = dataOf(sc) ?? [];
  const rows = tab === 'active' ? all.filter((s) => s.enabled) : tab === 'paused' ? all.filter((s) => !s.enabled) : all.filter((s) => s.last_run_at);
  const toggle = (s: Sched) => o.confirm({ title: `${s.enabled ? 'Pause' : 'Resume'} ${s.name}?`, lines: [['Routine', s.name], ['When', cronText(s.cron_expr)]], confirm: s.enabled ? 'Pause' : 'Resume',
    onConfirm: async () => { await call((api) => api.request(`/v1/scheduler/schedules/${s.id}`, { method: 'PATCH', body: { enabled: !s.enabled } })); sc.reload(); return s.enabled ? 'Paused' : 'Resumed'; } });
  const create = () => router.push({ pathname: '/steer', params: { prefill: 'Set up a routine: ' } } as never);
  return (
    <Screen bg="me-settings" mistTop dock={<GoButton label="Create routine" onPress={create} />}>
      <BigTop title="" backTo="/me" right={<SmallButton label="Add routine" onPress={create} />} />
      <Page>
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 38, letterSpacing: -1.2, color: C.ink, marginTop: 6 }}>Routines</Text>
        <Segmented options={[['active', 'Active'], ['paused', 'Paused'], ['history', 'History']]} value={tab} onChange={setTab} />
        <LoadNote loads={[sc]} reload={sc.reload} />
        {sc.state === 'ok' && rows.length === 0 ? <RowCard icon="cal" title={tab === 'active' ? 'No active routines' : tab === 'paused' ? 'Nothing paused' : 'No runs yet'} sub="Ask STEER to do something on a schedule, like a morning brief." /> : null}
        {rows.map((s) => (
          <Glass key={s.id} strong radius={24} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginTop: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}><Icon name={s.kind === 'briefing' ? 'spark' : 'cal'} size={26} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink }}>{s.name}</Text><Text style={type.rowSub}>{cronText(s.cron_expr)} · {s.enabled ? 'On' : 'Paused'}</Text></View>
            <Switch value={s.enabled} onValueChange={() => toggle(s)} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" accessibilityLabel={`${s.name} on`} />
            <Pressable onPress={go(`/me/routines/${s.id}`)} accessibilityRole="button" accessibilityLabel={`More for ${s.name}`} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="dots" /></Pressable>
          </Glass>))}
      </Page>
    </Screen>
  );
}

/* ---------------- S81 Night work ---------------- */
type NConf = { config?: { enabled?: boolean; max_tasks_per_night?: number; max_ai_calls_per_night?: number; focus_areas?: string[] }; window?: { window_start_hour?: number; window_end_hour?: number; in_window?: boolean } };
type NReport = { cycle?: J | null; tasks?: J[]; approvals?: J[]; pending_questions?: J[] };
export function NightScreen() {
  const o = useOverlay();
  const cf = useJ<NConf>('/v1/nightshift/config');
  const rp = useJ<NReport>('/v1/nightshift/report');
  const c = dataOf(cf), r = dataOf(rp);
  const n = (a?: unknown[]) => a?.length ?? 0;
  const save = (body: J, lines: [string, string][]) => o.confirm({ title: 'Change night work?', lines, confirm: 'Save', onConfirm: async () => { await call((api) => api.request('/v1/nightshift/config', { method: 'PUT', body: { ...c?.config, ...body } })); cf.reload(); return 'Saved'; } });
  const queue = () => { let goal = ''; o.sheet('Queue a task', (close) => (
    <View style={{ gap: 12 }}><Field multiline value="" onChange={(x) => { goal = x; }} placeholder="What should STEER prepare tonight?" />
      <GoButton label="Queue task" onPress={() => { close(); if (!goal.trim()) return; o.confirm({ title: 'Queue this for tonight?', lines: [['Task', goal.trim()]], confirm: 'Queue', note: 'STEER prepares it. Nothing is sent without your approval.',
        onConfirm: async () => { await call((api) => api.request('/v1/nightshift/tasks', { method: 'POST', body: { title: goal.trim().slice(0, 80), goal: goal.trim() } })); rp.reload(); return 'Queued'; } }); }} /></View>)); };
  const cell = (label: string, value: string, icon: IconName, onPress: () => void) => (
    <View style={{ flex: 1 }}><Text style={[type.rowSub, { fontSize: 12 }]}>{label}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 12, paddingHorizontal: 10, marginTop: 4, backgroundColor: 'rgba(255,255,255,0.9)' }}>
        <Text style={[type.rowSub, { flex: 1, color: C.ink }]}>{value}</Text><Icon name={icon} size={16} /></Pressable></View>);
  return (
    <Screen bg="me-settings" mistTop dock={<GoButton label="Run now" onPress={() => o.confirm({ title: 'Run night work now?', lines: [['Queued tasks', String(n(r?.tasks))]], confirm: 'Run now', note: 'Results wait for your review in Decisions.',
      onConfirm: async () => { await call((api) => api.request('/v1/nightshift/run', { method: 'POST' })); rp.reload(); return 'Started'; } })} />}>
      <StTop backTo="/me" />
      <Page>
        <Headline lines={[['Night', 'k'], ['work.', 'g']]} />
        <LoadNote loads={[cf, rp]} reload={() => { cf.reload(); rp.reload(); }} />
        <Card title="Schedule and limits" style={{ paddingBottom: 14 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {cell('Night work', c ? (c.config?.enabled ? 'On' : 'Off') : '—', 'ring', () => c && save({ enabled: !c.config?.enabled }, [['Night work', c.config?.enabled ? 'Off' : 'On']]))}
            {cell('Window', c?.window ? `${hour(c.window.window_start_hour)} – ${hour(c.window.window_end_hour)}` : 'Set schedule', 'hour', () => c && o.sheet('Night work window', (close) => (
              <View style={{ gap: 10 }}>
                <Text style={type.rowSub}>Starts</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{[19, 20, 21, 22, 23, 0, 1].map((h) => <SmallButton key={h} label={hour(h)} tone={c.window?.window_start_hour === h ? 'dark' : 'outline'} onPress={() => { close(); save({ window_start_hour: h, window_end_hour: c.window?.window_end_hour ?? 7 }, [['Starts', hour(h)], ['Ends', hour(c.window?.window_end_hour ?? 7)]]); }} />)}</View>
                <Text style={type.rowSub}>Ends</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{[4, 5, 6, 7, 8, 9].map((h) => <SmallButton key={h} label={hour(h)} tone={c.window?.window_end_hour === h ? 'dark' : 'outline'} onPress={() => { close(); save({ window_start_hour: c.window?.window_start_hour ?? 22, window_end_hour: h }, [['Starts', hour(c.window?.window_start_hour ?? 22)], ['Ends', hour(h)]]); }} />)}</View>
              </View>)))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {cell('Limits', c?.config ? `${dash(c.config.max_tasks_per_night)} tasks · ${dash(c.config.max_ai_calls_per_night)} AI calls` : 'Set limits', 'chev', () => c && o.sheet('Tasks per night', (close) => (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[2, 4, 6, 8, 10].map((x) => <SmallButton key={x} label={String(x)} tone={c.config?.max_tasks_per_night === x ? 'dark' : 'outline'} onPress={() => { close(); save({ max_tasks_per_night: x }, [['Tasks per night', String(x)]]); }} />)}</View>)))}
            {cell('Policy', 'Review rules', 'chev', go('/autonomy'))}
          </View>
        </Card>
        <Card title="Queue"><Row first icon="plus" title="Queue a task" sub="Set a goal and boundaries" onPress={queue} /></Card>
        <Card title="Cycle report">
          <Row first icon="hour" title="Work and approvals" sub={r ? (n(r.tasks) + n(r.approvals) ? `${n(r.tasks)} tasks · ${n(r.approvals)} waiting for you` : 'Nothing waiting') : '—'} onPress={go('/approvals')} />
          <Row icon="help" title="Failures and questions" sub={r ? (n(r.pending_questions) ? `${n(r.pending_questions)} question${n(r.pending_questions) === 1 ? '' : 's'}` : 'Nothing to review') : '—'} onPress={go('/questions')} />
        </Card>
      </Page>
    </Screen>
  );
}

/* ---------------- N13 Security ---------------- */
type AKey = { id: string; name: string; prefix?: string; created_at: string; expires_at?: string | null; revoked_at?: string | null };
export function SecurityScreen() {
  const o = useOverlay();
  const em = useJ<{ email?: string; verified?: boolean; email_verified?: boolean }>('/v1/auth/email/status');
  const keys = useJ<AKey[]>('/v1/auth/api-keys');
  const devs = useJ<Dev[]>('/v1/devices');
  const [sel, setSel] = useState<string | null>(null);
  const ks = (dataOf(keys) ?? []).filter((k) => !k.revoked_at);
  const pick = ks.find((k) => k.id === sel) ?? ks[0];
  const verified = dataOf(em)?.verified ?? dataOf(em)?.email_verified;
  const create = () => { let name = ''; o.sheet('Create API key', (close) => (
    <View style={{ gap: 12 }}><Field value="" onChange={(x) => { name = x; }} placeholder="Key name, for example Automation" />
      <GoButton label="Create key" onPress={() => { close(); if (!name.trim()) return; o.confirm({ title: 'Create this API key?', lines: [['Name', name.trim()], ['Expires', 'In 90 days']], confirm: 'Create',
        onConfirm: async () => { const k = await call((api) => api.request<J>('/v1/auth/api-keys', { method: 'POST', body: { name: name.trim(), expires_in_days: 90 } })); keys.reload();
          const secret = String(k.key ?? k.secret ?? k.token ?? ''); if (secret) o.sheet('Copy your key now', () => <Text selectable style={type.body}>{secret}{'\n\n'}This is the only time STEER shows it.</Text>); return 'Key created'; } }); }} /></View>)); };
  return (
    <Screen bg="security" mistTop nav={false}>
      <BigTop title="Security" sub="Keep your account, access, and devices secure." backTo="/me" />
      <Page>
        <LoadNote loads={[em, keys, devs]} reload={() => { em.reload(); keys.reload(); devs.reload(); }} />
        <RowCard big icon="mail" title="Email verification" sub={verified ? 'Your email is verified and secured.' : 'Verify your email to keep your account secure.'} right={<Pill label={verified ? 'Verified' : verified === false ? 'Verify' : '—'} tone={verified ? 'ok' : 'off'} />} onPress={go('/email-verification')} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 22 }}>
          <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink }}>API keys</Text><Text style={type.rowSub}>Manage programmatic access to your STEER account.</Text></View>
          <SmallButton label="Create API key" tone="dark" onPress={create} />
        </View>
        {keys.state === 'ok' && ks.length === 0 ? <RowCard icon="shield" title="No API keys" sub="Create a key when an integration needs one." /> : null}
        {ks.map((k) => (
          <Pressable key={k.id} onPress={() => setSel(k.id)} accessibilityRole="button" accessibilityState={{ selected: pick?.id === k.id }}>
            <Glass strong radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginTop: 10, borderWidth: pick?.id === k.id ? 1.5 : 0, borderColor: C.orange }}>
              <Icon name="shield" /><View style={{ flex: 1 }}><Text style={type.rowTitle}>{k.name}</Text><Text style={[type.rowSub, { fontSize: 12 }]}>{k.prefix ? `${k.prefix}… · ` : ''}Created {when(k.created_at)}</Text></View>
              <View><Text style={[type.rowSub, { fontSize: 11 }]}>Expires</Text><Text style={[type.rowSub, { fontSize: 12, color: C.ink }]}>{when(k.expires_at)}</Text></View><Pill label="Active" tone="ok" />
            </Glass>
          </Pressable>))}
        {pick ? (
          <>
            <Glass dark radius={22} style={{ padding: 16, marginTop: 12 }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.7)' }}>SELECTED KEY</Text>
              <Text style={{ fontFamily: font.headBold, fontSize: 22, color: '#fff', marginTop: 2 }}>{pick.name}</Text>
              <Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 6 }}>Created {when(pick.created_at)} · Expires {when(pick.expires_at)} · Active</Text>
            </Glass>
            <RowCard icon="shield" title="Revoke API key" sub="This will immediately disable this key and stop all access for any integrations or automations using it." right={<SmallButton label="Revoke" tone="danger" onPress={() => o.confirm({ title: `Revoke ${pick.name}?`, lines: [['Key', pick.name], ['Can it be undone', 'No']], confirm: 'Revoke',
              onConfirm: async () => { await call((api) => api.request(`/v1/auth/api-keys/${pick.id}`, { method: 'DELETE' })); keys.reload(); return 'Revoked'; } })} />} />
          </>) : null}
        <Text style={{ fontFamily: font.headBold, fontSize: 20, color: C.ink, marginTop: 22 }}>My phones</Text>
        <Text style={type.rowSub}>Manage trusted installations and device security.</Text>
        <RowCard big icon="phone" title={devs.state === 'ok' ? `${dataOf(devs)!.length} installation${dataOf(devs)!.length === 1 ? '' : 's'}` : '— installations'} sub="Phones signed in to your account." right={<SmallButton label="Device security" tone="dark" onPress={go('/me/devices')} />} />
        <RowCard icon="shield" title="Password" sub="Change your sign-in password" onPress={go('/me/security/password')} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S92 Platform admin ---------------- */
type AStats = { users?: number; devices?: number; releases?: number; environment?: string };
export function AdminScreen() {
  const { active } = useAdminMode();
  const st = useJ<AStats>('/v1/admin/stats');
  const am = useJ<{ user_id: string }>('/v1/admin/me');
  const releases = useJ<Rel[]>('/v1/admin/updates/releases');
  const s = dataOf(st), forbidden = st.state === 'error' && /403|admin/i.test(st.error.message);
  return (
    <Screen bg="admin" mistTop dock={<GoButton label="View users" onPress={go('/me/admin/users')} disabled={forbidden} />}>
      <StTop backTo={active ? undefined : '/me'} />
      <Page>
        <Headline lines={[['Platform', 'k'], ['admin.', 'g']]} />
        {forbidden ? <RowCard icon="shield" title="Administrators only" sub="Sign in with an administrator account to review platform operations." /> : <LoadNote loads={[st]} reload={st.reload} />}
        {!forbidden ? <>
        <RowCard icon="shield" title="Admin account" sub={dataOf(am)?.user_id ? `Account ID ${dataOf(am)?.user_id}` : 'Loading account'} />
        <Stats items={[['Users', s?.users ?? '—'], ['Devices', s?.devices ?? '—'], ['Releases', releases.state === 'ok' ? (dataOf(releases)?.length ?? 0) : '—']]} />
        <Card title="Platform details">
          <Row first icon="phone" title="Devices" sub="Account · Version · State" onPress={go('/me/admin/devices')} />
          <Row icon="gear" title="Settings and version policy" sub="Current values" onPress={go('/me/admin/system')} />
          <Row icon="history" title="Audit events" sub="Recorded platform actions" onPress={go('/me/admin/audit')} />
          <Row icon="grid" title="Release operations" sub={releases.state === 'ok' ? `${dataOf(releases)?.length ?? 0} releases` : 'View published releases'} onPress={go('/me/admin/releases')} />
          <Row icon="gear" title="Feature switches" sub="Turn app areas on or off, for everyone or one account" onPress={go('/me/admin/features')} />
          <Row icon="refresh" title="App updates" sub="Update status and manual check" onPress={go('/me/admin/updates')} />
        </Card></> : null}
      </Page>
    </Screen>
  );
}

/* ---------------- S95 Release operations ---------------- */
type Rel = { id: string; platform?: string; runtime_version?: string; channel?: string; kind?: string; status?: string; rollout_percent?: number; message?: string; created_at?: string };
export function ReleasesScreen() {
  const o = useOverlay();
  const rl = useJ<Rel[]>('/v1/admin/updates/releases');
  const list = dataOf(rl) ?? [], top = list[0];
  const forbidden = rl.state === 'error' && /403|admin/i.test(rl.error.message);
  const changeRelease = (release: Rel, patch: { status?: string; rollout_percent?: number }) => {
    if (release.rollout_percent === 0 && patch.rollout_percent && !patch.status) patch = { ...patch, status: 'active' };
    const isPause = patch.status === 'paused';
    o.confirm({
      title: patch.status ? `${patch.status === 'active' ? release.rollout_percent === 0 ? 'Roll out' : 'Resume' : 'Pause'} this release?` : 'Change rollout audience?',
      note: isPause ? 'Phones will stop receiving this release until it is resumed.' : 'The change takes effect for new update checks.',
      lines: [['Release ID', release.id], ['Platform', dash(release.platform)], ['Channel', dash(release.channel)],
        ['Current status', dash(release.status)], ['New status', patch.status ?? dash(release.status)],
        ['Current rollout', release.rollout_percent == null ? '—' : `${release.rollout_percent}%`],
        ['New rollout', patch.rollout_percent == null && release.rollout_percent == null ? '—' : `${patch.rollout_percent ?? release.rollout_percent}%`]],
      confirm: patch.status === 'paused' ? 'Pause release' : patch.status === 'active'
        ? release.rollout_percent === 0 ? 'Roll out release' : 'Resume release' : 'Change rollout',
      onConfirm: async () => {
        await call((api) => api.request(`/v1/admin/updates/releases/${encodeURIComponent(release.id)}`, { method: 'PATCH', body: patch }));
        rl.reload();
        return 'Release updated';
      },
    });
  };
  const rollBack = (release: Rel, directive: Rel) => o.confirm({
    title: 'Roll everyone back to the built-in version?',
    note: 'Matching phones will receive the signed rollback directive. Active instant updates for this runtime will be paused.',
    lines: [['Platform', dash(release.platform)], ['Runtime', dash(release.runtime_version)], ['Channel', dash(release.channel)],
      ['Current release', release.id], ['Signed rollback', directive.id], ['Audience', '100% of matching phones']],
    confirm: 'Roll everyone back',
    onConfirm: async () => {
      await call((api) => api.request(`/v1/admin/updates/releases/${encodeURIComponent(directive.id)}`,
        { method: 'PATCH', body: { status: 'active', rollout_percent: 100 } }));
      rl.reload();
      return 'Signed rollback activated';
    },
  });
  return (
    <Screen bg="admin" mistTop dock={<GoButton label="View latest release" disabled={!top} onPress={() => top && o.sheet('Release', () => (
      <Card>{([['Platform', top.platform], ['Runtime', top.runtime_version], ['Channel', top.channel], ['Status', top.status], ['Rollout', top.rollout_percent != null ? `${top.rollout_percent}%` : undefined], ['Note', top.message]] as [string, unknown][]).map(([k, v], i) => <Row key={k} first={i === 0} icon="doc" title={k} value={dash(v)} />)}</Card>))} />}>
      <StTop backTo="/me/admin" />
      <Page>
        <Headline lines={[['Release', 'k'], ['operations.', 'g']]} />
        {forbidden ? <RowCard icon="shield" title="Administrators only" sub="Release tools need an administrator account." /> : <LoadNote loads={[rl]} reload={rl.reload} />}
        <Card title="Release summary">
          <Row first icon="grid" title="Release" sub={`Version ${dash(top?.runtime_version)} · ${dash(humanize(top?.platform))} · ${dash(top?.channel)}`} value={`Status ${dash(top?.status)}`} />
          <Row icon="doc" title="Releases on record" sub={rl.state === 'ok' ? `${list.length}` : '—'} />
        </Card>
        {rl.state === 'ok' && list.length === 0 ? <RowCard icon="grid" title="No releases yet" sub="Signed releases are published from the PC." /> : null}
        {list.map((release) => <Card key={release.id} title={`${humanize(release.platform)} ${dash(release.runtime_version)}`}>
          <Row first icon="grid" title={release.id} sub={`${dash(release.channel)} · ${dash(release.kind)}`} value={dash(release.status)} />
          <Row icon="doc" title={release.kind === 'rollback' ? 'Built-in rollback directive' : 'Instant update (no reinstall)'}
            sub={`${release.message || 'No release note'} · ${when(release.created_at)}`} />
          <Row icon="user" title="Rollout" sub={release.rollout_percent == null ? 'Not available' : `${release.rollout_percent}% of installations`} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <SmallButton label={release.status === 'paused' ? 'Resume' : release.status === 'active' ? 'Pause' : 'Retired'} tone="outline"
              disabled={(release.status !== 'active' && release.status !== 'paused') || release.rollout_percent === 0}
              onPress={() => changeRelease(release, { status: release.status === 'paused' ? 'active' : 'paused' })} />
            {[10, 25, 50, 100].map((percent) => <SmallButton key={percent} label={`${percent}%`} tone={release.rollout_percent === percent ? 'dark' : 'outline'}
              disabled={release.rollout_percent === percent || release.status === 'retired'}
              onPress={() => changeRelease(release, { rollout_percent: percent })} />)}
            {release.kind !== 'rollback' ? <SmallButton label="Roll back everyone" tone="danger"
              disabled={!list.some((r) => r.kind === 'rollback' && r.status !== 'retired' && r.platform === release.platform
                && r.runtime_version === release.runtime_version && r.channel === release.channel)}
              onPress={() => {
                const directive = list.find((r) => r.kind === 'rollback' && r.status !== 'retired' && r.platform === release.platform
                  && r.runtime_version === release.runtime_version && r.channel === release.channel);
                if (directive) rollBack(release, directive);
              }} /> : null}
          </View>
        </Card>)}
        <Card title="Publish and audit">
          <Row first icon="user" title="Version policies" sub="Minimum and latest supported versions" onPress={go('/me/admin/policies')} />
          <Row icon="history" title="Audit log" sub="Outcome · Actor · Time" onPress={go('/me/admin/audit')} />
          <Row icon="shield" title="Publishing stays on your PC" sub="Signed release creation needs the signing key on that machine." />
        </Card>
      </Page>
    </Screen>
  );
}

/* ---------------- S48 My STEER ID ---------------- */
export function SteerIdScreen() {
  const o = useOverlay();
  const { flags } = useFeatureFlags();
  const pm = useJ<PeopleMe & { connect_token?: string; profile_url?: string }>('/v1/people/me');
  const con = useJ<J[]>('/v1/people/connections');
  const p = dataOf(pm);
  const link = p?.profile_url ?? (p?.handle ? `steer://people/${p.handle}${p.connect_token ? `?t=${p.connect_token}` : ''}` : '');
  /* a new account has no STEER ID yet (the engine answers 409 "claim a people handle first") */
  const noHandle = pm.state === 'error' && /409/.test(pm.error.message);
  const [want, setWant] = useState('');
  const claim = () => {
    const h = want.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_.]{3,30}$/.test(h)) return o.toast('Use 3 to 30 letters, numbers, dots or underscores.');
    o.confirm({ title: `Use @${h} as your STEER ID?`, note: 'People can find you by it. You can change it later.', lines: [['STEER ID', `@${h}`]], confirm: 'Use this ID',
      onConfirm: async () => { await call((api) => api.request('/v1/people/me', { method: 'PUT', body: { handle: h } })); pm.reload(); return 'STEER ID saved'; } });
  };
  if (noHandle) return (
    <Screen bg="steer-id" mistTop nav={false}>
      <BigTop title="My STEER ID" backTo="/me" />
      <Page>
        <Glass strong radius={28} style={{ padding: 18, marginTop: 14 }}>
          <Text style={{ fontFamily: font.headBold, fontSize: 22, color: C.ink }}>Choose your STEER ID</Text>
          <Text style={[type.body, { marginTop: 4 }]}>It&apos;s how people find you, connect, chat and share nearby. Your contacts and messages stay private.</Text>
          <Field icon="user" value={want} onChange={setWant} placeholder="yourname" auto="none" />
        </Glass>
        <View style={{ marginTop: 14 }}><GoButton label="Save STEER ID" onPress={claim} /></View>
      </Page>
    </Screen>
  );
  return (
    <Screen bg="steer-id" mistTop nav={false}>
      <BigTop title="My STEER ID" backTo="/me" />
      <Page>
        <LoadNote loads={[pm]} reload={pm.reload} />
        <Glass strong radius={28} style={{ flexDirection: 'row', gap: 16, padding: 18, marginTop: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' }}><Icon name="me" size={34} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.headBold, fontSize: 21, color: C.ink }}>Your public profile</Text>
            <Text style={type.rowSub}>{p?.handle ? `@${p.handle}` : '@—'}</Text>
            <Text style={type.rowSub} numberOfLines={2}>{p?.bio || 'No bio yet.'}</Text>
            <View style={{ marginTop: 8, flexDirection: 'row' }}><SmallButton label="Edit public profile" icon="pen" onPress={go('/me/profile')} /></View>
          </View>
        </Glass>
        <SectionLabel>Your STEER ID</SectionLabel>
        <Glass strong radius={26} style={{ padding: 16, marginTop: 10 }}>
          <View style={{ minHeight: 64, borderRadius: 18, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.92)' }}>
            <Text selectable style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>{p?.handle ?? '—'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <View style={{ flex: 1 }}><SmallButton label="Copy link" icon="clip" tone="dark" disabled={!link} onPress={() => void Share.share({ message: link })} /></View>
            <View style={{ flex: 1 }}><SmallButton label="Share" icon="share" tone="orange" disabled={!link} onPress={() => void Share.share({ message: p?.handle ? `Find me on STEER: @${p.handle}\n${link}` : link })} /></View>
          </View>
          <Pressable onPress={() => o.confirm({ title: 'Rotate your STEER ID link?', note: 'Old links stop working. People already connected stay connected.', lines: [['STEER ID', p?.handle ? `@${p.handle}` : '—']], confirm: 'Rotate',
            onConfirm: async () => { await call((api) => api.request('/v1/people/me/rotate-connect-token', { method: 'POST' })); pm.reload(); return 'New link ready'; } })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 8 }}>
            <Icon name="refresh" size={18} /><Text style={{ fontFamily: font.bodySemi, textDecorationLine: 'underline', color: C.ink }}>Rotate</Text><Text style={[type.rowSub, { flex: 1 }]}>Rotating creates a new STEER ID link.</Text>
          </Pressable>
        </Glass>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Pressable style={{ flex: 1 }} onPress={go('/connections')} accessibilityRole="button"><Glass strong radius={22} style={{ padding: 16 }}><Icon name="user" /><Text style={[type.rowTitle, { marginTop: 8 }]}>Connections</Text><Text style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>{dataOf(con)?.length ?? 0}</Text></Glass></Pressable>
          {flags.nearby && <Pressable style={{ flex: 1 }} onPress={go('/nearby')} accessibilityRole="button"><Glass strong radius={22} style={{ padding: 16 }}><Icon name="pin" /><Text style={[type.rowTitle, { marginTop: 8 }]}>Nearby</Text><Text style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>—</Text></Glass></Pressable>}
        </View>
        <TipTarget tip={{ key: 'S48:id', title: 'Your STEER ID', text: 'Share it so people can find you. Rotate the link any time to stop old ones working.' }}><View /></TipTarget>
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}
