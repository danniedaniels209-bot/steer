import { sortPastedKeys } from '../src/me/screens';
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({}) }));

// fake values only
const ENV = `# STEER engine settings
STEER_API_TOKEN=very-secret-server-token-123
NIM_API_KEYS=nvapi-AAAA1111aaaa,nvapi-BBBB2222bbbb, nvapi-CCCC3333cccc
OPENROUTER_API_KEYS=sk-or-v1-1111222233334444
GROQ_API_KEYS=gsk_testkey12345678
TELEGRAM_BOT_TOKEN=123456:ABCDEFtelegramtoken
STEER_INBOUND_RELAY_SECRET=relay-secret-value-999
TAVILY_API_KEYS=tvly-first-key-0001,tvly-second-key-0002
STEER_DATABASE_URL=postgresql://user:pw@host:5432/db
STEER_SHARED_KEYS=owner`;

test('a pasted .env is sorted by provider and every other secret is ignored', () => {
  const r = sortPastedKeys(ENV);
  expect(r.ai).toEqual({
    nim: ['nvapi-AAAA1111aaaa', 'nvapi-BBBB2222bbbb', 'nvapi-CCCC3333cccc'],
    openrouter: ['sk-or-v1-1111222233334444'],
    groq: ['gsk_testkey12345678'],
  });
  expect(r.tavily).toEqual(['tvly-first-key-0001', 'tvly-second-key-0002']);
  const kept = JSON.stringify(r);
  for (const secret of ['very-secret-server-token', 'telegramtoken', 'relay-secret', 'postgresql', 'owner']) expect(kept).not.toContain(secret);
  expect(r.ignored).toBe(5);
});

test('bare keys without names are recognised by their shape', () => {
  const r = sortPastedKeys('nvapi-ZZZZ9999zzzz\nsk-or-v1-aaaabbbbccccdddd tvly-xyz-12345678\nrandom-text-here');
  expect(r.ai.nim).toEqual(['nvapi-ZZZZ9999zzzz']);
  expect(r.ai.openrouter).toEqual(['sk-or-v1-aaaabbbbccccdddd']);
  expect(r.tavily).toEqual(['tvly-xyz-12345678']);
  expect(r.ignored).toBe(1);
});
