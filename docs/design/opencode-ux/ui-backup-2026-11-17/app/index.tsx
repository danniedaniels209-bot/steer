import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  blockState,
  currentOrNextBlock,
  formatDateHeading,
  formatDuration,
  formatLeadTimes,
  formatMinute,
  minuteOfDay,
  todayKey,
  type DayBlock,
  type DayPlan,
} from '../dayplan/model';
import { buildReminderPlan, upcomingEntries, type TriggerEntry } from '../dayplan/schedule';
import { loadPlan } from '../dayplan/repository';
import {
  capabilityLine,
  getDeliveryCapability,
  openSystemSettings,
  type DeliveryCapability,
} from '../dayplan/notifications';
import { Card, GhostButton, Notice, Screen, SectionLabel, SilverButton, StatusWord, T } from '../ui/components';
import { palette, radius, space } from '../ui/theme';

function sourceLabel(block: DayBlock): string {
  switch (block.source) {
    case 'task':
      return 'Task';
    case 'event':
      return 'Calendar';
    case 'routine':
      return 'Routine';
    case 'habit':
      return 'Habit';
    case 'free':
      return 'From your plan';
  }
}

/**
 * A block keeps its alarm switch after the OS permission is revoked. The row
 * must say so instead of implying an alarm that will not ring (09 §6.4).
 */
function alarmNote(block: DayBlock, canAlarm: boolean | undefined): string {
  if (!block.alarm) return '';
  return canAlarm === false ? ' · Alarm unavailable' : ' · Alarm';
}

function TriggerRow({ entry }: { entry: TriggerEntry }) {
  const title = entry.titles[0] ?? 'Day plan';
  const many = entry.titles.length > 1;
  return (
    <View style={styles.triggerRow}>
      <T variant="mono" style={styles.triggerTime}>
        {formatMinute(entry.releaseMinute ?? entry.minute)}
      </T>
      <View style={styles.triggerBody}>
        <T variant="bodyS" style={styles.triggerTitle} numberOfLines={1}>
          {many ? `${entry.titles.length} things at ${formatMinute(entry.startMinute)}` : title}
        </T>
        <T variant="micro">
          {entry.kind === 'alarm' ? 'Alarm' : 'Reminder'}
          {entry.held ? ' · held from quiet hours' : ''}
        </T>
      </View>
    </View>
  );
}

