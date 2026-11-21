import {
  MISSED_AFTER_MINUTES,
  blockState,
  copyPlanToDate,
  createBlock,
  currentOrNextBlock,
  errorsIn,
  formatLeadTimes,
  formatMinute,
  normalizeLeadTimes,
  sanitizeGoal,
  setImportant,
  toDateKey,
  validateBlock,
  validatePlan,
  warningsIn,
  type DayBlock,
} from '../src/dayplan/model';

function makeBlock(id: string, startMinute: number, overrides: Partial<DayBlock> = {}): DayBlock {
  return {
    ...createBlock(
      {
        title: `Block ${id}`,
        startMinute,
        durationMinutes: 30,
        leadTimes: [10],
      },
      id,
    ),
    ...overrides,
  };
}

describe('goal and formatting', () => {
  it('collapses a pasted paragraph into one capped sentence', () => {
    const goal = sanitizeGoal(`  Ship the\n\ninvoice   draft ${'x'.repeat(100)}  `);
    expect(goal.startsWith('Ship the invoice draft')).toBe(true);
    expect(goal.length).toBe(80);
    expect(goal).not.toContain('\n');
  });

  it('formats clock minutes without a timezone surprise', () => {
    expect(formatMinute(0)).toBe('00:00');
    expect(formatMinute(570)).toBe('09:30');
    expect(formatMinute(1439)).toBe('23:59');
    expect(formatMinute(1440)).toBe('24:00');
  });

  it('formats lead-time chips the way the spec reads them', () => {
    expect(formatLeadTimes([])).toBe('Off');
    expect(formatLeadTimes([0])).toBe('At time');
    expect(formatLeadTimes([0, 15])).toBe('15 + 0');
    expect(formatLeadTimes([5, 15])).toBe('15 + 5');
  });

  it('keeps only allowed, unique lead times', () => {
    expect(normalizeLeadTimes([30, 30, 7, 0, 15])).toEqual([30, 15, 0]);
  });

  it('uses the local calendar day at 23:30, not UTC', () => {
    expect(toDateKey(new Date(2026, 10, 17, 23, 30))).toBe('2026-11-17');
  });
});

describe('block rules', () => {
  it('does not carry an alarm or wake-me without the important flag', () => {
    const block = createBlock(
      { title: 'Standup', startMinute: 540, durationMinutes: 15, alarm: true, wakeMe: true },
      'b1',
    );
    expect(block.important).toBe(false);
    expect(block.alarm).toBe(false);
    expect(block.wakeMe).toBe(false);
  });

  it('turning important off clears both consent sub-flags', () => {
    const block = makeBlock('b1', 540, { important: true, alarm: true, wakeMe: true });
    const off = setImportant(block, false);
    expect(off.important).toBe(false);
    expect(off.alarm).toBe(false);
    expect(off.wakeMe).toBe(false);
  });

  it('refuses a block that ends after midnight', () => {
    const block = makeBlock('b1', 1430, { durationMinutes: 60 });
    expect(errorsIn(validateBlock(block)).map((issue) => issue.code)).toContain('ends-after-midnight');
  });

  it('refuses more than three reminders on one block', () => {
    const block = makeBlock('b1', 540, { leadTimes: [0, 5, 10, 15] });
    expect(errorsIn(validateBlock(block)).map((issue) => issue.code)).toContain('too-many-reminders');
  });

  it('refuses wake-me or an alarm without important', () => {
    const block = makeBlock('b1', 540, { important: false, alarm: true, wakeMe: true });
    const codes = errorsIn(validateBlock(block)).map((issue) => issue.code);
    expect(codes).toContain('alarm-not-important');
    expect(codes).toContain('wake-me-not-important');
  });

  it('treats an overlap as a warning, not an error', () => {
    const first = makeBlock('b1', 540, { durationMinutes: 60 });
    const second = makeBlock('b2', 570, { durationMinutes: 30 });
    const issues = validateBlock(second, [first]);
    expect(errorsIn(issues)).toHaveLength(0);
    expect(warningsIn(issues).map((issue) => issue.code)).toContain('overlap');
  });

  it('warns when a lead time falls before midnight', () => {
    const block = makeBlock('b1', 5, { leadTimes: [15] });
    expect(warningsIn(validateBlock(block)).map((issue) => issue.code)).toContain('lead-before-midnight');
  });
});

describe('block state is never a silent success', () => {
  const block = makeBlock('b1', 540, { durationMinutes: 30 });

  it('walks upcoming -> now -> missed', () => {
    expect(blockState(block, 539)).toBe('upcoming');
    expect(blockState(block, 540)).toBe('now');
    expect(blockState(block, 540 + MISSED_AFTER_MINUTES - 1)).toBe('now');
    expect(blockState(block, 540 + MISSED_AFTER_MINUTES)).toBe('missed');
  });

  it('honours explicit done and skipped', () => {
    expect(blockState({ ...block, done: true }, 900)).toBe('done');
    expect(blockState({ ...block, skipped: true }, 900)).toBe('skipped');
  });

  it('picks the block that needs attention, then the next one', () => {
    const later = makeBlock('b2', 700);
    expect(currentOrNextBlock([block, later], 545)?.id).toBe('b1');
    expect(currentOrNextBlock([block, later], 600)?.id).toBe('b2');
    expect(currentOrNextBlock([{ ...block, done: true }], 545)).toBeNull();
    expect(currentOrNextBlock([], 545)).toBeNull();
  });
});

describe('plan-level caps and copying', () => {
  it('warns at 12 blocks and refuses at 17', () => {
    const twelve = Array.from({ length: 12 }, (_, index) => makeBlock(`b${index}`, index * 30));
    const plan = { date: '2026-11-17', goal: '', blocks: twelve, updatedAt: 'now' };
    expect(warningsIn(validatePlan(plan)).map((issue) => issue.code)).toContain('block-warning');
    expect(errorsIn(validatePlan(plan))).toHaveLength(0);

    const seventeen = Array.from({ length: 17 }, (_, index) => makeBlock(`b${index}`, index * 30));
    const tooMany = { ...plan, blocks: seventeen };
    expect(errorsIn(validatePlan(tooMany)).map((issue) => issue.code)).toContain('too-many-blocks');
  });

  it('refuses a multi-line goal', () => {
    const plan = { date: '2026-11-17', goal: 'one\ntwo', blocks: [], updatedAt: 'now' };
    expect(errorsIn(validatePlan(plan)).map((issue) => issue.code)).toContain('goal-newline');
  });

  it('copies to another date with new ids and no carried completion', () => {
    const source = {
      date: '2026-11-16',
      goal: 'Finish the deck',
      updatedAt: 'now',
      blocks: [makeBlock('b1', 540, { done: true }), makeBlock('b2', 600, { skipped: true })],
    };
    let counter = 0;
    const copy = copyPlanToDate(source, '2026-11-17', () => `new-${(counter += 1)}`, 'later');
    expect(copy.date).toBe('2026-11-17');
    expect(copy.goal).toBe('Finish the deck');
    expect(copy.blocks.map((block) => block.id)).toEqual(['new-1', 'new-2']);
    expect(copy.blocks.every((block) => !block.done && !block.skipped)).toBe(true);
  });
});
