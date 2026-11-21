/* Onboarding: Welcome, Name, What matters, How far, Done. The approved onboarding's motion is carried over from
   docs/design/onboarding: headlines fall in letter by letter and land with a small bounce, the line under them rises
   in after, the name lands letter by letter with an orange cursor and a light sweep, a light streak crosses the
   screen between steps, the giant "steer" lands last on Welcome, and the knob's light keeps sweeping.
   The background is fixed: only the content scrolls. Answers save to STEER as each step is finished. */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getMobileRuntime } from '@/runtime';
import {
  Card, DataView, GoButton, Headline, Icon, IconButton, Page, PageStreak, RiseIn, Screen, StepIn, Sub, TipTarget, TypedName, Wordmark,
  afterHeadline, color, font, type, useEngine,
} from '@/ui';

type Step = 'welcome' | 'name' | 'goals' | 'autonomy' | 'done';
type OnboardingState = { status?: string; answers?: Record<string, unknown> };
type Tone = 'k' | 'g';
const priorities = [
  { id: 'study', label: 'Study and learning', icon: 'book' as const },
  { id: 'clients and email', label: 'Work and projects', icon: 'mail' as const },
  { id: 'money', label: 'Money and errands', icon: 'wallet' as const },
  { id: 'habits and routines', label: 'Daily life', icon: 'today' as const },
];
const autonomy = [
  { id: 'careful', label: 'Suggest only', detail: 'Show ideas and wait.' },
  { id: 'balanced', label: 'Prepare things for me', detail: 'Make plans and drafts, then show me.' },
  { id: 'hands-off', label: 'Work ahead when safe', detail: 'Handle reminders and routine preparation. Sending and payments still need approval.' },
];
const stepBackground = {
  welcome: 'onboarding-welcome', name: 'onboarding-name', goals: 'onboarding-priorities',
  autonomy: 'onboarding-autonomy', done: 'onboarding-done',
} as const;
const stepDots: Record<Exclude<Step, 'welcome' | 'done'>, number> = { name: 1, goals: 2, autonomy: 3 };
const HEAD: Record<Step, [string, Tone][]> = {
  welcome: [['Less to remember.', 'k'], ['More gets done.', 'g']],
  name: [['What should', 'k'], ['STEER call you?', 'g']],
  goals: [['What matters', 'k'], ['most right now?', 'g']],
  autonomy: [['How far should', 'k'], ['STEER go?', 'g']],
  done: [["You're set.", 'k'], ['Today is ready.', 'g']],
};

export default function OnboardingScreen() {
  const setup = useEngine((api) => api.request<OnboardingState>('/v1/onboarding'), []);
  const status = setup.state === 'ok' ? setup.data.status : undefined;
  useEffect(() => {
    if (setup.state === 'ok' && status === 'completed') router.replace('/(tabs)');
  }, [setup.state, status]);
  /* Right after sign-up the phone is still registering with STEER for a moment: retry quietly instead of erroring. */
  const [tries, setTries] = useState(0);
  const activating = setup.state === 'error' && /activat/i.test(setup.error.message) && tries < 8;
  const reloadSetup = setup.reload;  // stable; the useEngine result object itself is new on every render
  useEffect(() => {
    if (!activating) return;
    const t = setTimeout(() => { setTries((n) => n + 1); reloadSetup(); }, 1200);
    return () => clearTimeout(t);
  }, [activating, reloadSetup]);
  if (activating) return <Screen bg="onboarding-welcome" mistTop nav={false}><View style={{ flex: 1 }} /></Screen>;
  if (setup.state === 'ok' && status !== 'completed') return <OnboardingFlow initial={setup.data} />;
  return (
    <Screen bg="onboarding-welcome" mistTop nav={false}>
      <Page>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <DataView load={setup} what="your setup" reload={setup.reload} empty={{ icon: 'check', title: 'Setup complete', text: 'Opening Today.' }} emptyWhen={(data) => data.status === 'completed'}>
            {() => null}
          </DataView>
        </View>
      </Page>
    </Screen>
  );
}

