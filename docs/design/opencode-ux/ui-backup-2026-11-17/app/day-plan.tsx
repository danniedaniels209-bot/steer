import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  DAY_MINUTES,
  DEFAULT_LEAD_MINUTES,
  GOAL_MAX_LENGTH,
  LEAD_TIME_OPTIONS,
  MAX_BLOCKS_HARD,
  MAX_REMINDERS_PER_BLOCK,
  blockEndMinute,
  blockState,
  copyPlanToDate,
  createBlock,
  emptyPlan,
  errorsIn,
  formatDateShort,
  formatDuration,
  formatLeadTimes,
  formatMinute,
  minuteOfDay,
  setImportant,
  todayKey,
  validateBlock,
  validatePlan,
  type DayBlock,
  type DayPlan,
} from '../dayplan/model';
import { buildReminderPlan } from '../dayplan/schedule';
import {
  cancelPlanNotifications,
  capabilityLine,
  getDeliveryCapability,
  openSystemSettings,
  receiptLine,
  requestExactAlarmPermission,
  requestNotificationPermission,
  schedulePlan,
  type DeliveryCapability,
} from '../dayplan/notifications';
import {
  clearPlan,
  loadPlan,
  loadPreviousPlan,
  newBlockId,
  savePlan,
} from '../dayplan/repository';
import {
  Card,
  Chip,
  GhostButton,
  IconButton,
  Notice,
  Screen,
  SectionLabel,
  SilverButton,
  StatusWord,
  T,
} from '../ui/components';
import { palette, radius, space, touch, type } from '../ui/theme';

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

function nextStart(blocks: DayBlock[]): number {
  const rounded = Math.ceil((minuteOfDay() + 10) / 15) * 15;
  const lastEnd = blocks.reduce((max, block) => Math.max(max, blockEndMinute(block)), 0);
  return Math.max(0, Math.min(DAY_MINUTES - 30, Math.max(rounded, lastEnd)));
}

function ToggleRow({
  label,
  helper,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  helper: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <T variant="bodyS" style={styles.toggleLabel}>
          {label}
        </T>
        <T variant="micro">{helper}</T>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={helper}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: palette.surface3, true: palette.silverMid }}
        thumbColor={value ? palette.ink : palette.textLow}
        ios_backgroundColor={palette.surface3}
      />
    </View>
  );
}

