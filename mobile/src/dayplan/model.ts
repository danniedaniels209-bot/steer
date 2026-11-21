/**
 * Day goal + timetable model.
 *
 * Pure by design: no React Native, no Expo, no clock. Every rule that decides
 * what a plan is, and what is wrong with it, lives here so it can be tested
 * without a device. See docs/design/opencode-ux/09-day-goal-and-timetable.md.
 */

export const DAY_MINUTES = 24 * 60;
export const GOAL_MAX_LENGTH = 80;
export const BLOCK_TITLE_MAX_LENGTH = 80;
export const BLOCK_NOTES_MAX_LENGTH = 400;

/** The editor warns here; a day with more than this stops being a plan. */
export const MAX_BLOCKS_WARN = 12;
/** The editor refuses here. */
export const MAX_BLOCKS_HARD = 16;
export const MAX_REMINDERS_PER_BLOCK = 3;

export const LEAD_TIME_OPTIONS = [0, 5, 10, 15, 30] as const;
export type LeadTimeOption = (typeof LEAD_TIME_OPTIONS)[number];

export const DEFAULT_LEAD_MINUTES = 10;
export const MISSED_AFTER_MINUTES = 60;

export type BlockSource = 'task' | 'event' | 'routine' | 'habit' | 'free';

export const BLOCK_SOURCES: readonly BlockSource[] = ['task', 'event', 'routine', 'habit', 'free'];

export interface DayBlock {
  id: string;
  title: string;
  source: BlockSource;
  /** The task/event/routine/habit this block references; null for a free block. */
  sourceRef: string | null;
  /** Minutes from local midnight, 0..1439. */
  startMinute: number;
  durationMinutes: number;
  /** A fixed block may not be moved by the agent without confirmation. */
  fixed: boolean;
  /** The user's consent switch. An alarm is only ever offered on an important block. */
  important: boolean;
  /** The alarm switch itself. Requires important; may be downgraded by the OS permission. */
  alarm: boolean;
  /** Explicit permission to break quiet hours. Only meaningful with important. */
  wakeMe: boolean;
  /** Lead times in minutes; 0 means "at the start". At most 3, unique. */
  leadTimes: number[];
  done: boolean;
  skipped: boolean;
  notes: string;
}

export interface DayPlan {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  goal: string;
  blocks: DayBlock[];
  /** ISO timestamp of the last local edit. */
  updatedAt: string;
}

export type PlanIssueLevel = 'error' | 'warning';

export interface PlanIssue {
  level: PlanIssueLevel;
  code: string;
  message: string;
  blockId?: string;
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
  return probe.getFullYear() === year && probe.getMonth() === month - 1 && probe.getDate() === day;
}

