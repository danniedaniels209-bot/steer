jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, usePathname: () => '/', useLocalSearchParams: () => ({}) }));
import { pageForTool } from '../src/steer/liveRun';
import { circleHiddenOn } from '../src/steer/FloatingSteer';
import { dataChanged, onDataChanged } from '../src/ui/dataSignal';

test('actions that change something open the page where you can watch them land', () => {
  expect(pageForTool('tasks_add')).toBe('/tasks');
  expect(pageForTool('calendar_add')).toBe('/plan/calendar');
  expect(pageForTool('finance_add_expense')).toBe('/money');
  expect(pageForTool('shop_catalog_order_create')).toBe('/shop/orders');
  expect(pageForTool('habits_log')).toBe('/plan/habits');
  expect(pageForTool('travel_trip_create')).toBe('/plan/trips');
});

test('reading and searching stay in the chat', () => {
  for (const t of ['tasks_list', 'web_search', 'calendar_list', 'finance_report', 'memory_search', 'email_search']) expect(pageForTool(t)).toBeNull();
});

test('the circle stays out of the way on sign-in, the chat itself and calls', () => {
  for (const p of ['/sign-in', '/steer', '/steer/chat', '/steer/voice', '/calls', '/calls/abc']) expect(circleHiddenOn(p)).toBe(true);
  for (const p of ['/', '/tasks', '/money', '/shop/stock', '/me/ai', '/steer/history']) expect(circleHiddenOn(p)).toBe(false);
});

test('a change tells every open screen to reload', () => {
  const seen = jest.fn();
  const off = onDataChanged(seen);
  dataChanged();
  off();
  dataChanged();
  expect(seen).toHaveBeenCalledTimes(1);
});
