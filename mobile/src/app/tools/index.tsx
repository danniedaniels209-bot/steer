// matches screens-final/S63-All-tools-hub.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import type { DirectToolSpec } from '@/api/find';
import { directToolVisible, featureVisible, useFeatureFlags } from '@/features/flags';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  Grid2Tiles,
  SearchPill,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { TipTarget, color as C, font } from '@/ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const TILES = [
  ['/shop', 'store', 'Sell'], ['/calculators', 'calc', 'Calculate'],
  ['/learn', 'book', 'Study'], ['/dayplan', 'cal', 'Plan'],
  ['/find', 'search', 'Research'], ['/make', 'pen', 'Write'], ['/care', 'headset', 'Care'],
] as const;

export default function AllToolsHubScreen() {
  const { flags } = useFeatureFlags();
  const { find } = useSteerApis();
  const o = useOverlay();

  const [query, setQuery] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [tools, setTools] = useState<DirectToolSpec[]>([]);

  useEffect(() => {
    let cancelled = false;
    void find
      .listTools()
      .then((list) => {
        if (!cancelled) setTools(list);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [find]);

  const visibleTools = tools.filter((tool) => directToolVisible(tool, flags));
  const q = query.trim().toLowerCase();
  const filtered = q
    ? visibleTools.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.engine || '').toLowerCase().includes(q),
      )
    : visibleTools.slice(0, 4);
  const active = filtered[0] ?? null;

  return (
    <AgScreen
      bg="horizon-motion-field"
      backTo="/"
      headline={['All', 'tools.']}
      ctaLabel="Run tool"
      onCtaPress={() => {
        if (active) router.navigate(`/tools/${encodeURIComponent(active.name)}` as never);
        else o.toast('Search a tool above to open its runner');
      }}
    >
      <TipTarget
        tip={{
          key: 's63-search',
          title: 'Find any tool',
          text: 'Search across every direct STEER tool by name or task.',
        }}
      >
        <SearchPill
          icon="plus"
          value={query}
          onChangeText={setQuery}
          placeholder="Find a tool or ask STEER"
          rightIcon="mic"
          rightLabel="Voice"
          onRightPress={() => router.navigate('/steer/voice' as never)}
        />
      </TipTarget>

      {flags.plan ? <AgCard title="Pinned tools">
        <AgRow
          first
          icon="pushpin"
          title="Calendar · Tasks · Documents"
          right={
            <Pressable
              onPress={() => router.navigate('/dayplan' as never)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Edit pinned tools"
              style={{
                minHeight: 48,
                minWidth: 48,
                paddingHorizontal: 12,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.78)',
                borderWidth: 1,
                borderColor: 'rgba(0,0,0,0.1)',
              }}
            >
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: C.ink }}>Edit</Text>
            </Pressable>
          }
        />
      </AgCard> : null}

      <Grid2Tiles
        items={TILES.filter(([path]) => featureVisible(path, flags)).map(([path, icon, label]) =>
          ({ icon, label, onPress: () => router.navigate(path as never) }))}
      />

      <TipTarget
        tip={{
          key: 's63-direct',
          title: 'Run tools directly',
          text: 'Tap a tool to inspect inputs or run it right away.',
        }}
      >
        <AgCard title={visibleTools.length > 0 ? `Direct run · ${visibleTools.length} tools` : 'Direct run'}>
          {filtered.length > 0 ? (
            filtered.slice(0, q ? 12 : 1).map((t, idx) => (
              <AgRow
                key={t.name}
                first={idx === 0}
                icon={t.needs_confirmation || t.needs_approval ? 'shield' : 'wrench'}
                title={t.name.replace(/_/g, ' ')}
                sub={`${t.engine} · ${t.description || ''}`}
                chev
                onPress={() => router.navigate(`/tools/${encodeURIComponent(t.name)}` as never)}
              />
            ))
          ) : (
            <AgRow
              first
              icon="wrench"
              title="Tool"
              sub={visibleTools.length > 0 ? 'No matching tools' : 'No available tools'}
              chev
            />
          )}
        </AgCard>
      </TipTarget>

      <FieldsCard
        title="Inputs"
        cols={1}
        fields={[
          {
            name: 'quick_input',
            label: 'Input',
            placeholder: 'Enter value',
            value: quickInput,
            onChangeText: setQuickInput,
          },
        ]}
      />
    </AgScreen>
  );
}
