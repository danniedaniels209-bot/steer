import { utcTimes } from '../src/api/client';

describe('utcTimes', () => {
  it('marks engine times without a zone as UTC', () => {
    expect(utcTimes('2026-11-20T18:26:10.826732')).toBe('2026-11-20T18:26:10.826732Z');
    expect(utcTimes('2026-11-20T18:26:10')).toBe('2026-11-20T18:26:10Z');
    expect(new Date(utcTimes('2026-11-20T18:26:10')).toISOString()).toBe('2026-11-20T18:26:10.000Z');
  });

  it('leaves times that already have a zone, plain dates and other text alone', () => {
    expect(utcTimes('2026-11-20T18:26:10Z')).toBe('2026-11-20T18:26:10Z');
    expect(utcTimes('2026-11-20T18:26:10+01:00')).toBe('2026-11-20T18:26:10+01:00');
    expect(utcTimes('2026-11-20')).toBe('2026-11-20');
    expect(utcTimes('Plan my day')).toBe('Plan my day');
  });

  it('walks nested objects and lists without changing other values', () => {
    const input = { id: 'a', n: 3, ok: true, none: null, items: [{ created_at: '2026-11-20T10:00:00.5' }] };
    expect(utcTimes(input)).toEqual({ id: 'a', n: 3, ok: true, none: null, items: [{ created_at: '2026-11-20T10:00:00.5Z' }] });
  });
});
