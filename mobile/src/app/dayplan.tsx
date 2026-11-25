// matches screens-final/N39-Day-plan.jpg
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { HubTiles } from '@/features/hubs/HubTiles';
import {
  AgCard,
  AgRow,
  AgScreen,
  DarkGradientBar,
  FormSheetBody,
  SearchPill,
  describeDataError,
  useGuide,
  useOverlay,
  useSteerApis,
  type AgIconName,
} from '@/lib/ag-ui';
import { Glass, Icon, TipTarget, color as C, font, knobGradient, radius } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';

interface PlanBlock {
  title: string;
  meta: string;
  kind: 'Fixed' | 'Task';
  href: string;
}

export default function DayPlanScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();
  const guide = useGuide();

  const [todayLabel] = useState(() =>
    new Date()
      .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      .replace(',', ''),
  );
  const [focus, setFocus] = useState('');
  const [dirty, setDirty] = useState(false);
  const [blocks, setBlocks] = useState<PlanBlock[]>([]);
  const [reminderCount, setReminderCount] = useState(0);
  const [planLoad, setPlanLoad] = useState<'loading' | 'ok' | 'error'>('loading');
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      plan.listTasks(),
      plan.listEvents(),
      plan.listSchedules(),
    ]).then(([tks, evs, scs]) => {
      if (cancelled) return;
      const openTasks = tks.filter((t) => t.status !== 'done');
      const merged: PlanBlock[] = [
        ...evs.map((e) => ({
          title: e.title,
          meta: e.starts_at || 'Calendar',
          kind: 'Fixed' as const,
          href: `/plan/event/${encodeURIComponent(e.id)}`,
        })),
        ...openTasks.slice(0, 4).map((t) => ({
          title: t.title,
          meta: t.due_at || 'Flexible',
          kind: 'Task' as const,
          href: `/plan/task/${encodeURIComponent(t.id)}`,
        })),
      ];
      setBlocks(merged);
      setReminderCount(scs.length);
      setPlanLoad('ok');
    }).catch(() => { if (!cancelled) setPlanLoad('error'); });
    return () => {
      cancelled = true;
    };
  }, [plan, reloadKey]);

  const handleSuggest = async () => {
    try {
      await plan.generatePlanBriefing();
      o.toast('Plan briefing generated');
      setDirty(true);
      setReloadKey((k) => k + 1);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const openFreeBlock = () => {
    o.sheet('Add focus block', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Add block"
        fields={[
          { name: 'title', label: 'Block title', required: true, placeholder: 'Focus session or break' },
          { name: 'due_at', label: 'Time', placeholder: 'YYYY-MM-DD HH:MM' },
        ]}
        onSubmit={async (vals) => {
          await plan.createTask({
            title: (vals.title ?? '').trim(),
            due_at: vals.due_at?.trim() || undefined,
          });
          o.toast('Block added');
          setDirty(true);
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  const finishPlan = async (goToday: boolean) => {
    const f = focus.trim();
    if (f) {
      try {
        await plan.createTask({ title: f, priority: 'high' });
        setFocus('');
      } catch (e) {
        o.toast(describeDataError(e).message);
        return;
      }
    }
    setDirty(false);
    o.toast(goToday ? 'Day plan finished' : 'Day plan saved');
    if (goToday) router.navigate('/' as never);
    else setReloadKey((k) => k + 1);
  };

  const addGrid: { icon: AgIconName; label: string; onPress: () => void }[] = [
    { icon: 'tasks', label: 'From task', onPress: () => router.navigate('/tasks' as never) },
    { icon: 'cal', label: 'From calendar', onPress: () => router.navigate('/plan/calendar' as never) },
    { icon: 'plus', label: 'Free block', onPress: openFreeBlock },
    { icon: 'layers', label: 'From routine', onPress: () => router.navigate('/me/routines' as never) },
  ];

  const openTodayPlan = () => o.sheet("Today's plan", (close) => <AgCard>
    {blocks.length ? blocks.slice(0, 6).map((block, index) => <AgRow key={`${block.href}-${index}`}
      first={index === 0} icon={block.kind === 'Fixed' ? 'cal' : 'tasks'}
      title={block.title} sub={block.meta} onPress={() => { close(); router.navigate(block.href as never); }} />)
      : <AgRow first icon="cal" title={planLoad === 'loading' ? 'Checking your plan…' : planLoad === 'error' ? 'Plan unavailable right now' : 'Nothing planned yet'}
        sub={planLoad === 'error' ? 'Tap to try again' : planLoad === 'ok' ? 'Add a focus block or choose a task below.' : 'Loading your tasks and events.'}
        onPress={planLoad === 'error' ? () => setReloadKey((key) => key + 1) : undefined} />}
  </AgCard>);

  const topBar = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 6,
      }}
    >
      <Pressable
        onPress={() => router.navigate('/' as never)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <Glass
          strong
          radius={radius.pill}
          style={{
            minHeight: 48,
            minWidth: 48,
            paddingHorizontal: 14,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Icon name="back" size={16} color={C.ink} />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: C.ink }}>Back</Text>
        </Glass>
      </Pressable>

      <Text
        style={{
          flex: 1,
          textAlign: 'center',
          fontFamily: font.headBold,
          fontSize: 15,
          color: C.ink,
        }}
        numberOfLines={1}
      >
        {todayLabel}
      </Text>

      <Pressable
        onPress={guide.openWhereTo}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Menu"
      >
        <Glass
          strong
          radius={24}
          style={{ minWidth: 48, minHeight: 48, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="dots" size={16} color={C.ink} />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: C.ink3 }}>Menu</Text>
        </Glass>
      </Pressable>

      <Pressable
        onPress={() => void finishPlan(true)}
        disabled={!dirty}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityState={{ disabled: !dirty }}
        accessibilityLabel="Done"
        style={{ opacity: dirty ? 1 : 0.45 }}
      >
        <LinearGradient
          colors={knobGradient}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            minHeight: 48,
            minWidth: 48,
            paddingHorizontal: 14,
            borderRadius: radius.pill,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Icon name="check" size={15} color="#fff" />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: '#fff' }}>Done</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );

  return (
    <AgScreen
      bg="plan-skylight-horizon"
      topSlot={topBar}
      headline={['Day', 'plan.']}
      sub="Plan, focus and make steady progress."
      ctaLabel="Save plan"
      onCtaPress={() => void finishPlan(false)}
    >
      <HubTiles items={[
        { icon: 'today', label: "Today's plan", onPress: openTodayPlan },
        { icon: 'tasks', label: 'Tasks', onPress: () => router.navigate('/tasks' as never) },
        { icon: 'cal', label: 'Calendar', onPress: () => router.navigate('/plan/calendar' as never) },
        { icon: 'listcheck', label: 'Habits', onPress: () => router.navigate('/plan/habits' as never) },
      ]} />

      <TipTarget
        tip={{
          key: 'n39-focus',
          title: "Set today's focus",
          text: 'Name the main thing today is for before adding blocks.',
        }}
      >
        <SearchPill
          icon="target"
          value={focus}
          onChangeText={(t) => {
            setFocus(t);
            if (t.trim().length > 0) setDirty(true);
          }}
          placeholder="What is today for?"
        />
      </TipTarget>

      <DarkGradientBar
        icon="cal"
        text={planLoad === 'ok' ? `${blocks.length} blocks · ${reminderCount} reminders` : planLoad === 'loading' ? 'Checking your plan…' : 'Plan unavailable right now'}
        rightPill="To-do"
        onRightPress={() => router.navigate('/plan/todo' as never)}
      />

      {blocks.length > 0 ? (
        blocks.slice(0, 4).map((b, idx) => (
          <AgCard key={`${b.href}-${idx}`}>
            <AgRow
              first
              icon={b.kind === 'Fixed' ? 'cal' : 'tasks'}
              title={b.title}
              sub={`${b.kind} · ${b.meta}`}
              chev
              onPress={() => router.navigate(b.href as never)}
            />
          </AgCard>
        ))
      ) : (
        <AgCard>
          <AgRow
            first
            icon="cal"
            title={planLoad === 'loading' ? 'Checking your plan…' : planLoad === 'error' ? 'Plan unavailable right now' : 'No blocks scheduled yet'}
            sub={planLoad === 'error' ? 'Tap to try again' : planLoad === 'ok' ? "Add a focus block, like 'Morning stock check - 8:00 AM', or ask STEER to suggest a plan." : 'Loading your tasks and events.'}
            onPress={planLoad === 'error' ? () => setReloadKey((key) => key + 1) : openFreeBlock}
          />
        </AgCard>
      )}

      <TipTarget
        tip={{
          key: 'n39-suggest',
          title: 'Let STEER draft',
          text: 'Generates a plan from your real tasks and calendar.',
        }}
      >
        <DarkGradientBar
          icon="spark"
          text="Ask STEER to suggest a plan"
          onPress={() => void handleSuggest()}
        />
      </TipTarget>

      <AgCard title="More" tight>
        {addGrid.map((item, index) => <AgRow key={item.label} first={index === 0}
          icon={item.icon} title={item.label} onPress={item.onPress} />)}
        <AgRow icon="bell" title="Reminders" onPress={() => router.navigate('/plan/reminders' as never)} />
      </AgCard>
    </AgScreen>
  );
}
