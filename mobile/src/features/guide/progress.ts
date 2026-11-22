/* Per-account progress for "Learn STEER".
   Keep this file free of UI and runtime imports: it is pure logic plus one small store with an injectable cache, so
   it can be tested without a phone. The secure-storage key is derived from the account scope, the same way the
   feature switches and admin mode keep accounts apart. */
export type TrackState = { step: number; done: boolean; finishedAt: number | null };
export type OfferState = 'unanswered' | 'accepted' | 'declined';
export type GuideProgress = { tracks: Record<string, TrackState>; offer: OfferState };

export const EMPTY_PROGRESS: GuideProgress = { tracks: {}, offer: 'unanswered' };

function clean(p: unknown): GuideProgress {
  const raw = (p ?? {}) as { tracks?: unknown; offer?: unknown };
  const tracks: Record<string, TrackState> = {};
  if (raw.tracks && typeof raw.tracks === 'object') {
    for (const [id, value] of Object.entries(raw.tracks as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const v = value as { step?: unknown; done?: unknown; finishedAt?: unknown };
      const step = typeof v.step === 'number' && Number.isFinite(v.step) ? Math.max(0, Math.floor(v.step)) : 0;
      tracks[id] = {
        step,
        done: v.done === true,
        finishedAt: typeof v.finishedAt === 'number' && Number.isFinite(v.finishedAt) ? v.finishedAt : null,
      };
    }
  }
  const offer: OfferState = raw.offer === 'accepted' || raw.offer === 'declined' ? raw.offer : 'unanswered';
  return { tracks, offer };
}

export function trackState(p: GuideProgress, id: string): TrackState {
  return p.tracks[id] ?? { step: 0, done: false, finishedAt: null };
}

/** Where "Start" should pick up: a finished track starts again at the beginning (Replay). */
export function resumeIndex(p: GuideProgress, id: string, count: number): number {
  const s = trackState(p, id);
  if (!count) return 0;
  if (s.done) return 0;
  return Math.min(Math.max(0, s.step), count - 1);
}

/** "2 of 5": the step the person is on, or every step once finished. */
export function reached(p: GuideProgress, id: string, count: number): number {
  const s = trackState(p, id);
  if (s.done) return count;
  return Math.min(Math.max(0, s.step), count);
}

export function percent(p: GuideProgress, id: string, count: number): number {
  if (!count) return 0;
  return Math.round((reached(p, id, count) / count) * 100);
}

export function isFinished(p: GuideProgress, id: string): boolean {
  return trackState(p, id).done === true;
}

/** Remember the step the person is on (Start, Next, Skip). Never marks the track finished. */
export function visit(p: GuideProgress, id: string, index: number, count: number): GuideProgress {
  const step = Math.min(Math.max(0, Math.floor(index)), Math.max(0, count));
  const prev = trackState(p, id);
  return {
    ...p,
    tracks: { ...p.tracks, [id]: { step, done: prev.done, finishedAt: prev.finishedAt ?? null } },
  };
}

/** The last step was done: the track is complete. */
export function finish(p: GuideProgress, id: string, count: number, now = Date.now()): GuideProgress {
  return { ...p, tracks: { ...p.tracks, [id]: { step: count, done: true, finishedAt: now } } };
}

/** Replay: back to step 0, finished stays recorded only as history (finishedAt cleared). */
export function rewind(p: GuideProgress, id: string): GuideProgress {
  return { ...p, tracks: { ...p.tracks, [id]: { step: 0, done: false, finishedAt: null } } };
}

export function clearTrack(p: GuideProgress, id: string): GuideProgress {
  const tracks = { ...p.tracks };
  delete tracks[id];
  return { ...p, tracks };
}

export function clearAll(p: GuideProgress): GuideProgress {
  return { tracks: {}, offer: p.offer };
}

export function setOffer(p: GuideProgress, offer: OfferState): GuideProgress {
  return { ...p, offer };
}

/* ---------- storage ---------- */

export interface GuideCache {
  read(scope: string): Promise<unknown>;
  write(scope: string, progress: GuideProgress): Promise<void>;
}

export function storageKey(scope: string): string {
  /* SecureStore keys cannot contain a server URL; a stable hash keeps accounts apart. */
  let hash = 2166136261;
  for (let i = 0; i < scope.length; i++) hash = Math.imul(hash ^ scope.charCodeAt(i), 16777619);
  return `steer.guide.${(hash >>> 0).toString(16)}`;
}

const deviceCache: GuideCache = {
  async read(scope) {
    const store = await import('expo-secure-store');
    const raw = await store.getItemAsync(storageKey(scope));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    /* A stale key from another account must never leak into this one. */
    if (!parsed || typeof parsed !== 'object' || !('scope' in parsed) || (parsed as { scope?: unknown }).scope !== scope) return null;
    return (parsed as { progress?: unknown }).progress ?? null;
  },
  async write(scope, progress) {
    const store = await import('expo-secure-store');
    await store.setItemAsync(storageKey(scope), JSON.stringify({ scope, progress }));
  },
};

export type GuideSnapshot = { progress: GuideProgress; loaded: boolean };

export class GuideProgressStore {
  private snapshot: GuideSnapshot = { progress: EMPTY_PROGRESS, loaded: false };
  private listeners = new Set<() => void>();
  private scope: string | null = null;
  private generation = 0;
  private writing: Promise<void> = Promise.resolve();

  constructor(private cache: GuideCache = deviceCache) {}

  getSnapshot = (): GuideSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(next: GuideSnapshot): void {
    this.snapshot = next;
    this.listeners.forEach((fn) => fn());
  }

  async setScope(scope: string | null): Promise<void> {
    if (scope === this.scope) return;
    this.scope = scope;
    const generation = ++this.generation;
    if (!scope) {
      this.publish({ progress: EMPTY_PROGRESS, loaded: false });
      return;
    }
    this.publish({ progress: EMPTY_PROGRESS, loaded: false });
    let saved: unknown = null;
    try {
      saved = await this.cache.read(scope);
    } catch {
      /* An unreadable store leaves a first-run, empty guide: nothing is lost that was ever shown. */
    }
    if (generation !== this.generation) return;
    this.publish({ progress: clean(saved), loaded: true });
  }

  /** Apply a change and persist it for the current account. Returns the change so callers can chain. */
  update(fn: (p: GuideProgress) => GuideProgress): GuideProgress {
    const next = fn(this.snapshot.progress);
    this.publish({ progress: next, loaded: this.snapshot.loaded });
    const scope = this.scope;
    const generation = this.generation;
    if (scope) {
      this.writing = this.writing
        .then(() => (generation === this.generation ? this.cache.write(scope, next) : undefined))
        .catch(() => {});
    }
    return next;
  }

  /** Wait for the last write (used by tests and by the offer sheet before closing). */
  async settled(): Promise<void> {
    await this.writing;
  }
}
