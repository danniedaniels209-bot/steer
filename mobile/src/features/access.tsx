/* Access screens, rebuilt to match screens-final (S1 Launch, S2 Sign in, S3 Create account, S4 Server, S5 First open,
   N01 Forgot password, N02 Set new password, N03 Email verification). Real engine calls only:
   /v1/auth/login, /register, /password/forgot, /password/reset, /email/status, /email/request-verification,
   /email/verify, /v1/health, /v1/onboarding/answer. Calls made before sign-in go straight to the server address. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { normalizeServerUrl } from '@/api/client';
import { getMobileRuntime } from '@/runtime';
import { Card, Field, GoButton, Headline, Icon, Page, PasswordRules, Screen, SteerMark, StTop, Sub, TextLink, TipTarget, call, color as C, font, type, useOverlay, type IconName } from '@/ui';
import { LaunchWheel, LoadingStreak } from '@/ui/Animations';
import { RiseIn } from '@/ui/OnboardingMotion';

/* A call that works before sign-in: plain fetch to the current server. Returns the JSON or throws an honest Error. */
async function publicCall<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const runtime = await getMobileRuntime();
  let r: Response;
  try {
    r = await fetch(runtime.api.baseUrl + path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error("Couldn't reach your STEER server. Check the connection and try again."); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const d = (data as { detail?: unknown }).detail;
    if (Array.isArray(d)) {  // the engine's field checks: say which field and why, in plain words
      const fields = d.map((x) => String((x as { loc?: unknown[] }).loc?.slice(-1)[0] ?? ''));
      const words: Record<string, string> = { email: 'Enter a valid email address.', password: 'Use at least 12 characters for your password.', token: 'Check the code from your email.', confirm_password: 'Passwords must match.' };
      throw new Error([...new Set(fields.map((f) => words[f]).filter(Boolean))].join(' ') || 'Check the details and try again.');
    }
    throw new Error(typeof d === 'string' ? d : (d as { message?: string })?.message || `STEER said ${r.status}`);
  }
  return data as T;
}
/* Turn the engine's field checks into plain words (it says which field failed and why). */
function friendly(e: unknown, fallback: string): string {
  const fe = (e as { fieldErrors?: { field: string; code: string }[] })?.fieldErrors ?? [];
  const words: Record<string, string> = { email: 'Enter a valid email address.', password: 'Use at least 12 characters for your password.',
    display_name: 'Use a shorter name.', token: 'Check the code from your email.', confirm_password: 'Passwords must match.' };
  const said = [...new Set(fe.map((f) => words[f.field.split('.').pop() ?? ''] ).filter(Boolean))];
  if (said.length) return said.join(' ');
  // The server answered: say what it meant instead of blaming the connection.
  const status = (e as { status?: number })?.status ?? Number(/\((\d{3})\)/.exec(e instanceof Error ? e.message : '')?.[1]);
  if (status === 401) return "That email and password don't match. Check them, or use Forgot password.";
  if (status === 403) return 'This account is suspended. Contact the STEER administrator.';
  if (status === 429) return 'Too many attempts. Wait a minute, then try again.';
  return e instanceof Error && !/rejected the request/.test(e.message) ? e.message : fallback;
}
const ErrorLine = ({ text }: { text: string }) => (text ? <Text accessibilityRole="alert" style={[type.body, { color: C.orangeInk, marginTop: 12 }]}>{text}</Text> : null);

/* ---------- S1 Launch: the splash; signed in -> Today, otherwise -> Sign in ---------- */
export function LaunchScreen() {
  /* Only redirect while Launch is the screen on show (it also sits under deep-linked routes). */
  useFocusEffect(useCallback(() => {
    let alive = true, unsub: (() => void) | undefined;
    const t = setTimeout(() => { void getMobileRuntime().then(async (rt) => {
      await rt.api.restore();
      if (!alive) return;
      router.replace((rt.api.currentSession ? '/(tabs)' : '/sign-in') as never);
      unsub = rt.api.subscribe((s) => { if (s && alive) router.replace('/(tabs)' as never); });
    }).catch(() => { if (alive) router.replace('/sign-in' as never); }); }, 900);
    return () => { alive = false; clearTimeout(t); unsub?.(); };
  }, []));
  return (
    <Screen bg="launch" nav={false} scroll={false}>
      <View style={{ flex: 1, alignItems: 'center', paddingTop: 120 }} accessible accessibilityLabel="STEER, getting things ready">
        <LaunchWheel size={64} />
        <Text style={{ fontFamily: font.headBold, fontSize: 44, letterSpacing: 0.5, color: C.ink, marginTop: 14 }}>STEER</Text>
        <RiseIn delay={520}><Text style={{ fontFamily: font.body, fontSize: 15, color: C.ink3, marginTop: 8 }}>Getting things ready</Text></RiseIn>
        <View style={{ marginTop: 16 }}><LoadingStreak active width={150} /></View>
      </View>
    </Screen>
  );
}

