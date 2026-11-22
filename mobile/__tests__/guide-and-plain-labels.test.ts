import {
  EMPTY_PROGRESS,
  GuideProgressStore,
  clearAll,
  finish,
  isFinished,
  percent,
  reached,
  resumeIndex,
  rewind,
  setOffer,
  storageKey,
  visit,
  type GuideCache,
  type GuideProgress,
} from '../src/features/guide/progress';
import { TRACKS, getTrack, searchGuide, visibleTracks } from '../src/features/guide/tracks';
import { PLACES, searchPlaces } from '../src/features/search/registry';
import { TODAY_TOOLS } from '../src/features/usage/store';
import { PLACES as GUIDE_PLACES } from '../src/ui/Guide';

function createMemoryGuideCache(): GuideCache {
  const map = new Map<string, GuideProgress>();
  return {
    async read(scope: string) {
      return map.get(scope) ?? null;
    },
    async write(scope: string, progress: GuideProgress) {
      map.set(scope, JSON.parse(JSON.stringify(progress)) as GuideProgress);
    },
  };
}

describe('Plain everyday labels and search registry sync', () => {
  test('search registry uses plain everyday labels and includes /guide (Learn STEER)', () => {
    const byPath = new Map(PLACES.map((p) => [p.path, p]));

    expect(byPath.get('/shop/debtors')?.title).toBe('Who owes me');
    expect(byPath.get('/shop/stocktake')?.title).toBe('Count my stock');
    expect(byPath.get('/me/night')?.title).toBe('Overnight tasks');
    expect(byPath.get('/autonomy')?.title).toBe('What STEER may do alone');
    expect(byPath.get('/scans')?.title).toBe('Scans and voice notes');
    expect(byPath.get('/guide')?.title).toBe('Learn STEER');
    expect(byPath.get('/me/ai')?.sub).toContain('AI keys');

    // Old terms still resolve to the renamed places via everyday search words
    expect(searchPlaces('debtors', PLACES)[0]?.path).toBe('/shop/debtors');
    expect(searchPlaces('stocktake', PLACES)[0]?.path).toBe('/shop/stocktake');
    expect(searchPlaces('night work', PLACES)[0]?.path).toBe('/me/night');
    expect(searchPlaces('autonomy', PLACES)[0]?.path).toBe('/autonomy');
    expect(searchPlaces('captures', PLACES)[0]?.path).toBe('/scans');
    expect(searchPlaces('learn steer', PLACES)[0]?.path).toBe('/guide');
  });

  test('TODAY_TOOLS and Guide WhereTo map use matching plain everyday labels', () => {
    const scansTool = TODAY_TOOLS.find((t) => t.key === 'scans');
    const findTool = TODAY_TOOLS.find((t) => t.key === 'find');
    expect(scansTool?.label).toBe('Scans and voice notes');
    expect(findTool?.label).toBe('Web search');

    const guideFlat = new Map(GUIDE_PLACES.flatMap(([, list]) => list.map(([r, t]) => [r, t])));
    expect(guideFlat.get('/shop/debtors')).toBe('Who owes me');
    expect(guideFlat.get('/shop/stocktake')).toBe('Count my stock');
    expect(guideFlat.get('/me/night')).toBe('Overnight tasks');
    expect(guideFlat.get('/autonomy')).toBe('What STEER may do alone');
    expect(guideFlat.get('/scans')).toBe('Scans and voice notes');
    expect(guideFlat.get('/guide')).toBe('Learn STEER');
  });
});

describe('Learn STEER interactive guide tracks, search and progress', () => {
  test('provides 6 interactive tracks pointing at real controls via TipTarget, with Admin only for admins', () => {
    expect(TRACKS.map((t) => t.id)).toEqual([
      'getting-around',
      'ask-steer',
      'plan-day',
      'money-shop',
      'people-calls',
      'admin',
    ]);

    expect(visibleTracks(false).map((t) => t.id)).not.toContain('admin');
    expect(visibleTracks(true).map((t) => t.id)).toContain('admin');

    const tipKeys = TRACKS.flatMap((t) => t.steps.map((s) => s.tipKey).filter(Boolean));
    expect(tipKeys).toEqual(
      expect.arrayContaining([
        's23-stock',
        'S16:start',
        'S16:mic',
        'S19:tabs',
        'S11:pins',
        'n39-focus',
        's32-budgets',
        's23-totals',
        'S50:people',
      ]),
    );
  });

  test('"Where is...?" search uses searchPlaces from src/features/search/registry.ts and attaches tipKeys', () => {
    expect(searchGuide('a')).toEqual([]);

    const stockHits = searchGuide('stock', PLACES, false);
    expect(stockHits[0]?.route).toBe('/shop/stock');
    // Step 'open-stock' points to /shop/stock with tipKey 's23-stock'
    expect(stockHits[0]?.tipKey).toBe('s23-stock');

    const debtHits = searchGuide('who owes me', PLACES, false);
    expect(debtHits[0]?.route).toBe('/shop/debtors');
    expect(debtHits[0]?.title).toBe('Who owes me');

    // Admin places/tracks hidden for non-admins and shown for admins
    expect(searchGuide('admin', PLACES, false).some((h) => h.route.startsWith('/me/admin'))).toBe(false);
    expect(searchGuide('admin', PLACES, true).some((h) => h.route === '/me/admin')).toBe(true);
  });

  test('tracks progress, resume, replay, and one-time onboarding offer per account', async () => {
    const cache = createMemoryGuideCache();
    const store = new GuideProgressStore(cache);

    expect(storageKey('https://steer.test|u1')).not.toBe(storageKey('https://steer.test|u2'));

    await store.setScope('https://steer.test|u1');
    expect(store.getSnapshot().loaded).toBe(true);
    expect(store.getSnapshot().progress).toEqual(EMPTY_PROGRESS);

    const track = getTrack('ask-steer')!;
    const count = track.steps.length;

    // Visit step 1 of 4 -> resume picks up at step 1
    store.update((p) => visit(p, track.id, 1, count));
    expect(reached(store.getSnapshot().progress, track.id, count)).toBe(1);
    expect(resumeIndex(store.getSnapshot().progress, track.id, count)).toBe(1);
    expect(percent(store.getSnapshot().progress, track.id, count)).toBe(25);
    expect(isFinished(store.getSnapshot().progress, track.id)).toBe(false);

    // Finish track -> 100%, resumeIndex wraps to 0 for Replay
    store.update((p) => finish(p, track.id, count, 1700000000000));
    expect(isFinished(store.getSnapshot().progress, track.id)).toBe(true);
    expect(percent(store.getSnapshot().progress, track.id, count)).toBe(100);
    expect(resumeIndex(store.getSnapshot().progress, track.id, count)).toBe(0);

    // Rewind for Replay resets done to false and step to 0
    store.update((p) => rewind(p, track.id));
    expect(isFinished(store.getSnapshot().progress, track.id)).toBe(false);
    expect(reached(store.getSnapshot().progress, track.id, count)).toBe(0);

    // Offer answered once ('declined') stays persisted across clearAll and account reload
    store.update((p) => setOffer(p, 'declined'));
    store.update((p) => clearAll(p));
    await store.settled();

    const reloaded = new GuideProgressStore(cache);
    await reloaded.setScope('https://steer.test|u1');
    expect(reloaded.getSnapshot().progress.offer).toBe('declined');
  });
});
