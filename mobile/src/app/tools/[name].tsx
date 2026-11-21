// Direct tool runner linked from screens-final/S63-All-tools-hub.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { DirectToolSpec } from '@/api/find';
import type { JsonObject } from '@/api/types';
import { getToolUsageStore, toolKeyForDirectTool } from '@/features/usage';
import {
  AgCard,
  AgScreen,
  FieldsCard,
  describeDataError,
  useOverlay,
  useSteerApis,
  type FieldDef,
} from '@/lib/ag-ui';
import { EmptyState, ErrorState, Skeleton, color as C, font } from '@/ui';

export default function DirectToolRunnerScreen() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const { find } = useSteerApis();
  const o = useOverlay();

  const [loading, setLoading] = useState(true);
  const [tool, setTool] = useState<DirectToolSpec | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [showOpt, setShowOpt] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<JsonObject | null>(null);
  const [runErr, setRunErr] = useState('');

  useEffect(() => {
    if (!name) return;
    let cancelled = false;
    void find
      .getTool(name)
      .then((spec) => {
        if (!cancelled) {
          setTool(spec);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadErr(describeDataError(e).message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [name, find]);

  const props = tool?.inputs?.properties ?? {};
  const requiredSet = new Set(tool?.inputs?.required ?? []);
  const allKeys = Object.keys(props);
  const reqKeys = allKeys.filter((k) => requiredSet.has(k));
  const optKeys = allKeys.filter((k) => !requiredSet.has(k));

  const toFieldDef = (k: string): FieldDef => {
    const p = props[k] ?? {};
    const label = k.replace(/_/g, ' ');
    return {
      name: k,
      label: requiredSet.has(k) ? `${label} *` : label,
      placeholder: p.description || `Enter ${label}`,
      value: values[k] ?? '',
      keyboardType: p.type === 'integer' || p.type === 'number' ? 'decimal-pad' : 'default',
      onChangeText: (v) => setValues((prev) => ({ ...prev, [k]: v })),
    };
  };

  const executeTool = async (args: JsonObject, confirmed: boolean) => {
    if (!tool) return;
    setRunning(true);
    setRunErr('');
    setResult(null);
    try {
      const res = await find.runTool(tool.name, args, confirmed);
      const usageKey = toolKeyForDirectTool(tool.name, tool.engine);
      if (usageKey) getToolUsageStore().recordToolUse(usageKey);
      setResult(res);
    } catch (e) {
      setRunErr(describeDataError(e).message);
    } finally {
      setRunning(false);
    }
  };

  const handleRun = () => {
    if (!tool) return;
    const args: JsonObject = {};
    for (const k of allKeys) {
      const raw = (values[k] ?? '').trim();
      const p = props[k] ?? {};
      if (requiredSet.has(k) && raw === '') {
        o.toast(`Enter ${k.replace(/_/g, ' ')}`);
        return;
      }
      if (raw === '') continue;
      if (p.type === 'integer') args[k] = parseInt(raw, 10);
      else if (p.type === 'number') args[k] = Number(raw);
      else if (p.type === 'boolean') args[k] = raw.toLowerCase() === 'true';
      else if (p.type === 'array' || p.type === 'object') {
        try {
          args[k] = JSON.parse(raw);
        } catch {
          args[k] =
            p.type === 'array'
              ? raw
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean)
              : raw;
        }
      } else {
        args[k] = raw;
      }
    }

    if (tool.needs_confirmation || tool.needs_approval) {
      o.confirm({
        title: `Run ${tool.name.replace(/_/g, ' ')}?`,
        note: 'Verify every detail before this runs.',
        lines: [
          ['Tool', tool.name],
          ...Object.entries(args).map(([k, val]): [string, string] => [
            k.replace(/_/g, ' '),
            typeof val === 'object' ? JSON.stringify(val) : String(val),
          ]),
        ],
        confirm: 'Approve & run',
        onConfirm: async () => {
          await executeTool(args, true);
        },
      });
    } else {
      void executeTool(args, false);
    }
  };

  const titleWord = (tool?.name ?? name ?? 'Tool').replace(/_/g, ' ');
  const subWord = tool?.engine ? `${tool.engine}.` : 'runner.';

  return (
    <AgScreen
      bg="corp-executive-glass"
      backTo="/tools"
      headline={[titleWord, subWord]}
      ctaLabel={
        tool
          ? running
            ? 'Running…'
            : tool.needs_confirmation || tool.needs_approval
              ? 'Review & run'
              : 'Run tool'
          : undefined
      }
      onCtaPress={tool ? handleRun : undefined}
      ctaDisabled={running}
    >
      {loading ? (
        <Skeleton lines={3} />
      ) : !tool ? (
        <EmptyState
          icon="grid"
          title="Tool not found"
          text={loadErr || 'Return to All tools to pick a registered tool.'}
          action="Open All tools"
          onAction={() => router.navigate('/tools' as never)}
        />
      ) : (
        <>
          {tool.description ? (
            <AgCard>
              <Text style={{ fontFamily: font.body, fontSize: 13.5, lineHeight: 19, color: C.ink2 }}>
                {tool.description}
              </Text>
            </AgCard>
          ) : null}

          {reqKeys.length > 0 ? <FieldsCard title="Inputs" cols={1} fields={reqKeys.map(toFieldDef)} /> : null}

          {optKeys.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Pressable
                onPress={() => setShowOpt((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={`More options (${optKeys.length})`}
                style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 }}
              >
                <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: C.ink2 }}>
                  {showOpt ? `Hide options (${optKeys.length})` : `More options (${optKeys.length})`}
                </Text>
              </Pressable>
              {showOpt ? <FieldsCard title="Optional inputs" cols={1} fields={optKeys.map(toFieldDef)} /> : null}
            </View>
          ) : null}

          {runErr ? <ErrorState message={runErr} onRetry={handleRun} /> : null}

          {result ? (
            <AgCard title="Result">
              <Text style={{ fontFamily: font.body, fontSize: 13.5, lineHeight: 19, color: C.ink }}>
                {JSON.stringify(result, null, 2)}
              </Text>
            </AgCard>
          ) : null}
        </>
      )}
    </AgScreen>
  );
}
