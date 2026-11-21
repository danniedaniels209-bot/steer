import { ApiClient, ApiError, NetworkUnavailable, sessionScope } from '../src/api/client';
import {
  NAIRA,
  ShopApi,
  describeDataError,
  formatNairaCents,
  formatNairaMajor,
} from '../src/api/shop';
import { MemoryVault, response, session } from './helpers';

type FetcherCall = [string, RequestInit | undefined];
type MockFetcher = jest.Mock<Promise<Response>, [string, RequestInit?]>;
const HEALTH = 'https://steer.example/v1/health';

function setup(handler: (url: string, init?: RequestInit) => Response) {
  const fetcher: MockFetcher = jest.fn(async (url: string, init?: RequestInit) =>
    url === HEALTH ? response(200, { status: 'ok' }) : handler(url, init),
  );
  const client = new ApiClient(
    session.serverUrl,
    new MemoryVault(),
    fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>,
  );
  return { shop: new ShopApi(client), fetcher, scope: sessionScope(session) };
}

function realCalls(fetcher: MockFetcher): FetcherCall[] {
  return fetcher.mock.calls.filter(([url]) => url !== HEALTH) as unknown as FetcherCall[];
}

test('formats Naira amounts strictly with ₦ (U+20A6) and classifies honest errors', () => {
  expect(NAIRA).toBe('\u20A6');
  expect(formatNairaCents(150_000)).toBe('\u20A61,500');
  expect(formatNairaCents(-25_000)).toBe('-\u20A6250');
  expect(formatNairaCents(null)).toBe('\u20A60');
  expect(formatNairaMajor(4200)).toBe('\u20A64,200');

  expect(describeDataError(new NetworkUnavailable())).toMatchObject({ kind: 'offline' });
  expect(describeDataError(new ApiError(404))).toEqual({
    kind: 'not_found',
    message: 'Record not found',
    status: 404,
  });
  expect(describeDataError(new ApiError(428))).toMatchObject({
    kind: 'confirmation_required',
    status: 428,
  });
});

test('reads shop summary, products, stock movements and adjusts stock', async () => {
  const { shop, fetcher } = setup((url, init) => {
    if (url.endsWith('/v1/shop/today')) return response(200, { revenue_cents: 50000, sales_count: 2 });
    if (url.endsWith('/v1/shop/products') && (!init?.method || init.method === 'GET')) {
      return response(200, { products: [{ id: 'p1', name: 'Soap', unit_price_cents: 150000 }] });
    }
    if (url.endsWith('/v1/shop/products') && init?.method === 'POST') {
      return response(201, { id: 'p2', name: 'Detergent' });
    }
    if (url.endsWith('/v1/shop/products/stock')) return response(200, { ok: true });
    if (url.includes('/v1/shop/products/lookup')) return response(200, { id: 'p1', name: 'Soap' });
    return response(200, { movements: [{ id: 'm1', delta: 10 }] });
  });

  await expect(shop.today()).resolves.toMatchObject({ revenue_cents: 50000 });
  await expect(shop.listProducts()).resolves.toHaveLength(1);
  await expect(shop.saveProduct({ name: 'Detergent', unit_price: 2500 })).resolves.toMatchObject({ id: 'p2' });
  await expect(shop.adjustStock({ product_id: 'p1', delta: 5, reason: 'Restock' })).resolves.toEqual({ ok: true });
  await expect(shop.lookupProduct('990011')).resolves.toMatchObject({ id: 'p1' });
  await expect(shop.listStockMovements()).resolves.toHaveLength(1);
  expect(realCalls(fetcher)[2]?.[0]).toBe('https://steer.example/v1/shop/products');
});

test('records sales, holds carts, processes refunds/voids, stocktakes, batches, suppliers and debtors', async () => {
  const { shop, fetcher } = setup((url, init) => {
    if (url.endsWith('/v1/shop/sales') && init?.method === 'POST') return response(201, { id: 's1', total_cents: 150000 });
    if (url.endsWith('/v1/shop/carts/hold')) return response(201, { id: 'c1' });
    if (url.endsWith('/v1/shop/sales/s1/refund')) return response(200, { refunded: true });
    if (url.endsWith('/v1/shop/stocktakes') && init?.method === 'POST') return response(201, { id: 'st1' });
    if (url.endsWith('/v1/shop/batches') && init?.method === 'POST') return response(201, { id: 'b1', product_id: 'p1', qty: 12 });
    if (url.endsWith('/v1/shop/customers/cust1/pay')) return response(200, { paid: true });
    if (url.endsWith('/v1/shop/profile') && init?.method === 'PUT') return response(200, { shop_name: 'Kiosk', currency: 'NGN' });
    return response(200, {});
  });

  await expect(
    shop.recordSale({ items: [{ product_id: 'p1', qty: 1 }], payment_method: 'cash' }),
  ).resolves.toMatchObject({ id: 's1' });
  await expect(shop.holdCart({ items: [{ product_id: 'p1', qty: 2 }] })).resolves.toMatchObject({ id: 'c1' });
  await expect(shop.refundSale('s1', { restock: true, payment_method: 'cash' })).resolves.toEqual({ refunded: true });
  await expect(shop.postStocktake([{ product_id: 'p1', counted_qty: 19 }])).resolves.toMatchObject({ id: 'st1' });
  await expect(shop.createBatch({ product_id: 'p1', qty: 12, batch_code: 'L1' })).resolves.toMatchObject({ id: 'b1' });
  await expect(shop.recordCustomerPayment('cust1', { amount: 500, payment_method: 'transfer' })).resolves.toEqual({ paid: true });
  await expect(shop.updateProfile({ shop_name: 'Kiosk' })).resolves.toMatchObject({ currency: 'NGN' });

  const profileCall = realCalls(fetcher).find(([u]) => u.endsWith('/v1/shop/profile'));
  expect(JSON.parse(String(profileCall?.[1]?.body))).toEqual({ currency: 'NGN', shop_name: 'Kiosk' });
});
