import { splitKeys } from '../src/me/screens';
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({}) }));

test('a pasted .env list becomes separate keys; junk and duplicates are dropped', () => {
  expect(splitKeys('nvapi-AAAA1111,nvapi-BBBB2222 , nvapi-CCCC3333')).toEqual(['nvapi-AAAA1111', 'nvapi-BBBB2222', 'nvapi-CCCC3333']);
  expect(splitKeys('"sk-or-v1-abcdef12"\nsk-or-v1-abcdef12\n,,  x')).toEqual(['sk-or-v1-abcdef12']);
  expect(splitKeys('')).toEqual([]);
});
