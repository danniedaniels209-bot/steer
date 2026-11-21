/**
 * Device-local delivery for day-plan reminders.
 *
 * Honesty rules from 09 §8 / D1:
 * - Every block is a Reminder.
 * - The word Alarm is used only on Android where the user granted the exact
 *   alarm permission; `delivery: 'alarmClock'` is the real system alarm channel.
 * - iOS has no alarm API in expo-notifications v58 (AlarmKit is not exposed), so
 *   this adapter never claims one there.
 * - A revoked permission downgrades the block and says so; it is never silent.
 */

import { Linking, Platform } from 'react-native';
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  AndroidNotificationVisibility,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getExactAlarmPermissionsAsync,
  getPermissionsAsync,
  requestExactAlarmPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import type { DayPlan } from './model';
import {
  notificationBody,
  notificationTitle,
  resolveTriggerDate,
  triggerMinute,
  type ReminderPlan,
  type TriggerEntry,
} from './schedule';

export const REMINDER_CHANNEL_ID = 'day-plan-reminders';
export const ALARM_CHANNEL_ID = 'day-plan-alarms';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export interface DeliveryCapability {
  notifications: PermissionState;
  /** Android: "Alarms and reminders" is granted. Always false on iOS. */
  exactAlarm: boolean;
  /** Whether this platform exposes a real alarm channel at all. */
  alarmSupported: boolean;
  /** Alarm may be offered right now. */
  canAlarm: boolean;
}

export interface ScheduleReceipt {
  scheduled: number;
  reminders: number;
  alarms: number;
  downgraded: number;
  held: number;
  past: number;
  failed: number;
  permissionDenied: boolean;
}

const emptyReceipt = (): ScheduleReceipt => ({
  scheduled: 0,
  reminders: 0,
  alarms: 0,
  downgraded: 0,
  held: 0,
  past: 0,
  failed: 0,
  permissionDenied: false,
});

export async function getDeliveryCapability(): Promise<DeliveryCapability> {
  let notifications: PermissionState = 'undetermined';
  try {
    const status = await getPermissionsAsync();
    notifications = status.status;
  } catch {
    notifications = 'undetermined';
  }

  const alarmSupported = Platform.OS === 'android';
  let exactAlarm = false;
  if (alarmSupported) {
    try {
      const exact = await getExactAlarmPermissionsAsync();
      exactAlarm = exact.granted;
    } catch {
      exactAlarm = false;
    }
  }

  return {
    notifications,
    exactAlarm,
    alarmSupported,
    canAlarm: alarmSupported && exactAlarm && notifications === 'granted',
  };
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  try {
    const current = await getPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    const next = await requestPermissionsAsync();
    return next.status;
  } catch {
    return 'denied';
  }
}

/**
 * Opens Android's "Alarms and reminders" screen. If the user revokes the
 * permission there, Android restarts the app and this promise never resolves,
 * so callers must re-read capability on the next launch/foreground.
 */
export async function requestExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    await requestExactAlarmPermissionsAsync();
    const exact = await getExactAlarmPermissionsAsync();
    return exact.granted;
  } catch {
    return false;
  }
}

export function openSystemSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}

export async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Day plan reminders',
    description: 'Reminders for blocks in your day plan',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
    enableVibrate: true,
    showBadge: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await setNotificationChannelAsync(ALARM_CHANNEL_ID, {
    name: 'Day plan alarms',
    description: 'Alarms on blocks you marked important',
    importance: AndroidImportance.MAX,
    sound: 'default',
    enableVibrate: true,
    showBadge: true,
    bypassDnd: false,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    audioAttributes: {
      usage: AndroidAudioUsage.ALARM,
      contentType: AndroidAudioContentType.SONIFICATION,
    },
  });
}

export async function cancelPlanNotifications(dateKey: string): Promise<number> {
  const scheduled = await getAllScheduledNotificationsAsync();
  let cancelled = 0;
  for (const request of scheduled) {
    const data = request.content.data;
    if (data && data['steerPlanDate'] === dateKey) {
      await cancelScheduledNotificationAsync(request.identifier);
      cancelled += 1;
    }
  }
  return cancelled;
}

