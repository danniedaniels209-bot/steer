// matches screens-final/S44-Habits.jpg
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Habit, HabitStats } from '@/api/plan';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { DrawTick, RowIn, SmallButton, color as C, font, haptic } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function HabitsScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [habits, setHabits] = useState<Habit[]>([]);
  const [stats, setStats] = useState<HabitStats | null>(null);
  const [month, setMonth] = useState<'this' | 'prev'>('this');
  const [reloadKey, setReloadKey] = useReloadKey();
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const loadData = useCallback(() => {
    let cancelled = false;
    setLoadState('loading');
    void Promise.all([plan.listHabits(), plan.habitStats()]).then(([hList, st]) => {
      if (cancelled) return;
      setHabits(hList);
      setStats(st);
      setLoadedAt(new Date());
      setLoadState('ready');
    }).catch(() => { if (!cancelled) setLoadState('error'); });
    return () => {
      cancelled = true;
    };
  }, [plan]);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void Promise.resolve().then(() => { if (!cancelled) cleanup = loadData(); });
    return () => { cancelled = true; cleanup?.(); };
  }, [loadData, reloadKey]);

  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const checkIn = async (habitId: string) => {
    if (checked[habitId]) return;
    try {
      await plan.logHabit(habitId);
      setChecked((m) => ({ ...m, [habitId]: true }));
      haptic.success();
      const next = (habits.find((x) => x.id === habitId)?.current_streak ?? 0) + 1;
      o.toast([7, 30, 100, 365].includes(next) ? `${next}-day streak. Well done` : 'Checked in');
      setReloadKey((k) => k + 1);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const openCreate = () => {
    o.sheet('Create habit', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Create habit"
        fields={[
          { name: 'title', label: 'Habit name', required: true, placeholder: 'Routine to track' },
          { name: 'cadence', label: 'Cadence', placeholder: 'daily or weekly' },
        ]}
        onSubmit={async (vals) => {
          const cad = vals.cadence?.trim().toLowerCase() === 'weekly' ? 'weekly' : 'daily';
          await plan.createHabit({ title: (vals.title ?? '').trim(), cadence: cad });
          o.toast('Habit created');
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  const completed = stats?.completed_this_period ?? 0;

  return (
    <AgScreen
      bg="plan-habits-water"
      backTo="/dayplan"
      headline={['Habits', 'and streaks.']}
      ctaLabel="Create habit"
      onCtaPress={openCreate}
      onRefresh={() => setReloadKey((k) => k + 1)}
    >
      {loadState === 'error' && habits.length > 0 ? <AgCard><AgRow first icon="alert" title="Could not refresh" sub={`Showing what was loaded${loadedAt ? ` at ${loadedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}.`} right={<SmallButton label="Retry" tone="dark" onPress={() => setReloadKey((k) => k + 1)} />} /></AgCard> : null}
      {loadState === 'error' && habits.length === 0 ? <AgCard><AgRow first icon="alert" title="Could not load habits" sub="Check your connection and try again." right={<SmallButton label="Retry" tone="dark" onPress={() => setReloadKey((k) => k + 1)} />} onPress={() => setReloadKey((k) => k + 1)} /></AgCard> : null}
      <AgCard title="Habits">
        {loadState === 'loading' && habits.length === 0 ? <AgRow first icon="checkc" title="Loading habits" sub="Getting your routines…" /> : loadState === 'error' && habits.length === 0 ? null : habits.length > 0 ? (
          habits.map((h, idx) => (
            <RowIn key={h.id} index={idx}><AgRow
              key={h.id}
              first={idx === 0}
              icon="checkc"
              title={h.title}
              sub={`${h.cadence || 'Daily'} · ${h.current_streak ?? 0}-day streak`}
              right={
                <Pressable
                  onPress={() => void checkIn(h.id)}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityState={{ checked: !!checked[h.id] }}
                  accessibilityLabel={checked[h.id] ? `${h.title}, checked in today` : `Check in ${h.title}`}
                  style={{
                    minHeight: 48,
                    minWidth: 48,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                    flexDirection: 'row',
                    gap: 4,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: checked[h.id] ? C.orange : 'rgba(255,255,255,0.78)',
                    borderWidth: 1,
                    borderColor: checked[h.id] ? C.orange : 'rgba(0,0,0,0.1)',
                  }}
                >
                  {checked[h.id] ? <DrawTick size={16} color="#fff" /> : null}
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: checked[h.id] ? '#fff' : C.ink }}>{checked[h.id] ? 'Done today' : 'Check in today'}</Text>
                </Pressable>
              }
            /></RowIn>
          ))
        ) : (
          <AgRow
            first
            icon="checkc"
            title="No habits yet"
            sub="Add a daily habit, like 'Check cash drawer at 6pm' or 'Study 30 minutes'."
            right={<SmallButton label="Create habit" tone="dark" onPress={openCreate} />}
            onPress={openCreate}
          />
        )}
      </AgCard>

      <AgCard title="Streak calendar">
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {DAYS.map((d) => (
            <View
              key={d}
              style={{
                flex: 1,
                borderRadius: 10,
                paddingVertical: 8,
                alignItems: 'center',
                backgroundColor: 'rgba(255,255,255,0.68)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.9)',
              }}
            >
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 11, color: C.ink3 }}>{d}</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink, marginTop: 4 }}>—</Text>
            </View>
          ))}
        </View>
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="cal"
          title={loadState === 'error' && stats == null ? 'Stats unavailable' : completed > 0 ? `${completed} check-in(s) this period` : 'No check-ins yet'}
          sub={loadState === 'error' && stats == null ? 'Could not refresh habit stats. Retry to try again.' : completed > 0 ? `Best streak: ${stats?.best_current_streak ?? 0} days` : 'No check-ins recorded yet.'}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'This month', selected: month === 'this', onPress: () => setMonth('this') },
          { label: 'Previous month', selected: month === 'prev', onPress: () => setMonth('prev') },
        ]}
      />
    </AgScreen>
  );
}
