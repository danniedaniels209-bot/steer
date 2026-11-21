import { createBlock, type DayBlock, type DayPlan } from '../src/dayplan/model';
import {
  buildReminderPlan,
  isQuietMinute,
  nextTriggerEntry,
  notificationBody,
  notificationTitle,
  quietReleaseMinute,
  relativeStart,
  resolveTriggerDate,
  triggerMinute,
  DEFAULT_QUIET_HOURS,
} from '../src/dayplan/schedule';

function makeBlock(id: string, startMinute: number, overrides: Partial<DayBlock> = {}): DayBlock {
  return {
    ...createBlock(
      { title: `Block ${id}`, startMinute, durationMinutes: 30, leadTimes: [10] },
      id,
    ),
    ...overrides,
  };
}

function planWith(blocks: DayBlock[]): DayPlan {
  return { date: '2026-11-17', goal: 'Test day', blocks, updatedAt: 'now' };
}

describe('reminder generation', () => {
  it('turns three blocks at the same minute into one notification', () => {
    const result = buildReminderPlan(
      planWith([
        makeBlock('a', 540),
        makeBlock('b', 540),
        makeBlock('c', 540),
      ]),
    );
    expect(result.blockReminderCount).toBe(3);
    expect(result.reminderCount).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.minute).toBe(530);
    expect(result.entries[0]?.blockIds).toEqual(['a', 'b', 'c']);
    expect(notificationTitle(result.entries[0]!)).toBe('3 things at 09:00');
  });

  it('honours two lead times on one block as two reminders', () => {
    const result = buildReminderPlan(planWith([makeBlock('a', 540, { leadTimes: [15, 0] })]));
    expect(result.reminderCount).toBe(2);
    expect(result.entries.map((entry) => entry.minute)).toEqual([525, 540]);
  });

  it('coalesces reminders inside five minutes but not at five minutes', () => {
    const near = buildReminderPlan(
      planWith([makeBlock('a', 540), makeBlock('b', 534, { leadTimes: [0] })]),
    );
    expect(near.reminderCount).toBe(1);
    expect(near.entries[0]?.minute).toBe(530);

    const apart = buildReminderPlan(
      planWith([makeBlock('a', 540), makeBlock('b', 535, { leadTimes: [0] })]),
    );
    expect(apart.reminderCount).toBe(2);
  });

  it('drops a lead time that falls before midnight instead of wrapping', () => {
    const result = buildReminderPlan(planWith([makeBlock('a', 5, { leadTimes: [15] })]));
    expect(result.reminderCount).toBe(0);
    expect(result.dropped).toHaveLength(1);
    expect(result.dropped[0]?.reason).toBe('before-midnight');
  });

  it('ignores done and skipped blocks', () => {
    const result = buildReminderPlan(
      planWith([
        makeBlock('a', 540, { done: true }),
        makeBlock('b', 540, { skipped: true }),
      ]),
    );
    expect(result.entries).toHaveLength(0);
    expect(result.blockReminderCount).toBe(0);
  });
});

describe('alarms are separate, rare and consent-based', () => {
  it('does not create an alarm for an important block with the switch off', () => {
    const result = buildReminderPlan(
      planWith([makeBlock('a', 540, { important: true, alarm: false })]),
    );
    expect(result.alarmCount).toBe(0);
    expect(result.reminderCount).toBe(1);
  });

  it('creates one alarm at the start for an important block with the switch on', () => {
    const result = buildReminderPlan(
      planWith([makeBlock('a', 540, { important: true, alarm: true, leadTimes: [15] })]),
    );
    expect(result.alarmCount).toBe(1);
    expect(result.reminderCount).toBe(1);
    const alarm = result.entries.find((entry) => entry.kind === 'alarm');
    expect(alarm?.minute).toBe(540);
    expect(alarm?.leadMinutes).toBe(0);
    expect(notificationTitle(alarm!)).toBe('Alarm · Block a');
    expect(notificationBody(alarm!)).toBe('09:00 · important · from your plan');
  });

  it('merges a reminder that lands on the alarm minute into the alarm', () => {
    const result = buildReminderPlan(
      planWith([makeBlock('a', 540, { important: true, alarm: true, leadTimes: [0] })]),
    );
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.kind).toBe('alarm');
    expect(result.reminderCount).toBe(0);
    expect(result.alarmCount).toBe(1);
  });

  it('merges two alarms at the same minute into one ring', () => {
    const result = buildReminderPlan(
      planWith([
        makeBlock('a', 540, { important: true, alarm: true, leadTimes: [] }),
        makeBlock('b', 540, { important: true, alarm: true, leadTimes: [] }),
      ]),
    );
    expect(result.alarmCount).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.blockIds).toEqual(['a', 'b']);
  });
});