function entryIdentifier(plan: DayPlan, entry: TriggerEntry): string {
  const blocks = entry.blockIds.join('+') || 'none';
  return `dayplan:${plan.date}:${entry.kind}:${entry.minute}:${blocks}`;
}

/**
 * Replace this date's scheduled notifications with the current plan.
 * A held entry is scheduled at its quiet-hours release and names the original time.
 */
export async function schedulePlan(
  plan: DayPlan,
  reminderPlan: ReminderPlan,
  capability: DeliveryCapability,
): Promise<ScheduleReceipt> {
  const receipt = emptyReceipt();
  receipt.permissionDenied = capability.notifications !== 'granted';
  if (receipt.permissionDenied) return receipt;

  try {
    await ensureChannels();
  } catch {
    // Channel creation is best effort; scheduling below still reports failures.
  }

  try {
    await cancelPlanNotifications(plan.date);
  } catch {
    // A failed cleanup must not duplicate; fall through and let the receipts differ.
  }

  const now = Date.now();
  for (const entry of reminderPlan.entries) {
    const when = resolveTriggerDate(plan.date, triggerMinute(entry));
    if (when.getTime() <= now + 1000) {
      receipt.past += 1;
      continue;
    }

    if (entry.held) receipt.held += 1;

    const wantsAlarm = entry.kind === 'alarm';
    const deliversAlarm = wantsAlarm && capability.canAlarm;
    if (wantsAlarm && !deliversAlarm) receipt.downgraded += 1;

    try {
      await scheduleNotificationAsync({
        identifier: entryIdentifier(plan, entry),
        content: {
          title: notificationTitle(entry),
          body: notificationBody(entry),
          sound: 'default',
          priority: deliversAlarm ? 'max' : 'default',
          color: '#E8EAED',
          data: {
            steerPlanDate: plan.date,
            steerEntryMinute: entry.minute,
            steerBlockIds: entry.blockIds,
            steerKind: deliversAlarm ? 'alarm' : 'reminder',
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: when,
          channelId: deliversAlarm ? ALARM_CHANNEL_ID : REMINDER_CHANNEL_ID,
          delivery: deliversAlarm ? 'alarmClock' : 'bestEffort',
        },
      });
      receipt.scheduled += 1;
      if (deliversAlarm) receipt.alarms += 1;
      else receipt.reminders += 1;
    } catch {
      receipt.failed += 1;
    }
  }

  return receipt;
}

function plural(count: number, singular: string, pluralWord: string): string {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

/** One line under the Save button, stating what was actually granted. */
export function receiptLine(receipt: ScheduleReceipt): string {
  if (receipt.permissionDenied) {
    return 'Plan saved · reminders are off for STEER';
  }
  if (receipt.scheduled === 0 && receipt.failed === 0 && receipt.past === 0) {
    return 'Plan saved · no reminders set';
  }
  const parts: string[] = [];
  if (receipt.reminders > 0) parts.push(`${plural(receipt.reminders, 'reminder', 'reminders')} set`);
  if (receipt.alarms > 0) parts.push(plural(receipt.alarms, 'alarm', 'alarms'));
  if (receipt.downgraded > 0) {
    parts.push(`${plural(receipt.downgraded, 'alarm', 'alarms')} not available`);
  }
  if (receipt.held > 0) parts.push(`${plural(receipt.held, 'reminder', 'reminders')} held until 07:00`);
  if (receipt.past > 0) parts.push(`${plural(receipt.past, 'entry', 'entries')} already past`);
  if (receipt.failed > 0) parts.push(`${plural(receipt.failed, 'entry', 'entries')} could not be set`);
  return `Plan saved · ${parts.join(' · ')}`;
}

/** Honest one-line status for Today and the plan screen. */
export function capabilityLine(capability: DeliveryCapability): string {
  if (capability.notifications === 'denied') {
    return 'Reminders are off for STEER — they will not appear.';
  }
  if (capability.notifications === 'undetermined') {
    return 'Reminders are not allowed yet. Save a plan to turn them on.';
  }
  if (capability.alarmSupported && !capability.exactAlarm) {
    return 'Reminders are on. Alarms need the "Alarms and reminders" permission.';
  }
  if (capability.canAlarm) {
    return 'Reminders are on. Alarms are available on important blocks.';
  }
  // Do not explain a control that does not exist on this platform.
  return 'Reminders are on.';
}
