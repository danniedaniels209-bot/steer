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
const when = (iso?: unknown) => {
  if (typeof iso !== 'string' || !iso) return '—';
  const d = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z');
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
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
      <Row icon="moon" title="Overnight tasks" sub="Schedule and limits" onPress={() => { close(); router.push('/me/night' as never); }} />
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
    ['book', 'Learn STEER', 'Short guided tours and where to find things', go('/guide')],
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
  const { flags } = useFeatureFlags();
  const [tab, setTab] = useState<'account' | 'people' | 'ai'>('account');
  const me = useEngine((api) => api.me() as Promise<Me>, []);
  const pm = useEngine((api) => (flags.people ? api.request<PeopleMe>('/v1/people/me') : Promise.resolve(null)), [flags.people]);
  const ai = useJ<J>('/v1/ai/preferences');
  const em = useJ<{ verified?: boolean; email_verified?: boolean }>('/v1/auth/email/status');
  const m = dataOf(me), p = dataOf(pm), a = dataOf(ai);
  const [f, setF] = useState<Record<string, string>>({});
  const [t, setT] = useState<Record<string, boolean>>({});
  const noSteerId = pm.state === 'error' && /409/.test(pm.error.message);
  const v = (k: string, d?: unknown) => (f[k] ?? (typeof d === 'string' ? d : ''));
  const b = (k: string, d?: unknown) => (t[k] ?? d === true);
  const isDiscoverable = (d?: unknown) => d === 'everyone' || d === 'public' || d === 'discoverable';
  const save = () => {
    const acctBody: Record<string, string> = {};
    if (f.display_name !== undefined || m?.display_name) acctBody.display_name = v('display_name', m?.display_name);
    if (f.locale !== undefined || m?.locale) acctBody.locale = v('locale', m?.locale);
    if (f.timezone !== undefined || m?.timezone) acctBody.timezone = v('timezone', m?.timezone);
    const disc = b('disc', isDiscoverable(p?.discoverability));
    const ppl = {
      handle: v('handle', p?.handle),
      display_name: v('public', p?.display_name),
      bio: v('bio', p?.bio),
      discoverability: disc ? 'everyone' : 'nobody',
      allow_message_requests: b('req', p?.allow_message_requests),
      share_presence: b('pres', p?.share_presence),
    };
    o.confirm({
      title: 'Save your profile?',
      lines: [
        ['Display name', dash(v('display_name', m?.display_name))],
        ['Locale', dash(v('locale', m?.locale))],
        ['Timezone', dash(v('timezone', m?.timezone))],
        ['Handle', ppl.handle ? `@${ppl.handle}` : '—'],
        ['Discoverable', disc ? 'Yes' : 'No'],
      ],
      confirm: 'Save',
      onConfirm: async () => {
        if (Object.keys(acctBody).length > 0) {
          await call((api) => api.request('/v1/auth/me', { method: 'PATCH', body: acctBody }));
          me.reload();
        }
        if (flags.people && ppl.handle) {
          await call((api) => api.request('/v1/people/me', { method: 'PUT', body: ppl }));
          pm.reload();
        }
        setF({});
        setT({});
        return 'Profile saved';
      },
    });
  };
  const verified = dataOf(em)?.verified ?? dataOf(em)?.email_verified;
  const row = (icon: IconName, label: string, sub: string, k: string, d?: unknown, maxLength = 120) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.hairline }}>
      <Icon name={icon} />
      <View style={{ width: 108 }}><Text style={type.rowTitle}>{label}</Text><Text style={[type.rowSub, { fontSize: 12 }]}>{sub}</Text></View>
      <Field inline maxLength={maxLength} value={v(k, d)} onChange={(x) => setF({ ...f, [k]: x })} placeholder={label} />
    </View>);
  const tabs: [typeof tab, string][] = flags.people
    ? [['account', 'Account'], ['people', 'People'], ['ai', 'AI preferences']]
    : [['account', 'Account'], ['ai', 'AI preferences']];
  const visibleLoads = noSteerId ? [me] : flags.people ? [me, pm] : [me];
  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BigTop title="Edit profile" backTo="/me" right={<View style={{ flexDirection: 'row', gap: 6 }}><SmallButton label="Cancel" onPress={() => router.back()} /><SmallButton label="Save" tone="dark" onPress={save} /></View>} />
      <Page>
        <Segmented options={tabs} value={tab} onChange={setTab} />
        <LoadNote loads={visibleLoads} reload={() => { me.reload(); if (flags.people) pm.reload(); }} />
        {tab === 'account' ? (
          <Card style={{ paddingBottom: 8 }}>
            {row('me', 'Display name', 'Enter a display name', 'display_name', m?.display_name, 120)}
            {row('grid', 'Locale', 'Select your locale', 'locale', m?.locale, 32)}
            {row('hour', 'Timezone', 'IANA timezone, e.g. Africa/Lagos', 'timezone', m?.timezone, 64)}
          </Card>
        ) : null}
        {tab === 'people' && flags.people ? (
          <Card title="People profile" style={{ paddingBottom: 8 }}>
            <Text style={[type.rowSub, { marginBottom: 6 }]}>How you appear to others across STEER.</Text>
            {noSteerId ? <Row first icon="user" title="No STEER ID yet" sub="Tap to claim your handle first." onPress={go('/steer-id')} /> : null}
            {row('user', 'Handle', 'Your STEER ID', 'handle', p?.handle, 40)}
            {row('me', 'Public name', 'Shown to people', 'public', p?.display_name, 120)}
            {row('pen', 'Short bio', 'A line about you', 'bio', p?.bio, 280)}
            <ToggleRow icon="search" title="Discoverable" sub="Let others find your profile in search." value={b('disc', isDiscoverable(p?.discoverability))} onChange={(x) => setT({ ...t, disc: x })} />
            <ToggleRow icon="chat" title="Message requests" sub="Allow people you don't follow to message you." value={b('req', p?.allow_message_requests)} onChange={(x) => setT({ ...t, req: x })} />
            <ToggleRow icon="wave" title="Presence" sub="Show when you're active on STEER." value={b('pres', p?.share_presence)} onChange={(x) => setT({ ...t, pres: x })} />
          </Card>
        ) : null}
        {tab === 'ai' ? (
          <Card title="AI preferences">
            <Text style={type.rowSub}>Choose how you interact with AI in STEER.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 8 }}>
              <Pill label={`Smart: ${dash(a?.smart)}`} tone={a?.smart ? 'on' : 'off'} /><Pill label={`Fast: ${dash(a?.fast)}`} tone={a?.fast ? 'on' : 'off'} />
              <Pill label={a?.own_keys_only ? 'Own keys only' : 'STEER keys allowed'} tone={a?.own_keys_only ? 'on' : 'off'} />
            </View>
            <SmallButton label="Change in My AI" onPress={go('/me/ai')} />
          </Card>
        ) : null}
        <RowCard icon="mail" title="Email" sub={m?.email ?? 'Your account email.'} right={<Pill label={verified ? 'Verified' : verified === false ? 'Not verified' : '—'} tone={verified ? 'ok' : 'off'} />} onPress={go('/email-verification')} />
        <RowCard icon="refresh" title="Restart onboarding" sub="You'll reset your setup and guided preferences, and can go through onboarding again." right={<SmallButton label="Restart" onPress={() => o.confirm({
          title: 'Restart onboarding?',
          note: 'This takes you back through initial STEER setup.',
          lines: [['Action', 'Reset onboarding state']],
          confirm: 'Restart',
          onConfirm: async () => {
            await call((api) => api.request('/v1/onboarding/restart', { method: 'POST' }));
            router.replace('/onboarding' as never);
            return 'Onboarding reset';
          },
        })} />} />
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
type PKey = { id: string; provider: string; label: string; last4: string; enabled: boolean; priority: number; models?: Record<string, string>; created_at: string };
type Prefs = { smart?: string | null; fast?: string | null; embed?: string | null; own_keys_only?: boolean; natural_voice?: boolean };

/* ---------- AI: one simple page. Pick one AI, see your keys, done. ---------- */
const NOT_CHAT = /embed|rerank|whisper|tts|speech|transcri|guard|moderation|retriev|parse|ocr|clip\b|-reward/i;

/** "meta-llama/llama-3.3-70b-instruct:free" -> { name: "Llama 3.3 70b Instruct", by: "Meta Llama", free: true } */
export function describeModel(id: string, provider = ''): { name: string; by: string; free: boolean } {
  const free = /:free$/i.test(id);
  const slash = id.indexOf('/');
  const org = slash > 0 ? id.slice(0, slash) : '';
  const model = slash > 0 ? id.slice(slash + 1) : id;
  const words = (t: string) => t.replace(/:free$/i, '').replace(/[-_]+/g, ' ').replace(/\b([a-z])/g, (c) => c.toUpperCase()).trim();
  return { name: words(model), by: org ? words(org) : providerName(provider), free };
}

