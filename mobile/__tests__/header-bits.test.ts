jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/' }));
import { sectionForPath } from '../src/ui/HeaderBits';

test('headers show the section a screen belongs to', () => {
  expect(sectionForPath('/shop/stock')).toBe('Shop');
  expect(sectionForPath('/shop/sale/abc123')).toBe('Shop');
  expect(sectionForPath('/me/ai/keys')).toBe('Settings');
  expect(sectionForPath('/plan/calendar')).toBe('Plan');
  expect(sectionForPath('/learn/decks')).toBe('Learn');
  expect(sectionForPath('/somewhere-unknown')).toBeNull();
  expect(sectionForPath('/')).toBeNull();
});