function BlockEditor({
  initial,
  siblings,
  isNew,
  capability,
  onCancel,
  onSave,
  onDelete,
  onRequestAlarmPermission,
}: {
  initial: DayBlock;
  siblings: DayBlock[];
  isNew: boolean;
  capability: DeliveryCapability | null;
  onCancel: () => void;
  onSave: (block: DayBlock) => void;
  onDelete: (block: DayBlock) => void;
  onRequestAlarmPermission: () => void;
}) {
  const [value, setValue] = useState<DayBlock>(() => ({
    ...initial,
    alarm: capability && !capability.canAlarm ? false : initial.alarm,
  }));

  const issues = validateBlock(value, siblings);
  const errors = errorsIn(issues);
  const firstError = errors[0] ?? null;

  const reminderSelected = (lead: number) => value.leadTimes.includes(lead);
  const atLimit = value.leadTimes.length >= MAX_REMINDERS_PER_BLOCK;

  const toggleLead = (lead: number) => {
    setValue((current) => {
      if (current.leadTimes.includes(lead)) {
        return { ...current, leadTimes: current.leadTimes.filter((item) => item !== lead) };
      }
      if (current.leadTimes.length >= MAX_REMINDERS_PER_BLOCK) return current;
      return { ...current, leadTimes: [...current.leadTimes, lead].sort((a, b) => b - a) };
    });
  };

  const adjustStart = (delta: number) => {
    setValue((current) => {
      const maxStart = DAY_MINUTES - current.durationMinutes;
      return { ...current, startMinute: Math.min(maxStart, Math.max(0, current.startMinute + delta)) };
    });
  };

  const askWakeMe = (next: boolean) => {
    if (!next) {
      setValue((current) => ({ ...current, wakeMe: false }));
      return;
    }
    Alert.alert(
      'This block can wake you',
      'It will not be held by quiet hours (22:00–07:00). Use it only when the block must wake you.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Allow', onPress: () => setValue((current) => ({ ...current, wakeMe: true })) },
      ],
    );
  };

  const durationChoices = Array.from(
    new Set([15, 30, 45, 60, 90, value.durationMinutes]),
  ).sort((a, b) => a - b);

  return (
    <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.modalHeader}>
        <GhostButton label="Cancel" onPress={onCancel} />
        <T variant="subtitle">{isNew ? 'Add block' : 'Edit block'}</T>
        <GhostButton label="Save" onPress={() => onSave(value)} disabled={errors.length > 0} />
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={8}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.modalBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.field}>
            <SectionLabel>Title</SectionLabel>
            <TextInput
              accessibilityLabel="Block title"
              value={value.title}
              onChangeText={(text) => setValue((current) => ({ ...current, title: text }))}
              placeholder="What is this block?"
              placeholderTextColor={palette.textLow}
              maxLength={80}
              returnKeyType="done"
              selectionColor={palette.silver}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <SectionLabel>Starts</SectionLabel>
            <View style={styles.stepperRow}>
              <GhostButton label="− 15" onPress={() => adjustStart(-15)} />
              <T variant="displayM" style={styles.stepTime}>
                {formatMinute(value.startMinute)}
              </T>
              <GhostButton label="+ 15" onPress={() => adjustStart(15)} />
            </View>
            <T variant="micro">
              Ends {formatMinute(value.startMinute + value.durationMinutes)} · 15 minute steps
            </T>
          </View>

          <View style={styles.field}>
            <SectionLabel>Duration</SectionLabel>
            <View style={styles.chipWrap}>
              {durationChoices.map((minutes) => (
                <Chip
                  key={minutes}
                  label={formatDuration(minutes)}
                  selected={value.durationMinutes === minutes}
                  onPress={() => setValue((current) => ({ ...current, durationMinutes: minutes }))}
                />
              ))}
            </View>
          </View>

          <View style={styles.field}>
            <SectionLabel>If the day moves</SectionLabel>
            <View style={styles.chipWrap}>
              <Chip
                label="Fixed"
                selected={value.fixed}
                onPress={() => setValue((current) => ({ ...current, fixed: true }))}
                accessibilityHint="The agent may not move this block without asking"
              />
              <Chip
                label="Flexible"
                selected={!value.fixed}
                onPress={() => setValue((current) => ({ ...current, fixed: false }))}
                accessibilityHint="The agent may propose a move with a stated reason and undo"
              />
            </View>
          </View>

          <View style={styles.field}>
            <SectionLabel>Reminders</SectionLabel>
            <View style={styles.chipWrap}>
              <Chip
                label="Off"
                selected={value.leadTimes.length === 0}
                onPress={() => setValue((current) => ({ ...current, leadTimes: [] }))}
              />
              {LEAD_TIME_OPTIONS.filter((lead) => lead > 0).map((lead) => (
                <Chip
                  key={lead}
                  label={`${lead} min`}
                  selected={reminderSelected(lead)}
                  onPress={() => toggleLead(lead)}
                  disabled={!reminderSelected(lead) && atLimit}
                />
              ))}
              <Chip
                label="At time"
                selected={reminderSelected(0)}
                onPress={() => toggleLead(0)}
                disabled={!reminderSelected(0) && atLimit}
              />
            </View>
            <T variant="micro">
              {value.leadTimes.length === 0
                ? 'No reminder for this block.'
                : `${formatLeadTimes(value.leadTimes)} · at most ${MAX_REMINDERS_PER_BLOCK} reminders`}
            </T>
          </View>

          <Card style={styles.consentCard}>
            <ToggleRow
              label="This block matters"
              helper="Only an important block can carry an alarm."
              value={value.important}
              onValueChange={(next) => setValue((current) => setImportant(current, next))}
            />
            {value.important && capability?.canAlarm ? (
              <ToggleRow
                label="Alarm"
                helper="Rings at the block start, even with the phone locked."
                value={value.alarm}
                onValueChange={(next) => setValue((current) => ({ ...current, alarm: next }))}
              />
            ) : null}
            {value.important && capability?.alarmSupported && !capability.canAlarm ? (
              <Notice actionLabel="Open settings" onAction={onRequestAlarmPermission}>
                Alarms are off for STEER. This block will remind you instead.
              </Notice>
            ) : null}
            {value.important ? (
              <ToggleRow
                label="Can wake me"
                helper="Breaks quiet hours 22:00–07:00 for this block."
                value={value.wakeMe}
                onValueChange={askWakeMe}
              />
            ) : null}
          </Card>

          <View style={styles.field}>
            <SectionLabel>Notes</SectionLabel>
            <TextInput
              accessibilityLabel="Block notes"
              value={value.notes}
              onChangeText={(text) => setValue((current) => ({ ...current, notes: text }))}
              placeholder="Optional"
              placeholderTextColor={palette.textLow}
              maxLength={400}
              multiline
              selectionColor={palette.silver}
              style={[styles.input, styles.notesInput]}
            />
          </View>

          {firstError ? <Notice>{firstError.message}</Notice> : null}
          <T variant="micro">{sourceLabel(value)}</T>

          {!isNew ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete block"
              onPress={() => onDelete(value)}
              style={({ pressed }) => [styles.deleteRow, pressed ? styles.pressed : null]}
            >
              <T variant="bodyS" style={styles.deleteLabel}>
                Delete block
              </T>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function DayPlanScreen() {
  const date = todayKey();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<DayPlan>(() => emptyPlan(date, new Date().toISOString()));
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [capability, setCapability] = useState<DeliveryCapability | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ draft: DayBlock; index: number | null } | null>(null);

  const refreshCapability = useCallback(async () => {
    const next = await getDeliveryCapability();
    setCapability(next);
  }, []);

  const requestAlarm = useCallback(async () => {
    const granted = await requestExactAlarmPermission();
    const next = await getDeliveryCapability();
    setCapability(next);
    if (!granted) {
      Alert.alert(
        'Alarms are still off',
        'Allow "Alarms and reminders" for STEER in system settings, then come back to this block.',
      );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadPlan(date)
        .then((stored) => {
          if (!active) return;
          setPlan(stored ?? emptyPlan(date, new Date().toISOString()));
          setDirty(false);
          setReceipt(null);
        })
        .catch(() => undefined)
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
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshCapability().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [refreshCapability]);

  const editPlan = useCallback((updater: (current: DayPlan) => DayPlan) => {
    setPlan((current) => updater(current));
    setDirty(true);
    setReceipt(null);
  }, []);

  const leave = useCallback(() => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert('Discard changes?', 'Your edits to this plan will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [dirty]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => subscription.remove();
  }, [leave]);

  const issues = useMemo(() => validatePlan(plan), [plan]);
  const planErrors = errorsIn(issues);
  const firstPlanError = planErrors[0] ?? null;
  const overlapBlocks = new Set(issues.filter((issue) => issue.code === 'overlap').map((issue) => issue.blockId));
  const conflictCount = Math.ceil(overlapBlocks.size / 2);
  const reminderPlan = useMemo(() => buildReminderPlan(plan), [plan]);
  const ordered = useMemo(
    () => [...plan.blocks].sort((a, b) => a.startMinute - b.startMinute),
    [plan.blocks],
  );
  const nowMinutes = minuteOfDay();

  const onSave = async () => {
    const firstError = errorsIn(validatePlan(plan))[0];
    if (firstError) {
      Alert.alert('Not saved', firstError.message);
      return;
    }
    setSaving(true);
    try {
      const stamped: DayPlan = { ...plan, updatedAt: new Date().toISOString() };
      await savePlan(stamped);
      setPlan(stamped);
      setDirty(false);

      let current = await getDeliveryCapability();
      if (current.notifications === 'undetermined') {
        await requestNotificationPermission();
        current = await getDeliveryCapability();
      }
      setCapability(current);

      const result = await schedulePlan(stamped, buildReminderPlan(stamped), current);
      const line = receiptLine(result);
      setReceipt(line);

      if (result.permissionDenied) {
        Alert.alert('Plan saved', 'Reminders are off for STEER — they will not appear.', [
          { text: 'Open settings', onPress: openSystemSettings },
          { text: 'OK', style: 'cancel' },
        ]);
      } else {
        Alert.alert('Plan saved', line);
      }
    } catch {
      Alert.alert('Not saved', 'The plan could not be written to this phone.');
    } finally {
      setSaving(false);
    }
  };

  const openNew = () => {
    if (plan.blocks.length >= MAX_BLOCKS_HARD) {
      Alert.alert('Plan is full', `A day holds at most ${MAX_BLOCKS_HARD} blocks.`);
      return;
    }
    setEditor({
      draft: createBlock(
        {
          title: '',
          startMinute: nextStart(plan.blocks),
          durationMinutes: 30,
          fixed: true,
          leadTimes: [DEFAULT_LEAD_MINUTES],
        },
        newBlockId(),
      ),
      index: null,
    });
  };

  const openEdit = (block: DayBlock) => {
    const index = plan.blocks.findIndex((candidate) => candidate.id === block.id);
    setEditor({ draft: block, index: index >= 0 ? index : null });
  };

  const saveBlock = (block: DayBlock) => {
    const error = errorsIn(validateBlock(block, plan.blocks.filter((item) => item.id !== block.id)))[0];
    if (error) {
      Alert.alert('Check this block', error.message);
      return;
    }
    const index = editor?.index ?? null;
    editPlan((current) => {
      const blocks = [...current.blocks];
      if (index === null) blocks.push(block);
      else blocks[index] = block;
      return { ...current, blocks };
    });
    setEditor(null);
  };

  const deleteBlock = (block: DayBlock) => {
    Alert.alert('Delete block?', 'The task or event behind it stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          editPlan((current) => ({
            ...current,
            blocks: current.blocks.filter((item) => item.id !== block.id),
          }));
          setEditor(null);
        },
      },
    ]);
  };

  const copyYesterday = async () => {
    try {
      const previous = await loadPreviousPlan(date);
      if (!previous) {
        Alert.alert('Nothing to copy', 'No earlier day plan was found on this phone.');
        return;
      }
      Alert.alert(
        'Copy this plan?',
        `Copy ${formatDateShort(previous.date)} to ${formatDateShort(date)}? Blocks and reminders are copied; completion is not.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Copy',
            onPress: () =>
              editPlan(() => copyPlanToDate(previous, date, newBlockId, new Date().toISOString())),
          },
        ],
      );
    } catch {
      Alert.alert('Nothing to copy', 'The earlier plan could not be read.');
    }
  };

  const clearDay = () => {
    Alert.alert("Delete today's plan?", 'Reminders are removed. Tasks and events stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await clearPlan(date);
              await cancelPlanNotifications(date);
              setPlan(emptyPlan(date, new Date().toISOString()));
              setDirty(false);
              setReceipt(null);
            } catch {
              Alert.alert('Not deleted', 'Today\'s plan could not be removed.');
            }
          })();
        },
      },
    ]);
  };

  const summary = [
    `${plan.blocks.length} ${plan.blocks.length === 1 ? 'block' : 'blocks'}`,
    `${reminderPlan.reminderCount} ${reminderPlan.reminderCount === 1 ? 'reminder' : 'reminders'}`,
    reminderPlan.alarmCount > 0
      ? `${reminderPlan.alarmCount} ${reminderPlan.alarmCount === 1 ? 'alarm' : 'alarms'}`
      : null,
    conflictCount > 0 ? `${conflictCount} ${conflictCount === 1 ? 'conflict' : 'conflicts'}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  return (
    <Screen scroll={false}>
      <View style={styles.header}>
        <IconButton label="Back" glyph="‹" onPress={leave} />
        <View style={styles.headerCenter}>
          <T variant="micro">DAY PLAN</T>
          <T variant="subtitle">{formatDateShort(date)}</T>
        </View>
        <GhostButton label="Save" onPress={() => void onSave()} disabled={!dirty || saving} />
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.goalBlock}>
          <SectionLabel>Today&apos;s goal</SectionLabel>
          <TextInput
            accessibilityLabel="Day goal"
            value={plan.goal}
            onChangeText={(text) =>
              editPlan((current) => ({
                ...current,
                goal: text.replace(/[\r\n]+/g, ' ').slice(0, GOAL_MAX_LENGTH),
              }))
            }
            placeholder="What is today for?"
            placeholderTextColor={palette.textLow}
            maxLength={GOAL_MAX_LENGTH}
            returnKeyType="done"
            selectionColor={palette.silver}
            style={styles.goalInput}
          />
          <T variant="micro">{plan.goal.length}/{GOAL_MAX_LENGTH}</T>
        </View>

        <T variant="micro">{summary}</T>

        {firstPlanError ? <Notice>{firstPlanError.message}</Notice> : null}
        {receipt ? (
          <Card>
            <T variant="bodyS" style={styles.receiptText}>
              {receipt}
            </T>
          </Card>
        ) : null}
        {capability ? <T variant="micro">{capabilityLine(capability)}</T> : null}

        <View style={styles.section}>
          <SectionLabel>Timeline</SectionLabel>
          {loaded && ordered.length === 0 ? (
            <Card>
              <T variant="bodyS" style={styles.emptyText}>
                No plan for today.
              </T>
              <T variant="micro">Add the blocks you want. Each one can carry its own reminder.</T>
              <View style={styles.emptyActions}>
                <SilverButton label="Add a block" onPress={openNew} />
                <GhostButton label="Copy yesterday" onPress={() => void copyYesterday()} />
              </View>
            </Card>
          ) : (
            <Card style={styles.timelineCard}>
              {ordered.map((block, index) => (
                <View key={block.id}>
                  {index > 0 ? <View style={styles.rowDivider} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${block.title}, ${formatMinute(block.startMinute)}`}
                    onPress={() => openEdit(block)}
                    style={({ pressed }) => [styles.blockRow, pressed ? styles.pressed : null]}
                  >
                    <View style={styles.blockTime}>
                      <T variant="mono">{formatMinute(block.startMinute)}</T>
                      <T variant="micro">{formatDuration(block.durationMinutes)}</T>
                    </View>
                    <View style={styles.blockBody}>
                      <T variant="bodyS" style={styles.blockTitle} numberOfLines={1}>
                        {block.title}
                      </T>
                      <T variant="micro" numberOfLines={1}>
                        {sourceLabel(block)} · {block.fixed ? 'Fixed' : 'Flexible'}
                        {block.important ? ' · Important' : ''}
                        {block.alarm
                          ? capability?.canAlarm === false
                            ? ' · Alarm unavailable'
                            : ' · Alarm'
                          : ''}
                      </T>
                      <View style={styles.blockMeta}>
                        <T variant="micro">{formatLeadTimes(block.leadTimes)}</T>
                        <StatusWord state={blockState(block, nowMinutes)} />
                      </View>
                    </View>
                  </Pressable>
                </View>
              ))}
            </Card>
          )}

          {ordered.length > 0 ? (
            <View style={styles.rowActions}>
              <GhostButton label="Add a block" onPress={openNew} style={styles.flex} />
              <GhostButton label="Copy yesterday" onPress={() => void copyYesterday()} style={styles.flex} />
            </View>
          ) : null}

          {reminderPlan.heldCount > 0 ? (
            <Notice>
              {reminderPlan.heldCount} {reminderPlan.heldCount === 1 ? 'reminder is' : 'reminders are'} held
              until 07:00. Mark a block important and allow it to wake you if it cannot wait.
            </Notice>
          ) : null}
          {reminderPlan.dropped.length > 0 ? (
            <Notice>
              {reminderPlan.dropped.length}{' '}
              {reminderPlan.dropped.length === 1 ? 'reminder falls' : 'reminders fall'} before midnight and
              will not be scheduled.
            </Notice>
          ) : null}

          {plan.blocks.length > 0 || plan.goal.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete today&apos;s plan"
              onPress={clearDay}
              style={({ pressed }) => [styles.deleteRow, pressed ? styles.pressed : null]}
            >
              <T variant="bodyS" style={styles.deleteLabel}>
                Delete today&apos;s plan
              </T>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.footerBar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <View style={styles.footerText}>
          <T variant="micro">{dirty ? 'Unsaved changes' : 'Saved on this phone'}</T>
          <T variant="micro">
            {reminderPlan.reminderCount} reminders
            {reminderPlan.alarmCount > 0 ? ` · ${reminderPlan.alarmCount} alarms` : ''}
            {reminderPlan.heldCount > 0 ? ` · ${reminderPlan.heldCount} held` : ''}
          </T>
        </View>
        <SilverButton
          label={saving ? 'Saving…' : 'Save plan'}
          onPress={() => void onSave()}
          disabled={!dirty || saving}
          style={styles.saveButton}
        />
      </View>

      <Modal
        visible={editor !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEditor(null)}
      >
        {editor ? (
          <BlockEditor
            key={editor.draft.id}
            initial={editor.draft}
            siblings={plan.blocks.filter((block) => block.id !== editor.draft.id)}
            isNew={editor.index === null}
            capability={capability}
            onCancel={() => setEditor(null)}
            onSave={saveBlock}
            onDelete={deleteBlock}
            onRequestAlarmPermission={() => void requestAlarm()}
          />
        ) : null}
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    gap: space.sm,
  },
  headerCenter: { alignItems: 'center', gap: 2, flex: 1 },
  body: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xxxl,
    gap: space.lg,
  },
  goalBlock: { gap: space.sm, marginTop: space.sm },
  goalInput: {
    minHeight: 56,
    borderRadius: radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line2,
    backgroundColor: palette.surface1,
    paddingHorizontal: space.base,
    paddingVertical: space.md,
    color: palette.textHi,
    fontFamily: type.subtitle.fontFamily,
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '600',
  },
  section: { gap: space.md },
  receiptText: { color: palette.textHi },
  emptyText: { color: palette.textHi },
  emptyActions: { gap: space.sm, marginTop: space.sm },
  timelineCard: { paddingVertical: space.xs, gap: 0 },
  blockRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  blockTime: { width: 58, gap: 2 },
  blockBody: { flex: 1, gap: 2 },
  blockTitle: { color: palette.textHi },
  blockMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.sm,
    marginTop: 2,
  },
  rowDivider: { height: StyleSheet.hairlineWidth, backgroundColor: palette.line1 },
  rowActions: { flexDirection: 'row', gap: space.sm },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.base,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line1,
    backgroundColor: palette.ink,
  },
  footerText: { flex: 1, gap: 2 },
  saveButton: { minWidth: 124 },
  deleteRow: {
    minHeight: touch.min,
    justifyContent: 'center',
  },
  deleteLabel: { color: palette.textMid },
  pressed: { opacity: 0.72 },
  modalScreen: { flex: 1, backgroundColor: palette.ink },
  modalHeader: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  modalBody: {
    paddingHorizontal: space.lg,
    paddingBottom: space.huge,
    gap: space.xl,
  },
  field: { gap: space.sm },
  input: {
    minHeight: 52,
    borderRadius: radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line2,
    backgroundColor: palette.surface1,
    paddingHorizontal: space.base,
    paddingVertical: space.md,
    color: palette.textHi,
    fontFamily: type.body.fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
  notesInput: { minHeight: 96, textAlignVertical: 'top' },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  stepTime: { color: palette.textHi, fontVariant: ['tabular-nums'] },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  consentCard: { gap: space.md },
  toggleRow: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.base,
  },
  toggleText: { flex: 1, gap: 2 },
  toggleLabel: { color: palette.textHi },
});