function PlanRow({
  block,
  now,
  canAlarm,
}: {
  block: DayBlock;
  now: number;
  canAlarm: boolean | undefined;
}) {
  const state = blockState(block, now);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatMinute(block.startMinute)} ${block.title}. ${state}.`}
      accessibilityHint="Opens the day plan"
      onPress={() => router.push('/day-plan')}
      style={({ pressed }) => [styles.planRow, pressed ? styles.pressed : null]}
    >
      <View style={styles.planTime}>
        <T variant="mono">{formatMinute(block.startMinute)}</T>
        <T variant="micro">{formatDuration(block.durationMinutes)}</T>
      </View>
      <View style={styles.planBody}>
        <T variant="bodyS" style={styles.planTitle} numberOfLines={1}>
          {block.title}
        </T>
        <T variant="micro" numberOfLines={1}>
          {sourceLabel(block)} · {block.fixed ? 'Fixed' : 'Flexible'}
          {block.important ? ' · Important' : ''}
          {alarmNote(block, canAlarm)}
        </T>
      </View>
      <StatusWord state={state} />
    </Pressable>
  );
}

export default function TodayScreen() {
  const date = todayKey();
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [capability, setCapability] = useState<DeliveryCapability | null>(null);
  const [now, setNow] = useState(() => new Date());

  const refreshCapability = useCallback(async () => {
    const next = await getDeliveryCapability();
    setCapability(next);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadPlan(date)
        .then((stored) => {
          if (active) setPlan(stored);
        })
        .catch(() => {
          if (active) setPlan(null);
        })
        .finally(() => {
          if (active) setLoaded(true);
        });
      void refreshCapability().catch(() => undefined);
      return () => {
        active = false;
      };
    }, [date, refreshCapability]),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(new Date());
        void refreshCapability().catch(() => undefined);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refreshCapability]);

  const nowMinutes = minuteOfDay(now);
  const blocks = plan?.blocks ?? [];
  const goal = plan?.goal.trim() ?? '';
  const hasPlan = plan !== null;
  const reminderPlan = plan ? buildReminderPlan(plan) : null;
  const next = currentOrNextBlock(blocks, nowMinutes);
  const upcoming = reminderPlan ? upcomingEntries(reminderPlan.entries, nowMinutes, 3) : [];

  return (
    <Screen>
      <View style={styles.header}>
        <T variant="micro" style={styles.date}>
          {formatDateHeading(date).toUpperCase()}
        </T>
        <GhostButton
          label={hasPlan ? 'Edit plan' : 'Plan'}
          onPress={() => router.push('/day-plan')}
          accessibilityHint="Opens the day plan editor"
        />
      </View>

      <View style={styles.hero}>
        <T variant="displayL" numberOfLines={3}>
          {goal || 'What needs you today?'}
        </T>
        {!goal ? (
          <T variant="bodyS" style={styles.heroSub}>
            Set one sentence and a timetable. STEER reminds you when each block starts.
          </T>
        ) : null}
      </View>

      <View style={styles.actions}>
        <SilverButton
          label={hasPlan ? 'Open the day plan' : 'Plan the day'}
          onPress={() => router.push('/day-plan')}
          accessibilityHint="Opens the timetable editor for today"
        />
      </View>

      {capability ? (
        <T variant="micro" style={styles.capability}>
          {capabilityLine(capability)}
        </T>
      ) : null}

      <View style={styles.section}>
        <SectionLabel>Next</SectionLabel>
        {next ? (
          <Card>
            <View style={styles.nextRow}>
              <View style={styles.nextTime}>
                <T variant="mono">{formatMinute(next.startMinute)}</T>
                <T variant="micro">{formatDuration(next.durationMinutes)}</T>
              </View>
              <View style={styles.nextBody}>
                <T variant="subtitle" numberOfLines={2}>
                  {next.title}
                </T>
                <T variant="micro" numberOfLines={1}>
                  {sourceLabel(next)} · {next.fixed ? 'Fixed' : 'Flexible'}
                  {next.important ? ' · Important' : ''}
                  {alarmNote(next, capability?.canAlarm)}
                </T>
                <View style={styles.nextMeta}>
                  <T variant="micro">{formatLeadTimes(next.leadTimes)}</T>
                  <StatusWord state={blockState(next, nowMinutes)} />
                </View>
              </View>
            </View>
          </Card>
        ) : (
          <Card>
            <T variant="bodyS" style={styles.emptyText}>
              {hasPlan && blocks.length > 0
                ? 'Nothing left on the timetable today.'
                : 'No plan for today.'}
            </T>
            <T variant="micro">
              {hasPlan && blocks.length > 0
                ? 'Done and missed blocks are kept in the plan.'
                : 'Add the blocks you want, then set a reminder on each one.'}
            </T>
          </Card>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <SectionLabel>Reminders</SectionLabel>
          {reminderPlan && reminderPlan.entries.length > 0 ? (
            <T variant="micro">
              {reminderPlan.reminderCount} reminders
              {reminderPlan.alarmCount > 0 ? ` · ${reminderPlan.alarmCount} alarms` : ''}
            </T>
          ) : null}
        </View>
        {capability?.notifications === 'denied' ? (
          <Notice actionLabel="Open settings" onAction={openSystemSettings}>
            Reminders are off for STEER — they will not appear.
          </Notice>
        ) : upcoming.length > 0 ? (
          <Card style={styles.triggerCard}>
            {upcoming.map((entry, index) => (
              <View key={`${entry.kind}-${entry.minute}-${entry.blockIds.join('+')}`}>
                {index > 0 ? <View style={styles.rowDivider} /> : null}
                <TriggerRow entry={entry} />
              </View>
            ))}
          </Card>
        ) : (
          <Card>
            <T variant="bodyS" style={styles.emptyText}>
              {hasPlan ? 'No reminders left today.' : 'No reminders yet.'}
            </T>
            <T variant="micro">
              {hasPlan
                ? 'A reminder appears here as its time approaches.'
                : 'Set a reminder on a block and it appears here.'}
            </T>
          </Card>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <SectionLabel>Today&apos;s plan</SectionLabel>
          {blocks.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="See all blocks"
              onPress={() => router.push('/day-plan')}
              style={styles.seeAll}
            >
              <T variant="micro" style={styles.seeAllLabel}>
                See all {blocks.length}
              </T>
            </Pressable>
          ) : null}
        </View>
        {loaded && blocks.length === 0 ? (
          <Card>
            <T variant="bodyS" style={styles.emptyText}>
              The day is open.
            </T>
            <T variant="micro">A goal is enough to start. Blocks can come later.</T>
          </Card>
        ) : (
          <Card style={styles.planCard}>
            {[...blocks]
              .sort((a, b) => a.startMinute - b.startMinute)
              .slice(0, 4)
              .map((block, index) => (
                <View key={block.id}>
                  {index > 0 ? <View style={styles.rowDivider} /> : null}
                  <PlanRow block={block} now={nowMinutes} canAlarm={capability?.canAlarm} />
                </View>
              ))}
          </Card>
        )}
      </View>

      <T variant="micro" style={styles.footer}>
        {Platform.OS === 'android'
          ? 'Reminders live on this phone. Alarms pause if you force-close STEER and return when you reopen it.'
          : 'Reminders live on this phone. Alarms stay set while the phone is on.'}
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.base,
    marginTop: space.sm,
  },
  date: { flexShrink: 1 },
  hero: { gap: space.md, marginTop: space.sm },
  heroSub: { maxWidth: 340, color: palette.textMid },
  actions: { gap: space.md },
  capability: { color: palette.textLow },
  section: { gap: space.md },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.base,
  },
  nextRow: { flexDirection: 'row', gap: space.base },
  nextTime: { width: 64, gap: space.xs },
  nextBody: { flex: 1, gap: space.xs },
  nextMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginTop: space.xs,
  },
  emptyText: { color: palette.textHi },
  triggerCard: { paddingVertical: space.xs, gap: 0 },
  triggerRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
    paddingVertical: space.sm,
  },
  triggerTime: { width: 48 },
  triggerBody: { flex: 1, gap: 2 },
  triggerTitle: { color: palette.textHi },
  planCard: { paddingVertical: space.xs, gap: 0 },
  planRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  planTime: { width: 58, gap: 2 },
  planBody: { flex: 1, gap: 2 },
  planTitle: { color: palette.textHi },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.line1,
  },
  pressed: { opacity: 0.72 },
  seeAll: { minHeight: 44, justifyContent: 'center', paddingLeft: space.md },
  seeAllLabel: {
    color: palette.textHi,
    letterSpacing: 0.4,
    borderRadius: radius.pill,
  },
  footer: { color: palette.textLow, marginTop: space.sm },
});