/** "openrouter:meta-llama/x:free" -> { provider: "openrouter", model: "meta-llama/x:free" } */
export function splitPref(full?: string | null): { provider: string; model: string } | null {
  if (!full) return null;
  const i = full.indexOf(':');
  return i > 0 ? { provider: full.slice(0, i), model: full.slice(i + 1) } : null;
}

function ModelChooser({ providers, current, onUse }: { providers: string[]; current?: string | null; onUse: (full: string) => Promise<void> }) {
  const cur = splitPref(current);
  const [provider, setProvider] = useState(cur && providers.includes(cur.provider) ? cur.provider : providers[0] ?? 'openrouter');
  const [freeOnly, setFreeOnly] = useState(provider === 'openrouter');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(40);
  const [picked, setPicked] = useState<string | null>(cur && cur.provider === provider ? cur.model : null);
  const [busy, setBusy] = useState(false);
  const models = useEngine((api) => api.request<{ models?: string[] }>(`/v1/ai/models?provider=${encodeURIComponent(provider)}`).catch(() => ({ models: [] as string[] })), [provider]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const all = (dataOf(models)?.models ?? []).filter((id) => !NOT_CHAT.test(id));
  const hasFree = all.some((id) => /:free$/i.test(id));
  const list = all
    .filter((id) => !(freeOnly && hasFree) || /:free$/i.test(id))
    .filter((id) => words.every((w) => id.toLowerCase().includes(w)))
    .sort((x, y) => describeModel(x, provider).name.localeCompare(describeModel(y, provider).name));
  const choose = (p: string) => {
    setProvider(p); setFreeOnly(p === 'openrouter'); setQ(''); setShown(40);
    setPicked(cur && cur.provider === p ? cur.model : null);
  };
  const pickedInfo = picked ? describeModel(picked, provider) : null;
  return (
    <View style={{ gap: 10 }}>
      {providers.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {providers.map((p) => <SmallButton key={p} label={providerName(p)} tone={p === provider ? 'dark' : 'outline'} onPress={() => choose(p)} />)}
        </View>
      ) : null}
      {hasFree ? <ToggleRow first icon="spark" title="Free models only" sub="Hide paid models" value={freeOnly} onChange={(x) => { setFreeOnly(x); setShown(40); }} /> : null}
      <Field value={q} onChange={(v) => { setQ(v); setShown(40); }} placeholder="Search, e.g. llama, qwen, gemma" icon="search" auto="none" />
      <GoButton label={busy ? 'Saving…' : pickedInfo ? `Use ${pickedInfo.name}` : 'Tap a model below'} disabled={!picked || busy} onPress={async () => {
        if (!picked) return;
        setBusy(true);
        try { await onUse(`${provider}:${picked}`); } finally { setBusy(false); }
      }} />
      {models.state === 'loading' ? <Text style={type.rowSub}>{`Loading ${providerName(provider)} models…`}</Text> : null}
      {models.state === 'ok' ? <Text style={type.rowSub}>{`${list.length} ${freeOnly && hasFree ? 'free ' : ''}model${list.length === 1 ? '' : 's'}${q.trim() ? ' match' : ''}`}</Text> : null}
      {list.length ? (
        <Card>
          {list.slice(0, shown).map((id, i) => {
            const d = describeModel(id, provider);
            const isCur = !!cur && cur.provider === provider && cur.model === id;
            return (
              <Row key={id} first={i === 0} icon={picked === id ? 'check' : 'spark'} title={d.name}
                sub={[d.by, d.free ? 'Free' : null, isCur ? 'In use now' : null, picked === id && !isCur ? 'Selected' : null].filter(Boolean).join(' · ')}
                onPress={() => setPicked(id)} />
            );
          })}
        </Card>
      ) : models.state === 'ok' ? <Text style={type.rowSub}>{`No models match. Try another word${freeOnly && hasFree ? ' or turn off Free models only' : ''}.`}</Text> : null}
      {list.length > shown ? <SmallButton label="Show more" onPress={() => setShown((n) => n + 60)} /> : null}
    </View>
  );
}

