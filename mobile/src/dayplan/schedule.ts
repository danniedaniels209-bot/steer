/**
 * Reminder timing, coalescing and quiet-hours math.
 *
 * Pure: it turns a saved plan into a deterministic list of trigger entries.
 * Whether a trigger is delivered by the device or the engine, and whether an
 * "alarm" is possible at all, is decided outside this file.
 */

import {
  DAY_MINUTES,
  formatMinute,
  MISSED_AFTER_MINUTES,
  type DayBlock,
  type DayPlan,
  dateKeyToDate,
} from './model';

export const COALESCE_MINUTES = 5;
export const SNOOZE_OPTIONS = [5, 10, 15, 30] as const;
export const ALARM_SNOOZE_OPTIONS = [5, 10, 15] as const;
/** An unacknowledged alarm stops at block end + this many minutes. */
export const ALARM_STOP_AFTER_BLOCK_END_MINUTES = 10;
/** One repeat only, and only for a fixed block. */
export const ESCALATION_AFTER_MINUTES = 10;

export interface QuietHours {
  /** Minutes from local midnight, e.g. 22 * 60. */
  startMinute: number;
  /** Minutes from local midnight, e.g. 7 * 60. */
  endMinute: number;
}

export const DEFAULT_QUIET_HOURS: QuietHours = { startMinute: 22 * 60, endMinute: 7 * 60 };

export type TriggerKind = 'reminder' | 'alarm';

export interface TriggerEntry {
  kind: TriggerKind;
  /** The minute this notification fires (or the promised minute, before a quiet-hours hold). */
  minute: number;
  /** The block's own start minute. Copy names this, not the earlier trigger minute. */
  startMinute: number;
  blockIds: string[];
  titles: string[];
  /** Null when several blocks with different lead times were coalesced. */
  leadMinutes: number | null;
  important: boolean;
  held: boolean;
  /** When held, the local minute (may exceed 1440) at which it is released. */
  releaseMinute: number | null;
}

export interface DroppedReminder {
  blockId: string;
  title: string;
  leadMinutes: number;
  reason: 'before-midnight';
}

export interface ReminderPlan {
  entries: TriggerEntry[];
  dropped: DroppedReminder[];
  /** Block × lead-time pairs before coalescing. */
  blockReminderCount: number;
  reminderCount: number;
  alarmCount: number;
  heldCount: number;
  scheduledCount: number;
}

export interface BuildReminderOptions {
  /** Pass null to ignore quiet hours (used by a "wake me" preview). */
  quietHours?: QuietHours | null;
}

interface RawEntry {
  kind: TriggerKind;
  minute: number;
  leadMinutes: number | null;
  block: DayBlock;
}

interface EntryGroup {
  kind: TriggerKind;
  minute: number;
  blocks: DayBlock[];
  leadMinutes: number | null;
}

function uniqueBlocks(blocks: DayBlock[]): DayBlock[] {
  const seen = new Set<string>();
  return blocks.filter((block) => {
    if (seen.has(block.id)) return false;
    seen.add(block.id);
    return true;
  });
}

/** True inside the quiet window, including one that wraps midnight. */
export function isQuietMinute(minute: number, window: QuietHours = DEFAULT_QUIET_HOURS): boolean {
  if (window.startMinute === window.endMinute) return false;
  if (window.startMinute > window.endMinute) {
    return minute >= window.startMinute || minute < window.endMinute;
  }
  return minute >= window.startMinute && minute < window.endMinute;
}

/**
 * The next release minute for a held entry, as an absolute minute relative to
 * the plan date. A 23:00 entry releases at 07:00 the next morning (1860).
 */
export function quietReleaseMinute(minute: number, window: QuietHours = DEFAULT_QUIET_HOURS): number {
  if (window.startMinute > window.endMinute) {
    if (minute >= window.startMinute) return DAY_MINUTES + window.endMinute;
    return window.endMinute;
  }
  return window.endMinute;
}