/* ---------- S2 Sign in / S3 Create account ---------- */
export function AccessForm({ kind }: { kind: 'sign-in' | 'create-account' }) {
  const create = kind === 'create-account';
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [server, setServer] = useState('');
  useEffect(() => { void getMobileRuntime().then((rt) => setServer(rt.api.baseUrl)).catch(() => {}); }, []);
  const submit = async () => {
    if (busy) return;
    if (!email.trim() || !password) return setError('Enter your email and password.');
    if (create && (password.length < 12 || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password))) return setError('Use 12 or more characters with a number and a symbol.');
    setBusy(true); setError('');
    try {
      const rt = await getMobileRuntime();
      if (create) { await rt.api.register({ email: email.trim(), password, ...(name.trim() ? { display_name: name.trim() } : {}) }); router.replace('/onboarding' as never); }
      else { await rt.api.login(email.trim(), password); router.replace('/(tabs)' as never); }
    } catch (e) { setError(friendly(e, "Couldn't reach your STEER server. Try again.")); } finally { setBusy(false); }
  };
  const isDefault = server ? /127\.0\.0\.1|localhost|:8000/.test(server) || !server : true;
  return (
    <Screen bg={create ? 'create-account' : 'sign-in'} mistTop nav={false}>
      {create ? <StTop backTo="/sign-in" /> : <View style={{ paddingHorizontal: 20, paddingTop: 14, minHeight: 60, justifyContent: 'center' }}><SteerMark /></View>}
      <Page>
        <View style={{ marginTop: create ? 12 : 22 }}>
          <Headline lines={create ? [['Start with less.', 'k'], ['Get more done.', 'g']] : [['Welcome back.', 'k'], ['Take the wheel.', 'g']]} />
          <Sub>{create ? 'Create your STEER account.' : 'Sign in to continue.'}</Sub>
        </View>
        <Card style={{ marginTop: 20, paddingBottom: 16 }}>
          {create ? <Field plain icon="user" value={name} onChange={setName} placeholder="Your name" auto="words" content="name" /> : null}
          <Field plain icon={create ? 'mail' : undefined} value={email} onChange={setEmail} placeholder="Email" keyboard="email-address" content="emailAddress" />
          <Field plain icon={create ? 'shield' : undefined} value={password} onChange={setPassword} placeholder="Password" secure content={create ? 'newPassword' : 'password'} />
          {create ? <PasswordRules value={password} /> : null}
          <ErrorLine text={error} />
          {create ? <View style={{ marginTop: 16 }}><GoButton label={busy ? 'Creating…' : 'Create account'} disabled={busy} onPress={submit} /></View> : null}
          {create ? <Pressable onPress={() => router.replace('/sign-in' as never)} accessibilityRole="link" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
            <Text style={[type.body, { color: C.ink2 }]}>Already have an account? <Text style={{ fontFamily: font.bodyBold, color: C.ink }}>Sign in</Text></Text></Pressable> : null}
        </Card>
        {!create ? (
          <>
            <TextLink label="Forgot password?" onPress={() => router.push('/forgot-password' as never)} />
            <View style={{ marginTop: 10 }}><GoButton label={busy ? 'Signing in…' : 'Sign in'} disabled={busy} onPress={submit} /></View>
            <Pressable onPress={() => router.push('/create-account' as never)} accessibilityRole="link" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
              <Text style={[type.body, { color: C.ink2 }]}>New to STEER? <Text style={{ fontFamily: font.bodyBold, color: C.ink, textDecorationLine: 'underline' }}>Create account</Text></Text>
            </Pressable>
            <View style={{ flex: 1, minHeight: 40 }} />
            <TipTarget tip={{ key: 'S2:server', title: 'Your own STEER server', text: 'Sign-in goes to the server shown here. Change it if you were given another address.' }}>
              <Pressable onPress={() => router.push('/server' as never)} accessibilityRole="link" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: '#fff', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 }}>Server: {isDefault ? 'Default' : server.replace(/^https?:\/\//, '')} · <Text style={{ textDecorationLine: 'underline', fontFamily: font.bodySemi }}>Change</Text></Text>
              </Pressable>
            </TipTarget>
          </>
        ) : null}
      </Page>
    </Screen>
  );
}

