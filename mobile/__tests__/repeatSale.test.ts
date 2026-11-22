import { cartFromSale } from '@/shop/repeatSale';

describe('same as last time', () => {
  test('uses sale lines, combines repeated products and skips unavailable products', () => {
    const cart = cartFromSale({ id: 'sale', status: 'completed', lines: [
      { product_id: 'a', qty: '2' as unknown as number }, { product_id: 'a', qty: 1 }, { product_id: 'gone', qty: 4 },
    ] }, [{ id: 'a', name: 'Rice' }]);
    expect(cart).toEqual({ a: 3 });
  });
  test('does not repeat a voided sale', () => {
    expect(cartFromSale({ id: 'sale', status: 'voided', lines: [{ product_id: 'a', qty: 1 }] }, [{ id: 'a', name: 'Rice' }])).toEqual({});
  });
});