export function MyAIScreen() {
  const o = useOverlay();
  const keys = useJ<PKey[]>('/v1/providers/keys');
  const prefs = useJ<Prefs>('/v1/ai/preferences');
  const [testing, setTesting] = useState<string | null>(null);
  const [health, setHealth] = useState<Record<string, string>>({});
  const [advanced, setAdvanced] = useState(false);
  const ks = dataOf(keys) ?? [];
  const pf = dataOf(prefs);
  const active = ks.filter((k) => k.enabled);
  const providers = [...new Set(active.map((k) => k.provider))];
  const curFull = typeof pf?.smart === 'string' ? pf.smart : null;
  const cur = splitPref(curFull);
  const curInfo = cur ? describeModel(cur.model, cur.provider) : null;
  const save = async (body: Prefs, done: string) => {
    await call((api) => api.request('/v1/ai/preferences', { method: 'PUT', body: { ...pf, ...body } }));
    prefs.reload();
    o.toast(done);
  };
  const openChooser = () => {
    if (!providers.length) { o.toast('Add a key first'); return; }
    o.sheet('Choose your AI', (close) => (
      <ModelChooser providers={providers} current={curFull} onUse={async (full) => {
        const sp = splitPref(full);
        await save({ smart: full, fast: full }, `STEER now uses ${sp ? describeModel(sp.model, sp.provider).name : full}`);
        close();
      }} />
    ));
  };
  const addKeys = () => o.sheet('Add keys', (close) => (
    <View style={{ gap: 10 }}>
      <RowCard icon="clip" title="Paste your .env" sub="All your keys at once. Each goes to the right place." onPress={() => {
        close();
        o.sheet('Paste your .env', (c2) => <ImportKeysBody existing={ks} onDone={(msg) => { c2(); keys.reload(); o.toast(msg); }} />);
      }} />
      <RowCard icon="shield" title="Add one key" sub="Choose the provider and paste its key" onPress={() => { close(); router.push('/me/ai/keys' as never); }} />
    </View>
  ));
  const testProvider = async (p: string) => {
    if (testing) return;
    setTesting(p);
    const mine = active.filter((k) => k.provider === p);
    let ok = 0;
    let reason = '';
    for (const k of mine) {
      try {
        const r = await call((api) => api.request<J>(`/v1/providers/keys/${k.id}/test`, { method: 'POST' }));
        if (r.ok === false) reason = String(r.reason ?? r.error ?? ''); else ok++;
      } catch (e) { reason = (e as Error).message; }
    }
    setHealth((h) => ({ ...h, [p]: ok === mine.length ? 'All working' : ok ? `${ok} of ${mine.length} working` : 'Not working' }));
    o.toast(ok === mine.length ? `${providerName(p)}: all ${ok} key${ok === 1 ? '' : 's'} working` : `${providerName(p)}: ${ok} of ${mine.length} working${reason ? `. ${reason}` : ''}`);
    setTesting(null);
  };
  return (
    <Screen bg="me-settings" mistTop nav={false} dock={<GoButton label={providers.length ? 'Choose your AI' : 'Add keys'} onPress={providers.length ? openChooser : addKeys} />}>
      <BackTitle title="AI" sub="Pick the AI STEER uses. Add or check your keys." backTo="/me" />
      <Page>
        <LoadNote loads={[keys, prefs]} reload={() => { keys.reload(); prefs.reload(); }} />
        <Glass strong radius={24} style={{ padding: 18, marginTop: 12, gap: 6 }}>
          <Text style={type.rowSub}>YOUR AI</Text>
          {!providers.length ? (
            <>
              <Text style={{ fontFamily: font.headBold, fontSize: 21, color: C.ink }}>No AI key yet</Text>
              <Text style={type.body}>Add a key from NVIDIA, OpenRouter or Groq. OpenRouter has many free models.</Text>
            </>
          ) : curInfo && cur ? (
            <>
              <Text style={{ fontFamily: font.headBold, fontSize: 21, color: C.ink }}>{curInfo.name}</Text>
              <Text style={type.rowSub}>{[curInfo.by, providerName(cur.provider), curInfo.free ? 'Free' : null].filter(Boolean).join(' · ')}</Text>
              <View style={{ flexDirection: 'row', marginTop: 6 }}><SmallButton label="Change" icon="pen" onPress={openChooser} /></View>
            </>
          ) : (
            <>
              <Text style={{ fontFamily: font.headBold, fontSize: 21, color: C.ink }}>Automatic</Text>
              <Text style={type.rowSub}>STEER picks a model from your keys. Choose one to always use the same AI.</Text>
              <View style={{ flexDirection: 'row', marginTop: 6 }}><SmallButton label="Choose" icon="spark" onPress={openChooser} /></View>
            </>
          )}
        </Glass>

        <SectionLabel>Your keys</SectionLabel>
        <Card>
          {providers.length === 0 ? <Row first icon="shield" title="No keys yet" sub="Tap to add your keys" onPress={addKeys} /> : providers.map((p, i) => {
            const n = active.filter((k) => k.provider === p).length;
            return (
              <Row key={p} first={i === 0} icon="shield" title={providerName(p)}
                sub={[`${n} key${n === 1 ? '' : 's'}`, health[p] ?? 'Tap to test'].join(' · ')}
                value={testing === p ? 'Testing…' : undefined} onPress={() => void testProvider(p)} />
            );
          })}
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <View style={{ flex: 1 }}><SmallButton label="Add keys" icon="clip" onPress={addKeys} /></View>
          <View style={{ flex: 1 }}><SmallButton label="Manage keys" icon="pen" onPress={go('/me/ai/keys')} /></View>
        </View>

        <RowCard icon="image" title="Image models" sub="Service, model ID and the key that pays for it" onPress={go('/me/ai/images')} />
        <RowCard icon="search" title="Web search" sub="Tavily key for searching the web" onPress={go('/me/ai/search')} />
        <RowCard icon="book" title="What STEER knows" sub="Review and manage saved memories" onPress={go('/me/memory')} />

        <Pressable onPress={() => setAdvanced((x) => !x)} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', marginTop: 8 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink, textDecorationLine: 'underline' }}>{advanced ? 'Hide advanced' : 'Advanced'}</Text>
        </Pressable>
        {advanced ? (
          <Card>
            <ToggleRow first icon="shield" title="Use only my keys" sub="Never use STEER's own AI" value={!!pf?.own_keys_only} onChange={(x) => void save({ own_keys_only: x }, 'Saved')} />
            <ToggleRow icon="mic" title="Natural voice" sub="A more natural voice for spoken replies" value={!!pf?.natural_voice} onChange={(x) => void save({ natural_voice: x }, 'Saved')} />
            <Row icon="spark" title="Use automatic choice" sub="Let STEER pick the model again" onPress={() => void save({ smart: null, fast: null }, 'STEER picks the model automatically')} />
          </Card>
        ) : null}
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S76 Web search key ---------------- */
type SearchKeys = { tavily?: { label?: string; key_hint?: string; last4?: string; enabled?: boolean } | null; storage_available?: boolean; using?: string };
type Guide = { title?: string; why?: string; free_plan?: string; signup_url?: string; steps?: { n: number; title: string }[] };
export function WebSearchScreen() {
  const o = useOverlay();
  const keys = useJ<SearchKeys>('/v1/search/keys');
  const guide = useJ<Guide>('/v1/search/keys/guide');
  const k = dataOf(keys), g = dataOf(guide), cur = k?.tavily;
  const keyHint = cur?.key_hint || (cur?.last4 ? `•••• ${cur.last4}` : '•••• —');
  const [label, setLabel] = useState(''), [secret, setSecret] = useState(''), [valid, setValid] = useState<string>(''), [testing, setTesting] = useState(false);
  const save = () => {
    if (!secret.trim()) return o.toast(cur ? 'Paste a new key to replace the saved one' : 'Paste your key first');
    o.confirm({
      title: 'Save this search key?',
      lines: [['Provider', 'Tavily'], ['Label', label.trim() || cur?.label || 'Tavily search'], ['Key', `•••• ${secret.trim().slice(-4)}`]],
      confirm: 'Save key',
      onConfirm: async () => {
        await call((api) => api.request('/v1/search/keys/tavily', {
          method: 'PUT',
          body: { api_key: secret.trim(), label: label.trim() || 'Tavily search', test: true },
        }));
        setSecret('');
        setValid('');
        keys.reload();
        return 'Key saved';
      },
    });
  };
  const toggleEnabled = (next: boolean) => {
    if (!cur) return;
    o.confirm({
      title: `${next ? 'Enable' : 'Turn off'} your search key?`,
      lines: [['Key', keyHint], ['Use your key', next ? 'Yes' : 'No (use free search)']],
      confirm: next ? 'Enable' : 'Turn off',
      onConfirm: async () => {
        await call((api) => api.request('/v1/search/keys/tavily', { method: 'PATCH', body: { enabled: next } }));
        keys.reload();
        return next ? 'Key enabled' : 'Key paused';
      },
    });
  };
  const runTest = async () => {
    if (testing || !cur) return;
    setTesting(true);
    try {
      const r = await call((api) => api.request<J>('/v1/search/keys/tavily/test', { method: 'POST' }));
      setValid(r.ok === false ? 'Not valid' : 'Valid');
    } catch (e) {
      o.toast((e as Error).message);
    } finally {
      setTesting(false);
    }
  };
  const usingOwn = k?.using === 'your_key';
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
          <View style={{ marginTop: 10 }}><Pill label={usingOwn ? 'Using your key' : `Using: ${dash(k?.using)}`} tone={usingOwn ? 'on' : 'off'} /></View>
        </Glass>
        <RowCard icon="share" title="Open provider site" onPress={() => g?.signup_url && o.confirm({
          title: 'Open provider site?',
          note: 'This opens an external website.',
          lines: [['URL', g.signup_url]],
          confirm: 'Open',
          onConfirm: async () => { await Linking.openURL(g.signup_url!); return 'Opened browser'; },
        })} />
        <SectionLabel>Key</SectionLabel>
        <Card style={{ paddingBottom: 14 }}>
          <Field label="Label" maxLength={80} value={label} onChange={setLabel} placeholder={cur?.label || 'Tavily search'} />
          <Field label="Secret key" maxLength={200} value={secret} onChange={setSecret} placeholder={cur ? `${keyHint} (saved)` : 'Copy your key, then tap Paste'} secure
            right={<PasteButton onPaste={(t) => setSecret(splitKeys(t)[0] ?? t)} />} />
          {cur ? <ToggleRow icon="search" title="Key active" sub="Turn off to fall back to STEER's shared free search." value={cur.enabled !== false} onChange={toggleEnabled} />
            : <Text style={[type.rowSub, { marginTop: 10 }]}>No key saved yet</Text>}
        </Card>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <View style={{ flex: 1 }}><GoButton label="Save key" onPress={save} /></View>
          <SmallButton label={testing ? 'Testing…' : (valid || 'Test key')} icon={valid === 'Valid' ? 'check' : undefined} onPress={() => void runTest()} disabled={!cur || testing} />
        </View>
        <RowCard icon="trash" title="Remove key" sub="This will delete the key from STEER and disable your custom search key." onPress={() => cur ? o.confirm({ title: 'Remove your search key?', lines: [['Key', keyHint], ['Can it be undone', 'No']], confirm: 'Remove',
          onConfirm: async () => { await call((api) => api.request('/v1/search/keys/tavily', { method: 'DELETE' })); setValid(''); keys.reload(); return 'Key removed'; } }) : o.toast('No key saved')} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- S29 What STEER knows ---------------- */
type Mem = { id: string; category: string; content: string; summary?: string | null; source: string; pinned: boolean; updated_at: string };
const CATS: [string, string][] = [['all', 'All'], ['fact', 'Facts'], ['decision', 'Decisions'], ['preference', 'Preferences'], ['person', 'People'], ['goal', 'Goals'], ['routine', 'Routines']];

function AddMemoryBody({ onSubmit }: { onSubmit: (text: string) => void }) {
  const o = useOverlay();
  const [text, setText] = useState('');
  return (
    <View style={{ gap: 12 }}>
      <Field multiline maxLength={2000} value={text} onChange={setText} placeholder="Something STEER should remember" />
      <GoButton label="Save memory" onPress={() => {
        if (!text.trim()) { o.toast('Write something STEER should remember first'); return; }
        onSubmit(text.trim());
      }} />
    </View>
  );
}

export function MemoryScreen() {
  const o = useOverlay();
  const [q, setQ] = useState(''), [cat, setCat] = useState('all');
  const [pinningId, setPinningId] = useState<string | null>(null);
  const mem = useEngine((api) => api.request<Mem[]>(`/v1/memory?limit=100${cat !== 'all' ? `&category=${cat}` : ''}${q.trim().length > 1 ? `&q=${encodeURIComponent(q.trim())}` : ''}`), [cat, q]);
  const list = dataOf(mem) ?? [];
  const add = () => o.sheet('Add a memory', (close) => (
    <AddMemoryBody onSubmit={(text) => {
      close();
      o.confirm({
        title: 'Save this memory?',
        lines: [['Memory', text], ['Category', humanize(cat === 'all' ? 'fact' : cat)]],
        confirm: 'Save',
        onConfirm: async () => {
          await call((api) => api.request('/v1/memory', { method: 'POST', body: { content: text, category: cat === 'all' ? 'fact' : cat } }));
          mem.reload();
          return 'Saved';
        },
      });
    }} />
  ));
  const pin = async (m: Mem) => {
    if (pinningId === m.id) return;
    setPinningId(m.id);
    try {
      await call((api) => api.request(`/v1/memory/${m.id}`, { method: 'PATCH', body: { pinned: !m.pinned } }));
      mem.reload();
    } catch (e) {
      o.toast((e as Error).message);
    } finally {
      setPinningId(null);
    }
  };
  return (
    <Screen bg="memory" mistTop nav={false}>
      <BigTop title="What STEER knows" backTo="/me/ai" />
      <Page>
        <Field icon="search" value={q} onChange={setQ} placeholder="Search memories..." />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {CATS.map(([k, l]) => <SmallButton key={k} label={l} tone={cat === k ? 'dark' : 'outline'} onPress={() => setCat(k)} />)}
        </View>
        <LoadNote loads={[mem]} reload={mem.reload} />
        {mem.state === 'ok' && list.length === 0 ? <RowCard icon="book" title="Nothing saved yet" sub="Save something STEER should remember, like 'I close the shop on Sundays'." right={<SmallButton label="Add memory" tone="dark" onPress={add} />} onPress={add} /> : null}
        {list.map((m) => (
          <Pressable key={m.id} onPress={go(`/me/memory/${m.id}`)} accessibilityRole="button">
            <Glass strong radius={22} style={{ padding: 14, marginTop: 10, borderWidth: m.pinned ? 1.5 : 0, borderColor: C.orange }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <Text style={[type.rowTitle, { flex: 1 }]} numberOfLines={2}>{m.summary || m.content}</Text>
                <Pressable disabled={pinningId === m.id} onPress={(e) => { e.stopPropagation?.(); void pin(m); }} accessibilityRole="button" accessibilityLabel={m.pinned ? 'Unpin' : 'Pin'} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="pin" size={18} color={m.pinned ? C.orange : C.ink} /><Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: m.pinned ? C.orangeInk : C.ink3, marginTop: 2 }}>{m.pinned ? 'Pinned' : 'Pin'}</Text></Pressable>
              </View>
              <Text style={[type.rowSub, { fontSize: 12 }]}>{humanize(m.category)} · Source: {humanize(m.source)} · Updated {when(m.updated_at)}</Text>
            </Glass>
          </Pressable>))}
        <View style={{ marginTop: 14 }}><GoButton label="Add a memory" onPress={add} /></View>
        <RowCard icon="share" title="Export my memories" sub="Download or share your saved memories." onPress={() => o.confirm({
          title: 'Export saved memories?',
          note: 'This prepares a JSON export of your saved memories.',
          lines: [['Destination', 'Share sheet']],
          confirm: 'Export',
          onConfirm: async () => {
            const exported = await call((api) => api.request<J>('/v1/memory/export'));
            await Share.share({ message: JSON.stringify(exported, null, 2), title: 'STEER Memories Export' });
            return 'Memories exported';
          },
        })} />
        <RowCard icon="trash" title="Forget all" sub="Permanently remove all memories STEER has about you." onPress={() => o.confirm({ title: 'Forget everything STEER knows about you?', lines: [['Memories', 'All saved memories'], ['Can it be undone', 'No']], confirm: 'Forget all',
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
  const held = useJ<J[] | { notifications?: J[] }>('/v1/notifications?status=held&limit=50');
  const p = dataOf(prefs);
  const [d, setD] = useState<NPrefs>({});
  const [flushing, setFlushing] = useState(false);
  const cur = { ...p, ...d };
  const heldN = (() => { const h = dataOf(held); return Array.isArray(h) ? h.length : h?.notifications?.length ?? 0; })();
  const pickHour = (k: 'quiet_start_hour' | 'quiet_end_hour') => o.sheet(k === 'quiet_start_hour' ? 'Quiet hours start' : 'Quiet hours end', (close) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: 24 }, (_, h) => <SmallButton key={h} label={hour(h)} tone={cur[k] === h ? 'dark' : 'outline'} onPress={() => { setD({ ...d, [k]: h }); close(); }} />)}</View>));
  const save = () => o.confirm({ title: 'Save notification settings?', lines: [['Quiet hours', cur.quiet_enabled ? 'On' : 'Off'], ['From', hour(cur.quiet_start_hour)], ['To', hour(cur.quiet_end_hour)], ['Timezone', dash(cur.timezone)], ['Hold non-urgent', cur.digest_non_urgent ? 'Yes' : 'No']], confirm: 'Save',
    onConfirm: async () => { await call((api) => api.request('/v1/notifications/prefs', { method: 'PUT', body: cur })); setD({}); prefs.reload(); return 'Saved'; } });
  const flushHeld = async () => {
    if (flushing) return;
    setFlushing(true);
    try {
      const res = await call((api) => api.request<{ delivered_count?: number }>('/v1/notifications/flush', { method: 'POST' }));
      held.reload();
      const count = Number(res?.delivered_count ?? 0);
      o.toast(count > 0 ? `Delivered ${count} alert${count === 1 ? '' : 's'}` : 'Still inside quiet hours — alerts remain held');
    } catch (e) {
      o.toast((e as Error).message);
    } finally {
      setFlushing(false);
    }
  };
  return (
    <Screen bg="quiet-hours" mistTop nav={false} dock={<GoButton label="Save preferences" onPress={save} />}>
      <BigTop title="Notifications" backTo="/me" />
      <Page>
        <LoadNote loads={[prefs, held]} reload={() => { prefs.reload(); held.reload(); }} />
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
        <RowCard dark icon="list" title={`${heldN} notification${heldN === 1 ? '' : 's'} held`} sub="During quiet hours." right={heldN ? <SmallButton label={flushing ? 'Checking…' : 'Show now'} tone="orange" disabled={flushing} onPress={() => void flushHeld()} /> : undefined} />
        <RowCard icon="phone" title="Phone permission" sub="Allow notifications from STEER." right={<SmallButton label="Open OS settings" icon="share" onPress={() => void Linking.openSettings()} />} />
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- N14 Connected services ---------------- */
export function ServicesScreen() {
  const { flags } = useFeatureFlags();
  const mail = useEngine((api) => (flags.email ? api.request<{ accounts: J[] }>('/v1/email/accounts') : Promise.resolve(null)), [flags.email]);
  const smtp = useEngine((api) => (flags.email ? api.request<{ configured?: boolean }>('/v1/outbound/smtp') : Promise.resolve(null)), [flags.email]);
  const tg = useJ<{ links?: J[]; configured?: boolean }>('/v1/telegram/status');
  const ws = useEngine((api) => (flags.care ? api.request<J[]>('/v1/support/workspaces') : Promise.resolve(null)), [flags.care]);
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
  const [genBusy, setGenBusy] = useState(false);
  const s = dataOf(st), linked = (s?.links?.length ?? 0) > 0;
  const gen = async () => {
    if (genBusy) return;
    setGenBusy(true);
    try { setCode(await call((api) => api.request<J>('/v1/telegram/link', { method: 'POST' }))); }
    catch (e) { o.toast((e as Error).message); }
    finally { setGenBusy(false); }
  };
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
            <SmallButton label="Share" icon="share" disabled={!codeText} onPress={() => o.confirm({
              title: 'Share Telegram link command?',
              note: 'Anyone with this code can link their Telegram chat while it is valid.',
              lines: [['Command', `/link ${codeText}`]],
              confirm: 'Share',
              onConfirm: async () => { await Share.share({ message: `/link ${codeText}` }); return 'Shared'; },
            })} />
            <SmallButton label={genBusy ? 'Generating…' : (codeText ? 'Regenerate' : 'Generate')} icon="refresh" onPress={() => void gen()} disabled={genBusy || s?.configured === false} />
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
  const load = async () => {
    try {
      const rt = await getMobileRuntime();
      const [pending, conflicts] = await Promise.all([rt.pendingCount(), rt.syncConflicts()]);
      setErr('');
      setInfo({ status: rt.syncState.status, message: rt.syncState.message, pending, conflicts: conflicts.map((c) => ({ id: c.id, table: String((c.local as { table?: string }).table ?? 'record'), createdAt: c.createdAt })) });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "STEER couldn't read offline storage on this device.");
    }
  };
  useEffect(() => {
    let unsub: (() => void) | undefined;
    // load() only sets state after its awaits finish, so this is not a synchronous update
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    void getMobileRuntime().then((rt) => {
      unsub = rt.subscribe(() => { void load(); });
    }).catch(() => {});
    return () => unsub?.();
  }, []);
  const online = info?.status === 'idle' || info?.status === 'syncing';
  const syncNow = async () => {
    try {
      const rt = await getMobileRuntime();
      await rt.refresh();
      await load();
      o.toast(rt.syncState.status === 'idle' ? 'Synced' : (rt.syncState.message || 'Could not reach server'));
    } catch (e) {
      o.toast((e as Error).message);
    }
  };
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
          <View style={{ marginTop: 12 }}><GoButton label="Sync now" onPress={syncNow} /></View>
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
            <Row key={d.id} first={i === 0} icon="phone" title={d.model || humanize(d.platform) || 'Phone'} sub={`${humanize(d.platform) || '—'} · Version ${dash(d.app_version)} · ${d.signed_out_at ? `Signed out ${ago(d.signed_out_at)}` : `Last seen ${d.last_seen ? ago(d.last_seen) : '—'}`}`} onPress={go(`/me/devices/${d.id}`)} />))}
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
const cronText = (c: string, tz?: string) => {
  const [m, h, dom, mon, dow] = c.split(' ');
  const t = /^\d+$/.test(h ?? '') && /^\d+$/.test(m ?? '') ? new Date(2000, 0, 1, Number(h), Number(m)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : c;
  const cal = dom !== '*' || mon !== '*' ? `${dom !== '*' ? `Day ${dom}` : ''}${mon !== '*' ? ` Month ${mon}` : ''}`.trim() : null;
  const days = cal ?? (dow === '*' ? 'Every day' : dow === '1-5' ? 'Weekdays' : dow === '0' || dow === '7' ? 'Sunday' : dow === '6' ? 'Saturday' : `Days ${dow}`);
  return `${days} · ${t}${tz ? ` (${tz})` : ''}`;
};
export function RoutinesScreen() {
  const o = useOverlay();
  const [tab, setTab] = useState<'active' | 'paused' | 'history'>('active');
  const sc = useJ<Sched[]>('/v1/scheduler/schedules');
  const all = dataOf(sc) ?? [];
  const rows = tab === 'active' ? all.filter((s) => s.enabled) : tab === 'paused' ? all.filter((s) => !s.enabled) : all.filter((s) => s.last_run_at);
  const toggle = (s: Sched) => o.confirm({ title: `${s.enabled ? 'Pause' : 'Resume'} ${s.name}?`, lines: [['Routine', s.name], ['When', cronText(s.cron_expr, s.timezone)]], confirm: s.enabled ? 'Pause' : 'Resume',
    onConfirm: async () => { await call((api) => api.request(`/v1/scheduler/schedules/${s.id}`, { method: 'PATCH', body: { enabled: !s.enabled } })); sc.reload(); return s.enabled ? 'Paused' : 'Resumed'; } });
  const create = () => router.push({ pathname: '/steer', params: { prefill: 'Set up a routine: ' } } as never);
  return (
    <Screen bg="me-settings" mistTop dock={<GoButton label="Create routine" onPress={create} />}>
      <BigTop title="" backTo="/me" right={<SmallButton label="Add routine" onPress={create} />} />
      <Page>
        <Text accessibilityRole="header" style={{ fontFamily: font.headBold, fontSize: 38, letterSpacing: -1.2, color: C.ink, marginTop: 6 }}>Routines</Text>
        <Segmented options={[['active', 'Active'], ['paused', 'Paused'], ['history', 'History']]} value={tab} onChange={setTab} />
        <LoadNote loads={[sc]} reload={sc.reload} />
        {sc.state === 'ok' && rows.length === 0 ? <RowCard icon="cal" title={tab === 'active' ? 'No active routines' : tab === 'paused' ? 'Nothing paused' : 'No runs yet'} sub="Ask STEER to run a routine, like 'Send my sales summary every evening at 8pm'." right={<SmallButton label="Add routine" tone="dark" onPress={create} />} onPress={create} /> : null}
        {rows.map((s) => (
          <Glass key={s.id} strong radius={24} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginTop: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}><Icon name={s.kind === 'briefing' ? 'spark' : 'cal'} size={26} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 19, color: C.ink }}>{s.name}</Text><Text style={type.rowSub}>{cronText(s.cron_expr, s.timezone)} · {s.enabled ? 'On' : 'Paused'}</Text></View>
            <Switch value={s.enabled} onValueChange={() => toggle(s)} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" accessibilityLabel={`${s.name} on`} />
            <Pressable onPress={go(`/me/routines/${s.id}`)} accessibilityRole="button" accessibilityLabel={`More for ${s.name}`} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="dots" /><Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: C.ink3, marginTop: 2 }}>More</Text></Pressable>
          </Glass>))}
      </Page>
    </Screen>
  );
}

