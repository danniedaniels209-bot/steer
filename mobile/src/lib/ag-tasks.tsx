import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Task } from '@/api/types';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  SearchPill,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { RowIn, SmallButton, StrikeText, SwipeRow, TaskCheck, TipTarget, ago, haptic } from '@/ui';
import { color as C, font } from '@/ui/tokens';
import { friendlyValue } from '@/ui/DatePick';
import { useReloadKey } from '@/ui/dataSignal';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

const FILTERS = ['Today', 'Upcoming', 'No date', 'Completed'] as const;

export function TasksView() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Today');
  const [quickTitle, setQuickTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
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

  // ticked rows animate at once; the real completion is sent after the Undo window closes
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => () => { for (const [id, t] of Object.entries(timers.current)) { clearTimeout(t); void plan.completeTask(id).catch(() => {}); } }, [plan]);
  const complete = (t: Task) => {
    if (t.status === 'done' || timers.current[t.id]) return;
    setTicked((m) => ({ ...m, [t.id]: true }));
    haptic.success();
    timers.current[t.id] = setTimeout(() => {
      delete timers.current[t.id];
      void plan.completeTask(t.id).then(() => setReloadKey((k) => k + 1)).catch((e) => { setTicked((m) => ({ ...m, [t.id]: false })); o.toast(describeDataError(e).message); });
    }, 3500);
    o.toast(`Done: ${t.title}`, () => { clearTimeout(timers.current[t.id]); delete timers.current[t.id]; setTicked((m) => ({ ...m, [t.id]: false })); });
  };

  const rows = tasks.filter((t) => {
    const done = t.status === 'done';
    if (filter === 'Completed') return done;
    if (done) return false;
    if (filter === 'No date') return !t.due_at;
    return true;
  });

  const openDueSheet = () => {
    o.sheet('Set due time', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Set due time"
        fields={[{ name: 'due_at', label: 'Due date and time', required: true, kind: 'datetime', defaultValue: dueAt }]}
        onSubmit={(vals) => {
          setDueAt((vals.due_at ?? '').trim());
          o.toast('Due time set for next task');
        }}
      />
    ));
  };

  const submitTask = async () => {
    const title = quickTitle.trim();
    if (!title) {
      router.navigate('/plan/task/new' as never);
      return;
    }
    try {
      // a client ID lets the task be kept on the phone and synced later when STEER can't be reached
      await plan.createTask({ id: Crypto.randomUUID().replace(/-/g, ''), title, due_at: dueAt || undefined });
      setQuickTitle('');
      setDueAt('');
      o.toast('Task added');
      setReloadKey((k) => k + 1);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="plan-tasks-desk-edge"
      backTo="/dayplan"
      headline={['Tasks', 'and lists.']}
      ctaLabel="Add task"
      onCtaPress={() => void submitTask()}
      onRefresh={() => setReloadKey((k) => k + 1)}
    >
      <PillTray
        items={FILTERS.map((f) => ({
          label: f,
          selected: filter === f,
          onPress: () => setFilter(f),
        }))}
      />

      <TipTarget
        tip={{
          key: 'n04-quick',
          title: 'Capture fast',
          text: 'Type a task title and tap Add task.',
        }}
      >
        <SearchPill
          icon="plus"
          value={quickTitle}
          onChangeText={setQuickTitle}
          placeholder="Quick task title"
          onSubmitEditing={() => void submitTask()}
        />
      </TipTarget>

      <TipTarget
        tip={{
          key: 'n04-due',
          title: 'Add a due time',
          text: 'Attach a deadline before saving your task.',
        }}
      >
        <PillTray
          items={[
            { label: dueAt ? `Due: ${friendlyValue(dueAt, true)}` : 'Set due time', onPress: openDueSheet },
            { label: "STEER's to-do list", onPress: () => router.navigate('/plan/todo' as never) },
          ]}
        />
      </TipTarget>

      <AgCard title="Tasks">
        {rows.length > 0 ? (
          rows.map((t, idx) => {
            const done = t.status === 'done' || !!ticked[t.id];
            return (
              <RowIn key={t.id} index={idx}>
                <SwipeRow onComplete={done ? undefined : () => complete(t)} completeLabel="Mark done">
                  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: 'rgba(0,0,0,0.06)', backgroundColor: 'transparent' }}>
                    <TaskCheck done={done} onToggle={() => complete(t)} label={done ? `${t.title}, done` : `Mark ${t.title} done`} />
                    <Pressable style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingRight: 6 }} accessibilityRole="button" accessibilityLabel={`Open ${t.title}`}
                      onPress={() => { haptic.tap(); router.navigate(`/plan/task/${encodeURIComponent(t.id)}` as never); }}>
                      <StrikeText done={done} numberOfLines={2} style={{ fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18, color: C.ink }}>{t.title}</StrikeText>
                      <StrikeText done={false} numberOfLines={1} style={{ fontFamily: font.body, fontSize: 12.5, lineHeight: 17, color: C.ink3, marginTop: 1 }}>{`${t.due_at ? `Due ${ago(t.due_at)}` : 'No due time'}${t.priority ? ` · Priority ${t.priority}` : ''}`}</StrikeText>
                    </Pressable>
                  </View>
                </SwipeRow>
              </RowIn>
            );
          })
        ) : (
          <AgRow
            first
            icon="checkbox"
            title="No tasks yet"
            sub="Add your first task, like 'Call supplier before 3pm'."
            right={<SmallButton label="Add task" tone="dark" onPress={() => void submitTask()} />}
            onPress={() => void submitTask()}
          />
        )}
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="cloud"
          title="Sync status"
          sub="Sync details"
          chev
          onPress={() => router.navigate('/me/sync' as never)}
        />
      </AgCard>
    </AgScreen>
  );
}