describe('quiet hours hold rather than drop, unless the user allows a wake-up', () => {
  it('recognises a window that wraps midnight', () => {
    expect(isQuietMinute(23 * 60)).toBe(true);
    expect(isQuietMinute(6 * 60 + 59)).toBe(true);
    expect(isQuietMinute(7 * 60)).toBe(false);
    expect(isQuietMinute(12 * 60)).toBe(false);
  });

  it('releases a 23:00 reminder at 07:00 the next morning', () => {
    const result = buildReminderPlan(
      planWith([makeBlock('a', 23 * 60, { leadTimes: [0] })]),
    );
    const entry = result.entries[0];
    expect(entry?.held).toBe(true);
    expect(entry?.releaseMinute).toBe(1440 + DEFAULT_QUIET_HOURS.endMinute);
    expect(quietReleaseMinute(23 * 60)).toBe(1860);
    expect(result.scheduledCount).toBe(0);
  });

  it('does not hold an important block that the user allowed to wake them', () => {
    const result = buildReminderPlan(
      planWith([makeBlock('a', 5 * 60, { important: true, alarm: true, wakeMe: true })]),
    );
    const alarm = result.entries.find((entry) => entry.kind === 'alarm');
    expect(alarm?.held).toBe(false);
  });

  it('holds a mixed group when not every block is allowed to wake the user', () => {
    const result = buildReminderPlan(
      planWith([
        makeBlock('a', 5 * 60, { important: true, wakeMe: true }),
        makeBlock('b', 5 * 60, { important: false }),
      ]),
    );
    expect(result.entries.every((entry) => entry.held)).toBe(true);
  });
});

describe('trigger dates and copy', () => {
  it('resolves a local trigger date, and rolls a release into the next day', () => {
    const sameDay = resolveTriggerDate('2026-11-17', 570);
    expect(sameDay.getFullYear()).toBe(2026);
    expect(sameDay.getMonth()).toBe(10);
    expect(sameDay.getDate()).toBe(17);
    expect(sameDay.getHours()).toBe(9);
    expect(sameDay.getMinutes()).toBe(30);

    const nextDay = resolveTriggerDate('2026-11-17', 1860);
    expect(nextDay.getDate()).toBe(18);
    expect(nextDay.getHours()).toBe(7);
    expect(nextDay.getMinutes()).toBe(0);
  });

  it('uses the release minute for a held entry', () => {
    const result = buildReminderPlan(
      planWith([makeBlock('a', 23 * 60, { leadTimes: [0] })]),
    );
    expect(result.entries[0]).toBeDefined();
    expect(triggerMinute(result.entries[0]!)).toBe(1860);
  });

  it('writes a notification that names the block and the lead time', () => {
    const result = buildReminderPlan(planWith([makeBlock('a', 540, { leadTimes: [15] })]));
    const entry = result.entries[0]!;
    expect(notificationTitle(entry)).toBe('09:00 · Block a');
    expect(notificationBody(entry)).toBe('in 15 min · 09:00 · from your plan');
  });

  it('picks the next unheld trigger', () => {
    const result = buildReminderPlan(
      planWith([
        makeBlock('a', 23 * 60, { leadTimes: [0] }),
        makeBlock('b', 600, { leadTimes: [0] }),
      ]),
    );
    expect(nextTriggerEntry(result.entries, 540)?.minute).toBe(600);
  });

  it('speaks about a start without inventing urgency', () => {
    const block = makeBlock('a', 540);
    expect(relativeStart(block, 500)).toBe('in 40 min');
    expect(relativeStart(block, 540)).toBe('Now');
    expect(relativeStart(block, 600)).toBe('Missed');
  });
});
