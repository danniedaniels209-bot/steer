import { friendlyValue, parseValue, toLocalIso, ymd } from '../src/ui/DatePick';

test('a picked time keeps the phone time zone, so 9:00 means 9:00 where the user is', () => {
  const d = new Date(2026, 10, 26, 9, 0);
  const iso = toLocalIso(d);
  expect(iso).toMatch(/^2026-11-26T09:00:00[+-]\d\d:\d\d$/);
  expect(new Date(iso).getTime()).toBe(d.getTime());  // the same moment, whatever the zone
});

test('plain dates read back as that local day', () => {
  const d = parseValue('2026-12-01')!;
  expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 1, 0]);
  expect(ymd(d)).toBe('2026-12-01');
  expect(parseValue('not a date')).toBeNull();
});

test('values are shown in plain words', () => {
  const now = new Date(2026, 10, 25, 12, 0);
  expect(friendlyValue('2026-11-25', false, now)).toMatch(/^Today, /);
  expect(friendlyValue('2026-11-26', false, now)).toMatch(/^Tomorrow, /);
  expect(friendlyValue(toLocalIso(new Date(2026, 10, 26, 9, 30)), true, now)).toMatch(/^Tomorrow, .* · .*9.30/);
  expect(friendlyValue('', true, now)).toBe('');
});