/**
 * Build the trigger list for a plan.
 *
 * Rules, in order:
 * 1. Done and skipped blocks produce nothing.
 * 2. Every lead time is a reminder; 0 means at the start.
 * 3. An important block also produces one alarm at its start.
 * 4. Reminders within 5 minutes of each other coalesce into one notification.
 *    Two reminders from the same block never coalesce — the user asked for both.
 * 5. Two alarms at the same minute coalesce into one alarm.
 * 6. A reminder landing on an alarm minute joins that alarm (one ring, not two).
 * 7. Quiet hours hold entries; a block marked important + wake-me is exempt.
 */
export function buildReminderPlan(plan: DayPlan, options: BuildReminderOptions = {}): ReminderPlan {
  const quietHours = options.quietHours === undefined ? DEFAULT_QUIET_HOURS : options.quietHours;
  const drops: DroppedReminder[] = [];
  const raw: RawEntry[] = [];
  let blockReminderCount = 0;

  for (const block of plan.blocks) {
    if (block.done || block.skipped) continue;

    const leads = [...new Set(block.leadTimes)].sort((a, b) => b - a);
    for (const lead of leads) {
      const minute = block.startMinute - lead;
      if (minute < 0) {
        drops.push({
          blockId: block.id,
          title: block.title,
          leadMinutes: lead,
          reason: 'before-midnight',
        });
        continue;
      }
      blockReminderCount += 1;
      raw.push({ kind: 'reminder', minute, leadMinutes: lead, block });
    }

    if (block.important && block.alarm) {
      raw.push({ kind: 'alarm', minute: block.startMinute, leadMinutes: 0, block });
    }
  }

  const alarmGroups = new Map<number, EntryGroup>();
  for (const item of raw) {
    if (item.kind !== 'alarm') continue;
    const existing = alarmGroups.get(item.minute);
    if (existing) existing.blocks.push(item.block);
    else {
      alarmGroups.set(item.minute, {
        kind: 'alarm',
        minute: item.minute,
        blocks: [item.block],
        leadMinutes: 0,
      });
    }
  }

  const reminderItems = raw
    .filter((item) => item.kind === 'reminder')
    .sort((a, b) => a.minute - b.minute || a.block.title.localeCompare(b.block.title));

  const groups: EntryGroup[] = [];
  for (const item of reminderItems) {
    const last = groups[groups.length - 1];
    const sameBlockAlready = last?.blocks.some((block) => block.id === item.block.id) ?? false;
    const insideWindow = last ? item.minute - last.minute < COALESCE_MINUTES : false;
    if (last && insideWindow && !sameBlockAlready) {
      last.blocks.push(item.block);
      if (last.leadMinutes !== item.leadMinutes) last.leadMinutes = null;
    } else {
      groups.push({
        kind: 'reminder',
        minute: item.minute,
        blocks: [item.block],
        leadMinutes: item.leadMinutes,
      });
    }
  }

  const finalGroups: EntryGroup[] = [...alarmGroups.values()];
  for (const group of groups) {
    const alarm = finalGroups.find(
      (candidate) => candidate.kind === 'alarm' && candidate.minute === group.minute,
    );
    if (alarm) alarm.blocks.push(...group.blocks);
    else finalGroups.push(group);
  }

  finalGroups.sort((a, b) => a.minute - b.minute || (a.kind === 'alarm' ? -1 : 1));

  const entries: TriggerEntry[] = finalGroups.map((group) => {
    const blocks = uniqueBlocks(group.blocks);
    const quiet = quietHours ? isQuietMinute(group.minute, quietHours) : false;
    const exempt = blocks.length > 0 && blocks.every((block) => block.wakeMe && block.important);
    const held = quiet && !exempt;
    return {
      kind: group.kind,
      minute: group.minute,
      startMinute: group.kind === 'alarm' ? group.minute : (blocks[0]?.startMinute ?? group.minute),
      blockIds: blocks.map((block) => block.id),
      titles: blocks.map((block) => block.title),
      leadMinutes: group.leadMinutes,
      important: group.kind === 'alarm' || blocks.some((block) => block.important),
      held,
      releaseMinute: held && quietHours ? quietReleaseMinute(group.minute, quietHours) : null,
    };
  });

  const reminderCount = entries.filter((entry) => entry.kind === 'reminder').length;
  const alarmCount = entries.filter((entry) => entry.kind === 'alarm').length;
  const heldCount = entries.filter((entry) => entry.held).length;

  return {
    entries,
    dropped: drops,
    blockReminderCount,
    reminderCount,
    alarmCount,
    heldCount,
    scheduledCount: entries.length - heldCount,
  };
}