/* ---------------- S81 Night work ---------------- */
type NConf = { config?: { enabled?: boolean; max_tasks_per_night?: number; max_ai_calls_per_night?: number; focus_areas?: string[] }; window?: { window_start_hour?: number; window_end_hour?: number; timezone?: string; in_window?: boolean } };
type NReport = { cycle?: J | null; tasks?: J[]; approvals?: J[]; pending_questions?: J[] };

function QueueNightTaskBody({ onSubmit }: { onSubmit: (goal: string) => void }) {
  const o = useOverlay();
  const [goal, setGoal] = useState('');
  return (
    <View style={{ gap: 12 }}>
      <Field multiline maxLength={2000} value={goal} onChange={setGoal} placeholder="What should STEER prepare tonight?" />
      <GoButton label="Queue task" onPress={() => {
        if (!goal.trim()) { o.toast('Enter what STEER should prepare'); return; }
        onSubmit(goal.trim());
      }} />
    </View>
  );
}

export function NightScreen() {
  const o = useOverlay();
  const cf = useJ<NConf>('/v1/nightshift/config');
  const rp = useJ<NReport>('/v1/nightshift/report');
  const c = dataOf(cf), r = dataOf(rp);
  const n = (a?: unknown[]) => a?.length ?? 0;
  const save = (body: J, lines: [string, string][]) => o.confirm({ title: 'Change overnight tasks?', lines, confirm: 'Save', onConfirm: async () => { await call((api) => api.request('/v1/nightshift/config', { method: 'PUT', body: { ...c?.config, ...body } })); cf.reload(); return 'Saved'; } });
  const queue = () => o.sheet('Queue a task', (close) => (
    <QueueNightTaskBody onSubmit={(goal) => {
      close();
      o.confirm({
        title: 'Queue this for tonight?',
        lines: [['Task', goal]],
        confirm: 'Queue',
        note: 'STEER prepares it. Nothing is sent without your approval.',
        onConfirm: async () => {
          await call((api) => api.request('/v1/nightshift/tasks', { method: 'POST', body: { title: goal.slice(0, 80), goal } }));
          rp.reload();
          return 'Queued';
        },
      });
    }} />
  ));
  const cell = (label: string, value: string, icon: IconName, onPress: () => void) => (
    <View style={{ flex: 1 }}><Text style={[type.rowSub, { fontSize: 12 }]}>{label}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 12, paddingHorizontal: 10, marginTop: 4, backgroundColor: 'rgba(255,255,255,0.9)' }}>
        <Text style={[type.rowSub, { flex: 1, color: C.ink }]}>{value}</Text><Icon name={icon} size={16} /></Pressable></View>);
  return (
    <Screen bg="me-settings" mistTop dock={<GoButton label="Run now" onPress={() => o.confirm({ title: 'Run overnight tasks now?', lines: [['Queued tasks', String(n(r?.tasks))]], confirm: 'Run now', note: 'Results wait for your review in Decisions.',
      onConfirm: async () => {
        const res = await call((api) => api.request<{ slices_executed?: number }>('/v1/nightshift/run', { method: 'POST', body: { force: true } }));
        rp.reload();
        return Number(res?.slices_executed ?? 0) > 0 ? 'Overnight run started' : 'No overnight slices executed';
      } })} />}>
      <StTop backTo="/me" />
      <Page>
        <Headline lines={[['Overnight', 'k'], ['tasks.', 'g']]} />
        <LoadNote loads={[cf, rp]} reload={() => { cf.reload(); rp.reload(); }} />
        <Card title="Schedule and limits" style={{ paddingBottom: 14 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {cell('Overnight tasks', c ? (c.config?.enabled ? 'On' : 'Off') : '—', 'ring', () => c && save({ enabled: !c.config?.enabled }, [['Overnight tasks', c.config?.enabled ? 'Off' : 'On']]))}
            {cell('Window', c?.window ? `${hour(c.window.window_start_hour)} – ${hour(c.window.window_end_hour)}${c.window.timezone ? ` (${c.window.timezone})` : ''}` : 'Set schedule', 'hour', () => c && o.sheet('Overnight tasks window', (close) => (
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

function CreateApiKeyBody({ onSubmit }: { onSubmit: (name: string) => void }) {
  const o = useOverlay();
  const [name, setName] = useState('');
  return (
    <View style={{ gap: 12 }}>
      <Field maxLength={120} value={name} onChange={setName} placeholder="Key name, for example Automation" />
      <GoButton label="Create key" onPress={() => {
        if (!name.trim()) { o.toast('Enter a name for the API key'); return; }
        onSubmit(name.trim());
      }} />
    </View>
  );
}

export function SecurityScreen() {
  const o = useOverlay();
  const em = useJ<{ email?: string; verified?: boolean; email_verified?: boolean }>('/v1/auth/email/status');
  const keys = useJ<AKey[]>('/v1/auth/api-keys');
  const devs = useJ<Dev[]>('/v1/devices');
  const [sel, setSel] = useState<string | null>(null);
  const ks = (dataOf(keys) ?? []).filter((k) => !k.revoked_at);
  const pick = ks.find((k) => k.id === sel) ?? ks[0];
  const verified = dataOf(em)?.verified ?? dataOf(em)?.email_verified;
  const create = () => o.sheet('Create API key', (close) => (
    <CreateApiKeyBody onSubmit={(keyName) => {
      close();
      o.confirm({
        title: 'Create this API key?',
        lines: [['Name', keyName], ['Expires', 'In 90 days']],
        confirm: 'Create',
        onConfirm: async () => {
          const k = await call((api) => api.request<J>('/v1/auth/api-keys', { method: 'POST', body: { name: keyName, expires_in_days: 90 } }));
          keys.reload();
          const secret = String(k.api_key ?? k.key ?? k.secret ?? k.token ?? '');
          if (secret) o.sheet('Copy your key now', () => <Text selectable style={type.body}>{secret}{'\n\n'}This is the only time STEER shows it.</Text>);
          return 'Key created';
        },
      });
    }} />
  ));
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
        <LoadNote loads={[pm, con]} reload={() => { pm.reload(); con.reload(); }} />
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
        <TipTarget tip={{ key: 'S48:id', title: 'Your STEER ID', text: 'Share it so people can find you. Rotate the link any time to stop old ones working.' }}>
        <Glass strong radius={26} style={{ padding: 16, marginTop: 10 }}>
          <View style={{ minHeight: 64, borderRadius: 18, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.92)' }}>
            <Text selectable style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>{p?.handle ?? '—'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <View style={{ flex: 1 }}><SmallButton label="Copy link" icon="clip" tone="dark" disabled={!link} onPress={async () => {
              const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (s: string) => Promise<void> } } }).navigator?.clipboard;
              if (clip?.writeText) { await clip.writeText(link); o.toast('Link copied'); return; }
              await Share.share({ message: link });
            }} /></View>
            <View style={{ flex: 1 }}><SmallButton label="Share" icon="share" tone="orange" disabled={!link} onPress={() => void Share.share({ message: p?.handle ? `Find me on STEER: @${p.handle}\n${link}` : link })} /></View>
          </View>
          <Pressable onPress={() => o.confirm({ title: 'Rotate your STEER ID link?', note: 'Old links stop working. People already connected stay connected.', lines: [['STEER ID', p?.handle ? `@${p.handle}` : '—']], confirm: 'Rotate',
            onConfirm: async () => { await call((api) => api.request('/v1/people/me/rotate-connect-token', { method: 'POST' })); pm.reload(); return 'New link ready'; } })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 8 }}>
            <Icon name="refresh" size={18} /><Text style={{ fontFamily: font.bodySemi, textDecorationLine: 'underline', color: C.ink }}>Rotate</Text><Text style={[type.rowSub, { flex: 1 }]}>Rotating creates a new STEER ID link.</Text>
          </Pressable>
        </Glass>
        </TipTarget>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Pressable style={{ flex: 1 }} onPress={go('/connections')} accessibilityRole="button"><Glass strong radius={22} style={{ padding: 16 }}><Icon name="user" /><Text style={[type.rowTitle, { marginTop: 8 }]}>Connections</Text><Text style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>{dataOf(con)?.length ?? 0}</Text></Glass></Pressable>
          {flags.nearby && <Pressable style={{ flex: 1 }} onPress={go('/nearby')} accessibilityRole="button"><Glass strong radius={22} style={{ padding: 16 }}><Icon name="pin" /><Text style={[type.rowTitle, { marginTop: 8 }]}>Nearby</Text><Text style={{ fontFamily: font.headBold, fontSize: 26, color: C.ink }}>—</Text></Glass></Pressable>}
        </View>
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* ---------------- Dedicated Me sub-screens replacing MePage stubs ---------------- */
export function AIKeysScreen() {
  const o = useOverlay();
  const keys = useJ<PKey[]>('/v1/providers/keys');
  const list = dataOf(keys) ?? [];
  const [testingId, setTestingId] = useState<string | null>(null);
  const openAdd = () => o.sheet('Add AI provider key', (close) => (
    <AddAIKeyBody onSubmit={async (bodies) => {
      let added = 0;
      try {
        for (const body of bodies) { await call((api) => api.request('/v1/providers/keys', { method: 'POST', body })); added++; }
      } finally {
        keys.reload();
        if (added) { close(); o.toast(added === 1 ? 'AI key added' : `${added} AI keys added`); }
      }
    }} />
  ));
  const toggleKey = (k: PKey) => o.confirm({
    title: `${k.enabled ? 'Pause' : 'Enable'} ${k.label || providerName(k.provider)}?`,
    lines: [['Key', `•••• ${k.last4}`], ['Enabled', k.enabled ? 'Off' : 'On']],
    confirm: k.enabled ? 'Pause' : 'Enable',
    onConfirm: async () => { await call((api) => api.request(`/v1/providers/keys/${k.id}`, { method: 'PATCH', body: { enabled: !k.enabled } })); keys.reload(); return 'Updated'; },
  });
  const revokeKey = (k: PKey) => o.confirm({
    title: `Remove ${k.label || providerName(k.provider)}?`,
    note: 'STEER will stop using this key immediately.',
    lines: [['Provider', providerName(k.provider)], ['Last 4', k.last4]],
    confirm: 'Remove key',
    onConfirm: async () => { await call((api) => api.request(`/v1/providers/keys/${k.id}`, { method: 'DELETE' })); keys.reload(); return 'Key removed'; },
  });
  return (
    <Screen bg="security" mistTop nav={false} dock={<GoButton label="Add AI key" onPress={openAdd} />}>
      <BackTitle title="AI keys" sub="Connect and manage your own provider keys." backTo="/me/ai" />
      <Page>
        <LoadNote loads={[keys]} reload={keys.reload} />
        <RowCard icon="clip" title="Paste your .env" sub="Add every AI and web search key at once. Each goes to the right place." onPress={() => o.sheet('Paste your .env', (close) => (
          <ImportKeysBody existing={list} onDone={(msg) => { close(); keys.reload(); o.toast(msg); }} />
        ))} />
        {keys.state === 'ok' && list.length === 0 ? <RowCard icon="shield" title="No AI keys yet" sub="Add a key from NVIDIA, Groq, OpenRouter, OpenAI, Gemini or another provider." onPress={openAdd} /> : null}
        {list.map((k) => (
          <Glass key={k.id} strong radius={22} style={{ padding: 16, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Text style={{ fontFamily: font.headBold, fontSize: 18, color: C.ink }}>{k.label || providerName(k.provider)}</Text><Text style={type.rowSub}>{providerName(k.provider)} · •••• {k.last4} · Priority {k.priority}</Text></View>
              <Switch value={k.enabled} onValueChange={() => toggleKey(k)} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" accessibilityLabel={`${k.label || k.provider} enabled`} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <SmallButton label={testingId === k.id ? 'Testing…' : 'Test'} icon="play" disabled={testingId === k.id || !k.enabled} onPress={async () => {
                setTestingId(k.id);
                try {
                  const r = await call((api) => api.request<{ ok: boolean; model?: string; reason?: string }>(`/v1/providers/keys/${k.id}/test`, { method: 'POST' }));
                  o.toast(r.ok ? `Key works${r.model ? ` with ${r.model}` : ''}` : `Not working: ${r.reason ?? 'unknown reason'}`);
                } catch (e) { o.toast((e as Error).message); } finally { setTestingId(null); }
              }} />
              <SmallButton label="Remove" icon="trash" tone="danger" onPress={() => revokeKey(k)} />
            </View>
          </Glass>
        ))}
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}

/* Providers the engine supports (engine/src/steer/llm/userkeys.py KNOWN_PROVIDERS). 'nim' is NVIDIA. */
const AI_PROVIDERS: [id: string, name: string, hint: string][] = [
  ['nim', 'NVIDIA', 'From build.nvidia.com. Also lets STEER make images with FLUX.'],
  ['groq', 'Groq', 'From console.groq.com. Very fast answers.'],
  ['openrouter', 'OpenRouter', 'From openrouter.ai. Many models, including Claude, through one key.'],
  ['openai', 'OpenAI', 'From platform.openai.com.'],
  ['gemini', 'Gemini', 'From aistudio.google.com.'],
  ['xai', 'xAI (Grok)', 'From console.x.ai.'],
  ['mistral', 'Mistral', 'From console.mistral.ai.'],
  ['deepseek', 'DeepSeek', 'From platform.deepseek.com.'],
  ['custom', 'Custom', 'Any OpenAI-compatible service: you give its address and model names.'],
];
export const providerName = (id: string) => AI_PROVIDERS.find(([p]) => p === id)?.[1] ?? humanize(id);

type NewKey = { provider: string; secret: string; label: string; base_url?: string; models?: Record<string, string> };

/** Every key in a pasted block: commas, spaces or new lines separate them (the .env style "key1,key2,key3"). */
export function splitKeys(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((k) => k.trim().replace(/^["']|["']$/g, '')).filter((k) => k.length >= 8))];
}

/** Sorts a pasted .env (or any mix of keys) into providers. Only recognised AI / search keys are kept;
    every other line (server passwords, tokens, database settings) is ignored and never sent anywhere. */
export type SortedKeys = { ai: Record<string, string[]>; tavily: string[]; ignored: number };
const NAME_TO_PROVIDER: [RegExp, string][] = [
  [/(^|_)(NIM|NVIDIA)(_API)?_KEYS?$/, 'nim'], [/(^|_)OPENROUTER(_API)?_KEYS?$/, 'openrouter'], [/(^|_)GROQ(_API)?_KEYS?$/, 'groq'],
  [/(^|_)OPENAI(_API)?_KEYS?$/, 'openai'], [/(^|_)(GEMINI|GOOGLE_AI|GOOGLE_GENAI)(_API)?_KEYS?$/, 'gemini'], [/(^|_)(XAI|GROK)(_API)?_KEYS?$/, 'xai'],
  [/(^|_)MISTRAL(_API)?_KEYS?$/, 'mistral'], [/(^|_)DEEPSEEK(_API)?_KEYS?$/, 'deepseek'], [/(^|_)TAVILY(_API)?_KEYS?$/, 'tavily'],
];
const PREFIX_TO_PROVIDER: [RegExp, string][] = [
  [/^nvapi-/, 'nim'], [/^sk-or-/, 'openrouter'], [/^gsk_/, 'groq'], [/^tvly-/, 'tavily'], [/^xai-/, 'xai'], [/^AIza/, 'gemini'], [/^sk-(proj-)?[A-Za-z0-9_-]{20,}$/, 'openai'],
];
export function sortPastedKeys(text: string): SortedKeys {
  const out: SortedKeys = { ai: {}, tavily: [], ignored: 0 };
  const add = (provider: string, key: string) => {
    if (provider === 'tavily') { if (!out.tavily.includes(key)) out.tavily.push(key); return; }
    const list = (out.ai[provider] ??= []);
    if (!list.includes(key)) list.push(key);
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const named = line.match(/^(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (named) {
      const provider = NAME_TO_PROVIDER.find(([re]) => re.test(named[1]!.toUpperCase()))?.[1];
      if (!provider) { out.ignored++; continue; }
      splitKeys(named[2]!).forEach((k) => add(provider, k));
      continue;
    }
    for (const k of splitKeys(line)) {
      const provider = PREFIX_TO_PROVIDER.find(([re]) => re.test(k))?.[1];
      if (provider) add(provider, k); else out.ignored++;
    }
  }
  return out;
}

/** Paste a whole .env: every recognised key goes to the right provider in one go. Raw text is never shown. */
function ImportKeysBody({ existing, onDone }: { existing: PKey[]; onDone: (msg: string) => void }) {
  const o = useOverlay();
  const [found, setFound] = useState<SortedKeys | null>(null);
  const [busy, setBusy] = useState(false);
  const have = new Set(existing.map((k) => `${k.provider}:${k.last4}`));
  const fresh = (provider: string, keys: string[]) => keys.filter((k) => !have.has(`${provider}:${k.slice(-4)}`));
  const providers = found ? Object.keys(found.ai).filter((p) => found.ai[p]!.length) : [];
  const total = found ? providers.reduce((n, p) => n + fresh(p, found.ai[p]!).length, 0) + (found.tavily.length ? 1 : 0) : 0;
  return (
    <View style={{ gap: 10 }}>
      <Text style={type.body}>Copy your whole .env file (or just the key lines) and tap Paste. STEER keeps only AI and web search keys and puts each one in the right place. Everything else is ignored and never sent.</Text>
      <GoButton label={found ? 'Paste again' : 'Paste from clipboard'} onPress={async () => {
        try {
          const { getStringAsync } = await import('expo-clipboard');
          const text = await getStringAsync();
          if (!text.trim()) { o.toast('Nothing copied yet. Copy your .env text first.'); return; }
          setFound(sortPastedKeys(text));
        } catch { o.toast('Could not read what you copied.'); }
      }} />
      {found ? (
        <View style={{ gap: 6 }}>
          {providers.map((p) => {
            const all = found.ai[p]!; const add = fresh(p, all);
            return <Text key={p} style={type.rowTitle}>{`${providerName(p)}: ${all.length} key${all.length === 1 ? '' : 's'} (${all.map((k) => '•••• ' + k.slice(-4)).join(', ')})${add.length < all.length ? ` · ${all.length - add.length} already added` : ''}`}</Text>;
          })}
          {found.tavily.length ? <Text style={type.rowTitle}>{`Web search (Tavily): •••• ${found.tavily[0]!.slice(-4)}${found.tavily.length > 1 ? ` (first of ${found.tavily.length})` : ''}`}</Text> : null}
          {!providers.length && !found.tavily.length ? <Text style={type.rowTitle}>No AI or web search keys found in what you copied.</Text> : null}
          {found.ignored ? <Text style={type.rowSub}>{`${found.ignored} other line${found.ignored === 1 ? '' : 's'} ignored (not sent anywhere).`}</Text> : null}
          <GoButton label={busy ? 'Adding…' : `Add all (${total})`} disabled={busy || !total} onPress={async () => {
            setBusy(true);
            let added = 0; const failed: string[] = [];
            for (const p of providers) {
              const keys = fresh(p, found.ai[p]!);
              const start = existing.filter((k) => k.provider === p).length;
              for (const [i, k] of keys.entries()) {
                try { await call((api) => api.request('/v1/providers/keys', { method: 'POST', body: { provider: p, secret: k, label: `${providerName(p)} ${start + i + 1}` } })); added++; }
                catch { failed.push(`${providerName(p)} •••• ${k.slice(-4)}`); }
              }
            }
            if (found.tavily.length) {
              try { await call((api) => api.request('/v1/search/keys/tavily', { method: 'PUT', body: { api_key: found.tavily[0], label: 'Tavily search', test: true } })); added++; }
              catch { failed.push('Web search (Tavily)'); }
            }
            try { const { setStringAsync } = await import('expo-clipboard'); await setStringAsync(''); } catch { /* clearing is best effort */ }
            setBusy(false);
            onDone(failed.length ? `${added} added. Not added: ${failed.join(', ')}` : `${added} key${added === 1 ? '' : 's'} added. Copied text cleared.`);
          }} />
        </View>
      ) : null}
    </View>
  );
}

/** A "Paste" button that fills a field from the clipboard: no long-press, no typing. */
export function PasteButton({ onPaste }: { onPaste: (text: string) => void }) {
  const o = useOverlay();
  return <SmallButton label="Paste" icon="clip" onPress={async () => {
    try {
      const { getStringAsync } = await import('expo-clipboard');
      const text = (await getStringAsync()).trim();
      if (!text) { o.toast('Nothing copied yet. Copy the key first, then tap Paste.'); return; }
      onPaste(text);
    } catch { o.toast('Could not read what you copied. Long-press the box and choose Paste instead.'); }
  }} />;
}

function AddAIKeyBody({ onSubmit }: { onSubmit: (bodies: NewKey[]) => Promise<void> }) {
  const o = useOverlay();
  const [provider, setProvider] = useState('nim');
  const [secret, setSecret] = useState('');
  const [label, setLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [smart, setSmart] = useState('');
  const [fast, setFast] = useState('');
  const [busy, setBusy] = useState(false);
  const custom = provider === 'custom';
  const hint = AI_PROVIDERS.find(([p]) => p === provider)?.[2];
  const keys = splitKeys(secret);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {AI_PROVIDERS.map(([p, name]) => (
          <SmallButton key={p} label={name} tone={provider === p ? 'dark' : 'outline'} onPress={() => setProvider(p)} />
        ))}
      </View>
      {hint ? <Text style={type.rowSub}>{hint}</Text> : null}
      <Field label="API key (one, or several separated by commas)" maxLength={20000} value={secret} onChange={setSecret} placeholder="Copy the key, then tap Paste" secure
        right={<PasteButton onPaste={setSecret} />} />
      {keys.length > 1 ? <Text style={type.rowSub}>{`${keys.length} keys found: ${keys.map((k) => '•••• ' + k.slice(-4)).join(', ')}. Each one is saved separately and STEER shares the work between them.`}</Text> : null}
      <Field label="Label (optional)" maxLength={120} value={label} onChange={setLabel} placeholder={`${providerName(provider)}${keys.length > 1 ? ' 1, 2, 3…' : ' key'}`} />
      {custom ? (
        <>
          <Field label="Base URL" maxLength={500} value={baseUrl} onChange={setBaseUrl} placeholder="https://api.example.com/v1" keyboard="url" auto="none" />
          <Field label="Main model" maxLength={200} value={smart} onChange={setSmart} placeholder="Model name used for most answers" auto="none" />
          <Field label="Fast model (optional)" maxLength={200} value={fast} onChange={setFast} placeholder="A quicker, cheaper model" auto="none" />
        </>
      ) : null}
      <GoButton label={busy ? 'Saving…' : keys.length > 1 ? `Save ${keys.length} AI keys` : 'Save AI key'} disabled={busy} onPress={async () => {
        if (!keys.length) { o.toast('Paste a valid API key first'); return; }
        const base = label.trim() || providerName(provider);
        const extra: Partial<NewKey> = {};
        if (custom) {
          const url = baseUrl.trim().replace(/\/+$/, '');
          if (!/^https:\/\/[^\s/?#]+\.[^\s/?#]+(\/[^\s?#]*)?$/.test(url)) { o.toast('Enter the full https:// address, for example https://api.example.com/v1'); return; }
          if (!smart.trim()) { o.toast('Enter the main model name'); return; }
          extra.base_url = url;
          extra.models = { smart: smart.trim(), fast: fast.trim() || smart.trim() };
        }
        const bodies = keys.map((k, i) => ({ provider, secret: k, label: keys.length > 1 ? `${base} ${i + 1}` : base, ...extra }));
        setBusy(true);
        try { await onSubmit(bodies); }
        catch (e) { o.toast((e as Error).message); }
        finally { setBusy(false); }
      }} />
    </View>
  );
}

export function DeviceDetailScreen({ id }: { id?: string }) {
  const o = useOverlay();
  const devs = useJ<Dev[]>('/v1/devices');
  const list = dataOf(devs) ?? [];
  const dev = list.find((d) => String(d.id) === String(id ?? ''));
  return (
    <Screen bg="me-settings" mistTop nav={false} dock={dev && !dev.signed_out_at ? <GoButton label="Sign out this phone" onPress={() => o.confirm({
      title: 'Sign out this device?',
      note: 'This installation will lose access until signed in again.',
      lines: [['Device', dev.model || humanize(dev.platform) || dev.id]],
      confirm: 'Sign out',
      onConfirm: async () => {
        const rt = await getMobileRuntime();
        await rt.api.signOutDevice(dev.id);
        router.back();
        return 'Device signed out';
      },
    })} /> : undefined}>
      <BackTitle title="Signed-in device" sub="Review installation activity and sessions." backTo="/me/devices" />
      <Page>
        <LoadNote loads={[devs]} reload={devs.reload} />
        <Card>
          <Row first icon="phone" title={dev ? (dev.model || humanize(dev.platform) || 'Phone') : 'Not found'} sub={dev ? `${humanize(dev.platform)} · OS ${dash(dev.os_version)} · App ${dash(dev.app_version)}` : 'Device not returned by server'} />
          {dev ? <Row icon="hour" title={dev.signed_out_at ? 'Signed out' : 'Last seen'} value={dev.signed_out_at ? ago(dev.signed_out_at) : (dev.last_seen ? ago(dev.last_seen) : '—')} /> : null}
        </Card>
      </Page>
    </Screen>
  );
}

export function MemoryDetailScreen({ id }: { id?: string }) {
  const o = useOverlay();
  const mem = useEngine((api) => (id ? api.request<Mem>(`/v1/memory/${encodeURIComponent(id)}`) : Promise.reject(new Error('Missing memory id'))), [id]);
  const m = dataOf(mem);
  return (
    <Screen bg="memory" mistTop nav={false} dock={m ? <GoButton label="Forget memory" onPress={() => o.confirm({
      title: 'Forget this memory?',
      lines: [['Memory', (m.summary || m.content).slice(0, 100)]],
      confirm: 'Forget',
      onConfirm: async () => {
        await call((api) => api.request(`/v1/memory/${encodeURIComponent(m.id)}`, { method: 'DELETE' }));
        router.back();
        return 'Memory forgotten';
      },
    })} /> : undefined}>
      <BackTitle title="Memory detail" backTo="/me/memory" />
      <Page>
        <LoadNote loads={[mem]} reload={mem.reload} />
        {m ? (
          <Card>
            <Row first icon="book" title={m.summary || humanize(m.category)} sub={`${humanize(m.category)} · ${when(m.updated_at)}`} />
            <Text style={[type.body, { paddingVertical: 12, color: C.ink }]}>{m.content}</Text>
            <ToggleRow icon="pin" title="Pinned" value={m.pinned} onChange={() => void call((api) => api.request(`/v1/memory/${encodeURIComponent(m.id)}`, { method: 'PATCH', body: { pinned: !m.pinned } })).then(() => mem.reload()).catch((e: Error) => o.toast(e.message))} />
          </Card>
        ) : null}
      </Page>
    </Screen>
  );
}

export function RoutineDetailScreen({ id }: { id?: string }) {
  const o = useOverlay();
  const sc = useEngine((api) => (id ? api.request<Sched>(`/v1/scheduler/schedules/${encodeURIComponent(id)}`) : Promise.reject(new Error('Missing routine id'))), [id]);
  const s = dataOf(sc);
  return (
    <Screen bg="me-settings" mistTop nav={false} dock={s ? <GoButton label="Delete routine" onPress={() => o.confirm({
      title: `Delete ${s.name}?`,
      lines: [['Routine', s.name], ['Schedule', cronText(s.cron_expr, s.timezone)]],
      confirm: 'Delete',
      onConfirm: async () => {
        await call((api) => api.request(`/v1/scheduler/schedules/${encodeURIComponent(s.id)}`, { method: 'DELETE' }));
        router.back();
        return 'Routine deleted';
      },
    })} /> : undefined}>
      <BackTitle title="Routine detail" backTo="/me/routines" />
      <Page>
        <LoadNote loads={[sc]} reload={sc.reload} />
        {s ? (
          <Card>
            <Row first icon="cal" title={s.name} sub={cronText(s.cron_expr, s.timezone)} value={s.enabled ? 'On' : 'Paused'} />
            <Row icon="hour" title="Next run" value={s.next_run_at ? when(s.next_run_at) : '—'} />
            <Row icon="history" title="Last run" value={s.last_run_at ? when(s.last_run_at) : '—'} />
            <ToggleRow icon="ring" title="Enabled" value={s.enabled} onChange={() => o.confirm({
              title: `${s.enabled ? 'Pause' : 'Resume'} ${s.name}?`,
              lines: [['Routine', s.name]],
              confirm: s.enabled ? 'Pause' : 'Resume',
              onConfirm: async () => {
                await call((api) => api.request(`/v1/scheduler/schedules/${encodeURIComponent(s.id)}`, { method: 'PATCH', body: { enabled: !s.enabled } }));
                sc.reload();
                return s.enabled ? 'Paused' : 'Resumed';
              },
            })} />
          </Card>
        ) : null}
      </Page>
    </Screen>
  );
}

export function PasswordHelpScreen() {
  return (
    <Screen bg="security" mistTop nav={false} dock={<GoButton label="Reset password" onPress={() => router.push('/forgot-password' as never)} />}>
      <BackTitle title="Password" sub="Reset your STEER password using an email verification code." backTo="/me/security" />
      <Page>
        <RowCard icon="shield" title="Send a password reset code" sub="We email a verification code so you can choose a new password." onPress={() => router.push('/forgot-password' as never)} />
        <RowCard icon="key" title="Already have a reset code?" sub="Enter your code and choose a new password." onPress={() => router.push('/set-new-password' as never)} />
      </Page>
    </Screen>
  );
}
