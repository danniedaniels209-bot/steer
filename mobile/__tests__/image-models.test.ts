import { IMAGE_MODEL_ID, cleanModelId, leadPriority, leadsProvider, modelIdProblem, providerLabel } from '../src/me/imageModels';

test('model IDs are cleaned of quotes and padding, and checked like the engine does', () => {
  expect(cleanModelId('  "google/gemini-2.5-flash-image"  ')).toBe('google/gemini-2.5-flash-image');
  expect(cleanModelId("'flux.1-dev'")).toBe('flux.1-dev');
  expect(modelIdProblem('')).toBeNull();
  expect(modelIdProblem('   ')).toBeNull();
  expect(modelIdProblem('flux.1-dev')).toBeNull();
  expect(modelIdProblem('google/gemini-2.5-flash-image')).toBeNull();
  expect(modelIdProblem('acme/art:free')).toBeNull();
  expect(modelIdProblem('not a model')).not.toBeNull();
  expect(modelIdProblem('-leading-dash')).not.toBeNull();
  expect(IMAGE_MODEL_ID.test('x')).toBe(true);
});

test('the two services are named plainly', () => {
  expect(providerLabel('nim')).toBe('NVIDIA');
  expect(providerLabel('openrouter')).toBe('OpenRouter');
  expect(providerLabel('something-else')).toBe('something-else');
});

test('the leading key is the one with the lowest priority', () => {
  const keys = [
    { id: 'a', priority: 10 },
    { id: 'b', priority: 90 },
    { id: 'c', priority: 10 },
  ];
  expect(leadsProvider(keys, 'a')).toBe(true);
  expect(leadsProvider(keys, 'c')).toBe(true);
  expect(leadsProvider(keys, 'b')).toBe(false);
  expect(leadsProvider(keys, 'missing')).toBe(false);

  expect(leadPriority(keys, 'b')).toBe(9);
  expect(leadPriority([{ id: 'only', priority: 40 }], 'only')).toBe(0);
});