export function nextTriggerEntry(
  entries: TriggerEntry[],
  nowMinute: number,
): TriggerEntry | null {
  return (
    entries
      .filter((entry) => !entry.held && entry.minute >= nowMinute)
      .sort((a, b) => a.minute - b.minute)[0] ?? null
  );
}

export function upcomingEntries(
  entries: TriggerEntry[],
  nowMinute: number,
  limit = 4,
): TriggerEntry[] {
  return entries
    .filter((entry) => entry.minute >= nowMinute)
    .sort((a, b) => a.minute - b.minute)
    .slice(0, limit);
}

/** "10:00 · Standup" / "3 things at 09:00" / "Alarm · Flight to Abuja". */
export function notificationTitle(entry: TriggerEntry): string {
  const first = entry.titles[0] ?? 'Day plan';
  if (entry.kind === 'alarm') {
    return entry.titles.length > 1
      ? `Alarm · ${entry.titles.length} things`
      : `Alarm · ${first}`;
  }
  if (entry.titles.length > 1) {
    return `${entry.titles.length} things at ${formatMinute(entry.startMinute)}`;
  }
  return `${formatMinute(entry.startMinute)} · ${first}`;
}

export function notificationBody(entry: TriggerEntry): string {
  if (entry.held) {
    return `Held from ${formatMinute(entry.minute)} · from your plan`;
  }
  if (entry.titles.length > 1) {
    const shown = entry.titles.slice(0, 2).join(' · ');
    return entry.titles.length > 2 ? `${shown} …` : shown;
  }
  if (entry.kind === 'alarm') {
    return `${formatMinute(entry.startMinute)} · important · from your plan`;
  }
  if (entry.leadMinutes === null || entry.leadMinutes === 0) {
    return `${formatMinute(entry.startMinute)} · from your plan`;
  }
  return `in ${entry.leadMinutes} min · ${formatMinute(entry.startMinute)} · from your plan`;
}

/** The minute at which this entry should actually fire. Held entries move to their release. */
export function triggerMinute(entry: TriggerEntry): number {
  return entry.held && entry.releaseMinute !== null ? entry.releaseMinute : entry.minute;
}

/**
 * Local Date for a trigger. Passing a minute above 1440 rolls into the next day,
 * which is exactly what a quiet-hours release at 07:00 needs.
 *
 * A nonexistent local time (DST spring-forward) is normalised by the Date
 * constructor; the screen states the resolved time rather than pretending the
 * requested one exists.
 */
export function resolveTriggerDate(dateKey: string, minute: number): Date {
  const base = dateKeyToDate(dateKey);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, minute, 0, 0);
}

/** UI helper: how long until the block starts, in words. Never negative. */
export function relativeStart(block: DayBlock, nowMinute: number): string {
  const delta = block.startMinute - nowMinute;
  if (delta <= 0 && delta > -MISSED_AFTER_MINUTES) return 'Now';
  if (delta <= -MISSED_AFTER_MINUTES) return 'Missed';
  if (delta < 60) return `in ${delta} min`;
  const hours = Math.floor(delta / 60);
  const minutes = delta % 60;
  return minutes === 0 ? `in ${hours} hr` : `in ${hours} hr ${minutes} min`;
}
