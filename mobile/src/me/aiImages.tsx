/* Image models: which service makes images, the model ID on that service, and which of your own keys pays for it.
   Images are never made with STEER's shared keys: every picture runs on the key you choose here, so you pay the
   provider yourself (an NVIDIA key is free to create; OpenRouter charges your account). */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { IMAGE_PROVIDERS, cleanModelId, leadPriority, leadsProvider, modelIdProblem, providerLabel } from './imageModels';
import {
  BackTitle,
  Card,
  Field,
  GoButton,
  LoadNote,
  Page,
  Row,
  Screen,
  SectionLabel,
  SmallButton,
  ToggleRow,
  call,
  dataOf,
  type as text,
  useEngine,
  useOverlay,
} from '@/ui';

type ProviderKey = { id: string; provider: string; label: string; last4: string; enabled: boolean; priority: number };
type ProviderInfo = { name: string; models: string[]; default?: string | null; key?: string; note?: string };
type ImageOptions = {
  default_model: string;
  models: Record<string, { licence: string; default_steps: number }>;
  providers: Record<string, ProviderInfo>;
  preferences: { provider: string | null; models: Record<string, string>; keys: Record<string, string>; fallback: boolean };
  sizes: Record<string, { width: number; height: number }>;
};
type J = Record<string, unknown>;

