// matches screens-final/O-PLAN-To-do-sheet.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import type { Task } from '@/api/types';
import {
  AgCard,
  AgScreen,
  FormSheetBody,
  GoButton,
  Headline,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { StrikeText, TaskCheck, color as C, font } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const TABS = ['All', "STEER's", 'Mine'] as const;

/** The engine marks tasks STEER created with source 'agent' (older ones may say 'steer'). */
const bySteer = (source?: string | null) => source === 'agent' || source === 'steer';

export default function PlanTodoSheetScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>('All');
  const [hideDone, setHideDone] = useState(false);
  const [letSteerFinish, setLetSteerFinish] = useState(false);
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void plan
      .listTasks()
      .then((list) => {
        if (!cancelled) setTasks(list);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [plan, reloadKey]);

  const rows = tasks.filter((t) => {
    if (hideDone && t.status === 'done') return false;
    if (tab === "STEER's") return bySteer(t.source);
    if (tab === 'Mine') return !bySteer(t.source);
    return true;
  });

  const completeStep = async (taskId: string) => {
    try {
      await plan.completeTask(taskId);
      o.toast('Step completed');
      setReloadKey((k) => k + 1);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const addStep = () => {
    o.sheet('Add a step', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Add step"
        fields={[{ name: 'title', label: 'Step', required: true, placeholder: 'Describe the next step' }]}
        onSubmit={async (vals) => {
          await plan.createTask({ title: (vals.title ?? '').trim() });
          o.toast('Step added');
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  return (
    <AgScreen bg="plan-tasks-desk-edge" hideBar mistTop={false} topSlot={null}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: 120 }}>
        <AgCard style={{ padding: 16, borderRadius: 26 }}>
        <View
          style={{
            width: 40,
            height: 4,
            borderRadius: 2,
            backgroundColor: 'rgba(0,0,0,0.22)',
            alignSelf: 'center',
            marginBottom: 12,
          }}
        />
        <Headline
          lines={[
            ["STEER's", 'k'],
            ['to-do list.', 'g'],
          ]}
          size="xl"
        />

        <View style={{ marginTop: 10, marginBottom: 8 }}>
          <PillTray
            items={TABS.map((t) => ({
              label: t,
              selected: tab === t,
              onPress: () => setTab(t),
            }))}
          />
        </View>

        <View style={{ gap: 6 }}>
          {rows.length > 0 ? (
            rows.map((t) => {
              const done = t.status === 'done';
              return (
                <View
                  key={t.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 11,
                    minHeight: 48,
                    paddingVertical: 5,
                  }}
                >
                  <TaskCheck done={done} onToggle={() => { if (!done) void completeStep(t.id); }} label={done ? `${t.title}, done` : `Complete ${t.title}`} />
                  <View style={{ flex: 1 }}><StrikeText done={done} numberOfLines={2} style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>{t.title}</StrikeText></View>
                  <Text
                    style={{
                      fontFamily: font.bodySemi,
                      fontSize: 12,
                      color: bySteer(t.source) ? C.orangeInk : C.ink3,
                    }}
                  >
                    {bySteer(t.source) ? 'STEER' : 'Mine'}
                  </Text>
                </View>
              );
            })
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 48, paddingVertical: 5 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: 'rgba(255,255,255,0.84)',
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.12)',
                }}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>No steps yet</Text>
                <Text style={{ fontFamily: font.body, fontSize: 12.5, color: C.ink3 }}>
                  Add a step below or ask STEER to build a plan.
                </Text>
              </View>
            </View>
          )}
        </View>

        <Pressable
          onPress={addStep}
          accessibilityRole="button"
          accessibilityLabel="Add a step"
          style={{ minHeight: 48, justifyContent: 'center', marginTop: 6 }}
        >
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.orangeInk }}>+ Add a step</Text>
        </Pressable>

        <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)', marginTop: 6, paddingTop: 8, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>Hide finished steps</Text>
            <Switch value={hideDone} onValueChange={setHideDone} trackColor={{ true: C.orange, false: 'rgba(0,0,0,0.18)' }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>Let STEER finish the rest</Text>
            <Switch value={letSteerFinish} onValueChange={setLetSteerFinish} trackColor={{ true: C.orange, false: 'rgba(0,0,0,0.18)' }} />
          </View>
        </View>

        <View style={{ marginTop: 10 }}>
          <GoButton
            label="Update list"
            onPress={() => {
              o.toast('To-do list updated');
              router.navigate('/dayplan' as never);
            }}
          />
        </View>

        <Pressable
          onPress={() => router.navigate('/dayplan' as never)}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}
        >
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink3 }}>Cancel</Text>
        </Pressable>
        </AgCard>
      </View>
    </AgScreen>
  );
}