/* ---------- S4 Server ---------- */
export function ServerScreen() {
  const o = useOverlay();
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState<'idle' | 'testing' | 'ok' | 'bad'>('idle');
  const [msg, setMsg] = useState('Ready to test');
  const test = async () => {
    let u: string;
    try { u = normalizeServerUrl(url, __DEV__); } catch (e) { setStatus('bad'); setMsg(e instanceof Error ? e.message : 'That address is not valid.'); return; }
    setStatus('testing'); setMsg('Testing…');
    try { const r = await fetch(u + '/v1/health'); if (!r.ok) throw new Error(); setStatus('ok'); setMsg('This STEER server answered.'); }
    catch { setStatus('bad'); setMsg("No STEER server answered at this address."); }
  };
  const save = () => {
    let u: string;
    try { u = normalizeServerUrl(url, __DEV__); } catch (e) { setStatus('bad'); setMsg(e instanceof Error ? e.message : 'That address is not valid.'); return; }
    o.confirm({ title: 'Use this STEER server?', note: 'Changing servers signs this phone out of the current one. You can sign in again there afterwards.', lines: [['Server', u]], confirm: 'Use server',
      onConfirm: async () => { const rt = await getMobileRuntime(); await rt.api.setServerUrl(u); router.replace('/sign-in' as never); return 'Server saved'; } });
  };
  return (
    <Screen bg="sign-in" mistTop nav={false}>
      <StTop backTo="/sign-in" />
      <Page>
        <View style={{ marginTop: 18 }}><Headline lines={[['Choose your', 'k'], ['STEER server.', 'g']]} /><Sub>Use the default, or connect to your own.</Sub></View>
        <Card style={{ marginTop: 22, paddingBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1 }}><Field plain label="Server address" value={url} onChange={setUrl} placeholder="https://" keyboard="url" auto="none" /></View>
            <Pressable onPress={test} accessibilityRole="button" style={{ minHeight: 50, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>Test</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }} accessibilityLiveRegion="polite">
            <Icon name={status === 'ok' ? 'check' : status === 'bad' ? 'alert' : 'ring'} size={16} color={status === 'bad' ? C.orangeInk : C.ink3} />
            <Text style={type.rowSub}>{msg}</Text>
          </View>
        </Card>
        <View style={{ marginTop: 18 }}><GoButton label="Save server" onPress={save} /></View>
        <TextLink center label="Reset to default" onPress={() => o.confirm({ title: 'Go back to the default server?', lines: [['Server', 'STEER default']], confirm: 'Reset',
          onConfirm: async () => { const rt = await getMobileRuntime(); await rt.api.setServerUrl(process.env.EXPO_PUBLIC_API_URL ?? rt.api.baseUrl); return 'Back to the default server'; } })} />
      </Page>
    </Screen>
  );
}

/* ---------- S5 First open ---------- */
const CHOICES: [string, string, IconName, string][] = [['shop', 'Run my shop', 'bag', 'shop'], ['study', 'Study', 'book', 'study'], ['teach', 'Teach', 'help', 'study'], ['money', 'Money and bills', 'wallet', 'money'],
  ['plan', 'Plan my day', 'cal', 'schedule'], ['care', 'Customer care', 'chat', 'clients and email'], ['content', 'Create content', 'play', 'writing content'], ['family', 'Family and friends', 'user', 'habits and routines']];