export function ImageModelsScreen() {
  const o = useOverlay();
  const options = useEngine((api) => api.request<ImageOptions>('/v1/images/options'), []);
  const keys = useEngine((api) => api.request<ProviderKey[]>('/v1/providers/keys'), []);
  const opts = dataOf(options);
  const keyData = dataOf(keys);
  const list = useMemo(() => keyData ?? [], [keyData]);

  const [provider, setProvider] = useState<string | null>(null);
  const [modelDraft, setModelDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const originalPriority = useRef<Record<string, number>>({});

  /* Remember each key's priority the first time we see it, so "Images only" can put it back exactly. */
  useEffect(() => {
    for (const k of list) {
      if (originalPriority.current[k.id] === undefined) originalPriority.current[k.id] = k.priority;
    }
  }, [list]);

  /* The server is the truth. Until the person touches something, show what is saved. */
  const prefProvider = provider ?? opts?.preferences.provider ?? 'nim';
  const providerName = (id: string) => opts?.providers[id]?.name ?? providerLabel(id);
  const info = opts?.providers[prefProvider];
  const savedModel = opts?.preferences.models[prefProvider] ?? '';
  const draft = modelDraft[prefProvider] ?? savedModel;
  const currentModel = savedModel || info?.default || '';
  const mine = list.filter((k) => k.provider === prefProvider && k.enabled);

  const savePrefs = async (body: J, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await call((api) => api.request('/v1/ai/preferences', { method: 'PUT', body }));
      options.reload();
      o.toast(done);
    } catch (e) {
      o.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chooseProvider = (p: string) => {
    setProvider(p);
    if (p !== opts?.preferences.provider) void savePrefs({ image_provider: p }, `${providerName(p)} makes your images`);
  };

  const saveModel = () => {
    const value = cleanModelId(draft);
    const problem = modelIdProblem(value);
    if (problem) {
      o.toast(problem);
      return;
    }
    setModelDraft((m) => ({ ...m, [prefProvider]: value }));
    void savePrefs(
      { image_provider: prefProvider, [`image_model_${prefProvider}`]: value },
      value ? `${providerName(prefProvider)} will use ${value}` : `${providerName(prefProvider)} model cleared`,
    );
  };

  const chooseKey = (id: string | null) => {
    void savePrefs({ image_provider: prefProvider, [`image_key_${prefProvider}`]: id }, id ? 'Image key saved' : 'Images use your key order');
  };

  /* "All AI work": the chosen key leads every job, not just images. The engine tries lower priority first, so the
     key is promoted to one below the best, and its old priority is put back when the person switches back. */
  const promote = async (key: ProviderKey, all: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (all && originalPriority.current[key.id] === undefined) originalPriority.current[key.id] = key.priority;
      const priority = all ? leadPriority(mine, key.id) : originalPriority.current[key.id] ?? 100;
      await call((api) => api.request(`/v1/providers/keys/${key.id}`, { method: 'PATCH', body: { priority } }));
      keys.reload();
      o.toast(all ? `${key.label || providerName(prefProvider)} now leads all AI work` : 'That key is for images only again');
    } catch (e) {
      o.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => o.confirm({
    title: 'Reset image settings?',
    note: 'Your keys stay. Images go back to the default NVIDIA model and key order.',
    lines: [['Service', 'NVIDIA'], ['Model', opts?.default_model ?? 'flux.1-dev'], ['Fallback', 'On']],
    confirm: 'Reset',
    onConfirm: async () => {
      await call((api) => api.request('/v1/ai/preferences', {
        method: 'PUT',
        body: {
          image_provider: null,
          image_model_nim: '',
          image_model_openrouter: '',
          image_key_nim: null,
          image_key_openrouter: null,
          image_fallback: true,
        },
      }));
      options.reload();
      keys.reload();
      setProvider(null);
      setModelDraft({});
      return 'Image settings reset';
    },
  });

  return (
    <Screen bg="me-settings" mistTop nav={false}>
      <BackTitle title="Image models" sub="Choose the service, the model and the key that pays for it." backTo="/me/ai" backLabel="My AI" />
      <Page>
        <LoadNote loads={[options, keys]} reload={() => { options.reload(); keys.reload(); }} />

        <View style={{ marginTop: 12, gap: 4 }}>
          <Text style={text.body}>Images use your own key on the service you pick. STEER never pays for image work.</Text>
          <Text style={text.rowSub}>{info?.note ?? 'NVIDIA keys are free to create at build.nvidia.com. OpenRouter charges your account.'}</Text>
        </View>

        <SectionLabel>Service</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {IMAGE_PROVIDERS.map((p) => (
            <SmallButton
              key={p}
              label={opts?.providers[p]?.name ?? (p === 'nim' ? 'NVIDIA' : 'OpenRouter')}
              tone={p === prefProvider ? 'dark' : 'outline'}
              onPress={() => chooseProvider(p)}
            />
          ))}
        </View>

        <SectionLabel right={currentModel ? `Using ${currentModel}` : 'No model chosen'}>Model</SectionLabel>
        <Field
          label="Model ID"
          value={draft}
          onChange={(v) => setModelDraft((m) => ({ ...m, [prefProvider]: v }))}
          placeholder={info?.default ?? 'Type any image model ID'}
          auto="none"
          maxLength={128}
        />
        <Text style={[text.rowSub, { marginTop: 6 }]}>
          {prefProvider === 'nim'
            ? 'Any NVIDIA image model, e.g. flux.1-dev. A name without a slash is sent under black-forest-labs/.'
            : 'Any OpenRouter image model ID exactly as openrouter.ai writes it, e.g. google/gemini-2.5-flash-image.'}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {(info?.models ?? []).map((m) => (
            <SmallButton
              key={m}
              label={m}
              tone={draft === m ? 'orange' : 'outline'}
              onPress={() => setModelDraft((cur) => ({ ...cur, [prefProvider]: m }))}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <GoButton label={busy ? 'Saving…' : 'Use this model'} disabled={busy || cleanModelId(draft) === savedModel} onPress={saveModel} />
          </View>
        </View>
        {!currentModel && prefProvider === 'openrouter' ? (
          <Text style={[text.rowSub, { marginTop: 6 }]}>OpenRouter has no default. Pick a suggested model or paste any image model ID, then save.</Text>
        ) : null}

        <SectionLabel right={mine.length ? `${mine.length} key${mine.length === 1 ? '' : 's'}` : 'No key'}>Key that pays</SectionLabel>
        <Card>
          <Row
            first
            icon={opts?.preferences.keys[prefProvider] ? 'check' : 'shield'}
            title="Automatic"
            sub="Use your keys in priority order"
            value={opts?.preferences.keys[prefProvider] ? undefined : 'In use'}
            onPress={() => chooseKey(null)}
          />
          {mine.map((k) => {
            const chosen = opts?.preferences.keys[prefProvider] === k.id;
            const leads = leadsProvider(mine, k.id);
            return (
              <View key={k.id}>
                <Row
                  icon={chosen ? 'check' : 'shield'}
                  title={k.label || `${providerName(prefProvider)} ${k.last4}`}
                  sub={`•••• ${k.last4} · Priority ${k.priority}`}
                  value={chosen ? 'In use' : undefined}
                  onPress={() => chooseKey(k.id)}
                />
                {chosen ? (
                  <ToggleRow
                    icon="spark"
                    title="Use for all AI work"
                    sub="Lead every AI job, not just images"
                    value={leads}
                    disabled={busy}
                    onChange={(all) => void promote(k, all)}
                  />
                ) : null}
              </View>
            );
          })}
          {mine.length === 0 ? (
            <Row icon="shield" title={`Add an ${providerName(prefProvider)} key`} sub="Images need your own key on this service" onPress={() => router.push('/me/ai/keys' as never)} />
          ) : null}
        </Card>
        {mine.length === 0 ? (
          <View style={{ flexDirection: 'row', marginTop: 10 }}>
            <SmallButton label="Open AI keys" icon="pen" onPress={() => router.push('/me/ai/keys' as never)} />
          </View>
        ) : null}

        <SectionLabel>If it cannot be used</SectionLabel>
        <Card>
          <ToggleRow
            first
            icon="refresh"
            title="Try the other service"
            sub="Only when that service has your key and a model chosen"
            value={!!opts?.preferences.fallback}
            disabled={busy}
            onChange={(on) => void savePrefs({ image_fallback: on }, on ? 'Fallback is on' : 'Fallback is off')}
          />
        </Card>

        <View style={{ flexDirection: 'row', marginTop: 18 }}>
          <SmallButton label="Reset image settings" icon="trash" tone="danger" onPress={reset} />
        </View>
        <View style={{ height: 24 }} />
      </Page>
    </Screen>
  );
}
