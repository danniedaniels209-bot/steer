import { nextNumberPadValue } from '@/features/numpad';

describe('number-first entry', () => {
  test('money accepts at most two decimal places', () => {
    let value = '';
    for (const key of ['1', '2', '.', '3', '4', '5']) value = nextNumberPadValue(value, key, 'naira');
    expect(value).toBe('12.34');
    expect(nextNumberPadValue(value, 'delete', 'naira')).toBe('12.3');
  });
  test('quantity accepts a measured fraction and can be cleared', () => {
    expect(nextNumberPadValue('12', '.', 'quantity')).toBe('12.');
    expect(nextNumberPadValue('12.345', '6', 'quantity')).toBe('12.345');
    expect(nextNumberPadValue('12', 'clear', 'quantity')).toBe('');
  });
});