export function FirstOpenScreen() {
  const o = useOverlay();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* unknown */ }
  const place = tz ? (tz.split('/').pop() ?? tz).replace(/_/g, ' ') : 'Your';
  const toggle = (k: string) => setPicked(picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]);
  const start = async () => {
    setBusy(true);
    try {
      await call(async (api) => {
        if (name.trim()) await api.request('/v1/onboarding/answer', { method: 'POST', body: { question_id: 'name', answer: name.trim() } });
        const goals = [...new Set(picked.map((k) => CHOICES.find((c) => c[0] === k)?.[3]).filter(Boolean))];
        if (goals.length) await api.request('/v1/onboarding/answer', { method: 'POST', body: { question_id: 'goals', answer: goals } });
        if (tz) await api.request('/v1/onboarding/answer', { method: 'POST', body: { question_id: 'timezone', answer: tz } }).catch(() => null);
        await api.request('/v1/onboarding/answer', { method: 'POST', body: { question_id: 'currency', answer: 'NGN' } }).catch(() => null);
      });
      router.replace('/(tabs)' as never);
    } catch (e) { o.toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen bg="onboarding-name" mistTop nav={false} dock={<GoButton label={busy ? 'Saving…' : 'Start using STEER'} disabled={busy} onPress={start} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, minHeight: 60 }}>
        <SteerMark /><View style={{ flex: 1 }} /><TextLink label="Back" onPress={() => router.back()} />
      </View>
      <Page>
        <Headline lines={[['Make STEER', 'k'], ['yours.', 'g']]} />
        <Sub>Choose what you want help with.</Sub>
        <Card style={{ marginTop: 16, paddingBottom: 14 }}><Field plain label="Your first name" icon="user" value={name} onChange={setName} placeholder="Your name" auto="words" content="givenName" /></Card>
        <TipTarget tip={{ key: 'S5:choices', title: 'Pick what matters', text: 'Your first pick goes first on Today. Change it any time in Me.' }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {CHOICES.map(([k, l, i]) => {
              const on = picked.includes(k), main = picked[0] === k;
              return (
                <Pressable key={k} onPress={() => toggle(k)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={main ? `${l}, main` : l}
                  style={{ width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 16, paddingHorizontal: 12, backgroundColor: on ? C.ink : 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: on ? C.ink : 'rgba(0,0,0,0.08)' }}>
                  <Icon name={i} size={20} color={on ? '#fff' : C.ink} />
                  <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 14.5, color: on ? '#fff' : C.ink }} numberOfLines={1}>{l}</Text>
                  {main ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: C.orange }}><Text style={{ fontFamily: font.bodyBold, fontSize: 10.5, color: '#fff' }}>Main</Text></View> : null}
                </Pressable>
              );
            })}
          </View>
        </TipTarget>
        <Card style={{ marginTop: 14, paddingVertical: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name="pin" />
            <View style={{ flex: 1 }}><Text style={[type.rowSub, { fontSize: 12 }]}>Found on your phone</Text><Text style={type.rowTitle}>{place} time · Naira</Text></View>
            <TextLink label="Change" onPress={() => router.push('/me/profile' as never)} />
          </View>
        </Card>
      </Page>
    </Screen>
  );
}

/* ---------- N01 Forgot password ---------- */
export function ForgotScreen() {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sent, setSent] = useState(false);
  const send = async () => {
    if (!email.trim()) return setErr('Enter the email on your account.');
    setBusy(true); setErr('');
    try { await publicCall('/v1/auth/password/forgot', { email: email.trim() }); setSent(true); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen bg="sign-in" mistTop nav={false} dock={<View>
      <GoButton label={busy ? 'Sending…' : sent ? 'Send again' : 'Send reset link'} disabled={busy} onPress={send} />
      <TextLink center light label="I have a code" onPress={() => router.push('/set-new-password' as never)} />
      <TextLink center light label="Back to sign in" onPress={() => router.replace('/sign-in' as never)} />
    </View>}>
      <StTop backTo="/sign-in" />
      <Page>
        <View style={{ marginTop: 12 }}><Headline lines={[['Reset access.', 'k'], ['Keep moving.', 'g']]} /><Sub>Enter your email and we&apos;ll send a reset link.</Sub></View>
        <Card style={{ marginTop: 22, paddingBottom: 14 }}>
          <Field plain icon="mail" value={email} onChange={setEmail} placeholder="Email address" keyboard="email-address" content="emailAddress" />
          {sent ? <Text style={[type.body, { marginTop: 12 }]} accessibilityLiveRegion="polite">If that email has a STEER account, a reset link and code are on the way.</Text> : null}
          <ErrorLine text={err} />
        </Card>
      </Page>
    </Screen>
  );
}