function OnboardingFlow({ initial }: { initial: OnboardingState }) {
  const initialAnswers = initial.answers ?? {};
  const [step, setStep] = useState<Step>('welcome');
  const [name, setName] = useState(() => typeof initialAnswers.name === 'string' ? initialAnswers.name : '');
  const [goals, setGoals] = useState<string[]>(() => Array.isArray(initialAnswers.goals) ? initialAnswers.goals.filter((v): v is string => typeof v === 'string') : []);
  const [autonomyChoice, setAutonomyChoice] = useState(() => typeof initialAnswers.autonomy === 'string' && autonomy.some((v) => v.id === initialAnswers.autonomy) ? initialAnswers.autonomy : 'careful');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const api = async () => (await getMobileRuntime()).api;
  const saveAnswer = async (questionId: string, answer: unknown) => { await (await api()).request('/v1/onboarding/answer', { method: 'POST', body: { question_id: questionId, answer } }); };
  const skip = async (questionId: string) => { await (await api()).request('/v1/onboarding/skip', { method: 'POST', body: { question_id: questionId } }); };
  const finish = async () => {
    let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* unknown */ }
    if (tz) await saveAnswer('timezone', tz).catch(() => null);
    await saveAnswer('currency', 'NGN').catch(() => null);  // Naira only
    await (await api()).request('/v1/onboarding/finish', { method: 'POST' });
  };
  const advance = async (skipName = false) => {
    if (saving) return;
    setError(''); setSaving(true);
    try {
      if (step === 'welcome') setStep('name');
      else if (step === 'name') {
        if (name.trim() && !skipName) await saveAnswer('name', name.trim()); else await skip('name');
        setStep('goals');
      } else if (step === 'goals') {
        if (goals.length) await saveAnswer('goals', goals); else await skip('goals');
        setStep('autonomy');
      } else if (step === 'autonomy') {
        await saveAnswer('autonomy', autonomyChoice);
        await finish();
        setStep('done');
      } else router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your answer was not saved. Try again.');
    } finally { setSaving(false); }
  };
  const goBack = () => {
    setError('');
    if (step === 'name') setStep('welcome');
    else if (step === 'goals') setStep('name');
    else if (step === 'autonomy') setStep('goals');
    else if (step === 'done') setStep('autonomy');
  };
  const skipAll = () => { if (!saving) { setError(''); setSaving(true); void finish().then(() => setStep('done')).catch((e: Error) => setError(e.message)).finally(() => setSaving(false)); } };

  const label = step === 'done' ? 'Open Today' : saving ? 'Saving…' : 'Continue';
  const dock = step === 'welcome' ? undefined : <GoButton shine label={label} disabled={saving || (step === 'name' && !name.trim())} onPress={() => void advance()} />;
  const subDelay = afterHeadline(HEAD[step]);

  return (
    <Screen bg={stepBackground[step]} mistTop nav={false} dock={dock}>
      <PageStreak trigger={step} />
      <View style={{ paddingHorizontal: 16, paddingTop: 6, minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, zIndex: 4 }}>
        {step !== 'welcome' && step !== 'done' ? <IconButton icon="back" label="Previous setup step" onPress={goBack} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Icon name="wheel" size={18} /><Text style={{ fontFamily: font.bodyBold, letterSpacing: 1, color: color.ink }}>STEER</Text></View>
        <View style={{ flex: 1 }} />
        {step === 'welcome' ? (
          <Pressable onPress={skipAll} accessibilityRole="button" accessibilityLabel="Skip setup" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: color.ink }}>Skip</Text>
          </Pressable>
        ) : step !== 'done' ? (
          <View style={{ flexDirection: 'row', gap: 6 }} accessible accessibilityLabel={`Step ${stepDots[step]} of 3`}>
            {[1, 2, 3].map((n) => <View key={n} style={{ width: n === stepDots[step] ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: n <= stepDots[step] ? color.ink : 'rgba(0,0,0,0.2)' }} />)}
          </View>
        ) : null}
      </View>
      <StepIn step={step}>
        <Page>
          {step === 'welcome' ? (
            <View style={{ alignItems: 'center', marginTop: 34 }}>
              <Headline lines={HEAD.welcome} center />
              <RiseIn delay={subDelay}><Text style={[type.body, { textAlign: 'center', marginTop: 12, maxWidth: 300 }]}>STEER plans ahead, prepares useful work and keeps you in control.</Text></RiseIn>
              <RiseIn delay={subDelay + 120}><View style={{ marginTop: 24, minWidth: 250 }}><GoButton shine light label="Begin setup" onPress={() => void advance()} /></View></RiseIn>
            </View>
          ) : null}

          {step === 'name' ? (
            <View style={{ marginTop: 24 }}>
              <Headline lines={HEAD.name} />
              <RiseIn delay={subDelay}><Sub>We&apos;ll use it to greet you. You can change it later.</Sub></RiseIn>
              <RiseIn delay={subDelay + 80}>
                <View style={{ marginTop: 24 }}><TypedName value={name} onChange={setName} onSubmit={() => name.trim() && void advance()} /></View>
                <Text style={[type.body, { marginTop: 8, marginLeft: 6, fontSize: 13 }]}>First name or nickname</Text>
                <Pressable onPress={() => void advance(true)} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, marginTop: 10 }}>
                  <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: color.ink, textDecorationLine: 'underline' }}>Not now</Text>
                </Pressable>
              </RiseIn>
            </View>
          ) : null}

          {step === 'goals' ? (
            <View style={{ marginTop: 24 }}>
              <Headline lines={HEAD.goals} size="l" />
              <RiseIn delay={subDelay}><Sub>Choose any that fit. You can change this later.</Sub></RiseIn>
              <TipTarget tip={{ key: 'onboarding-priorities', title: 'Choose a few priorities', text: 'These choices shape what STEER puts first. Change them later in your profile.' }}>
                <View style={{ marginTop: 18, gap: 10 }}>
                  {priorities.map((item, i) => {
                    const selected = goals.includes(item.id);
                    return (
                      <RiseIn key={item.id} delay={subDelay + 60 * (i + 1)}>
                        <Pressable onPress={() => setGoals((current) => selected ? current.filter((v) => v !== item.id) : [...current, item.id])} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={item.label}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 18, borderRadius: 999, backgroundColor: selected ? color.ink : 'rgba(255,255,255,0.84)', borderWidth: 1, borderColor: selected ? color.ink : 'rgba(255,255,255,0.9)' }}>
                          <Icon name={item.icon} color={selected ? '#fff' : color.ink} />
                          <Text style={{ flex: 1, fontFamily: font.bodySemi, fontSize: 16, color: selected ? '#fff' : color.ink }}>{item.label}</Text>
                        </Pressable>
                      </RiseIn>
                    );
                  })}
                </View>
              </TipTarget>
            </View>
          ) : null}

          {step === 'autonomy' ? (
            <View style={{ marginTop: 24 }}>
              <Headline lines={HEAD.autonomy} size="l" center />
              <RiseIn delay={subDelay}><Text style={[type.body, { textAlign: 'center', marginTop: 10 }]}>It can prepare work freely. Important actions always wait for your approval.</Text></RiseIn>
              <TipTarget tip={{ key: 'onboarding-autonomy', title: 'You stay in control', text: 'Choose how much preparation STEER may do. Important actions always need your approval.' }}>
                <View style={{ marginTop: 18, gap: 10 }}>
                  {autonomy.map((item, i) => {
                    const selected = autonomyChoice === item.id;
                    return (
                      <RiseIn key={item.id} delay={subDelay + 60 * (i + 1)}>
                        <Pressable onPress={() => setAutonomyChoice(item.id)} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${item.label}. ${item.detail}`}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: selected ? 'rgba(20,20,20,0.92)' : 'rgba(255,255,255,0.84)' }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: selected ? '#fff' : color.ink }}>{item.label}</Text>
                            <Text style={[type.body, { fontSize: 13, lineHeight: 18, color: selected ? 'rgba(255,255,255,0.8)' : color.ink3 }]}>{item.detail}</Text>
                          </View>
                          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: selected ? '#fff' : color.ink3, alignItems: 'center', justifyContent: 'center' }}>
                            {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff' }} /> : null}
                          </View>
                        </Pressable>
                      </RiseIn>
                    );
                  })}
                </View>
              </TipTarget>
            </View>
          ) : null}

          {step === 'done' ? (
            <View style={{ marginTop: 30 }}>
              <Headline lines={[[name.trim() ? `You're set, ${name.trim()}.` : "You're set.", 'k'], ['Today is ready.', 'g']]} />
              <RiseIn delay={subDelay}>
                <Card style={{ padding: 18, marginTop: 20 }}>
                  <Text style={type.body}>STEER will put what matters to you first. Important actions always wait for your approval.</Text>
                  <View style={{ marginTop: 14, borderTopWidth: 1, borderColor: color.hairline, paddingTop: 12, gap: 10 }}>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: color.ink }}>Name  ·  {name.trim() || 'Not added'}</Text>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: color.ink }}>First on Today  ·  {goals.length ? priorities.filter((p) => goals.includes(p.id)).map((p) => p.label).join(', ') : 'Everything equally'}</Text>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: color.ink }}>STEER may  ·  {autonomy.find((v) => v.id === autonomyChoice)?.label}</Text>
                  </View>
                </Card>
              </RiseIn>
            </View>
          ) : null}
          {error ? <Text accessibilityRole="alert" style={[type.body, { color: color.orangeInk, marginTop: 14 }]}>{error}</Text> : null}
        </Page>
      </StepIn>
      {step === 'welcome' ? <View style={{ height: 300 }} /> : null}
      {step === 'welcome' ? <Wordmark delay={subDelay + 130} /> : null}
    </Screen>
  );
}
