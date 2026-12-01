import { resultRows } from '../src/app/calculators/[type]';
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
jest.mock('@/lib/ag-ui', () => ({}));

test('calculator answers show as readable rows, not raw technical text', () => {
  const rows = resultRows({ monthly_payment: 48000.456, months: 12, currency: 'NGN', schedule: [{ a: 1 }], note: 'x'.repeat(80) });
  expect(rows).toEqual([['Monthly payment', '48,000.46'], ['Months', '12'], ['Currency', 'NGN']]);
});
