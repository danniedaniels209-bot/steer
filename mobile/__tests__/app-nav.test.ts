import { barAllowed, tabForPath } from '../src/ui/navState';

describe('app-wide bottom bar rules', () => {
  test('shown on ordinary screens everywhere', () => {
    for (const p of ['/plan/tasks', '/me/ai', '/money', '/learn/decks', '/shop/sale', '/connections', '/tools', '/guide']) expect(barAllowed(p)).toBe(true);
  });
  test('hidden where it would get in the way', () => {
    for (const p of ['/sign-in', '/create-account', '/onboarding', '/calls/abc', '/steer/voice', '/steer/chat', '/chat/room-1', '/launch'])
      expect(barAllowed(p)).toBe(false);
  });
  test('the chat tab itself keeps its bar; only conversations (with a composer) hide it', () => {
    expect(barAllowed('/chat')).toBe(true);
    expect(barAllowed('/chat/room-1')).toBe(false);
  });
  test('lights the section a screen belongs to', () => {
    expect(tabForPath('/shop/sale')).toBe(3);
    expect(tabForPath('/me/ai/keys')).toBe(4);
    expect(tabForPath('/connections')).toBe(1);
    expect(tabForPath('/steer/history')).toBe(2);
    expect(tabForPath('/plan/tasks')).toBe(0);
    expect(tabForPath('/learn/decks')).toBe(0);
  });
});
