import { PLACES, searchPlaces } from '../src/features/search/registry';

const top = (q: string) => searchPlaces(q, PLACES)[0]?.path;

describe('Search STEER finds places by everyday words', () => {
  test('exact titles come first', () => {
    expect(top('stock')).toBe('/shop/stock');
    expect(top('calendar')).toBe('/plan/calendar');
  });
  test('plain words people type', () => {
    expect(top('sell')).toBe('/shop/sale');
    expect(top('who owes me')).toBe('/shop/debtors');
    expect(top('debt')).toBe('/shop/debtors');
    expect(top('password')).toBe('/me/security');
    expect(top('budget')).toBe('/money');
    expect(top('to do')).toBe('/tasks');
    expect(top('api key')).toBe('/me/ai');
  });
  test('a section name lists that section', () => {
    const shop = searchPlaces('shop', PLACES).map((p) => p.path);
    for (const p of ['/shop', '/shop/sale', '/shop/stock', '/shop/debtors']) expect(shop).toContain(p);
  });
  test('nonsense finds nothing, so the app offers Ask STEER instead', () => {
    expect(searchPlaces('zzqx', PLACES)).toEqual([]);
    expect(searchPlaces('   ', PLACES)).toEqual([]);
  });
  test('every place has a unique path', () => {
    expect(new Set(PLACES.map((p) => p.path)).size).toBe(PLACES.length);
  });
});