/* ---------- N02 Set new password ---------- */
export function ResetScreen() {
  const [code, setCode] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const o = useOverlay();
  const go = async () => {
    if (!code.trim()) return setErr('Enter the reset code from your email.');
    if (pw.length < 12 || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) return setErr('Use 12 or more characters with a number and a symbol.');
    if (pw !== pw2) return setErr('Passwords must match.');
    setBusy(true); setErr('');
    try { await publicCall('/v1/auth/password/reset', { token: code.trim(), password: pw, confirm_password: pw2 }); o.toast('Password changed. Sign in with the new one.'); router.replace('/sign-in' as never); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen bg="create-account" mistTop nav={false}>
      <StTop backTo="/forgot-password" />
      <Page>
        <View style={{ marginTop: 12 }}><Headline lines={[['Choose a new', 'k'], ['password.', 'g']]} /><Sub>You&apos;ll be signed out on your other phones.</Sub></View>
        <Card style={{ marginTop: 22, paddingBottom: 14 }}>
          <Field plain icon="mail" value={code} onChange={setCode} placeholder="Reset code" auto="none" />
          <Field plain icon="shield" value={pw} onChange={setPw} placeholder="New password" secure content="newPassword" />
          <PasswordRules value={pw} />
          <Field plain icon="shield" value={pw2} onChange={setPw2} placeholder="Confirm password" secure content="newPassword" />
          <Text style={[type.rowSub, { fontSize: 12, marginTop: 8 }]}>Passwords must match.</Text>
          <ErrorLine text={err} />
        </Card>
        <View style={{ marginTop: 18 }}><GoButton label={busy ? 'Saving…' : 'Set password'} disabled={busy} onPress={go} /></View>
      </Page>
    </Screen>
  );
}

/* ---------- N03 Email verification ---------- */
export function VerifyScreen() {
  const o = useOverlay();
  const [st, setSt] = useState<{ email?: string; verified?: boolean } | null>(null);
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const refresh = () => call((api) => Promise.all([
    api.request<{ email?: string; verified?: boolean; email_verified?: boolean }>('/v1/auth/email/status'),
    api.me().catch(() => null),
  ])).then(([s, me]) => setSt({ email: s.email ?? me?.email ?? undefined, verified: s.verified ?? s.email_verified }))
    .catch((e: Error) => setErr(e.message));
  useEffect(() => { void refresh(); }, []);
  return (
    <Screen bg="email" mistTop nav={false} dock={<View style={{ gap: 10 }}>
      <GoButton label={busy ? 'Checking…' : 'Verify email'} disabled={busy} onPress={async () => {
        if (!code.trim()) return setErr('Enter the code from your email.');
        setBusy(true); setErr('');
        try { await call((api) => api.request('/v1/auth/email/verify', { method: 'POST', body: { token: code.trim() } })); o.toast('Email verified'); void refresh(); }
        catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
      }} />
      <GoButton light label="Send another link" onPress={() => {
        if (!st?.email) { o.toast('Email address not loaded yet — tap Refresh'); return; }
        void call((api) => api.request('/v1/auth/email/request-verification', { method: 'POST', body: { email: st.email } }))
          .then(() => o.toast('A new link is on the way')).catch((e: Error) => o.toast(e.message));
      }} />
    </View>}>
      <StTop backTo="/me/security" />
      <Page>
        <View style={{ marginTop: 12 }}><Headline lines={[['Verify your', 'k'], ['email.', 'g']]} /><Sub>Confirm this address to keep your account secure.</Sub></View>
        <Card style={{ marginTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
            <Icon name="mail" />
            <View style={{ flex: 1 }}><Text style={type.rowTitle}>{st?.verified ? 'Verified' : 'Not yet verified'}</Text><Text style={type.rowSub}>{st?.email || 'Email address'}</Text></View>
            <TextLink label="Refresh" onPress={() => void refresh()} />
          </View>
        </Card>
        <Card title="Verification code" style={{ paddingBottom: 14 }}>
          <Field plain value={code} onChange={setCode} placeholder="Enter the code from your email" auto="none" />
          <ErrorLine text={err} />
        </Card>
      </Page>
    </Screen>
  );
}
