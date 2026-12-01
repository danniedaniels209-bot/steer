/* Pure rules for image settings, kept out of the screen so they can be tested without React Native. */
export const IMAGE_PROVIDERS = ['nim', 'openrouter'] as const;
export type ImageProviderId = (typeof IMAGE_PROVIDERS)[number];

/** The engine's model ID rule: starts with a letter or number, then letters, numbers, . _ : / @ + ~ - */
export const IMAGE_MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+~-]{0,127}$/;

/** What people paste often has quotes or stray spaces around it; keep only the ID itself. */
export function cleanModelId(value: string): string {
  return value.replace(/^["'\s]+/, '').replace(/["'\s]+$/, '');
}

/** A plain-language reason the ID cannot be saved, or null when it is fine. Empty is allowed (use the default). */
export function modelIdProblem(value: string): string | null {
  const id = cleanModelId(value);
  if (!id) return null;
  if (!IMAGE_MODEL_ID.test(id)) return 'Use letters, numbers, dots, dashes, slashes, colons, + or _ (up to 128 characters).';
  return null;
}

export function providerLabel(id: string): string {
  if (id === 'nim') return 'NVIDIA';
  if (id === 'openrouter') return 'OpenRouter';
  return id;
}

/** True when this key is tried before every other key for its provider. */
export function leadsProvider(keys: { id: string; priority: number }[], id: string): boolean {
  const me = keys.find((k) => k.id === id);
  if (!me) return false;
  return keys.every((k) => k.id === id || k.priority >= me.priority);
}

/** The priority that puts one key ahead of the others (lower is tried first). */
export function leadPriority(keys: { id: string; priority: number }[], id: string): number {
  const others = keys.filter((k) => k.id !== id).map((k) => k.priority);
  return others.length ? Math.min(...others) - 1 : 0;
}
