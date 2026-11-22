/* S101 Code studio - matches screens-final/S101-Code-studio.jpg. Real: GET/POST /v1/webcode/projects, export, delete.
   Building goes through STEER (/code ...), so STEER writes it and the person plays it in Code project. */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Card, Chip, Chips, DataView, Glass, GoButton, Headline, Icon, Page, Row, Screen, StTop, TipTarget, ago, call, color as C, font, useEngine, useOverlay, TypingInput } from '@/ui';

type Project = { id: string; title: string; kind: string; version: number; created_by: string; updated_at: string };
const KIND: Record<string, string> = { game: 'Game', learning: 'Learning', tool: 'Tool', app: 'App' };
const BLANK = { 'index.html': '<!doctype html>\n<html>\n<head>\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n\n<script src="script.js"></script>\n</body>\n</html>\n', 'style.css': '', 'script.js': '' };

export default function CodeStudio() {
  const o = useOverlay();
  const [what, setWhat] = useState('');
  const [idea, setIdea] = useState('');
  const [sel, setSel] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const d = useEngine((api) => api.request<{ projects: Project[] }>('/v1/webcode/projects').then((r) => r.projects));
  const build = () => { if (!what.trim()) return o.toast('Say what to build first'); router.push({ pathname: '/steer', params: { prefill: '/code ' + what.trim() } } as never); };
  return (
    <Screen bg="code-studio" dock={<GoButton label="Build with STEER" onPress={build} />}>
      <StTop backTo="/" />
      <Page>
        <Headline lines={[['Code studio', 'k']]} />
        <Headline lines={[['What should STEER build?', 'g']]} size="m" />
        <TipTarget tip={{ key: 'S101:what', title: 'Say what to build', text: 'A game, a quiz or a tool. STEER writes it and you play it here.' }}>
          <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, marginTop: 18 }}>
            <Icon name="code" />
            <TypingInput value={what} onChangeText={setWhat} placeholder="Describe what you want to build" placeholderTextColor={C.ink3} accessibilityLabel="What should STEER build"
              style={{ flex: 1, minHeight: 52, fontFamily: font.body, fontSize: 16, color: C.ink }} />
          </Glass>
        </TipTarget>
        <Card><Chips>{['A game', 'A quiz for my class', 'A calculator'].map((x) => <Chip key={x} label={x} selected={idea === x} onPress={() => { setIdea(x); setWhat(`${x} that `); }} />)}</Chips></Card>
        <DataView load={d} reload={d.reload} what="projects" empty={{ icon: 'grid', title: 'Nothing built yet', text: 'Describe a game, a quiz or a tool above and STEER builds it.' }}>
          {(rows) => (
            <Card title="Projects">
              {rows.map((p, i) => <Row key={p.id} first={i === 0} icon="code" title={p.title} sub={`${KIND[p.kind] ?? 'App'} · Version ${p.version} · ${ago(p.updated_at)} · ${/agent|steer/.test(p.created_by) ? 'Made by STEER' : 'Made by you'}`}
                onPress={() => (sel?.id === p.id ? router.push(`/code/${p.id}` as never) : setSel(p))} />)}
            </Card>
          )}
        </DataView>
        <Card title="Project actions">
          <Chips>
            <Chip label="Open" disabled={!sel} onPress={() => sel && router.push(`/code/${sel.id}` as never)} />
            <Chip label="Duplicate" disabled={!sel || busy} onPress={() => {
              if (!sel || busy) return;
              setBusy(true);
              void call(async (api) => {
                const full = await api.request<{ description?: string; files: Record<string, string> }>(`/v1/webcode/projects/${sel.id}`);
                return api.request('/v1/webcode/projects', { method: 'POST', body: { title: `${sel.title.slice(0, 75)} copy`, kind: sel.kind, description: full.description ?? '', files: full.files } });
              }).then(() => { o.toast('Copy made'); d.reload(); }).catch((e: Error) => o.toast(e.message)).finally(() => setBusy(false));
            }} />
            <Chip label="Delete" disabled={!sel || busy} onPress={() => sel && o.confirm({ title: `Delete ${sel.title}?`, note: 'Its saved versions go too.', lines: [['Project', sel.title], ['Can it be undone', 'No']], confirm: 'Delete',
              onConfirm: async () => { await call((api) => api.request(`/v1/webcode/projects/${sel.id}`, { method: 'DELETE' })); setSel(null); d.reload(); return 'Deleted'; } })} />
          </Chips>
        </Card>
        <Card><Chips>
          <Chip label="Ask STEER" onPress={() => router.push('/steer' as never)} />
          <Chip label="Start from scratch" disabled={busy} onPress={() => {
            if (busy) return;
            setBusy(true);
            void call((api) => api.request<{ id: string }>('/v1/webcode/projects', { method: 'POST', body: { title: 'Untitled project', kind: 'app', files: BLANK } }))
              .then((p) => router.push(`/code/${p.id}` as never))
              .catch((e: Error) => o.toast(e.message))
              .finally(() => setBusy(false));
          }} />
        </Chips></Card>
        <View style={{ height: 8 }} />
      </Page>
    </Screen>
  );
}
