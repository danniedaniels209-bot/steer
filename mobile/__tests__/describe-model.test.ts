jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({}) }));
import { describeModel, splitPref } from '../src/me/screens';

test('model ids become plain names, with free models marked', () => {
  expect(describeModel('meta-llama/llama-3.3-70b-instruct:free', 'openrouter')).toEqual({ name: 'Llama 3.3 70b Instruct', by: 'Meta Llama', free: true });
  expect(describeModel('google/gemma-3-12b-it', 'nim')).toEqual({ name: 'Gemma 3 12b It', by: 'Google', free: false });
  expect(describeModel('llama-3.3-70b-versatile', 'groq').by).toBe('Groq');
});

test('a saved choice splits into provider and model (the model may contain colons)', () => {
  expect(splitPref('openrouter:meta-llama/llama-3.3-70b-instruct:free')).toEqual({ provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free' });
  expect(splitPref(null)).toBeNull();
});
