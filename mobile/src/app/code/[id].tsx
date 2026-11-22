/* S102 Code project (dark editor) - matches screens-final/S102-Code-project-dark.jpg. Real: GET project + bundle,
   PATCH a file (the engine checks it), POST undo, share the exported HTML. The preview runs in a web view that cannot
   open other pages. */
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Icon, Page, Screen, Skeleton, ErrorState, call, color as C, font, useOverlay, type IconName } from '@/ui';

type Project = { id: string; title: string; kind: string; description?: string; version: number; can_undo: boolean; files: Record<string, string> };

export default function CodeProject() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const o = useOverlay();
  const [p, setP] = useState<Project | null>(null);
  const [err, setErr] = useState('');
  const [html, setHtml] = useState('');
  const [tab, setTab] = useState<'p' | 'c'>('p');
  const [cur, setCur] = useState('');
  const [code, setCode] = useState('');
  const [chk, setChk] = useState('Not run yet.');
  const [busy, setBusy] = useState(false);
  const run = useCallback((msg?: string) => call((api) => api.request<{ html: string }>(`/v1/webcode/projects/${id}/bundle`))
    .then((b) => { setHtml(b.html); setChk(msg ?? 'Project ran successfully.'); }).catch((e: Error) => setChk(e.message)), [id]);
  const take = useCallback((np: Project, file?: string, msg?: string) => {
    setP(np); const f = file && np.files[file] !== undefined ? file : Object.keys(np.files).find((k) => k.endsWith('.js')) ?? Object.keys(np.files)[0] ?? '';
    setCur(f); setCode(np.files[f] ?? ''); void run(msg);
  }, [run]);
  useEffect(() => { call((api) => api.request<Project>(`/v1/webcode/projects/${id}`)).then((np) => take(np)).catch((e: Error) => setErr(e.message)); }, [id, take]);
  const save = async () => {
    if (!p || busy) return;
    setBusy(true);
    try {
      const np = await call((api) => api.request<Project>(`/v1/webcode/projects/${id}`, { method: 'PATCH', body: { files: { [cur]: code } } }));
      take(np, cur, 'Saved. Checks passed. Running the new version.');
    } catch (e) {
      setChk(`Not saved: ${(e as Error).message} Your edit is kept.`);
    } finally {
      setBusy(false);
    }
  };
  const shareProject = async () => {
    if (!p || busy) return;
    setBusy(true);
    try {
      const h = await call((api) => api.request<string>(`/v1/webcode/projects/${id}/export`, { responseType: 'text' }));
      o.confirm({
        title: 'Share exported HTML?',
        note: 'This leaves STEER. Review the exported project details.',
        lines: [['Project', p.title], ['Version', `v${p.version}`], ['Size', `${h.length} chars`]],
        confirm: 'Share HTML',
        onConfirm: async () => {
          await Share.share({ title: p.title, message: h });
          return 'HTML shared';
        },
      });
    } catch (e) {
      o.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const btn = (icon: IconName, label: string, onPress: () => void, orange?: boolean) => (
    <Pressable disabled={busy} onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: orange ? C.orange2 : 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: orange ? C.orange2 : 'rgba(255,255,255,0.18)', opacity: busy ? 0.6 : 1 }}>
      <Icon name={icon} size={16} color="#fff" /><Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: '#fff' }}>{label}</Text>
    </Pressable>
  );
  return (
    <Screen nav={false} chat>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/code' as never))} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" color="#fff" /></Pressable>
        <Text style={{ fontFamily: font.headBold, fontSize: 22, color: C.orange }}>STEER</Text>
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: 'rgba(255,255,255,0.7)', paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.2)' }}>Code project</Text>
      </View>
      <Page>
        {err ? <ErrorState message={err} onRetry={() => router.replace(`/code/${id}` as never)} /> : !p ? <Skeleton lines={4} /> : (
          <>
            <Text style={{ fontFamily: font.head, fontSize: 19, color: '#fff', marginTop: 16 }}>{p.title}</Text>
            <Text style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>{p.description || 'Runs inside STEER'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {btn('play', 'Run', () => void run(), true)}{btn('save', 'Save', () => void save())}
              {btn('share', 'Share', () => void shareProject())}
            </View>
            <View style={{ flexDirection: 'row', gap: 4, padding: 4, marginTop: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
              {([['p', 'Preview'], ['c', 'Code']] as const).map(([k, l]) => (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? 'rgba(255,91,18,0.28)' : 'transparent', borderWidth: tab === k ? 1.5 : 0, borderColor: C.orange }}>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: tab === k ? '#fff' : 'rgba(255,255,255,0.75)' }}>{l}</Text>
                </Pressable>
              ))}
            </View>
            {tab === 'p' ? (
              <View style={{ height: 360, marginTop: 10, borderRadius: 22, overflow: 'hidden', backgroundColor: '#fff' }}>
                <WebView source={{ html }} originWhitelist={['about:*']} javaScriptEnabled setSupportMultipleWindows={false}
                  onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('about:')} accessibilityLabel={`${p.title}, running`} />
              </View>
            ) : (
              <View style={{ marginTop: 10, gap: 8 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {Object.keys(p.files).sort().map((f) => (
                    <Pressable key={f} onPress={() => { setCur(f); setCode(p.files[f] ?? ''); }} accessibilityRole="tab" accessibilityState={{ selected: cur === f }}
                      style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', backgroundColor: cur === f ? 'rgba(255,91,18,0.22)' : 'transparent', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
                      <Text style={{ fontFamily: 'monospace', fontSize: 13, color: '#fff' }}>{f}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <TextInput value={code} onChangeText={setCode} multiline autoCapitalize="none" autoCorrect={false} spellCheck={false} accessibilityLabel={`Code of ${cur}`}
                  style={{ minHeight: 300, borderRadius: 18, padding: 12, backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', color: '#f2f2f2', fontFamily: 'monospace', fontSize: 13, lineHeight: 20, textAlignVertical: 'top' }} />
              </View>
            )}
            <View style={{ borderRadius: 14, padding: 14, marginTop: 10, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }} accessibilityLiveRegion="polite">
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#fff' }}>Console</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: /Not saved|error|fail/i.test(chk) ? '#FFB070' : '#fff', marginTop: 8 }}>{chk}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, marginBottom: 20 }}>
              {btn('undo', 'Undo', () => p.can_undo ? call((api) => api.request<Project>(`/v1/webcode/projects/${id}/undo`, { method: 'POST' })).then((np) => { take(np, cur); o.toast(`Back to version ${np.version}`); }).catch((e: Error) => o.toast(e.message)) : o.toast('Nothing to undo yet'))}
              <View style={{ flex: 1 }} />
              <Text style={{ fontFamily: font.bodyMedium, color: 'rgba(255,255,255,0.75)' }}>v{p.version}</Text>
              {btn('trash', 'Delete', () => o.confirm({ title: `Delete ${p.title}?`, note: 'Its saved versions go too.', lines: [['Project', p.title], ['Can it be undone', 'No']], confirm: 'Delete',
                onConfirm: async () => { await call((api) => api.request(`/v1/webcode/projects/${id}`, { method: 'DELETE' })); router.replace('/code' as never); return 'Deleted'; } }))}
            </View>
          </>
        )}
      </Page>
    </Screen>
  );
}