/** Local date key. Never use toISOString(): it flips the day near midnight. */
export function toDateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function dateKeyToDate(dateKey: string): Date {
  const parts = dateKey.split('-');
  const year = Number(parts[0] ?? 0);
  const month = Number(parts[1] ?? 1);
  const day = Number(parts[2] ?? 1);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function minuteOfDay(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatDateHeading(dateKey: string): string {
  const date = dateKeyToDate(dateKey);
  const weekday = WEEKDAYS[date.getDay()] ?? '';
  const month = MONTHS[date.getMonth()] ?? '';
  return `${weekday}, ${date.getDate()} ${month}`;
}

export function formatDateShort(dateKey: string): string {
  const date = dateKeyToDate(dateKey);
  const weekday = (WEEKDAYS[date.getDay()] ?? '').slice(0, 3);
  const month = (MONTHS[date.getMonth()] ?? '').slice(0, 3);
  return `${weekday} ${date.getDate()} ${month}`;
}

/** 570 -> "09:30". 1440 -> "24:00" so an end-of-day range never reads 00:00. */
export function formatMinute(minute: number): string {
  if (minute === DAY_MINUTES) return '24:00';
  const normalized = ((minute % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hour = Math.floor(normalized / 60);
  const rest = normalized % 60;
  return `${String(hour).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest}`;
}

export function formatTimeRange(startMinute: number, durationMinutes: number): string {
  return `${formatMinute(startMinute)}–${formatMinute(startMinute + durationMinutes)}`;
}

/** "15 + 0", "At time", "Off". Matches the chip copy in 09 §6.2. */
export function formatLeadTimes(leadTimes: number[]): string {
  const unique = [...new Set(leadTimes)].sort((a, b) => b - a);
  if (unique.length === 0) return 'Off';
  if (unique.length === 1 && unique[0] === 0) return 'At time';
  return unique.map((lead) => (lead === 0 ? '0' : String(lead))).join(' + ');
}

/** "15 min before · at time"; used in notification bodies and helper text. */
export function describeLeadTimes(leadTimes: number[]): string {
  const unique = [...new Set(leadTimes)].sort((a, b) => b - a);
  if (unique.length === 0) return 'No reminder';
  return unique
    .map((lead) => (lead === 0 ? 'at time' : `${lead} min before`))
    .join(' · ');
}

export function sanitizeGoal(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, GOAL_MAX_LENGTH);
}

/** Keeps allowed values, removes duplicates, sorts loudest first. Never truncates. */
export function normalizeLeadTimes(values: number[]): number[] {
  const allowed = new Set<number>(LEAD_TIME_OPTIONS);
  return [...new Set(values)]
    .filter((value) => Number.isInteger(value) && allowed.has(value))
    .sort((a, b) => b - a);
}

export function sanitizeTitle(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, BLOCK_TITLE_MAX_LENGTH);
}

export interface BlockDraft {
  title: string;
  source?: BlockSource;
  sourceRef?: string | null;
  startMinute: number;
  durationMinutes: number;
  fixed?: boolean;
  important?: boolean;
  alarm?: boolean;
  wakeMe?: boolean;
  leadTimes?: number[];
  notes?: string;
}

export function createBlock(draft: BlockDraft, id: string): DayBlock {
  const important = draft.important === true;
  return {
    id,
    title: sanitizeTitle(draft.title),
    source: draft.source ?? 'free',
    sourceRef: draft.sourceRef ?? null,
    startMinute: draft.startMinute,
    durationMinutes: draft.durationMinutes,
    fixed: draft.fixed ?? true,
    important,
    alarm: important && draft.alarm === true,
    wakeMe: important && draft.wakeMe === true,
    leadTimes: normalizeLeadTimes(draft.leadTimes ?? []),
    done: false,
    skipped: false,
    notes: (draft.notes ?? '').slice(0, BLOCK_NOTES_MAX_LENGTH),
  };
}

/** Turning the consent flag off always removes the alarm and the wake-me override with it. */
export function setImportant(block: DayBlock, important: boolean): DayBlock {
  return {
    ...block,
    important,
    alarm: important ? block.alarm : false,
    wakeMe: important ? block.wakeMe : false,
  };
}

export function blockEndMinute(block: DayBlock): number {
  return block.startMinute + block.durationMinutes;
}

export function sortBlocks(blocks: DayBlock[]): DayBlock[] {
  return [...blocks].sort((a, b) => {
    if (a.startMinute !== b.startMinute) return a.startMinute - b.startMinute;
    return a.title.localeCompare(b.title);
  });
}

export function blocksOverlap(a: DayBlock, b: DayBlock): boolean {
  if (a.id === b.id) return false;
  return a.startMinute < blockEndMinute(b) && b.startMinute < blockEndMinute(a);
}

export function findOverlaps(block: DayBlock, others: DayBlock[]): DayBlock[] {
  return others.filter((other) => blocksOverlap(block, other));
}

export function validateBlock(block: DayBlock, allBlocks: DayBlock[] = []): PlanIssue[] {
  const issues: PlanIssue[] = [];
  const push = (level: PlanIssueLevel, code: string, message: string) =>
    issues.push({ level, code, message, blockId: block.id });

  if (!block.title.trim()) push('error', 'title-required', 'Give the block a title.');
  if (block.title.length > BLOCK_TITLE_MAX_LENGTH) {
    push('error', 'title-too-long', `Titles are capped at ${BLOCK_TITLE_MAX_LENGTH} characters.`);
  }
  if (!Number.isInteger(block.startMinute) || block.startMinute < 0 || block.startMinute >= DAY_MINUTES) {
    push('error', 'start-invalid', 'Start time must be inside the day.');
  }
  if (
    !Number.isInteger(block.durationMinutes) ||
    block.durationMinutes < 5 ||
    block.durationMinutes > 720
  ) {
    push('error', 'duration-invalid', 'Duration must be between 5 minutes and 12 hours.');
  }
  if (block.startMinute + block.durationMinutes > DAY_MINUTES) {
    push('error', 'ends-after-midnight', 'This block ends after midnight. Split it across two days.');
  }
  if (block.wakeMe && !block.important) {
    push('error', 'wake-me-not-important', 'Only a block you marked important can break quiet hours.');
  }
  if (block.alarm && !block.important) {
    push('error', 'alarm-not-important', 'An alarm is only offered on a block you marked important.');
  }
  if (block.leadTimes.length > MAX_REMINDERS_PER_BLOCK) {
    push('error', 'too-many-reminders', `A block can carry at most ${MAX_REMINDERS_PER_BLOCK} reminders.`);
  }
  const allowed = new Set<number>(LEAD_TIME_OPTIONS);
  if (block.leadTimes.some((lead) => !Number.isInteger(lead) || !allowed.has(lead))) {
    push('error', 'lead-time-invalid', 'Reminder times must be one of 0, 5, 10, 15 or 30 minutes.');
  }
  if (new Set(block.leadTimes).size !== block.leadTimes.length) {
    push('error', 'lead-time-duplicate', 'Each reminder time can appear once.');
  }
  if (block.source !== 'free' && !block.sourceRef) {
    push('warning', 'source-missing', 'This block points at a record that is no longer linked.');
  }
  if (block.startMinute - Math.max(0, ...block.leadTimes) < 0) {
    push('warning', 'lead-before-midnight', 'An earlier reminder falls before midnight and will not be scheduled.');
  }

  const overlaps = findOverlaps(block, allBlocks);
  if (overlaps.length > 0) {
    const first = overlaps[0];
    if (first) {
      push(
        'warning',
        'overlap',
        `Overlaps ${first.title}, ${formatTimeRange(first.startMinute, first.durationMinutes)}.`,
      );
    }
  }
  return issues;
}

export function validatePlan(plan: DayPlan): PlanIssue[] {
  const issues: PlanIssue[] = [];

  if (!isDateKey(plan.date)) {
    issues.push({ level: 'error', code: 'date-invalid', message: 'Pick a real calendar date.' });
  }
  if (plan.goal.length > GOAL_MAX_LENGTH) {
    issues.push({
      level: 'error',
      code: 'goal-too-long',
      message: `A day goal is one sentence, up to ${GOAL_MAX_LENGTH} characters.`,
    });
  }
  if (/[\r\n]/.test(plan.goal)) {
    issues.push({ level: 'error', code: 'goal-newline', message: 'A day goal is a single line.' });
  }
  if (plan.blocks.length > MAX_BLOCKS_HARD) {
    issues.push({
      level: 'error',
      code: 'too-many-blocks',
      message: `A plan holds at most ${MAX_BLOCKS_HARD} blocks. This one has ${plan.blocks.length}.`,
    });
  } else if (plan.blocks.length >= MAX_BLOCKS_WARN) {
    issues.push({
      level: 'warning',
      code: 'block-warning',
      message: `${plan.blocks.length} blocks is a full day. Some of it will slip.`,
    });
  }

  const ids = new Set<string>();
  for (const block of plan.blocks) {
    if (ids.has(block.id)) {
      issues.push({
        level: 'error',
        code: 'block-duplicate',
        message: 'Two blocks share an id.',
        blockId: block.id,
      });
    }
    ids.add(block.id);
    issues.push(...validateBlock(block, plan.blocks.filter((other) => other.id !== block.id)));
  }

  return issues;
}

export function errorsIn(issues: PlanIssue[]): PlanIssue[] {
  return issues.filter((issue) => issue.level === 'error');
}

export function warningsIn(issues: PlanIssue[]): PlanIssue[] {
  return issues.filter((issue) => issue.level === 'warning');
}

export type BlockState = 'done' | 'skipped' | 'upcoming' | 'now' | 'missed';

/**
 * A block is not silently "done". It is done only when the user said so.
 * After MISSED_AFTER_MINUTES it reads Missed and stops firing (09 §7).
 */
export function blockState(block: DayBlock, nowMinute: number): BlockState {
  if (block.done) return 'done';
  if (block.skipped) return 'skipped';
  if (nowMinute < block.startMinute) return 'upcoming';
  if (nowMinute >= block.startMinute + MISSED_AFTER_MINUTES) return 'missed';
  return 'now';
}

export function blockStateLabel(state: BlockState): string {
  switch (state) {
    case 'done':
      return 'Done';
    case 'skipped':
      return 'Skipped';
    case 'upcoming':
      return 'Upcoming';
    case 'now':
      return 'Now';
    case 'missed':
      return 'Missed';
  }
}

/** The block that currently needs attention, or the next timed one. */
export function currentOrNextBlock(blocks: DayBlock[], nowMinute: number): DayBlock | null {
  const ordered = sortBlocks(blocks).filter((block) => !block.done && !block.skipped);
  for (const block of ordered) {
    if (block.startMinute > nowMinute) return block;
    if (nowMinute < block.startMinute + Math.max(block.durationMinutes, MISSED_AFTER_MINUTES)) {
      return block;
    }
  }
  return null;
}

export function countDone(blocks: DayBlock[]): number {
  return blocks.filter((block) => block.done).length;
}

/** Copy a plan to another date with new ids and no carried-over completion. */
export function copyPlanToDate(
  source: DayPlan,
  date: string,
  idFactory: () => string,
  nowIso: string,
): DayPlan {
  return {
    date,
    goal: sanitizeGoal(source.goal),
    updatedAt: nowIso,
    blocks: source.blocks.map((block) => ({
      ...block,
      id: idFactory(),
      done: false,
      skipped: false,
    })),
  };
}

export function emptyPlan(date: string, nowIso: string): DayPlan {
  return { date, goal: '', blocks: [], updatedAt: nowIso };
}
